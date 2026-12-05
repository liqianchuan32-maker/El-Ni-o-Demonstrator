// ============================================================
// T5 证书导出组件：1200×800 PNG，写名字 + 4 个发现
// 契约见 docs/03 §5；视觉照 docs/02 §14.3。零外部依赖，只用系统字体。
// ============================================================
import { drawGlobe } from "./certificate-globe.ts";
import type { DiscoveryCard } from "../data/content.ts";

export const CERT_WIDTH = 1200;
export const CERT_HEIGHT = 800;

export interface CertificateOptions {
  name: string;
  discoveries: DiscoveryCard[];
  date: string;
}

const sans = (s: number, w = 400): string => `${w} ${s}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif`;
const mono = (s: number, w = 400): string => `${w} ${s}px "SF Mono", "Cascadia Mono", "JetBrains Mono", Consolas, monospace`;
const TEXT = "#e6eef8";
const MUTED = "#8fa3c0";
const WARM = "#ff7a45";
const GOLD = "#ffd166";
const LINE = "rgba(120, 160, 220, 0.16)";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left"): void {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
}

// 四角刻度角标 + 右上角真实地球：让证书像一台仪器（纯 Canvas，不用图片）。
function cornerTicks(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.strokeStyle = "rgba(255, 122, 69, 0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.moveTo(cx, cy + dy * 18);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 18, cy);
  }
  ctx.stroke();
}

function discoveryRow(ctx: CanvasRenderingContext2D, item: DiscoveryCard, index: number, x: number, y: number, w: number, h: number): void {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = "rgba(14, 23, 48, 0.72)";
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, `0${index + 1}`, x + 26, y + 49, mono(18, 600), WARM);
  text(ctx, item.title, x + 78, y + 34, sans(19, 600), TEXT);
  text(ctx, `一句话带走 · ${item.takeaway}`, x + 78, y + 60, sans(13.5), GOLD);
}

export function drawCertificate(ctx: CanvasRenderingContext2D, opts: CertificateOptions): void {
  const w = CERT_WIDTH;
  const h = CERT_HEIGHT;
  const name = opts.name.trim() || "探索者";
  const date = opts.date.trim() || "—";
  const picks = opts.discoveries.slice(0, 4);

  ctx.save();
  // 固定按 1200×800 逻辑坐标绘制（忽略调用方 transform），保证导出结果稳定。
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#0d1832");
  bg.addColorStop(0.55, "#0a1024");
  bg.addColorStop(1, "#081020");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  glow(ctx, 1010, 110, 520, "255, 122, 69", 0.14);
  glow(ctx, 140, 720, 480, "56, 189, 248", 0.1);
  drawGlobe(ctx, 1036, 180, 92);

  ctx.strokeStyle = "rgba(255, 122, 69, 0.35)";
  ctx.lineWidth = 1.5;
  roundRect(ctx, 24, 24, w - 48, h - 48, 18);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 209, 102, 0.14)";
  roundRect(ctx, 34, 34, w - 68, h - 68, 14);
  ctx.stroke();
  cornerTicks(ctx, 24, 24, w - 48, h - 48);

  text(ctx, "EL NIÑO DEMONSTRATOR · 太平洋的跷跷板", 72, 72, mono(12), MUTED);
  text(ctx, "CERTIFICATE OF DISCOVERY", w - 72, 72, mono(12), MUTED, "right");
  text(ctx, "我的厄尔尼诺探索证书", w / 2, 162, sans(42, 700), TEXT, "center");
  text(ctx, "授予", w / 2, 214, sans(14), MUTED, "center");
  let nameSize = 30;
  ctx.font = sans(nameSize, 600);
  while (nameSize > 16 && ctx.measureText(name).width > 620) {
    nameSize -= 2;
    ctx.font = sans(nameSize, 600);
  }
  text(ctx, name, w / 2, 258, sans(nameSize, 600), GOLD, "center");
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 180, 274);
  ctx.lineTo(w / 2 + 180, 274);
  ctx.stroke();
  text(ctx, date, w / 2, 300, mono(12), MUTED, "center");

  const x = 72;
  const rowW = w - 144;
  const rowH = 78;
  const start = 322;
  if (picks.length === 0) {
    roundRect(ctx, x, start, rowW, rowH, 10);
    ctx.fillStyle = "rgba(14, 23, 48, 0.72)";
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, "还没有收进任何发现——回到实验里，把信风拨一拨。", x + 28, start + 48, sans(16), MUTED);
  }
  picks.forEach((item, i) => discoveryRow(ctx, item, i, x, start + i * (rowH + 10), rowW, rowH));

  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(72, 714);
  ctx.lineTo(w - 72, 714);
  ctx.stroke();
  text(ctx, "数据来源：NOAA CPC ONI（3 个月滑动平均）· 国家气候中心 2026-12 预测峰值 3.3–3.5°C · WMO 通报 1950 年以来最强", 72, 738, sans(11), MUTED);
  text(ctx, "模型：recharge oscillator 概念模型，非预报；本证书由互动实验生成，仅供科普。", 72, 760, sans(11), MUTED);
  text(ctx, `${picks.length} / 4 项发现`, w - 72, 738, mono(12), GOLD, "right");
  text(ctx, "PACIFIC SEESAW · 2026", w - 72, 760, mono(11), MUTED, "right");
  ctx.restore();
}

// 离屏 canvas 绘制并导出 PNG Blob（可直接 URL.createObjectURL 给 <a download>）。
export function exportCertificatePNG(opts: CertificateOptions): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("浏览器不支持 2D canvas，无法导出证书"));
  drawCertificate(ctx, opts);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("证书导出失败：canvas.toBlob 返回空"))), "image/png");
  });
}
