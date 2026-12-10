// 実力診断模試とスワイプ○×で共通に使う論点タグ（shindanshi-tags/v1）。
// 形式は「科目コード.論点」（例 FIN.fin-inv）。小論点は「科目.論点.トピック」。
// 本体は data/study-tools/topic-tags.json（サイトと iOS アプリ（mobile/）で共通）
import data from "../../data/study-tools/topic-tags.json";

export type SubjectCode = "ECO" | "FIN" | "MGT" | "OPS" | "LAW" | "IT" | "SME";

export type TagSubject = {
  code: SubjectCode;
  name: string;
  short: string;
  areas: { tag: string; name: string }[];
};

export const tagSubjects = data.subjects as TagSubject[];

export const subjectCodes: SubjectCode[] = tagSubjects.map((s) => s.code);

const areaNames = new Map(
  tagSubjects.flatMap((s) => s.areas.map((a) => [a.tag, a.name] as const)),
);

export function isTopicTag(tag: string): boolean {
  return areaNames.has(tag);
}

export function topicTagName(tag: string): string {
  return areaNames.get(tag) ?? tag;
}

export function tagSubject(code: SubjectCode): TagSubject {
  const found = tagSubjects.find((s) => s.code === code);
  if (!found) throw new Error(`unknown subject code: ${code}`);
  return found;
}

export function subjectOfTag(tag: string): SubjectCode | null {
  const code = tag.split(".")[0];
  return subjectCodes.find((c) => c === code) ?? null;
}

// 貼り付けた文字列から論点タグを取り出す。小論点付き（FIN.fin-inv.npv）は論点に丸める。
// 知らないタグは捨て、重複は1つにまとめる
export function parseTopicTags(text: string): string[] {
  const found = text.match(/[A-Z]{2,3}\.[a-z-]+/g) ?? [];
  return [...new Set(found.filter(isTopicTag))];
}
