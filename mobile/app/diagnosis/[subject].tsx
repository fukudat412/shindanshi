// 模試の出題。答えと自信を選んで「次へ」。解答中は正解を出さない
import { Redirect, router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import {
  CHOICE_KANA,
  choiceOrder,
  confidenceLabels,
  type DiagnosisConfidence,
} from "@/lib/diagnosis/scoring";
import { subjectCodes, tagSubject, topicTagName } from "@/lib/topic-tags";
import { readDiagnosisAnswers, readStartedAt } from "@app/saved";
import { keys, useSaved } from "@app/storage";
import { usePalette } from "@app/theme";

type Draft = { choice: number | null | undefined; confidence: DiagnosisConfidence | null };
const CONFIDENCES: DiagnosisConfidence[] = ["SURE", "VAGUE", "GUESS"];

// 解答を読み終えてから出題する（どこまで解いたかで始める問題が決まるため）
export default function DiagnosisQuizScreen() {
  const { subject } = useLocalSearchParams<{ subject: string }>();
  const [, , answersLoaded] = useSaved(keys.diagnosisAnswers, readDiagnosisAnswers);
  const [, , startedLoaded] = useSaved(keys.diagnosisStartedAt, readStartedAt);
  if (!answersLoaded || !startedLoaded) return <ActivityIndicator style={s.loading} />;
  // 「all」は全科目を通して出す。それ以外で科目コードでなければ入口に戻す
  if (subject !== "all" && !subjectCodes.some((c) => c === subject))
    return <Redirect href="/diagnosis" />;
  return <DiagnosisQuiz subject={subject} />;
}

function DiagnosisQuiz({ subject }: { subject: string }) {
  const c = usePalette();
  const code = subjectCodes.find((s) => s === subject);
  const list = code ? diagnosisQuestions.filter((q) => q.subject === code) : diagnosisQuestions;

  const [answers, setAnswers] = useSaved(keys.diagnosisAnswers, readDiagnosisAnswers);
  const [startedAt, setStartedAt] = useSaved(keys.diagnosisStartedAt, readStartedAt);
  const draftOf = (i: number): Draft => {
    const a = answers[list[i].id];
    return a
      ? { choice: a.choice, confidence: a.confidence }
      : { choice: undefined, confidence: null };
  };
  const [pos, setPos] = useState(() =>
    Math.max(
      0,
      list.findIndex((q) => !answers[q.id]),
    ),
  );
  const [draft, setDraft] = useState<Draft>(() => draftOf(pos));
  // 問題を表示した時刻。解答時間に使う
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = Date.now();
  }, []);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const q = list[pos];
  const canCommit =
    draft.choice === null || (draft.choice !== undefined && draft.confidence !== null);

  const open = (i: number) => {
    setPos(i);
    setDraft(draftOf(i));
    shownAt.current = Date.now();
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  const commit = () => {
    if (!canCommit) return;
    if (!startedAt) setStartedAt(new Date().toISOString());
    const elapsed = Math.round((Date.now() - shownAt.current) / 1000);
    // 見直しで同じ問題に答え直すと、解答時間は前回の分に足す
    setAnswers((cur) => ({
      ...cur,
      [q.id]: {
        questionId: q.id,
        choice: draft.choice ?? null,
        confidence: draft.choice === null ? "NONE" : (draft.confidence ?? "GUESS"),
        seconds: Math.min(elapsed + (cur[q.id]?.seconds ?? 0), 3600),
      },
    }));
  };

  const next = () => {
    if (!canCommit) return;
    commit();
    if (pos < list.length - 1) open(pos + 1);
    else router.replace("/diagnosis/result");
  };

  // 答えと自信がそろっていなければ、途中の選択は残さずに戻る（サイトと同じ）
  const back = () => {
    if (canCommit) commit();
    open(pos - 1);
  };

  const answered = list.filter((x) => answers[x.id]).length;

  return (
    <View style={s.page}>
      <Stack.Screen options={{ title: code ? tagSubject(code).name : "通して解く" }} />
      <ScrollView ref={scroll} contentContainerStyle={s.body}>
        <Text style={[s.progress, { color: c.sub }]}>
          {pos + 1} / {list.length}・解答済み {answered}
        </Text>
        <Text style={[s.topic, { color: c.sub }]}>{topicTagName(q.tag)}</Text>
        <Text style={[s.question, { color: c.text }]}>{q.question}</Text>

        <View style={s.choices} accessibilityRole="radiogroup" accessibilityLabel="選択肢">
          {choiceOrder(q.id).map((opt, i) => {
            const selected = draft.choice === opt;
            return (
              <Pressable
                key={opt}
                onPress={() =>
                  setDraft((d) => ({
                    choice: opt,
                    confidence: d.confidence === "NONE" ? null : d.confidence,
                  }))
                }
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[
                  s.choice,
                  {
                    borderColor: selected ? c.primary : c.line,
                    backgroundColor: selected ? c.muted : c.card,
                  },
                ]}
              >
                <Text style={[s.kana, { color: c.primary }]}>{CHOICE_KANA[i]}</Text>
                <Text style={[s.choiceText, { color: c.text }]}>{q.options[opt]}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => setDraft({ choice: null, confidence: "NONE" })}
            accessibilityRole="radio"
            accessibilityState={{ selected: draft.choice === null }}
            style={[
              s.choice,
              s.unknown,
              { borderColor: draft.choice === null ? c.primary : c.line },
            ]}
          >
            <Text style={[s.kana, { color: c.sub }]}>?</Text>
            <Text style={[s.choiceText, { color: c.sub }]}>わからない</Text>
          </Pressable>
        </View>

        {draft.choice !== undefined && draft.choice !== null && (
          <View style={s.confidence}>
            <Text style={[s.confLabel, { color: c.sub }]}>この答えへの自信は？</Text>
            <View
              style={s.confRow}
              accessibilityRole="radiogroup"
              accessibilityLabel="自信の度合い"
            >
              {CONFIDENCES.map((k) => {
                const selected = draft.confidence === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setDraft((d) => ({ ...d, confidence: k }))}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      s.conf,
                      {
                        borderColor: selected ? c.primary : c.line,
                        backgroundColor: selected ? c.primary : c.card,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? c.onPrimary : c.text,
                        fontSize: 15,
                        fontWeight: "600",
                      }}
                    >
                      {confidenceLabels[k]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      <View style={[s.footer, { borderColor: c.line, backgroundColor: c.bg }]}>
        <Pressable
          onPress={back}
          disabled={pos === 0}
          accessibilityRole="button"
          style={[s.backButton, { borderColor: c.line, opacity: pos === 0 ? 0.4 : 1 }]}
        >
          <Text style={{ color: c.text, fontSize: 16 }}>前の問題</Text>
        </Pressable>
        <Pressable
          onPress={next}
          disabled={!canCommit}
          accessibilityRole="button"
          style={[s.nextButton, { backgroundColor: c.primary, opacity: canCommit ? 1 : 0.4 }]}
        >
          <Text style={{ color: c.onPrimary, fontSize: 16, fontWeight: "700" }}>
            {pos < list.length - 1 ? "次へ" : "採点する"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  loading: { marginTop: 48 },
  page: { flex: 1 },
  body: { padding: 16, gap: 12, paddingBottom: 24 },
  progress: { fontSize: 13, fontVariant: ["tabular-nums"] },
  topic: { fontSize: 13 },
  question: { fontSize: 18, lineHeight: 28, fontWeight: "600" },
  choices: { gap: 8, marginTop: 4 },
  choice: {
    flexDirection: "row",
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    alignItems: "flex-start",
  },
  unknown: { borderStyle: "dashed" },
  kana: { fontSize: 16, fontWeight: "700", width: 18 },
  choiceText: { flex: 1, fontSize: 16, lineHeight: 23 },
  confidence: { gap: 8, marginTop: 6 },
  confLabel: { fontSize: 14 },
  confRow: { flexDirection: "row", gap: 8 },
  conf: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 11, alignItems: "center" },
  footer: {
    flexDirection: "row",
    gap: 12,
    padding: 16,
    paddingBottom: 30,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    flex: 1,
    height: 50,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  nextButton: {
    flex: 2,
    height: 50,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
