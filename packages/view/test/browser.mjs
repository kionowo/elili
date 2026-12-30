/**
 * Drives the built standalone viewer in headless Chromium: what no unit test
 * sees. Needs `npm run build`, and a Chromium: the one playwright-core installs,
 * or CHROME=/path/to/chrome.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const PATIENCE = 20_000;
const software = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
const viewer = new URL("../dist/elili-view.min.js", import.meta.url).href;

/** Runs in the page: two groups of twenty, of which the graph itself holds four or none. */
function setUp(held) {
  // "group" on purpose: no kind is the viewer's own.
  const groups = [0, 1].map((g) => ({ id: `g${g}`, kind: "group", label: `Group ${g}` }));
  const all = Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, kind: "item", label: `item ${i}`, parentId: `g${i % 2}` }));
  const links = all.map((node, i) => ({ id: `l${i}`, source: node.id, target: `n${(i + 2) % 40}`, kind: "next" }));
  const cut = (nodes) => {
    const ids = new Set(nodes.map((node) => node.id));
    return { id: "cut", nodes, edges: links.filter((link) => ids.has(link.source) && ids.has(link.target)) };
  };
  window.asked = [];
  window.away = false;
  const provider = {
    async loadLevel(level, parent) {
      window.asked.push(`${level}:${parent}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (window.away) throw new Error("the server is away");
      return cut(all.filter((node) => node.parentId === parent));
    },
    describe: async (ref) => [{ title: "Said", rows: [{ label: "id", value: ref.id }] }],
  };
  const items = held ? { partial: { shown: held, total: 40 }, model: cut(all.slice(0, held)) } : {};
  const levels = [
    { id: "group", label: "Groups", model: { id: "groups", nodes: groups, edges: [] } },
    { id: "item", label: "Items", ...items },
  ];
  window.view = window.Elili.mount(document.getElementById("view"), { graph: { id: "test", levels }, provider });
}

const folder = mkdtempSync(join(tmpdir(), "elili-browser-"));
const html = join(folder, "index.html");
writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>html,body,#view{margin:0;height:100%}</style><div id="view"></div><script src="${viewer}"></script>`);

async function inPage(name, args, held, steps) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args });
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    page.setDefaultTimeout(PATIENCE);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(pathToFileURL(html).href);
    await page.evaluate(setUp, held);
    await steps(page);
    assert.deepEqual(errors, []);
    console.log(`ok: ${name}`);
  } finally {
    await browser.close();
  }
}

const drawn = (page, text) => page.locator(".elili .status", { hasText: text }).waitFor();
const find = async (page, text) => {
  await page.fill(".elili input[type=search]", text);
  await page.locator(".elili .results button").first().click();
};

try {
  await inPage("without WebGL the page says so, and a search does not hide it", ["--disable-3d-apis"], 4, async (page) => {
    const message = page.locator(".elili .message");
    await message.getByText("WebGL is not available").waitFor();
    await find(page, "Group 0");
    await page.waitForTimeout(300);
    assert.match(await message.innerText(), /WebGL is not available/);
    assert.deepEqual(await page.evaluate(() => window.asked), []);
  });

  for (const held of [4, 0]) {
    await inPage(`a level ${held ? "held in part" : "not held"} is asked for, once per parent`, software, held, async (page) => {
      await drawn(page, "2 nodes, 0 edges");
      assert.equal(await page.locator(".elili .chip").isVisible(), held > 0);
      await find(page, "Group 0");
      await page.locator(".elili aside button", { hasText: "Open" }).click();
      await page.locator(".elili .busy", { hasText: "Loading" }).waitFor();
      await drawn(page, "20 nodes, 20 edges");
      await page.evaluate(() => window.view.setLevel("group"));
      await drawn(page, "2 nodes, 0 edges");
      await page.evaluate(() => window.view.setLevel("item", "g0"));
      await drawn(page, "20 nodes, 20 edges");
      assert.deepEqual(await page.evaluate(() => window.asked), ["item:g0"]);

      await page.evaluate(() => {
        window.away = true;
        return window.view.setLevel("item", "g1");
      });
      assert.match(await page.locator(".elili .message").innerText(), /could not be shown\s+the server is away/);
      await page.evaluate(() => {
        window.away = false;
        return window.view.setLevel("item", "g1");
      });
      await drawn(page, "20 nodes, 20 edges");
      assert.equal(await page.locator(".elili .message").isVisible(), false);
    });
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
