// スワイプ○×の記録。科目ごとの正答率、苦手な論点、重点、結果のコピーと消去
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { swipeQuestions } from "@/lib/swipe/questions";
import { subjectAccuracies, swipeResultText, weakTopics } from "@/lib/swipe/selection";
import { topicTagName } from "@/lib/topic-tags";
import { readFocusTags, readSwipeStats } from "@app/saved";
import { keys, useSaved } from "@app/storage";
import { usePalette } from "@app/theme";
import { Bar, CopyButton, Section, TextButton } from "@app/ui";

export default function SwipeStats() {
  const c = usePalette();
  const [stats, setStats] = useSaved(keys.swipeStats, readSwipeStats);
  const [focus, setFocus] = useSaved(keys.swipeFocus, readFocusTags);
  const weak = weakTopics(swipeQuestions, stats);

  const reset = () =>
    Alert.alert("記録を消しますか", "回答の記録と重点がすべて消えます。元に戻せません。", [
      { text: "やめる", style: "cancel" },
      {
        text: "消す",
        style: "destructive",
        onPress: () => {
          setStats({});
          setFocus([]);
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={s.page}>
      <Section title="科目ごとの正答率" note="6割未満は赤で表示します。">
        {subjectAccuracies(swipeQuestions, stats).map((a) => (
          <Bar key={a.code} label={a.name} value={a.accuracy} />
        ))}
      </Section>

      <Section title="苦手な論点" note="同じ論点に2回以上答えると、正答率の低い順に並びます。">
        {weak.length ? (
          weak.map((t) => (
            <Bar key={t.tag} label={t.name} value={t.accuracy} note={`${t.attempts}回`} stacked />
          ))
        ) : (
          <Text style={[s.none, { color: c.sub }]}>まだありません。</Text>
        )}
      </Section>

      <Section
        title="重点の論点"
        note="問題カードの ☆ で付け外しできます。重点の論点は多めに出ます。"
      >
        {focus.length ? (
          focus.map((tag) => (
            <View key={tag} style={s.focusRow}>
              <Text style={[s.focusName, { color: c.text }]}>{topicTagName(tag)}</Text>
              <TextButton
                label="外す"
                onPress={() => setFocus((cur) => cur.filter((t) => t !== tag))}
              />
            </View>
          ))
        ) : (
          <Text style={[s.none, { color: c.sub }]}>まだありません。</Text>
        )}
      </Section>

      <View style={s.tools}>
        <CopyButton
          label="結果をコピー"
          text={() => swipeResultText(swipeQuestions, stats, focus)}
        />
        <TextButton label="記録を消す" tone="danger" onPress={reset} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 40 },
  none: { fontSize: 14 },
  focusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  focusName: { fontSize: 15, flex: 1 },
  tools: { flexDirection: "row", gap: 24, paddingHorizontal: 4 },
});
