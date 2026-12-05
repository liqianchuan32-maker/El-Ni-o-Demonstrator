import type { MonthPoint } from "../core/model.ts";
import type { ObservedOniPoint } from "../data/oni.ts";

export interface Viewport {
  width: number;
  height: number;
}

export interface ChartOptions {
  /** 实测 ONI（3 个月滑动平均），monthIndex 与 points 下标对应 */
  observed?: ObservedOniPoint[];
  /** 历史最高 ONI 参考线 */
  record?: { value: number; label: string };
  /** 是否显示观测线（演示时可切换） */
  showObserved?: boolean;
  /** 模拟的 3 个月平均（与 ONI 口径对齐的对比线） */
  smoothed?: MonthPoint[];
}

const PAD_L = 34;
const PAD_R = 14;
const PAD_T = 10;
const PAD_B = 18;
const Y_MIN = -2.5;
const Y_MAX = 4.5;

export function drawChart(
  ctx: CanvasRenderingContext2D,
  v: Viewport,
  points: MonthPoint[],
  cursor: number,
  opts: ChartOptions = {},
): void {
  const { width: w, height: h } = v;
  ctx.clearRect(0, 0, w, h);
  if (points.length < 2) return;

  const x = (i: number): number => PAD_L + (i / (points.length - 1)) * (w - PAD_L - PAD_R);
  const y = (t: number): number => PAD_T + ((Y_MAX - t) / (Y_MAX - Y_MIN)) * (h - PAD_T - PAD_B);

  // 网格
  ctx.strokeStyle = "rgba(56, 96, 160, 0.18)";
  ctx.lineWidth = 1;
  for (const g of [-2, 0, 2, 4]) {
    ctx.beginPath();
    ctx.moveTo(PAD_L, y(g));
    ctx.lineTo(w - PAD_R, y(g));
    ctx.stroke();
    ctx.fillStyle = "rgba(139, 155, 184, 0.7)";
    ctx.font = "10px Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText(`${g > 0 ? "+" : ""}${g}`, PAD_L - 6, y(g) + 3);
  }

  // 0 线加亮
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.beginPath();
  ctx.moveTo(PAD_L, y(0));
  ctx.lineTo(w - PAD_R, y(0));
  ctx.stroke();

  // 历史最高 ONI 参考线（1950–2025 最高）
  if (opts.record) {
    ctx.strokeStyle = "rgba(255, 209, 102, 0.5)";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_L, y(opts.record.value));
    ctx.lineTo(w - PAD_R, y(opts.record.value));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255, 209, 102, 0.7)";
    ctx.font = "9px Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillText(opts.record.label, PAD_L + 4, y(opts.record.value) - 4);
  }

  const clamped = Math.min(Math.max(cursor, 0), points.length - 1);
  // 小数进度：i0/i1/frac + tipT，用于让已播部分末端平滑跟随光标
  const i0f = Math.floor(clamped);
  const i1f = Math.min(i0f + 1, points.length - 1);
  const frac = clamped - i0f;
  const tipT = points[i0f].t + (points[i1f].t - points[i0f].t) * frac;

  // 全量淡线
  ctx.strokeStyle = "rgba(255, 122, 69, 0.25)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(x(i), y(p.t));
    else ctx.lineTo(x(i), y(p.t));
  });
  ctx.stroke();

  // 已播部分：填充（末端按小数进度插值，避免每月一跳）
  ctx.beginPath();
  ctx.moveTo(x(0), y(0));
  for (let i = 0; i <= i0f; i++) ctx.lineTo(x(i), y(points[i].t));
  if (frac > 1e-4 && i1f !== i0f) ctx.lineTo(x(clamped), y(tipT));
  ctx.lineTo(x(clamped), y(0));
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, PAD_T, 0, h - PAD_B);
  fill.addColorStop(0, "rgba(255, 122, 69, 0.32)");
  fill.addColorStop(1, "rgba(255, 122, 69, 0)");
  ctx.fillStyle = fill;
  ctx.fill();

  // 实测 ONI：青蓝虚线 + 圆点（随时间轴揭示）
  if (opts.observed && opts.observed.length >= 2 && opts.showObserved !== false) {
    const obs = opts.observed.filter((p) => p.monthIndex <= clamped + 1e-6);
    if (obs.length >= 2) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      obs.forEach((p, i) => {
        if (i === 0) ctx.moveTo(x(p.monthIndex), y(p.value));
        else ctx.lineTo(x(p.monthIndex), y(p.value));
      });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#38bdf8";
      obs.forEach((p) => {
        ctx.beginPath();
        ctx.arc(x(p.monthIndex), y(p.value), 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
      // 最新一个观测点加一圈光
      const last = obs[obs.length - 1];
      ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
      ctx.beginPath();
      ctx.arc(x(last.monthIndex), y(last.value), 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 模拟的 3 个月平均：与 ONI 同口径的对比线（暗金色细线）
  if (opts.smoothed && opts.showObserved !== false) {
    const sm = opts.smoothed;
    ctx.strokeStyle = "rgba(255, 209, 102, 0.55)";
    ctx.lineWidth = 1.2;
    const sm0 = sm[i0f];
    const sm1 = sm[i1f] ?? sm0;
    const smTip = sm0.t + (sm1.t - sm0.t) * frac;
    ctx.beginPath();
    for (let i = 0; i <= i0f; i++) {
      if (i === 0) ctx.moveTo(x(i), y(sm[i].t));
      else ctx.lineTo(x(i), y(sm[i].t));
    }
    if (frac > 1e-4 && i1f !== i0f) ctx.lineTo(x(clamped), y(smTip));
    ctx.stroke();
  }

  // 模拟亮线（画在观测线之上；末端按小数进度插值）
  ctx.strokeStyle = "#ff7a45";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i <= i0f; i++) {
    if (i === 0) ctx.moveTo(x(i), y(points[i].t));
    else ctx.lineTo(x(i), y(points[i].t));
  }
  if (frac > 1e-4 && i1f !== i0f) ctx.lineTo(x(clamped), y(tipT));
  ctx.stroke();
  ctx.lineCap = "butt";

  // 光标（i0/i1/frac/tipT 已在函数开头算好）
  const cx = x(clamped);
  const cy = y(tipT);
  ctx.strokeStyle = "rgba(230, 238, 248, 0.45)";
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(cx, PAD_T);
  ctx.lineTo(cx, h - PAD_B);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // 图例（右上角空白处，右对齐；按最长文本计算宽度，避免超出画布）
  const legendRows: { color: string; dash?: number[]; width: number; text: string }[] = [
    { color: "#ff7a45", width: 2, text: "模拟（单月指数）" },
  ];
  if (opts.observed && opts.showObserved !== false) {
    if (opts.smoothed) {
      legendRows.push({ color: "rgba(255, 209, 102, 0.7)", width: 1.4, text: "模拟 · 3 个月平均" });
    }
    legendRows.push({ color: "rgba(56, 189, 248, 0.85)", dash: [4, 4], width: 1.6, text: "观测 ONI（3 个月平均）" });
  }
  const LB_W = 18;
  const LB_GAP = 5;
  ctx.font = "9px Consolas, monospace";
  const maxTextW = Math.max(...legendRows.map((r) => ctx.measureText(r.text).width));
  const legendX = Math.max(PAD_L + 6, w - PAD_R - maxTextW - LB_W - LB_GAP);
  if (legendRows.length > 1) {
    // 图例底衬：避免曲线穿过文字
    ctx.fillStyle = "rgba(10, 16, 36, 0.62)";
    ctx.beginPath();
    ctx.roundRect(legendX - 6, PAD_T + 1, w - PAD_R - legendX + 8, legendRows.length * 12 + 4, 4);
    ctx.fill();
  }
  ctx.textAlign = "left";
  legendRows.forEach((row, i) => {
    const yy = PAD_T + 6 + i * 12;
    ctx.strokeStyle = row.color;
    ctx.lineWidth = row.width;
    if (row.dash) ctx.setLineDash(row.dash);
    ctx.beginPath();
    ctx.moveTo(legendX, yy);
    ctx.lineTo(legendX + LB_W, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(230, 238, 248, 0.62)";
    ctx.fillText(row.text, legendX + LB_W + LB_GAP, yy + 3);
  });

  // 月份刻度：每月一个小刻度，每 3 个月标文字
  const axisY = h - PAD_B;
  points.forEach((_, i) => {
    ctx.strokeStyle = i % 3 === 0 ? "rgba(139, 155, 184, 0.4)" : "rgba(139, 155, 184, 0.16)";
    ctx.beginPath();
    ctx.moveTo(x(i), axisY + 2);
    ctx.lineTo(x(i), axisY + (i % 3 === 0 ? 7 : 5));
    ctx.stroke();
  });
  ctx.fillStyle = "rgba(139, 155, 184, 0.7)";
  ctx.font = "10px Consolas, monospace";
  ctx.textAlign = "center";
  points.forEach((p, i) => {
    if (i % 3 !== 0) return;
    ctx.fillText(p.label.slice(2).replace("-", "/"), x(i), h - 3);
  });
}
