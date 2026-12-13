#!/usr/bin/env node
/* Run tests/browser_checks.js against a built demo or a live site, and fail on any failure.

   Usage:
     node tests/run_browser_checks.mjs              check the build in _site/
     node tests/run_browser_checks.mjs <folder>     check a build in another folder
     node tests/run_browser_checks.mjs <https-url>  check a deployed demo

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Playwright's own Chromium needs npx playwright install chromium (or --only-shell for headless only).
   Set RP_BROWSER_CHANNEL (for example chrome) to use an installed browser instead, but not msedge: installed
   Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync their browser
   data into it.
   Set RP_BROWSER_ENGINE (firefox or webkit) to use another engine. tests/browser_engine.mjs reads both. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engine, launch } from "./browser_engine.mjs";
import { BEACON_HOST, startBeacon } from "./beacon_server.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHECKS = join(HERE, "browser_checks.js");
const DOC_ROUTE = "#/p/handbook/policies/tps-reports.md";
const target = process.argv[2] || "_site";
// Any built site works, given the route of one of its Markdown files as the second argument.
const route = process.argv[3] || DOC_ROUTE;
const docName = route.split("/").pop();
const isUrl = /^https?:\/\//.test(target);

function serve(folder) {
  const root = resolve(folder);
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = normalize(join(root, path === "/" ? "index.html" : path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": file.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise(ok => server.listen(0, "127.0.0.1", () => ok(server)));
}

const server = isUrl ? null : await serve(target);
const base = isUrl ? target.replace(/\/?$/, "/") : `http://127.0.0.1:${server.address().port}/`;
// Requests to another host that reached the network, in order, from the page or any frame. A page may already load
// remote images, such as a README's badges, so the checks compare the list before and after their own diagram
// fixtures rather than require it empty. Two recorders feed it. Playwright's routing records and stops the page's own
// requests. The diagram fixtures name rp-beacon.invalid, which routing lets through to the beacon, a proxy that every
// browser process sends to, so it does not depend on how routing attaches to a frame in its own process. A load the
// frame's policy blocked never leaves the frame, so neither recorder counts it. A deployed demo gets no beacon, because
// the proxy would carry the demo's own requests too; the checks then skip the control by name.
const offOrigin = [];
const beacon = isUrl ? null : await startBeacon(u => offOrigin.push(u));
const browser = await launch(beacon ? { proxy: beacon.proxy } : {});
let failed = true;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  const own = [new URL(base).origin];
  await page.route(u => !/^(data|blob|about):/.test(u.href) && !own.includes(u.origin) && !(beacon && u.hostname === BEACON_HOST), r => { offOrigin.push(r.request().url()); r.abort(); });
  await page.exposeFunction("rpOffOrigin", () => offOrigin.slice());
  // Every response for the Mermaid library, recorded here rather than from resource timing, whose buffer can fill in a
  // run this long. The demo publishes the library beside the page, so a missing file would leave the diagram checks
  // with nothing drawn; the in-page check requires a 200 from this site, and none before the first diagram.
  // Requests are counted as they leave, so a request at boot counts even when its response comes late.
  const mermaidResponses = [], isMermaid = u => /\/_viewer\/vendor\/mermaid-[^/]+\.js$/.test(new URL(u).pathname);
  let mermaidRequests = 0;
  page.on("request", r => { if (isMermaid(r.url())) mermaidRequests++; });
  page.on("response", r => { if (isMermaid(r.url())) mermaidResponses.push({ url: r.url(), status: r.status() }); });
  await page.exposeFunction("rpMermaidResponses", () => mermaidResponses.slice());
  await page.addInitScript(([e, b]) => { window.rpEngine = e; window.rpBeacon = b; }, [engine, !!beacon]); // a check that expects Chromium's frame isolation reads rpEngine
  await page.goto(base + route);
  await page.waitForSelector("#settingsBtn");
  await page.waitForFunction(name => document.title.includes(name), docName, { timeout: 15000 });
  // When the first page has no diagram, by now it must not have asked for the library.
  await page.waitForTimeout(500);
  await page.evaluate(n => { window.rpMermaidAtBoot = { requests: n, diagrams: document.querySelectorAll(".mermaid-block").length }; }, mermaidRequests);
  // Markdown snippets with the headings marked must render, shared with the generator's tests.
  const cases = JSON.parse(await readFile(join(HERE, "heading-cases.json"), "utf-8")).cases;
  await page.evaluate(c => { window.__headingCases = c; }, cases);
  await page.addScriptTag({ path: CHECKS });
  const raw = await page.evaluate(() => window.rpChecksResult);
  const result = JSON.parse(raw);
  console.log(`${base} ${raw}`);
  for (const e of pageErrors) console.error(`Page error: ${e}`);
  failed = result.pass === 0 || result.fail.length > 0 || pageErrors.length > 0;
} finally {
  await browser.close();
  if (server) server.close();
  if (beacon) beacon.close();
}
process.exit(failed ? 1 : 0);
