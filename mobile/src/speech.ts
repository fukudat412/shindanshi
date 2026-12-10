// 日本語の読み上げ（iOS の AVSpeechSynthesizer）。記号の読み替えはサイトと同じ toSpeechText を使う
import * as Speech from "expo-speech";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { toSpeechText } from "@/lib/speech";

let voiceId: string | undefined;

// 消音スイッチがオンでも読み上げ、画面を消しても音を止めない設定にする。
// 日本語の声は、高品質（Enhanced）が入っていればそれを使う
export async function setupSpeech(): Promise<void> {
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: "mixWithOthers",
  });
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const ja = voices.filter((v) => /^ja/i.test(v.language));
    voiceId = (ja.find((v) => v.quality === Speech.VoiceQuality.Enhanced) ?? ja[0])?.identifier;
  } catch {
    voiceId = undefined;
  }
}

// 読み終えたら（止めたとき以外。失敗したときも）onEnd を呼ぶ。rate はサイトと同じ値（1 が標準）
export function speak(text: string, rate: number, onEnd?: () => void): void {
  Speech.speak(toSpeechText(text), {
    language: "ja-JP",
    voice: voiceId,
    rate,
    onDone: () => onEnd?.(),
    onError: () => onEnd?.(),
  });
}

export function stopSpeaking(): void {
  void Speech.stop();
}

// 聞き流しの「間」（問題のあとの3秒など）は読み上げが止まっているので、そのままだと
// 画面を消したときに iOS がアプリを止めてしまう。聞き流しのあいだは無音をループ再生して保つ
let keepAlive: AudioPlayer | null = null;

export function startKeepAlive(): void {
  if (!keepAlive) {
    keepAlive = createAudioPlayer(require("../assets/silence.wav"));
    keepAlive.loop = true;
  }
  keepAlive.play();
}

export function stopKeepAlive(): void {
  keepAlive?.pause();
}
