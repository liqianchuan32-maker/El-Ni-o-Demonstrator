# T4 发现卡片组件 · 给 Gemini 的编码 Prompt

> 用法：把下面 ```text 代码块的内容整段复制给 Gemini（让它在本工作区里直接改文件）。
> 工作区路径：`C:\Users\10115\Desktop\南理工黑客松大赛`
> 预览页现状：`docs/assets/t4-preview.png`（骨架版本），`npm run dev` 后打开 `/preview/discovery-card.html`，加 `#card=0` 可直接显示第一张。

```text
你是这个项目里的前端组件开发者，负责 T4「发现卡片组件」。

工作区：C:\Users\10115\Desktop\南理工黑客松大赛（Vite + TypeScript + Canvas 2D，无框架）

【先读，不要跳过】
1. src/components/DiscoveryCard.ts      ← 你要改的主文件（现在是能跑的最小骨架）
2. src/components/DiscoveryCard.css     ← 你要改/补充的样式文件
3. docs/02-厄尔尼诺方案设计.md 的 §14.3  ← 视觉规范（色板、字号、卡片规格）
4. docs/03-任务板与接口约定.md 的 §5     ← M2 接口契约
5. preview/discovery-card.html + preview/discovery-card-preview.ts ← 独立预览页（框架代码，不要改它的逻辑）
6. src/style.css 顶部 :root             ← 现有设计 token

【任务目标】
把这个"最小骨架"做成正式可用的发现卡片组件：地球仪右侧滑入，展示 4 张发现（风是开关 / 正反馈 / 延迟负反馈 / 遥相关）中的一张，带 4 格进度，玩家收下后计入"你的发现"。

【接口契约（必须保持，不得改签名）】
export function mountDiscoveryCard(root: HTMLElement, opts: {
  card: DiscoveryCard;        // 类型来自 src/data/content.ts，不要改那个文件
  onDismiss: () => void;      // 关闭时调用
  onCollected?: () => void;   // 首次展示（收进"我的发现"）时调用
}): { show(): void; hide(): void };

要求：
- show() 从右侧滑入；hide() 收起；重复 show() 不重复触发 onCollected（同一张卡只记一次）。
- 关闭方式：点击"收下"按钮、按 Enter、点卡片外空白处（三选三实现）。
- 关闭后调用 onDismiss；onCollected 在第一次 show 时调用，且只调一次。
- 组件自己管理 DOM 与事件，不修改 main.ts、不修改其他模块、不引入新依赖、不引外部 CDN/字体/图片。
- 中文优先；所有文案来自 card.title / card.body / card.takeaway，不要在组件里写死发现内容。

【视觉要求（照 docs/02 §14.3）】
- 卡片宽 320px，右侧距边 26px，垂直居中；滑入动画约 220–320ms，ease-out 手感。
- 深色玻璃质感面板（背景 #0e1730 系、1px 暖橙描边或细光边、柔和投影、圆角 12–16px）。
- 头部「发现」标签（暖橙色 #ff7a45）+ 4 格进度条（已收下的格亮起）。
- 正文 13px / 行高 1.7；"一句话带走"用金色 #ffd166，加前缀；按钮触屏高度 ≥44px。
- 关键数字/英文用等宽字体（--mono）。
- 不要出现花哨的外部图片；最多用 CSS 渐变/伪元素做质感。
- 小屏（<720px）时卡片宽度自适应（max-width: calc(100vw - 40px)），不溢出、不遮挡关键信息。

【实现提示】
- 可以先在 .ts 里用模板字符串生成 DOM，样式写进 DiscoveryCard.css；两者可以一起重写，但对外行为要满足上面契约。
- 预算 100–150 行 TS + 100–150 行 CSS；别过度设计。
- 如果需要进度显示，用 4 个 <i> 或等价结构，挂 .dc-dots / .on（已在 CSS 里有基础样式，可改）。

【完成前必须自测】
1) 运行 `npm run dev`，打开 http://127.0.0.1:5173/preview/discovery-card.html
   - 4 个按钮能分别弹出对应卡片；卡片从右滑入；Enter / 点按钮能关闭；进度显示 0/4 → 4/4。
   - 长文本不溢出（body 40 字、title 16 字上限），窗口缩到 700px 宽仍正常。
2) 运行 `npm run build`，必须通过（tsc --noEmit + vite build）。
3) 检查浏览器控制台无报错。
4) 断网刷新预览页仍正常（零外部请求）。

【边界（重要）】
- 只允许改：src/components/DiscoveryCard.ts、src/components/DiscoveryCard.css。
- 不要改：src/main.ts、src/data/content.ts、src/scene/**、src/core/**、src/ui/**、preview/**、package.json、docs/**。
- 不要 git add/commit/push；改完把文件留在工作区即可，由我负责合并。
- 如果发现接口或预览脚手架有问题，不要自己扩大改动范围，先在最终汇报里说明。

【完成后这样汇报】
- 改了哪两个文件、多少行；
- show/hide/onDismiss/onCollected 的实现与触发时机；
- 自测结果：预览页 4 张卡是否正常、Enter 能否关、4/4 进度、build 是否通过、控制台是否干净；
- 截一张预览页的图（可选，存到 docs/assets/t4-preview.png 也可以，但不要覆盖其他截图）；
- 还有哪些已知限制。
```

## 交接备注（给李）

- 你只需要把上面整段丢给 Gemini；它会在工作区里读文件、改 `src/components/DiscoveryCard.ts` 和 `src/components/DiscoveryCard.css`。
- 改完后在本地跑一遍 `npm run dev`（打开预览页）和 `npm run build`，再告诉我（或直接说"改完了"），我来做集成和冒烟测试。
- 如果 Gemini 想改 `preview/` 或 `main.ts`，让它停下——那些属于核心文件。
