"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { toSpeechText } from "@/lib/speech";

function subscribeNothing() {
  return () => {};
}

// 日本語の読み上げ。非対応のブラウザでは supported が false になり、speak は何もしない
export function useSpeech(rate: number) {
  const supported = useSyncExternalStore(
    subscribeNothing,
    () => "speechSynthesis" in window,
    () => false,
  );
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const pickVoice = () => {
      const voices = synth.getVoices();
      voiceRef.current =
        voices.find((v) => /ja[-_]JP/i.test(v.lang)) ??
        voices.find((v) => /^ja/i.test(v.lang)) ??
        null;
    };
    pickVoice();
    synth.addEventListener("voiceschanged", pickVoice);
    return () => {
      synth.removeEventListener("voiceschanged", pickVoice);
      synth.cancel();
    };
  }, [supported]);

  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  // 読み終えたら（失敗したときも）onEnd を呼ぶ
  const speak = useCallback(
    (text: string, onEnd?: () => void) => {
      if (!supported) {
        onEnd?.();
        return;
      }
      try {
        const u = new SpeechSynthesisUtterance(toSpeechText(text));
        u.lang = "ja-JP";
        if (voiceRef.current) u.voice = voiceRef.current;
        u.rate = rate;
        u.onend = () => onEnd?.();
        u.onerror = () => onEnd?.();
        window.speechSynthesis.speak(u);
      } catch {
        onEnd?.();
      }
    },
    [supported, rate],
  );

  return { supported, speak, stop };
}
