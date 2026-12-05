// T6b 预览页脚本：滑块 / 1s 推近拉远 / 4 个区域高亮切换 / URL 定点截图。
import { createChinaView } from "../src/scene/china-view.ts";

const REGION_NAMES = ["中国中东部", "中国南方", "中国大部", "中国东部"] as const;
type RegionName = (typeof REGION_NAMES)[number];
const DURATION_MS = 1000;

function isRegionName(value: string | null): value is RegionName {
  return value !== null && (REGION_NAMES as readonly string[]).includes(value);
}

const canvas = document.querySelector<HTMLCanvasElement>("#scene");
const stage = document.querySelector<HTMLElement>("#stage");
const slider = document.querySelector<HTMLInputElement>("#progress");
const progressValue = document.querySelector<HTMLOutputElement>("#progress-value");
const stateLine = document.querySelector<HTMLElement>("#state");
const fpsLine = document.querySelector<HTMLElement>("#fps");
const zoomIn = document.querySelector<HTMLButtonElement>("#zoom-in");
const zoomOut = document.querySelector<HTMLButtonElement>("#zoom-out");
const clearRegion = document.querySelector<HTMLButtonElement>("#clear-region");
const regionButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("button[data-region]"));

if (
  !canvas ||
  !stage ||
  !slider ||
  !progressValue ||
  !stateLine ||
  !fpsLine ||
  !zoomIn ||
  !zoomOut ||
  !clearRegion
) {
  throw new Error("预览页缺少必需的 DOM 节点");
}

const qualityParam = new URLSearchParams(window.location.search).get("quality");
const view = createChinaView(canvas, qualityParam === "low" ? { quality: "low" } : undefined);

let progress = 0;
let activeRegion: RegionName | null = null;
let animation: { from: number; to: number; startedAt: number } | null = null;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function refreshUI(): void {
  const percent = Math.round(progress * 100);
  slider.value = String(percent);
  progressValue.textContent = `${percent}%`;
  stateLine.textContent = activeRegion
    ? `progress ${percent}% · 高亮「${activeRegion}」`
    : `progress ${percent}% · 无高亮`;
  for (const button of regionButtons) {
    const pressed = button.dataset.region === activeRegion;
    button.classList.toggle("active", pressed);
    button.setAttribute("aria-pressed", pressed ? "true" : "false");
  }
}

function setProgress(next: number): void {
  progress = clamp01(next);
  refreshUI();
}

function setRegion(region: string | null): void {
  activeRegion = isRegionName(region) ? region : null;
  if (activeRegion) {
    view.highlightRegion(activeRegion);
  } else {
    view.clearHighlight();
  }
  refreshUI();
}

function fit(): void {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width > 0 ? rect.width : window.innerWidth;
  const height = rect.height > 0 ? rect.height : window.innerHeight;
  view.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));
  view.draw(progress);
}

function animateTo(target: number): void {
  animation = { from: progress, to: clamp01(target), startedAt: performance.now() };
}

slider.addEventListener("input", () => {
  animation = null;
  setProgress(Number(slider.value) / 100);
});
zoomIn.addEventListener("click", () => animateTo(1));
zoomOut.addEventListener("click", () => animateTo(0));
clearRegion.addEventListener("click", () => setRegion(null));
for (const button of regionButtons) {
  button.addEventListener("click", () => {
    const name = button.dataset.region ?? null;
    setRegion(name === activeRegion ? null : name);
  });
}

let frames = 0;
let fpsStartedAt = performance.now();

function tick(now: number): void {
  if (animation) {
    const t = clamp01((now - animation.startedAt) / DURATION_MS);
    setProgress(animation.from + (animation.to - animation.from) * easeInOutCubic(t));
    if (t >= 1) animation = null;
  }
  view.draw(progress);
  frames += 1;
  const elapsed = now - fpsStartedAt;
  if (elapsed >= 500) {
    fpsLine.textContent = `${Math.round((frames * 1000) / elapsed)} fps`;
    frames = 0;
    fpsStartedAt = now;
  }
  requestAnimationFrame(tick);
}

function applyHash(): void {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  // clean=1：隐藏左上玩法卡与右下代码卡，方便截图（controls 保留）
  if (params.get("clean") === "1"
    || new URLSearchParams(window.location.search).get("clean") === "1") {
    document.querySelectorAll<HTMLElement>(".hint, .code").forEach((el) => {
      el.style.display = "none";
    });
  }
  const rawProgress = params.get("p");
  if (rawProgress !== null && rawProgress.trim() !== "" && Number.isFinite(Number(rawProgress))) {
    setProgress(Number(rawProgress));
  }
  const rawRegion = params.get("region");
  if (rawRegion) setRegion(rawRegion);
}

applyHash();
refreshUI();
fit();
window.addEventListener("resize", fit);
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(() => fit()).observe(stage);
}
// 供无头浏览器验证 / 截图使用（预览页专用，不参与主流程）
Object.assign(window, {
  __t6b: {
    setProgress,
    setRegion,
    view, // 预览页调试/基准测试用（主流程不要依赖）
    getState: () => ({ progress, activeRegion }),
  },
});
requestAnimationFrame(tick);
