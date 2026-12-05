// ============================================================
// T6 中国影响卡面板（2×2 网格 · 可聚焦单张）
// 契约见 docs/03（T6）与任务书：mountChinaImpact(root, { cards, onClose?, onRegionFocus? })
//   => { show(), hide(), focus(cardId), destroy() }。主流程由 Lead 集成。
// 2026-12-05 交叉验证修复：角标改面板底一行；新增 destroy()；重复 id 容错；背景 inert。
// 视觉：docs/02 §3.5（第四幕 · 中国影响专章）、§14.3（仪器风）。
// 内容：CONTENT.impacts（4 条官方口径，含来源），本组件不另写文案。
// root 期望是铺满舞台的定位容器（如 index.html 的 #card-layer）；组件内部绝对定位。
// 零外部字体/图片/CDN：只用系统字体与 CSS 绘制。
// ============================================================
import type { ImpactCard } from "../data/content.ts";

export interface ChinaImpactOptions {
  cards: ImpactCard[];
  onClose?: () => void;
  onRegionFocus?: (region: string) => void;
}

export interface ChinaImpactHandle {
  show(): void;
  hide(): void;
  focus(cardId: string): void;
  /** 卸载：移除 DOM、document 级 keydown 监听与背景 inert（重复 mount 不再累积）。 */
  destroy(): void;
}

/** 每张卡固定角标：与 content.ts 的 INTENSITY_DISCLAIMER 同义（T6 角标文案不带句号）。 */
const CARD_BADGE = "典型影响，非预报；今年请以中央气象台为准";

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

let instanceSeq = 0;

