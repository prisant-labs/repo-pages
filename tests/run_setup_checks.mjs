#!/usr/bin/env node
/* Check the setup page against the code it copies its rules from, and fail on any difference.

   Usage:
     node tests/run_setup_checks.mjs              check setup/index.html
     node tests/run_setup_checks.mjs <folder>     check the index.html in another folder, such as _site/setup

   The page runs in a browser. Its results go to tests/setup_compare.py, which recomputes them
   with the generator, the preflight, the workflow template and the Initech sample.
   Install Playwright first: npm install --no-save --no-package-lock playwright
   Playwright's own Chromium needs npx playwright install chromium (or --only-shell for headless only).
   Set RP_BROWSER_CHANNEL (for example chrome) to use an installed browser instead, but not msedge: installed
   Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync their browser
   data into it.
   Set RP_BROWSER_ENGINE (firefox or webkit) to use another engine. tests/browser_engine.mjs reads both.
   Set PYTHON to choose the Python interpreter. The default is python3, then python. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engine, launch } from "./browser_engine.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const COMPARE = join(HERE, "setup_compare.py");
const folder = resolve(process.argv[2] || join(HERE, "..", "setup"));

function serve(root) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = normalize(join(root, path === "/" ? "index.html" : path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    try {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise(ok => server.listen(0, "127.0.0.1", () => ok(server)));
}

// The pattern sets mix ordinary use with the gitignore habits the page warns about.
const SETS = [
  {},
  { exclude: ["memos/_drafts/**", "_archive/**", "*.md", "drafts/", "/forms/**", "**/*.csv"] },
  { includeHidden: true, exclude: ["**/*.pem", "teams/**/README.md", "!README.md", "[ab].md", "?ata/**", "**"] },
];
const CONFIGS = [
  "[]", '"x"', "null", "3", "{}", '{"title": 1}', '{"title": null}', '{"description": ["a"]}',
  '{"exclude": "a"}', '{"exclude": [1]}', '{"exclude": ["a", true]}', '{"includeHidden": "false"}',
  '{"includeHidden": 1.5}', '{"sandboxHtml": 0}', '{"title": "caf\\u00e9", "exclude": ["a"], "includeHidden": true}',
  '{"unknown": 1, "sandboxHtml": true}', '{"title": 1, "exclude": 2}',
  '{"search": false}', '{"search": true}', '{"search": "false"}', '{"search": 0}',
];
const PREFLIGHT = [];
for (const repoVis of ["public", "private", "internal"])
  for (const siteVis of ["public", "private", "unknown"])
    for (const allowPrivate of [false, true])
      for (const requirePrivate of [false, true]) PREFLIGHT.push({ repoVis, siteVis, allowPrivate, requirePrivate });

