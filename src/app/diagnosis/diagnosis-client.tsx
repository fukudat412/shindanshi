"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useSpeech } from "@/components/use-speech";
import { cn } from "@/lib/utils";
import { diagnosisQuestions, type DiagnosisQuestion } from "@/lib/diagnosis/questions";
import {
  CHOICE_KANA,
  buildResultJson,
  choiceOrder,
  computeDiagnosisResult,
  confidenceLabels,
  isCorrect,
  resultHeadline,
  type AreaScore,
  type DiagnosisAnswer,
  type DiagnosisAnswerMap,
  type DiagnosisConfidence,
} from "@/lib/diagnosis/scoring";
import { tagSubjects, topicTagName } from "@/lib/topic-tags";
import { resetDiagnosis, saveDiagnosisAnswer } from "./actions";
import { addFocusTopics } from "../swipe/actions";
import { RadarChart } from "./radar-chart";
import { ChevronLeft, Volume2 } from "lucide-react";

type View = "home" | "quiz" | "result";
type Draft = { choice: number | null | undefined; confidence: DiagnosisConfidence | null };

const PICKABLE: DiagnosisConfidence[] = ["SURE", "VAGUE", "GUESS"];
const isSql = (text: string) => /^SELECT /.test(text);
// 解答時間の計測用（イベントハンドラからだけ呼ぶ）
const nowMs = () => Date.now();

