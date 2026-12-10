import { describe, expect, it } from "@jest/globals";
import { swipeQuestions } from "@/lib/swipe/questions";
import { emptyCursor, nextSwipe } from "@app/swipe-next";

const fixed = () => 0.42;

describe("nextSwipe", () => {
  it("全問順番は、範囲の問題を1周するまで同じ問題を出さない", () => {
    const filter = { subject: "FIN" as const, mode: "all" as const };
    const total = swipeQuestions.filter((q) => q.subject === "FIN").length;
    let cursor = emptyCursor;
    const seen = new Set<string>();
    for (let i = 0; i < total; i++) {
      const next = nextSwipe(filter, {}, [], cursor, fixed);
      cursor = next.cursor;
      seen.add(next.question!.id);
    }
    expect(seen.size).toBe(total);
  });

  it("苦手優先は、直前に出した問題を続けて出さない", () => {
    const filter = { subject: "LAW" as const, mode: "weak" as const };
    let cursor = emptyCursor;
    let last = "";
    for (let i = 0; i < 30; i++) {
      const next = nextSwipe(filter, {}, [], cursor);
      expect(next.question!.id).not.toBe(last);
      last = next.question!.id;
      cursor = next.cursor;
    }
  });

  it("間違いだけで間違いが無ければ、出す問題は無い", () => {
    const next = nextSwipe({ subject: "all", mode: "miss" }, {}, [], emptyCursor);
    expect(next.question).toBeNull();
    expect(next.cursor).toEqual(emptyCursor);
  });
});
