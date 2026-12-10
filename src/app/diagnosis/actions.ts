"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/user-utils";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import {
  parseDiagnosisAnswer,
  type DiagnosisAnswerInput,
} from "@/lib/diagnosis/scoring";

// 1問ぶんの解答を保存する（同じ問題は上書き）
export async function saveDiagnosisAnswer(input: DiagnosisAnswerInput) {
  const answer = parseDiagnosisAnswer(input, diagnosisQuestions);
  if (!answer) throw new Error("解答の形式が正しくありません");
  const userId = await getCurrentUserId();
  const data = {
    choice: answer.choice,
    confidence: answer.confidence,
    seconds: answer.seconds,
  };
  await prisma.diagnosisAnswer.upsert({
    where: { userId_questionId: { userId, questionId: answer.questionId } },
    update: data,
    create: { userId, questionId: answer.questionId, ...data },
  });
  revalidatePath("/diagnosis");
}

// 解答をすべて消して、最初から受け直せるようにする
export async function resetDiagnosis() {
  const userId = await getCurrentUserId();
  await prisma.diagnosisAnswer.deleteMany({ where: { userId } });
  revalidatePath("/diagnosis");
}
