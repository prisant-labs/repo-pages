#!/usr/bin/env node
/* Check that an ordinary built site, the kind the action publishes, serves what each page needs.

   The browser checks run against the demo, which inlines marked, DOMPurify and every generated
   side file into the page. An ordinary site loads them by URL instead, so a wrong MARKED_SRC,
   a wrong name under "outputs" or a missing shard would pass the browser checks while every
   published site broke. This check opens a list of routes on an ordinary build. Each entry is a
   route plus the requests that route must make and get a 200 for, and it fails on any miss.

   Usage:
     node tests/run_render_check.mjs <site-folder> [<route>]   default route: #/p/README.md

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Set RP_BROWSER_CHANNEL (for example msedge or chrome) to use an installed browser. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

const target = process.argv[2];
const route = process.argv[3] || "#/p/README.md";
if (!target) { console.error("Usage: node tests/run_render_check.mjs <site-folder> [<route>]"); process.exit(2); }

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
if (!shardPaths.length && await hasHeadings()) problems.push("the build has Markdown headings but site-data.json lists no outputs.search");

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

const server = await serve(root);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: process.env.RP_BROWSER_CHANNEL || undefined });
let routes = 0;
try {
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
} catch (e) {
  problems.push(e.message);
} finally {
  await browser.close();
  server.close();
}
for (const p of problems) console.error(`FAIL: ${p}`);
if (!problems.length) console.log(`PASS: ${routes} routes on the ordinary site made every request they need.`);
process.exit(problems.length ? 1 : 0);
