// サイトの採点・出題ロジック（../src/lib）と問題データ（../data/study-tools）を、
// コピーせずにそのままアプリへ取り込むための設定
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const repoRoot = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);

config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.join(repoRoot, "src/lib"),
  path.join(repoRoot, "data/study-tools"),
];
// ../src/lib のファイルが import するパッケージも、アプリ側の node_modules から探す
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

// サイトの「@/〜」はリポジトリの src/ を指す
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolve ?? context.resolveRequest;
  if (moduleName.startsWith("@/")) {
    return resolve(context, path.join(repoRoot, "src", moduleName.slice(2)), platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
