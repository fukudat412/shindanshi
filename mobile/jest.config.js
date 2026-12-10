module.exports = {
  preset: "jest-expo",
  testMatch: ["<rootDir>/tests/**/*.test.ts", "<rootDir>/tests/**/*.test.tsx"],
  // 親の src/lib から読む依存も、このアプリの node_modules から探す
  moduleDirectories: ["node_modules", "<rootDir>/node_modules"],
  moduleNameMapper: {
    "^@/lib/(.*)$": "<rootDir>/../src/lib/$1",
    "^@app/(.*)$": "<rootDir>/src/$1",
  },
};
