import {
  DEMO_WIND,
  SCENARIO_INIT,
  simulate,
  smooth3,
  stepMonth,
  monthLabel,
  type ModelState,
  type MonthPoint,
} from "./core/model.ts";
import { judgeRun } from "./core/challenge.ts";
import {
  CHALLENGE_STEPS,
  chooseChallenge,
  createChallengeSession,
  retryChallenge,
  stageNumber,
  type ChallengeChoiceValue,
  type ChallengeSession,
  type ChallengeStage,
} from "./core/challengeRun.ts";
import { drawScene, type SceneQuality, type Viewport } from "./scene/pacific.ts";
import { drawChart } from "./ui/chart.ts";
import { OBSERVED_2026, RECORD_HIGH } from "./data/oni.ts";
import { CONTENT, INTENSITY_DISCLAIMER, intensityFor } from "./data/content.ts";
import { mountDiscoveryCard, type DiscoveryCardHandle } from "./components/DiscoveryCard.ts";
import { exportCertificatePNG } from "./components/Certificate.ts";
import {
  mountChinaImpactStage,
  type ChinaImpactStageHandle,
} from "./components/ChinaImpactStage.ts";

import "./style.css";
import "./components/DiscoveryCard.css";
import "./components/ChinaImpactStage.css";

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
const resultExtra = el<HTMLParagraphElement>("result-extra");
const countEl = el<HTMLSpanElement>("discovery-count");
const listEl = el<HTMLUListElement>("discovery-list");
const debugEl = el<HTMLDivElement>("debug");
const cardLayer = el<HTMLDivElement>("card-layer");
const modeEl = el<HTMLSpanElement>("mode");
const modeBtn = el<HTMLButtonElement>("btn-mode");
const challengeBtn = el<HTMLButtonElement>("btn-challenge");
const sandboxPanel = el<HTMLElement>("sandbox-panel");
const sandboxClock = el<HTMLSpanElement>("sandbox-clock");
const windSlider = el<HTMLInputElement>("wind-slider");
const windValue = el<HTMLOutputElement>("wind-value");
const inventoryValue = el<HTMLElement>("inventory-value");
const inventoryBar = el<HTMLElement>("inventory-bar");
const stepBtn = el<HTMLButtonElement>("btn-step");
const wwbBtn = el<HTMLButtonElement>("btn-wwb");
const sandboxResetBtn = el<HTMLButtonElement>("btn-sandbox-reset");
const sandboxHint = el<HTMLDivElement>("sandbox-hint");
const sandboxIntensity = el<HTMLDivElement>("sandbox-intensity");
const challengePanel = el<HTMLElement>("challenge-panel");
const challengeStageLabel = el<HTMLSpanElement>("challenge-stage-label");
const challengeProgressBar = el<HTMLElement>("challenge-progress-bar");
const challengeTitle = el<HTMLElement>("challenge-title");
const challengeDesc = el<HTMLElement>("challenge-desc");
const challengeChoices = el<HTMLDivElement>("challenge-choices");
const challengeResult = el<HTMLDivElement>("challenge-result");
const challengeGrade = el<HTMLDivElement>("challenge-grade");
const challengeFailTitle = el<HTMLDivElement>("challenge-fail-title");
const challengeFailBody = el<HTMLParagraphElement>("challenge-fail-body");
const challengeRetryBtn = el<HTMLButtonElement>("btn-challenge-retry");
const challengeChinaBtn = el<HTMLButtonElement>("btn-challenge-china");
const storyPanel = el<HTMLElement>("story-panel");
const storyStageLabel = el<HTMLSpanElement>("story-stage-label");
const storyProgressBar = el<HTMLElement>("story-progress-bar");
const storyTitle = el<HTMLElement>("story-title");
const storyDesc = el<HTMLElement>("story-desc");
const storyBody = el<HTMLDivElement>("story-body");
const storyActions = el<HTMLDivElement>("story-actions");
const congratsLayer = el<HTMLDivElement>("congrats-layer");
const congratsKicker = el<HTMLParagraphElement>("congrats-kicker");
const congratsTitle = el<HTMLHeadingElement>("congrats-title");
const congratsDesc = el<HTMLParagraphElement>("congrats-desc");
const congratsChinaBtn = el<HTMLButtonElement>("btn-congrats-china");
const congratsExitBtn = el<HTMLButtonElement>("btn-congrats-exit");
const introLayer = el<HTMLDivElement>("intro-screen");
const introStartBtn = el<HTMLButtonElement>("btn-intro-start");
const introChallengeBtn = el<HTMLButtonElement>("btn-intro-challenge");
const outroLayer = el<HTMLDivElement>("outro-screen");
const outroChallengeBtn = el<HTMLButtonElement>("btn-outro-challenge");
const outroReplayBtn = el<HTMLButtonElement>("btn-outro-replay");
const outroCertBtn = el<HTMLButtonElement>("btn-outro-cert");
const bridgeLayer = el<HTMLDivElement>("bridge-layer");
const bridgeKicker = el<HTMLParagraphElement>("bridge-kicker");
const bridgeTitle = el<HTMLParagraphElement>("bridge-title");
const bridgeSub = el<HTMLParagraphElement>("bridge-sub");

const MONTH_RATE = 0.8; // 月/秒

type Mode = "demo" | "sandbox" | "challenge" | "story";
type StoryAct = 1 | 2 | 3 | 4 | 5;
type DiscoveryId = (typeof CONTENT.discoveries)[number]["id"];

interface T8Stats {
  fps: number;
  sceneMs: number;
  quality: SceneQuality;
  draws: number;
  frames: number;
  mode: "auto" | "forced";
}

