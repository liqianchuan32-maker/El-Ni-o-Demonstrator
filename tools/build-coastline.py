"""从 Natural Earth 50m land（public domain）生成太平洋视角的海岸线数据。

思路：
- 视图经度 100°E–290°E（=70°W）。Natural Earth 的经度是 -180..180，
  先把西半球（lon<0）展开到 +360，视图即 [100, 290]。
- 只保留与视图相交的要素；对无效多边形先 make_valid，再与视图 box 求交。
- 每个多边形单独输出外环，简化（RDP 0.15°）、量化 0.1°、过滤接缝/修复产生的细长破面。
- 输出 src/scene/coastline.ts，运行时零外部请求。

运行：python tools/build-coastline.py
"""

import json
import warnings
from pathlib import Path

import shapely
from shapely.geometry import Polygon, box
from shapely.validation import make_valid

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "_data" / "ne_50m_land.geojson"
OUT = ROOT / "src" / "scene" / "coastline.ts"

LON_MIN, LON_MAX = 100.0, 290.0
LAT_MIN, LAT_MAX = -48.0, 48.0
MIN_AREA = 0.05          # 太小的小环直接丢（0.1° 量化后会出现碎片）
MAX_RING_AREA = 2000.0   # 视图内单个环的面积上限（跨视图的巨大块一定是破面）
QUANT = 0.1
TOL = 0.15               # RDP 简化容差（度）


def polygons_of(geom) -> list[Polygon]:
    """把任意 shapely 几何拍平成 Polygon 列表（忽略洞与线）。"""
    if geom is None or geom.is_empty:
        return []
    t = geom.geom_type
    if t == "Polygon":
        return [geom]
    if t in ("MultiPolygon", "GeometryCollection"):
        out: list[Polygon] = []
        for part in geom.geoms:
            out.extend(polygons_of(part))
        return out
    return []


def lon360(lon: float) -> float:
    return lon + 360.0 if lon < 0 else lon


def shoelace(pts: list[tuple[float, float]]) -> float:
    s = 0.0
    for i, (x1, y1) in enumerate(pts):
        x2, y2 = pts[(i + 1) % len(pts)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2.0


def quantize(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for x, y in pts:
        q = (round(x / QUANT) * QUANT, round(y / QUANT) * QUANT)
        if not out or out[-1] != q:
            out.append(q)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out


def main() -> int:
    with open(SRC, encoding="utf-8") as f:
        data = json.load(f)

    view = box(LON_MIN, LAT_MIN, LON_MAX, LAT_MAX)
    rings: list[list[tuple[float, float]]] = []
    skipped = 0

    def handle_polygon(ext) -> None:
        nonlocal skipped
        raw = [(float(c[0]), float(c[1])) for c in ext]
        if len(raw) < 4:
            return
        xs = [p[0] for p in raw]
        ys = [p[1] for p in raw]
        if max(ys) < LAT_MIN or min(ys) > LAT_MAX:
            return

        # 经度统一到连续坐标：
        # - 跨 180° 的要素（环上相邻点经度跳变 >180）或整体在西半球（max<0）→ 整体 +360；
        # - 跨 0° 的欧亚非要素保持原值（环本身连续，落在视图里的只有 100°E–180°E）。
        seam_jump = any(abs(raw[i][0] - raw[i - 1][0]) > 180.0 for i in range(1, len(raw)))
        if seam_jump or max(xs) < 0.0:
            pts = [(lon360(x), y) for x, y in raw]
        else:
            pts = raw
        sx = [p[0] for p in pts]
        if max(sx) < LON_MIN or min(sx) > LON_MAX:
            return
        poly = Polygon(pts)
        if not poly.is_valid:
            try:
                poly = make_valid(poly)
            except Exception:
                skipped += 1
                return
        try:
            inter = poly.intersection(view)
        except Exception:
            skipped += 1
            return
        if inter.is_empty:
            return

        for piece in polygons_of(inter):
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    simp = piece.simplify(TOL, preserve_topology=True)
            except Exception:
                simp = piece
            for p2 in polygons_of(simp):
                coords = list(p2.exterior.coords)[:-1]
                pts2 = quantize([(x, y) for x, y in coords])
                if len(pts2) < 3:
                    continue
                a = shoelace(pts2)
                if a < MIN_AREA or a > MAX_RING_AREA:
                    continue
                # 过滤 make_valid 在无效多边形上修补出的细长破面（横向或纵向长条）
                xs2 = [p[0] for p in pts2]
                ys2 = [p[1] for p in pts2]
                bw, bh = max(xs2) - min(xs2), max(ys2) - min(ys2)
                if (bw > 10.0 and bh < 2.5) or (bh > 10.0 and bw < 2.5):
                    skipped += 1
                    continue
                rings.append(pts2)

    for feat in data["features"]:
        geom = feat.get("geometry") or {}
        gtype = geom.get("type")
        coords = geom.get("coordinates") or []
        if gtype == "Polygon" and coords:
            handle_polygon(coords[0])
        elif gtype == "MultiPolygon":
            for poly in coords:
                if poly:
                    handle_polygon(poly[0])

    rings.sort(key=shoelace, reverse=True)
    total_pts = sum(len(r) for r in rings)
    top_areas = [round(shoelace(r), 1) for r in rings[:5]]

    lines: list[str] = [
        "// 由 tools/build-coastline.py 从 Natural Earth 50m land 生成，勿手改。",
        "// Natural Earth 1:50m land（public domain），裁剪 100°E–290°E / 48°S–48°N。",
        "// 坐标：[lon, lat, lon, lat, ...]，lon 已展开到 100–290（以 100°E 为起点连续）。",
        "",
        "export const COASTLINE: number[][] = [",
    ]
    for r in rings:
        flat: list[str] = []
        for x, y in r:
            flat.append(f"{x:.1f}")
            flat.append(f"{y:.1f}")
        lines.append("  [" + ",".join(flat) + "],")
    lines.append("];")
    lines.append("")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"rings={len(rings)} points={total_pts} bytes={OUT.stat().st_size} skipped={skipped} top_areas={top_areas}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
