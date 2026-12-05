// T6b 中国视角场景：在同一个 canvas 上从太平洋全景（progress = 0）平滑推近到中国区域
// （progress = 1，视口 73–135°E / 18–54°N），并支持按区域高亮，供主流程「中国影响」一幕使用。
//
// 投影沿用 pacific.ts 的等距圆柱：x 按经度、y 按纬度线性；差别只在视口随 progress 线性插值：
//   经度 [100, 290] → [73, 135]，纬度 [-48, 48] → [18, 54]。
// 经度统一 0–360、东经正方向，100–290 与 73–135 都不跨 180°，无需特殊处理。
// 缓动由调用方负责（本模块只做线性插值），主流程可用 easeInOutCubic(progress) 传入。
//
// 数据：复用 coastline.ts 的同一份 COASTLINE（Natural Earth 50m 简化海岸线，含美洲/日本/台湾/海南等）。
// 原始数据只裁到 100°E–290°E / 48°S–48°N，中国视角会缺新疆/西藏（< 100°E）和黑龙江/内蒙（> 48°N）的陆地，
// 所以这里内联了同一份 Natural Earth 50m 数据离线裁出的「补丁环」：西侧条带 72.9–100.3°E、
// 北侧条带 47.7–54.1°N，均与已有数据叠边 0.3° 避免接缝。生成方式与 tools/build-coastline.py 相同
// （RDP 简化 + 0.02° 量化，参数 TOL=0.10 / QUANT=0.02）；等 Lead 拿到精确国界数据后可整体替换该数组。
// 补丁环只用于填色/描边，不改变 coastline.ts 的任何字节，也不发起任何网络请求。
//
// 高亮：4 个区域用近似经纬度 bbox 表示（见 REGIONS 注释），半透明金色填充 + 区域名小字标签。
// 精确国界/省界数据不在本模块职责内；非中国陆块的「降饱和/压暗」用屏幕空间焦点椭圆近似实现。
//
// 性能：海洋/经纬网/陆地/焦点层等静态底图缓存到离屏 canvas，progress 变化或 resize 时按需重建；
// 每帧只 drawImage + 高亮层。quality = "low" 时减少海面细节、颗粒与城市文字。

import { COASTLINE } from "./coastline.ts";

export interface ChinaViewHandle {
  resize(width: number, height: number, dpr: number): void;
  /** 0 = 太平洋全景，1 = 中国视角；调用方负责缓动。 */
  draw(progress: number): void;
  /** 传 4 个中文区域名之一：「中国中东部」「中国南方」「中国大部」「中国东部」；未知名字忽略。 */
  highlightRegion(region: string): void;
  clearHighlight(): void;
}

type Quality = "high" | "low";

