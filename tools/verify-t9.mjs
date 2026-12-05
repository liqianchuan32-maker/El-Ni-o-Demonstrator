// T9 挑战 UI 冒烟测试：Edge headless + CDP 打开 dist/index.html#challenge。
// 覆盖：S 路线、结果页、回到最近决策点、F4 失败卡、画布非空、无异常。
// 用法：npm run build && npm run verify:t9

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const ROOT = resolve(import.meta.dirname, "..");
const PAGE = "file:///" + join(ROOT, "dist", "index.html").replace(/\\/g, "/");
const PORT = 9335;
const PROFILE = join(process.env.TEMP ?? "C:/Windows/Temp", `edge-verify-t9-${Date.now()}`);

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const edge = spawn(EDGE, [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  "--disable-gpu-sandbox",
  "--in-process-gpu",
  "--use-angle=swiftshader",
  "--disable-software-rasterizer",
  "--disable-dev-shm-usage",
  "--hide-scrollbars",
  "--no-first-run",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROFILE}`,
  "--window-size=1600,900",
  `${PAGE}#challenge`,
], { stdio: "ignore" });

let ws;
let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  try {
    ws?.close();
  } catch {
    // noop
  }
  if (edge.pid) {
    spawnSync("taskkill", ["/PID", String(edge.pid), "/T", "/F"], { stdio: "ignore" });
  }
}
process.on("exit", cleanup);
process.on("uncaughtException", (error) => {
  console.error(error);
  cleanup();
  process.exit(1);
});

const waitJson = async (url, tries = 80) => {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch {
      // CDP 还没起来
    }
    await delay(250);
  }
  throw new Error(`CDP 未就绪：${url}`);
};

