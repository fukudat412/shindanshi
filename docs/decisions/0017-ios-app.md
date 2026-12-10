# 0017 自分用の iOS アプリを Expo（React Native）で mobile/ に作る
- 実力診断模試とスワイプ○×を、TestFlight の内部テストで自分の iPhone だけに入れるアプリにした。問題は `data/study-tools/` の JSON、採点・出題は `src/lib/` の TS を、コピーせずにそのまま取り込む（Metro の watchFolders と `@/*`）。SwiftUI で書き直すと規則が2か所になり、サイトを直すたびにずれるため、同じコードを使える Expo を選んだ。共有するファイルが npm パッケージやサイト専用のファイルを import しないことは `tests/mobile/shared-lib.test.ts` で見張る。
- 解答記録は端末（AsyncStorage）に `shindanshi-app-records/v1` の JSON として残し、サイトの DB とは同期しない（スマホから Mac のローカル DB には届かない）。聞き流しは画面を消しても続くよう、バックグラウンド再生を有効にし、聞き流し中だけ無音をループ再生する（expo-audio）。マイクは使わないので権限は出さない。
- `mobile/` は依存を別に持つので、ルートの `tsconfig.json` の exclude と `eslint.config.mjs` の ignore に足した。型チェックは `mobile/` で `npm run typecheck`、記録の形のテストはルートの vitest（`tests/mobile/`）で動く。
