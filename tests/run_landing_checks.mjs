#!/usr/bin/env node
/* Check the published site's layout: the landing page at the root, the demo at demo/, the docs at docs/ and the
   setup page at setup/.

   Usage:
     node tests/run_landing_checks.mjs <site>

   <site> is the folder .github/workflows/demo.yml uploads. Build it as the workflow does: the demo with
   --out <site>/demo/index.html, the docs with landing/build_docs.py --out <site>/docs, the setup page copied
   to <site>/setup/, then landing/screenshots.mjs and landing/build_landing.py. The checks read README.md,
   setup/index.html, docs/features.md, docs/README.md and landing/cards.json themselves, so they do not trust the
   builder's own reading of them.
   Install Playwright first: npm install --no-save --no-package-lock playwright
   RP_BROWSER_CHANNEL and RP_BROWSER_ENGINE work as they do for the other runners. */
import { createServer } from "node:http";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./browser_engine.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const site = resolve(process.argv[2] || join(ROOT, "_site"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png", ".md": "text/markdown; charset=utf-8" };
const problems = [];
const fail = msg => problems.push(msg);

const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(site, path));
  if (!file.startsWith(site)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(ok => server.listen(0, "127.0.0.1", ok));
const origin = `http://127.0.0.1:${server.address().port}`;
const base = origin + "/";
const status = async url => (await fetch(url)).status;

// What the page should say, read straight from the sources.
const readme = readFileSync(join(ROOT, "README.md"), "utf8");
const block = /<!-- pitch:start[^>]*-->\r?\n([\s\S]*?)\r?\n<!-- pitch:end -->/.exec(readme);
const paras = block ? block[1].trim().split(/\r?\n\s*\r?\n/).map(p => p.replace(/\*\*/g, "").replace(/\s+/g, " ").trim()) : [];
const want = { headline: (paras[0] || "").split(/(?<=\.)\s+/)[0], pitch: paras[1] || "" };
if (!block) fail("README.md has no pitch block");
const release = (/const RELEASE = \{ tag: "(v\d+\.\d+\.\d+)"/.exec(readFileSync(join(ROOT, "setup", "index.html"), "utf8")) || [])[1];
const features = readFileSync(join(ROOT, "docs", "features.md"), "utf8").replace(/`/g, "");
const { cards } = JSON.parse(readFileSync(join(ROOT, "landing", "cards.json"), "utf8"));

// Each card's sentence is in docs/features.md word for word, and each route opens something that exists.
for (const c of cards) {
  if (!features.includes(c.feature)) fail(`Card ${c.id}: its sentence is not in docs/features.md: "${c.feature}"`);
  const m = /^#\/p\/(.+)$/.exec(c.route);
  if (m && !existsSync(join(ROOT, "examples", "initech", decodeURIComponent(m[1])))) fail(`Card ${c.id}: ${c.route} names no file in examples/initech/`);
  if (!m && !/^#\/(map|search\?q=.+)?$/.test(c.route)) fail(`Card ${c.id}: ${c.route} is not a route this check knows`);
}

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) fail(`The landing page requested ${r.url()}`); });
  await page.goto(base);
  await page.waitForLoadState("networkidle");

  const seen = await page.evaluate(() => ({
    h1s: [...document.querySelectorAll("h1")].map(h => h.textContent.trim()),
    sub: document.querySelector(".hero .sub")?.textContent.replace(/\s+/g, " ").trim(),
    eyebrow: document.querySelector(".eyebrow")?.textContent,
    robots: document.querySelector('meta[name="robots"]')?.content,
    hrefs: [...document.querySelectorAll("a[href]")].map(a => a.href),
    imgs: [...document.querySelectorAll("img")].map(i => i.getAttribute("src")),
    mainIsLandmark: !!document.querySelector("main#main"),
  }));
  if (seen.h1s.length !== 1) fail(`The landing page has ${seen.h1s.length} h1 elements, not 1`);
  if (seen.h1s[0] !== want.headline) fail(`The headline "${seen.h1s[0]}" is not the README's "${want.headline}"`);
  if (seen.sub !== want.pitch) fail(`The pitch differs from the README's.\n  page:   ${seen.sub}\n  README: ${want.pitch}`);
  if (!release || !seen.eyebrow?.includes(`Release ${release}`)) fail(`The release chip says "${seen.eyebrow}", not Release ${release}`);
  if (/noindex/i.test(seen.robots || "")) fail("The landing page still carries noindex, which every public page dropped on 2026-12-14");
  if (!seen.mainIsLandmark) fail("The landing page has no main#main for its skip link");

  // Every link and picture on this site resolves.
  for (const href of new Set(seen.hrefs.filter(h => h.startsWith(origin)).map(h => h.split("#")[0])))
    if (await status(href) !== 200) fail(`The landing page links to ${href.slice(origin.length)}, which is missing`);
  // Only this site's pictures are fetched here. A picture from another host already failed through the request listener.
  for (const src of new Set(seen.imgs.map(s => new URL(s, base).href).filter(u => u.startsWith(origin))))
    if (await status(src) !== 200) fail(`The landing page shows ${src.slice(origin.length + 1)}, which is missing. Run landing/screenshots.mjs`);
  const cardHrefs = seen.hrefs.filter(h => h.startsWith(origin + "/demo/#/"));
  if (cardHrefs.length !== cards.length) fail(`The landing page has ${cardHrefs.length} demo card links, not ${cards.length}`);

  // The skip link is the first Tab stop.
  await page.keyboard.press("Tab");
  if (!(await page.evaluate(() => document.activeElement.classList.contains("skip")))) fail("The skip link is not the first Tab stop");

  // Contrast in both themes: text 4.5 to 1 against the nearest solid background, and the focus ring 3 to 1.
  const TEXT = ".links a, .theme-btn, .eyebrow, .hero h1, .hero .sub, .hero .tag, .btn.primary, .btn.ghost, .proof li, .shot figcaption, h2, .section-sub, .door h3, .door p, .door .go, .card h3, .card p, .card a.open, .card .then, .straight h3, .straight p, .straight a, footer a, footer span";
  for (const theme of ["light", "dark"]) {
    const low = await page.evaluate(({ theme, TEXT }) => {
      document.documentElement.setAttribute("data-theme", theme);
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0) return c.slice(0, 3); } return [255, 255, 255]; };
      const out = [];
      for (const el of document.querySelectorAll(TEXT)) {
        if (!el.getClientRects().length) continue;
        const r = ratio(rgb(getComputedStyle(el).color).slice(0, 3), bgOf(el));
        if (r < 4.5) out.push(`${el.tagName.toLowerCase()}.${el.className} "${el.textContent.trim().slice(0, 30)}" ${r.toFixed(2)}`);
      }
      const focus = rgb(getComputedStyle(document.documentElement).getPropertyValue("--focus").trim().replace(/^#(..)(..)(..)$/, (_, a, b, c) => `${parseInt(a, 16)},${parseInt(b, 16)},${parseInt(c, 16)}`));
      const fr = ratio(focus, rgb(getComputedStyle(document.body).backgroundColor));
      if (fr < 3) out.push(`focus ring ${fr.toFixed(2)}`);
      document.documentElement.removeAttribute("data-theme");
      return out;
    }, { theme, TEXT });
    for (const l of low) fail(`Low contrast in the ${theme} theme: ${l}`);
  }

  // No sideways scroll at phone width.
  await page.setViewportSize({ width: 375, height: 800 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 0) fail(`The landing page scrolls sideways by ${overflow}px at 375px wide`);
  for (const e of errors) fail(`Landing page error: ${e}`);
  await page.close();

  // An old demo link, a hash route on the root, goes on to the demo with the same hash. Other hashes stay.
  for (const [hash, forwards] of [["#/p/README.md", true], ["#/map", true], ["#/search?q=cover%20sheet", true], ["#/", true], ["#main", false], ["#top", false], ["", false]]) {
    const tab = await browser.newPage();
    await tab.goto(base + hash);
    await tab.waitForLoadState("networkidle");
    const where = tab.url().slice(origin.length);
    const expected = forwards ? "/demo/" + hash : "/" + hash;
    if (where !== expected) fail(`Opening /${hash} ended at ${where}, not ${expected}`);
    if (forwards && !(await tab.evaluate(() => typeof state !== "undefined" && !!state.route).catch(() => false))) fail(`/${hash} forwarded, but the demo did not start`);
    await tab.close();
  }

  // The setup page's Demo chip and the demo bar's setup link reach each other.
  const setup = await browser.newPage();
  await setup.goto(base + "setup/");
  const chip = await setup.evaluate(() => [...document.querySelectorAll("a.chip")].find(a => a.textContent.trim() === "Demo")?.href || "");
  if (new URL(chip || base).pathname !== "/demo/") fail(`The setup page's Demo chip goes to ${chip}, not /demo/`);
  await setup.close();
  if (await status(base + "demo/") !== 200) fail("There is no demo at /demo/");
  else {
    const demo = await browser.newPage();
    await demo.goto(base + "demo/");
    await demo.waitForFunction(() => typeof state !== "undefined" && state.route, null, { timeout: 15000 }).catch(() => {});
    const make = await demo.evaluate(() => document.querySelector(".demo-bar a.db-primary")?.href || "");
    const mu = new URL(make || base);
    if (mu.pathname !== "/setup/" || mu.hash !== "#preset=docs") fail(`The demo bar's "Make a site like this" goes to ${make}, not /setup/#preset=docs`);
    else if (await status(mu.origin + mu.pathname) !== 200) fail("The demo bar's setup link is missing");
    const docsLink = await demo.evaluate(() => [...document.querySelectorAll(".demo-bar nav a")].find(a => a.textContent.trim() === "Docs")?.href || "");
    if (docsLink !== base + "docs/#/p/docs/README.md") fail(`The demo bar's Docs link goes to ${docsLink}, not /docs/#/p/docs/README.md`);
    await demo.close();
  }

  // Every public page is open to search engines. Read each raw file, not the DOM, because a search engine reads the file.
  for (const page of ["", "demo/", "docs/", "setup/"]) {
    if (/<meta[^>]+name="robots"[^>]+noindex/i.test(await (await fetch(base + page)).text()))
      fail(`/${page} still carries noindex, which every public page dropped on 2026-12-14`);
  }

  // The docs site: this repository built by Repo Pages, without the internal
  // records or docs/ideas.md, and opening on the docs index route.
  const docs = base + "docs/";
  if (await status(docs) !== 200) fail("There is no docs site at /docs/. Build it with landing/build_docs.py");
  else {
    const paths = ((await (await fetch(docs + "site-data.json")).json()).files || []).map(f => f.path);
    if (!paths.includes("docs/README.md")) fail("The docs site does not publish docs/README.md, its index");
    for (const p of paths) {
      if (p === "docs/ideas.md" || p.startsWith("docs/internal/")) fail(`The docs site publishes ${p}, which is not a reader doc`);
      // A raw page is served as itself, with no noindex and no sandbox. .github/repo-pages.json leaves them out.
      if (/\.(x?html?|svg|xml)$/i.test(p)) fail(`The docs site publishes ${p}, a page that would be served raw, outside the viewer`);
    }
    const internal = readdirSync(join(ROOT, "docs", "internal", "decisions")).find(n => n.endsWith(".md"));
    for (const p of ["docs/ideas.md", `docs/internal/decisions/${internal}`])
      if (await status(docs + p) !== 404) fail(`The docs site serves ${p}, which is not a reader doc`);
    const want = (/^# (.+)$/m.exec(readFileSync(join(ROOT, "docs", "README.md"), "utf8")) || [])[1];
    const tab = await browser.newPage();
    const docErrors = [];
    tab.on("pageerror", e => docErrors.push(e.message));
    await tab.goto(docs + "#/p/docs/README.md");
    await tab.waitForFunction(() => document.querySelector(".md-body h1"), null, { timeout: 15000 }).catch(() => {});
    const heading = await tab.evaluate(() => document.querySelector(".md-body h1")?.textContent.trim() || "");
    if (heading !== want) fail(`The docs index route shows "${heading}", not docs/README.md's "${want}"`);
    for (const e of docErrors) fail(`Docs site error: ${e}`);
    await tab.close();
  }
} finally {
  await browser.close();
  server.close();
}
for (const p of problems) console.error(`FAIL: ${p}`);
console.log(problems.length ? `landing checks: ${problems.length} problem(s)` : `landing checks: all passed (${cards.length} cards)`);
process.exit(problems.length ? 1 : 0);
