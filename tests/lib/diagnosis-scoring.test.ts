import { describe, expect, it } from "vitest";
import { diagnosisQuestions, type DiagnosisQuestion } from "@/lib/diagnosis/questions";
import {
  buildResultJson,
  choiceOrder,
  computeDiagnosisResult,
  parseDiagnosisAnswer,
  resultHeadline,
  scoreQuestions,
  type DiagnosisAnswerMap,
} from "@/lib/diagnosis/scoring";

const q = (id: string, answer: number, tag = "FIN.fin-inv"): DiagnosisQuestion => ({
  id,
  subject: "FIN",
  tag,
  topic: `${tag}.x`,
  question: "問",
  options: ["a", "b", "c", "d"],
  answer,
  explanation: "解説",
});

describe("実力診断の採点", () => {
  it("T-020 AC2 選択肢の並びは問題ごとに固定で、0〜3の並べ替えになる", () => {
    for (const question of diagnosisQuestions) {
      const order = choiceOrder(question.id);
      expect([...order].sort()).toEqual([0, 1, 2, 3]);
      expect(choiceOrder(question.id)).toEqual(order);
    }
  });

  it("T-020 AC2 元の模試ページと同じ並びになる（ECO-01）", () => {
    // 元ページの rng(id+"#2495") と同じ計算
    let h = 2166136261;
    for (const ch of "ECO-01#2495") h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const r = () => {
      h ^= h << 13;
      h ^= h >>> 17;
      h ^= h << 5;
      return ((h >>> 0) % 10000) / 10000;
    };
    const idx = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    expect(choiceOrder("ECO-01")).toEqual(idx);
  });

  it("T-020 AC2 定着度は 自信あり100・うろ覚え70・勘40・不正解0 の平均、思い込みは自信ありの不正解", () => {
    const qs = [q("A", 0), q("B", 1), q("C", 2), q("D", 3), q("E", 0)];
    const answers: DiagnosisAnswerMap = {
      A: { questionId: "A", choice: 0, confidence: "SURE", seconds: 10 },
      B: { questionId: "B", choice: 1, confidence: "VAGUE", seconds: 20 },
      C: { questionId: "C", choice: 2, confidence: "GUESS", seconds: 30 },
      D: { questionId: "D", choice: 0, confidence: "SURE", seconds: 40 },
      E: { questionId: "E", choice: null, confidence: "NONE", seconds: 5 },
    };
    expect(scoreQuestions(qs, answers)).toEqual({
      n: 5,
      correct: 3,
      accuracy: 60,
      mastery: 42, // (100+70+40+0+0)/5
      misconceptions: 1,
      seconds: 105,
    });
  });

  it("T-020 AC2 未解答だけなら正答率・定着度は null", () => {
    expect(scoreQuestions([q("A", 0)], {})).toMatchObject({ n: 0, accuracy: null, mastery: null });
  });

  it("T-020 AC2 苦手論点は定着度の低い順、同点なら思い込みの多い順", () => {
    const fin = diagnosisQuestions.filter((x) => x.subject === "FIN");
    const answers: DiagnosisAnswerMap = {};
    for (const x of fin) {
      // fin-inv だけ自信ありで外す。ほかは自信ありで正解
      const wrong = x.tag === "FIN.fin-inv";
      answers[x.id] = {
        questionId: x.id,
        choice: wrong ? (x.answer + 1) % 4 : x.answer,
        confidence: "SURE",
        seconds: 1,
      };
    }
    const result = computeDiagnosisResult(diagnosisQuestions, answers);
    expect(result.weakAreas).toHaveLength(4);
    expect(result.weakAreas[0]).toMatchObject({ tag: "FIN.fin-inv", mastery: 0, misconceptions: 2 });
    expect(result.subjects.find((s) => s.code === "FIN")).toMatchObject({ n: 8, correct: 6 });
    expect(result.subjects.find((s) => s.code === "ECO")?.n).toBe(0);
    expect(resultHeadline(result)).toBe("採点結果");
  });

  it("T-020 AC2 結果JSONは shindanshi-diag-result/v1 で、全問の正誤と自信度を持つ", () => {
    const first = diagnosisQuestions[0];
    const answers: DiagnosisAnswerMap = {
      [first.id]: { questionId: first.id, choice: first.answer, confidence: "VAGUE", seconds: 12 },
    };
    const result = computeDiagnosisResult(diagnosisQuestions, answers);
    const json = buildResultJson(diagnosisQuestions, answers, result, {
      takenAt: new Date("2026-12-10T00:00:00Z"),
      startedAt: null,
    });
    expect(json.schema).toBe("shindanshi-diag-result/v1");
    expect(json.taken_at).toBe("2026-12-10T00:00:00.000Z");
    expect(json.questions).toHaveLength(56);
    expect(json.questions[0]).toEqual({
      id: first.id,
      tag: first.tag,
      topic: first.topic,
      answered: true,
      correct: true,
      confidence: "vague",
      seconds: 12,
    });
    expect(json.weak_areas_ranked[0]).toMatchObject({ tag: first.tag, mastery: 70 });
  });

  it("T-020 AC2 保存前の検証は、存在しない問題や矛盾した自信度を通さない", () => {
    const id = diagnosisQuestions[0].id;
    const ok = { questionId: id, choice: 2, confidence: "SURE", seconds: 99999 };
    expect(parseDiagnosisAnswer(ok, diagnosisQuestions)).toEqual({ ...ok, seconds: 3600 });
    expect(
      parseDiagnosisAnswer({ questionId: id, choice: null, confidence: "NONE", seconds: 3 }, diagnosisQuestions),
    ).toEqual({ questionId: id, choice: null, confidence: "NONE", seconds: 3 });
    expect(parseDiagnosisAnswer({ ...ok, questionId: "NOPE-1" }, diagnosisQuestions)).toBeNull();
    expect(parseDiagnosisAnswer({ ...ok, choice: 4 }, diagnosisQuestions)).toBeNull();
    expect(parseDiagnosisAnswer({ ...ok, confidence: "NONE" }, diagnosisQuestions)).toBeNull();
    expect(parseDiagnosisAnswer({ ...ok, choice: null }, diagnosisQuestions)).toBeNull();
    expect(parseDiagnosisAnswer({ ...ok, confidence: "MAYBE" }, diagnosisQuestions)).toBeNull();
  });
});
