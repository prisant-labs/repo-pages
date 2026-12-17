#!/usr/bin/env node
/* Checks for the demo's guided tour, with real key presses, against a built demo.

   The tour is added to the demo only, by examples/build_demo.py, from examples/tour.json. These checks cover:
   an ordinary build has no tour; the tour never opens by itself; the demo bar's button opens it on stop 1 with focus in
   the card; Next and Back set the address and keep focus in the card, even where the page moves focus (the search page);
   Escape and Hide close it, return focus to the button and give it the Resume label; the outline sits on the real
   control and on nothing a rendered Markdown page can imitate; the extra-credit stop is not counted; the last card's
   counts match the sample; the setup link is the demo bar's own; keys typed in the card do not reach the viewer's
   shortcuts; and the card fits a phone and the largest interface text size, with its contrast and focus ring, in both themes.

   Usage:
     node tests/run_tour_checks.mjs <demo folder> [<ordinary site folder>]

   The demo folder defaults to _site. The ordinary site is any build from generator/build_site.py, for example
   /tmp/repo-pages-site. Without it the "no tour in an ordinary build" checks are skipped and the run says so.
   Install Playwright first: npm install --no-save --no-package-lock playwright
   RP_BROWSER_CHANNEL and RP_BROWSER_ENGINE work as they do for the other runners (tests/browser_engine.mjs). */
import { createServer } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engine, launch } from "./browser_engine.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const demoDir = resolve(process.argv[2] || join(ROOT, "_site"));
const plainDir = process.argv[3] ? resolve(process.argv[3]) : null;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".md": "text/markdown; charset=utf-8" };

const res = { pass: 0, fail: [], skip: [] };
const check = (name, ok, detail) => { if (ok) res.pass++; else res.fail.push(detail === undefined ? name : `${name}: ${detail}`); };
const pageErrors = [];

function serve(folder) {
  const root = resolve(folder);
  const server = createServer(async (req, rsp) => {
    let path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) { rsp.writeHead(403).end(); return; }
    try { const body = await readFile(file); rsp.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(body); }
    catch { rsp.writeHead(404).end(); }
  });
  return new Promise(ok => server.listen(0, "127.0.0.1", () => ok(server)));
}

// What the sample holds, read from the sources and not from the built page, so a wrong count on the card shows.
const tour = JSON.parse(readFileSync(join(ROOT, "examples", "tour.json"), "utf8"));
const history = JSON.parse(readFileSync(join(ROOT, "examples", "initech-history.json"), "utf8"));
const corpusFiles = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? corpusFiles(join(dir, e.name)) : e.name === ".DS_Store" ? [] : [e.name]);
const sample = {
  files: corpusFiles(join(ROOT, "examples", "initech")).length,
  commits: history.commits.length,
  authors: new Set(history.commits.map(c => history.authors[c.author][0])).size,
};
const stops = tour.stops, extra = tour.extra, total = stops.length + 1;
const routeOf = s => s.route || "#/p/" + s.path.split("/").map(encodeURIComponent).join("/");
const all = [...stops, extra, tour.final];

// The real control each stop outlines, as a path of direct children, and a stand-in for it that rendered Markdown could
// hold. The real control is found by the check's own selector, not the tour's, so the two have to agree.
const REAL = {
  outline: "#mainBody > .doc-page > .doc-wrap > nav.toc",
  search: "#mainBody > .search-page > .search-box",
  refs: "#headerRow2 > .row2-right > #refsSlot > button",
  switch: "#mainBody > .csv-wrap > .csv-bar > .seg",
  map: "#mainBody > .map-page > .map-tools > .map-opt:first-child",
  updated: "#navPanel > .nav-tabs > .nav-tab[data-view=\"updated\"]",
};
const DECOY = {
  outline: '<nav class="toc">decoy</nav>',
  search: '<div class="search-box">decoy</div>',
  refs: '<button id="refsBtn" class="src-link">decoy</button>',
  switch: '<div class="csv-bar"><div class="seg" id="csvSwitch">decoy</div></div>',
  map: '<div class="map-tools"><div class="map-opt">decoy</div></div>',
  updated: '<button class="nav-tab" data-view="updated">decoy</button>',
};

// Contrast helpers, defined in every page before it runs: the luminance ratio of two colors, the color a box sits on, and
// the contrast of an element's text with that.
const CONTRAST_INIT = () => {
  const parse = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = start => { for (let e = start; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) return c.slice(0, 3); } return [255, 255, 255]; };
  const text = e => ratio(parse(getComputedStyle(e).color).slice(0, 3), bgOf(e));
  window.__contrast = { parse, ratio, bgOf, text };
};

// An outline is clipped when an ancestor that hides overflow cuts it off. Returns the clipped outlines, if any.
const CLIPPED = () => {
  const found = [];
  for (const el of document.querySelectorAll(".tour-spot")) {
    const cs = getComputedStyle(el), grow = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth), r = el.getBoundingClientRect();
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (![s.overflowX, s.overflowY].some(v => v !== "visible")) continue;
      const b = a.getBoundingClientRect(), t = 0.5;
      if (r.left - grow < b.left - t || r.top - grow < b.top - t || r.right + grow > b.right + t || r.bottom + grow > b.bottom + t) { found.push(`${el.className.split(" ")[0]} clipped by ${a.className || a.id || a.tagName}`); break; }
    }
  }
  return found;
};

const plain = plainDir ? await serve(plainDir) : null;
const demo = await serve(demoDir);
const demoBase = `http://127.0.0.1:${demo.address().port}/`;
const browser = await launch();

