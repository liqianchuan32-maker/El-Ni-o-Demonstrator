// T7 渲染冒烟测试：用 Edge headless + CDP 真实跑一遍页面，验证
//   1) 动画循环存活（月份会前进，不再卡在 2025-10）
//   2) 观测 ONI 线真的画出来了（canvas 上有青色像素）
//   3) O 键能切换观测线（青色像素消失/恢复）
//   4) #m=14&paused 能跳到末月并显示结果卡
// 用法：node tools/verify-render.mjs
// 依赖：本机 Edge（Windows），Node ≥ 22（自带 WebSocket）。

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const ROOT = resolve(import.meta.dirname, "..");
const PAGE = "file:///" + join(ROOT, "dist", "index.html").replace(/\\/g, "/");
const PORT = 9333;
const PROFILE = join(process.env.TEMP ?? "C:/Windows/Temp", "edge-verify-render");

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`);
}

const edge = spawn(EDGE, [
  "--headless=new",
  "--disable-gpu",
  "--no-sandbox",
  "--hide-scrollbars",
  "--window-size=1600,900",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  `${PAGE}#skipintro`,
], { stdio: "ignore" });

const waitJson = async (url, tries = 50) => {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch { /* 还没起来 */ }
    await delay(200);
  }
  throw new Error(`CDP 未就绪：${url}`);
};

let ws;
let seq = 0;
const pending = new Map();
const exceptions = [];
const send = (method, params = {}) => new Promise((resolvePromise, reject) => {
  const id = ++seq;
  pending.set(id, { resolve: resolvePromise, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + JSON.stringify(r.exceptionDetails.exception?.description ?? ""));
  return r.result.value;
};

try {
  await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const targets = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = targets.find((t) => t.type === "page");
  if (!page) throw new Error("找不到 page target");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method === "Runtime.exceptionThrown") {
      exceptions.push(msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text);
    }
  };
  await send("Runtime.enable");
  await send("Page.enable");

  // 等页面把首帧画出来
  for (let i = 0; i < 50; i++) {
    const ready = await evaluate(`document.getElementById("month")?.textContent ?? ""`);
    if (ready) break;
    await delay(200);
  }

  const monthAt = async () => evaluate(`document.getElementById("month").textContent`);
  const debugAt = async () => evaluate(`document.getElementById("debug").textContent`);

  // 0) 开场屏：无 hash 首访显示，点「开始演示」后收起并开始播放
  await send("Page.navigate", { url: `${PAGE}?intro=${Date.now()}` });
  await delay(1500);
  const introVisible = await evaluate(`!document.getElementById("intro-screen").classList.contains("hidden")`);
  check("无 hash 首访显示开场屏", introVisible === true);
  await evaluate(`document.getElementById("btn-intro-start").click()`);
  await delay(1600);
  const introGone = await evaluate(`document.getElementById("intro-screen").classList.contains("hidden")`);
  const monthAfterIntro = await evaluate(`document.getElementById("month").textContent`);
  check("点开始演示后开场屏收起并开始播放", introGone === true && monthAfterIntro !== "2025-10", `month=${monthAfterIntro}`);
  const curtainGone = await evaluate(`document.getElementById("curtain").classList.contains("hidden")`);
  check("开场黑场过渡已结束", curtainGone === true);

  // 1) 动画循环存活：3 秒后月份必须前进
  const m0 = await monthAt();
  await delay(3000);
  const m1 = await monthAt();
  check("动画循环存活（月份前进）", m0 !== m1 || m1 === "2026-12", `${m0} → ${m1}`);

  // 直接加速到结尾：点两次速度键 = 4×，等它跑完
  await evaluate(`document.getElementById("btn-speed").click(); document.getElementById("btn-speed").click();`);
  for (let i = 0; i < 60; i++) {
    if ((await monthAt()) === "2026-12") break;
    await delay(200);
  }
  // 注意：cursor 到末月后还要再等 partial 跑满 1 个月才停（约 1 帧），所以等结果卡出现再判定
  let resultVisible = false;
  for (let i = 0; i < 60; i++) {
    resultVisible = await evaluate(`!document.getElementById("result-card").classList.contains("hidden")`);
    if (resultVisible) break;
    await delay(200);
  }
  const mEnd = await monthAt();
  check("播放到 2026-12 并出结果卡", mEnd === "2026-12" && resultVisible, `month=${mEnd} result=${resultVisible}`);

  // 2) 观测线真的画出来了：图表 canvas 上的青色像素（#38bdf8 = 56,189,248）
  const cyanExpr = `(() => {
    const c = document.getElementById("chart");
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 110 && d[i + 1] > 150 && d[i + 1] < 230 && d[i + 2] > 200) n++;
    }
    return n;
  })()`;
  const cyanBefore = await evaluate(cyanExpr);
  check("观测 ONI 线已绘制（青色像素 > 0）", cyanBefore > 50, `cyan=${cyanBefore}`);

  // 3) #m=14&paused 直接定位（该路径不弹恭喜窗，可以测 O 键）
  await send("Page.navigate", { url: `${PAGE}?r=${Date.now()}#m=14&paused` });
  await delay(1500);
  const hashMonth = await monthAt();
  const hashResult = await evaluate(`!document.getElementById("result-card").classList.contains("hidden")`);
  const hashCyan = await evaluate(cyanExpr);
  check("#m=14&paused 跳到末月并显示结果", hashMonth === "2026-12" && hashResult && hashCyan > 50,
    `month=${hashMonth} result=${hashResult} cyan=${hashCyan}`);

  // 4) O 键切换观测线
  await evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", bubbles: true }))`);
  await delay(400);
  const cyanOff = await evaluate(cyanExpr);
  check("按 O 后观测线隐藏", cyanOff === 0, `cyan=${cyanOff}`);
  await evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "o", bubbles: true }))`);
  await delay(400);
  const cyanOn = await evaluate(cyanExpr);
  check("再按 O 恢复观测线", cyanOn > 50, `cyan=${cyanOn}`);

  // 5) 无异常 + 截图（末月、无弹窗遮挡）
  check("页面无未捕获异常", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  mkdirSync(join(ROOT, "docs", "assets"), { recursive: true });
  writeFileSync(join(ROOT, "docs", "assets", "t7-oni.png"), Buffer.from(shot.data, "base64"));
  console.log("screenshot -> docs/assets/t7-oni.png");

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
  process.exitCode = failed.length === 0 ? 0 : 1;
} finally {
  try { ws?.close(); } catch { /* noop */ }
  edge.kill();
}
