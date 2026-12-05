// T10 四幕主线 UI 冒烟测试：Edge headless + CDP 打开 dist/index.html#story。
// 覆盖：第一幕 → T9 挑战 → 成功（S / A 无失败）后真实档案 → 中国影响 → 收尾；
// 以及失败/带失败卡的 A 不存在「进入真实档案」分支、按钮为「再调一次」。

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const ROOT = resolve(import.meta.dirname, "..");
const PAGE = "file:///" + join(ROOT, "dist", "index.html").replace(/\\/g, "/");
const PORT = 9336;
const PROFILE = join(process.env.TEMP ?? "C:/Windows/Temp", `edge-verify-t10-${Date.now()}`);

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
  `${PAGE}#story`,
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

const clickButton = (scope, text) => evaluate(`(() => {
  const button = [...document.querySelectorAll("${scope} button")].find((item) => item.textContent.includes("${text}"));
  button?.click();
  return Boolean(button);
})()`);
const clickChoice = (value) => evaluate(`(() => {
  const button = document.querySelector('#story-body [data-choice="${value}"]');
  button?.click();
  return Boolean(button);
})()`);
const storyStage = () => evaluate(`document.getElementById("story-stage-label").textContent`);
const storyTitle = () => evaluate(`document.getElementById("story-title").textContent`);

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
  await send("Page.navigate", { url: `${PAGE}#story` });
  await delay(2200);

  check("主线面板可见", await evaluate(`!document.getElementById("story-panel").classList.contains("hidden")`));
  check("第一幕开始", (await storyStage()) === "1 / 4", await storyStage());
  check("第一幕标题", (await storyTitle()).includes("第一幕"), await storyTitle());
  check("第一幕有进入挑战按钮", await clickButton("#story-actions", "进入复刻 2026"));
  await delay(300);
  check("第二幕开始", (await storyTitle()).includes("第二幕"), await storyTitle());

  for (const value of ["strong", "open", "fire", "onTime", "maintain"]) {
    check(`选择 ${value}`, await clickChoice(value));
    await delay(180);
  }
  await delay(500);
  const sGrade = await evaluate(`document.querySelector("#story-body .story-grade")?.textContent ?? ""`);
  check("第二幕挑战成功", sGrade === "S", `grade=${sGrade}`);
  check("成功后出现真实档案入口", await clickButton("#story-actions", "进入真实档案"));
  await delay(500);
  check("第三幕开始", (await storyTitle()).includes("第三幕"), await storyTitle());
  const eventCount = await evaluate(`document.querySelectorAll("#story-body .story-event").length`);
  check("真实档案事件卡", eventCount >= 8, `events=${eventCount}`);

  check("进入中国影响", await clickButton("#story-actions", "进入中国影响"));
  await delay(1200);
  check("第四幕开始", (await storyTitle()).includes("第四幕"), await storyTitle());
  check("T6c 中国影响舞台可见", await evaluate(`Boolean(document.querySelector(".cis.show"))`));
  const impactCount = await evaluate(`document.querySelectorAll(".cis .cis-card").length`);
  check("中国影响 4 张卡", impactCount === 4, `cards=${impactCount}`);

  const shot = await send("Page.captureScreenshot", { format: "png" });
  mkdirSync(join(ROOT, "output"), { recursive: true });
  writeFileSync(join(ROOT, "output", "t10-story.png"), Buffer.from(shot.data, "base64"));
  console.log("screenshot -> output/t10-story.png");

  await evaluate(`document.getElementById("cis-close")?.click()`);
  await delay(800);
  check("T6c 舞台关闭并回主线", (await evaluate(`document.querySelectorAll(".cis").length`)) === 0);
  await delay(500);
  check("收尾阶段", (await storyStage()) === "完成", await storyStage());
  check("发现 4 / 4", (await evaluate(`document.getElementById("discovery-count").textContent`)) === "4 / 4");
  check("证书按钮存在", await evaluate(`[...document.querySelectorAll("#story-actions button")].some((button) => button.textContent.includes("生成证书"))`));
  await evaluate(`(() => {
    window.__certClicked = false;
    window.prompt = () => "测试探索者";
    HTMLAnchorElement.prototype.click = function () { window.__certClicked = true; };
    [...document.querySelectorAll("#story-actions button")].find((button) => button.textContent.includes("生成证书"))?.click();
  })()`);
  await delay(800);
  check("证书导出可触发", await evaluate(`window.__certClicked === true`));

  // A（无失败卡）也算成功：走 A 路线，应出现「进入真实档案」。
  await send("Page.navigate", { url: `${PAGE}?run=a-pass#story` });
  await delay(1800);
  check("A 路线重载到第一幕", (await storyStage()) === "1 / 4", await storyStage());
  check("A 路线进入第二幕", await clickButton("#story-actions", "进入复刻 2026"));
  await delay(250);
  for (const value of ["strong", "open", "fire", "onTime", "slightly"]) {
    await clickChoice(value);
    await delay(160);
  }
  await delay(500);
  const aGrade = await evaluate(`document.querySelector("#story-body .story-grade")?.textContent ?? ""`);
  const aHasForward = await evaluate(`[...document.querySelectorAll("#story-actions button")].some((button) => button.textContent.includes("进入真实档案"))`);
  check("A 路线档位 A", aGrade === "A", `grade=${aGrade}`);
  check("A（无失败）出现真实档案入口", aHasForward);

  // 失败无分支：重新载入主线，走 F4 路线（A 档但带失败卡），不能出现「进入真实档案」。
  await send("Page.navigate", { url: `${PAGE}?run=fail#story` });
  await delay(1800);
  check("失败路径重载到第一幕", (await storyStage()) === "1 / 4", await storyStage());
  check("失败路径进入第二幕", await clickButton("#story-actions", "进入复刻 2026"));
  await delay(250);
  for (const value of ["strong", "open", "fire", "onTime", "weaken"]) {
    await clickChoice(value);
    await delay(160);
  }
  await delay(500);
  const failGrade = await evaluate(`document.querySelector("#story-body .story-grade")?.textContent ?? ""`);
  const hasForward = await evaluate(`[...document.querySelectorAll("#story-actions button")].some((button) => button.textContent.includes("进入真实档案"))`);
  const hasRetry = await evaluate(`[...document.querySelectorAll("#story-actions button")].some((button) => button.textContent.includes("再调一次"))`);
  check("F4 失败档位 A", failGrade === "A", `grade=${failGrade}`);
  check("F4（带失败卡）没有真实档案分支", !hasForward);
  check("F4 后按钮为再调一次", hasRetry);
  check("页面无未捕获异常", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
  cleanup();
  process.exit(failed.length === 0 ? 0 : 1);
} finally {
  cleanup();
}
