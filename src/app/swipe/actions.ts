"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/user-utils";
import { recordDailyActivity } from "@/lib/streak-actions";
import { swipeQuestions } from "@/lib/swipe/questions";
import { applySwipeAnswer, type SwipeStat } from "@/lib/swipe/selection";
import { isTopicTag } from "@/lib/topic-tags";

// ○×の1回の回答を記録し、更新後の記録を返す
export async function recordSwipeAnswer(
  questionId: string,
  answer: boolean,
): Promise<SwipeStat> {
  // Server Action はクライアントから何でも受け取れるので、形を確かめてから使う
  if (typeof answer !== "boolean") throw new Error("回答の形式が正しくありません");
  const question = swipeQuestions.find((q) => q.id === questionId);
  if (!question) throw new Error("問題が見つかりません");
  const userId = await getCurrentUserId();
  const key = { userId_questionId: { userId, questionId } };

  // 読んでから書くので、同じ問題をほぼ同時に2回答えると片方の更新が消え得る。
  // 一人で使うサイトで、出題は直近の問題を避けるため、ここは割り切る
  const existing = await prisma.swipeStat.findUnique({ where: key });
  const next = applySwipeAnswer(existing ?? undefined, answer === question.answer);
  await prisma.swipeStat.upsert({
    where: key,
    update: { ...next, lastAnsweredAt: new Date() },
    create: { userId, questionId, ...next },
  });
  // 学習統計・連続学習日数にも数える。回答は保存済みなので、失敗しても回答は失敗扱いにしない
  try {
    await recordDailyActivity();
  } catch (error) {
    console.error("Failed to record daily activity:", error);
  }
  return next;
}

// 論点の重点を付け外しする
export async function toggleFocusTopic(tag: string) {
  if (!isTopicTag(tag)) throw new Error("論点タグが正しくありません");
  const userId = await getCurrentUserId();
  // 連打や別タブと重なっても一意制約違反・not found にならないよう、消せなければ足す
  const { count } = await prisma.focusTopic.deleteMany({ where: { userId, tag } });
  if (count === 0) {
    await prisma.focusTopic.createMany({ data: [{ userId, tag }], skipDuplicates: true });
  }
  revalidatePath("/swipe");
}

// 実力診断の苦手論点などをまとめて重点にする（すでに重点のものはそのまま）
export async function addFocusTopics(tags: string[]) {
  const valid = [...new Set(tags.filter(isTopicTag))];
  if (!valid.length) return;
  const userId = await getCurrentUserId();
  await prisma.focusTopic.createMany({
    data: valid.map((tag) => ({ userId, tag })),
    skipDuplicates: true,
  });
  revalidatePath("/swipe");
}

// 回答記録と重点をすべて消す
export async function resetSwipe() {
  const userId = await getCurrentUserId();
  await prisma.$transaction([
    prisma.swipeStat.deleteMany({ where: { userId } }),
    prisma.focusTopic.deleteMany({ where: { userId } }),
  ]);
  revalidatePath("/swipe");
}
