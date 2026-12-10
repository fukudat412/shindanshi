# 学習ツールの問題データ

実力診断模試（`/diagnosis`）とスワイプ○×（`/swipe`）の問題です。サイトはこの JSON を読み、後で作る自分用の iOS アプリにも同じ JSON を同梱します。どちらも自作の問題で、過去問の転載ではありません。制度・統計は 2026年12月時点の情報です。

| ファイル | schema | 中身 |
|---|---|---|
| `topic-tags.json` | `shindanshi-tags/v1` | 7科目×4論点＝28論点のタグ（例 `FIN.fin-inv`）。両方の問題が使う |
| `diagnosis-questions.json` | `shindanshi-diagnosis-questions/v1` | 4択56問（各論点2問）。`answer` は `options` の添字。選択肢の表示順は id から決める（`src/lib/diagnosis/scoring.ts` の `choiceOrder`） |
| `swipe-questions.json` | `shindanshi-swipe-questions/v1` | ○×112問（各科目16問）。`answer` は ○ なら `true` |

- 問題を足すときは id を変えない・使い回さない（解答記録が id で紐づく）。形のチェックは `tests/lib/study-tools-data.test.ts`。
- 形を変えるときは schema の版を上げ、アプリ側の読み込みも合わせる。

## アプリ化の予定

通勤中や寝る前にスマホで解けるよう、iOS アプリにして TestFlight の内部テストで自分だけに入れる予定です。

- 問題はこの JSON をアプリに同梱する。解答記録は端末に残す（スマホから Mac のローカル DB には届かない）
- 採点・出題のロジックは `src/lib/diagnosis/scoring.ts` と `src/lib/swipe/selection.ts` と同じ規則にする
- TestFlight のビルドは 90 日で切れるので、定期的に上げ直す
