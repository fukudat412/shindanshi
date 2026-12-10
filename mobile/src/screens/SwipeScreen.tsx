// スワイプ○×。サイトの /swipe と同じ問題・同じ出題規則で、回答記録は端末に残す。
// 右スワイプ＝○、左スワイプ＝×。聞き流しは画面を消しても続く
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { speechRates } from "@/lib/speech";
import { swipeQuestions, type SwipeQuestion } from "@/lib/swipe/questions";
import {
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
} from "@/lib/swipe/selection";
import {
  subjectCodes,
  subjectOfTag,
  tagSubject,
  tagSubjects,
  topicTagName,
  type SubjectCode,
} from "@/lib/topic-tags";
import { useRecords } from "../records-context";
import {
  recordSwipeAnswer,
  resetSwipe,
  setSwipePrefs,
  toggleFocusTopic,
  type AppRecords,
} from "../records";
import { speak, startKeepAlive, stopKeepAlive, stopSpeaking } from "../speech";
import { Body, Button, Card, Heading, Muted, ProgressBar, styles as ui, useColors } from "../components/ui";

const SWIPE_THRESHOLD = 90;

function pickFirst(records: AppRecords) {
  const { prefs, stats, focus } = records.swipe;
  const pool = swipeQuestions.filter((q) => inPool(q, prefs, stats));
  if (prefs.mode === "all") return pickSequential(pool, { order: [], index: 0 });
  return {
    question: pickWeighted(pool, swipeQuestions, stats, focus, []),
    state: { order: [], index: 0 },
  };
}

const answerSpeech = (q: SwipeQuestion) => `答えは${q.answer ? "マル" : "バツ"}。${q.explanation}`;

