// 自分用の診断士アプリ。実力診断模試とスワイプ○×の2つの画面を下のタブで切り替える
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { RecordsProvider } from "./src/records-context";
import { DiagnosisScreen } from "./src/screens/DiagnosisScreen";
import { SwipeScreen } from "./src/screens/SwipeScreen";
import { setupSpeech } from "./src/speech";
import { Muted, useColors } from "./src/components/ui";

type Tab = "swipe" | "diagnosis";

const TABS: { key: Tab; label: string }[] = [
  { key: "swipe", label: "○×" },
  { key: "diagnosis", label: "模試" },
];

export default function App() {
  const c = useColors();
  const [tab, setTab] = useState<Tab>("swipe");

  useEffect(() => {
    setupSpeech().catch(() => {
      // 読み上げの設定に失敗しても、問題は解ける
    });
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <SafeAreaView style={[s.root, { backgroundColor: c.background }]} edges={["top", "left", "right"]}>
        <RecordsProvider
          fallback={(error) => (
            <View style={s.loading}>
              {error ? <Muted>{error}</Muted> : <ActivityIndicator />}
            </View>
          )}
        >
          {/* 切り替えても解いている途中の状態が消えないよう、両方の画面を置いたままにする */}
          <View style={[s.root, tab !== "swipe" && s.hidden]}>
            <SwipeScreen />
          </View>
          <View style={[s.root, tab !== "diagnosis" && s.hidden]}>
            <DiagnosisScreen onOpenSwipe={() => setTab("swipe")} />
          </View>
        </RecordsProvider>
      </SafeAreaView>
      <SafeAreaView edges={["bottom"]} style={[s.tabBar, { backgroundColor: c.card, borderColor: c.border }]}>
        <View style={s.tabs} accessibilityRole="tablist">
          {TABS.map((t) => (
            <Pressable
              key={t.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t.key }}
              onPress={() => setTab(t.key)}
              style={s.tab}
            >
              <Text style={[s.tabText, { color: tab === t.key ? c.primary : c.muted }]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  hidden: { display: "none" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  tabBar: { borderTopWidth: StyleSheet.hairlineWidth },
  tabs: { flexDirection: "row" },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { fontSize: 16, fontWeight: "700" },
});
