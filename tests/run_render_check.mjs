#!/usr/bin/env node
/* Check that an ordinary built site, the kind the action publishes, serves what each page needs.

   The browser checks run against the demo, which inlines marked, DOMPurify and every generated
   side file into the page. An ordinary site loads them by URL instead, so a wrong MARKED_SRC,
   a wrong name under "outputs" or a missing shard would pass the browser checks while every
   published site broke. This check opens a list of routes on an ordinary build. Each entry is a
   route plus the requests that route must make and get a 200 for, and it fails on any miss.

   Usage:
     node tests/run_render_check.mjs <site-folder> [<route>] [--search-off]   default route: #/p/README.md

   Pass --search-off for a site built with "search": false. The check then expects no outputs.search and
   skips the heading assertion. Without it, a build with Markdown headings must list search shards.

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Set RP_BROWSER_CHANNEL (for example msedge or chrome) to use an installed browser. */
import { createServer } from "node:http";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const expectOff = args.includes("--search-off"); // the target is a build with "search": false
const [target, routeArg] = args.filter(a => a !== "--search-off");
const route = routeArg || "#/p/README.md";
if (!target) { console.error("Usage: node tests/run_render_check.mjs <site-folder> [<route>] [--search-off]"); process.exit(2); }

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".md": "text/markdown; charset=utf-8" };
const root = resolve(target);
const read = async path => readFile(join(root, path), "utf-8");
const listed = v => (typeof v === "string" ? [v] : Array.isArray(v) ? v.filter(p => typeof p === "string") : []);

function serve(folder) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = normalize(join(folder, path === "/" ? "index.html" : path));
    if (!file.startsWith(folder)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise(ok => server.listen(0, "127.0.0.1", () => ok(server)));
}

/* What to check. Each entry:
     route     the hash route to open
     ready     a selector that shows the page has drawn
     requests  [{ name, match }]: a request the route must make, matched against the URL
               path (a RegExp, or a site-relative path), and the status it must get
     absent    [path]: site-relative paths the route must not request, such as a lazy file
     verify    async (page, problems) for anything else the route must show */
const data = JSON.parse(await read("site-data.json"));
const refsPath = listed(data.outputs && data.outputs.refs)[0];
const shardPaths = listed(data.outputs && data.outputs.search);
const refs = refsPath ? JSON.parse(await read(refsPath)) : null;

