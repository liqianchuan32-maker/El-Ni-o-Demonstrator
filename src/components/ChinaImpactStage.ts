// ============================================================
// T6c 中国影响舞台：T6b 中国视角地图 + T6 影响卡，合成一个可交互场景。
//   点地图上的区域 / 点右侧卡片 / 点顶部的区域按钮 → 地图高亮该区域，右侧对应卡展开。
// 契约（主流程 T10 使用）：
//   mountChinaImpactStage(root, { impacts, onClose?, onRegionFocus? })
//     => { show(), hide(), focus(region), destroy() }
// 说明：
//   · 地图渲染复用 src/scene/china-view.ts（10m 海岸线、国界细线、城市；省界图层已移除）；
//   · 区域 bbox 与 china-view 的 REGIONS 保持一致（本文件重复定义，方便做点击命中；
//     修改时两处要同步，见 docs/03 T6c）；
//   · 本组件不写文案：卡片内容来自 CONTENT.impacts；角标固定"典型影响，非预报"。
//   · 零外部字体/图片/CDN；离线可用。
// ============================================================
import type { ImpactCard } from "../data/content.ts";
import { createChinaView, type ChinaViewHandle } from "../scene/china-view.ts";

export interface ChinaImpactStageOptions {
  impacts: ImpactCard[];
  /** 关闭舞台（Esc / 返回按钮）。 */
  onClose?: () => void;
  /** 聚焦某个区域时回调（用于联动画外元素）。 */
  onRegionFocus?: (region: string) => void;
}

export interface ChinaImpactStageHandle {
  show(): void;
  hide(): void;
  focus(region: string): void;
  destroy(): void;
}

type RegionName = "中国中东部" | "中国南方" | "中国大部" | "中国东部";

