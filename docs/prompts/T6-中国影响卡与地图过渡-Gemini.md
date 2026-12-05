# T6 / T6b Prompt（交给 Gemini 或其他 agent 编码）

> 使用方式：把「Prompt A」整段复制给负责组件的 agent；把「Prompt B」给负责场景的 agent（也可以不委派，由 Lead 直接做）。
> 公共规则：**只有挑战成功后才进入"中国影响"界面，失败卡不跳转、无分支**；两个模块都只做独立文件 + 预览页，主流程接入由 Lead（我）在 T10 完成。

---

## Prompt A：T6 中国影响卡组件

```
你在这个仓库里工作：C:\Users\10115\Desktop\南理工黑客松大赛
技术栈：Vite + TypeScript（strict），零第三方依赖，最终要打成单文件离线 HTML。

先读（只读，不要修改）：
1. src/data/content.ts —— 看 ImpactCard 接口与 CONTENT.impacts（4 条中国影响卡：时间窗/区域/现象/机制/来源）
2. src/components/DiscoveryCard.ts 与 src/components/DiscoveryCard.css —— 现有"发现卡"组件，参考交互与视觉风格
3. src/style.css —— 全局颜色变量（--bg/--panel/--warm/--cool/--gold）与字体
4. docs/02-厄尔尼诺方案设计.md 的 §3.5（中国影响专章）与 §14.3（视觉规范）

任务：实现"中国影响卡"面板（T6），2×2 网格展示 4 张卡，可聚焦单张。

只允许新建这些文件（不许改其他任何文件）：
- src/components/ChinaImpactCard.ts
- src/components/ChinaImpactCard.css
- preview/china-impact.html
- preview/china-impact-preview.ts

必须严格导出以下接口（主流程由 Lead 集成，签名不要改）：
import type { ImpactCard } from "../data/content.ts";
export interface ChinaImpactOptions {
  cards: ImpactCard[];
  onClose?: () => void;                     // 关闭面板时触发一次
  onRegionFocus?: (region: string) => void; // 点击某张卡时触发，参数为 card.region 原文
}
export interface ChinaImpactHandle {
  show(): void;
  hide(): void;
  focus(cardId: string): void;              // 外部聚焦某张卡（如 china-2）
}
export function mountChinaImpact(root: HTMLElement, opts: ChinaImpactOptions): ChinaImpactHandle;

行为要求：
- show() 挂载并显示；hide() 隐藏并只触发一次 onClose；重复 hide 不再触发。
- 2×2 网格（宽度 < 900px 时单列滚动），每张卡从上到下：时间窗（小字）、区域（加粗）、现象、机制、来源（小字）。
- 每张卡固定角标：「典型影响，非预报；今年请以中央气象台为准」。
- 点卡片：高亮该卡并调用 onRegionFocus(card.region)；再点取消高亮。
- 键盘：Esc 关闭；Tab 可遍历卡片；聚焦卡上回车触发 onRegionFocus。
- 文字不溢出：现象 ≤24 字、机制 ≤30 字（数据已保证），CSS 用 2 行 line-clamp 兜底，完整文字放 title 属性。
- 零外部字体/图片/CDN；不联网；正文 ≥15px、来源 ≥11px；尊重 prefers-reduced-motion（去掉滑入动画）。

预览页 preview/china-impact.html + preview/china-impact-preview.ts：
- 直接从 ../src/components/ChinaImpactCard.ts 与 ../src/data/content.ts import（参考 preview/discovery-card.html 的写法）；
- 顶部按钮：显示面板 / 隐藏面板 / 聚焦 china-2；下方显示 "onRegionFocus: <region>" 回调日志；
- 支持 URL #card=china-2 自动显示并聚焦。

自测与验收（必须全部满足）：
1. npm run build 0 错误（tsc strict 通过，注意 noUnusedLocals/Parameters）；
2. npx vite --host 127.0.0.1 --port 5178 打开 /preview/china-impact.html，验证：4 张卡显示、聚焦切换、Esc/按钮关闭、回调日志正确；
3. 不新增依赖、不联网；
4. 完成后本地 git commit 一次（只提交你新建的 4 个文件），不要 push，不要 amend 别人的提交。

交付回复：改了哪些文件、npm run build 结果、预览页已验证的交互、与接口不一致之处（如果有）。
```

---

## Prompt B：T6b 中国视角场景（可选委派；不做也行，Lead 2h 内可完成）

