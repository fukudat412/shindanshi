// 画面で共通に使う見た目の部品。ライト／ダークは端末の設定に合わせる
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

const light = {
  background: "#f5f5f7",
  card: "#ffffff",
  text: "#111827",
  muted: "#6b7280",
  border: "#e5e7eb",
  subtle: "#f3f4f6",
  primary: "#2563eb",
  primaryText: "#ffffff",
  danger: "#dc2626",
  success: "#16a34a",
};

const dark: typeof light = {
  background: "#0b0b0f",
  card: "#18181b",
  text: "#f4f4f5",
  muted: "#a1a1aa",
  border: "#2e2e33",
  subtle: "#232328",
  primary: "#60a5fa",
  primaryText: "#0b0b0f",
  danger: "#f87171",
  success: "#4ade80",
};

export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}

type ButtonVariant = "primary" | "outline" | "ghost" | "danger";

export function Button({
  label,
  onPress,
  variant = "outline",
  disabled,
  selected,
  size = "md",
  color,
  style,
  textStyle,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** 切り替えボタンで選ばれている */
  selected?: boolean;
  size?: "sm" | "md" | "lg";
  /** outline の枠と文字の色を変える */
  color?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const filled = variant === "primary" || variant === "danger" || selected;
  const tint = variant === "danger" ? c.danger : (color ?? c.primary);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      style={({ pressed }) => [
        styles.button,
        size === "sm" && styles.buttonSm,
        size === "lg" && styles.buttonLg,
        filled
          ? { backgroundColor: tint, borderColor: tint }
          : variant === "ghost"
            ? { backgroundColor: "transparent", borderColor: "transparent" }
            : { backgroundColor: c.card, borderColor: color ?? c.border },
        pressed && { opacity: 0.6 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          size === "sm" && styles.buttonTextSm,
          { color: filled ? c.primaryText : variant === "ghost" ? c.muted : (color ?? c.text) },
          textStyle,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, style]}>
      {children}
    </View>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const c = useColors();
  const width = `${Math.max(0, Math.min(100, value))}%` as const;
  return (
    <View style={[styles.track, { backgroundColor: c.subtle }]}>
      <View style={[styles.fill, { width, backgroundColor: color ?? c.primary }]} />
    </View>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  const c = useColors();
  return <Text style={[styles.heading, { color: c.text }]}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <Text style={[styles.muted, { color: c.muted }, style]}>{children}</Text>;
}

export function Body({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return <Text style={[styles.body, { color: c.text }, style]}>{children}</Text>;
}

export const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonSm: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8 },
  buttonLg: { minHeight: 60, borderRadius: 14 },
  buttonText: { fontSize: 16, fontWeight: "600" },
  buttonTextSm: { fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  track: { height: 8, borderRadius: 4, overflow: "hidden", flex: 1 },
  fill: { height: 8, borderRadius: 4 },
  heading: { fontSize: 20, fontWeight: "700" },
  muted: { fontSize: 13, lineHeight: 19 },
  body: { fontSize: 16, lineHeight: 25 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