/** 当前视口（经纬度范围，单位：度）。 */
interface View {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

interface Proj {
  x: (lon: number) => number;
  y: (lat: number) => number;
}

type Rgb = readonly [number, number, number];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// 太平洋全景视口（与 pacific.ts 一致）→ 中国区域视口（需求给定）
const PANEL_LON_MIN = 100;
const PANEL_LON_MAX = 290;
const PANEL_LAT_MIN = -48;
const PANEL_LAT_MAX = 48;
const CHINA_LON_MIN = 73;
const CHINA_LON_MAX = 135;
const CHINA_LAT_MIN = 18;
const CHINA_LAT_MAX = 54;

// ---------------------------------------------------------------------------
// 补丁数据：Natural Earth 50m 陆地，离线裁自与 coastline.ts 相同的源数据（public domain）。
// 环格式与 COASTLINE 完全一致：[lon, lat, lon, lat, ...] 扁平数组，经纬度单位：度。
// PATCH_MAIN = 含中国探针点的主要陆块（西侧欧亚大陆块 + 北侧欧亚大陆块）；
// PATCH_OTHER = 只出现在补丁框边缘的小岛/半岛碎块（苏门答腊西段、安达曼、千岛等）。
// 以下两行由一次性脚本生成后替换，运行时不再做任何数据加工。
// ---------------------------------------------------------------------------
const PATCH_MAIN: number[][] = [
  [100.24, 13.48, 100.02, 13.36, 99.98, 12.18, 99.16, 10.32, 99.16, 9.74, 99.26, 9.26, 99.84, 9.28, 99.98, 8.58, 100.28, 8.26, 100.3, 7.74, 100.16, 7.72, 100.3, 7.38, 100.3, 6.1, 99.7, 6.88, 99.6, 7.36, 99.36, 7.38, 98.7, 8.26, 98.58, 8.34, 98.36, 8.18, 98.24, 8.42, 98.7, 10.2, 98.56, 10.04, 98.46, 10.68, 98.88, 11.72, 98.64, 11.74, 98.58, 13.16, 98.2, 13.98, 98.12, 13.72, 97.9, 14.66, 98.02, 14.66, 97.82, 14.86, 97.58, 16.02, 97.72, 16.56, 97.38, 16.52, 97.2, 17.1, 96.86, 17.4, 96.9, 17.04, 96.76, 16.72, 96.44, 16.5, 96.18, 16.76, 96.32, 16.44, 95.76, 16.16, 95.38, 15.72, 95.34, 16.1, 95.18, 15.82, 94.94, 15.82, 94.9, 16.18, 94.66, 15.9, 94.7, 16.52, 94.44, 16.1, 94.22, 16.02, 94.58, 17.56, 94.04, 19.28, 93.92, 18.9, 93.5, 19.36, 93.82, 19.24, 94, 19.44, 93.62, 19.78, 93.7, 19.92, 93.24, 20.08, 93.12, 19.86, 93, 20.08, 93.06, 20.38, 92.82, 20.18, 92.74, 20.56, 92.72, 20.3, 92.3, 20.8, 92.06, 21.18, 91.86, 22.36, 91.48, 22.88, 90.94, 22.6, 90.66, 23.02, 90.6, 23.6, 90.56, 23.42, 90.26, 23.46, 90.6, 23.26, 90.44, 22.76, 90.62, 22.36, 90.24, 21.82, 90.08, 21.88, 90.2, 22.16, 89.92, 22.12, 89.98, 22.46, 89.56, 21.76, 89.48, 22.28, 89.36, 21.72, 89.1, 21.88, 89.06, 22.1, 88.94, 21.94, 89.06, 21.66, 88.86, 21.74, 88.74, 21.58, 88.64, 22.12, 88.58, 21.66, 88.28, 21.76, 88.12, 21.64, 88.2, 22.14, 87.94, 22.38, 88.16, 22.12, 87.94, 21.82, 87.1, 21.5, 86.86, 21.24, 86.98, 20.7, 86.76, 20.32, 86.38, 20, 86.24, 20.06, 86.22, 19.9, 85.58, 19.7, 85.5, 19.88, 85.24, 19.76, 85.18, 19.6, 85.44, 19.62, 84.78, 19.12, 84.1, 18.3, 82.36, 17.1, 82.26, 16.56, 81.76, 16.32, 81.28, 16.34, 80.98, 15.76, 80.64, 15.9, 80.3, 15.72, 80.06, 15.08, 80.3, 13.48, 80.16, 13.72, 80.06, 13.6, 80.34, 13.36, 79.7, 11.32, 79.84, 11.2, 79.84, 10.32, 79.32, 10.26, 78.92, 9.46, 79.42, 9.2, 78.98, 9.26, 78.42, 9.1, 78.2, 8.9, 78.06, 8.38, 77.52, 8.08, 77.06, 8.32, 76.56, 8.9, 76.32, 9.46, 76.24, 9.92, 76.46, 9.54, 76.34, 9.92, 75.72, 11.36, 74.94, 12.56, 74.38, 14.5, 73.94, 15.08, 73.84, 15.66, 73.48, 16.06, 72.9, 18.6, 73, 19.02, 72.98, 19.16, 72.9, 19.02, 72.9, 21.66, 73.12, 21.76, 72.9, 21.7, 72.9, 54.1, 100.3, 54.1],
];

const PATCH_OTHER: number[][] = [
  [136.72, 54.06, 136.8, 53.78, 137.16, 53.82, 137.26, 54.02, 137.12, 54.1, 137.84, 53.94, 137.22, 53.58, 137.32, 53.54, 137.96, 53.6, 138.56, 53.94, 138.32, 53.52, 138.66, 53.74, 138.72, 54.1, 140.08, 54.1, 140.68, 53.6, 141.38, 53.3, 141.18, 53.02, 140.84, 53.08, 141.26, 52.84, 141.14, 52.44, 141.48, 52.18, 140.94, 51.62, 140.52, 50.8, 140.62, 50.08, 140.46, 49.92, 140.38, 48.96, 140.12, 48.42, 139.22, 47.7, 99.7, 47.7, 99.7, 54.1],
  [96.14, 5.3, 97.54, 5.2, 98.24, 4.42, 98.3, 4.1, 99.74, 3.18, 100.3, 2.48, 100.3, -0.82, 99.66, 0.04, 99.16, 0.36, 98.6, 1.86, 97.7, 2.36, 97.6, 2.84, 96.96, 3.58, 96.44, 3.82, 95.58, 4.66, 95.2, 5.28, 95.22, 5.56, 95.62, 5.6],
  [142.98, 54.08, 142.92, 53.8, 143.32, 52.96, 143.2, 51.94, 143.82, 50.28, 144.34, 49.18, 144.68, 48.88, 144.72, 48.64, 144.04, 49.24, 143.24, 49.26, 143.02, 49.1, 142.58, 48.08, 142.58, 47.7, 142.02, 47.7, 142.18, 48.02, 141.86, 48.76, 142.14, 49.56, 142.06, 50.64, 142.2, 51.22, 141.72, 51.74, 141.66, 52.28, 141.86, 52.8, 141.86, 53.38, 142.52, 53.44, 142.7, 53.9, 142.52, 54.1],
  [159.98, 54.1, 159.84, 53.78, 160.02, 53.12, 159.58, 53.24, 158.74, 52.9, 158.48, 53.04, 158.6, 52.88, 158.5, 52.38, 158.1, 51.8, 156.74, 50.96, 156.52, 51.38, 156.36, 52.5, 156.12, 52.86, 155.84, 54.1],
  [80.08, 9.8, 80.72, 9.36, 81.38, 8.44, 81.88, 7.28, 81.64, 6.42, 80.72, 5.98, 80.1, 6.16, 79.86, 6.82, 79.72, 8.18, 79.74, 8.3, 79.78, 8.02, 80.08, 9.58, 80.42, 9.48, 79.98, 9.7],
  [97.36, 1.54, 97.94, 0.98, 97.82, 0.56, 97.08, 1.42],
  [99.08, -1.78, 98.62, -1.26, 98.68, -0.98, 98.94, -0.96, 99.26, -1.62],
  [92.7, 11.52, 92.54, 11.88, 92.78, 12.22, 92.86, 13.36, 93.06, 13.54, 92.88, 12.94, 93, 12.54],
  [156.04, 50.46, 155.4, 50.04, 155.2, 50.26, 155.68, 50.4, 156.1, 50.78],
  [96.4, 2.36, 95.8, 2.66, 95.72, 2.82, 95.9, 2.88, 96.42, 2.52],
  [90.6, 22.06, 90.68, 22.44, 90.5, 22.84, 90.6, 22.86, 90.86, 22.48, 90.82, 22.16],
  [172.5, 52.94, 173.44, 52.86, 172.94, 52.76],
  [93.82, 6.74, 93.66, 7.14, 93.82, 7.24, 93.92, 6.98],
  [98.54, -0.26, 98.3, -0.54, 98.38, 0],
  [92.48, 10.52, 92.36, 10.76, 92.52, 10.9, 92.58, 10.7],
  [99.84, -2.36, 99.6, -2.26, 99.58, -2.02, 99.68, -2.06],
  [100.14, -2.82, 100, -2.76, 100.02, -2.52, 100.2, -2.68],
  [156.36, 50.64, 156.16, 50.74, 156.46, 50.86, 156.48, 50.76],
  [154.82, 49.34, 154.62, 49.38, 154.9, 49.64],
  [99.92, 6.36, 99.74, 6.26, 99.64, 6.42, 99.84, 6.46],
  [94.42, 15.84, 94.38, 16, 94.6, 16.2, 94.56, 16.02],
  [93.68, 18.68, 93.56, 18.76, 93.48, 18.86, 93.74, 18.86],
  [177.6, 51.94, 177.26, 51.9, 177.66, 52.1],
  [91.04, 22.1, 91.08, 22.52, 91.18, 22.28],
  [98.32, 12.68, 98.46, 12.48, 98.32, 12.34],
  [98.44, 8.08, 98.3, 7.78, 98.32, 8.16],
  [93.64, 19.5, 93.94, 19.4, 93.82, 19.3],
];

// ---------------------------------------------------------------------------
// 通用工具
// ---------------------------------------------------------------------------

function mixRgb(a: Rgb, b: Rgb, t: number, alpha = 1): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return `rgba(${r}, ${g}, ${bl}, ${alpha})`;
}

