// 太平洋场景（T8 会在这里加地形细节、海温纹理、信风粒子；T0/T1 先保证 60fps 和视觉方向对）。
// 投影：简单等距圆柱，经度 100°E–290°E（=70°W），纬度 40°N–40°S。

export interface Viewport {
  width: number;
  height: number;
}

export interface SceneState {
  t: number;
  h: number;
  wind: number;
}

type LngLat = [number, number];

// 粗略陆地轮廓（lon, lat）；只用于视觉定位，不是精确地理数据。
const LAND: LngLat[][] = [
  // 东亚
  [[140, 50], [143, 46], [140, 42], [139, 37], [136, 35], [131, 33], [125, 31], [122, 28], [118, 24], [110, 20], [107, 15], [105, 10], [103, 5], [100, 2], [97, 5], [97, 25], [100, 42], [120, 50], [140, 50]],
  // 日本
  [[139, 41], [142, 40], [141, 36], [137, 35], [135, 33], [131, 31], [130, 33], [134, 35], [136, 37], [139, 39], [139, 41]],
  // 菲律宾
  [[120, 18], [122, 14], [124, 11], [126, 8], [125, 5], [122, 6], [120, 10], [119, 14], [120, 18]],
  // 印尼 + 新几内亚
  [[101, 2], [105, -3], [110, -6], [116, -8], [120, -9], [125, -9], [130, -8], [134, -6], [138, -5], [141, -3], [145, -5], [150, -7], [155, -9], [160, -8], [162, -9], [160, -5], [155, -3], [150, -1], [145, -2], [140, -2], [137, -1], [133, 0], [128, 1], [123, 1], [118, 2], [113, 3], [107, 3], [101, 2]],
  // 澳大利亚
  [[113, -22], [115, -26], [118, -31], [124, -33], [130, -32], [136, -35], [140, -38], [146, -39], [151, -37], [153, -33], [153, -28], [151, -24], [146, -19], [142, -11], [137, -12], [133, -11], [129, -12], [125, -14], [121, -17], [116, -20], [113, -22]],
  // 北美西海岸
  [[-168, 66], [-160, 62], [-150, 60], [-140, 58], [-135, 55], [-130, 50], [-125, 44], [-124, 40], [-120, 34], [-117, 32], [-114, 28], [-110, 24], [-106, 21], [-100, 18], [-95, 16], [-92, 14], [-90, 13], [-95, 18], [-105, 25], [-115, 30], [-125, 40], [-135, 50], [-145, 58], [-160, 64], [-168, 66]],
  // 中南美西海岸
  [[-92, 14], [-88, 12], [-85, 10], [-80, 8], [-78, 4], [-80, 0], [-77, -4], [-74, -10], [-71, -18], [-71, -27], [-73, -38], [-74, -46], [-76, -50], [-78, -40], [-79, -30], [-80, -20], [-81, -10], [-83, -2], [-86, 4], [-90, 9], [-92, 14]],
];

const LON_MIN = 100;
const LON_MAX = 290;
const LAT_MAX = 40;
const LAT_MIN = -40;

