import { describe, expect, it } from "vitest";
import { parseTopicTags, subjectOfTag, topicTagName } from "@/lib/topic-tags";

describe("topic-tags", () => {
  it("T-020 AC4 貼り付けた文字列から知っている論点タグだけを重複なく取り出す", () => {
    expect(parseTopicTags("FIN.fin-inv, LAW.ip FIN.fin-inv XYZ.nope")).toEqual([
      "FIN.fin-inv",
      "LAW.ip",
    ]);
  });

  it("T-020 AC4 小論点付きのタグは論点に丸める", () => {
    expect(parseTopicTags("FIN.fin-inv.npv")).toEqual(["FIN.fin-inv"]);
  });

  it("T-020 AC4 タグから科目と論点名を引ける", () => {
    expect(subjectOfTag("OPS.store")).toBe("OPS");
    expect(subjectOfTag("ZZZ.store")).toBeNull();
    expect(topicTagName("IT.db")).toBe("データベース");
  });
});
