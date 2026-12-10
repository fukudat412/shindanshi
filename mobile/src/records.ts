// 端末に残す解答記録（shindanshi-app-records/v1）。React Native に依存しない純粋な関数だけを置き、
// サイト側の vitest（tests/mobile/records.test.ts）で確かめる。
// 採点・出題の規則はサイトの src/lib をそのまま使う。
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import {
  parseDiagnosisAnswer,
  type DiagnosisAnswer,
  type DiagnosisAnswerMap,
} from "@/lib/diagnosis/scoring";
import { speechRates } from "@/lib/speech";
import { swipeQuestions } from "@/lib/swipe/questions";
import {
  applySwipeAnswer,
  swipeModeLabels,
  type SwipeFilter,
  type SwipeStat,
  type SwipeStatMap,
} from "@/lib/swipe/selection";
import { isTopicTag, subjectCodes, type SubjectCode } from "@/lib/topic-tags";

export const RECORDS_SCHEMA = "shindanshi-app-records/v1";

export type SwipePrefs = SwipeFilter & {
  /** 出題と答え合わせを自動で読み上げる */
  auto: boolean;
  /** 読み上げ速度（speechRates の value） */
  rate: number;
};

export type AppRecords = {
  schema: typeof RECORDS_SCHEMA;
  diagnosis: {
    answers: DiagnosisAnswerMap;
    /** 最初に解き始めた時刻（ISO 8601）。結果 JSON の started_at に使う */
    startedAt: string | null;
  };
  swipe: {
    stats: SwipeStatMap;
    /** 重点にした論点タグ */
    focus: string[];
    prefs: SwipePrefs;
  };
};

export const DEFAULT_SWIPE_PREFS: SwipePrefs = {
  subject: "all",
  mode: "weak",
  auto: false,
  rate: 1.1,
};

export function emptyRecords(): AppRecords {
  return {
    schema: RECORDS_SCHEMA,
    diagnosis: { answers: {}, startedAt: null },
    swipe: { stats: {}, focus: [], prefs: { ...DEFAULT_SWIPE_PREFS } },
  };
}

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function parseSwipeStat(raw: unknown): SwipeStat | null {
  if (!isObject(raw)) return null;
  const { attempts, correct, streak, lastCorrect } = raw;
  if (!isCount(attempts) || !isCount(correct) || !isCount(streak)) return null;
  if (correct > attempts || streak > correct) return null;
  if (lastCorrect !== null && typeof lastCorrect !== "boolean") return null;
  return { attempts, correct, streak, lastCorrect };
}

export function parseSwipePrefs(raw: unknown): SwipePrefs {
  const saved = isObject(raw) ? raw : {};
  return {
    subject:
      saved.subject === "all" || subjectCodes.includes(saved.subject as SubjectCode)
        ? (saved.subject as SubjectCode | "all")
        : DEFAULT_SWIPE_PREFS.subject,
    mode:
      typeof saved.mode === "string" && saved.mode in swipeModeLabels
        ? (saved.mode as SwipePrefs["mode"])
        : DEFAULT_SWIPE_PREFS.mode,
    auto: saved.auto === true,
    rate: speechRates.some((r) => r.value === saved.rate)
      ? (saved.rate as number)
      : DEFAULT_SWIPE_PREFS.rate,
  };
}

// 保存されていた JSON を読み戻す。形の崩れた項目と、問題データから消えた問題の記録は捨てる
export function parseRecords(raw: unknown): AppRecords {
  const records = emptyRecords();
  if (!isObject(raw) || raw.schema !== RECORDS_SCHEMA) return records;

  const diagnosis = isObject(raw.diagnosis) ? raw.diagnosis : {};
  if (isObject(diagnosis.answers)) {
    for (const value of Object.values(diagnosis.answers)) {
      if (!isObject(value)) continue;
      const answer = parseDiagnosisAnswer(
        {
          questionId: String(value.questionId),
          choice: value.choice === null ? null : (value.choice as number),
          confidence: String(value.confidence),
          seconds: Number(value.seconds),
        },
        diagnosisQuestions,
      );
      if (answer) records.diagnosis.answers[answer.questionId] = answer;
    }
  }
  if (typeof diagnosis.startedAt === "string" && !Number.isNaN(Date.parse(diagnosis.startedAt))) {
    records.diagnosis.startedAt = diagnosis.startedAt;
  }

  const swipe = isObject(raw.swipe) ? raw.swipe : {};
  if (isObject(swipe.stats)) {
    for (const [id, value] of Object.entries(swipe.stats)) {
      if (!swipeQuestions.some((q) => q.id === id)) continue;
      const stat = parseSwipeStat(value);
      if (stat) records.swipe.stats[id] = stat;
    }
  }
  if (Array.isArray(swipe.focus)) {
    records.swipe.focus = [
      ...new Set(swipe.focus.filter((t): t is string => typeof t === "string" && isTopicTag(t))),
    ];
  }
  records.swipe.prefs = parseSwipePrefs(swipe.prefs);
  return records;
}

