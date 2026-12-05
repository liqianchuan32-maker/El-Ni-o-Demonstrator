import type { MonthPoint } from "./model.ts";
import { indexAt } from "./model.ts";

// 复刻 2026 挑战的判定逻辑（docs/03 §6）。
// T0/T1 阶段先给可运行的纯函数版本；T9 接状态机时只调用它，不另写逻辑。

export type Grade = "S" | "A" | "B";
export type FailureId = "F1" | "F2" | "F3" | "F4" | "F5";

export interface JudgeInput {
  months: MonthPoint[];
  /** 玩家一共做了几次西风暴发 */
  wwbCount: number;
}

export interface JudgeResult {
  grade: Grade;
  fail: FailureId | null;
  /** 给玩家看的一句话 */
  note: string;
}

export function judgeRun(input: JudgeInput): JudgeResult {
  const may = indexAt(input.months, "2026-05");
  const oct = indexAt(input.months, "2026-10");
  const dec = indexAt(input.months, "2026-12");

  if (input.wwbCount === 0) {
    return { grade: "B", fail: "F5", note: "一次西风暴发都没有，暖水没被推过去。" };
  }
  if (may < 0.5) {
    return { grade: "B", fail: "F1", note: "信风没松到临界点，暖水推不过去，正反馈启动不了。" };
  }
  if (oct < 1.5 && input.wwbCount < 2) {
    return { grade: "B", fail: "F2", note: "暖水库存不够，西风暴发推不出强厄尔尼诺。" };
  }
  if (oct >= 3.45) {
    return { grade: "A", fail: "F4", note: "用力过猛：峰值提前、出现超调。" };
  }
  if (dec < 2.8) {
    return { grade: "A", fail: "F3", note: "爆发太晚，错过了 2026 年的窗口。" };
  }
  if (dec >= 3.2 && dec <= 3.5 && Math.abs(oct - 3.34) <= 0.15) {
    return { grade: "S", fail: null, note: "复刻成功：10 月 +3.34°C、12 月见顶，和 2026 的实测对上了。" };
  }
  return { grade: "A", fail: null, note: "很接近了，再调一下力度或时机。" };
}