interface RegionBox {
  name: RegionName;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

/** 与 china-view.ts 中 REGIONS 保持一致；命中检测按"由小到大"排序。 */
const REGIONS: readonly RegionBox[] = [
  { name: "中国南方", lonMin: 102, lonMax: 122, latMin: 20, latMax: 31 },
  { name: "中国中东部", lonMin: 105, lonMax: 123, latMin: 27, latMax: 43 },
  { name: "中国东部", lonMin: 110, lonMax: 124, latMin: 26, latMax: 42 },
  { name: "中国大部", lonMin: 78, lonMax: 128, latMin: 21, latMax: 48 },
];

const REGION_NAMES: readonly RegionName[] = ["中国中东部", "中国南方", "中国大部", "中国东部"];

// 与 china-view.ts 相同的视口插值：太平洋全景 → 中国视角。
const FULL_LON_MIN = 100;
const FULL_LON_MAX = 290;
const FULL_LAT_MIN = -48;
const FULL_LAT_MAX = 48;
const CHINA_LON_MIN = 73;
const CHINA_LON_MAX = 135;
const CHINA_LAT_MIN = 18;
const CHINA_LAT_MAX = 54;

const BADGE = "典型影响，非预报；今年请以中央气象台为准。";

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function mountChinaImpactStage(
  root: HTMLElement,
  opts: ChinaImpactStageOptions,
): ChinaImpactStageHandle {
  const { impacts } = opts;

  const layer = document.createElement("div");
  layer.className = "cis";
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-modal", "true");
  layer.setAttribute("aria-label", "厄尔尼诺给中国带来的典型影响");
  layer.innerHTML = `
    <div class="cis-main">
      <header class="cis-head">
        <div class="cis-kicker">第四幕 · 中国影响</div>
        <h2 class="cis-title">厄尔尼诺给中国带来的典型影响</h2>
        <p class="cis-sub">点地图上的区域，或点右侧卡片，看对应的典型影响</p>
      </header>
      <div class="cis-map-wrap">
        <canvas id="cis-canvas"></canvas>
        <div class="cis-map-tip" id="cis-map-tip" aria-hidden="true"></div>
      </div>
      <div class="cis-regionbar" role="group" aria-label="选择区域">
        ${REGION_NAMES.map(
          (name) => `<button class="cis-region-btn" type="button" data-region="${name}">${name}</button>`,
        ).join("")}
      </div>
      <button class="cis-close" type="button" id="cis-close" aria-label="关闭并返回">返回 <span>Esc</span></button>
      <div class="cis-hint" id="cis-hint">拖动进度不会出错：点一下区域试试</div>
    </div>
    <aside class="cis-side" aria-label="影响卡片">
      <div class="cis-side-head">
        <span class="cis-side-title">四张卡 · 按时间窗</span>
        <span class="cis-side-count" id="cis-count">未选择</span>
      </div>
      <div class="cis-cards" id="cis-cards"></div>
      <div class="cis-foot">${escapeHtml(BADGE)} · 来源：国家气候中心 / 人民日报 2026-12-02 · 边界为示意用途，非标准地图</div>
    </aside>
  `;
  root.appendChild(layer);

  const canvas = layer.querySelector<HTMLCanvasElement>("#cis-canvas");
  const cardsRoot = layer.querySelector<HTMLDivElement>("#cis-cards");
  const countEl = layer.querySelector<HTMLElement>("#cis-count");
  const closeBtn = layer.querySelector<HTMLButtonElement>("#cis-close");
  const tip = layer.querySelector<HTMLDivElement>("#cis-map-tip");
  const regionBtns = Array.from(layer.querySelectorAll<HTMLButtonElement>(".cis-region-btn"));
  if (!canvas || !cardsRoot || !countEl || !closeBtn || !tip) throw new Error("ChinaImpactStage: DOM 构建失败");

  const cards: ImpactCard[] = impacts.slice(0, 4);
  cardsRoot.innerHTML = cards
    .map(
      (card, index) => `
      <button class="cis-card" type="button" data-id="${escapeHtml(card.id)}" data-region="${escapeHtml(
        card.region,
      )}" aria-pressed="false">
        <span class="cis-card-head">
          <span class="cis-card-index">${index + 1}</span>
          <span class="cis-card-window">${escapeHtml(card.window)}</span>
          <span class="cis-card-region">${escapeHtml(card.region)}</span>
        </span>
        <span class="cis-card-phenomenon">${escapeHtml(card.phenomenon)}</span>
        <span class="cis-card-mech"><b>机制</b>${escapeHtml(card.mechanism)}</span>
        <span class="cis-card-source">来源：${escapeHtml(card.source)}</span>
      </button>`,
    )
    .join("");
  const cardEls = Array.from(layer.querySelectorAll<HTMLButtonElement>(".cis-card"));

  const view: ChinaViewHandle = createChinaView(canvas);
  const state = {
    active: null as RegionName | null,
    progress: 0,
    startedAt: 0,
    raf: 0,
    shown: false,
    width: 0,
    height: 0,
  };

  const viewport = (p: number) => {
    const t = clamp01(p);
    return {
      lonMin: lerp(FULL_LON_MIN, CHINA_LON_MIN, t),
      lonMax: lerp(FULL_LON_MAX, CHINA_LON_MAX, t),
      latMin: lerp(FULL_LAT_MIN, CHINA_LAT_MIN, t),
      latMax: lerp(FULL_LAT_MAX, CHINA_LAT_MAX, t),
    };
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);
    view.resize(rect.width, rect.height, dpr);
    view.draw(state.progress);
  };

  const paint = () => {
    view.resize(state.width, state.height, Math.min(2, window.devicePixelRatio || 1));
    view.draw(state.progress);
  };

  const setActive = (region: RegionName | null) => {
    state.active = region;
    if (region) view.highlightRegion(region);
    else view.clearHighlight();
    // 交叉验证修复：china-view 的 highlightRegion/clearHighlight 只改状态不重绘，
    // 动画结束后必须手动 draw 一次，否则点卡片/取消选中看不到地图高亮变化。
    view.draw(state.progress);
    for (const btn of regionBtns) btn.setAttribute("aria-pressed", String(btn.dataset.region === region));
    for (const el of cardEls) {
      const on = el.dataset.region === region;
      el.classList.toggle("active", on);
      el.setAttribute("aria-pressed", String(on));
      if (on) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    countEl.textContent = region ? `已聚焦：${region}` : "未选择";
    const card = cards.find((item) => item.region === region);
    const hint = layer.querySelector<HTMLElement>("#cis-hint");
    if (hint) {
      hint.textContent = card
        ? `${card.region} · ${card.phenomenon}（典型影响，非预报）`
        : "点地图上的区域、右侧卡片或上方按钮试试";
    }
  };

  const focusRegion = (region: string) => {
    if (!REGION_NAMES.includes(region as RegionName)) return;
    setActive(region as RegionName);
    opts.onRegionFocus?.(region);
  };

  const regionAt = (clientX: number, clientY: number): RegionName | null => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const nx = clamp01((clientX - rect.left) / rect.width);
    const ny = clamp01((clientY - rect.top) / rect.height);
    const vp = viewport(state.progress);
    const lon = lerp(vp.lonMin, vp.lonMax, nx);
    const lat = lerp(vp.latMax, vp.latMin, ny);
    for (const box of REGIONS) {
      if (lon >= box.lonMin && lon <= box.lonMax && lat >= box.latMin && lat <= box.latMax) return box.name;
    }
    return null;
  };