// A build with Markdown headings must list search shards. Without this, a build that dropped
// outputs.search would pass, because an entry is added only when shards are listed.
const problems = [];
const hasHeadings = async () => {
  for (const f of data.files) {
    if (/\.(md|markdown)$/i.test(f.path) && /^ {0,3}#{1,6}[ \t]+\S/m.test(await read(f.path))) return true;
  }
  return false;
};
if (expectOff) {
  if (shardPaths.length) problems.push("--search-off was given, but site-data.json lists outputs.search");
  console.log("note: --search-off, so the heading assertion is skipped and the build must list no outputs.search");
} else if (!shardPaths.length && await hasHeadings()) problems.push("the build has Markdown headings but site-data.json lists no outputs.search");

const checks = [{
  route,
  ready: ".md-body h1, .md-body h2, .md-plain",
  absent: shardPaths, // the search index loads on first use of Find or the search page, not at boot
  requests: [
    { name: "marked", match: /\/_viewer\/vendor\/marked-[^/]+\.js$/ },
    { name: "DOMPurify", match: /\/_viewer\/vendor\/purify-[^/]+\.js$/ },
  ],
  async verify(page, problems) {
    const seen = await page.evaluate(() => ({
      plain: document.querySelectorAll(".md-plain").length,
      heading: document.querySelector(".md-body h1, .md-body h2")?.textContent.trim() || "",
      marked: typeof window.marked !== "undefined",
      purify: typeof window.DOMPurify !== "undefined",
    }));
    if (!seen.marked || !seen.purify) problems.push("marked or DOMPurify is not defined in the page");
    if (seen.plain) problems.push("the document fell back to plain text (.md-plain)");
    if (!seen.heading) problems.push("no rendered heading in .md-body");
    return seen;
  },
}];

if (refsPath && Object.keys(refs.refs).length) {
  const [file, list] = Object.entries(refs.refs)[0];
  checks.push({
    route: "#/p/" + file,
    ready: "#refsBtn",
    requests: [{ name: refsPath, match: "/" + refsPath }],
    async verify(page, problems) {
      const label = (await page.textContent("#refsBtn")).trim();
      if (!label.endsWith(String(list.length + ((refs.more || {})[file] || 0)))) problems.push(`no Referenced by button with the right count on ${file} (got "${label}")`);
      return { label };
    },
  });
}

if (shardPaths.length) {
  // The search page asks for the shards itself, so a wrong or stale name fails here. The query is the first
  // indexed heading, so the page must also show a result that links to it.
  const published = new Set(data.files.map(f => f.path));
  const first = JSON.parse(await read(shardPaths[0])).docs.find(d => published.has(d[0]));
  const row = first ? first[1].find(r => /[\p{L}\p{N}]/u.test(r[3])) : null;
  const query = row ? row[3] : "";
  checks.push({
    route: "#/search?q=" + encodeURIComponent(query),
    ready: "#searchResults .head-hash", // a heading result, which only a loaded index can draw
    requests: shardPaths.map(p => ({ name: p, match: "/" + p })),
    async verify(page, problems) {
      let rows = 0;
      for (const p of shardPaths) {
        const shard = JSON.parse(await read(p));
        if (shard.v !== 1 || !Array.isArray(shard.docs)) { problems.push(`${p} is not a version 1 shard`); continue; }
        for (const [path, list] of shard.docs) {
          if (!published.has(path)) problems.push(`${p} lists ${path}, which is not published`);
          rows += list.length;
        }
      }
      if (!rows) problems.push("the search shards hold no rows");
      await page.waitForFunction(() => typeof SEARCH !== "undefined" && SEARCH.state === "ready", null, { timeout: 15000 }).catch(() => {});
      const seen = await page.evaluate(([path, text]) => ({
        state: SEARCH.state,
        heading: [...document.querySelectorAll("#searchResults a.result")].some(a => a.dataset.file === path && /#h-/.test(a.getAttribute("href")) && a.querySelector("mark") && a.textContent.includes(text)),
        note: (document.querySelector(".search-note") || {}).textContent || "",
      }), [first ? first[0] : "", query]);
      if (seen.state !== "ready") problems.push(`the search index did not load on the ordinary site (${seen.state})`);
      if (!seen.heading) problems.push(`no heading result for "${query}" on the search page`);
      return { shards: shardPaths.length, rows, ...seen };
    },
  });
}

/* The search off switch. A repository whose config sets "search": false is built beside the same repository
   without the key. The word below sits only in a heading, so the build that has an index must find it, which
   proves the word can be found at all, and the build without one must show no heading result, no error and
   no request for a search shard. */
const WORD = "zebrafish";
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const python = [process.env.RP_PYTHON, "python3", "python"].filter(Boolean).find(c => spawnSync(c, ["--version"]).status === 0);
const scratch = mkdtempSync(join(tmpdir(), "rp-render-"));
let offRoot = "", onRoot = "";
function makeFixtures() {
  const repo = join(scratch, "repo");
  const git = (...args) => execFileSync("git", ["-c", "commit.gpgsign=false", "-C", repo, ...args], { stdio: "pipe", env: { ...process.env, GIT_AUTHOR_NAME: "Ann", GIT_AUTHOR_EMAIL: "ann@example.com", GIT_COMMITTER_NAME: "Ann", GIT_COMMITTER_EMAIL: "ann@example.com" } });
  mkdirSync(join(repo, "docs"), { recursive: true });
  mkdirSync(join(repo, ".github"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "# Notes\n\nA small repository.\n");
  writeFileSync(join(repo, "docs/guide.md"), `# Guide\n\n## ${WORD[0].toUpperCase() + WORD.slice(1)} telemetry\n\nPlain text.\n`);
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "Add notes");
  const build = out => execFileSync(python, [join(repoRoot, "generator/build_site.py"), "--repo", repo, "--viewer", join(repoRoot, "viewer"), "--out", out], { stdio: "pipe" });
  offRoot = join(scratch, "off");
  onRoot = join(scratch, "on");
  writeFileSync(join(repo, ".github/repo-pages.json"), JSON.stringify({ search: false }));
  build(offRoot);
  rmSync(join(repo, ".github/repo-pages.json"));
  build(onRoot);
}

// Types a query into Find and waits for the debounced result: a heading row, or the names-only note.
async function findWord(browser, siteRoot, expectHeading) {
  const srv = await serve(siteRoot), host = `http://127.0.0.1:${srv.address().port}/`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const seen = { requests: [], errors: [] };
  page.on("request", r => seen.requests.push(new URL(r.url()).pathname));
  page.on("pageerror", e => seen.errors.push(`page error: ${e.message}`));
  // The browser asks for /favicon.ico on its own, and the test server has none, so that one 404 is not the viewer's.
  const own = url => !/\/favicon\.ico$/.test(new URL(url).pathname);
  page.on("console", m => { if (m.type() === "error" && own(m.location().url || host)) seen.errors.push(`console error: ${m.text()}`); });
  page.on("response", r => { if (r.status() >= 400 && own(r.url())) seen.errors.push(`${r.status()} for ${new URL(r.url()).pathname}`); });
  await page.goto(host + "#/p/README.md");
  await page.waitForSelector(".md-body h1, .md-body h2, .md-plain", { timeout: 15000 });
  await page.click("#searchTrigger");
  await page.fill("#paletteInput", WORD);
  await page.waitForFunction(expect => expect ? document.querySelector("#paletteList .head-hash") : /names only/.test(document.querySelector("#paletteNote").textContent), expectHeading, { timeout: 15000 }).catch(() => {});
  await page.waitForLoadState("networkidle");
  const got = await page.evaluate(() => ({
    state: SEARCH.state,
    headings: document.querySelectorAll("#paletteList .head-hash").length,
    note: document.querySelector("#paletteNote").textContent,
  }));
  await page.fill("#paletteInput", "guide"); // a file name must still be found, with or without the index
  await page.waitForFunction(() => [...document.querySelectorAll("#paletteList .palette-item")].some(el => /guide\.md/.test(el.textContent)), null, { timeout: 15000 }).catch(() => {});
  got.nameHit = await page.evaluate(() => [...document.querySelectorAll("#paletteList .palette-item")].some(el => /guide\.md/.test(el.textContent)));
  got.shardRequests = seen.requests.filter(p => p.includes("/_viewer/search/"));
  got.errors = seen.errors;
  await context.close();
  srv.close();
  return got;
}

let server, browser, base = "";
let routes = 0;
try {
  server = await serve(root);
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ channel: process.env.RP_BROWSER_CHANNEL || undefined });
  if (python) makeFixtures();
  else problems.push("no Python found to build the search off-switch sites (set RP_PYTHON)");
  for (const check of checks) {
    // A fresh context for each route, so a file an earlier route loaded is requested again.
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const statuses = {};
    page.on("pageerror", e => problems.push(`page error: ${e.message}`));
    page.on("response", r => { statuses[new URL(r.url()).pathname] = r.status(); });
    await page.goto(base + check.route);
    await page.waitForSelector(check.ready, { timeout: 15000 });
    const got = {};
    for (const want of check.requests) {
      const hit = Object.keys(statuses).find(p => (want.match instanceof RegExp ? want.match.test(p) : p === want.match));
      const status = hit ? statuses[hit] : undefined;
      got[want.name] = status;
      if (status !== 200) problems.push(`${check.route}: ${want.name} was not served (${status ? "status " + status : "no matching request"})`);
    }
    if ((check.absent || []).length) await page.waitForLoadState("networkidle"); // a late request would arrive by now
    for (const path of check.absent || []) if (statuses["/" + path] !== undefined) problems.push(`${check.route}: ${path} was requested before it was needed`);
    const shown = await check.verify(page, problems);
    routes++;
    console.log(`${base}${check.route} ${JSON.stringify({ ...shown, requests: got })}`);
    await context.close();
  }
  if (offRoot) {
    const off = JSON.parse(await readFile(join(offRoot, "site-data.json"), "utf-8"));
    if (off.outputs && off.outputs.search) problems.push('"search": false still lists outputs.search in site-data.json');
    const on = await findWord(browser, onRoot, true);
    if (on.state !== "ready" || !on.headings) problems.push(`the control site, built with an index, shows no heading result for "${WORD}" (${JSON.stringify(on)})`);
    if (existsSync(join(offRoot, "_viewer/search"))) problems.push('"search": false still wrote a _viewer/search folder');
    if (!on.nameHit) problems.push("the control site does not find a file by name");
    const got = await findWord(browser, offRoot, false);
    if (!got.nameHit) problems.push('"search": false no longer finds a file by name');
    if (got.headings) problems.push(`"search": false still shows a heading result for "${WORD}"`);
    if (got.state !== "none") problems.push(`"search": false left the search index in state ${got.state}, not none`);
    if (!/names only/.test(got.note)) problems.push(`"search": false shows no names-only note (got "${got.note}")`);
    if (got.shardRequests.length) problems.push(`"search": false still requested ${got.shardRequests.join(", ")}`);
    for (const e of got.errors) problems.push(`"search": false build: ${e}`);
    routes++;
    console.log(`search off-switch ${JSON.stringify({ control: { state: on.state, headings: on.headings }, off: { state: got.state, headings: got.headings, note: got.note, nameHit: got.nameHit, shardRequests: got.shardRequests.length, errors: got.errors.length } })}`);
  }
} catch (e) {
  problems.push(e.message);
} finally {
  if (browser) await browser.close();
  if (server) server.close();
  rmSync(scratch, { recursive: true, force: true });
}
for (const p of problems) console.error(`FAIL: ${p}`);
if (!problems.length) console.log(`PASS: ${routes} routes on the ordinary site made every request they need.`);
process.exit(problems.length ? 1 : 0);
