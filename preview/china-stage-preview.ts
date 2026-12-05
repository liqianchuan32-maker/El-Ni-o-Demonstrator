// T6c 预览页：中国影响舞台（地图 + 影响卡同屏联动）。
// URL：?region=中国南方&clean=1&quality=low
//   region=xxx 打开后自动聚焦该区域
//   clean=1   隐藏日志（截图用）
//   quality=low 用低画质底图测降级
import "../src/style.css";
import "../src/components/ChinaImpactStage.css";
import { CONTENT } from "../src/data/content.ts";
import { mountChinaImpactStage } from "../src/components/ChinaImpactStage.ts";

const params = new URLSearchParams(location.search);
const clean = params.get("clean") === "1";
const requestedRegion = params.get("region");

const root = document.getElementById("stage-root");
if (!root) throw new Error("缺少 #stage-root");

const logEl = document.getElementById("log");
let closes = 0;
let lastRegion = "—";
// 调试计数（供自动化冒烟测试读取；clean=1 时日志隐藏但计数仍可读）
const debugState = { closes: 0, lastRegion: "—" };
(window as unknown as { __t6c: typeof debugState }).__t6c = debugState;

const stage = mountChinaImpactStage(root, {
  impacts: CONTENT.impacts,
  onClose: () => {
    closes += 1;
    debugState.closes = closes;
    stage.hide();
    updateLog();
  },
  onRegionFocus: (region) => {
    lastRegion = region;
    debugState.lastRegion = region;
    updateLog();
  },
});

function updateLog(): void {
  if (!logEl) return;
  const text = `onClose: ${closes} · onRegionFocus: ${lastRegion}`;
  logEl.textContent = clean ? "" : text;
}

const showBtn = document.getElementById("btn-show");
const hideBtn = document.getElementById("btn-hide");
const replayBtn = document.getElementById("btn-replay");

showBtn?.addEventListener("click", () => stage.show());
hideBtn?.addEventListener("click", () => stage.hide());
replayBtn?.addEventListener("click", () => {
  stage.hide();
  setTimeout(() => stage.show(), 30);
});

// 打开后自动显示；带 region 参数则聚焦。
setTimeout(() => {
  stage.show();
  if (requestedRegion) stage.focus(requestedRegion);
  updateLog();
}, 250);
