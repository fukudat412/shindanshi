// 読み上げ（Web Speech API）に渡す前の整形。記号を読みやすい言葉にする
export function toSpeechText(text: string): string {
  return text
    .replace(/○/g, "マル")
    .replace(/×/g, "バツ")
    .replace(/→/g, "、")
    .replace(/÷/g, "わる")
    .replace(/√/g, "ルート");
}

export const speechRates = [
  { value: 0.9, label: "ゆっくり" },
  { value: 1.1, label: "ふつう" },
  { value: 1.4, label: "はやめ" },
  { value: 1.7, label: "倍速" },
] as const;
