// サイト（src/app/globals.css）と同じ緑系の配色。端末の表示モードに合わせる
import { useColorScheme } from "react-native";

const light = {
  bg: "#fafdfa",
  card: "#ffffff",
  text: "#101810",
  sub: "#596859",
  line: "#d6e2d6",
  muted: "#eef4ee",
  primary: "#006911",
  onPrimary: "#fafdfa",
  wrong: "#d1000a",
};

export type Palette = typeof light;

const dark: Palette = {
  bg: "#080b08",
  card: "#0f130f",
  text: "#f8fbf8",
  sub: "#849484",
  line: "#283128",
  muted: "#1c241c",
  primary: "#4aa651",
  onPrimary: "#080b08",
  wrong: "#ff6467",
};

export function usePalette(): Palette {
  return useColorScheme() === "dark" ? dark : light;
}
