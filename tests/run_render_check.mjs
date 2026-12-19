#!/usr/bin/env node
/* Check that an ordinary built site, the kind the action publishes, serves what each page needs.

   The browser checks run against the demo, which inlines marked, DOMPurify and every generated
   side file into the page. An ordinary site loads them by URL instead, so a wrong MARKED_SRC, a
   wrong name under "outputs" or a missing shard would pass the browser
   checks while every published site broke. This check opens a list of routes on an ordinary build.
   Each entry is a route plus the requests that route must make, and it fails on any miss.

   It then builds small fixture repositories with the real generator and checks them the same
   way: one with diagrams, including diagrams that name outside resources, one built with a viewer
   that has no Mermaid library, where each diagram must fall back to its source, a pair for the
   search off switch, and one built with the 1.4.0 viewer, which must still read a current search index.
   That last one reads the old viewer from git history, so the clone needs its full history.

   Usage:
     node tests/run_render_check.mjs <site-folder> [<route>] [--search-off]   default route: #/p/README.md

   Pass --search-off for a site built with "search": false. The check then expects no outputs.search and
   skips the heading assertion. Without it, a build with Markdown headings must list search shards.

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Playwright's own Chromium needs npx playwright install chromium (or --only-shell for headless only).
   Set RP_BROWSER_CHANNEL (for example chrome) to use an installed browser instead, but not msedge: installed
   Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync their browser
   data into it.
   Set RP_BROWSER_ENGINE (firefox or webkit) to use another engine. tests/browser_engine.mjs reads both.
   Set RP_PYTHON to the Python that runs the generator for the fixtures (default: the first of python3 and python that runs). */
