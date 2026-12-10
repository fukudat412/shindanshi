// スワイプ○×の出題と集計。乱数は引数で渡せる（既定は Math.random）
// iOS アプリ（mobile/）もこのファイルをそのまま使うので、npm パッケージやサイト専用のファイルは import しない。
import type { SwipeQuestion } from "@/lib/swipe/questions";
import { shuffle } from "@/lib/shuffle";
import { tagSubjects, topicTagName, type SubjectCode } from "@/lib/topic-tags";

export type SwipeStat = {
  attempts: number;
  correct: number;
  /** 連続正解数 */
  streak: number;
  lastCorrect: boolean | null;
};

export type SwipeStatMap = Record<string, SwipeStat>;

export type SwipeMode = "weak" | "all" | "miss";

export const swipeModeLabels: Record<SwipeMode, string> = {
  weak: "苦手優先",
  all: "全問順番",
  miss: "間違いだけ",
};

export type SwipeFilter = {
  subject: SubjectCode | "all";
  mode: SwipeMode;
};

export function applySwipeAnswer(prev: SwipeStat | undefined, correct: boolean): SwipeStat {
  const base = prev ?? { attempts: 0, correct: 0, streak: 0, lastCorrect: null };
  return {
    attempts: base.attempts + 1,
    correct: base.correct + (correct ? 1 : 0),
    streak: correct ? base.streak + 1 : 0,
    lastCorrect: correct,
  };
}

export function inPool(q: SwipeQuestion, filter: SwipeFilter, stats: SwipeStatMap): boolean {
  if (filter.subject !== "all" && q.subject !== filter.subject) return false;
  if (filter.mode === "miss") return stats[q.id]?.lastCorrect === false;
  return true;
}

export function tagStat(
  tag: string,
  questions: readonly SwipeQuestion[],
  stats: SwipeStatMap,
): { attempts: number; correct: number } {
  let attempts = 0;
  let correct = 0;
  for (const q of questions) {
    if (q.tag !== tag) continue;
    const s = stats[q.id];
    if (!s) continue;
    attempts += s.attempts;
    correct += s.correct;
  }
  return { attempts, correct };
}

// 苦手優先の重み。未回答は2、回答済みは誤答率（平滑化）で0.3〜4.3。
// 3連続正解で×0.35、論点の正答率が6割未満なら×1.6、重点の論点なら×2.2
export function questionWeight(
  q: SwipeQuestion,
  questions: readonly SwipeQuestion[],
  stats: SwipeStatMap,
  focusTags: readonly string[],
): number {
  const s = stats[q.id];
  let w: number;
  if (!s || !s.attempts) {
    w = 2;
  } else {
    const missRate = (s.attempts - s.correct + 1) / (s.attempts + 2);
    w = 0.3 + 4 * missRate;
    if (s.streak >= 3) w *= 0.35;
  }
  const ts = tagStat(q.tag, questions, stats);
  if (ts.attempts >= 2 && ts.correct / ts.attempts < 0.6) w *= 1.6;
  if (focusTags.includes(q.tag)) w *= 2.2;
  return w;
}

// 苦手優先・間違いだけの出題。直近に出した問題は避ける（候補が少ないときは直前の1問だけ）
export function pickWeighted(
  pool: readonly SwipeQuestion[],
  questions: readonly SwipeQuestion[],
  stats: SwipeStatMap,
  focusTags: readonly string[],
  recentIds: readonly string[],
  random: () => number = Math.random,
): SwipeQuestion | null {
  if (!pool.length) return null;
  const avoid =
    pool.length > 6 ? recentIds.slice(-5) : pool.length > 1 ? recentIds.slice(-1) : [];
  const candidates = pool.filter((q) => !avoid.includes(q.id));
  const weights = candidates.map((q) => questionWeight(q, questions, stats, focusTags));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export type SequentialState = { order: string[]; index: number };

// 全問順番の出題。出題範囲をシャッフルした順に1周し、範囲が変わるか1周したら並べ直す
export function pickSequential(
  pool: readonly SwipeQuestion[],
  state: SequentialState,
  random: () => number = Math.random,
): { question: SwipeQuestion | null; state: SequentialState } {
  if (!pool.length) return { question: null, state: { order: [], index: 0 } };
  const ids = pool.map((q) => q.id);
  let { order, index } = state;
  const stale =
    order.length !== ids.length ||
    order.some((id) => !ids.includes(id)) ||
    index >= order.length;
  if (stale) {
    order = shuffle(ids, random);
    index = 0;
  }
  const id = order[index];
  return {
    question: pool.find((q) => q.id === id) ?? null,
    state: { order, index: index + 1 },
  };
}

export type SubjectAccuracy = {
  code: SubjectCode;
  name: string;
  /** 回答回数 */
  attempts: number;
  /** 正答率（%）。未回答なら null */
  accuracy: number | null;
  /** 1回以上答えた問題数 */
  seen: number;
  total: number;
};

export function subjectAccuracies(
  questions: readonly SwipeQuestion[],
  stats: SwipeStatMap,
): SubjectAccuracy[] {
  return tagSubjects.map((s) => {
    let attempts = 0;
    let correct = 0;
    let seen = 0;
    const qs = questions.filter((q) => q.subject === s.code);
    for (const q of qs) {
      const st = stats[q.id];
      if (!st?.attempts) continue;
      attempts += st.attempts;
      correct += st.correct;
      seen++;
    }
    return {
      code: s.code,
      name: s.name,
      attempts,
      accuracy: attempts ? Math.round((correct / attempts) * 100) : null,
      seen,
      total: qs.length,
    };
  });
}

export type WeakTopic = { tag: string; name: string; attempts: number; accuracy: number };

// 2回以上答えた論点を、正答率の低い順に
export function weakTopics(
  questions: readonly SwipeQuestion[],
  stats: SwipeStatMap,
  limit = 6,
): WeakTopic[] {
  const tags = [...new Set(questions.map((q) => q.tag))];
  return tags
    .map((tag) => ({ tag, ...tagStat(tag, questions, stats) }))
    .filter((t) => t.attempts >= 2)
    .map((t) => ({
      tag: t.tag,
      name: topicTagName(t.tag),
      attempts: t.attempts,
      accuracy: Math.round((t.correct / t.attempts) * 100),
    }))
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, limit);
}

// 「結果をコピー」の本文。チャットに貼って学習計画に使う
export function swipeResultText(
  questions: readonly SwipeQuestion[],
  stats: SwipeStatMap,
  focusTags: readonly string[],
): string {
  const lines = ["診断士スワイプ○× の結果"];
  for (const s of subjectAccuracies(questions, stats)) {
    lines.push(
      `${s.name}: ${s.accuracy === null ? "未回答" : `${s.accuracy}%（${s.attempts}回）`}`,
    );
  }
  lines.push("論点別:");
  for (const tag of [...new Set(questions.map((q) => q.tag))]) {
    const t = tagStat(tag, questions, stats);
    if (!t.attempts) continue;
    lines.push(
      `  ${tag}（${topicTagName(tag)}）: ${Math.round((t.correct / t.attempts) * 100)}%（${t.attempts}回）`,
    );
  }
  if (focusTags.length) lines.push(`重点: ${focusTags.join(", ")}`);
  return lines.join("\n");
}
