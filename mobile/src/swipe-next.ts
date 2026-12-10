// スワイプ○×の次の1問。直近の問題と全問順番の並びは呼び出し側が持つ
import { swipeQuestions, type SwipeQuestion } from "@/lib/swipe/questions";
import {
  inPool,
  pickSequential,
  pickWeighted,
  type SequentialState,
  type SwipeFilter,
  type SwipeStatMap,
} from "@/lib/swipe/selection";

export type SwipeCursor = { recent: string[]; sequential: SequentialState };

export const emptyCursor: SwipeCursor = { recent: [], sequential: { order: [], index: 0 } };

export function nextSwipe(
  filter: SwipeFilter,
  stats: SwipeStatMap,
  focus: readonly string[],
  cursor: SwipeCursor,
  random: () => number = Math.random,
): { question: SwipeQuestion | null; cursor: SwipeCursor } {
  const pool = swipeQuestions.filter((q) => inPool(q, filter, stats));
  let question: SwipeQuestion | null;
  let sequential = cursor.sequential;
  if (filter.mode === "all") {
    ({ question, state: sequential } = pickSequential(pool, cursor.sequential, random));
  } else {
    question = pickWeighted(pool, swipeQuestions, stats, focus, cursor.recent, random);
  }
  const recent = question ? [...cursor.recent, question.id].slice(-20) : cursor.recent;
  return { question, cursor: { recent, sequential } };
}
