/**
 * T11 集成联调冒烟清单（真浏览器 CDP，覆盖"开场→演示→恭喜→中国影响→结尾→挑战/证书"整条链路）。
 * 运行：node tools/verify-t11.mjs
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PAGE = "file:///C:/Users/10115/Desktop/南理工黑客松大赛/dist/index.html";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9377;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const checks = [];
const exceptions = [];
const downloads = [];
let downloadDir = "";

function record(name, ok, detail = "") {
  checks.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const edge = spawn(EDGE, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
  "--window-size=1600,900", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${tmpdir().replace(/\\/g, "/")}/edge-t11-verify`, "about:blank",
], { stdio: "ignore" });

async function wsUrl() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((target) => target.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* retry */ }
    await sleep(150);
  }
  throw new Error("no CDP target");
}

const ws = new WebSocket(await wsUrl());
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    return;
  }
  if (message.method === "Runtime.exceptionThrown") {
    exceptions.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text);
  }
  if (message.method === "Page.javascriptDialogOpening") {
    void send("Page.handleJavaScriptDialog", { accept: true, promptText: "集成测试" }).catch(() => {});
  }
  if (message.method === "Browser.downloadWillBegin") downloads.push(message.params.suggestedFilename);
};

function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  return result.result?.value;
}
async function visible(selector) {
  return evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); return !!el && !el.classList.contains("hidden"); })()`);
}
async function text(selector) {
  return evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent?.trim() ?? ""`);
}
async function click(selector) {
  const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`click target missing: ${selector}`);
  await sleep(180);
}
async function waitFor(predicate, timeoutMs = 12000, step = 150) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return true;
    await sleep(step);
  }
  return false;
}
async function noBackgroundInert() {
  return evaluate(`(() => {
    const app = document.getElementById("app");
    for (const child of Array.from(app.children)) {
      if (child.id === "card-layer") continue; // 舞台容器自身管理 inert 生命周期
      if (child.hasAttribute("inert")) return false;
    }
    return true;
  })()`);
}
async function goto(hash, wait = 1800) {
  await send("Page.navigate", { url: `${PAGE}?r=${Date.now()}${hash}` });
  await sleep(wait);
}
async function setSpeed(times) {
  for (let i = 0; i < times; i++) await click("#btn-speed");
}
async function finishChallenge(values) {
  for (const value of values) {
    await evaluate(`document.querySelector('[data-choice="${value}"]')?.click()`);
    await sleep(160);
  }
}

