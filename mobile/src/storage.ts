// 記録は端末の中だけに置く（サイトとは同期しない）。
// 同じキーを複数の画面で使っても食い違わないよう、値はキーごとに1つだけ持って配る
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useSyncExternalStore } from "react";

export const keys = {
  swipeStats: "swipe/stats",
  swipeFocus: "swipe/focus",
  swipeFilter: "swipe/filter",
  diagnosisAnswers: "diagnosis/answers",
  diagnosisStartedAt: "diagnosis/started-at",
} as const;

type Entry = { value: unknown; loaded: boolean; ready: Promise<void>; listeners: Set<() => void> };
const entries = new Map<string, Entry>();

function entry(key: string, read: (raw: unknown) => unknown): Entry {
  const found = entries.get(key);
  if (found) return found;
  const e: Entry = {
    value: read(undefined),
    loaded: false,
    ready: Promise.resolve(),
    listeners: new Set(),
  };
  e.ready = AsyncStorage.getItem(key)
    .then((text) => {
      if (text) e.value = read(JSON.parse(text));
    })
    .catch(() => {
      // 読めない記録は無かったことにして、新しく始める
    })
    .finally(() => {
      e.loaded = true;
      e.listeners.forEach((l) => l());
    });
  entries.set(key, e);
  return e;
}

// 書き込みは1本ずつ順に行う（後から書いた値が先に終わって古い値で上書きされないように）
let queue: Promise<unknown> = Promise.resolve();

function write(key: string, e: Entry, value: unknown) {
  e.value = value;
  e.listeners.forEach((l) => l());
  const text = JSON.stringify(value);
  queue = queue
    .then(() => AsyncStorage.setItem(key, text))
    .catch((error) => console.warn(`記録を保存できませんでした（${key}）`, error));
}

export function useSaved<T>(key: string, read: (raw: unknown) => T) {
  const e = entry(key, read);
  const subscribe = useCallback(
    (l: () => void) => {
      e.listeners.add(l);
      return () => e.listeners.delete(l);
    },
    [e],
  );
  const value = useSyncExternalStore(subscribe, () => e.value as T);
  const loaded = useSyncExternalStore(subscribe, () => e.loaded);

  const save = useCallback(
    (next: T | ((cur: T) => T)) => {
      const apply = () =>
        write(key, e, typeof next === "function" ? (next as (cur: T) => T)(e.value as T) : next);
      // 読み終わる前の更新は、読んだ値に重ねる（保存済みの記録を空で上書きしない）
      if (e.loaded) apply();
      else void e.ready.then(apply);
    },
    [e, key],
  );

  return [value, save, loaded] as const;
}
