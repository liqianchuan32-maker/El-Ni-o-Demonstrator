// ============================================================
// 内容数据 T2 v1（尹负责；字段与 docs/03 §4 一致）
// 规则：字数超限、来源缺失会被 tsc/评审标出来；文案不写"预测"语气。
// 标注要求（老师 PDF / docs/02 §13.3）：主界面与四幕需标注三类内容——自动演化 / 手动操作 / 教学模拟。
// ============================================================

export type DiscoveryId = "wind" | "feedback" | "delay" | "teleconnection";
export type FailureId = "F1" | "F2" | "F3" | "F4" | "F5";

export interface DiscoveryCard {
  id: DiscoveryId;
  title: string; // ≤16 字
  body: string; // ≤40 字
  takeaway: string; // ≤30 字：一句话带走
}

export interface FailureCard {
  id: FailureId;
  title: string; // ≤12 字
  body: string; // ≤40 字
  /** 失败卡底部一句话：这类事件对中国的大致影响（典型影响，非预报）。 */
  chinaHint?: string;
}

export interface ImpactCard {
  id: string;
  window: string; // 如 "2026年12月"
  region: string; // 如 "中国中东部"
  phenomenon: string; // 现象，≤24 字
  mechanism: string; // 机制，≤30 字
  source: string; // 必填：来源
}

export interface EventCard {
  id: string;
  date: string; // "2026-10"
  title: string;
  body: string;
  source?: string;
}

export interface ContentPack {
  discoveries: DiscoveryCard[];
  failures: FailureCard[];
  impacts: ImpactCard[];
  events: EventCard[];
}

/** 强度分档 → 我国典型影响的一句话（只用于沙盒/结果卡提示；典型影响，非预报）。 */
export interface IntensityNote {
  id: "weak" | "moderate" | "strong" | "super";
  label: string;
  range: string;
  note: string;
}

export const INTENSITY_DISCLAIMER = "典型影响，非预报；今年请以中央气象台为准。";

export const INTENSITY_NOTES: IntensityNote[] = [
  { id: "weak", label: "弱事件", range: "峰值 0.5–1.0°C", note: "我国冬季偏暖为主、雨雪偏少，影响相对温和。" },
  { id: "moderate", label: "中等事件", range: "峰值 1.0–1.5°C", note: "冬季偏暖、南方降水偏多，次年夏季长江流域雨水略多。" },
  { id: "strong", label: "强事件", range: "峰值 1.5–2.0°C", note: "冬季冷暖波动加大、南方低温雨雪风险上升，次年夏季长江流域洪涝风险偏高。" },
  { id: "super", label: "超强事件", range: "峰值 ≥2.0°C", note: "冬季冷暖起伏大、南方降水明显偏多，次年夏季长江流域洪涝风险高，台风偏少但偏强。" },
];

/** 按模拟峰值返回强度档；峰值 < 0.5 视为尚未形成事件，返回 null。 */
export function intensityFor(peak: number): IntensityNote | null {
  if (!Number.isFinite(peak) || peak < 0.5) return null;
  if (peak >= 2.0) return INTENSITY_NOTES[3];
  if (peak >= 1.5) return INTENSITY_NOTES[2];
  if (peak >= 1.0) return INTENSITY_NOTES[1];
  return INTENSITY_NOTES[0];
}