export function DiagnosisClient({
  initialAnswers,
  initialStartedAt,
}: {
  initialAnswers: DiagnosisAnswerMap;
  initialStartedAt: string | null;
}) {
  const [answers, setAnswers] = useState<DiagnosisAnswerMap>(initialAnswers);
  const [startedAt, setStartedAt] = useState<string | null>(initialStartedAt);
  const [view, setView] = useState<View>("home");
  const [sequence, setSequence] = useState<DiagnosisQuestion[]>([]);
  const [pos, setPos] = useState(0);
  const [draft, setDraft] = useState<Draft>({ choice: undefined, confidence: null });
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);

  const answeredCount = Object.keys(answers).length;
  const total = diagnosisQuestions.length;

  const openQuestion = (list: DiagnosisQuestion[], index: number) => {
    const a = answers[list[index].id];
    setDraft(a ? { choice: a.choice, confidence: a.confidence } : { choice: undefined, confidence: null });
    shownAt.current = nowMs();
    setPos(index);
  };

  const start = (list: DiagnosisQuestion[], fromTop = false) => {
    const firstOpen = list.findIndex((q) => !answers[q.id]);
    setSequence(list);
    openQuestion(list, fromTop || firstOpen < 0 ? 0 : firstOpen);
    if (!startedAt) setStartedAt(new Date().toISOString());
    setError(null);
    setView("quiz");
    window.scrollTo(0, 0);
  };

  const canCommit =
    draft.choice === null || (draft.choice !== undefined && draft.confidence !== null);

  const commit = () => {
    if (!canCommit) return;
    const q = sequence[pos];
    const prev = answers[q.id];
    const elapsed = Math.round((nowMs() - shownAt.current) / 1000);
    const answer: DiagnosisAnswer = {
      questionId: q.id,
      choice: draft.choice ?? null,
      confidence: draft.choice === null ? "NONE" : (draft.confidence ?? "GUESS"),
      seconds: Math.min(elapsed + (prev?.seconds ?? 0), 3600),
    };
    setAnswers((cur) => ({ ...cur, [q.id]: answer }));
    saveDiagnosisAnswer(answer).catch(() =>
      setError("解答を保存できませんでした。データベースが動いているか確認してください。"),
    );
    return { ...answers, [q.id]: answer };
  };

  const next = () => {
    const saved = commit();
    if (!saved) return;
    if (pos < sequence.length - 1) {
      openQuestion(sequence, pos + 1);
      window.scrollTo(0, 0);
    } else {
      setView(Object.keys(saved).length === total ? "result" : "home");
      window.scrollTo(0, 0);
    }
  };

  const prev = () => {
    if (canCommit) commit();
    openQuestion(sequence, pos - 1);
  };

  const [resetArmed, setResetArmed] = useState(false);
  const reset = async () => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetArmed(false);
    await resetDiagnosis();
    setAnswers({});
    setStartedAt(null);
  };

  if (view === "quiz" && sequence.length) {
    const q = sequence[pos];
    const subject = tagSubjects.find((s) => s.code === q.subject);
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => setView("home")}>
            <ChevronLeft className="w-4 h-4" />
            科目一覧
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {pos + 1} / {sequence.length}（全体 {answeredCount} / {total} 解答済み）
          </span>
        </div>
        <Card>
          <CardContent className="space-y-5 pt-6">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{subject?.name}</Badge>
              <Badge variant="outline">{topicTagName(q.tag)}</Badge>
            </div>
            <p className="text-lg leading-relaxed whitespace-pre-wrap">{q.question}</p>
            <div className="grid gap-2" role="group" aria-label="選択肢">
              {choiceOrder(q.id).map((optionIndex, k) => (
                <button
                  key={optionIndex}
                  type="button"
                  aria-pressed={draft.choice === optionIndex}
                  onClick={() =>
                    setDraft((d) => ({
                      choice: optionIndex,
                      confidence: d.confidence === "NONE" ? null : d.confidence,
                    }))
                  }
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted",
                    draft.choice === optionIndex && "border-primary bg-primary/10",
                  )}
                >
                  <span className="font-bold text-primary">{CHOICE_KANA[k]}</span>
                  <span className={cn(isSql(q.options[optionIndex]) && "font-mono text-sm")}>
                    {q.options[optionIndex]}
                  </span>
                </button>
              ))}
              <button
                type="button"
                aria-pressed={draft.choice === null}
                onClick={() => setDraft({ choice: null, confidence: "NONE" })}
                className={cn(
                  "flex items-start gap-3 rounded-lg border border-dashed p-3 text-left text-muted-foreground transition-colors hover:bg-muted",
                  draft.choice === null && "border-primary bg-primary/10 text-foreground",
                )}
              >
                <span className="font-bold">？</span>
                <span>わからない</span>
              </button>
            </div>
            {draft.choice !== undefined && draft.choice !== null && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">この答えへの自信は？</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="自信の度合い">
                  {PICKABLE.map((c) => (
                    <Button
                      key={c}
                      type="button"
                      variant={draft.confidence === c ? "default" : "outline"}
                      aria-pressed={draft.confidence === c}
                      onClick={() => setDraft((d) => ({ ...d, confidence: c }))}
                    >
                      {confidenceLabels[c]}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-between gap-2 pt-2">
              <Button variant="outline" onClick={prev} disabled={pos === 0}>
                前の問題
              </Button>
              <Button onClick={next} disabled={!canCommit}>
                {pos === sequence.length - 1 ? "解答を終えて採点へ" : "次へ"}
              </Button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (view === "result") {
    return (
      <DiagnosisResultView
        answers={answers}
        startedAt={startedAt}
        onBack={() => setView("home")}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 pt-6 text-sm leading-relaxed">
          <p>
            1次試験7科目×8問＝{total}問。いまの得意・苦手を論点ごとに数値にするための模試です。目安は45〜60分。科目ごとに分けて解いても、途中でやめても続きから再開できます。
          </p>
          <p>
            <span className="font-bold">解き方</span>
            ：答えを選んだら、自信の度合いを「自信あり／うろ覚え／勘」から選びます。知らない問題は「わからない」を押してください。勘で当たった問題を「得意」と数えないためです。解答中は正解を表示しません。
          </p>
          <p>
            <span className="font-bold">採点</span>
            ：正答率に加えて、自信の度合いで重みづけた「定着度」（自信ありで正解＝100、うろ覚え＝70、勘＝40、不正解＝0）を出します。自信ありで間違えた問題は「思い込み」として数えます。
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tagSubjects.map((s) => {
          const qs = diagnosisQuestions.filter((q) => q.subject === s.code);
          const done = qs.filter((q) => answers[q.id]).length;
          return (
            <button
              key={s.code}
              type="button"
              onClick={() => start(qs)}
              className="rounded-xl border bg-card p-4 text-left space-y-2 transition-colors hover:border-primary"
            >
              <p className="font-bold">{s.name}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {done} / {qs.length} 問
              </p>
              <Progress value={(done / qs.length) * 100} />
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => start(diagnosisQuestions, answeredCount === total)}>
          {answeredCount === 0
            ? "通しで解き始める"
            : answeredCount === total
              ? "最初から見直す"
              : "続きから通しで解く"}
        </Button>
        <Button variant="outline" disabled={answeredCount === 0} onClick={() => setView("result")}>
          採点結果を見る
        </Button>
        {answeredCount > 0 && (
          <Button variant={resetArmed ? "destructive" : "ghost"} onClick={reset}>
            {resetArmed ? "本当に消す（もう一度押す）" : "解答を消して受け直す"}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        中小企業政策の制度・統計は2026年12月時点の情報で作っています。過去問の転載ではなく、すべて自作の問題です。
      </p>
    </div>
  );
}

function DiagnosisResultView({
  answers,
  startedAt,
  onBack,
}: {
  answers: DiagnosisAnswerMap;
  startedAt: string | null;
  onBack: () => void;
}) {
  const result = useMemo(() => computeDiagnosisResult(diagnosisQuestions, answers), [answers]);
  const [message, setMessage] = useState<string | null>(null);
  const [focusMessage, setFocusMessage] = useState<string | null>(null);
  const { supported, speak, stop } = useSpeech(1.05);
  const t = result.total;
  const total = diagnosisQuestions.length;
  const weakToFocus = result.weakAreas.filter((a) => (a.mastery ?? 0) < 50).slice(0, 6);

  const copyJson = async () => {
    const json = JSON.stringify(
      buildResultJson(diagnosisQuestions, answers, result, {
        takenAt: new Date(),
        startedAt: startedAt ? new Date(startedAt) : null,
      }),
      null,
      1,
    );
    try {
      await navigator.clipboard.writeText(json);
      setMessage("コピーしました。チャットに貼れば学習計画に反映できます。");
    } catch {
      setMessage("コピーできませんでした。");
    }
  };

  const focusWeak = async () => {
    try {
      await addFocusTopics(weakToFocus.map((a) => a.tag));
      setFocusMessage(`${weakToFocus.length}件の論点をスワイプ○×の重点にしました。`);
    } catch {
      setFocusMessage("重点にできませんでした。");
    }
  };

  const readAloud = (q: DiagnosisQuestion) => {
    stop();
    speak(`${q.question}　正解は、${q.options[q.answer]}。${q.explanation}`);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ChevronLeft className="w-4 h-4" />
          科目一覧
        </Button>
        <h2 className="text-2xl font-bold">{resultHeadline(result)}</h2>
        <p className="text-sm text-muted-foreground">
          {t.n < total
            ? `${total}問中${t.n}問の解答で採点しています。未解答の科目は結果に含まれません。`
            : `全${total}問を採点しました。解答時間は合計${Math.round(t.seconds / 60)}分です。`}
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-6 pt-6 md:grid-cols-2 md:items-center">
          <div className="grid grid-cols-3 gap-4 md:grid-cols-1">
            <Kpi label="総合 定着度" value={t.mastery ?? "–"} big />
            <Kpi label="正答率" value={t.n ? `${t.accuracy}%（${t.correct}/${t.n}）` : "–"} />
            <Kpi label="思い込み（自信ありで不正解）" value={`${t.misconceptions} 問`} />
          </div>
          <RadarChart subjects={result.subjects} />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h3 className="text-lg font-bold">科目別のパラメータ</h3>
        <div className="space-y-2">
          {result.subjects.map((s) => (
            <div key={s.code} className="grid grid-cols-[9em_1fr_3em_3.5em] items-center gap-3 text-sm">
              <span className="truncate">{s.name}</span>
              <Progress value={s.mastery ?? 0} />
              <span className="text-right tabular-nums">{s.n ? s.mastery : "–"}</span>
              <span className="text-right tabular-nums text-muted-foreground">
                {s.n ? `${s.accuracy}%` : "未"}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-bold">苦手な論点（優先して対策する順）</h3>
        <p className="text-xs text-muted-foreground">定着度の低い順。同点なら思い込みの多い順です。</p>
        <AreaTable areas={result.weakAreas.slice(0, 8)} />
        {weakToFocus.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={focusWeak}>
              定着度50未満の{weakToFocus.length}論点をスワイプ○×の重点にする
            </Button>
            {focusMessage && (
              <span className="text-sm text-muted-foreground">
                {focusMessage}{" "}
                <Link href="/swipe" className="text-primary underline">
                  スワイプ○×へ
                </Link>
              </span>
            )}
          </div>
        )}
        <details>
          <summary className="cursor-pointer text-sm font-medium">全{result.areas.length}論点を見る</summary>
          <div className="mt-2">
            <AreaTable areas={result.weakAreas} />
          </div>
        </details>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-bold">結果データ</h3>
        <p className="text-sm text-muted-foreground">
          学習計画づくりに使う結果データ（JSON）です。コピーしてチャットに貼ってください。
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={copyJson}>
            JSONをコピー
          </Button>
          {message && <span className="text-sm text-muted-foreground">{message}</span>}
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-bold">解説</h3>
        {tagSubjects.map((s) => (
          <div key={s.code} className="space-y-3">
            <h4 className="font-bold">{s.name}</h4>
            {diagnosisQuestions
              .filter((q) => q.subject === s.code)
              .map((q) => (
                <ReviewItem
                  key={q.id}
                  question={q}
                  answer={answers[q.id]}
                  canSpeak={supported}
                  onSpeak={() => readAloud(q)}
                />
              ))}
          </div>
        ))}
      </section>
    </div>
  );
}

function Kpi({ label, value, big }: { label: string; value: string | number; big?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("font-bold tabular-nums", big ? "text-4xl text-primary" : "text-xl")}>{value}</p>
    </div>
  );
}

function AreaTable({ areas }: { areas: AreaScore[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-2 font-medium">論点</th>
            <th className="py-2 font-medium">科目</th>
            <th className="py-2 text-right font-medium">定着度</th>
            <th className="py-2 text-right font-medium">正答</th>
          </tr>
        </thead>
        <tbody>
          {areas.map((a) => (
            <tr key={a.tag} className={cn("border-b", (a.mastery ?? 0) < 50 && "bg-destructive/5")}>
              <td className="py-2">
                {a.name}
                {a.misconceptions > 0 && (
                  <span className="ml-2 text-xs text-destructive">思い込み{a.misconceptions}</span>
                )}
              </td>
              <td className="py-2 text-xs text-muted-foreground">{a.subjectShort}</td>
              <td className="py-2 text-right tabular-nums">{a.mastery}</td>
              <td className="py-2 text-right tabular-nums">
                {a.correct}/{a.n}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReviewItem({
  question: q,
  answer,
  canSpeak,
  onSpeak,
}: {
  question: DiagnosisQuestion;
  answer: DiagnosisAnswer | undefined;
  canSpeak: boolean;
  onSpeak: () => void;
}) {
  const order = choiceOrder(q.id);
  const ok = isCorrect(q, answer);
  const mine = !answer
    ? "未解答"
    : answer.choice === null
      ? "わからない"
      : `${CHOICE_KANA[order.indexOf(answer.choice)]}（${confidenceLabels[answer.confidence]}）`;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-xs font-normal text-muted-foreground">
          <span>
            {q.id}・{topicTagName(q.tag)}
          </span>
          {canSpeak && (
            <Button variant="ghost" size="sm" onClick={onSpeak} aria-label={`${q.id}を読み上げる`}>
              <Volume2 className="w-4 h-4" />
              読み上げ
            </Button>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p className="whitespace-pre-wrap">{q.question}</p>
        <p>
          <Badge variant={ok ? "success" : "destructive"}>{ok ? "正解" : "不正解"}</Badge>
          <span className="ml-2">あなた：{mine}</span>
          <span className="ml-2">
            正解：{CHOICE_KANA[order.indexOf(q.answer)]}{" "}
            <span className={cn(isSql(q.options[q.answer]) && "font-mono")}>{q.options[q.answer]}</span>
          </span>
        </p>
        <p className="rounded-md bg-muted p-3 leading-relaxed">{q.explanation}</p>
      </CardContent>
    </Card>
  );
}
