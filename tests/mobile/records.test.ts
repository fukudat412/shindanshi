import { describe, expect, it } from "vitest";
import {
  DEFAULT_SWIPE_PREFS,
  RECORDS_SCHEMA,
  addFocusTopics,
  emptyRecords,
  parseRecords,
  recordsFromStoredText,
  recordSwipeAnswer,
  resetDiagnosis,
  resetSwipe,
  saveDiagnosisAnswer,
  setSwipePrefs,
  startDiagnosis,
  toggleFocusTopic,
} from "../../mobile/src/records";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import { swipeQuestions } from "@/lib/swipe/questions";

const dq = diagnosisQuestions[0];
const sq = swipeQuestions[0];

describe("アプリの解答記録", () => {
  it("保存したものを読み戻すと同じ記録になる", () => {
    let r = emptyRecords();
    r = startDiagnosis(r, new Date("2026-12-11T09:00:00Z"));
    r = saveDiagnosisAnswer(r, { questionId: dq.id, choice: dq.answer, confidence: "SURE", seconds: 30 });
    r = recordSwipeAnswer(r, sq.id, sq.answer);
    r = toggleFocusTopic(r, "FIN.fin-inv");
    r = setSwipePrefs(r, { mode: "miss", auto: true, rate: 1.4 });
    expect(parseRecords(JSON.parse(JSON.stringify(r)))).toEqual(r);
  });

  it("形の違うデータや別の schema は空の記録として読む", () => {
    expect(parseRecords(null)).toEqual(emptyRecords());
    expect(parseRecords("x")).toEqual(emptyRecords());
    expect(parseRecords({ schema: "other/v1", diagnosis: { answers: {} } })).toEqual(emptyRecords());
  });

  it("壊れた項目と、問題データにない問題の記録は捨てる", () => {
    const r = parseRecords({
      schema: RECORDS_SCHEMA,
      diagnosis: {
        answers: {
          [dq.id]: { questionId: dq.id, choice: 1, confidence: "VAGUE", seconds: 12 },
          "NO-SUCH": { questionId: "NO-SUCH", choice: 1, confidence: "SURE", seconds: 1 },
          bad: { questionId: dq.id, choice: null, confidence: "SURE", seconds: 1 },
        },
        startedAt: "not a date",
      },
      swipe: {
        stats: {
          [sq.id]: { attempts: 3, correct: 2, streak: 1, lastCorrect: true },
          "no-such": { attempts: 1, correct: 1, streak: 1, lastCorrect: true },
          [swipeQuestions[1].id]: { attempts: 1, correct: 2, streak: 0, lastCorrect: true },
        },
        focus: ["FIN.fin-inv", "FIN.fin-inv", "XXX.nope", 3],
        prefs: { subject: "ZZZ", mode: "weird", auto: "yes", rate: 9 },
      },
    });
    expect(Object.keys(r.diagnosis.answers)).toEqual([dq.id]);
    expect(r.diagnosis.startedAt).toBeNull();
    expect(Object.keys(r.swipe.stats)).toEqual([sq.id]);
    expect(r.swipe.focus).toEqual(["FIN.fin-inv"]);
    expect(r.swipe.prefs).toEqual(DEFAULT_SWIPE_PREFS);
  });

  it("端末に何もなければ空の記録で始め、読めない記録や知らない schema は上書きしないよう例外にする", () => {
    expect(recordsFromStoredText(null)).toEqual(emptyRecords());
    const saved = recordSwipeAnswer(emptyRecords(), sq.id, true);
    expect(recordsFromStoredText(JSON.stringify(saved))).toEqual(saved);
    expect(() => recordsFromStoredText("{壊れた")).toThrow();
    expect(() => recordsFromStoredText(JSON.stringify({ schema: "shindanshi-app-records/v2" }))).toThrow();
    expect(() => recordsFromStoredText("[]")).toThrow();
  });

  it("模試を解き始めた時刻は最初の1回だけ残し、リセットで消える", () => {
    const first = startDiagnosis(emptyRecords(), new Date("2026-12-11T09:00:00Z"));
    const again = startDiagnosis(first, new Date("2026-12-12T09:00:00Z"));
    expect(again.diagnosis.startedAt).toBe("2026-12-11T09:00:00.000Z");
    expect(resetDiagnosis(again).diagnosis).toEqual({ answers: {}, startedAt: null });
  });

  it("模試の解答は同じ問題なら上書きし、形の正しくない解答は入れない", () => {
    let r = saveDiagnosisAnswer(emptyRecords(), { questionId: dq.id, choice: 0, confidence: "GUESS", seconds: 5 });
    r = saveDiagnosisAnswer(r, { questionId: dq.id, choice: null, confidence: "NONE", seconds: 9 });
    expect(r.diagnosis.answers[dq.id]).toEqual({ questionId: dq.id, choice: null, confidence: "NONE", seconds: 9 });
    expect(saveDiagnosisAnswer(r, { questionId: dq.id, choice: 7, confidence: "SURE", seconds: 1 })).toBe(r);
  });

  it("○×の回答はサイトと同じ規則で回数・正解・連続正解を数える", () => {
    let r = recordSwipeAnswer(emptyRecords(), sq.id, sq.answer);
    r = recordSwipeAnswer(r, sq.id, sq.answer);
    r = recordSwipeAnswer(r, sq.id, !sq.answer);
    expect(r.swipe.stats[sq.id]).toEqual({ attempts: 3, correct: 2, streak: 0, lastCorrect: false });
    expect(recordSwipeAnswer(r, "no-such", true)).toBe(r);
  });

  it("重点は付け外しでき、まとめて足すときは重複と知らないタグを入れない", () => {
    let r = toggleFocusTopic(emptyRecords(), "FIN.fin-inv");
    expect(r.swipe.focus).toEqual(["FIN.fin-inv"]);
    r = addFocusTopics(r, ["FIN.fin-inv", "LAW.ip", "XXX.nope"]);
    expect(r.swipe.focus).toEqual(["FIN.fin-inv", "LAW.ip"]);
    expect(toggleFocusTopic(r, "FIN.fin-inv").swipe.focus).toEqual(["LAW.ip"]);
  });

  it("○×のリセットは回答と重点を消し、出題範囲と読み上げの設定は残す", () => {
    let r = setSwipePrefs(emptyRecords(), { subject: "FIN", rate: 0.9 });
    r = recordSwipeAnswer(toggleFocusTopic(r, "LAW.ip"), sq.id, true);
    const cleared = resetSwipe(r);
    expect(cleared.swipe.stats).toEqual({});
    expect(cleared.swipe.focus).toEqual([]);
    expect(cleared.swipe.prefs).toEqual({ ...DEFAULT_SWIPE_PREFS, subject: "FIN", rate: 0.9 });
  });
});