const newPage = async (opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  if (opts.scale) await ctx.addInitScript(s => { try { localStorage.setItem("rp.ui.scale", String(s)); } catch (e) { /* none */ } }, opts.scale);
  await ctx.addInitScript(CONTRAST_INIT);
  const page = await ctx.newPage();
  page.on("pageerror", e => pageErrors.push(e.message));
  return { ctx, page };
};
const ready = async (page, hash = "") => {
  await page.goto(demoBase + hash);
  await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector(".nav-tab"), null, { timeout: 15000 });
};
const cardState = page => page.evaluate(() => {
  const c = document.querySelector(".tour"), a = document.activeElement, btn = document.querySelector(".db-tour");
  const vis = e => !!e && !e.hidden && !!e.getClientRects().length;
  return {
    open: !!c && !c.hidden, focusInCard: !!c && c.contains(a), focusIsCard: a === c, focusIsButton: a === btn, focusText: (a.textContent || "").trim().slice(0, 40), focusRole: a.tagName,
    kick: c ? (c.querySelector(".tour-kick") || {}).textContent || "" : "", title: c ? (c.querySelector("h2") || {}).textContent || "" : "",
    label: btn ? (btn.querySelector(".db-tl-long") || btn).textContent.trim() : "", expanded: btn ? btn.getAttribute("aria-expanded") : "", hash: location.hash,
    spots: [...document.querySelectorAll(".tour-spot")].length,
    visible: c ? [...c.querySelectorAll("button, a")].filter(vis).map(b => b.textContent.trim()) : [],
  };
});
const waitHash = (page, h) => page.waitForFunction(x => location.hash === x, h, { timeout: 10000 });
const waitSpot = (page, selector) => page.waitForFunction(s => { const e = document.querySelector(s); return !!e && e.classList.contains("tour-spot"); }, selector, { timeout: 10000 });
const settle = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));

