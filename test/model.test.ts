// 验收测试：M1–M5（docs/03 §3 T0；docs/02 §5.5；M5 = T7 真实数据对比）
// 运行：node test/model.test.ts   （Node 24 原生跑 .ts，无需编译）
import assert from "node:assert/strict";
import {
  DEMO_WIND,
  DEFAULT_PARAMS,
  SCENARIO_INIT,
  indexAt,
  peakOf,
  simulate,
  smooth3,
} from "../src/core/model.ts";
import { judgeRun } from "../src/core/challenge.ts";
import { OBSERVED_2026, RECORD_HIGH } from "../src/data/oni.ts";

function check(name: string, fn: () => void): void {
  fn();
  console.log(`PASS  ${name}`);
}

// M1：零强迫衰减，不爆炸
check("M1 零强迫衰减", () => {
  const pts = simulate(240, () => 0, { t: 1, h: 0 });
  const maxAbs = Math.max(...pts.map((p) => Math.abs(p.t)));
  assert.ok(maxAbs < 1.3, `max|T| = ${maxAbs.toFixed(3)} 不应爆炸`);
  assert.ok(Math.abs(pts[239].t) < 0.05, `T(240) = ${pts[239].t.toFixed(4)} 应衰减到 0`);
});

// M2：持续西风异常 → 一次完整 ENSO 循环
check("M2 完整循环", () => {
  const pts = simulate(120, (i) => (i < 30 ? 0.5 : 0), { t: 0, h: 0 });
  const peak = peakOf(pts);
  assert.ok(peak.value > 1.5, `峰值 ${peak.value.toFixed(2)} 应 > +1.5`);
  const afterPeak = pts.slice(peak.i).map((p) => p.t);
  assert.ok(Math.min(...afterPeak) < -0.3, `峰后应摆到冷位相（min ${Math.min(...afterPeak).toFixed(2)}）`);
});

// M3：自由振荡周期 2–7 年
check("M3 周期 2–7 年", () => {
  const pts = simulate(240, () => 0, { t: 1, h: 0 });
  const peaks: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    if (pts[i].t > pts[i - 1].t && pts[i].t > pts[i + 1].t) peaks.push(i);
  }
  assert.ok(peaks.length >= 2, "至少要有 2 个峰才能测周期");
  const periods = peaks.slice(1).map((p, idx) => p - peaks[idx]);
  const avg = periods.reduce((a, b) => a + b, 0) / periods.length;
  assert.ok(avg >= 24 && avg <= 84, `周期 ${avg.toFixed(0)} 个月应在 24–84 之间`);
});

// M4：强强迫可达 2026 峰值，判定为 S
check("M4 复刻 2026（S 档）", () => {
  const pts = simulate(DEMO_WIND.length, (i) => DEMO_WIND[i] ?? 0, SCENARIO_INIT);
  const oct = indexAt(pts, "2026-10");
  const dec = indexAt(pts, "2026-12");
  const peak = peakOf(pts);
  assert.ok(oct > 3.0 && oct < 3.5, `2026-10 = ${oct.toFixed(2)} 应在 3.0–3.5`);
  assert.ok(dec >= 3.2 && dec <= 3.5, `2026-12 = ${dec.toFixed(2)} 应在 3.2–3.5`);
  assert.equal(peak.label, "2026-12", `峰值应落在 2026-12（实际 ${peak.label}）`);
  const r = judgeRun({ months: pts, wwbCount: 2 });
  assert.equal(r.grade, "S", `判定应为 S（实际 ${r.grade} ${r.fail ?? ""}）`);
});

// M5：模拟与 NOAA ONI 真实观测对比（T7）
// 口径：ONI 是 3 个月滑动平均，模拟给的是单月指数；比较用 smooth3 之后的曲线。
// 验收：①发展期（2026-04 起）平均绝对差 ≤ 0.4°C；②峰值月份一致；③模拟峰值超过 1950–2025 记录。
check("M5 与 NOAA ONI 对比", () => {
  const pts = simulate(DEMO_WIND.length, (i) => DEMO_WIND[i] ?? 0, SCENARIO_INIT);
  const sm = smooth3(pts);
  const resid = OBSERVED_2026.filter((o) => o.monthIndex >= 6).map((o) =>
    Math.abs(sm[o.monthIndex].t - o.value),
  );
  const meanAbs = resid.reduce((a, b) => a + b, 0) / resid.length;
  assert.ok(meanAbs <= 0.4, `发展期平均绝对差 ${meanAbs.toFixed(2)} 应 ≤ 0.4（ONI 3 个月平均 vs 模拟 3 个月平均）`);

  const observedPeakIdx = OBSERVED_2026.reduce((best, o) => (o.value > best.value ? o : best), OBSERVED_2026[0]);
  assert.equal(observedPeakIdx.monthIndex, 12, "观测窗口内峰值应落在窗口未端（SON 2026）");
  const peak = peakOf(pts);
  assert.equal(peak.label, "2026-12", `模拟峰值应落在 2026-12（实际 ${peak.label}）`);
  assert.ok(peak.value > RECORD_HIGH.value, `模拟峰值 ${peak.value.toFixed(2)} 应超过 1950–2025 最高 ${RECORD_HIGH.value}`);
});

console.log("\n模型参数：", DEFAULT_PARAMS);
console.log("全部通过：M1–M5 ✓");
