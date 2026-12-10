import { describe, expect, it } from "@jest/globals";
import {
  readDiagnosisAnswers,
  readFocusTags,
  readStartedAt,
  readSwipeFilter,
  readSwipeStats,
} from "@app/saved";

describe("readSwipeStats", () => {
  it("知っている問題の、形の正しい記録だけ残す", () => {
    const stats = readSwipeStats({
      "eco-0": { attempts: 3, correct: 2, streak: 1, lastCorrect: true },
      "eco-1": { attempts: 1, correct: 2, streak: 0, lastCorrect: true },
      "no-such": { attempts: 1, correct: 1, streak: 1, lastCorrect: true },
      "eco-2": { attempts: -1, correct: 0, streak: 0, lastCorrect: null },
    });
    expect(stats).toEqual({ "eco-0": { attempts: 3, correct: 2, streak: 1, lastCorrect: true } });
  });

  it("記録が無いか壊れていれば空", () => {
    expect(readSwipeStats(undefined)).toEqual({});
    expect(readSwipeStats([1, 2])).toEqual({});
  });
});

describe("readFocusTags", () => {
  it("知っている論点タグだけを重複なく残す", () => {
    expect(readFocusTags(["FIN.fin-inv", "FIN.fin-inv", "XX.nope", 3])).toEqual(["FIN.fin-inv"]);
  });
});

describe("readSwipeFilter", () => {
  it("知らない科目・モードは既定に戻す", () => {
    expect(readSwipeFilter({ subject: "FIN", mode: "miss" })).toEqual({
      subject: "FIN",
      mode: "miss",
    });
    expect(readSwipeFilter({ subject: "ZZZ", mode: "fast" })).toEqual({
      subject: "all",
      mode: "weak",
    });
    expect(readSwipeFilter(null)).toEqual({ subject: "all", mode: "weak" });
  });
});

describe("readDiagnosisAnswers", () => {
  it("選択肢と自信の組み合わせが正しい解答だけ残す", () => {
    const answers = readDiagnosisAnswers({
      "ECO-01": { questionId: "ECO-01", choice: 1, confidence: "SURE", seconds: 12 },
      "ECO-02": { questionId: "ECO-02", choice: null, confidence: "SURE", seconds: 5 },
      "ECO-03": { questionId: "ECO-03", choice: null, confidence: "NONE", seconds: 5 },
      "ZZZ-01": { questionId: "ZZZ-01", choice: 0, confidence: "GUESS", seconds: 1 },
    });
    expect(Object.keys(answers).sort()).toEqual(["ECO-01", "ECO-03"]);
  });
});

describe("readStartedAt", () => {
  it("日時として読める文字列だけ通す", () => {
    expect(readStartedAt("2026-12-10T10:00:00.000Z")).toBe("2026-12-10T10:00:00.000Z");
    expect(readStartedAt("yesterday")).toBeNull();
    expect(readStartedAt(3)).toBeNull();
  });
});

describe("readSwipeFilter（継承プロパティ）", () => {
  it("toString などのモード名は受け付けない", () => {
    expect(readSwipeFilter({ mode: "toString" }).mode).toBe("weak");
  });
});
