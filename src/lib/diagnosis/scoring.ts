// 実力診断模試の採点。正答率に加えて、自信の度合いで重みづけた「定着度」と、
// 自信ありで間違えた「思い込み」の数を出す。
// iOS アプリ（mobile/）もこのファイルをそのまま使うので、npm パッケージやサイト専用のファイルは import しない。
import type { DiagnosisQuestion } from "@/lib/diagnosis/questions";
import {
  tagSubjects,
  type SubjectCode,
} from "@/lib/topic-tags";

// Prisma の DiagnosisConfidence と同じ値
export type DiagnosisConfidence = "SURE" | "VAGUE" | "GUESS" | "NONE";

export const confidenceLabels: Record<DiagnosisConfidence, string> = {
  SURE: "自信あり",
  VAGUE: "うろ覚え",
  GUESS: "勘",
  NONE: "わからない",
};

// 正解したときの定着度の重み（不正解は 0）
const MASTERY_WEIGHT: Record<DiagnosisConfidence, number> = {
  SURE: 1,
  VAGUE: 0.7,
  GUESS: 0.4,
  NONE: 0,
};

export type DiagnosisAnswer = {
  questionId: string;
  /** options の添字。null は「わからない」 */
  choice: number | null;
  confidence: DiagnosisConfidence;
  seconds: number;
};

export type DiagnosisAnswerMap = Record<string, DiagnosisAnswer>;

export const CHOICE_KANA = ["ア", "イ", "ウ", "エ"] as const;

// 問題IDから決まる固定の乱数（元の模試ページと同じ並びになるようにしてある）
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 10000) / 10000;
  };
}

