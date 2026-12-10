// サイトと同じ問題データ（data/study-tools）と出題・採点のロジック（src/lib）を、リポジトリの親から読む
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, "..");
config.watchFolders = [path.join(root, "src/lib"), path.join(root, "data/study-tools")];
// 親のファイルが読む依存（@babel/runtime など）も、このアプリの node_modules から探す
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

module.exports = config;
