import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Prisma Client の生成物（npx prisma generate で作られる）
    "src/generated/**",
    // iOS アプリ（Expo）。依存と型チェックは mobile/ の中で行う
    "mobile/**",
  ]),
]);

export default eslintConfig;
