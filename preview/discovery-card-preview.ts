// T4 独立预览页（框架代码，李一般不需要改它；
// 如需调整演示文案可以直接改 DEMO 数组，但不要改函数签名与事件约定）。
import { mountDiscoveryCard } from "../src/components/DiscoveryCard.ts";
import type { DiscoveryCard } from "../src/data/content.ts";
import "../src/components/DiscoveryCard.css";

const DEMO: DiscoveryCard[] = [
  {
    id: "wind",
    title: "风是开关",
    body: "西太平洋的信风一旦松劲，暖水就向东跑。2026 年的两次西风暴发，把整片暖池推到了太平洋中间。",
    takeaway: "信风一松，暖水东流。",
  },
  {
    id: "feedback",
    title: "自己加速的正反馈",
    body: "暖水东移让信风更弱，信风更弱又让暖水继续东移——一个越转越快的循环，直到暖水库存被掏空。",
    takeaway: "暖水推着风走，风又推着暖水走。",
  },
  {
    id: "delay",
    title: "摆回来的延迟负反馈",
    body: "暖水库存见底后，赤道潜流开始从西边补货，把系统拉回中性甚至拉尼娜——大约两三年一个来回。",
    takeaway: "走到头会自己摆回来。",
  },
  {
    id: "teleconnection",
    title: "影响会传遍全球",
    body: "海温一变，大气环流跟着变：中国冬季冷空气与降水、南美沿岸鱼汛、北美风暴路径都会受到牵连。",
    takeaway: "一片海，牵动整个地球的天气。",
  },
];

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
