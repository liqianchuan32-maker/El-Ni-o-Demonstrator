// 证书右上角的地球：Natural Earth 50m 真实海岸线 + 30° 经纬网，正射投影到球面。
// 数据由 tools/build-globe.py 生成（certificate-land.ts），运行时零外部请求。
import { WORLD_LAND } from "./certificate-land.ts";

// 正射投影：z 轴指向观察者，中心 165°E / 6°N（太平洋视角）。
const D2R = Math.PI / 180;
const GLOBE_LON = 165; // 太平洋视角，朝向观察者的半球以 165°E 为中心
const GLOBE_LAT = 6;

function toSphere(lon: number, lat: number): number[] {
  const la = lat * D2R;
  const lo = (lon - GLOBE_LON) * D2R;
  const c = Math.cos(la);
  const s0 = Math.sin(GLOBE_LAT * D2R);
  const c0 = Math.cos(GLOBE_LAT * D2R);
  return [
    c * Math.sin(lo),
    c0 * Math.sin(la) - s0 * c * Math.cos(lo),
    s0 * Math.sin(la) + c0 * c * Math.cos(lo),
  ];
}

// 3D 半空间裁剪：只保留 z ≥ 0（正对观察者）的半球，返回投影后的像素坐标。
function clippedRing(ring: number[], cx: number, cy: number, r: number): number[] {
  const out: number[] = [];
  const n = ring.length / 2;
  let prev = toSphere(ring[0], ring[1]);
  for (let i = 1; i <= n; i++) {
    const k = (i % n) * 2;
    const cur = toSphere(ring[k], ring[k + 1]);
    const prevIn = prev[2] >= 0;
    const curIn = cur[2] >= 0;
    if (prevIn !== curIn) {
      const t = prev[2] / (prev[2] - cur[2]);
      out.push(cx + (prev[0] + (cur[0] - prev[0]) * t) * r, cy - (prev[1] + (cur[1] - prev[1]) * t) * r);
    }
    if (curIn) out.push(cx + cur[0] * r, cy - cur[1] * r);
    prev = cur;
  }
  return out;
}

// Natural Earth 在 ±180° 把陆块切开，这条接缝不是海岸线，描边时跳过。
function isSeam(a: number, b: number): boolean {
  return Math.abs(Math.abs(a) - 180) < 0.11 && Math.abs(Math.abs(b) - 180) < 0.11;
}

export function drawGlobe(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // 大气光晕
  const halo = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r + 18);
  halo.addColorStop(0, "rgba(56, 160, 235, 0)");
  halo.addColorStop(0.5, "rgba(72, 170, 240, 0.16)");
  halo.addColorStop(1, "rgba(56, 160, 235, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // 海洋：左上受光的深蓝球面
  const ocean = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.4, r * 0.05, cx, cy, r * 1.02);
  ocean.addColorStop(0, "#1b3f6b");
  ocean.addColorStop(0.55, "#0d2242");
  ocean.addColorStop(1, "#050c18");
  ctx.fillStyle = ocean;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // 经纬网：真实 30° 网格
  ctx.strokeStyle = "rgba(96, 146, 210, 0.17)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let lon = -180; lon < 180; lon += 30) {
    const pts: number[][] = [];
    for (let lat = -90; lat <= 90; lat += 4) pts.push([lon, lat]);
    gridPath(ctx, pts, cx, cy, r);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts: number[][] = [];
    for (let lon = -180; lon <= 180; lon += 4) pts.push([lon, lat]);
    gridPath(ctx, pts, cx, cy, r);
  }
  ctx.stroke();

  // 陆地：填充所有可见环，海岸线单独描边（不描球缘弦线）
  ctx.beginPath();
  for (const ring of WORLD_LAND) {
    const pts = clippedRing(ring, cx, cy, r);
    if (pts.length < 6) continue;
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
  }
  const land = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  land.addColorStop(0, "rgba(84, 118, 162, 0.92)");
  land.addColorStop(1, "rgba(38, 68, 106, 0.92)");
  ctx.fillStyle = land;
  ctx.fill();

  ctx.strokeStyle = "rgba(156, 200, 252, 0.55)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const ring of WORLD_LAND) {
    const n = ring.length / 2;
    let started = false;
    let plon = 0;
    for (let i = 0; i <= n; i++) {
      const lon = ring[(i % n) * 2];
      const p = toSphere(lon, ring[(i % n) * 2 + 1]);
      if (p[2] < 0) {
        started = false;
        continue;
      }
      const x = cx + p[0] * r;
      const y = cy - p[1] * r;
      if (started && !isSeam(plon, lon)) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      started = true;
      plon = lon;
    }
  }
  ctx.stroke();

  // 球面光照与边缘暗角
  const shade = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.05, cx, cy, r * 1.16);
  shade.addColorStop(0, "rgba(190, 225, 255, 0.1)");
  shade.addColorStop(0.45, "rgba(120, 170, 230, 0)");
  shade.addColorStop(0.76, "rgba(2, 8, 18, 0.2)");
  shade.addColorStop(1, "rgba(2, 6, 14, 0.62)");
  ctx.fillStyle = shade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  // 球缘：左上冷光、右下暖光，呼应证书配色
  ctx.strokeStyle = "rgba(150, 205, 255, 0.35)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.6, -Math.PI * 0.78, -Math.PI * 0.32);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 132, 80, 0.4)";
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.6, Math.PI * 0.12, Math.PI * 0.38);
  ctx.stroke();
}

function gridPath(ctx: CanvasRenderingContext2D, pts: number[][], cx: number, cy: number, r: number): void {
  let started = false;
  for (const [lon, lat] of pts) {
    const p = toSphere(lon, lat);
    if (p[2] < 0) {
      started = false;
      continue;
    }
    const x = cx + p[0] * r;
    const y = cy - p[1] * r;
    if (started) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    started = true;
  }
}