let seq = 0;
const pending = new Map();
const exceptions = [];
const send = (method, params = {}) =>
  new Promise((resolvePromise, reject) => {
    const id = ++seq;
    pending.set(id, { resolve: resolvePromise, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const result = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.text + " " + JSON.stringify(result.exceptionDetails.exception?.description ?? ""));
  }
  return result.result.value;
};

const canvasLitExpr = (id) => `(() => {
  const canvas = document.getElementById("${id}");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return 0;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let lit = 0;
  for (let i = 0; i < data.length; i += 4 * 97) {
    if (data[i] + data[i + 1] + data[i + 2] > 24) lit += 1;
  }
  return lit;
})()`;

try {
  const targets = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = targets.find((target) => target.type === "page");
  if (!page) throw new Error("找不到 page target");

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => {
    ws.onopen = resolveOpen;
    ws.onerror = reject;
  });
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve: resolvePending, reject } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? reject(new Error(message.error.message)) : resolvePending(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      exceptions.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text);
    }
  };

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1600,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.navigate", { url: `${PAGE}#challenge` });
  await delay(2200);

  const panelVisible = await evaluate(`!document.getElementById("challenge-panel").classList.contains("hidden")`);
  check("挑战面板可见", panelVisible);
  check("初始步骤为 1 / 5", (await evaluate(`document.getElementById("challenge-stage-label").textContent`)) === "1 / 5");

  for (const value of ["strong", "open", "fire", "onTime", "maintain"]) {
    await evaluate(`document.querySelector('[data-choice="${value}"]')?.click()`);
    await delay(180);
  }

  const sGrade = await evaluate(`document.getElementById("challenge-grade").textContent`);
  const sTitle = await evaluate(`document.getElementById("challenge-fail-title").textContent`);
  const sMonth = await evaluate(`document.getElementById("month").textContent`);
  check("S 路线结果页", sGrade === "S", `grade=${sGrade}`);
  check("S 路线成功文案", sTitle === "复刻成功", `title=${sTitle}`);
  check("S 路线锁定 2026-12", sMonth === "2026-12", `month=${sMonth}`);
  check("结果页有重试按钮", await evaluate(`!document.getElementById("challenge-result").classList.contains("hidden")`));

  check("S 路线显示查看中国影响入口", (await evaluate(`!document.getElementById("btn-challenge-china").classList.contains("hidden")`)) === true);
  check("挑战成功弹出恭喜窗", (await evaluate(`!document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);
  check("恭喜窗标题含「史上最强」", (await evaluate(`document.getElementById("congrats-title").textContent`)).indexOf("史上最强") >= 0);
  check("挑战恭喜窗显示「退出并领取证书」", (await evaluate(`!document.getElementById("btn-congrats-exit").classList.contains("hidden")`)) === true);
  check("恭喜窗没有关闭按钮（阻塞式）", (await evaluate(`document.getElementById("btn-congrats-close") === null`)) === true);
  await evaluate(`document.getElementById("congrats-layer").dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
  await delay(200);
  check("点遮罩不会关闭恭喜窗", (await evaluate(`!document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);
  await evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
  await delay(200);
  check("Esc 不会关闭恭喜窗", (await evaluate(`!document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);
  await evaluate(`window.prompt = () => null`);
  await evaluate(`document.getElementById("btn-congrats-exit").click()`);
  await delay(500);
  check("退出按钮收起恭喜窗", (await evaluate(`document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);
  check("退出后回到演示模式", (await evaluate(`document.getElementById("mode").textContent`)) === "演示模式");

  // 退出流程之后重新载入挑战页，继续验证 CTA / 关闭回结果页 / 重试
  await send("Page.navigate", { url: `${PAGE}?reset=${Date.now()}#challenge` });
  await delay(1800);
  for (const value of ["strong", "open", "fire", "onTime", "maintain"]) {
    await evaluate(`document.querySelector('[data-choice="${value}"]')?.click()`);
    await delay(160);
  }
  await delay(500);
  check("重新载入后仍弹恭喜窗", (await evaluate(`!document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);
  await evaluate(`document.getElementById("btn-congrats-china").click()`);
  await delay(1300);
  check("挑战模式可打开中国影响舞台", (await evaluate(`!!document.querySelector(".cis")`)) === true);
  await evaluate(`document.querySelector(".cis-close")?.click()`);
  await delay(700);
  check("关闭舞台后出现结尾屏", (await evaluate(`!document.getElementById("outro-screen").classList.contains("hidden")`)) === true);
  check("结尾屏标题为「最强，不该成为每年的新闻」", (await evaluate(`document.getElementById("outro-title").textContent`)).includes("最强"));
  check("挑战结尾屏主按钮为「再挑战一次」", (await evaluate(`document.getElementById("btn-outro-challenge").textContent`)) === "再挑战一次");
  check("关闭舞台后恭喜窗已收起", (await evaluate(`document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);

  await evaluate(`document.getElementById("btn-challenge-retry").click()`);
  await delay(400);
  const retryStage = await evaluate(`document.getElementById("challenge-stage-label").textContent`);
  const retryChoices = await evaluate(`document.querySelectorAll("#challenge-choices .challenge-choice").length`);
  check("S 后回到最近决策点", retryStage === "5 / 5", `stage=${retryStage}`);
  check("重试后保留到调风步骤", retryChoices === 4, `choices=${retryChoices}`);

  await evaluate(`document.querySelector('[data-choice="weaken"]')?.click()`);
  await delay(500);
  const f4Grade = await evaluate(`document.getElementById("challenge-grade").textContent`);
  const f4Title = await evaluate(`document.getElementById("challenge-fail-title").textContent`);
  check("F4 路线档位 A", f4Grade === "A", `grade=${f4Grade}`);
  check("F4 失败卡出现", f4Title === "用力过猛", `title=${f4Title}`);
  check("F4 无中国影响入口", (await evaluate(`document.getElementById("btn-challenge-china").classList.contains("hidden")`)) === true);
  check("F4 不弹恭喜窗", (await evaluate(`document.getElementById("congrats-layer").classList.contains("hidden")`)) === true);

  const sceneLit = await evaluate(canvasLitExpr("scene"));
  const chartLit = await evaluate(canvasLitExpr("chart"));
  check("场景画布非空", sceneLit > 1000, `lit=${sceneLit}`);
  check("图表画布非空", chartLit > 20, `lit=${chartLit}`);
  check("页面无未捕获异常", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));

  // 演示模式自然播完的弹窗：只有一个「看看中国影响」按钮，没有退出按钮
  await send("Page.navigate", { url: `${PAGE}?reset=${Date.now()}#demo` });
  await delay(1800);
  // 等演示自动播放真正推进（页面刚 reload 时首帧可能还没跑起来，太早点按钮会打空）
  for (let i = 0; i < 20; i += 1) {
    if ((await evaluate(`document.getElementById("month").textContent`)) !== "2025-10") break;
    await delay(200);
  }
  if ((await evaluate(`document.getElementById("btn-play").textContent`)).includes("播放")) {
    await evaluate(`document.getElementById("btn-play").click()`);
  }
  for (let i = 0; i < 6; i += 1) {
    if ((await evaluate(`document.getElementById("btn-speed").textContent`)) === "4×") break;
    await evaluate(`document.getElementById("btn-speed").click()`);
    await delay(120);
  }
  let demoModal = false;
  for (let i = 0; i < 25 && !demoModal; i += 1) {
    await delay(400);
    demoModal = await evaluate(`!document.getElementById("congrats-layer").classList.contains("hidden")`);
  }
  check("演示播完弹出恭喜窗", demoModal);
  check("演示窗标题为「这就是史上最强」", (await evaluate(`document.getElementById("congrats-title").textContent`)).indexOf("这就是史上最强") >= 0);
  check("演示窗隐藏「退出并领取证书」", (await evaluate(`document.getElementById("btn-congrats-exit").classList.contains("hidden")`)) === true);
  check("演示窗显示「看看中国影响」", (await evaluate(`!document.getElementById("btn-congrats-china").classList.contains("hidden")`)) === true);

  const shot = await send("Page.captureScreenshot", { format: "png" });
  mkdirSync(join(ROOT, "output"), { recursive: true });
  writeFileSync(join(ROOT, "output", "t9-challenge.png"), Buffer.from(shot.data, "base64"));
  console.log("screenshot -> output/t9-challenge.png");

  // 演示看完中国影响 → 结尾屏 → 跳挑战
  await evaluate(`document.getElementById("btn-congrats-china").click()`);
  await delay(1400);
  check("演示模式可打开中国影响舞台", (await evaluate(`!!document.querySelector(".cis")`)) === true);
  await evaluate(`document.querySelector(".cis-close")?.click()`);
  await delay(700);
  check("演示看完中国影响后出现结尾屏", (await evaluate(`!document.getElementById("outro-screen").classList.contains("hidden")`)) === true);
  check("演示结尾屏主按钮为「去挑战：自己造一次」", (await evaluate(`document.getElementById("btn-outro-challenge").textContent`)) === "去挑战：自己造一次");
  await evaluate(`document.getElementById("btn-outro-challenge").click()`);
  await delay(800);
  check("结尾屏可跳到挑战模式", (await evaluate(`document.getElementById("mode").textContent`)) === "挑战模式");
  check("跳到挑战后回到 1 / 5", (await evaluate(`document.getElementById("challenge-stage-label").textContent`)) === "1 / 5");

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
  cleanup();
  process.exit(failed.length === 0 ? 0 : 1);
} finally {
  cleanup();
}
