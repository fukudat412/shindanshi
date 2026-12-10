// 実力診断模試の問題（7科目×8問）。本体は data/study-tools/diagnosis-questions.json で、
// サイトと iOS アプリ（mobile/）の両方が同じ JSON を読む。形の検証は tests/lib/study-tools-data.test.ts
import data from "../../../data/study-tools/diagnosis-questions.json";
import type { SubjectCode } from "@/lib/topic-tags";

export type DiagnosisQuestion = {
  id: string;
  subject: SubjectCode;
  /** 論点タグ（例 FIN.fin-inv） */
  tag: string;
  /** 小論点（例 FIN.fin-inv.npv） */
  topic: string;
  question: string;
  /** 4つの選択肢。表示順は scoring.ts の choiceOrder で決める */
  options: string[];
  /** 正解の options の添字（0〜3） */
  answer: number;
  explanation: string;
};

export const diagnosisQuestions = data.questions as DiagnosisQuestion[];
