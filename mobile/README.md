# 診断士（自分用 iOS アプリ）

実力診断模試とスワイプ○×を、iPhone で解くためのアプリです。TestFlight の内部テストで自分の iPhone にだけ入れます。App Store には出しません。

- **○×**: 112問をスワイプで解く（右＝○、左＝×）。苦手優先／全問順番／間違いだけ、論点の重点（★）、自動読み上げ、聞き流し。聞き流しは画面を消しても続く
- **模試**: 4択56問＋自信度。定着度・正答率・思い込みを科目と論点ごとに出す。苦手論点を○×の重点にでき、結果 JSON を共有シートで渡せる

## サイトとの関係

- 問題はリポジトリの `data/study-tools/*.json` を、採点と出題の規則は `src/lib/`（`diagnosis/scoring.ts`・`swipe/selection.ts`・`topic-tags.ts`・`speech.ts`）を、コピーせずにそのまま取り込む（`metro.config.js` と `tsconfig.json` の `@/*`）。問題を足したり規則を直したりしたら、アプリをビルドし直せば同じものが入る
- そのため、上のファイルからは Next.js・Prisma・npm パッケージを import しない。`tests/mobile/shared-lib.test.ts` が見張っている
- 解答記録は端末の中（AsyncStorage）にだけ残る。サイトの DB とは同期しない。形は `src/records.ts`（`shindanshi-app-records/v1`）で、テストは `tests/mobile/records.test.ts`（サイト側の `npm test` で動く）

```
mobile/
  App.tsx                 下のタブ（○× / 模試）
  src/records.ts          端末に残す記録の形と更新（React Native に依存しない）
  src/storage.ts          記録の読み書き（AsyncStorage）
  src/records-context.tsx 記録を画面に配る
  src/speech.ts           読み上げ（expo-speech）と、聞き流し中にアプリを止めない無音ループ（expo-audio）
  src/screens/            模試と○×の画面
  assets/                 アイコン・起動画面・無音の音声
```

## 開発（Mac）

Xcode と CocoaPods が要ります。

```bash
cd mobile
npm install
npm run typecheck        # 型チェック
npm run ios              # シミュレーターで動かす（初回は ios/ を作り、ビルドに数分かかる）
```

`ios/` は `app.json` から作る生成物なので git には入れない（`npm run prebuild` で作り直せる）。設定を変えるときは `app.json` を直す。

## TestFlight で自分の iPhone に入れる

ここから先は Apple の開発者アカウントでの操作です。

1. **ネイティブのプロジェクトを作る**
   ```bash
   cd mobile
   npm install
   npm run prebuild
   open ios/Shindanshi.xcworkspace
   ```
2. **署名**: Xcode で「Shindanshi」ターゲット →「Signing & Capabilities」→「Automatically manage signing」にチェックを入れ、Team に自分のチームを選ぶ。バンドル ID は `dev.fukudat.shindanshi`（変えるときは `app.json` の `ios.bundleIdentifier` を直して prebuild し直す）
3. **App Store Connect にアプリを作る**: 「マイ App」→「＋」→「新規 App」。プラットフォーム iOS、名前は「診断士」など、バンドル ID は上のもの、SKU は任意（例 `shindanshi`）
4. **アーカイブしてアップロード**: Xcode の実行先を「Any iOS Device (arm64)」にして「Product」→「Archive」。Organizer で「Distribute App」→「TestFlight Internal Only」→「Distribute」
5. **自分をテスターにする**: App Store Connect の「TestFlight」→「内部テスト」にグループを作り、自分を追加して、処理が終わったビルドを割り当てる。iPhone の TestFlight アプリから入れる

暗号化の申告は `app.json` で「使っていない」にしてあるので、アップロード後に質問は出ないはずです。

### 90日ごとの入れ直し

TestFlight のビルドは 90日で使えなくなります。その前に `app.json` の `ios.buildNumber` を1つ上げ、手順 1・4 をもう一度行ってください。同じバンドル ID で入れ直すので、端末の解答記録はそのまま残ります（アプリを削除すると消えます）。

## 読み上げ

- iPhone の消音スイッチがオンでも読み上げます
- 日本語の高品質な声が入っていればそれを使います。「設定」→「アクセシビリティ」→「読み上げコンテンツ」→「声」→「日本語」で、「拡張」や「プレミアム」の声をダウンロードすると聞きやすくなります
- 聞き流し中は、画面を消しても止まらないよう裏で無音をループ再生しています（実機で確かめる項目。止まる場合は `src/speech.ts`）
