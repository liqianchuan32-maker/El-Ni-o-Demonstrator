// ============================================================
// T6 独立预览页：直接复用产品组件与内容源（CONTENT.impacts），不另写文案。
// 顶部按钮：显示面板 / 隐藏面板 / 聚焦 china-2；下方打印 onRegionFocus 回调日志。
// 支持 /preview/china-impact.html#card=china-2 自动显示并聚焦（方便截图/演示）。
// ============================================================
import { mountChinaImpact } from "../src/components/ChinaImpactCard.ts";
import { CONTENT } from "../src/data/content.ts";
import "../src/components/ChinaImpactCard.css";

const stage = document.getElementById("stage") as HTMLDivElement;
const statusEl = document.getElementById("panel-status") as HTMLElement;
const closeCountEl = document.getElementById("close-count") as HTMLElement;
const logEl = document.getElementById("log") as HTMLDivElement;

let closeCount = 0;
let logCount = 0;

function appendLog(text: string): void {
  if (logCount === 0) logEl.textContent = "";
  logCount += 1;
  const line = document.createElement("div");
  line.textContent = text;
  logEl.prepend(line);
  while (logEl.childElementCount > 8) logEl.lastElementChild?.remove();
}

function setStatus(text: string): void {
  statusEl.textContent = text;
}

const handle = mountChinaImpact(stage, {
  cards: CONTENT.impacts,
  onClose: () => {
    closeCount += 1;
    closeCountEl.textContent = `onClose: ${closeCount}`;
    setStatus("隐藏");
  },
  onRegionFocus: (region) => {
    appendLog(`onRegionFocus: ${region}`);
  },
});

function showPanel(): void {
  handle.show();
  setStatus("显示");
}

document.getElementById("btn-show")?.addEventListener("click", showPanel);

document.getElementById("btn-hide")?.addEventListener("click", () => {
  handle.hide(); // 已隐藏时重复点不会再次触发 onClose
});

document.getElementById("btn-focus")?.addEventListener("click", () => {
  handle.show();
  handle.focus("china-2");
  setStatus("显示（已聚焦 china-2）");
});

// 支持 #card=china-2：自动显示并聚焦；hash 变化也跟随，方便现场切换演示。
function applyHash(): void {
  const id = new URLSearchParams(location.hash.replace(/^#/, "")).get("card");
  if (!id) return;
  if (!CONTENT.impacts.some((card) => card.id === id)) return;
  handle.show();
  handle.focus(id);
  setStatus(`显示（#card=${id}）`);
}

window.addEventListener("hashchange", applyHash);
applyHash();
