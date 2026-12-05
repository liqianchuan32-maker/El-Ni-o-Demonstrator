import { DEMO_WIND, SCENARIO_INIT, simulate, smooth3, type MonthPoint } from "./core/model.ts";
import { judgeRun } from "./core/challenge.ts";
import { drawScene, type Viewport } from "./scene/pacific.ts";
import { drawChart } from "./ui/chart.ts";
import { OBSERVED_2026, RECORD_HIGH } from "./data/oni.ts";
import { CONTENT } from "./data/content.ts";
import { mountDiscoveryCard } from "./components/DiscoveryCard.ts";

import "./style.css";
import "./components/DiscoveryCard.css";

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`缺少元素 #${id}`);
  return node as T;
}

const sceneCanvas = el<HTMLCanvasElement>("scene");
const chartCanvas = el<HTMLCanvasElement>("chart");
const monthEl = el<HTMLSpanElement>("month");
const indexEl = el<HTMLDivElement>("index");
const statusEl = el<HTMLDivElement>("status");
const windbarEl = el<HTMLSpanElement>("windbar");
const playBtn = el<HTMLButtonElement>("btn-play");
const resetBtn = el<HTMLButtonElement>("btn-reset");
const speedBtn = el<HTMLButtonElement>("btn-speed");
const cardBtn = el<HTMLButtonElement>("btn-card");
const resultCard = el<HTMLDivElement>("result-card");
const resultTitle = el<HTMLDivElement>("result-title");
const resultNote = el<HTMLParagraphElement>("result-note");
const countEl = el<HTMLSpanElement>("discovery-count");
const listEl = el<HTMLUListElement>("discovery-list");
const debugEl = el<HTMLDivElement>("debug");
const cardLayer = el<HTMLDivElement>("card-layer");

const MONTH_RATE = 0.8; // 月/秒

const points: MonthPoint[] = simulate(DEMO_WIND.length, (i) => DEMO_WIND[i] ?? 0, SCENARIO_INIT);
const smoothed = smooth3(points);

let cursor = 0;
let partial = 0;
let playing = true;
let speed = 1;
let lastTs = 0;
let discovered = 0;
let judged = false;
let cardMounted = false;
let showObserved = true;

let sceneCtx: CanvasRenderingContext2D | null = null;
let chartCtx: CanvasRenderingContext2D | null = null;
let sceneView: Viewport = { width: 1, height: 1 };
let chartView: Viewport = { width: 1, height: 1 };

function fitCanvas(canvas: HTMLCanvasElement, view: Viewport): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  view.width = w;
  view.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器不支持 2D canvas");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function fitAll(): void {
  sceneCtx = fitCanvas(sceneCanvas, sceneView);
  chartCtx = fitCanvas(chartCanvas, chartView);
}

function formatIndex(t: number): string {
  const sign = t >= 0 ? "+" : "−";
  return `${sign}${Math.abs(t).toFixed(1)}`;
}

function statusFor(t: number, wind: number): string {
  if (wind > 0.7) return "西风暴发：暖水正在被推向东太平洋";
  if (t > 2.2) return "正反馈全速运转：海温还在自我加速";
  if (t > 1.0) return "暖水东移，海温快速上升";
  if (t > 0.3) return "跷跷板开始倾斜：东太平洋变暖";
  if (t < -0.3) return "拉尼娜尾声：东太平洋偏冷，暖水在西边堆积";
  return "信风正常 · 暖水在太平洋西部";
}

function updateHud(t: number, wind: number, label: string): void {
  monthEl.textContent = label;
  indexEl.innerHTML = `${formatIndex(t)}<span class="unit">°C</span>`;
  windbarEl.style.width = `${Math.round(Math.min(1, Math.max(0, (wind + 0.3) / 1.5)) * 100)}%`;
  statusEl.textContent = statusFor(t, wind);
}

function showResult(): void {
  if (judged) return;
  judged = true;
  const r = judgeRun({ months: points, wwbCount: 2 });
  resultCard.classList.remove("hidden");
  resultTitle.textContent = `复刻结果 · ${r.grade} 档`;
  resultTitle.style.color = r.grade === "S" ? "#34d399" : r.grade === "A" ? "#fbbf24" : "#f87171";
  resultNote.textContent = r.note;
}

