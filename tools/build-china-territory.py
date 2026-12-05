#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 DataV.GeoAtlas 的「中国国界」GeoJSON 简化/量化后内联进 china-view.ts，
替换 `const CHINA_TERRITORY: number[][] = [...]`（国土暖色、柔光、国界细线的轮廓数据）。

为什么用国家边界而不是省界：产品决定去掉省界图层（省界数据易失真、阅读噪点多），
国界只需要一条干净、平滑、含台港澳与主要岛屿的轮廓；DataV.GeoAtlas 的 100000 国家边界
（高德行政区划，平滑简化过）比 Natural Earth 10m admin-0 在海岸线处干净得多——
旧数据的 Douglas-Peucker 尖刺就是用户反馈的"海岸线锯齿"来源。

数据文件：tools/_data/china-outline-datav.json（公开接口下载，教学演示用途、非标准地图；
正式发布请以民政部/自然资源部标准地图为准）。

用法：
  python tools/build-china-territory.py
"""
from __future__ import annotations

import io
import json
import os

from shapely.geometry import box, shape
from shapely.validation import make_valid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "tools", "_data", "china-outline-datav.json")
TARGET = os.path.join(ROOT, "src", "scene", "china-view.ts")

VIEW = box(73, 18, 135, 54)   # 中国视角视口
SCALE = 100                    # 量化：0.01°
SIMPLIFY = 0.01                # 简化容差（度）
MIN_AREA = 0.004               # 过滤碎岛（平方度）

MARKER = "const CHINA_TERRITORY: number[][] = ["


def polygons_of(geom):
    if geom is None or geom.is_empty:
        return []
    kind = geom.geom_type
    if kind == "Polygon":
        return [geom]
    if kind == "MultiPolygon":
        return list(geom.geoms)
    if kind == "GeometryCollection":
        out = []
        for sub in geom.geoms:
            out.extend(polygons_of(sub))
        return out
    return []


def ring_points(coords) -> list[int] | None:
    pts: list[list[int]] = []
    for lon, lat in coords:
        x, y = round(lon * SCALE), round(lat * SCALE)
        if pts and pts[-1] == [x, y]:
            continue
        pts.append([x, y])
    if len(pts) >= 4:
        if pts[0] != pts[-1]:
            pts.append(pts[0][:])
        return [v for pt in pts for v in pt]
    return None


def main() -> None:
    with io.open(DATA, encoding="utf-8") as fh:
        data = json.load(fh)

    geom = make_valid(shape(data["features"][0]["geometry"]))
    geom = geom.simplify(SIMPLIFY, preserve_topology=True)

    rings: list[list[int]] = []
    for poly in polygons_of(geom):
        if not poly.intersects(VIEW):
            continue
        clipped = poly.intersection(VIEW)
        for part in polygons_of(clipped):
            if part.is_empty or part.area < MIN_AREA:
                continue
            ring = ring_points(part.exterior.coords)
            if ring:
                rings.append(ring)

    rings.sort(key=len, reverse=True)
    lines = ["  [" + ",".join(str(v) for v in ring) + "]," for ring in rings]
    block = MARKER + "\n" + "\n".join(lines) + "\n];"

    with io.open(TARGET, encoding="utf-8") as fh:
        src = fh.read()
    start = src.find(MARKER)
    if start < 0:
        raise SystemExit("没找到 CHINA_TERRITORY 数据块")
    end = src.find("\n];", start)
    if end < 0:
        raise SystemExit("没找到 CHINA_TERRITORY 数据块结尾")
    end += len("\n];")

    with io.open(TARGET, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(src[:start] + block + src[end:])

    print(f"rings={len(rings)}, points={sum(len(r) // 2 for r in rings)}, bytes={len(block.encode('utf-8'))}")


if __name__ == "__main__":
    main()
