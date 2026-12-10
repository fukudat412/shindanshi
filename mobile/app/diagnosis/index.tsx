// 実力診断模試の入口。科目を選んで解く。途中でやめても続きから
import { Link, router } from "expo-router";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import { tagSubjects } from "@/lib/topic-tags";
import { readDiagnosisAnswers, readStartedAt } from "@app/saved";
import { keys, useSaved } from "@app/storage";
import { usePalette } from "@app/theme";
import { TextButton } from "@app/ui";

export default function DiagnosisHome() {
  const c = usePalette();
  const [answers, setAnswers] = useSaved(keys.diagnosisAnswers, readDiagnosisAnswers);
  const [, setStartedAt] = useSaved(keys.diagnosisStartedAt, readStartedAt);
  const done = Object.keys(answers).length;
  const total = diagnosisQuestions.length;

  const reset = () =>
    Alert.alert("解答を消しますか", "模試の解答がすべて消えます。元に戻せません。", [
      { text: "やめる", style: "cancel" },
      {
        text: "消す",
        style: "destructive",
        onPress: () => {
          setAnswers({});
          setStartedAt(null);
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={s.page}>
      <Text style={[s.lead, { color: c.text }]}>
        1次試験7科目×8問＝{total}
        問。答えを選んだら、自信の度合いも選びます。知らない問題は「わからない」を押してください。勘で当たった問題を得意と数えないためです。
      </Text>

      <View style={s.grid}>
        {tagSubjects.map((sub) => {
          const qs = diagnosisQuestions.filter((q) => q.subject === sub.code);
          const n = qs.filter((q) => answers[q.id]).length;
          return (
            <Pressable
              key={sub.code}
              onPress={() =>
                router.push({ pathname: "/diagnosis/[subject]", params: { subject: sub.code } })
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                s.tile,
                { backgroundColor: c.card, borderColor: c.line, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={[s.tileName, { color: c.text }]}>{sub.name}</Text>
              <Text style={[s.tileCount, { color: c.sub }]}>
                {n} / {qs.length} 問
              </Text>
              <View style={[s.track, { backgroundColor: c.muted }]}>
                <View
                  style={[
                    s.fill,
                    { width: `${(n / qs.length) * 100}%`, backgroundColor: c.primary },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() =>
          router.push({ pathname: "/diagnosis/[subject]", params: { subject: "all" } })
        }
        accessibilityRole="button"
        style={[s.primary, { backgroundColor: c.primary }]}
      >
        <Text style={[s.primaryText, { color: c.onPrimary }]}>
          {done === 0 ? "最初から通して解く" : done < total ? "続きから解く" : "もう一度見直す"}
        </Text>
      </Pressable>

      <View style={s.tools}>
        {done > 0 && (
          <Link
            href="/diagnosis/result"
            style={{ color: c.primary, fontSize: 15, paddingVertical: 8 }}
          >
            {done < total ? `ここまでの採点を見る（${done}問）` : "採点結果を見る"}
          </Link>
        )}
        {done > 0 && <TextButton label="解答を消す" tone="danger" onPress={reset} />}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 16, paddingBottom: 40 },
  lead: { fontSize: 15, lineHeight: 23 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { width: "48.5%", flexGrow: 1, borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  tileName: { fontSize: 15, fontWeight: "700" },
  tileCount: { fontSize: 13, fontVariant: ["tabular-nums"] },
  track: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: 6 },
  primary: { height: 54, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  primaryText: { fontSize: 17, fontWeight: "700" },
  tools: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12 },
});
