import { describe, expect, it } from "vitest";
import diagnosisJson from "../../data/study-tools/diagnosis-questions.json";
import swipeJson from "../../data/study-tools/swipe-questions.json";
import tagsJson from "../../data/study-tools/topic-tags.json";
import { diagnosisQuestions } from "@/lib/diagnosis/questions";
import { swipeQuestions } from "@/lib/swipe/questions";
import { isTopicTag, subjectCodes, tagSubjects } from "@/lib/topic-tags";

describe("実力診断・スワイプ○×の問題データ（data/study-tools）", () => {
  it("T-020 AC1 3つの JSON はそれぞれの schema 名を持つ", () => {
    expect(tagsJson.schema).toBe("shindanshi-tags/v1");
    expect(diagnosisJson.schema).toBe("shindanshi-diagnosis-questions/v1");
    expect(swipeJson.schema).toBe("shindanshi-swipe-questions/v1");
  });

  it("T-020 AC1 論点タグは7科目×4論点＝28で重複しない", () => {
    const tags = tagSubjects.flatMap((s) => s.areas.map((a) => a.tag));
    expect(subjectCodes).toEqual(["ECO", "FIN", "MGT", "OPS", "LAW", "IT", "SME"]);
    expect(tags).toHaveLength(28);
    expect(new Set(tags).size).toBe(28);
    for (const s of tagSubjects) {
      for (const a of s.areas) expect(a.tag.startsWith(`${s.code}.`)).toBe(true);
    }
  });

  it("T-020 AC1 実力診断は7科目×8問、各論点2問で、選択肢4つと正しい添字を持つ", () => {
    expect(diagnosisQuestions).toHaveLength(56);
    expect(new Set(diagnosisQuestions.map((q) => q.id)).size).toBe(56);
    for (const q of diagnosisQuestions) {
      expect(subjectCodes).toContain(q.subject);
      expect(isTopicTag(q.tag)).toBe(true);
      expect(q.tag.startsWith(`${q.subject}.`)).toBe(true);
      expect(q.topic.startsWith(`${q.tag}.`)).toBe(true);
      expect(q.options).toHaveLength(4);
      expect([0, 1, 2, 3]).toContain(q.answer);
      expect(q.question && q.explanation).toBeTruthy();
    }
    for (const s of tagSubjects) {
      for (const a of s.areas) {
        expect(diagnosisQuestions.filter((q) => q.tag === a.tag)).toHaveLength(2);
      }
    }
  });

  it("T-020 AC1 スワイプ○×は7科目×16問で、すべて28論点のどれかに付く", () => {
    expect(swipeQuestions).toHaveLength(112);
    expect(new Set(swipeQuestions.map((q) => q.id)).size).toBe(112);
    for (const code of subjectCodes) {
      expect(swipeQuestions.filter((q) => q.subject === code)).toHaveLength(16);
    }
    for (const q of swipeQuestions) {
      expect(isTopicTag(q.tag)).toBe(true);
      expect(q.tag.startsWith(`${q.subject}.`)).toBe(true);
      expect(typeof q.answer).toBe("boolean");
      expect(q.statement && q.explanation && q.label).toBeTruthy();
    }
  });
});
