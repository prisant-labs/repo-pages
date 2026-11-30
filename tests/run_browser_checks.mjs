#!/usr/bin/env node
/* Run tests/browser_checks.js against a built demo or a live site, and fail on any failure.

   Usage:
     node tests/run_browser_checks.mjs              check the build in _site/
     node tests/run_browser_checks.mjs <folder>     check a build in another folder
     node tests/run_browser_checks.mjs <https-url>  check a deployed demo

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Set RP_BROWSER_CHANNEL (for example msedge or chrome) to use an installed browser, or RP_BROWSER_ENGINE
   (firefox or webkit) to use another engine. tests/browser_engine.mjs reads both. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engine, launch } from "./browser_engine.mjs";
import { startBeacon } from "./beacon_server.mjs";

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
const browser = await launch();
let failed = true;
const closers = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  // Requests to another host that reached the network, in order, from the page or any frame. A page may already load
  // remote images, such as a README's badges, so the checks compare the list before and after their own diagram
  // fixtures rather than require it empty. Two recorders feed it. Playwright's routing records and stops page-level
  // requests, but it sees the diagram frame's requests only when the frame shares the page's process, and Edge runs
  // the frame in a process of its own. So the diagram fixtures point at a local beacon server on another port, which
  // records whatever reaches it from any process. Routing lets the beacon's requests through. A load the frame's
  // policy blocked never leaves the frame, so neither recorder counts it. A deployed https demo gets no beacon, because
  // a browser may refuse a loopback http request from it; the checks then use rp-beacon.invalid and skip the control.
  const offOrigin = [];
  const beacon = isUrl ? null : await startBeacon(u => offOrigin.push(u));
  closers.push(() => beacon && beacon.close());
  const own = [new URL(base).origin, beacon && beacon.origin];
  await page.route(u => !/^(data|blob|about):/.test(u.href) && !own.includes(u.origin), r => { offOrigin.push(r.request().url()); r.abort(); });
  await page.exposeFunction("rpOffOrigin", () => offOrigin.slice());
  await page.addInitScript(([e, b]) => { window.rpEngine = e; window.rpBeacon = b; }, [engine, beacon ? beacon.base : ""]); // a check that expects Chromium's frame isolation reads rpEngine
  await page.goto(base + route);
  await page.waitForSelector("#settingsBtn");
  await page.waitForFunction(name => document.title.includes(name), docName, { timeout: 15000 });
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
  for (const c of closers) c();
}
process.exit(failed ? 1 : 0);
