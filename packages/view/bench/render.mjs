/**
 * Draws synthetic graphs in headless Chromium. Each configuration runs in its
 * own process group, killed from outside: a frozen page cannot answer.
 *
 * CHROME=/path/to/chrome npm run bench
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const CONFIGS = { large: [60_000, 90_000], fluid: [3_000, 13_000] };
const here = fileURLToPath(new URL(".", import.meta.url));

async function measure(name) {
  const [nodes, edges] = CONFIGS[name];
  const folder = mkdtempSync(join(tmpdir(), "elili-bench-"));
  const generator = readFileSync(join(here, "../../graphology/bench/generate.mjs"), "utf8").replace("export function", "function");
  writeFileSync(
    join(folder, "index.html"),
    `<!doctype html><meta charset="utf-8"><style>html,body,#view{margin:0;height:100%}</style><div id="view"></div>
<script src="${pathToFileURL(join(here, "../dist/elili-view.min.js"))}"></script>
<script>${generator}
window.run = () => new Promise((resolve) => {
  const model = generate(${nodes}, ${edges});
  const container = document.getElementById("view");
  const start = performance.now();
  window.Elili.mount(container, { graph: { id: "bench", levels: [{ id: "file", label: "Files", model }] } });
  const status = () => container.querySelector(".status").textContent;
  const wait = () => {
    if (status().startsWith("Laying out")) requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
    else setTimeout(wait, 10);
  };
  wait();
});</script>`,
  );
  const gpu = process.env.GPU === "1" ? ["--use-gl=angle", "--use-angle=gl-egl", "--ignore-gpu-blocklist"] : [];
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: gpu });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    page.on("pageerror", (error) => console.error("pageerror", error.message));
    await page.goto(pathToFileURL(join(folder, "index.html")).href);
    const renderer = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
    });
    const firstRender = await page.evaluate(() => window.run());
    console.log(`${name}: ${nodes} nodes, ${edges} edges, ${renderer}`);
    console.log(`${name}: first render ${(firstRender / 1000).toFixed(2)} s`);
    if (name === "fluid") {
      await page.waitForFunction(() => /edges$/.test(document.querySelector(".status").textContent), null, { timeout: 120_000 });
      // Count frames while dragging the camera around.
      await page.evaluate(() => {
        window.frames_ = 0;
        const tick = () => (window.frames_++, requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      });
      await page.mouse.move(500, 450);
      await page.mouse.down();
      const start = Date.now();
      let step = 0;
      while (Date.now() - start < 5000) {
        step += 1;
        await page.mouse.move(500 + 200 * Math.sin(step / 10), 450 + 150 * Math.cos(step / 10));
      }
      const frames = await page.evaluate(() => window.frames_);
      console.log(`${name}: ${(frames / ((Date.now() - start) / 1000)).toFixed(0)} frames/s while dragging`);
    }
  } finally {
    await browser.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

if (process.argv[2]) await measure(process.argv[2]);
else {
  for (const name of Object.keys(CONFIGS)) {
    const result = spawnSync("timeout", ["-s", "KILL", "240", process.execPath, fileURLToPath(import.meta.url), name], {
      stdio: "inherit",
    });
    if (result.status !== 0) console.log(`${name}: failed or killed (status ${result.status ?? result.signal})`);
  }
}