function project([lon, lat]: LngLat, v: Viewport): { x: number; y: number } {
  const normalized = lon < 0 ? lon + 360 : lon;
  return {
    x: ((normalized - LON_MIN) / (LON_MAX - LON_MIN)) * v.width,
    y: ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * v.height,
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 温跃层暖舌位置：t 越大，暖水越往东、越强。 */
function tongueOpacity(t: number): number {
  return clamp(0.12 + Math.abs(t) * 0.14, 0.12, 0.72);
}

export function drawScene(ctx: CanvasRenderingContext2D, v: Viewport, s: SceneState): void {
  const { width: w, height: h } = v;

  // 海面底色
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#081128");
  bg.addColorStop(0.5, "#0b1732");
  bg.addColorStop(1, "#070e20");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 经纬网格
  ctx.strokeStyle = "rgba(56, 96, 160, 0.14)";
  ctx.lineWidth = 1;
  for (let lon = 100; lon <= 290; lon += 30) {
    const x = project([lon, 0], v).x;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -40; lat <= 40; lat += 20) {
    const y = project([0, lat], v).y;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // 赤道
  const eqY = project([0, 0], v).y;
  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(w, eqY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 陆地
  for (const poly of LAND) {
    ctx.beginPath();
    poly.forEach((pt, i) => {
      const p = project(pt, v);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = "#0c1630";
    ctx.fill();
    ctx.strokeStyle = "rgba(70, 104, 170, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 冷舌（拉尼娜位相，东太平洋偏冷）
  if (s.t < -0.12) {
    const cx = w * 0.87;
    const cy = eqY;
    const rx = w * (0.05 + Math.min(-s.t, 2) * 0.02);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.42);
    const cold = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    cold.addColorStop(0, `rgba(56, 189, 248, ${tongueOpacity(s.t) * 0.55})`);
    cold.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = cold;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 暖舌（厄尔尼诺位相，暖水东扩）
  if (s.t > 0.08) {
    const cx = w * lerp(0.62, 0.9, clamp(s.t / 3.6, 0, 1));
    const cy = eqY;
    const rx = w * lerp(0.07, 0.24, clamp(s.t / 3.6, 0, 1));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, 0.5);
    const warm = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    warm.addColorStop(0, `rgba(255, 122, 69, ${tongueOpacity(s.t)})`);
    warm.addColorStop(0.5, `rgba(255, 90, 50, ${tongueOpacity(s.t) * 0.45})`);
    warm.addColorStop(1, "rgba(255, 90, 50, 0)");
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Niño 3.4 区（170°W–120°W，5°S–5°N）
  const n34a = project([190, 5], v);
  const n34b = project([240, -5], v);
  ctx.strokeStyle = "rgba(255, 209, 102, 0.7)";
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(n34a.x, n34a.y, n34b.x - n34a.x, n34b.y - n34a.y);
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(255, 209, 102, 0.85)";
  ctx.font = "11px Consolas, monospace";
  ctx.textAlign = "left";
  ctx.fillText("Niño 3.4", n34a.x + 6, n34a.y - 6);

  // 信风 / 西风箭头
  ctx.save();
  ctx.lineCap = "round";
  for (const lat of [-12, -4, 4, 12]) {
    for (let lon = 150; lon <= 285; lon += 15) {
      const p = project([lon, lat], v);
      const windy = clamp((s.wind - 0.2) / 0.95, 0, 1);
      const east = s.wind > 0.48;
      const len = w * (0.008 + 0.02 * Math.max(0.15, Math.abs(s.wind - 0.25)));
      const dir = east ? 1 : -1;
      const alpha = 0.28 + 0.5 * windy;
      ctx.strokeStyle = `rgba(125, 211, 252, ${alpha})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x - dir * len * 0.5, p.y);
      ctx.lineTo(p.x + dir * len * 0.5, p.y);
      ctx.stroke();
      // 箭头
      ctx.beginPath();
      ctx.moveTo(p.x + dir * len * 0.5, p.y);
      ctx.lineTo(p.x + dir * len * 0.5 - dir * len * 0.28, p.y - len * 0.2);
      ctx.moveTo(p.x + dir * len * 0.5, p.y);
      ctx.lineTo(p.x + dir * len * 0.5 - dir * len * 0.28, p.y + len * 0.2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 文字标签
  ctx.fillStyle = "rgba(139, 155, 184, 0.85)";
  ctx.font = "12px 'Microsoft YaHei', sans-serif";
  const warmPool = project([143, 10], v);
  ctx.fillText("西太平洋暖池", warmPool.x, warmPool.y);
  const eastPac = project([255, -16], v);
  ctx.fillText("东太平洋", eastPac.x, eastPac.y);

  // 左上角播放水印（T10 会换成幕标题）
  ctx.fillStyle = "rgba(230, 238, 248, 0.35)";
  ctx.font = "12px Consolas, monospace";
  ctx.fillText(`T = ${s.t >= 0 ? "+" : ""}${s.t.toFixed(1)}°C`, 26, h - 26);
}
