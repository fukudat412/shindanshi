import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { usePalette } from "@app/theme";

export default function RootLayout() {
  const c = usePalette();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.primary,
          headerTitleStyle: { color: c.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: "診断士" }} />
        <Stack.Screen name="swipe" options={{ title: "スワイプ○×" }} />
        <Stack.Screen
          name="swipe-stats"
          options={{ title: "あなたのパラメータ", presentation: "modal" }}
        />
        <Stack.Screen name="diagnosis/index" options={{ title: "実力診断模試" }} />
        <Stack.Screen name="diagnosis/[subject]" options={{ title: "" }} />
        <Stack.Screen name="diagnosis/result" options={{ title: "採点結果" }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
