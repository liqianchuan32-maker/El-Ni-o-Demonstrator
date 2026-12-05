import type { DiscoveryCard as DiscoveryCardData } from "../data/content.ts";

// ============================================================
// T4 发现卡片组件（M2 李负责，接口见 docs/03 §5，签名不得改）
// 视觉规范：docs/02 §14.3（320px 右侧滑入、4 格进度、收进我的发现）
// ============================================================

export interface DiscoveryCardOptions {
  card: DiscoveryCardData;
  onDismiss?: () => void;
  onCollected?: () => void;
}

export interface DiscoveryCardHandle {
  show: () => void;
  hide: () => void;
}

/** 4 条发现的固定顺序：4 格进度按这个顺序点亮。 */
const ORDER: readonly DiscoveryCardData["id"][] = ["wind", "feedback", "delay", "teleconnection"];

/** 同页多个发现卡共享的"已收下"集合，用来渲染 4/4 进度。 */
const collectedIds = new Set<DiscoveryCardData["id"]>();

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

/** 正文里的数字用等宽字体（docs/02 §14.3：数字用 Consolas 系）。 */
const inlineNumbers = (text: string): string =>
  escapeHtml(text).replace(/(\d+(?:\.\d+)?)/g, '<span class="dc-num">$1</span>');

export function mountDiscoveryCard(root: HTMLElement, opts: DiscoveryCardOptions): DiscoveryCardHandle {
  const { card } = opts;

  const el = document.createElement("aside");
  el.className = "discovery-card";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", `发现：${card.title}`);
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `
    <div class="dc-head">
      <span class="dc-tag">发现</span>
      <span class="dc-dots" role="img" aria-label="已收集 0 / 4"><i></i><i></i><i></i><i></i></span>
      <span class="dc-count" aria-hidden="true">0/4</span>
    </div>
    <h2 class="dc-title">${inlineNumbers(card.title)}</h2>
    <p class="dc-body">${inlineNumbers(card.body)}</p>
    <p class="dc-takeaway">
      <span class="dc-takeaway-kicker">一句话带走</span>
      <span class="dc-takeaway-text">${inlineNumbers(card.takeaway)}</span>
    </p>
    <button class="dc-close" type="button">
      <span>收进我的发现</span><kbd>Enter</kbd>
    </button>
  `;

  const dotsWrap = el.querySelector<HTMLElement>(".dc-dots")!;
  const dots = Array.from(el.querySelectorAll<HTMLElement>(".dc-dots i"));
  const countEl = el.querySelector<HTMLElement>(".dc-count")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".dc-close")!;

  let visible = false;
  let collectedOnce = false;

  const renderProgress = (): void => {
    const count = ORDER.filter((id) => collectedIds.has(id)).length;
    countEl.textContent = `${count}/4`;
    dotsWrap.setAttribute("aria-label", `已收集 ${count} / 4`);
    dots.forEach((dot, i) => dot.classList.toggle("on", collectedIds.has(ORDER[i])));
  };

  const show = (): void => {
    const first = !collectedOnce;
    if (first) {
      collectedOnce = true;
      collectedIds.add(card.id);
    }
    renderProgress(); // 每次展开都刷新，保证进度不是过期快照
    if (!visible) {
      visible = true;
      el.classList.add("show");
      el.setAttribute("aria-hidden", "false");
    }
    if (first) opts.onCollected?.(); // 同一张卡只记一次
  };

  const hide = (): void => {
    if (!visible) return; // 已收起：不重复触发 onDismiss
    visible = false;
    el.classList.remove("show");
    el.setAttribute("aria-hidden", "true");
    opts.onDismiss?.();
  };

  // 关闭方式 1/3：按钮
  closeBtn.addEventListener("click", hide);

  // 关闭方式 2/3：Enter。preventDefault 防止焦点按钮被 Enter 二次激活而重新 show。
  document.addEventListener("keydown", (e) => {
    if (!visible || e.key !== "Enter") return;
    e.preventDefault();
    hide();
  });

  // 关闭方式 3/3：点卡片外空白处（pointerdown 比 click 更跟手）
  document.addEventListener("pointerdown", (e) => {
    if (!visible) return;
    if (e.target instanceof Node && el.contains(e.target)) return;
    hide();
  });

  root.appendChild(el);
  renderProgress(); // 挂载时同步共享进度（同页可能已有卡被收下）
  return { show, hide };
}
