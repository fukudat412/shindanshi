import Link from "next/link";
import { ChevronLeft, Layers } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUserId } from "@/lib/user-utils";
import { swipeQuestions } from "@/lib/swipe/questions";
import type { SwipeStatMap } from "@/lib/swipe/selection";
import { isTopicTag } from "@/lib/topic-tags";
import { SwipeLoader } from "./swipe-loader";

export const dynamic = "force-dynamic";

export default async function SwipePage() {
  const userId = await getCurrentUserId();
  const [rows, focusRows] = await Promise.all([
    prisma.swipeStat.findMany({ where: { userId } }),
    prisma.focusTopic.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
  ]);
  const known = new Set(swipeQuestions.map((q) => q.id));
  const stats: SwipeStatMap = {};
  for (const r of rows) {
    if (!known.has(r.questionId)) continue;
    stats[r.questionId] = {
      attempts: r.attempts,
      correct: r.correct,
      streak: r.streak,
      lastCorrect: r.lastCorrect,
    };
  }
  const focus = focusRows.map((f) => f.tag).filter(isTopicTag);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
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
            <Layers className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">スワイプ○×</h1>
            <p className="text-muted-foreground mt-1">
              右にスワイプで○、左で×。苦手な論点ほど多く出します
            </p>
          </div>
        </div>
      </div>
      <SwipeLoader initialStats={stats} initialFocus={focus} />
    </div>
  );
}
