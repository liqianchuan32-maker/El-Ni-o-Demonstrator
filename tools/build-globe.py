"""从 Natural Earth 50m land（public domain）生成证书地球装饰用的全球陆地轮廓。

与 build-coastline.py 的区别：不裁剪太平洋视图，保留全球陆块（含极地），
供证书右上角的小地球做正射投影用。

做法：
- 每个多边形取外环，make_valid → RDP 简化 0.5° → 量化 0.2°；
- 丢弃面积 < 0.4 deg² 的小岛（在 176px 的球上不足 1px）；
- 输出 src/components/certificate-land.ts，运行时零外部请求。

运行：python tools/build-globe.py
"""

import json
from pathlib import Path

from shapely import simplify
from shapely.geometry import Polygon
from shapely.validation import make_valid

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "_data" / "ne_50m_land.geojson"
OUT = ROOT / "src" / "components" / "certificate-land.ts"

TOL = 0.5       # RDP 简化容差（度）
MIN_AREA = 0.4  # 丢弃小岛的面积下限（平方度）
QUANT = 0.2     # 量化步长（度）


def shoelace(pts):
    s = 0.0
    for i, (x1, y1) in enumerate(pts):
        x2, y2 = pts[(i + 1) % len(pts)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2.0


def quantize(pts):
    out = []
    for x, y in pts:
        q = (round(x / QUANT) * QUANT, round(y / QUANT) * QUANT)
        if not out or out[-1] != q:
            out.append(q)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out


def main() -> int:
    data = json.load(open(SRC, encoding="utf-8"))
    rings = []

    for feat in data["features"]:
        geom = feat.get("geometry") or {}
        gtype = geom.get("type")
        coords = geom.get("coordinates") or []
        polys = [coords] if gtype == "Polygon" else coords if gtype == "MultiPolygon" else []
        for poly in polys:
            if not poly:
                continue
            raw = [(float(c[0]), float(c[1])) for c in poly[0]]
            if len(raw) < 4:
                continue
            p = Polygon(raw)
            if not p.is_valid:
                try:
                    p = make_valid(p)
                except Exception:
                    continue
            if p.is_empty:
                continue
            try:
                sp = simplify(p, TOL, preserve_topology=True)
            except Exception:
                sp = p
            for g in [sp] if sp.geom_type == "Polygon" else list(getattr(sp, "geoms", [])):
                if g.geom_type != "Polygon" or g.is_empty:
                    continue
                pts = quantize([(x, y) for x, y in g.exterior.coords[:-1]])
                if len(pts) < 3:
                    continue
                if shoelace(pts) < MIN_AREA:
                    continue
                rings.append(pts)

    rings.sort(key=shoelace, reverse=True)
    total_pts = sum(len(r) for r in rings)

    lines = [
        "// 由 tools/build-globe.py 从 Natural Earth 50m land（public domain）生成，勿手改。",
        "// 全球陆地外环：[lon, lat, lon, lat, ...]（WGS84 度，Natural Earth 原始按 180° 分段）。",
        f"// RDP 简化 {TOL}°、量化 {QUANT}°、丢弃面积 < {MIN_AREA} deg² 的小岛；共 {len(rings)} 环 / {total_pts} 点。",
        "",
        "export const WORLD_LAND: number[][] = [",
    ]
    for r in rings:
        flat = []
        for x, y in r:
            flat.append(f"{x:.1f}")
            flat.append(f"{y:.1f}")
        lines.append("  [" + ",".join(flat) + "],")
    lines += ["];", ""]
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"rings={len(rings)} points={total_pts} bytes={OUT.stat().st_size}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
