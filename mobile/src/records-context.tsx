// 解答記録を画面に配る。変更は reducer（records.ts の関数）で作り、作ったらすぐ端末に保存する
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AppRecords } from "./records";
import { loadRecords, saveRecords } from "./storage";

type RecordsContextValue = {
  records: AppRecords;
  update: (change: (records: AppRecords) => AppRecords) => void;
  /** 保存に失敗したときの知らせ */
  saveError: string | null;
};

const RecordsContext = createContext<RecordsContextValue | null>(null);

export function RecordsProvider({
  children,
  fallback,
}: {
  children: ReactNode;
  /** 読み込み中（読み込めなかったときはその知らせ）に出すもの */
  fallback: (loadError: string | null) => ReactNode;
}) {
  const [records, setRecords] = useState<AppRecords | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const latest = useRef<AppRecords | null>(null);
  // 保存は順番に行う（後の変更が先の変更に上書きされないように）
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    loadRecords()
      .catch(() => {
        // 空の記録で始めると、次の保存で端末の記録を上書きしてしまうので、ここで止める
        setLoadError("記録を読み込めませんでした。端末の記録を消さないよう、ここで止めています。");
        return null;
      })
      .then((loaded) => {
        if (!active || !loaded) return;
        latest.current = loaded;
        setRecords(loaded);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = useCallback((change: (records: AppRecords) => AppRecords) => {
    const current = latest.current;
    if (!current) return;
    const next = change(current);
    if (next === current) return;
    latest.current = next;
    setRecords(next);
    saving.current = saving.current
      .then(() => saveRecords(next))
      .then(
        () => setSaveError(null),
        () => setSaveError("記録を保存できませんでした。"),
      );
  }, []);

  if (!records) return <>{fallback(loadError)}</>;
  return (
    <RecordsContext.Provider value={{ records, update, saveError }}>{children}</RecordsContext.Provider>
  );
}

export function useRecords(): RecordsContextValue {
  const value = useContext(RecordsContext);
  if (!value) throw new Error("useRecords は RecordsProvider の中で使う");
  return value;
}