type T8Window = Window & {
  __t8Stats?: T8Stats;
  __t8SetQuality?: (quality: SceneQuality, mode?: "auto" | "forced") => void;
};

const t8Window = window as T8Window;

function makeSandboxStart(): { state: ModelState; points: MonthPoint[] } {
  const first: MonthPoint = {
    i: 0,
    label: monthLabel(0),
    wind: 0,
    t: SCENARIO_INIT.t,
    h: SCENARIO_INIT.h,
  };
  const next = stepMonth(SCENARIO_INIT, 0);
  return {
    state: next,
    points: [
      first,
      {
        i: 1,
        label: monthLabel(1),
        wind: 0,
        t: next.t,
        h: next.h,
      },
    ],
  };
}

const sandboxStart = makeSandboxStart();

const points: MonthPoint[] = simulate(DEMO_WIND.length, (i) => DEMO_WIND[i] ?? 0, SCENARIO_INIT);
const smoothed = smooth3(points);

let cursor = 0;
let partial = 0;
let playing = true;
let speed = 1;
let lastTs = 0;
let discovered = 0;
let judged = false;
let demoCongratsShown = false;
let challengeCongratsShown = false;
let showObserved = true;
let mode: Mode = "demo";
let challengeSession: ChallengeSession = createChallengeSession();
let storyAct: StoryAct = 1;
let storyChallenge: ChallengeSession = createChallengeSession();
let chinaStage: ChinaImpactStageHandle | null = null;
let sandboxState: ModelState = sandboxStart.state;
let sandboxPoints: MonthPoint[] = sandboxStart.points;
let sandboxSmoothed: MonthPoint[] = smooth3(sandboxPoints);
let sandboxWind = 0;
let sandboxWwbCount = 0;
let sandboxPeak = sandboxStart.state.t;
const revealedDiscoveries = new Set<DiscoveryId>();
let activeCard: DiscoveryCardHandle | null = null;
let quality: SceneQuality = "high";
let qualityMode: "auto" | "forced" = "auto";
let fps = 60;
let sceneMs = 0;
let frames = 0;
let draws = 0;
let fpsWindowStart = 0;
let fpsWindowFrames = 0;
let slowWindows = 0;
let lastRenderTs = 0;
let firstFrameTs = 0;

const stats: T8Stats = { fps, sceneMs, quality, draws, frames, mode: qualityMode };
t8Window.__t8Stats = stats;

let sceneCtx: CanvasRenderingContext2D | null = null;
let chartCtx: CanvasRenderingContext2D | null = null;
let sceneView: Viewport = { width: 1, height: 1 };
let chartView: Viewport = { width: 1, height: 1 };

function fitCanvas(canvas: HTMLCanvasElement, view: Viewport): CanvasRenderingContext2D {
  const dpr = quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 2);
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

function setQuality(next: SceneQuality, nextMode: "auto" | "forced" = "auto"): void {
  qualityMode = nextMode;
  slowWindows = 0;
  if (next !== quality) {
    quality = next;
    lastRenderTs = 0;
    fitAll();
  }
  stats.quality = quality;
  stats.mode = qualityMode;
}

t8Window.__t8SetQuality = setQuality;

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

const formatWind = (v: number): string => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;

function sandboxLastPoint(): MonthPoint {
  return sandboxPoints[sandboxPoints.length - 1];
}

function updateSandboxUI(): void {
  const point = sandboxLastPoint();
  sandboxClock.textContent = point.label;
  windValue.textContent = formatWind(Number(windSlider.value));
  inventoryValue.textContent = sandboxState.h.toFixed(2);
  const inventoryPct = Math.min(1, Math.max(0, (sandboxState.h + 3.2) / 5.6));
  inventoryBar.style.width = `${Math.round(inventoryPct * 100)}%`;
  wwbBtn.textContent = `西风暴发 · ${sandboxWwbCount}/3`;
  wwbBtn.disabled = sandboxWwbCount >= 3;
  stepBtn.disabled = sandboxPoints.length >= 24;
  const intensity = intensityFor(sandboxPeak);
  sandboxIntensity.textContent = intensity
    ? `峰值 +${sandboxPeak.toFixed(1)}°C · ${intensity.label}：${intensity.note}`
    : "还没形成事件：继续拨动跷跷板看看。";
}

function updateSandboxHud(): void {
  updateHud(sandboxState.t, sandboxWind, sandboxLastPoint().label);
}

function resetSandbox(): void {
  const start = makeSandboxStart();
  sandboxState = start.state;
  sandboxPoints = start.points;
  sandboxSmoothed = smooth3(sandboxPoints);
  sandboxWind = 0;
  sandboxWwbCount = 0;
  sandboxPeak = start.state.t;
  windSlider.value = "0";
  sandboxHint.textContent = "拖动信风，再推进一个月";
  updateSandboxUI();
  updateSandboxHud();
}

function revealDiscovery(id: DiscoveryId): void {
  if (revealedDiscoveries.has(id)) return;
  const card = CONTENT.discoveries.find((item) => item.id === id);
  if (!card) return;
  revealedDiscoveries.add(id);
  activeCard?.hide();
  const handle = mountDiscoveryCard(cardLayer, {
    card,
    onCollected: () => {
      discovered += 1;
      countEl.textContent = `${discovered} / ${CONTENT.discoveries.length}`;
      listEl.querySelector(`[data-id="${id}"]`)?.classList.add("done");
    },
  });
  activeCard = handle;
  handle.show();
  if (mode === "sandbox") sandboxHint.textContent = card.takeaway;
}

function triggerSandboxDiscoveries(previousT: number, nextT: number): void {
  if (sandboxPoints.length >= 2) revealDiscovery("wind");
  if (nextT >= 1.0) revealDiscovery("feedback");
  if (nextT >= 1.5 || sandboxWwbCount >= 2) revealDiscovery("teleconnection");
  if (sandboxPeak > 0.6 && nextT < previousT - 0.02) revealDiscovery("delay");
}

