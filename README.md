# 太平洋的跷跷板 · El Niño Demonstrator

> 南理工「从 0 到 1：48 小时 AI 黑客松」作品（开发中）
> 亲手拨动一个"跷跷板"，看懂 2026 年最强厄尔尼诺是怎么被正反馈推出来的。

## 作品是什么

- **演示（约 2 分钟）/ 挑战两条入口**：演示自动播到 2026-12 峰值；挑战由你在五个节点做决策。两条路成功后都会弹窗，一键进入「中国影响」舞台。
- **四个"发现"**：信风是开关 → 暖水东流 → Bjerknes 正反馈 → 延迟负反馈摆回 → 遥相关影响全球；每个配一张可复述的发现卡。
- **「复刻 2026」挑战**：在 2025-10 → 2026-12 的时间轴上下四步决策（攒暖水、两次西风暴发、调节信风），复刻 +3.3°C 的最强厄尔尼诺；失败会解释你违反了哪条机制。
- **真实数据面板 + 中国影响专章**：真实观测 vs 模型模拟分色对比；中国影响卡按时间窗 + 区域 + 现象 + 机制呈现。
- **单文件离线可玩**：`dist/index.html` 零外部请求，双击即开，评委现场不用联网。

## 怎么打开（评委/观众版）

1. **最快**：双击仓库根目录的 `打开作品.bat`（自动构建 `dist/index.html` 并用默认浏览器打开）。
2. **离线文件**：直接双击 `dist/index.html`（单文件、零外部请求，不需要 Node/网络）。
3. **开发预览**：`npm install` 后 `npm run dev`，浏览器打开 <http://127.0.0.1:5173>。

直达链接（dev 或部署后同规则）：`/#demo`（自动演示）、`/#challenge`（挑战）、`/#sandbox`（沙盒）、`/#ending`（结尾屏）、`/#m=14&paused`（定格峰值）。

演示建议：16:9 窗口、1280×720 以上、F11 全屏；键盘 `空格/→/1–5/O/D` 可控制。独立预览页：`/preview/opening-screen.html`、`/preview/ending-screen.html`、`/preview/china-stage.html`、`/preview/discovery-card.html`、`/preview/certificate.html`。

## 当前状态

- [x] 选题脑暴与候选对比（[docs/01-选题脑暴与方案对比.md](docs/01-选题脑暴与方案对比.md)）
- [x] 方案设计 v0.1：分镜、挑战、模型、数据、分工、失败设计、视觉规范（[docs/02-厄尔尼诺方案设计.md](docs/02-厄尔尼诺方案设计.md)）
- [x] 任务板与接口约定 v0.1（待两人确认，[docs/03-任务板与接口约定.md](docs/03-任务板与接口约定.md)）
- [x] T0 技术验证：M1–M6 测试通过、场景截图（[docs/04-T0技术验证记录.md](docs/04-T0技术验证记录.md)）；模型 v1.1 修正暖水库存符号并重标定（T8 交叉验证发现，见 docs/04 §十四）
- [x] T1 项目骨架：Vite + TS + Canvas 2D；`npm run dev` 可跑，`npm run build` 出单文件
- [x] T8 完成：真实海岸线底图 + 海流粒子 / 阵风动画 / 暖舌羽化；新增沙盒操作台（信风滑块、西风暴发、暖水库存、推进一月）与 4 条发现卡触发；高画质 60fps，弱机自动降 30fps（见 [docs/04 §十二](docs/04-T0技术验证记录.md)，截图 [docs/assets/t8-sandbox.jpg](docs/assets/t8-sandbox.jpg)）
- [x] T7 真实数据对比：NOAA CPC ONI 接入，模拟三线（单月 / 3 个月平均 / 观测）同图 + 历史最高参考线；M1–M6 测试全过（[docs/04 §十](docs/04-T0技术验证记录.md)，截图 [docs/assets/t7-oni.png](docs/assets/t7-oni.png)）
- [x] M2 组件脚手架：`preview/discovery-card.html` 独立预览页 + CSS 骨架；T4 的 Gemini prompt 在 [docs/prompts/T4-发现卡片组件-Gemini.md](docs/prompts/T4-发现卡片组件-Gemini.md)
- [x] T2 内容数据 v1（尹）：发现 4 / 失败 5 / 影响 4 / 事件 8；字段、字数、来源、日期通过 `npm run test:content`（[docs/04 §十三](docs/04-T0技术验证记录.md)）
- [x] T4 发现卡片组件（李）：右侧滑入 / 4 格进度 / Enter/按钮/点空白关闭；已集成并交叉验证
- [x] T5 证书导出（李）：1200×800 PNG、真实海岸线地球；已提交并交叉验证（docs/04 §十四）
- [x] T6 中国影响卡面板（2×2 网格 / 单张聚焦 / Esc 关闭）——已合并测试（docs/04 §十七）
- [x] T6b 中国视角场景（推近 100% / 4 区域高亮 / 10m 海岸线·国界·城市；省界图层已按产品决定移除）——已合并测试（docs/04 §十七/§二十三，截图 [docs/assets/t6b-china-view-cross.png](docs/assets/t6b-china-view-cross.png)）
- [x] T6c 中国影响舞台（地图 + 卡片联动）——已合并测试（docs/04 §十八）
- [x] T9 挑战状态机：5 步决策、S/A/F1–F5 全部可达、失败回到最近决策点；成功（S/A 无失败）弹**阻塞式**恭喜窗（挑战模式：看看中国影响 / 退出并领取证书；演示模式：仅看看中国影响），一键查看中国影响舞台（[docs/04 §二十](docs/04-T0技术验证记录.md)，截图 [docs/assets/t9-challenge.jpg](docs/assets/t9-challenge.jpg)）
- [x] T10 四幕主线：第一幕跷跷板 → 第二幕复刻挑战 → 成功（S，或 A 无失败）后进入真实档案 → T6c 中国影响舞台 → 发现卡/证书收尾；失败无分支（[docs/04 §二十一](docs/04-T0技术验证记录.md)，截图 [docs/assets/t10-story.jpg](docs/assets/t10-story.jpg)）。**2026-12-05 晚起顶部「主线」入口移除，保留 `#story` 内部预览；正常体验走成功弹窗直达中国影响（docs/04 §二十二）**
- [x] T11 集成联调：端到端冒烟 42 项全绿（`npm run verify:t11`），覆盖开场→演示→恭喜窗→中国影响→结尾、挑战 F1/重试/S/退出领证书、重载态挑战、证书下载（[docs/04 §二十六](docs/04-T0技术验证记录.md)）
- [x] 在线演示部署：GitHub Pages 已发布（`docs/index.html`，330.42 kB 单文件）：https://liqianchuan32-maker.github.io/El-Ni-o-Demonstrator/
- [x] T14 制作过程文档：[docs/06-制作过程文档.md](docs/06-制作过程文档.md)（完整过程 / 成员介绍与分工 / 44 条 GitHub 上传记录 / 测试与踩坑）
- [ ] T15 2 分钟演示视频 / T16 答辩

