// 入口。2つの道具と、それぞれの進み具合
import { router, type Href } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import { swipeQuestions } from "@/lib/swipe/questions";
import { keys, useSaved } from "@app/storage";
import { readDiagnosisAnswers, readSwipeStats } from "@app/saved";
import { usePalette } from "@app/theme";

export default function Home() {
  const c = usePalette();
  const [stats] = useSaved(keys.swipeStats, readSwipeStats);
  const [answers] = useSaved(keys.diagnosisAnswers, readDiagnosisAnswers);
  const attempts = Object.values(stats).reduce((n, s) => n + s.attempts, 0);
  const done = Object.keys(answers).length;

  return (
    <ScrollView contentContainerStyle={s.page}>
      <Entry
        href="/swipe"
        title="スワイプ○×"
        body="右にスワイプで○、左で×。苦手な論点ほど多く出ます。"
        meta={attempts ? `これまで ${attempts} 回答えました` : `${swipeQuestions.length} 問`}
      />
      <Entry
        href="/diagnosis"
        title="実力診断模試"
        body="7科目の4択で、得意と苦手を論点ごとに数値にします。"
        meta={`${done} / ${diagnosisQuestions.length} 問 解答済み`}
      />
      <Text style={[s.note, { color: c.sub }]}>
        記録はこの iPhone の中にだけ残ります。サイトの記録とは別です。
      </Text>
    </ScrollView>
  );
}

function Entry({
  href,
  title,
  body,
  meta,
}: {
  href: Href;
  title: string;
  body: string;
  meta: string;
}) {
  const c = usePalette();
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="link"
      style={({ pressed }) => [
        s.entry,
        { backgroundColor: c.card, borderColor: c.line, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[s.title, { color: c.text }]}>{title}</Text>
      <Text style={[s.body, { color: c.sub }]}>{body}</Text>
      <View style={[s.metaWrap, { backgroundColor: c.muted }]}>
        <Text style={[s.meta, { color: c.primary }]}>{meta}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 14 },
  entry: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 8 },
  title: { fontSize: 22, fontWeight: "700" },
  body: { fontSize: 15, lineHeight: 22 },
  metaWrap: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  meta: { fontSize: 13, fontWeight: "600" },
  note: { fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
});
