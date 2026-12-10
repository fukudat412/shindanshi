// スワイプ○×の問題（7科目×16問）。本体は data/study-tools/swipe-questions.json で、
// サイトと iOS アプリ（mobile/）の両方が同じ JSON を読む。形の検証は tests/lib/study-tools-data.test.ts
import data from "../../../data/study-tools/swipe-questions.json";
import type { SubjectCode } from "@/lib/topic-tags";

export type SwipeQuestion = {
  /** 元のスワイプ○×ページと同じ「科目キー-通し番号」（例 fin-17） */
  id: string;
  subject: SubjectCode;
  /** 問題カードに出す小見出し（例 CVP分析） */
  label: string;
  /** 論点タグ（例 FIN.fin-inv） */
  tag: string;
  statement: string;
  /** 正しい記述なら true（○） */
  answer: boolean;
  explanation: string;
};

export const swipeQuestions = data.questions as SwipeQuestion[];