function stepSandbox(wind: number, source: "slider" | "wwb"): void {
  if (mode !== "sandbox" || sandboxPoints.length >= 24) return;
  const previousT = sandboxState.t;
  const next = stepMonth(sandboxState, wind);
  const i = sandboxPoints.length;
  sandboxState = next;
  sandboxWind = wind;
  sandboxPoints.push({
    i,
    label: monthLabel(i),
    wind,
    t: next.t,
    h: next.h,
  });
  sandboxSmoothed = smooth3(sandboxPoints);
  sandboxPeak = Math.max(sandboxPeak, next.t);
  if (source === "wwb") sandboxWwbCount += 1;
  sandboxHint.textContent =
    source === "wwb" ? "西风暴发：暖水被推向东太平洋" : `推进到 ${monthLabel(i)}`;
  updateSandboxUI();
  updateSandboxHud();
  triggerSandboxDiscoveries(previousT, next.t);
}

function renderChallenge(): void {
  const isResult = challengeSession.stage === "result";
  challengeResult.classList.toggle("hidden", !isResult);
  challengeChoices.classList.toggle("hidden", isResult);
  if (!isResult) {
    challengeChinaBtn.classList.add("hidden");
    challengeCongratsShown = false;
  }

  if (isResult && challengeSession.result) {
    const result = challengeSession.result;
    challengeDesc.classList.add("hidden");
    challengeStageLabel.textContent = "完成";
    challengeProgressBar.style.width = "100%";
    challengeTitle.textContent = "复刻结果";
    challengeDesc.textContent = result.note;
    challengeGrade.textContent = result.grade;
    challengeGrade.style.color =
      result.grade === "S" ? "#34d399" : result.grade === "A" ? "#fbbf24" : "#f87171";
    const failCard = result.fail
      ? CONTENT.failures.find((card) => card.id === result.fail)
      : null;
    challengeFailTitle.textContent =
      failCard?.title ?? (result.grade === "S" ? "复刻成功" : "很接近了");
    challengeFailBody.textContent = failCard?.body ?? result.note;
    challengeRetryBtn.dataset.stage = result.retryStage;
    challengeRetryBtn.textContent = result.grade === "A" ? "再调一次" : "回到最近决策点";
    const passed = result.grade === "S" || (result.grade === "A" && result.fail === null);
    challengeChinaBtn.classList.toggle("hidden", !passed);
    if (passed && mode === "challenge" && !challengeCongratsShown) {
      challengeCongratsShown = true;
      showCongrats("challenge", result.grade === "S" ? "S" : "A");
    }
    return;
  }

  const stage = challengeSession.stage;
  if (stage === "result") return;
  const step = CHALLENGE_STEPS[stage];
  challengeDesc.classList.remove("hidden");
  challengeStageLabel.textContent = `${stageNumber(stage)} / 5`;
  challengeProgressBar.style.width = `${(stageNumber(stage) / 5) * 100}%`;
  challengeTitle.textContent = step.title;
  challengeDesc.textContent = step.desc;
  challengeChoices.replaceChildren();
  for (const option of step.options) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "challenge-choice";
    button.dataset.choice = option.value;
    const label = document.createElement("b");
    label.textContent = option.label;
    const hint = document.createElement("small");
    hint.textContent = option.hint;
    button.append(label, hint);
    button.addEventListener("click", () => {
      challengeSession = chooseChallenge(challengeSession, option.value as ChallengeChoiceValue);
      renderChallenge();
    });
    challengeChoices.appendChild(button);
  }
}

function storyAction(label: string, onClick: () => void, primary = true): void {
  const button = document.createElement("button");
  button.type = "button";
  button.className = primary ? "story-primary" : "story-secondary";
  button.textContent = label;
  button.addEventListener("click", onClick);
  storyActions.appendChild(button);
}

function storyChoice(value: ChallengeChoiceValue, label: string, hint: string): void {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "challenge-choice";
  button.dataset.choice = value;
  const title = document.createElement("b");
  title.textContent = label;
  const detail = document.createElement("small");
  detail.textContent = hint;
  button.append(title, detail);
  button.addEventListener("click", () => {
    storyChallenge = chooseChallenge(storyChallenge, value);
    renderStory();
  });
  storyBody.appendChild(button);
}

function todayISODate(): string {
  const now = new Date();
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function hideCongrats(): void {
  congratsLayer.classList.add("hidden");
  setDialogBackgroundInert(openDialogLayer());
}

// ---------- 全屏对话层键盘可达性（2026-12-05 · 三修）：背景 inert + Tab 焦点陷阱 ----------
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
let dialogBackgroundInerted: Array<{ node: HTMLElement; had: boolean }> = [];

// 把当前打开的全屏层之外的 #app 子节点设为 inert（记录原状态，关闭时恢复），
// 这样 Tab / Enter / 鼠标都无法落到背景按钮上。
function setDialogBackgroundInert(dialog: HTMLElement | null): void {
  for (const { node, had } of dialogBackgroundInerted) {
    if (!had) node.removeAttribute("inert");
  }
  dialogBackgroundInerted = [];
  const parent = dialog?.parentElement;
  if (!dialog || !parent) return;
  for (const sibling of Array.from(parent.children)) {
    if (!(sibling instanceof HTMLElement) || sibling === dialog) continue;
    dialogBackgroundInerted.push({ node: sibling, had: sibling.hasAttribute("inert") });
    sibling.setAttribute("inert", "");
  }
}

function openDialogLayer(): HTMLElement | null {
  if (!congratsLayer.classList.contains("hidden")) return congratsLayer;
  if (!introLayer.classList.contains("hidden")) return introLayer;
  if (!outroLayer.classList.contains("hidden")) return outroLayer;
  return null;
}

function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (node) => node.getClientRects().length > 0 && !node.closest("[inert]"),
  );
}