/** 确定性伪随机：让海面纹理每次重建都稳定、不闪。 */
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

/** 视口随 progress 线性插值：经度 [100,290] → [73,135]，纬度 [-48,48] → [18,54]。 */
function viewAt(progress: number): View {
  const p = clamp(progress, 0, 1);
  return {
    lonMin: lerp(PANEL_LON_MIN, CHINA_LON_MIN, p),
    lonMax: lerp(PANEL_LON_MAX, CHINA_LON_MAX, p),
    latMin: lerp(PANEL_LAT_MIN, CHINA_LAT_MIN, p),
    latMax: lerp(PANEL_LAT_MAX, CHINA_LAT_MAX, p),
  };
}

function makeProj(w: number, h: number, view: View): Proj {
  const kx = w / (view.lonMax - view.lonMin);
  const ky = h / (view.latMax - view.latMin);
  return {
    x: (lon) => (lon - view.lonMin) * kx,
    y: (lat) => (view.latMax - lat) * ky,
  };
}

// 数据裁切时留下的人工直边（经线/纬线）。描边时要跳过，否则中国视角里会出现贯穿大陆的直尺线。
const ART_LON: readonly number[] = [72.9, 99.7, 100, 100.3, 290, 290.1];
const ART_LAT: readonly number[] = [54.1, 47.9, 47.7, 48, -48, -48.1];
const ART_EPS = 0.15;
const ART_MIN_LEN = 0.8;

function isArtificialEdge(ax: number, ay: number, bx: number, by: number): boolean {
  if (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) < ART_MIN_LEN) return false;
  if (Math.abs(ax - bx) <= ART_EPS) {
    for (const lon of ART_LON) {
      if (Math.abs(ax - lon) <= ART_EPS && Math.abs(bx - lon) <= ART_EPS) return true;
    }
  }
  if (Math.abs(ay - by) <= ART_EPS) {
    for (const lat of ART_LAT) {
      if (Math.abs(ay - lat) <= ART_EPS && Math.abs(by - lat) <= ART_EPS) return true;
    }
  }
  return false;
}