export function mountChinaImpact(root: HTMLElement, opts: ChinaImpactOptions): ChinaImpactHandle {
  const { cards } = opts;
  const titleId = `ci-title-${(instanceSeq += 1)}`;

  const cardHtml = (card: ImpactCard): string => `
    <button class="ci-card" type="button" data-card-id="${escapeHtml(card.id)}" aria-pressed="false">
      <span class="ci-card-top">
        <span class="ci-window">${escapeHtml(card.window)}</span>
      </span>
      <span class="ci-region">${escapeHtml(card.region)}</span>
      <span class="ci-phenomenon" title="${escapeHtml(card.phenomenon)}">${escapeHtml(card.phenomenon)}</span>
      <span class="ci-mechanism">
        <span class="ci-mech-label" aria-hidden="true">机制</span>
        <span class="ci-mechanism-text" title="${escapeHtml(card.mechanism)}">${escapeHtml(card.mechanism)}</span>
      </span>
      <span class="ci-source">来源：${escapeHtml(card.source)}</span>
    </button>`;

  const el = document.createElement("section");
  el.className = "china-impact";
  el.setAttribute("aria-hidden", "true");
  el.setAttribute("inert", ""); // 隐藏态立即不可聚焦/不可交互，避免淡出期间 Tab 落入面板
  el.innerHTML = `
    <div class="ci-backdrop" aria-hidden="true"></div>
    <div class="ci-panel" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <header class="ci-head">
        <div class="ci-heading">
          <span class="ci-eyebrow">第四幕 · 中国影响</span>
          <h2 class="ci-title" id="${titleId}">厄尔尼诺给中国带来的典型影响</h2>
          <p class="ci-sub">四条时间窗 · 点卡片聚焦区域，再点一次取消 · <kbd>Esc</kbd> 关闭</p>
        </div>
        <button class="ci-close" type="button" aria-label="关闭中国影响面板">关闭 <kbd aria-hidden="true">Esc</kbd></button>
      </header>
      <div class="ci-grid">
        ${cards.length > 0 ? cards.map(cardHtml).join("") : '<p class="ci-empty">暂无中国影响数据</p>'}
      </div>
      <div class="ci-foot">${escapeHtml(CARD_BADGE)}</div>
    </div>`;

  const backdrop = el.querySelector<HTMLElement>(".ci-backdrop")!;
  const closeBtn = el.querySelector<HTMLButtonElement>(".ci-close")!;
  const cardEls = Array.from(el.querySelectorAll<HTMLButtonElement>(".ci-card[data-card-id]"));
  const cardById = new Map<string, HTMLButtonElement>();
  const dataById = new Map<string, ImpactCard>();
  for (const card of cards) dataById.set(card.id, card);
  for (const btn of cardEls) {
    const id = btn.dataset.cardId;
    if (id && !cardById.has(id)) cardById.set(id, btn); // 重复 id：focus() 用首个，其余仍可点击
  }
  if (cardById.size !== cardEls.length) {
    console.warn("[T6] 存在重复的 card.id：focus(id) 只命中首个同 id 卡片（其余卡片点击不受影响）");
  }

  let visible = false;
  let selectedId: string | null = null;
  let lastFocused: HTMLElement | null = null;

  const renderSelection = (): void => {
    for (const [id, btn] of cardById) {
      const on = id === selectedId;
      btn.classList.toggle("is-focused", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    }
  };

  const toggleCard = (card: ImpactCard): void => {
    if (selectedId === card.id) {
      selectedId = null; // 再点一次仅取消高亮，不再触发 onRegionFocus
      renderSelection();
      return;
    }
    selectedId = card.id;
    renderSelection();
    opts.onRegionFocus?.(card.region);
  };

  // 卡片是原生 button：点击 / 回车 / 空格都走同一个 click 处理器。
  // 按按钮逐个绑定（而非遍历 cardById），重复 id 时也不会漏掉任何一张卡。
  for (const btn of cardEls) {
    const id = btn.dataset.cardId;
    const card = id ? dataById.get(id) : undefined;
    if (card) btn.addEventListener("click", () => toggleCard(card));
  }

  const focusables = (): HTMLButtonElement[] => [closeBtn, ...cardEls];

  // 背景 inert（交叉验证 #6）：面板打开期间，把面板祖先链上的兄弟节点设为 inert，
  // 关闭/销毁时恢复；read screen 不再能到达背景内容。
  const inertedSiblings: Array<{ el: HTMLElement; had: boolean }> = [];
  const setBackgroundInert = (on: boolean): void => {
    if (on) {
      let node: HTMLElement | null = el;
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

  const show = (): void => {
    if (visible) return;
    visible = true;
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    el.classList.add("show");
    el.setAttribute("aria-hidden", "false");
    el.removeAttribute("inert");
    setBackgroundInert(true);
    closeBtn.focus({ preventScroll: true }); // 打开即可键盘操作：Tab 依次进入 4 张卡
  };

  const hide = (): void => {
    if (!visible) return; // 已隐藏：重复 hide 不再触发 onClose
    visible = false;
    el.classList.remove("show");
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("inert", ""); // 淡出期间也不可聚焦
    selectedId = null; // 收起时清空选中，避免下次打开残留高亮/aria-pressed
    renderSelection();
    setBackgroundInert(false);
    if (lastFocused?.isConnected && !el.contains(lastFocused)) lastFocused.focus({ preventScroll: true });
    lastFocused = null;
    opts.onClose?.(); // 每一轮「显示 → 关闭」只触发一次
  };

  const focusCard = (cardId: string): void => {
    const btn = cardById.get(cardId);
    if (!btn) return;
    if (!visible) show(); // 聚焦前保证面板可见，否则高亮不可见
    if (selectedId !== cardId) {
      selectedId = cardId;
      renderSelection();
    }
    btn.focus({ preventScroll: true });
    btn.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (!visible) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation(); // 面板可见时 Esc 只关面板，不冒泡给主流程
      hide();
      return;
    }
    // 模态隔离：面板可见时，除 Esc 外的按键不再冒泡到主流程（main.ts 的全局快捷键
    // Space / R / 数字键 / 方向键等不应在面板打开时被触发）。只停传播、不 preventDefault，
    // 卡片是原生 button，Enter/Space 的激活默认行为照常发生。
    event.stopPropagation();
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    // 轻量焦点陷阱：Tab 在「关闭按钮 + 4 张卡」之间循环，不溜到面板背后的页面。
    const items = focusables();
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !el.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !el.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  backdrop.addEventListener("click", hide);
  closeBtn.addEventListener("click", hide);
  document.addEventListener("keydown", onKeydown, true);

  const destroy = (): void => {
    document.removeEventListener("keydown", onKeydown, true);
    setBackgroundInert(false);
    el.remove();
    visible = false;
    selectedId = null;
    lastFocused = null;
  };

  root.appendChild(el);
  renderSelection();

  return { show, hide, focus: focusCard, destroy };
}
