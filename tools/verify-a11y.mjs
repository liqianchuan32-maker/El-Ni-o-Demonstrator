import { spawn } from "node:child_process";

const PAGE = "file:///C:/Users/10115/Desktop/南理工黑客松大赛/dist/index.html";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9360;
const checks = [];
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(name, ok, detail = "") {
  checks.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const edge = spawn(EDGE, [
  "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
  "--window-size=1600,900", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${process.env.TEMP.replace(/\\/g, "/")}/edge-a11y-verify`, "about:blank",
], { stdio: "ignore" });

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* retry */ }
    await sleep(200);
  }
  throw new Error("no CDP target");
}

const ws = new WebSocket(await wsUrl());
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const message = JSON.parse(ev.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    message.error ? reject(new Error(message.error.message)) : resolve(message.result);
  } else if (message.method === "Runtime.exceptionThrown") {
    errors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text);
  }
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
async function key(typeKey) {
  const map = {
    Tab: { key: "Tab", code: "Tab", vk: 9 },
    Enter: { key: "Enter", code: "Enter", vk: 13, text: "\r" },
    Escape: { key: "Escape", code: "Escape", vk: 27 },
    R: { key: "r", code: "KeyR", vk: 82, text: "r" },
    Num2: { key: "2", code: "Digit2", vk: 50, text: "2" },
  };
  const k = map[typeKey];
  await send("Input.dispatchKeyEvent", {
    type: k.text ? "keyDown" : "rawKeyDown",
    key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk,
    ...(k.text ? { text: k.text } : {}),
  });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk });
  await sleep(90);
}
async function activeId() {
  return evaluate(`document.activeElement instanceof HTMLElement ? (document.activeElement.id || document.activeElement.className) : "NONE"`);
}
async function insideVisible(selector) {
  return evaluate(`(() => { const layer = document.querySelector(${JSON.stringify(selector)}); return !!layer && !layer.classList.contains("hidden"); })()`);
}
async function tabTrap(selector, times, shift = false) {
  const seen = [];
  for (let i = 0; i < times; i++) {
    if (shift) { await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: 8 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: 8 }); }
    else { await key("Tab"); }
    const info = await evaluate(`(() => { const layer = document.querySelector(${JSON.stringify(selector)}); const a = document.activeElement; return { id: a instanceof HTMLElement ? (a.id || a.className || a.tagName) : "NONE", inside: !!layer && layer.contains(a) }; })()`);
    seen.push(info);
  }
  return seen;
}
async function goto(hash, wait = 1800) {
  await send("Page.navigate", { url: `${PAGE}?r=${Date.now()}${hash}` });
  await sleep(wait);
}

try {
  await send("Runtime.enable");
  await send("Page.enable");

  // ---------- A. 开场屏：焦点陷阱 + 背景 inert ----------
  await goto("");
  check("开场屏默认可见", await insideVisible("#intro-screen"));
  check("开场屏初始焦点在首个按钮", (await activeId()) === "btn-intro-start", `active=${await activeId()}`);
  check("背景主按钮已 inert", await evaluate(`!!document.getElementById("btn-play").closest("[inert]")`));
  const introTabs = await tabTrap("#intro-screen", 6);
  check("开场屏 Tab 6 次均不逃逸", introTabs.every((t) => t.inside), introTabs.map((t) => t.id).join(" → "));
  const introBackTabs = await tabTrap("#intro-screen", 4, true);
  check("开场屏 Shift+Tab 不逃逸", introBackTabs.every((t) => t.inside), introBackTabs.map((t) => t.id).join(" → "));
  const modeBefore = await evaluate(`document.getElementById("mode").textContent`);
  await evaluate(`document.getElementById("btn-play").focus()`);
  const afterForce = await activeId();
  await key("Enter");
  await sleep(300);
  const modeAfter = await evaluate(`document.getElementById("mode").textContent`);
  check("背景按钮无法被程序聚焦", afterForce !== "btn-play", `active=${afterForce}`);
  check("开场屏打开时 Enter 不会误切挑战模式", modeAfter === modeBefore, `mode=${modeAfter}`);

  // ---------- B. 结尾屏：焦点陷阱 ----------
  await goto("#ending");
  check("结尾屏可见", await insideVisible("#outro-screen"));
  const outroTabs = await tabTrap("#outro-screen", 6);
  check("结尾屏 Tab 6 次均不逃逸", outroTabs.every((t) => t.inside), outroTabs.map((t) => t.id).join(" → "));
  check("结尾屏背景已 inert", await evaluate(`!!document.getElementById("btn-play").closest("[inert]")`));

  // ---------- C. 从中国影响舞台返回结尾屏：焦点回到层内、inert 解除 ----------
  await goto("#challenge", 2200);
  for (const value of ["strong", "open", "fire", "onTime", "maintain"]) {
    await evaluate(`document.querySelector('[data-choice="${value}"]')?.click()`);
    await sleep(180);
  }
  await sleep(500);
  check("挑战成功弹出恭喜窗", await insideVisible("#congrats-layer"));
  await evaluate(`document.getElementById("btn-congrats-china").click()`);
  await sleep(1400);
  check("舞台已打开", await evaluate(`!!document.querySelector(".cis")`));
  // 舞台内按数字键不应穿透时间轴
  const monthBefore = await evaluate(`document.getElementById("month")?.textContent ?? ""`);
  await key("Num2");
  await sleep(250);
  const monthAfterDigit = await evaluate(`document.getElementById("month")?.textContent ?? ""`);
  await key("R");
  await sleep(250);
  const monthAfterR = await evaluate(`document.getElementById("month")?.textContent ?? ""`);
  check("舞台打开时数字键不穿透时间轴", monthAfterDigit === monthBefore, `${monthBefore} → ${monthAfterDigit}`);
  check("舞台打开时 R 不重置时间轴", monthAfterR === monthBefore, `${monthBefore} → ${monthAfterR}`);
  // 关闭舞台 → 结尾屏
  await key("Escape");
  await sleep(900);
  check("关闭舞台后结尾屏可见", await insideVisible("#outro-screen"));
  check("结尾屏未被舞台 inert 卡住", await evaluate(`!document.getElementById("outro-screen").hasAttribute("inert")`));
  const focusAfterClose = await activeId();
  check("关闭舞台后焦点回到结尾屏按钮", focusAfterClose === "btn-outro-challenge", `active=${focusAfterClose}`);
  check("焦点确实在结尾屏内", await evaluate(`document.getElementById("outro-screen").contains(document.activeElement)`));

  // ---------- D. 恭喜窗：焦点陷阱 ----------
  await goto("#demo", 1600);
  // 4× 播完（15 个月 / 0.8 月/秒 ≈ 18.75s，4× 约 4.7s）
  for (let i = 0; i < 2; i++) { await evaluate(`document.getElementById("btn-speed").click()`); await sleep(80); }
  const speedText = await evaluate(`document.getElementById("btn-speed").textContent`);
  check("演示已切到 4×", speedText === "4×", `speed=${speedText}`);
  let congratsVisible = false;
  for (let i = 0; i < 40; i++) {
    await sleep(400);
    congratsVisible = await insideVisible("#congrats-layer");
    if (congratsVisible) break;
  }
  check("演示播完弹出恭喜窗", congratsVisible);
  const congratsTabs = await tabTrap("#congrats-layer", 5);
  check("恭喜窗 Tab 5 次均不逃逸", congratsTabs.every((t) => t.inside), congratsTabs.map((t) => t.id).join(" → "));

  check("页面无未捕获异常", errors.length === 0, errors.slice(0, 2).join(" | "));
} finally {
  ws.close();
  edge.kill();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${failed.length === 0 ? "ALL PASS" : `${failed.length} FAILED`}  (${checks.length} checks)`);
process.exit(failed.length === 0 ? 0 : 1);