// 端末に保存してあった文字列から記録を作る。何も保存されていなければ空の記録。
// JSON として読めないときや知らない schema（新しい版のアプリが書いたものなど）は例外にする。
// 空の記録で始めると次の保存で端末の記録を消してしまうので、呼ぶ側は読み込みを止める
export function recordsFromStoredText(text: string | null): AppRecords {
  if (text === null || text === "") return emptyRecords();
  const raw: unknown = JSON.parse(text);
  if (!isObject(raw) || raw.schema !== RECORDS_SCHEMA) {
    throw new Error("保存されている記録の形が、このアプリの知らないものです");
  }
  return parseRecords(raw);
}

// 模試を解き始めた時刻を残す（すでにあればそのまま）
export function startDiagnosis(records: AppRecords, now: Date): AppRecords {
  if (records.diagnosis.startedAt) return records;
  return { ...records, diagnosis: { ...records.diagnosis, startedAt: now.toISOString() } };
}

// 模試の1問ぶんの解答を残す（同じ問題は上書き）。形が正しくなければ何もしない
export function saveDiagnosisAnswer(records: AppRecords, answer: DiagnosisAnswer): AppRecords {
  const parsed = parseDiagnosisAnswer(answer, diagnosisQuestions);
  if (!parsed) return records;
  return {
    ...records,
    diagnosis: {
      ...records.diagnosis,
      answers: { ...records.diagnosis.answers, [parsed.questionId]: parsed },
    },
  };
}

export function resetDiagnosis(records: AppRecords): AppRecords {
  return { ...records, diagnosis: { answers: {}, startedAt: null } };
}

// ○×の1回の回答を残す。value は ○ なら true
export function recordSwipeAnswer(
  records: AppRecords,
  questionId: string,
  value: boolean,
): AppRecords {
  const question = swipeQuestions.find((q) => q.id === questionId);
  if (!question) return records;
  const stats = records.swipe.stats;
  return {
    ...records,
    swipe: {
      ...records.swipe,
      stats: {
        ...stats,
        [questionId]: applySwipeAnswer(stats[questionId], value === question.answer),
      },
    },
  };
}

export function toggleFocusTopic(records: AppRecords, tag: string): AppRecords {
  if (!isTopicTag(tag)) return records;
  const focus = records.swipe.focus;
  return {
    ...records,
    swipe: {
      ...records.swipe,
      focus: focus.includes(tag) ? focus.filter((t) => t !== tag) : [...focus, tag],
    },
  };
}

// 模試の苦手論点などをまとめて重点にする（すでに重点のものはそのまま）
export function addFocusTopics(records: AppRecords, tags: readonly string[]): AppRecords {
  const added = tags.filter((t) => isTopicTag(t) && !records.swipe.focus.includes(t));
  if (!added.length) return records;
  return {
    ...records,
    swipe: { ...records.swipe, focus: [...new Set([...records.swipe.focus, ...added])] },
  };
}

// ○×の回答記録と重点を消す（出題範囲と読み上げの設定は残す）
export function resetSwipe(records: AppRecords): AppRecords {
  return { ...records, swipe: { ...records.swipe, stats: {}, focus: [] } };
}

export function setSwipePrefs(records: AppRecords, patch: Partial<SwipePrefs>): AppRecords {
  return {
    ...records,
    swipe: { ...records.swipe, prefs: parseSwipePrefs({ ...records.swipe.prefs, ...patch }) },
  };
}
