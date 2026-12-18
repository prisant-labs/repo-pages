#!/usr/bin/env node
/* Keyboard checks with real key presses, against a built demo or a live site.

   tests/browser_checks.js runs inside the page, so it can only send synthetic events and cannot Tab.
   These checks press real keys through Playwright: skip links, the hidden panel, the phone drawer,
   the file tree's Tab stop and arrow keys, the sidebar tabs, list links, CSV sorting, the CSV chart plot and its Sort by value button, outline focus,
   the popover and menu focus rules, Next and Previous, the docked Settings panel and the Settings popover with their
   tabs, groups, close paths and contrast, the doc footer and the Settings text stepper, focus after a pointer press, the outline's page-area rule at several window and file panel widths,
   and visible focus rings in light, dark and forced-colors modes. docs/settings-spec.md has the rules.

   It needs the Initech demo, because it opens the sample's files by path.

   Usage:
     node tests/run_keyboard_checks.mjs              check the demo in _site/
     node tests/run_keyboard_checks.mjs <folder>     check a demo built into another folder
     node tests/run_keyboard_checks.mjs <https-url>  check the deployed demo

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Playwright's own Chromium needs npx playwright install chromium (or --only-shell for headless only).
   Set RP_BROWSER_CHANNEL (for example chrome) to use an installed browser instead, but not msedge: installed
   Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync their browser
   data into it.
   Set RP_BROWSER_ENGINE (firefox or webkit) to use another engine. tests/browser_engine.mjs reads both.
   In WebKit, Tab skips links by default, as in Safari, so the runner gives every link tabindex="0" there,
   scrolls each element it focuses into view, and skips the middle-click check by name.
   Set RP_VERBOSE=1 to print each check as it runs, which shows where a run stopped. */
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, normalize, resolve } from "node:path";
import { engine, launch } from "./browser_engine.mjs";

const target = process.argv[2] || "_site";
const isUrl = /^https?:\/\//.test(target);
if (!isUrl && !existsSync(join(target, "index.html"))) {
  console.error(`${target} has no index.html. Build the demo there first, or name the folder that holds it, such as _site/demo.`);
  process.exit(2);
}
const verbose = process.env.RP_VERBOSE === "1";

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

const res = { pass: 0, fail: [], skip: [] };
const check = (name, ok, detail) => {
  if (verbose) console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || detail === undefined ? "" : `: ${detail}`}`);
  if (ok) res.pass++; else res.fail.push(detail === undefined ? name : `${name}: ${detail}`);
};

const server = isUrl ? null : await serve(target);
const base = isUrl ? target.replace(/\/?$/, "/") : `http://127.0.0.1:${server.address().port}/`;
const browser = await launch();
const pageErrors = [], windowErrors = [];

// Helpers that run in the page
const active = page => page.evaluate(() => { const a = document.activeElement; return { id: a.id, inPanel: !!a.closest("#navPanel"), inPop: !!a.closest("#infoPopover"), inMenu: !!a.closest("#menu"), inView: !!a.closest("#navView"), tag: a.tagName }; });
const routeOf = page => page.evaluate(() => JSON.stringify(state.route));
async function open(page, hash, ready) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForFunction(ready || (h => location.hash === h), hash, { timeout: 10000 });
  await page.waitForTimeout(150);
}
// Focus an element after a key press, so the browser treats the focus as keyboard focus and shows :focus-visible.
async function keyFocus(page, selector) {
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press("Shift");
  // WebKit does not scroll an element that focus() moves to into view inside a scrolling box, so its ring reads as clipped.
  return page.evaluate(([s, scroll]) => { const el = document.querySelector(s); if (!el) return false; el.focus();
    if (scroll) el.scrollIntoView({ block: "center", inline: "center" }); return document.activeElement === el; }, [selector, engine === "webkit"]);
}
// The Tab stop just before the header: the second skip link, or on the demo the demo bar's Dismiss button,
// because the bar sits between the skip links and the layout.
const beforeHeader = page => page.evaluate(() => { const a = document.activeElement, bar = document.querySelector("body > .demo-bar");
  return bar && !bar.hidden ? a === bar.querySelector(".db-close") : a.id === "skipTree"; });
async function tabStops(page, n) {
  const seen = [];
  for (let i = 0; i < n; i++) { await page.keyboard.press("Tab"); seen.push(await active(page)); }
  return seen;
}

// Settings: "dock" beside the file panel, "popover" inside it, or "" when closed. Read from the page, so it works on any viewer.
const settingsAt = page => page.evaluate(() => {
  const d = document.getElementById("settingsDialog"), box = s => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(); return r ? { x: Math.round(r.left), w: Math.round(r.width), y: Math.round(r.top), h: Math.round(r.height) } : null; };
  const a = document.activeElement, open = d.getClientRects().length > 0, tab = document.querySelector('#settingsTabs [aria-selected="true"]');
  return { form: !open ? "" : d.closest("#navPanel") ? "popover" : "dock", focus: a.id, inside: d.contains(a), tab: tab ? tab.id : "", panel: box("#settingsDock"), nav: box("#navPanel"), page: box(".main-content"), layout: box(".layout") };
});
const settingsTab = (page, name) => page.evaluate(n => { const t = document.getElementById("stab-" + n); if (t) t.click(); }, name);

// A ring is visible when it is at least 2px wide, has 3:1 contrast with what it is drawn on, and no
// overflow: hidden ancestor clips it. An inset ring is drawn on the control; an outset ring on its surroundings.
const RING = (selector) => {
  const el = document.querySelector(selector);
  if (!el) return { ok: false, why: "missing " + selector };
  const parse = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = start => { for (let e = start; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) return c.slice(0, 3); } return [255, 255, 255]; };
  const cs = getComputedStyle(el), w = parseFloat(cs.outlineWidth), off = parseFloat(cs.outlineOffset);
  if (!el.matches(":focus-visible")) return { ok: false, why: "not :focus-visible" };
  if (cs.outlineStyle === "none" || !(w >= 2)) return { ok: false, why: `outline ${cs.outlineStyle} ${cs.outlineWidth}` };
  const contrast = ratio(parse(cs.outlineColor).slice(0, 3), off < 0 ? bgOf(el) : bgOf(el.parentElement));
  if (contrast < 3) return { ok: false, why: `contrast ${contrast.toFixed(2)}` };
  const r = el.getBoundingClientRect(), grow = off + w;
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const s = getComputedStyle(a);
    if (![s.overflowX, s.overflowY].some(v => v !== "visible")) continue;
    const b = a.getBoundingClientRect(), t = 0.5;
    if (r.left - grow < b.left - t || r.top - grow < b.top - t || r.right + grow > b.right + t || r.bottom + grow > b.bottom + t) return { ok: false, why: `clipped by ${a.className || a.id || a.tagName}` };
  }
  return { ok: true };
};

