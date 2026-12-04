import type { MonthPoint } from "../core/model.ts";

export interface Viewport {
  width: number;
  height: number;
}

const PAD_L = 34;
const PAD_R = 14;
const PAD_T = 10;
const PAD_B = 18;
const Y_MIN = -2.5;
const Y_MAX = 4.5;

export function drawChart(ctx: CanvasRenderingContext2D, v: Viewport, points: MonthPoint[], cursor: number): void {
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

  const clamped = Math.min(Math.max(cursor, 0), points.length - 1);

  // 全量淡线
  ctx.strokeStyle = "rgba(255, 122, 69, 0.25)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(x(i), y(p.t));
    else ctx.lineTo(x(i), y(p.t));
  });
  ctx.stroke();

  // 已播部分：填充 + 亮线
  ctx.beginPath();
  ctx.moveTo(x(0), y(0));
  for (let i = 0; i <= clamped; i++) ctx.lineTo(x(i), y(points[i].t));
  ctx.lineTo(x(clamped), y(0));
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, PAD_T, 0, h - PAD_B);
  fill.addColorStop(0, "rgba(255, 122, 69, 0.32)");
  fill.addColorStop(1, "rgba(255, 122, 69, 0)");
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.strokeStyle = "#ff7a45";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= clamped; i++) {
    if (i === 0) ctx.moveTo(x(i), y(points[i].t));
    else ctx.lineTo(x(i), y(points[i].t));
  }
  ctx.stroke();

  // 光标
  const frac = clamped - Math.floor(clamped);
  const cx = x(clamped);
  const cy = y(points[clamped].t + (points[Math.min(clamped + 1, points.length - 1)].t - points[clamped].t) * frac);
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

  // 月份刻度（每 3 个月）
  ctx.fillStyle = "rgba(139, 155, 184, 0.7)";
  ctx.font = "10px Consolas, monospace";
  ctx.textAlign = "center";
  points.forEach((p, i) => {
    if (i % 3 !== 0) return;
    ctx.fillText(p.label.slice(2).replace("-", "/"), x(i), h - 4);
  });
}
