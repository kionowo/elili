/** @type {import("jest").Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.ts"],
  // elili-core is ESM only; under Jest (CommonJS) read its sources.
  moduleNameMapper: {
    "^elili-core$": "<rootDir>/../core/src/index.ts",
    "^(\\.{1,2}/.*)\\.js$": "$1",
    "^graphology-layout-forceatlas2/(helpers|iterate|webworker)\\.js$": "graphology-layout-forceatlas2/$1"
  },
  transform: { "^.+\\.tsx?$": ["ts-jest", { tsconfig: "./tsconfig.test.json" }] }
};