  const onCanvasClick = (event: MouseEvent) => {
    const region = regionAt(event.clientX, event.clientY);
    if (region) focusRegion(region);
  };

  const onCanvasMove = (event: MouseEvent) => {
    const region = regionAt(event.clientX, event.clientY);
    canvas.style.cursor = region ? "pointer" : "grab";
    if (!region) {
      tip.classList.remove("show");
      return;
    }
    const rect = layer.getBoundingClientRect();
    tip.textContent = region;
    tip.style.left = `${event.clientX - rect.left + 14}px`;
    tip.style.top = `${event.clientY - rect.top + 12}px`;
    tip.classList.add("show");
  };

  const onKey = (event: KeyboardEvent) => {
    if (!state.shown) return;
    if (event.key === "Escape") {
      event.preventDefault();
      opts.onClose?.();
      return;
    }
    if (event.key === "1" || event.key === "2" || event.key === "3" || event.key === "4") {
      const name = REGION_NAMES[Number(event.key) - 1];
      if (name) focusRegion(name);
    }
  };

  const loop = (ts: number) => {
    if (!state.startedAt) state.startedAt = ts;
    const t = Math.min(1, (ts - state.startedAt) / 900);
    state.progress = easeInOutCubic(t);
    paint();
    if (t < 1) {
      state.raf = requestAnimationFrame(loop);
    } else {
      // china-view 在 progress 停止变化后还要保持 220ms「运动档」，而本舞台的 rAF 到
      // t=1 就停了；不补这一帧，省界（和 10m 海岸线）就永远停在运动档、看不见。
      window.setTimeout(() => {
        if (!state.shown) return;
        state.progress = 1;
        paint();
      }, 340);
    }
  };

  // 背景 inert：舞台打开期间把祖先链上的兄弟节点设为 inert（读屏器/键盘不落到背景）。
  const inertedSiblings: Array<{ el: HTMLElement; had: boolean }> = [];
  const setBackgroundInert = (on: boolean): void => {
    if (on) {
      let node: HTMLElement | null = layer;
      while (node) {
        const parent: HTMLElement | null = node.parentElement;
        if (!parent) break;
        for (const sibling of Array.from(parent.children)) {
          if (sibling === node || !(sibling instanceof HTMLElement)) continue;
          inertedSiblings.push({ el: sibling, had: sibling.hasAttribute("inert") });
          sibling.setAttribute("inert", "");
        }
        if (parent === document.body) break;
        node = parent;
      }
      return;
    }
    for (const item of inertedSiblings.splice(0)) {
      if (!item.had) item.el.removeAttribute("inert");
    }
  };

  const ro = new ResizeObserver(() => {
    if (!state.shown) return;
    resize();
  });
  ro.observe(canvas.parentElement ?? canvas);

  canvas.addEventListener("click", onCanvasClick);
  canvas.addEventListener("mousemove", onCanvasMove);
  canvas.addEventListener("mouseleave", () => tip.classList.remove("show"));
  closeBtn.addEventListener("click", () => opts.onClose?.());
  regionBtns.forEach((btn) => btn.addEventListener("click", () => focusRegion(btn.dataset.region ?? "")));
  cardEls.forEach((el) => el.addEventListener("click", () => focusRegion(el.dataset.region ?? "")));
  window.addEventListener("keydown", onKey);

  return {
    show() {
      state.shown = true;
      layer.classList.add("show");
      setBackgroundInert(true);
      setActive(null);
      state.progress = 0;
      state.startedAt = 0;
      resize();
      cancelAnimationFrame(state.raf);
      state.raf = requestAnimationFrame(loop);
      closeBtn.focus();
    },
    hide() {
      state.shown = false;
      layer.classList.remove("show");
      cancelAnimationFrame(state.raf);
      setBackgroundInert(false);
    },
    focus(region: string) {
      if (!state.shown) this.show();
      focusRegion(region);
    },
    destroy() {
      cancelAnimationFrame(state.raf);
      setBackgroundInert(false);
      ro.disconnect();
      canvas.removeEventListener("click", onCanvasClick);
      canvas.removeEventListener("mousemove", onCanvasMove);
      window.removeEventListener("keydown", onKey);
      layer.remove();
    },
  };
}
