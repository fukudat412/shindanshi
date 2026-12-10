// 模試の採点。定着度・正答率・思い込みと、科目別・苦手な論点。結果データはコピーして計画づくりに使う
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import { buildResultJson, computeDiagnosisResult, resultHeadline } from "@/lib/diagnosis/scoring";
import { readDiagnosisAnswers, readStartedAt } from "@app/saved";
import { keys, useSaved } from "@app/storage";
import { usePalette } from "@app/theme";
import { Bar, CopyButton, Section } from "@app/ui";

export default function DiagnosisResult() {
  const c = usePalette();
  const [answers] = useSaved(keys.diagnosisAnswers, readDiagnosisAnswers);
  const [startedAt] = useSaved(keys.diagnosisStartedAt, readStartedAt);
  const result = computeDiagnosisResult(diagnosisQuestions, answers);
  const t = result.total;
  const total = diagnosisQuestions.length;
  const headline = resultHeadline(result);

  const resultJson = () =>
    JSON.stringify(
      buildResultJson(diagnosisQuestions, answers, result, {
        takenAt: new Date(),
        startedAt: startedAt ? new Date(startedAt) : null,
      }),
      null,
      2,
    );

  return (
    <ScrollView contentContainerStyle={s.page}>
      {headline !== "採点結果" && <Text style={[s.headline, { color: c.text }]}>{headline}</Text>}
      <Text style={[s.sub, { color: c.sub }]}>
        {t.n < total
          ? `${total}問中 ${t.n}問を採点しました。残りを解くと科目の比較が正確になります。`
          : `全${total}問を採点しました。解答時間は合計${Math.round(t.seconds / 60)}分です。`}
      </Text>

      <View style={s.kpis}>
        <Kpi label="定着度" value={t.mastery === null ? "–" : String(t.mastery)} big />
        <Kpi
          label="正答率"
          value={t.n ? `${t.accuracy}%` : "–"}
          note={t.n ? `${t.correct}/${t.n}` : undefined}
        />
        <Kpi label="思い込み" value={`${t.misconceptions}問`} note="自信ありで不正解" />
      </View>

      <Section title="科目別の定着度">
        {result.subjects.map((sub) => (
          <Bar
            key={sub.code}
            label={sub.name}
            value={sub.mastery}
            note={sub.n ? `${sub.n}/${sub.of}` : undefined}
          />
        ))}
      </Section>

      <Section
        title="苦手な論点（優先して対策する順）"
        note="定着度の低い順。同点なら思い込みの多い順です。"
      >
        {result.weakAreas.slice(0, 8).map((a) => (
          <Bar
            key={a.tag}
            label={`${a.subjectShort}・${a.name}`}
            value={a.mastery}
            stacked
            note={a.misconceptions ? `思込${a.misconceptions}` : undefined}
          />
        ))}
      </Section>

      <CopyButton label="結果データをコピー" text={resultJson} />
    </ScrollView>
  );
}

function Kpi({
  label,
  value,
  note,
  big,
}: {
  label: string;
  value: string;
  note?: string;
  big?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={[s.kpi, { backgroundColor: c.card, borderColor: c.line }]}>
      <Text style={[s.kpiLabel, { color: c.sub }]}>{label}</Text>
      <Text style={[big ? s.kpiBig : s.kpiValue, { color: big ? c.primary : c.text }]}>
        {value}
      </Text>
      {note && <Text style={[s.kpiNote, { color: c.sub }]}>{note}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 40 },
  headline: { fontSize: 20, lineHeight: 29, fontWeight: "700" },
  sub: { fontSize: 14, lineHeight: 21 },
  kpis: { flexDirection: "row", gap: 8 },
  kpi: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 12, gap: 2 },
  kpiLabel: { fontSize: 12 },
  kpiBig: { fontSize: 32, fontWeight: "800", fontVariant: ["tabular-nums"] },
  kpiValue: { fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"], marginTop: 6 },
  kpiNote: { fontSize: 11 },
});
