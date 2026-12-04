// 太平洋场景：真实海岸线（Natural Earth 50m，见 coastline.ts）+ 海温距平/信风/发现可视化。
// 投影：等距圆柱，经度 100°E–290°E（=70°W），纬度 40°N–40°S（数据留 ±48° 余量）。
// 静态底图（海洋、经纬网、陆地）只画一次缓存到离屏 canvas，每帧只画动态层。

import { COASTLINE } from "./coastline.ts";

export interface Viewport {
  width: number;
  height: number;
}

export interface SceneState {
  t: number;
  h: number;
  wind: number;
}

const LON_MIN = 100;
const LON_MAX = 290;
const LAT_MAX = 48;
const LAT_MIN = -48;
const VIEW_LAT = 40; // 画面实际纬度范围

function project([lon, lat]: readonly [number, number], v: Viewport): { x: number; y: number } {
  const l = lon < 0 ? lon + 360 : lon;
  return {
    x: ((l - LON_MIN) / (LON_MAX - LON_MIN)) * v.width,
    y: ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * v.height,
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function tongueOpacity(t: number): number {
  return clamp(0.12 + Math.abs(t) * 0.16, 0.12, 0.78);
}

interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  dpr: number;
}

let cached: { ocean: Layer; land: Layer } | null = null;

function makeLayer(w: number, h: number, dpr: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器不支持 2D canvas");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { canvas, ctx };
}

// ---------------------------------------------------------------- 静态底图

function paintOcean(ctx: CanvasRenderingContext2D, v: Viewport): void {
  const { width: w, height: h } = v;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#050b1a");
  bg.addColorStop(0.45, "#071329");
  bg.addColorStop(0.75, "#061124");
  bg.addColorStop(1, "#04080f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 暖池的静态微光（西太平洋常年偏暖）
  const pool = project([142, 8], v);
  const poolGlow = ctx.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, w * 0.22);
  poolGlow.addColorStop(0, "rgba(255, 138, 61, 0.10)");
  poolGlow.addColorStop(0.6, "rgba(255, 138, 61, 0.04)");
  poolGlow.addColorStop(1, "rgba(255, 138, 61, 0)");
  ctx.fillStyle = poolGlow;
  ctx.fillRect(0, 0, w, h);

  // 经纬网
  ctx.lineWidth = 1;
  for (let lon = 110; lon <= 280; lon += 10) {
    const p = project([lon, 0], v);
    const major = lon % 30 === 0;
    ctx.strokeStyle = major ? "rgba(70, 108, 170, 0.13)" : "rgba(56, 92, 150, 0.06)";
    ctx.beginPath();
    ctx.moveTo(p.x, 0);
    ctx.lineTo(p.x, h);
    ctx.stroke();
  }
  for (let lat = -40; lat <= 40; lat += 10) {
    const p = project([0, lat], v);
    const major = lat === 0 || lat % 20 === 0;
    ctx.strokeStyle = major ? "rgba(70, 108, 170, 0.13)" : "rgba(56, 92, 150, 0.06)";
    ctx.beginPath();
    ctx.moveTo(0, p.y);
    ctx.lineTo(w, p.y);
    ctx.stroke();
  }

  // 赤道
  const eqY = project([0, 0], v).y;
  ctx.strokeStyle = "rgba(255, 209, 102, 0.30)";
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(w, eqY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 经纬度标注：经度放在南半球赤道外（避开底部图表面板），纬度放在左边缘
  ctx.fillStyle = "rgba(122, 145, 182, 0.5)";
  ctx.font = "9px Consolas, monospace";
  ctx.textAlign = "center";
  const lonLabels: Array<[number, string]> = [
    [120, "120°E"],
    [150, "150°E"],
    [180, "180°"],
    [210, "150°W"],
    [240, "120°W"],
    [270, "90°W"],
  ];
  for (const [lon, label] of lonLabels) {
    const p = project([lon, -22], v);
    ctx.fillText(label, p.x, p.y);
  }
  ctx.textAlign = "left";
  for (const lat of [20, 0, -20]) {
    const p = project([0, lat], v);
    ctx.fillText(lat === 0 ? "0°" : `${Math.abs(lat)}°${lat > 0 ? "N" : "S"}`, 5, p.y - 4);
  }

  // 暗角
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(1, "rgba(0, 0, 0, 0.35)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function paintLand(ctx: CanvasRenderingContext2D, v: Viewport): void {
  const { height: h } = v;

  ctx.beginPath();
  for (const ring of COASTLINE) {
    let started = false;
    for (let i = 0; i < ring.length; i += 2) {
      const p = project([ring[i], ring[i + 1]], v);
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.closePath();
  }

  // 陆地填充：北深南浅，加一点大陆架光晕
  const landFill = ctx.createLinearGradient(0, 0, 0, h);
  landFill.addColorStop(0, "#14243f");
  landFill.addColorStop(0.55, "#101d36");
  landFill.addColorStop(1, "#0b162b");
  ctx.save();
  ctx.shadowColor = "rgba(56, 120, 200, 0.38)";
  ctx.shadowBlur = 16;
  ctx.fillStyle = landFill;
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "rgba(100, 152, 224, 0.55)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

function buildStatic(v: Viewport, dpr: number): void {
  const w = Math.round(v.width);
  const h = Math.round(v.height);
  if (cached && cached.ocean.w === w && cached.ocean.h === h && cached.ocean.dpr === dpr) return;

  const ocean = makeLayer(w, h, dpr);
  paintOcean(ocean.ctx, v);

  const land = makeLayer(w, h, dpr);
  paintLand(land.ctx, v);

  cached = {
    ocean: { canvas: ocean.canvas, w, h, dpr },
    land: { canvas: land.canvas, w, h, dpr },
  };
}

// ---------------------------------------------------------------- 动态层

function drawTongue(ctx: CanvasRenderingContext2D, v: Viewport, s: SceneState): void {
  if (Math.abs(s.t) < 0.08) return;

  const k = clamp(Math.abs(s.t) / 3.6, 0, 1);
  const warm = s.t > 0;
  const xpd = v.width / (LON_MAX - LON_MIN);
  const ypd = v.height / (LAT_MAX - LAT_MIN);
  const lonC = warm ? lerp(170, 238, k) : lerp(236, 256, k);
  const rxDeg = warm ? lerp(38, 82, k) : lerp(26, 40, k);
  const ryDeg = warm ? lerp(5.5, 11.5, k) : lerp(4.5, 7, k);
  const rx = rxDeg * xpd;
  const ry = ryDeg * ypd;
  const c = project([lonC, 0], v);
  const alpha = tongueOpacity(s.t);

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  if (warm) {
    grad.addColorStop(0, `rgba(255, 122, 69, ${alpha})`);
    grad.addColorStop(0.45, `rgba(255, 98, 52, ${alpha * 0.55})`);
    grad.addColorStop(0.75, `rgba(255, 90, 50, ${alpha * 0.22})`);
    grad.addColorStop(1, "rgba(255, 90, 50, 0)");
  } else {
    grad.addColorStop(0, `rgba(56, 189, 248, ${alpha * 0.75})`);
    grad.addColorStop(0.6, `rgba(56, 189, 248, ${alpha * 0.35})`);
    grad.addColorStop(1, "rgba(56, 189, 248, 0)");
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 暖舌前缘再加一块亮区
  if (warm) {
    const core = project([lonC + rxDeg * 0.34, 0], v);
    const crx = rx * 0.42;
    const cry = ry * 0.55;
    ctx.save();
    ctx.translate(core.x, core.y);
    ctx.scale(1, cry / crx);
    const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, crx);
    g2.addColorStop(0, `rgba(255, 170, 110, ${alpha * 0.8})`);
    g2.addColorStop(1, "rgba(255, 170, 110, 0)");
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(0, 0, crx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWind(ctx: CanvasRenderingContext2D, v: Viewport, s: SceneState): void {
  const east = s.wind > 0.42;
  const strength = clamp(Math.abs(s.wind - 0.25) / 1.0, 0, 1);
  const len = v.width * (0.010 + 0.022 * strength);
  const alpha = 0.30 + 0.50 * strength;
  const color = east ? `rgba(255, 186, 120, ${alpha})` : `rgba(125, 211, 252, ${alpha})`;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1 + strength * 1.3;
  ctx.lineCap = "round";
  for (const lat of [-16, -10, -4, 4, 10, 16]) {
    for (let lon = 150; lon <= 284; lon += 11) {
      const p = project([lon, lat], v);
      const dir = east ? 1 : -1;
      const half = len * (0.55 + 0.45 * Math.sin((lon + lat) * 0.12));
      ctx.beginPath();
      ctx.moveTo(p.x - dir * half * 0.5, p.y);
      ctx.lineTo(p.x + dir * half * 0.5, p.y);
      ctx.stroke();
      const tipX = p.x + dir * half * 0.5;
      const tipY = p.y;
      const head = Math.max(4, len * 0.30);
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - dir * head, tipY - head * 0.55);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - dir * head, tipY + head * 0.55);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawNiñoBox(ctx: CanvasRenderingContext2D, v: Viewport): void {
  const a = project([190, 5], v);
  const b = project([240, -5], v);
  ctx.save();
  ctx.fillStyle = "rgba(255, 209, 102, 0.05)";
  ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.strokeStyle = "rgba(255, 209, 102, 0.65)";
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.restore();
  ctx.fillStyle = "rgba(255, 209, 102, 0.9)";
  ctx.font = "11px Consolas, monospace";
  ctx.textAlign = "left";
  ctx.fillText("Niño 3.4", a.x + 6, a.y - 6);
}

function drawLabels(ctx: CanvasRenderingContext2D, v: Viewport): void {
  ctx.fillStyle = "rgba(160, 180, 210, 0.85)";
  ctx.font = "12px 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "left";
  const warmPool = project([137, 16], v);
  ctx.fillText("西太平洋暖池", warmPool.x, warmPool.y);
  const eastPac = project([250, -13], v);
  ctx.fillText("东太平洋", eastPac.x, eastPac.y);
  const coast = project([280, -16], v);
  ctx.fillStyle = "rgba(150, 170, 200, 0.7)";
  ctx.font = "11px 'Microsoft YaHei', sans-serif";
  ctx.fillText("南美沿岸", coast.x - 68, coast.y);
}

// ---------------------------------------------------------------- 入口

export function drawScene(ctx: CanvasRenderingContext2D, v: Viewport, s: SceneState): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  buildStatic(v, dpr);
  if (!cached) return;

  ctx.drawImage(cached.ocean.canvas, 0, 0, v.width, v.height);

  // 低纬海面暖色调（跟随距平强度，透出一点环境色）
  if (s.t > 0.4) {
    const p = project([225, 0], v);
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, v.width * 0.3);
    glow.addColorStop(0, `rgba(255, 120, 60, ${clamp(0.03 + s.t * 0.02, 0.03, 0.10)})`);
    glow.addColorStop(1, "rgba(255, 120, 60, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, v.width, v.height);
  }

  drawTongue(ctx, v, s);
  drawWind(ctx, v, s);

  ctx.drawImage(cached.land.canvas, 0, 0, v.width, v.height);

  drawNiñoBox(ctx, v);
  drawLabels(ctx, v);

  // 左下角状态水印（T10 会换成幕标题）
  ctx.fillStyle = "rgba(230, 238, 248, 0.35)";
  ctx.font = "12px Consolas, monospace";
  ctx.textAlign = "left";
  ctx.fillText(`T = ${s.t >= 0 ? "+" : ""}${s.t.toFixed(1)}°C`, 26, v.height - 26);
}

// 画面实际纬度范围（T10 场景取景用）
export const SCENE_LAT = VIEW_LAT;