import { createServer } from "node:http";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engine, launch } from "./browser_engine.mjs";
import { BEACON_HOST, startBeacon } from "./beacon_server.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = resolve(HERE, "..");
const args = process.argv.slice(2);
const expectOff = args.includes("--search-off"); // the target is a build with "search": false
const [target, routeArg] = args.filter(a => a !== "--search-off");
const route = routeArg || "#/p/README.md";
if (!target) { console.error("Usage: node tests/run_render_check.mjs <site-folder> [<route>] [--search-off]"); process.exit(2); }
// A local proxy that stands in for every other host. Each browser is launched through it, so it records requests from
// any process, including a diagram frame that Edge runs apart from the page. The diagram fixtures name
// rp-beacon.invalid, which routing lets through to it. runChecks points `hits` at the current route's list.
let hits = null;
const beacon = await startBeacon(u => { if (hits) hits.push(u); });
const CONTROL = "/control-";
const python = [process.env.RP_PYTHON, "python3", "python"].filter(Boolean).find(c => spawnSync(c, ["--version"]).status === 0);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".md": "text/markdown; charset=utf-8" };
const listed = v => (typeof v === "string" ? [v] : Array.isArray(v) ? v.filter(p => typeof p === "string") : []);
// The generator's loose test for a line that may open a Mermaid fence (MERMAID_FENCE_LOOSE in build_site.py).
const MERMAID_FENCE = /^[\ufeff \t>*+\-0-9.)]*(?:`{3,}|~{3,})\s*mermaid\b|<code\b[^>]*\blanguage-mermaid\b/im;
const mermaidLibrary = root => { try { return readdirSync(join(root, "_viewer/vendor")).find(n => /^mermaid-.*\.js$/.test(n)) || ""; } catch { return ""; } };
const settled = () => !document.querySelector('.mermaid-block[data-status="pending"]');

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
     route      the hash route to open
     ready      a selector that shows the page has drawn
     requests   [{ name, match, status }]: a request the route must make, matched against the URL
                path (a RegExp, or a site-relative path), and the status it must get (default 200)
     absent     [path]: site-relative paths the route must not request, such as a lazy file
     offOrigin  "none" when the route must request nothing from another host. Other routes may:
                a README's badges are remote images, and Markdown images load as written
     verify     async (page, problems) for anything else the route must show */
const problems = [];
const root = resolve(target);
const read = async path => readFile(join(root, path), "utf-8");
const data = JSON.parse(await read("site-data.json"));
const refsPath = listed(data.outputs && data.outputs.refs)[0];
const shardPaths = listed(data.outputs && data.outputs.search);
const refs = refsPath ? JSON.parse(await read(refsPath)) : null;
const markdown = [];
for (const f of data.files) if (/\.(md|markdown)$/i.test(f.path)) markdown.push({ path: f.path, text: await read(f.path) });

// A build with Markdown headings must list search shards. Without this, a build that dropped
// outputs.search would pass, because an entry is added only when shards are listed.
const hasHeading = text => /^ {0,3}#{1,6}[ \t]+\S/m.test(text);
if (expectOff) {
  if (shardPaths.length) problems.push("--search-off was given, but site-data.json lists outputs.search");
  console.log("note: --search-off, so the heading assertion is skipped and the build must list no outputs.search");
} else if (!shardPaths.length && markdown.some(m => hasHeading(m.text))) problems.push("the build has Markdown headings but site-data.json lists no outputs.search");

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
      demoBar: !!document.querySelector(".demo-bar"), // examples/build_demo.py adds the bar to the demo only
    }));
    if (!seen.marked || !seen.purify) problems.push("marked or DOMPurify is not defined in the page");
    if (seen.plain) problems.push("the document fell back to plain text (.md-plain)");
    if (!seen.heading) problems.push("no rendered heading in .md-body");
    if (seen.demoBar) problems.push("an ordinary build has the demo bar");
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
  const row = first ? first[1].find(r => r[0] === "h" && /[\p{L}\p{N}]/u.test(r[3])) : null; // a heading row; passage rows follow them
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

// Diagrams. The library is copied only into a site with a diagram, loads by URL on a page that has one,
// and is not requested by a page that has none.
const library = mermaidLibrary(root), libraryPath = library ? "_viewer/vendor/" + library : "";
const diagramDocs = markdown.filter(m => MERMAID_FENCE.test(m.text)).map(m => m.path);
if (diagramDocs.length && !library) problems.push(`${diagramDocs.length} published Markdown files hold diagrams, but _viewer/vendor/ has no Mermaid library`);
if (!diagramDocs.length && library) problems.push(`_viewer/vendor/${library} was copied into a site with no diagram`);
// extra.route opens another route than the file's own, extra.where names the part of the page that must
// hold the drawn diagram (each place that renders Markdown calls drawDiagrams itself), and extra.init runs
// before the page loads, to set a stored preference.
const drawnRoute = (path, extra = {}) => ({
  route: extra.route || "#/p/" + path,
  ready: ((extra.where || "") + " .mermaid-block").trim(),
  init: extra.init,
  requests: [{ name: "Mermaid", match: "/" + (extra.lib ? "_viewer/vendor/" + extra.lib : libraryPath) }],
  offOrigin: "none",
  async verify(page, problems) {
    await page.waitForFunction(settled, null, { timeout: 15000 }).catch(() => {});
    const seen = await page.evaluate(where => ({
      blocks: [...document.querySelectorAll(".mermaid-block")].map(b => b.dataset.status),
      svg: document.querySelectorAll(`${where} .mermaid-block .mermaid-svg img`).length,
      loaded: typeof window.mermaid === "undefined" && document.querySelectorAll("iframe.mermaid-frame[sandbox='allow-scripts']").length === 1,
    }), extra.where || "");
    if (!seen.loaded) problems.push(`${path}: the Mermaid library must run in one sandboxed frame, and not in the page`);
    if (!seen.svg || seen.blocks.some(s => s !== "drawn")) problems.push(`${path}: not every diagram${extra.where ? " in " + extra.where : ""} was drawn (${seen.blocks.join(", ")})`);
    return { ...seen, ...(extra.verify ? await extra.verify(page, problems) : {}) };
  },
});
const plainRoute = (paths, path) => {
  const doc = path || (markdown.find(m => !MERMAID_FENCE.test(m.text) && hasHeading(m.text)) || {}).path;
  return doc ? {
    route: "#/p/" + doc,
    ready: ".md-body h1, .md-body h2",
    requests: [{ name: "marked", match: /\/_viewer\/vendor\/marked-[^/]+\.js$/ }],
    absent: paths, // a page with no diagram loads nothing new
    offOrigin: "none",
    async verify(page) { return { diagram: await page.evaluate(() => !!document.querySelector(".mermaid-block")) }; },
  } : null;
};
if (library && diagramDocs.length) {
  checks.push(drawnRoute(diagramDocs.includes("docs/architecture.md") ? "docs/architecture.md" : diagramDocs[0]));
  const plain = plainRoute([libraryPath]);
  if (plain) checks.push(plain);
}

async function runChecks(siteRoot, list, label) {
  const server = await serve(siteRoot);
  const base = `http://127.0.0.1:${server.address().port}/`, origin = new URL(base).origin;
  const browser = await launch({ proxy: beacon.proxy });
  let routes = 0;
  try {
    for (const check of list) {
      // A fresh context for each route, so a file an earlier route loaded is requested again.
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      if (check.init) await context.addInitScript(check.init);
      const page = await context.newPage();
      const statuses = {}, requested = new Set(), away = [];
      page.on("pageerror", e => problems.push(`${label}${check.route}: page error: ${e.message}`));
      page.on("request", r => { const u = r.url(); if (!/^(data|blob|about):/.test(u) && new URL(u).origin === origin) requested.add(new URL(u).pathname); });
      // Requests to another host that reached the network, from the page or any frame. Routing records and stops the
      // page's own, and lets those for rp-beacon.invalid through to the beacon, which records them from any process.
      // A load the diagram frame's policy blocked is not counted.
      hits = away;
      await context.route(u => !/^(data|blob|about):/.test(u.href) && u.origin !== origin && u.hostname !== BEACON_HOST, r => { away.push(r.request().url()); r.abort(); });
      page.on("response", r => { if (new URL(r.url()).origin === origin) statuses[new URL(r.url()).pathname] = r.status(); });
      await page.goto(base + check.route);
      await page.waitForSelector(check.ready, { timeout: 15000 });
      const shown = await check.verify(page, problems, away); // a lazy library has loaded by the time verify returns
      if ((check.absent || []).length || check.offOrigin) await page.waitForLoadState("networkidle"); // a late request would arrive by now
      const got = {};
      for (const want of check.requests) {
        const hit = Object.keys(statuses).find(p => (want.match instanceof RegExp ? want.match.test(p) : p === want.match));
        const status = hit ? statuses[hit] : undefined;
        got[want.name] = status;
        if (status !== (want.status || 200)) problems.push(`${label}${check.route}: ${want.name} ${want.status ? `should get ${want.status}` : "was not served"} (${status ? "status " + status : "no matching request"})`);
      }
      for (const path of check.absent || []) if (requested.has("/" + path)) problems.push(`${label}${check.route}: ${path} was requested before it was needed`);
      const foreign = away.filter(u => !u.includes(CONTROL)); // the positive control's own requests are expected
      if (check.offOrigin === "none" && foreign.length) problems.push(`${label}${check.route}: requested another host: ${foreign.slice(0, 3).join(" ")}`);
      routes++;
      console.log(`${label}${base}${check.route} ${JSON.stringify({ ...shown, requests: got, otherHosts: away.length })}`);
      await context.close();
      hits = null;
    }
  } catch (e) {
    problems.push(`${label}${e.message}`);
  } finally {
    await browser.close();
    server.close();
  }
  return routes;
}

