import Link from "next/link";
import { ChevronLeft, Gauge } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/user-utils";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import type { DiagnosisAnswerMap } from "@/lib/diagnosis/scoring";
import { DiagnosisClient } from "./diagnosis-client";

export const dynamic = "force-dynamic";

export default async function DiagnosisPage() {
  const userId = await getCurrentUserId();
  const rows = await prisma.diagnosisAnswer.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  const known = new Set(diagnosisQuestions.map((q) => q.id));
  const answers: DiagnosisAnswerMap = {};
  for (const r of rows) {
    if (!known.has(r.questionId)) continue;
    answers[r.questionId] = {
      questionId: r.questionId,
      choice: r.choice,
      confidence: r.confidence,
      seconds: r.seconds,
    };
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          ホームに戻る
        </Link>
        <div className="mt-4 flex items-start gap-4">
          <div className="flex items-center justify-center w-14 h-14 rounded-xl bg-primary/10 text-primary shrink-0">
            <Gauge className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">実力診断模試</h1>
            <p className="text-muted-foreground mt-1">
              7科目56問で、得意と苦手を論点ごとに数値にします
            </p>
          </div>
        </div>
      </div>
      <DiagnosisClient
        initialAnswers={answers}
        initialStartedAt={rows[0]?.createdAt.toISOString() ?? null}
      />
    </div>
  );
}
