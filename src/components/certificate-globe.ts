// 证书右上角地球：Natural Earth 50m 真实海岸线 + 球面着色（正射投影 + 逐像素光照/高光）。
// 数据由 tools/build-globe.py 从 tools/_data/ne_50m_land.geojson 生成（certificate-land.ts），
// 运行时零外部请求；陆地掩码与地球位图按半径缓存，二次绘制不再重算。
import { WORLD_LAND } from "./certificate-land.ts";

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const GLOBE_LON = 165; // 太平洋视角，朝向观察者的半球以 165°E 为中心
const GLOBE_LAT = 6;
const MASK_W = 720;
const MASK_H = 360;
const SUPERSAMPLE = 2;
const LIGHT = [-0.55, 0.6, 0.58]; // 观察者坐标系里的方向光（左上偏前）

interface LandMask {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

let landMask: LandMask | null = null;
const earthCache = new Map<number, HTMLCanvasElement>();

function makeCanvas(doc: Document, w: number, h: number): HTMLCanvasElement {
  const canvas = doc.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// 把真实海岸线栅格化成 720×360 等距圆柱掩码（白=陆地），只做一次。
function getLandMask(doc: Document): LandMask {
  if (landMask) return landMask;
  const canvas = makeCanvas(doc, MASK_W, MASK_H);
  const mctx = canvas.getContext("2d", { willReadFrequently: true })!;
  mctx.fillStyle = "#fff";
  for (const ring of WORLD_LAND) {
    mctx.beginPath();
    for (let i = 0; i < ring.length; i += 2) {
      const x = ((ring[i] + 180) / 360) * MASK_W;
      const y = ((90 - ring[i + 1]) / 180) * MASK_H;
      if (i === 0) mctx.moveTo(x, y);
      else mctx.lineTo(x, y);
    }
    mctx.closePath();
    mctx.fill();
  }
  landMask = { w: MASK_W, h: MASK_H, data: mctx.getImageData(0, 0, MASK_W, MASK_H).data };
  return landMask;
}

function mix(a: number[], b: number[], t: number): number[] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// 近似生物带配色：赤道雨林绿 → 副热带棕 → 温带深绿 → 寒带灰 → 极地冰白。
function landColor(lat: number): number[] {
  const a = Math.abs(lat);
  let c: number[];
  if (a < 10) c = [86, 116, 86];
  else if (a < 20) c = mix([86, 116, 86], [170, 152, 108], (a - 10) / 10);
  else if (a < 32) c = mix([170, 152, 108], [150, 136, 104], (a - 20) / 12);
  else if (a < 48) c = mix([150, 136, 104], [86, 112, 88], (a - 32) / 16);
  else if (a < 60) c = mix([86, 112, 88], [96, 114, 106], (a - 48) / 12);
  else if (a < 70) c = mix([96, 114, 106], [188, 202, 216], (a - 60) / 10);
  else c = [205, 218, 232];
  const gray = (c[0] + c[1] + c[2]) / 3; // 去饱和 22% 再压暗，配深色仪器风证书
  return [(c[0] * 0.78 + gray * 0.22) * 0.92, (c[1] * 0.78 + gray * 0.22) * 0.92, (c[2] * 0.78 + gray * 0.22) * 0.92];
}

// 逐像素画地球：反解每个屏幕像素对应的经纬度，陆地取色，再叠光照/海水高光/大气边缘。
function getEarthBitmap(doc: Document, r: number): HTMLCanvasElement {
  const size = Math.round(r * 2 * SUPERSAMPLE);
  const cached = earthCache.get(size);
  if (cached) return cached;

  const mask = getLandMask(doc);
  const canvas = makeCanvas(doc, size, size);
  const ectx = canvas.getContext("2d")!;
  const image = ectx.createImageData(size, size);
  const data = image.data;
  const half = size / 2;
  const s0 = Math.sin(GLOBE_LAT * D2R);
  const c0 = Math.cos(GLOBE_LAT * D2R);

  for (let py = 0; py < size; py++) {
    const sy = (half - (py + 0.5)) / half;
    for (let px = 0; px < size; px++) {
      const sx = ((px + 0.5) - half) / half;
      const rho2 = sx * sx + sy * sy;
      if (rho2 > 1) continue;

      const z = Math.sqrt(1 - rho2);
      const sinLat = Math.max(-1, Math.min(1, c0 * sy + s0 * z));
      const lat = Math.asin(sinLat) * R2D;
      const lon = ((Math.atan2(sx, c0 * z - s0 * sy) * R2D + GLOBE_LON) % 360 + 360) % 360;
      const u = (((lon + 180) / 360) * mask.w) | 0;
      const v = Math.min(mask.h - 1, Math.max(0, (((90 - lat) / 180) * mask.h) | 0));
      const land = mask.data[(v * mask.w + u) * 4 + 3] > 110;

      const lam = Math.max(0, sx * LIGHT[0] + sy * LIGHT[1] + z * LIGHT[2]);
      let base = land ? landColor(lat) : [10, 34, 58];
      if (!land) base = mix(base, [16, 48, 78], lam * lam * 0.35);
      const k = 0.6 + 0.48 * lam;
      let rr = base[0] * k;
      let gg = base[1] * k;
      let bb = base[2] * k;
      if (!land) {
        const spec = lam ** 8 * 34; // 海面高光
        rr += spec * 0.35;
        gg += spec * 0.7;
        bb += spec;
      }
      const rim = (1 - z) ** 4; // 球缘大气散射
      rr += (105 - rr) * rim * 0.5;
      gg += (170 - gg) * rim * 0.5;
      bb += (230 - bb) * rim * 0.6;

      const o = (py * size + px) * 4;
      data[o] = Math.min(255, rr);
      data[o + 1] = Math.min(255, gg);
      data[o + 2] = Math.min(255, bb);
      data[o + 3] = 255;
    }
  }

  ectx.putImageData(image, 0, 0);
  earthCache.set(size, canvas);
  return canvas;
}

export function drawGlobe(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  const doc = ctx.canvas.ownerDocument;
  if (!doc) return;
  const earth = getEarthBitmap(doc, r);

  // 外层大气光晕
  const halo = ctx.createRadialGradient(cx, cy, r - 2, cx, cy, r + 18);
  halo.addColorStop(0, "rgba(120, 185, 240, 0.32)");
  halo.addColorStop(0.35, "rgba(90, 160, 225, 0.12)");
  halo.addColorStop(1, "rgba(80, 150, 220, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 18, 0, Math.PI * 2);
  ctx.fill();

  // 地球本体（圆形裁剪）
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(earth, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  // 球缘一圈冷光
  ctx.strokeStyle = "rgba(150, 205, 245, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();
}
