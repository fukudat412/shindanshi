# 診断士（iPhone アプリ）

スワイプ○×と実力診断模試を、iPhone 単体で解くための自分用アプリです。問題と採点はサイトと同じもの（`../data/study-tools`・`../src/lib`）を使い、記録は端末の中だけに残します。決めごとは `docs/decisions/0017-ios-app.md`。

## 手元で動かす

```sh
cd mobile
npm ci
npx expo start          # i で iOS シミュレーター（Xcode が要る）。iPhone の Expo Go でも開ける
```

確かめるコマンド（CI の `mobile` ジョブと同じ）:

```sh
npx eslint . && npx tsc --noEmit && npx jest --ci
npx expo export --platform ios --output-dir dist
```

## TestFlight に出す

前提: Apple Developer Program に入っていること。サインインと署名は本人が行います。

1. App Store Connect で新しい App を作る（Bundle ID は `jp.felixaltus.shindanshi`、名前は「診断士」など）
2. `npx eas-cli login` で Expo のアカウントにログインし、`npx eas-cli init` でプロジェクトを結びつける
3. `npx eas-cli build -p ios --profile production` でビルドする（証明書とプロビジョニングは EAS に作らせてよい）
4. `npx eas-cli submit -p ios --latest` で App Store Connect に送る
5. App Store Connect の TestFlight で、自分を内部テスターに入れる

EAS を使わない場合は、`npx expo prebuild -p ios` で `ios/` を作り（リポジトリには入れない）、Xcode の Product > Archive から送っても同じです。
