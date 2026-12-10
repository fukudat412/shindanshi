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

type Entry = { value: unknown; loaded: boolean; listeners: Set<() => void> };
const entries = new Map<string, Entry>();

function entry(key: string, read: (raw: unknown) => unknown): Entry {
  let e = entries.get(key);
  if (!e) {
    const created: Entry = { value: read(undefined), loaded: false, listeners: new Set() };
    entries.set(key, created);
    AsyncStorage.getItem(key)
      .then((text) => {
        // 読み終わる前に書かれていたら、書いた値を優先する
        if (text && !created.loaded) created.value = read(JSON.parse(text));
      })
      .catch(() => {
        // 読めない記録は無かったことにして、新しく始める
      })
      .finally(() => {
        created.loaded = true;
        created.listeners.forEach((l) => l());
      });
    e = created;
  }
  return e;
}

function write(key: string, e: Entry, value: unknown) {
  e.value = value;
  e.loaded = true;
  e.listeners.forEach((l) => l());
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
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
    (next: T | ((cur: T) => T)) =>
      write(key, e, typeof next === "function" ? (next as (cur: T) => T)(e.value as T) : next),
    [e, key],
  );

  return [value, save, loaded] as const;
}