export function SwipeScreen() {
  const { records, update, saveError } = useRecords();
  const { prefs, stats, focus } = records.swipe;
  const c = useColors();

  // タイマーや読み上げの終わりから呼ぶ処理が古い記録を見ないよう、最新をここに置く
  const latest = useRef(records);
  useEffect(() => {
    latest.current = records;
  });

  const [initial] = useState(() => pickFirst(records));
  const recent = useRef<string[]>(initial.question ? [initial.question.id] : []);
  const sequential = useRef<SequentialState>(initial.state);
  const [current, setCurrent] = useState<SwipeQuestion | null>(initial.question);
  const [answered, setAnswered] = useState<null | { correct: boolean }>(null);
  const [revealed, setRevealed] = useState(false);
  const [session, setSession] = useState({ count: 0, correct: 0 });
  const [message, setMessage] = useState<string | null>(null);
  const [looping, setLooping] = useState(false);
  const loopRef = useRef(false);
  const loopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);

  const pool = swipeQuestions.filter((q) => inPool(q, prefs, stats));

  const pickNext = (filter: SwipeFilter): SwipeQuestion | null => {
    const { stats: currentStats, focus: currentFocus } = latest.current.swipe;
    const candidates = swipeQuestions.filter((q) => inPool(q, filter, currentStats));
    if (filter.mode === "all") {
      const { question, state } = pickSequential(candidates, sequential.current);
      sequential.current = state;
      return question;
    }
    return pickWeighted(candidates, swipeQuestions, currentStats, currentFocus, recent.current);
  };

  const showNext = (filter: SwipeFilter = latest.current.swipe.prefs): SwipeQuestion | null => {
    stopSpeaking();
    const q = pickNext(filter);
    if (q) recent.current = [...recent.current, q.id].slice(-20);
    setCurrent(q);
    setAnswered(null);
    setRevealed(false);
    const { auto, rate } = latest.current.swipe.prefs;
    if (q && auto && !loopRef.current) speak(q.statement, rate);
    return q;
  };

  const changeFilter = (patch: Partial<SwipeFilter>) => {
    const next = { ...prefs, ...patch };
    update((r) => setSwipePrefs(r, patch));
    sequential.current = { order: [], index: 0 };
    showNext(next);
  };

  const answer = (value: boolean) => {
    if (!current || answered || loopRef.current) return;
    const correct = value === current.answer;
    setAnswered({ correct });
    setSession((s) => ({ count: s.count + 1, correct: s.correct + (correct ? 1 : 0) }));
    update((r) => recordSwipeAnswer(r, current.id, value));
    if (prefs.auto) {
      stopSpeaking();
      speak(`${correct ? "正解。" : "不正解。"}${answerSpeech(current)}`, prefs.rate);
    }
  };

  // 聞き流し: 問題 → 3秒 → 正解と解説 → 1.5秒 → 次の問題。回答の記録には入れない
  const stopLoop = () => {
    loopRef.current = false;
    setLooping(false);
    if (loopTimer.current) clearTimeout(loopTimer.current);
    stopSpeaking();
    stopKeepAlive();
    setRevealed(false);
  };
  const loopStep = (q: SwipeQuestion | null) => {
    if (!loopRef.current || !q) {
      stopLoop();
      return;
    }
    const rate = () => latest.current.swipe.prefs.rate;
    speak(q.statement, rate(), () => {
      if (!loopRef.current) return;
      loopTimer.current = setTimeout(() => {
        if (!loopRef.current) return;
        setRevealed(true);
        speak(answerSpeech(q), rate(), () => {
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
    startKeepAlive();
    loopStep(showNext());
  };

  useEffect(
    () => () => {
      loopRef.current = false;
      if (loopTimer.current) clearTimeout(loopTimer.current);
      stopSpeaking();
      stopKeepAlive();
    },
    [],
  );

  // カードのスワイプ。PanResponder は一度だけ作り、そのときどきの処理は ref から呼ぶ
  const [pan] = useState(() => new Animated.Value(0));
  const release = useRef<(dx: number) => void>(() => {});
  useEffect(() => {
    release.current = (dx: number) => {
      if (Math.abs(dx) > SWIPE_THRESHOLD) {
        if (!answered) answer(dx > 0);
        else showNext();
      }
      Animated.spring(pan, { toValue: 0, useNativeDriver: true }).start();
    };
  });
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_, g) => pan.setValue(g.dx),
      onPanResponderRelease: (_, g) => release.current(g.dx),
      onPanResponderTerminate: () => Animated.spring(pan, { toValue: 0, useNativeDriver: true }).start(),
      onPanResponderTerminationRequest: () => false,
    }),
  );
  const rotate = pan.interpolate({ inputRange: [-200, 200], outputRange: ["-11deg", "11deg"] });
  const yesOpacity = pan.interpolate({ inputRange: [0, 110], outputRange: [0, 1], extrapolate: "clamp" });
  const noOpacity = pan.interpolate({ inputRange: [-110, 0], outputRange: [1, 0], extrapolate: "clamp" });

  const toggleFocus = (tag: string) => update((r) => toggleFocusTopic(r, tag));

  const shareResult = async () => {
    try {
      await Share.share({ message: swipeResultText(swipeQuestions, stats, focus) });
    } catch {
      setMessage("共有できませんでした。");
    }
  };

  const reset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      setMessage("もう一度押すと、回答記録と重点がすべて消えます。");
      return;
    }
    setResetArmed(false);
    update(resetSwipe);
    setSession({ count: 0, correct: 0 });
    recent.current = [];
    setMessage("記録を消しました。");
    latest.current = resetSwipe(latest.current);
    showNext();
  };

  const subjects = subjectAccuracies(swipeQuestions, stats);
  const weak = weakTopics(swipeQuestions, stats);
  const showResult = !!answered || revealed;
  const shortOf = (tag: string) => {
    const code = subjectOfTag(tag);
    return code ? tagSubject(code).short : "";
  };

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <View style={s.gap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {(["all", ...subjectCodes] as const).map((code) => (
            <Button
              key={code}
              size="sm"
              label={code === "all" ? "すべて" : tagSubject(code as SubjectCode).short}
              selected={prefs.subject === code}
              onPress={() => changeFilter({ subject: code })}
            />
          ))}
        </ScrollView>
        <View style={[ui.row, s.segment, { backgroundColor: c.subtle }]}>
          {(Object.keys(swipeModeLabels) as SwipeMode[]).map((m) => (
            <Button
              key={m}
              size="sm"
              variant="ghost"
              label={swipeModeLabels[m]}
              selected={prefs.mode === m}
              onPress={() => changeFilter({ mode: m })}
              style={s.flex}
            />
          ))}
        </View>
        <View style={[ui.row, s.between]}>
          <Muted>{pool.length}問から出題</Muted>
          <Muted>
            今回 {session.count}問
            {session.count > 0 && `・正答率 ${Math.round((session.correct / session.count) * 100)}%`}
          </Muted>
        </View>

        {current ? (
          <Animated.View
            {...responder.panHandlers}
            style={[
              s.card,
              { backgroundColor: c.card, borderColor: c.border },
              { transform: [{ translateX: pan }, { rotate }] },
            ]}
          >
            <Pressable onPress={answered ? () => showNext() : undefined} style={s.cardInner}>
              <View style={[ui.row, s.between]}>
                <Muted>
                  {tagSubject(current.subject).short}・{current.label}
                </Muted>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`「${topicTagName(current.tag)}」を重点にする`}
                  onPress={() => toggleFocus(current.tag)}
                  hitSlop={10}
                >
                  <Text
                    style={{
                      color: focus.includes(current.tag) ? c.danger : c.muted,
                      fontWeight: focus.includes(current.tag) ? "700" : "400",
                    }}
                  >
                    {focus.includes(current.tag) ? "★ 重点" : "☆ 重点"}
                  </Text>
                </Pressable>
              </View>
              <Text
                style={[
                  showResult ? s.statementSmall : s.statement,
                  { color: showResult ? c.muted : c.text },
                ]}
              >
                {current.statement}
              </Text>
              {showResult ? (
                <View style={s.gapSm}>
                  {answered && (
                    <Text style={[s.verdict, { color: answered.correct ? c.danger : c.primary }]}>
                      {answered.correct ? "正解" : "不正解"}
                    </Text>
                  )}
                  <Body style={s.bold}>答えは {current.answer ? "○" : "×"}</Body>
                  <Body>{current.explanation}</Body>
                  {answered && <Muted>タップかスワイプで次へ</Muted>}
                </View>
              ) : (
                <View style={[ui.row, s.between]}>
                  <Muted>← ×</Muted>
                  <Muted>○ →</Muted>
                </View>
              )}
            </Pressable>
            {!answered && (
              <>
                <Animated.Text
                  pointerEvents="none"
                  style={[s.stamp, s.stampRight, { color: c.danger, opacity: yesOpacity }]}
                >
                  ○
                </Animated.Text>
                <Animated.Text
                  pointerEvents="none"
                  style={[s.stamp, s.stampLeft, { color: c.primary, opacity: noOpacity }]}
                >
                  ×
                </Animated.Text>
              </>
            )}
          </Animated.View>
        ) : (
          <View style={[s.card, s.empty, { borderColor: c.border }]}>
            <Muted style={s.center}>この条件の問題はありません。{"\n"}科目かモードを変えてください。</Muted>
          </View>
        )}

        <View style={[ui.row, s.answerRow]}>
          <Button
            size="lg"
            label="×"
            color={c.primary}
            textStyle={s.mark}
            accessibilityLabel="×と答える"
            onPress={() => answer(false)}
            disabled={!current || !!answered || looping}
            style={s.flex}
          />
          {answered && (
            <Button size="lg" variant="primary" label="次へ" onPress={() => showNext()} disabled={looping} style={s.flex} />
          )}
          <Button
            size="lg"
            label="○"
            color={c.danger}
            textStyle={s.mark}
            accessibilityLabel="○と答える"
            onPress={() => answer(true)}
            disabled={!current || !!answered || looping}
            style={s.flex}
          />
        </View>

        <Card>
          <View style={ui.wrap}>
            <Button
              size="sm"
              label="自動で読み上げ"
              selected={prefs.auto}
              onPress={() => update((r) => setSwipePrefs(r, { auto: !prefs.auto }))}
            />
            <Button
              size="sm"
              label="もう一度読む"
              disabled={!current || looping}
              onPress={() => {
                if (!current) return;
                stopSpeaking();
                speak(answered ? answerSpeech(current) : current.statement, prefs.rate);
              }}
            />
            <Button
              size="sm"
              label={looping ? "聞き流しを止める" : "聞き流し"}
              selected={looping}
              onPress={toggleLoop}
            />
          </View>
          <View style={ui.wrap}>
            {speechRates.map((r) => (
              <Button
                key={r.value}
                size="sm"
                variant="ghost"
                label={r.label}
                selected={prefs.rate === r.value}
                onPress={() => update((rec) => setSwipePrefs(rec, { rate: r.value }))}
              />
            ))}
          </View>
          <Muted>
            聞き流しは「問題→3秒→正解と解説」を続けて読みます。画面を消しても続きます。答えた記録には入りません。
          </Muted>
        </Card>

        <Heading>あなたのパラメータ</Heading>
        <Card>
          <Muted>科目ごとの正答率。6割未満は赤で表示します。</Muted>
          {subjects.map((sub) => (
            <View key={sub.code} style={ui.row}>
              <Text style={[s.barLabel, { color: c.text }]} numberOfLines={1}>
                {tagSubject(sub.code).short}
              </Text>
              <ProgressBar
                value={sub.accuracy ?? 0}
                color={sub.accuracy !== null && sub.accuracy < 60 ? c.danger : undefined}
              />
              <Text style={[s.barValue, { color: sub.accuracy === null ? c.muted : c.text }]}>
                {sub.accuracy === null ? "未" : `${sub.accuracy}%`}
              </Text>
            </View>
          ))}
        </Card>

        <Text style={[s.section, { color: c.text }]}>苦手論点（正答率の低い順）</Text>
        <Card>
          {weak.length ? (
            weak.map((t) => (
              <View key={t.tag} style={[ui.row, s.weakRow, { borderColor: c.border }]}>
                <Text style={[s.flex, { color: c.text }]}>
                  {shortOf(t.tag)}・{t.name}
                </Text>
                <Muted>
                  {t.accuracy}%（{t.attempts}回）
                </Muted>
                <Pressable onPress={() => toggleFocus(t.tag)} hitSlop={8}>
                  <Text style={{ color: focus.includes(t.tag) ? c.danger : c.muted }}>
                    {focus.includes(t.tag) ? "★" : "☆"}
                  </Text>
                </Pressable>
              </View>
            ))
          ) : (
            <Muted>同じ論点に2回以上答えると、ここに苦手が並びます。</Muted>
          )}
        </Card>

        <Button
          size="sm"
          variant="ghost"
          label={showPicker ? "重点の論点を閉じる" : `重点にする論点を選ぶ（いま${focus.length}件）`}
          onPress={() => setShowPicker((v) => !v)}
        />
        {showPicker && (
          <Card>
            <Muted>重点の論点は苦手優先で多めに出ます。実力診断模試の結果画面からもまとめて重点にできます。</Muted>
            {tagSubjects.map((sub) => (
              <View key={sub.code} style={s.gapSm}>
                <Text style={[s.bold, { color: c.text }]}>{sub.name}</Text>
                <View style={ui.wrap}>
                  {sub.areas.map((a) => (
                    <Button
                      key={a.tag}
                      size="sm"
                      label={a.name}
                      color={focus.includes(a.tag) ? c.danger : undefined}
                      onPress={() => toggleFocus(a.tag)}
                    />
                  ))}
                </View>
              </View>
            ))}
          </Card>
        )}

        <View style={ui.wrap}>
          <Button size="sm" label="結果を共有" onPress={shareResult} />
          <Button
            size="sm"
            variant={resetArmed ? "danger" : "ghost"}
            label={resetArmed ? "本当に消す" : "記録をリセット"}
            onPress={reset}
          />
        </View>
        {(message || saveError) && <Muted>{saveError ?? message}</Muted>}
        <Muted>問題は公式の試験科目に沿った自作の基本論点です。</Muted>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 48 },
  gap: { gap: 14 },
  gapSm: { gap: 8 },
  flex: { flex: 1 },
  between: { justifyContent: "space-between" },
  center: { textAlign: "center" },
  bold: { fontWeight: "700" },
  chips: { gap: 6 },
  segment: { borderRadius: 10, padding: 4, gap: 4 },
  card: { minHeight: 340, borderWidth: 1, borderRadius: 20, overflow: "hidden" },
  cardInner: { flex: 1, padding: 20, gap: 14, justifyContent: "space-between" },
  empty: { alignItems: "center", justifyContent: "center", borderStyle: "dashed", padding: 20 },
  statement: { fontSize: 21, lineHeight: 33, fontWeight: "700", flexGrow: 1 },
  statementSmall: { fontSize: 15, lineHeight: 23 },
  verdict: { fontSize: 26, fontWeight: "900" },
  stamp: { position: "absolute", top: "40%", fontSize: 96, fontWeight: "900" },
  stampRight: { right: 24 },
  stampLeft: { left: 24 },
  answerRow: { gap: 12 },
  mark: { fontSize: 28, fontWeight: "900" },
  section: { fontSize: 17, fontWeight: "700" },
  barLabel: { width: 48, fontSize: 14 },
  barValue: { width: 48, textAlign: "right", fontVariant: ["tabular-nums"], fontSize: 14 },
  weakRow: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
});
