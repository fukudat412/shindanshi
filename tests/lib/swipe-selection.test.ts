import { describe, expect, it } from "vitest";
import { swipeQuestions, type SwipeQuestion } from "@/lib/swipe/questions";
import {
  applySwipeAnswer,
  inPool,
  pickSequential,
  pickWeighted,
  questionWeight,
  subjectAccuracies,
  swipeResultText,
  weakTopics,
  type SwipeStatMap,
} from "@/lib/swipe/selection";

const sq = (id: string, tag = "FIN.fin-inv"): SwipeQuestion => ({
  id,
  subject: "FIN",
  label: "見出し",
  tag,
  statement: "記述",
  answer: true,
  explanation: "解説",
});

describe("スワイプ○×の出題", () => {
  it("T-020 AC3 回答で回数・正解数・連続正解・直前の正誤が更新される", () => {
    const a = applySwipeAnswer(undefined, true);
    expect(a).toEqual({ attempts: 1, correct: 1, streak: 1, lastCorrect: true });
    const b = applySwipeAnswer(applySwipeAnswer(a, true), false);
    expect(b).toEqual({ attempts: 3, correct: 2, streak: 0, lastCorrect: false });
  });

  it("T-020 AC3 苦手優先の重み: 未回答2、誤答率で増え、3連続正解で下がり、重点で2.2倍", () => {
    const x = sq("x");
    const qs = [x];
    expect(questionWeight(x, qs, {}, [])).toBe(2);
    expect(questionWeight(x, qs, {}, ["FIN.fin-inv"])).toBeCloseTo(4.4);
    // 1回正解: 誤答率 (0+1)/(1+2)
    const once: SwipeStatMap = { x: { attempts: 1, correct: 1, streak: 1, lastCorrect: true } };
    expect(questionWeight(x, qs, once, [])).toBeCloseTo(0.3 + 4 / 3);
    const streak: SwipeStatMap = { x: { attempts: 3, correct: 3, streak: 3, lastCorrect: true } };
    expect(questionWeight(x, qs, streak, [])).toBeCloseTo((0.3 + 4 * (1 / 5)) * 0.35);
    // 論点の正答率が6割未満なら1.6倍
    const weak: SwipeStatMap = { x: { attempts: 2, correct: 0, streak: 0, lastCorrect: false } };
    expect(questionWeight(x, qs, weak, [])).toBeCloseTo((0.3 + 4 * (3 / 4)) * 1.6);
  });

  it("T-020 AC3 重み付き出題は乱数で決まり、直近5問を避ける", () => {
    const pool = ["a", "b", "c", "d", "e", "f", "g"].map((id) => sq(id));
    const recent = ["a", "b", "c", "d", "e"];
    expect(pickWeighted(pool, pool, {}, [], recent, () => 0)?.id).toBe("f");
    expect(pickWeighted(pool, pool, {}, [], recent, () => 0.99)?.id).toBe("g");
    expect(pickWeighted([], pool, {}, [], [], () => 0)).toBeNull();
  });

  it("T-020 AC3 間違いだけモードは直前に間違えた問題だけ、科目でも絞れる", () => {
    const stats: SwipeStatMap = {
      "fin-16": { attempts: 1, correct: 0, streak: 0, lastCorrect: false },
      "eco-0": { attempts: 2, correct: 1, streak: 1, lastCorrect: true },
    };
    const miss = swipeQuestions.filter((q) => inPool(q, { subject: "all", mode: "miss" }, stats));
    expect(miss.map((q) => q.id)).toEqual(["fin-16"]);
    const eco = swipeQuestions.filter((q) => inPool(q, { subject: "ECO", mode: "weak" }, stats));
    expect(eco).toHaveLength(16);
  });

  it("T-020 AC3 全問順番は1周するまで同じ問題を出さず、範囲が変わると並べ直す", () => {
    const pool = ["a", "b", "c", "d"].map((id) => sq(id));
    let state = { order: [] as string[], index: 0 };
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = pickSequential(pool, state, () => 0.5);
      seen.push(r.question!.id);
      state = r.state;
    }
    expect([...seen].sort()).toEqual(["a", "b", "c", "d"]);
    const narrowed = pickSequential(pool.slice(0, 2), { order: seen, index: 1 }, () => 0.5);
    expect(narrowed.state.order).toHaveLength(2);
  });

  it("T-020 AC3 科目別の正答率・苦手論点・コピー用テキストを集計する", () => {
    const stats: SwipeStatMap = {
      "fin-16": { attempts: 2, correct: 0, streak: 0, lastCorrect: false },
      "fin-17": { attempts: 2, correct: 2, streak: 2, lastCorrect: true },
    };
    const fin = subjectAccuracies(swipeQuestions, stats).find((s) => s.code === "FIN");
    expect(fin).toMatchObject({ attempts: 4, accuracy: 50, seen: 2, total: 16 });
    expect(weakTopics(swipeQuestions, stats)).toEqual([
      { tag: "FIN.acct-cost", name: "原価・CVP分析", attempts: 4, accuracy: 50 },
    ]);
    const text = swipeResultText(swipeQuestions, stats, ["LAW.ip"]);
    expect(text).toContain("財務・会計: 50%（4回）");
    expect(text).toContain("FIN.acct-cost（原価・CVP分析）: 50%（4回）");
    expect(text).toContain("重点: LAW.ip");
  });
});
