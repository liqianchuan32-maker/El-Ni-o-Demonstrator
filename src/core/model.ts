// 厄尔尼诺概念模型：recharge oscillator（充放电振子）
// 两个状态量：
//   t = Niño3.4 海温异常（°C）
//   h = 暖水库存（无量纲，正 = 西太平洋暖水堆积）
// 物理直觉：
//   - t 上升时暖水被向东输送、库存被消耗（-cH * t）
//   - 库存高时东太平洋更容易变暖（+b * h）
//   - 西风异常（WWB）直接加热东太平洋（+cw * wind），同时把暖水推走、库存释放（-hw * wind）
//   - 强信风（wind < 0）把暖水堆回西边、库存充电（-hw * wind > 0）
//   - 正反馈使 t 自我放大（+a * t），三次项 -k*t^3 防止失控
// 参数按 docs/03 的 M1–M4 验收测试标定（见 test/model.test.ts）。
// 演示风序列也标定到 2026 记录：2026-05 ≈ +0.55、2026-10 ≈ +3.30、2026-12 ≈ +3.40。

export interface ModelParams {
  a: number; // t 的自增长（Bjerknes 正反馈）
  b: number; // h 对 t 的加热
  cH: number; // t 对 h 的消耗（放电）
  d: number; // h 的回归阻尼（充电）
  cw: number; // 西风异常对 t 的直接加热
  hw: number; // 西风异常对 h 的充能
  k: number; // 三次方饱和项
  substeps: number; // 每月积分子步数
}

export const DEFAULT_PARAMS: ModelParams = {
  a: 0.182,
  b: 0.163,
  cH: 0.144,
  d: 0.085,
  cw: 0.499,
  hw: 0.637,
  k: 0.0067,
  substeps: 6,
};

export interface ModelState {
  /** Niño3.4 海温异常（°C） */
  t: number;
  /** 暖水库存（无量纲） */
  h: number;
}

export interface MonthPoint {
  /** 0 起的月份序号 */
  i: number;
  /** 形如 "2026-04" */
  label: string;
  /** 该月西风异常强度：负 = 强信风，0 = 中性，1 = 强西风暴发 */
  wind: number;
  t: number;
  h: number;
}

/** 场景起点：2025 年 10 月（与 2026 事件时间轴一致） */
export const SCENARIO_START = { year: 2025, month: 10 } as const;

/** 演示起点：2025 年 9 月的状态（弱拉尼娜尾声，暖水库存中等） */
export const SCENARIO_INIT: ModelState = { t: -0.165, h: 0.868 };

/** T0 演示风序列：强信风 → 弱信风 → 两次西风暴发（2026-06 / 2026-10） */
export const DEMO_WIND: readonly number[] = [
  -0.311, -0.311, -0.311, -0.311, -0.311, -0.311,
  0.10, 0.16,
  1.2,
  0.29, 0.29, 0.29,
  1.24,
  0.29, 0.29,
];

export function monthLabel(i: number): string {
  const total = SCENARIO_START.year * 12 + (SCENARIO_START.month - 1) + i;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** 推进一个月：欧拉法，substeps 个子步，月初施加风强迫。 */
export function stepMonth(state: ModelState, wind: number, p: ModelParams = DEFAULT_PARAMS): ModelState {
  let { t, h } = state;
  const dt = 1 / p.substeps;
  for (let s = 0; s < p.substeps; s++) {
    const dtT = p.a * t + p.b * h + p.cw * wind - p.k * t * t * t;
    const dtH = -p.cH * t - p.d * h - p.hw * wind;
    t += dtT * dt;
    h += dtH * dt;
  }
  return { t, h };
}

/** 按给定风强迫序列模拟 months 个月，返回逐月轨迹。 */
export function simulate(
  months: number,
  windAt: (i: number) => number,
  init: ModelState = SCENARIO_INIT,
  p: ModelParams = DEFAULT_PARAMS,
): MonthPoint[] {
  let state: ModelState = { t: init.t, h: init.h };
  const out: MonthPoint[] = [];
  for (let i = 0; i < months; i++) {
    const wind = windAt(i);
    state = stepMonth(state, wind, p);
    out.push({ i, label: monthLabel(i), wind, t: state.t, h: state.h });
  }
  return out;
}

/** 取某个月的 t，找不到返回 NaN。 */
export function indexAt(points: MonthPoint[], label: string): number {
  const hit = points.find((m) => m.label === label);
  return hit ? hit.t : Number.NaN;
}

/** 一次运行里的峰值（含月份）。 */
export function peakOf(points: MonthPoint[]): { value: number; label: string; i: number } {
  let best = { value: -Infinity, label: "", i: -1 };
  for (const m of points) {
    if (m.t > best.value) best = { value: m.t, label: m.label, i: m.i };
  }
  return best;
}

/**
 * 3 个月滑动平均（居中窗口），用于与 NOAA ONI 的三个月平均口径对比。
 * 端点用可用的邻居复制，避免边界归零。
 */
export function smooth3(points: MonthPoint[]): MonthPoint[] {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)].t;
    const c = points[Math.min(points.length - 1, i + 1)].t;
    return { ...p, t: (a + p.t + c) / 3 };
  });
}