// What Settings measures for contrast, run in the page: every text at 4.5:1, switches, dots and the map's lit parts at 3:1, and the panel's own color.
const SETTINGS_CONTRAST = () => {
  const parse = c => { const n = (c.match(/[\d.]+/g) || []).map(Number); return n.length < 4 ? [...n, 1] : n; };
  const over = (f, b) => [0, 1, 2].map(i => f[i] * f[3] + b[i] * (1 - f[3]));
  const bg = el => { const c = getComputedStyle(el), wash = c.backgroundImage.startsWith("linear-gradient") ? parse(c.backgroundImage.slice(16).match(/rgba?\([^)]*\)/)[0]) : [0, 0, 0, 0], own = parse(c.backgroundColor); return over(wash, own[3] === 1 ? own : over(own, el.parentElement ? bg(el.parentElement) : [255, 255, 255])); };
  const lum = c => c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const dlg = document.getElementById("settingsDialog"), out = [];
  for (const el of dlg.querySelectorAll("*")) {
    if (!el.getClientRects().length || el.disabled || ![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue;
    const r = ratio(parse(getComputedStyle(el).color), bg(el)); if (r < 4.5) out.push(`"${el.textContent.trim().slice(0, 20)}" ${r.toFixed(2)}`);
  }
  for (const el of dlg.querySelectorAll(".settings-toggle")) { const r = ratio(bg(el), bg(el.parentElement)); if (r < 3) out.push(`switch ${r.toFixed(2)}`); }
  for (const el of dlg.querySelectorAll(".settings-dot")) { if (!el.getClientRects().length) continue; const r = ratio(bg(el), bg(el.parentElement)); if (r < 3) out.push(`dot ${r.toFixed(2)}`); }
  const lit = dlg.querySelector(".settings-map .lit"), r = lit ? ratio(parse(getComputedStyle(lit).fill), parse(getComputedStyle(dlg.querySelector(".wm-frame")).fill)) : 0; if (r < 3) out.push(`map ${r.toFixed(2)}`);
  if (bg(dlg).join() === bg(document.getElementById("navPanel")).join()) out.push("same color as the file panel");
  return out;
};

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  // An error event that is not an uncaught exception, such as a ResizeObserver loop, raises no page error in Chromium.
  await ctx.exposeFunction("__rpWindowError", m => windowErrors.push(m));
  await ctx.addInitScript(() => window.addEventListener("error", e => window.__rpWindowError(String(e.message))));
  // WebKit's Tab skips links unless they have a tabindex, so the Tab-order checks give every link one there.
  if (engine === "webkit") await ctx.addInitScript(() => {
    const mark = a => { if (!a.hasAttribute("tabindex")) a.setAttribute("tabindex", "0"); };
    const sweep = n => { if (n.nodeType !== 1) return; if (n.matches("a[href]")) mark(n); n.querySelectorAll("a[href]").forEach(mark); };
    new MutationObserver(ms => { for (const m of ms) {
      m.addedNodes.forEach(sweep);
      if (m.type === "attributes" && m.target.matches("a[href]")) mark(m.target);
    } }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => { pageErrors.push(e.message); if (verbose) console.log(`PAGE ERROR ${e.message}`); });
  await page.goto(base + "#/p/handbook/policies/tps-reports.md");
  await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.title.includes("tps-reports"), null, { timeout: 15000 });
  const sample = await page.evaluate(() => {
    const big = FILES.filter(f => f.dir).reduce((m, f) => { (m[f.dir] = m[f.dir] || []).push(f); return m; }, {});
    const dir = Object.keys(big).sort((a, b) => big[b].length - big[a].length)[0];
    const code = FILES.filter(f => ["py", "js"].includes(f.ext)).sort((a, b) => b.bytes - a.bytes)[0];
    return { first: siblings(big[dir][0])[0].path, many: big[dir].length, code: code && code.path, csv: (FILES.find(f => f.ext === "csv") || {}).path, refsCsv: "projects/rounding-incident/ledger-sample.csv" };
  });

  // Skip links are the first two Tab stops, show when focused, and move focus without routing.
  await page.evaluate(() => document.activeElement.blur());
  const before = await routeOf(page), hashBefore = await page.evaluate(() => location.hash);
  const [s1, s2] = await tabStops(page, 2);
  check("skip links are the first two Tab stops", s1.id === "skipContent" && s2.id === "skipTree", `${s1.id}, ${s2.id}`);
  check("a focused skip link is visible", await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.height > 0; }));
  await page.keyboard.press("Enter");
  let a = await active(page);
  check("Skip to the file tree focuses the tree", a.inView, JSON.stringify(a));
  // A blur leaves Tab's starting point in the tree, so focus the first skip link directly.
  await keyFocus(page, "#skipContent"); await page.keyboard.press("Enter");
  a = await active(page);
  check("Skip to content focuses the content", a.id === "mainBody", a.id);
  check("skip links leave the route alone", (await routeOf(page)) === before && (await page.evaluate(() => location.hash)) === hashBefore);
  // On the demo, the demo bar's first link is the next Tab stop after the skip links.
  if (await page.evaluate(() => !!window.RP_EMBED)) {
    await keyFocus(page, "#skipTree"); await page.keyboard.press("Tab");
    const third = await page.evaluate(() => { const a = document.activeElement; return { cls: a.className, inBar: !!a.closest("body > .demo-bar") }; });
    check("the demo bar's first link follows the skip links", third.inBar && third.cls === "db-primary", JSON.stringify(third));
  }

  // PageDown scrolls a file with no focusable content once the content has focus.
  if (sample.code) {
    await open(page, "#/p/" + sample.code, () => document.querySelector(".code-line"));
    const scrollable = await page.evaluate(() => { const b = document.getElementById("mainBody"); return b.scrollHeight > b.clientHeight + 50; });
    if (scrollable) {
      await page.evaluate(() => document.getElementById("skipContent").click());
      await page.keyboard.press("PageDown"); await page.waitForTimeout(300);
      check("PageDown scrolls the content", await page.evaluate(() => document.getElementById("mainBody").scrollTop > 0));
    } else res.skip.push("PageDown: the largest code file fits on screen");
  }

  // A collapsed panel takes no focus, and reopening it restores the order.
  await open(page, "#/p/" + sample.first, () => document.getElementById("nextBtn"));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("BracketLeft"); await page.waitForTimeout(250);
  check("a collapsed panel is inert", await page.evaluate(() => document.getElementById("navPanel").classList.contains("collapsed") && document.getElementById("navPanel").inert));
  await page.evaluate(() => document.getElementById("homeBtn").focus());
  // The panel sits between the skip links and the header, so one Shift+Tab from Home must land before the header.
  await page.keyboard.press("Shift+Tab");
  check("Shift+Tab from Home skips a collapsed panel", await beforeHeader(page), JSON.stringify(await active(page)));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("BracketLeft"); await page.waitForTimeout(250);
  check("a reopened panel takes focus again", await page.evaluate(() => !document.getElementById("navPanel").inert && (document.getElementById("filterInput").focus(), document.activeElement.id === "filterInput")));

  // Esc closes the floating Browse panel and returns focus to Browse.
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("BracketLeft"); await page.waitForTimeout(250);
  await page.evaluate(() => document.getElementById("browseBtn").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(150);
  await page.evaluate(() => document.getElementById("filterInput").focus());
  await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  a = await active(page);
  check("Esc closes the Browse panel and returns focus to Browse", a.id === "browseBtn" && (await page.evaluate(() => !document.getElementById("navPanel").classList.contains("floating"))), a.id);
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press("BracketLeft"); await page.waitForTimeout(250);

  // Next keeps focus through five files, then hands it on when Next is disabled.
  if (sample.many >= 6) {
    await open(page, "#/p/" + sample.first, () => document.getElementById("nextBtn"));
    await page.evaluate(() => document.getElementById("nextBtn").focus());
    const ids = [];
    for (let i = 0; i < 5; i++) {
      const title = await page.title();
      await page.keyboard.press("Enter");
      await page.waitForFunction(t => document.title !== t, title, { timeout: 5000 });
      await page.waitForTimeout(100);
      ids.push((await active(page)).id);
    }
    check("Enter on Next five times keeps focus on Next", ids.every(id => id === "nextBtn"), ids.join());
  } else res.skip.push("Next five times: no folder has six files");
  await open(page, "#/p/" + sample.first, () => document.getElementById("nextBtn"));
  await page.evaluate(() => { const sib = siblings(BY_PATH[state.route.path]); location.hash = "#/p/" + sib[sib.length - 2].path; });
  await page.waitForTimeout(300);
  await page.evaluate(() => document.getElementById("nextBtn").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(300);
  a = await active(page);
  check("focus moves to Previous when Next becomes disabled", a.id === "prevBtn", a.id);

  // The info popover is a dialog: focus moves in, and Tab past either end, Esc, or a route change closes it.
  await page.evaluate(() => document.getElementById("infoBtn").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(100);
  a = await active(page);
  check("opening the popover moves focus into it", a.inPop, JSON.stringify(a));
  const links = await page.evaluate(() => document.querySelectorAll("#infoPopover a[href], #infoPopover button").length);
  for (let i = 0; i <= links; i++) await page.keyboard.press("Tab");
  a = await active(page);
  check("Tab past the end closes the popover and returns to its button", a.id === "infoBtn" && !(await page.evaluate(() => document.getElementById("infoPopover").classList.contains("show"))), a.id);
  await page.keyboard.press("Enter"); await page.waitForTimeout(100);
  await page.keyboard.press("Shift+Tab");
  check("Shift+Tab out of the popover returns to its button", (await active(page)).id === "infoBtn");
  await page.keyboard.press("Enter"); await page.waitForTimeout(100);
  await page.keyboard.press("Escape");
  check("Esc closes the popover and returns to its button", (await active(page)).id === "infoBtn");
  await open(page, "#/p/" + sample.refsCsv, () => document.getElementById("refsBtn"));
  if (await page.evaluate(() => !!document.getElementById("refsBtn"))) {
    await page.evaluate(() => document.getElementById("refsBtn").focus());
    await page.keyboard.press("Enter"); await page.waitForTimeout(100);
    check("the references popover is named by its title", await page.evaluate(() => /^Referenced by \d+ files?$/.test(document.getElementById("infoPopover").getAttribute("aria-label"))));
    await page.keyboard.press("Tab");
    const t0 = await page.title();
    await page.keyboard.press("Enter");
    await page.waitForFunction(t => document.title !== t, t0, { timeout: 5000 }); await page.waitForTimeout(150);
    a = await active(page);
    check("a references entry moves focus to the content", a.id === "mainBody", a.id);
  } else res.skip.push("references popover: the sample's ledger has no references");

  // The counter's menu: focus goes in, Esc and Tab return to the counter, and a choice moves focus to the content.
  await open(page, "#/p/" + sample.first, () => document.getElementById("fileCounter"));
  for (const key of ["Escape", "Tab"]) {
    await page.evaluate(() => document.getElementById("fileCounter").focus());
    await page.keyboard.press("Enter"); await page.waitForTimeout(100);
    if (key === "Escape") check("the menu is named and marks the current file", await page.evaluate(() => { const m = document.getElementById("menu"); return !!m.getAttribute("aria-label") && m.querySelectorAll('[aria-current="true"]').length === 1 && document.activeElement.closest("#menu") !== null; }));
    await page.keyboard.press(key);
    check(`${key} closes the menu and returns to the counter`, (await active(page)).id === "fileCounter");
  }
  await page.keyboard.press("Enter"); await page.waitForTimeout(100);
  await page.keyboard.press("ArrowDown");
  const t1 = await page.title();
  await page.keyboard.press("Enter");
  await page.waitForFunction(t => document.title !== t, t1, { timeout: 5000 }); await page.waitForTimeout(150);
  a = await active(page);
  check("a menu choice moves focus to the content", a.id === "mainBody", a.id);

  // Settings: each way to close it returns focus to the gear. A docked panel has no backdrop, so the gear is its third way.
  for (const [form, width, ways] of [["popover", 1100, ["close button", "Esc", "backdrop"]], ["dock", 1440, ["close button", "Esc", "gear"]]]) for (const how of ways) {
    await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(150);
    await page.evaluate(() => document.getElementById("settingsBtn").focus());
    await page.keyboard.press("Enter"); await page.waitForTimeout(100);
    const opened = await settingsAt(page);
    if (how === "close button") { await page.evaluate(() => document.getElementById("settingsClose").focus()); await page.keyboard.press("Enter"); }
    else if (how === "Esc") await page.keyboard.press("Escape");
    else if (how === "gear") { await page.evaluate(() => document.getElementById("settingsBtn").focus()); await page.keyboard.press("Enter"); }
    else await page.evaluate(() => document.getElementById("settingsBackdrop").click());
    await page.waitForTimeout(100);
    const shut = await settingsAt(page);
    check(`Settings ${form}, ${how} closes it and returns focus to the gear`, opened.form === form && opened.inside && opened.focus === "stab-general" && shut.form === "" && shut.focus === "settingsBtn", JSON.stringify([opened.form, opened.focus, shut.form, shut.focus]));
  }
  await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(150);

  // A doc footer button that becomes disabled hands focus to its neighbor.
  await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector('.md-footer [data-mdtext="1"]'));
  await page.evaluate(() => document.querySelector('.md-footer [data-mdtext="1"]').focus());
  for (let i = 0; i < 6 && await page.evaluate(() => !document.querySelector('.md-footer [data-mdtext="1"]').disabled); i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(80); }
  a = await page.evaluate(() => ({ text: document.activeElement.dataset.mdtext, tag: document.activeElement.tagName }));
  check("focus stays in the doc footer when A+ reaches its limit", a.text === "-1", JSON.stringify(a));
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(80); }
  await page.evaluate(() => document.getElementById("settingsReset").click()); // back to the defaults

  // The Settings document text stepper with real keys: Enter steps, and at an end focus moves to the other button.
  {
    const stepFocus = () => page.evaluate(() => { const a = document.activeElement; return { text: a.dataset.mdtext, inStepper: !!a.closest("#settingsBody .settings-stepper"), pct: (document.querySelector("#settingsBody .settings-stepper .md-text-pct") || {}).textContent }; });
    const enabled = dir => page.evaluate(d => { const b = document.querySelector(`#settingsBody .settings-stepper [data-mdtext="${d}"]`); return !!b && !b.disabled; }, dir);
    await page.evaluate(() => document.getElementById("settingsBtn").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
    await settingsTab(page, "documents");
    if (await keyFocus(page, '#settingsBody .settings-stepper [data-mdtext="1"]')) {
      for (let i = 0; i < 6 && await enabled(1); i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(80); }
      const top = await stepFocus();
      for (let i = 0; i < 6 && await enabled(-1); i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(80); }
      const bottom = await stepFocus();
      check("in Settings, focus moves to the other text button at each end of the steps", top.inStepper && top.text === "-1" && top.pct === "150%" && bottom.inStepper && bottom.text === "1" && bottom.pct === "80%", JSON.stringify([top, bottom]));
    } else check("in Settings, focus moves to the other text button at each end of the steps", false, "no Settings text stepper");
    await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    await page.evaluate(() => document.getElementById("settingsReset").click()); // back to the defaults
  }

  // A pointer press on a control that Settings or the doc footer redraws leaves focus on it with no ring, and the next
  // Tab shows the standard ring on the control it reaches, in both themes. Real mouse clicks, because the browser
  // decides whether focus is visible from the last input. Safari and Firefox on macOS do not focus a button on a click,
  // and then every engine rings the control the redraw focuses, so the checks also run with a click that focuses nothing.
  for (const theme of ["light", "dark"]) for (const click of ["focusing", "macOS"]) {
    await page.evaluate(([t, mac]) => {
      PREFS.theme = t; applyTheme();
      if (mac && !window.rpMacClick) { window.rpMacClick = e => { if (e.target.closest("button")) e.preventDefault(); }; document.addEventListener("mousedown", window.rpMacClick, true); }
      if (!mac && window.rpMacClick) { document.removeEventListener("mousedown", window.rpMacClick, true); window.rpMacClick = null; }
    }, [theme, click === "macOS"]);
    const how = `in ${theme}, with a ${click === "macOS" ? "macOS click that focuses nothing" : "click that focuses the button"}`;
    const pressed = sel => page.evaluate(s => { const a = document.activeElement; return { on: a.matches(s), outline: getComputedStyle(a).outlineStyle, visible: a.matches(":focus-visible") }; }, sel);
    const ringAfterTab = async () => {
      await page.keyboard.press("Tab");
      const to = await page.evaluate(() => { document.querySelectorAll("[data-rp-probe]").forEach(e => e.removeAttribute("data-rp-probe")); const a = document.activeElement; a.setAttribute("data-rp-probe", ""); return a.dataset.pref || a.dataset.mdwidth || a.id || a.className; });
      return { ...(await page.evaluate(RING, "[data-rp-probe]")), to };
    };
    const option = '#settingsBody [data-pref="density"][data-val="comfortable"]';
    // The gear opens Settings and moves focus into it. Opened and closed with the mouse, neither place shows a ring; the next key brings it back.
    await page.click("#settingsBtn"); await page.waitForTimeout(150);
    const ringOn = () => page.evaluate(() => { const a = document.activeElement; return { id: a.id, inside: !!a.closest("#settingsDialog"), outline: getComputedStyle(a).outlineStyle }; });
    const gearIn = await ringOn(), gearTab = await ringAfterTab();
    check(`${how}, a click on the gear moves focus into Settings with no ring`, gearIn.inside && gearIn.outline === "none", JSON.stringify(gearIn));
    check(`${how}, Tab after the gear's click shows the standard ring`, gearTab.ok, JSON.stringify(gearTab));
    await page.click("#settingsClose"); await page.waitForTimeout(80);
    const gearBack = await ringOn();
    check(`${how}, a click on the close button returns focus to the gear with no ring`, gearBack.id === "settingsBtn" && gearBack.outline === "none", JSON.stringify(gearBack));
    await page.evaluate(() => document.getElementById("settingsBtn").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(100);
    const byKey = await ringOn();
    check(`${how}, Settings opened from the keyboard shows the ring`, byKey.inside && byKey.outline !== "none", JSON.stringify(byKey));
    await settingsTab(page, "sidebar");
    await page.click(option); await page.waitForTimeout(80);
    const opt = await pressed(option), optTab = await ringAfterTab();
    check(`${how}, a click on a Settings option leaves focus on it with no ring`, opt.on && opt.outline === "none", JSON.stringify(opt));
    check(`${how}, Tab after a click in Settings shows the standard ring`, optTab.ok, JSON.stringify(optTab));
    await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    await page.evaluate(t => { document.getElementById("settingsReset").click(); PREFS.theme = t; applyTheme(); }, theme);
    const plus = '.md-footer [data-mdtext="1"]';
    await page.click(plus); await page.waitForTimeout(80);
    const foot = await pressed(plus), footTab = await ringAfterTab();
    check(`${how}, a click on the doc footer's A+ leaves focus on it with no ring`, foot.on && foot.outline === "none", JSON.stringify(foot));
    check(`${how}, Tab after a click in the doc footer shows the standard ring`, footTab.ok, JSON.stringify(footTab));
    await page.evaluate(() => document.getElementById("settingsReset").click()); // back to the defaults
  }
  await page.evaluate(() => { PREFS.theme = "system"; applyTheme(); document.querySelectorAll("[data-rp-probe]").forEach(e => e.removeAttribute("data-rp-probe")); if (window.rpMacClick) document.removeEventListener("mousedown", window.rpMacClick, true); });

  // The "On this page" outline follows the page area, the width beside the file panel, and hides at 740px or less.
  {
    const tocAt = () => page.evaluate(() => {
      const t = document.querySelector(".toc"), body = document.getElementById("mainBody"), col = document.querySelector(".doc-wrap .md-body");
      const b = document.getElementById("tocToggle"), row = document.getElementById("headerRow2"), br = b && b.getBoundingClientRect();
      // button: the Hide outline button is displayed; fits: it lies inside the window and its header row does not scroll sideways
      return { shown: !!t && getComputedStyle(t).display !== "none", button: !!b && getComputedStyle(b).display !== "none", fits: !!br && br.width > 0 && br.right <= window.innerWidth && row.scrollWidth <= row.clientWidth, page: Math.round(document.querySelector(".main-content").getBoundingClientRect().width), column: col ? Math.round(col.getBoundingClientRect().width) : 0, sideways: body.scrollWidth > body.clientWidth };
    });
    const at = async (w, settle = 350) => { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(settle); return tocAt(); };
    await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".toc"));
    const w1100 = await at(1100), w900 = await at(900);
    check("with the default file panel, the outline shows in a 1100px window and hides in a 900px one", w1100.shown && w1100.page === 800 && !w900.shown, JSON.stringify([w1100, w900]));
    await at(1100);
    await keyFocus(page, "#navResize");
    for (let i = 0; i < 13; i++) await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(250);
    const wide = await tocAt();
    check("a 550px file panel in an 1100px window leaves a 550px page area and hides the outline", wide.page === 550 && !wide.shown, JSON.stringify(wide));
    await keyFocus(page, "#mainBody"); await page.keyboard.press("["); await page.waitForTimeout(450);
    const folded = await tocAt(), folded900 = await at(900, 250);
    check("collapsing the file panel gives the page area the window and brings the outline back, at 1100px and 900px", folded.shown && folded.page === 1100 && folded900.shown && folded900.page === 900, JSON.stringify([folded, folded900]));
    await at(1100); await keyFocus(page, "#mainBody"); await page.keyboard.press("["); await page.waitForTimeout(450);
    await page.dblclick("#navResize"); await page.waitForTimeout(150);
    const tablet = await at(768), low = await at(741), under = await at(740), phone = await at(375);
    check("in a 768px window, where the file panel is a drawer, the outline shows beside the document", tablet.shown && tablet.page === 768 && !tablet.sideways, JSON.stringify(tablet));
    check("in the drawer range the outline shows from a 741px window and hides at 740px and on a phone", low.shown && !under.shown && !phone.shown, JSON.stringify([low, under, phone]));
    console.log(`outline column widths: 768px window ${tablet.column}px, 741px window ${low.column}px, 1100px window ${w1100.column}px`);
    // The Hide outline button follows the same page-area rule as the outline, so it never shows for a hidden outline or hides beside a shown one.
    const samples = { w1100, w900, wide, folded, folded900, tablet, low, under, phone };
    const apart = Object.entries(samples).filter(([, v]) => v.button !== v.shown).map(([k, v]) => `${k}: outline ${v.shown}, button ${v.button}`);
    check("the Hide outline button shows exactly when the outline does, at every window and file panel width above", apart.length === 0, apart.join("; "));
    check("where the outline shows in the drawer range, at 768px and 741px, the Hide outline button fits in the header", tablet.fits && low.fits, JSON.stringify([tablet, low]));
    await at(1280, 300);
  }

  // Settings docks beside the file panel while the page area keeps 600px, and otherwise opens as the popover.
  {
    const at = async (w, h = 900) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); };
    const gear = async () => { await keyFocus(page, "#settingsBtn"); await page.keyboard.press("Enter"); await page.waitForTimeout(150); return settingsAt(page); };
    const shut = () => page.evaluate(() => { closeSettings(); });
    const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); await page.waitForTimeout(150); return settingsAt(page); };
    // One failure, such as a missing Dock button, must not stop the checks after it.
    const attempt = async (name, fn) => { try { const r = await fn(); check(name, r.ok, JSON.stringify(r.got)); } catch (e) { check(name, false, e.message.split("\n")[0]); } await page.evaluate(() => { closeSettings(); if (typeof closedGroups !== "undefined") { closedGroups.clear(); localStorage.removeItem(KEYS.settingsClosed); } document.documentElement.style.setProperty("--nav-width", "300px"); }); };
    page.setDefaultTimeout(3000);
    await settingsTab(page, "general"); // the selected tab is kept until a reload, and the checks above changed it
    await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".toc"));

    await attempt("in a 1440px window the gear docks Settings, 360px wide and full height, left of the file panel and beside a 780px page area", async () => {
      await at(1440); const s = await gear();
      return { ok: s.form === "dock" && s.panel.w === 360 && s.panel.x === 0 && s.nav.x === 360 && s.page.x === 660 && s.page.w === 780 && s.panel.y === s.layout.y && s.panel.h === s.layout.h && s.focus === "stab-general", got: s };
    });
    await attempt("the 600px rule: Settings docks in a 1260px window and opens as the popover in a 1259px and an 1100px one", async () => {
      const got = []; for (const w of [1260, 1259, 1100]) { await at(w); const s = await gear(); got.push([w, s.form, s.page.w, s.tab]); await shut(); }
      return { ok: got.map(g => g[1]).join() === "dock,popover,popover" && got[0][2] === 600 && got.every(g => g[3] === "stab-general"), got };
    });
    await attempt("on a 375px phone Settings is the popover, and the page does not scroll sideways", async () => {
      await at(375, 812); await keyFocus(page, "#navReopen"); await page.keyboard.press("Enter"); await page.waitForTimeout(350);
      const s = await gear(), wide = await page.evaluate(() => { const d = document.getElementById("settingsDialog").getBoundingClientRect(), b = document.getElementById("settingsBody"); return { doc: document.scrollingElement.scrollWidth, right: d.right, body: b.scrollWidth - b.clientWidth }; });
      await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
      return { ok: s.form === "popover" && s.tab === "stab-general" && wide.doc <= 375 && wide.right <= 375 && wide.body <= 0, got: { form: s.form, ...wide } };
    });
    await attempt("the Dock button moves the panel between the file panel and the page, keeps focus, and a reload and Reset keep the side", async () => {
      await at(1440); await gear(); await keyFocus(page, "#settingsDockBtn");
      const right = await press("Enter"), text = await page.evaluate(() => document.getElementById("settingsDockBtn").textContent);
      await page.evaluate(() => document.getElementById("settingsReset").click());
      const stored = await page.evaluate(() => localStorage.getItem("rp.settings.side"));
      await page.reload(); await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector(".toc"));
      const closed = await settingsAt(page), again = await gear();
      await keyFocus(page, "#settingsDockBtn"); const left = await press("Enter");
      return { ok: right.nav.x === 0 && right.panel.x === 300 && right.page.x === 660 && right.focus === "settingsDockBtn" && text === "Dock left" && stored === '"right"' && closed.form === "" && again.form === "dock" && again.panel.x === 300 && left.panel.x === 0 && left.nav.x === 360 && left.focus === "settingsDockBtn", got: [right, text, stored, closed.form, again.panel, left.panel, left.focus] };
    });
    await attempt("a stored side that is neither left nor right docks on the left", async () => {
      const got = [];
      for (const v of ['"top"', "{}", "right"]) {
        await page.evaluate(x => localStorage.setItem("rp.settings.side", x), v);
        await page.reload(); await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector(".toc"));
        const s = await gear(); got.push([v, s.form, s.panel.x]);
      }
      await page.evaluate(() => localStorage.removeItem("rp.settings.side"));
      return { ok: got.every(g => g[1] === "dock" && g[2] === 0), got };
    });
    await attempt("the title band shows a gear and Settings, and no byline", async () => {
      await gear();
      const got = await page.evaluate(() => { const h = document.querySelector(".settings-modal-header"); return { text: [...h.children].filter(e => !e.matches("button")).map(e => e.textContent).join("|"), icon: !!h.querySelector("svg.settings-modal-icon path") }; });
      return { ok: got.text === "|Settings" && got.icon, got };
    });
    await attempt("in the Settings tabs, Left and Right wrap, Home and End go to the ends, and one tab is the Tab stop", async () => {
      await gear(); const seen = [];
      for (const k of ["ArrowLeft", "ArrowRight", "ArrowRight", "End", "Home"]) { const s = await press(k); seen.push(s.focus === s.tab ? s.tab.slice(5) : `${s.focus}, not ${s.tab}`); }
      const route = await routeOf(page), stops = await page.evaluate(() => document.querySelectorAll('#settingsTabs [tabindex="0"], #settingsTabs button:not([tabindex])').length);
      const next = await press("Tab");
      return { ok: seen.join() === "documents,general,sidebar,documents,general" && route.includes("tps-reports") && stops === 1 && next.inside && !next.focus.startsWith("stab-"), got: [seen, route, stops, next.focus] };
    });
    await attempt("the keys in the Settings tabs and the sidebar tabs never reach a document's element with the same class", async () => {
      await page.evaluate(() => { for (const [c, k] of [["settings-tab", "stab"], ["nav-tab", "view"]]) { const b = document.createElement("button"); b.className = c; b.dataset[k] = "bogus"; b.dataset.rpFake = ""; document.querySelector(".md-body").append(b); } });
      const errors = [], note = e => errors.push(e.message); page.on("pageerror", note);
      await gear(); const settings = [(await press("ArrowLeft")).focus, (await press("Home", "End")).focus];
      await page.evaluate(() => { closeSettings(); document.querySelector('.nav-tab[data-view="folders"]').focus(); });
      const nav = []; for (const k of ["ArrowLeft", "Home", "End"]) { await page.keyboard.press(k); nav.push(await page.evaluate(() => !!document.activeElement.closest(".nav-tabs"))); }
      page.off("pageerror", note);
      await page.evaluate(() => { document.querySelectorAll("[data-rp-fake]").forEach(b => b.remove()); settingsTab = "general"; renderSettings(); document.querySelector('.nav-tab[data-view="folders"]').click(); });
      return { ok: settings.join() === "stab-documents,stab-documents" && nav.every(Boolean) && !errors.length, got: [settings, nav, errors] };
    });
    await attempt("a docked panel stays open across files, and the tab is kept until the page reloads", async () => {
      await gear(); await press("End");
      await page.evaluate(() => document.querySelector('#navView [data-file="handbook/policies/README.md"]').click()); await page.waitForTimeout(250);
      const moved = await settingsAt(page), route = await routeOf(page);
      await shut(); const again = await gear();
      await page.reload(); await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector("#headerRow2 h1"));
      const fresh = await gear();
      return { ok: moved.form === "dock" && route.includes("policies/README.md") && again.focus === "stab-documents" && fresh.focus === "stab-general", got: [moved.form, route, again.focus, fresh.focus] };
    });
    await attempt("Tab leaves the docked panel for the file panel, and Esc outside it leaves it open", async () => {
      await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".toc"));
      await gear(); await keyFocus(page, "#settingsReset");
      const out = await press("Tab"), inNav = (await active(page)).inPanel, still = await press("Escape");
      await keyFocus(page, "#stab-general"); await keyFocus(page, "#settingsDockBtn"); const before = await press("Shift+Tab");
      return { ok: !out.inside && inNav && still.form === "dock" && !before.inside, got: [out.focus, inNav, still.form, before.focus] };
    });
    await attempt("Left and Right never step files from the docked panel, its plain text included", async () => {
      await open(page, "#/p/handbook/policies/office-supplies.md", () => document.getElementById("nextBtn"));
      await gear(); const was = await routeOf(page), got = [];
      for (const sel of ["#settingsClose", "#settingsBody .settings-group-btn", "#settingsBody .indent-opt", "#settingsBody .settings-toggle", "#settingsReset"]) { const focused = await keyFocus(page, sel); await press("ArrowRight", "ArrowLeft", "ArrowRight"); got.push(focused && (await routeOf(page)) === was); }
      await page.click(".settings-intro p"); await press("ArrowRight"); got.push((await routeOf(page)) === was);
      const esc = await press("Escape");
      return { ok: got.every(Boolean) && esc.form === "" && esc.focus === "settingsBtn", got: [got, esc.form, esc.focus] };
    });
    await attempt("widening the file panel closes the docked panel below a 600px page area, focus stays on the handle, and the gear then opens the popover", async () => {
      await at(1300); await gear(); await keyFocus(page, "#navResize");
      const one = await press("ArrowRight", "ArrowRight"), two = await press("ArrowRight"), next = await gear();
      return { ok: one.form === "dock" && one.page.w === 600 && two.form === "" && two.focus === "navResize" && next.form === "popover", got: [one.form, one.page.w, two.form, two.focus, next.form] };
    });
    await attempt("narrowing the window closes the docked panel and moves focus from it to the gear", async () => {
      await at(1300); const was = await gear(); await at(1200); const s = await settingsAt(page);
      return { ok: was.form === "dock" && was.inside && s.form === "" && s.focus === "settingsBtn", got: [was.form, s.form, s.focus] };
    });
    await attempt("the docked panel stays when the file panel collapses, and closing it then moves focus to the File panel button", async () => {
      await at(1440); await gear(); await press("["); await page.waitForTimeout(400);
      const s = await settingsAt(page), esc = await press("Escape"); await press("["); await page.waitForTimeout(400);
      return { ok: s.form === "dock" && s.page.x === 360 && s.page.w === 1080 && esc.form === "" && esc.focus === "navReopen", got: [s.form, s.page, esc.form, esc.focus] };
    });
    await attempt("the floating Browse panel opens beside a docked panel on either side, and a click in Settings leaves it open", async () => {
      await at(1440); const got = [];
      await press("["); await page.waitForTimeout(400);
      for (const side of ["left", "right"]) {
        await page.click("#browseBtn"); await page.click("#settingsBtn"); await page.waitForTimeout(150);
        if (side === "right") await page.click("#settingsDockBtn");
        await page.click('#stab-sidebar'); await page.click('#settingsBody [data-toggle="zebra"]');
        const s = await settingsAt(page), f = await page.evaluate(() => document.getElementById("navPanel").classList.contains("floating"));
        got.push(s.form === "dock" && f && s.nav.x >= s.panel.x + s.panel.w);
        await page.click("#settingsClose"); await page.click("#navFloatClose");
      }
      await page.evaluate(() => { document.getElementById("settingsReset").click(); localStorage.removeItem("rp.settings.side"); settingsSide = "left"; placeDock(); });
      await press("["); await page.waitForTimeout(400);
      return { ok: got.every(Boolean), got };
    });
    // Groups (S-03 part 1), with real keys, in both forms. Closed groups are remembered state: the attempt's cleanup clears the set and its storage.
    const groupsBy = (tab) => settingsTab(page, tab).then(() => page.evaluate(() => [...document.querySelectorAll("#settingsBody .settings-group")].map(g => g.querySelector(".settings-group-title").textContent + ":" + [...new Set([...g.querySelectorAll("[data-pref], [data-toggle], [data-mdtext]")].map(b => b.dataset.pref || b.dataset.toggle || "mdText"))].join()).join("|")));
    const openAs = async (form) => { await at(form === "dock" ? 1440 : 1100); const s = await gear(); return s.form === form; };
    const stateOf = () => page.evaluate(() => ({ open: [...document.querySelectorAll("#settingsBody .settings-group-btn")].map(b => b.dataset.group + "=" + b.getAttribute("aria-expanded")).join(), focus: document.activeElement.id, sums: [...document.querySelectorAll("#settingsBody .settings-group-sum")].map(e => e.textContent).join("|"), stored: localStorage.getItem("rp.settings.closed") }));
    const reloaded = async () => { await page.reload(); await page.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector(".toc")); };
    await attempt("in the docked panel and in the popover, each tab shows its groups and their settings in order, and Documents shows no group header", async () => {
      const got = [];
      for (const form of ["dock", "popover"]) {
        if (!(await openAs(form))) return { ok: false, got: "not a " + form };
        got.push([form, await groupsBy("general"), await groupsBy("sidebar"), await groupsBy("documents")]); await shut();
      }
      const want = ["Look:theme,uiScale|Keyboard:singleKeys", "Quick look:|Text and spacing:treeScale,indent,density|Lines and stripes:guideLines,zebra|Icons and badges:folderIcons,typeBadges,folderCounts|Order and names:sort,wrapNames,reveal|Lists:defaultTab,recentDays", ""];
      return { ok: got.every(g => g.slice(1).join("\n") === want.join("\n")), got };
    });
    await attempt("Enter and Space close and open a group from its header, focus stays there, and a closed group's settings leave the Tab order", async () => {
      const got = [];
      for (const form of ["dock", "popover"]) {
        if (!(await openAs(form))) return { ok: false, got: "not a " + form };
        await settingsTab(page, "sidebar"); await keyFocus(page, "#sgroup-text-btn");
        await press("Enter"); const a = await stateOf(); await press("Tab"); const n = await stateOf();
        await press("Shift+Tab"); await press("Space"); const b = await stateOf(); await press("Tab"); const c = await page.evaluate(() => document.activeElement.dataset.pref);
        const textOf = o => o.split(",").find(x => x.startsWith("text=")); got.push([form, textOf(a.open), a.focus, n.focus, textOf(b.open), b.focus, c]); await shut(); await page.evaluate(() => { closedGroups.clear(); localStorage.removeItem(KEYS.settingsClosed); });
      }
      return { ok: got.every(g => g.slice(1).join() === "text=false,sgroup-text-btn,sgroup-lines-btn,text=true,sgroup-text-btn,treeScale"), got };
    });
    await attempt("a closed group stays closed after a reload and after Reset all, and its header shows its values", async () => {
      await gear(); await settingsTab(page, "sidebar");
      for (const id of ["lines", "icons"]) { await keyFocus(page, `#sgroup-${id}-btn`); await page.keyboard.press("Enter"); }
      await reloaded(); await gear(); await settingsTab(page, "sidebar"); const a = await stateOf();
      await keyFocus(page, "#settingsReset"); await page.keyboard.press("Enter"); await page.waitForTimeout(150); const b = await stateOf();
      await reloaded(); await gear(); await settingsTab(page, "sidebar"); const c = await stateOf();
      const want = "looks=true,text=true,lines=false,icons=false,order=true,lists=true";
      return { ok: [a, b, c].every(x => x.open === want && x.sums === "Guide lines|Badges \u00b7 Counts" && x.stored === '["lines","icons"]'), got: [a, b, c] };
    });
    await attempt("a stored list of closed groups that is damaged or names no group is ignored on a reload, with no page error, and known names still apply", async () => {
      const bad = [], errors = [], note = e => errors.push(e.message); page.on("pageerror", note);
      const all = "look=true,keyboard=true", side = "looks=true,text=true,lines=true,icons=true,order=true,lists=true";
      for (const [raw, want] of [["x", ""], ["{}", ""], ["[1]", ""], ["null", ""], ['"text"', ""], ['["__proto__","constructor","toString"]', ""], ['["reading"]', ""], ['["look","nope"]', "look"], ['["lists","lists",7]', "lists"]]) {
        await page.evaluate(r => localStorage.setItem("rp.settings.closed", r), raw); await reloaded(); await gear();
        const g = await stateOf(); await settingsTab(page, "sidebar"); const s = await stateOf(), docs = await groupsBy("documents");
        const open = [g.open, s.open].join();
        const expect = [all, side].map(x => x.split(",").map(p => want.split(",").includes(p.split("=")[0]) ? p.split("=")[0] + "=false" : p).join(",")).join();
        if (open !== expect || docs !== "") bad.push(`${raw}: ${open}`);
        const rows = await page.evaluate(() => document.querySelectorAll('#settingsBody [data-mdtext]').length); if (rows !== 2) bad.push(`${raw}: ${rows} text buttons in Documents`);
        await shut();
      }
      page.off("pageerror", note);
      return { ok: !bad.length && !errors.length, got: [bad, errors] };
    });
    await attempt("a document's element that imitates a group header leaves Settings alone, and keys on the real header still work", async () => {
      await page.evaluate(() => { const md = document.querySelector(".md-body"); const f = document.createElement("button"); f.className = "settings-group-btn"; f.id = "sgroup-text-btn-fake"; f.dataset.group = "text"; f.setAttribute("aria-expanded", "true"); f.dataset.rpFake = ""; f.textContent = "Fake"; md.append(f); const b = document.createElement("div"); b.className = "settings-group-body"; b.id = "sgroup-text"; b.dataset.rpFake = ""; md.append(b); });
      const errors = [], note = e => errors.push(e.message); page.on("pageerror", note);
      await gear(); await settingsTab(page, "sidebar"); await keyFocus(page, "#sgroup-text-btn"); await page.keyboard.press("Enter"); await page.waitForTimeout(100);
      const real = await stateOf(); await keyFocus(page, "#sgroup-text-btn-fake"); await page.keyboard.press("Enter"); await page.keyboard.press("Space"); await page.waitForTimeout(100);
      const after = await stateOf(), fake = await page.evaluate(() => { const f = document.getElementById("sgroup-text-btn-fake"); return [f.getAttribute("aria-expanded"), document.querySelector(".md-body .settings-group-body[data-rp-fake]").hidden]; });
      page.off("pageerror", note); await page.evaluate(() => document.querySelectorAll("[data-rp-fake]").forEach(e => e.remove()));
      return { ok: real.open.split(",").includes("text=false") && after.open === real.open && after.stored === real.stored && fake.join() === "true,false" && !errors.length, got: [real.open, after.open, fake, errors] };
    });
    await attempt("on the Documents tab, Tab goes from the tab straight to Text size, where the Sidebar tab goes to a group header, and icon options keep their words as names", async () => {
      await gear(); await settingsTab(page, "sidebar"); await keyFocus(page, "#stab-sidebar"); await page.keyboard.press("Tab"); const header = (await active(page)).id;
      await settingsTab(page, "documents"); await keyFocus(page, "#stab-documents");
      const stops = []; for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); stops.push(await page.evaluate(() => { const a = document.activeElement; return a.dataset.mdtext ? "mdtext" + a.dataset.mdtext : a.dataset.pref ? a.dataset.pref + ":" + a.dataset.val : a.id || a.tagName; })); }
      const names = [];
      for (const [tab, list] of [["general", ["Light", "Dark", "System"]], ["sidebar", ["Name", "Recently updated"]], ["documents", ["Narrow", "Normal", "Full", "Match", "Light", "Dark"]]]) {
        await settingsTab(page, tab);
        for (const n of list) names.push(await page.locator("#settingsDialog").getByRole("button", { name: n, exact: true }).count());
      }
      return { ok: header === "sgroup-looks-btn" && stops.join() === "mdtext-1,mdtext1,mdWidth:narrow,mdWidth:normal" && names.join() === "1,1,1,1,1,1,1,1,1,1,1", got: [header, stops, names] };
    });
    // Changed settings, resets and Quick look (S-03 part 2), with real keys, in both forms. The attempt's cleanup closes Settings, and each check ends with the settings back at their defaults.
    const resetAllByEnter = async () => { await keyFocus(page, "#settingsReset"); await page.keyboard.press("Enter"); await page.waitForTimeout(100); };
    const prefsNow = keys => page.evaluate(ks => ks.map(k => PREFS[k]).join(), keys);
    await attempt("on a changed group, Tab goes from its header to its Reset, Enter or Space restores that group only, and focus lands on the header", async () => {
      const got = [];
      for (const [form, key] of [["dock", "Enter"], ["popover", "Space"]]) {
        if (!(await openAs(form))) return { ok: false, got: "not a " + form };
        await page.evaluate(() => { Object.assign(PREFS, { density: "comfortable", treeScale: 1.1, zebra: true }); applyPrefs(); refreshSettings(); });
        await settingsTab(page, "sidebar"); await keyFocus(page, "#sgroup-text-btn"); await page.keyboard.press("Tab");
        const onReset = await page.evaluate(() => { const a = document.activeElement; return [a.dataset.resetGroup, a.textContent, a.getAttribute("aria-label")].join("|"); });
        await page.keyboard.press(key); await page.waitForTimeout(100);
        const after = await page.evaluate(() => ({ focus: document.activeElement.id, text: [PREFS.density, PREFS.treeScale].join(), zebra: PREFS.zebra, textReset: !!document.querySelector('[data-reset-group="text"]'), linesReset: !!document.querySelector('[data-reset-group="lines"]') }));
        got.push([form, onReset, after.focus, after.text, after.zebra, after.textReset, after.linesReset]); await resetAllByEnter(); await shut();
      }
      return { ok: got.every(g => g.slice(1).join() === "text|Reset|Reset Text and spacing,sgroup-text-btn,default,1,true,false,true"), got };
    });
    await attempt("on a tab with no group headers, Tab reaches 'Reset <tab> (N)' just before Reset all, Enter restores the tab, and focus lands on the tab", async () => {
      const got = [];
      for (const form of ["dock", "popover"]) {
        if (!(await openAs(form))) return { ok: false, got: "not a " + form };
        await settingsTab(page, "documents"); const hiddenAt = await page.evaluate(() => document.getElementById("settingsResetTab").getClientRects().length);
        await keyFocus(page, '#settingsBody [data-pref="mdWidth"][data-val="full"]'); await page.keyboard.press("Enter"); await page.waitForTimeout(100);
        const text = await page.evaluate(() => document.getElementById("settingsResetTab").textContent);
        await keyFocus(page, "#settingsResetTab"); await page.keyboard.press("Tab"); const next = (await settingsAt(page)).focus;
        await keyFocus(page, "#settingsResetTab"); await page.keyboard.press("Enter"); await page.waitForTimeout(100);
        const after = await page.evaluate(() => ({ focus: document.activeElement.id, width: PREFS.mdWidth, attr: document.documentElement.getAttribute("data-md-width"), shown: document.getElementById("settingsResetTab").getClientRects().length }));
        got.push([form, hiddenAt, text, next, after.focus, after.width, after.attr, after.shown]); await shut();
      }
      return { ok: got.every(g => g.slice(1).join() === "0,Reset Documents (1),settingsReset,stab-documents,normal,normal,0"), got };
    });
    await attempt("Quick look buttons press with Enter and Space, show which look is on, keep focus, and set the five settings", async () => {
      const got = [];
      for (const form of ["dock", "popover"]) {
        if (!(await openAs(form))) return { ok: false, got: "not a " + form };
        await settingsTab(page, "sidebar");
        const state = () => page.evaluate(() => ({ focus: document.activeElement.dataset.look, pressed: [...document.querySelectorAll("#settingsBody [data-look][aria-pressed=true]")].map(b => b.dataset.look).join(), five: ["indent", "density", "folderIcons", "zebra", "folderCounts"].map(k => PREFS[k]).join(), hint: document.querySelector("#settingsBody .settings-row .settings-hint").textContent.split(".")[0] }));
        const start = await state();
        await keyFocus(page, '#settingsBody [data-look="tidy"]'); await page.keyboard.press("Enter"); await page.waitForTimeout(80); const a = await state();
        await keyFocus(page, '#settingsBody [data-look="detailed"]'); await page.keyboard.press("Space"); await page.waitForTimeout(80); const b = await state();
        await page.evaluate(() => { PREFS.density = "default"; savePref("density"); applyPrefs(); refreshSettings(); }); const c = await state();
        got.push([form, start.pressed, a.focus + ":" + a.pressed + ":" + a.five, b.focus + ":" + b.pressed + ":" + b.five, c.pressed === "" && c.hint === "Your own mix"]); await resetAllByEnter(); await shut();
      }
      return { ok: got.every(g => g.slice(1).join() === "balanced,tidy:tidy:compact,compact,false,false,false,detailed:detailed:default,comfortable,true,true,true,true"), got };
    });
    await attempt("Left and Right never step files from a Quick look button, a group's Reset or the footer's tab reset", async () => {
      await open(page, "#/p/handbook/policies/office-supplies.md", () => document.getElementById("nextBtn"));
      await gear(); const was = await routeOf(page), got = [];
      await page.evaluate(() => { Object.assign(PREFS, { density: "comfortable", mdWidth: "full" }); applyPrefs(); refreshSettings(); });
      await settingsTab(page, "sidebar");
      for (const sel of ["#settingsBody [data-look]", "#settingsBody .settings-group-reset"]) { const focused = await keyFocus(page, sel); await press("ArrowRight", "ArrowLeft", "ArrowRight"); got.push(focused && (await routeOf(page)) === was); }
      await settingsTab(page, "documents");
      for (const sel of ["#settingsResetTab", "#settingsReset"]) { const focused = await keyFocus(page, sel); await press("ArrowRight", "ArrowLeft", "ArrowRight"); got.push(focused && (await routeOf(page)) === was); }
      await resetAllByEnter();
      return { ok: got.every(Boolean), got };
    });
    await attempt("a screen reader hears a changed tab, group and row, and the group's Reset by its own name", async () => {
      await gear(); await page.evaluate(() => { Object.assign(PREFS, { density: "comfortable" }); applyPrefs(); refreshSettings(); }); await settingsTab(page, "sidebar");
      const dlg = page.locator("#settingsDialog"), n = async (role, name, exact = true) => dlg.getByRole(role, { name, exact }).count();
      const got = { tab: await n("tab", "Sidebar (changed)"), plainTab: await n("tab", "General"), group: await n("button", "Text and spacing (changed)"), reset: await n("button", "Reset Text and spacing"), row: await n("group", "Row density (changed)"), clean: await n("button", "Lines and stripes") };
      await resetAllByEnter();
      return { ok: Object.values(got).every(v => v === 1), got };
    });
    await attempt("Reset all keeps the dock side and closed groups, resets the rest, and the button reads Reset all", async () => {
      if (!(await openAs("dock"))) return { ok: false, got: "not a dock" }; await settingsTab(page, "sidebar");
      await keyFocus(page, "#settingsDockBtn"); await page.keyboard.press("Enter"); await page.waitForTimeout(100);
      await keyFocus(page, "#sgroup-icons-btn"); await page.keyboard.press("Enter");
      await page.evaluate(() => { Object.assign(PREFS, { density: "compact", zebra: true }); applyPrefs(); refreshSettings(); });
      const label = await page.evaluate(() => document.getElementById("settingsReset").textContent);
      await resetAllByEnter();
      const got = await page.evaluate(() => ({ side: document.getElementById("settingsDock").classList.contains("right"), stored: localStorage.getItem("rp.settings.side"), closed: localStorage.getItem("rp.settings.closed"), icons: document.querySelector("#sgroup-icons-btn").getAttribute("aria-expanded"), density: PREFS.density, zebra: PREFS.zebra, dots: document.querySelectorAll("#settingsDialog .settings-dot").length }));
      await keyFocus(page, "#settingsDockBtn"); await page.keyboard.press("Enter"); await page.waitForTimeout(100); // back to the left
      return { ok: label === "Reset all" && got.side && got.stored === '"right"' && got.closed === '["icons"]' && got.icons === "false" && got.density === "default" && !got.zebra && !got.dots, got: [label, got] };
    });
    // Contrast of every label, hint and option in each tab, with washes and gradients blended over what is under them.
    await attempt("in both forms and themes, Settings text has 4.5:1 contrast, switches and the map's lit parts 3:1, and the panel is not the file panel's color", async () => {
      const bad = [];
      for (const [form, w] of [["dock", 1440], ["popover", 1100]]) for (const theme of ["light", "dark"]) {
        await at(w); await page.evaluate(t => { PREFS.theme = t; applyTheme(); }, theme); await gear();
        for (const tab of ["general", "sidebar", "documents"]) {
          await settingsTab(page, tab); await page.waitForTimeout(250); // the switches fade to their color
          bad.push(...(await page.evaluate(SETTINGS_CONTRAST)).map(m => `${form} ${theme} ${tab}: ${m}`));
        }
        await shut();
      }
      await page.evaluate(() => { PREFS.theme = "system"; applyTheme(); });
      return { ok: !bad.length, got: bad };
    });
    await attempt("at XL interface text no Settings tab, title or button is clipped, in the docked panel and in a popover in a 200px file panel", async () => {
      const bad = [];
      for (const [form, w, nav] of [["dock", 1440, 300], ["popover", 1100, 300], ["popover", 1060, 200]]) {
        await at(w); await page.evaluate(n => { PREFS.uiScale = 1.25; applyPrefs(); document.documentElement.style.setProperty("--nav-width", n + "px"); }, nav); await page.waitForTimeout(100);
        if ((await gear()).form !== form) bad.push(`not a ${form}`);
        for (const tab of ["general", "sidebar", "documents"]) {
          await settingsTab(page, tab);
          bad.push(...(await page.evaluate(() => { const d = document.getElementById("settingsDialog"), b = d.getBoundingClientRect(); return [...d.querySelectorAll("button, .settings-modal-title")].filter(e => { const r = e.getBoundingClientRect(); return r.width && (e.scrollWidth > e.clientWidth + 1 || r.left < b.left || r.right > b.right + 0.5); }).map(e => e.textContent || e.id); })).map(t => `${form} ${nav} ${tab}: ${t}`));
        }
        await shut();
      }
      await page.evaluate(() => { PREFS.uiScale = 1; applyPrefs(); });
      return { ok: !bad.length, got: bad };
    });
    // The same contrast and clipping measures as above, with every group closed, which is when a header shows its summary.
    const closeAll = () => page.evaluate(() => { if (typeof CLOSABLE_GROUPS === "undefined") return 0; closedGroups.clear(); CLOSABLE_GROUPS.forEach(id => closedGroups.add(id)); refreshSettings(); return document.querySelectorAll("#settingsBody .settings-group-sum").length; });
    await attempt("with every group closed, Settings text including the summaries has 4.5:1 contrast in both forms and themes", async () => {
      const bad = [];
      for (const [form, w] of [["dock", 1440], ["popover", 1100]]) for (const theme of ["light", "dark"]) {
        await at(w); await page.evaluate(t => { PREFS.theme = t; applyTheme(); }, theme); await gear();
        for (const [tab, count] of [["general", 2], ["sidebar", 6]]) {
          await settingsTab(page, tab); const shown = await closeAll(); if (shown !== count) bad.push(`${form} ${theme} ${tab}: ${shown} summaries, not ${count}`);
          bad.push(...(await page.evaluate(SETTINGS_CONTRAST)).map(m => `${form} ${theme} ${tab}: ${m}`));
        }
        await shut(); await page.evaluate(() => { closedGroups.clear(); });
      }
      await page.evaluate(() => { PREFS.theme = "system"; applyTheme(); });
      return { ok: !bad.length, got: bad };
    });
    await attempt("at XL interface text, with every group closed and the longest values set, no header, title or summary is clipped or cut off", async () => {
      const bad = [];
      for (const [form, w, nav] of [["dock", 1440, 300], ["popover", 1100, 300], ["popover", 1060, 200]]) {
        await at(w); await page.evaluate(n => { Object.assign(PREFS, { uiScale: 1.25, treeScale: 1.25, indent: "custom", density: "comfortable", zebra: true, folderIcons: true, wrapNames: true, defaultTab: "authors", recentDays: 90, sort: "updated" }); applyPrefs(); document.documentElement.style.setProperty("--nav-width", n + "px"); }, nav); await page.waitForTimeout(100);
        if ((await gear()).form !== form) bad.push(`not a ${form}`);
        for (const [tab, count] of [["general", 2], ["sidebar", 6]]) {
          await settingsTab(page, tab); const shown = await closeAll(); if (shown !== count) bad.push(`${form} ${tab}: ${shown} summaries, not ${count}`);
          bad.push(...(await page.evaluate(() => { const d = document.getElementById("settingsDialog"), b = d.getBoundingClientRect(); return [...d.querySelectorAll(".settings-group, .settings-group-btn, .settings-group-title, .settings-group-sum")].filter(e => { const r = e.getBoundingClientRect(); return r.width && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || r.left < b.left || r.right > b.right + 0.5); }).map(e => e.className + " " + e.textContent.slice(0, 24)); })).map(t => `${form} ${tab}: ${t}`));
        }
        await shut(); await page.evaluate(() => { closedGroups.clear(); });
      }
      await page.evaluate(() => { Object.keys(PREF_SPEC).forEach(k => { PREFS[k] = PREF_SPEC[k][2]; }); applyPrefs(); });
      return { ok: !bad.length, got: bad };
    });
    // The same measures with settings changed, which is when dots, group Reset buttons and the footer's tab reset exist.
    const CHANGED = { uiScale: 1.1, density: "comfortable", zebra: true, folderIcons: true, singleKeys: false, mdWidth: "full", mdTheme: "dark", mdTextScale: 1.2 };
    await attempt("with settings changed, dots have 3:1 contrast and Reset links and the footer's tab reset 4.5:1, on the tab bar, on a card and on the Documents rows, in both forms and themes", async () => {
      const bad = [], seen = [];
      for (const [form, w] of [["dock", 1440], ["popover", 1100]]) for (const theme of ["light", "dark"]) {
        await at(w); await page.evaluate(([t, c]) => { PREFS.theme = t; applyTheme(); Object.assign(PREFS, c); applyPrefs(); applyMdReaderPrefs(); }, [theme, CHANGED]); if ((await gear()).form !== form) bad.push(`not a ${form}`);
        for (const tab of ["general", "sidebar", "documents"]) {
          await settingsTab(page, tab); await page.waitForTimeout(250);
          const counts = await page.evaluate(() => ({ dots: document.querySelectorAll("#settingsDialog .settings-dot").length, resets: document.querySelectorAll("#settingsBody .settings-group-reset").length, foot: document.getElementById("settingsResetTab").getClientRects().length }));
          if (counts.dots < 3 || (tab === "documents" ? !counts.foot : !counts.resets)) bad.push(`${form} ${theme} ${tab}: only ${JSON.stringify(counts)}`);
          seen.push(counts.dots);
          bad.push(...(await page.evaluate(SETTINGS_CONTRAST)).map(m => `${form} ${theme} ${tab}: ${m}`));
        }
        await resetAllByEnter(); await shut();
      }
      await page.evaluate(() => { PREFS.theme = "system"; applyTheme(); });
      return { ok: !bad.length, got: bad };
    });
    await attempt("at XL interface text with settings changed, no tab, group header, Reset or footer button is clipped or runs past the panel, open or closed", async () => {
      const bad = [];
      for (const [form, w, nav] of [["dock", 1440, 300], ["popover", 1100, 300], ["popover", 1060, 200]]) {
        await at(w); await page.evaluate(([n, c]) => { Object.assign(PREFS, c, { uiScale: 1.25, treeScale: 1.25, indent: "custom", wrapNames: true, defaultTab: "authors", recentDays: 90, sort: "updated", theme: "dark" }); applyPrefs(); applyTheme(); applyMdReaderPrefs(); document.documentElement.style.setProperty("--nav-width", n + "px"); }, [nav, CHANGED]); await page.waitForTimeout(100);
        if ((await gear()).form !== form) bad.push(`not a ${form}`);
        for (const tab of ["general", "sidebar", "documents"]) for (const closed of [false, true]) {
          await settingsTab(page, tab); if (closed) await closeAll();
          bad.push(...(await page.evaluate((tabName) => {
            const d = document.getElementById("settingsDialog"), b = d.getBoundingClientRect(), body = document.getElementById("settingsBody");
            // The parts under test must be there, or an empty page would pass.
            const out = d.querySelectorAll(".settings-dot").length < 3 || (tabName === "documents" ? !document.getElementById("settingsResetTab").getClientRects().length : !body.querySelector(".settings-group-reset")) ? ["no dots or Reset buttons to measure"] : [];
            out.push(...[...d.querySelectorAll(".settings-tab, .settings-group, .settings-group-head, .settings-group-btn, .settings-group-reset, .settings-modal-footer, .settings-reset-tab, .settings-reset")].filter(e => { const r = e.getBoundingClientRect(); return r.width && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || r.left < b.left - 0.5 || r.right > b.right + 0.5); }).map(e => e.className + " " + e.textContent.slice(0, 24)));
            if (body.scrollWidth > body.clientWidth + 1) out.push("the body scrolls sideways");
            return out;
          }, tab)).map(t => `${form} ${nav}px ${tab}${closed ? " closed" : ""}: ${t}`));
        }
        await resetAllByEnter(); await shut(); await page.evaluate(() => { closedGroups.clear(); });
      }
      await page.evaluate(() => { Object.keys(PREF_SPEC).forEach(k => { PREFS[k] = PREF_SPEC[k][2]; }); applyPrefs(); applyTheme(); applyMdReaderPrefs(); });
      return { ok: !bad.length, got: bad };
    });
    await attempt("at XL interface text the custom indentation field shows its whole value, and a changed dot stays on the line of its label's last word when the label wraps", async () => {
      const bad = [];
      for (const [w, nav] of [[1440, 300], [1060, 200], [360, 300]]) {
        await at(w); await page.evaluate(([n, c]) => { Object.assign(PREFS, c, { uiScale: 1.25, indent: "custom", indentCustom: 1.25, zebra: true, folderIcons: true, typeBadges: false, folderCounts: false, guideLines: false, wrapNames: true, singleKeys: false }); applyPrefs(); applyTheme(); applyMdReaderPrefs(); document.documentElement.style.setProperty("--nav-width", n + "px"); }, [nav, CHANGED]); await page.waitForTimeout(100);
        await page.evaluate(() => { document.getElementById("settingsBtn").click(); });
        for (const tab of ["general", "sidebar"]) {
          await settingsTab(page, tab);
          bad.push(...(await page.evaluate((tabName) => {
            const out = [], d = document.getElementById("settingsDialog");
            const input = d.querySelector("#customIndentInput");
            if (tabName === "sidebar") { if (!input) out.push("no custom indentation field to measure"); else if (input.scrollWidth > input.clientWidth) out.push(`the indentation field clips its value: ${input.scrollWidth} > ${input.clientWidth}`); }
            // Squeeze each label to the width of its words, so the dot cannot follow on the same line, then see where the dot lands.
            const labels = [...d.querySelectorAll(".settings-label, .settings-toggle-name")].filter(l => l.querySelector(".settings-dot") && /\S+\s+\S+/.test(l.textContent.replace(/\(changed\)/, "")));
            if (!labels.length && tabName === "sidebar") out.push("no label with a dot to measure");
            for (const l of labels) {
              const own = []; const walk = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
              for (let n; (n = walk.nextNode());) if (!n.parentElement.closest(".sr-only") && n.data.trim()) own.push(n);
              const last = own[own.length - 1], r = document.createRange();
              const saved = l.getAttribute("style"); l.style.display = "inline-block"; l.style.whiteSpace = "nowrap";
              r.setStart(own[0], 0); r.setEnd(last, last.data.length); const textWidth = r.getBoundingClientRect().width;
              l.style.whiteSpace = ""; l.style.maxWidth = Math.ceil(textWidth + 1) + "px";
              const word = last.data.match(/\S+\s*$/); r.setStart(last, last.data.length - word[0].length); r.setEnd(last, last.data.length);
              const wr = r.getBoundingClientRect(), dr = l.querySelector(".settings-dot").getBoundingClientRect(), mid = dr.top + dr.height / 2;
              if (!(mid >= wr.top - 1 && mid <= wr.bottom + 1)) out.push(`the dot after "${own.map(n => n.data).join("").trim()}" is on its own line`);
              if (saved === null) l.removeAttribute("style"); else l.setAttribute("style", saved);
            }
            return out;
          }, tab)).map(t => `${w}px ${tab}: ${t}`));
        }
        await resetAllByEnter(); await shut();
      }
      await page.evaluate(() => { Object.keys(PREF_SPEC).forEach(k => { PREFS[k] = PREF_SPEC[k][2]; }); applyPrefs(); applyTheme(); applyMdReaderPrefs(); });
      return { ok: !bad.length, got: bad };
    });
    // The file's links keep their names and lose their words when the header row runs out of room, as beside a docked panel.
    await attempt("the second header row never runs past a 600px page area, and its links keep their names", async () => {
      const got = [];
      await open(page, "#/p/projects/jump-to-conclusions-mat/jump-to-conclusions-mat.md", () => document.querySelector("#headerRow2 .seg"));
      for (const ui of [1, 1.25]) for (const w of [900, 1260, 1366, 1440]) { // 900px leaves a 600px page area with Settings closed or as the popover
        await at(w); await page.evaluate(u => { PREFS.uiScale = u; applyPrefs(); }, ui); await gear(); await page.waitForTimeout(100);
        got.push(await page.evaluate(() => { const r = document.getElementById("headerRow2"), names = [...r.querySelectorAll("a.src-link")].map(a => a.getAttribute("aria-label") || a.textContent); return { over: r.scrollWidth - r.clientWidth, names: names.join() }; })); await shut();
      }
      await page.evaluate(() => { PREFS.uiScale = 1; applyPrefs(); });
      return { ok: got.every(g => g.over <= 0 && g.names === "GitHub,Raw,History"), got };
    });
    await attempt("the outline hides at a 740px page area and shows at 741px, with Settings docked and without it", async () => {
      await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".toc")); const got = [];
      for (const [w, docked] of [[1040, false], [1041, false], [1400, true], [1401, true]]) {
        await at(w); const s = docked ? await gear() : await settingsAt(page);
        got.push([s.form, s.page.w, ...(await page.evaluate(() => [getComputedStyle(document.querySelector(".toc")).display !== "none", Math.round(document.querySelector(".doc-wrap .md-body").getBoundingClientRect().width)]))]); await shut();
      }
      return { ok: got.map(g => g.slice(0, 3).join()).join(" ") === ",740,false ,741,true dock,740,false dock,741,true" && got.every(g => g[3] >= 330), got };
    });
    // How wide the document column is beside a docked panel. Logged, not checked.
    const widths = [];
    await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".toc"));
    for (const w of [1260, 1366, 1400, 1401, 1440, 1536, 1680, 1920]) { await at(w); const s = await gear(); widths.push(`${w}px window: page area ${s.page.w}px, ` + await page.evaluate(() => `outline ${getComputedStyle(document.querySelector(".toc")).display === "none" ? "hidden" : "shown"}, column ${Math.round(document.querySelector(".doc-wrap .md-body").getBoundingClientRect().width)}px`)); await shut(); }
    console.log("beside a docked Settings panel: " + widths.join("; "));
    page.setDefaultTimeout(30000);
    await settingsTab(page, "general"); await at(1280);
  }

  // The file tree: one Tab stop, the arrow keys, Enter and Space, and focus kept across rebuilds.
  {
    const tree = () => page.evaluate(() => {
      const pathOf = r => r ? (r.dataset.file !== undefined ? r.dataset.file : r.dataset.folder) : null;
      const rows = [...document.querySelectorAll("#navView .tree-folder, #navView .tree-file")], el = document.activeElement;
      return {
        focus: pathOf(el && el.closest("#navView .tree-folder, #navView .tree-file")), id: el.id, rows: rows.length,
        zero: rows.filter(r => r.tabIndex === 0).map(pathOf), shown: rows.filter(r => r.offsetParent).map(pathOf),
        kind: state.route && state.route.kind, path: state.route && state.route.path,
        open: [...state.open].sort(), stored: JSON.parse(localStorage.getItem(KEYS.open) || "[]").sort()
      };
    });
    const press = async (key, n = 1) => { for (let i = 0; i < n; i++) await page.keyboard.press(key); await page.waitForTimeout(120); return tree(); };
    const focusRow = (p, kind = "file") => keyFocus(page, `#navView [data-${kind}="${p}"]`);
    const showOnly = dir => page.evaluate(d => { state.open.clear(); d.split("/").forEach((_, i, a) => state.open.add(a.slice(0, i + 1).join("/"))); saveOpen(); renderSidebar(); }, dir);
    const t = await page.evaluate(() => {
      const by = {}; FILES.forEach(f => { if (f.dir.includes("/")) (by[f.dir] = by[f.dir] || []).push(f); });
      const dir = Object.keys(by).sort().find(d => by[d].length >= 3), sib = siblings(by[dir][0]);
      const other = sib.find(f => f !== sib[1] && !sib[1].path.toLowerCase().includes(f.name.toLowerCase()));
      return { dir, top: dir.split("/")[0], parent: dir.slice(0, dir.lastIndexOf("/")), first: sib[0].path, mid: sib[1].path, other: other.path, otherName: other.name };
    });

    // One Tab stop: the open file's row, else the last focused row, else the first row.
    await open(page, "#/p/" + t.mid, () => document.getElementById("nextBtn"));
    await page.evaluate(() => document.getElementById("expandAll").click());
    let s = await tree();
    check("the open file's row is the one Tab stop in the tree", s.rows >= 20 && s.zero.length === 1 && s.zero[0] === t.mid, `${s.rows} rows, ${s.zero.length} stops`);
    await keyFocus(page, "#collapseAll");
    const into = await press("Tab"), past = await press("Tab");
    check("Tab passes the tree in one stop", into.focus === t.mid && past.focus === null, `${into.focus}, then ${past.focus}`);
    await open(page, "#/", () => state.route && state.route.kind === "home");
    await keyFocus(page, "#navView .tree-folder");
    const last = (await press("ArrowDown", 2)).focus;
    await keyFocus(page, "#settingsBtn");
    await page.evaluate(() => renderSidebar());
    s = await tree();
    check("with no open file, the last focused row is the Tab stop", !!last && s.zero.length === 1 && s.zero[0] === last, `${last}: ${s.zero.slice(0, 3).join()}`);
    const fresh = await ctx.newPage();
    await fresh.goto(base + "#/");
    await fresh.waitForFunction(() => typeof state !== "undefined" && state.route && document.querySelector("#navView .tree-folder, #navView .tree-file"), null, { timeout: 15000 });
    check("on a first visit to home, the first row is the Tab stop", await fresh.evaluate(() => { const rows = [...document.querySelectorAll("#navView .tree-folder, #navView .tree-file")]; return rows[0].tabIndex === 0 && rows.filter(r => r.tabIndex === 0).length === 1; }));
    await fresh.close();

    // Right opens a closed folder, then moves to its first child; Down and Up skip closed folders; Home and End.
    await open(page, "#/p/" + t.mid, () => document.getElementById("nextBtn"));
    await page.evaluate(() => document.getElementById("collapseAll").click());
    await focusRow(t.top, "folder");
    s = await press("ArrowRight");
    check("Right opens a closed folder and keeps focus", s.focus === t.top && s.open.includes(t.top) && s.zero.join() === t.top, JSON.stringify([s.focus, s.zero.length]));
    const shownOpen = s.shown;
    s = await press("ArrowRight");
    check("Right on an open folder moves to its first child", s.focus === shownOpen[shownOpen.indexOf(t.top) + 1], s.focus);
    const at = s.shown.indexOf(s.focus);
    const down = await press("ArrowDown", 3), up = await press("ArrowUp", 2);
    check("Down and Up move through the shown rows", down.focus === s.shown[at + 3] && up.focus === s.shown[at + 1], `${down.focus}, ${up.focus}`);
    const end = await press("End"), endDown = await press("ArrowDown"), home = await press("Home"), homeUp = await press("ArrowUp");
    check("End and Home reach the last and first rows, without wrapping", end.focus === s.shown[s.shown.length - 1] && endDown.focus === end.focus && home.focus === s.shown[0] && homeUp.focus === home.focus, [end.focus, endDown.focus, home.focus, homeUp.focus].join());

    // Right on a file does nothing; Left goes up, closing open folders on the way; Left on a closed top-level folder does nothing.
    await showOnly(t.dir);
    await focusRow(t.mid);
    s = await press("ArrowRight");
    check("Right on a file does nothing and does not step files", s.focus === t.mid && s.path === t.mid, `${s.focus}, route ${s.path}`);
    const toParent = await press("ArrowLeft"), closes = await press("ArrowLeft"), upAgain = await press("ArrowLeft");
    check("Left on a file moves to its folder, and Left on an open folder closes it", toParent.focus === t.dir && closes.focus === t.dir && !closes.open.includes(t.dir), `${toParent.focus}, ${closes.focus}`);
    check("Left on a closed folder moves to its parent", upAgain.focus === t.parent, upAgain.focus);
    await focusRow(t.top, "folder");
    await press("ArrowLeft"); // closes it
    s = await press("ArrowLeft");
    check("Left on a closed top-level folder does nothing and does not step files", s.focus === t.top && !s.open.includes(t.top) && s.path === t.mid, `${s.focus}, route ${s.path}`);

    // A key toggle changes state.open and its stored copy exactly as a chevron click does, and keeps focus on the row.
    const clicked = [];
    for (let i = 0; i < 2; i++) { await page.click(`#navView [data-folder="${t.top}"] .chev`); await page.waitForTimeout(120); const c = await tree(); clicked.push(c.open.join() + "|" + c.stored.join()); }
    const keyed = [];
    await focusRow(t.top, "folder");
    for (let i = 0; i < 2; i++) { const k = await press("Space"); keyed.push(k.open.join() + "|" + k.stored.join()); if (k.focus !== t.top || k.zero.join() !== t.top) keyed.push("focus " + k.focus); }
    check("Space toggles a folder like a click and keeps focus on it", JSON.stringify(keyed) === JSON.stringify(clicked), keyed.filter(k => k.startsWith("focus")).join() || "state differs");
    s = await press("ArrowRight"); const rOpen = s.open.includes(t.top) && s.stored.includes(t.top) && s.focus === t.top;
    s = await press("ArrowLeft"); const lClosed = !s.open.includes(t.top) && !s.stored.includes(t.top) && s.focus === t.top;
    check("Right and Left update the open folders and their stored copy, and keep focus", rOpen && lClosed);

    // Enter opens and moves focus to the content; Space opens a file and keeps focus on its row.
    await showOnly(t.dir);
    await focusRow(t.other);
    s = await press("Enter"); await page.waitForTimeout(200); s = await tree();
    check("Enter on a file opens it and moves focus to the content", s.path === t.other && s.id === "mainBody", `${s.path}, ${s.id}`);
    await focusRow(t.dir, "folder");
    await press("Enter"); await page.waitForTimeout(200); s = await tree();
    check("Enter on a folder opens its folder page and moves focus to the content", s.kind === "f" && s.path === t.dir && s.id === "mainBody", `${s.kind}:${s.path}, ${s.id}`);
    await focusRow(t.mid);
    await press("Space"); await page.waitForTimeout(200); s = await tree();
    check("Space on a file opens it and keeps focus on its row", s.path === t.mid && s.focus === t.mid && s.zero.join() === t.mid, `${s.path}, ${s.focus}`);

    // A Sort or filter change keeps focus on the same path, or on the nearest shown folder above it.
    await page.evaluate(() => { PREFS.sort = "updated"; applyPrefs(); });
    const sorted = await tree();
    await page.evaluate(() => { PREFS.sort = "name"; applyPrefs(); });
    check("a Sort change keeps focus on the same row", sorted.focus === t.mid && (await tree()).focus === t.mid, sorted.focus);
    await page.evaluate(q => { state.filter = q; renderSidebar(); }, t.otherName.toLowerCase());
    const filtered = await tree();
    await page.evaluate(() => { state.filter = ""; renderSidebar(); });
    check("a filter that hides the row moves focus to its folder", filtered.focus === t.dir, filtered.focus);

    // A real mouse click opens a file, makes it the roving row and leaves focus out of the tree, so Right still steps files.
    await showOnly(t.dir);
    await page.click(`#navView [data-file="${t.first}"] .tree-name`); await page.waitForTimeout(250);
    const byMouse = await tree();
    await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
    s = await tree();
    check("a mouse click makes the row the Tab stop, and Right still steps files", byMouse.path === t.first && byMouse.focus === null && byMouse.zero.join() === t.first && s.path === t.mid, `${byMouse.focus}, ${byMouse.zero.length} stops, then ${s.path}`);
    await page.evaluate(() => { document.getElementById("expandAll").click(); });

    // A chevron click on the row that already has keyboard focus is still a pointer action: focus leaves the tree.
    await open(page, "#/p/" + t.mid, () => document.getElementById("nextBtn"));
    await showOnly(t.dir);
    await focusRow(t.top, "folder");
    await page.click(`#navView [data-folder="${t.top}"] .chev`); await page.waitForTimeout(150);
    const afterChev = await tree();
    await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
    s = await tree();
    check("a chevron click on the focused row leaves the tree, so Right still steps files", afterChev.focus === null && s.path !== t.mid, `${afterChev.focus}, route ${s.path}`);
    await page.evaluate(() => { document.getElementById("expandAll").click(); });

    // Keys with a modifier pass through: Shift+Down does not move tree focus, and Shift+Right does not move between tabs.
    await open(page, "#/p/" + t.mid, () => document.getElementById("nextBtn"));
    await focusRow(t.mid);
    s = await press("Shift+ArrowDown");
    const tabWas = await page.evaluate(() => state.view);
    await keyFocus(page, '.nav-tab[data-view="folders"]');
    await page.keyboard.press("Shift+ArrowRight"); await page.waitForTimeout(100);
    const tabNow = await page.evaluate(() => ({ view: state.view, focus: document.activeElement.dataset.view }));
    check("Shift with an arrow key passes through the tree and the tabs", s.focus === t.mid && tabNow.view === tabWas && tabNow.focus === "folders", `${s.focus}, ${tabNow.view}/${tabNow.focus}`);
    await page.evaluate(() => document.querySelector('.nav-tab[data-view="folders"]').click());

    // Rebuilds add no listeners: after five rebuilds, one Down still moves one row.
    await focusRow(t.mid);
    await page.evaluate(() => { for (let i = 0; i < 5; i++) renderSidebar(); });
    const before5 = await tree(), after5 = await press("ArrowDown");
    check("one Down moves one row after five rebuilds", after5.focus === before5.shown[before5.shown.indexOf(t.mid) + 1], after5.focus);

    // With Reveal on, a route change while a row has focus keeps that row in view, not the newly opened file.
    await page.evaluate(() => { document.getElementById("expandAll").click(); });
    const far = await page.evaluate(() => [...document.querySelectorAll("#navView .tree-file")].pop().dataset.file);
    await keyFocus(page, "#navView .tree-folder");
    await page.evaluate(h => { location.hash = h; }, "#/p/" + far); await page.waitForTimeout(400);
    const inView = await page.evaluate(() => { const v = document.getElementById("navView").getBoundingClientRect(), a = document.activeElement, r = a.getBoundingClientRect(); return !!a.closest("#navView .tree-folder") && r.top >= v.top - 1 && r.bottom <= v.bottom + 1; });
    check("a route change keeps the focused tree row in view", inView);

    // The accessibility tree puts a folder's rows under the folder. Only Chromium exposes that tree to Playwright.
    if (engine === "chromium") {
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      await cdp.detach();
      const byId = new Map(nodes.map(n => [n.nodeId, n]));
      const leaf = nodes.find(n => n.role && n.role.value === "treeitem" && n.name && n.name.value === t.mid.split("/").pop());
      const chain = []; for (let n = leaf && byId.get(leaf.parentId); n && chain.length < 6; n = byId.get(n.parentId)) chain.push((n.role && n.role.value) + ":" + (n.name ? n.name.value : ""));
      check("screen readers find a file's row under its folder rows", chain[0] === "group:" && chain[1] === "treeitem:" + t.dir.split("/").pop(), chain.join(" < "));
    } else res.skip.push(`tree rows under folders: ${engine} exposes no accessibility tree to Playwright`);
    await page.evaluate(() => { document.getElementById("expandAll").click(); });
  }

  // The sidebar tabs, list links, CSV sort buttons and outline links.
  {
    const here = () => page.evaluate(() => { const a = document.activeElement; return { view: state.view, path: state.route && state.route.path, focusView: a.dataset.view || null, file: a.dataset.file || null, id: a.id, hash: location.hash }; });
    await open(page, "#/p/" + sample.first, () => document.getElementById("nextBtn"));

    // Tabs: Left and Right wrap, Home and End reach the ends, each move selects, and Tab leaves the list in one stop.
    await keyFocus(page, '.nav-tab[data-view="folders"]');
    const seq = [];
    for (const k of ["ArrowRight", "ArrowRight", "End", "ArrowRight", "ArrowLeft", "Home"]) { await page.keyboard.press(k); await page.waitForTimeout(100); const h = await here(); seq.push(`${h.focusView}/${h.view}/${h.path === sample.first}`); }
    const want = ["added", "updated", "history", "folders", "history", "folders"].map(v => `${v}/${v}/true`);
    check("arrow keys, Home and End move between the sidebar tabs and select them", JSON.stringify(seq) === JSON.stringify(want), seq.join(" "));
    await page.keyboard.press("Tab");
    check("Tab leaves the tab list in one stop", (await here()).id === "filterInput", (await here()).id);

    // List links: Space does not follow one, Enter does and moves focus to the content, and Ctrl-click and middle-click open a new tab.
    await page.evaluate(() => document.querySelector('.nav-tab[data-view="history"]').click());
    const others = await page.evaluate(() => [...document.querySelectorAll("#navView .recent-item")].map(r => r.dataset.file).filter(p => p !== state.route.path).slice(0, 2));
    if (others.length === 2) {
      const sel = p => `#navView .recent-item[data-file="${p}"]`;
      await keyFocus(page, sel(others[0]));
      await page.keyboard.press("Space"); await page.waitForTimeout(250);
      let h = await here();
      check("Space does not follow a list link", h.path === sample.first && h.file === others[0], `${h.path}, focus ${h.file}`);
      // Playwright's WebKit opens no tab for a middle-click, so that half skips there by name.
      if (engine === "webkit") res.skip.push("middle-click on a list link: Playwright's WebKit opens no tab for it");
      for (const how of engine === "webkit" ? [{ modifiers: ["ControlOrMeta"] }] : [{ modifiers: ["ControlOrMeta"] }, { button: "middle" }]) {
        const popupWait = ctx.waitForEvent("page", { timeout: 4000 }).catch(() => null);
        await page.click(sel(others[1]), how);
        const popup = await popupWait;
        const opened = popup ? await popup.waitForFunction(() => typeof state !== "undefined" && state.route && state.route.kind === "p" && document.title, null, { timeout: 10000 }).then(() => popup.evaluate(() => state.route.path)).catch(() => "did not render") : "no new tab";
        h = await here();
        if (popup) await popup.close();
        check(`${how.button ? "middle-click" : "Ctrl-click"} on a list link opens it in a new tab and leaves this page alone`, opened === others[1] && h.path === sample.first, `${opened}, route ${h.path}`);
      }
      await keyFocus(page, sel(others[0]));
      await page.keyboard.press("Enter"); await page.waitForTimeout(300);
      h = await here();
      check("Enter on a list link opens it and moves focus to the content", h.path === others[0] && h.id === "mainBody", `${h.path}, ${h.id}`);
    } else res.skip.push("list links: History holds fewer than two other files");
    // A link in the content, on the home page, does the same, though the content is redrawn after the route changes.
    await open(page, "#/", () => document.querySelector(".home-file"));
    const homeLink = await page.evaluate(() => document.querySelector(".home-file").dataset.file);
    await keyFocus(page, ".home-file");
    await page.keyboard.press("Enter"); await page.waitForTimeout(300);
    const fromHome = await here();
    check("Enter on a home page link opens it and moves focus to the content", fromHome.path === homeLink && fromHome.id === "mainBody", `${fromHome.path}, ${fromHome.id}`);
    await page.evaluate(() => document.querySelector('.nav-tab[data-view="folders"]').click());

    // CSV: Enter on a column's button sorts, aria-sort follows, and focus stays on that column after the redraw.
    if (sample.csv) {
      await open(page, "#/p/" + sample.csv, () => document.querySelector("#csvTable thead"));
      const sorted = [], orders = [];
      await keyFocus(page, '#csvTable .csv-sort[data-col="0"]');
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press("Enter"); await page.waitForTimeout(100);
        sorted.push(await page.evaluate(() => { const a = document.activeElement, th = a.closest("th"); return `${a.dataset.col}:${th && th.getAttribute("aria-sort")}:${document.querySelectorAll("#csvTable th[aria-sort]").length}`; }));
        orders.push(await page.evaluate(() => [...document.querySelectorAll("#csvTable tbody tr")].map(r => r.children[1].getAttribute("title"))));
      }
      const cmp = (a, b) => (a !== "" && b !== "" && !isNaN(+a) && !isNaN(+b)) ? +a - +b : String(a).localeCompare(String(b));
      const inOrder = (list, dir) => list.length > 1 && list.every((v, i) => !i || dir * cmp(list[i - 1], v) <= 0) && cmp(list[0], list[list.length - 1]) !== 0;
      const rowsOk = orders.length === 2 && inOrder(orders[0], 1) && inOrder(orders[1], -1);
      check("Enter sorts a CSV column, the rows follow, aria-sort follows, and focus stays on the column", sorted.join() === "0:ascending:1,0:descending:1" && rowsOk, `${sorted.join()} rows ${rowsOk}`);
    } else res.skip.push("CSV sort: no CSV in the sample");

    // CSV chart: the switch works from the keyboard, and Left and Right in its controls leave the file alone.
    if (sample.csv) {
      await open(page, "#/p/" + sample.csv, () => document.querySelector("#csvTable thead"));
      const state0 = () => page.evaluate(() => ({ path: state.route.path, id: document.activeElement.dataset.view || document.activeElement.tagName, chart: !!document.getElementById("csvChart") && !document.getElementById("csvChart").hidden, pressed: document.querySelector('#csvSwitch [data-view="chart"]')?.getAttribute("aria-pressed"), table: !!document.getElementById("csvTableBox") && !document.getElementById("csvTableBox").hidden }));
      const focused = await keyFocus(page, '#csvSwitch [data-view="chart"]');
      await page.keyboard.press("Enter"); await page.waitForTimeout(200);
      const on = await state0();
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
      const afterKey = await state0();
      const sel = await keyFocus(page, "#csvChart select");
      await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
      const afterSel = await state0();
      const back = await keyFocus(page, '#csvSwitch [data-view="table"]');
      await page.keyboard.press("Space"); await page.waitForTimeout(150);
      const off = await state0();
      check("Enter on the Chart button shows the chart, and Space on Table brings the table back", !!focused && on.chart && on.pressed === "true" && !on.table && on.id === "chart" && !!back && !off.chart && off.table && off.pressed === "false", JSON.stringify([on, off]));
      check("Left and Right on the chart switch and its pickers do not step files", !!sel && afterKey.path === on.path && afterSel.path === on.path, `${on.path} -> ${afterKey.path} -> ${afterSel.path}`);
    } else res.skip.push("CSV chart keys: no CSV in the sample");

    // CSV chart points: the plot is one Tab stop, the arrow keys, Home and End walk its bars with a spoken value, and the ring and the sort button work
    const market = "projects/jump-to-conclusions-mat/market-sizing.csv";
    if (await page.evaluate(m => !!BY_PATH[m], market)) {
      await open(page, "#/p/" + market, () => document.querySelector("#csvTable thead"));
      await page.evaluate(() => document.querySelector('#csvSwitch [data-view="chart"]').click()); await page.waitForTimeout(300);
      const where = () => page.evaluate(() => { const a = document.activeElement, r = document.querySelector("#csvChart .cc-focus"), tp = document.querySelector("#csvChart .cc-tip"); return { plot: !!a.closest && !!a.closest(".csv-plot"), onPlot: a.classList.contains("csv-plot"), tag: a.tagName, path: state.route.path, say: document.getElementById("srStatus").textContent, ring: r && r.getAttribute("visibility") === "visible" ? Math.round(+r.getAttribute("x")) : null, tip: tp && tp.getAttribute("visibility") }; });
      const sortSel = "#csvChart .csv-controls button";
      await keyFocus(page, sortSel);
      await page.keyboard.press("Tab"); await page.waitForTimeout(250);
      const onPlot = await where();
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250); const r1 = await where();
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250); const r2 = await where();
      await page.keyboard.press("End"); await page.waitForTimeout(250); const rEnd = await where();
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250); const rPast = await where();
      await page.keyboard.press("Home"); await page.waitForTimeout(250); const rHome = await where();
      await page.keyboard.press("Shift+ArrowRight"); await page.waitForTimeout(250); const rShift = await where();
      const plotLabels = await page.evaluate(() => [...document.querySelectorAll("#csvChart table.sr-only tbody tr")].map(r => r.children[0].textContent + ": " + r.children[1].textContent));
      check("Tab reaches the plot after the controls, and its ring and tooltip show", onPlot.onPlot && onPlot.ring !== null && onPlot.tip === "visible" && /^.+: .+, 1 of \d+$/.test(onPlot.say), JSON.stringify(onPlot));
      check("Right, Left-from-the-end, End and Home walk the bars and announce each label and value", r1.say === plotLabels[1] + ", 2 of " + plotLabels.length && r2.say === plotLabels[2] + ", 3 of " + plotLabels.length && rEnd.say === plotLabels[plotLabels.length - 1] + ", " + plotLabels.length + " of " + plotLabels.length && rPast.say === rEnd.say && rHome.say === plotLabels[0] + ", 1 of " + plotLabels.length && r1.ring > onPlot.ring && r2.ring > r1.ring && rEnd.ring > r2.ring && rPast.ring === rEnd.ring && rHome.ring === onPlot.ring, JSON.stringify({ plotLabels, r1: r1.say, r2: r2.say, rEnd: rEnd.say, rHome: rHome.say, rings: [onPlot.ring, r1.ring, r2.ring, rEnd.ring, rPast.ring, rHome.ring] }));
      check("Left and Right on the plot, with or without Shift, never step files", [onPlot, r1, r2, rEnd, rPast, rHome, rShift].every(w => w.path === market && w.onPlot), JSON.stringify([r1.path, rShift.path, rShift.onPlot]));
      await page.keyboard.press("Tab"); await page.waitForTimeout(150);
      const after = await where();
      check("the plot is one Tab stop: the next Tab leaves it and hides its ring", !after.plot && (await page.evaluate(() => document.querySelector("#csvChart .cc-focus")?.getAttribute("visibility"))) === "hidden", JSON.stringify(after));
      // A redraw, here from a narrower window, must not take focus from the plot
      await keyFocus(page, "#csvChart .csv-plot"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(150);
      await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(500);
      const resized = await where(); await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(300);
      check("a redraw while the plot has focus keeps focus, the ring and the place", resized.onPlot && resized.ring !== null, JSON.stringify(resized));
      // The sort button from the keyboard
      await keyFocus(page, sortSel);
      const vals = () => page.evaluate(() => [...document.querySelectorAll("#csvChart table.sr-only tbody tr td:nth-child(2)")].map(t => +t.textContent.replace(/,/g, "")));
      const orig = await vals(); await page.keyboard.press("Space"); await page.waitForTimeout(200);
      const sorted = await vals(), st = await page.evaluate(() => ({ pressed: document.querySelector("#csvChart .csv-controls button")?.getAttribute("aria-pressed"), focus: document.activeElement.textContent }));
      await page.keyboard.press("Enter"); await page.waitForTimeout(200); const restored = await vals();
      check("Space on Sort by value orders the bars largest first, Enter restores file order, and focus stays on the button", sorted.length > 1 && sorted.every((v, i) => i === 0 || sorted[i - 1] >= v) && st.pressed === "true" && st.focus === "Sort by value" && JSON.stringify(restored) === JSON.stringify(orig), JSON.stringify({ orig, sorted, st, restored }));
    } else res.skip.push("CSV chart points: no market sizing file in the sample");

    // Screen-reader audit: the CSV count and the search count are live regions that persist, and a link in a page's content moves focus to it.
    if (sample.csv) {
      await open(page, "#/p/" + sample.csv, () => document.querySelector("#csvTable thead"));
      const csvNow = () => page.evaluate(() => { const c = document.getElementById("csvCount"); return { role: c.getAttribute("role"), text: c.textContent, kept: !!c.__keep }; });
      await page.evaluate(() => { document.getElementById("csvCount").__keep = true; });
      const c0 = await csvNow();
      await keyFocus(page, "#csvFilter"); await page.keyboard.type("zzzqqq"); await page.waitForTimeout(250);
      const c1 = await csvNow();
      check("the CSV row count is a polite status region that keeps its element and changes its text", c0.role === "status" && c1.kept && c1.text !== c0.text && /^0 of /.test(c1.text), JSON.stringify([c0, c1]));
    } else res.skip.push("CSV count: no CSV in the sample");
    await open(page, "#/search?q=hand", () => document.getElementById("searchPageInput"));
    await page.waitForTimeout(900);
    const sc = () => page.evaluate(() => { const r = document.getElementById("srCount"); return r ? { role: r.getAttribute("role"), text: r.textContent, kept: !!r.__keep, inMain: !!r.closest("#mainBody") } : null; });
    await page.evaluate(() => { const r = document.getElementById("srCount"); if (r) r.__keep = true; });
    const s0 = await sc();
    await page.keyboard.type("x"); await page.waitForTimeout(1100);
    const s1 = await sc();
    check("the search count is spoken from one status region outside the page that is redrawn, and its text follows the query", !!s0 && !!s1 && s0.role === "status" && !s1.inMain && s1.kept && /hand/.test(s0.text) && /handx/.test(s1.text) && s0.text !== s1.text, JSON.stringify([s0, s1]));
    // Opening a result soon after the count changed must not let the old count be spoken after "Opened ...".
    await open(page, "#/search?q=hand", () => document.querySelector("#searchResults a.result"));
    await page.waitForTimeout(900);
    await page.evaluate(() => renderRoute(true)); await page.waitForTimeout(100);
    await keyFocus(page, "#searchResults a.result");
    await page.keyboard.press("Enter"); await page.waitForTimeout(1000);
    const stale = await page.evaluate(() => ({ count: (document.getElementById("srCount") || { textContent: "missing" }).textContent, hash: location.hash }));
    check("leaving the search page soon after a count update leaves the count region empty", stale.count === "" && !/search/.test(stale.hash), JSON.stringify(stale));
    await open(page, "#/f/handbook", () => document.querySelector("#mainBody .md-body a[href^='#/p/']"));
    const contentHref = await page.evaluate(() => document.querySelector("#mainBody .md-body a[href^='#/p/']").getAttribute("href"));
    await keyFocus(page, "#mainBody .md-body a[href^='#/p/']");
    await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    const afterContent = await page.evaluate(() => ({ id: document.activeElement.id, hash: location.hash }));
    check("Enter on a link inside a page's content moves focus to the content", afterContent.id === "mainBody" && afterContent.hash === contentHref, JSON.stringify(afterContent));

    // A diagram's Source toggle: a real summary that Enter opens and closes, a Tab stop with a visible ring,
    // and Left and Right on it leave the file alone.
    const diagramDoc = "handbook/org-chart.md";
    if (await page.evaluate(p => !!BY_PATH[p], diagramDoc)) {
      // A viewer that draws no diagram fails the four checks below by name, rather than stopping the run.
      await open(page, "#/p/" + diagramDoc, () => document.querySelector('.mermaid-block[data-status="drawn"]')).catch(() => {});
      const src = () => page.evaluate(() => ({ path: state.route.path, open: !!document.querySelector(".mermaid-src")?.open, tag: document.activeElement.tagName, inBlock: !!document.activeElement.closest(".mermaid-block") }));
      const focused = await keyFocus(page, ".mermaid-src > summary");
      const closed = await src();
      await page.keyboard.press("Enter"); await page.waitForTimeout(150);
      const opened = await src();
      await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(250);
      const stayed = await src();
      await page.keyboard.press("Enter"); await page.waitForTimeout(150);
      const shut = await src();
      check("Enter on a diagram's Source toggle opens and closes the source", !!focused && closed.tag === "SUMMARY" && !closed.open && opened.open && !shut.open, JSON.stringify([closed, opened, shut]));
      check("Left and Right on a diagram's Source toggle do not step files", stayed.path === diagramDoc && stayed.tag === "SUMMARY", `${diagramDoc} -> ${stayed.path}`);
      await keyFocus(page, ".mermaid-src > summary");
      const ringSeen = await page.evaluate(RING, ".mermaid-src > summary");
      check("a diagram's Source toggle shows a visible focus ring", ringSeen.ok, JSON.stringify(ringSeen));
      // The drawn diagram is not a Tab stop: once links are taken out, Tab from the toggle goes past it.
      const stops = await page.evaluate(() => document.querySelector(".mermaid-svg img") ? [...document.querySelectorAll(".mermaid-svg *")].filter(e => e.tabIndex >= 0 || e.matches("a[href], [tabindex]")).length : "no drawn diagram");
      check("a drawn diagram adds no Tab stops", stops === 0, `${stops} stops`);
      // A diagram wider than the column scrolls in its own box: a named Tab stop, with a ring, that Right and Left scroll.
      const wideReady = await page.evaluate(async () => {
        const box = document.createElement("div"); box.id = "rpWideFixture"; document.querySelector("article.md-body").prepend(box);
        const src = "flowchart LR\n" + Array.from({ length: 24 }, (_, i) => `  n${i}[Step number ${i}] --> n${i + 1}[Step number ${i + 1}]`).join("\n");
        const r = await renderMd("```mermaid\n" + src + "\n```\n", ""); box.append(...r.node.childNodes);
        await drawDiagrams(box);
        const s = box.querySelector(".mermaid-svg"); return !!s && s.tabIndex === 0;
      });
      const wideFocus = wideReady && await keyFocus(page, "#rpWideFixture .mermaid-svg");
      const scroll = () => page.evaluate(() => ({ left: document.querySelector("#rpWideFixture .mermaid-svg").scrollLeft, path: state.route.path, name: document.activeElement.getAttribute("aria-label") || "" }));
      const s0 = wideFocus ? await scroll() : null;
      if (wideFocus) { await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(300); }
      const s1 = wideFocus ? await scroll() : null;
      if (wideFocus) { await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(300); }
      const s2 = wideFocus ? await scroll() : null;
      const wideRing = wideFocus ? await page.evaluate(RING, "#rpWideFixture .mermaid-svg") : { ok: false };
      check("a wide diagram is a named Tab stop that Right and Left scroll, without stepping files", !!wideFocus && /^Diagram: /.test(s0.name) && s1.left > s0.left && s2.left < s1.left && s1.path === diagramDoc && s2.path === diagramDoc, JSON.stringify([wideReady, s0, s1, s2]));
      check("a wide diagram's scroll box shows a visible focus ring", wideRing.ok, JSON.stringify(wideRing));
      await page.evaluate(() => { const b = document.getElementById("rpWideFixture"); if (b) b.remove(); });
    } else res.skip.push("diagram keys: no org chart in the sample");

    // Outline links and in-document anchors move focus to the heading and leave the route alone.
    await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".md-body h2, .md-body h3"));
    await page.waitForTimeout(300);
    const toc = await page.evaluate(() => { const a = document.querySelectorAll(".toc a")[1]; return a ? { id: a.dataset.anchor, href: a.getAttribute("href") } : null; });
    if (toc) {
      check("outline links carry the section's route", toc.href === "#/p/handbook/policies/tps-reports.md#" + toc.id, toc.href);
      const before = await here();
      await keyFocus(page, `.toc a[data-anchor="${toc.id}"]`);
      await page.keyboard.press("Enter"); await page.waitForTimeout(200);
      const h = await here();
      check("an outline link moves focus to its heading and leaves the route alone", h.id === toc.id && h.hash === before.hash, `${h.id}, ${h.hash}`);
    } else res.skip.push("outline: tps-reports.md has fewer than two sections");
    const jump = await page.evaluate(async () => {
      const head = [...document.querySelectorAll(".md-body h2, .md-body h3")].pop(); if (!head) return null;
      const r = await renderMd(`[Jump](#${head.id.slice(2)})`, ""); const a = r.node.querySelector("a"); a.id = "kbJump";
      document.querySelector(".md-body").prepend(a); return head.id;
    });
    if (jump) {
      const before = await here();
      await keyFocus(page, "#kbJump");
      await page.keyboard.press("Enter"); await page.waitForTimeout(200);
      const h = await here();
      check("an in-document anchor moves focus to its heading and leaves the route alone", h.id === jump && h.hash === before.hash, `${h.id}, ${h.hash}`);
      // The same file's own name with a section, such as tps-reports.md#setup, becomes a route link; following it focuses the heading.
      await page.evaluate(async id => { const r = await renderMd(`[Again](tps-reports.md#${id.slice(2)})`, "handbook/policies"); const a = r.node.querySelector("a"); a.id = "kbSame"; document.querySelector(".md-body").prepend(a); }, jump);
      await keyFocus(page, "#kbSame");
      await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      const same = await here();
      check("a same-file link with a section moves focus to its heading", same.id === jump && same.path === "handbook/policies/tps-reports.md", `${same.id}, ${same.path}`);
    }
  }

  // The palette, Left and Right scoping, the t key and the Single-key shortcuts switch.
  {
    const st = () => page.evaluate(() => { const a = document.activeElement, row = a.closest && a.closest("#navView .tree-folder, #navView .tree-file"); return { id: a.id, tag: a.tagName, path: state.route && state.route.path, pal: document.getElementById("paletteBackdrop").classList.contains("show"), inPal: !!a.closest("#paletteBackdrop"), row: row ? (row.dataset.file || row.dataset.folder) : null, view: state.view, floating: document.getElementById("navPanel").classList.contains("floating") }; });
    const mid = await page.evaluate(() => { const by = {}; FILES.forEach(f => (by[f.dir] = by[f.dir] || []).push(f)); const d = Object.keys(by).filter(k => k).sort().find(k => by[k].length >= 3); return siblings(by[d][0])[1].path; });

    // Palette: Tab stays inside, Esc and a backdrop click return focus to the opener, and a result moves focus to the content.
    await open(page, "#/p/" + mid, () => document.getElementById("nextBtn"));
    await keyFocus(page, "#homeBtn");
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    await page.keyboard.type("tps"); await page.waitForTimeout(100);
    const inside = [];
    for (const k of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) { await page.keyboard.press(k); inside.push((await st()).inPal); }
    check("Tab and Shift+Tab stay inside the palette", inside.every(Boolean), inside.join());
    await page.evaluate(() => document.getElementById("paletteInput").focus());
    await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    let s = await st();
    check("Esc closes the palette and returns focus to its opener", !s.pal && s.id === "homeBtn", s.id);
    await keyFocus(page, "#shareBtn");
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    await page.mouse.click(5, 450); await page.waitForTimeout(100);
    s = await st();
    check("a backdrop click closes the palette and returns focus to its opener", !s.pal && s.id === "shareBtn", s.id);
    // From See all results, t stays in the palette and Esc still returns focus to the opener.
    await keyFocus(page, "#shareBtn");
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    await page.keyboard.type("tps"); await page.waitForTimeout(100);
    await page.keyboard.press("Tab");
    const onLink = (await page.evaluate(() => document.activeElement.id)) === "palAllLink";
    await page.keyboard.press("t"); await page.waitForTimeout(100);
    const tStays = (await st()).inPal;
    await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    s = await st();
    // Find is modal: opening it closes the Settings popover and an info popover, so Esc closes only Find. A docked panel stays.
    await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(150);
    await page.evaluate(() => document.getElementById("settingsBtn").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    const dockBehind = { ...(await settingsAt(page)), inert: await page.evaluate(() => !!document.getElementById("settingsDialog").closest("[inert]")) };
    await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    const dockAfter = await settingsAt(page);
    check("opening Find leaves a docked Settings panel open and inert, and Esc closes only Find and returns focus to the panel", dockBehind.form === "dock" && dockBehind.inert && dockAfter.form === "dock" && dockAfter.focus === "stab-general", JSON.stringify([dockBehind.form, dockBehind.inert, dockAfter.form, dockAfter.focus]));
    await page.evaluate(() => closeSettings(true));
    await page.setViewportSize({ width: 1100, height: 900 }); await page.waitForTimeout(150);
    await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForTimeout(150);
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    const overSettings = (await settingsAt(page)).form === "";
    await page.keyboard.type("tps"); await page.keyboard.press("Tab"); await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    const afterSettings = await st();
    await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(150);
    await page.evaluate(() => document.getElementById("infoBtn").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(150);
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    const overPopover = await page.evaluate(() => !document.getElementById("infoPopover").classList.contains("show"));
    await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    const afterPopover = await st();
    check("opening Find closes the Settings popover and an info popover, and Esc then closes only Find", overSettings && !afterSettings.pal && afterSettings.id === "settingsBtn" && overPopover && !afterPopover.pal && afterPopover.id === "infoBtn", JSON.stringify({ overSettings, a: afterSettings.id, overPopover, b: afterPopover.id }));
    // The floating panel does not stay above Find, and the page behind Find is inert.
    await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("BracketLeft"); await page.waitForTimeout(300);
    await page.keyboard.press("t"); await page.waitForTimeout(300);
    const panelBox = await page.evaluate(() => { const r = document.getElementById("navPanel").getBoundingClientRect(); return [r.left + 40, r.top + 200]; });
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(150);
    const cover = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return { find: !!(el && el.closest("#paletteBackdrop")), inert: document.querySelector(".layout").inert }; }, panelBox);
    await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    const restored = await page.evaluate(() => !document.querySelector(".layout").inert);
    check("Find covers the floating panel and makes the page behind it inert until it closes", cover.find && cover.inert && restored, JSON.stringify({ ...cover, restored }));
    await page.evaluate(() => { document.activeElement.blur(); if (document.getElementById("navPanel").classList.contains("floating")) setFloating(false); });
    await page.keyboard.press("BracketLeft"); await page.waitForTimeout(300);
    check("from See all results, t stays in the palette and Esc returns focus to the opener", onLink && tStays && !s.pal && s.id === "shareBtn", JSON.stringify({ onLink, tStays, id: s.id }));
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    await page.keyboard.type("tps"); await page.waitForTimeout(100);
    const pick = await page.evaluate(() => palRes[0] && palRes[0].f.path);
    await page.keyboard.press("Enter"); await page.waitForTimeout(300);
    s = await st();
    check("a palette result opens and moves focus to the content", !s.pal && s.path === pick && s.id === "mainBody", `${s.path}, ${s.id}`);

    // Heading search: the index loads on first use of Find, and a heading result lands on its heading from the keyboard.
    {
      const fresh = await ctx.newPage();
      fresh.on("pageerror", e => pageErrors.push(e.message));
      await fresh.goto(base + "#/p/handbook/policies/tps-reports.md");
      await fresh.waitForFunction(() => document.querySelector(".md-body"), null, { timeout: 15000 });
      // Each check below fails alone on a viewer without heading search, instead of stopping the run.
      const idle = await fresh.evaluate(() => typeof SEARCH === "undefined" ? "missing" : SEARCH.state);
      await fresh.keyboard.press("ControlOrMeta+k");
      await fresh.keyboard.type("required fields");
      await fresh.waitForFunction(() => typeof SEARCH !== "undefined" && SEARCH.state === "ready", null, { timeout: 3000 }).catch(() => null);
      await fresh.waitForTimeout(800);
      const said = await fresh.evaluate(() => document.getElementById("srStatus").textContent);
      const at = await fresh.evaluate(() => palRes.findIndex(r => r.h));
      check("the heading index loads when Find opens, not at boot, and Find announces the count", idle === "idle" && at >= 0 && /\d+ files? and \d+ headings?( and \d+ passages?)? found/.test(said), JSON.stringify({ idle, at, said }));
      for (let i = 0; i < at; i++) await fresh.keyboard.press("ArrowDown");
      const sel = await fresh.evaluate(() => { const o = document.getElementById("paletteInput").getAttribute("aria-activedescendant"); return o && document.getElementById(o).textContent; });
      await fresh.keyboard.press("Enter"); await fresh.waitForTimeout(400);
      const landed = await fresh.evaluate(() => { const h = document.querySelector(".md-body .hit"), r = h && h.getBoundingClientRect(); return { pal: document.getElementById("paletteBackdrop").classList.contains("show"), focus: !!document.activeElement.closest("#mainBody"), text: h && h.textContent.trim(), occ: state.route.occ, visible: !!r && r.top >= 0 && r.bottom <= innerHeight }; });
      check("Enter on a heading result closes Find, keeps focus in the content and lands on the marked heading", !landed.pal && landed.focus && landed.text === "Required fields" && Number.isInteger(landed.occ) && landed.visible && /Required fields/.test(sel || ""), JSON.stringify({ ...landed, sel }));
      await fresh.evaluate(() => { location.hash = "#/search?q=required%20fields"; });
      await fresh.waitForSelector('#searchResults a.result[href*="h-required-fields"]', { timeout: 3000 }).catch(() => null);
      await fresh.evaluate(() => document.activeElement.blur()); await fresh.keyboard.press("Shift");
      await fresh.evaluate(() => { const a = document.querySelector('#searchResults a.result[href*="h-required-fields"]'); if (a) a.focus(); });
      await fresh.keyboard.press("Enter"); await fresh.waitForTimeout(400);
      const fromPage = await fresh.evaluate(() => { const h = document.querySelector(".md-body .hit"); return { path: state.route.path, text: h && h.textContent.trim(), focus: !!document.activeElement.closest("#mainBody") }; });
      check("Enter on a heading link on the search page lands on the marked heading with focus in the content", fromPage.path === "handbook/policies/tps-reports.md" && fromPage.text === "Required fields" && fromPage.focus, JSON.stringify(fromPage));
      await fresh.close();
    }

    // Left and Right step files from the body and the content only.
    await open(page, "#/p/" + mid, () => document.getElementById("nextBtn"));
    const stepFrom = async (label, focus) => {
      await open(page, "#/p/" + mid, () => document.getElementById("nextBtn"));
      if (focus) await focus(); else await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
      const moved = (await st()).path !== mid;
      await page.keyboard.press("Escape"); await page.waitForTimeout(80);
      return [label, moved];
    };
    const outcomes = [
      await stepFrom("body"),
      await stepFrom("content", () => page.evaluate(() => document.getElementById("mainBody").focus())),
      await stepFrom("settings dialog", async () => { await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForTimeout(100); await keyFocus(page, "#settingsBody .indent-opt:not(.selected)"); }),
      await stepFrom("popover", async () => { await page.evaluate(() => document.getElementById("infoBtn").click()); await page.waitForTimeout(100); await keyFocus(page, "#infoPopover a[href]"); }),
      await stepFrom("header button", () => keyFocus(page, "#shareBtn")),
      await stepFrom("panel button", () => keyFocus(page, "#expandAll"))
    ];
    const csvMid = await page.evaluate(() => (FILES.find(f => f.ext === "csv" && siblings(f).indexOf(f) < siblings(f).length - 1) || {}).path);
    const jsonMid = await page.evaluate(() => (FILES.find(f => f.ext === "json" && siblings(f).indexOf(f) < siblings(f).length - 1) || {}).path);
    const stepOn = async (label, route, sel) => {
      await open(page, "#/p/" + route, () => document.getElementById("nextBtn")); await page.waitForTimeout(300);
      const got = await keyFocus(page, sel);
      await page.keyboard.press("ArrowRight"); await page.waitForTimeout(250);
      return [label, got ? (await st()).path !== route : "not focused"];
    };
    if (csvMid) outcomes.push(await stepOn("CSV sort button", csvMid, "#csvTable .csv-sort"));
    if (jsonMid) outcomes.push(await stepOn("JSON summary", jsonMid, ".json-view summary"));
    outcomes.push(await stepOn("document link", "projects/rounding-incident/postmortem.md", ".md-body a[href]"));
    const wantMoved = { body: true, content: true };
    const wrong = outcomes.filter(([label, moved]) => moved !== !!wantMoved[label]).map(([label, moved]) => `${label} ${moved ? "stepped" : "did not step"}`);
    check("Left and Right step files from the body and the content only", !wrong.length, wrong.join("; "));

    // t: opens the panel if needed and focuses the tree's Tab stop, switching to the Folders tab.
    await open(page, "#/p/" + mid, () => document.getElementById("nextBtn"));
    await page.evaluate(() => { document.querySelector('.nav-tab[data-view="history"]').click(); document.getElementById("mainBody").focus(); });
    await page.keyboard.press("t"); await page.waitForTimeout(150);
    s = await st();
    check("t focuses the open file's tree row, from another tab", s.row === mid && s.view === "folders", `${s.row}, ${s.view}`);
    await page.evaluate(() => document.querySelector('.nav-tab[data-view="folders"]').click());
    await page.evaluate(() => document.getElementById("mainBody").focus());
    await page.keyboard.press("BracketLeft"); await page.waitForTimeout(300);
    await page.keyboard.press("t"); await page.waitForTimeout(300);
    s = await st();
    check("t opens a collapsed panel as the Browse panel and focuses the tree", s.floating && s.row === mid, `${s.floating}, ${s.row}`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(150);
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("BracketLeft"); await page.waitForTimeout(300);

    // With the switch off, real presses of /, ?, [ and t do nothing, and Ctrl+K still opens Find.
    await page.evaluate(() => { PREFS.singleKeys = false; });
    await page.evaluate(() => document.getElementById("mainBody").focus());
    const was = await page.evaluate(() => document.getElementById("navPanel").className);
    for (const k of ["Slash", "Shift+Slash", "BracketLeft", "t"]) { await page.keyboard.press(k); await page.waitForTimeout(80); }
    s = await st();
    const quiet = !s.pal && s.id === "mainBody" && (await page.evaluate(() => !document.getElementById("menu").classList.contains("show"))) && (await page.evaluate(() => document.getElementById("navPanel").className)) === was;
    await page.keyboard.press("ControlOrMeta+k"); await page.waitForTimeout(100);
    const chord = (await st()).pal;
    await page.keyboard.press("Escape");
    await page.evaluate(() => { PREFS.singleKeys = true; });
    check("with Single-key shortcuts off, real presses of /, ?, [ and t do nothing, and Ctrl+K works", quiet && chord, JSON.stringify({ quiet, chord }));
  }

  // The map: one Tab stop, the arrow keys through its cells, Enter on a file and on a folder, and Left and Right never step files.
  {
    await open(page, "#/map", () => state.route.kind === "map" && state.route.path === "" && document.querySelector("#mapBox .m-c"));
    const at = () => page.evaluate(() => { const a = document.activeElement; return { p: a.dataset.p || "", inBox: !!a.closest("#mapBox"), id: a.id, hash: location.hash, info: document.getElementById("mapInfo") ? document.getElementById("mapInfo").textContent : "", ti: a.getAttribute("tabindex"), k: a.dataset.k || "", i: [...document.querySelectorAll("#mapBox .m-c")].indexOf(a) }; });
    await page.evaluate(() => (document.querySelector(".map-tools .map-opt:last-child button:last-child") || document.getElementById("mainBody")).focus()); // the toolbar sits between the content and the map
    await page.keyboard.press("Tab");
    const stop = await at();
    check("Tab from the toolbar above the map enters the map at its one Tab stop", stop.inBox && stop.ti === "0", JSON.stringify(stop));
    const seq = []; for (const k of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "ArrowUp"]) { await page.keyboard.press(k); seq.push((await at()).i); }
    const back = await at();
    check("each map arrow key lands on the expected cell, and Left and Right never step files", JSON.stringify(seq) === JSON.stringify([1, 2, 1, 0, 0]) && back.p === stop.p && back.hash === "#/map" && back.info.includes(back.p), JSON.stringify({ seq, back }));
    await page.keyboard.press("Tab"); const out = await at();
    check("a second Tab leaves the map", !out.inBox, JSON.stringify(out));
    await page.keyboard.press("Shift+Tab"); const again = await at();
    check("Shift+Tab returns to the cell that had focus", again.inBox && again.p === stop.p, JSON.stringify(again));
    // End reaches a cell below the fold and scrolls it into view
    await page.setViewportSize({ width: 1280, height: 500 }); await page.waitForTimeout(300);
    await keyFocus(page, "#mapBox .m-c"); await page.keyboard.press("End"); await page.waitForTimeout(200);
    const endView = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(), m = document.getElementById("mainBody").getBoundingClientRect(); return { top: r.top - m.top, bottom: m.bottom - r.bottom, i: [...document.querySelectorAll("#mapBox .m-c")].indexOf(document.activeElement), n: document.querySelectorAll("#mapBox .m-c").length }; });
    check("End on the map scrolls the last cell into view", endView.i === endView.n - 1 && endView.top >= -1 && endView.bottom >= -1, JSON.stringify(endView));
    // A redraw after a resize keeps focus on the same cell, including a folder strip
    await page.evaluate(() => document.getElementById("mainBody").scrollTo(0, 0)); await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(300);
    const stripKey = await page.evaluate(() => ([...document.querySelectorAll('#mapBox .m-dir[data-n="0"]')].pop() || { dataset: {} }).dataset.p || "");
    if (stripKey) {
      await keyFocus(page, `#mapBox [data-n="0"][data-p="${stripKey}"]`); await page.evaluate(() => { document.querySelector("#mapBox .m-c").__old = 1; }); await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(500);
      const kept = await at();
      check("a redraw after a resize keeps focus on the same folder strip", kept.inBox && kept.p === stripKey && await page.evaluate(() => !document.querySelector("#mapBox .m-c").__old), JSON.stringify(kept));
      await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(400);
    } else res.skip.push("map resize focus: no folder strip");
    const fileCell = await page.evaluate(() => document.querySelector("#mapBox .m-file").dataset.p), dirCell = await page.evaluate(() => (document.querySelector("#mapBox .m-dir") || {}).dataset.p || "");
    await keyFocus(page, `#mapBox .m-file[data-p="${fileCell}"]`); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
    const opened = await page.evaluate(() => ({ route: state.route.path, kind: state.route.kind, id: document.activeElement.id }));
    check("Enter on a map file cell opens the file and moves focus to the content", opened.kind === "p" && opened.route === fileCell && opened.id === "mainBody", JSON.stringify(opened));
    await open(page, "#/map", () => state.route.kind === "map" && document.querySelector("#mapBox .m-c"));
    if (dirCell) {
      await keyFocus(page, `#mapBox .m-dir[data-p="${dirCell}"]`); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
      const zoomed = await page.evaluate(() => ({ route: state.route.path, kind: state.route.kind, id: document.activeElement.id, status: document.getElementById("srStatus").textContent }));
      check("Enter on a map folder cell zooms in, moves focus to the content and announces it", zoomed.kind === "map" && zoomed.route === dirCell && zoomed.id === "mainBody" && zoomed.status === "Opened Map of " + dirCell, JSON.stringify(zoomed));
      await keyFocus(page, "#mapBox .m-file"); const inZoom = await at();
      await page.goBack(); await page.waitForTimeout(400);
      const afterBack = await page.evaluate(() => ({ route: state.route.path, id: document.activeElement.id, tag: document.activeElement.tagName }));
      check("Back from a zoomed map, with a cell focused, hands focus to the content", inZoom.inBox && afterBack.route === "" && afterBack.id === "mainBody", JSON.stringify({ inZoom: inZoom.inBox, afterBack }));
    } else res.skip.push("map folder cell: the root map has none");
    await open(page, "#/f/" + sample.first.split("/").slice(0, -1).join("/"), () => state.route.kind === "f" && document.querySelector("#headerRow2 a[href^='#/map']"));
    await keyFocus(page, "#headerRow2 a[href^='#/map']"); await page.keyboard.press("Enter"); await page.waitForTimeout(300);
    const viaLink = await page.evaluate(() => ({ kind: state.route.kind, id: document.activeElement.id }));
    check("Enter on a folder page's Map link opens the map and moves focus to the content", viaLink.kind === "map" && viaLink.id === "mainBody", JSON.stringify(viaLink));
  }

  // The map's color and area settings from the keyboard: Tab reaches the toolbar, Space and Enter press its buttons and keep focus there, the map stays one Tab stop in each mode, and a phone keeps the table's age column in age color.
  {
    await page.evaluate(() => { PREFS.mapColor = "type"; PREFS.mapScale = "sqrt"; });
    await open(page, "#/map", () => state.route.kind === "map" && state.route.path === "" && document.querySelector("#mapBox .m-c"));
    const where = () => page.evaluate(() => { const a = document.activeElement; return { v: a.dataset.val || "", pressed: a.getAttribute("aria-pressed"), cell: !!a.closest("#mapBox"), tool: !!a.closest(".map-tools"), color: PREFS.mapColor, scale: PREFS.mapScale, status: document.getElementById("srStatus").textContent, hash: location.hash, i: [...document.querySelectorAll("#mapBox .m-c")].indexOf(a), cls: a.className }; });
    await page.evaluate(() => document.getElementById("mainBody").focus());
    const order = []; for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); order.push((await where()).v); if (i === 1) { await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab"); } }
    check("Tab reaches the map toolbar buttons in order", JSON.stringify(order) === JSON.stringify(["type", "age", "sqrt", "linear"]), JSON.stringify(order));
    await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Space"); await page.waitForTimeout(500);
    const age = await where();
    check("Space on Last change colors the map by age, keeps focus on the button and announces it", age.tool && age.v === "age" && age.pressed === "true" && age.color === "age" && /last change/.test(age.status) && age.hash === "#/map", JSON.stringify(age));
    await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    const lin = await where();
    check("Enter on Actual size sets linear area, keeps focus on the button and announces it", lin.tool && lin.v === "linear" && lin.pressed === "true" && lin.scale === "linear" && /actual size/.test(lin.status), JSON.stringify(lin));
    await page.keyboard.press("Tab"); const stop = await where();
    check("in age color and linear area Tab goes from the toolbar to the map's one Tab stop", stop.cell && stop.i === 0, JSON.stringify(stop));
    const seq = []; for (const k of ["ArrowRight", "ArrowDown", "ArrowLeft", "End", "Home"]) { await page.keyboard.press(k); const w = await where(); seq.push(w.i); }
    const n = await page.evaluate(() => document.querySelectorAll("#mapBox .m-c").length), cur = await where();
    check("in age color the arrow keys walk the cells and a file cell is colored by age", JSON.stringify(seq) === JSON.stringify([1, 2, 1, n - 1, 0]) && (await page.evaluate(() => [...document.querySelectorAll("#mapBox .m-file")].every(c => /\ba-\d\b/.test(c.className)))), JSON.stringify({ seq, n, cur: cur.cls }));
    await page.keyboard.press("Tab"); const leave = await where();
    check("a second Tab leaves the age map", !leave.cell, JSON.stringify(leave));
    // A phone shows the table's Updated column in age color, where color alone would be the only cue, and hides it otherwise as before.
    await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(500);
    const col = () => page.evaluate(() => { const td = document.querySelector("#mapRows tr td:last-child"), th = document.querySelector("#mapTable + table thead th:last-child"); return { td: getComputedStyle(td).display, th: getComputedStyle(th).display, color: PREFS.mapColor }; });
    const phoneAge = await col();
    await page.evaluate(() => (document.querySelector('.map-tools [data-pref="mapColor"][data-val="type"]') || document.body).click()); await page.waitForTimeout(300);
    const phoneType = await col();
    check("on a phone the table keeps its Updated column in age color and hides it in type color", phoneAge.td === "table-cell" && phoneAge.th === "table-cell" && phoneType.td === "none" && phoneType.th === "none", JSON.stringify({ phoneAge, phoneType }));
    await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(400);
    await page.evaluate(() => { PREFS.mapColor = "type"; PREFS.mapScale = "sqrt"; savePref("mapColor"); savePref("mapScale"); });
  }

  // Visible focus for one control of each kind, in light and dark.
  const kinds = async () => {
    const out = [];
    const ring = async (name, sel, prepare) => { if (prepare) await prepare(); const got = await keyFocus(page, sel); out.push([name, got ? await page.evaluate(RING, sel) : { ok: false, why: "could not focus " + sel }]); };
    await open(page, "#/map", () => state.route.kind === "map" && state.route.path === "" && document.querySelector("#mapBox .m-c"));
    await ring("map file cell", "#mapBox .m-file");
    await ring("map folder cell", "#mapBox .m-dir");
    await ring("map toolbar button", '.map-tools button[aria-pressed="false"]');
    await ring("pressed map toolbar button", '.map-tools button[aria-pressed="true"]');
    await open(page, "#/p/" + sample.first, () => document.getElementById("fileCounter"));
    await ring("tree row", "#navView .tree-file");
    await ring("tab", ".nav-tab:not(.active)");
    await ring("type filter button", ".type-filter-btn:not(.active)");
    await ring("pressed type filter button", ".type-filter-btn.active");
    await ring("filter input", "#filterInput");
    await ring("menu item", "#menu .menu-item:not(.current)", async () => { await page.evaluate(() => document.getElementById("fileCounter").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(100); });
    out.push(["menu item differs from the current one", await page.evaluate(() => { const c = document.querySelector("#menu .menu-item.current"); return { ok: !!c && getComputedStyle(c).outlineStyle === "none", why: "current item has an outline" }; })]);
    await page.keyboard.press("Escape");
    await ring("settings option", "#settingsBody .indent-opt:not(.selected)", async () => { await page.evaluate(() => document.getElementById("settingsBtn").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(100); });
    await ring("switch", "#settingsBody .settings-toggle");
    await ring("Settings group header", "#settingsBody .settings-group-btn");
    await ring("Settings tab", "#stab-sidebar"); await ring("selected Settings tab", "#stab-general");
    await ring("Settings Dock button", "#settingsDockBtn"); await ring("Settings close button", "#settingsClose"); await ring("Settings Reset button", "#settingsReset");
    // The controls that exist only while something differs, or that sit in the Sidebar's Quick look group.
    await ring("pressed Quick look button", "#settingsBody [data-look].selected", async () => { await settingsTab(page, "sidebar"); });
    await ring("Quick look button", "#settingsBody [data-look]:not(.selected)");
    await ring("Settings group Reset button", "#settingsBody .settings-group-reset", async () => { await page.evaluate(() => { PREFS.density = "comfortable"; savePref("density"); applyPrefs(); refreshSettings(); }); });
    await ring("Settings tab Reset button", "#settingsResetTab", async () => { await settingsTab(page, "documents"); await page.evaluate(() => { PREFS.mdWidth = "full"; savePref("mdWidth"); applyMdReaderPrefs(); refreshSettings(); }); });
    await page.evaluate(() => { document.getElementById("settingsReset").click(); });
    await settingsTab(page, "general"); await keyFocus(page, "#settingsReset"); // the tab reset hid itself, so focus is back in the panel for Esc
    await page.keyboard.press("Escape");
    await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".md-footer button"));
    await ring("doc footer button", ".md-footer button:not([disabled])");
    const image = await page.evaluate(() => (FILES.find(f => IMAGE_EXT.has(f.ext)) || {}).path);
    if (image) { await open(page, "#/p/" + image, () => document.querySelector("[data-zoom]")); await ring("segmented button", ".media-view .seg button:not(.active)"); await ring("pressed segmented button", ".media-view .seg button.active"); }
    if (sample.csv) { await open(page, "#/p/" + sample.csv, () => document.querySelector(".csv-bar input")); await ring("CSV filter input", ".csv-bar input"); await ring("CSV sort button", "#csvTable .csv-sort"); await ring("CSV Table and Chart button", '#csvSwitch [data-view="table"]'); await ring("CSV chart picker", "#csvChart select", () => page.evaluate(() => document.querySelector('#csvSwitch [data-view="chart"]').click())); }
    { const m = "projects/jump-to-conclusions-mat/market-sizing.csv"; if (await page.evaluate(p => !!BY_PATH[p], m)) { await open(page, "#/p/" + m, () => document.querySelector("#csvTable thead")); await page.evaluate(() => document.querySelector('#csvSwitch [data-view="chart"]').click()); await page.waitForTimeout(250); await ring("CSV chart plot", "#csvChart .csv-plot"); await ring("CSV chart sort button", "#csvChart .csv-controls button"); } }
    await ring("palette input", "#paletteInput", async () => { await page.evaluate(() => openPalette()); });
    await page.keyboard.press("Escape");
    // The width handle shows a stripe, not an outline.
    await keyFocus(page, "#navResize"); await page.waitForTimeout(250); // the stripe fades in
    out.push(["width handle", await page.evaluate(() => { const bg = getComputedStyle(document.getElementById("navResize"), "::after").backgroundColor; return { ok: document.getElementById("navResize").matches(":focus-visible") && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent", why: bg }; })]);
    // The demo bar, which only the demo has: rings drawn in the bar's own color on its accent fill.
    if (await page.evaluate(() => !!document.querySelector("body > .demo-bar"))) { await ring("demo bar link", "body > .demo-bar a.db-primary"); await ring("demo bar Dismiss button", "body > .demo-bar .db-close"); }
    return out;
  };
  for (const theme of ["light", "dark"]) {
    await page.evaluate(t => { PREFS.theme = t; applyTheme(); }, theme);
    const out = await kinds();
    const bad = out.filter(([, r]) => !r.ok).map(([n, r]) => `${n} (${r.why})`);
    check(`visible focus in ${theme}`, !bad.length, bad.join("; "));
  }
  await page.evaluate(() => { PREFS.theme = "system"; applyTheme(); });

  // Forced colors: the width handle and a switch still show focus. WebKit matches the media query but forces no
  // color and has no forced-color-adjust, so its two checks skip by name and the steps still run, keeping the state.
  const forcedCheck = engine === "webkit" ? (name) => res.skip.push(`${name}: WebKit forces no colors`) : check;
  await page.emulateMedia({ forcedColors: "active" });
  await keyFocus(page, "#navResize");
  const handle = await page.evaluate(() => getComputedStyle(document.getElementById("navResize")).outlineStyle);
  await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForTimeout(100);
  await keyFocus(page, "#settingsBody .settings-toggle");
  const sw = await page.evaluate(() => getComputedStyle(document.querySelector("#settingsBody .settings-toggle")).outlineStyle);
  forcedCheck("forced colors keep a focus indicator", handle !== "none" && sw !== "none", `handle ${handle}, switch ${sw}`);
  // A dot is a background, which forced colors would otherwise flatten into the card's own color.
  await page.evaluate(() => { PREFS.density = "comfortable"; savePref("density"); applyPrefs(); refreshSettings(); }); await settingsTab(page, "sidebar");
  const dotLook = await page.evaluate(() => { const d = document.querySelector("#settingsBody .settings-dot"), cs = d && getComputedStyle(d); return d ? { bg: cs.backgroundColor, around: getComputedStyle(d.closest(".settings-group")).backgroundColor, adjust: cs.forcedColorAdjust } : null; });
  forcedCheck("in forced colors a changed setting's dot still shows against its card", !!dotLook && dotLook.adjust === "none" && dotLook.bg !== dotLook.around && dotLook.bg !== "rgba(0, 0, 0, 0)", JSON.stringify(dotLook));
  await keyFocus(page, "#settingsReset"); await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await page.emulateMedia({ forcedColors: "none" });

  // At phone width the closed drawer takes no focus; opening it moves focus in, and Esc closes it.
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.setViewportSize({ width: 800, height: 900 }); await page.waitForTimeout(300);
  check("a closed drawer is inert", await page.evaluate(() => document.getElementById("navPanel").inert));
  await page.evaluate(() => document.getElementById("homeBtn").focus());
  await page.keyboard.press("Shift+Tab");
  check("Shift+Tab from Home skips a closed drawer", await beforeHeader(page), JSON.stringify(await active(page)));
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  a = await active(page);
  check("opening the drawer moves focus into it", a.inPanel && (await page.evaluate(() => !document.getElementById("navPanel").inert)), JSON.stringify(a));
  await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  a = await active(page);
  check("Esc closes the drawer and returns focus to its opener", a.id === "navReopen" && (await page.evaluate(() => !document.getElementById("navPanel").classList.contains("mobile-open"))), a.id);
  // Screen-reader audit at 375px: the Find button is named, and the open drawer is a modal dialog that holds Tab.
  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(300);
  const findSnap = await page.locator("#searchTrigger").ariaSnapshot();
  check("the Find button keeps its name at phone width", /button "Find files"/.test(findSnap), findSnap);
  const modalState = () => page.evaluate(() => { const p = document.getElementById("navPanel"); return { role: p.getAttribute("role"), modal: p.getAttribute("aria-modal"), name: p.getAttribute("aria-label"), mainInert: document.querySelector(".main-content").inert, skipInert: document.getElementById("skipContent").inert && document.getElementById("skipTree").inert }; });
  const closedState = await modalState();
  check("a closed drawer is no dialog and leaves the page live", !closedState.role && !closedState.modal && !closedState.mainInert && !closedState.skipInert, JSON.stringify(closedState));
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  const openState = await modalState();
  check("an open drawer is a named modal dialog and the page behind it is inert", openState.role === "dialog" && openState.modal === "true" && !!openState.name && openState.mainInert && openState.skipInert, JSON.stringify(openState));
  const stopKey = () => page.evaluate(() => { const a = document.activeElement; return (a.closest("#navPanel") ? "in:" : "out:") + (a.id || a.dataset.file || a.dataset.view || a.dataset.g || a.className); });
  for (const [name, keyName] of [["Tab", "Tab"], ["Shift+Tab", "Shift+Tab"]]) {
    const stops = [];
    for (let i = 0; i < 60; i++) { await page.keyboard.press(keyName); stops.push(await stopKey()); }
    const distinct = new Set(stops);
    check(`${name} cycles through the open drawer's controls and wraps`, stops.every(k => k.startsWith("in:")) && distinct.size >= 8 && distinct.size < stops.length, `${distinct.size} distinct of ${stops.length}, outside: ${stops.filter(k => !k.startsWith("in:")).length}`);
  }
  await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  const shut = await modalState(), back = await active(page);
  check("Esc closes the drawer, removes the dialog role, makes the page live and returns focus to the opener", !shut.role && !shut.modal && !shut.mainInert && back.id === "navReopen", JSON.stringify([shut, back.id]));
  // The ? key does nothing in the open drawer, Settings cycles Tab inside itself, and the README chip closes the drawer.
  await page.evaluate(() => { location.hash = "#/p/handbook/dress-code.md"; }); await page.waitForTimeout(400);
  const openDrawer = async () => { await page.evaluate(() => { document.activeElement.blur(); document.getElementById("navReopen").focus(); }); await page.keyboard.press("Enter"); await page.waitForTimeout(350); };
  await openDrawer();
  await page.keyboard.press("?"); await page.waitForTimeout(250);
  const asked = await page.evaluate(() => ({ menu: document.getElementById("menu").classList.contains("show"), inPanel: !!document.activeElement.closest("#navPanel") }));
  check("? in the open drawer opens no menu and keeps focus in the drawer", !asked.menu && asked.inPanel, JSON.stringify(asked));
  await page.evaluate(() => document.getElementById("settingsBtn").focus()); await page.keyboard.press("Enter"); await page.waitForTimeout(250);
  const inSet = () => page.evaluate(() => !!document.activeElement.closest("#settingsDialog"));
  await page.evaluate(() => document.getElementById("settingsClose").focus());
  await page.keyboard.press("Shift+Tab"); const backFromClose = await inSet();
  await page.evaluate(() => document.getElementById("settingsReset").focus());
  await page.keyboard.press("Tab"); const fwdFromReset = await inSet();
  check("Tab and Shift+Tab cycle inside Settings while the drawer is open", backFromClose && fwdFromReset, `${backFromClose} ${fwdFromReset}`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(250);
  await page.evaluate(() => { if (!document.getElementById("navPanel").classList.contains("mobile-open")) { document.getElementById("navReopen").focus(); } });
  if (!(await page.evaluate(() => document.getElementById("navPanel").classList.contains("mobile-open")))) await page.keyboard.press("Enter"), await page.waitForTimeout(350);
  await page.evaluate(() => document.getElementById("readmeChip").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(400);
  const chip = await page.evaluate(() => ({ open: document.getElementById("navPanel").classList.contains("mobile-open"), mainInert: document.querySelector(".main-content").inert, path: state.route.path, id: document.activeElement.id }));
  check("the README link in the drawer closes it, leaves the page live and focuses the content", !chip.open && !chip.mainInert && chip.path === "README.md" && chip.id === "mainBody", JSON.stringify(chip));
  // Widening past the breakpoint ends the drawer, so narrowing again does not bring it back over Find, and the two never undo each other's inert state.
  await page.evaluate(() => { location.hash = "#/p/handbook/dress-code.md"; }); await page.waitForTimeout(400);
  await openDrawer();
  await page.setViewportSize({ width: 1000, height: 800 }); await page.waitForTimeout(300);
  await page.keyboard.press("Control+k"); await page.waitForTimeout(300);
  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForTimeout(300);
  const under = await page.evaluate(() => ({ pal: document.getElementById("paletteBackdrop").classList.contains("show"), drawer: document.getElementById("navPanel").classList.contains("mobile-open"), skip: document.getElementById("skipContent").inert && document.getElementById("skipTree").inert, layout: document.querySelector(".layout").inert }));
  check("narrowing the window under Find does not reopen the drawer or undo Find's inert state", under.pal && !under.drawer && under.skip && under.layout, JSON.stringify(under));
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  const freed = await page.evaluate(() => ({ pal: document.getElementById("paletteBackdrop").classList.contains("show"), skip: document.getElementById("skipContent").inert || document.getElementById("skipTree").inert, layout: document.querySelector(".layout").inert, main: document.querySelector(".main-content").inert }));
  check("closing Find leaves nothing inert", !freed.pal && !freed.skip && !freed.layout && !freed.main, JSON.stringify(freed));
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.setViewportSize({ width: 800, height: 900 }); await page.waitForTimeout(300);
  // In the drawer, Space opens a file and leaves the drawer open; Enter opens one, closes the drawer and moves to the content.
  const drawer = () => page.evaluate(() => { const el = document.activeElement; return { open: document.getElementById("navPanel").classList.contains("mobile-open"), file: el.dataset.file || null, id: el.id, path: state.route && state.route.path }; });
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  const pick = await page.evaluate(() => [...document.querySelectorAll("#navView .tree-file:not(.active)")].slice(0, 2).map(r => r.dataset.file));
  await keyFocus(page, `#navView [data-file="${pick[0]}"]`);
  await page.keyboard.press("Space"); await page.waitForTimeout(350);
  const spaced = await drawer();
  check("Space in the drawer opens a file and keeps the drawer open with focus on the row", spaced.open && spaced.path === pick[0] && spaced.file === pick[0], JSON.stringify(spaced));
  await keyFocus(page, `#navView [data-file="${pick[1]}"]`);
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  const entered = await drawer();
  check("Enter in the drawer opens a file, closes the drawer and moves focus to the content", !entered.open && entered.path === pick[1] && entered.id === "mainBody", JSON.stringify(entered));
  // Enter on the open file's own row: a same-page route rebuilds the tree at once, and the drawer still closes.
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  const own = await page.evaluate(() => state.route.path);
  await keyFocus(page, `#navView [data-file="${own}"]`);
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  const ownRow = await drawer();
  check("Enter on the open file's row in the drawer closes the drawer and moves focus to the content", !ownRow.open && ownRow.path === own && ownRow.id === "mainBody", JSON.stringify(ownRow));
  // A list link in the drawer: Enter closes the drawer and moves focus to the content.
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  await page.evaluate(() => document.querySelector('.nav-tab[data-view="history"]').click());
  const listPick = await page.evaluate(() => (([...document.querySelectorAll("#navView .recent-item")].find(r => r.dataset.file !== state.route.path)) || {}).dataset);
  if (listPick && listPick.file) {
    await keyFocus(page, `#navView .recent-item[data-file="${listPick.file}"]`);
    await page.keyboard.press("Enter"); await page.waitForTimeout(350);
    const listed = await drawer();
    check("Enter on a list link in the drawer closes the drawer and moves focus to the content", !listed.open && listed.path === listPick.file && listed.id === "mainBody", JSON.stringify(listed));
  } else res.skip.push("drawer list link: History holds no other file");
  await page.evaluate(() => document.querySelector('.nav-tab[data-view="folders"]').click());
  check("no page raised an error event during the run", !windowErrors.length, [...new Set(windowErrors)].join("; "));
  await ctx.close();
} catch (e) {
  res.fail.push("checks stopped early: " + e.message.split("\n")[0]);
} finally {
  await browser.close();
  if (server) server.close();
}
console.log(`${base} ${JSON.stringify(res)}`);
for (const e of pageErrors) console.error(`Page error: ${e}`);
process.exit(res.pass === 0 || res.fail.length || pageErrors.length ? 1 : 0);