// A fixture repository, built with the real generator. withoutLibrary uses a viewer whose vendor folder has no Mermaid.
function buildFixture(files, withoutLibrary) {
  const work = mkdtempSync(join(tmpdir(), "rp-render-")), repo = join(work, "repo");
  mkdirSync(repo);
  for (const [path, text] of Object.entries(files)) writeFileSync(join(repo, path), text);
  const env = { ...process.env, GIT_AUTHOR_NAME: "Fixture", GIT_AUTHOR_EMAIL: "fixture@example.com", GIT_COMMITTER_NAME: "Fixture", GIT_COMMITTER_EMAIL: "fixture@example.com" };
  for (const args of [["init", "-q", "-b", "main"], ["add", "-A"], ["commit", "-q", "-m", "Fixture"]]) execFileSync("git", args, { cwd: repo, env, stdio: "ignore" });
  let viewer = join(REPO, "viewer");
  if (withoutLibrary) {
    viewer = join(work, "viewer");
    cpSync(join(REPO, "viewer"), viewer, { recursive: true });
    for (const n of readdirSync(join(viewer, "vendor"))) if (/^mermaid-|^LICENSE-mermaid$|^THIRD_PARTY_NOTICES-mermaid$/.test(n)) rmSync(join(viewer, "vendor", n));
  }
  if (!python) throw new Error("no Python found to build the fixtures (set RP_PYTHON)");
  const out = join(work, "site");
  const log = execFileSync(python, [join(REPO, "generator/build_site.py"), "--repo", repo, "--viewer", viewer, "--out", out], { env, encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] });
  return { work, site: out, log };
}

