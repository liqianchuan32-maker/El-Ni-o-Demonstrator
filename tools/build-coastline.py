"""把 Natural Earth 50m land GeoJSON 裁成太平洋区域海岸线，输出 src/scene/coastline.ts。

做法：
1. 把经度旋转到以 lon=110° 为起点：rot = wrap(lon - 110)。
   视图（100°E–290°E）落在 rot ∈ [-10°, 180°]，接缝（±180°）在视图右边界 lon=290°（70°W）上。
2. 对每个多边形（含 make_valid 修复后的碎片）先用 antimeridian.fix_polygon 切掉接缝，
   再与视图矩形求交、简化、量化。这样接缝产生的直边只落在视图边界，画面里看不到。
3. 输出扁平 [lon,lat,...]（lon 在 100–290）。
"""

from __future__ import annotations

import json
import sys
import warnings

from shapely.geometry import Polygon, MultiPolygon, box
from shapely.validation import make_valid
from antimeridian import fix_polygon

SRC = "tools/_data/ne_50m_land.geojson"
OUT = "src/scene/coastline.ts"

ROT0 = 110.0
VIEW_XMIN, VIEW_XMAX = -10.0, 180.0
LAT_MIN, LAT_MAX = -48.0, 48.0
TOL = 0.15
QUANT = 0.1
MIN_AREA = 0.05
MAX_RING_AREA = 2000.0  # 超过这个面积的一定是接缝修复产生的破面，丢弃


def rot(lon: float) -> float:
    return ((lon - ROT0 + 180.0) % 360.0) - 180.0


def unrot(x: float) -> float:
    return (x + ROT0) % 360.0


def shoelace(pts: list[tuple[float, float]]) -> float:
    n = len(pts)
    if n < 3:
        return 0.0
    s = 0.0
    for i in range(n):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % n]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2.0


def quantize(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for x, y in pts:
        p = (round(x / QUANT) * QUANT, round(y / QUANT) * QUANT)
        if out and abs(out[-1][0] - p[0]) < 1e-9 and abs(out[-1][1] - p[1]) < 1e-9:
            continue
        out.append(p)
    if len(out) > 2 and abs(out[0][0] - out[-1][0]) < 1e-9 and abs(out[0][1] - out[-1][1]) < 1e-9:
        out.pop()
    return out


def polygons_of(geom) -> list:
    """把任意 shapely 几何拍平成 Polygon 列表（忽略线、点）。"""
    if geom is None or geom.is_empty:
        return []
    t = geom.geom_type
    if t == "Polygon":
        return [geom]
    if t in ("MultiPolygon", "GeometryCollection"):
        out: list = []
        for g in geom.geoms:
            out.extend(polygons_of(g))
        return out
    return []


def main() -> int:
    with open(SRC, encoding="utf-8") as f:
        data = json.load(f)

    view = box(VIEW_XMIN, LAT_MIN, VIEW_XMAX, LAT_MAX)
    rings: list[list[tuple[float, float]]] = []
    skipped = 0

    def handle_ring(g) -> None:
        nonlocal skipped
        inter = g.intersection(view)
        if inter.is_empty:
            return
        inter = inter.simplify(TOL, preserve_topology=True)
        for p in polygons_of(inter):
            coords = list(p.exterior.coords)[:-1]
            pts = []
            for x, y in coords:
                lon = unrot(x)
                if lon < 100.0 - 1e-6 or lon > 290.0 + 1e-6:
                    continue
                pts.append((lon, y))
            pts = quantize(pts)
            if len(pts) < 3:
                continue
            a = shoelace(pts)
            if a < MIN_AREA or a > MAX_RING_AREA:
                continue
            # 过滤 make_valid 在无效多边形上修补出的细长破面（横向或纵向长条）
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            bw, bh = max(xs) - min(xs), max(ys) - min(ys)
            if (bw > 15.0 and bh < 1.2) or (bh > 15.0 and bw < 1.2):
                skipped += 1
                continue
            rings.append(pts)

    def handle_polygon(ext: list[list[float]]) -> None:
        nonlocal skipped
        pts = [(rot(float(c[0])), float(c[1])) for c in ext]
        if len(pts) < 4:
            return
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        if max(xs) < VIEW_XMIN or min(xs) > VIEW_XMAX or max(ys) < LAT_MIN or min(ys) > LAT_MAX:
            return
        poly = Polygon(pts)
        if not poly.is_valid:
            try:
                poly = make_valid(poly)
            except Exception:
                skipped += 1
                return
        for part in polygons_of(poly):
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    fixed = fix_polygon(part)
                for g in polygons_of(fixed):
                    handle_ring(g)
            except Exception:
                skipped += 1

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
        "export type Ring = readonly number[];",
        "",
        "export const COASTLINE: readonly Ring[] = [",
    ]
    for pts in rings:
        parts = [f"{x:.1f},{y:.1f}" for x, y in pts]
        lines.append("  [" + ", ".join(parts) + "],")
    lines.append("];")
    lines.append("")
    text = "\n".join(lines)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)

    print(
        f"rings={len(rings)} points={total_pts} bytes={len(text.encode('utf-8'))} "
        f"skipped={skipped} top_areas={top_areas}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