export const CONTENT: ContentPack = {
  discoveries: [
    {
      id: "wind",
      title: "风一松，暖水就往东跑",
      body: "西边堆着的暖水，信风一松就往东边流；风越弱，跑得越远。",
      takeaway: "厄尔尼诺，说白了就是暖水搬家。",
    },
    {
      id: "feedback",
      title: "越暖，信风越弱",
      body: "东边海水一暖，信风就松；风一松，暖水又往东堆，海温更高，它自己越推越猛。",
      takeaway: "这种自己加速的过程，叫正反馈。",
    },
    {
      id: "delay",
      title: "暖用完了，会自己摆回来",
      body: "暖水不是无穷的，放完以后海温就往下走，有时还会冷过头。",
      takeaway: "热到头会转冷，这是负反馈，只是会晚一点。",
    },
    {
      id: "teleconnection",
      title: "太平洋一热，全球天气跟着变",
      body: "海温一变，大气环流跟着变，各地的风雨就会跟着变。",
      takeaway: "这种隔空影响，叫遥相关。",
    },
  ],
  failures: [
    { id: "F1", title: "风没松开", body: "信风绷着没松劲，暖水推不过去，正反馈点不着。", chinaHint: "即使是普通厄尔尼诺，也会让我国冬季偏暖、南方雨水偏多。" },
    { id: "F2", title: "库存不够", body: "西边暖水没攒够，西风暴发也推不出强厄尔尼诺。", chinaHint: "这类偏弱事件的影响也偏温和：冬季偏暖、南方降水略多。" },
    { id: "F3", title: "爆发太晚", body: "西风来得太晚，暖水来不及在 12 月前堆到东边。", chinaHint: "相位偏晚，我国春夏的雨带位置会跟着改变。" },
    { id: "F4", title: "用力过猛", body: "西风太猛，海温冲过头、峰值提前，反而对不上记录。", chinaHint: "强度过猛时，冷暖起伏更大，极端天气风险也更高。" },
    { id: "F5", title: "没点火", body: "整场一次西风都没刮起来，跷跷板没被拨动。", chinaHint: "没有像样的事件，我国冬季多以偏暖、少雨雪为主。" },
  ],
  // 中国影响卡：按国家气候中心 / 人民日报 2026-12-02 报道对齐（4 条，与 docs/03 T3 一致）。
  // T6 渲染时每张卡固定角标：「典型影响，非预报；今年请以中央气象台为准」。
  impacts: [
    {
      id: "china-1",
      window: "2026年12月",
      region: "中国中东部",
      phenomenon: "寒潮过程偏多，冷暖起伏大",
      mechanism: "厄尔尼诺冬季，东亚冬季风偏弱但寒潮偏多",
      source: "国家气候中心 / 人民日报 2026-12-02",
    },
    {
      id: "china-2",
      window: "2026年12月—2027年1月",
      region: "中国南方",
      phenomenon: "降水明显偏多，警惕低温雨雪冰冻",
      mechanism: "暖湿气流北上，与南下冷空气交汇",
      source: "国家气候中心 / 人民日报 2026-12-02",
    },
    {
      id: "china-3",
      window: "2027年2月",
      region: "中国大部",
      phenomenon: "后冬偏暖，气温逐步回升",
      mechanism: "厄尔尼诺成熟期，东亚冬季风持续偏弱",
      source: "国家气候中心 / 人民日报 2026-12-02",
    },
    {
      id: "china-4",
      window: "2027年春夏季",
      region: "中国东部",
      phenomenon: "涝重于旱，长江流域洪涝风险高",
      mechanism: "厄尔尼诺衰亡年，副热带高压偏强、雨带偏南",
      source: "国家气候中心 / 人民日报 2026-12-02",
    },
  ],
  // 事件卡按官方时间线：5 月破 0.5、6 月首次西风暴发、9 月正式形成、10 月 1950 年以来最强、12 月峰值期。
  // 按比赛要求，事件卡暂不标来源。
  events: [
    { id: "e1", date: "2025-10", title: "窗口打开", body: "赤道中东太平洋进入弱拉尼娜尾声，暖水开始在西边堆积。", source: "NOAA CPC ONI（2025 SON −0.57）" },
    { id: "e2", date: "2025-12", title: "暖水充电", body: "赤道西太平洋暖水库存明显回升，为强厄尔尼诺提供燃料。" },
    { id: "e3", date: "2026-03", title: "信风松动", body: "弱信风状态出现，暖水开始向东流动。" },
    { id: "e4", date: "2026-05", title: "第一次西风暴发", body: "西风暴发把暖水向东推，海温异常首次超过 +0.5°C。" },
    { id: "e5", date: "2026-07", title: "继续加热", body: "正反馈启动，海温加速上升，暖水库存开始消耗。" },
    { id: "e6", date: "2026-10", title: "峰值前夜", body: "3 个月 ONI +2.73°C，超过 2015–16 的 +2.59°C。", source: "NOAA CPC ONI（2026 SON +2.73）" },
    { id: "e7", date: "2026-12", title: "见顶", body: "1950 年以来最强厄尔尼诺事件达到峰值，随后开始减弱。", source: "WMO 2026-11 更新 / CMA 2026-12" },
    { id: "e8", date: "2027-01", title: "降温开始", body: "暖水库存见底，海温开始回落，事件进入衰减阶段。" },
  ],
};
