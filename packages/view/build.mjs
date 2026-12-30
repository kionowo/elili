/**
 * Builds the standalone bundle, checks its size budget and writes the notices
 * of exactly what it holds, as the bundler reports it.
 */
import { build } from "esbuild";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const outfile = "dist/elili-view.min.js";
const { metafile } = await build({
  entryPoints: ["src/standalone.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  outfile,
  legalComments: "eof",
  metafile: true,
  banner: { js: `/*! elili-view ${version} | Apache-2.0 | holds third-party code under the notices of THIRD_PARTY.md */` },
});

const kib = gzipSync(readFileSync(outfile), { level: 9 }).length / 1024;
console.log(`${outfile}: ${kib.toFixed(1)} KiB gzipped`);
if (kib >= 200) throw new Error("the standalone bundle is over its 200 KiB budget");

const folders = new Set();
for (const input of Object.keys(metafile.inputs)) {
  const match = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if (match) folders.add(match[1]);
}
const notices = [];
for (const folder of folders) {
  const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
  if (manifest.name.startsWith("elili-")) continue;
  const file = readdirSync(folder).find((name) => /^licen[cs]e/i.test(name));
  // Shipping code without its notice would break its licence.
  if (!file) throw new Error(`${manifest.name} in ${dirname(folder)} ships no licence file`);
  if (!["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD"].includes(manifest.license)) {
    throw new Error(`${manifest.name} is under ${manifest.license}, which nobody has cleared`);
  }
  const text = readFileSync(join(folder, file), "utf8").replace(/\r\n/g, "\n").trim();
  notices.push({ name: manifest.name, body: `## ${manifest.name} ${manifest.version} (${manifest.license})\n\n\`\`\`text\n${text}\n\`\`\`\n` });
}
notices.sort((a, b) => (a.name < b.name ? -1 : 1));
writeFileSync(
  "THIRD_PARTY.md",
  `# Third-party notices\n\nWhat \`elili-view.min.js\` holds, besides Elili itself (Apache-2.0). Written by the build.\n\n${notices.map((notice) => notice.body).join("\n")}`,
);
