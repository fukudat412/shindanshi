// 実力診断模試。サイトの /diagnosis と同じ問題・同じ採点で、解答は端末に残す
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, View, type ScrollViewInstance } from "react-native";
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
  type DiagnosisConfidence,
} from "@/lib/diagnosis/scoring";
import { tagSubjects, topicTagName } from "@/lib/topic-tags";
import { useRecords } from "../records-context";
import {
  addFocusTopics,
  resetDiagnosis,
  saveDiagnosisAnswer,
  startDiagnosis,
} from "../records";
import { speak, stopSpeaking } from "../speech";
import { Body, Button, Card, Heading, Muted, ProgressBar, styles as ui, useColors } from "../components/ui";

type Mode = "home" | "quiz" | "result";
type Draft = { choice: number | null | undefined; confidence: DiagnosisConfidence | null };

const PICKABLE: DiagnosisConfidence[] = ["SURE", "VAGUE", "GUESS"];
const isSql = (text: string) => /^SELECT /.test(text);
const READ_RATE = 1.05;
// 解答時間の計測用（イベントハンドラからだけ呼ぶ）
const nowMs = () => Date.now();

export function DiagnosisScreen({ onOpenSwipe }: { onOpenSwipe: () => void }) {
  const { records, update } = useRecords();
  const answers = records.diagnosis.answers;
  const [view, setView] = useState<Mode>("home");
  const [sequence, setSequence] = useState<DiagnosisQuestion[]>([]);
  const [pos, setPos] = useState(0);
  const [draft, setDraft] = useState<Draft>({ choice: undefined, confidence: null });
  const shownAt = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const c = useColors();

  const answeredCount = Object.keys(answers).length;
  const total = diagnosisQuestions.length;

  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });

  const openQuestion = (list: DiagnosisQuestion[], index: number) => {
    const a = answers[list[index].id];
    setDraft(a ? { choice: a.choice, confidence: a.confidence } : { choice: undefined, confidence: null });
    shownAt.current = nowMs();
    setPos(index);
    toTop();
  };

  const start = (list: DiagnosisQuestion[], fromTop = false) => {
    const firstOpen = list.findIndex((q) => !answers[q.id]);
    setSequence(list);
    openQuestion(list, fromTop || firstOpen < 0 ? 0 : firstOpen);
    update((r) => startDiagnosis(r, new Date()));
    setView("quiz");
  };

  const canCommit =
    draft.choice === null || (draft.choice !== undefined && draft.confidence !== null);

  const commit = (): number | null => {
    if (!canCommit) return null;
    const q = sequence[pos];
    const prev = answers[q.id];
    const elapsed = Math.round((nowMs() - shownAt.current) / 1000);
    const answer: DiagnosisAnswer = {
      questionId: q.id,
      choice: draft.choice ?? null,
      confidence: draft.choice === null ? "NONE" : (draft.confidence ?? "GUESS"),
      seconds: Math.min(elapsed + (prev?.seconds ?? 0), 3600),
    };
    update((r) => saveDiagnosisAnswer(r, answer));
    return Object.keys({ ...answers, [q.id]: answer }).length;
  };

  const next = () => {
    const count = commit();
    if (count === null) return;
    if (pos < sequence.length - 1) {
      openQuestion(sequence, pos + 1);
    } else {
      setView(count === total ? "result" : "home");
      toTop();
    }
  };

  const prev = () => {
    if (canCommit) commit();
    openQuestion(sequence, pos - 1);
  };

  const [resetArmed, setResetArmed] = useState(false);
  const reset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetArmed(false);
    update(resetDiagnosis);
  };

  let content;
  if (view === "quiz" && sequence.length) {
    const q = sequence[pos];
    const subject = tagSubjects.find((s) => s.code === q.subject);
    content = (
      <View style={s.gap}>
        <View style={[ui.row, s.between]}>
          <Button label="‹ 科目一覧" variant="ghost" size="sm" onPress={() => setView("home")} />
          <Muted>
            {pos + 1} / {sequence.length}（全体 {answeredCount} / {total}）
          </Muted>
        </View>
        <Card>
          <Muted>
            {subject?.name}・{topicTagName(q.tag)}
          </Muted>
          <Body style={s.question}>{q.question}</Body>
          <View style={s.choices} accessibilityLabel="選択肢">
            {choiceOrder(q.id).map((optionIndex, k) => {
              const selected = draft.choice === optionIndex;
              return (
                <Pressable
                  key={optionIndex}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() =>
                    setDraft((d) => ({
                      choice: optionIndex,
                      confidence: d.confidence === "NONE" ? null : d.confidence,
                    }))
                  }
                  style={[
                    s.choice,
                    { borderColor: selected ? c.primary : c.border },
                    selected && { backgroundColor: c.subtle },
                  ]}
                >
                  <Text style={[s.kana, { color: c.primary }]}>{CHOICE_KANA[k]}</Text>
                  <Text
                    style={[
                      s.choiceText,
                      { color: c.text },
                      isSql(q.options[optionIndex]) && s.mono,
                    ]}
                  >
                    {q.options[optionIndex]}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: draft.choice === null }}
              onPress={() => setDraft({ choice: null, confidence: "NONE" })}
              style={[
                s.choice,
                s.dashed,
                { borderColor: draft.choice === null ? c.primary : c.border },
                draft.choice === null && { backgroundColor: c.subtle },
              ]}
            >
              <Text style={[s.kana, { color: c.muted }]}>？</Text>
              <Text style={[s.choiceText, { color: c.muted }]}>わからない</Text>
            </Pressable>
          </View>
          {draft.choice !== undefined && draft.choice !== null && (
            <View style={s.gapSm}>
              <Muted>この答えへの自信は？</Muted>
              <View style={ui.wrap}>
                {PICKABLE.map((conf) => (
                  <Button
                    key={conf}
                    label={confidenceLabels[conf]}
                    selected={draft.confidence === conf}
                    onPress={() => setDraft((d) => ({ ...d, confidence: conf }))}
                  />
                ))}
              </View>
            </View>
          )}
          <View style={[ui.row, s.between, s.navRow]}>
            <Button label="前の問題" onPress={prev} disabled={pos === 0} />
            <Button
              label={pos === sequence.length - 1 ? "解答を終えて採点へ" : "次へ"}
              variant="primary"
              onPress={next}
              disabled={!canCommit}
            />
          </View>
        </Card>
      </View>
    );
  } else if (view === "result") {
    content = (
      <DiagnosisResult
        onBack={() => {
          stopSpeaking();
          setView("home");
          toTop();
        }}
        onOpenSwipe={onOpenSwipe}
      />
    );
  } else {
    content = (
      <View style={s.gap}>
        <Heading>実力診断模試</Heading>
        <Card>
          <Body style={s.small}>
            1次試験7科目×8問＝{total}問。いまの得意・苦手を論点ごとに数値にします。目安は45〜60分。科目ごとに分けても、途中でやめても続きから解けます。
          </Body>
          <Body style={s.small}>
            答えを選んだら、自信の度合いを「自信あり／うろ覚え／勘」から選びます。知らない問題は「わからない」。解答中は正解を出しません。
          </Body>
          <Body style={s.small}>
            定着度は、自信ありで正解＝100、うろ覚え＝70、勘＝40、不正解＝0 の平均。自信ありで間違えた問題は「思い込み」として数えます。
          </Body>
        </Card>
        <View style={s.grid}>
          {tagSubjects.map((subject) => {
            const qs = diagnosisQuestions.filter((q) => q.subject === subject.code);
            const done = qs.filter((q) => answers[q.id]).length;
            return (
              <Pressable
                key={subject.code}
                accessibilityRole="button"
                onPress={() => start(qs)}
                style={({ pressed }) => [
                  s.subjectCard,
                  { backgroundColor: c.card, borderColor: c.border },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Text style={[s.subjectName, { color: c.text }]}>{subject.name}</Text>
                <Muted>
                  {done} / {qs.length} 問
                </Muted>
                <ProgressBar value={(done / qs.length) * 100} />
              </Pressable>
            );
          })}
        </View>
        <Button
          variant="primary"
          label={
            answeredCount === 0
              ? "通しで解き始める"
              : answeredCount === total
                ? "最初から見直す"
                : "続きから通しで解く"
          }
          onPress={() => start(diagnosisQuestions, answeredCount === total)}
        />
        <Button
          label="採点結果を見る"
          disabled={answeredCount === 0}
          onPress={() => {
            setView("result");
            toTop();
          }}
        />
        {answeredCount > 0 && (
          <Button
            label={resetArmed ? "本当に消す（もう一度押す）" : "解答を消して受け直す"}
            variant={resetArmed ? "danger" : "ghost"}
            onPress={reset}
          />
        )}
        <Muted>
          中小企業政策の制度・統計は2026年12月時点の情報です。過去問の転載ではなく、すべて自作の問題です。
        </Muted>
      </View>
    );
  }

  return (
    <ScrollView ref={scroll} contentContainerStyle={s.scroll}>
      {content}
    </ScrollView>
  );
}

function DiagnosisResult({ onBack, onOpenSwipe }: { onBack: () => void; onOpenSwipe: () => void }) {
  const { records, update } = useRecords();
  const answers = records.diagnosis.answers;
  const result = useMemo(() => computeDiagnosisResult(diagnosisQuestions, answers), [answers]);
  const [message, setMessage] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const c = useColors();
  const t = result.total;
  const total = diagnosisQuestions.length;
  const weakToFocus = result.weakAreas.filter((a) => (a.mastery ?? 0) < 50).slice(0, 6);
  const [showAllAreas, setShowAllAreas] = useState(false);

  const shareJson = async () => {
    const startedAt = records.diagnosis.startedAt;
    const json = JSON.stringify(
      buildResultJson(diagnosisQuestions, answers, result, {
        takenAt: new Date(),
        startedAt: startedAt ? new Date(startedAt) : null,
      }),
      null,
      1,
    );
    try {
      await Share.share({ message: json });
    } catch {
      setMessage("共有できませんでした。");
    }
  };

  const focusWeak = () => {
    update((r) => addFocusTopics(r, weakToFocus.map((a) => a.tag)));
    setFocused(`${weakToFocus.length}件の論点をスワイプ○×の重点にしました。`);
  };

  return (
    <View style={s.gap}>
      <Button label="‹ 科目一覧" variant="ghost" size="sm" onPress={onBack} style={s.alignStart} />
      <Heading>{resultHeadline(result)}</Heading>
      <Muted>
        {t.n < total
          ? `${total}問中${t.n}問の解答で採点しています。未解答の科目は結果に含まれません。`
          : `全${total}問を採点しました。解答時間は合計${Math.round(t.seconds / 60)}分です。`}
      </Muted>

      <Card>
        <View style={[ui.row, s.kpis]}>
          <Kpi label="総合 定着度" value={t.mastery ?? "–"} big />
          <Kpi label="正答率" value={t.n ? `${t.accuracy}%` : "–"} sub={t.n ? `${t.correct}/${t.n}` : undefined} />
          <Kpi label="思い込み" value={`${t.misconceptions}問`} sub="自信ありで不正解" />
        </View>
      </Card>

      <Text style={[s.section, { color: c.text }]}>科目別のパラメータ（定着度）</Text>
      <Card>
        {result.subjects.map((subject) => (
          <View key={subject.code} style={ui.row}>
            <Text style={[s.barLabel, { color: c.text }]} numberOfLines={1}>
              {subject.short}
            </Text>
            <ProgressBar
              value={subject.mastery ?? 0}
              color={subject.n && (subject.mastery ?? 0) < 50 ? c.danger : undefined}
            />
            <Text style={[s.barValue, { color: subject.n ? c.text : c.muted }]}>
              {subject.n ? subject.mastery : "未"}
            </Text>
            <Text style={[s.barValue, { color: c.muted }]}>
              {subject.n ? `${subject.accuracy}%` : ""}
            </Text>
          </View>
        ))}
      </Card>

      <Text style={[s.section, { color: c.text }]}>苦手な論点（優先して対策する順）</Text>
      <Muted>定着度の低い順。同点なら思い込みの多い順です。</Muted>
      <Card>
        <AreaList areas={showAllAreas ? result.weakAreas : result.weakAreas.slice(0, 8)} />
        {result.weakAreas.length > 8 && (
          <Button
            size="sm"
            variant="ghost"
            label={showAllAreas ? "上位8件だけ見る" : `全${result.weakAreas.length}論点を見る`}
            onPress={() => setShowAllAreas((v) => !v)}
          />
        )}
      </Card>
      {weakToFocus.length > 0 && (
        <Button
          label={`定着度50未満の${weakToFocus.length}論点を○×の重点にする`}
          onPress={focusWeak}
        />
      )}
      {focused && (
        <View style={ui.row}>
          <Muted style={s.flex}>{focused}</Muted>
          <Button size="sm" variant="ghost" label="○×へ" onPress={onOpenSwipe} />
        </View>
      )}
      <Button label="結果データ（JSON）を共有" onPress={shareJson} />
      {message && <Muted>{message}</Muted>}
      <Muted>結果データは学習計画づくりに使えます。共有シートで「コピー」してチャットに貼ってください。</Muted>

      <Text style={[s.section, { color: c.text }]}>解説</Text>
      {tagSubjects.map((subject) => (
        <View key={subject.code} style={s.gapSm}>
          <Text style={[s.subjectName, { color: c.text }]}>{subject.name}</Text>
          {diagnosisQuestions
            .filter((q) => q.subject === subject.code)
            .map((q) => (
              <ReviewItem key={q.id} question={q} answer={answers[q.id]} />
            ))}
        </View>
      ))}
    </View>
  );
}

function Kpi({
  label,
  value,
  sub,
  big,
}: {
  label: string;
  value: string | number;
  sub?: string;
  big?: boolean;
}) {
  const c = useColors();
  return (
    <View style={s.flex}>
      <Muted>{label}</Muted>
      <Text style={[big ? s.kpiBig : s.kpi, { color: big ? c.primary : c.text }]}>{value}</Text>
      {sub && <Muted>{sub}</Muted>}
    </View>
  );
}

function AreaList({ areas }: { areas: AreaScore[] }) {
  const c = useColors();
  return (
    <View>
      {areas.map((a) => (
        <View key={a.tag} style={[ui.row, s.areaRow, { borderColor: c.border }]}>
          <View style={s.flex}>
            <Text style={{ color: c.text }}>{a.name}</Text>
            <Muted>
              {a.subjectShort}
              {a.misconceptions > 0 ? `・思い込み${a.misconceptions}` : ""}
            </Muted>
          </View>
          <Text style={[s.barValue, { color: (a.mastery ?? 0) < 50 ? c.danger : c.text }]}>
            {a.mastery}
          </Text>
          <Text style={[s.barValue, { color: c.muted }]}>
            {a.correct}/{a.n}
          </Text>
        </View>
      ))}
    </View>
  );
}

function ReviewItem({
  question: q,
  answer,
}: {
  question: DiagnosisQuestion;
  answer: DiagnosisAnswer | undefined;
}) {
  const c = useColors();
  const order = choiceOrder(q.id);
  const ok = isCorrect(q, answer);
  const mine = !answer
    ? "未解答"
    : answer.choice === null
      ? "わからない"
      : `${CHOICE_KANA[order.indexOf(answer.choice)]}（${confidenceLabels[answer.confidence]}）`;
  const readAloud = () => {
    stopSpeaking();
    speak(`${q.question}　正解は、${q.options[q.answer]}。${q.explanation}`, READ_RATE);
  };
  return (
    <Card>
      <View style={[ui.row, s.between]}>
        <Muted>
          {q.id}・{topicTagName(q.tag)}
        </Muted>
        <Button size="sm" variant="ghost" label="読み上げ" onPress={readAloud} />
      </View>
      <Body>{q.question}</Body>
      <Text style={{ color: ok ? c.success : c.danger, fontWeight: "700" }}>
        {ok ? "正解" : "不正解"}
        <Text style={{ color: c.text, fontWeight: "400" }}>　あなた：{mine}</Text>
      </Text>
      <Body>
        正解：{CHOICE_KANA[order.indexOf(q.answer)]} {q.options[q.answer]}
      </Body>
      <View style={[s.explain, { backgroundColor: c.subtle }]}>
        <Body style={s.small}>{q.explanation}</Body>
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 48 },
  gap: { gap: 14 },
  gapSm: { gap: 8 },
  between: { justifyContent: "space-between" },
  alignStart: { alignSelf: "flex-start" },
  flex: { flex: 1 },
  question: { fontSize: 18, lineHeight: 28 },
  choices: { gap: 8 },
  choice: {
    flexDirection: "row",
    gap: 12,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    alignItems: "flex-start",
  },
  dashed: { borderStyle: "dashed" },
  kana: { fontWeight: "700", fontSize: 16 },
  choiceText: { flex: 1, fontSize: 16, lineHeight: 23 },
  mono: { fontFamily: "Menlo", fontSize: 13 },
  navRow: { paddingTop: 4 },
  small: { fontSize: 14, lineHeight: 22 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  subjectCard: { width: "48%", flexGrow: 1, borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  subjectName: { fontWeight: "700", fontSize: 15 },
  section: { fontSize: 17, fontWeight: "700", paddingTop: 6 },
  kpis: { alignItems: "flex-start" },
  kpi: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  kpiBig: { fontSize: 40, fontWeight: "800", fontVariant: ["tabular-nums"] },
  barLabel: { width: 64, fontSize: 14 },
  barValue: { width: 44, textAlign: "right", fontVariant: ["tabular-nums"], fontSize: 14 },
  areaRow: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  explain: { borderRadius: 10, padding: 12 },
});