```
你在这个仓库里工作：C:\Users\10115\Desktop\南理工黑客松大赛
技术栈：Vite + TypeScript（strict），Canvas 2D，零第三方依赖，单文件离线构建。

先读（只读，不要修改）：
1. src/scene/pacific.ts —— 现有太平洋场景：等距圆柱投影、静态层缓存到离屏 canvas、每帧只画动态层
2. src/scene/coastline.ts —— 数据格式：number[][] 的经纬度环（Natural Earth 50m 简化海岸线）
3. src/main.ts 中 fitCanvas / chart 的 resize 用法（只参考，不许改 main.ts）

任务：实现"中国视角"独立场景模块：能在同一个 canvas 上从太平洋全景平滑推近到中国区域（经度 73–135°E、纬度 18–54°N），并支持按区域高亮，供主流程"中国影响"一幕使用。

只允许新建这些文件（不许改其他任何文件）：
- src/scene/china-view.ts
- preview/china-view.html
- preview/china-view-preview.ts

必须严格导出以下接口（Lead 集成用，签名不要改）：
export interface ChinaViewHandle {
  resize(width: number, height: number, dpr: number): void;
  draw(progress: number): void;            // 0 = 太平洋全景，1 = 中国视角；调用方负责缓动
  highlightRegion(region: string): void;   // 传 4 个中文区域名之一
  clearHighlight(): void;
}
export function createChinaView(canvas: HTMLCanvasElement, opts?: { quality?: "high" | "low" }): ChinaViewHandle;

实现要点：
- 复用 src/scene/coastline.ts 的同一份数据；投影沿用现有等距圆柱（x 按经度、y 按纬度线性），视口经度/纬度按 progress 线性插值：经度 [100,290]→[73,135]，纬度 [-48,48]→[18,54]（经度统一 0–360 东经正方向，注意 100–290 与 73–135 都在 0–360 内，无需跨 180°）。
- 背景：海洋深色渐变 + 10° 经纬网；陆地填充 + 海岸线描边（配色参考 pacific.ts；中国视角时非中国陆块降饱和/压暗）。
- 中国陆块轮廓：从 coastline 数据中找出中国区域主要陆块，用其环描边即可；国界精确数据后续由 Lead 补充，你不必下载任何数据。
- highlightRegion 支持 4 个区域（对应 src/data/content.ts 里 impacts 的 region）：
  「中国中东部」「中国南方」「中国大部」「中国东部」；
  用近似经纬度 bbox 半透明金色填充 + 区域名小字标签（各 bbox 自定，合理即可，写进注释）。
- 性能：静态底图缓存到离屏 canvas；progress 变化时按需重建（或分层缓存），保证 60fps 内；quality="low" 时少画细节。
- 零外部依赖、零网络请求；不修改 src/main.ts / src/scene/pacific.ts / index.html / src/data/content.ts / package.json。

预览页 preview/china-view.html + preview/china-view-preview.ts：
- 滑块 0–100% 调 progress；两个按钮「推近 / 拉远」用 1s 动画把 progress 从 0→1 / 1→0；
- 4 个按钮切换 highlightRegion（「中国中东部」「中国南方」「中国大部」「中国东部」）；
- 页面上写清楚一段"如何接进主流程"的示例代码（3–5 行即可）。

自测与验收：
1. npm run build 0 错误；
2. npx vite --host 127.0.0.1 --port 5179 打开 /preview/china-view.html：滑块拖动流畅、推近/拉远动画自然、4 个高亮都正确、无控制台报错；
3. 截图一张：progress=100% + 高亮「中国南方」保存为 docs/assets/t6b-china-view.png；
4. 完成后本地 git commit 一次（只提交新增 3 个文件 + 截图），不要 push，不要 amend 别人的提交。

交付回复：新增文件、build 结果、预览页验证情况、高亮 bbox 的选择理由、集成示例。
```

---

## 集成契约（Lead 负责，Agent 不用管）

- **成功门槛**：只有挑战判定为成功（S/A/B 且达标）后，T10 才切换到「中国影响」一幕；失败卡不跳转、无分支、回到重试。
- **T6 卡片**：`mountChinaImpact(cardLayer, { cards: CONTENT.impacts, onClose, onRegionFocus })`。
  - `onRegionFocus(region)` 由 Lead 转发给 T6b 的 `highlightRegion(region)`；卡片关闭/取消聚焦时 `clearHighlight()`。
- **T6b 场景**：`createChinaView(mainCanvas)`，主循环里用 0.9s easeInOutCubic 把 progress 从 0 推到 1；进入时暂停太平洋场景的动态层。
- **地图上不新增联网资源**：所有底图数据来自仓库内 `src/scene/coastline.ts`。

---

## 决策补充（2026-12-05，S/A/B 影响口径）

主流程只有挑战成功（S/A）才进入中国影响。中国影响卡固定为 2026 官方 4 卡，**不按等级区分**：

1. `mountChinaImpact` 不要加 grade / level 参数；S 与 A 显示同样 4 张卡。
2. 卡片组底部固定一行小字角标：「典型影响，非预报；今年请以中央气象台为准。」（不要在每张卡里堆预报语气）
3. 若已在实现"按等级不同卡片"，请改为固定 4 卡；等级措辞由 Lead 在结果卡/证书里处理，不在 T6 组件里。
4. `onRegionFocus(region)` 与高亮区域的对应关系不变（china-1 中国中东部、china-2 中国南方、china-3 中国大部、china-4 中国东部）。
