# -*- coding: utf-8 -*-
"""
把 docs/06-制作过程文档.md 渲染成带打印样式的 HTML（再交给 Edge/Chrome 打印成 PDF）。

用法：
  python tools/build-process-doc.py          # 生成 docs/06-制作过程文档.html
  # 然后用 Edge/Chrome headless 打印：
  # "msedge.exe" --headless=new --disable-gpu --no-pdf-header-footer \
  #   --print-to-pdf="docs/06-制作过程文档.pdf" "file:///.../docs/06-制作过程文档.html"
"""
from __future__ import annotations

import io
import pathlib
import sys

try:
    import markdown
except ImportError:  # pragma: no cover
    print("需要先安装：python -m pip install markdown", file=sys.stderr)
    raise SystemExit(1)

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "06-制作过程文档.md"
OUT = ROOT / "docs" / "06-制作过程文档.html"

CSS = """
:root { --ink:#1a2233; --muted:#5b6577; --line:#dfe4ee; --accent:#b45309; --bg:#ffffff; }
* { box-sizing: border-box; }
body {
  margin: 0; padding: 0; background: var(--bg); color: var(--ink);
  font-family: "Noto Sans SC", "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif;
  font-size: 10.5pt; line-height: 1.65;
}
.page { max-width: 860px; margin: 0 auto; padding: 10mm 2mm 18mm; }
h1 { font-size: 22pt; line-height: 1.35; margin: 0 0 6mm; padding-bottom: 4mm; border-bottom: 3px solid var(--accent); }
h2 { font-size: 15pt; margin: 10mm 0 3mm; padding-left: 3mm; border-left: 4px solid var(--accent); page-break-after: avoid; }
h3 { font-size: 12pt; margin: 6mm 0 2mm; color: #24304a; page-break-after: avoid; }
p, li { orphans: 3; widows: 3; }
blockquote {
  margin: 3mm 0; padding: 2.5mm 4mm; color: var(--muted);
  background: #f6f8fc; border-left: 3px solid #c7d2e8; font-size: 9.5pt;
}
blockquote p { margin: 1.2mm 0; }
table { width: 100%; border-collapse: collapse; margin: 3mm 0 5mm; font-size: 8.8pt; page-break-inside: auto; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
th, td { border: 1px solid var(--line); padding: 1.6mm 2.2mm; vertical-align: top; text-align: left; }
th { background: #f1f5fb; font-weight: 600; }
tbody tr:nth-child(even) td { background: #fafbfe; }
code { font-family: "Cascadia Mono", Consolas, monospace; font-size: 8.8pt; background: #f2f4f9; padding: 0.3mm 1mm; border-radius: 2px; }
pre { background: #0f172a; color: #e6edf8; padding: 3mm 4mm; border-radius: 3mm; overflow: hidden; page-break-inside: avoid; }
pre code { background: transparent; color: inherit; font-size: 8.6pt; line-height: 1.5; }
a { color: #1d4ed8; text-decoration: none; word-break: break-all; }
ul, ol { margin: 2mm 0 3mm; padding-left: 6mm; }
li { margin: 0.8mm 0; }
hr { border: none; border-top: 1px solid var(--line); margin: 6mm 0; }
strong { color: #111827; }
@page { size: A4; margin: 16mm 14mm 18mm; }
@media print { .page { max-width: none; padding: 0; } h2 { page-break-before: auto; } }
"""


def main() -> None:
    text = io.open(SRC, encoding="utf-8").read()
    body = markdown.markdown(
        text,
        extensions=["tables", "fenced_code", "sane_lists", "nl2br"],
    )
    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>制作过程文档 · 太平洋的跷跷板</title>
<style>{CSS}</style>
</head>
<body>
<div class="page">
{body}
</div>
</body>
</html>
"""
    io.open(OUT, "w", encoding="utf-8", newline="\n").write(html)
    print(f"written: {OUT.relative_to(ROOT)}  ({len(html)} chars)")


if __name__ == "__main__":
    main()
