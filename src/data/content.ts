// ============================================================
// 内容数据 T2 v1（尹负责；字段与 docs/03 §4 一致）
// 规则：字数超限、来源缺失会被 tsc/评审标出来；文案不写"预测"语气。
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

export const CONTENT: ContentPack = {
  discoveries: [
    {
      id: "wind",
      title: "信风是开关",
      body: "信风一弱，暖水就向东流；信风一强，暖水又被推回西边。",
      takeaway: "太平洋的跷跷板，靠风来拨。",
    },
    {
      id: "feedback",
      title: "自己加速的正反馈",
      body: "海温升高让信风更弱，信风更弱又让海温更高。",
      takeaway: "它推自己，所以越来越强。",
    },
    {
      id: "delay",
      title: "摆回来的延迟负反馈",
      body: "暖水被用完后，海温迟早回落，甚至摆到冷的一侧。",
      takeaway: "每一次变暖，都欠下一次变冷。",
    },
    {
      id: "teleconnection",
      title: "影响会传遍全球",
      body: "海温一变，大气环流跟着变，风雨就落到别的地区。",
      takeaway: "你在太平洋拨一下，影响落在中国。",
    },
  ],
  failures: [
    { id: "F1", title: "风没松开", body: "信风没松到临界点，暖水推不过去，正反馈启动不了。" },
    { id: "F2", title: "库存不够", body: "之前暖水攒得太少，西风暴发推不出强厄尔尼诺。" },
    { id: "F3", title: "爆发太晚", body: "西风暴发太晚，暖水来不及在 12 月前见顶。" },
    { id: "F4", title: "用力过猛", body: "西风太猛，峰值提前且超调，反而对不上记录。" },
    { id: "F5", title: "没点火", body: "一次西风暴发都没有，跷跷板没被拨动。" },
  ],
  impacts: [
    {
      id: "china-1",
      window: "2026年12月",
      region: "中国中东部",
      phenomenon: "冷空气偏强，阶段性低温雨雪",
      mechanism: "厄尔尼诺冬季，东亚冬季风偏弱但冷空气过程强",
      source: "CMA / 央广网 2026-12-03",
    },
    {
      id: "china-2",
      window: "2026年12月—2027年1月",
      region: "中国北方与南方",
      phenomenon: "气温偏低，冷暖起伏大",
      mechanism: "高纬度冷空气南下与暖湿气流交汇",
      source: "CMA / 央广网 2026-12-03",
    },
    {
      id: "china-3",
      window: "2027年2月",
      region: "中国大部",
      phenomenon: "全国偏暖、降水偏多",
      mechanism: "厄尔尼诺成熟后，副热带高压偏强偏南",
      source: "CMA / 央广网 2026-12-03",
    },
    {
      id: "china-4",
      window: "2027年春夏季",
      region: "中国东部",
      phenomenon: "降水异常、台风偏少但偏强",
      mechanism: "厄尔尼诺衰亡年，西太平洋副高与台风路径改变",
      source: "CMA / 央广网 2026-12-03",
    },
  ],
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
