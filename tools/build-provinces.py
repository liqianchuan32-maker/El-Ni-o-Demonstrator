#!/usr/bin/env python3
"""生成 src/scene/china-view.ts 的 PROVINCE_LINES（省级界线）。

数据源：阿里云 DataV.GeoAtlas 中国省级行政区 GeoJSON（tools/_data/china-provinces-datav.json，
即 100000_full.json；高德行政区划，含台湾/香港/澳门）。仅用于教学演示，非标准地图；
正式发布请以自然资源部标准地图服务（bzdt.ch.mnr.gov.cn）为准。

做法（v3，逐省环 + 侵蚀轮廓裁切）：
  1) 读 34 个省级多边形；
  2) 取每个省的外环 LineString，与「中国外轮廓向内侵蚀 0.06°」后的多边形求交——
     这样自然裁掉海岸线/国界段，只留内部省界；
  3) 再与视图框 [73,135]×[18,54] 求交；
  4) simplify(0.02) 后量化到 0.01°，输出整数数组 [lon*100, lat*100, ...]；
  5) 对"被两个省各画一遍"的共享省界做正反向去重；
  6) 原位替换 src/scene/china-view.ts 中的 `const PROVINCE_LINES: number[][] = [...]`。

用法：python tools/build-provinces.py
"""
import io
import json
import re
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

SRC = "tools/_data/china-provinces-datav.json"
TARGET = "src/scene/china-view.ts"
VIEW = box(73, 18, 135, 54)
ERODE = 0.06
SIMPLIFY = 0.02
SCALE = 100  # 0.01°


def polys_from_geojson(path):
    data = json.load(io.open(path, encoding="utf-8"))
    out = []
    for f in data.get("features", []):
        g = f.get("geometry")
        if not g:
            continue
        coords = g["coordinates"]
        parts = [coords] if g["type"] == "Polygon" else coords
        for rings in parts:
            outer = rings[0] if isinstance(rings[0][0], (list, tuple)) else rings
            try:
                p = Polygon(outer)
                if p.is_valid and p.area > 0:
                    out.append(p)
            except Exception:
                continue
    return out


def walk_lines(geom):
    if geom.is_empty:
        return
    if geom.geom_type == "LineString":
        yield geom
        return
    for g in getattr(geom, "geoms", []):
        yield from walk_lines(g)


def main():
    polys = polys_from_geojson(SRC)
    china = unary_union(polys)
    interior = china.buffer(-ERODE)
    seen = set()
    lines = []
    for p in polys:
        ring = LineString(list(p.exterior.coords))
        seg = ring.intersection(interior).intersection(VIEW)
        for g in walk_lines(seg):
            g = g.simplify(SIMPLIFY, preserve_topology=True)
            pts = [[round(x * SCALE) / SCALE, round(y * SCALE) / SCALE] for x, y in g.coords]
            clean = []
            for pt in pts:
                if not clean or pt != clean[-1]:
                    clean.append(pt)
            if len(clean) < 2:
                continue
            if sum(abs(clean[i][0] - clean[i - 1][0]) + abs(clean[i][1] - clean[i - 1][1]) for i in range(1, len(clean))) < 0.05:
                continue
            ints = [int(round(x * SCALE)) for pt in clean for x in pt]
            key = tuple(ints)
            rkey = tuple(ints[::-1])
            if key in seen or rkey in seen:
                continue
            seen.add(key)
            lines.append(ints)

    lines.sort(key=len, reverse=True)
    total_pts = sum(len(l) // 2 for l in lines)
    arr = ",\n".join(
        "  [" + ", ".join(str(v) for v in seg) + "]" for seg in lines
    )
    block = f"const PROVINCE_LINES: number[][] = [\n{arr},\n];"

    src = io.open(TARGET, encoding="utf-8").read()
    pattern = re.compile(r"const PROVINCE_LINES: number\[\]\[\] = \[.*?\n\];", re.S)
    if not pattern.search(src):
        raise SystemExit("未找到 PROVINCE_LINES 块")
    src = pattern.sub(lambda _m: block, src, count=1)
    io.open(TARGET, "w", encoding="utf-8", newline="\n").write(src)
    print(f"PROVINCE_LINES: {len(lines)} 段 / {total_pts} 点 / 约 {len(arr)/1024:.1f} KB")


if __name__ == "__main__":
    main()
