/** Prints the version the three packages share, or fails if they differ. */
import { readFileSync } from "node:fs";

const packages = ["core", "graphology", "view"].map((name) => JSON.parse(readFileSync(new URL(`../packages/${name}/package.json`, import.meta.url), "utf8")));
const { version } = packages[0];
for (const { name, version: own, dependencies = {} } of packages) {
  const siblings = Object.entries(dependencies).filter(([dependency]) => dependency.startsWith("elili-"));
  if (own !== version || siblings.some(([, range]) => range !== `^${version}`)) throw new Error(`${name} is not at ${version} throughout`);
}
console.log(version);