const server = await serve(folder);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await launch();
const problems = [];
let page;
try {
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  // The page must load nothing from the network.
  page.on("request", r => { if (!r.url().startsWith(base) && !r.url().startsWith("data:")) problems.push(`The page requested ${r.url()}`); });
  await page.goto(base);
  await page.waitForFunction(() => window.__setup && document.querySelectorAll("#form .sec").length > 0);

  const ui = await page.evaluate(() => ({
    sections: document.querySelectorAll("#form .sec").length,
    tabs: [...document.querySelectorAll("#tabs .tab")].map(t => t.dataset.tab),
    stamp: document.querySelector("#ruleStamp").textContent,
    checks: document.querySelector("#pane-checks").textContent.length,
  }));
  if (ui.sections !== 8) problems.push(`Expected 8 form sections, found ${ui.sections}`);
  if (ui.tabs.join(",") !== "summary,workflow,config,dependabot,checks,inventory") problems.push(`Unexpected tabs: ${ui.tabs.join(",")}`);
  if (!/^Rules from repo-pages v\d+\.\d+\.\d+$/.test(ui.stamp)) problems.push(`Unexpected rule stamp: ${ui.stamp}`);
  if (!ui.checks) problems.push("The Checks tab is empty");

  const data = await page.evaluate(({ SETS, CONFIGS, PREFLIGHT }) => {
    const H = window.__setup;
    H.reset();
    const out = {
      constants: { RELEASE: H.RELEASE, DEFAULT_EXCLUDE: H.DEFAULT_EXCLUDE, RESERVED: H.RESERVED, VIEWER_DIR: H.VIEWER_DIR, REGULAR_MODES: H.REGULAR_MODES, CONFIG_TYPES: H.CONFIG_TYPES },
      defaultWorkflow: H.buildWorkflow(),
      defaultConfig: H.configText(),
      samples: H.samples,
    };
    out.classify = SETS.map(set => { H.reset(); H.set(JSON.parse(JSON.stringify(set))); return { set, rows: H.classify(H.samples.modes) }; });
    out.configErrors = CONFIGS.map(text => [text, H.checkConfig(JSON.parse(text), ".github/repo-pages.json")]);
    out.preflight = PREFLIGHT.map(c => [c, H.preflight(c)]);
    out.presets = H.PRESETS.map(p => { H.reset(); H.set(JSON.parse(JSON.stringify(p.set))); return [p.id, H.configText()]; });
    H.reset();
    return out;
  }, { SETS, CONFIGS, PREFLIGHT });

  // The search switch survives an import: false, then true, then a config with no search key, each through the page's own import.
  for (const [text, on, written] of [['{"search": false}', false, false], ['{"search": true}', true, undefined], ['{"title": "Notes"}', true, undefined]]) {
    await page.evaluate(() => window.__setup.reset());
    await page.fill("#importBox", text);
    await page.click("#importBtn");
    const seen = await page.evaluate(() => ({ on: document.querySelector('[data-toggle="search"]').getAttribute("aria-checked"), config: window.__setup.configText() }));
    let cfg = {};
    try { cfg = JSON.parse(seen.config || "{}"); } catch { problems.push(`Importing ${text} exported text that is not JSON: ${seen.config}`); }
    if (seen.on !== String(on)) problems.push(`Importing ${text} left the search switch at ${seen.on}, not ${on}`);
    if (cfg.search !== written) problems.push(`Importing ${text} exported search ${JSON.stringify(cfg.search)}, not ${JSON.stringify(written)}`);
  }
  await page.evaluate(() => window.__setup.reset());

  // A file a browser opens as a document runs on the site's origin at its own address, so the page flags it whatever sandboxHtml says.
  const docFlags = await page.evaluate(() => {
    const H = window.__setup;
    H.reset();
    H.set({ sandboxHtml: true });
    const rows = H.classify("a.html\nb.svg\nc.xml\nd.xhtml\ne.xht\nf.shtml\ng.htm\nh.txt");
    H.reset();
    return rows.map(r => r[0] + ":" + r[1]).join(" ");
  });
  const wantFlags = "a.html:flag b.svg:flag c.xml:pub d.xhtml:flag e.xht:flag f.shtml:flag g.htm:flag h.txt:pub";
  if (docFlags !== wantFlags) problems.push(`With sandboxHtml on, the page classified ${docFlags}, not ${wantFlags}`);

  // A link may open the page on one of its own presets with #preset=<id>, and on nothing else.
  // Each case loads a fresh page, because a change of hash alone does not reload the page.
  const presets = await page.evaluate(() => window.__setup.PRESETS.map(p => ({ id: p.id, name: p.name, set: p.set })));
  // Pages outside this repository link to these ids, so decision 0006 (setup preset links) keeps every one.
  for (const id of ["template", "docs", "team", "gallery", "pinned"])
    if (!presets.some(p => p.id === id)) problems.push(`The page has no preset "${id}", which decision 0006 promises to links outside this repository`);
  const LINKS = presets.map(p => [p.id, p])
    .concat(["nope", "constructor", "__proto__", "toString", "DOCS", "docs&title=x", "docs%20", "", "%3Cimg%3E"].map(h => [h, null]));
  for (const [hash, want] of LINKS) {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    tab.on("pageerror", e => pageErrors.push(`#preset=${hash}: ${e.message}`));
    tab.on("request", r => { if (!r.url().startsWith(base) && !r.url().startsWith("data:")) problems.push(`The page requested ${r.url()}`); });
    await tab.goto(`${base}#preset=${hash}`);
    await tab.waitForFunction(() => window.__setup && document.querySelectorAll("#form .sec").length > 0);
    const seen = await tab.evaluate(() => ({
      selected: [...document.querySelectorAll(".preset.selected")].map(b => b.dataset.preset),
      note: (document.querySelector("#presetNote") || { textContent: "" }).textContent,
      title: window.__setup.state.title,
      titleBox: document.querySelector("#f-title").value,
      config: window.__setup.configText(),
    }));
    if (want) {
      const example = ["title", "description", "exclude"].some(k => k in want.set);
      if (seen.selected.join() !== want.id) problems.push(`#preset=${hash} selected ${seen.selected.join() || "nothing"}, not ${want.id}`);
      if (!seen.note.includes(`“${want.name}”`)) problems.push(`#preset=${hash} showed no note naming the preset: "${seen.note}"`);
      if (example !== seen.note.includes("fictional Initech")) problems.push(`#preset=${hash} ${example ? "did not tell" : "told"} the visitor to replace example values`);
      if (seen.title !== (want.set.title || "") || seen.titleBox !== seen.title) problems.push(`#preset=${hash} set the title to "${seen.title}", shown as "${seen.titleBox}", not "${want.set.title || ""}"`);
      const fresh = await tab.evaluate(p => { const H = window.__setup; H.reset(); H.set(JSON.parse(JSON.stringify(p))); return H.configText(); }, want.set);
      if (seen.config !== fresh) problems.push(`#preset=${hash} wrote a config that differs from clicking the preset`);
      // Choosing another preset clears the note, which would no longer describe the form.
      const other = presets.find(p => p.id !== want.id);
      await tab.click(`[data-preset="${other.id}"]`);
      if (await tab.evaluate(() => (document.querySelector("#presetNote") || { textContent: "" }).textContent)) problems.push(`#preset=${hash} kept its note after the visitor chose ${other.id}`);
    } else {
      if (seen.selected.join() !== "template" || seen.note || seen.title !== "") problems.push(`#preset=${hash} was not ignored: selected ${seen.selected.join()}, title "${seen.title}", note "${seen.note}"`);
    }
    await tab.close();
  }

  // No sideways scroll at phone width.
  await page.setViewportSize({ width: 375, height: 800 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) problems.push(`The page scrolls sideways by ${overflow}px at 375px wide`);
  for (const e of pageErrors) problems.push(`Page error: ${e}`);

  const candidates = process.env.PYTHON ? [process.env.PYTHON] : ["python3", "python"];
  let run;
  for (const py of candidates) {
    run = spawnSync(py, [COMPARE], { input: JSON.stringify(data), encoding: "utf8" });
    if (!run.error) break;
  }
  if (run.error) problems.push(`Could not run Python: ${run.error.message}`);
  else {
    process.stdout.write(run.stdout);
    process.stderr.write(run.stderr);
    if (run.status !== 0) problems.push("tests/setup_compare.py found differences");
  }
} finally {
  await browser.close();
  server.close();
}
for (const p of problems) console.error(`FAIL: ${p}`);
console.log(problems.length ? `setup checks: ${problems.length} problem(s)` : "setup checks: all passed");
process.exit(problems.length ? 1 : 0);
