// T4 独立预览页（框架代码，李一般不需要改它；
// 演示卡片直接复用产品内容源 CONTENT.discoveries，不在预览里另写文案；不要改函数签名与事件约定）。
import { mountDiscoveryCard } from "../src/components/DiscoveryCard.ts";
import { CONTENT, type DiscoveryCard } from "../src/data/content.ts";
import "../src/components/DiscoveryCard.css";

// 预览页直接复用产品内容源，保证和线上卡片一字不差（不要在预览里另写一版文案）。
const DEMO: DiscoveryCard[] = CONTENT.discoveries;

const stage = document.getElementById("stage-cards") as HTMLDivElement;
const progressEl = document.getElementById("progress") as HTMLSpanElement;

const collected = new Set<string>();
const handles = DEMO.map((card) =>
  mountDiscoveryCard(stage, {
    card,
    onDismiss: () => refresh(),
    onCollected: () => {
      collected.add(card.id);
      refresh();

// 方便截图/演示：/preview/discovery-card.html#card=0 自动显示第 1 张
const m = /card=(\d+)/.exec(location.hash);
if (m) {
  const i = Number(m[1]);
  hideAll();
  handles[i]?.show();
}
    },
  }),
);

function refresh(): void {
  progressEl.textContent = `已发现 ${collected.size} / ${DEMO.length}`;
}

function hideAll(): void {
  handles.forEach((h) => h.hide());
}

document.querySelectorAll<HTMLButtonElement>("button[data-i]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const i = Number(btn.dataset.i);
    hideAll();
    handles[i]?.show();
  });
});

document.getElementById("hide-all")?.addEventListener("click", hideAll);

refresh();

// 方便截图/演示：/preview/discovery-card.html#card=0 自动显示第 1 张
const m = /card=(\d+)/.exec(location.hash);
if (m) {
  const i = Number(m[1]);
  hideAll();
  handles[i]?.show();
}
