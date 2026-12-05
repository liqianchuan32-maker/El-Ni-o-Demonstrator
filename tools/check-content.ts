// T2 内容数据校验：数量、ID 顺序、字数、来源、日期格式与预报语气。
// 用法：npm run test:content

import { CONTENT } from "../src/data/content.ts";

const errors: string[] = [];
const charLen = (text: string): number => [...text].length;

function check(name: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) errors.push(name);
}

function checkFields(label: string, fields: Array<[string, string, number]>): void {
  const bad = fields.filter(([, text, max]) => charLen(text) > max || text.trim().length === 0);
  check(
    `${label} 字数`,
    bad.length === 0,
    bad.map(([name, text, max]) => `${name}=${charLen(text)}/${max}`).join(", "),
  );
}

const discoveryOrder = "wind→feedback→delay→teleconnection";
const failureOrder = "F1→F2→F3→F4→F5";

check("发现卡数量 = 4", CONTENT.discoveries.length === 4, `count=${CONTENT.discoveries.length}`);
check(
  "发现卡顺序正确",
  CONTENT.discoveries.map((card) => card.id).join("→") === discoveryOrder,
  CONTENT.discoveries.map((card) => card.id).join("→"),
);
check("失败卡数量 = 5", CONTENT.failures.length === 5, `count=${CONTENT.failures.length}`);
check(
  "失败卡顺序正确",
  CONTENT.failures.map((card) => card.id).join("→") === failureOrder,
  CONTENT.failures.map((card) => card.id).join("→"),
);
check("影响卡数量 = 4", CONTENT.impacts.length === 4, `count=${CONTENT.impacts.length}`);
check("事件卡数量 = 8", CONTENT.events.length === 8, `count=${CONTENT.events.length}`);

for (const card of CONTENT.discoveries) {
  checkFields(`发现卡 ${card.id}`, [
    ["title", card.title, 16],
    ["body", card.body, 40],
    ["takeaway", card.takeaway, 30],
  ]);
}

for (const card of CONTENT.failures) {
  checkFields(`失败卡 ${card.id}`, [
    ["title", card.title, 12],
    ["body", card.body, 40],
  ]);
}

for (const card of CONTENT.impacts) {
  checkFields(`影响卡 ${card.id}`, [
    ["phenomenon", card.phenomenon, 24],
    ["mechanism", card.mechanism, 30],
  ]);
  check(
    `影响卡 ${card.id} 来源`,
    card.source.trim().length > 0 && card.window.trim().length > 0 && card.region.trim().length > 0,
    card.source,
  );
}

check(
  "发现/失败/影响/事件 ID 唯一",
  new Set(CONTENT.discoveries.map((card) => card.id)).size === 4 &&
    new Set(CONTENT.failures.map((card) => card.id)).size === 5 &&
    new Set(CONTENT.impacts.map((card) => card.id)).size === 4 &&
    new Set(CONTENT.events.map((card) => card.id)).size === 8,
);

const dateOk = CONTENT.events.every((event) => /^\d{4}-\d{2}$/.test(event.date));
const dateSorted = CONTENT.events.every((event, index) => index === 0 || CONTENT.events[index - 1].date <= event.date);
check("事件日期格式 YYYY-MM", dateOk);
check("事件按时间升序", dateSorted);
for (const event of CONTENT.events) {
  checkFields(`事件卡 ${event.id}`, [["body", event.body, 40]]);
  if (event.source !== undefined) {
    check(`事件卡 ${event.id} 来源非空`, event.source.trim().length > 0, event.source);
  }
}

const allText = [
  ...CONTENT.discoveries.flatMap((card) => [card.title, card.body, card.takeaway]),
  ...CONTENT.failures.flatMap((card) => [card.title, card.body]),
  ...CONTENT.impacts.flatMap((card) => [card.window, card.region, card.phenomenon, card.mechanism, card.source]),
  ...CONTENT.events.flatMap((card) => [card.title, card.body, card.source ?? ""]),
].join(" ");
const forecastWords = ["预计", "预报", "将会", "即将"];
const hits = forecastWords.filter((word) => allText.includes(word));
check("内容无预报语气", hits.length === 0, hits.join(", "));

if (errors.length > 0) {
  console.error(`\n${errors.length} 项未通过`);
  process.exitCode = 1;
} else {
  console.log("\n全部通过：T2 内容数据 v1 ✓");
}
