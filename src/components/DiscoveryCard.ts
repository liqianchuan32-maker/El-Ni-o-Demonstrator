import type { DiscoveryCard as DiscoveryCardData } from "../data/content.ts";

// ============================================================
// M2 组件（李负责，docs/03 §5）
// 这里是"最小可运行骨架"：能挂载、能关闭、能被发现计数。
// 李按 docs/02 §14.3 的视觉规范替换样式与交互即可，不要改函数签名。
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

export function mountDiscoveryCard(root: HTMLElement, opts: DiscoveryCardOptions): DiscoveryCardHandle {
  const el = document.createElement("div");
  el.className = "discovery-card";
  el.innerHTML = `
    <div class="dc-head">发现 · ${opts.card.title}</div>
    <p class="dc-body">${opts.card.body}</p>
    <p class="dc-takeaway">一句话带走：${opts.card.takeaway}</p>
    <button class="dc-close" type="button">收下（Enter）</button>
  `;

  let visible = false;

  const show = (): void => {
    visible = true;
    el.classList.add("show");
    opts.onCollected?.();
  };

  const hide = (): void => {
    visible = false;
    el.classList.remove("show");
    opts.onDismiss?.();
  };

  el.querySelector<HTMLButtonElement>(".dc-close")?.addEventListener("click", hide);
  document.addEventListener("keydown", (e) => {
    if (visible && e.key === "Enter") hide();
  });

  root.appendChild(el);
  return { show, hide };
}