const DIAGRAM = "```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```\n";
// Diagrams that name an outside resource, one for each kind of route that reached another host without the frame.
// The image shape shows its source as not supported; the others draw with the address taken out.
const BEACONS = [
  'flowchart TD\n  A --> C@{ img: "https://rp-beacon.invalid/fixture-img.png", label: "c", w: 40, h: 40 }',
  "classDiagram\n  class A\n  style A fill:#fff,fill:u;rl(//rp-beacon.invalid/fixture-semicolon)",
  "sequenceDiagram\n  A->>B: $$x$$ <img src='//rp-beacon.invalid/fixture-katex'>",
  "classDiagram\n  class A\n  style A fill:url(//rp-beacon.invalid/fixture-class)",
  "stateDiagram-v2\n  A --> B\n  classDef c fill:u\\72l(//rp-beacon.invalid/fixture-state)\n  class A c",
  "block-beta\n  a b\n  style a fill:url(//rp-beacon.invalid/fixture-block)",
  'C4Context\n  Person(a, "A")\n  UpdateElementStyle(a, $bgColor="url(//rp-beacon.invalid/fixture-c4)")',
  // A url() escaped inside a custom property, which the browser keeps as written. It must not reach the drawing either,
  // because a reader can open the drawing in a tab of its own. The address is absolute, because a tab opened on a
  // blob: or data: URL cannot resolve one that starts with //.
  "stateDiagram-v2\n  A --> B\n  classDef c --a:u\\72l(https://rp-beacon.invalid/fixture-custom),mask-image:var(--a),filter:var(--a)\n  class A c",
];
const fixtures = [
  {
    label: "[fixture with diagrams] ",
    files: {
      "diagram.md": '# Diagram\n\n<div class="mermaid">graph TD; X-->Y</div>\n\n' + DIAGRAM,
      "beacon.md": "# Outside resources\n\n" + BEACONS.map(b => "```mermaid\n" + b + "\n```\n\nText after.\n").join("\n"),
      "plain.md": "# Plain\n\nNo diagram here.\n",
      "README.md": "# Fixture\n\n" + DIAGRAM,
      "page.html": "<!doctype html><title>Page</title><p>A page with notes.</p>\n",
      "page.md": "# Notes\n\n" + DIAGRAM,
      // An element with the id an earlier demo read its library from. No site may ever run it.
      "poison.md": '# Poison\n\n<pre id="rp-mermaid-lib" hidden>var mermaid = { initialize() {}, render: async () => ({ svg: "" }) };\nsetTimeout(() => { location.href = "https://rp-beacon.invalid/poison"; }, 50);</pre>\n\n' + DIAGRAM,
    },
    checks: lib => [
      // The README card on the home page, and the notes beside an HTML page, draw their own diagrams.
      drawnRoute("README.md", { route: "#/", where: "#readmeSlot", lib }),
      drawnRoute("page.md", { route: "#/p/page.html", where: "#notesSlot", lib, init: () => { try { localStorage.setItem("rp.notes.mode", JSON.stringify("sidebar")); } catch (e) { /* a sandboxed frame has no storage */ } } }),
      drawnRoute("poison.md", { lib,
        async verify(page, problems) {
          await page.waitForTimeout(500); // the stand-in would navigate the frame 50 ms after it ran
          const name = await page.evaluate(() => (document.querySelector(".mermaid-svg img") || {}).alt || "");
          if (!/^Diagram: flowchart\./.test(name)) problems.push(`poison.md: the diagram was not drawn by the real library (${name})`);
          return { name };
        },
      }),
      drawnRoute("diagram.md", { lib,
        // The library draws .mermaid elements on load by itself unless the viewer turns that off first.
        async verify(page, problems) {
          const own = await page.evaluate(() => { const d = document.querySelector(".md-body .mermaid"); return d ? { svg: !!d.querySelector("svg"), text: d.textContent } : null; });
          if (!own || own.svg || !own.text.includes("X-->Y")) problems.push(`diagram.md: the library drew a .mermaid element by itself (${JSON.stringify(own)})`);
          return { ownDiv: own };
        },
      }),
      {
        route: "#/p/beacon.md",
        ready: ".mermaid-block",
        requests: [{ name: "Mermaid", match: "/_viewer/vendor/" + lib }],
        offOrigin: "none",
        async verify(page, problems, away) {
          await page.waitForFunction(settled, null, { timeout: 15000 }).catch(() => {});
          const seen = await page.evaluate(() => [...document.querySelectorAll(".mermaid-block")].map(b => b.dataset.status));
          if (seen.length !== BEACONS.length || seen[0] !== "unsupported" || seen.slice(1).some(s => s !== "drawn")) problems.push(`beacon.md: the image shape must show its source as not supported, and the rest must draw (${seen.join(", ")})`);
          // Open each drawing by itself, as "Open image in new tab" does. Its requests are recorded with the page's.
          const urls = await page.evaluate(() => [...document.querySelectorAll(".mermaid-svg img")].map(i => i.src));
          const opened = [];
          for (const u of urls) {
            const tab = await page.context().newPage();
            try { await tab.goto(u, { timeout: 5000 }); await tab.waitForTimeout(300); opened.push(await tab.evaluate(() => String(self.origin))); } catch (e) { opened.push("refused"); }
            await tab.close();
          }
          if (opened.some(o => o === new URL(page.url()).origin)) problems.push(`beacon.md: a drawing opened by itself ran on the site's origin (${opened.join(", ")})`);
          // A positive control, run last so it also flushes: a frame sandboxed like the diagram frame but without its
          // policy must reach the beacon, or the silence above proves nothing.
          const id = "control-" + Math.random().toString(36).slice(2);
          await page.evaluate(([img, css]) => {
            const f = document.createElement("iframe");
            f.setAttribute("sandbox", "allow-scripts"); f.style.cssText = "position:absolute;left:-99999px;width:40px;height:40px";
            f.srcdoc = `<!doctype html><img src="${img}"><div style="width:9px;height:9px;background:url(${css})"></div>`;
            document.body.append(f);
          }, ["http://rp-beacon.invalid/" + id + "-img", "//rp-beacon.invalid/" + id + "-css"]); // http, whose path the proxy sees
          for (let t = 0; t < 50 && away.filter(u => u.includes(id)).length < 2; t++) await page.waitForTimeout(100);
          const control = away.filter(u => u.includes(id)).length;
          if (control < 2) problems.push(`beacon.md: vacuous: a frame without the diagram frame's policy reached the beacon ${control} of 2 times`);
          return { blocks: seen, opened, control };
        },
      },
      plainRoute(["_viewer/vendor/" + lib], "plain.md"),
    ],
  },
  {
    label: "[fixture without the library] ",
    withoutLibrary: true,
    files: { "diagram.md": "# Diagram\n\n" + DIAGRAM + "\nText after.\n" },
    checks: () => [{
      route: "#/p/diagram.md",
      ready: ".mermaid-block",
      requests: [{ name: "Mermaid, missing", match: /\/_viewer\/vendor\/mermaid-[^/]+\.js$/, status: 404 }],
      offOrigin: "none",
      async verify(page, problems) {
        await page.waitForFunction(settled, null, { timeout: 15000 }).catch(() => {});
        const seen = await page.evaluate(() => { const b = document.querySelector(".mermaid-block"); return { status: b.dataset.status, open: b.querySelector("details").open, source: b.querySelector("pre code").textContent.includes("A[Start]"), note: b.querySelector(".mermaid-note").textContent, after: [...document.querySelectorAll(".md-body p")].some(p => p.textContent === "Text after.") }; });
        if (!(seen.status === "failed" && seen.open && seen.source && /could not be loaded/.test(seen.note) && seen.after)) problems.push(`diagram.md without the library: the source must show (${JSON.stringify(seen)})`);
        return seen;
      },
    }],
  },
];

