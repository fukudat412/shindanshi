"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useSpeech } from "@/components/use-speech";
import { cn } from "@/lib/utils";
import { speechRates } from "@/lib/speech";
import { swipeQuestions, type SwipeQuestion } from "@/lib/swipe/questions";
import {
  applySwipeAnswer,
  inPool,
  pickSequential,
  pickWeighted,
  subjectAccuracies,
  swipeModeLabels,
  swipeResultText,
  weakTopics,
  type SequentialState,
  type SwipeFilter,
  type SwipeMode,
  type SwipeStatMap,
} from "@/lib/swipe/selection";
import {
  parseTopicTags,
  subjectCodes,
  tagSubject,
  tagSubjects,
  topicTagName,
  type SubjectCode,
} from "@/lib/topic-tags";
import { addFocusTopics, recordSwipeAnswer, resetSwipe, toggleFocusTopic } from "./actions";

// 出題範囲と読み上げの設定は、このブラウザに残す（回答記録は DB）
const PREFS_KEY = "shindanshi-swipe-prefs";
type Prefs = SwipeFilter & { auto: boolean; rate: number };
const DEFAULT_PREFS: Prefs = { subject: "all", mode: "weak", auto: false, rate: 1.1 };

function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null") as Partial<Prefs> | null;
    if (!saved) return DEFAULT_PREFS;
    return {
      subject:
        saved.subject === "all" || subjectCodes.includes(saved.subject as SubjectCode)
          ? (saved.subject as SubjectCode | "all")
          : "all",
      mode: saved.mode && saved.mode in swipeModeLabels ? saved.mode : "weak",
      auto: saved.auto === true,
      rate: speechRates.some((r) => r.value === saved.rate) ? (saved.rate as number) : 1.1,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

const SWIPE_THRESHOLD = 90;

export function SwipeClient({
  initialStats,
  initialFocus,
}: {
  initialStats: SwipeStatMap;
  initialFocus: string[];
}) {
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const [stats, setStats] = useState<SwipeStatMap>(initialStats);
  const [focus, setFocus] = useState<string[]>(initialFocus);
  const [message, setMessage] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [session, setSession] = useState({ count: 0, correct: 0 });
  // 最初の1問は、出題用の記録（直近の問題・全問順番の並び）と一緒に決める
  const [initial] = useState(() => {
    const pool = swipeQuestions.filter((q) => inPool(q, prefs, initialStats));
    if (prefs.mode === "all") return pickSequential(pool, { order: [], index: 0 });
    return {
      question: pickWeighted(pool, swipeQuestions, initialStats, initialFocus, []),
      state: { order: [], index: 0 },
    };
  });
  const recent = useRef<string[]>(initial.question ? [initial.question.id] : []);
  const sequential = useRef<SequentialState>(initial.state);

  const pickNext = useCallback(
    (filter: SwipeFilter, currentStats: SwipeStatMap): SwipeQuestion | null => {
      const pool = swipeQuestions.filter((q) => inPool(q, filter, currentStats));
      if (filter.mode === "all") {
        const { question, state } = pickSequential(pool, sequential.current);
        sequential.current = state;
        return question;
      }
      return pickWeighted(pool, swipeQuestions, currentStats, focus, recent.current);
    },
    [focus],
  );

  const [current, setCurrent] = useState<SwipeQuestion | null>(initial.question);
  const [answered, setAnswered] = useState<null | { correct: boolean }>(null);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);

  const { supported, speak, stop } = useSpeech(prefs.rate);
  const [looping, setLooping] = useState(false);
  const loopRef = useRef(false);
  const loopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [revealed, setRevealed] = useState(false);

  const pool = swipeQuestions.filter((q) => inPool(q, prefs, stats));

  const setPrefs = (patch: Partial<Prefs>) => {
    setPrefsState((cur) => {
      const next = { ...cur, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // 保存できなくても今の画面では使える
      }
      return next;
    });
  };

  const showNext = (filter: SwipeFilter = prefs, currentStats: SwipeStatMap = stats) => {
    stop();
    const q = pickNext(filter, currentStats);
    if (q) {
      recent.current = [...recent.current, q.id].slice(-20);
    }
    setCurrent(q);
    setAnswered(null);
    setRevealed(false);
    setDx(0);
    if (q && prefs.auto && !loopRef.current) speak(q.statement);
    return q;
  };

  const changeFilter = (patch: Partial<SwipeFilter>) => {
    const next = { ...prefs, ...patch };
    setPrefs(patch);
    sequential.current = { order: [], index: 0 };
    showNext(next);
  };

  const answer = (value: boolean) => {
    if (!current || answered || loopRef.current) return;
    const correct = value === current.answer;
    setAnswered({ correct });
    setDx(0);
    setStats((cur) => ({ ...cur, [current.id]: applySwipeAnswer(cur[current.id], correct) }));
    setSession((s) => ({ count: s.count + 1, correct: s.correct + (correct ? 1 : 0) }));
    recordSwipeAnswer(current.id, value).catch(() =>
      setMessage("記録を保存できませんでした。データベースが動いているか確認してください。"),
    );
    if (prefs.auto) {
      stop();
      speak(
        `${correct ? "正解。" : "不正解。"}答えは${current.answer ? "マル" : "バツ"}。${current.explanation}`,
      );
    }
  };

  const toggleFocus = async (tag: string) => {
    setFocus((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));
    try {
      await toggleFocusTopic(tag);
    } catch {
      setMessage("重点を保存できませんでした。");
    }
  };

  const applyPasted = async () => {
    const tags = parseTopicTags(pasted);
    const added = tags.filter((t) => !focus.includes(t));
    if (!tags.length) {
      setMessage("論点タグ（例 FIN.fin-inv）が見つかりませんでした。");
      return;
    }
    setFocus((cur) => [...cur, ...added]);
    await addFocusTopics(added);
    setMessage(`${added.length}件の論点を重点にしました。`);
  };

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(swipeResultText(swipeQuestions, stats, focus));
      setMessage("コピーしました。チャットに貼れば計画に反映できます。");
    } catch {
      setMessage("コピーできませんでした。");
    }
  };

  const [resetArmed, setResetArmed] = useState(false);
  const reset = async () => {
    if (!resetArmed) {
      setResetArmed(true);
      setMessage("もう一度押すと、回答記録と重点がすべて消えます。");
      return;
    }
    setResetArmed(false);
    await resetSwipe();
    setStats({});
    setFocus([]);
    setSession({ count: 0, correct: 0 });
    recent.current = [];
    setMessage("記録を消しました。");
    showNext(prefs, {});
  };

  // 聞き流し: 問題 → 3秒 → 正解と解説 → 1.5秒 → 次の問題。回答の記録には入れない
  const stopLoop = () => {
    loopRef.current = false;
    setLooping(false);
    if (loopTimer.current) clearTimeout(loopTimer.current);
    stop();
    setRevealed(false);
  };
  const loopStep = (q: SwipeQuestion | null) => {
    if (!loopRef.current || !q) {
      stopLoop();
      return;
    }
    speak(q.statement, () => {
      if (!loopRef.current) return;
      loopTimer.current = setTimeout(() => {
        if (!loopRef.current) return;
        setRevealed(true);
        speak(`答えは${q.answer ? "マル" : "バツ"}。${q.explanation}`, () => {
          if (!loopRef.current) return;
          loopTimer.current = setTimeout(() => {
            if (!loopRef.current) return;
            loopStep(showNext());
          }, 1500);
        });
      }, 3000);
    });
  };
  const toggleLoop = () => {
    if (loopRef.current) {
      stopLoop();
      return;
    }
    loopRef.current = true;
    setLooping(true);
    loopStep(showNext());
  };

  // ← → キーで答える／次へ
  const keyHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandler.current = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input,select,textarea,summary")) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        if (answered) showNext();
        else answer(e.key === "ArrowRight");
      } else if ((e.key === "Enter" || e.key === " ") && answered && !target?.closest("button")) {
        e.preventDefault();
        showNext();
      }
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandler.current(e);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      loopRef.current = false;
      if (loopTimer.current) clearTimeout(loopTimer.current);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const moveX = e.clientX - d.x;
    const moveY = e.clientY - d.y;
    if (Math.abs(moveY) > Math.abs(moveX) * 1.4 && Math.abs(moveX) < 12) return;
    setDx(moveX);
  };
  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    if (Math.abs(dx) > SWIPE_THRESHOLD) {
      if (!answered) answer(dx > 0);
      else showNext();
    } else {
      if (answered && Math.abs(dx) < 6) showNext();
      setDx(0);
    }
  };

  const subjects = subjectAccuracies(swipeQuestions, stats);
  const weak = weakTopics(swipeQuestions, stats);
  const allTags = tagSubjects.flatMap((s) => s.areas.map((a) => a.tag));
  const stamp = Math.min(Math.abs(dx) / 110, 1);
  const showResult = !!answered || revealed;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
      <section aria-label="問題" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex max-w-full gap-1 overflow-x-auto" role="group" aria-label="科目">
            {(["all", ...subjectCodes] as const).map((code) => (
              <Button
                key={code}
                size="sm"
                variant={prefs.subject === code ? "default" : "outline"}
                aria-pressed={prefs.subject === code}
                onClick={() => changeFilter({ subject: code })}
                className="shrink-0"
              >
                {code === "all" ? "すべて" : tagSubject(code).short}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="出題モード">
            {(Object.keys(swipeModeLabels) as SwipeMode[]).map((m) => (
              <Button
                key={m}
                size="sm"
                variant={prefs.mode === m ? "default" : "ghost"}
                aria-pressed={prefs.mode === m}
                onClick={() => changeFilter({ mode: m })}
              >
                {swipeModeLabels[m]}
              </Button>
            ))}
          </div>
          <span className="text-sm text-muted-foreground">{pool.length}問から出題</span>
          <span className="ml-auto text-sm text-muted-foreground tabular-nums">
            今回 {session.count}問
            {session.count > 0 && `・正答率 ${Math.round((session.correct / session.count) * 100)}%`}
          </span>
        </div>

        <div className="relative h-[clamp(360px,55vh,480px)] select-none touch-pan-y">
          {current ? (
            <div
              className={cn(
                "absolute inset-0 flex cursor-grab flex-col rounded-2xl border bg-card p-6 shadow-sm",
                !dragging && "transition-transform duration-300",
              )}
              style={{ transform: `translateX(${dx}px) rotate(${dx / 18}deg)` }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{tagSubject(current.subject).short}</span>
                <Badge variant="secondary">{current.label}</Badge>
                <button
                  type="button"
                  onClick={() => toggleFocus(current.tag)}
                  title={`「${topicTagName(current.tag)}」を重点にする`}
                  className={cn(
                    "ml-auto text-sm",
                    focus.includes(current.tag) ? "font-bold text-destructive" : "text-muted-foreground",
                  )}
                >
                  {focus.includes(current.tag) ? "★ 重点" : "☆ 重点"}
                </button>
              </div>
              <p
                className={cn(
                  "flex items-center overflow-auto py-4 font-bold leading-relaxed",
                  showResult ? "text-base font-normal text-muted-foreground" : "flex-1 text-xl",
                )}
              >
                {current.statement}
              </p>
              {showResult && (
                <div className="flex-1 space-y-2 overflow-auto">
                  {answered ? (
                    <p
                      className={cn(
                        "text-2xl font-black",
                        answered.correct ? "text-destructive" : "text-primary",
                      )}
                    >
                      {answered.correct ? "正解" : "不正解"}
                    </p>
                  ) : null}
                  <p className="font-bold">答えは {current.answer ? "○" : "×"}</p>
                  <p className="leading-relaxed">{current.explanation}</p>
                </div>
              )}
              {!showResult && (
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>← ×</span>
                  <span>○ →</span>
                </div>
              )}
              {!answered && dx !== 0 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute top-1/2 -translate-y-1/2 text-8xl font-black",
                    dx > 0 ? "right-6 text-destructive" : "left-6 text-primary",
                  )}
                  style={{ opacity: stamp }}
                >
                  {dx > 0 ? "○" : "×"}
                </span>
              )}
            </div>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center text-muted-foreground">
              この条件の問題はありません。
              <br />
              科目かモードを変えてください。
            </div>
          )}
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] gap-3">
          <Button
            variant="outline"
            className="h-14 text-2xl font-black text-primary border-primary"
            onClick={() => answer(false)}
            disabled={!current || !!answered || looping}
            aria-label="×と答える"
          >
            ×
          </Button>
          <Button className="h-14" onClick={() => showNext()} hidden={!answered} disabled={looping}>
            次へ
          </Button>
          <Button
            variant="outline"
            className="h-14 text-2xl font-black text-destructive border-destructive"
            onClick={() => answer(true)}
            disabled={!current || !!answered || looping}
            aria-label="○と答える"
          >
            ○
          </Button>
        </div>

        {supported ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={prefs.auto ? "default" : "outline"}
              aria-pressed={prefs.auto}
              onClick={() => setPrefs({ auto: !prefs.auto })}
            >
              自動で読み上げ
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!current}
              onClick={() => {
                if (!current) return;
                stop();
                speak(
                  answered
                    ? `答えは${current.answer ? "マル" : "バツ"}。${current.explanation}`
                    : current.statement,
                );
              }}
            >
              もう一度読む
            </Button>
            <Button size="sm" variant={looping ? "default" : "outline"} aria-pressed={looping} onClick={toggleLoop}>
              {looping ? "聞き流しを止める" : "聞き流し"}
            </Button>
            <select
              aria-label="読み上げ速度"
              value={prefs.rate}
              onChange={(e) => setPrefs({ rate: Number(e.target.value) })}
              className="h-8 rounded-md border bg-background px-2 text-sm"
            >
              {speechRates.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <p className="w-full text-xs text-muted-foreground">
              聞き流しは「問題→3秒→正解と解説」を続けて読みます。答えた記録には入りません。
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">このブラウザは読み上げに対応していません。</p>
        )}
      </section>

      <aside aria-label="パラメータ" className="space-y-6">
        <Card>
          <CardContent className="space-y-3 pt-6">
            <h2 className="text-xl font-bold">あなたのパラメータ</h2>
            <p className="text-sm text-muted-foreground">科目ごとの正答率。6割未満は赤で表示します。</p>
            {subjects.map((s) => (
              <div key={s.code} className="grid grid-cols-[8.5em_1fr_3.2em] items-center gap-3 text-sm">
                <span className="truncate font-medium" title={s.name}>
                  {s.name}
                </span>
                <Progress
                  value={s.accuracy ?? 0}
                  title={`${s.seen}/${s.total}問に回答`}
                  className={cn(s.accuracy !== null && s.accuracy < 60 && "[&>div]:bg-destructive")}
                />
                <span className={cn("text-right tabular-nums", s.accuracy === null && "text-muted-foreground")}>
                  {s.accuracy === null ? "未" : `${s.accuracy}%`}
                </span>
              </div>
            ))}

            <h3 className="pt-3 font-bold">苦手論点（正答率の低い順）</h3>
            {weak.length ? (
              <ul className="space-y-1">
                {weak.map((t) => (
                  <li key={t.tag} className="flex items-center gap-2 border-b pb-1 text-sm">
                    <span className="flex-1">
                      {tagSubject(t.tag.split(".")[0] as SubjectCode).short}・{t.name}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {t.accuracy}%（{t.attempts}回）
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleFocus(t.tag)}
                      className={cn(focus.includes(t.tag) ? "font-bold text-destructive" : "text-muted-foreground")}
                    >
                      {focus.includes(t.tag) ? "★ 重点" : "☆ 重点"}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">同じ論点に2回以上答えると、ここに苦手が並びます。</p>
            )}

            <details className="border-t pt-3">
              <summary className="cursor-pointer text-sm font-bold">重点にする論点を選ぶ</summary>
              <p className="mt-2 text-xs text-muted-foreground">
                実力診断模試の結果画面からも、苦手論点をまとめて重点にできます。
              </p>
              <div className="mt-2 flex gap-2">
                <Input
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                  placeholder="例 FIN.fin-inv, LAW.ip"
                  aria-label="論点タグ"
                />
                <Button size="sm" variant="outline" onClick={applyPasted}>
                  重点にする
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {allTags.map((tag) => (
                  <Button
                    key={tag}
                    size="sm"
                    variant="outline"
                    aria-pressed={focus.includes(tag)}
                    title={tag}
                    onClick={() => toggleFocus(tag)}
                    className={cn("text-xs", focus.includes(tag) && "border-destructive text-destructive")}
                  >
                    {tagSubject(tag.split(".")[0] as SubjectCode).short}・{topicTagName(tag)}
                  </Button>
                ))}
              </div>
            </details>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button size="sm" variant="outline" onClick={copyResult}>
                結果をコピー
              </Button>
              <Button size="sm" variant={resetArmed ? "destructive" : "ghost"} onClick={reset}>
                {resetArmed ? "本当に消す" : "記録をリセット"}
              </Button>
            </div>
            {message && <p className="text-sm text-muted-foreground">{message}</p>}
            <p className="text-xs text-muted-foreground">
              問題は公式の試験科目に沿った自作の基本論点です。
            </p>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