try {
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Browser.setDownloadBehavior", { behavior: "allow", eventsEnabled: true, downloadPath: "" }).catch(() => {});
  downloadDir = mkdtempSync(join(tmpdir(), "t11-download-"));
  await send("Browser.setDownloadBehavior", { behavior: "allow", eventsEnabled: true, downloadPath: downloadDir }).catch(() => {});

  // ---------- A. 开场 → 演示 → 恭喜 → 中国影响 → 结尾 → 再看一遍 ----------
  await goto("", 2600); // 无 hash 才会默认展示开场屏（bootHash === "" 时才 showIntro）
  record("A1 开场屏默认可见", await waitFor(async () => (await visible("#intro-screen")) === true, 5000));
  await click("#btn-intro-start");
  record("A2 开场后过渡卡出现", await visible("#bridge-layer"));
  record(
    "A3 过渡后进入演示且时间轴回到起点",
    await waitFor(async () => (await visible("#intro-screen")) === false && (await text("#month")) === "2025-10", 4000),
    `month=${await text("#month")}`
  );
  record("A4 进入演示无背景 inert 残留", await noBackgroundInert());
  await setSpeed(2);
  const demoCongrats = await waitFor(async () => visible("#congrats-layer"), 15000);
  record("A5 演示自然播完弹出现场恭喜窗", demoCongrats);
  record("A6 演示恭喜窗标题正确", (await text("#congrats-title")) === "这就是史上最强的厄尔尼诺。");
  record("A7 演示恭喜窗只有单个 CTA（无退出按钮）", (await visible("#btn-congrats-exit")) === false);
  await click("#btn-congrats-china");
  record("A8 恭喜窗 CTA 打开中国影响舞台", await waitFor(async () => (await evaluate(`!!document.querySelector(".cis")`)) === true, 4000));
  await evaluate(`document.querySelector(".cis-close")?.click()`);
  record("A9 关闭舞台后进入结尾屏", await waitFor(async () => visible("#outro-screen"), 3000));
  record("A10 结尾屏焦点在首个按钮", await waitFor(async () => (await evaluate(`document.activeElement?.id ?? ""`)) === "btn-outro-challenge", 3000), `active=${await evaluate(`document.activeElement?.id ?? ""`)}`);
  record("A11 演示结尾屏按钮文案（去挑战/再看一遍）", (await text("#btn-outro-challenge")).includes("去挑战") && (await text("#btn-outro-replay")) === "再看一遍");
  record("A12 舞台关闭后结尾屏出现且舞台已销毁", await waitFor(async () => (await visible("#outro-screen")) && (await evaluate(`!!document.querySelector(".cis")`)) === false, 4000));
  await click("#btn-outro-replay");
  record(
    "A13 结尾屏「再看一遍」回到演示起点并自动播放",
    await waitFor(async () => (await visible("#outro-screen")) === false && (await text("#month")) === "2025-10" && (await text("#btn-play")) === "⏸ 暂停", 4000),
    `month=${await text("#month")} play=${await text("#btn-play")}`
  );
  record("A14 重播后结果卡/恭喜窗已收起", (await visible("#result-card")) === false && (await visible("#congrats-layer")) === false);
  record("A15 结尾屏关闭后背景 inert 已恢复", await waitFor(noBackgroundInert, 4000));

  // ---------- B. 结尾屏 → 挑战 → F1 失败 → 重试 → S → 双按钮 / 退出并领取证书 ----------
  await click("#btn-outro-challenge");
  record(
    "B1 结尾屏「去挑战」进入挑战 1/5",
    await waitFor(async () => (await visible("#challenge-panel")) === true && (await text("#challenge-stage-label")) === "1 / 5", 4000),
    `stage=${await text("#challenge-stage-label")}`
  );
  await finishChallenge(["strong", "hold", "fire", "onTime", "maintain"]);
  record("B2 F1 失败路径出结果页且判 B", (await text("#challenge-grade")) === "B", `grade=${await text("#challenge-grade")}`);
  record("B3 失败结果页无「看看中国影响」", (await visible("#btn-challenge-china")) === false);
  record("B4 失败重试按钮文案「回到最近决策点」", (await text("#btn-challenge-retry")).includes("回到最近决策点"));
  await click("#btn-challenge-retry");
  record("B5 重试回到失败对应决策点", (await text("#challenge-stage-label")) === "2 / 5", `stage=${await text("#challenge-stage-label")}`);
  await finishChallenge(["open", "fire", "onTime", "maintain"]);
  record("B6 重试后复刻成功判 S", (await text("#challenge-grade")) === "S", `grade=${await text("#challenge-grade")}`);
  record("B7 挑战成功弹出恭喜窗", await waitFor(async () => visible("#congrats-layer"), 4000));
  record("B8 挑战恭喜窗双按钮（看看中国影响 + 退出并领取证书）", (await visible("#btn-congrats-china")) && (await visible("#btn-congrats-exit")));
  downloads.length = 0;
  await click("#btn-congrats-exit");
  record("B9 退出并领取证书后回到演示模式", await waitFor(async () => (await text("#mode")) === "演示模式", 4000), `mode=${await text("#mode")}`);
  record("B10 退出后恭喜窗收起", (await visible("#congrats-layer")) === false);
  const exitState = await evaluate(`JSON.stringify({month:document.getElementById("month")?.textContent, play:document.getElementById("btn-play")?.textContent, outro:!document.getElementById("outro-screen")?.classList.contains("hidden")})`);
  record("B9b 退出证书后演示回到可继续状态（2025-10 播放中）", await waitFor(async () => (await text("#month")) === "2025-10" && (await text("#btn-play")) === "⏸ 暂停", 3000), exitState);
  const downloaded = await waitFor(() => downloads.length > 0, 5000);
  let pngSize = 0;
  const pngReady = await waitFor(() => {
    try {
      const files = readdirSync(downloadDir).filter((name) => name.endsWith(".png"));
      const max = files.reduce((acc, name) => Math.max(acc, statSync(join(downloadDir, name)).size), 0);
      pngSize = max;
      return max > 10_000;
    } catch {
      return false;
    }
  }, 5000);
  record("B11 证书 PNG 已触发下载且非空", downloaded && pngReady, `size=${pngSize}`);
  record("B12 退出证书后无背景 inert 残留", await noBackgroundInert());

  // ---------- C. 挑战 → 中国影响 → 结尾屏（挑战版）→ 再挑战一次 / 回到演示 ----------
  await click("#btn-mode");
  record("C1 切到沙盒再回演示可用", await waitFor(async () => (await text("#mode")) === "沙盒模式", 3000));
  await click("#btn-mode");
  await click("#btn-challenge");
  record("C2 顶部「挑战」进入挑战", await waitFor(async () => (await text("#mode")) === "挑战模式", 3000));
  await finishChallenge(["strong", "open", "fire", "onTime", "maintain"]);
  record("C3 挑战成功（S）", (await text("#challenge-grade")) === "S");
  await click("#btn-congrats-china");
  await waitFor(async () => (await evaluate(`!!document.querySelector(".cis")`)) === true, 4000);
  await evaluate(`document.querySelector(".cis-close")?.click()`);
  record("C4 挑战版结尾屏按钮文案（再挑战一次/回到演示）", await waitFor(async () => (await text("#btn-outro-challenge")) === "再挑战一次" && (await text("#btn-outro-replay")) === "回到演示", 4000));
  await click("#btn-outro-challenge");
  record(
    "C5 结尾屏「再挑战一次」重置到 1/5",
    await waitFor(async () => (await visible("#challenge-panel")) === true && (await text("#challenge-stage-label")) === "1 / 5", 4000),
    `stage=${await text("#challenge-stage-label")}`
  );
  await click("#btn-challenge");
  record("C6 回到演示模式", await waitFor(async () => (await text("#mode")) === "演示模式", 3000));

  // ---------- E. 直接重载进挑战 → 成功后 CTA → 关闭舞台 → 挑战版结尾屏 ----------
  await goto("#challenge", 2600);
  record("E1 重载进 #challenge 停在 1/5", await waitFor(async () => (await text("#challenge-stage-label")) === "1 / 5", 5000), `stage=${await text("#challenge-stage-label")}`);
  await finishChallenge(["strong", "open", "fire", "onTime", "maintain"]);
  record("E2 重载态挑战成功判 S", (await text("#challenge-grade")) === "S", `grade=${await text("#challenge-grade")}`);
  record("E3 重载态挑战成功弹出恭喜窗", await waitFor(async () => visible("#congrats-layer"), 4000));
  await click("#btn-congrats-china");
  record("E4 重载态 CTA 打开中国影响舞台", await waitFor(async () => (await evaluate(`!!document.querySelector(".cis")`)) === true, 4000));
  await evaluate(`document.querySelector(".cis-close")?.click()`);
  record("E5 关闭舞台后进入挑战版结尾屏", await waitFor(async () => (await visible("#outro-screen")) && (await text("#btn-outro-challenge")) === "再挑战一次", 4000));
  await click("#btn-outro-replay");
  record("E6 挑战版结尾屏「回到演示」可用", await waitFor(async () => (await text("#mode")) === "演示模式" && (await visible("#outro-screen")) === false, 4000), `mode=${await text("#mode")}`);

  // ---------- D. 结尾屏直接领取证书 ----------
  await goto("#ending", 1500);
  downloads.length = 0;
  await click("#btn-outro-cert");
  await sleep(1200);
  const certDl = downloads.length > 0;
  record("D1 结尾屏「领取我的探索证书」可触发下载", certDl, downloads.join(","));
  record("D2 全程无未捕获异常", exceptions.length === 0, exceptions.slice(0, 2).join(" | "));
} finally {
  ws.close();
  edge.kill();
}

const failed = checks.filter((check) => !check.ok);
console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}  (${checks.length} checks)`);
process.exit(failed.length === 0 ? 0 : 1);
