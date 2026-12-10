import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// iOS アプリ（mobile/）は、サイトの src/lib と data/study-tools をそのまま取り込む。
// そこから Next.js・Prisma・Node の機能やサイト専用のファイルを import すると、アプリが組み立てられなくなる
const root = path.resolve(__dirname, "../..");
const allowedDirs = [path.join(root, "src/lib"), path.join(root, "data/study-tools")];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (name === "node_modules" || name === "ios" || name.startsWith(".")) return [];
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

function importsOf(file: string): string[] {
  const text = readFileSync(file, "utf8");
  return [...text.matchAll(/(?:from|import)\s+["']([^"']+)["']/g)].map((m) => m[1]);
}

function resolveShared(from: string, spec: string): string | null {
  let target: string;
  if (spec.startsWith("@/")) target = path.join(root, "src", spec.slice(2));
  else if (spec.startsWith(".")) target = path.resolve(path.dirname(from), spec);
  else return null;
  for (const candidate of [target, `${target}.ts`, `${target}.tsx`]) {
    try {
      if (statSync(candidate).isFile()) return candidate;
    } catch {
      // 次の候補を見る
    }
  }
  throw new Error(`${path.relative(root, from)} の import を解決できない: ${spec}`);
}

describe("iOS アプリと共有するコード", () => {
  it("アプリが取り込むサイトのファイルは src/lib と data/study-tools の中だけで、npm パッケージを import しない", () => {
    const appFiles = sourceFiles(path.join(root, "mobile"));
    const queue = appFiles
      .flatMap((f) => importsOf(f).filter((s) => s.startsWith("@/")).map((s) => resolveShared(f, s)))
      .filter((f): f is string => !!f);
    expect(queue.length).toBeGreaterThan(0);

    const seen = new Set<string>();
    const problems: string[] = [];
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      if (!allowedDirs.some((dir) => file.startsWith(dir + path.sep))) {
        problems.push(`範囲外のファイル: ${path.relative(root, file)}`);
        continue;
      }
      if (file.endsWith(".json")) continue;
      for (const spec of importsOf(file)) {
        const next = resolveShared(file, spec);
        if (next) queue.push(next);
        else problems.push(`${path.relative(root, file)} が npm パッケージを import: ${spec}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
