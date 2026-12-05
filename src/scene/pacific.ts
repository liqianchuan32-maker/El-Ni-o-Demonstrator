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
  /** 帧时间（秒），用于海流/箭头的细微动画；不传则用 performance.now()。 */
  time?: number;
  /** 画质档位：弱机用 low，减少粒子/羽化/风矢数量。 */
  quality?: SceneQuality;
}

export type SceneQuality = "high" | "low";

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

// 确定性伪随机：让海面纹理/暖舌羽化每帧稳定、不闪。
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

  // 海面纹理：很淡的焦散弧线 + 细碎亮点（静态缓存，不参与每帧动画）
  const rng = mulberry32(20261204);
  ctx.save();
  for (let i = 0; i < 160; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 8 + rng() * 26;
    const a0 = rng() * Math.PI * 2;
    ctx.strokeStyle = `rgba(125, 190, 255, ${0.03 + rng() * 0.03})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a0 + 0.35 + rng() * 0.55);
    ctx.stroke();
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(160, 215, 255, ${0.02 + rng() * 0.03})`;
    ctx.fillRect(rng() * w, rng() * h, 1, 1);
  }
  ctx.restore();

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

  // 陆地细节：极淡颗粒，避免大色块发死
  const grain = mulberry32(77);
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = `rgba(190, 220, 255, ${0.015 + grain() * 0.02})`;
    ctx.fillRect(grain() * v.width, grain() * v.height, 1, 1);
  }
  ctx.restore();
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

  // 边缘羽化：沿椭圆边界撒一圈低透明度柔光，打散硬边。
  // 弱机档跳过这一步，省掉每帧 26 个径向渐变。
  if (s.quality !== "low") {
    const prng = mulberry32(2026);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, ry / rx);
    const col = warm ? "255, 132, 72" : "88, 198, 255";
    for (let i = 0; i < 26; i++) {
      const th = (i / 26) * Math.PI * 2 + prng() * 0.22;
      const rad = 0.84 + prng() * 0.2;
      const px = Math.cos(th) * rx * rad;
      const py = Math.sin(th) * rx * rad;
      const r = rx * (0.09 + prng() * 0.1);
      const g3 = ctx.createRadialGradient(px, py, 0, px, py, r);
      g3.addColorStop(0, `rgba(${col}, ${alpha * (0.07 + prng() * 0.06)})`);
      g3.addColorStop(1, `rgba(${col}, 0)`);
      ctx.fillStyle = g3;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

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


// ---------------------------------------------------------------- 海流粒子

interface FlowParticle {
  lon: number;
  lat: number;
  age: number;
  phase: number;
  speed: number;
}

let flowParticles: FlowParticle[] = [];
let flowView: Viewport | null = null;
let flowClock = 0;

function seedFlow(count: number): FlowParticle[] {
  const arr: FlowParticle[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      lon: 106 + Math.random() * 182,
      lat: -21 + Math.random() * 42,
      age: Math.random() * 3,
      phase: Math.random() * Math.PI * 2,
      speed: 0.7 + Math.random() * 0.65,
    });
  }
  return arr;
}

function ensureFlow(v: Viewport, count: number): void {
  if (flowParticles.length === count && flowView && flowView.width === v.width && flowView.height === v.height) {
    return;
  }
  flowParticles = seedFlow(count);
  flowView = { width: v.width, height: v.height };
}

