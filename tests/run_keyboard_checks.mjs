#!/usr/bin/env node
/* Keyboard checks with real key presses, against a built demo or a live site.

   tests/browser_checks.js runs inside the page, so it can only send synthetic events and cannot Tab.
   These checks press real keys through Playwright: skip links, the hidden panel, the phone drawer,
   the popover and menu focus rules, Next and Previous, the settings close paths, the doc footer,
   and visible focus rings in light, dark and forced-colors modes. docs/settings-spec.md has the rules.

   It needs the Initech demo, because it opens the sample's files by path.

   Usage:
     node tests/run_keyboard_checks.mjs              check the demo in _site/
     node tests/run_keyboard_checks.mjs <folder>     check a demo built into another folder
     node tests/run_keyboard_checks.mjs <https-url>  check the deployed demo

   Install Playwright first: npm install --no-save --no-package-lock playwright
   Set RP_BROWSER_CHANNEL (for example msedge or chrome) to use an installed browser. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

const target = process.argv[2] || "_site";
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

const res = { pass: 0, fail: [], skip: [] };
const check = (name, ok, detail) => { if (ok) res.pass++; else res.fail.push(detail === undefined ? name : `${name}: ${detail}`); };

const server = isUrl ? null : await serve(target);
const base = isUrl ? target.replace(/\/?$/, "/") : `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: process.env.RP_BROWSER_CHANNEL || undefined });
const pageErrors = [];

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
  return page.evaluate(s => { const el = document.querySelector(s); if (!el) return false; el.focus(); return document.activeElement === el; }, selector);
}
async function tabStops(page, n) {
  const seen = [];
  for (let i = 0; i < n; i++) { await page.keyboard.press("Tab"); seen.push(await active(page)); }
  return seen;
}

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

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", e => pageErrors.push(e.message));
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
  // The panel sits between the skip links and the header, so one Shift+Tab from Home must land on a skip link.
  await page.keyboard.press("Shift+Tab");
  check("Shift+Tab from Home skips a collapsed panel", (await active(page)).id === "skipTree", (await active(page)).id);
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

  // Settings: the close button, Esc and a backdrop click each return focus to the gear.
  for (const how of ["close button", "Esc", "backdrop"]) {
    await page.evaluate(() => document.getElementById("settingsBtn").focus());
    await page.keyboard.press("Enter"); await page.waitForTimeout(100);
    if (how === "close button") { await page.evaluate(() => document.getElementById("settingsClose").focus()); await page.keyboard.press("Enter"); }
    else if (how === "Esc") await page.keyboard.press("Escape");
    else await page.evaluate(() => document.getElementById("settingsBackdrop").click());
    await page.waitForTimeout(100);
    a = await active(page);
    check(`settings ${how} returns focus to the gear`, a.id === "settingsBtn" && !(await page.evaluate(() => document.getElementById("settingsBackdrop").classList.contains("open"))), a.id);
  }

  // A doc footer button that becomes disabled hands focus to its neighbor.
  await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector('.md-footer [data-mdtext="1"]'));
  await page.evaluate(() => document.querySelector('.md-footer [data-mdtext="1"]').focus());
  for (let i = 0; i < 6 && await page.evaluate(() => !document.querySelector('.md-footer [data-mdtext="1"]').disabled); i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(80); }
  a = await page.evaluate(() => ({ text: document.activeElement.dataset.mdtext, tag: document.activeElement.tagName }));
  check("focus stays in the doc footer when A+ reaches its limit", a.text === "-1", JSON.stringify(a));
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(80); }
  await page.evaluate(() => { mdTextScale = 1; save(KEYS.mdTextScale, 1); applyMdReaderPrefs(); renderFooters(); });

  // Visible focus for one control of each kind, in light and dark.
  const kinds = async () => {
    const out = [];
    const ring = async (name, sel, prepare) => { if (prepare) await prepare(); const got = await keyFocus(page, sel); out.push([name, got ? await page.evaluate(RING, sel) : { ok: false, why: "could not focus " + sel }]); };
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
    await page.keyboard.press("Escape");
    await open(page, "#/p/handbook/policies/tps-reports.md", () => document.querySelector(".md-footer button"));
    await ring("doc footer button", ".md-footer button:not([disabled])");
    const image = await page.evaluate(() => (FILES.find(f => IMAGE_EXT.has(f.ext)) || {}).path);
    if (image) { await open(page, "#/p/" + image, () => document.querySelector("[data-zoom]")); await ring("segmented button", ".media-view .seg button:not(.active)"); await ring("pressed segmented button", ".media-view .seg button.active"); }
    if (sample.csv) { await open(page, "#/p/" + sample.csv, () => document.querySelector(".csv-bar input")); await ring("CSV filter input", ".csv-bar input"); }
    await ring("palette input", "#paletteInput", async () => { await page.evaluate(() => openPalette()); });
    await page.keyboard.press("Escape");
    // The width handle shows a stripe, not an outline.
    await keyFocus(page, "#navResize"); await page.waitForTimeout(250); // the stripe fades in
    out.push(["width handle", await page.evaluate(() => { const bg = getComputedStyle(document.getElementById("navResize"), "::after").backgroundColor; return { ok: document.getElementById("navResize").matches(":focus-visible") && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent", why: bg }; })]);
    return out;
  };
  for (const theme of ["light", "dark"]) {
    await page.evaluate(t => { PREFS.theme = t; applyTheme(); }, theme);
    const out = await kinds();
    const bad = out.filter(([, r]) => !r.ok).map(([n, r]) => `${n} (${r.why})`);
    check(`visible focus in ${theme}`, !bad.length, bad.join("; "));
  }
  await page.evaluate(() => { PREFS.theme = "system"; applyTheme(); });

  // Forced colors: the width handle and a switch still show focus.
  await page.emulateMedia({ forcedColors: "active" });
  await keyFocus(page, "#navResize");
  const handle = await page.evaluate(() => getComputedStyle(document.getElementById("navResize")).outlineStyle);
  await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForTimeout(100);
  await keyFocus(page, "#settingsBody .settings-toggle");
  const sw = await page.evaluate(() => getComputedStyle(document.querySelector("#settingsBody .settings-toggle")).outlineStyle);
  check("forced colors keep a focus indicator", handle !== "none" && sw !== "none", `handle ${handle}, switch ${sw}`);
  await page.keyboard.press("Escape");
  await page.emulateMedia({ forcedColors: "none" });

  // At phone width the closed drawer takes no focus; opening it moves focus in, and Esc closes it.
  await page.setViewportSize({ width: 800, height: 900 }); await page.waitForTimeout(300);
  check("a closed drawer is inert", await page.evaluate(() => document.getElementById("navPanel").inert));
  await page.evaluate(() => document.getElementById("homeBtn").focus());
  await page.keyboard.press("Shift+Tab");
  check("Shift+Tab from Home skips a closed drawer", (await active(page)).id === "skipTree", (await active(page)).id);
  await page.evaluate(() => document.getElementById("navReopen").focus());
  await page.keyboard.press("Enter"); await page.waitForTimeout(350);
  a = await active(page);
  check("opening the drawer moves focus into it", a.inPanel && (await page.evaluate(() => !document.getElementById("navPanel").inert)), JSON.stringify(a));
  await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  a = await active(page);
  check("Esc closes the drawer and returns focus to its opener", a.id === "navReopen" && (await page.evaluate(() => !document.getElementById("navPanel").classList.contains("mobile-open"))), a.id);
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
