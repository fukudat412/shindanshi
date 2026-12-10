// スワイプ○×。カードを右に払うと○、左で×。答えたあとはもう一度払うか「次へ」で次の問題
import * as Haptics from "expo-haptics";
import { Link, Stack } from "expo-router";
import * as Speech from "expo-speech";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector, ScrollView } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import type { SwipeQuestion } from "@/lib/swipe/questions";
import {
  applySwipeAnswer,
  inPool,
  swipeModeLabels,
  type SwipeFilter,
  type SwipeMode,
} from "@/lib/swipe/selection";
import { swipeQuestions } from "@/lib/swipe/questions";
import { subjectCodes, tagSubject } from "@/lib/topic-tags";
import { readFocusTags, readSwipeFilter, readSwipeStats } from "@app/saved";
import { keys, useSaved } from "@app/storage";
import { emptyCursor, nextSwipe, type SwipeCursor } from "@app/swipe-next";
import { usePalette } from "@app/theme";
import { Chip, ChipRow } from "@app/ui";

const THRESHOLD = 90;

export default function Swipe() {
  const c = usePalette();
  const [stats, setStats, statsLoaded] = useSaved(keys.swipeStats, readSwipeStats);
  const [focus, setFocus, focusLoaded] = useSaved(keys.swipeFocus, readFocusTags);
  const [filter, setFilter, filterLoaded] = useSaved(keys.swipeFilter, readSwipeFilter);
  const cursor = useRef<SwipeCursor>(emptyCursor);
  const [current, setCurrent] = useState<SwipeQuestion | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  const [session, setSession] = useState({ count: 0, correct: 0 });
  const ready = statsLoaded && focusLoaded && filterLoaded;

  const showNext = (f: SwipeFilter = filter) => {
    Speech.stop();
    const next = nextSwipe(f, stats, focus, cursor.current);
    cursor.current = next.cursor;
    setCurrent(next.question);
    setResult(null);
  };

  // 記録を読み終えたら最初の1問を出す
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    showNext();
  });

  useEffect(() => () => void Speech.stop(), []);

  const answer = (said: boolean) => {
    if (!current || result !== null) return;
    const correct = said === current.answer;
    setResult(correct);
    setStats((cur) => ({ ...cur, [current.id]: applySwipeAnswer(cur[current.id], correct) }));
    setSession((sn) => ({ count: sn.count + 1, correct: sn.correct + (correct ? 1 : 0) }));
    Haptics.notificationAsync(
      correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    ).catch(() => {});
  };

  const changeFilter = (patch: Partial<SwipeFilter>) => {
    const f = { ...filter, ...patch };
    setFilter(f);
    cursor.current = { ...cursor.current, sequential: emptyCursor.sequential };
    showNext(f);
  };

  const toggleFocus = (tag: string) =>
    setFocus((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));

  const poolSize = swipeQuestions.filter((q) => inPool(q, filter, stats)).length;

  return (
    <View style={s.page}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Link href="/swipe-stats" style={{ color: c.primary, fontSize: 16 }}>
              記録
            </Link>
          ),
        }}
      />
      <View style={s.filters}>
        <ChipRow>
          {(["all", ...subjectCodes] as const).map((code) => (
            <Chip
              key={code}
              label={code === "all" ? "すべて" : tagSubject(code).short}
              selected={filter.subject === code}
              onPress={() => changeFilter({ subject: code })}
            />
          ))}
        </ChipRow>
        <ChipRow>
          {(Object.keys(swipeModeLabels) as SwipeMode[]).map((m) => (
            <Chip
              key={m}
              label={swipeModeLabels[m]}
              selected={filter.mode === m}
              onPress={() => changeFilter({ mode: m })}
            />
          ))}
        </ChipRow>
        <Text style={[s.status, { color: c.sub }]}>
          {poolSize}問から出題
          {session.count
            ? `・今回 ${session.count}問 正答率 ${Math.round((session.correct / session.count) * 100)}%`
            : ""}
        </Text>
      </View>

      {current ? (
        <Card
          key={current.id}
          question={current}
          result={result}
          focused={focus.includes(current.tag)}
          onAnswer={answer}
          onNext={() => showNext()}
          onToggleFocus={() => toggleFocus(current.tag)}
        />
      ) : (
        ready && (
          <View style={[s.empty, { borderColor: c.line }]}>
            <Text style={[s.emptyText, { color: c.sub }]}>
              {filter.mode === "miss"
                ? "間違えた問題はありません。「苦手優先」で解いてみましょう。"
                : "この範囲には問題がありません。"}
            </Text>
          </View>
        )
      )}

      {current && (
        <View style={s.actions}>
          {result === null ? (
            <>
              <AnswerButton mark="×" label="×と答える" onPress={() => answer(false)} />
              <AnswerButton mark="○" label="○と答える" onPress={() => answer(true)} />
            </>
          ) : (
            <Pressable
              onPress={() => showNext()}
              accessibilityRole="button"
              style={[s.next, { backgroundColor: c.primary }]}
            >
              <Text style={[s.nextText, { color: c.onPrimary }]}>次へ</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

function Card({
  question,
  result,
  focused,
  onAnswer,
  onNext,
  onToggleFocus,
}: {
  question: SwipeQuestion;
  result: boolean | null;
  focused: boolean;
  onAnswer: (said: boolean) => void;
  onNext: () => void;
  onToggleFocus: () => void;
}) {
  const c = usePalette();
  const x = useSharedValue(0);
  const answered = result !== null;

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-16, 16])
    .onUpdate((e) => {
      x.value = e.translationX;
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > THRESHOLD) {
        if (answered) runOnJS(onNext)();
        else runOnJS(onAnswer)(e.translationX > 0);
      }
      x.value = withSpring(0);
    });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${x.value / 30}deg` }],
  }));
  const yes = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, x.value / THRESHOLD)) }));
  const no = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, -x.value / THRESHOLD)) }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[s.card, { backgroundColor: c.card, borderColor: c.line }, style]}>
        <View style={s.cardHead}>
          <Text style={[s.label, { color: c.sub }]}>
            {tagSubject(question.subject).short}・{question.label}
          </Text>
          <Pressable
            onPress={onToggleFocus}
            accessibilityRole="button"
            accessibilityLabel={focused ? "この論点の重点を外す" : "この論点を重点にする"}
            hitSlop={10}
          >
            <Text style={{ color: focused ? c.primary : c.sub, fontSize: 14 }}>
              {focused ? "★ 重点" : "☆ 重点"}
            </Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.cardBody}>
          <Text style={[s.statement, { color: c.text }]}>{question.statement}</Text>
          {answered && (
            <View style={s.answer}>
              <Text style={[s.verdict, { color: result ? c.primary : c.wrong }]}>
                {result ? "正解" : "不正解"}　答えは {question.answer ? "○" : "×"}
              </Text>
              <Text style={[s.explanation, { color: c.text }]}>{question.explanation}</Text>
            </View>
          )}
        </ScrollView>
        <View>
          <Pressable
            onPress={() =>
              Speech.speak(answered ? question.explanation : question.statement, {
                language: "ja-JP",
              })
            }
            accessibilityRole="button"
            hitSlop={10}
          >
            <Text style={{ color: c.primary, fontSize: 14 }}>
              {answered ? "解説を読み上げ" : "読み上げ"}
            </Text>
          </Pressable>
        </View>
        <Animated.Text
          style={[s.stamp, s.stampYes, { color: c.primary, borderColor: c.primary }, yes]}
        >
          ○
        </Animated.Text>
        <Animated.Text style={[s.stamp, s.stampNo, { color: c.wrong, borderColor: c.wrong }, no]}>
          ×
        </Animated.Text>
      </Animated.View>
    </GestureDetector>
  );
}

function AnswerButton({
  mark,
  label,
  onPress,
}: {
  mark: "○" | "×";
  label: string;
  onPress: () => void;
}) {
  const c = usePalette();
  const tone = mark === "○" ? c.primary : c.wrong;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        s.answerButton,
        { borderColor: tone, backgroundColor: pressed ? c.muted : c.card },
      ]}
    >
      <Text style={[s.mark, { color: tone }]}>{mark}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, paddingBottom: 28 },
  filters: { gap: 8, paddingTop: 8 },
  status: { fontSize: 13, paddingHorizontal: 16, fontVariant: ["tabular-nums"] },
  card: {
    flex: 1,
    marginHorizontal: 16,
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    gap: 16,
  },
  cardHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  label: { flex: 1, fontSize: 13 },
  statement: { fontSize: 20, lineHeight: 31, fontWeight: "600" },
  answer: { gap: 8 },
  verdict: { fontSize: 18, fontWeight: "700" },
  explanation: { fontSize: 15, lineHeight: 24 },
  cardBody: { gap: 16 },
  stamp: {
    position: "absolute",
    top: 18,
    fontSize: 40,
    fontWeight: "800",
    borderWidth: 3,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  stampYes: { left: 18 },
  stampNo: { right: 18 },
  empty: {
    flex: 1,
    margin: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 20,
    justifyContent: "center",
    padding: 24,
  },
  emptyText: { fontSize: 15, lineHeight: 23, textAlign: "center" },
  actions: { flexDirection: "row", gap: 14, paddingHorizontal: 16, paddingTop: 14 },
  answerButton: {
    flex: 1,
    height: 64,
    borderWidth: 2,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: { fontSize: 30, fontWeight: "700" },
  next: { flex: 1, height: 64, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  nextText: { fontSize: 18, fontWeight: "700" },
});
