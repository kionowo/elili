/** @type {import("jest").Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.ts"],
  // The sibling packages are ESM only; under Jest (CommonJS) read their sources.
  moduleNameMapper: {
    "^elili-core$": "<rootDir>/../core/src/index.ts",
    "^(\\.{1,2}/.*)\\.js$": "$1"
  },
  transform: { "^.+\\.tsx?$": ["ts-jest", { tsconfig: "./tsconfig.test.json" }] }
};
