// T9 挑战状态机验收：S / A / F1–F5 全部可达，且重试回到最近决策点。

import {
  CHALLENGE_ORDER,
  chooseChallenge,
  createChallengeSession,
  retryChallenge,
  simulateChallenge,
  stageNumber,
  type ChallengeChoiceValue,
  type ChallengeSession,
  type ChallengeStage,
} from "../src/core/challengeRun.ts";
import { indexAt } from "../src/core/model.ts";

let failed = 0;
function check(name: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed += 1;
}

type Path = Record<ChallengeStage, ChallengeChoiceValue>;

function play(path: Path): ChallengeSession {
  let session = createChallengeSession();
  for (const stage of CHALLENGE_ORDER) {
    session = chooseChallenge(session, path[stage]);
    if (session.stage === "result") return session;
  }
  return session;
}

function verifyPath(
  name: string,
  path: Path,
  expectedGrade: "S" | "A" | "B",
  expectedFail: "F1" | "F2" | "F3" | "F4" | "F5" | null,
  assertion?: (months: ReturnType<typeof simulateChallenge>["months"], wwbCount: number) => boolean,
): ChallengeSession {
  const session = play(path);
  const months = session.months ?? [];
  const wwbCount =
    (session.choices.wwb1 === "fire" ? 1 : 0) +
    (session.choices.wwb2 === "onTime" || session.choices.wwb2 === "late" ? 1 : 0);
  const detail = `grade=${session.result?.grade} fail=${session.result?.fail ?? "null"} may=${indexAt(months, "2026-05").toFixed(2)} oct=${indexAt(months, "2026-10").toFixed(2)} dec=${indexAt(months, "2026-12").toFixed(2)}`;
  check(`${name} 到达结果页`, session.stage === "result", session.stage);
  check(`${name} 档位`, session.result?.grade === expectedGrade, detail);
  check(`${name} 失败类型`, (session.result?.fail ?? null) === expectedFail, detail);
  if (assertion) check(`${name} 机制断言`, assertion(months, wwbCount), detail);
  return session;
}

const s = verifyPath(
  "S 路线",
  { precharge: "strong", release: "open", wwb1: "fire", wwb2: "onTime", tune: "maintain" },
  "S",
  null,
  (months) => {
    const oct = indexAt(months, "2026-10");
    const dec = indexAt(months, "2026-12");
    return oct >= 3.19 && oct <= 3.49 && dec >= 3.2 && dec <= 3.5;
  },
);

verifyPath(
  "A 路线",
  { precharge: "strong", release: "open", wwb1: "fire", wwb2: "onTime", tune: "slightly" },
  "A",
  null,
);

verifyPath(
  "F1 路线",
  { precharge: "strong", release: "hold", wwb1: "fire", wwb2: "onTime", tune: "maintain" },
  "B",
  "F1",
  (months) => indexAt(months, "2026-05") < 0.5,
);

verifyPath(
  "F2 路线",
  { precharge: "weak", release: "hold", wwb1: "fire", wwb2: "skip", tune: "tighten" },
  "B",
  "F2",
  (months, wwbCount) => indexAt(months, "2026-10") < 1.5 && wwbCount < 2,
);

verifyPath(
  "F3 路线",
  { precharge: "strong", release: "open", wwb1: "fire", wwb2: "late", tune: "tighten" },
  "A",
  "F3",
  (months) => indexAt(months, "2026-12") < 2.8,
);

const f4 = verifyPath(
  "F4 路线",
  { precharge: "strong", release: "open", wwb1: "fire", wwb2: "onTime", tune: "weaken" },
  "A",
  "F4",
  (months) => indexAt(months, "2026-10") >= 3.45,
);

verifyPath(
  "F5 路线",
  { precharge: "strong", release: "open", wwb1: "skip", wwb2: "skip", tune: "maintain" },
  "B",
  "F5",
  (_months, wwbCount) => wwbCount === 0,
);

const retryF4 = retryChallenge(f4);
check("F4 重试回到 tune", retryF4.stage === "tune", retryF4.stage);
check(
  "F4 重试保留前四步",
  retryF4.choices.precharge === "strong" &&
    retryF4.choices.release === "open" &&
    retryF4.choices.wwb1 === "fire" &&
    retryF4.choices.wwb2 === "onTime" &&
    retryF4.choices.tune === undefined,
);

const f2 = play({ precharge: "weak", release: "hold", wwb1: "fire", wwb2: "skip", tune: "tighten" });
const retryF2 = retryChallenge(f2);
check("F2 重试回到 precharge", retryF2.stage === "precharge", retryF2.stage);
check("F2 重试清空选择", Object.keys(retryF2.choices).length === 0);

const retryS = retryChallenge(s);
check("S 重试回到 tune", retryS.stage === "tune", retryS.stage);
check("结果页序号为 6", stageNumber("result") === 6);

if (failed > 0) {
  console.error(`\n${failed} 项未通过`);
  process.exitCode = 1;
} else {
  console.log("\n全部通过：T9 挑战状态机 ✓");
}
