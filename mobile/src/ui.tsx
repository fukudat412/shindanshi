// 画面で使い回す小さな部品
import * as Clipboard from "expo-clipboard";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { usePalette } from "@app/theme";

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        s.chip,
        {
          borderColor: selected ? c.primary : c.line,
          backgroundColor: selected ? c.primary : c.card,
        },
      ]}
    >
      <Text style={[s.chipText, { color: selected ? c.onPrimary : c.text }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
      {children}
    </ScrollView>
  );
}

// 正答率などの横棒。value が null（未回答）なら薄い棒だけ。長い名前は stacked で棒の上に置く
export function Bar({
  label,
  value,
  note,
  stacked,
}: {
  label: string;
  value: number | null;
  note?: string;
  stacked?: boolean;
}) {
  const c = usePalette();
  const low = value !== null && value < 60;
  const name = (
    <Text
      style={[stacked ? s.barLabelStacked : s.barLabel, { color: c.text }]}
      numberOfLines={stacked ? 2 : 1}
    >
      {label}
    </Text>
  );
  return (
    <View>
      {stacked && name}
      <View style={s.barRow}>
        {!stacked && name}
        <View style={[s.barTrack, { backgroundColor: c.muted }]}>
          {value !== null && (
            <View
              style={[
                s.barFill,
                { width: `${value}%`, backgroundColor: low ? c.wrong : c.primary },
              ]}
            />
          )}
        </View>
        <Text style={[s.barValue, { color: low ? c.wrong : c.sub }]}>
          {value === null ? "未" : `${value}%`}
          {note ? ` ${note}` : ""}
        </Text>
      </View>
    </View>
  );
}

// 見出しつきの白い囲み
export function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  const c = usePalette();
  return (
    <View style={[s.section, { backgroundColor: c.card, borderColor: c.line }]}>
      <Text style={[s.sectionTitle, { color: c.text }]}>{title}</Text>
      {note && <Text style={[s.sectionNote, { color: c.sub }]}>{note}</Text>}
      <View style={s.sectionBody}>{children}</View>
    </View>
  );
}

export function TextButton({
  label,
  onPress,
  tone = "plain",
}: {
  label: string;
  onPress: () => void;
  tone?: "plain" | "danger";
}) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={s.textButton}>
      <Text style={{ color: tone === "danger" ? c.wrong : c.primary, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

// 結果をクリップボードに写す。写したらその下に一言出す
export function CopyButton({ label, text }: { label: string; text: () => string }) {
  const c = usePalette();
  const [done, setDone] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(text());
    setDone(true);
  };
  return (
    <View>
      <TextButton label={label} onPress={copy} />
      {done && (
        <Text style={[s.copied, { color: c.sub }]}>
          コピーしました。チャットに貼れば学習計画に反映できます。
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: { gap: 8, paddingHorizontal: 16 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipText: { fontSize: 14, fontWeight: "600" },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5 },
  barLabel: { width: 112, fontSize: 14 },
  barLabelStacked: { fontSize: 14, marginTop: 6 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  barValue: { minWidth: 44, textAlign: "right", fontSize: 13, fontVariant: ["tabular-nums"] },
  textButton: { paddingVertical: 8 },
  copied: { fontSize: 13 },
  section: { borderWidth: 1, borderRadius: 16, padding: 16 },
  sectionTitle: { fontSize: 17, fontWeight: "700" },
  sectionNote: { fontSize: 13, lineHeight: 19, marginTop: 4 },
  sectionBody: { marginTop: 10 },
});