/** 所有环合成一条 path（用于陆地填充）。 */
function traceRings(ctx: CanvasRenderingContext2D, rings: readonly number[][], pr: Proj): void {
  ctx.beginPath();
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const x = pr.x(ring[i]);
      const y = pr.y(ring[i + 1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}

/** 只描真实海岸线：跳过数据裁切留下的人工直边（见 isArtificialEdge）。 */
function traceCoast(
  ctx: CanvasRenderingContext2D,
  rings: readonly number[][],
  pr: Proj,
  keep?: (alon: number, alat: number, blon: number, blat: number) => boolean,
): void {
  ctx.beginPath();
  for (const ring of rings) {
    const n = ring.length / 2;
    if (n < 3) continue;
    let penDown = false;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      const a = i * 2;
      const b = j * 2;
      const ax = ring[a];
      const ay = ring[a + 1];
      const bx = ring[b];
      const by = ring[b + 1];
      if (isArtificialEdge(ax, ay, bx, by)) {
        penDown = false;
        continue;
      }
      if (keep && !keep(ax, ay, bx, by)) {
        penDown = false;
        continue;
      }
      if (!penDown) {
        ctx.moveTo(pr.x(ax), pr.y(ay));
        penDown = true;
      }
      ctx.lineTo(pr.x(bx), pr.y(by));
    }
  }
}

/** 点是否在环内（射线法，环为 [lon, lat, ...] 扁平数组）。 */
function pointInRing(ring: readonly number[], lon: number, lat: number): boolean {
  let inside = false;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i, i += 1) {
    const xi = ring[i * 2];
    const yi = ring[i * 2 + 1];
    const xj = ring[j * 2];
    const yj = ring[j * 2 + 1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// 中国境内探针点：命中 ≥ 2 个的环 = 中国区域主要陆块。
// 现有数据的主环（100°E 以东）命中东半部 5 个；西/北补丁主环命中乌鲁木齐/拉萨 2 个。
const CHINA_PROBES: ReadonlyArray<readonly [number, number]> = [
  [116.4, 39.9], // 北京
  [121.5, 31.2], // 上海
  [113.3, 23.1], // 广州
  [104.1, 30.7], // 成都
  [126.6, 45.8], // 哈尔滨
  [87.6, 43.8], // 乌鲁木齐（仅补丁环包含）
  [91.1, 29.7], // 拉萨（仅补丁环包含）
];

const CHINA_RINGS: readonly number[][] = [...COASTLINE, ...PATCH_MAIN].filter((ring) => {
  let hits = 0;
  for (const [lon, lat] of CHINA_PROBES) {
    if (pointInRing(ring, lon, lat)) hits += 1;
  }
  return hits >= 2;
});

const LAND_RINGS: readonly number[][] = [...COASTLINE, ...PATCH_MAIN, ...PATCH_OTHER];

// 城市锚点：推近到中段后出现，给「中国影响」一幕一点地理辨识度。
const CITIES: ReadonlyArray<readonly [string, number, number]> = [
  ["北京", 116.4, 39.9],
  ["哈尔滨", 126.6, 45.8],
  ["乌鲁木齐", 87.6, 43.8],
  ["拉萨", 91.1, 29.7],
  ["成都", 104.1, 30.7],
  ["上海", 121.5, 31.2],
  ["广州", 113.3, 23.1],
];

// ---------------------------------------------------------------------------
// 高亮区域：content.ts 的 impacts 里 4 个 region 是定性描述（没有官方边界数据），
// 这里用近似经纬度 bbox 表示，按「该条影响涉及的气象区域」取整：
//   中国中东部：华北平原—黄淮—长江中下游（寒潮过程偏多、冷暖起伏大）→ 105–123°E / 27–43°N
//   中国南方：华南—江南南部（降水明显偏多、警惕低温雨雪冰冻）→ 102–122°E / 20–31°N
//   中国大部：除新疆西部、西藏西部、东北北部外的主体国土（后冬偏暖）→ 78–128°E / 21–48°N
//   中国东部：110°E 以东沿海/长江流域（涝重于旱、长江流域洪涝风险高）→ 110–124°E / 26–42°N
// 这些 bbox 只做「示意高亮」，不是国界/省界；精确边界等 Lead 的数据到位后替换即可。
// ---------------------------------------------------------------------------
interface RegionBox {
  readonly name: string;
  readonly lonMin: number;
  readonly lonMax: number;
  readonly latMin: number;
  readonly latMax: number;
}

const REGIONS: readonly RegionBox[] = [
  { name: "中国中东部", lonMin: 105, lonMax: 123, latMin: 27, latMax: 43 },
  { name: "中国南方", lonMin: 102, lonMax: 122, latMin: 20, latMax: 31 },
  { name: "中国大部", lonMin: 78, lonMax: 128, latMin: 21, latMax: 48 },
  { name: "中国东部", lonMin: 110, lonMax: 124, latMin: 26, latMax: 42 },
];

// ---------------------------------------------------------------------------
// 调色板：跟随 progress 从太平洋夜景过渡到中国视角（数值参考 pacific.ts）
// ---------------------------------------------------------------------------
const OCEAN_PANEL: readonly Rgb[] = [
  [5, 11, 26],
  [7, 19, 41],
  [6, 17, 36],
  [4, 8, 15],
];
const OCEAN_CHINA: readonly Rgb[] = [
  [4, 9, 20],
  [6, 15, 32],
  [5, 13, 27],
  [2, 5, 12],
];
const LAND_PANEL: readonly Rgb[] = [
  [20, 36, 63],
  [16, 29, 54],
  [11, 22, 43],
];
const LAND_CHINA: readonly Rgb[] = [
  [34, 50, 76],
  [27, 40, 63],
  [17, 29, 48],
];

// ---------------------------------------------------------------------------
// 静态底图分层
// ---------------------------------------------------------------------------

function paintOcean(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  quality: Quality,
  fast: boolean,
): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  const stops = [0, 0.45, 0.75, 1];
  for (let i = 0; i < stops.length; i += 1) {
    bg.addColorStop(stops[i], mixRgb(OCEAN_PANEL[i], OCEAN_CHINA[i], p));
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 海面纹理：很淡的焦散弧线 + 细碎亮点（静态缓存，确定性随机避免重建闪动）
  const rng = mulberry32(20261204);
  const arcs = fast ? 0 : quality === "high" ? 160 : 60;
  ctx.save();
  ctx.lineWidth = 1;
  for (let i = 0; i < arcs; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 8 + rng() * 26;
    const a0 = rng() * Math.PI * 2;
    ctx.strokeStyle = `rgba(125, 190, 255, ${0.03 + rng() * 0.03})`;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a0 + 0.35 + rng() * 0.55);
    ctx.stroke();
  }
  const dots = fast ? 0 : quality === "high" ? 90 : 30;
  for (let i = 0; i < dots; i += 1) {
    ctx.fillStyle = `rgba(160, 215, 255, ${0.02 + rng() * 0.03})`;
    ctx.fillRect(rng() * w, rng() * h, 1, 1);
  }
  ctx.restore();
}

function paintGrid(ctx: CanvasRenderingContext2D, w: number, h: number, view: View, p: number, quality: Quality): void {
  const pr = makeProj(w, h, view);
  const lon0 = Math.ceil(view.lonMin / 10) * 10;
  const lat0 = Math.ceil(view.latMin / 10) * 10;
  ctx.lineWidth = 1;

  // 主网格：经线 / 纬线每 30°
  ctx.beginPath();
  for (let lon = lon0; lon <= view.lonMax; lon += 10) {
    if (lon % 30 !== 0) continue;
    const x = Math.round(pr.x(lon)) + 0.5;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let lat = lat0; lat <= view.latMax; lat += 10) {
    if (lat % 30 !== 0) continue;
    const y = Math.round(pr.y(lat)) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.strokeStyle = `rgba(70, 108, 170, ${lerp(0.13, 0.1, p)})`;
  ctx.stroke();

  // 次网格：其余 10° 线（弱机档跳过）
  if (quality === "high") {
    ctx.beginPath();
    for (let lon = lon0; lon <= view.lonMax; lon += 10) {
      if (lon % 30 === 0) continue;
      const x = Math.round(pr.x(lon)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let lat = lat0; lat <= view.latMax; lat += 10) {
      if (lat % 30 === 0) continue;
      const y = Math.round(pr.y(lat)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.strokeStyle = `rgba(56, 92, 150, ${lerp(0.06, 0.05, p)})`;
    ctx.stroke();
  }

  // 赤道（仅全景可见）
  if (view.latMin <= 0 && view.latMax >= 0) {
    const y = Math.round(pr.y(0)) + 0.5;
    ctx.strokeStyle = "rgba(255, 209, 102, 0.30)";
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function formatLon(lon: number): string {
  if (lon === 180) return "180°";
  return lon > 180 ? `${Math.round(360 - lon)}°W` : `${Math.round(lon)}°E`;
}

function paintGridLabels(ctx: CanvasRenderingContext2D, w: number, h: number, view: View): void {
  const pr = makeProj(w, h, view);
  const kx = w / (view.lonMax - view.lonMin);
  const ky = h / (view.latMax - view.latMin);
  // 标签密度随缩放变化：全景每 30° 一个，推近后每 10° 一个
  const lonStep = 10 * kx >= 90 ? 10 : 30;
  const latStep = 10 * ky >= 160 ? 10 : 30;

  ctx.font = "9px Consolas, monospace";
  ctx.fillStyle = "rgba(122, 145, 182, 0.5)";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  for (let lon = Math.ceil(view.lonMin / lonStep) * lonStep; lon <= view.lonMax; lon += lonStep) {
    const x = pr.x(lon);
    if (x < 26 || x > w - 26) continue;
    ctx.fillText(formatLon(lon), x, h - 8);
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let lat = Math.ceil(view.latMin / latStep) * latStep; lat <= view.latMax; lat += latStep) {
    const y = pr.y(lat);
    if (y < 10 || y > h - 12) continue;
    ctx.fillText(lat === 0 ? "0°" : `${Math.abs(lat)}°${lat > 0 ? "N" : "S"}`, 6, y);
  }
}

function paintLand(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  view: View,
  p: number,
  quality: Quality,
  fast: boolean,
): void {
  const pr = makeProj(w, h, view);
  traceRings(ctx, LAND_RINGS, pr);

  // 用宽而淡的描边模拟大陆架光晕（比 shadowBlur 便宜，拖动 progress 重建也不掉帧）
  // 运动档省掉这层宽描边：缩放过程中几乎看不出来，每帧能省 3~6ms。
  if (!fast) {
    ctx.strokeStyle = `rgba(56, 120, 200, ${lerp(0.18, 0.22, p)})`;
    ctx.lineWidth = quality === "high" ? 6 : 3;
    ctx.stroke();
  }

  const fill = ctx.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, mixRgb(LAND_PANEL[0], LAND_CHINA[0], p));
  fill.addColorStop(0.55, mixRgb(LAND_PANEL[1], LAND_CHINA[1], p));
  fill.addColorStop(1, mixRgb(LAND_PANEL[2], LAND_CHINA[2], p));
  ctx.fillStyle = fill;
  ctx.fill();

  // 真实海岸线（跳过补丁/裁切留下的人工直边）
  traceCoast(ctx, LAND_RINGS, pr);
  ctx.strokeStyle = `rgba(110, 166, 238, ${lerp(0.55, 0.64, p)})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  // 陆地颗粒（弱机档 / 运动档跳过：颗粒是静态细节，拖动时先不画）
  if (!fast && quality === "high") {
    const grain = mulberry32(77);
    traceRings(ctx, LAND_RINGS, pr);
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 500; i += 1) {
      ctx.fillStyle = `rgba(190, 220, 255, ${0.015 + grain() * 0.02})`;
      ctx.fillRect(grain() * w, grain() * h, 1, 1);
    }
    ctx.restore();
  }
}

/** 中国区域主要陆块：暖金色重新描边 + 城市锚点 + 标题。环来自数据，不是国界。 */
function paintChinaAccent(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  view: View,
  p: number,
  quality: Quality,
  fast: boolean,
): void {
  const a = clamp((p - 0.1) / 0.9, 0, 1);
  if (a <= 0) return;
  const pr = makeProj(w, h, view);

  // 只描中国范围（97°E 以东、17°N 以北）的海岸段：同一块大陆环里还带着印度/缅甸海岸，
  // 不过滤的话金色轮廓会跑到南亚去（精确国界由主流程后续补充）。
  traceCoast(
    ctx,
    CHINA_RINGS,
    pr,
    (alon, alat, blon, blat) => alon >= 97 && blon >= 97 && alat >= 17 && blat >= 17,
  );
  ctx.strokeStyle = `rgba(255, 186, 96, ${0.05 + 0.10 * a})`;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 206, 138, ${0.14 + 0.46 * a})`;
  ctx.lineWidth = 1.1 + 0.5 * a;
  ctx.stroke();

  // 城市锚点：推近到中段后出现（弱机档省略文字）
  const cityA = quality === "high" && !fast ? clamp((p - 0.5) / 0.35, 0, 1) : 0;
  if (cityA > 0) {
    ctx.save();
    ctx.font = '9px Consolas, "Microsoft YaHei", sans-serif';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const [name, lon, lat] of CITIES) {
      const x = pr.x(lon);
      const y = pr.y(lat);
      if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue;
      ctx.fillStyle = `rgba(255, 226, 158, ${0.7 * cityA})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(206, 224, 246, ${0.55 * cityA})`;
      ctx.fillText(name, x + 4, y - 5);
    }
    ctx.restore();
  }

  // 标题（只在接近中国视角时出现）
  const titleA = clamp((p - 0.6) / 0.3, 0, 1);
  if (titleA <= 0) return;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '600 15px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = `rgba(255, 224, 158, ${0.9 * titleA})`;
  ctx.fillText("中 国", w * 0.5, h * 0.3);
  ctx.font = "8px Consolas, monospace";
  ctx.fillStyle = `rgba(176, 198, 226, ${0.4 * titleA})`;
  ctx.fillText("CHINA · 73–135°E / 18–54°N", w * 0.5, h * 0.3 + 17);
  ctx.restore();
}

/**
 * 焦点层：非中国陆块压暗（近似实现）。
 * 在屏幕空间画一个以中国中心（约 104°E, 36°N）为圆心的椭圆：内部保持亮度并加暖光，
 * 外部逐渐压暗，于是推近后朝鲜半岛、日本、菲律宾、东南亚等陆块自然变暗。
 * （精确做法需要国界多边形，等 Lead 的数据到位后可换成按国界遮罩。）
 */
function paintFocus(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  view: View,
  p: number,
  fast: boolean,
): void {
  if (p < 0.03) return;
  const kx = w / (view.lonMax - view.lonMin);
  const ky = h / (view.latMax - view.latMin);
  const cx = (104 - view.lonMin) * kx;
  const cy = (view.latMax - 36) * ky;
  const rx = Math.max(90, 36 * kx);
  const ry = Math.max(70, 22 * ky);
  const sy = ry / rx;
  const reach = Math.max(w, h);
  const coverX = Math.abs(cx - w * 0.5) + w + reach;
  const coverY = (Math.abs(cy - h * 0.5) + h + reach) / Math.max(sy, 0.05);
  const strength = Math.pow(p, 1.4);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, sy);

  // 1) 焦点内暖光：让中国陆块比周围更暖、更亮（运动档省略）
  if (!fast) {
    const warm = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 0.95);
    warm.addColorStop(0, `rgba(255, 186, 96, ${0.09 * strength})`);
    warm.addColorStop(0.55, `rgba(255, 160, 80, ${0.04 * strength})`);
    warm.addColorStop(1, "rgba(255, 140, 70, 0)");
    ctx.fillStyle = warm;
    ctx.fillRect(-coverX, -coverY, coverX * 2, coverY * 2);
  }

  // 2) 焦点外压暗
  const dim = ctx.createRadialGradient(0, 0, rx * 0.55, 0, 0, rx * 1.08);
  dim.addColorStop(0, "rgba(2, 6, 14, 0)");
  dim.addColorStop(1, `rgba(2, 6, 14, ${0.30 * strength})`);
  ctx.fillStyle = dim;
  ctx.fillRect(-coverX, -coverY, coverX * 2, coverY * 2);
  ctx.restore();
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

/** 高亮层：金色半透明 bbox + 虚线框 + 四角标记 + 区域名 pill 标签。每帧重画，成本很低。 */
function paintHighlight(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  view: View,
  region: RegionBox | null,
  quality: Quality,
): void {
  if (!region) return;
  const pr = makeProj(w, h, view);
  const left = Math.min(pr.x(region.lonMin), pr.x(region.lonMax));
  const right = Math.max(pr.x(region.lonMin), pr.x(region.lonMax));
  const top = Math.min(pr.y(region.latMax), pr.y(region.latMin));
  const bottom = Math.max(pr.y(region.latMax), pr.y(region.latMin));
  const rectW = Math.max(1, right - left);
  const rectH = Math.max(1, bottom - top);

  // 先整体压暗一点，金色才会跳出来
  ctx.fillStyle = "rgba(2, 6, 14, 0.16)";
  ctx.fillRect(0, 0, w, h);

  const fill = ctx.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, "rgba(255, 206, 98, 0.24)");
  fill.addColorStop(0.55, "rgba(255, 186, 72, 0.15)");
  fill.addColorStop(1, "rgba(255, 168, 56, 0.10)");
  ctx.fillStyle = fill;
  ctx.fillRect(left, top, rectW, rectH);

  // 虚线边框 + 四角标记：小 bbox 也看得清
  ctx.save();
  ctx.strokeStyle = "rgba(255, 216, 128, 0.9)";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 5]);
  ctx.strokeRect(left + 0.5, top + 0.5, rectW - 1, rectH - 1);
  ctx.setLineDash([]);

  const tick = Math.min(16, Math.max(9, Math.min(rectW, rectH) * 0.18));
  ctx.strokeStyle = "rgba(255, 232, 166, 0.95)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, top + tick);
  ctx.lineTo(left, top);
  ctx.lineTo(left + tick, top);
  ctx.moveTo(right - tick, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, top + tick);
  ctx.moveTo(right, bottom - tick);
  ctx.lineTo(right, bottom);
  ctx.lineTo(right - tick, bottom);
  ctx.moveTo(left + tick, bottom);
  ctx.lineTo(left, bottom);
  ctx.lineTo(left, bottom - tick);
  ctx.stroke();
  ctx.restore();

  // 区域名小字标签
  const fontSize = quality === "low" ? 11 : 12;
  const padX = 9;
  const pillH = fontSize + 10;
  ctx.save();
  ctx.font = `600 ${fontSize}px "Microsoft YaHei", system-ui, sans-serif`;
  const textW = ctx.measureText(region.name).width;
  let bx = left + 8;
  let by = top + 8;
  if (bx + textW + padX * 2 > w - 8) bx = w - 8 - (textW + padX * 2);
  if (bx < 8) bx = 8;
  if (by + pillH > h - 8) by = h - 8 - pillH;
  if (by < 8) by = 8;
  ctx.fillStyle = "rgba(8, 14, 26, 0.85)";
  ctx.strokeStyle = "rgba(255, 214, 120, 0.75)";
  ctx.lineWidth = 1;
  roundedRectPath(ctx, bx, by, textW + padX * 2, pillH, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 232, 170, 1)";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(region.name, bx + padX, by + pillH / 2 + 0.5);
  ctx.restore();
}

function paintBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  view: View,
  p: number,
  quality: Quality,
  fast: boolean,
  focusCanvas: HTMLCanvasElement,
): void {
  paintOcean(ctx, w, h, p, quality, fast);
  paintGrid(ctx, w, h, view, p, quality);
  paintGridLabels(ctx, w, h, view);
  paintLand(ctx, w, h, view, p, quality, fast);
  paintChinaAccent(ctx, w, h, view, p, quality, fast);
  // 焦点层在「半分辨率」小画布上画好再放大：径向渐变很平滑，放大肉眼看不出，
  // 但满分辨率画两个大径向渐变在软件光栅下要 10~25ms，这里只要 ~1~2ms。
  const fctx = get2d(focusCanvas);
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.clearRect(0, 0, focusCanvas.width, focusCanvas.height);
  paintFocus(fctx, focusCanvas.width, focusCanvas.height, view, p, fast);
  ctx.drawImage(focusCanvas, 0, 0, w, h);
}

/** 取 2D 上下文：浏览器不支持时直接抛错（避免把 null 一路传下去）。 */
function get2d(target: HTMLCanvasElement): CanvasRenderingContext2D {
  const found = target.getContext("2d");
  if (!found) throw new Error("浏览器不支持 2D canvas");
  return found;
}

// ---------------------------------------------------------------------------
// 工厂：静态底图缓存到离屏 canvas，progress 变化 / resize 时按需重建
// ---------------------------------------------------------------------------

interface BaseLayer {
  canvas: HTMLCanvasElement;
  dpr: number;
  progress: number;
}

export function createChinaView(
  canvas: HTMLCanvasElement,
  opts?: { quality?: "high" | "low" },
): ChinaViewHandle {
  const ctx = get2d(canvas);
  const quality: Quality = opts?.quality === "low" ? "low" : "high";

  let width = 0;
  let height = 0;
  let dpr = 1;
  let fullLayer: BaseLayer | null = null;
  let motionLayer: BaseLayer | null = null;
  let focusLayer: HTMLCanvasElement | null = null;
  let focusW = 0;
  let focusH = 0;
  let activeRegion: RegionBox | null = null;

  // 拖动 / 动画结束后再保持一小段「运动档」，避免松手瞬间抖回全细节。
  const MOTION_HOLD_MS = 220;
  let motionUntil = Number.NEGATIVE_INFINITY;
  let lastProgress = Number.NaN;

  // 画布内容没变时直接跳过重绘（主循环可能每帧都调用 draw，静止时不该白画）。
  let composed = false;
  let composedLayer: BaseLayer | null = null;
  let composedP = Number.NaN;
  let composedRegion: RegionBox | null = null;

  function resize(w: number, h: number, d: number): void {
    width = Math.max(1, Math.round(w));
    height = Math.max(1, Math.round(h));
    dpr = d > 0 ? d : 1;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fullLayer = null;
    motionLayer = null;
    focusLayer = null;
    composed = false;
  }

  function ensureFocusLayer(): HTMLCanvasElement {
    const fw = Math.max(1, Math.round(width * 0.5));
    const fh = Math.max(1, Math.round(height * 0.5));
    if (!focusLayer || focusW !== fw || focusH !== fh) {
      const created = document.createElement("canvas");
      created.width = fw;
      created.height = fh;
      focusLayer = created;
      focusW = fw;
      focusH = fh;
    }
    return focusLayer;
  }

  function makeLayer(layerDpr: number): BaseLayer {
    const created = document.createElement("canvas");
    created.width = Math.max(1, Math.round(width * layerDpr));
    created.height = Math.max(1, Math.round(height * layerDpr));
    return { canvas: created, dpr: layerDpr, progress: Number.NaN };
  }

  function ensureLayer(mode: "full" | "motion"): BaseLayer {
    if (mode === "full") {
      if (!fullLayer) {
        fullLayer = makeLayer(Math.min(dpr, quality === "high" ? 2 : 1.25));
      }
      return fullLayer;
    }
    if (!motionLayer) {
      // 运动档按 CSS 像素画（设备像素比上限 1）：缩放动画里放大一帧的轻微模糊几乎不可见，
      // 但每帧能省 2~4 倍的填充成本。
      motionLayer = makeLayer(Math.min(dpr, 1));
    }
    return motionLayer;
  }

  function rebuild(layer: BaseLayer, p: number, fast: boolean): void {
    const bctx = get2d(layer.canvas);
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    bctx.setTransform(layer.dpr, 0, 0, layer.dpr, 0, 0);
    paintBase(bctx, width, height, viewAt(p), p, quality, fast, ensureFocusLayer());
    layer.progress = p;
  }

  function draw(progress: number): void {
    if (width <= 0 || height <= 0) return;
    const p = clamp(progress, 0, 1);
    const now = performance.now();
    if (!Number.isNaN(lastProgress) && Math.abs(p - lastProgress) > 1e-4) {
      motionUntil = now + MOTION_HOLD_MS;
    }
    lastProgress = p;

    const fast = now < motionUntil;
    const layer = ensureLayer(fast ? "motion" : "full");
    if (Number.isNaN(layer.progress) || Math.abs(layer.progress - p) > 1e-4) {
      rebuild(layer, p, fast);
    }

    const needCompose =
      !composed || composedLayer !== layer || composedP !== p || composedRegion !== activeRegion;
    if (!needCompose) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(layer.canvas, 0, 0, width, height);
    paintHighlight(ctx, width, height, viewAt(p), activeRegion, quality);
    composed = true;
    composedLayer = layer;
    composedP = p;
    composedRegion = activeRegion;
  }

  function highlightRegion(region: string): void {
    activeRegion = REGIONS.find((item) => item.name === region) ?? null;
  }

  function clearHighlight(): void {
    activeRegion = null;
  }

  // 若调用方已给 canvas 安排了 CSS 尺寸，先自动适配一次（也可以稍后显式 resize）
  const autoW = canvas.clientWidth;
  const autoH = canvas.clientHeight;
  if (autoW > 0 && autoH > 0) resize(autoW, autoH, Math.min(window.devicePixelRatio || 1, 2));

  return { resize, draw, highlightRegion, clearHighlight };
}
