// T8 渲染/沙盒冒烟测试：Edge headless + CDP 真实运行 dist/index.html。
// 覆盖：高画质 60fps、低画质 30fps 绘制上限、弱机自动降级、沙盒推进与发现卡触发。
// 用法：npm run build && npm run verify:t8

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const ROOT = resolve(import.meta.dirname, "..");
const PAGE = "file:///" + join(ROOT, "dist", "index.html").replace(/\\/g, "/");
const PORT = 9334;
const PROFILE = join(process.env.TEMP ?? "C:/Windows/Temp", `edge-verify-t8-${Date.now()}`);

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
  `${PAGE}#m=14&paused`,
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

const readStats = () => evaluate(`window.__t8Stats ?? null`);
const sceneLitExpr = `(() => {
  const canvas = document.getElementById("scene");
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
  await send("Page.navigate", { url: `${PAGE}#m=14&paused` });
  await delay(2500);

  const high = await readStats();
  const highLit = await evaluate(sceneLitExpr);
  check("高画质档位", high?.quality === "high", `quality=${high?.quality}`);
  check("高画质 60fps", high?.fps >= 50, `fps=${high?.fps?.toFixed(1)}`);
  check("场景单帧 < 12ms", high?.sceneMs < 12, `scene=${high?.sceneMs?.toFixed(2)}ms`);
  check("场景画布非空", highLit > 1000, `lit=${highLit}`);

  const beforeLow = await readStats();
  await evaluate(`window.__t8SetQuality?.("low", "forced")`);
  await delay(1500);
  const low = await readStats();
  const deltaDraws = low.draws - beforeLow.draws;
  const deltaFrames = low.frames - beforeLow.frames;
  const lowRatio = deltaFrames > 0 ? deltaDraws / deltaFrames : 0;
  check("低画质档位", low.quality === "low", `quality=${low.quality}`);
  check("低画质 30fps 绘制上限", lowRatio > 0.3 && lowRatio < 0.7, `draw ratio=${lowRatio.toFixed(3)}`);
  const lowLit = await evaluate(sceneLitExpr);
  check("低画质画面仍有内容", lowLit > 1000, `lit=${lowLit}`);

  await evaluate(`window.__t8SetQuality?.("high", "forced")`);
  await send("Page.navigate", { url: `${PAGE}#sandbox` });
  await delay(1200);
  const sandboxVisible = await evaluate(`!document.getElementById("sandbox-panel").classList.contains("hidden")`);
  check("沙盒面板可见", sandboxVisible);

  await evaluate(`(() => {
    const slider = document.getElementById("wind-slider");
    slider.value = "0.9";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  for (let i = 0; i < 4; i++) {
    await evaluate(`document.getElementById("btn-step").click()`);
    await delay(180);
  }
  await evaluate(`document.getElementById("btn-wwb").click()`);
  await delay(700);

  const debug = await evaluate(`document.getElementById("debug").textContent`);
  const sandboxMonth = await evaluate(`document.getElementById("month").textContent`);
  const discoveryCount = await evaluate(`document.getElementById("discovery-count").textContent`);
  const doneCount = await evaluate(`document.querySelectorAll("#discovery-list li.done").length`);
  const cardVisible = await evaluate(`Boolean(document.querySelector(".discovery-card.show"))`);
  const inventory = await evaluate(`document.getElementById("inventory-value").textContent`);
  check("沙盒推进 5 个月", debug.includes("sandbox = 7 月"), debug.split("\n")[0]);
  check("沙盒月份更新", sandboxMonth === "2026-04", `month=${sandboxMonth}`);
  check("暖水库存更新", inventory !== "0.58", `h=${inventory}`);
  check("发现卡自动触发", Number.parseInt(discoveryCount, 10) >= 1, `count=${discoveryCount}`);
  check("发现清单同步点亮", doneCount >= 1, `done=${doneCount}`);
  check("发现卡片可见", cardVisible);

  const shot = await send("Page.captureScreenshot", { format: "png" });
  mkdirSync(join(ROOT, "output"), { recursive: true });
  writeFileSync(join(ROOT, "output", "t8-sandbox.png"), Buffer.from(shot.data, "base64"));
  console.log("screenshot -> output/t8-sandbox.png");

  await send("Emulation.setCPUThrottlingRate", { rate: 20 });
  await evaluate(`window.__t8SetQuality?.("high", "auto")`);
  await delay(8000);
  const auto = await readStats();
  await send("Emulation.setCPUThrottlingRate", { rate: 1 });
  check("弱机自动降级", auto?.quality === "low" && auto?.mode === "auto", `quality=${auto?.quality} mode=${auto?.mode} fps=${auto?.fps?.toFixed(1)}`);

  check("页面无未捕获异常", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}`);
  cleanup();
  process.exit(failed.length === 0 ? 0 : 1);
} finally {
  cleanup();
}