function reset(): void {
  cursor = 0;
  partial = 0;
  playing = true;
  judged = false;
  resultCard.classList.add("hidden");
  playBtn.textContent = "⏸ 暂停";
}

function togglePlay(): void {
  if (cursor >= points.length - 1 && !playing) {
    reset();
    return;
  }
  playing = !playing;
  playBtn.textContent = playing ? "⏸ 暂停" : "▶ 播放";
}

function collectCard(): void {
  if (cardMounted) return;
  cardMounted = true;
  const card = CONTENT.discoveries[0];
  const handle = mountDiscoveryCard(cardLayer, {
    card,
    onCollected: () => {
      discovered += 1;
      countEl.textContent = `${discovered} / ${CONTENT.discoveries.length}`;
      listEl.querySelector(`[data-id="${card.id}"]`)?.classList.add("done");
    },
  });
  handle.show();
}

playBtn.addEventListener("click", togglePlay);
resetBtn.addEventListener("click", reset);
speedBtn.addEventListener("click", () => {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
  speedBtn.textContent = `${speed}×`;
});
cardBtn.addEventListener("click", collectCard);

document.addEventListener("keydown", (e) => {
  if (e.key === " ") {
    e.preventDefault();
    togglePlay();
  } else if (e.key.toLowerCase() === "r") {
    reset();
  } else if (e.key === "ArrowRight") {
    playing = false;
    playBtn.textContent = "▶ 播放";
    cursor = Math.min(points.length - 1, cursor + 1);
    partial = 0;
  } else if (/^[1-5]$/.test(e.key)) {
    const jump = [0, 6, 9, 12, 14][Number(e.key) - 1];
    cursor = jump;
    partial = 0;
  } else if (e.key.toLowerCase() === "o") {
    showObserved = !showObserved;
  } else if (e.key.toLowerCase() === "d") {
    debugEl.classList.toggle("hidden");
  }
});

// 截图/演示用：支持 #m=12 跳到某个月、#paused 暂停
function applyHash(): void {
  const params = new URLSearchParams(location.hash.replace(/^#/, ""));
  const raw = params.get("m");
  if (raw === null) return;
  const target = Number(raw);
  if (!Number.isFinite(target)) return;
  cursor = Math.min(points.length - 1, Math.max(0, Math.floor(target)));
  partial = 0;
  if (params.has("paused") || cursor === points.length - 1) {
    playing = false;
    playBtn.textContent = "▶ 播放";
  }
  if (cursor === points.length - 1) showResult();
}

window.addEventListener("resize", fitAll);

function frame(ts: number): void {
  const dt = Math.min((ts - lastTs) / 1000, 0.1);
  lastTs = ts;

  if (playing) {
    partial += dt * MONTH_RATE * speed;
    while (partial >= 1) {
      partial -= 1;
      if (cursor < points.length - 1) {
        cursor += 1;
      } else {
        cursor = points.length - 1;
        partial = 0;
        playing = false;
        playBtn.textContent = "▶ 播放";
        showResult();
        break;
      }
    }
  }

  const cur = points[cursor];
  const next = points[Math.min(cursor + 1, points.length - 1)];
  const state = {
    t: cur.t + (next.t - cur.t) * partial,
    h: cur.h + (next.h - cur.h) * partial,
    wind: cur.wind + (next.wind - cur.wind) * partial,
    time: ts / 1000,
  };

  if (sceneCtx) drawScene(sceneCtx, sceneView, state);
  if (chartCtx) {
    drawChart(chartCtx, chartView, points, cursor + partial, {
      observed: OBSERVED_2026,
      smoothed,
      record: RECORD_HIGH,
      showObserved,
    });
  }

  updateHud(state.t, state.wind, cur.label);
  debugEl.textContent = [
    `cursor = ${cursor}  partial = ${partial.toFixed(2)}`,
    `t = ${state.t.toFixed(2)}  h = ${state.h.toFixed(2)}  wind = ${state.wind.toFixed(2)}`,
    `playing = ${playing}  speed = ${speed}×`,
  ].join("\n");

  requestAnimationFrame(frame);
}

applyHash();
fitAll();
requestAnimationFrame((ts) => {
  lastTs = ts;
  frame(ts);
});