/** 海流粒子：随风向漂移的短拖尾，让"水在动"看得见。 */
function drawFlow(ctx: CanvasRenderingContext2D, v: Viewport, s: SceneState): void {
  const low = s.quality === "low";
  ensureFlow(v, low ? 84 : 180);
  const now = s.time ?? performance.now() / 1000;
  const dt = flowClock > 0 ? clamp(now - flowClock, 0.001, 0.05) : 1 / 60;
  flowClock = now;

  const strength = clamp(Math.abs(s.wind - 0.25) / 1.0, 0, 1);
  const warm = s.wind > 0.55;
  const u = (s.wind - 0.25) * 6.5; // 经度/秒
  const cr = warm ? 255 : 125;
  const cg = warm ? 186 : 211;
  const cb = warm ? 120 : 252;

  ctx.save();
  ctx.lineCap = "round";
  for (const p of flowParticles) {
    const drift = Math.sin(p.lon * 0.045 + p.phase) * 0.55 + Math.sin(p.lat * 0.3 + now * 0.55 + p.phase * 1.7) * 0.3;
    p.lon += u * p.speed * dt;
    p.lat += drift * dt * 0.55;
    p.age += dt;

    if (p.lon > 289) {
      p.lon = 108 + (p.lon - 289);
      p.lat = -20 + Math.random() * 40;
      p.age = 0;
    } else if (p.lon < 106) {
      p.lon = 288 - (106 - p.lon);
      p.lat = -20 + Math.random() * 40;
      p.age = 0;
    }
    if (p.lat > 23 || p.lat < -23) {
      p.lat = clamp(p.lat, -21, 21);
      p.age = 0;
    }

    const edge = Math.min(clamp((p.lon - 106) / 6, 0, 1), clamp((289 - p.lon) / 6, 0, 1), clamp((23 - Math.abs(p.lat)) / 4, 0, 1));
    const fade = Math.min(1, p.age / 0.6) * edge;
    const gust = 0.5 + 0.5 * Math.sin(now * 1.6 - p.lon * 0.14 + p.phase);
    const a = (0.04 + (0.12 + 0.20 * gust) * strength + 0.03 * Math.sin(p.phase + now * 1.4)) * fade;
    if (a < 0.012) continue;

    const tail = 0.8 + 0.7 * strength;
    const p0 = project([p.lon, p.lat], v);
    const p1 = project([p.lon - u * tail, p.lat - drift * 0.4], v);
    if (low) {
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${a * 0.8})`;
    } else {
      const g = ctx.createLinearGradient(p1.x, p1.y, p0.x, p0.y);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},${a})`);
      ctx.strokeStyle = g;
    }
    ctx.lineWidth = 0.9 + 0.8 * strength + (p.speed - 0.7) * 1.2;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p0.x, p0.y);
    ctx.stroke();
    if (!low) {
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${Math.min(0.9, a * 1.3)})`;
      ctx.beginPath();
      ctx.arc(p0.x, p0.y, 0.9 + 0.7 * p.speed, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawWind(ctx: CanvasRenderingContext2D, v: Viewport, s: SceneState): void {
  const low = s.quality === "low";
  const east = s.wind > 0.42;
  const strength = clamp(Math.abs(s.wind - 0.25) / 1.0, 0, 1);
  const len = v.width * (0.012 + 0.026 * strength);
  const alpha = 0.40 + 0.55 * strength;
  const color = east ? `rgba(255, 186, 120, ${alpha})` : `rgba(125, 211, 252, ${alpha})`;

  const now = s.time ?? performance.now() / 1000;
  const rows = low ? [-12, -4, 4, 12] : [-16, -10, -4, 4, 10, 16];
  const lonStep = low ? 22 : 12;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1 + strength * 1.3;
  ctx.lineCap = "round";
  for (const lat of rows) {
    const rowPhase = lat * 0.37;
    for (let lon = 150; lon <= 284; lon += lonStep) {
      const p = project([lon, lat], v);
      const dir = east ? 1 : -1;
      // 阵风带：一条自西向东（反相时向西）流动的亮度波 + 轻微呼吸
      const gust = Math.sin(now * 1.6 - lon * 0.14 + rowPhase);
      const breath = low ? 0 : Math.sin(now * 2.4 + lon * 0.08 + lat * 0.25);
      ctx.globalAlpha = clamp(0.55 + 0.30 * gust + 0.15 * breath, 0.35, 1);
      const lenK = 0.70 + 0.30 * Math.sin((lon + lat) * 0.12 + now * 0.9);
      const half = len * lenK;
      const bob = low ? 0 : Math.sin(now * 1.1 + lon * 0.09 + lat * 0.4) * 1.5;
      const y = p.y + bob;
      ctx.beginPath();
      ctx.moveTo(p.x - dir * half * 0.5, y);
      ctx.lineTo(p.x + dir * half * 0.5, y);
      ctx.stroke();
      const tipX = p.x + dir * half * 0.5;
      const head = Math.max(4, half * 0.30);
      ctx.beginPath();
      ctx.moveTo(tipX, y);
      ctx.lineTo(tipX - dir * head, y - head * 0.55);
      ctx.moveTo(tipX, y);
      ctx.lineTo(tipX - dir * head, y + head * 0.55);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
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
  const dpr = s.quality === "low" ? 1 : Math.min(window.devicePixelRatio || 1, 2);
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
  drawFlow(ctx, v, s);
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
