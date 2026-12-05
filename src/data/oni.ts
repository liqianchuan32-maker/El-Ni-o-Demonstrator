// ！！！自动生成，请勿手改：python tools/build-oni.py ！！！
// 数据来源：NOAA CPC ONI（ERSSTv5，1991–2020 基准，3 个月滑动平均）
// 抓取时间：2026-12-05；窗口：2025-10 .. 2026-12

export interface ObservedOniPoint {
  /** 场景月索引：0 = 2025-10 */
  monthIndex: number;
  season: string;
  /** ONI 值（°C，3 个月滑动平均） */
  value: number;
}

export const ONI_SOURCE = 'NOAA CPC ONI（3 个月滑动平均，1991–2020 基准）';
export const OBSERVED_UNTIL = '2026-11';

/** 窗口内的实测 ONI 点（场景第 0 个月 = 2025-10） */
export const OBSERVED_2026: ObservedOniPoint[] = [
  { monthIndex: 0, season: 'SON 2025', value: -0.57 },
  { monthIndex: 1, season: 'OND 2025', value: -0.61 },
  { monthIndex: 2, season: 'NDJ 2025', value: -0.60 },
  { monthIndex: 3, season: 'DJF 2026', value: -0.39 },
  { monthIndex: 4, season: 'JFM 2026', value: -0.21 },
  { monthIndex: 5, season: 'FMA 2026', value: 0.11 },
  { monthIndex: 6, season: 'MAM 2026', value: 0.46 },
  { monthIndex: 7, season: 'AMJ 2026', value: 0.95 },
  { monthIndex: 8, season: 'MJJ 2026', value: 1.39 },
  { monthIndex: 9, season: 'JJA 2026', value: 1.80 },
  { monthIndex: 10, season: 'JAS 2026', value: 2.16 },
  { monthIndex: 11, season: 'ASO 2026', value: 2.51 },
  { monthIndex: 12, season: 'SON 2026', value: 2.73 },
];

/** 1950–2025 年最高 ONI（2015 年，2.59°C） */
export const RECORD_HIGH = { value: 2.59, label: '1950–2025 最高 +2.59（2015-16）' };

/** 历史最强厄尔尼诺（供档案/对比条用） */
export interface RecordEvent { label: string; value: number }
export const HISTORY_TOP: RecordEvent[] = [
  { label: '1982-83', value: 2.14 }, 
  { label: '1997-98', value: 2.37 }, 
  { label: '2015-16', value: 2.59 }, 
  { label: '2023-24', value: 1.99 }, 
  { label: '2026（观测，至 11 月）', value: 2.73 }, 
];

/** WMO/CMA 2026-12 峰值报道（不是 ONI 观测，是月指数预测） */
export const PRESS_PEAK = { low: 3.3, high: 3.5, month: '2026-12' };