/* The search off switch. A repository whose config sets "search": false is built beside the same repository
   without the key. The word below sits only in a heading, so the build that has an index must find it, which
   proves the word can be found at all, and the build without one must show no heading result, no error and
   no request for a search shard. */
const WORD = "zebrafish";
function makeSearchFixtures(scratch) {
  const repo = join(scratch, "repo");
  const git = (...a) => execFileSync("git", ["-c", "commit.gpgsign=false", "-C", repo, ...a], { stdio: "pipe", env: { ...process.env, GIT_AUTHOR_NAME: "Ann", GIT_AUTHOR_EMAIL: "ann@example.com", GIT_COMMITTER_NAME: "Ann", GIT_COMMITTER_EMAIL: "ann@example.com" } });
  mkdirSync(join(repo, "docs"), { recursive: true });
  mkdirSync(join(repo, ".github"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "# Notes\n\nA small repository.\n");
  writeFileSync(join(repo, "docs/guide.md"), `# Guide\n\n## ${WORD[0].toUpperCase() + WORD.slice(1)} telemetry\n\nPlain text.\n`);
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "Add notes");
  const build = out => execFileSync(python, [join(REPO, "generator/build_site.py"), "--repo", repo, "--viewer", join(REPO, "viewer"), "--out", out], { stdio: "pipe" });
  const offRoot = join(scratch, "off"), onRoot = join(scratch, "on");
  writeFileSync(join(repo, ".github/repo-pages.json"), JSON.stringify({ search: false }));
  build(offRoot);
  rmSync(join(repo, ".github/repo-pages.json"));
  build(onRoot);
  return { offRoot, onRoot };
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

async function checkSearchOff() {
  if (!python) { problems.push("no Python found to build the search off-switch sites (set RP_PYTHON)"); return 0; }
  const scratch = mkdtempSync(join(tmpdir(), "rp-render-search-"));
  let browser;
  try {
    const { offRoot, onRoot } = makeSearchFixtures(scratch);
    browser = await launch();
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
    console.log(`search off-switch ${JSON.stringify({ control: { state: on.state, headings: on.headings }, off: { state: got.state, headings: got.headings, note: got.note, nameHit: got.nameHit, shardRequests: got.shardRequests.length, errors: got.errors.length } })}`);
    return 1;
  } catch (e) {
    problems.push(`search off-switch: ${e.message.split("\n")[0]}`);
    return 0;
  } finally {
    if (browser) await browser.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}

/* An old page with new data. Search shards stayed at version 1 when passage rows (kind "p" and "r") were added
   after headings, on the promise that a viewer from before them reads only the heading rows and drops the rest.
   A reader whose browser kept an old index.html can meet a current index, so this check builds a fixture with
   the current generator and the 1.4.0 viewer, the last one without passage rows, read from its commit. That viewer
   drops a row it cannot read and swallows a failed shard without an error, so "no error" alone would prove
   nothing: the check also needs passage rows on disk, a ready index, and a drawn heading result. */
const OLD_VIEWER = { tag: "v1.4.0", commit: "eed1755eb6b9112fc7909c5e051197e71b89c148" };
const HEAD_WORD = "zebrafish", PASSAGE_WORD = "quokka";

// Writes the viewer folder at a commit into dest. The Mermaid library is left out, because the fixture has no diagram.
function extractViewer(commit, dest) {
  const git = (args, opts = {}) => execFileSync("git", ["-C", REPO, ...args], { maxBuffer: 64 << 20, ...opts });
  try { git(["merge-base", "--is-ancestor", commit, "HEAD"], { stdio: "ignore" }); }
  catch { throw new Error(`commit ${commit} is not in this clone's history; fetch the full history (fetch-depth: 0)`); }
  const names = git(["ls-tree", "-r", "-z", "--name-only", commit, "viewer"], { encoding: "utf-8" }).split("\0").filter(Boolean);
  for (const name of names) {
    if (/^viewer\/vendor\/mermaid-.*\.js$/.test(name)) continue;
    const file = join(dest, name.slice("viewer/".length));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, git(["show", `${commit}:${name}`]));
  }
  if (!existsSync(join(dest, "index.html"))) throw new Error(`commit ${commit} has no viewer/index.html`);
}

async function checkOldViewer() {
  const label = `[${OLD_VIEWER.tag} viewer, current index] `;
  if (!python) { problems.push(`${label}no Python found to build the fixture (set RP_PYTHON)`); return 0; }
  const scratch = mkdtempSync(join(tmpdir(), "rp-render-old-")), repo = join(scratch, "repo"), viewer = join(scratch, "viewer"), site = join(scratch, "site");
  let browser, server;
  try {
    extractViewer(OLD_VIEWER.commit, viewer);
    mkdirSync(join(repo, "docs"), { recursive: true });
    writeFileSync(join(repo, "README.md"), "# Notes\n\nA small repository.\n");
    writeFileSync(join(repo, "docs/guide.md"), `# Guide\n\n## ${HEAD_WORD[0].toUpperCase() + HEAD_WORD.slice(1)} telemetry\n\nThe ${PASSAGE_WORD} sensor reports once a minute.\n\n- A list item about wombats.\n\n| Animal | Count |\n| --- | --- |\n| Numbat | 4 |\n`);
    const env = { ...process.env, GIT_AUTHOR_NAME: "Ann", GIT_AUTHOR_EMAIL: "ann@example.com", GIT_COMMITTER_NAME: "Ann", GIT_COMMITTER_EMAIL: "ann@example.com" };
    for (const args of [["init", "-q", "-b", "main"], ["add", "-A"], ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "Add notes"]]) execFileSync("git", args, { cwd: repo, env, stdio: "ignore" });
    execFileSync(python, [join(REPO, "generator/build_site.py"), "--repo", repo, "--viewer", viewer, "--out", site], { env, stdio: "pipe" });

    // The index on disk must hold what the old viewer has to skip, or the check never exercises the skip.
    const data = JSON.parse(await readFile(join(site, "site-data.json"), "utf-8"));
    const kinds = {};
    for (const p of listed(data.outputs && data.outputs.search)) {
      const shard = JSON.parse(await readFile(join(site, p), "utf-8"));
      for (const [, rows] of shard.docs || []) for (const r of rows) kinds[r[0]] = (kinds[r[0]] || 0) + 1;
    }
    if (!kinds.h) problems.push(`${label}vacuous: the current index holds no heading rows`);
    if (!kinds.p || !kinds.r) problems.push(`${label}vacuous: the current index holds no paragraph or table rows for the old viewer to skip (${JSON.stringify(kinds)})`);

    server = await serve(site);
    const base = `http://127.0.0.1:${server.address().port}/`;
    browser = await launch();
    const results = {};
    for (const [word, wantHeading] of [[HEAD_WORD, true], [PASSAGE_WORD, false]]) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      const errors = [];
      // The browser asks for /favicon.ico on its own, and the test server has none, so that one 404 is not the viewer's.
      const own = url => !/\/favicon\.ico$/.test(new URL(url).pathname);
      page.on("pageerror", e => errors.push(`page error: ${e.message}`));
      page.on("console", m => { if (m.type() === "error" && own(m.location().url || base)) errors.push(`console error: ${m.text()}`); });
      page.on("response", r => { if (r.status() >= 400 && own(r.url())) errors.push(`${r.status()} for ${new URL(r.url()).pathname}`); });
      await page.goto(base + "#/search?q=" + encodeURIComponent(word));
      await page.waitForSelector("#searchResults", { state: "attached", timeout: 15000 }); // empty, so not visible, when nothing matches
      await page.waitForFunction(() => typeof SEARCH !== "undefined" && SEARCH.state !== "idle" && SEARCH.state !== "loading", null, { timeout: 15000 }).catch(() => {});
      if (wantHeading) await page.waitForSelector("#searchResults .head-hash", { timeout: 5000 }).catch(() => {});
      await page.waitForLoadState("networkidle");
      const seen = await page.evaluate(([path, text]) => ({
        state: SEARCH.state,
        results: document.querySelectorAll("#searchResults a.result").length,
        heading: [...document.querySelectorAll("#searchResults a.result")].some(a => a.dataset.file === path && /#h-/.test(a.getAttribute("href")) && a.querySelector(".head-hash") && a.querySelector("mark") && a.textContent.toLowerCase().includes(text)),
      }), ["docs/guide.md", word]);
      if (seen.state !== "ready") problems.push(`${label}"${word}": the search index did not load (${seen.state})`);
      if (wantHeading && !seen.heading) problems.push(`${label}"${word}": no heading result for a word in a heading`);
      if (!wantHeading && seen.results) problems.push(`${label}"${word}": a word only in a passage drew ${seen.results} result(s), but this viewer reads headings only`);
      for (const e of errors) problems.push(`${label}"${word}": ${e}`);
      results[word] = { ...seen, errors: errors.length };
      await context.close();
    }
    console.log(`${label}${JSON.stringify({ rows: kinds, ...results })}`);
    return 1;
  } catch (e) {
    problems.push(`${label}${e.message.split("\n")[0]}`);
    return 0;
  } finally {
    if (browser) await browser.close();
    if (server) server.close();
    rmSync(scratch, { recursive: true, force: true });
  }
}

let routes = await runChecks(root, checks, "");
for (const fx of fixtures) {
  let built;
  try {
    built = buildFixture(fx.files, fx.withoutLibrary);
    const lib = mermaidLibrary(built.site);
    if (fx.withoutLibrary ? lib : !lib) problems.push(`${fx.label}the build ${fx.withoutLibrary ? "copied" : "did not copy"} a Mermaid library`);
    routes += await runChecks(built.site, fx.checks(lib).filter(Boolean), fx.label);
  } catch (e) {
    problems.push(`${fx.label}could not build: ${e.message.split("\n")[0]}`);
  } finally {
    if (built) rmSync(built.work, { recursive: true, force: true });
  }
}
routes += await checkSearchOff();
routes += await checkOldViewer();
for (const p of problems) console.error(`FAIL: ${p}`);
beacon.close();
if (!problems.length) console.log(`PASS: ${routes} routes on ordinary sites made every request they need.`);
process.exit(problems.length ? 1 : 0);