// 選択肢の表示順（options の添字の並び）。問題ごとに固定で、正答の位置が偏らない
export function choiceOrder(questionId: string): number[] {
  const order = [0, 1, 2, 3];
  const random = seededRandom(`${questionId}#2495`);
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export type DiagnosisScore = {
  /** 解答した問題数 */
  n: number;
  correct: number;
  /** 正答率（%）。未解答なら null */
  accuracy: number | null;
  /** 定着度（0〜100）。未解答なら null */
  mastery: number | null;
  /** 自信ありで不正解の数 */
  misconceptions: number;
  seconds: number;
};

export function isCorrect(
  question: DiagnosisQuestion,
  answer: DiagnosisAnswer | undefined,
): boolean {
  return !!answer && answer.choice === question.answer;
}

export function scoreQuestions(
  questions: readonly DiagnosisQuestion[],
  answers: DiagnosisAnswerMap,
): DiagnosisScore {
  let n = 0;
  let correct = 0;
  let mastery = 0;
  let misconceptions = 0;
  let seconds = 0;
  for (const q of questions) {
    const a = answers[q.id];
    if (!a) continue;
    n++;
    seconds += a.seconds;
    if (isCorrect(q, a)) {
      correct++;
      mastery += MASTERY_WEIGHT[a.confidence];
    } else if (a.confidence === "SURE") {
      misconceptions++;
    }
  }
  return {
    n,
    correct,
    accuracy: n ? Math.round((correct / n) * 100) : null,
    mastery: n ? Math.round((mastery / n) * 100) : null,
    misconceptions,
    seconds,
  };
}

export type SubjectScore = DiagnosisScore & {
  code: SubjectCode;
  name: string;
  short: string;
  /** 科目の問題数 */
  of: number;
};

export type AreaScore = DiagnosisScore & {
  tag: string;
  name: string;
  subject: SubjectCode;
  subjectShort: string;
  of: number;
};

export type DiagnosisResult = {
  total: DiagnosisScore;
  subjects: SubjectScore[];
  areas: AreaScore[];
  /** 解答した論点を、定着度の低い順（同点なら思い込みの多い順、正答率の低い順） */
  weakAreas: AreaScore[];
};

export function computeDiagnosisResult(
  questions: readonly DiagnosisQuestion[],
  answers: DiagnosisAnswerMap,
): DiagnosisResult {
  const subjects = tagSubjects.map((s) => {
    const qs = questions.filter((q) => q.subject === s.code);
    return {
      code: s.code,
      name: s.name,
      short: s.short,
      of: qs.length,
      ...scoreQuestions(qs, answers),
    };
  });
  const areas = tagSubjects.flatMap((s) =>
    s.areas.map((a) => {
      const qs = questions.filter((q) => q.tag === a.tag);
      return {
        tag: a.tag,
        name: a.name,
        subject: s.code,
        subjectShort: s.short,
        of: qs.length,
        ...scoreQuestions(qs, answers),
      };
    }),
  );
  const weakAreas = areas
    .filter((a) => a.n > 0)
    .sort(
      (x, y) =>
        (x.mastery ?? 0) - (y.mastery ?? 0) ||
        y.misconceptions - x.misconceptions ||
        (x.accuracy ?? 0) - (y.accuracy ?? 0),
    );
  return {
    total: scoreQuestions(questions, answers),
    subjects,
    areas,
    weakAreas,
  };
}

// 結果画面の見出し。いちばん強い科目と、対策の最優先の科目
export function resultHeadline(result: DiagnosisResult): string {
  const answered = result.subjects.filter((s) => s.n > 0);
  if (answered.length < 2) return "採点結果";
  const best = [...answered].sort((a, b) => (b.mastery ?? 0) - (a.mastery ?? 0))[0];
  const worst = [...answered].sort((a, b) => (a.mastery ?? 0) - (b.mastery ?? 0))[0];
  if (best.code === worst.code) return "採点結果";
  return `いちばん強いのは${best.name}、対策の最優先は${worst.name}`;
}

const confidenceJson: Record<DiagnosisConfidence, string> = {
  SURE: "sure",
  VAGUE: "vague",
  GUESS: "guess",
  NONE: "none",
};

// 学習計画づくりに渡す結果データ（元の模試ページと同じ shindanshi-diag-result/v1）
export function buildResultJson(
  questions: readonly DiagnosisQuestion[],
  answers: DiagnosisAnswerMap,
  result: DiagnosisResult,
  times: { takenAt: Date; startedAt: Date | null },
) {
  const strip = ({ code, name, ...score }: SubjectScore) => ({ code, name, ...pick(score) });
  return {
    schema: "shindanshi-diag-result/v1",
    tag_scheme: "科目コード.論点（例 FIN.fin-inv）。小論点は 科目.論点.トピック",
    taken_at: times.takenAt.toISOString(),
    started_at: times.startedAt ? times.startedAt.toISOString() : null,
    scoring: {
      mastery: "正解時 自信あり100・うろ覚え70・勘40、不正解0 の平均",
      misconception: "自信ありで不正解の問題数",
    },
    total: pick(result.total),
    subjects: result.subjects.map(strip),
    weak_areas_ranked: result.weakAreas.map((a) => ({
      tag: a.tag,
      name: a.name,
      mastery: a.mastery,
      accuracy: a.accuracy,
      correct: a.correct,
      n: a.n,
      misconceptions: a.misconceptions,
    })),
    questions: questions.map((q) => {
      const a = answers[q.id];
      return {
        id: q.id,
        tag: q.tag,
        topic: q.topic,
        answered: !!a,
        correct: a ? isCorrect(q, a) : null,
        confidence: a ? confidenceJson[a.confidence] : null,
        seconds: a ? a.seconds : null,
      };
    }),
  };
}

function pick(score: DiagnosisScore) {
  return {
    n: score.n,
    correct: score.correct,
    accuracy: score.accuracy,
    mastery: score.mastery,
    misconceptions: score.misconceptions,
    seconds: score.seconds,
  };
}

export type DiagnosisAnswerInput = {
  questionId: string;
  choice: number | null;
  confidence: string;
  seconds: number;
};

// 保存前の検証。問題IDが存在し、選択肢と自信度の組み合わせが正しいものだけ通す
export function parseDiagnosisAnswer(
  input: DiagnosisAnswerInput,
  questions: readonly DiagnosisQuestion[],
): DiagnosisAnswer | null {
  if (!questions.some((q) => q.id === input.questionId)) return null;
  const confidence = (Object.keys(confidenceLabels) as DiagnosisConfidence[]).find(
    (c) => c === input.confidence,
  );
  if (!confidence) return null;
  if (input.choice === null) {
    if (confidence !== "NONE") return null;
  } else {
    if (!Number.isInteger(input.choice) || input.choice < 0 || input.choice > 3) return null;
    if (confidence === "NONE") return null;
  }
  const seconds = Number.isFinite(input.seconds)
    ? Math.min(Math.max(Math.round(input.seconds), 0), 3600)
    : 0;
  return { questionId: input.questionId, choice: input.choice, confidence, seconds };
}
