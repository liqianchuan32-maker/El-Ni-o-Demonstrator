import { SCENARIO_INIT, simulate, type MonthPoint } from "./model.ts";
import { judgeRun, type FailureId, type JudgeResult } from "./challenge.ts";

export type PrechargeChoice = "strong" | "weak";
export type ReleaseChoice = "open" | "hold";
export type Wwb1Choice = "fire" | "skip";
export type Wwb2Choice = "onTime" | "late" | "skip";
export type TuneChoice = "maintain" | "slightly" | "weaken" | "tighten";
export type ChallengeChoiceValue =
  | PrechargeChoice
  | ReleaseChoice
  | Wwb1Choice
  | Wwb2Choice
  | TuneChoice;

export interface ChallengeChoices {
  precharge?: PrechargeChoice;
  release?: ReleaseChoice;
  wwb1?: Wwb1Choice;
  wwb2?: Wwb2Choice;
  tune?: TuneChoice;
}

export type ChallengeStage = keyof ChallengeChoices;
export type ChallengeStepStage = ChallengeStage | "result";

export interface ChallengeResult extends JudgeResult {
  retryStage: ChallengeStage;
}

export interface ChallengeSession {
  stage: ChallengeStepStage;
  choices: ChallengeChoices;
  months: MonthPoint[] | null;
  result: ChallengeResult | null;
}

export interface ChallengeOption {
  value: ChallengeChoiceValue;
  label: string;
  hint: string;
}

export interface ChallengeStep {
  title: string;
  desc: string;
  options: ChallengeOption[];
}

export const CHALLENGE_ORDER: readonly ChallengeStage[] = [
  "precharge",
  "release",
  "wwb1",
  "wwb2",
  "tune",
];

export const CHALLENGE_STEPS: Record<ChallengeStage, ChallengeStep> = {
  precharge: {
    title: "先给海盆攒暖水",
    desc: "2025-10 到 2026-03：先攒库存，还是边暖边攒？",
    options: [
      { value: "strong", label: "先攒暖水", hint: "强信风、库存高" },
      { value: "weak", label: "边暖边攒", hint: "弱信风、库存少" },
    ],
  },
  release: {
    title: "春末：松开信风",
    desc: "信风不松到临界点，暖水推不过去。",
    options: [
      { value: "open", label: "松开信风", hint: "让暖水向东走" },
      { value: "hold", label: "继续强信风", hint: "保持西边堆积" },
    ],
  },
  wwb1: {
    title: "6 月：第一次西风暴发",
    desc: "西风暴发会把暖水推向东太平洋。",
    options: [
      { value: "fire", label: "点火", hint: "启动 Bjerknes 正反馈" },
      { value: "skip", label: "不点火", hint: "继续等暖水" },
    ],
  },
  wwb2: {
    title: "10 月：第二次西风暴发",
    desc: "第二次点火决定峰值能否落在 12 月。",
    options: [
      { value: "onTime", label: "10 月按时点火", hint: "对准 12 月窗口" },
      { value: "late", label: "推迟到 12 月", hint: "可能错过峰值" },
      { value: "skip", label: "不点火", hint: "只靠第一次爆发" },
    ],
  },
  tune: {
    title: "9-11 月：调信风",
    desc: "维持、稍微收紧，还是继续减弱？",
    options: [
      { value: "maintain", label: "维持弱信风", hint: "让峰值落在 12 月" },
      { value: "slightly", label: "稍微收紧", hint: "压一压峰值" },
      { value: "weaken", label: "继续减弱", hint: "可能过冲" },
      { value: "tighten", label: "提前收紧", hint: "可能把事件压回去" },
    ],
  },
};

export function createChallengeSession(): ChallengeSession {
  return {
    stage: "precharge",
    choices: {},
    months: null,
    result: null,
  };
}

export function buildChallengeWind(choices: ChallengeChoices): number[] {
  const wind = new Array<number>(15).fill(0.29);
  const precharge = choices.precharge === "weak" ? 0.1 : -0.311;
  const tune =
    choices.tune === "slightly"
      ? 0.1
      : choices.tune === "weaken"
        ? 0.45
        : choices.tune === "tighten"
          ? -0.5
          : 0.29;

  for (let i = 0; i < 6; i++) wind[i] = precharge;
  if (choices.release === "hold") {
    for (let i = 6; i < 8; i++) wind[i] = -0.311;
  } else {
    wind[6] = 0.1;
    wind[7] = 0.16;
  }
  wind[8] = choices.wwb1 === "fire" ? 1.2 : 0.29;

  if (choices.wwb2 === "onTime") {
    for (let i = 9; i < 12; i++) wind[i] = tune;
    wind[12] = 1.24;
    wind[13] = 0.29;
    wind[14] = 0.29;
  } else if (choices.wwb2 === "late") {
    for (let i = 9; i < 14; i++) wind[i] = tune;
    wind[14] = 1.24;
  } else {
    for (let i = 9; i < 15; i++) wind[i] = tune;
  }

  return wind;
}

export function simulateChallenge(choices: ChallengeChoices): {
  months: MonthPoint[];
  wind: number[];
  wwbCount: number;
  result: JudgeResult;
} {
  const wind = buildChallengeWind(choices);
  const months = simulate(15, (i) => wind[i] ?? 0.29, SCENARIO_INIT);
  const wwbCount =
    (choices.wwb1 === "fire" ? 1 : 0) +
    (choices.wwb2 === "onTime" || choices.wwb2 === "late" ? 1 : 0);
  return { months, wind, wwbCount, result: judgeRun({ months, wwbCount }) };
}

export function retryStageForFail(fail: FailureId | null): ChallengeStage {
  switch (fail) {
    case "F1":
      return "release";
    case "F2":
      return "precharge";
    case "F3":
      return "wwb2";
    case "F4":
      return "tune";
    case "F5":
      return "wwb1";
    default:
      return "tune";
  }
}

export function chooseChallenge(session: ChallengeSession, value: ChallengeChoiceValue): ChallengeSession {
  if (session.stage === "result") return session;

  const choices: ChallengeChoices = { ...session.choices };
  switch (session.stage) {
    case "precharge":
      choices.precharge = value as PrechargeChoice;
      break;
    case "release":
      choices.release = value as ReleaseChoice;
      break;
    case "wwb1":
      choices.wwb1 = value as Wwb1Choice;
      break;
    case "wwb2":
      choices.wwb2 = value as Wwb2Choice;
      break;
    case "tune":
      choices.tune = value as TuneChoice;
      break;
  }

  const index = CHALLENGE_ORDER.indexOf(session.stage);
  if (index >= CHALLENGE_ORDER.length - 1) {
    const run = simulateChallenge(choices);
    return {
      stage: "result",
      choices,
      months: run.months,
      result: { ...run.result, retryStage: retryStageForFail(run.result.fail) },
    };
  }

  return {
    stage: CHALLENGE_ORDER[index + 1],
    choices,
    months: null,
    result: null,
  };
}

export function retryChallenge(session: ChallengeSession, stage?: ChallengeStage): ChallengeSession {
  const target = stage ?? session.result?.retryStage ?? "precharge";
  const choices: ChallengeChoices = { ...session.choices };
  const start = CHALLENGE_ORDER.indexOf(target);
  for (let i = start; i < CHALLENGE_ORDER.length; i++) {
    delete choices[CHALLENGE_ORDER[i]];
  }
  return { stage: target, choices, months: null, result: null };
}

export function stageNumber(stage: ChallengeStepStage): number {
  if (stage === "result") return CHALLENGE_ORDER.length + 1;
  return CHALLENGE_ORDER.indexOf(stage) + 1;
}
