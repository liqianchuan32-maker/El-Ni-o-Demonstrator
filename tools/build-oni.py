#!/usr/bin/env python3
"""从 NOAA CPC ONI 数据生成 src/data/oni.ts（T7）。

数据来源：https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt
格式：SEAS YR TOTAL ANOM（ANOM 为 ONI，ERSSTv5，1991–2020 基准，3 个月滑动平均）

用法：
  python tools/build-oni.py                 # 读取 tools/_data/oni.ascii.txt
  python tools/build-oni.py --fetch         # 先联网下载再生成

输出的 TS 是纯静态兜底数据：运行时零请求，断网也能画。
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import urllib.request

URL = "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt"
HERE = os.path.dirname(os.path.abspath(__file__))
ASCII_PATH = os.path.join(HERE, "_data", "oni.ascii.txt")
OUT_PATH = os.path.join(HERE, "..", "src", "data", "oni.ts")

# 场景时间轴：2025-10 为第 0 个月
START_YEAR, START_MONTH = 2025, 10
MONTHS = 15  # 2025-10 .. 2026-12

SEASON_ORDER = ["DJF", "JFM", "FMA", "MAM", "AMJ", "MJJ", "JJA", "JAS", "ASO", "SON", "OND", "NDJ"]
# 季节中心月份（DJF 的中心在 1 月；NDJ 的中心在 12 月）
SEASON_CENTER = {s: i + 1 for i, s in enumerate(SEASON_ORDER)}
SEASON_CENTER["NDJ"] = 12


def parse(path: str) -> list[tuple[str, int, float]]:
    rows: list[tuple[str, int, float]] = []
    with io.open(path, encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) < 4 or parts[0] == "SEAS":
                continue
            seas, year, _total, anom = parts[0], int(parts[1]), parts[2], parts[3]
            if seas not in SEASON_CENTER:
                continue
            rows.append((seas, year, float(anom)))
    return rows


def month_index(year: int, month: int) -> int:
    return (year - START_YEAR) * 12 + (month - START_MONTH)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args()

    os.makedirs(os.path.dirname(ASCII_PATH), exist_ok=True)
    if args.fetch or not os.path.exists(ASCII_PATH):
        print(f"download {URL} ...")
        req = urllib.request.Request(URL, headers={"User-Agent": "enso-demo/0.1"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        with open(ASCII_PATH, "wb") as f:
            f.write(data)
        print(f"  -> {len(data)} bytes")

    rows = parse(ASCII_PATH)
    if not rows:
        print("没有解析到 ONI 数据", file=sys.stderr)
        return 1

    observed = []
    for seas, year, anom in rows:
        month = SEASON_CENTER[seas]
        idx = month_index(year, month)
        if 0 <= idx < MONTHS:
            observed.append((idx, seas, year, month, anom))

    if not observed:
        print("窗口内没有观测点", file=sys.stderr)
        return 1

    last_idx, last_seas, last_year, last_month, last_anom = observed[-1]
    # 赛季结束月（SON → 11 月；DJF → 2 月）
    end_month = (last_month % 12) + 1
    latest_label = f"{last_year}-{end_month:02d}"

    # 历史最强事件（按年取最大 ANOM）
    yearly: dict[int, tuple[float, str]] = {}
    for seas, year, anom in rows:
        if year > 2025:
            continue
        if anom > yearly.get(year, (-99.0, ""))[0]:
            yearly[year] = (anom, seas)
    record_value = max(v for v, _ in yearly.values())
    record_year = max(yearly.items(), key=lambda kv: kv[1][0])[0]

    # 代表性事件（用于底部历史对比条）
    EVENTS = [("1982-83", [1982, 1983]), ("1997-98", [1997, 1998]), ("2015-16", [2015, 2016]), ("2023-24", [2023, 2024])]
    top: list[tuple[str, float]] = []
    for label, years in EVENTS:
        peak = max(yearly[y][0] for y in years if y in yearly)
        top.append((label, peak))
    top.append(("2026（观测，至 11 月）", last_anom))

    lines: list[str] = []
    lines.append("// ！！！自动生成，请勿手改：python tools/build-oni.py ！！！")
    lines.append("// 数据来源：NOAA CPC ONI（ERSSTv5，1991–2020 基准，3 个月滑动平均）")
    lines.append(f"// 抓取时间：{__import__('datetime').date.today().isoformat()}；窗口：2025-10 .. 2026-12")
    lines.append("")
    lines.append("export interface ObservedOniPoint {")
    lines.append("  /** 场景月索引：0 = 2025-10 */")
    lines.append("  monthIndex: number;")
    lines.append("  season: string;")
    lines.append("  /** ONI 值（°C，3 个月滑动平均） */")
    lines.append("  value: number;")
    lines.append("}")
    lines.append("")
    lines.append("export const ONI_SOURCE = 'NOAA CPC ONI（3 个月滑动平均，1991–2020 基准）';")
    lines.append(f"export const OBSERVED_UNTIL = '{latest_label}';")
    lines.append("")
    lines.append("/** 窗口内的实测 ONI 点（场景第 0 个月 = 2025-10） */")
    lines.append("export const OBSERVED_2026: ObservedOniPoint[] = [")
    for idx, seas, year, month, anom in observed:
        lines.append(f"  {{ monthIndex: {idx}, season: '{seas} {year}', value: {anom:.2f} }},")
    lines.append("];")
    lines.append("")
    lines.append(f"/** 1950–2025 年最高 ONI（{record_year} 年，{record_value:.2f}°C） */")
    lines.append(f"export const RECORD_HIGH = {{ value: {record_value:.2f}, label: '1950–2025 最高 {record_value:+.2f}（2015-16）' }};")
    lines.append("")
    lines.append("/** 历史最强厄尔尼诺（供档案/对比条用） */")
    lines.append("export interface RecordEvent { label: string; value: number }")
    lines.append("export const HISTORY_TOP: RecordEvent[] = [")
    for label, peak in top:
        lines.append(f"  {{ label: '{label}', value: {peak:.2f} }}, ")
    lines.append("];")
    lines.append("")
    lines.append("/** WMO/CMA 2026-12 峰值报道（不是 ONI 观测，是月指数预测） */")
    lines.append("export const PRESS_PEAK = { low: 3.3, high: 3.5, month: '2026-12' };")
    lines.append("")

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with io.open(OUT_PATH, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    print(f"wrote {os.path.relpath(OUT_PATH)}  ({len(observed)} observed points, latest {latest_label})")
    print(json.dumps([(i, s, v) for i, s, _y, _m, v in observed], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