function trapDialogFocus(dialog: HTMLElement, event: KeyboardEvent): void {
  const items = focusableWithin(dialog);
  if (items.length === 0) {
    event.preventDefault();
    return;
  }
  event.preventDefault();
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const current = active ? items.indexOf(active) : -1;
  const delta = event.shiftKey ? -1 : 1;
  const next =
    current < 0 ? (event.shiftKey ? items.length - 1 : 0) : (current + delta + items.length) % items.length;
  items[next].focus();
}

// 销毁中国影响舞台后，按当前仍打开的对话层重设背景 inert。
// 舞台的 setBackgroundInert(false) 会把它记录过的所有兄弟节点 removeAttribute("inert")，
// 而开场/结尾/恭喜屏设的那批 inert 正好落在同一批 #app 子节点上，会被一并清掉。
function destroyChinaStage(): void {
  if (!chinaStage) return;
  chinaStage.destroy();
  chinaStage = null;
  setDialogBackgroundInert(openDialogLayer());
}

// ---------- 屏幕淡入淡出 + 过渡卡（2026-12-05 · 第二轮） ----------
let bridgeTimer = 0;
let curtainTimer = 0;

function fadeOutScreen(layer: HTMLElement, done?: () => void): void {
  if (layer.classList.contains("hidden")) {
    done?.();
    return;
  }
  layer.classList.add("leaving");
  window.setTimeout(() => {
    layer.classList.add("hidden");
    layer.classList.remove("leaving");
    done?.();
  }, 260);
}

function showBridge(kicker: string, title: string, sub: string): void {
  bridgeKicker.textContent = kicker;
  bridgeTitle.textContent = title;
  bridgeSub.textContent = sub;
  window.clearTimeout(bridgeTimer);
  bridgeLayer.classList.remove("hidden", "leaving");
  window.setTimeout(() => bridgeLayer.classList.add("leaving"), 900);
  bridgeTimer = window.setTimeout(() => {
    bridgeLayer.classList.add("hidden");
    bridgeLayer.classList.remove("leaving");
  }, 1340);
}

// 开屏黑场：先纯黑一帧，再由幕布整体淡出，露出开场屏（避免开场屏“跳脸”）
function startCurtain(): void {
  const curtain = document.getElementById("curtain");
  if (!curtain) return;
  window.clearTimeout(curtainTimer);
  curtain.classList.remove("hidden", "fade-out");
  // 强制刷新一次样式，确保从 opacity:1 开始过渡。
  void curtain.offsetWidth;
  window.setTimeout(() => {
    curtain.classList.add("fade-out");
    curtainTimer = window.setTimeout(() => {
      curtain.classList.add("hidden");
      curtain.classList.remove("fade-out");
    }, 1000);
  }, 240);
}

function showCongrats(kind: "challenge" | "demo", grade?: "S" | "A"): void {
  if (mode === "story") return;
  if (kind === "challenge") {
    congratsKicker.textContent = "2026 · 复刻完成";
    if (grade === "A") {
      congratsTitle.textContent = "恭喜你，你已经复刻出了史上最强的厄尔尼诺。";
      congratsDesc.textContent =
        "曲线和 2026 的实测已基本对上，只差一点强度或时机。接下来看看它给中国带来了什么。";
    } else {
      congratsTitle.textContent = "恭喜你，你已经造就了史上最强的厄尔尼诺。";
      congratsDesc.textContent =
        "峰值 3.3–3.5°C，12 月见顶，1950 年有记录以来最强。接下来看看它给中国带来了什么。";
    }
  } else {
    congratsKicker.textContent = "2026 · 演示完成";
    congratsTitle.textContent = "这就是史上最强的厄尔尼诺。";
    congratsDesc.textContent =
      "2026 年秋季 Niño 3.4 三个月平均 +2.73°C，超过 2015–16 的 +2.59°C；峰值 3.3–3.5°C，12 月见顶。看看它给中国带来了什么。";
  }
  congratsExitBtn.classList.toggle("hidden", kind !== "challenge");
  congratsLayer.classList.remove("hidden");
  setDialogBackgroundInert(congratsLayer);
  window.setTimeout(() => congratsChinaBtn.focus(), 30);
}