try {
  /* ---------- 1. An ordinary build has no tour ---------- */
  if (plain) {
    const html = readFileSync(join(plainDir, "index.html"), "utf8");
    const base = `http://127.0.0.1:${plain.address().port}/`;
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    page.on("pageerror", e => pageErrors.push(e.message));
    await page.goto(base);
    await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector(".nav-tab"), null, { timeout: 15000 });
    const found = await page.evaluate(() => ({ btn: !!document.querySelector(".db-tour"), card: !!document.querySelector(".tour"), bar: !!document.querySelector(".demo-bar"), spots: document.querySelectorAll(".tour-spot").length }));
    check("an ordinary build has no demo bar, no tour button, no tour card and no outline", !found.btn && !found.card && !found.bar && !found.spots, JSON.stringify(found));
    check("an ordinary build's page holds none of the tour's code or words", !/db-tour|tour-spot|Take the tour|showUpdated|First day at Initech/.test(html), "found tour text in " + join(plainDir, "index.html"));
    await ctx.close();
  } else res.skip.push("no ordinary site folder was given, so the checks that an ordinary build has no tour did not run");

  /* ---------- 2. The tour never opens by itself, and the skip links stay first ---------- */
  {
    const { ctx, page } = await newPage();
    await ready(page, "#/p/forms/tps-cover-sheet.pdf");
    await page.waitForTimeout(1500);
    let s = await cardState(page);
    check("a deep link does not open the tour", !s.open && s.label === "Take the tour" && s.expanded === "false" && s.spots === 0, JSON.stringify(s));
    check("the demo bar holds a real button named Take the tour", await page.evaluate(() => { const b = document.querySelector("body > .demo-bar > button.db-tour"); return !!b && b.tagName === "BUTTON" && b.type === "button" && b.getAttribute("aria-haspopup") === "dialog"; }));
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const stops3 = [];
    for (let i = 0; i < 3; i++) { await page.keyboard.press("Tab"); stops3.push(await page.evaluate(() => document.activeElement.id || document.activeElement.className)); }
    check("the skip links are still the first two Tab stops and the demo bar's first link the third", stops3.join() === "skipContent,skipTree,db-primary", stops3.join());
    await ctx.close();
  }

  /* ---------- 3. Open, walk every stop, the outline, the focus, the counter ---------- */
  {
    const { ctx, page } = await newPage();
    await ready(page);
    await page.click(".db-tour");
    await page.waitForFunction(() => !!document.querySelector(".tour") && !document.querySelector(".tour").hidden);
    let s = await cardState(page);
    const first = stops[0];
    check("the button opens the tour on stop 1 with focus in the card", s.open && s.focusIsCard && s.kick.includes(`Stop 1 of ${total}`), JSON.stringify(s));
    check("the card is a dialog with a name, and the button reports it open", await page.evaluate(() => { const c = document.querySelector(".tour"); return c.getAttribute("role") === "dialog" && !!c.getAttribute("aria-label") && document.querySelector(".db-tour").getAttribute("aria-expanded") === "true"; }));
    check("there is no episode chooser: stop 1 opens at once, with Back disabled", s.title === first.title && !s.visible.some(t => /shift|episode|chooser/i.test(t)) && await page.evaluate(() => [...document.querySelectorAll(".tour button")].find(b => b.textContent === "Back").disabled));
    check("opening the tour takes the page to stop 1's address", s.hash === routeOf(first), s.hash);
    await waitSpot(page, REAL[first.spot]);
    s = await cardState(page);
    check("stop 1 outlines the real outline and nothing else", s.spots === 1, JSON.stringify(s.spots));

    // Tab order inside the card: real key presses.
    await page.keyboard.press("Tab");
    check("Tab from the card reaches its Hide button", (await cardState(page)).focusText === "Hide", (await cardState(page)).focusText);
    const ring = await page.evaluate(() => {
      const { parse, ratio, bgOf } = window.__contrast, a = document.activeElement, cs = getComputedStyle(a);
      return { focusVisible: a.matches(":focus-visible"), width: parseFloat(cs.outlineWidth), style: cs.outlineStyle, contrast: ratio(parse(cs.outlineColor).slice(0, 3), bgOf(a.parentElement)) };
    });
    check("a focused card button has a visible 2px ring with 3:1 contrast", ring.focusVisible && ring.width >= 2 && ring.style !== "none" && ring.contrast >= 3, JSON.stringify(ring));
    await page.keyboard.press("Tab");
    check("Tab then reaches Next, and skips the disabled Back", (await cardState(page)).focusText === "Next", (await cardState(page)).focusText);

    // Single keys typed in the card must not reach the viewer's shortcuts, and Left and Right must not step files.
    await page.keyboard.press("/");
    await page.keyboard.press("ArrowRight");
    await settle(page);
    s = await cardState(page);
    check("single-key shortcuts and the arrow keys typed in the card do nothing to the page", s.hash === routeOf(first) && !(await page.evaluate(() => document.getElementById("paletteBackdrop").classList.contains("show"))) && s.focusText === "Next", JSON.stringify(s));

    // Walk the stops with Enter on Next.
    for (let i = 1; i < stops.length; i++) {
      await page.keyboard.press("Enter");
      const stop = stops[i];
      await waitHash(page, routeOf(stop));
      await waitSpot(page, REAL[stop.spot]).catch(() => {});
      await settle(page);
      s = await cardState(page);
      check(`stop ${i + 1} (${stop.id}): Next sets the address, and the counter reads Stop ${i + 1} of ${total}`, s.hash === routeOf(stop) && s.kick.includes(`Stop ${i + 1} of ${total}`) && s.title === stop.title, JSON.stringify([s.hash, s.kick, s.title]));
      check(`stop ${i + 1} (${stop.id}): focus is still on the card's Next button`, s.focusInCard && s.focusText === "Next", JSON.stringify([s.focusInCard, s.focusText, s.focusRole]));
      const one = await page.evaluate(sel => { const e = document.querySelector(sel); return { on: !!e && e.classList.contains("tour-spot"), count: document.querySelectorAll(".tour-spot").length }; }, REAL[stop.spot]);
      check(`stop ${i + 1} (${stop.id}): the real control is outlined and it is the only outlined element`, one.on && one.count === 1, JSON.stringify(one));
      check(`stop ${i + 1} (${stop.id}): the outline is not clipped by a box that hides overflow`, (await page.evaluate(CLIPPED)).length === 0, JSON.stringify(await page.evaluate(CLIPPED)));
      if (stop.spot === "map") check("the map stop outlines the Color option, not the Area option", await page.evaluate(() => { const o = [...document.querySelectorAll("#mainBody > .map-page > .map-tools > .map-opt")]; return o.length === 2 && o[0].classList.contains("tour-spot") && !o[1].classList.contains("tour-spot"); }));
      if (stop.spot === "updated") check("the Updated tab, at the panel's edge, is outlined inside its box", await page.evaluate(sel => document.querySelector(sel).classList.contains("tour-spot-inset"), REAL[stop.spot]));
      if (i === 1) {
        check("the search stop leaves the search box unfocused: focus returned to the card", await page.evaluate(() => document.activeElement !== document.getElementById("searchPageInput")));
      }
    }

    // The History stop's one action: show the Updated tab. It is the only thing the tour does for the reader.
    const before = await page.evaluate(() => state.view);
    await page.locator(".tour button", { hasText: "Show the Updated tab" }).click();
    await settle(page);
    const after = await page.evaluate(() => ({ view: state.view, selected: document.querySelector('#navPanel > .nav-tabs > .nav-tab[data-view="updated"]').getAttribute("aria-selected") }));
    check("Show the Updated tab selects the sidebar's Updated tab", before !== "updated" && after.view === "updated" && after.selected === "true", JSON.stringify([before, after]));
    check("the History stop does not link to the sample's fictional remote", await page.evaluate(() => ![...document.querySelectorAll(".tour a")].some(a => /example\.com/.test(a.href)) && !/example\.com/.test(document.querySelector(".tour").textContent)));

    // Decoys. A Markdown page can hold any element, so none may be outlined. Done on the stop's own page.
    for (let i = 0; i < stops.length; i++) {
      // go to stop i through the card's own buttons, so the test uses the same paths a reader does
      while ((await cardState(page)).kick.match(/Stop (\d+)/)?.[1] != i + 1) {
        const n = Number((await cardState(page)).kick.match(/Stop (\d+)/)?.[1] || 0);
        await page.locator(".tour button", { hasText: n > i + 1 ? "Back" : "Next" }).first().click();
        await settle(page);
      }
      const stop = stops[i];
      await waitHash(page, routeOf(stop));
      await waitSpot(page, REAL[stop.spot]).catch(() => {});
      // (a) with the decoys in the page ahead of the real control, the real control keeps the outline
      await page.evaluate(([html, real]) => {
        const main = document.getElementById("mainBody");
        main.insertAdjacentHTML("afterbegin", `<div class="doc-page"><div class="doc-wrap"><article class="md-body" id="decoyBox">${html}</article></div></div>`);
      }, [DECOY[stop.spot], REAL[stop.spot]]);
      await settle(page);
      const a = await page.evaluate(sel => ({ real: !!document.querySelector(sel) && document.querySelector(sel).classList.contains("tour-spot"), decoy: document.querySelectorAll("#decoyBox .tour-spot").length, count: document.querySelectorAll(".tour-spot").length }), REAL[stop.spot]);
      check(`stop ${i + 1} (${stop.id}): a decoy ahead of the real control is not outlined, and the real control still is`, a.real && !a.decoy && a.count === 1, JSON.stringify(a));
      // (b) with the real control gone (swapped for an empty element, so its siblings keep their places), nothing is outlined: a decoy must not take its place
      await page.evaluate(([real]) => { document.querySelector(real).replaceWith(document.createElement("i")); }, [REAL[stop.spot]]);
      await page.evaluate(() => { const p = document.getElementById("navPanel"); p.classList.add("tour-nudge"); p.classList.remove("tour-nudge"); }); // wakes the watcher, as a redraw would
      await settle(page);
      const b = await page.evaluate(() => ({ count: document.querySelectorAll(".tour-spot").length, decoy: document.querySelectorAll("#decoyBox .tour-spot").length }));
      check(`stop ${i + 1} (${stop.id}): with the real control gone, a Markdown imitation is still not outlined`, b.count === 0 && b.decoy === 0, JSON.stringify(b));
      await page.evaluate(() => { const d = document.getElementById("decoyBox"); if (d) d.closest(".doc-page").remove(); });
    }

    // Extra credit, then the last card.
    while ((await cardState(page)).kick.match(/Stop (\d+)/)?.[1] != stops.length) {
      await page.locator(".tour button", { hasText: "Next" }).first().click(); await settle(page);
    }
    check("the last feature stop offers to skip the extra-credit stop", (await cardState(page)).visible.includes("Skip extra credit"));
    await page.locator(".tour button", { hasText: "Next" }).first().click();
    await waitHash(page, routeOf(extra));
    await settle(page);
    s = await cardState(page);
    check("the extra-credit stop opens the unsent draft and is marked optional, with no stop number", s.hash === routeOf(extra) && /Extra credit/.test(s.kick) && !/Stop \d/.test(s.kick) && s.title === extra.title, JSON.stringify([s.hash, s.kick]));
    check("the button's label reads extra credit while it is open, and it carries no number", /extra credit/i.test(s.label) && !/\d of \d/.test(s.label), s.label);
    check("the extra-credit stop holds no spotlight", s.spots === 0, String(s.spots));
    const barHref = await page.evaluate(() => document.querySelector("body > .demo-bar a.db-primary").getAttribute("href"));
    const extraHref = await page.evaluate(() => { const a = [...document.querySelectorAll(".tour a")].find(x => !x.hidden); return a ? a.getAttribute("href") : null; });
    check("the extra-credit stop links to the setup page with the demo bar's own link", extraHref === barHref && /^\.\.\/setup\/#preset=docs$/.test(barHref), JSON.stringify([extraHref, barHref]));
    await page.locator(".tour button", { hasText: "Next" }).first().click();
    await settle(page);
    s = await cardState(page);
    check(`the last card counts as stop ${total} of ${total}, so the extra-credit stop was not counted`, s.kick.includes(`Stop ${total} of ${total}`) && s.title === tour.final.title, JSON.stringify([s.kick, s.title]));
    check("the last card has no Next button", !s.visible.includes("Next"));
    await page.waitForFunction(() => [...document.querySelectorAll(".tour td")].every(td => td.textContent && td.textContent !== "..."), null, { timeout: 10000 });
    const cells = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".tour tr")].map(tr => [tr.querySelector("th").textContent, tr.querySelector("td").textContent])));
    const inPage = await page.evaluate(async () => { const d = await (await fetch("site-data.json")).json(); return { files: d.files.length, commits: d.commits.length, authors: new Set(d.commits.map(c => c[2])).size }; });
    check("the last card's file count matches the demo's data and the sample's files", cells["Every tracked file"] === `${sample.files} files` && inPage.files === sample.files, JSON.stringify([cells, inPage, sample]));
    check("the last card's commit-subject count matches the demo's data and the commit script", cells["Commit subjects"] === String(sample.commits) && inPage.commits === sample.commits, JSON.stringify([cells, inPage, sample]));
    check("the last card's author-name count matches the demo's data and the commit script", cells["Author names"] === String(sample.authors) && inPage.authors === sample.authors, JSON.stringify([cells, inPage, sample]));
    check("the last card says no author emails, and shows no email address", cells["Author emails"] === "None" && !(await page.evaluate(() => /@/.test(document.querySelector(".tour").innerText))));
    const finalLink = await page.evaluate(() => { const a = [...document.querySelectorAll(".tour a")].find(x => !x.hidden); return a ? { href: a.getAttribute("href"), text: a.textContent, primary: a.classList.contains("tour-primary") } : null; });
    check("the last card's one primary link is Open the setup page, with the demo bar's own href", finalLink && finalLink.href === barHref && finalLink.text === "Open the setup page" && finalLink.primary, JSON.stringify([finalLink, barHref]));
    check("the last card's primary link looks primary: its fill is not the secondary buttons' fill", await page.evaluate(() => { const a = [...document.querySelectorAll(".tour a")].find(x => !x.hidden), stay = [...document.querySelectorAll(".tour button")].find(b => b.textContent === "Stay in the demo"); return getComputedStyle(a).backgroundColor !== getComputedStyle(stay).backgroundColor && getComputedStyle(a).fontWeight >= 600; }));
    check("the last card has only one link", (await page.evaluate(() => [...document.querySelectorAll(".tour a")].filter(x => !x.hidden).length)) === 1);
    await page.locator(".tour button", { hasText: "Stay in the demo" }).click();
    s = await cardState(page);
    check("Stay in the demo closes the card and returns focus to the button", !s.open && s.focusIsButton && s.spots === 0, JSON.stringify(s));
    check("the button then reads Resume the tour with the last stop", s.label === `Resume the tour (stop ${total} of ${total})`, s.label);
    await ctx.close();
  }

  /* ---------- 4. Escape, Hide, Resume and the browser's Back ---------- */
  {
    const { ctx, page } = await newPage();
    await ready(page);
    await page.click(".db-tour");
    await page.locator(".tour button", { hasText: "Next" }).click();
    await waitHash(page, routeOf(stops[1]));
    await page.locator(".tour button", { hasText: "Next" }).click();
    await waitHash(page, routeOf(stops[2]));
    await waitSpot(page, REAL[stops[2].spot]);
    await page.keyboard.press("Escape");
    let s = await cardState(page);
    check("Escape closes the card, restores focus to the demo bar's button and removes the outline", !s.open && s.focusIsButton && s.spots === 0 && s.expanded === "false", JSON.stringify(s));
    check("after Escape the button reads Resume the tour (stop 3 of 7)", s.label === `Resume the tour (stop 3 of ${total})`, s.label);
    check("Escape in the card does not also reach the viewer", await page.evaluate(() => !document.getElementById("paletteBackdrop").classList.contains("show")));
    await page.keyboard.press("Enter");
    await settle(page);
    s = await cardState(page);
    check("Resume opens the card on the same stop, with focus in it and the outline back", s.open && s.focusIsCard && s.kick.includes("Stop 3 of") && s.spots === 1 && s.hash === routeOf(stops[2]), JSON.stringify(s));
    await page.locator(".tour .tour-hide").click();
    s = await cardState(page);
    check("the Hide button closes the card the same way", !s.open && s.focusIsButton && s.label.startsWith("Resume the tour (stop 3"), JSON.stringify(s));
    await page.keyboard.press("Enter");
    await page.locator(".tour button", { hasText: "Back" }).click();
    await waitHash(page, routeOf(stops[1]));
    s = await cardState(page);
    check("Back moves the card to the previous stop and the address with it", s.kick.includes("Stop 2 of") && s.hash === routeOf(stops[1]) && s.focusInCard, JSON.stringify(s));
    // The browser's own Back works, and the card does not fight it.
    await page.locator(".tour button", { hasText: "Next" }).click();
    await waitHash(page, routeOf(stops[2]));
    await page.goBack();
    await waitHash(page, routeOf(stops[1]));
    await settle(page);
    s = await cardState(page);
    check("the browser's Back button still changes the page, and the card stays open", s.hash === routeOf(stops[1]) && s.open && s.spots <= 1, JSON.stringify(s));
    check("the browser's Back button to another stop's page moves the card to that stop, with its outline, and focus stays on the page the viewer chose", s.kick.includes("Stop 2 of") && s.title === stops[1].title, JSON.stringify([s.kick, s.title]));
    await waitSpot(page, REAL[stops[1].spot]).catch(() => {});
    check("after the browser's Back button the outline sits on the stop that the page shows", await page.evaluate(sel => { const e = document.querySelector(sel); return !!e && e.classList.contains("tour-spot") && document.querySelectorAll(".tour-spot").length === 1; }, REAL[stops[1].spot]));
    await page.goForward();
    await waitHash(page, routeOf(stops[2]));
    await settle(page);
    s = await cardState(page);
    check("the browser's Forward button moves the card to stop 3 again", s.kick.includes("Stop 3 of") && s.title === stops[2].title, JSON.stringify([s.kick, s.title]));
    // Pressing Dismiss on the demo bar with the card open closes the card.
    await page.locator("body > .demo-bar .db-close").click();
    s = await cardState(page);
    check("dismissing the demo bar closes the card", !s.open, JSON.stringify(s));
    await ctx.close();
  }

  /* ---------- 4b. Escape while focus is on the control that the stop outlined ---------- */
  {
    const { ctx, page } = await newPage();
    await ready(page);
    await page.click(".db-tour");
    const focusReal = sel => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; const f = e.matches("button, select, input, a") ? e : e.querySelector("button, select, input, a"); if (!f) return false; f.focus(); return document.activeElement === f; }, sel);
    for (let i = 1; i < stops.length; i++) {
      await page.locator(".tour button", { hasText: "Next" }).first().click();
      await waitHash(page, routeOf(stops[i]));
      await waitSpot(page, REAL[stops[i].spot]).catch(() => {});
      await settle(page);
      if (!["refs", "switch", "map"].includes(stops[i].spot)) continue;
      const stop = stops[i];
      check(`stop ${i + 1} (${stop.id}): focus can sit on the outlined control`, await focusReal(REAL[stop.spot]));
      if (stop.spot === "refs") {
        await page.locator(REAL.refs).click();
        await page.waitForFunction(() => document.getElementById("infoPopover").classList.contains("show"));
        await page.keyboard.press("Escape");
        await settle(page);
        let s = await cardState(page);
        check("Escape with the Referenced by list open closes the list and leaves the card open", s.open && !(await page.evaluate(() => document.getElementById("infoPopover").classList.contains("show"))), JSON.stringify(s));
        await page.keyboard.press("Escape");
        s = await cardState(page);
        check("a second Escape, with nothing else open, closes the card", !s.open && s.focusIsButton && s.spots === 0, JSON.stringify(s));
      } else {
        await page.keyboard.press("Escape");
        const s = await cardState(page);
        check(`stop ${i + 1} (${stop.id}): Escape with focus on the outlined control closes the card, returns focus to the button and removes the outline`, !s.open && s.focusIsButton && s.spots === 0 && s.label === `Resume the tour (stop ${i + 1} of ${total})`, JSON.stringify(s));
      }
      await page.click(".db-tour");
      await settle(page);
      const again = await cardState(page);
      check(`stop ${i + 1} (${stop.id}): Resume opens the card on the same stop`, again.open && again.kick.includes(`Stop ${i + 1} of`), JSON.stringify(again));
    }
    await ctx.close();
  }

  /* ---------- 4c. The demo bar's notice on a phone, beside every label of the tour button ---------- */
  for (const [w, scale] of [[375, 1], [375, 1.25], [360, 1]]) {
    const { ctx, page } = await newPage({ viewport: { width: w, height: 667 }, scale: scale === 1 ? undefined : scale });
    await ready(page);
    const read = () => page.evaluate(() => {
      const b = document.querySelector("body > .demo-bar"), p = b.querySelector("p"), t = b.querySelector(".db-tour");
      const long = t.querySelector(".db-tl-long"), short = t.querySelector(".db-tl-short");
      return { notice: p.textContent.trim(), clipped: p.scrollWidth > p.clientWidth, barH: Math.round(b.offsetHeight), tourH: Math.round(t.offsetHeight), visible: short ? getComputedStyle(short).display !== "none" && short.textContent : "", name: long ? long.textContent : t.textContent, longShown: long ? long.getBoundingClientRect().width > 2 : true };
    });
    const seen = [["closed", await read()]];
    await page.click(".db-tour");
    seen.push(["open on stop 1", await read()]);
    for (let n = 0; n < stops.length + 1; n++) {
      const next = page.locator(".tour button", { hasText: "Next" }).first();
      if (!(await next.isVisible())) break;
      await next.click(); await settle(page);
      seen.push([`open on card ${n + 2}`, await read()]);
    }
    await page.keyboard.press("Escape");
    seen.push(["hidden on the last card", await read()]);
    await page.click(".db-tour");
    for (let n = 0; n < 1; n++) { await page.locator(".tour button", { hasText: "Back" }).first().click(); await settle(page); }
    await page.keyboard.press("Escape");
    seen.push(["hidden on the extra-credit stop", await read()]);
    const bad = seen.filter(([, r]) => r.clipped || r.tourH > 32 || r.barH > 40 || r.longShown || !r.visible);
    check(`a ${w}px phone at interface text ${scale}: the demo bar's notice reads in full, and the bar stays one line, beside every label of the tour button`, bad.length === 0, JSON.stringify(bad));
    check(`a ${w}px phone at interface text ${scale}: the short label is what shows, and the button's name still holds the full label`, seen.every(([, r]) => /^(Tour|Tour \d\/\d|Extra)$/.test(r.visible) && /^(Take the tour|Resume the tour|Tour: )/.test(r.name)), JSON.stringify(seen.map(([n, r]) => [n, r.visible, r.name])));
    await ctx.close();
  }

  /* ---------- 4d. On a desktop window the open card leaves the Markdown footer's buttons in view ---------- */
  {
    const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
    await ready(page, routeOf(stops[0]));
    await page.waitForSelector("#mainBody .md-footer button");
    const rest = await page.evaluate(() => getComputedStyle(document.querySelector("#mainBody .md-footer")).paddingRight);
    await page.click(".db-tour");
    await waitSpot(page, REAL[stops[0].spot]).catch(() => {});
    await settle(page);
    const r = await page.evaluate(() => {
      const c = document.querySelector(".tour").getBoundingClientRect();
      const buttons = [...document.querySelectorAll("#mainBody .md-footer button")].filter(b => b.getClientRects().length);
      const hit = buttons.filter(b => { const k = b.getBoundingClientRect(); return !(k.right <= c.left || k.left >= c.right || k.bottom <= c.top || k.top >= c.bottom); });
      return { buttons: buttons.length, hit: hit.map(b => b.textContent.trim() || b.getAttribute("aria-label") || b.title) };
    });
    check("at 1440px the open card covers none of the Markdown footer's buttons", r.buttons > 0 && r.hit.length === 0, JSON.stringify(r));
    await page.keyboard.press("Escape");
    check("closing the card gives the footer its padding back", (await page.evaluate(() => getComputedStyle(document.querySelector("#mainBody .md-footer")).paddingRight)) === rest, rest);
    await ctx.close();
  }

  /* ---------- 5. Phone and the largest interface text ---------- */
  for (const [name, vp, scale] of [["a 375px phone", { width: 375, height: 667 }, 1], ["the largest interface text size on a desktop window", { width: 1280, height: 800 }, 1.25], ["the largest interface text size on a 375px phone", { width: 375, height: 667 }, 1.25]]) {
    const { ctx, page } = await newPage({ viewport: vp, scale: scale === 1 ? undefined : scale });
    await ready(page);
    check(`${name}: the interface text size is really ${scale}`, (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ui-scale").trim())) === String(scale), await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ui-scale")));
    let spotsSeen = 0;
    const bar = await page.evaluate(() => { const b = document.querySelector("body > .demo-bar"), t = document.querySelector(".db-tour"), r = t.getBoundingClientRect(); return { sideways: document.documentElement.scrollWidth > window.innerWidth, shown: !!r.width && r.left >= 0 && r.right <= window.innerWidth, barRight: Math.round(b.getBoundingClientRect().right) }; });
    check(`${name}: the demo bar's tour button is on screen and the page does not scroll sideways`, !bar.sideways && bar.shown, JSON.stringify(bar));
    await page.click(".db-tour");
    for (let i = 0; i < stops.length + 2; i++) {
      const fit = await page.evaluate(() => {
        const c = document.querySelector(".tour"), r = c.getBoundingClientRect();
        const kids = [...c.querySelectorAll("button, a, h2, p, td, th")].filter(e => !e.hidden && e.getClientRects().length);
        const wide = kids.filter(e => { const b = e.getBoundingClientRect(); return b.left < r.left - 1 || b.right > r.right + 1; }).length;
        return { inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5, sideways: c.scrollWidth > c.clientWidth + 1, wide, scrolls: c.scrollHeight > c.clientHeight + 1, overflowY: getComputedStyle(c).overflowY };
      });
      check(`${name}: card ${i + 1} sits inside the window, nothing is cut off at its sides, and a tall card scrolls`, fit.inside && !fit.sideways && fit.wide === 0 && (!fit.scrolls || fit.overflowY === "auto" || fit.overflowY === "scroll"), JSON.stringify(fit));
      const clipped = await page.evaluate(CLIPPED), outlined = await page.evaluate(() => document.querySelectorAll(".tour-spot").length);
      spotsSeen += outlined;
      if (i === 0 && vp.width <= 860) check(`${name}: stop 1 does not promise an outline that a narrow screen hides`, outlined > 0 || /wide window/.test(await page.evaluate(() => document.querySelector(".tour-text").textContent)), "no outline and no mention of a wide window");
      check(`${name}: card ${i + 1}: an outlined control is not clipped`, clipped.length === 0, JSON.stringify(clipped));
      const next = page.locator(".tour button", { hasText: "Next" });
      if (!(await next.count()) || !(await next.first().isVisible())) break;
      await next.first().click();
      await settle(page);
      await page.waitForTimeout(250); // the page draws its controls after the address changes
    }
    check(`${name}: at least four stops outline a control`, spotsSeen >= 4, String(spotsSeen));
    // The last card's primary link can be reached, by scrolling the card if it must.
    const link = page.locator(".tour a", { hasText: "Open the setup page" });
    await link.scrollIntoViewIfNeeded();
    check(`${name}: the last card's setup link can be scrolled into view and sits inside the window`, await page.evaluate(() => { const a = [...document.querySelectorAll(".tour a")].find(x => !x.hidden), r = a.getBoundingClientRect(); return r.bottom <= window.innerHeight + 0.5 && r.top >= 0 && r.right <= window.innerWidth + 0.5; }));
    // The list that Referenced by opens stays in front of the card.
    {
      await page.locator(".tour button", { hasText: "Back" }).first().click(); // last card to the draft
      for (let k = 0; k < 4; k++) { await page.locator(".tour button", { hasText: "Back" }).first().click(); await settle(page); }
      await waitHash(page, routeOf(stops[2]));
      await page.waitForSelector("#headerRow2 #refsBtn");
      await page.click("#headerRow2 #refsBtn");
      await settle(page);
      const pop = await page.evaluate(() => { const p = document.getElementById("infoPopover"), r = p.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.bottom - 6); return { shown: p.classList.contains("show"), front: !!hit && p.contains(hit) }; });
      check(`${name}: the Referenced by list is in front of the card, not hidden by it`, pop.shown && pop.front, JSON.stringify(pop));
      await page.keyboard.press("Escape");
    }
    await ctx.close();
  }

  /* ---------- 5b. Show the Updated tab, on a phone's drawer and beside a collapsed panel ---------- */
  for (const [name, vp, pre] of [["on a 375px phone", { width: 375, height: 667 }, null], ["beside a collapsed file panel", { width: 1280, height: 800 }, "collapsed"]]) {
    const { ctx, page } = await newPage({ viewport: vp });
    if (pre) await ctx.addInitScript(() => { try { localStorage.setItem("rp.nav.collapsed", "true"); } catch (e) { /* none */ } });
    await ready(page);
    await page.click(".db-tour");
    for (let i = 1; i < stops.length; i++) { await page.locator(".tour button", { hasText: "Next" }).first().click(); await waitHash(page, routeOf(stops[i])); }
    await settle(page);
    const hidden = await page.evaluate(() => document.getElementById("navPanel").inert);
    await page.locator(".tour button", { hasText: "Show the Updated tab" }).click();
    await settle(page);
    const s = await page.evaluate(() => { const p = document.getElementById("navPanel"), t = p.querySelector(':scope > .nav-tabs > .nav-tab[data-view="updated"]'); return { view: state.view, shut: p.inert, open: p.classList.contains("mobile-open"), collapsed: p.classList.contains("collapsed"), spot: t.classList.contains("tour-spot"), card: !document.querySelector(".tour").hidden }; });
    check(`${name}: the panel was shut, and Show the Updated tab opens it on the Updated tab with the tab outlined`, hidden && !s.shut && s.view === "updated" && s.spot && s.card, JSON.stringify([hidden, s]));
    if (pre === null) {
      const away = await page.evaluate(() => { const c = document.querySelector(".tour"), r = c.getBoundingClientRect(), list = document.getElementById("navView").getBoundingClientRect(), note = c.querySelector(".tour-away-note"), act = [...c.querySelectorAll("button")].find(b => b.textContent === "Show the Updated tab"); return { away: c.classList.contains("tour-away"), cardH: Math.round(r.height), cardTop: Math.round(r.top), listBottom: Math.round(list.bottom), listTop: Math.round(list.top), note: note.getClientRects().length > 0 && /Escape/.test(note.textContent), action: !!act && act.getClientRects().length > 0, heading: c.querySelector("h2").getClientRects().length > 0 }; });
      check(`${name}: with the drawer open over the page, the card shrinks to a bar that leaves most of the list in view, and says Escape returns to the tour`, away.away && away.note && away.action && !away.heading && away.cardH <= 160 && away.cardTop > away.listTop + (away.listBottom - away.listTop) * 0.6, JSON.stringify(away));
    }
    if (pre === null) {
      await page.keyboard.press("Escape");
      await settle(page);
      const back = await page.evaluate(() => ({ open: document.getElementById("navPanel").classList.contains("mobile-open"), focus: document.activeElement.textContent.trim() }));
      check(`${name}: Escape closes the drawer and returns focus to the Show the Updated tab button`, !back.open && back.focus === "Show the Updated tab", JSON.stringify(back));
      check(`${name}: with the drawer shut again, the card has its full text back`, await page.evaluate(() => { const c = document.querySelector(".tour"); return !c.classList.contains("tour-away") && c.querySelector("h2").getClientRects().length > 0 && c.querySelector(".tour-text").getClientRects().length > 0; }));
    }
    await ctx.close();
  }

  /* ---------- 6. Both themes: contrast of the card and of the outline; reduced motion ---------- */
  for (const scheme of ["light", "dark"]) {
    const { ctx, page } = await newPage({ colorScheme: scheme, reducedMotion: scheme === "light" ? "reduce" : "no-preference" });
    await ready(page);
    await page.click(".db-tour");
    for (let i = 0; i < stops.length; i++) {
      const stop = stops[i];
      if (i > 0) { await page.locator(".tour button", { hasText: "Next" }).first().click(); await waitHash(page, routeOf(stop)); }
      await waitSpot(page, REAL[stop.spot]).catch(() => {});
      const r = await page.evaluate(sel => {
        const { parse, ratio, bgOf } = window.__contrast, e = document.querySelector(sel);
        if (!e) return { missing: true };
        const cs = getComputedStyle(e), off = parseFloat(cs.outlineOffset);
        return { missing: false, width: parseFloat(cs.outlineWidth), style: cs.outlineStyle, ratio: ratio(parse(cs.outlineColor).slice(0, 3), off < 0 ? bgOf(e) : bgOf(e.parentElement)) };
      }, REAL[stop.spot]);
      check(`${scheme}: stop ${i + 1} (${stop.id}): the outline is solid, 3px and 3:1 against what it sits on`, !r.missing && r.style === "solid" && r.width >= 3 && r.ratio >= 3, JSON.stringify(r));
    }
    // Card text 4.5:1, muted text 4.5:1, the primary button's label 4.5:1, a button's border 3:1.
    const t = await page.evaluate(() => {
      const { parse, ratio, bgOf, text } = window.__contrast;
      const c = document.querySelector(".tour"), next = [...c.querySelectorAll("button")].find(b => b.textContent === "Next"), back = [...c.querySelectorAll("button")].find(b => b.textContent === "Back");
      return {
        body: text(c.querySelector("p:not(.tour-kick)")), kicker: text(c.querySelector(".tour-kick span:not(.tour-pill)")), heading: text(c.querySelector("h2")), next: text(next), back: text(back),
        border: ratio(parse(getComputedStyle(back).borderTopColor).slice(0, 3), bgOf(back.parentElement)),
        motion: getComputedStyle(c).transitionDuration + "|" + getComputedStyle(c).animationName,
      };
    });
    check(`${scheme}: card text, muted text and button labels have 4.5:1 contrast`, t.body >= 4.5 && t.kicker >= 4.5 && t.heading >= 4.5 && t.next >= 4.5 && t.back >= 4.5, JSON.stringify(t));
    check(`${scheme}: a secondary button's border has 3:1 contrast with the card`, t.border >= 3, JSON.stringify(t));
    if (scheme === "light") check("with reduced motion, the card has no transition or animation", /^0s\|none$/.test(t.motion), t.motion);
    // The last card's link and fine print.
    while (await page.locator(".tour button", { hasText: "Next" }).first().isVisible().catch(() => false)) { await page.locator(".tour button", { hasText: "Next" }).first().click(); await settle(page); }
    const u = await page.evaluate(() => {
      const { text } = window.__contrast, a = [...document.querySelectorAll(".tour a")].find(x => !x.hidden);
      return { link: text(a), fine: text(document.querySelector(".tour .tour-fine")), th: text(document.querySelector(".tour th")), td: text(document.querySelector(".tour td")) };
    });
    check(`${scheme}: the last card's primary link, fine print and table have 4.5:1 contrast`, Object.values(u).every(v => v >= 4.5), JSON.stringify(u));
    await ctx.close();
  }
} catch (e) {
  res.fail.push("checks stopped early: " + e.message.split("\n")[0]);
} finally {
  await browser.close();
  demo.close();
  if (plain) plain.close();
}

console.log(`${engine} ${demoDir} ${JSON.stringify(res)}`);
for (const e of pageErrors) console.error(`Page error: ${e}`);
process.exit(res.pass === 0 || res.fail.length || pageErrors.length ? 1 : 0);
