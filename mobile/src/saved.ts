// 端末に保存した記録を読み戻すときの検証。壊れた値や古い形は捨てて、読める分だけ使う
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import { parseDiagnosisAnswer, type DiagnosisAnswerMap } from "@/lib/diagnosis/scoring";
import { swipeQuestions } from "@/lib/swipe/questions";
import {
  swipeModeLabels,
  type SwipeFilter,
  type SwipeStat,
  type SwipeStatMap,
} from "@/lib/swipe/selection";
import { isTopicTag, subjectCodes, type SubjectCode } from "@/lib/topic-tags";

const swipeIds = new Set(swipeQuestions.map((q) => q.id));

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function readSwipeStats(raw: unknown): SwipeStatMap {
  if (!isRecord(raw)) return {};
  const out: SwipeStatMap = {};
  for (const [id, s] of Object.entries(raw)) {
    if (!swipeIds.has(id) || !isRecord(s)) continue;
    const { attempts, correct, streak, lastCorrect } = s;
    if (!isCount(attempts) || !isCount(correct) || !isCount(streak) || correct > attempts) continue;
    if (lastCorrect !== null && typeof lastCorrect !== "boolean") continue;
    out[id] = { attempts, correct, streak, lastCorrect } satisfies SwipeStat;
  }
  return out;
}

export function readFocusTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((t): t is string => typeof t === "string" && isTopicTag(t)))];
}

export function readSwipeFilter(raw: unknown): SwipeFilter {
  const saved = isRecord(raw) ? raw : {};
  const subject = subjectCodes.includes(saved.subject as SubjectCode)
    ? (saved.subject as SubjectCode)
    : "all";
  const mode =
    typeof saved.mode === "string" && Object.hasOwn(swipeModeLabels, saved.mode)
      ? (saved.mode as SwipeFilter["mode"])
      : "weak";
  return { subject, mode };
}

export function readDiagnosisAnswers(raw: unknown): DiagnosisAnswerMap {
  if (!isRecord(raw)) return {};
  const out: DiagnosisAnswerMap = {};
  for (const a of Object.values(raw)) {
    if (!isRecord(a)) continue;
    const parsed = parseDiagnosisAnswer(
      {
        questionId: String(a.questionId),
        choice: typeof a.choice === "number" ? a.choice : null,
        confidence: String(a.confidence),
        seconds: Number(a.seconds),
      },
      diagnosisQuestions,
    );
    if (parsed) out[parsed.questionId] = parsed;
  }
  return out;
}

export function readStartedAt(raw: unknown): string | null {
  return typeof raw === "string" && !Number.isNaN(Date.parse(raw)) ? raw : null;
}
