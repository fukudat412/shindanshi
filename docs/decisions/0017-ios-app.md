# 0017 iPhone アプリは mobile/ に置き、問題と採点をサイトと共有する
- 自分用の iPhone アプリ（TestFlight の内部テスト）を `mobile/` に Expo で作った。中身はスワイプ○×と実力診断模試。
- 問題（`data/study-tools/`）と出題・採点（`src/lib/swipe`・`src/lib/diagnosis`・`src/lib/topic-tags`・`src/lib/shuffle`）は、コピーせずにサイトのファイルを読む。Metro の `watchFolders` と tsconfig の `@/lib/*` で親を指す。共有するファイルは prisma や Next.js を読まない純粋な関数に限る。
- 記録は端末の AsyncStorage に置き、サイトとは同期しない（0016 のとおり、スマホから Mac のローカル DB には届かない）。読み戻すときは形を確かめ、壊れた値は捨てる（`mobile/src/saved.ts`）。
- サイトの lint・型チェックは `mobile/` を見ない。アプリは CI の `mobile` ジョブで、lint・型チェック・Jest・iOS 向けのバンドルを確かめる。
- Bundle ID は `jp.felixaltus.shindanshi`。署名・ビルド・TestFlight への提出は人が行う（手順は `mobile/README.md`）。