## 目录（规划）

```
docs/      设计文档（选题、方案、制作过程）
src/       源码：Vite + TypeScript + Canvas 2D
assets/    图片与素材（Gemini 生成图需存档 prompt）
```

## 本地验证

```bash
npm run build          # 类型检查 + 单文件构建
npm run test:model     # 模型/数据测试（M1–M6，Node 直接跑）
npm run test:content   # T2 内容数据校验（数量/字数/来源/日期）
npm run test:challenge # T9 挑战状态机（S/A/F1–F5）
npm run verify:render  # T7 真浏览器渲染冒烟测试（需要本机 Edge）
npm run verify:t8      # T8 沙盒与自适应画质回归（需要本机 Edge）
npm run verify:t9      # T9 挑战 UI 回归（需要本机 Edge）
npm run verify:t10     # T10 四幕主线与成功门槛回归（需要本机 Edge）
npm run verify:t11     # T11 端到端集成冒烟（42 项，需要本机 Edge）
npm run verify:a11y    # 键盘可达性/焦点回归（22 项，需要本机 Edge）
```

## 科学与数据边界

- 地图边界为示意用途，非标准地图；海岸线为 Natural Earth 10m（公有领域），国界轮廓为 DataV.GeoAtlas 国家边界（教学演示用；省界图层已移除）。如需标准地图请以自然资源部标准地图服务（bzdt.ch.mnr.gov.cn）为准。

- 时间轴主数据：NOAA CPC ONI（3 个月滑动平均）；中国影响：国家气候中心 / 人民日报 2026-12-02 报道；2026 背景：WMO 2026 年 11 月更新。
- 模型是**概念模型**（recharge oscillator），不是预报——作品里会明确标注。
- 中国影响口径：固定 2026 官方 4 卡，S/A 共用，差异只在结果卡措辞；失败卡附"普通厄尔尼诺"一句；沙盒按峰值显示强度档（教学近似）。

## 提交物（比赛要求）

1. 制作过程文档（完整过程 + 成员介绍 + 分工）
2. 演示视频 ≤ 2 分钟（展示运行，标注自动/手动/模拟与加速倍数）
3. 本地可运行代码或在线演示链接

## 团队

- 李（M2：发现卡片 / 证书组件 + 中国影响卡）
- 尹（M1：数据 / 文案模块）
- AI 协作：DeepSeek（设计 / 集成 / 测试）+ Gemini（素材 / 交叉验证）+MiniMax（交叉验证）