async function downloadCertificate(): Promise<void> {
  const name = window.prompt("证书上写谁的名字？", "探索者")?.trim() || "探索者";
  try {
    const blob = await exportCertificatePNG({
      name,
      discoveries: CONTENT.discoveries,
      date: todayISODate(),
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "厄尔尼诺探索证书.png";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error(error);
  }
}

// ---------- 开场 / 结尾全屏屏（2026-12-05） ----------
function showIntro(): void {
  hideCongrats();
  playing = false;
  playBtn.textContent = "▶ 播放";
  introLayer.classList.remove("hidden", "leaving");
  setDialogBackgroundInert(introLayer);
  startCurtain();
  window.setTimeout(() => introStartBtn.focus(), 30);
}

function hideIntro(done?: () => void): void {
  fadeOutScreen(introLayer, () => {
    setDialogBackgroundInert(openDialogLayer());
    done?.();
  });
}

function startDemoFromIntro(): void {
  showBridge("闪回 · 12 个月前", "2025 年 10 月 · 赤道太平洋", "演示自动播放 · 约 2 分钟");
  hideIntro(() => {
    setMode("demo");
    reset();
  });
}

function startChallengeFromIntro(): void {
  hideIntro(() => setMode("challenge"));
}

function hideEnding(done?: () => void): void {
  fadeOutScreen(outroLayer, () => {
    setDialogBackgroundInert(openDialogLayer());
    done?.();
  });
}

function showEnding(kind: "demo" | "challenge"): void {
  hideCongrats();
  playing = false;
  playBtn.textContent = "▶ 播放";
  outroChallengeBtn.textContent = kind === "challenge" ? "再挑战一次" : "去挑战：自己造一次";
  outroReplayBtn.textContent = kind === "challenge" ? "回到演示" : "再看一遍";
  outroLayer.classList.remove("hidden", "leaving");
  setDialogBackgroundInert(outroLayer);
  window.setTimeout(() => outroChallengeBtn.focus(), 30);
  // 从中国影响舞台返回时，舞台会在 320ms 后才销毁、解除它加的 inert；
  // 那时主动把焦点补回结尾屏，避免焦点掉到 BODY。
  window.setTimeout(() => {
    if (outroLayer.classList.contains("hidden")) return;
    if (!outroLayer.contains(document.activeElement)) outroChallengeBtn.focus();
  }, 460);
}

function startChallengeFromEnding(): void {
  hideEnding(() => {
    if (mode === "challenge") {
      challengeSession = createChallengeSession();
      challengeCongratsShown = false;
      renderChallenge();
      return;
    }
    setMode("challenge");
  });
}

function replayFromEnding(): void {
  hideEnding(() => {
    if (mode !== "demo") setMode("demo");
    reset();
    showBridge("回到起点", "2025 年 10 月 · 赤道太平洋", "演示自动播放 · 约 2 分钟");
  });
}

function openChinaStage(onClose: () => void): void {
  hideCongrats();
  destroyChinaStage();
  try {
    chinaStage = mountChinaImpactStage(cardLayer, {
      impacts: CONTENT.impacts,
      onClose: () => {
        const stage = chinaStage;
        chinaStage = null;
        onClose();
        // 等结尾屏淡入盖住舞台后再销毁，避免“舞台瞬间消失”的生硬感
        window.setTimeout(() => {
          stage?.destroy();
          // 舞台 destroy 会清掉它记录的那批 inert；按当前仍打开的对话层重设一次。
          setDialogBackgroundInert(openDialogLayer());
        }, 320);
      },
    });
    chinaStage.show();
  } catch (error) {
    console.error(error);
    chinaStage = null;
  }
}


function startStoryAct(act: StoryAct): void {
  if (act !== 4) destroyChinaStage();
  storyAct = act;
  if (act === 1) {
    storyChallenge = createChallengeSession();
    revealDiscovery("wind");
  } else if (act === 2) {
    storyChallenge = createChallengeSession();
  } else if (act === 3) {
    revealDiscovery("feedback");
  } else if (act === 4) {
    revealDiscovery("delay");
  } else if (act === 5) {
    revealDiscovery("teleconnection");
  }
  if (mode === "story") {
    modeEl.textContent = act === 5 ? "主线完成" : `主线 ${act} / 4`;
  }
  renderStory();
  if (act === 4) openChinaStage(() => startStoryAct(5));
}

function renderStory(): void {
  storyBody.replaceChildren();
  storyActions.replaceChildren();
  const progress = storyAct >= 4 ? 100 : storyAct === 3 ? 75 : storyAct === 2 ? 50 : 25;
  storyProgressBar.style.width = `${progress}%`;

  if (storyAct === 1) {
    storyStageLabel.textContent = "1 / 4";
    storyTitle.textContent = "第一幕 · 信风是开关";
    storyDesc.textContent = "风把暖水吹到西边；风一松，暖水东流，系统开始自己加速。";
    const facts = [
      ["01", "信风一弱，暖水就向东流；信风一强，暖水又被推回西边。"],
      ["02", "东边一暖，东西温差变小，信风更弱：Bjerknes 正反馈。"],
      ["03", "暖水不是无限的，库存放完后，系统会摆回来。"],
    ];
    for (const [number, text] of facts) {
      const row = document.createElement("div");
      row.className = "story-fact";
      const index = document.createElement("b");
      index.textContent = number;
      const content = document.createElement("span");
      content.textContent = text;
      row.append(index, content);
      storyBody.appendChild(row);
    }
    storyAction("进入复刻 2026", () => startStoryAct(2));
    return;
  }

  if (storyAct === 2) {
    if (storyChallenge.stage === "result" && storyChallenge.result) {
      const result = storyChallenge.result;
      const passed = result.grade === "S" || (result.grade === "A" && result.fail === null);
      storyStageLabel.textContent = `${result.grade} · ${result.fail ?? "完成"}`;
      storyTitle.textContent = "第二幕 · 挑战结果";
      storyDesc.textContent =
        passed && result.grade === "A"
          ? "接近成功：曲线和 2026 的实测已基本对上，只差一点强度或时机。"
          : result.note;
      const grade = document.createElement("div");
      grade.className = "story-grade";
      grade.textContent = result.grade;
      grade.style.color =
        result.grade === "S" ? "#34d399" : result.grade === "A" ? "#fbbf24" : "#f87171";
      storyBody.appendChild(grade);
      const failCard = result.fail
        ? CONTENT.failures.find((card) => card.id === result.fail)
        : null;
      const note = document.createElement("p");
      note.className = "story-result-note";
      note.textContent = failCard
        ? `${failCard.title}：${failCard.body}`
        : result.grade === "S"
          ? "复刻成功，进入真实档案。"
          : "很接近了：只差一点强度或时机，也可以进入真实档案。";
      storyBody.appendChild(note);
      if (passed) {
        storyAction("进入真实档案", () => startStoryAct(3));
      } else {
        storyAction(result.grade === "A" ? "再调一次" : "回到最近决策点", () => {
          storyChallenge = retryChallenge(storyChallenge);
          renderStory();
        });
      }
      return;
    }

    const stage = storyChallenge.stage;
    if (stage === "result") return;
    const step = CHALLENGE_STEPS[stage];
    storyStageLabel.textContent = `决策 ${stageNumber(stage)} / 5`;
    storyTitle.textContent = "第二幕 · 复刻 2026";
    storyDesc.textContent = step.desc;
    for (const option of step.options) {
      storyChoice(option.value, option.label, option.hint);
    }
    return;
  }

  if (storyAct === 3) {
    storyStageLabel.textContent = "3 / 4";
    storyTitle.textContent = "第三幕 · 真实档案";
    storyDesc.textContent =
      "NOAA CPC ONI：2026 SON 三个月平均 +2.73°C，已超过 2015–16 的 +2.59°C。";
    for (const event of CONTENT.events) {
      const row = document.createElement("div");
      row.className = "story-event";
      const date = document.createElement("b");
      date.textContent = event.date;
      const title = document.createElement("strong");
      title.textContent = event.title;
      const body = document.createElement("p");
      body.textContent = event.body;
      row.append(date, title, body);
      if (event.source) {
        const source = document.createElement("small");
        source.textContent = event.source;
        row.appendChild(source);
      }
      storyBody.appendChild(row);
    }
    storyAction("进入中国影响", () => startStoryAct(4));
    return;
  }

  if (storyAct === 4) {
    storyStageLabel.textContent = "4 / 4";
    storyTitle.textContent = "第四幕 · 中国影响";
    storyDesc.textContent = "ENSO 不是全球均匀变暖，而是天气重新分配。典型影响，非预报。";
    const note = document.createElement("p");
    note.className = "story-result-note";
    note.textContent = "中国影响舞台会展开地图与 4 张卡：点区域或卡片，地图与影响联动。";
    storyBody.appendChild(note);
    storyAction("打开中国影响舞台", () => openChinaStage(() => startStoryAct(5)));
    return;
  }

  storyStageLabel.textContent = "完成";
  storyTitle.textContent = "主线完成";
  storyDesc.textContent = "你走完了从太平洋信风到中国影响的整条因果链。";
  for (const [index, card] of CONTENT.discoveries.entries()) {
    const row = document.createElement("div");
    row.className = "story-fact";
    const number = document.createElement("b");
    number.textContent = `0${index + 1}`;
    const content = document.createElement("span");
    content.textContent = `${card.title} · ${card.takeaway}`;
    row.append(number, content);
    storyBody.appendChild(row);
  }
  storyAction("生成证书", () => void downloadCertificate());
  storyAction("回到演示", () => setMode("demo"), false);
}

function setMode(next: Mode): void {
  const previous = mode;
  mode = next;
  const isSandbox = mode === "sandbox";
  const isChallenge = mode === "challenge";
  const isDemo = mode === "demo";
  const isStory = mode === "story";
  hideCongrats();
  hideEnding();
  if (isDemo) demoCongratsShown = false;
  if (isChallenge) challengeCongratsShown = false;
  if (!isStory) destroyChinaStage();
  sandboxPanel.classList.toggle("hidden", !isSandbox);
  challengePanel.classList.toggle("hidden", !isChallenge);
  storyPanel.classList.toggle("hidden", !isStory);
  modeEl.textContent = isStory
    ? storyAct === 5
      ? "主线完成"
      : `主线 ${storyAct} / 4`
    : isChallenge
      ? "挑战模式"
      : isSandbox
        ? "沙盒模式"
        : "演示模式";
  modeBtn.textContent = isSandbox ? "演示" : "沙盒";
  challengeBtn.textContent = isChallenge ? "退出挑战" : "挑战";
  if (isSandbox) {
    playing = false;
    playBtn.textContent = "▶ 播放";
    resultCard.classList.add("hidden");
    updateSandboxUI();
    updateSandboxHud();
  } else if (isChallenge) {
    if (previous !== "challenge") challengeSession = createChallengeSession();
    playing = false;
    playBtn.textContent = "▶ 播放";
    resultCard.classList.add("hidden");
    renderChallenge();
  } else if (isStory) {
    playing = false;
    playBtn.textContent = "▶ 播放";
    resultCard.classList.add("hidden");
    if (previous !== "story") {
      storyAct = 1;
      storyChallenge = createChallengeSession();
    }
    startStoryAct(storyAct);
  } else {
    sandboxHint.textContent = "拖动信风，再推进一个月";
  }
}

function showResult(): ReturnType<typeof judgeRun> | null {
  if (judged) return null;
  judged = true;
  const r = judgeRun({ months: points, wwbCount: 2 });
  resultCard.classList.remove("hidden");
  resultTitle.textContent = `复刻结果 · ${r.grade} 档`;
  resultTitle.style.color = r.grade === "S" ? "#34d399" : r.grade === "A" ? "#fbbf24" : "#f87171";
  resultNote.textContent = r.note;
  const failCard = r.fail ? CONTENT.failures.find((item) => item.id === r.fail) : undefined;
  if (failCard?.chinaHint) {
    resultExtra.textContent = `对中国可能的影响：${failCard.chinaHint}（${INTENSITY_DISCLAIMER}）`;
    resultExtra.classList.add("result-fail");
  } else {
    const peak = Math.max(...points.map((item) => item.t));
    const intensity = intensityFor(peak);
    resultExtra.textContent = intensity
      ? `强度档 · ${intensity.label}（峰值 +${peak.toFixed(1)}°C）：${intensity.note}（${INTENSITY_DISCLAIMER}）`
      : "";
    resultExtra.classList.remove("result-fail");
  }
  return r;
}

function reset(): void {
  cursor = 0;
  partial = 0;
  playing = true;
  judged = false;
  demoCongratsShown = false;
  hideCongrats();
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
  const next =
    CONTENT.discoveries.find((card) => !revealedDiscoveries.has(card.id)) ?? CONTENT.discoveries[0];
  revealDiscovery(next.id);
}

playBtn.addEventListener("click", togglePlay);
resetBtn.addEventListener("click", reset);
speedBtn.addEventListener("click", () => {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
  speedBtn.textContent = `${speed}×`;
});
cardBtn.addEventListener("click", collectCard);
modeBtn.addEventListener("click", () => setMode(mode === "sandbox" ? "demo" : "sandbox"));
challengeBtn.addEventListener("click", () => setMode(mode === "challenge" ? "demo" : "challenge"));
challengeChinaBtn.addEventListener("click", () => {
  openChinaStage(() => showEnding("challenge"));
});

challengeRetryBtn.addEventListener("click", () => {
  const stage = challengeRetryBtn.dataset.stage as ChallengeStage | undefined;
  challengeSession = retryChallenge(challengeSession, stage);
  renderChallenge();
});
windSlider.addEventListener("input", () => {
  sandboxWind = Number(windSlider.value);
  windValue.textContent = formatWind(sandboxWind);
  if (mode === "sandbox") updateHud(sandboxState.t, sandboxWind, sandboxLastPoint().label);
});
stepBtn.addEventListener("click", () => stepSandbox(Number(windSlider.value), "slider"));
wwbBtn.addEventListener("click", () => stepSandbox(1.2, "wwb"));
sandboxResetBtn.addEventListener("click", resetSandbox);

congratsChinaBtn.addEventListener("click", () => {
  hideCongrats();
  openChinaStage(() => showEnding(mode === "challenge" ? "challenge" : "demo"));
});
// 挑战模式专用：退出挑战（回演示模式）并领取证书
congratsExitBtn.addEventListener("click", () => {
  hideCongrats();
  setMode("demo");
  // 退出并领证书后，演示回到起点并自动播放，避免停在挑战期间冻结的旧帧
  reset();
  void downloadCertificate();
});
introStartBtn.addEventListener("click", startDemoFromIntro);
introChallengeBtn.addEventListener("click", startChallengeFromIntro);
outroChallengeBtn.addEventListener("click", startChallengeFromEnding);
outroReplayBtn.addEventListener("click", replayFromEnding);
outroCertBtn.addEventListener("click", () => void downloadCertificate());

document.addEventListener("keydown", (e) => {
  // 全屏对话层（开场/结尾/恭喜窗）：Tab 只在层内环绕，其余按键不触发背景快捷键；
  // 背景已 inert，Enter 不会误触到后面的按钮。
  const dialog = openDialogLayer();
  if (dialog) {
    if (e.key === "Tab") trapDialogFocus(dialog, e);
    return;
  }
  if (!bridgeLayer.classList.contains("hidden")) {
    if (e.key === "Tab") e.preventDefault();
    return;
  }
  // 中国影响舞台打开时：其余按键交给舞台组件，避免时间轴/全局快捷键穿透；
  // Tab 必须在舞台内循环（区域按钮 / 卡片 / 关闭按钮都要可达），不能只 preventDefault。
  const stageLayer = document.querySelector<HTMLElement>(".cis");
  if (stageLayer) {
    if (e.key === "Tab") trapDialogFocus(stageLayer, e);
    return;
  }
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
  } else if (e.key.toLowerCase() === "q") {
    setQuality(quality === "low" ? "high" : "low", "forced");
  }
});

// 截图/演示用：支持 #m=12、#paused、#story、#sandbox、#challenge、#low/#high
function applyHash(): void {
  const params = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (params.has("story") || params.has("main")) setMode("story");
  else if (params.has("challenge")) setMode("challenge");
  else if (params.has("sandbox")) setMode("sandbox");
  else if (params.has("demo")) setMode("demo");
  if (params.has("low")) setQuality("low", "forced");
  else if (params.has("high")) setQuality("high", "forced");
  if (params.has("ending")) {
    if (mode === "demo") {
      cursor = points.length - 1;
      partial = 0;
      playing = false;
      playBtn.textContent = "▶ 播放";
      showResult();
    }
    showEnding(mode === "challenge" ? "challenge" : "demo");
    return;
  }
  const raw = params.get("m");
  if (raw === null || mode !== "demo") return;
  const target = Number(raw);
  if (!Number.isFinite(target)) return;
  cursor = Math.min(points.length - 1, Math.max(0, Math.floor(target)));
  partial = Math.min(0.999, Math.max(0, target - cursor));
  if (params.has("paused") || cursor === points.length - 1) {
    playing = false;
    playBtn.textContent = "▶ 播放";
  }
  if (cursor === points.length - 1) showResult();
}

window.addEventListener("resize", fitAll);
window.addEventListener("hashchange", applyHash);

function frame(ts: number): void {
  const rawDt = (ts - lastTs) / 1000;
  const dt = Math.min(rawDt, 0.1);
  lastTs = ts;
  if (firstFrameTs === 0) firstFrameTs = ts;

  if (fpsWindowStart === 0) {
    fpsWindowStart = ts;
  } else if (rawDt > 0.0001) {
    fpsWindowFrames += 1;
    if (ts - fpsWindowStart >= 1000) {
      fps = (fpsWindowFrames * 1000) / (ts - fpsWindowStart);
      fpsWindowFrames = 0;
      fpsWindowStart = ts;
      if (
        qualityMode === "auto" &&
        quality === "high" &&
        ts - firstFrameTs > 2500 &&
        document.visibilityState === "visible"
      ) {
        if (fps < 45 || sceneMs > 12) {
          slowWindows += 1;
          if (slowWindows >= 2) setQuality("low", "auto");
        } else {
          slowWindows = 0;
        }
      }
    }
  }

  if (mode === "demo" && playing) {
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
        const finalResult = showResult();
        if (!demoCongratsShown && finalResult) {
          const passed = finalResult.grade === "S" || (finalResult.grade === "A" && finalResult.fail === null);
          if (passed) {
            demoCongratsShown = true;
            showCongrats("demo");
          }
        }
        break;
      }
    }
  }

  let state: { t: number; h: number; wind: number; time: number; quality: SceneQuality };
  let cursorValue: number;
  let label: string;
  if (mode === "story") {
    const storyPoints = storyAct === 2 ? storyChallenge.months : points;
    const storyCursor =
      storyAct === 2
        ? storyPoints && storyPoints.length > 0
          ? storyPoints.length - 1
          : 0
        : storyAct === 1
          ? Math.min(8, points.length - 1)
          : points.length - 1;
    const point = storyPoints && storyPoints.length > 0 ? storyPoints[storyCursor] : null;
    state = {
      t: point?.t ?? SCENARIO_INIT.t,
      h: point?.h ?? SCENARIO_INIT.h,
      wind: point?.wind ?? 0,
      time: ts / 1000,
      quality,
    };
    cursorValue = storyCursor;
    label = point?.label ?? monthLabel(0);
  } else if (mode === "challenge") {
    const months = challengeSession.months;
    const last = months && months.length > 0 ? months[months.length - 1] : null;
    state = {
      t: last?.t ?? SCENARIO_INIT.t,
      h: last?.h ?? SCENARIO_INIT.h,
      wind: last?.wind ?? 0,
      time: ts / 1000,
      quality,
    };
    cursorValue = months && months.length > 0 ? months.length - 1 : 0;
    label = last?.label ?? monthLabel(0);
  } else if (mode === "sandbox") {
    state = {
      t: sandboxState.t,
      h: sandboxState.h,
      wind: sandboxWind,
      time: ts / 1000,
      quality,
    };
    cursorValue = sandboxPoints.length - 1;
    label = sandboxLastPoint().label;
  } else {
    const cur = points[cursor];
    const next = points[Math.min(cursor + 1, points.length - 1)];
    state = {
      t: cur.t + (next.t - cur.t) * partial,
      h: cur.h + (next.h - cur.h) * partial,
      wind: cur.wind + (next.wind - cur.wind) * partial,
      time: ts / 1000,
      quality,
    };
    cursorValue = cursor + partial;
    label = cur.label;
  }

  const shouldDraw = quality === "high" || ts - lastRenderTs >= 1000 / 30 - 1;
  if (shouldDraw) {
    if (sceneCtx) {
      const start = performance.now();
      drawScene(sceneCtx, sceneView, state);
      const elapsed = performance.now() - start;
      sceneMs = sceneMs === 0 ? elapsed : sceneMs * 0.9 + elapsed * 0.1;
    }
    if (chartCtx) {
      const chartPoints =
        mode === "sandbox"
          ? sandboxPoints
          : mode === "challenge"
            ? challengeSession.months ?? []
            : mode === "story"
              ? storyAct === 2
                ? storyChallenge.months ?? []
                : points
              : points;
      const chartSmoothed =
        mode === "sandbox"
          ? sandboxSmoothed
          : mode === "challenge"
            ? chartPoints.length > 0
              ? smooth3(chartPoints)
              : []
            : mode === "story"
              ? chartPoints.length > 0
                ? smooth3(chartPoints)
                : []
              : smoothed;
      drawChart(chartCtx, chartView, chartPoints, cursorValue, {
        observed: OBSERVED_2026,
        smoothed: chartSmoothed,
        record: RECORD_HIGH,
        showObserved,
      });
    }
    draws += 1;
    lastRenderTs = ts;
  }
  frames += 1;

  updateHud(state.t, state.wind, label);
  debugEl.textContent = [
    mode === "sandbox"
      ? `sandbox = ${sandboxPoints.length} 月  wwb = ${sandboxWwbCount}/3`
      : mode === "challenge"
        ? `challenge = ${challengeSession.stage}  ${challengeSession.result?.grade ?? ""}`
        : mode === "story"
          ? `story = ${storyAct}/4  ${storyAct === 2 ? storyChallenge.stage : ""}`
          : `cursor = ${cursor}  partial = ${partial.toFixed(2)}`,
    `t = ${state.t.toFixed(2)}  h = ${state.h.toFixed(2)}  wind = ${state.wind.toFixed(2)}`,
    `mode = ${mode}  playing = ${playing}  speed = ${speed}×`,
    `fps = ${fps.toFixed(0)}  scene = ${sceneMs.toFixed(2)} ms  draws = ${draws}`,
    `quality = ${quality} (${qualityMode})  · 按 Q 切换`,
  ].join("\n");

  stats.fps = fps;
  stats.sceneMs = sceneMs;
  stats.quality = quality;
  stats.draws = draws;
  stats.frames = frames;
  stats.mode = qualityMode;

  requestAnimationFrame(frame);
}

setMode("demo");
applyHash();
// 首次进入（URL 无 hash）时先显示开场屏；带 hash 的截图/验证入口直接跳过
const bootHash = new URLSearchParams(location.hash.replace(/^#/, "")).toString();
if (bootHash === "") showIntro();
// 首帧直接显示开场屏（或带 hash 的截图入口直接显示主界面），避免先闪一下主界面
document.body.classList.remove("preboot");
fitAll();
requestAnimationFrame((ts) => {
  lastTs = ts;
  frame(ts);
});
