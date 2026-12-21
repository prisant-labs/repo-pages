/* Settings behavior checks that run inside the viewer page.
   Open any Markdown file in the built site, then run this whole file in the page
   (a browser tool's evaluate, or the DevTools console). If you load it from a path
   instead, read window.rpChecksResult afterwards. It takes no screenshots, gives one
   short JSON string and restores your settings when it finishes.
   Failure names use the terms in docs/settings-spec.md. A "skip" means the repo has no suitable example. */
window.rpChecks = async function rpChecks() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const res = { pass: 0, fail: [], skip: [] };
  const check = (name, ok, detail) => { if (ok) res.pass++; else res.fail.push(detail === undefined ? name : `${name}: ${detail}`); };
  const skip = name => res.skip.push(name);
  const q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
  const px = (el, p = "fontSize") => parseFloat(getComputedStyle(el)[p]);
  // Settings docks or opens as the popover, by the width of the page area. These checks mean the same in both forms unless they say otherwise.
  const settingsOpen = () => q("#settingsDialog").getClientRects().length > 0;
  const settingsTabTo = name => { const t = q("#stab-" + name); if (t) t.click(); };
  if (typeof PREFS === "undefined" || typeof applyPrefs !== "function") return JSON.stringify({ pass: 0, fail: ["update not applied: PREFS or applyPrefs is missing"], skip: [] });

  // Keep everything so the reader's page is left as it was
  const saved = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith("rp.")).map(k => [k, localStorage.getItem(k)]));
  const savedPrefs = { ...PREFS }, savedOpen = new Set(state.open);
  const savedView = state.view, savedHash = location.hash, savedCommits = COMMITS;
  const setPrefs = o => { Object.assign(PREFS, o); applyPrefs(); };
  const defaults = Object.fromEntries(Object.entries(PREF_SPEC).map(([k, s]) => [k, s[2]]));
  const hasHover = el => el.matches(":hover");

  try {
    Object.assign(PREFS, defaults); applyTheme(); state.view = "folders"; setPrefs({});
    DIRS.forEach(d => state.open.add(d)); renderSidebar();

    // Layout and registry
    check("footer order", [...q(".nav-footer").children].map(e => e.id || e.className).join() === "settingsBtn,buildStamp,themeToggle");
    const want = { theme: "system", uiScale: 1, treeScale: 1, indent: "default", indentCustom: 1.25, density: "default", sort: "name", guideLines: true, zebra: false, zebraSpan: "full", zebraStrength: "medium", folderIcons: false, iconStyle: "filled", iconColor: "accent", typeBadges: true, folderCounts: true, wrapNames: false, reveal: true, defaultTab: "folders", recentDays: 0, singleKeys: true, mapColor: "type", mapScale: "sqrt", mdTextScale: 1, mdWidth: "normal", mdTheme: "match" };
    check("defaults", JSON.stringify(Object.keys(want).map(k => defaults[k])) === JSON.stringify(Object.values(want)), Object.keys(want).filter(k => defaults[k] !== want[k]).join());
    const bad = { uiScale: "huge", zebra: "yes", recentDays: 12, defaultTab: "nope", iconColor: "amber", theme: "blue", indentCustom: 99, singleKeys: "off", mapColor: "blue", mapScale: "log", mdTextScale: 1.1, mdWidth: "wide", mdTheme: "sepia" };
    check("stored values validated", Object.entries(bad).every(([k, v]) => PREF_SPEC[k] && !PREF_SPEC[k][1](v)), Object.keys(bad).filter(k => !PREF_SPEC[k] || PREF_SPEC[k][1](bad[k])).join());
    // The three document settings are registry entries, under the storage keys and values they have always used.
    const docKeys = { mdTextScale: ["rp.md.textScale", [0.8, 1, 1.2, 1.5]], mdWidth: ["rp.md.width", ["narrow", "normal", "full"]], mdTheme: ["rp.md.theme", ["match", "light", "dark"]] };
    check("the document settings are registry entries with unchanged keys", Object.entries(docKeys).every(([k, [key, vals]]) => PREF_SPEC[k] && PREF_SPEC[k][0] === key && vals.every(v => PREF_SPEC[k][1](v))),
      Object.keys(docKeys).filter(k => !PREF_SPEC[k] || PREF_SPEC[k][0] !== docKeys[k][0]).join() || "a stored value is rejected");

    // Tree geometry at every size, icons on and off
    let geoBad = [], geoSeen = false;
    const rootPx = px(document.documentElement);
    for (const [indent, indentCustom, rem] of [["default", 2, 1], ["compact", 2, 0.7], ["custom", 0.5, 0.5], ["custom", 2, 2], ["custom", 4, 4]]) for (const treeScale of TEXT_SIZES) for (const folderIcons of [false, true]) for (const typeBadges of [true, false]) {
      setPrefs({ indent, indentCustom, treeScale, folderIcons, typeBadges });
      const lists = qa("#navView .tree-children:not(.closed)").filter(k => k.previousElementSibling);
      const list = lists[0], chev = list && list.previousElementSibling.querySelector(".chev").getBoundingClientRect();
      if (list) { const d = list.getBoundingClientRect().left - (chev.left + chev.width / 2); if (Math.abs(d) > 0.6) geoBad.push(`line ${indent}/${indentCustom}/${treeScale}/${folderIcons} ${d.toFixed(1)}px`); }
      if (list) { // one level down starts one indent to the right, plus the guide line's 1px border
        const row = list.querySelector(":scope > .tree-folder, :scope > .tree-file"), step = row.getBoundingClientRect().left - list.previousElementSibling.getBoundingClientRect().left;
        if (Math.abs(step - (rem * rootPx + 1)) > 1.5) geoBad.push(`indent ${indent}/${indentCustom}/${treeScale} ${step.toFixed(1)}px`);
      }
      const mixed = lists.find(k => k.querySelector(":scope > .tree-file") && k.querySelector(":scope > .tree-folder"));
      if (mixed) { // a file row's first item, its badge or else its name, starts under the chevron of a folder at the same depth
        geoSeen = true;
        const chevAt = mixed.querySelector(":scope > .tree-folder .chev").getBoundingClientRect().left;
        const first = [...mixed.querySelector(":scope > .tree-file").children].find(el => getComputedStyle(el).display !== "none");
        const d = first.getBoundingClientRect().left - chevAt;
        if (Math.abs(d) > 2) geoBad.push(`file content ${indent}/${indentCustom}/${treeScale}/icons ${folderIcons}/badges ${typeBadges} ${d.toFixed(1)}px`);
      }
    }
    check("tree geometry", !geoBad.length, geoBad.slice(0, 3).join("; ")); if (!geoSeen) skip("file row alignment: no folder holds both files and folders");
    setPrefs({ indent: "default", indentCustom: 2, treeScale: 1, folderIcons: false, typeBadges: true });

    // Guide lines must be visible, not only present, in both themes and on stripes
    const channels = c => c.match(/[\d.]+/g).map(Number);
    const luminance = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const guideList = () => q("#navView .tree-children:not(.closed)");
    for (const theme of ["light", "dark"]) {
      PREFS.theme = theme; applyTheme(); setPrefs({ guideLines: true });
      const line = channels(getComputedStyle(guideList()).borderLeftColor), plain = channels(getComputedStyle(q("#navPanel")).backgroundColor);
      const stripe = channels(getComputedStyle(document.documentElement).getPropertyValue("--zebra-strong")), onStripe = plain.map((c, i) => c + (stripe[i] - c) * stripe[3]);
      check(`guide lines are visible in ${theme}`, contrast(line, plain) >= 2, contrast(line, plain).toFixed(2));
      check(`guide lines are visible on stripes in ${theme}`, contrast(line, onStripe) >= 2, contrast(line, onStripe).toFixed(2));
      setPrefs({ guideLines: false });
      check(`guide lines turn off in ${theme}`, getComputedStyle(guideList()).borderLeftColor === "rgba(0, 0, 0, 0)");
    }
    Object.assign(PREFS, { theme: "system", guideLines: true }); applyTheme(); setPrefs({});

    // Text scales stay in their own areas
    const crumb = q(".breadcrumb"), file = q("#navView .tree-file"), body = q(".md-body");
    const base = { crumb: px(crumb), file: px(file), body: body && px(body) };
    setPrefs({ uiScale: 1.25 });
    check("interface text scales header", Math.abs(px(crumb) / base.crumb - 1.25) < 0.02);
    check("interface text leaves tree alone", Math.abs(px(q("#navView .tree-file")) - base.file) < 0.01);
    if (body) check("interface text leaves document alone", Math.abs(px(q(".md-body")) - base.body) < 0.01); else skip("document text: open a Markdown file");
    const clipped = qa(".nav-tab").filter(t => t.scrollWidth > t.clientWidth).map(t => t.textContent);
    check("tabs fit at XL", !clipped.length, clipped.join());
    setPrefs({ uiScale: 1, treeScale: 1.25 });
    check("tree text scales rows", Math.abs(px(q("#navView .tree-file")) / base.file - 1.25) < 0.02);
    check("tree text leaves header alone", Math.abs(px(crumb) - base.crumb) < 0.01);
    setPrefs({ treeScale: 1 });

    // Interface text reaches the palette and the badges in the header and menus, but not page content
    const contentBadge = document.createElement("div"); contentBadge.innerHTML = tbadge(FILES[0]); document.body.appendChild(contentBadge);
    const interfaceSizes = () => {
      openPalette("");
      const sizes = { "palette name": px(q(".palette .recent-name")), "palette path": px(q(".palette .recent-path")), "palette heading": px(q(".palette .group-head")), "palette badge": px(q(".palette .tbadge")) };
      closePalette();
      const headerBadge = q("#headerRow2 .tbadge"); if (headerBadge) sizes["header badge"] = px(headerBadge);
      openMenu(q(".crumb"), folderMenu("")); const menuBadge = q(".menu .tbadge"); if (menuBadge) sizes["menu badge"] = px(menuBadge); closeMenu();
      return sizes;
    };
    const smallSizes = interfaceSizes(), contentSize = px(contentBadge.firstChild);
    setPrefs({ uiScale: 1.25 });
    const largeSizes = interfaceSizes();
    Object.keys(smallSizes).forEach(name => check(`interface text scales ${name}`, Math.abs(largeSizes[name] / smallSizes[name] - 1.25) < 0.02, `${smallSizes[name]} to ${largeSizes[name]}`));
    check("interface text leaves page badges alone", Math.abs(px(contentBadge.firstChild) - contentSize) < 0.01);
    if (!("header badge" in smallSizes && "menu badge" in smallSizes)) skip("interface badges: the header or menu showed no badge");
    contentBadge.remove(); setPrefs({ uiScale: 1 });

    // Stripes, in both spans and strengths
    for (const zebraSpan of ["full", "indent"]) for (const zebraStrength of ["subtle", "medium"]) {
      setPrefs({ zebra: true, zebraSpan, zebraStrength });
      const label = `${zebraSpan}/${zebraStrength}`, rows = qa("#navView .tree-folder, #navView .tree-file");
      check(`stripes alternate ${label}`, rows.every((r, i) => r.classList.contains("z-odd") === (i % 2 === 1)));
      const row = rows.find(r => r.classList.contains("z-odd") && !r.classList.contains("active") && !hasHover(r));
      if (!row) { skip("stripes: too few rows"); continue; }
      const layer = getComputedStyle(row, "::before"), rowBg = getComputedStyle(row).backgroundColor;
      check(`stripe is a separate layer ${label}`, layer.content !== "none" && layer.backgroundColor !== "rgba(0, 0, 0, 0)" && rowBg === "rgba(0, 0, 0, 0)", `row background ${rowBg}`);
      check(`stripe span ${label}`, (parseFloat(layer.left) < -100) === (zebraSpan === "full"));
    }
    const act = q("#navView .tree-file.active");
    if (act) check("selected row keeps its color on stripes", getComputedStyle(act).backgroundColor !== "rgba(0, 0, 0, 0)"); else skip("selected row: open a file in the tree");
    const groupsRestart = headClass => {
      const heads = qa(`#navView ${headClass}`);
      return { count: heads.length, ok: heads.every(h => { let i = 0, ok = true; for (let r = h.nextElementSibling; r && r.classList.contains("recent-item"); r = r.nextElementSibling) if (r.classList.contains("z-odd") !== (i++ % 2 === 1)) ok = false; return ok; }) };
    };
    for (const [view, headClass] of [["updated", ".commit-head"], ["authors", ".group-head"]]) {
      state.view = view; renderSidebar();
      const groups = groupsRestart(headClass);
      if (groups.count > 1) check(`stripes restart at each group in ${view}`, groups.ok); else skip(`stripe groups: ${view} has one group`);
    }
    state.view = "folders"; renderSidebar();
    setPrefs({ zebra: false });

    // Folder icons
    setPrefs({ folderIcons: true });
    const openRow = q("#navView .tree-folder.open");
    if (openRow) {
      const shown = c => getComputedStyle(openRow.querySelector(c)).display !== "none";
      check("open folder shows the open icon", shown(".ficon.is-open") && !shown(".ficon.is-closed"));
      check("filled icon by default", !!openRow.querySelector(".ficon.filled"));
      check("accent icon by default", getComputedStyle(openRow.querySelector(".ficon.is-open")).color === getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || q("#navPanel").classList.contains("icon-accent"));
    } else skip("folder icons: no open folder");
    setPrefs({ folderIcons: false });
    check("no icons when off", !q("#navView .ficon"));

    // Density, badges, counts, wrapping
    const pad = () => px(q("#navView .tree-file"), "paddingTop");
    const defPad = pad(); setPrefs({ density: "comfortable" }); const big = pad(); setPrefs({ density: "compact" }); const small = pad(); setPrefs({ density: "default" });
    check("row density", small < defPad && defPad < big, `${small}/${defPad}/${big}`);
    setPrefs({ typeBadges: false, folderCounts: false });
    check("badges and counts hide", getComputedStyle(q("#navView .tbadge")).display === "none" && getComputedStyle(q("#navView .count-badge")).display === "none");
    setPrefs({ typeBadges: true, folderCounts: true, wrapNames: true });
    check("wrapped names keep a minimum width", px(q("#navView .tree-name"), "minWidth") > 40 && getComputedStyle(q("#navView .tree-file")).whiteSpace === "normal");
    setPrefs({ wrapNames: false });

    // Sort follows into the arrows
    const dir = Object.values(FILES.reduce((m, f) => ((m[f.dir] = m[f.dir] || []).push(f), m), {})).find(l => new Set(l.map(fileTime)).size > 1);
    if (dir) {
      PREFS.sort = "updated"; const times = siblings(dir[0]).map(fileTime);
      check("recently updated sorts newest first", times.every((t, i) => !i || times[i - 1] >= t));
      PREFS.sort = "name"; const names = siblings(dir[0]).map(f => f.name);
      check("name sort", names.every((n, i) => !i || names[i - 1].localeCompare(n) <= 0));
    } else skip("sort: no folder with different file dates");
    const newestFirst = list => list.every((t, i) => !i || list[i - 1] >= t);
    const subDir = Object.values(FILES.reduce((m, f) => ((m[f.dir] = m[f.dir] || []).push(f), m), {})).find(l => l[0].dir && new Set(l.map(fileTime)).size > 1);
    if (subDir) {
      const path = subDir[0].dir, box = document.createElement("div");
      const timesIn = html => { box.innerHTML = html; return [...box.querySelectorAll("[data-file]")].map(el => fileTime(BY_PATH[el.dataset.file])); };
      PREFS.sort = "updated";
      check("breadcrumb menu follows Recently updated", newestFirst(timesIn(folderMenu(path))));
      check("folder page follows Recently updated", newestFirst(timesIn(renderFolder(path))));
      box.innerHTML = folderMenu("");
      check("breadcrumb menu sorts folders by newest file", newestFirst([...box.querySelectorAll("[data-folder]")].map(el => newestUnder(el.dataset.folder))));
      PREFS.sort = "name";
      box.innerHTML = folderMenu(path);
      const menuNames = [...box.querySelectorAll("[data-file] .tree-name")].map(el => el.textContent);
      check("breadcrumb menu follows Name", menuNames.every((n, i) => !i || menuNames[i - 1].localeCompare(n) <= 0));

      // Changing Sort redraws a folder page that is already open
      location.hash = "#/f/" + path; await wait(250);
      q("#settingsBtn").click(); await wait(100);
      settingsTabTo("sidebar"); q('#settingsBody [data-pref="sort"][data-val="updated"]').click(); await wait(100);
      const onPage = qa("table.files tr[data-file]").map(el => fileTime(BY_PATH[el.dataset.file]));
      check("an open folder page re-sorts", onPage.length > 1 && newestFirst(onPage));
      q('#settingsBody [data-pref="sort"][data-val="name"]').click(); closeSettings();
      location.hash = savedHash || "#/"; await wait(250);
    } else skip("sort reach: no nested folder with different file dates");

    // Date windows must skip an old commit, not stop at it
    const listed = (view, days) => { state.view = view; PREFS.recentDays = days; renderSidebar(); return qa("#navView .recent-item").map(r => r.dataset.file).sort().join(); };
    const times = COMMITS.map(c => Date.parse(c.date) || 0), oldest = COMMITS[times.indexOf(Math.min(...times))];
    for (const days of [7, 30, 90]) {
      const inOrder = listed("updated", days);
      COMMITS = [oldest, ...savedCommits.filter(c => c !== oldest)];
      const shuffled = listed("updated", days);
      COMMITS = savedCommits;
      check(`${days} day window skips older commits`, inOrder === shuffled, "an old commit hid newer ones");
    }
    state.view = "folders"; PREFS.recentDays = 0; renderSidebar();

    // Theme
    PREFS.theme = "dark"; applyTheme(); check("dark theme attribute", document.documentElement.getAttribute("data-theme") === "dark");
    check("stripe token in dark", !!getComputedStyle(document.documentElement).getPropertyValue("--zebra-strong").trim());
    PREFS.theme = "system"; applyTheme(); check("system removes the attribute", !document.documentElement.hasAttribute("data-theme"));

    // Popover. A file panel this wide leaves too little page area to dock, so the gear opens the popover. It stays open
    // when the width goes back, so the checks below read it at the reader's own width.
    const rootStyle = document.documentElement.style, navWidthWas = rootStyle.getPropertyValue("--nav-width");
    rootStyle.setProperty("--nav-width", Math.max(200, window.innerWidth - 900) + "px"); await wait(60);
    q("#settingsBtn").click(); await wait(250);
    rootStyle.setProperty("--nav-width", navWidthWas || "300px"); await wait(60);
    const modal = q(".settings-modal").getBoundingClientRect(), panel = q("#navPanel").getBoundingClientRect();
    check("popover stays inside the panel", !!q("#navPanel #settingsDialog") && modal.top >= panel.top && modal.bottom <= panel.bottom && modal.left >= panel.left && modal.right <= panel.right, JSON.stringify([modal, panel]));
    {
      // Each tab holds its own settings, after an introduction: its sentence, the parts it changes and a map with parts lit.
      const want = {
        general: ["theme,uiScale,singleKeys", "The interface as a whole: its colors, the size of panel text, and single-key shortcuts.", "Whole window"],
        sidebar: ["treeScale,indent,density,guideLines,zebra,folderIcons,typeBadges,folderCounts,sort,wrapNames,reveal,defaultTab,recentDays", "The file panel: the folder tree, and the New, Updated, Authors and History lists. Each change shows as you make it.", "Folder tree,Lists"],
        documents: ["mdText,mdWidth,mdTheme", "How rendered Markdown reads. These match the Text, Width and Doc theme controls at the foot of every document.", "Documents"]
      };
      const bad = [], heights = new Set();
      for (const [name, [rows, sentence, changes]] of Object.entries(want)) {
        settingsTabTo(name);
        const first = q("#settingsBody").firstElementChild, p = first && first.querySelector("p");
        const got = [...new Set(qa("#settingsBody [data-pref], #settingsBody [data-toggle], #settingsBody [data-mdtext]").map(b => b.dataset.pref || b.dataset.toggle || "mdText"))].join();
        if (got !== rows) bad.push(`${name} holds ${got}`);
        if (!p || p.textContent !== sentence) bad.push(`${name} opens with ${p && p.textContent}`);
        if (!first || [...first.querySelectorAll("li")].map(l => l.textContent).join() !== changes) bad.push(`${name} changes list`);
        if (!first || !first.querySelector(".settings-map .lit") || !first.querySelector(".settings-map .wm-part:not(.lit)") && name !== "general") bad.push(`${name} map`);
        if (p) { // the last line of the sentence holds at least two words
          const r = document.createRange(), words = [], walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          for (let n; (n = walk.nextNode());) for (const m of n.data.matchAll(/\S+/g)) { r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const b = r.getClientRects(); words.push(Math.round(b[b.length - 1].bottom)); }
          if (words.filter(b => Math.abs(b - words[words.length - 1]) < 4).length < 2) bad.push(`${name} ends on one word`);
        }
        heights.add(Math.round(q("#settingsTabs") ? q("#settingsTabs").getBoundingClientRect().top : 0));
      }
      check("each Settings tab opens with its introduction and holds its own settings", !bad.length, bad.join("; "));
      check("the popover's tabs stay in place from tab to tab", heights.size === 1 && !heights.has(0), [...heights].join());
      const tabs = qa("#settingsTabs [role=tab]");
      settingsTabTo("general");
      check("the Settings tabs are a tab list with one Tab stop, and the body is the selected tab's panel", q("#settingsTabs") && q("#settingsTabs").getAttribute("role") === "tablist" && !!q("#settingsTabs").getAttribute("aria-label")
        && tabs.map(t => t.textContent).join() === "General,Sidebar,Documents" && tabs.map(t => t.tabIndex).join() === "0,-1,-1" && tabs.map(t => t.getAttribute("aria-selected")).join() === "true,false,false"
        && tabs.every(t => t.getAttribute("aria-controls") === "settingsBody") && q("#settingsBody").getAttribute("role") === "tabpanel" && q("#settingsBody").getAttribute("aria-labelledby") === "stab-general");
      // Firefox makes a scroller a Tab stop while it overflows, even when it holds controls, and the modal clips its ring.
      // CI runs Chromium, which never stops there, so this holds the attribute that keeps Firefox from stopping.
      check("the Settings body is never a Tab stop of its own", q("#settingsBody").getAttribute("tabindex") === "-1", q("#settingsBody").getAttribute("tabindex"));
      // Rendered Markdown keeps its classes and data attributes, so Settings must only ever touch its own tabs.
      const fake = document.createElement("button"); fake.className = "settings-tab"; fake.dataset.stab = "sidebar"; q(".md-body").append(fake);
      settingsTabTo("sidebar"); const touched = !q("#settingsTabs") || fake.hasAttribute("aria-selected") || fake.hasAttribute("tabindex"); fake.remove(); settingsTabTo("general");
      check("changing the Settings tab leaves a document's element with the same class alone", !touched);
      // The sidebar tabs and type filter are read once at boot, so a document's elements with the same classes must stay untouched.
      const fakeTab = document.createElement("button"); fakeTab.className = "nav-tab"; fakeTab.id = "fake-nav-tab"; fakeTab.dataset.view = "updated";
      const fakeFilter = document.createElement("button"); fakeFilter.className = "type-filter-btn"; fakeFilter.dataset.g = "md"; q(".md-body").append(fakeTab, fakeFilter);
      q("#tab-updated").click(); q("#tab-folders").click(); q('#tab-updated').click();
      const labelled = q("#navView").getAttribute("aria-labelledby"), fakeFilterBefore = fakeFilter.outerHTML; q('.type-filter-btn[data-g="md"]').click(); // the first match is the sidebar's own button
      const navTouched = fakeTab.hasAttribute("aria-selected") || fakeTab.hasAttribute("tabindex") || fakeTab.classList.contains("active") || fakeFilter.hasAttribute("aria-pressed") || fakeFilter.classList.contains("active") || fakeFilter.outerHTML !== fakeFilterBefore;
      fakeTab.remove(); fakeFilter.remove(); q("#tab-folders").click(); q('.type-filter-btn[data-g="all"]').click();
      check("changing the sidebar tab or type filter leaves a document's elements with the same classes alone", !navTouched && labelled === "tab-updated", `${navTouched} ${labelled}`);
      check("the popover offers no Dock button", !!q("#settingsDockBtn") && !q("#settingsDockBtn").getClientRects().length);
      settingsTabTo("sidebar");
      check("a tab takes focus when it is pressed", document.activeElement.id === "stab-sidebar", document.activeElement.id);
    }
    {
      // Groups (S-03 part 1). Closed groups are remembered state, so every check here leaves the set and its storage as it found them.
      // A check that throws counts as one failure with its own name, so a viewer without groups fails each of them and not the run.
      const grp = (name, fn) => { try { const r = fn(); check(name, r.ok, JSON.stringify(r.got)); } catch (e) { check(name, false, e.message.split("\n")[0]); } };
      const clearClosed = () => { if (typeof closedGroups !== "undefined") closedGroups.clear(); localStorage.removeItem(KEYS.settingsClosed); };
      const header = id => q(`#settingsBody [data-group="${id}"]`);
      const tabTo = name => { settingsTabTo(name); return q("#settingsBody"); };
      const label = el => (el.querySelector(".settings-label, .settings-toggle-name") || {}).textContent;
      const controlsIn = el => [...new Set([...el.querySelectorAll("[data-pref], [data-toggle], [data-mdtext]")].map(b => b.dataset.pref || b.dataset.toggle || "mdText"))].join();
      clearClosed();
      try {
        // Quick look heads the Sidebar's groups. Its buttons set other settings, so it holds no setting of its own.
        const groups = { general: "Look:theme,uiScale|Keyboard:singleKeys", sidebar: "Quick look:|Text and spacing:treeScale,indent,density|Lines and stripes:guideLines,zebra|Icons and badges:folderIcons,typeBadges,folderCounts|Order and names:sort,wrapNames,reveal|Lists:defaultTab,recentDays", documents: "" };
        grp("each Settings tab holds its groups and their settings, in order", () => {
          const got = Object.keys(groups).map(t => { tabTo(t); return qa("#settingsBody .settings-group").map(g => `${g.querySelector(".settings-group-title").textContent}:${controlsIn(g.querySelector(".settings-group-body"))}`).join("|"); });
          return { ok: got.join("\n") === Object.values(groups).join("\n"), got };
        });
        grp("every setting in the registry but the map's two sets one Settings row, and every row sits in one group", () => {
          const used = Object.values(SETTING_ITEMS).flatMap(i => i.keys), want = Object.keys(PREF_SPEC).filter(k => !k.startsWith("map")).sort();
          const placed = Object.values(SETTINGS_TABS).flatMap(t => t.groups.flatMap(g => g.items)).sort(), rows = Object.keys(SETTING_ITEMS).sort();
          return { ok: used.slice().sort().join() === want.join() && placed.join() === rows.join(), got: [used.length, want.length, placed.length, rows.length] };
        });
        grp("a group header is a button that names its group, controls the group's body, and the body is a group named by the title", () => {
          tabTo("sidebar"); const h = header("text"), body = h && q("#settingsBody #" + h.getAttribute("aria-controls")), name = body && q("#" + body.getAttribute("aria-labelledby"));
          return { ok: !!h && h.tagName === "BUTTON" && h.textContent.startsWith("Text and spacing") && !!body && body.getAttribute("role") === "group" && !!name && name.textContent === "Text and spacing" && h.getAttribute("aria-expanded") === "true" && !body.hidden, got: [h && h.tagName, h && h.textContent, !!body, name && name.textContent] };
        });
        grp("pressing a group header hides and shows its settings, sets aria-expanded to match, and keeps focus on the header", () => {
          tabTo("sidebar"); const got = [];
          for (const want of [false, true]) {
            const h = header("text"); h.focus(); h.click(); const now = header("text"), row = q('#settingsBody [data-pref="treeScale"]'), body = q("#settingsBody #" + now.getAttribute("aria-controls"));
            got.push([now.getAttribute("aria-expanded"), body.hidden, row.getClientRects().length > 0, document.activeElement === now]);
            if (now.getAttribute("aria-expanded") !== String(want) || body.hidden === want || (row.getClientRects().length > 0) !== want || document.activeElement !== now) return { ok: false, got };
          }
          return { ok: true, got };
        });
        grp("closing a group saves its name under rp.settings.closed, and Reset all leaves it closed and saved", () => {
          tabTo("sidebar"); header("lines").click();
          const saved = () => localStorage.getItem("rp.settings.closed"), first = saved(), again = typeof loadClosedGroups === "function" ? [...loadClosedGroups()].join() : "";
          q("#settingsReset").click();
          const h = header("lines"), after = saved(); header("lines").click();
          return { ok: first === '["lines"]' && again === "lines" && !!h && h.getAttribute("aria-expanded") === "false" && after === '["lines"]' && saved() === "[]" && KEYS.settingsClosed === "rp.settings.closed" && !Object.values(PREF_SPEC).some(s => s[0] === KEYS.settingsClosed), got: [first, again, after, saved()] };
        });
        grp("a stored list of closed groups is validated on load: unknown names, the headerless Documents group and other shapes of value are dropped", () => {
          const table = [["x", ""], ["{}", ""], ["[1]", ""], ["null", ""], ['"text"', ""], ['["__proto__","constructor","toString"]', ""], ['["reading"]', ""], ['["text","nope"]', "text"], ['["lines","lines",7,"icons"]', "lines,icons"]], bad = [];
          for (const [raw, want] of table) { localStorage.setItem(KEYS.settingsClosed, raw); const got = [...loadClosedGroups()].join(); if (got !== want) bad.push(`${raw} gave "${got}", not "${want}"`); }
          return { ok: !bad.length, got: bad };
        });
        grp("a closed group's header shows its settings' values on one line, separated by middle dots, and an open group's does not", () => {
          tabTo("sidebar"); const open = q("#settingsBody .settings-group-sum"); header("text").click(); header("lines").click(); header("icons").click();
          const sums = id => { const s = header(id).querySelector(".settings-group-sum"); return s && s.textContent; }, got = [sums("text"), sums("lines"), sums("icons")];
          setPrefs({ treeScale: 1.25, indent: "compact", density: "comfortable", guideLines: false, zebra: false }); refreshSettings();
          const changed = [sums("text"), sums("lines")];
          setPrefs({ guideLines: true, zebra: true, typeBadges: false, folderCounts: false, folderIcons: true }); refreshSettings();
          const more = [sums("lines"), sums("icons")];
          setPrefs({ treeScale: 1, indent: "default", density: "default", guideLines: true, zebra: false, typeBadges: true, folderCounts: true, folderIcons: false }); clearClosed(); refreshSettings();
          return { ok: !open && got.join() === "Text M \u00b7 Default indent \u00b7 Default rows,Guide lines,Badges \u00b7 Counts" && changed.join() === "Text XL \u00b7 Compact indent \u00b7 Comfortable rows,All off" && more.join() === "Guide lines \u00b7 Stripes,Folder icons", got: [open && open.textContent, got, changed, more] };
        });
        grp("the Documents tab shows Text size, Width and Doc theme directly under its introduction, with no group header", () => {
          const withHeaders = [tabTo("general"), tabTo("sidebar")].every(b => b.querySelector(".settings-group-btn")), body = tabTo("documents"), rows = body.children[1];
          return { ok: withHeaders && !body.querySelector(".settings-group-btn, .settings-group") && !!rows && rows.classList.contains("settings-rows") && [...rows.querySelectorAll(".settings-label")].map(e => e.textContent).join() === "Text size,Width,Doc theme", got: [withHeaders, body.children.length, rows && rows.className] };
        });
        grp("Theme, Doc theme, Width and Sort options have an icon before the word, hidden from screen readers, and no other option row has one", () => {
          const icons = { general: ["theme"], sidebar: ["sort"], documents: ["mdWidth", "mdTheme"] }, bad = []; let n = 0;
          for (const [tab, keys] of Object.entries(icons)) {
            const body = tabTo(tab); if (tab === "sidebar") { setPrefs({ zebra: true, folderIcons: true }); refreshSettings(); }
            for (const b of body.querySelectorAll("button")) {
              const svgs = b.querySelectorAll("svg"), k = b.dataset.pref;
              if (k && keys.includes(k)) { n++; if (svgs.length !== 1 || svgs[0].getAttribute("aria-hidden") !== "true" || b.firstElementChild !== svgs[0] || b.textContent.trim() !== SETTING_CHOICES[k].find(c => String(c[0]) === b.dataset.val)[1]) bad.push(`${k} ${b.dataset.val}`); }
              else if (svgs.length && !b.classList.contains("settings-group-btn")) bad.push(`${k || b.className} has an icon`);
            }
            if (tab === "sidebar") { setPrefs({ zebra: false, folderIcons: false }); refreshSettings(); }
          }
          return { ok: n === 11 && !bad.length, got: [n, bad] };
        });
        grp("on/off settings sit one per line in one column, and each one's sub-options follow it in its group, only while it is on", () => {
          tabTo("sidebar"); const bad = [], offSubs = qa("#settingsBody .settings-sub").length;
          setPrefs({ zebra: true, folderIcons: true }); refreshSettings();
          const sw = qa("#settingsBody .settings-toggle").map(e => e.getBoundingClientRect()), tops = sw.map(r => Math.round(r.top));
          if (new Set(tops).size !== tops.length || tops.some((t, i) => i && t <= tops[i - 1]) || new Set(sw.map(r => Math.round(r.left))).size !== 1) bad.push("not one per line in one column");
          for (const [k, sub] of [["zebra", "zebraSpan"], ["folderIcons", "iconStyle"]]) {
            const toggle = q(`#settingsBody [data-toggle="${k}"]`).closest(".settings-toggle-row"), box = q(`#settingsBody [data-pref="${sub}"]`).closest(".settings-sub"), above = box.previousElementSibling;
            if (box.parentElement !== toggle.parentElement || !toggle.parentElement.classList.contains("settings-group-body") || !(above === toggle || (above.classList.contains("settings-hint") && above.previousElementSibling === toggle))) bad.push(`${sub} is not directly under ${k}`);
            if (box.getBoundingClientRect().top < toggle.getBoundingClientRect().bottom) bad.push(`${sub} is not below ${k}`);
          }
          setPrefs({ zebra: false, folderIcons: false }); refreshSettings();
          const offAgain = qa("#settingsBody .settings-sub").length;
          return { ok: !offSubs && !offAgain && !bad.length && tops.length >= 6, got: [offSubs, offAgain, tops.length, bad] };
        });
        grp("a document's element that imitates a group header or its parts changes nothing in Settings, and Settings never reads it", () => {
          const md = q(".md-body"); if (!md) return { ok: true, got: "skipped: no Markdown open" };
          const made = [];
          const add = (tag, attrs, text) => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (text) e.textContent = text; md.append(e); made.push(e); return e; };
          const fakeBtn = add("button", { class: "settings-group-btn", "data-group": "text", "aria-expanded": "true", id: "sgroup-text-btn" }, "Fake"), fakeBody = add("div", { class: "settings-group-body", id: "sgroup-text" }, "fake body");
          add("span", { id: "sgroup-text-title", class: "settings-group-title" }, "Fake title");
          try {
            tabTo("sidebar"); const real = header("text"); real.click();
            const closed = header("text").getAttribute("aria-expanded") === "false" && closedGroups.has("text") && fakeBtn.getAttribute("aria-expanded") === "true" && !fakeBody.hidden && !fakeBtn.hasAttribute("aria-controls");
            const stored = localStorage.getItem(KEYS.settingsClosed); fakeBtn.click();
            const same = localStorage.getItem(KEYS.settingsClosed) === stored && closedGroups.size === 1 && header("text").getAttribute("aria-expanded") === "false" && qa("#settingsBody .settings-group-btn").length === 6;
            // A control inside Settings with a name that is no group, or no closable one, does nothing either.
            const odd = ["__proto__", "constructor", "reading", "nope"].map(n => { const b = document.createElement("button"); b.dataset.group = n; q("#settingsBody").append(b); b.click(); return closedGroups.size === 1 && localStorage.getItem(KEYS.settingsClosed) === stored; });
            return { ok: closed && same && odd.every(Boolean), got: [closed, same, odd] };
          } finally { made.forEach(e => e.remove()); clearClosed(); refreshSettings(); }
        });
        // Changed settings, resets and Quick look (S-03 part 2). Every check ends with the settings back at their defaults, through the real Reset all.
        const dotsIn = el => el.querySelectorAll(".settings-dot").length;
        const allDefaults = () => { q("#settingsReset").click(); };
        const tabsDots = () => ["general", "sidebar", "documents"].map(n => q("#stab-" + n).querySelector(".settings-dot") ? n : "").filter(Boolean).join();
        const ctrlOf = k => q(`#settingsBody [data-pref="${k}"], #settingsBody [data-toggle="${k}"]`) || (k === "mdTextScale" ? q("#settingsBody [data-mdtext]") : null);
        const pick = k => { const [, ok, def] = PREF_SPEC[k]; return [true, false, "light", "dark", "compact", "comfortable", "updated", "indent", "subtle", "outline", "muted", "authors", 7, 1.2, 1.25, "narrow", "full", "match", "name"].find(v => v !== def && ok(v)); };
        grp("at the defaults no dot, group Reset or tab reset shows, and Balanced is the look that is pressed", () => {
          allDefaults();
          const got = ["general", "sidebar", "documents"].map(t => { tabTo(t); return [dotsIn(q("#settingsDialog")), qa("#settingsBody .settings-group-reset").length, q("#settingsResetTab").hidden, q("#settingsResetTab").getClientRects().length]; });
          return { ok: got.every(g => g.join() === "0,0,true,0") && qa("#settingsTabs [role=tab]").map(t => t.textContent).join() === "General,Sidebar,Documents" && q("#settingsReset").textContent === "Reset all", got };
        });
        grp("a changed setting shows a dot on its row, its group header and its tab, each with words for a screen reader, and nothing else shows one", () => {
          setPrefs({ density: "comfortable" }); tabTo("sidebar");
          const row = q('#settingsBody [data-pref="density"]').closest(".settings-row"), track = row.querySelector(".indent-track"), hdr = header("text"), tab = q("#stab-sidebar");
          const others = ["looks", "lines", "icons", "order", "lists"].filter(id => header(id).querySelector(".settings-dot")).join();
          const info = { row: !!row.querySelector(".settings-label .settings-dot[aria-hidden=true]"), rowName: q("#" + track.getAttribute("aria-labelledby")).textContent, head: !!hdr.querySelector(".settings-dot[aria-hidden=true]"), headName: hdr.textContent, tab: !!tab.querySelector(".settings-dot[aria-hidden=true]"), tabName: tab.textContent, others, otherTabs: tabsDots(), total: dotsIn(q("#settingsDialog")), titled: qa("#settingsDialog .settings-dot[title]").length };
          allDefaults();
          return { ok: info.row && info.rowName === "Row density (changed)" && info.head && info.headName === "Text and spacing (changed)" && info.tab && info.tabName === "Sidebar (changed)" && !info.others && info.otherTabs === "sidebar" && info.total === 3 && !info.titled, got: info };
        });
        grp("every setting that has a row shows its dot on that row, its group header and its tab when it differs, with the footer's count on a tab with no header", () => {
          const bad = [], names = { general: "General", sidebar: "Sidebar", documents: "Documents" };
          for (const [tabName, tab] of Object.entries(SETTINGS_TABS)) for (const g of tab.groups) for (const item of g.items) {
            const it = SETTING_ITEMS[item]; if (!it.keys.length) continue;
            const k = it.keys[0], v = pick(k); if (v === undefined) { bad.push(k + " has no other value"); continue; }
            setPrefs({ [k]: v }); tabTo(tabName);
            const c = ctrlOf(k), row = c && c.closest(".settings-row, .settings-toggle-row"), dot = row && row.querySelector(".settings-label .settings-dot, .settings-toggle-name .settings-dot");
            if (!dot) bad.push(`${k}: no dot on its row`);
            if (tab.groups.length > 1) { if (!header(g.id).querySelector(".settings-dot") || !q(`#settingsBody [data-reset-group="${g.id}"]`)) bad.push(`${k}: header`); }
            else if (q("#settingsResetTab").hidden || q("#settingsResetTab").textContent !== `Reset ${names[tabName]} (1)`) bad.push(`${k}: footer says ${q("#settingsResetTab").textContent}`);
            if (!q("#stab-" + tabName).querySelector(".settings-dot") || tabsDots() !== tabName) bad.push(`${k}: tab dots ${tabsDots()}`);
            setPrefs({ [k]: defaults[k] }); tabTo(tabName);
          }
          allDefaults();
          return { ok: !bad.length, got: bad };
        });
        grp("a sub-option's row shows its own dot, its setting's row shows one too, and a value left behind by a switch that is off shows none", () => {
          const bad = [], subs = [["zebra", "zebraSpan"], ["zebra", "zebraStrength"], ["folderIcons", "iconStyle"], ["folderIcons", "iconColor"]];
          for (const [parent, k] of subs) {
            setPrefs({ [parent]: true, [k]: pick(k) }); tabTo("sidebar");
            const sub = q(`#settingsBody [data-pref="${k}"]`).closest(".settings-row"), main = q(`#settingsBody [data-toggle="${parent}"]`).closest(".settings-toggle-row");
            if (!sub.querySelector(".settings-label .settings-dot")) bad.push(`${k}: no dot on its row`);
            setPrefs({ [parent]: defaults[parent] }); tabTo("sidebar");
            const hidden = dotsIn(q("#settingsDialog")); if (hidden) bad.push(`${k}: ${hidden} dots while ${parent} is off`);
            allDefaults();
          }
          setPrefs({ zebra: true }); tabTo("sidebar");
          const plain = q('#settingsBody [data-toggle="zebra"]').closest(".settings-toggle-row").querySelector(".settings-dot"), subDots = qa("#settingsBody .settings-sub .settings-dot").length;
          setPrefs({ zebraSpan: "indent" }); tabTo("sidebar");
          const main = q('#settingsBody [data-toggle="zebra"]').closest(".settings-toggle-row").querySelector(".settings-dot"), subOnly = qa("#settingsBody .settings-sub .settings-dot").length;
          setPrefs({ zebra: false, zebraSpan: "full", indent: "default", indentCustom: 2 }); tabTo("sidebar");
          const custom = dotsIn(q("#settingsDialog"));
          allDefaults();
          return { ok: !bad.length && !!plain && subDots === 0 && !!main && subOnly === 1 && custom === 0, got: [bad, !!plain, subDots, !!main, subOnly, custom] };
        });
        grp("the defaults the dots compare with come from the registry", () => {
          const was = PREF_SPEC.density[2], was2 = PREF_SPEC.mdWidth[2]; let on, onDocs;
          try { PREF_SPEC.density[2] = "compact"; PREF_SPEC.mdWidth[2] = "full"; tabTo("sidebar"); on = !!ctrlOf("density").closest(".settings-row").querySelector(".settings-dot"); tabTo("documents"); onDocs = !!ctrlOf("mdWidth").closest(".settings-row").querySelector(".settings-dot"); }
          finally { PREF_SPEC.density[2] = was; PREF_SPEC.mdWidth[2] = was2; tabTo("sidebar"); }
          return { ok: on && onDocs && !dotsIn(q("#settingsDialog")), got: [on, onDocs] };
        });
        grp("Reset in a changed group's header restores only that group, keeps focus on the header, and leaves other groups and the remembered state alone", () => {
          setPrefs({ treeScale: 1.25, indent: "compact", density: "comfortable", zebra: true, zebraSpan: "indent" }); tabTo("sidebar"); header("order").click();
          const reset = q('#settingsBody [data-reset-group="text"]'), head = header("text").closest(".settings-group-head");
          const placed = !!reset && reset.parentElement === head && !header("text").contains(reset) && reset.textContent === "Reset" && reset.getAttribute("aria-label") === "Reset Text and spacing" && qa("#settingsBody .settings-group-reset").length === 2;
          reset.focus(); reset.click();
          const after = { text: [PREFS.treeScale, PREFS.indent, PREFS.density].join(), lines: [PREFS.zebra, PREFS.zebraSpan].join(), focus: document.activeElement === header("text"), textReset: !!q('#settingsBody [data-reset-group="text"]'), linesReset: !!q('#settingsBody [data-reset-group="lines"]'), textDot: !!header("text").querySelector(".settings-dot"), linesDot: !!header("lines").querySelector(".settings-dot"), tab: tabsDots(), stored: [localStorage.getItem(PREF_SPEC.treeScale[0]), localStorage.getItem(PREF_SPEC.density[0])].join(), closed: [...closedGroups].join(), cssRow: getComputedStyle(document.documentElement).getPropertyValue("--tree-scale").trim() };
          allDefaults(); clearClosed();
          return { ok: placed && after.text === "1,default,default" && after.lines === "true,indent" && after.focus && !after.textReset && after.linesReset && !after.textDot && after.linesDot && after.tab === "sidebar" && after.stored === "1,\"default\"" && after.closed === "order" && after.cssRow === "1", got: [placed, after] };
        });
        grp("Reset in a closed group's header works from the closed header and leaves the group closed", () => {
          setPrefs({ guideLines: false }); tabTo("sidebar"); header("lines").click();
          const sum = header("lines").querySelector(".settings-group-sum").textContent, reset = q('#settingsBody [data-reset-group="lines"]');
          reset.focus(); reset.click();
          const h = header("lines"), got = [sum, h.getAttribute("aria-expanded"), h.querySelector(".settings-group-sum").textContent, document.activeElement === h, PREFS.guideLines];
          clearClosed(); allDefaults();
          return { ok: got.join() === "All off,false,Guide lines,true,true", got };
        });
        grp("Reset in Look restores its two settings and applies them, and leaves Single-key shortcuts and every other tab alone", () => {
          setPrefs({ uiScale: 1.25, treeScale: 1.1 }); PREFS.theme = "dark"; savePref("theme"); applyTheme(); PREFS.singleKeys = false; savePref("singleKeys"); tabTo("general");
          q('#settingsBody [data-reset-group="look"]').click();
          const got = [PREFS.theme, PREFS.uiScale, PREFS.singleKeys, PREFS.treeScale, getComputedStyle(document.documentElement).getPropertyValue("--ui-scale").trim(), document.documentElement.hasAttribute("data-theme"), !!q('#settingsBody [data-reset-group="keyboard"]'), !!q('#settingsBody [data-reset-group="look"]'), document.activeElement === header("look")];
          allDefaults();
          return { ok: got.join() === "system,1,false,1.1,1,false,true,false,true", got };
        });
        grp("a tab with no group headers shows 'Reset <tab name> (N)' in the footer only while N is above zero, and pressing it restores the tab, hides the button and moves focus to the tab", () => {
          tabTo("documents"); const none = q("#settingsResetTab").hidden;
          q('#settingsBody [data-pref="mdWidth"][data-val="full"]').click(); const one = q("#settingsResetTab").textContent + (q("#settingsResetTab").hidden ? " hidden" : "");
          const sidebar = (tabTo("sidebar"), q("#settingsResetTab").hidden), general = (tabTo("general"), q("#settingsResetTab").hidden), side2 = (tabTo("documents"), q("#settingsResetTab").hidden);
          PREFS.mdTextScale = 1.2; savePref("mdTextScale"); PREFS.mdTheme = "dark"; savePref("mdTheme"); applyMdReaderPrefs(); tabTo("documents");
          const three = q("#settingsResetTab").textContent, foot = q(".settings-modal-footer"), order = [...foot.children].filter(e => e.getClientRects().length).map(e => e.id).join();
          setPrefs({ density: "comfortable" }); tabTo("documents"); const keepsSidebar = q("#settingsResetTab").textContent;
          q("#settingsResetTab").focus(); q("#settingsResetTab").click();
          const got = { none, one, sidebar, general, side2, three, order, keepsSidebar, width: PREFS.mdWidth, text: PREFS.mdTextScale, theme: PREFS.mdTheme, attr: document.documentElement.getAttribute("data-md-width"), hidden: q("#settingsResetTab").hidden, focus: document.activeElement.id, density: PREFS.density, stored: localStorage.getItem(PREF_SPEC.mdWidth[0]), tabDots: tabsDots(), dots: dotsIn(q("#settingsBody")) };
          allDefaults();
          return { ok: none && one === "Reset Documents (1)" && sidebar && general && !side2 && three === "Reset Documents (3)" && order === "settingsResetTab,settingsReset" && keepsSidebar === "Reset Documents (3)" && got.width === "normal" && got.text === 1 && got.theme === "match" && got.attr === "normal" && got.hidden && got.focus === "stab-documents" && got.density === "comfortable" && got.stored === '"normal"' && got.tabDots === "sidebar" && !got.dots, got };
        });
        grp("Reset all resets every setting as it did, leaves the dock side and closed groups alone, and reads 'Reset all'", () => {
          setPrefs({ density: "compact", zebra: true }); PREFS.mdWidth = "full"; savePref("mdWidth"); PREFS.mapColor = "age"; savePref("mapColor"); const side = settingsSide; settingsSide = "right"; save(KEYS.settingsSide, "right"); tabTo("sidebar"); header("icons").click();
          const label = q("#settingsReset").textContent; let got;
          try {
            q("#settingsReset").click();
            got = { label, prefs: Object.keys(defaults).filter(k => PREFS[k] !== defaults[k]).join(), side: settingsSide + "/" + localStorage.getItem(KEYS.settingsSide), closed: localStorage.getItem(KEYS.settingsClosed), keys: !!KEYS.settingsSide && !Object.values(PREF_SPEC).some(s => s[0] === KEYS.settingsSide) };
          } finally { settingsSide = side; save(KEYS.settingsSide, side); clearClosed(); allDefaults(); }
          return { ok: got.label === "Reset all" && !got.prefs && got.side === 'right/"right"' && got.closed === '["icons"]' && got.keys, got };
        });
        grp("Quick look has Tidy, Balanced and Detailed, each sets its five settings and shows as pressed, and its group has no dot and no Reset", () => {
          const want = { tidy: "compact,compact,false,false,false", balanced: "default,default,false,false,true", detailed: "default,comfortable,true,true,true" }, bad = [], keys = ["indent", "density", "folderIcons", "zebra", "folderCounts"];
          tabTo("sidebar"); const names = qa('#settingsBody [data-look]').map(b => b.textContent + ":" + b.dataset.look).join();
          if (names !== "Tidy:tidy,Balanced:balanced,Detailed:detailed") bad.push(names);
          setPrefs({ treeScale: 1.1, guideLines: false, wrapNames: true });
          for (const look of ["tidy", "detailed", "balanced", "tidy"]) {
            const b = q(`#settingsBody [data-look="${look}"]`); b.focus(); b.click();
            const now = q(`#settingsBody [data-look="${look}"]`), pressed = qa("#settingsBody [data-look][aria-pressed=true]").map(x => x.dataset.look).join();
            if (keys.map(k => PREFS[k]).join() !== want[look]) bad.push(`${look} set ${keys.map(k => PREFS[k]).join()}`);
            if (pressed !== look || !now.classList.contains("selected") || document.activeElement !== now) bad.push(`${look}: pressed ${pressed}, focus ${document.activeElement.className}`);
            if ([PREFS.treeScale, PREFS.guideLines, PREFS.wrapNames].join() !== "1.1,false,true") bad.push(`${look} changed another setting`);
            if (header("looks").querySelector(".settings-dot") || q('#settingsBody [data-reset-group="looks"]')) bad.push(`${look}: Quick look has a dot or a Reset`);
            if (!/^Tight|^Default spacing|^Roomy/.test(q("#settingsBody .settings-row .settings-hint").textContent)) bad.push(`${look} hint ${q("#settingsBody .settings-row .settings-hint").textContent}`);
          }
          const panel = q("#navPanel");
          q('#settingsBody [data-look="detailed"]').click(); const applied = panel.classList.contains("zebra") && panel.classList.contains("folder-icons") && getComputedStyle(document.documentElement).getPropertyValue("--tree-row-py").trim() === ROW_PADDING.comfortable;
          if (!applied) bad.push("detailed did not reach the tree");
          const stored = Object.keys(localStorage).filter(k => /look/i.test(k)), isPref = Object.keys(PREF_SPEC).filter(k => /look/i.test(k));
          if (stored.length || isPref.length) bad.push("Quick look is stored: " + stored.concat(isPref));
          if (!Object.values(LOOKS).every(l => Object.entries(l.set).every(([k, v]) => PREF_SPEC[k][1](v)))) bad.push("a look holds a value the registry rejects");
          allDefaults();
          return { ok: !bad.length, got: bad };
        });
        grp("when no look matches the hint reads 'Your own mix', no button is pressed and a closed Quick look says so", () => {
          tabTo("sidebar"); const start = qa("#settingsBody [data-look][aria-pressed=true]").map(b => b.dataset.look).join();
          const cases = [{ density: "comfortable" }, { indent: "custom" }, { treeScale: 1.25 }, { zebra: true }, { folderCounts: false }], bad = [];
          for (const c of cases) {
            setPrefs(c); tabTo("sidebar"); const pressed = qa("#settingsBody [data-look][aria-pressed=true]").length, hint = q("#settingsBody .settings-row .settings-hint").textContent;
            if (c.treeScale) { if (pressed !== 1) bad.push("a setting outside the five unpressed Balanced"); }
            else if (pressed || !hint.startsWith("Your own mix")) bad.push(`${JSON.stringify(c)}: pressed ${pressed}, hint ${hint}`);
            allDefaults();
          }
          setPrefs({ density: "comfortable" }); tabTo("sidebar"); header("looks").click(); const sum = header("looks").querySelector(".settings-group-sum").textContent; clearClosed(); allDefaults();
          return { ok: start === "balanced" && !bad.length && sum === "Your own mix", got: [start, bad, sum] };
        });
        grp("a document's element or a stray control with a Quick look or Reset name changes nothing in Settings, and the footer's button is not read from the page", () => {
          const md = q(".md-body"), made = [], snap = () => JSON.stringify(PREFS) + localStorage.getItem(KEYS.settingsClosed);
          const add = (host, attrs, text) => { const e = document.createElement("button"); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); e.textContent = text; host.append(e); made.push(e); return e; };
          setPrefs({ density: "comfortable", zebra: true }); tabTo("sidebar"); const before = snap(); let got;
          const errors = [], note = e => errors.push(e.message); window.addEventListener("error", note);
          try {
            const bad = [];
            if (md) for (const attrs of [{ "data-look": "tidy" }, { "data-reset-group": "text" }, { id: "settingsResetTab", class: "settings-reset-tab" }]) { add(md, attrs, "Fake").click(); if (snap() !== before) bad.push("page " + JSON.stringify(attrs)); }
            for (const [attr, names] of [["data-look", ["__proto__", "constructor", "toString", "hasOwnProperty", "nope", ""]], ["data-reset-group", ["__proto__", "constructor", "toString", "reading", "looks", "nope", ""]], ["data-group", ["", "__proto__", "reading"]], ["data-toggle", ["", "__proto__", "constructor", "mapColor", "nope"]], ["data-pref", ["", "__proto__", "constructor", "nope"]]]) for (const n of names) {
              const b = add(q("#settingsBody"), { [attr]: n }, "x"); b.click(); if (snap() !== before) bad.push(`${attr}=${n}`);
            }
            // A page element with the footer button's id, placed before it in the document, must not take its place.
            const decoy = add(document.body, { id: "settingsResetTab", class: "settings-reset-tab" }, "Decoy"); document.body.prepend(decoy);
            PREFS.mdWidth = "full"; savePref("mdWidth"); tabTo("documents");
            if (settingsResetTab === decoy || settingsResetTab.textContent !== "Reset Documents (1)" || decoy.textContent !== "Decoy") bad.push("the footer button is read from the page");
            settingsResetTab.click(); if (PREFS.mdWidth !== "normal" || !settingsResetTab.hidden) bad.push("the footer button did not reset");
            if (errors.length) bad.push("page errors: " + errors.join(" | "));
            got = bad;
          } finally { window.removeEventListener("error", note); made.forEach(e => e.remove()); allDefaults(); }
          return { ok: !got.length, got };
        });
        grp("a document's element with the doc footer's class takes no clicks, no buttons and no focus, and the real footer still works", () => {
          allDefaults(); const real = q(".doc-page > .md-footer"); if (!real) return { ok: false, got: "no doc footer on this page" };
          const fake = document.createElement("div"); fake.className = "md-footer"; fake.dataset.full = "1"; q(".md-body").prepend(fake);
          const mk = attrs => { const b = document.createElement("button"); Object.entries(attrs).forEach(([k, v]) => { b.dataset[k] = v; }); b.textContent = "x"; fake.append(b); return b; };
          const snap = () => JSON.stringify([PREFS.mdWidth, PREFS.mdTheme, PREFS.mdTextScale, localStorage.getItem(KEYS.mdWidth), localStorage.getItem(KEYS.mdTheme), localStorage.getItem(KEYS.mdTextScale), document.documentElement.getAttribute("data-md-width")]);
          try {
            const before = snap(), made = [mk({ mdwidth: 'huge"]' }), mk({ mdwidth: "full" }), mk({ mdtheme: "dark" }), mk({ mdtext: "1" })], fakeHtml = fake.innerHTML, bad = [];
            made.forEach(b => b.click()); if (snap() !== before) bad.push("a fake button changed a setting: " + snap());
            const a = real.querySelector('[data-mdtext="1"]'); a.focus(); a.click();
            if (PREFS.mdTextScale !== 1.2) bad.push("the real A+ did not step: " + PREFS.mdTextScale);
            const inReal = document.activeElement && document.activeElement.closest(".md-footer") === real;
            if (!inReal) bad.push("focus left the real footer for " + (document.activeElement && (document.activeElement.className || document.activeElement.tagName)));
            if (fake.innerHTML !== fakeHtml) bad.push("the fake footer was filled in");
            return { ok: !bad.length, got: bad };
          } finally { fake.remove(); allDefaults(); }
        });
        grp("a document setting changed to a value outside its choices stays as it was", () => {
          allDefaults(); const before = JSON.stringify([PREFS.mdWidth, PREFS.mdTheme, PREFS.mdTextScale]);
          const results = ["huge", "__proto__", "constructor", ""].map(v => [changeDocPref("mdWidth", v), changeDocPref("mdTheme", v), changeDocPref("mdTextScale", v)].join());
          const after = JSON.stringify([PREFS.mdWidth, PREFS.mdTheme, PREFS.mdTextScale]), good = changeDocPref("mdWidth", "full");
          allDefaults();
          return { ok: before === after && results.every(r => r === "false,false,false") && good === true && PREFS.mdWidth === "normal", got: [before, after, results] };
        });
        grp("the Quick look card names its group once: no second group and no hidden label inside it", () => {
          allDefaults(); tabTo("sidebar"); const h = header("looks"), body = h && q("#settingsBody #" + h.getAttribute("aria-controls")), title = body && q("#" + body.getAttribute("aria-labelledby"));
          const inner = body ? body.querySelectorAll("[role=group], [aria-labelledby], .sr-only") : [];
          return { ok: !!body && body.getAttribute("role") === "group" && !!title && title.textContent === "Quick look" && !inner.length && qa("#settingsBody [data-look]").length === 3 && q("#settingsBody").textContent.split("Quick look").length === 2, got: [!!body, inner.length, title && title.textContent] };
        });
      } finally { clearClosed(); settingsTabTo("sidebar"); }
    }
    const oneLine = k => new Set(qa(`#settingsBody [data-pref="${k}"]`).map(b => b.offsetTop)).size === 1;
    check("Start on tab stays on one line", oneLine("defaultTab"));
    check("New and Updated show stays on one line", oneLine("recentDays"));
    check("sub-options hidden while toggles are off", !q('#settingsBody [data-pref="zebraSpan"]') && !q('#settingsBody [data-pref="iconStyle"]'));
    q('#settingsBody [data-toggle="zebra"]').click();
    check("sub-options shown when on", !!q('#settingsBody [data-pref="zebraSpan"]'));
    check("focus stays on the pressed control", document.activeElement.dataset.toggle === "zebra");
    settingsTabTo("documents"); q('#settingsBody [data-pref="mdWidth"][data-val="narrow"]').click();
    check("document width shared with the doc footer", document.documentElement.getAttribute("data-md-width") === "narrow");
    settingsTabTo("sidebar"); q('#settingsBody [data-toggle="zebra"]').click(); settingsTabTo("documents");
    // Document Text size is a stepper, A−, A+ and then the percent, over the doc footer's four steps.
    const stepper = q("#settingsBody .settings-stepper"), stepBtn = dir => q(`#settingsBody .settings-stepper [data-mdtext="${dir}"]`);
    const stepperText = () => stepper ? [...stepper.children].map(e => e.textContent).join() : "no stepper";
    check("Settings document text size reads A\u2212, A+, then the percent", stepperText() === "A\u2212,A+,100%", stepperText());
    if (stepper) {
      const label = q("#" + stepper.getAttribute("aria-labelledby"));
      check("the document text stepper is a group named Text size", stepper.getAttribute("role") === "group" && !!label && label.textContent === "Text size");
      check("the document text buttons are named and described by the percent", stepBtn(-1).getAttribute("aria-label") === "Smaller text" && stepBtn(1).getAttribute("aria-label") === "Larger text" && q("#" + stepBtn(1).getAttribute("aria-describedby")).textContent === "100%");
      const seen = [], footSeen = [], focusBad = [];
      for (const dir of [1, -1]) for (let i = 0; i < 6 && !stepBtn(dir).disabled; i++) {
        stepBtn(dir).click(); seen.push(PREFS.mdTextScale);
        const fp = q(".md-footer .md-text-pct"); footSeen.push(fp ? fp.textContent : "");
        // At an end the pressed button is disabled, so focus moves to the other one (AC-5); otherwise it stays.
        const a = document.activeElement, want = String(stepBtn(dir).disabled ? -dir : dir);
        if (!(a.closest && a.closest(".settings-stepper") && a.dataset.mdtext === want)) focusBad.push(`at ${PREFS.mdTextScale} focus is on ${a.dataset.mdtext || a.id || a.tagName}, not ${want}`);
      }
      check("focus stays on the pressed step button, and moves to the other one at an end", !focusBad.length, focusBad.join("; "));
      check("Settings document text steps through 80, 100, 120 and 150 percent", seen.join() === "1.2,1.5,1.2,1,0.8", seen.join());
      check("the Settings stepper ends are disabled", stepBtn(-1).disabled && !stepBtn(1).disabled);
      check("document text size applies at once", getComputedStyle(document.documentElement).getPropertyValue("--md-text-scale").trim() === "0.8");
      if (q(".md-footer")) check("document text size shared with the doc footer", footSeen.join() === "120%,150%,120%,100%,80%", footSeen.join());
    }
    const footerText = q(".md-footer .md-footer-group");
    if (footerText) {
      const order = [...footerText.children].map(e => e.textContent).join();
      check("the doc footer's Text group reads A\u2212, A+, then the percent", order === "Text,A\u2212,A+," + Math.round(PREFS.mdTextScale * 100) + "%", order);
      const fwd = q('.md-footer [data-mdtext="1"]'); if (!fwd.disabled) fwd.click();
      check("doc footer steps through the same sizes", PREFS.mdTextScale === 1 && !!stepBtn(1) && q("#settingsBody .settings-stepper .md-text-pct").textContent === "100%", String(PREFS.mdTextScale));
    } else skip("doc footer text size: open a Markdown file");
    q("#settingsReset").click();
    check("reset restores everything", Object.keys(defaults).every(k => PREFS[k] === defaults[k]) && getComputedStyle(document.documentElement).getPropertyValue("--md-text-scale").trim() === "1" && document.documentElement.getAttribute("data-md-width") === "normal");
    // Reset and an invalid stored value both read the document defaults from the registry alone (AC-7).
    if (PREF_SPEC.mdTextScale && PREF_SPEC.mdWidth && PREF_SPEC.mdTheme && typeof loadPref === "function") {
      const was = ["mdTextScale", "mdWidth", "mdTheme"].map(k => PREF_SPEC[k][2]);
      try {
        PREF_SPEC.mdTextScale[2] = 1.2; PREF_SPEC.mdWidth[2] = "full"; PREF_SPEC.mdTheme[2] = "dark";
        q("#settingsReset").click();
        const page = q(".doc-page"), got = { scale: PREFS.mdTextScale, width: PREFS.mdWidth, theme: PREFS.mdTheme, attr: document.documentElement.getAttribute("data-md-width"), stored: localStorage.getItem("rp.md.width"), dark: page ? page.classList.contains("doc-dark") : "no page" };
        check("Reset reads the document defaults from the registry", got.scale === 1.2 && got.width === "full" && got.theme === "dark" && got.attr === "full" && got.stored === '"full"' && got.dark !== false, JSON.stringify(got));
        localStorage.setItem("rp.md.textScale", "3"); localStorage.setItem("rp.md.width", '"wide"'); localStorage.setItem("rp.md.theme", '"sepia"');
        const fell = [loadPref("mdTextScale"), loadPref("mdWidth"), loadPref("mdTheme")];
        check("an invalid stored document value falls back to the registry default", fell.join() === "1.2,full,dark", fell.join());
      } finally {
        ["mdTextScale", "mdWidth", "mdTheme"].forEach((k, i) => { PREF_SPEC[k][2] = was[i]; });
        q("#settingsReset").click();
      }
    } else check("the document defaults come from the registry", false, "no registry entry or loadPref");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    check("Esc closes and returns focus", !settingsOpen() && document.activeElement.id === "settingsBtn");
    settingsTabTo("general");

    // Search index. Each row's ordinal, level and text must be the heading marked renders at that position.
    await loadMarkdownLibs();
    if (Array.isArray(window.__headingCases)) {
      // The generator's tests hold these same cases against its own scan, so the two cannot drift apart.
      const squashed = s => s.replace(/\s+/g, " ").trim();
      const off = window.__headingCases.filter(c => {
        const div = document.createElement("div");
        div.innerHTML = DOMPurify.sanitize(marked.parse(stripFrontMatter(c.md.replace(/^﻿/, "")), { gfm: true }));
        const got = [...div.querySelectorAll("h1, h2, h3, h4, h5, h6")].map(h => [Number(h.tagName[1]), squashed(h.textContent)]);
        return JSON.stringify(got) !== JSON.stringify(c.headings);
      });
      check("marked renders the headings the generator expects", !off.length, off.slice(0, 2).map(c => JSON.stringify(c.md)).join("; "));
    } else skip("heading cases: run through tests/run_browser_checks.mjs");

    // A parser error shows the file as plain text with a note, instead of stopping the page from rendering.
    {
      const realMarked = window.marked;
      window.marked = Object.assign(Object.create(null), realMarked, { parse: () => { throw new Error("test parser failure"); } });
      try {
        const r = await renderMd("# Title\n\n<b>bold</b>", "");
        const plain = r.node.querySelector(".md-plain"), note = r.node.querySelector(".md-parse-note");
        check("a Markdown parser error shows the source as plain text with a note",
          !!plain && plain.textContent === "# Title\n\n<b>bold</b>" && !r.node.querySelector("b, h1") && !!note && /test parser failure/.test(note.textContent) && r.toc.length === 0,
          r.node.innerHTML.slice(0, 160));
      } catch (e) {
        check("a Markdown parser error shows the source as plain text with a note", false, "renderMd threw: " + e.message);
      } finally { window.marked = realMarked; }
    }
    if (!OUTPUTS.search || !OUTPUTS.search.length) {
      // A site with Markdown headings and no shards is a broken build, not one with nothing to index.
      let headed = "";
      for (const f of FILES.filter(f => f.ext === "md" || f.ext === "markdown")) {
        if (/^ {0,3}#{1,6}[ \t]+\S/m.test(await fetchText(f))) { headed = f.path; break; }
      }
      if (headed) check("search shards listed for a site with headings", false, `${headed} has headings but outputs.search is empty`);
      else skip("search index: this site has no Markdown headings");
    } else {
      const squash = s => s.replace(/\s+/g, " ").trim();
      const shards = await Promise.all(OUTPUTS.search.map(p => fetch(p).then(r => r.json())));
      const wrong = [];
      let rows = 0;
      for (const [path, list] of shards.flatMap(s => s.docs)) {
        const f = BY_PATH[path];
        if (!f) { wrong.push(`${path} is not published`); continue; }
        const div = document.createElement("div");
        div.innerHTML = DOMPurify.sanitize(marked.parse(stripFrontMatter(await fetchText(f)), { gfm: true }));
        const seen = [...div.querySelectorAll("h1, h2, h3, h4, h5, h6")];
        for (const [kind, , ordinal, text, level] of list) {
          if (kind !== "h") continue;
          rows++;
          const h = seen[ordinal];
          if (!h || Number(h.tagName[1]) !== level || squash(h.textContent) !== text) wrong.push(`${path} #${ordinal} "${text}" vs ${h ? h.tagName + ' "' + squash(h.textContent) + '"' : "nothing"}`);
        }
      }
      check("search headings match rendered headings", rows > 0 && !wrong.length, wrong.slice(0, 3).join("; ") || `${rows} headings`);
      // Every passage must land on a rendered block that holds its first words, under its own heading when it has one.
      if (typeof findPassage !== "function") check("search passages land on the rendered block they came from", false, "this viewer has no passage landing");
      else {
        const missed = [];
        let passages = 0;
        for (const doc of shards.map(parseShard).filter(Boolean).flat()) {
          if (!doc.ps.length) continue;
          const { node } = await renderMd(await fetchText(doc.f), doc.f.dir);
          for (const p of doc.ps) {
            passages++;
            const h = doc.byOrd.get(p.ord), head = h ? findHeading(node, slugify(squash(h.text)) || "section", h.occ) : null;
            const key = passageKey(p), el = findPassage(node, head, key, "");
            let under = null;
            if (el) for (const x of node.querySelectorAll("h1, h2, h3, h4, h5, h6")) { if (x.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) under = x; else break; }
            if (!el || !blockWords(el).includes(" " + tokenLine(key).trim()) || (head && under !== head)) missed.push(`${doc.f.path}:${p.line} "${p.text.slice(0, 40)}"`);
          }
        }
        check("search passages land on the rendered block they came from", passages > 0 && !missed.length, missed.slice(0, 3).join("; ") || `${passages} passages`);
      }
    }

    // Referenced by. The generator's links must match the links marked renders, file for file.
    const refs = typeof loadRefs === "function" ? await loadRefs() : null;
    if (!refs || !refs.size) skip("referenced by: this site has no refs.json");
    else {
      await loadMarkdownLibs();
      const rendered = new Set(), headingIds = {}, scheme = /^[a-z][a-z0-9+.-]*:/i;
      for (const f of FILES.filter(f => f.ext === "md" || f.ext === "markdown")) {
        const div = document.createElement("div");
        div.innerHTML = DOMPurify.sanitize(marked.parse(stripFrontMatter(await fetchText(f)), { gfm: true }));
        headingIds[f.path] = new Set([...div.querySelectorAll("h1, h2, h3, h4, h5, h6")].map(h => "h-" + (slugify(h.textContent) || "section")));
        const dests = [...div.querySelectorAll("a[href]")].map(a => a.getAttribute("href")).concat([...div.querySelectorAll("img[src]")].map(i => i.getAttribute("src")));
        for (const d of dests) {
          if (scheme.test(d) || d.startsWith("//")) continue;
          const at = d.indexOf("#"), part = at < 0 ? d : d.slice(0, at);
          const t = part && linkTarget(f.dir, part);
          if (t && t !== f.path && BY_PATH[t]) rendered.add(f.path + " -> " + t);
        }
      }
      const listed = new Set([...refs].flatMap(([t, e]) => e.rows.map(r => r.src + " -> " + t)));
      const capped = new Set([...refs].filter(([, e]) => e.more).map(([t]) => t));
      const missing = [...rendered].filter(p => !listed.has(p) && !capped.has(p.split(" -> ")[1])), extra = [...listed].filter(p => !rendered.has(p));
      check("referenced by matches rendered links", !missing.length && !extra.length, [...missing.map(p => "missing " + p), ...extra.map(p => "extra " + p)].slice(0, 3).join("; "));
      // Each entry opens its section: the stored heading must slug to a heading id in the rendered file.
      const lost = [...refs.values()].flatMap(e => e.rows.flatMap(r => r.mentions.filter(m => m.h && !headingIds[r.src].has("h-" + slugify(m.h))).map(m => `${r.src} "${m.h}"`)));
      check("referenced by headings land on a section", !lost.length, lost.slice(0, 3).join("; "));

      const untouched = parseRefs({ refs: { [FILES[0].path]: [["javascript:alert(1)", [{ h: "", x: "", a: "", k: "l" }]], [FILES[1].path, "bad"]] }, more: [] });
      check("forged refs are dropped", untouched.size === 0 && parseRefs(null).size === 0 && parseRefs({ refs: [] }).size === 0);

      const ledger = "projects/rounding-incident/ledger-sample.csv";
      const until = async (test, ms = 3000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      if (refs.get(ledger)) {
        location.hash = "#/p/" + ledger;
        await until(() => state.route && state.route.path === ledger && document.title.startsWith(BY_PATH[ledger].name));
        const shown = await until(() => q("#refsBtn"));
        check("referenced by button on a CSV", shown && q("#refsBtn").textContent.trim().endsWith(String(refs.get(ledger).rows.length)), shown ? q("#refsBtn").textContent : "no button");
        if (shown) {
          q("#refsBtn").click();
          const items = qa("#infoPopover.show .ref-item");
          check("referenced by lists the referring files", items.length === refs.get(ledger).rows.length && items[0].textContent.includes("postmortem.md"));
          check("referenced by shows the section and excerpt", !!q("#infoPopover .ref-head") && q("#infoPopover .ref-x").textContent.length > 10);
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          check("Esc closes referenced by and returns focus", !q("#infoPopover").classList.contains("show") && document.activeElement.id === "refsBtn" && q("#refsBtn").getAttribute("aria-expanded") === "false");
          q("#refsBtn").click(); q("#infoPopover .ref-mention").click();
          const src = refs.get(ledger).rows[0].src;
          check("an entry opens the referring file", await until(() => state.route && state.route.path === src && document.title.startsWith(BY_PATH[src].name)), location.hash);
        }
      } else skip("referenced by button: the sample's ledger CSV has no references");
      const lonely = FILES.find(f => !refs.get(f.path) && f.ext === "md");
      if (lonely) {
        location.hash = "#/p/" + lonely.path;
        await until(() => document.title.startsWith(lonely.name)); await loadRefs(); await wait(50);
        check("no referenced by button without references", !q("#refsBtn"));
      }
      const host = q("#infoBtn");
      if (host) {
        showRefs({ rows: [{ src: FILES[0].path, mentions: [{ h: "<b>bold</b>", x: "<img src=x onerror=window.rpXss=1>", a: "", k: "l" }] }], more: 2 }, host);
        check("referenced by text stays text", !q("#infoPopover img") && !q("#infoPopover b b") && q("#infoPopover .ref-x").textContent.includes("<img") && q("#infoPopover .ref-more").textContent.includes("2 more"));
        closePopover();
      }
      location.hash = savedHash || "#/"; await wait(250);
    }

    // The file tree is a WAI-ARIA tree, and the mouse works on it as before (docs/settings-spec.md, Keyboard and screen readers)
    {
      const until = async (test, ms = 3000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const pathOf = r => r.dataset.file !== undefined ? r.dataset.file : r.dataset.folder;
      const rowsNow = () => qa("#navView .tree-folder, #navView .tree-file");
      const rowFor = p => rowsNow().find(r => pathOf(r) === p);
      const roving = () => rowsNow().filter(r => r.tabIndex === 0).map(pathOf);
      const stored = () => JSON.parse(localStorage.getItem(KEYS.open) || "[]");
      state.view = "folders"; syncNavTabs(); state.filter = ""; state.group = "all";
      const doc = FILES.find(f => f.ext === "md" && f.dir.includes("/"));
      if (doc) location.hash = "#/p/" + doc.path;
      if (doc && await until(() => state.route && state.route.path === doc.path && document.title.startsWith(doc.name))) {
        const top = doc.dir.split("/")[0], closedTop = [...DIRS].find(d => !d.includes("/") && d !== top);
        DIRS.forEach(d => state.open.add(d)); if (closedTop) state.open.delete(closedTop); renderSidebar();
        const view = q('#navView > [role="tree"]'), rows = rowsNow(), groups = qa("#navView .tree-children");
        const treeOk = !!view && !!view.getAttribute("aria-label") && rows.length > 0 && rows.every(r => view.contains(r)) && rows.every(r => r.getAttribute("role") === "treeitem")
          && groups.length > 0 && groups.every(g => g.getAttribute("role") === "group" && !!g.id && g.previousElementSibling && g.previousElementSibling.matches(".tree-folder") && g.previousElementSibling.getAttribute("aria-owns") === g.id);
        state.view = "added"; renderSidebar(); const listIsTree = !!q('#navView [role="tree"]');
        state.view = "folders"; renderSidebar();
        check("the Folders tab is a named tree, and each folder owns its group", treeOk && !listIsTree);

        const structureBad = () => {
          const bad = rowsNow().filter(r => +r.getAttribute("aria-level") !== pathOf(r).split("/").length).map(r => "level " + pathOf(r));
          [q('#navView [role="tree"]'), ...qa("#navView .tree-children")].filter(Boolean).forEach(box => {
            const kids = [...box.children].filter(c => c.matches(".tree-folder, .tree-file"));
            kids.forEach((r, i) => { if (+r.getAttribute("aria-setsize") !== kids.length || +r.getAttribute("aria-posinset") !== i + 1) bad.push("place " + pathOf(r)); });
          });
          if (!q('#navView [role="tree"]')) bad.push("no tree");
          return bad;
        };
        const levelBad = structureBad();
        check("tree rows give their level and place among siblings", !levelBad.length, levelBad.slice(0, 3).join());
        const variants = [];
        for (const [sort, filter] of [["updated", ""], ["name", doc.name.slice(0, 3).toLowerCase()], ["updated", "re"]]) {
          PREFS.sort = sort; state.filter = filter; renderSidebar();
          const bad = structureBad(), stops = roving().length;
          if (bad.length || stops !== 1) variants.push(`${sort}/${filter || "-"}: ${bad.slice(0, 2).join()} ${stops} stops`);
        }
        PREFS.sort = "name"; state.filter = ""; renderSidebar();
        check("level, place and one Tab stop hold under Recently updated and a filter", !variants.length, variants.join("; "));

        const folders = qa("#navView .tree-folder"), currentOn = () => qa('#navView [aria-current="page"]').map(pathOf);
        const expandedOk = folders.some(r => !r.classList.contains("open")) && folders.every(r => r.getAttribute("aria-expanded") === String(r.classList.contains("open"))) && !qa("#navView .tree-file[aria-expanded]").length;
        const onFile = currentOn();
        check("tree rows mark the open state and the open file", expandedOk && onFile.length === 1 && onFile[0] === doc.path, onFile.join());

        const unnamed = rowsNow().filter(r => r.getAttribute("aria-label") !== r.querySelector(".tree-name").textContent
          || [...r.querySelectorAll(".tbadge, .count-badge, .pair-dot, svg")].some(b => b.getAttribute("aria-hidden") !== "true")).map(pathOf);
        check("a tree row is named by its name alone", !unnamed.length, unnamed.slice(0, 3).join());
        const undescribed = folders.filter(r => {
          const d = document.getElementById(r.getAttribute("aria-describedby") || "-"), n = FILES.filter(f => f.path.startsWith(pathOf(r) + "/")).length;
          return !d || d !== r.querySelector(".count-badge") || d.textContent !== `${n} ${n === 1 ? "file" : "files"}`;
        }).map(pathOf);
        check("a folder's file count is its description", !undescribed.length, undescribed.slice(0, 3).join());

        // Mouse: the chevron toggles and the name opens the folder page, as before. A clicked folder outside the open
        // file's branch becomes the roving row, though the open file's row is still shown.
        const routeWas = JSON.stringify(state.route), chevOf = p => rowFor(p).querySelector(".chev");
        let chevOk = false, rovingAfterChev = [];
        if (closedTop) {
          chevOf(closedTop).dispatchEvent(new MouseEvent("click", { bubbles: true }));
          const opened = state.open.has(closedTop) && stored().includes(closedTop) && rowFor(closedTop).getAttribute("aria-expanded") === "true" && JSON.stringify(state.route) === routeWas && !!rowFor(doc.path);
          rovingAfterChev = roving();
          chevOf(closedTop).dispatchEvent(new MouseEvent("click", { bubbles: true }));
          chevOk = opened && !state.open.has(closedTop) && !stored().includes(closedTop) && rovingAfterChev.length === 1 && rovingAfterChev[0] === closedTop;
          check("a chevron click toggles the folder and makes it the roving row", chevOk, `${rovingAfterChev.length} stops: ${rovingAfterChev.slice(0, 2).join()}`);
        } else skip("chevron click: the sample has one top-level folder");
        rowFor(doc.dir).querySelector(".tree-name").click();
        const onFolder = await until(() => state.route && state.route.kind === "f" && state.route.path === doc.dir) && currentOn();
        check("a name click opens the folder page and marks its row", onFolder && onFolder.length === 1 && onFolder[0] === doc.dir && roving().join() === doc.dir, `${onFolder && onFolder.join()} / ${roving().length} stops`);
      } else skip("tree semantics: no nested Markdown file");
      location.hash = savedHash || "#/"; await wait(250);
    }

    // Routes survive any file name: build with pageHref or folderHref, parse with parseRoute, and get the same path back.
    {
      const hashWas = location.hash, names = ["docs/notes#v2.txt", "docs/literal%20.txt", "docs/a b.md", "docs/what?.md", "docs/\u00fcn\u00efcode \u6587.md", "docs/.dotted.md", "stuff#1/in%side.md"];
      const dirs = ["stuff#1", "per%cent", "d\u00e9j\u00e0 vu"], added = [];
      names.forEach(n => { if (!BY_PATH[n]) { BY_PATH[n] = { path: n }; added.push(n); } });
      const dirsAdded = dirs.filter(d => !DIRS.has(d)); dirsAdded.forEach(d => DIRS.add(d));
      const parse = h => { history.replaceState(null, "", h); return parseRoute(); };
      const bad = [];
      try {
        names.forEach(n => {
          const r = parse(pageHref(n)); if (r.kind !== "p" || r.path !== n || r.anchor !== null) bad.push(`page ${n} -> ${r.kind}:${r.path}`);
          const a = pageHref.length > 1 ? parse(pageHref(n, "h-setup")) : { path: "no anchor argument" }; if (a.path !== n || a.anchor !== "h-setup") bad.push(`section ${n} -> ${a.path}#${a.anchor}`);
        });
        dirs.forEach(d => { const r = parse(folderHref(d)); if (r.kind !== "f" || r.path !== d) bad.push(`folder ${d} -> ${r.path}`); });
        const lit = parse("#/p/docs/literal%20.txt"); if (lit.path !== "docs/literal%20.txt") bad.push(`raw literal -> ${lit.path}`);
        for (const qText of ["50% off", "a#b", "what? now", "\u00fcber"]) { const r = parse("#/search?q=" + encodeURIComponent(qText)); if (r.q !== qText) bad.push(`search ${qText} -> ${r.q}`); }
        const link = document.createElement("a"); link.setAttribute("href", "notes%23v2.txt#Setup"); rewriteLink(link, "docs");
        const fromDoc = parse(link.getAttribute("href")); if (fromDoc.path !== "docs/notes#v2.txt" || fromDoc.anchor !== "h-setup") bad.push(`document link -> ${fromDoc.path}#${fromDoc.anchor}`);
      } finally {
        added.forEach(n => delete BY_PATH[n]); dirsAdded.forEach(d => DIRS.delete(d));
        history.replaceState(null, "", hashWas || "#/");
      }
      check("routes keep names with #, %, ?, spaces, Unicode and a leading dot", !bad.length, bad.slice(0, 3).join("; "));

      // An Enter or a / that is part of an IME composition does nothing.
      openPalette("tps"); const routeWas = JSON.stringify(state.route);
      q("#paletteInput").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, isComposing: true, bubbles: true, cancelable: true }));
      const stillOpen = q("#paletteBackdrop").classList.contains("show") && JSON.stringify(state.route) === routeWas;
      closePalette(); document.activeElement && document.activeElement.blur();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", isComposing: true, bubbles: true, cancelable: true }));
      const slashQuiet = !q("#paletteBackdrop").classList.contains("show"); closePalette();
      check("keys in an IME composition do not pick a result or fire a shortcut", stillOpen && slashQuiet, JSON.stringify({ stillOpen, slashQuiet }));
    }

    // Single-key shortcuts and the palette (docs/settings-spec.md, Keyboard shortcuts)
    {
      const press = (key, opts = {}) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }));
      document.activeElement && document.activeElement.blur();
      const before = () => ({ pal: q("#paletteBackdrop").classList.contains("show"), nav: q("#navPanel").className, menu: q("#menu").classList.contains("show"), focus: document.activeElement });
      // The switch lives in the General tab, validates, defaults on and returns on Reset.
      q("#settingsBtn").click(); settingsTabTo("general");
      const toggle = q('#settingsBody [data-toggle="singleKeys"]');
      const hint = toggle && toggle.closest(".settings-toggle-row").nextElementSibling;
      const hintKeys = hint && hint.matches(".settings-hint") ? [...hint.querySelectorAll("kbd")].map(k => k.textContent) : [];
      check("Single-key shortcuts is a switch in the General tab", !!toggle && !!q("#stab-general") && q("#stab-general").getAttribute("aria-selected") === "true" && toggle.getAttribute("role") === "switch" && PREF_SPEC.singleKeys && PREF_SPEC.singleKeys[2] === true && !PREF_SPEC.singleKeys[1]("off"));
      check("the Single-key shortcuts hint lists every key it turns off, and Ctrl+K", typeof SINGLE_KEYS !== "undefined" && hintKeys.join() === [...SINGLE_KEYS].join() && /Ctrl\+K/.test(hint.textContent), hintKeys.join());
      if (toggle) toggle.click();
      const offStored = localStorage.getItem(KEYS.singleKeys || "-");
      closeSettings();
      // Off: /, ?, [ and t do nothing. Ctrl+K still opens Find.
      const was = before(); ["/", "?", "[", "t"].forEach(k => press(k)); const now = before();
      const offOk = PREFS.singleKeys === false && offStored === "false" && !now.pal && now.nav === was.nav && !now.menu && now.focus === was.focus;
      press("k", { ctrlKey: true }); const chordOk = q("#paletteBackdrop").classList.contains("show"); closePalette();
      check("with Single-key shortcuts off, /, ?, [ and t do nothing and Ctrl+K still works", offOk && chordOk, JSON.stringify({ offOk, chordOk }));
      q("#settingsBtn").click(); q("#settingsReset").click(); closeSettings();
      press("/"); const onAgain = q("#paletteBackdrop").classList.contains("show"); closePalette();
      check("Reset turns Single-key shortcuts back on", PREFS.singleKeys === true && onAgain);

      // The palette is a modal dialog: a combobox input, a listbox of options, and the highlighted option as the active descendant.
      openPalette("tps");
      const inp = q("#paletteInput"), list = q("#paletteList"), opts = qa("#paletteList .palette-item");
      inp.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
      const optsNow = qa("#paletteList .palette-item"), sel = optsNow.filter(o => o.getAttribute("aria-selected") === "true");
      check("the palette is a modal combobox with a listbox of options", q(".palette").getAttribute("aria-modal") === "true" && inp.getAttribute("role") === "combobox" && inp.getAttribute("aria-controls") === "paletteList"
        && list.getAttribute("role") === "listbox" && !!list.getAttribute("aria-label") && opts.length > 1 && optsNow.every(o => o.getAttribute("role") === "option" && o.id)
        && sel.length === 1 && sel[0] === optsNow[1] && inp.getAttribute("aria-activedescendant") === sel[0].id, `${opts.length} options, ${sel.length} selected`);
      closePalette();
    }

    // Keyboard and screen readers: landmarks, headings, names and states (docs/settings-spec.md, Keyboard and screen readers)
    {
      const until = async (test, ms = 3000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const visit = async (hash, ready) => { if (location.hash === hash) renderRoute(true); else location.hash = hash; return until(ready); };
      const shellH1 = () => qa("h1").filter(h => !h.closest(".md-body")).map(h => h.textContent.trim());
      const pressedMatches = els => els.length > 0 && els.every(b => b.getAttribute("aria-pressed") === String(b.classList.contains("active")));
      const named = id => { const el = id && document.getElementById(id); return el ? el.textContent.trim() : ""; };

      const banners = qa("header").filter(h => !h.closest("main, article, aside, nav, section"));
      check("one main landmark holds the content", qa("main").length === 1 && q("main").id === "mainBody" && banners.length === 1);
      const navNames = qa("nav").map(n => n.getAttribute("aria-label"));
      check("navigation landmarks have unique names", navNames.every(Boolean) && new Set(navNames).size === navNames.length, navNames.join());

      const doc = FILES.find(f => f.ext === "md" && f.dir.includes("/")), folder = doc && doc.dir;
      const headings = [];
      if (await visit("#/", () => state.route && state.route.kind === "home")) headings.push(["home", shellH1(), CONFIG.title || "Home"]);
      if (doc && await visit("#/p/" + doc.path, () => document.title.startsWith(doc.name) && q("h1.primary-filename"))) headings.push(["file", shellH1(), doc.name]);
      if (folder && await visit("#/f/" + folder, () => state.route && state.route.kind === "f" && q("h1.primary-filename"))) headings.push(["folder", shellH1(), folder.split("/").pop()]);
      if (await visit("#/search?q=tps", () => q("#searchPageInput"))) headings.push(["search", shellH1(), "Find files"]);
      const badH1 = headings.filter(([, got, want]) => got.length !== 1 || got[0] !== want).map(([k, got]) => `${k}: ${got.join("|") || "none"}`);
      check("one h1 on each kind of page", headings.length === 4 && !badH1.length, badH1.join("; ") || `${headings.length} routes`);
      check("the search count is spoken from one status region in the shell, not from the redrawn page", !!q(".result-count") && !q(".result-count").hasAttribute("role") && !!q("#srCount") && q("#srCount").getAttribute("role") === "status" && !q("#srCount").closest("#mainBody"));
      const facets = qa(".facet");
      check("search facets say which is pressed", pressedMatches(facets));

      const withToc = FILES.find(f => f.ext === "md" && f.path === savedHash.slice(4)) || doc;
      await visit("#/p/" + withToc.path, () => document.title.startsWith(withToc.name) && q(".md-body"));
      await until(() => q(".toc"), 1500);
      const toc = q(".toc");
      if (toc) check("the outline is a named nav without a heading", toc.tagName === "NAV" && toc.getAttribute("aria-label") === "On this page" && !toc.querySelector("h1, h2, h3, h4, h5, h6"));
      else skip("outline: the page has fewer than two sections");

      // Buttons that open the info popover, and the popover itself
      const info = q("#infoBtn");
      check("info button announces its popover", info && info.getAttribute("aria-haspopup") === "dialog" && info.getAttribute("aria-controls") === "infoPopover" && info.getAttribute("aria-expanded") === "false");
      if (info) {
        info.click();
        const pop = q("#infoPopover");
        check("an open popover is a named dialog", pop.classList.contains("show") && pop.getAttribute("role") === "dialog" && pop.getAttribute("aria-label") === "File info" && info.getAttribute("aria-expanded") === "true");
        closePopover();
        check("a closed popover resets its button", info.getAttribute("aria-expanded") === "false");
      }
      await loadRefs(); await until(() => q("#refsBtn"), 1500);
      const refsBtn = q("#refsBtn");
      if (refsBtn) check("referenced by button announces its popover", refsBtn.getAttribute("aria-haspopup") === "dialog" && refsBtn.getAttribute("aria-controls") === "infoPopover");
      else skip("referenced by button attributes: the open file has no references");

      // Names and states in the header and the panel
      const counter = q("#fileCounter");
      if (counter) check("file counter states position and purpose", /^File \d+ of \d+, jump to a file in this folder$/.test(counter.getAttribute("aria-label")), counter.getAttribute("aria-label"));
      else skip("file counter name: the open file's folder holds one file");
      check("sidebar toggle says whether the panel shows", q("#navReopen") && q("#navReopen").getAttribute("aria-expanded") === String(!q("#navPanel").inert) && !!q("#navReopen").getAttribute("aria-label"));
      check("light and dark button says which is on", q("#themeToggle").getAttribute("aria-pressed") === String(isDarkUi()) && !!q("#themeToggle").getAttribute("aria-label"));
      const collapseNames = ["#navCollapseBtn", "#collapseAll"].map(s => q(s).getAttribute("aria-label") || q(s).textContent.trim());
      check("the two Collapse buttons have distinct names", collapseNames[0] !== collapseNames[1], collapseNames.join(" / "));
      const tabsOk = () => {
        const list = q(".nav-tabs"), tabs = qa(".nav-tab"), sel = tabs.filter(t => t.getAttribute("aria-selected") === "true"), panel = q("#navView");
        return list.getAttribute("role") === "tablist" && !!list.getAttribute("aria-label") && tabs.length === 5 && tabs.every(t => t.getAttribute("role") === "tab" && !t.hasAttribute("aria-pressed")
          && t.getAttribute("aria-selected") === String(t.classList.contains("active")) && t.tabIndex === (t.classList.contains("active") ? 0 : -1) && t.getAttribute("aria-controls") === "navView")
          && sel.length === 1 && sel[0].dataset.view === state.view && panel.getAttribute("role") === "tabpanel" && panel.getAttribute("aria-labelledby") === sel[0].id;
      };
      const tabsAtFolders = tabsOk();
      q('.nav-tab[data-view="authors"]').click(); const tabsAtAuthors = tabsOk() && q("#navView").getAttribute("aria-labelledby") === q('.nav-tab[data-view="authors"]').id;
      q('.nav-tab[data-view="folders"]').click();
      check("the sidebar tabs are a tablist, and the panel is named by the selected tab", tabsAtFolders && tabsAtAuthors && tabsOk());

      // Criterion 22: list rows hold real links in the route form, a table row is not a Tab stop, and no div acts as a link.
      const linkBad = [];
      const linkOf = (row, kind) => { const a = row.matches("a[href]") ? row : row.querySelector("a[href]"); const want = (kind === "f" ? "#/f/" : "#/p/") + (row.dataset.file || row.dataset.folder).split("/").map(encodeURIComponent).join("/"); if (!a || a.getAttribute("href") !== want) linkBad.push(`${row.className}: ${a ? a.getAttribute("href") : "no link"}`); };
      for (const v of ["added", "updated", "authors", "history"]) { state.view = v; syncNavTabs(); renderSidebar(); qa("#navView [data-file]").slice(0, 5).forEach(r => linkOf(r, "p")); }
      const listRows = qa("#navView [data-file]").length;
      state.view = "folders"; syncNavTabs(); renderSidebar();
      const home = document.createElement("div"); home.innerHTML = renderHome();
      [...home.querySelectorAll(".home-file")].slice(0, 3).forEach(r => linkOf(r, "p")); [...home.querySelectorAll(".folder-card")].slice(0, 3).forEach(r => linkOf(r, "f"));
      const found = document.createElement("div"); found.innerHTML = renderSearchPage("tps"); [...found.querySelectorAll(".result")].slice(0, 3).forEach(r => linkOf(r, "p"));
      const page = document.createElement("div"); page.innerHTML = renderFolder(FILES.find(f => f.dir.includes("/")).dir.split("/")[0]);
      const tableRows = [...page.querySelectorAll("tr.row")]; tableRows.forEach(r => linkOf(r, r.dataset.folder ? "f" : "p"));
      const divLinks = [home, found, page, q("#navView")].flatMap(n => [...n.querySelectorAll('[role="link"]')]).length;
      check("list rows hold real links to their routes", listRows > 0 && home.querySelector(".home-file") && found.querySelector(".result") && tableRows.length > 0 && !linkBad.length && !divLinks, linkBad.slice(0, 3).join("; ") || `${divLinks} role=link rows`);
      check("folder page rows are not Tab stops", tableRows.length > 0 && tableRows.every(r => !r.hasAttribute("tabindex")));
      check("type filter says which is pressed", pressedMatches(qa(".type-filter-btn")));
      check("file count is a status", q("#fileCount").getAttribute("role") === "status");
      check("toast is a polite status", q("#toast").getAttribute("role") === "status" && q("#toast").getAttribute("aria-live") === "polite");
      q("#shareBtn").click();
      check("Share puts its result in the toast", await until(() => q("#toast").textContent === "Link copied" || q("#toast").textContent === location.href, 1500), q("#toast").textContent);

      // Settings: the dialog is named by its title, and every row of options is a named group
      const gear = q("#settingsBtn");
      gear.click();
      const dlg = q("#settingsDialog"), tracks = [], unnamed = [];
      for (const name of ["general", "sidebar", "documents"]) { // the labels are redrawn with each tab, so each tab is read while it shows
        settingsTabTo(name);
        // The Quick look track is named by its card, whose body is already a group, so it is not a second group.
        qa("#settingsBody .indent-track").forEach(t => { tracks.push(t); const card = t.querySelector("[data-look]") && t.closest("[role=group]"); if (card ? !named(card.getAttribute("aria-labelledby")) || t.hasAttribute("role") : t.getAttribute("role") !== "group" || !named(t.getAttribute("aria-labelledby"))) unnamed.push(name); });
      }
      settingsTabTo("general");
      check("settings dialog is named by its title", dlg && named(dlg.getAttribute("aria-labelledby")) === "Settings");
      check("each settings option row is a named group", tracks.length === 12 && !unnamed.length, `${tracks.length} rows, unnamed in ${unnamed.join()}`);
      check("gear says the settings are open", gear.getAttribute("aria-expanded") === "true" && gear.getAttribute("aria-controls") === "settingsDialog");
      closeSettings();
      check("gear says the settings are closed", gear.getAttribute("aria-expanded") === "false");

      // A route change is announced, and a missing file is an alert
      const other = FILES.find(f => f.ext === "md" && f !== withToc);
      await visit("#/p/" + other.path, () => document.title.startsWith(other.name));
      check("a route change is announced", await until(() => q("#srStatus").textContent === "Opened " + other.name, 1500), q("#srStatus").textContent);
      await visit("#/p/no/such/file.md", () => state.route && state.route.kind === "missing");
      check("a missing file is an alert", q("#mainBody .error-banner") && q("#mainBody .error-banner").getAttribute("role") === "alert");

      // Pressed states on pages that have them
      const paired = FILES.find(f => f.pair);
      if (paired && await visit("#/p/" + paired.path, () => document.title.startsWith(paired.name) && q(".seg [data-go]"))) check("Prototype, Notes, Hide and Sidebar say which is pressed", pressedMatches(qa(".row2-right .seg button")));
      else skip("Prototype and Notes: no HTML file has paired notes");
      const image = FILES.find(f => IMAGE_EXT.has(f.ext));
      if (image && await visit("#/p/" + image.path, () => q("[data-zoom]"))) {
        check("image zoom says which is pressed", pressedMatches(qa("[data-zoom]")));
        q('[data-zoom="2"]').click();
        check("image zoom state follows a press", pressedMatches(qa("[data-zoom]")) && q('[data-zoom="2"]').getAttribute("aria-pressed") === "true");
      } else skip("image zoom: no image in the sample");

      // Images and decoration
      const code = FILES.find(f => f.ext === "py" || f.ext === "js");
      if (code && await visit("#/p/" + code.path, () => q(".code-line"))) check("code line numbers are hidden from screen readers", qa(".code-line .ln").every(n => n.getAttribute("aria-hidden") === "true"));
      const shownSvgs = qa("svg").filter(s => !s.closest(".md-body"));
      check("icons are hidden from screen readers", shownSvgs.length > 0 && shownSvgs.every(s => s.getAttribute("aria-hidden") === "true" || s.hasAttribute("role")), `${shownSvgs.filter(s => s.getAttribute("aria-hidden") !== "true").length} exposed`);
      const md = await renderMd("![](media/stapler.svg)\n\n![Red stapler](a/b.png)\n\n<img src=\"x/My%20chart.png\">", "");
      const alts = [...md.node.querySelectorAll("img")].map(i => i.getAttribute("alt"));
      // ![](x) gives alt="", which marks the image as decoration and is kept. Only an image with no alt at all is read as its URL.
      check("document images without alt text get the file name", JSON.stringify(alts) === JSON.stringify(["", "Red stapler", "My chart.png"]), JSON.stringify(alts));
      check("file card icon is hidden from screen readers", /class="big" aria-hidden="true"/.test(fileCard(FILES[0], "")));

      // Screen-reader audit: names that do not depend on visible text, and a named breadcrumb and map.
      check("the Find button has a name that holds when its text is hidden", q("#searchTrigger").getAttribute("aria-label") === "Find files");
      if (doc && await visit("#/p/" + doc.path, () => q("#breadcrumb .crumb"))) check("the breadcrumb is a named navigation", q("#breadcrumb").tagName === "NAV" && !!q("#breadcrumb").getAttribute("aria-label"), q("#breadcrumb").tagName);
      if (await visit("#/", () => state.route && state.route.kind === "home")) check("an empty breadcrumb is not a landmark", q("#breadcrumb").hidden);
      if (await visit("#/map", () => q("#mapBox .m-c"))) check("the map's drawing container has a name", q("#mapBox").getAttribute("role") === "group" && /^Map of /.test(q("#mapBox").getAttribute("aria-label") || ""), q("#mapBox").getAttribute("aria-label"));
    }

    // CSV charts: types, the automatic choice, the demo files, the Total row, counts, the table fallback, untrusted text, and badge labels
    {
      const until = async (test, ms = 3000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const has = typeof csvPlan === "function" && typeof csvNum === "function" && typeof csvDate === "function" && typeof csvSeries === "function" && typeof csvChart === "function";
      check("CSV chart code is present", has);
      const num = s => has ? csvNum(s) : undefined, day = s => has ? csvDate(s) : undefined;
      const cases = [["+0.0037", 0.0037], ["-0.0028", -0.0028], ["$1,200.50", 1200.5], ["(5)", -5], ["12%", 12], ["TPS-2001", null], ["1.234,56", null], ["", null], ["1,23", null], ["0x10", null], ["Infinity", null]];
      const wrong = cases.filter(([s, v]) => num(s) !== v).map(([s]) => s);
      check("CSV chart reads numbers", has && !wrong.length, wrong.join(" | "));
      const monday = Date.UTC(2026, 1, 16), dates = [["2026-W08", monday], ["2026-W01", Date.UTC(2025, 11, 29)], ["2026-02-16", monday], ["2026-02", Date.UTC(2026, 1, 1)], ["2026-Q3", Date.UTC(2026, 6, 1)], ["2026-02-31", null], ["2026-W60", null], ["TPS-2001", null], ["589.1072", null]];
      const badDates = dates.filter(([s, v]) => day(s) !== v).map(([s]) => s);
      check("CSV chart reads dates and ISO weeks", has && !badDates.length, badDates.join(" | "));

      const load = async path => { const f = BY_PATH[path]; if (!f) return null; const rows = csvRows(await fetchText(f), ","); return { head: rows[0], body: rows.slice(1) }; };
      const ledger = "projects/rounding-incident/ledger-sample.csv", market = "projects/jump-to-conclusions-mat/market-sizing.csv", tps = "data/tps-reports-filed.csv";
      const choose = async path => { const t = await load(path); const p = has && t && csvPlan(t.head, t.body); return p ? [p.cols[p.x].name, p.y < 0 ? "" : p.cols[p.y].name, p.agg].join("/") : "none"; };
      const got = has ? [await choose(ledger), await choose(market), await choose(tps), await choose("handbook/holidays.csv"), await choose("data/stapler-requisitions.csv"), await choose("neighbors/chotchkies/menu.csv")] : [];
      const want = ["posted/remainder/sum", "segment/revenue/sum", "project/reminders_received/sum", "office_closed//count", "requested_by//count", "item/price/sum"];
      check("CSV chart picks columns for the sample files", has && JSON.stringify(got) === JSON.stringify(want), got.join(" ; "));
      check("a CSV with only text columns gets no chart", has && csvPlan(["note", "memo"], [["a long note one", "x1"], ["another note two", "x2"], ["third note", "x3"]]) === null);
      check("a CSV with one number column and no labels gets no chart", has && csvPlan(["n"], [["1"], ["2"], ["3"]]) === null);

      const grid = (...a) => a.map(l => l.split("|"));
      const hostile = has ? csvPlan(["__proto__", "constructor"], grid("a|1", "b|2", "a|3")) : null;
      const hs = hostile ? csvSeries(hostile, 0, 1, "sum", false) : null;
      check("a __proto__ column is only data", !!hs && hs.pts.map(p => p.label + p.v).join() === "a4,b2" && ({}).polluted === undefined && Object.keys({}).length === 0);

      const csvPage = async path => { location.hash = "#/p/" + path; await until(() => state.route && state.route.path === path && q("#csvTable thead") && document.title.startsWith(BY_PATH[path].name)); await wait(30); };
      const chartOn = async () => { const b = q('#csvSwitch [data-view="chart"]'); if (!b || q("#csvSwitch").hidden) return false; b.click(); return until(() => q("#csvChart svg")); };
      const pickIn = (label, value) => { const s = qa("#csvChart select").find(x => x.parentElement.textContent.trim().startsWith(label)); if (s) { s.value = value; s.dispatchEvent(new Event("change")); } };
      const bars = () => qa("#csvChart .cc-bar").length, labels = () => qa("#csvChart table tbody tr td:first-child").map(t => t.textContent), values = () => qa("#csvChart table tbody tr td:nth-child(2)").map(t => t.textContent);
      if (BY_PATH[ledger]) {
        await csvPage(ledger);
        check("a CSV shows a Table and Chart switch with pressed states", qa("#csvSwitch button").length === 2 && q('#csvSwitch [data-view="table"]').getAttribute("aria-pressed") === "true" && q('#csvSwitch [data-view="chart"]').getAttribute("aria-pressed") === "false" && !q("#csvSwitch").hidden);
        const shown = await chartOn();
        check("the ledger opens as a line of the remainder by week", shown && q("#csvChart .cc-line") && qa("#csvChart .cc-pt:not(.cc-hover)").length === 8 && labels()[0] === "2026-W01" && labels().length === 8 && q("#csvChart .csv-chart-title").textContent === "Sum of remainder by posted", `${labels().length} points`);
        const alt = q("#csvChart svg") && q("#csvChart svg").getAttribute("aria-label"), hidden = q("#csvChart table.sr-only");
        check("the chart has a text alternative and a table of its values", !!shown && /^Line chart of sum of remainder by posted, 8 points/.test(alt) && !!hidden && hidden.querySelector("caption").textContent === alt && hidden.querySelectorAll("tbody tr").length === 8 && hidden.querySelector("tbody tr").textContent === "2026-W010.0051" && q("#csvSwitch [aria-pressed=true]").dataset.view === "chart" && q("#csvTableBox").hidden && !q("#csvChart").hidden, alt);
        const over = q("#csvChart svg rect[fill=transparent]"); const box = over && over.getBoundingClientRect();
        if (over) over.dispatchEvent(new PointerEvent("pointermove", { clientX: box.left + 5, clientY: box.top + 20, bubbles: true }));
        check("hovering the line shows a tooltip with the value", !!over && q("#csvChart .cc-tip").getAttribute("visibility") === "visible" && /2026-W01: 0\.0051/.test(q("#csvChart .cc-tip text").textContent), over ? q("#csvChart .cc-tip text").textContent : "no plot");
        // The table keeps its own sort when the reader goes to the chart and back
        q('#csvSwitch [data-view="table"]')?.click();
        const filter = q("#csvFilter"); if (filter) { filter.value = "ACCT-2"; filter.dispatchEvent(new Event("input")); }
        q('#csvTable .csv-sort[data-col="3"]')?.click();
        const tableRows = () => qa("#csvTable tbody tr").map(r => [r.children[2].textContent, r.children[4].getAttribute("title")]);
        const before = JSON.stringify(tableRows());
        q('#csvSwitch [data-view="chart"]')?.click(); q('#csvSwitch [data-view="table"]')?.click();
        const amounts = tableRows().map(r => +r[1]);
        check("going back to the table keeps its sort and filter", !!q("#csvSwitch") && !q("#csvTableBox").hidden && q("#csvChart").hidden && !q("#csvTools").hidden && q("#csvTable th[aria-sort]")?.getAttribute("aria-sort") === "ascending" && q("#csvTable th[aria-sort] .csv-sort")?.dataset.col === "3" && q("#csvFilter")?.value === "ACCT-2" && amounts.length > 1 && amounts.every((v, i) => !i || amounts[i - 1] <= v) && tableRows().every(r => r[0].startsWith("ACCT-2")) && JSON.stringify(tableRows()) === before, `${amounts.length} rows`);
      } else skip("CSV chart on the ledger: no ledger in the sample");
      if (BY_PATH[market]) {
        await csvPage(market); const shown = await chartOn();
        check("the Total row is left out, with a note", shown && bars() === 5 && !labels().includes("Total") && /Total row left out/.test(q("#csvChart .csv-chart-foot").textContent), `${bars()} bars`);
        const t = q("#csvChart .csv-total input"); if (t) { t.checked = true; t.dispatchEvent(new Event("change")); }
        check("including the Total row adds its bar", !!t && bars() === 6 && labels().includes("Total") && /Total row included/.test(q("#csvChart .csv-chart-foot").textContent));
      } else skip("CSV chart on market sizing: no such file in the sample");
      if (BY_PATH[tps]) {
        await csvPage(tps); const shown = await chartOn(), t = await load(tps), col = n => t.head.indexOf(n);
        if (shown) { pickIn("X axis", col("project")); pickIn("Y axis", col("cases_run")); }
        const per = new Map(); t.body.forEach(r => per.set(r[col("project")], (per.get(r[col("project")]) || 0) + +r[col("cases_run")]));
        const total = [...per.values()].reduce((s, v) => s + v, 0), plotted = values().map(v => +v.replace(/,/g, "")).reduce((s, v) => s + v, 0);
        check("bars of cases run by project match the file", shown && bars() === per.size && plotted === total && q("#csvChart .csv-chart-title").textContent === "Sum of cases_run by project", `${bars()} bars, ${plotted} of ${total}`);
        if (shown) pickIn("X axis", col("week"));
        check("a number column on X draws a line", shown && !!q("#csvChart .cc-line") && !bars());
        if (shown) pickIn("Combine rows by", "count");
        const weeks = new Map(); t.body.forEach(r => weeks.set(+r[col("week")], (weeks.get(+r[col("week")]) || 0) + 1));
        const shownCounts = labels().map((l, i) => [+l, +values()[i]]).sort((a, b) => a[0] - b[0]);
        check("counting rows ignores the Y axis and plots the row counts", shown && q("#csvChart select:disabled") !== null && /^Count of rows by week/.test(q("#csvChart .csv-chart-title").textContent) && JSON.stringify(shownCounts) === JSON.stringify([...weeks].sort((a, b) => a[0] - b[0])), shownCounts.length + " weeks");
      } else skip("CSV chart on the TPS reports: no such file in the sample");
      if (BY_PATH["handbook/holidays.csv"]) {
        await csvPage("handbook/holidays.csv"); const shown = await chartOn();
        check("a file with no number column counts rows by a repeating category", shown && JSON.stringify(labels().slice().sort()) === JSON.stringify(["half day", "no", "yes"]) && JSON.stringify(values().slice().sort()) === '["1","2","7"]' && q("#csvChart .csv-chart-title").textContent === "Count of rows by office_closed", labels().join());
      } else skip("CSV count chart: no holidays file in the sample");
      if (BY_PATH["data/stapler-requisitions.csv"]) {
        await csvPage("data/stapler-requisitions.csv"); const shown = await chartOn();
        check("a constant number column is not offered as the default Y axis", shown && q("#csvChart .csv-chart-title").textContent === "Count of rows by requested_by");
      }

      // Text from the file stays text
      if (has) {
        const evil = csvPlan(["<img src=x onerror=window.rpXss=1>", "n"], grid("<b>a</b>|1", "<i>b</i>|2", "<b>a</b>|3")), host = document.createElement("div");
        document.body.append(host); csvChart(host, evil)();
        check("a hostile header and cell stay text in the chart", !host.querySelector("img, b, i, [onerror]") && host.textContent.includes("<img src=x onerror=window.rpXss=1>") && host.textContent.includes("<b>a</b>") && window.rpXss === undefined);
        host.remove();
        const wide = csvPlan(["k", "n"], Array.from({ length: 100 }, (_, i) => ["key" + (i % 40), String(i + 1)])), s = csvSeries(wide, 0, 1, "sum", false);
        check("many categories are grouped as Other", s.pts.length === 30 && s.pts[29].label === "Other (11)" && s.pts.reduce((a, p) => a + p.v, 0) === 5050);
        const long = csvPlan(["d", "n"], Array.from({ length: 5000 }, (_, i) => [new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10), String(i % 97)])), ls = csvSeries(long, 0, 1, "sum", false);
        check("a long series is reduced and keeps its extremes", ls.pts.length <= 2000 && ls.reduced === 5000 && Math.max(...ls.pts.map(p => p.v)) === 96 && Math.min(...ls.pts.map(p => p.v)) === 0);

        // Review fixes: a tick loop that cannot end, collapsed scales, overflow, real dates, the Total rule, many labels, speed, headers
        const t0 = performance.now(), flat = csvTicks(1e16, 1e16 + 2, 5), flat2 = csvTicks(1e12, 1e12 + 1, 5);
        check("ticks are finite by construction", performance.now() - t0 < 500 && flat.length <= 12 && flat2.length <= 12 && csvTicks(5, 5, 5).length >= 2 && csvTicks(NaN, 1, 5).length === 0 && csvTicks(-1e308, 1e308, 5).length <= 12);
        const draws = [[["a", "1e16-ish", "1e16+2"], "10000000000000000", "10000000000000002"], [["a", "x", "y"], "1000000000000", "1000000000001"], [["a", "x", "y"], "1" + "0".repeat(308), "1" + "0".repeat(308)]];
        const bad = [];
        for (const [, v1, v2] of draws) {
          const pl = csvPlan(["k", "n"], [["a", v1], ["a", v2], ["b", "5"], ["c", "6"]]), box = document.createElement("div"); document.body.append(box);
          try { csvChart(box, pl)(); if (/NaN|Infinity/.test(box.innerHTML)) bad.push(v1.slice(0, 6)); } catch (e) { bad.push(v1.slice(0, 6) + " threw"); }
          box.remove();
        }
        const over = csvSeries(csvPlan(["k", "n"], [["a", "1" + "0".repeat(308)], ["a", "1" + "0".repeat(308)], ["b", "5"]]), 0, 1, "sum", false);
        check("charts never draw NaN or Infinity, and an overflowing sum is dropped with a note", !bad.length && over.dropped === 1 && over.pts.length === 1 && over.pts[0].label === "b", bad.join());
        check("an ISO week must exist in its year", csvDate("2021-W53") === null && csvDate("2025-W53") === null && csvDate("2020-W53") === Date.UTC(2020, 11, 28) && csvDate("2026-W53") !== null && csvDate("2026-W54") === null);
        check("a date and time must be a real calendar day", csvDate("2026-02-31T00:00Z") === null && csvDate("2026-02-28T10:00Z") === Date.UTC(2026, 1, 28, 10) && csvDate("2026-02-28T24:00Z") === null);
        const rewards = csvPlan(["k", "n"], grid("A|1", "B|2", "Total Rewards|3"));
        check("only a row labeled exactly Total or Totals is held out", !!rewards && rewards.total === null && csvSeries(rewards, 0, 1, "sum", false).pts.length === 3 && !!csvPlan(["k", "n"], grid("A|1", "B|2", "C|3", " totals |6")).total && ["Grand Total", "SUM", "Sum", "total"].every(l => !!csvPlan(["k", "n"], grid("A|1", "B|2", "C|3", l + "|6")).total) && ["Summer", "Total Rewards", "Subtotal"].every(l => csvPlan(["k", "n"], grid("A|1", "B|2", "C|3", l + "|6")).total === null));
        const dated = csvPlan(["label", "d", "n"], grid("a|2026-01-01|1", "b|2026-01-02|2", "c|2026-01-03|3", "Total||6")), dbox = document.createElement("div"); document.body.append(dbox);
        csvChart(dbox, dated)(); const dt = dbox.querySelector(".csv-total input"); dt.checked = true; dt.dispatchEvent(new Event("change"));
        const dnote = dbox.querySelector(".csv-chart-foot").textContent; dbox.remove();
        check("the Total note is true when the Total row cannot be plotted", !!dated.total && !/Total row included/.test(dnote) && /not plotted/.test(dnote), dnote);
        const names = Array.from({ length: 31 }, (_, i) => "Name " + String.fromCharCode(65 + i % 26) + i + "x".repeat(i)), many = csvPlan(["name", "n"], names.map((n, i) => [n, String(i + 1)])), ms = many && csvSeries(many, many.x, many.y, many.agg, false);
        check("31 different labels still get a chart, with the tail as Other", !!many && ms.pts.length === 30 && ms.pts[29].label === "Other (2)");
        const big = csvPlan(["k", "n"], Array.from({ length: 50000 }, (_, i) => ["k" + (i % 50), String(i)])), bbox = document.createElement("div"); document.body.append(bbox);
        const bdraw = csvChart(bbox, big); bdraw(); const times = [];
        for (let i = 0; i < 3; i++) { const a0 = performance.now(); bdraw(); times.push(performance.now() - a0); }
        let parsed = 0; const realNum = window.csvNum; window.csvNum = s => { parsed++; return realNum(s); }; bdraw(); window.csvNum = realNum;
        bbox.remove();
        check("a picker change on 50,000 rows redraws quickly and reads no cell again", Math.min(...times) < 80 && parsed === 0, `${times.map(v => v.toFixed(0)).join("/")} ms, ${parsed} cells parsed`);
        check("a TSV keeps an empty first header", JSON.stringify(csvRows("\tb\tc\n1\t2\t3\n", "\t")[0]) === '["","b","c"]' && csvRows("\n\na,b\n1,2\n\n", ",").length === 2);
        const dup = csvPlan(["a", "a", "n"], grid("x|y|1", "x|z|2", "w|y|3")), noName = csvInfer(["", "n"], [["1", "2"], ["3", "4"]]);
        check("duplicate and empty headers get distinct names", !!dup && dup.cols[0].name === "a (column 1)" && dup.cols[1].name === "a (column 2)" && noName[0].name === "Column 1");
      } else for (const name of ["a hostile header and cell stay text in the chart", "many categories are grouped as Other", "a long series is reduced and keeps its extremes"]) check(name, false, "no chart code");

      // Phase 2: more ways to combine rows, sorting bars, Other with each of them, keyboard points, a reduced view, theme contrast and hostile text
      {
        const sawAgg = has && !!BY_PATH[tps];
        const wide = has ? csvPlan(["k", "n"], Array.from({ length: 100 }, (_, i) => ["key" + (i % 40), String(i + 1)])) : null, otherBad = [];
        if (wide) for (const agg of ["sum", "count", "avg", "min", "max"]) { // the tail is worked out from its rows, not from the plotted values of its categories
          const per = new Map(); for (let i = 0; i < 100; i++) { const k = "key" + (i % 40); if (!per.has(k)) per.set(k, []); per.get(k).push(i + 1); }
          const f = { sum: a => a.reduce((s, v) => s + v, 0), count: a => a.length, avg: a => a.reduce((s, v) => s + v, 0) / a.length, min: a => Math.min(...a), max: a => Math.max(...a) }[agg];
          const ranked = [...per].sort((a, b) => f(b[1]) - f(a[1])), rest = ranked.slice(29).flatMap(r => r[1]), s = csvSeries(wide, 0, 1, agg, false), o = s.pts[s.pts.length - 1];
          if (!(s.pts.length === 30 && o.label === "Other (11)" && Math.abs(o.v - f(rest)) < 1e-9)) otherBad.push(`${agg} ${o.v}/${f(rest)}`);
        }
        check("the Other group combines the rows of its categories for sum, count, average, minimum and maximum", !!wide && !otherBad.length, otherBad.join("; "));
        const sorted = wide ? csvSeries(wide, 0, 1, "avg", false, { sort: true }) : { pts: [] }, body = sorted.pts.slice(0, -1);
        check("sorting by value puts the bars largest first and keeps Other last, for every way of combining rows", !!wide && body.length === 29 && body.every((p, i) => i === 0 || body[i - 1].v >= p.v) && sorted.pts[29].label === "Other (11)" && ["sum", "avg", "min", "max", "count"].every(a => { const t = csvSeries(wide, 0, 1, a, false, { sort: true }).pts, b = t.slice(0, -1); return t[t.length - 1].label === "Other (11)" && b.every((p, i) => i === 0 || b[i - 1].v >= p.v); }));

        if (sawAgg) {
          await csvPage(tps); const shown = await chartOn(), t = await load(tps), col = n => t.head.indexOf(n), opt = () => { const s = qa("#csvChart select").find(x => x.parentElement.textContent.trim().startsWith("Combine rows by")); return s ? [...s.options].map(o => o.value + ":" + o.textContent).join() : ""; };
          if (shown) { pickIn("X axis", col("project")); pickIn("Y axis", col("cases_run")); }
          check("the aggregation picker is labeled and offers sum, average, minimum, maximum and count", shown && opt() === "sum:Sum,avg:Average,min:Minimum,max:Maximum,count:Count of rows", opt());
          const per = new Map(); t.body.forEach(r => { const k = r[col("project")]; if (!per.has(k)) per.set(k, []); per.get(k).push(+r[col("cases_run")]); });
          const calc = { sum: a => a.reduce((s, v) => s + v, 0), avg: a => a.reduce((s, v) => s + v, 0) / a.length, min: a => Math.min(...a), max: a => Math.max(...a), count: a => a.length }, bad = [];
          for (const a of ["avg", "min", "max", "sum", "count"]) {
            if (shown) pickIn("Combine rows by", a);
            const got = new Map(labels().map((l, i) => [l, +values()[i].replace(/,/g, "")]));
            for (const [k, arr] of per) { const w = calc[a](arr); if (!(Math.abs((got.get(k) ?? NaN) - w) < 1e-6 * Math.max(1, Math.abs(w)) + 5e-5)) bad.push(`${a} ${k} ${got.get(k)}/${w}`); }
          }
          check("each way of combining rows plots what the file's rows give", shown && !bad.length && /^Count of rows by project/.test(q("#csvChart .csv-chart-title").textContent), bad.slice(0, 3).join("; "));
          if (shown) { pickIn("Combine rows by", "avg"); }
          check("the title and text alternative name the way of combining rows", shown && q("#csvChart .csv-chart-title").textContent === "Average of cases_run by project" && /^Bar chart of average of cases_run by project/.test(q("#csvChart svg").getAttribute("aria-label")));
          if (shown) pickIn("Combine rows by", "sum");
          const sortBtn = () => qa("#csvChart .csv-controls button").find(b => /Sort by value/.test(b.textContent)), before = labels();
          const sb = sortBtn(); if (sb) sb.click();
          const ordered = values().map(v => +v.replace(/,/g, "")), pressed = sortBtn() && sortBtn().getAttribute("aria-pressed");
          const sb2 = sortBtn(); if (sb2) sb2.click();
          check("Sort by value orders bars largest first, and pressing it again restores file order", !!sb && pressed === "true" && ordered.length > 1 && ordered.every((v, i) => i === 0 || ordered[i - 1] >= v) && sortBtn().getAttribute("aria-pressed") === "false" && JSON.stringify(labels()) === JSON.stringify(before), `${ordered.join()} / ${pressed}`);
          if (shown) pickIn("X axis", col("week"));
          check("Sort by value is only offered for bars", shown && !!q("#csvChart .cc-line") && !!sortBtn() && sortBtn().hidden);
        } else skip("CSV aggregations: no TPS reports file in the sample");

        // Keyboard points. Synthetic key events stand in here; tests/run_keyboard_checks.mjs presses real keys.
        if (BY_PATH[market]) {
          await csvPage(market); const shown = await chartOn(), plot = q("#csvChart .csv-plot"), path0 = state.route.path, key = (k, extra) => { const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...extra }); plot.dispatchEvent(e); return e; };
          check("the plot is one named Tab stop", shown && !!plot && plot.tabIndex === 0 && plot.getAttribute("role") === "group" && /Left and Right/.test(plot.getAttribute("aria-label") || "") && qa("#csvChart [tabindex]").filter(e => e.tabIndex >= 0).length === 1);
          if (plot) plot.focus();
          const say = async () => { await wait(160); return q("#srStatus").textContent; }, ringAt = () => { const r = q("#csvChart .cc-focus"); return r && r.getAttribute("visibility") === "visible" ? r.getAttribute("x") : null; };
          key("Home"); const first = await say(), x0 = ringAt(); key("ArrowRight"); const second = await say(), x1 = ringAt(); key("End"); const last = await say(), x2 = ringAt(); key("ArrowRight"); const clamped = await say(), x3 = ringAt(); key("ArrowLeft"); const back = await say();
          const lab = labels(), val = values();
          check("Home, Right, End and Left move between bars and announce the label and value", shown && first.startsWith(lab[0] + ": " + val[0]) && second.startsWith(lab[1] + ": " + val[1]) && last.startsWith(lab[lab.length - 1] + ": ") && clamped === last && back.startsWith(lab[lab.length - 2] + ": ") && / of \d+$/.test(first), [first, second, last, clamped, back].join(" | "));
          check("the focus ring follows the keys and stays on the last bar", !!x0 && !!x1 && !!x2 && +x1 > +x0 && +x2 > +x1 && x3 === x2, [x0, x1, x2, x3].join());
          const e1 = key("ArrowRight", { shiftKey: true }), e2 = key("ArrowLeft"); await wait(30);
          check("Left and Right on the plot never step files, with or without Shift", state.route.path === path0 && e2.defaultPrevented && !e1.defaultPrevented && /^#\/p\//.test(location.hash) && decodeURIComponent(location.hash).endsWith(path0));
        } else skip("CSV keyboard: no market sizing file in the sample");

        // A reduced view says what each point stands for
        if (has) {
          const day = i => new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10), long = csvPlan(["d", "n"], Array.from({ length: 3000 }, (_, i) => [day(i), String((i * 37 + 50) % 101)]));
          const box = document.createElement("div"); box.style.width = "700px"; document.body.append(box); const draw = csvChart(box, long); draw();
          const n = box.querySelectorAll("table.sr-only tbody tr").length, foot = box.querySelector(".csv-chart-foot").textContent, noted = [...box.querySelectorAll("table.sr-only tbody tr td:first-child")].filter(t => /(lowest|highest) of \d+ points, \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d\)$/.test(t.textContent)).length;
          const vals = [...box.querySelectorAll("table.sr-only tbody tr td:nth-child(2)")].map(t => +t.textContent);
          check("a long line is drawn from fewer points than the chart is wide, and says so", n > 2 && n <= 700 && new RegExp(`Showing a reduced view: the lowest and highest of each run of points, ${n} of 3,000\\.`).test(foot) && n - noted <= 2 && Math.max(...vals) === 100 && Math.min(...vals) === 0, `${n} points; ${foot}`);
          const rowsT = [...box.querySelectorAll("table.sr-only tbody tr td:first-child")].map(t => t.textContent), sum = box.querySelector("svg").getAttribute("aria-label");
          check("a reduced line still starts and ends on the first and last data points", rowsT[0].startsWith(day(0)) && rowsT[rowsT.length - 1].startsWith(day(2999)) && sum.endsWith(`from ${day(0)} to ${day(2999)}`) && +vals[0] === 50, `${rowsT[0]} | ${rowsT[rowsT.length - 1]} | ${sum}`);
          const plot = box.querySelector(".csv-plot"); plot.focus(); for (const k of ["Home", "ArrowRight"]) plot.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); await wait(160);
          const said = q("#srStatus").textContent, tip = box.querySelector(".cc-tip text").textContent;
          check("the keyboard and hover readouts of a reduced point say which run it stands for", /: \d+ \((lowest|highest) of \d+ points, \d{4}-\d\d-\d\d to \d{4}-\d\d-\d\d\), 2 of \d+$/.test(said) && /: \d+ · (lowest|highest) of \d+$/.test(tip), said + " | " + tip);
          const small = csvPlan(["d", "n"], Array.from({ length: 40 }, (_, i) => [day(i), String(i)])); box.replaceChildren(); csvChart(box, small)();
          check("a short line is drawn whole, with no reduced-view note", box.querySelectorAll("table.sr-only tbody tr").length === 40 && !/reduced view/.test(box.querySelector(".csv-chart-foot").textContent));
          box.remove();
        }

        // Contrast in both themes: text 4.5:1, marks, axes and focus rings 3:1 (gridlines are decoration and are not measured)
        if (has && BY_PATH[market] && BY_PATH[ledger]) {
          const host = document.createElement("div"); document.body.append(host);
          const probe = v => { const e = document.createElement("div"); e.style.backgroundColor = `var(${v})`; document.body.append(e); const c = channels(getComputedStyle(e).backgroundColor).slice(0, 3); e.remove(); return c; };
          const weak = [], seen = new Set();
          const mt = await load(market), lt = await load(ledger);
          for (const [kind, plan] of [["bars", csvPlan(mt.head, mt.body)], ["line", csvPlan(lt.head, lt.body)]]) {
            host.replaceChildren(); csvChart(host, plan)();
            const neg = kind === "bars" ? csvPlan(["k", "n"], [["a", "5"], ["b", "-3"], ["c", "2"]]) : null; // a negative bar draws the zero line
            const extra = document.createElement("div"); host.append(extra); if (neg) csvChart(extra, neg)();
            const at = (sel, root = host) => { const e = root.querySelector(sel); if (e) seen.add(sel); return e; };
            for (const theme of ["light", "dark"]) {
              PREFS.theme = theme; applyTheme(); const bg = probe("--bg"), surface = probe("--surface"), ok = (n, a, b, min) => { const r = contrast(a, b); if (r < min) weak.push(`${theme} ${kind} ${n} ${r.toFixed(2)}`); };
              const fill = (e, p = "fill") => channels(getComputedStyle(e)[p]).slice(0, 3);
              const tick = at(".cc-tick"); if (tick) ok("tick text", fill(tick), bg, 4.5);
              const val = at(".cc-val"); if (val) ok("value text", fill(val), bg, 4.5);
              const bar = at(".cc-bar"), vin = at(".cc-val-in"); if (bar) ok("bar", fill(bar), bg, 3); if (bar && vin) ok("value text on bar", fill(vin), fill(bar), 4.5);
              const line = at(".cc-line"); if (line) ok("line", fill(line, "stroke"), bg, 3);
              const pt = at(".cc-pt:not(.cc-hover)"); if (pt) ok("point", fill(pt), bg, 3);
              const axis = at(".cc-axis"); if (axis) ok("axis", fill(axis, "stroke"), bg, 3);
              const zero = at(".cc-zero", extra); if (zero) ok("zero line", fill(zero, "stroke"), bg, 3);
              const ring = at(".cc-focus"); if (ring) ok("mark focus ring", fill(ring, "stroke"), bg, 3);
              const tip = at(".cc-tip text"); if (tip) ok("tooltip text", fill(tip), surface, 4.5);
              ok("plot focus ring", probe("--accent"), bg, 3);
            }
          }
          const need = [".cc-tick", ".cc-val", ".cc-bar", ".cc-val-in", ".cc-line", ".cc-pt:not(.cc-hover)", ".cc-axis", ".cc-zero", ".cc-focus", ".cc-tip text"].filter(s => !seen.has(s));
          host.remove(); PREFS.theme = "system"; applyTheme();
          check("chart text reaches 4.5:1 and marks, axes and focus rings reach 3:1 in both themes", !weak.length && !need.length, weak.join(", ") + (need.length ? " not drawn: " + need.join(" ") : ""));
        } else skip("CSV chart contrast: no market sizing or ledger file in the sample");

        // Hostile text through the whole path: the table, every picker choice, sorting, the keys and what is announced
        if (BY_PATH[market] && typeof wireCsv === "function") {
          await csvPage(market);
          const q4 = v => '"' + v.replace(/"/g, '""') + '"', head = ["<img src=x onerror=window.rpXss=1>", "<svg onload=window.rpXss=2>", "n"];
          const evilRows = [["<b>a</b>", "<script>window.rpXss=3</script>", "1"], ["<i onclick=window.rpXss=4>b</i>", '"><img src=x onerror=window.rpXss=5>', "2"], ["<b>a</b>", "javascript:window.rpXss=6", "3"], ["<i onclick=window.rpXss=4>b</i>", "<a href=x onfocus=window.rpXss=7 autofocus>c</a>", "4"], ["<b>a</b>", "</td><iframe srcdoc='<script>top.rpXss=8</script>'>", "5"]];
          wireCsv([head, ...evilRows].map(r => r.map(q4).join(",")).join("\n"), ",");
          const on = await chartOn(), run = () => qa("#mainBody *").filter(e => [...e.attributes].some(a => /^on/i.test(a.name))).length;
          const sel = l => qa("#csvChart select").find(x => x.parentElement.textContent.trim().startsWith(l));
          let handlers = run(), unexpected = new Set(), sortFound = false;
          const plot = q("#csvChart .csv-plot"), sortB = () => qa("#csvChart .csv-controls button").find(b => /Sort by value/.test(b.textContent));
          for (const x of sel("X axis") ? [...sel("X axis").options].map(o => o.value) : []) for (const a of sel("Combine rows by") ? [...sel("Combine rows by").options].map(o => o.value) : []) {
            pickIn("X axis", x); pickIn("Combine rows by", a);
            if (sortB() && !sortB().hidden) { sortFound = true; sortB().click(); }
            const pl = q("#csvChart .csv-plot"); if (pl) { pl.focus(); for (const k of ["Home", "ArrowRight", "End"]) pl.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); }
            handlers += run();
            qa("#csvChart *").forEach(e => { if (!/^(DIV|H2|P|SPAN|LABEL|SELECT|OPTION|INPUT|BUTTON|SVG|LINE|TEXT|RECT|CIRCLE|POLYLINE|G|TABLE|CAPTION|THEAD|TBODY|TR|TH|TD)$/i.test(e.tagName)) unexpected.add(e.tagName); });
          }
          pickIn("X axis", "0"); pickIn("Combine rows by", "sum");
          const pl2 = q("#csvChart .csv-plot"); if (pl2) { pl2.focus(); pl2.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })); }
          await wait(160);
          const said = q("#srStatus").textContent, shownTitle = (q("#csvChart .csv-chart-title") || {}).textContent || "";
          const leaked = performance.getEntriesByType("resource").filter(r => /\/x(\?|$)/.test(r.name)).length;
          check("hostile text in a CSV's header and cells runs nothing through the table, every picker choice, sorting, the keys and the announcements", on && sortFound && !!plot && handlers === 0 && !unexpected.size && window.rpXss === undefined && !qa("#mainBody img, #mainBody script, #mainBody iframe, #mainBody a[href='x']").length && leaked === 0 && said.includes("<b>a</b>") && shownTitle.includes("<img src=x onerror=window.rpXss=1>") && !q("#srStatus *"), `handlers ${handlers}, tags ${[...unexpected].join()}, xss ${window.rpXss}, leaked ${leaked}, said "${said}"`);
        } else skip("CSV hostile text: no market sizing file or no wireCsv");
      }

      // The type badges: each label is readable on its fill, in both themes
      const chips = ["md", "html", "data", "code", "media", "other"].map(g => { const e = document.createElement("span"); e.className = "tbadge g-" + g; e.textContent = "X"; document.body.append(e); return [g, e]; });
      const weak = [];
      for (const theme of ["light", "dark"]) {
        PREFS.theme = theme; applyTheme();
        for (const [g, e] of chips) { const cs = getComputedStyle(e), r = contrast(channels(cs.color), channels(cs.backgroundColor)); if (r < 4.5) weak.push(`${theme} ${g} ${r.toFixed(2)}`); }
      }
      chips.forEach(([, e]) => e.remove()); Object.assign(PREFS, { theme: "system" }); applyTheme();
      check("type badge labels reach 4.5:1 in both themes", !weak.length, weak.join(", "));
      const seg = document.createElement("div"); seg.className = "seg"; seg.innerHTML = '<button class="active">X</button>'; document.body.append(seg);
      const segWeak = [];
      for (const theme of ["light", "dark"]) { PREFS.theme = theme; applyTheme(); const cs = getComputedStyle(seg.firstChild), r = contrast(channels(cs.color), channels(cs.backgroundColor)); if (r < 4.5) segWeak.push(`${theme} ${r.toFixed(2)}`); }
      seg.remove(); Object.assign(PREFS, { theme: "system" }); applyTheme();
      check("the pressed segmented button reaches 4.5:1 in both themes", !segWeak.length, segWeak.join(", "));
    }

    // Map: the layout, the route, its cells, the table fallback, the keys and the label colors (docs/features.md, Map)
    {
      const until = async (test, ms = 3000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const visit = async (hash, ready) => { if (location.hash === hash) renderRoute(true); else location.hash = hash; return until(ready); };
      const onMap = () => state.route && state.route.kind === "map" && q("#mapBox .m-c, #mainBody .error-banner");
      const rootMap = () => onMap() && state.route.path === "" && state.route.missing === undefined;
      // The map code may be missing, as on an older viewer. These stand-ins let every check run and fail by name.
      const mh = p => typeof mapHref === "function" ? mapHref(p) : "missing mapHref", mt = () => typeof mapTree === "function" ? mapTree() : new Map([["", { kids: [] }]]);
      const layoutOk = typeof treemapLayout === "function";
      check("the map layout function exists", layoutOk);
      if (layoutOk) {
        // 1. Areas add up, no two rectangles overlap, and every rectangle lies inside the container
        let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        const sizes = [[1000, 625], [320, 300], [1000, 120]], bad = [];
        for (const [W, H] of sizes) for (const n of [1, 2, 7, 60, 400]) {
          const items = Array.from({ length: n }, () => ({ weight: 1 + rnd() * 99 })).sort((a, b) => b.weight - a.weight), rs = treemapLayout(items, 10, 20, W, H);
          const sum = rs.reduce((s, r) => s + r.w * r.h, 0), inside = rs.every(r => r.x >= 10 - 1e-6 && r.y >= 20 - 1e-6 && r.x + r.w <= 10 + W + 1e-6 && r.y + r.h <= 20 + H + 1e-6);
          let overlap = false;
          for (let i = 0; i < rs.length && !overlap; i++) for (let j = i + 1; j < rs.length; j++) {
            const a = rs[i], b = rs[j]; if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6) { overlap = true; break; }
          }
          const share = items.every((it, i) => Math.abs(rs[i].w * rs[i].h / (W * H) - it.weight / items.reduce((s, x) => s + x.weight, 0)) < 1e-6);
          if (Math.abs(sum - W * H) > W * H * 0.005 || !inside || overlap || !share || rs.length !== n) bad.push(`${n} in ${W}x${H}`);
        }
        check("map layout: areas add up, nothing overlaps and everything stays inside", !bad.length, bad.join("; "));
        // 2. One huge file beside many small ones: square-root weights keep every small file drawable
        const docs = Array.from({ length: 40 }, (_, i) => 1024 * (1 + (i % 10))), all = [200 * 1048576, ...docs].map(b => ({ weight: Math.sqrt(b) })).sort((a, b) => b.weight - a.weight);
        const big = treemapLayout(all, 0, 0, 1000, 625), small = big.filter(r => r !== big[0]);
        check("map layout: with one 200 MB file, every 1 to 10 KB file is still at least 3 px wide and high", small.length === 40 && small.every(r => r.w >= 3 && r.h >= 3), `smallest ${Math.min(...small.map(r => Math.min(r.w, r.h))).toFixed(1)} px`);
        check("map layout: an empty list, zero weights and zero size do not throw", treemapLayout([], 0, 0, 100, 100).length === 0 && treemapLayout([{ weight: 0 }], 0, 0, 100, 100)[0].w === 0 && treemapLayout([{ weight: 5 }], 0, 0, 0, 0)[0].h === 0);
      }

      // Dense folders: nothing draws below the minimum size, nothing overlaps, and the cell count is capped
      const planOk = typeof mapPlan === "function";
      check("the map planner exists", planOk);
      if (planOk) {
        const flat = (n, bytes) => { const kids = Array.from({ length: n }, (_, i) => ({ file: { group: "md" }, path: "x/f" + i, name: "f" + i, files: 1, bytes: bytes(i), w: Math.sqrt(Math.max(bytes(i), 1)), last: "" })).sort((a, b) => b.w - a.w); return { path: "x", name: "x", kids, files: n, bytes: kids.reduce((s, k) => s + k.bytes, 0), w: kids.reduce((s, k) => s + k.w, 0), last: "" }; };
        const judge = (name, node, W, H, filesTotal, rectH = 0) => {
          const plan = mapPlan(node, W, H), problems = [], rs = plan.map(e => e.r), t0 = performance.now();
          if (plan.length > 1500) problems.push(plan.length + " cells");
          const small = plan.filter(e => !e.strip && (e.r.w < 23.9 || e.r.h < 15.9)).length; if (small) problems.push(small + " below 24x16");
          for (let i = 0; i < rs.length && problems.length < 4; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01) { problems.push("overlap"); break; } }
          const tall = plan.filter(e => e.n.merged && rectH && e.r.h > Math.max(16, rectH / 4) + 0.01).length; if (tall) problems.push("a too-small cell takes more than a quarter of the height");
          const counted = plan.reduce((s, e) => s + (e.strip ? 0 : e.n.files), 0); if (counted !== filesTotal) problems.push(`${counted} of ${filesTotal} files accounted for`);
          check(name, !problems.length, problems.join("; ") + ` (${plan.length} cells)`); return plan;
        };
        const dense = judge("a folder of 5,000 files at phone width draws no cell below 24 by 16 px, no overlap, at most 1,500 cells", flat(5000, i => 500 + (i % 50) * 100), 343, 300, 5000);
        check("the files too small to draw share one cell that opens the table", dense.some(e => e.n.merged && !e.n.zoom && e.n.files > 1000), dense.filter(e => e.n.merged).map(e => e.n.files).join());
        judge("a 100 MiB file beside an empty file still draws two usable cells", flat(2, i => i ? 0 : 100 * 1048576), 1000, 600, 2);
        const big = judge("a folder of 20,000 files on a wide screen stays within the cell cap", flat(20000, i => 1 + (i * 7919) % 90000), 1000, 600, 20000);
        check("the cap merges the rest into smaller files cells, not drops them", big.length <= 1500 && big.some(e => e.n.merged));
        const nest = { path: "", name: "", kids: [flat(3000, i => 800 + i), flat(10, i => 5000)].map((k, i) => Object.assign(k, { path: "d" + i, name: "d" + i })), files: 3010, bytes: 1, w: 1, last: "" };
        nest.kids.forEach(k => k.kids.forEach(c => { c.path = k.path + "/" + c.name; })); nest.w = nest.kids.reduce((s, k) => s + k.w, 0); nest.kids.sort((a, b) => b.w - a.w);
        judge("a nested map of a dense folder and a small one keeps the same rules", nest, 700, 420, 3010);
        // Equal files that fit in a grid are all drawn: nothing collapses into the too-small cell
        const eq = judge("210 equal files at 343 by 300 all fit, so none is merged", flat(210, () => 5000), 343, 300, 210, 300);
        check("a folder whose files all fit as a grid draws every file", eq.length === 210 && !eq.some(e => e.n.merged), `${eq.length} cells, ${eq.filter(e => e.n.merged).length} merged`);
        // A too-small cell must not push a surviving file under the minimum
        const dirNode = { path: "x/dir", name: "dir", kids: [{ file: { group: "md" }, path: "x/dir/a", name: "a", files: 1, bytes: 400, w: 20, last: "" }, { file: { group: "md" }, path: "x/dir/b", name: "b", files: 1, bytes: 1, w: 1, last: "" }], files: 2, bytes: 401, w: 21, last: "" };
        const mixed = flat(15, () => 3600); mixed.kids.push(dirNode); mixed.kids.sort((a, b) => b.w - a.w); mixed.files = 17; mixed.bytes = 54401;
        judge("fifteen 3,600 byte files beside a folder of two tiny files at 320 by 300 keep every cell at the minimum", mixed, 320, 300, 17, 300);
        // The cell cap is reached, counted over strips and the too-small cells, and never passed
        const capped = judge("5,000 equal files on a very large map stop at exactly the 1,500-cell cap", flat(5000, () => 1000), 2400, 1400, 5000, 1400);
        check("the capped map has 1,500 cells and a too-small cell for the rest", capped.length === 1500 && capped.filter(e => e.n.merged).length === 1, `${capped.length} cells`);
        const grid = { path: "", name: "", kids: Array.from({ length: 60 }, (_, i) => { const k = flat(60, () => 2000 + i); return Object.assign(k, { path: "d" + i, name: "d" + i, kids: k.kids.map(c => Object.assign(c, { path: "d" + i + "/" + c.name })) }); }), files: 3600, bytes: 1, w: 1, last: "" };
        grid.kids.sort((a, b) => b.w - a.w);
        const levels = judge("sixty folders of sixty files on a very large map count folder strips toward the cap", grid, 2400, 1400, 3600);
        check("strips and cells together reach the cap and do not pass it", levels.length === 1500 && levels.some(e => e.strip), `${levels.length} cells`);
        // Cell keys are unique by kind, so a folder's too-small cell and a file named a... never collide
        const keyOf = html => (html.match(/data-k="([^"]*)"/) || [])[1];
        const kAgg = keyOf(mapCell({ merged: true, path: "a", zoom: true, files: 2, bytes: 3 }, { x: 0, y: 0, w: 30, h: 20 })), kFile = keyOf(mapCell({ file: { group: "md" }, path: "a\u2026", name: "a", files: 1, bytes: 1 }, { x: 0, y: 0, w: 30, h: 20 })), kDir = keyOf(mapCell({ path: "a", name: "a", kids: [], files: 1, bytes: 1 }, { x: 0, y: 0, w: 30, h: 20 }));
        check("map cell keys differ by kind and path", new Set([kAgg, kFile, kDir]).size === 3 && !!kAgg && !!kFile && !!kDir, [kAgg, kFile, kDir].join(" | "));
      }

      // Names that are also Object.prototype names must not be mistaken for files
      check("a missing folder's route key cannot match a real folder named missing:old", typeof routeKey === "function" && routeKey({ kind: "map", path: "missing:old" }) !== routeKey({ kind: "map", path: "", missing: "old" }) && routeKey({ kind: "map", path: "" }) !== routeKey({ kind: "map", path: "", missing: "" }));
      { // a file extension that is an Object.prototype name gets a plain badge, and a broken size does not blank the map
        const keep = [CONFIG, COMMITS, FILES, BY_PATH, RENAMES, OUTPUTS];
        try { loadData({ config: {}, commits: [], files: [{ path: "doc.constructor", bytes: 3 }, { path: "x.__proto__", bytes: 3 }], renames: {} }); check("an extension named constructor or __proto__ gets a plain badge", FILES.every(f => typeof f.label === "string" && f.group === "other") && FILES[0].label === "CONST", FILES.map(f => f.label).join()); }
        finally { [CONFIG, COMMITS, FILES, BY_PATH, RENAMES, OUTPUTS] = keep; }
        if (typeof mapTree === "function") {
          const bad = { ...FILES[0], path: "zz-broken.txt", name: "zz-broken.txt", dir: "", ext: "txt", label: "TXT", group: "other", bytes: NaN };
          FILES.push(bad); BY_PATH[bad.path] = bad; MAP_NODES = null;
          try { await visit("#/map", () => state.route && state.route.kind === "map" && state.route.path === "" && q("#mapBox .m-c")); check("one file with a broken size does not blank the map", qa("#mapBox .m-c").length > 3, qa("#mapBox .m-c").length + " cells"); }
          finally { FILES.splice(FILES.indexOf(bad), 1); delete BY_PATH[bad.path]; MAP_NODES = null; }
        }
      }
      check("path lookups ignore names such as constructor and toString", BY_PATH.constructor === undefined && BY_PATH.toString === undefined && RENAMES.constructor === undefined && BY_PATH.__proto__ === undefined);
      if (typeof mapTree === "function") {
        const base = FILES[0], fake = { ...base, path: "constructor/a.txt", name: "a.txt", dir: "constructor", ext: "txt", label: "TXT", group: "other", bytes: 5000 }, fakeRoot = { ...base, path: "toString", name: "toString", dir: "", ext: "", label: "FILE", group: "other", bytes: 60000 };
        FILES.push(fake, fakeRoot); BY_PATH[fake.path] = fake; BY_PATH[fakeRoot.path] = fakeRoot; DIRS.add("constructor"); MAP_NODES = null;
        try {
          const savedView = state.view; state.view = "folders";
          try { renderSidebar(); } catch (e) { check("the tree builds with a folder named constructor", false, e.message); }
          check("a folder named constructor is a folder in the tree and on the home page", !!q('#navView [data-folder="constructor"]') && renderHome().includes('data-folder="constructor"') && /constructor<\/b><span>1 files/.test(renderHome().replace(/<svg.*?<\/svg>/g, "")), "");
          state.view = savedView;
          await visit("#/map", () => state.route && state.route.kind === "map" && state.route.path === "" && q('#mapBox [data-p="constructor"]'));
          const dir = q('#mapBox [data-p="constructor"]'); if (dir) dir.focus();
          const f1 = (q("#mapInfo") || { textContent: "" }).textContent.includes("constructor/") && (q("#mapInfo") || { textContent: "" }).textContent.includes("1 file");
          const file = q('#mapBox [data-p="toString"]'); if (file) file.focus();
          const f2 = (q("#mapInfo") || { textContent: "" }).textContent.includes("toString") && (q("#mapInfo") || { textContent: "" }).textContent.includes("58.6 KB");
          check("the map's details line works for a folder named constructor and a file named toString", !!dir && !!file && f1 && f2, JSON.stringify([!!dir, !!file, f1, f2, (q("#mapInfo") || { textContent: "" }).textContent]));
          await visit("#/map/constructor", () => state.route && state.route.path === "constructor" && q("#mapBox .m-c"));
          check("a map of a folder named constructor opens", state.route.path === "constructor" && qa("#mapBox .m-c").length === 1);
        } finally {
          FILES.splice(FILES.indexOf(fake), 1); FILES.splice(FILES.indexOf(fakeRoot), 1); delete BY_PATH[fake.path]; delete BY_PATH[fakeRoot.path]; DIRS.delete("constructor"); MAP_NODES = null;
          try { renderSidebar(); } catch (e) { /* the fake folder is gone, so this only fails if the tree is already broken */ }
        }
      } else check("a folder named constructor is a folder in the tree and on the home page", false, "no map code");

      // 3. The route draws every file of the folder, as a cell or inside a folder cell
      const leafDirs = [...DIRS].filter(d => FILES.filter(f => f.dir === d).length > 1 && FILES.every(f => !f.path.startsWith(d + "/") || f.dir === d));
      const cellsNow = () => qa("#mapBox .m-c");
      if (await visit("#/map", rootMap)) {
        const cells = cellsNow(), total = cells.reduce((s, c) => s + Number(c.dataset.n), 0);
        check("the map route draws every file in the repository once", cells.length > 0 && total === FILES.length, `${total} of ${FILES.length} files in ${cells.length} cells`);
        const strips = cells.filter(c => c.dataset.n === "0"), deep = strips.filter(c => c.dataset.p.includes("/"));
        check("folders with room show their children inside, down to a third level", strips.length > 0 && strips.every(s => cells.some(c => c !== s && c.dataset.p.startsWith(s.dataset.p + "/"))) && deep.length > 0 && cells.some(c => c.dataset.file !== undefined && c.dataset.p.split("/").length >= 3), `${strips.length} strips, ${deep.length} below the first level, ${cells.length} cells`);
        const empty = cells.filter(c => c.classList.contains("m-dir") && c.dataset.n !== "0" && !c.dataset.m && c.offsetWidth >= 70 && c.offsetHeight >= 36 && !c.querySelector(".m-sub"));
        check("a folder cell with room says its file count and size", !empty.length, empty.map(c => c.dataset.p).join());
        const sh = qa("h1").filter(h => !h.closest(".md-body")).map(h => h.textContent.trim());
        check("the map route has one h1 and announces itself", sh.length === 1 && sh[0] === "Map of the repository" && await until(() => q("#srStatus").textContent === "Opened Map of the repository", 1500), sh.join("|") + " / " + q("#srStatus").textContent);
        check("every map cell is a link named with its path", cells.every(c => c.tagName === "A" && c.getAttribute("href").startsWith("#/") && (c.getAttribute("aria-label") || "").startsWith(c.dataset.p)), `${cells.filter(c => !(c.getAttribute("aria-label") || "").startsWith(c.dataset.p)).length} unnamed`);
        check("map file cells say size and type, and folder cells say how many files", cells.every(c => c.dataset.m ? /\d+ files? too small to draw, /.test(c.getAttribute("aria-label")) : c.dataset.file !== undefined ? /, [\d.]+ (B|KB|MB), \w+$/.test(c.getAttribute("aria-label")) : /, folder, \d+ files?, /.test(c.getAttribute("aria-label"))));
        check("every map cell has its own key", new Set(cells.map(c => c.dataset.k)).size === cells.length && cells.every(c => /^(f|d|agg):/.test(c.dataset.k || "")), `${new Set(cells.map(c => c.dataset.k)).size} keys for ${cells.length} cells`);
        const tabs = cells.filter(c => c.getAttribute("tabindex") === "0");
        check("the map is one Tab stop", tabs.length === 1 && cells.every(c => c === tabs[0] || c.getAttribute("tabindex") === "-1"), `${tabs.length} cells have tabindex 0`);
        const sep = getComputedStyle(cells[0]);
        check("map cells are separated by a 1px line in the page background", sep.borderRightWidth === "1px" && sep.borderBottomWidth === "1px" && sep.borderRightColor === getComputedStyle(document.body).backgroundColor, sep.borderRightColor);
      } else check("the map route draws", false, "no cells");
      check("home links to the map", await visit("#/", () => state.route && state.route.kind === "home" && q('#mainBody a[href="#/map"]')));
      const topDir = [...DIRS].find(d => !d.includes("/"));
      if (topDir) check("a folder page links to its map", await visit("#/f/" + topDir, () => state.route && state.route.kind === "f" && q("#headerRow2 .row2-right")) && !!q(`#headerRow2 a[href="${mh(topDir)}"]`));
      if (leafDirs.length) {
        const d = leafDirs[0], inDir = FILES.filter(f => f.dir === d), top = inDir.slice().sort((a, b) => b.bytes - a.bytes)[0];
        if (await visit("#/map/" + d.split("/").map(encodeURIComponent).join("/"), () => onMap() && state.route.path === d)) {
          const cells = cellsNow(), area = c => parseFloat(c.style.width) * parseFloat(c.style.height), largest = cells.slice().sort((a, b) => area(b) - area(a))[0];
          check("a folder's map has one cell per file, and the largest file has the largest cell", cells.length === inDir.length && largest.dataset.p === top.path, `${cells.length} cells for ${inDir.length} files, largest ${largest.dataset.p}`);
          // 6. The table lists the folder's contents by true size, largest first
          const rows = qa(".map-page table.files tbody tr"), want = mt().get(d).kids.slice().sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
          check("the map table lists the same files, largest first, with true sizes", rows.length === want.length && rows.every((r, i) => r.querySelector("a").textContent === want[i].name && r.children[2].textContent === fmtBytes(want[i].bytes)), rows.map(r => r.querySelector("a").textContent).join());
        } else check("a folder's map has one cell per file", false, "route " + location.hash);
      } else skip("map of a folder with only files: every folder here holds another folder");

      // 4. A folder cell zooms and the breadcrumb follows. A file cell opens the file.
      if (await visit("#/map", rootMap)) {
        const strip = cellsNow().find(c => c.dataset.n === "0" || c.classList.contains("m-dir"));
        if (strip) {
          const dest = strip.dataset.p; strip.click();
          const ok = await until(() => state.route.kind === "map" && state.route.path === dest && q("#mapBox .m-c"));
          const trail = q(".map-crumbs [aria-current]");
          check("a folder cell zooms the map, and the breadcrumb and heading follow", ok && location.hash === mh(dest) && trail && trail.textContent === dest.split("/").pop() && q("h1.primary-filename").textContent === "Map of " + dest, location.hash);
          const up = q(".map-crumbs a");
          check("the breadcrumb goes back up", !!up && up.getAttribute("href") === "#/map");
          if (up) { up.click(); check("the root crumb returns to the whole map", await until(() => state.route.path === "")); }
        } else skip("map zoom: the root map has no folder cell");
        await visit("#/map", rootMap);
        const fileCell = cellsNow().find(c => c.dataset.file !== undefined);
        if (fileCell) { const p = fileCell.dataset.file; fileCell.click(); check("a file cell opens the file", await until(() => state.route.kind === "p" && state.route.path === p) && location.hash === pageHref(p), location.hash); }
        else skip("map file click: no file cell at the root");
      }
      // 5. A folder that does not exist
      await visit("#/map/not-a-folder", () => state.route && state.route.missing !== undefined && q("#mainBody .error-banner"));
      const missingH1 = qa("h1").filter(h => !h.closest(".md-body")).map(h => h.textContent.trim());
      check("a map of a missing folder has its own heading and route key", missingH1.length === 1 && missingH1[0] === "Map: not-a-folder is not a folder" && typeof routeKey === "function" && routeKey(state.route) !== routeKey({ kind: "map", path: "" }) && routeName(state.route) === missingH1[0], missingH1.join("|"));
      check("a map of a missing folder says so and draws no cells", !!q("#mainBody .error-banner") && q("#mainBody .error-banner").getAttribute("role") === "alert" && !cellsNow().length && !!q('#mainBody a[href="#/map"]'));

      // 7. Keys: the arrow keys walk the cells in layout order
      if (await visit("#/map", rootMap)) {
        const cells = cellsNow(), key = k => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
        const at = () => cells.indexOf(document.activeElement), trace = [];
        cells[0].focus(); for (const k of ["ArrowDown", "ArrowRight", "ArrowLeft", "ArrowUp", "End", "Home", "ArrowUp"]) { key(k); trace.push(at()); }
        check("each map arrow key lands on the expected cell, and Home and End jump", cells.length > 3 && JSON.stringify(trace) === JSON.stringify([1, 2, 1, 0, cells.length - 1, 0, 0]), JSON.stringify(trace));
        check("the cell that has focus is the one Tab stop", cells.filter(c => c.tabIndex === 0).length === 1 && cells[0].tabIndex === 0);
        cells[2].focus();
        check("a focused map cell shows its details", (q("#mapInfo") || { textContent: "" }).textContent.includes(cells[2].dataset.p), (q("#mapInfo") || { textContent: "" }).textContent);
      }

      // 8. Every label reads at 4.5 to 1 against its own fill, in both themes, for every file type
      const chan = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a, b) => { const x = lum(chan(a)), y = lum(chan(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      if (await visit("#/map", rootMap)) {
        const probes = ["md", "html", "data", "code", "media", "other"].map(g => { const a = document.createElement("a"); a.className = "m-c m-file g-" + g; a.textContent = g; q("#mapBox").append(a); return a; });
        const folderProbe = document.createElement("a"); folderProbe.className = "m-c m-dir"; q("#mapBox").append(folderProbe); probes.push(folderProbe);
        const low = [];
        for (const theme of ["light", "dark"]) {
          PREFS.theme = theme; applyTheme();
          for (const el of [...probes, ...cellsNow().filter(c => c.textContent)]) { const s = getComputedStyle(el), r = ratio(s.color, s.backgroundColor); if (r < 4.5) low.push(`${theme} ${el.className} ${r.toFixed(2)}`); }
        }
        probes.forEach(p => p.remove()); PREFS.theme = defaults.theme; applyTheme();
        check("map labels reach 4.5 to 1 on every file type fill, light and dark", !low.length, low.slice(0, 4).join("; "));
      }
    }

    // Map, phase 2: color by last change and the area toggle, both reader settings (docs/settings-spec.md, Map)
    {
      const until = async (test, ms = 3000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const visit = async (hash, ready) => { if (location.hash === hash) renderRoute(true); else location.hash = hash; return until(ready); };
      // Each check runs alone, so on a viewer without the feature it fails by name instead of stopping the run.
      const attempt = async (name, fn) => { try { const r = await fn(); check(name, r === true, r === true ? undefined : String(r)); } catch (e) { check(name, false, e.message); } };
      const rootMap = () => state.route && state.route.kind === "map" && state.route.path === "" && state.route.missing === undefined && q("#mapBox .m-c");
      const spec = k => (typeof PREF_SPEC !== "undefined" && PREF_SPEC[k]) || [null, () => false, undefined];
      const cellsNow = () => qa("#mapBox .m-c"), fileCells = () => qa("#mapBox .m-file[data-file]");
      const press = (pref, val) => { const b = q(`.map-tools [data-pref="${pref}"][data-val="${val}"]`); if (!b) throw new Error("no toolbar button for " + pref + " " + val); b.click(); };
      const STEP = ["No date", "Oldest", "Older", "Middle", "Newer", "Newest"];
      const tm = f => Date.parse(f.last.date), under = d => FILES.filter(f => !d || f.path.startsWith(d + "/"));
      // An independent statement of the rule: the step holding the middle of a file's rank among the times
      const expect = (files, f) => { const ts = files.map(tm).filter(Number.isFinite), t = tm(f); if (!Number.isFinite(t)) return 0; return 1 + Math.min(4, Math.floor(5 * (ts.filter(x => x < t).length + ts.filter(x => x === t).length / 2) / ts.length)); };
      const storedKeys = ["rp.map.color", "rp.map.scale"];

      // Registry
      await attempt("the map settings have keys, defaults and validators in the registry", () => {
        const got = { c: spec("mapColor")[2], s: spec("mapScale")[2], kc: typeof KEYS !== "undefined" && KEYS.mapColor, ks: typeof KEYS !== "undefined" && KEYS.mapScale, pc: spec("mapColor")[0], ps: spec("mapScale")[0] };
        return (got.c === "type" && got.s === "sqrt" && got.kc === "rp.map.color" && got.ks === "rp.map.scale" && got.pc === got.kc && got.ps === got.ks) || JSON.stringify(got);
      });
      await attempt("the map settings accept only their own values", () => {
        const ok = (k, good, bad) => good.every(v => spec(k)[1](v)) && bad.every(v => !spec(k)[1](v));
        const junk = [null, undefined, true, 0, 1, "", "blue", ["age"], ["linear"], {}, { a: 1 }, NaN];
        return (ok("mapColor", ["type", "age"], [...junk, "AGE", "Type"]) && ok("mapScale", ["sqrt", "linear"], [...junk, "log", "Linear", "SQRT"])) || "a validator took a wrong value or a good one was refused";
      });
      await attempt("broken, wrong-type and unknown stored map values fall back to the defaults", () => {
        const bad = ['"blue"', "5", '["age"]', "{not json", "null", "true", '""', '"AGE"', '{"x":1}', '"linear"'];
        const held = {}; storedKeys.forEach(k => { held[k] = localStorage.getItem(k); });
        try {
          const wrong = [];
          for (const [pref, key, other] of [["mapColor", "rp.map.color", '"linear"'], ["mapScale", "rp.map.scale", '"age"']]) {
            for (const raw of bad.filter(r => r !== '"linear"' || pref === "mapColor")) { localStorage.setItem(key, raw); if (load(key, spec(pref)[1], spec(pref)[2]) !== spec(pref)[2] || spec(pref)[2] === undefined) wrong.push(pref + " " + raw); }
            localStorage.setItem(key, other); if (load(key, spec(pref)[1], spec(pref)[2]) !== spec(pref)[2] || spec(pref)[2] === undefined) wrong.push(pref + " " + other);
            localStorage.setItem(key, pref === "mapColor" ? '"age"' : '"linear"'); if (load(key, spec(pref)[1], spec(pref)[2]) === spec(pref)[2]) wrong.push(pref + " a good value was lost");
          }
          return !wrong.length || wrong.slice(0, 4).join("; ");
        } finally { storedKeys.forEach(k => { if (held[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, held[k]); }); }
      });

      // Age steps, as a pure function
      await attempt("age steps rank the files: even shares, equal times share a step, one old file does not flatten the scale", () => {
        if (typeof mapAgeSteps !== "function") return "no mapAgeSteps";
        const even = mapAgeSteps(Array.from({ length: 50 }, (_, i) => i * 1000)), counts = [1, 2, 3, 4, 5].map(s => even.filter(x => x === s).length);
        const mono = even.every((s, i) => i === 0 || s >= even[i - 1]);
        const outlier = mapAgeSteps([0, ...Array.from({ length: 99 }, (_, i) => 1e12 + i * 1000)]), oc = [1, 2, 3, 4, 5].map(s => outlier.filter(x => x === s).length);
        const ties = mapAgeSteps([5, 5, 5, 9, 9, 1]), alone = mapAgeSteps([7, 7, 7]), none = mapAgeSteps([NaN, 3, NaN]), empty = mapAgeSteps([]);
        return (counts.every(c => c === 10) && mono && oc.every(c => c >= 19 && c <= 21) && ties[0] === ties[1] && ties[1] === ties[2] && ties[3] === ties[4] && ties[5] < ties[0] && ties[0] < ties[3] && alone.every(s => s === alone[0] && s >= 1 && s <= 5) && none[0] === 0 && none[2] === 0 && none[1] >= 1 && empty.length === 0)
          || JSON.stringify({ counts, mono, oc, ties, alone, none });
      });

      // The toolbar
      await attempt("the map has a toolbar of two labeled groups of real buttons, one pressed in each", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        const groups = qa(".map-tools [role=group]"), names = groups.map(g => (document.getElementById(g.getAttribute("aria-labelledby")) || {}).textContent);
        const btns = qa(".map-tools button"), per = groups.map(g => [...g.querySelectorAll("button")]);
        const bar = q(".map-bar");
        return (groups.length === 2 && names.join() === "Color,Area" && btns.length === 4 && btns.every(b => b.type === "button" && b.hasAttribute("aria-pressed") && b.tabIndex >= 0 && b.textContent.trim()) && per.every(l => l.length === 2 && l.filter(b => b.getAttribute("aria-pressed") === "true").length === 1) && !!bar && !bar.contains(q(".map-tools")))
          || JSON.stringify({ n: groups.length, names, btns: btns.length });
      });
      await attempt("the map toolbar's settings are in no Settings tab", () => { const s = q("#settingsBody"); q("#settingsBtn").click(); const found = ["general", "sidebar", "documents"].filter(t => { settingsTabTo(t); return s.querySelector("[data-pref=mapColor], [data-pref=mapScale]") || /Last change|Actual size/.test(s.textContent); }); settingsTabTo("general"); closeSettings(); return !!q(".map-tools") && !found.length || "missing toolbar or found in " + found.join(); });
      await attempt("choosing a color or an area changes the setting, its storage, the pressed button and the status, and keeps the page and the button", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        const hash = location.hash, btn = q('.map-tools [data-pref="mapColor"][data-val="age"]'), out = [];
        btn.click();
        const said = await until(() => /last change/.test(q("#srStatus").textContent), 1500);
        out.push(PREFS.mapColor === "age", localStorage.getItem("rp.map.color") === '"age"', btn.getAttribute("aria-pressed") === "true", q('.map-tools [data-pref="mapColor"][data-val="type"]').getAttribute("aria-pressed") === "false", said, location.hash === hash, btn.isConnected, q(".map-page").dataset.color === "age");
        const lin = q('.map-tools [data-pref="mapScale"][data-val="linear"]'); lin.click();
        const said2 = await until(() => /actual size/.test(q("#srStatus").textContent), 1500);
        out.push(PREFS.mapScale === "linear", localStorage.getItem("rp.map.scale") === '"linear"', lin.getAttribute("aria-pressed") === "true", said2, lin.isConnected);
        return out.every(Boolean) || JSON.stringify(out);
      });
      await attempt("the stored choice is what the map opens with", async () => {
        PREFS.mapColor = "age"; PREFS.mapScale = "linear";
        const ok = await visit("#/map", rootMap); const pressed = qa(".map-tools [aria-pressed=true]").map(b => b.dataset.val).join();
        const r = ok && pressed === "age,linear" && fileCells().length > 3 && fileCells().every(c => /\ba-\d\b/.test(c.className) && !/\bg-/.test(c.className));
        PREFS.mapColor = "type"; PREFS.mapScale = "sqrt";
        return r || pressed;
      });
      await attempt("Reset puts both map settings back, in storage and on an open map", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        press("mapColor", "age"); press("mapScale", "linear"); await wait(100);
        q("#settingsReset").click(); await wait(150);
        const r = PREFS.mapColor === "type" && PREFS.mapScale === "sqrt" && localStorage.getItem("rp.map.color") === '"type"' && localStorage.getItem("rp.map.scale") === '"sqrt"'
          && qa(".map-tools [aria-pressed=true]").map(b => b.dataset.val).join() === "type,sqrt" && q(".map-page").dataset.color === "type" && fileCells().every(c => /\bg-/.test(c.className) && !/\ba-\d/.test(c.className)) && /square root/.test(q("#mapKey").textContent);
        Object.assign(PREFS, defaults); applyTheme(); applyPrefs();
        return r || JSON.stringify([PREFS.mapColor, PREFS.mapScale, qa(".map-tools [aria-pressed=true]").map(b => b.dataset.val).join()]);
      });

      // Age color: every file cell, the legend, the details line, the cell name and the table
      for (const dir of [...new Set(["", [...DIRS].filter(d => under(d).length >= 6).sort((a, b) => under(b).length - under(a).length)[0]])].filter(d => d !== undefined)) {
        await attempt(`in age color each file cell has the step of its last change among the files of ${dir || "the repository"}, and the legend names the steps`, async () => {
          PREFS.mapColor = "type"; const hash = dir ? "#/map/" + dir.split("/").map(encodeURIComponent).join("/") : "#/map";
          if (!await visit(hash, () => state.route.kind === "map" && state.route.path === dir && q("#mapBox .m-c"))) return "no map";
          press("mapColor", "age"); await wait(100);
          const files = under(dir), cells = fileCells(), wrong = cells.filter(c => c.className.match(/\ba-(\d)\b/) === null || +c.className.match(/\ba-(\d)\b/)[1] !== expect(files, BY_PATH[c.dataset.file])).map(c => c.dataset.file);
          const used = new Set(files.map(f => expect(files, f))), key = q("#mapKey"), items = qa("#mapKey span").filter(s => s.querySelector("i[class^=a-]"));
          const named = [...used].every(s => items.some(it => it.querySelector("i").className === "a-" + s && it.textContent.startsWith(STEP[s] + ":")));
          const total = items.reduce((n, it) => n + +(it.textContent.match(/(\d+) files?$/) || [0, 0])[1], 0);
          const dated = items.filter(it => !it.querySelector("i.a-0")).every(it => /[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(it.textContent));
          const ret = cells.length > 3 && !wrong.length && named && items.length === used.size && total === files.length && dated && !key.querySelector("i.g-md") && /how long ago/.test(key.textContent);
          press("mapColor", "type"); await wait(50);
          return ret || JSON.stringify({ cells: cells.length, wrong: wrong.slice(0, 3), named, items: items.length, used: used.size, total, files: files.length, dated });
        });
      }
      await attempt("age color uses several steps on the demo, and type color uses none", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        const typed = fileCells().every(c => /\bg-/.test(c.className) && !/\ba-\d/.test(c.className)) && !!q("#mapKey i.g-md, #mapKey i.g-other");
        press("mapColor", "age"); await wait(100);
        const steps = new Set(fileCells().map(c => c.className.match(/\ba-(\d)\b/)[1])); press("mapColor", "type"); await wait(50);
        return (typed && steps.size >= 3) || JSON.stringify({ typed, steps: [...steps] });
      });
      await attempt("age is also given in words: the details line, the cell name and the table", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        press("mapColor", "age"); await wait(100);
        const c = fileCells()[0]; c.focus(); const info = q("#mapInfo").textContent, name = c.getAttribute("aria-label");
        const col = qa("#mapRows tr").map(r => r.children[4]), head = q("#mapTable + table thead th:last-child");
        press("mapColor", "type"); await wait(50);
        const plain = fileCells()[0].getAttribute("aria-label");
        return (/changed .+ step/.test(info) && /, changed /.test(name) && !/, changed /.test(plain) && col.length > 3 && col.every(td => td.textContent.trim() && td.classList.contains("hide-sm")) && !!head && /Updated/.test(head.textContent))
          || JSON.stringify({ info, name, plain });
      });

      // Area
      await attempt("linear area makes the largest file's cell larger than square root does, and each follows its rule", async () => {
        const dir = DIRS.has("data") ? "data" : [...DIRS].find(d => FILES.filter(f => f.dir === d).length >= 3);
        if (!dir) return "no folder with three files";
        const own = FILES.filter(f => f.dir === dir).sort((a, b) => b.bytes - a.bytes), big = own[0], next = own[1];
        if (!await visit("#/map/" + dir, () => state.route.kind === "map" && state.route.path === dir && q("#mapBox .m-c"))) return "no map";
        const area = p => { const e = cellsNow().find(c => c.dataset.p === p && !c.dataset.m); return e ? e.offsetWidth * e.offsetHeight : 0; };
        const box = q("#mapBox"), whole = box.clientWidth * box.clientHeight;
        press("mapScale", "sqrt"); await wait(100); const sq = [area(big.path) / whole, area(next.path) / area(big.path)];
        press("mapScale", "linear"); await wait(100); const li = [area(big.path) / whole, area(next.path) / area(big.path)];
        const wantSq = Math.sqrt(next.bytes / big.bytes), wantLi = next.bytes / big.bytes, near = (got, want) => got > 0 && Math.abs(got - want) / want < 0.3;
        press("mapScale", "sqrt"); await wait(50);
        return (sq[0] > 0 && li[0] > sq[0] + 0.02 && near(sq[1], wantSq) && near(li[1], wantLi) && li[1] < sq[1]) || JSON.stringify({ dir, sq, li, wantSq, wantLi });
      });
      await attempt("the area toggle also changes the legend, and the true sizes and table order stay", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        const rows = () => qa("#mapRows tr").map(r => r.children[2].textContent).join("|"), before = rows(), keyA = q("#mapKey p").textContent;
        press("mapScale", "linear"); await wait(100);
        const keyB = q("#mapKey p").textContent, sizes = qa("#mapRows tr").length > 3 && rows() === before;
        const t = mapTree().get(""), sorted = t.kids.every((k, i) => i === 0 || t.kids[i - 1].w >= k.w), exact = t.kids.filter(k => k.file).every(k => k.w === Math.max(k.bytes, 1));
        press("mapScale", "sqrt"); await wait(100);
        const t2 = mapTree().get(""), back = t2.kids.every((k, i) => i === 0 || t2.kids[i - 1].w >= k.w) && t2.kids.filter(k => k.file).every(k => Math.abs(k.w - Math.sqrt(Math.max(k.bytes, 1))) < 1e-9);
        return (/square root/.test(keyA) && /actual size/.test(keyB) && sizes && sorted && exact && back) || JSON.stringify({ keyA, keyB, sizes, sorted, exact, back });
      });

      // Keys: the roving stop and the arrows work in every mode, and a change of color keeps the focused cell
      for (const [color, scale] of [["type", "sqrt"], ["age", "sqrt"], ["type", "linear"], ["age", "linear"]]) {
        await attempt(`with ${color} color and ${scale} area the map is one Tab stop and the arrows walk its cells`, async () => {
          if (!await visit("#/map", rootMap)) return "no map";
          press("mapColor", color); press("mapScale", scale); await wait(100);
          const cells = cellsNow(), key = k => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })), at = () => cells.indexOf(document.activeElement), trace = [];
          cells[0].focus(); for (const k of ["ArrowDown", "ArrowRight", "ArrowLeft", "End", "Home"]) { key(k); trace.push(at()); }
          const stops = cells.filter(c => c.tabIndex === 0).length;
          press("mapColor", "type"); press("mapScale", "sqrt"); await wait(50);
          return (cells.length > 3 && stops === 1 && JSON.stringify(trace) === JSON.stringify([1, 2, 1, cells.length - 1, 0])) || JSON.stringify({ cells: cells.length, stops, trace });
        });
      }
      await attempt("changing the color keeps the focused cell as the one Tab stop", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        const cells = cellsNow(), c = cells[2], k = c.dataset.k; c.focus();
        press("mapColor", "age"); await wait(100);
        const kept = cellsNow().filter(x => x.tabIndex === 0);
        press("mapColor", "type"); await wait(50);
        return (kept.length === 1 && kept[0].dataset.k === k) || JSON.stringify({ n: kept.length, k, got: kept.map(x => x.dataset.k) });
      });

      // Contrast: every step against the backgrounds it sits on, and its label against it, in both themes
      await attempt("each age step reaches 3:1 on the backgrounds and its label 4.5:1, in light and dark", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        const chan = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (a, b) => { const x = lum(chan(a)), y = lum(chan(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const box = q("#mapBox"), low = [], tok = n => { const e = document.createElement("i"); e.style.background = `var(${n})`; box.append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c; };
        const probes = [0, 1, 2, 3, 4, 5].map(n => { const a = document.createElement("a"); a.className = "m-c m-file a-" + n; a.textContent = "x"; box.append(a); return a; });
        try {
          for (const theme of ["light", "dark"]) {
            PREFS.theme = theme; applyTheme();
            const backs = ["--bg", "--nav-bg", "--surface"].map(tok);
            probes.forEach((p, n) => { const s = getComputedStyle(p); if (ratio(s.color, s.backgroundColor) < 4.5) low.push(`${theme} label a-${n} ${ratio(s.color, s.backgroundColor).toFixed(2)}`); backs.forEach((b, i) => { if (ratio(s.backgroundColor, b) < 3) low.push(`${theme} fill a-${n} on ${["bg", "nav-bg", "surface"][i]} ${ratio(s.backgroundColor, b).toFixed(2)}`); }); });
          }
        } finally { probes.forEach(p => p.remove()); PREFS.theme = defaults.theme; applyTheme(); }
        return !low.length || low.slice(0, 4).join("; ");
      });
      await attempt("the labels on age cells that are drawn reach 4.5:1 in light and dark", async () => {
        if (!await visit("#/map", rootMap)) return "no map";
        press("mapColor", "age"); await wait(100);
        const chan = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
        const low = [], labeled = fileCells().filter(c => c.textContent);
        for (const theme of ["light", "dark"]) { PREFS.theme = theme; applyTheme(); for (const el of labeled) { const s = getComputedStyle(el), x = lum(chan(s.color)), y = lum(chan(s.backgroundColor)), r = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); if (r < 4.5) low.push(`${theme} ${el.className} ${r.toFixed(2)}`); } }
        PREFS.theme = defaults.theme; applyTheme(); press("mapColor", "type"); await wait(50);
        return (labeled.length > 2 && !low.length) || JSON.stringify({ labeled: labeled.length, low: low.slice(0, 3) });
      });
      await attempt("the age tokens are the same in the dark block and in the system dark block, and each has a label token", () => {
        const rules = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } });
        const dark = rules.find(r => r.selectorText && /data-theme=["']?dark/.test(r.selectorText) && r.style.getPropertyValue("--age-1"));
        const media = rules.find(r => r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText) && [...r.cssRules].some(x => /data-theme=["']?light/.test(x.selectorText || "") && x.style.getPropertyValue("--age-1")));
        const sys = media && [...media.cssRules].find(x => /data-theme=["']?light/.test(x.selectorText || ""));
        const light = rules.find(r => r.selectorText === ":root" && r.style.getPropertyValue("--age-1"));
        if (!dark || !sys || !light) return "a theme block has no age tokens";
        const names = [1, 2, 3, 4, 5].flatMap(n => ["--age-" + n, "--on-age-" + n]), val = (r, n) => r.style.getPropertyValue(n).trim();
        const diff = names.filter(n => !val(dark, n) || val(dark, n) !== val(sys, n) || !val(light, n));
        return !diff.length || diff.join();
      });
    }

    // Search, slice 1: headings. The index loads on first use, names rank first, and a result lands on its heading.
    {
      const until = async (test, ms = 4000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const visit = async (hash, ready) => { if (location.hash === hash) renderRoute(true); else location.hash = hash; return until(ready); };
      // Each check runs alone, so one that cannot run (a build without the index) is a failure of that check only.
      const attempt = async (name, fn) => { try { const r = await fn(); check(name, r === true, r === true ? undefined : String(r)); } catch (e) { check(name, false, e.message); } };
      const tps = "handbook/policies/tps-reports.md", realOutputs = OUTPUTS.search.slice(), realFetch = window.fetch;
      const calls = [];
      const reset = (paths = realOutputs) => { searchLoad = null; SEARCH.state = "idle"; SEARCH.docs = []; OUTPUTS.search = paths; };
      const closeAll = () => { closePalette(); };
      if (realOutputs.length && BY_PATH[tps]) {
        // Lazy load: nothing is fetched until Find opens, and the fetch skips the browser cache like refs.json.
        try { reset(); } catch (e) { /* a viewer without the index: every check below then fails on its own */ }
        window.fetch = (u, i) => { calls.push([String(u), i]); return realFetch(u, i); };
        await wait(100);
        const before = calls.length;
        openPalette("");
        await attempt("the search index loads on first use of Find, and skips the cache", async () => {
          await until(() => SEARCH.state === "ready");
          const shard = calls.filter(([u]) => realOutputs.includes(u));
          return before === 0 && SEARCH.state === "ready" && shard.length === realOutputs.length && shard.every(([, i]) => i && i.cache === "no-cache") || JSON.stringify({ before, state: SEARCH.state, shard: shard.length });
        });
        window.fetch = realFetch; closeAll();

        await attempt("a heading is found by its words, with the file", () => {
          const hit = searchHeadings("required fields", "all", "all")[0];
          return (hit && hit.f.path === tps && hit.h.text === "Required fields") || JSON.stringify(hit && [hit.f.path, hit.h.text]);
        });
        await attempt("a prefix and an accent-free spelling still find a heading", () => {
          const prefix = searchHeadings("requ fiel", "all", "all").some(r => r.h.text === "Required fields");
          const fake = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Über alles", 1]]]] });
          const saved = SEARCH.docs; SEARCH.docs = fake; const accent = searchHeadings("uber", "all", "all").length === 1; SEARCH.docs = saved;
          return (prefix && accent) || JSON.stringify({ prefix, accent });
        });
        await attempt("file name matches rank before heading matches in Find", () => {
          // "cover" is in file names and in headings, so both kinds of row must be there.
          const rows = paletteRows("cover").rows, firstHead = rows.findIndex(r => r.h), lastFile = rows.map(r => !r.h).lastIndexOf(true);
          return (rows.length > 0 && rows[0].f.name.toLowerCase().includes("cover") && firstHead > 0 && lastFile >= 0 && lastFile < firstHead) || JSON.stringify(rows.map(r => (r.h ? "h:" : "f:") + r.f.name));
        });
        await attempt("a heading result is a link to the heading, with its place among same-text headings and the words", () => {
          const href = resultHref(searchHeadings("required fields", "all", "all")[0]);
          return /^#\/p\/handbook\/policies\/tps-reports\.md#h-required-fields\?n=\d+&hl=required%20fields$/.test(href) || href;
        });

        // The heading result row: a real link on the search page, words marked, one status count.
        await attempt("the search page lists heading results as links with the words marked", async () => {
          if (!await visit("#/search?q=required%20fields", () => q("#searchResults .result"))) return "no results";
          const link = qa("#searchResults a.result").find(a => /h-required-fields/.test(a.getAttribute("href")));
          const status = q(".result-count");
          return (link && link.querySelector(".result-snip mark") && /heading/.test(status.textContent)) || (link ? status.textContent : "no heading link");
        });
        await attempt("a heading result in Find is an option that shows the heading text", () => {
          openPalette("required fields");
          const opt = qa("#paletteList .palette-item").find(o => o.querySelector(".snip mark"));
          const ok = opt && /Required fields/.test(opt.textContent) && opt.getAttribute("role") === "option";
          closeAll();
          return ok || "no heading option";
        });
        await attempt("Find announces how many files and headings it found", async () => {
          openPalette("tps"); await wait(900);
          const said = q("#srStatus").textContent; closeAll();
          return /\d+ files? .*found/.test(said) || JSON.stringify(said);
        });

        // Landing: the heading scrolls into view and is marked, and the words in it are marked.
        await attempt("opening a heading result lands on the heading and marks it", async () => {
          const href = resultHref(searchHeadings("required fields", "all", "all")[0]);
          location.hash = "#/"; await wait(100);
          if (!await visit(href, () => q(".md-body .hit"))) return "no marked heading";
          const h = q(".md-body .hit"), r = h.getBoundingClientRect();
          return (h.textContent.trim() === "Required fields" && /^h-required-fields/.test(h.id) && [...h.querySelectorAll("mark.hit-mark")].map(m => m.textContent.toLowerCase()).join(" ") === "required fields" && r.top >= 0 && r.bottom <= innerHeight)
            || JSON.stringify({ text: h.textContent, id: h.id, top: r.top, bottom: r.bottom });
        });
        await attempt("landing on a new heading clears the mark from the old one", async () => {
          const other = [...qa(".md-body h2")].find(h => !h.classList.contains("hit"));
          scrollToAnchor(other.id, false, undefined, "x");
          return qa(".md-body .hit").length === 1 && q(".md-body .hit") === other || qa(".md-body .hit").length;
        });

        // Two identical headings: the place among same-text headings chooses, from a search result and from Referenced by.
        await attempt("a repeated heading lands on the one its place names, from search and from Referenced by", async () => {
          // Long enough that the page must scroll, so the landing position says which heading was chosen.
          const filler = Array.from({ length: 40 }, (_, i) => "Filler paragraph " + i + ".\n\n").join("");
          const body = "# Title\n\n## Same\n\nfirst\n\n" + filler + "## Same\n\nsecond\n\n" + filler + "## Other\n\nx\n";
          textCache.set(tps, Promise.resolve(body));
          try {
            const landed = async href => { location.hash = "#/"; await wait(100); await visit(href, () => q(".md-body .hit")); const h = q(".md-body .hit"); return h ? h.id + ":" + h.nextElementSibling.textContent : "none"; };
            const second = await landed(pageHref(tps, "h-same", { n: 1, hl: "same" })), first = await landed(pageHref(tps, "h-same", { n: 0, hl: "same" }));
            // A place past the end falls back to the first heading with the right text.
            const stale = await landed(pageHref(tps, "h-same", { n: 5, hl: "same" }));
            // Referenced by builds its links with the same helper.
            const entry = { rows: [{ src: tps, mentions: [{ h: "Same", x: "x", a: "", k: "l", n: 1 }] }], more: 0 };
            location.hash = "#/"; await wait(100); showRefs(entry, q("#homeBtn") || document.body);
            const refHref = q(".ref-mention").getAttribute("href"); closePopover();
            location.hash = refHref; await until(() => state.route.occ === 1 && q(".md-body h2#h-same-1")); await wait(150);
            const mainTop = q("#mainBody").getBoundingClientRect().top, second$ = q("#h-same-1").getBoundingClientRect().top - mainTop, first$ = q("#h-same").getBoundingClientRect().bottom - mainTop;
            const ok = second === "h-same-1:second" && first === "h-same:first" && stale === "h-same:first" && /\?n=1$/.test(refHref) && first$ <= 2 && second$ >= -2 && second$ < 150;
            return ok || JSON.stringify({ second, first, stale, refHref, firstBottom: first$, secondTop: second$ });
          } finally { textCache.delete(tps); }
        });
        await attempt("a heading link with no place still lands by its id, as before", async () => {
          location.hash = "#/"; await wait(100);
          const ok = await visit("#/p/" + tps + "#" + encodeURIComponent("h-required-fields"), () => state.route.anchor === "h-required-fields");
          await wait(200);
          return (ok && state.route.occ === null && !q(".md-body .hit") && q("#h-required-fields").getBoundingClientRect().top < innerHeight / 2) || "no landing";
        });
        // A hand-written anchor has no heading prefix, but every link to one is given it.
        await attempt("a link to a hand-written anchor lands on it, and reaches nothing outside the document", async () => {
          // Long enough that the page must scroll, so the landing position says where the link went.
          const filler = Array.from({ length: 40 }, (_, i) => "Filler paragraph " + i + ".\n\n").join("");
          const body = "# Title\n\n[To the named one](#Old_Name).\n\n## Both\n\nheading\n\n" + filler + "<a id=\"entry-2\"></a>\n\nSecond entry.\n\n" + filler
            + "<a name=\"Old_Name\"></a>\n\nNamed entry.\n\n" + filler + "<a id=\"both\"></a>\n\nanchor\n";
          textCache.set(tps, Promise.resolve(body));
          try {
            const top = el => el ? Math.round(el.getBoundingClientRect().top - q("#mainBody").getBoundingClientRect().top) : "none";
            const near = n => typeof n === "number" && n >= -2 && n < 150;
            // From another page, the route carries the prefixed id.
            location.hash = "#/"; await wait(100);
            await visit(pageHref(tps, "h-entry-2"), () => q(".md-body #entry-2")); await wait(200);
            const byId = top(q(".md-body #entry-2"));
            // Inside the document, a click on the link, to an anchor that has a name and capital letters.
            q(".md-body a[data-anchor]").click(); await wait(200);
            const byName = top(q(".md-body a[name]"));
            // A heading with the same id still wins, as before.
            scrollToAnchor("h-both", false); await wait(100);
            const heading = top(q(".md-body #h-both")), anchor = top(q(".md-body #both"));
            // An id that only a viewer element has is not a target.
            const toastEl = q("#toast"), before = document.activeElement;
            scrollToAnchor("h-toast", true); await wait(100);
            const outside = document.activeElement === before && !toastEl.hasAttribute("tabindex");
            return (near(byId) && near(byName) && near(heading) && anchor > 150 && outside) || JSON.stringify({ byId, byName, heading, anchor, outside });
          } finally { textCache.delete(tps); }
        });
        await attempt("a missing heading with a place says so and opens the file", async () => {
          location.hash = "#/"; await wait(100);
          await visit(pageHref(tps, "h-no-such-heading", { n: 999, hl: "x" }), () => state.route.kind === "p" && q(".md-body h1, .md-body h2"));
          await wait(200);
          return (q("#toast").classList.contains("show") && /no longer/.test(q("#toast").textContent)) || q("#toast").textContent;
        });
        await attempt("routes read the place and words, and an anchor with a question mark still works", () => {
          const at = h => { location.hash = h; return parseRoute(); };
          const one = at("#/p/" + tps + "#h-a?n=2&hl=foo%20bar"), two = at("#/p/" + tps + "#h-what%3F"), three = at("#/p/" + tps + "#h-a?n=x"), four = at("#/p/" + tps + "#h-b?hl=z");
          return (one.anchor === "h-a" && one.occ === 2 && one.hl === "foo bar" && two.anchor === "h-what?" && two.occ === null && three.occ === null && three.anchor === "h-a" && four.occ === null && four.hl === "z") || JSON.stringify([one, two, three, four]);
        });
        await attempt("Referenced by keeps a heading's place and drops a bad one", () => {
          const good = parseRefs({ refs: { [tps]: [["README.md", [{ h: "A", x: "x", a: "", k: "l", n: 4 }]]] } }), bad = parseRefs({ refs: { [tps]: [["README.md", [{ h: "A", x: "x", a: "", k: "l", n: -1 }]]] } });
          return (good.get(tps) && good.get(tps).rows[0].mentions[0].n === 4 && !bad.size) || "place not kept or not checked";
        });

        // Stored text is data. A hostile heading is escaped, and a malformed shard shows fewer results, not more.
        await attempt("a heading with markup renders as text and runs nothing", async () => {
          window.__pwned = 0;
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "<img src=x onerror=window.__pwned=1> Pwnable", 1]]]] });
          openPalette("pwnable"); await wait(200);
          const list = q("#paletteList"), shown = list.textContent.includes("<img src=x"), imgs = list.querySelectorAll("img").length;
          closeAll();
          const page = renderSearchPage("pwnable"), host = document.createElement("div"); host.innerHTML = page;
          SEARCH.docs = saved; await wait(100);
          return (shown && !imgs && !host.querySelector("img") && !window.__pwned) || JSON.stringify({ shown, imgs, pwned: window.__pwned });
        });
        await attempt("a shard row that is malformed, or names an unpublished file, is dropped", () => {
          const docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Good", 2], ["p", 1, 0, "passage", 2], ["h", 1, -1, "Neg", 2], ["h", 1, 0, "", 2], ["h", 1, 0, "Deep", 9], ["h", 1, 0, 7, 2]]], ["not/published.md", [["h", 1, 0, "Ghost", 1]]], "junk"] });
          return (docs.length === 1 && docs[0].rows.length === 1 && docs[0].rows[0].text === "Good" && parseShard({ v: 2, docs: [] }) === null) || JSON.stringify(docs);
        });

        // Fallback: with the index gone, the note shows and name search is unchanged.
        await attempt("a query against a very large index answers fast", async () => {
          // 100,000 headings across 2,000 files, the most the viewer keeps. A smoke test with a generous bound, not a benchmark.
          const f = BY_PATH[tps], saved = SEARCH.docs, words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel"];
          const mk = (n, d) => { const text = words[n % 8] + " " + words[(n * 3 + d) % 8] + " section " + n; const norm$ = norm(text); return { ord: n, text, level: 2, norm: norm$, tokens: norm$.match(TOKEN) }; };
          SEARCH.docs = Array.from({ length: 2000 }, (_, d) => ({ f, rows: Array.from({ length: 50 }, (_, n) => mk(n, d)) }));
          const t0 = performance.now(); searchHeadings("alpha golf sect", "all", "all"); const ms = performance.now() - t0;
          SEARCH.docs = saved;
          return ms < 400 || ms.toFixed(0) + " ms";
        });
        await attempt("a failed index says names only and name search still works", async () => {
          const named = searchFiles("tps", "all", "all").map(r => r.f.path).join();
          reset(["_viewer/search/missing-shard.json"]);
          await loadSearch(true);
          const failed = SEARCH.state, page = renderSearchPage("tps"), host = document.createElement("div"); host.innerHTML = page;
          openPalette("tps"); const note = q("#paletteNote").textContent, found = qa("#paletteList .palette-item").length; closeAll(); // opening Find tries the index again
          return (failed === "failed" && /Searching names only/.test(host.textContent) && note === "Searching names only." && found > 0 && searchFiles("tps", "all", "all").map(r => r.f.path).join() === named) || JSON.stringify({ failed, note, found });
        });
        await attempt("when only some shards load, the note says so and the loaded headings stay searchable", async () => {
          reset([realOutputs[0], "_viewer/search/missing-shard.json"]);
          await loadSearch(true);
          const ok = SEARCH.state === "partial" && searchHeadings("required fields", "all", "all").length > 0 && /Part of the text index/.test(searchNote("x"));
          return ok || SEARCH.state;
        });

        // Review fixes. Each check below fails on the viewer as it was before its fix.
        const padding = Array.from({ length: 40 }, (_, i) => "Filler paragraph " + i + ".\n\n").join("");
        const withDoc = async (body, fn) => { textCache.set(tps, Promise.resolve(body)); try { return await fn(); } finally { textCache.delete(tps); location.hash = "#/"; await wait(80); } };
        const landOn = async href => { location.hash = "#/"; await wait(100); await visit(href, () => q(".md-body .hit")); const h = q(".md-body .hit"); return h ? h.id + ":" + h.nextElementSibling.textContent : "none"; };
        await attempt("shard and refs paths that are not own files, such as __proto__ and constructor, are dropped", () => {
          const rows = [["h", 1, 0, "Proto", 1]];
          const docs = parseShard({ v: 1, docs: [["__proto__", rows], ["constructor", rows], ["toString", rows], [tps, rows]] });
          const refs = parseRefs({ refs: { __proto__: [], constructor: [["README.md", [{ h: "A", x: "x", a: "", k: "l" }]]], [tps]: [["constructor", [{ h: "A", x: "x", a: "", k: "l" }]]] } });
          location.hash = "#/p/constructor"; const route = parseRoute();
          return (docs.length === 1 && docs[0].f.path === tps && !refs.size && route.kind === "missing") || JSON.stringify({ docs: docs.map(d => d.f.path), refs: refs.size, route: route.kind });
        });
        await attempt("a shard number that is negative, fractional or not a safe integer is dropped", () => {
          const docs = parseShard({ v: 1, docs: [[tps, [["h", -1, 0, "Neg line", 1], ["h", 1, 1.5, "Half", 1], ["h", 2 ** 60, 0, "Huge line", 1], ["h", 1, 2 ** 60, "Huge ordinal", 1], ["h", 1, 0, "Fine", 1]]]] });
          return (docs.length === 1 && docs[0].rows.length === 1 && docs[0].rows[0].text === "Fine") || JSON.stringify(docs.map(d => d.rows.map(r => r.text)));
        });
        await attempt("a file listed in two shards is searched once", async () => {
          const realF = window.fetch, a = "_viewer/search/dup-a.json", b = "_viewer/search/dup-b.json";
          window.fetch = (u, i) => (u === a || u === b ? realF(realOutputs[0], i) : realF(u, i));
          try { reset([a, b]); await loadSearch(true); return (SEARCH.state === "ready" && SEARCH.docs.filter(d => d.f.path === tps).length === 1) || JSON.stringify({ state: SEARCH.state, n: SEARCH.docs.filter(d => d.f.path === tps).length }); }
          finally { window.fetch = realF; reset(); await loadSearch(true); }
        });
        await attempt("results are usable as shards arrive, without waiting for a slow one", async () => {
          const realF = window.fetch, slow = "_viewer/search/slow-shard.json";
          window.fetch = (u, i) => (u === slow ? new Promise(() => {}) : realF(u, i));
          try {
            reset([realOutputs[0], slow]); loadSearch(true);
            await until(() => SEARCH.docs.length > 0);
            return (SEARCH.state === "loading" && searchHeadings("required fields", "all", "all").length > 0) || SEARCH.state;
          } finally { window.fetch = realF; reset(); await loadSearch(true); }
        });
        await attempt("the second of two headings chosen while the file is still loading wins", async () => {
          const body = "# Title\n\n## Same\n\nfirst\n\n" + padding + "## Same\n\nsecond\n\n" + padding;
          textCache.set(tps, new Promise(r => setTimeout(() => r(body), 500)));
          try {
            location.hash = "#/"; await wait(100);
            location.hash = pageHref(tps, "h-same", { n: 0, hl: "same" }); await wait(60);
            location.hash = pageHref(tps, "h-same", { n: 1, hl: "same" });
            await until(() => q(".md-body .hit"), 3000); await wait(120);
            const h = q(".md-body .hit"); return (h && h.id === "h-same-1") || (h ? h.id : "none");
          } finally { textCache.delete(tps); location.hash = "#/"; await wait(80); }
        });
        await attempt("a pending retype on the search page does not pull the reader back after they open a result", async () => {
          if (!await visit("#/search?q=a", () => q("#searchPageInput"))) return "no search page";
          const inp = q("#searchPageInput"); inp.value = "req"; inp.oninput();
          location.hash = pageHref(tps); await wait(600);
          return state.route.kind === "p" || state.route.kind;
        });
        await attempt("a repeated heading lands right when a raw HTML heading comes before it, from search and from Referenced by", async () => {
          const body = "# Title\n\n<h2>Raw heading</h2>\n\n## Same\n\nfirst\n\n" + padding + "## Same\n\nsecond\n\n" + padding;
          const saved = SEARCH.docs;
          // The generator does not count the raw heading, so the second "Same" has ordinal 2 here, but is the fourth heading on the page.
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Title", 1], ["h", 5, 1, "Same", 2], ["h", 60, 2, "Same", 2]]]] });
          try {
            const hits = searchHeadings("same", "all", "all").sort((a, b) => a.h.ord - b.h.ord);
            return await withDoc(body, async () => {
              const first = await landOn(resultHref(hits[0])), second = await landOn(resultHref(hits[1]));
              const entry = { rows: [{ src: tps, mentions: [{ h: "Same", x: "x", a: "", k: "l", n: 1 }] }], more: 0 };
              location.hash = "#/"; await wait(100); showRefs(entry, q("#homeBtn") || document.body);
              const refHref = q(".ref-mention").getAttribute("href"); closePopover();
              location.hash = refHref; await until(() => q("#h-same-1")); await wait(150);
              const mainTop = q("#mainBody").getBoundingClientRect().top, at = q("#h-same-1").getBoundingClientRect().top - mainTop, above = q("#h-same").getBoundingClientRect().bottom - mainTop;
              // A link made before this change has no n, and still lands on the first by its id.
              const legacy = await (async () => { location.hash = "#/"; await wait(100); location.hash = "#/p/" + tps + "#h-same"; await until(() => q("#h-same")); await wait(150); return Math.abs(q("#h-same").getBoundingClientRect().top - mainTop) < 150; })();
              const ok = first === "h-same:first" && second === "h-same-1:second" && above <= 2 && at >= -2 && at < 150 && legacy;
              return ok || JSON.stringify({ first, second, above, at, legacy });
            });
          } finally { SEARCH.docs = saved; }
        });
        await attempt("a query that ends in an emoji after 114 spaces still builds links and a page", () => {
          const long = "alpha" + " ".repeat(114) + "😀", saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Alpha beta", 2]]]] });
          try {
            const hit = searchHeadings(long, "all", "all")[0], href = resultHref(hit);
            openPalette(long); const link = q("#palAllLink").getAttribute("href"); closeAll();
            const page = renderSearchPage(long);
            return (hit && decodeURIComponent(href.slice(href.indexOf("hl=") + 3)).length <= 121 && !/%ED%A0/.test(href) && link.startsWith("#/search?q=") && page.includes("Alpha") && enc("\ud83d") === "%EF%BF%BD") || href;
          } finally { SEARCH.docs = saved; }
        });
        await attempt("with no results yet, Down keeps the first slot, and results that arrive select it", async () => {
          const saved = SEARCH.docs; await loadSearch(true);
          try {
            SEARCH.docs = [];
            openPalette("required fields");
            const key = k => $("#paletteInput").dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
            key("ArrowDown"); key("ArrowDown");
            const during = palSel;
            SEARCH.docs = saved; drawPalette();
            const active = document.getElementById($("#paletteInput").getAttribute("aria-activedescendant") || "");
            const ok = during === 0 && palSel === 0 && palRes.length > 0 && active && active.getAttribute("aria-selected") === "true";
            closeAll();
            return ok || JSON.stringify({ during, palSel, n: palRes.length, active: !!active });
          } finally { SEARCH.docs = saved; closeAll(); }
        });
        await attempt("the highlight never moves to a different result when heading results arrive", async () => {
          const saved = SEARCH.docs; await loadSearch(true);
          // "md" is in many file names, so a full list of files is pushed back when three heading rows join it.
          const docs = parseShard({ v: 1, docs: FILES.filter(f => f.ext === "md").slice(0, 3).map(f => [f.path, [["h", 1, 0, "Notes in md form", 2]]]) });
          try {
            SEARCH.docs = [];
            openPalette("md");
            const key = k => $("#paletteInput").dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
            for (let i = 0; i < 8; i++) key("ArrowDown");
            const want = palKey(palRes[palSel]), before = palSel;
            SEARCH.docs = docs; drawPalette();
            const got = palRes[palSel], same = palKey(got) === want;
            const active = document.getElementById($("#paletteInput").getAttribute("aria-activedescendant") || "");
            closeAll();
            // Either the same result stays highlighted, or the first row does. A different file or a heading row at the old index is the bug.
            return (before === 8 && palRes.some(r => r.h) && (same || palSel === 0) && active && active.getAttribute("aria-selected") === "true") || JSON.stringify({ before, palSel, want, got: palKey(got) });
          } finally { SEARCH.docs = saved; closeAll(); }
        });
        await attempt("typing waits for a pause before it matches, and moving the highlight does not match again", async () => {
          const real = paletteRows; let n = 0;
          paletteRows = query => { n++; return real(query); };
          try {
            openPalette(""); n = 0;
            const inp = $("#paletteInput");
            for (const v of ["c", "co", "cov", "cove", "cover"]) { inp.value = v; inp.oninput(); }
            await wait(300);
            const typed = n, key = k => inp.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
            key("ArrowDown"); key("ArrowDown"); key("ArrowUp"); const moved = n;
            // Enter on a list that has not settled acts on the settled one.
            inp.value = "required fields"; inp.oninput(); key("Enter"); await wait(150);
            const opened = state.route.path === tps && /required-fields/.test(location.hash);
            closeAll();
            return (typed === 1 && moved === 1 && opened) || JSON.stringify({ typed, moved, opened, hash: location.hash });
          } finally { paletteRows = real; closeAll(); }
        });
        await attempt("a decomposed accent is marked, and a heading inside a closed details opens on landing", async () => {
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "déjà vu", 2]]]] });
          try {
            const hit = searchHeadings("deja", "all", "all")[0], html = hit ? headingLine(hit) : "";
            const body = "# T\n\n<details>\n<summary>More</summary>\n\n## Hidden\n\ntext\n\n</details>\n";
            return await withDoc(body, async () => {
              location.hash = "#/"; await wait(100);
              await visit(pageHref(tps, "h-hidden", { n: 0, hl: "hid" }), () => q(".md-body .hit")); await wait(100);
              const d = q(".md-body details"), opened = d && d.open && q(".md-body .hit").getBoundingClientRect().height > 0;
              return (html.includes("<mark>déjà</mark>") && opened) || JSON.stringify({ html, opened: !!opened });
            });
          } finally { SEARCH.docs = saved; }
        });
        await attempt("marked text reads at 4.5:1 on its mark and the mark at 3:1 on its surroundings, in every interface and document theme", async () => {
          const parse = c => (c.match(/[\d.]+/g) || []).map(Number);
          const lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
          const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q2) => q2 - p); return (x + 0.05) / (y + 0.05); };
          const behind = el => {
            const layers = [];
            for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length === 4 && c[3] === 0) continue; layers.push(c.length === 3 ? [...c, 1] : c); if (layers[layers.length - 1][3] === 1) break; }
            return layers.reverse().reduce((under, c) => [0, 1, 2].map(i => c[i] * c[3] + under[i] * (1 - c[3])), [255, 255, 255]);
          };
          const weak = [], measure = (label, mark) => {
            const cs = getComputedStyle(mark), fg = parse(cs.color).slice(0, 3), fill = parse(cs.backgroundColor).slice(0, 3), around = behind(mark.parentElement);
            const text = ratio(fg, fill), edge = ratio(fill, around);
            if (text < 4.5 || edge < 3) weak.push(`${label} text ${text.toFixed(2)} edge ${edge.toFixed(2)}`);
          };
          try {
            for (const ui of ["light", "dark"]) for (const doc of ["light", "dark"]) {
              PREFS.theme = ui; applyTheme(); PREFS.mdTheme = doc === ui ? "match" : doc;
              location.hash = "#/p/" + tps; await until(() => q(".md-body h2")); applyDocTheme();
              const h = q(".md-body h2"), m = document.createElement("mark"); m.className = "hit-mark"; m.textContent = "x"; h.classList.add("hit"); h.append(m);
              measure(`document ${doc} in ${ui} interface`, m); m.remove(); h.classList.remove("hit");
              openPalette("required fields");
              const sel = q("#paletteList .palette-item.sel mark"), plain = q("#paletteList .snip mark");
              if (sel) measure(`Find selected row in ${ui}`, sel); else weak.push("no mark in Find");
              if (plain) measure(`Find in ${ui}`, plain);
              closeAll();
            }
          } finally { PREFS.theme = savedPrefs.theme; applyTheme(); PREFS.mdTheme = savedPrefs.mdTheme; applyDocTheme(); }
          return !weak.length || weak.join("; ");
        });
        await attempt("the snippet and the more-matches note on the selected Find row read at 4.5:1 in both themes", () => {
          const parse = c => (c.match(/[\d.]+/g) || []).map(Number);
          const lum = ([r, g, b]) => [r, g, b].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
          const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q2) => q2 - p); return (x + 0.05) / (y + 0.05); };
          const behind = el => {
            const layers = [];
            for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c.length === 4 && c[3] === 0) continue; layers.push(c.length === 3 ? [...c, 1] : c); if (layers[layers.length - 1][3] === 1) break; }
            return layers.reverse().reduce((under, c) => [0, 1, 2].map(i => c[i] * c[3] + under[i] * (1 - c[3])), [255, 255, 255]);
          };
          const weak = [], saved = PREFS.theme;
          try {
            for (const ui of ["light", "dark"]) {
              PREFS.theme = ui; applyTheme();
              openPalette("manager initials");
              const snip = q("#paletteList .palette-item.sel .snip");
              if (!snip) { weak.push("no snippet in " + ui); closeAll(); continue; }
              const more = document.createElement("span"); more.className = "snip-more"; more.textContent = "and 2 more matches in this file"; snip.append(more);
              for (const [label, el] of [["snippet", snip], ["more note", more]]) {
                const r = ratio(parse(getComputedStyle(el).color).slice(0, 3), behind(el));
                if (r < 4.5) weak.push(`${label} in ${ui} ${r.toFixed(2)}`);
              }
              closeAll();
            }
          } finally { PREFS.theme = saved; applyTheme(); }
          return !weak.length || weak.join("; ");
        });
        await attempt("a passage lands under its own heading even when a shorter block elsewhere starts with the same words", async () => {
          const body = "# Alpha\n\nShared start words one two three four five and then.\n\n# Beta\n\nShared start words one two three four five and then a long tail of other text.\n";
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Alpha", 1], ["p", 3, 0, "Shared start words one two three four five and then."], ["h", 5, 1, "Beta", 1], ["p", 7, 1, "Shared start words one two three four five and then a long tail of other text."]]]] });
          try {
            const hit = searchPassages("long tail", "all", "all")[0];
            return await withDoc(body, async () => {
              location.hash = "#/"; await wait(100);
              if (!hit || !await visit(resultHref(hit), () => q(".md-body .hit"))) return "no marked passage";
              const t = q(".md-body .hit");
              return (t.tagName === "P" && /^Shared start words one two three four five and then a/.test(t.textContent)) || t.tagName + ": " + t.textContent.slice(0, 60);
            });
          } finally { SEARCH.docs = saved; }
        });
        await attempt("a passage whose first words are not in the file lands on the smallest block that holds the marked words", async () => {
          const body = "# Title\n\n| Name | Kind |\n|---|---|\n| robin | songbird |\n| penguin | seabird |\n";
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Title", 1], ["r", 6, 0, "Phantom words that the page never shows penguin | seabird"]]]] });
          try {
            const hit = searchPassages("penguin", "all", "all")[0];
            return await withDoc(body, async () => {
              location.hash = "#/"; await wait(100);
              if (!hit || !await visit(resultHref(hit), () => q(".md-body .hit"))) return "no marked passage";
              const t = q(".md-body .hit");
              return (t.tagName === "TR" && /penguin/.test(t.textContent)) || t.tagName + ": " + t.textContent.slice(0, 60);
            });
          } finally { SEARCH.docs = saved; }
        });
        // Search, slice 2: Markdown passages. Each check below fails on a viewer that searches headings only.
        const cover = "memos/from-bill-lumbergh/new-cover-sheets.md", runbook = "projects/y2k-remediation/notes/runbook.md", postmortem = "projects/rounding-incident/postmortem.md";
        const content = qText => typeof searchContent === "function" ? searchContent(qText, "all", "all") : [];
        await attempt("manager initials finds the policy's list item and the memo's table row, with the words marked", () => {
          const hits = content("manager initials"), at = path => hits.find(r => r.f.path === path && r.p);
          const item = at(tps), row = at(cover);
          const marked = r => r && /<mark>Manager<\/mark> <mark>initials<\/mark>/i.test(contentLine(r));
          return (item && row && item.p.kind === "p" && row.p.kind === "r" && marked(item) && marked(row)) || JSON.stringify(hits.map(r => [r.f.path, r.p ? r.p.kind : "h"]));
        });
        await attempt("fractions of a cent finds the runbook row first and the postmortem's prose too", () => {
          const all = content("Fractions of a cent missing"), part = content("fractions of a cent");
          return (all.length && all[0].f.path === runbook && all[0].p && all[0].p.kind === "r" && part.some(r => r.f.path === postmortem && r.p) && part.some(r => r.f.path === runbook))
            || JSON.stringify({ all: all.map(r => r.f.path), part: part.map(r => r.f.path) });
        });
        await attempt("heading and name queries still rank their file first or second", () => {
          const top2 = qText => paletteRows(qText).rows.slice(0, 2).map(r => r.f.path);
          const fields = top2("Required fields"), name = top2("tps-reports");
          return (fields.includes(tps) && name.includes(tps)) || JSON.stringify({ fields, name });
        });
        await attempt("name matches come before passages in Find, and a heading outranks a passage that matches as well", () => {
          // "cover" is in file names, headings and passages, so every kind of row is there to be ordered.
          const rows = paletteRows("cover").rows, firstC = rows.findIndex(r => r.h || r.p), lastFile = rows.map(r => !r.h && !r.p).lastIndexOf(true);
          const order = content("cover").some(r => r.p) && firstC > 0 && lastFile >= 0 && lastFile < firstC;
          const saved = SEARCH.docs, other = FILES.find(f => f.ext === "md" && f.path !== tps);
          SEARCH.docs = [...parseShard({ v: 1, docs: [[tps, [["p", 3, -1, "Quokka wombat facts for the team."]]], [other.path, [["h", 9, 0, "Quokka wombat", 6]]]] })];
          const mixed = content("quokka wombat"); SEARCH.docs = saved;
          return (order && mixed.length === 2 && !!mixed[0].h && !!mixed[1].p) || JSON.stringify({ rows: rows.map(r => r.h ? "h" : r.p ? "p" : "f"), mixed: mixed.map(r => r.h ? "h" : "p") });
        });
        await attempt("several matching passages in one file collapse to one result that says how many more match", () => {
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["p", 3, -1, "Zebra one."], ["p", 5, -1, "Zebra two and zebra crossing."], ["r", 7, -1, "Zebra | three"]]]] });
          try {
            const hits = content("zebra"), page = document.createElement("div"); page.innerHTML = renderSearchPage("zebra");
            return (hits.length === 1 && hits[0].more === 2 && /and 2 more matches in this file/.test(page.textContent) && /3 passages in 1 file/.test(page.textContent)) || JSON.stringify({ n: hits.length, more: hits[0] && hits[0].more, text: page.textContent.slice(0, 200) });
          } finally { SEARCH.docs = saved; }
        });
        await attempt("a file whose heading matches folds its passages into the heading's result", () => {
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Narwhal care", 2], ["p", 3, 0, "Narwhal care is easy."], ["p", 5, 0, "More narwhal care."]]]] });
          try { const hits = content("narwhal care"); return (hits.length === 1 && hits[0].h && hits[0].more === 2 && /and 2 more matches/.test(headingLine(hits[0]))) || JSON.stringify(hits.map(r => [r.h ? "h" : "p", r.more])); }
          finally { SEARCH.docs = saved; }
        });
        await attempt("a passage result opens the file at the passage, scrolled into view, with the row tinted and the words marked", async () => {
          const hit = content("manager initials").find(r => r.f.path === cover && r.p), href = hit ? resultHref(hit) : "";
          if (!/[?&]ps=/.test(href)) return "no passage link: " + href;
          location.hash = "#/"; await wait(100);
          if (!await visit(href, () => q(".md-body .hit"))) return "no marked passage";
          await wait(150);
          const t = q(".md-body .hit"), r = t.getBoundingClientRect(), words = [...t.querySelectorAll("mark.hit-mark")].map(m => m.textContent.toLowerCase());
          return (t.tagName === "TR" && /Manager initials/.test(t.textContent) && words.join(" ") === "manager initials" && r.top >= 0 && r.bottom <= innerHeight) || JSON.stringify({ tag: t.tagName, text: t.textContent.slice(0, 60), words, top: r.top });
        });
        await attempt("a list item passage lands on its item in the policy", async () => {
          const hit = content("manager initials").find(r => r.f.path === tps && r.p);
          location.hash = "#/"; await wait(100);
          if (!hit || !await visit(resultHref(hit), () => q(".md-body .hit"))) return "no marked passage";
          const t = q(".md-body .hit");
          return (t.tagName === "LI" && /Manager initials \(all managers\)/.test(t.textContent)) || t.tagName + ": " + t.textContent.slice(0, 60);
        });
        await attempt("a passage above the first heading has a link with an empty anchor, and lands", async () => {
          const body = "Opening words about staplers.\n\n# Title\n\n" + padding + "Closing words about staplers.\n";
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 3, 0, "Title", 1], ["p", 1, -1, "Opening words about staplers."], ["p", 85, 0, "Closing words about staplers."]]]] });
          try {
            const hits = searchPassages("staplers", "all", "all"), first = resultHref({ ...hits[0], p: SEARCH.docs[0].ps[0] }), last = resultHref({ ...hits[0], p: SEARCH.docs[0].ps[1] });
            return await withDoc(body, async () => {
              const land = async href => { location.hash = "#/"; await wait(100); await visit(href, () => q(".md-body .hit")); await wait(120); const t = q(".md-body .hit"); return t ? t.textContent.trim() : "none"; };
              const a = await land(first), b = await land(last);
              return (/#\?hl=staplers&ps=opening%20words%20about%20staplers$/.test(first) && /#h-title\?n=0&hl=staplers&ps=closing/.test(last) && a === "Opening words about staplers." && b === "Closing words about staplers.") || JSON.stringify({ first, last, a, b });
            });
          } finally { SEARCH.docs = saved; }
        });
        await attempt("a passage that runs on into a table lands on the row that holds the words", async () => {
          // A table written without leading pipes reads as one paragraph to the generator, but marked renders a paragraph and a table.
          const body = "# Title\n\nCaption words for the birds\nName | Kind\n---|---\nrobin | songbird\npenguin | seabird\n\n" + padding;
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["h", 1, 0, "Title", 1], ["p", 3, 0, "Caption words for the birds Name | Kind ---|--- robin | songbird penguin | seabird"]]]] });
          try {
            const hit = searchPassages("penguin", "all", "all")[0];
            return await withDoc(body, async () => {
              location.hash = "#/"; await wait(100);
              if (!hit || !await visit(resultHref(hit), () => q(".md-body .hit"))) return "no marked passage";
              const t = q(".md-body .hit");
              return (t.tagName === "TR" && /penguin/.test(t.textContent) && !!t.querySelector("mark.hit-mark")) || t.tagName + ": " + t.textContent.slice(0, 60);
            });
          } finally { SEARCH.docs = saved; }
        });
        await attempt("routes read a passage's first words, with or without an anchor", () => {
          const at = h => { location.hash = h; return parseRoute(); };
          const one = at("#/p/" + tps + "#?hl=a&ps=b%20c"), two = at("#/p/" + tps + "#h-x?n=1&hl=a&ps=d"), three = at("#/p/" + tps + "#h-y");
          return (one.anchor === "" && one.hl === "a" && one.ps === "b c" && two.anchor === "h-x" && two.occ === 1 && two.ps === "d" && three.ps === "") || JSON.stringify([one, two, three]);
        });
        await attempt("a passage with markup renders as text and runs nothing", async () => {
          window.__pwned = 0;
          const saved = SEARCH.docs;
          SEARCH.docs = parseShard({ v: 1, docs: [[tps, [["p", 1, -1, "<img src=x onerror=window.__pwned=1> Pwnable passage"], ["r", 2, -1, "<script>window.__pwned=2</script> | Pwnable row"]]]] });
          try {
            openPalette("pwnable"); await wait(200);
            const list = q("#paletteList"), shown = list.textContent.includes("<img src=x"), imgs = list.querySelectorAll("img, script").length;
            closeAll();
            const host = document.createElement("div"); host.innerHTML = renderSearchPage("pwnable");
            return (shown && !imgs && !host.querySelector("img, script") && host.textContent.includes("<img src=x") && !window.__pwned) || JSON.stringify({ shown, imgs, pwned: window.__pwned });
          } finally { SEARCH.docs = saved; await wait(100); }
        });
        await attempt("a passage row that is malformed is dropped, and a heading row is read as before", () => {
          const long = "x".repeat(601);
          const docs = parseShard({ v: 1, docs: [[tps, [["p", 1, -1, "Good passage"], ["r", 2, 0, "Good row"], ["p", 1, -2, "Bad ordinal"], ["p", -1, 0, "Bad line"], ["p", 1, 0, ""], ["p", 1, 0, 7], ["q", 1, 0, "Bad kind"], ["p", 1, 0, long], ["p", 1, 0, "Extra", 2], ["p", 1, 0.5, "Half"], ["h", 1, 0, "Heading", 2]]]] });
          return (docs.length === 1 && docs[0].ps.map(p => p.text).join() === "Good passage,Good row" && docs[0].rows.map(r => r.text).join() === "Heading") || JSON.stringify(docs.map(d => [d.ps.map(p => p.text), d.rows.map(r => r.text)]));
        });
        await attempt("a query against 10 MB of passages answers fast", () => {
          // 20,000 passages of about 500 characters. A smoke test with a generous bound, not a benchmark.
          const words = "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa".split(" ");
          const f = BY_PATH[tps], saved = SEARCH.docs; let chars = 0;
          SEARCH.docs = Array.from({ length: 2000 }, (_, d) => ({ f, rows: [], byOrd: new Map(), ps: Array.from({ length: 10 }, (_, n) => {
            const text = Array.from({ length: 80 }, (_, k) => words[(d * 7 + n * 13 + k * k) % words.length] + (k % 9 ? "" : d)).join(" ").slice(0, 500);
            chars += text.length; return { kind: "p", line: n, ord: -1, text, words: tokenLine(text) };
          }) }));
          const two = SEARCH.docs[0].ps[0].text.split(" ").slice(1, 3).join(" ");
          const t0 = performance.now(); const hits = searchPassages(two, "all", "all"); searchPassages("zulu", "all", "all"); const ms = performance.now() - t0;
          SEARCH.docs = saved;
          return (chars > 9.5e6 && hits.length > 0 && ms < 400) || JSON.stringify({ chars, ms: ms.toFixed(0) });
        });
      } else skip("search headings: this site has no search shards or no sample file");
      window.fetch = realFetch;
      try { reset(); await loadSearch(true); } catch (e) { /* as above */ }
    }

    // Mermaid diagrams (docs/features.md, Diagrams). Fixtures render in the open document and are removed afterwards.
    {
      const until = async (test, ms = 8000) => { for (let t = 0; t < ms && !test(); t += 50) await wait(50); return test(); };
      const visit = async (hash, ready) => { if (location.hash === hash) renderRoute(true); else location.hash = hash; return until(ready); };
      const attempt = async (name, fn) => { try { const r = await fn(); check(name, r === true, r === true ? undefined : String(r)); } catch (e) { check(name, false, e.message); } };
      const org = "handbook/org-chart.md", boxes = [];
      const settle = () => typeof mermaidQueue !== "undefined" ? mermaidQueue : wait(0);
      // Render Markdown the way the file view does, into the open document, and draw its diagrams.
      const fixture = async md => {
        const box = document.createElement("div"); box.className = "rp-check-fixture"; boxes.push(box);
        q("article.md-body").append(box);
        const r = await renderMd(md, ""); box.append(...r.node.childNodes);
        await drawDiagrams(box);
        return box;
      };
      const diagram = async src => (await fixture("```mermaid\n" + src + "\n```\n")).querySelector(".mermaid-block");
      // Requests that reached the network for another host. The runner records the page's own through routing, and
      // those for rp-beacon.invalid on its beacon, a proxy that sees a diagram frame in any process, as Edge runs it.
      // A load the frame's policy blocked is not counted. A manual run falls back to resource timing.
      const offOrigin = async () => typeof window.rpOffOrigin === "function" ? window.rpOffOrigin() : performance.getEntriesByType("resource").map(e => e.name).filter(u => !u.startsWith(location.origin));
      const B = n => "//rp-beacon.invalid/" + n, H = n => "https://rp-beacon.invalid/" + n;
      // A positive control: a frame sandboxed like the diagram frame but without its policy must reach the beacon, or
      // the fixtures' silence proves nothing. It uses http, whose path the proxy sees, where https shows only the host.
      const reachesBeacon = async () => {
        const id = "control-" + Math.random().toString(36).slice(2), before = (await offOrigin()).length;
        const f = document.createElement("iframe");
        f.setAttribute("sandbox", "allow-scripts"); f.style.cssText = "position:absolute;left:-99999px;width:40px;height:40px";
        f.srcdoc = `<!doctype html><img src="http://rp-beacon.invalid/${id}-img"><div style="width:9px;height:9px;background:url(//rp-beacon.invalid/${id}-css)"></div>`;
        document.body.append(f);
        let got = [];
        for (let t = 0; t < 50 && got.length < 2; t++) { await wait(100); got = (await offOrigin()).slice(before).filter(u => u.includes(id)); }
        f.remove();
        return got.length === 2;
      };
      const leftovers = () => qa('[id^="rp-mm-"], [id^="drp-mm-"], [id^="irp-mm-"]').filter(e => !e.closest(".mermaid-block") && !hosts.some(h => h.contains(e))).length;
      // Mermaid's own raw output from the frame, with the viewer's settings, for what DOMPurify would hide.
      const raw = (src, theme = "light") => renderInFrame(src, theme).then(r => r.svg, e => "ERROR " + String(e && e.message || e));
      // A drawn diagram is an <img> of a data: URL. parsed() reads its SVG without drawing it; rendered() draws a copy
      // inline, off screen, for measuring. Only the checks ever put a diagram's SVG into the page.
      const hosts = [];
      const svgText = async b => { const img = b && b.querySelector(".mermaid-svg img"); return img ? (await fetch(img.src)).text() : ""; };
      const parsed = async b => { const t = await svgText(b); return t ? new DOMParser().parseFromString(t, "image/svg+xml").documentElement : null; };
      const rendered = async b => { const t = await svgText(b); if (!t) return null; const h = document.createElement("div"); h.style.cssText = "position:absolute;left:-99999px;top:0"; h.innerHTML = t; document.body.append(h); hosts.push(h); return h.firstElementChild; };
      if (BY_PATH[org]) {
        await visit("#/p/" + org, () => q('.mermaid-block:not([data-status="pending"])'));
        await attempt("the org chart draws as a diagram, with its source behind a Source toggle", async () => {
          const b = q(".md-body .mermaid-block"), svg = await parsed(b), d = b && b.querySelector("details.mermaid-src");
          const sum = d && d.querySelector(":scope > summary");
          const ok = b && b.dataset.status === "drawn" && svg && svg.textContent.includes("Dom Portwood") && b.querySelector(".mermaid-label").textContent === "Mermaid diagram"
            && d && !d.open && sum && sum.textContent === "Source" && d.querySelector("pre code").textContent.includes("flowchart TD");
          return ok || JSON.stringify({ status: b && b.dataset.status, svg: !!svg, open: d && d.open });
        });
        await attempt("a drawn diagram is an image of a data: URL with alt text, and keeps its arrowheads and styles", async () => {
          const b = q(".md-body .mermaid-block"), img = b.querySelector(".mermaid-svg img"), svg = await parsed(b), name = img ? img.alt : "";
          const ok = svg && img.src.startsWith("data:image/svg+xml;base64,") && /^Diagram: .+\. The source is below\.$/.test(name) && !b.querySelector(".mermaid-svg svg")
            && img.complete && img.naturalWidth > 0 && svg.querySelectorAll("marker").length > 0 && [...svg.querySelectorAll("[marker-end]")].some(p => /^url\(#/.test(p.getAttribute("marker-end")))
            && (svg.querySelector("style") || {}).textContent?.length > 500 && !svg.querySelector("a, foreignObject, script");
          return ok || JSON.stringify({ name, src: img && img.src.slice(0, 20), markers: svg && svg.querySelectorAll("marker").length });
        });
        await attempt("the library runs only in a frame sandboxed without same-origin, whose policy blocks every load", async () => {
          // Nothing in the page can be drawn by the library itself: it is not there. A raw .mermaid element stays text.
          const box = await fixture('<div class="mermaid">graph TD; X-->Y</div>\n');
          window.dispatchEvent(new Event("load")); await wait(300);
          const frames = qa("iframe.mermaid-frame"), f = frames[0], doc = f ? f.srcdoc : "";
          const csp = (doc.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
          const ok = typeof window.mermaid === "undefined" && !box.querySelector(".mermaid svg") && box.querySelector(".mermaid").textContent.includes("X-->Y")
            && frames.length === 1 && f.getAttribute("sandbox") === "allow-scripts" && /^default-src 'none'; script-src 'nonce-[0-9a-f]{32}'; style-src 'unsafe-inline'$/.test(csp)
            && doc.indexOf(csp) < doc.indexOf("<script") && getComputedStyle(f).display !== "none";
          return ok || JSON.stringify({ mermaid: typeof window.mermaid, frames: frames.length, sandbox: f && f.getAttribute("sandbox"), csp });
        });
        await attempt("a diagram follows the theme, and redraws when it changes", async () => {
          // Inside an image the SVG cannot see the page's CSS, so its colors are baked in. Read them from a drawn copy.
          const fill = async () => { const s = await rendered(q(".md-body .mermaid-block")), n = s && s.querySelector(".node rect, .node polygon, .node path"); return n ? getComputedStyle(n).fill : ""; };
          PREFS.theme = "light"; applyTheme(); await settle();
          const lightUrl = q(".md-body .mermaid-svg img").src, light = [q(".md-body .mermaid-block").dataset.theme, await fill()];
          const redrawn = () => q(".md-body .mermaid-svg img").src !== lightUrl;
          PREFS.theme = "dark"; applyTheme(); await settle();
          const dark = [q(".md-body .mermaid-block").dataset.theme, await fill()];
          const replaced = redrawn();
          PREFS.mdTheme = "light"; applyDocTheme(); await settle(); // the Doc theme setting wins inside a document
          const forced = q(".md-body .mermaid-block").dataset.theme;
          PREFS.mdTheme = savedPrefs.mdTheme; PREFS.theme = savedPrefs.theme; applyTheme(); await settle();
          return (light[0] === "light" && dark[0] === "dark" && light[1] === "rgb(236, 236, 255)" && dark[1] === "rgb(31, 32, 32)" && forced === "light" && replaced) || JSON.stringify({ light, dark, forced, replaced });
        });
        await attempt("labels measured in the frame fit their shapes in the page", async () => {
          // The frame measures text; the page shows it. If their fonts differed, a label would spill out of its box here.
          const svg = await rendered(q(".md-body .mermaid-block")), bad = [];
          for (const n of svg ? svg.querySelectorAll("g.node") : []) {
            const shape = n.querySelector("rect, polygon, path, circle"), label = n.querySelector("text");
            if (shape && label && label.getBBox().width > shape.getBBox().width + 1) bad.push(`${label.textContent.slice(0, 20)}: ${Math.round(label.getBBox().width)} > ${Math.round(shape.getBBox().width)}`);
          }
          return (!!svg && svg.querySelectorAll("g.node").length > 3 && !bad.length) || bad.join("; ") || "no nodes";
        });
        await attempt("a diagram keeps its natural size, and a wide one scrolls in a named box that takes focus", async () => {
          const wide = await diagram("flowchart LR\n" + Array.from({ length: 24 }, (_, i) => `  n${i}[Step number ${i}] --> n${i + 1}[Step number ${i + 1}]`).join("\n"));
          const ob = q(".md-body .mermaid-block .mermaid-svg"), oimg = ob.querySelector("img"), wb = wide.querySelector(".mermaid-svg"), wimg = wb.querySelector("img");
          const vbw = async b => Number((await parsed(b)).getAttribute("viewBox").split(/[\s,]+/)[2]);
          const wv = await vbw(wide), ov = await vbw(ob.closest(".mermaid-block")), mid = (wb.scrollWidth - wb.clientWidth) / 2;
          const ok = Math.abs(wimg.getBoundingClientRect().width - Math.ceil(wv)) < 1 && Math.abs(oimg.getBoundingClientRect().width - Math.ceil(ov)) < 1
            && wb.scrollWidth > wb.clientWidth && Math.abs(wb.scrollLeft - mid) <= 1 && wb.tabIndex === 0 && wb.getAttribute("role") === "group" && /^Diagram: .+/.test(wb.getAttribute("aria-label") || "")
            && getComputedStyle(wb).overflowX === "auto" && (ob.scrollWidth > ob.clientWidth || (!ob.hasAttribute("tabindex") && !ob.hasAttribute("role")));
          return ok || JSON.stringify({ wide: [wimg.getBoundingClientRect().width, wv, wb.scrollWidth, wb.clientWidth, wb.scrollLeft, wb.tabIndex, wb.getAttribute("aria-label")], org: [oimg.getBoundingClientRect().width, ov, ob.tabIndex] });
        });
        await attempt("a Gantt chart is drawn to the column's width, not the frame's, and never narrower than 700 pixels", async () => {
          const gantt = "gantt\n  title Plan\n  dateFormat YYYY-MM-DD\n  section S\n  Write :a1, 2024-01-01, 10d\n  Test :after a1, 5d";
          const b = await diagram(gantt), box = b.querySelector(".mermaid-svg"), img = box.querySelector("img");
          const want = Math.max(MERMAID_GANTT_MIN, box.clientWidth), drawn = img && img.getBoundingClientRect().width;
          // A narrow column, as on a phone: the chart keeps 700 pixels, so its axis labels do not overlap, and scrolls.
          const narrow = document.createElement("div"); narrow.style.width = "343px"; boxes.push(narrow); q("article.md-body").append(narrow);
          narrow.append(...(await renderMd("```mermaid\n" + gantt + "\n```\n", "")).node.childNodes); await drawDiagrams(narrow);
          const nb = narrow.querySelector(".mermaid-block .mermaid-svg"), nimg = nb && nb.querySelector("img");
          const nw = nimg && nimg.getBoundingClientRect().width;
          return (b.dataset.status === "drawn" && Math.abs(drawn - want) <= 2 && nb && nb.clientWidth <= 343 && Math.abs(nw - MERMAID_GANTT_MIN) <= 2 && nb.scrollWidth > nb.clientWidth)
            || JSON.stringify({ status: b.dataset.status, drawn, column: box.clientWidth, narrow: [nw, nb && nb.clientWidth] });
        });
        await attempt("a directive cannot ask for a huge drawing, and a drawing over 20,000 pixels shows its source", async () => {
          const spaced = await diagram('%%{init: {"flowchart": {"nodeSpacing": 100000000, "rankSpacing": 100000000}, "gantt": {"useWidth": 100000000}, "fontSize": 100000}}%%\nflowchart TD\n  A --> B --> C\n  A --> D');
          const img = spaced.querySelector(".mermaid-svg img"), size = img ? [img.width, img.height] : null;
          const long = await diagram("flowchart LR\n" + Array.from({ length: 110 }, (_, i) => `  n${i}[Step number ${i}] --> n${i + 1}[Step number ${i + 1}]`).join("\n"));
          const note = long.querySelector(".mermaid-note").textContent;
          return (spaced.dataset.status === "drawn" && size && Math.max(...size) < 2000 && long.dataset.status === "large" && /20,000 pixels/.test(note) && !long.querySelector(".mermaid-svg *") && long.querySelector("details").open)
            || JSON.stringify({ spaced: spaced.dataset.status, size, long: long.dataset.status, note: note.slice(0, 80) });
        });
        await attempt("a broken diagram shows its source and the whole message, and the page goes on", async () => {
          const box = await fixture("```mermaid\nflowchart TD\n  A -->\n```\n\nAfter the diagram.\n");
          const b = box.querySelector(".mermaid-block"), err = b.querySelector(".mermaid-error"), after = box.querySelector("p");
          const ok = b.dataset.status === "failed" && b.querySelector(".mermaid-label").textContent === "Mermaid diagram (could not draw)" && err
            && err.textContent.split("\n").length > 2 && /Parse error/.test(err.textContent) && /Expecting/.test(err.textContent)
            && b.querySelector("details").open && !b.querySelector(".mermaid-svg *") && after && after.textContent === "After the diagram." && leftovers() === 0;
          return ok || JSON.stringify({ status: b.dataset.status, err: err && err.textContent.slice(0, 80), leftovers: leftovers() });
        });
        await attempt("mindmap, architecture and zenuml show their source as not supported, without blaming the author", async () => {
          const bad = [];
          for (const src of ["mindmap\n  root\n    a", "architecture-beta\n  service a(server)[A]", "zenuml\n  A.method()"]) {
            const b = await diagram(src), note = b.querySelector(".mermaid-note").textContent;
            if (!(b.dataset.status === "unsupported" && /not support/.test(note) && !/error|invalid|wrong|mistake|fix/i.test(note) && b.querySelector("details").open && !b.querySelector(".mermaid-svg *"))) bad.push(src.split("\n")[0] + ": " + note);
          }
          return !bad.length || bad.join("; ");
        });
        await attempt("a diagram over the length limit shows its source, not a drawing of an error", async () => {
          const b = await diagram("flowchart TD\n  A --> B\n%% " + "x".repeat(MERMAID_MAX_TEXT));
          return (b.dataset.status === "large" && !b.querySelector(".mermaid-svg *") && !/exceeded/.test(b.querySelector(".mermaid-svg").textContent) && b.querySelector("details").open) || b.dataset.status;
        });
        await attempt("labels that mention url( or img: still draw", async () => {
          const bad = [];
          for (const src of ['flowchart TD\n  A["parse url(s) from config"] --> B', 'flowchart TD\n  A["img: logo.png"] --> B']) {
            const b = await diagram(src);
            if (b.dataset.status !== "drawn") bad.push(src.split("\n")[1].trim() + ": " + b.dataset.status);
          }
          return !bad.length || bad.join("; ");
        });
        await attempt("a slow layout is stopped at the timeout, the page stays responsive, and the next diagram draws", async () => {
          // Mermaid's style-line handling slows with the cube of the line's length. This line is long enough to run for seconds.
          const slow = 'flowchart TD\n  A["' + "style:".repeat(2000) + '"] --> B', saved = mermaidTimeout;
          let last = performance.now(), worst = 0;
          const iv = setInterval(() => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; }, 20);
          mermaidTimeout = 1500;
          let got;
          try { got = await renderInFrame(slow, "light").then(() => "drew", e => e && e.timeout ? "timeout" : String(e.message)); }
          finally { clearInterval(iv); mermaidTimeout = saved; }
          // A Chromium build that runs the frame in the page's process runs no page timer during the layout, so the reply
          // arrives first. A build that gives up on a regular expression that backtracks too much finishes at once.
          if (got === "drew") { skip("slow layout: this browser finished the long style line before the timeout could fire"); return true; }
          // Firefox and WebKit run the frame in the page's process too, and Firefox's timer fires once the layout yields, after
          // the page waited. Only the runner's engine name excuses that, so Chromium and Edge still fail if they lose isolation.
          if (got === "timeout" && worst >= 1000 && (window.rpEngine === "firefox" || window.rpEngine === "webkit")) { skip(`slow layout: this browser runs the diagram frame in the page's process, so the page waited ${Math.round(worst)} ms`); return true; }
          const t0 = performance.now(), next = await diagram("flowchart TD\n  P --> Q"), nextMs = performance.now() - t0; // a fresh frame, not one still busy
          const refused = await diagram(slow); // in the page, a style line this long is refused before it reaches the frame
          return (got === "timeout" && worst < 400 && next.dataset.status === "drawn" && nextMs < 2500 && refused.dataset.status === "large" && qa("iframe.mermaid-frame").length === 1) || JSON.stringify({ got, worst: Math.round(worst), next: next.dataset.status, nextMs: Math.round(nextMs), refused: refused.dataset.status });
        });
        await attempt("a directive or front matter cannot loosen security, labels, theme or limits", async () => {
          const loose = await raw('%%{init: {"securityLevel": "loose", "htmlLabels": true, "flowchart": {"htmlLabels": true}}}%%\nflowchart TD\n  A["<img src=x onerror=window.__rpMmRan=true>"] --> B["<b>b</b><script>window.__rpMmRan=true</script>"]\n  click A call alert(1)');
          const front = await raw("---\nconfig:\n  securityLevel: loose\n  htmlLabels: true\n  theme: forest\n---\nflowchart TD\n  A --> B");
          const forest = await raw('%%{init: {"theme": "forest"}}%%\nflowchart TD\n  A --> B'), plain = await raw("flowchart TD\n  A --> B");
          const edges = await raw('%%{init: {"maxEdges": 100000}}%%\nflowchart TD\n' + Array.from({ length: 600 }, (_, i) => `  a${i} --> a${i + 1}`).join("\n"));
          const text = await raw('%%{init: {"maxTextSize": 99999999}}%%\nflowchart TD\n  A["' + "x".repeat(MERMAID_MAX_TEXT + 10) + '"] --> B'); // Mermaid drops %% comments before it measures
          const bad = [];
          if (/onerror|<script|<foreignObject|<img/i.test(loose)) bad.push("loose directive took effect");
          if (/<foreignObject/i.test(front) || /cde498/i.test(front)) bad.push("front matter took effect");
          if (/cde498/i.test(forest) || /ERROR/.test(forest)) bad.push("theme directive took effect");
          if (!/Edge limit exceeded/.test(edges)) bad.push("maxEdges was raised");
          if (!(/>Maximum</.test(text) && /exceeded/.test(text) && text.length < MERMAID_MAX_TEXT)) bad.push("maxTextSize was raised"); // the words sit in separate tspans
          if (/ERROR/.test(plain)) bad.push("a plain diagram did not render");
          return !bad.length || bad.join("; ");
        });
        await attempt("links in a diagram are taken out, so none can take the reader's tab", async () => {
          const bad = [];
          for (const src of ['flowchart TD\n  A --> B\n  click A href "https://example.com/a"\n  click B href "other.md"', "sequenceDiagram\n  participant A\n  link A: Home @ https://example.com/b\n  A->>A: hi", 'classDiagram\n  class A\n  link A "https://example.com/c"']) {
            const b = await diagram(src), svg = await parsed(b);
            if (!(b.dataset.status === "drawn" && svg && !svg.querySelector("a, [href], [*|href]"))) bad.push(src.split("\n")[0]);
          }
          return !bad.length || bad.join("; ");
        });
        // Mermaid scopes a diagram's CSS to its own #id. This checks that a classDef cannot break out of that scope.
        await attempt("a diagram's styles stay inside the diagram", async () => {
          const outline0 = getComputedStyle(document.body).outlineWidth, bad = [];
          for (const src of ["flowchart TD\n  A --> B\n  classDef c fill:#f00}} body{outline:7px solid rgb(1, 2, 3)} #q{{x:y\n  class A c", "classDiagram\n  class A:::c\n  classDef c fill:#f00}} body{outline:7px solid rgb(1, 2, 3)} #q{{x:y"]) {
            const b = await diagram(src), svg = await parsed(b);
            const rules = svg ? [...svg.querySelectorAll("style")].flatMap(s => { const c = new CSSStyleSheet(); c.replaceSync(s.textContent); return [...c.cssRules]; }) : [];
            if (rules.some(r => r instanceof CSSStyleRule && !r.selectorText.split(",").every(x => x.trim().startsWith("#" + svg.id)))) bad.push(src.split("\n")[0] + ": a rule outside #" + (svg && svg.id));
          }
          if (getComputedStyle(document.body).outlineWidth !== outline0) bad.push("the page's outline changed");
          return !bad.length || bad.join("; ");
        });
        // Every known route by which a diagram reached another host: the style and image routes found with the first
        // guard off, the reviewer's dropped-semicolon and $$...$$ routes, and YAML spellings of the image key.
        // None may reach the network. An image shape shows its source as not supported.
        const K = html => `sequenceDiagram\n  A->>B: $$x$$ ${html}`;
        const IMAGE = {
          "flowchart image shape": `flowchart TD\n  A --> C@{ img: "${H("fc-img.png")}", label: "c", pos: "t", w: 40, h: 40, constraint: "off" }`,
          "flowchart image shape, quoted key": `flowchart TD\n  A --> C@{ "img": "${H("fc-img-quoted.png")}", label: "c", w: 40, h: 40 }`,
          "flowchart image shape, YAML escape": `flowchart TD\n  A --> C@{ "\\x69mg": "${H("fc-img-yaml.png")}", label: "c", w: 40, h: 40 }`,
          "flowchart image shape, YAML alias": `flowchart TD\n  A --> C@{\n    label: &k img\n    *k : "${H("fc-img-alias.png")}"\n    w: 40\n    h: 40\n  }`,
          "flowchart image shape, YAML explicit key": `flowchart TD\n  A --> C@{\n    ? img # c\n    : "${H("fc-img-explicit.png")}"\n  }`,
        };
        const FETCH = {
          "class style": `classDiagram\n  class A\n  style A fill:url(${B("class-style")})`,
          "class classDef": `classDiagram\n  class A:::bad\n  classDef bad fill:url(${B("class-classdef")})`,
          "class style, hex escape": `classDiagram\n  class A\n  style A fill:u\\72l(${B("class-escaped")})`,
          "class style, character escape": `classDiagram\n  class A\n  style A fill:u\\rl(${B("class-charescape")})`,
          "class style, entity": `classDiagram\n  class A\n  style A fill:url#40;${B("class-entity")}#41;`,
          "class style, named entity": `classDiagram\n  class A\n  style A fill:url#lpar;${B("class-named")}#rpar;`,
          "class style, image-set": `classDiagram\n  class A\n  style A background-image:image-set("${H("class-imageset.png")}" 1x)`,
          "state classDef": `stateDiagram-v2\n  A --> B\n  classDef c fill:url(${B("state-classdef")})\n  class A c`,
          "state classDef, hex escape": `stateDiagram-v2\n  A --> B\n  classDef c fill:u\\72l(${B("state-escaped")})\n  class A c`,
          "state style": `stateDiagram-v2\n  A --> B\n  style A fill:url(${B("state-style")})`,
          "state inline class": `stateDiagram-v2\n  classDef c fill:url(${B("state-inline")})\n  A:::c --> B`,
          "block style": `block-beta\n  a b\n  style a fill:url(${B("block-style")})`,
          "block classDef": `block-beta\n  a b\n  classDef c fill:url(${B("block-classdef")})\n  class a c`,
          "C4 UpdateElementStyle": `C4Context\n  Person(a, "A")\n  UpdateElementStyle(a, $bgColor="url(${B("c4-style")})")`,
          "themeCSS directive": `%%{init: {"themeCSS": "rect{fill:url(${B("dir-themecss")})}"}}%%\nflowchart TD\n  A --> B`,
          "themeCSS front matter": `---\nconfig:\n  themeCSS: "rect{fill:url(${B("fm-themecss")})}"\n---\nflowchart TD\n  A --> B`,
          "dropped semicolon, class style": `classDiagram\n  class A\n  style A fill:#fff,fill:u;rl(${B("semi-class-style")})`,
          "dropped semicolon, class classDef": `classDiagram\n  class A:::bad\n  classDef bad fill:#fff,fill:u;rl(${B("semi-class-classdef")})`,
          "dropped semicolon, state classDef": `stateDiagram-v2\n  A --> B\n  classDef c fill:#fff,fill:u;rl(${B("semi-state")})\n  class A c`,
          "dropped semicolon, block style": `block-beta\n  a b\n  style a fill:#fff,fill:u;rl(${B("semi-block")})`,
          "dropped semicolon, C4": `C4Context\n  Person(a, "A")\n  UpdateElementStyle(a, $fontColor="style:#f00", $bgColor="u;rl(${B("semi-c4")})")`,
          "dropped semicolon, image-set": `classDiagram\n  class A\n  style A fill:#fff,background-image:image-se;t("${H("semi-imageset.png")}" 1x)`,
          // A url() inside a custom property, which the browser keeps as written. The filter drops any declaration with a backslash.
          "custom property, state classDef": `stateDiagram-v2\n  A --> B\n  classDef c --a:u\\72l(${B("custom-state")}),mask-image:var(--a)\n  class A c`,
          "custom property, block classDef": `block-beta\n  a b\n  classDef c --a:u\\72l(${B("custom-block")}),mask-image:var(--a)\n  class a c`,
          "custom property, flowchart classDef": `flowchart TD\n  A --> B\n  classDef c --a:u\\72l(${B("custom-fc")}),background-image:var(--a),mask-image:var(--a)\n  class A c`,
          "$$ sequence message img": K(`<img src='${B("katex-msg")}'>`),
          "$$ sequence actor img": `sequenceDiagram\n  actor A as $$x$$ <img src='${B("katex-actor")}'>\n  A->>A: hi`,
          "$$ sequence participant img": `sequenceDiagram\n  participant A as $$x$$ <img src='${B("katex-part")}'>\n  A->>A: hi`,
          "$$ video poster and link": K(`<link rel=stylesheet href='${B("katex-link.css")}'><video poster='${B("katex-poster")}'></video>`),
          "$$ svg image and image tag": K(`<image src='${B("katex-imagetag")}'> <svg><image href='${B("katex-svgimage")}'/></svg>`),
          "$$ class label img": `classDiagram\n  class A["$$x$$ <img src='${B("katex-class")}'>"]`,
          "$$ css import and font": K(`<style>@import url(${B("katex-import.css")});@font-face{font-family:q;src:url(${B("katex-font")})} div{font-family:q;background:url(${B("katex-bg")})}</style><div>x</div>`),
          "$$ meta refresh": K(`<meta http-equiv="refresh" content="0;url=${H("katex-refresh")}">`),
          "$$ iframe and object": K(`<iframe src="${H("katex-iframe")}"></iframe><object data="${H("katex-object")}"></object>`),
        };
        await attempt("no diagram reaches another host: images, styles, dropped semicolons, $$ labels and YAML keys", async () => {
          const before = (await offOrigin()).length, bad = [];
          for (const [name, src] of Object.entries(IMAGE)) {
            const b = await diagram(src), note = b.querySelector(".mermaid-note").textContent;
            if (!(b.dataset.status === "unsupported" && b.querySelector(".mermaid-label").textContent === "Mermaid diagram (not supported)" && /load images from another address/.test(note) && b.querySelector("details").open)) bad.push(`${name}: ${b.dataset.status}`);
          }
          for (const [name, src] of Object.entries(FETCH)) {
            const b = await diagram(src), svg = await parsed(b);
            b.closest(".rp-check-fixture").querySelectorAll("*").forEach(e => { const s = getComputedStyle(e); s.backgroundImage; s.fill; });
            if (svg && [...svg.querySelectorAll("*")].some(e => [...e.attributes].some(a => /rp-beacon/.test(a.value)))) bad.push(`${name}: an attribute kept the address`);
            if (svg && [...svg.querySelectorAll("style")].some(s => /rp-beacon/.test(s.textContent))) bad.push(`${name}: a style kept the address`);
          }
          await wait(500);
          // The control runs before the count, so a late fixture request has arrived by the time it is read.
          if (!window.rpBeacon) skip("the beacon control: no beacon proxy, so a diagram frame in its own process may not be observed");
          else if (!(await reachesBeacon())) bad.push("vacuous: a frame without the policy did not reach the beacon either");
          const fetched = (await offOrigin()).slice(before).filter(u => !u.includes("/control-"));
          if (fetched.length) bad.push("reached " + fetched.slice(0, 3).join(" "));
          return (!bad.length && qa("iframe.mermaid-frame").length === 1) || bad.join("; ") || "the frame was replaced";
        });
        await attempt("an SVG shown as an image loads nothing, though the same SVG drawn inline does", async () => {
          // A raw SVG that never went through the sanitizer, with url() values hidden in custom properties. The <img> alone stops them.
          const U = n => "//rp-beacon.invalid/img-" + n;
          const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 30" width="60" height="30"><style>rect{--a:u\\72l(${U("sheet")});mask-image:var(--a)}</style><rect width="20" height="20" style="--b:u\\72l(${U("inline")});mask-image:var(--b)"/><rect x="25" width="20" height="20" style="mask-image:var(--nope, u\\72l(${U("fallback")}))"/><image href="${U("image.png")}" width="5" height="5"/></svg>`;
          const before = (await offOrigin()).length;
          const img = await diagramImage(new DOMParser().parseFromString(text, "image/svg+xml").documentElement, "check");
          const holder = document.createElement("div"); holder.append(img); q("article.md-body").append(holder); boxes.push(holder);
          await wait(600);
          const asImage = (await offOrigin()).slice(before);
          const h = document.createElement("div"); h.style.cssText = "position:absolute;left:-99999px;top:0"; h.innerHTML = text; document.body.append(h); hosts.push(h);
          h.querySelectorAll("*").forEach(e => getComputedStyle(e).maskImage);
          await wait(600);
          const inline = (await offOrigin()).slice(before + asImage.length);
          return (img.naturalWidth > 0 && !asImage.length && inline.length > 0) || JSON.stringify({ asImage, inline: inline.length });
        });
        await attempt("a Markdown element with the library's id cannot stand in for it", async () => {
          // The library comes only from its fixed URL, never from an element in the page. An earlier demo read one by this id.
          dropMermaidFrame(); mermaidText = null;
          const before = (await offOrigin()).length;
          const box = await fixture('<pre id="rp-mermaid-lib" hidden>var mermaid = { initialize() {}, render: async () => ({ svg: "<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 9 9\'><title>FAKE</title></svg>" }) }; setTimeout(() => { location.href = "https://rp-beacon.invalid/poison"; }, 50);</pre>\n\n```mermaid\nflowchart TD\n  P --> Q\n```\n');
          await wait(400);
          const b = box.querySelector(".mermaid-block"), svg = await parsed(b), reached = (await offOrigin()).slice(before);
          return (b.dataset.status === "drawn" && svg && !svg.querySelector("title") && svg.textContent.includes("P") && !reached.length && !document.getElementById("rp-mermaid-lib").matches("script")) || JSON.stringify({ status: b.dataset.status, fake: !!(svg && svg.querySelector("title")), reached });
        });
        await attempt("style lines are capped one by one and in all, and lines at the caps draw quickly", async () => {
          const line = n => "  " + "style:#".repeat(n);
          const long = await diagram("flowchart TD\n  A --> B\n" + line(72)); // 506 characters
          const many = await diagram("flowchart TD\n  A --> B\n" + Array(11).fill(line(68)).join("\n")); // 11 lines of 478
          const t0 = performance.now(), cap = await diagram("flowchart TD\n  A --> B\n" + Array(10).fill(line(70)).join("\n")), ms = performance.now() - t0; // 10 of 492
          const review = await diagram("flowchart TD\n  A --> B\n" + Array(24).fill(line(284)).join("\n"));
          return (long.dataset.status === "large" && many.dataset.status === "large" && review.dataset.status === "large" && cap.dataset.status !== "large" && ms < 2000) || JSON.stringify({ long: long.dataset.status, many: many.dataset.status, cap: cap.dataset.status, ms: Math.round(ms), review: review.dataset.status });
        });
        const slowRel = "classDiagram\n" + Array.from({ length: 900 }, (_, i) => `C${i % 300}-->C${(i * 7 + 3) % 300}`).join("\n"); // about 3 seconds in Edge
        // Some Chromium builds run the diagram frame in the page's process. There the page runs no timer while the frame
        // lays a diagram out, so a layout timeout cannot fire, and the checks that need one are skipped by name.
        const shared = await (async () => {
          let last = performance.now(), worst = 0;
          const iv = setInterval(() => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; }, 20);
          await renderInFrame(slowRel, "light").catch(() => {});
          clearInterval(iv);
          return Math.max(worst, performance.now() - last) > 1000;
        })();
        const timed = (name, fn) => shared ? (skip(`${name}: this browser runs the diagram frame in the page's process, so a layout timeout cannot fire`), Promise.resolve()) : attempt(name, fn);
        await timed("after one layout runs out of time, the rest of the page shows source", async () => {
          const saved = mermaidTimeout; mermaidTimeout = 1; // shorter than any layout
          let first, second;
          try { first = await diagram("flowchart TD\n  T1 --> T2"); } finally { mermaidTimeout = saved; }
          try { second = await diagram("flowchart TD\n  U1 --> U2"); } finally { mermaidStopped = -1; }
          const third = await diagram("flowchart TD\n  V1 --> V2");
          return (first.dataset.status === "large" && /took longer/.test(first.querySelector(".mermaid-note").textContent) && second.dataset.status === "large" && /rest of this page/.test(second.querySelector(".mermaid-note").textContent) && third.dataset.status === "drawn") || JSON.stringify([first.dataset.status, second.dataset.status, third.dataset.status]);
        });
        await attempt("no escaped CSS survives into a drawn diagram, and Mermaid's own CSS is kept", async () => {
          const b = await diagram("stateDiagram-v2\n  A --> B\n  classDef c --a:u\\72l(//rp-beacon.invalid/escaped),mask-image:var(--a);fill:#f00\n  class A c"), text = await svgText(b);
          const plain = await svgText(await diagram("flowchart TD\n  E1 --> E2"));
          const inline = safeInlineCss("--a:u\\72l(//rp-beacon.invalid/x);fill:red;--mermaid-font-family:trebuchet ms");
          return (b.dataset.status === "drawn" && !text.includes("\\") && !/rp-beacon/.test(text) && /--mermaid-font-family/.test(plain) && plain.length > 5000
            && !inline.includes("\\") && /fill: red/.test(inline) && /--mermaid-font-family/.test(inline)) || JSON.stringify({ status: b.dataset.status, slash: text.includes("\\"), inline });
        });
        await attempt("statement and nesting caps refuse a diagram before it reaches layout", async () => {
          const rel = n => "classDiagram\n" + Array.from({ length: n }, (_, i) => `C${i % 400}-->C${(i * 7 + 3) % 400}`).join("\n");
          const nest = d => { let t = "a-->b"; for (let i = 0; i < d; i++) t = `state s${i} {\n${t}\n}`; return "stateDiagram-v2\n" + t; };
          const t0 = performance.now(), many = await diagram(rel(1001)), deep = await diagram(nest(101)), semis = await diagram("flowchart TD\n" + Array(1001).fill("a-->b").join(";")), ms = performance.now() - t0;
          const er = await diagram("erDiagram\n  CUSTOMER ||--o{ ORDER : places\n  CUSTOMER {\n    string name\n  }\n  ORDER }o--|| CUSTOMER : has");
          // Outside a sequence diagram, a line that starts with loop or box is a node, not a block.
          const nodes = await diagram("flowchart TD\n  loop --> box\n" + Array(150).fill("  loop").join("\n"));
          const st = [many, deep, semis].map(b => b.dataset.status), note = many.querySelector(".mermaid-note").textContent;
          return (st.every(s => s === "large") && /1,000 statements, 100 levels/.test(note) && ms < 1000 && er.dataset.status === "drawn" && nodes.dataset.status === "drawn")
            || JSON.stringify({ st, er: er.dataset.status, nodes: nodes.dataset.status, ms: Math.round(ms), note: note.slice(0, 80) });
        });
        // A layout that times out keeps the old frame's process busy until it ends, and a new frame can land in that process.
        await timed("a layout that times out after the reader leaves its page does not stop or mislabel the next page's diagrams", async () => {
          const saved = mermaidTimeout; mermaidTimeout = 400;
          let pending;
          try { pending = fixture("```mermaid\n" + slowRel + "\n```\n"); await until(() => mermaidWaiting.size > 0, 4000); }
          finally { mermaidTimeout = saved; }
          routeToken++; // the reader opens another page while the slow layout runs
          const next = await diagram("flowchart TD\n  N1 --> N2"), slow = (await pending).querySelector(".mermaid-block");
          const note = next.querySelector(".mermaid-note").textContent;
          return (slow.dataset.status === "large" && /took longer/.test(slow.querySelector(".mermaid-note").textContent) && next.dataset.status === "drawn")
            || JSON.stringify({ slow: slow.dataset.status, next: next.dataset.status, note: note.slice(0, 90) });
        });
        await timed("a frame that cannot start behind a busy layout says so on the next page, and a later visit draws", async () => {
          // Edge left a new frame unable to start only when the reader changed pages during the slow layout, so this does too.
          // 300 nested states take about 6 seconds; the check sends them to the frame directly, past the nesting cap.
          let deep = "a-->b"; for (let i = 0; i < 300; i++) deep = `state s${i} {\n${deep}\nx${i}-->y${i}\n}`;
          const saved = [mermaidTimeout, mermaidReadyTimeout], block = () => q(".md-body .mermaid-block");
          let got, next, note = "", later;
          try {
            mermaidTimeout = 1500; mermaidReadyTimeout = 300;
            // On the queue, as the viewer draws, so the next page's diagram waits for it.
            const slow = mermaidQueue.then(() => renderInFrame("stateDiagram-v2\n" + deep, "light")); mermaidQueue = slow.catch(() => {});
            const run = slow.then(() => "drew", e => e && e.timeout ? "timeout" : String(e && e.message));
            await wait(300);
            const away = FILES.find(f => /\.md$/i.test(f.path) && f.path !== org);
            location.hash = "#/p/" + away.path; // the reader moves to another page while the slow layout runs
            got = await run;
            await visit("#/p/" + org, () => block() && block().dataset.status !== "pending"); // and then to a page with a diagram
            next = block().dataset.status; note = block().querySelector(".mermaid-note").textContent;
          } finally { [mermaidTimeout, mermaidReadyTimeout] = saved; }
          renderRoute(true); // a later visit, with the usual wait for the frame
          await until(() => block() && block().dataset.status !== "pending", 15000);
          later = block().dataset.status;
          if (got === "timeout" && next === "drawn") { skip("busy frame: this browser started the new frame in a free process"); return later === "drawn" || later; }
          return (got === "timeout" && next === "failed" && /still busy with a slow diagram/.test(note) && !/could not be loaded|took too long/.test(note) && later === "drawn")
            || JSON.stringify({ got, next, note: note.slice(0, 90), later });
        });
        await attempt("the inserted SVG keeps no outside url(), even from a style Mermaid passes through", () => {
          const css = '#x{fill:red}.n{background:url(//rp-beacon.invalid/sheet)}@import url(//rp-beacon.invalid/import);.m{fill:url(#ok)}';
          const svg = cleanDiagram(`<svg xmlns="http://www.w3.org/2000/svg" id="x"><style>${css}</style><a href="https://example.com"><rect style="fill:u\\72l(//rp-beacon.invalid/inline);stroke:red" fill="url(//rp-beacon.invalid/attr)" marker-end="url(#ok)"/></a><image href="https://rp-beacon.invalid/image.png"/></svg>`, "x");
          const text = svg.outerHTML;
          return (!/rp-beacon/.test(text) && !svg.querySelector("a") && /url\(["']?#ok/.test(text) && /stroke: red/.test(text) && /fill: red/.test(text)) || text.slice(0, 300);
        });
        await attempt("a site without the library shows each diagram's source, with no error", async () => {
          dropMermaidFrame(); mermaidText = Promise.reject(new Error("HTTP 404")); mermaidText.catch(() => {});
          try {
            const b = await diagram("flowchart TD\n  A --> B");
            return (b.dataset.status === "failed" && /could not be loaded/.test(b.querySelector(".mermaid-note").textContent) && b.querySelector("details").open && b.querySelector("pre code").textContent.includes("A --> B")) || b.dataset.status;
          } finally { mermaidText = null; dropMermaidFrame(); }
        });
        await attempt("the library is a file beside the page, with its license, fetched only once a page has a diagram", async () => {
          // The page holds no copy of the 3.07 MB library. It is fetched from its fixed URL, as on an ordinary site, and its
          // license is served beside it. The runner records each response for it, and what the first page, with no diagram, had asked.
          const url = new URL(MERMAID_SRC, location.href).href;
          const lic = await fetch(new URL("_viewer/vendor/LICENSE-mermaid", location.href)).then(r => r.ok ? r.text() : "", () => "");
          const notice = await fetch(new URL("_viewer/vendor/THIRD_PARTY_NOTICES-mermaid", location.href)).then(r => r.ok ? r.text() : "", () => "");
          const inPage = typeof MERMAID_INLINE !== "undefined" || !!document.querySelector('script[type="text/plain"]');
          let got, boot = window.rpMermaidAtBoot;
          if (typeof window.rpMermaidResponses === "function") got = (await window.rpMermaidResponses()).filter(r => r.url === url).map(r => r.status);
          else got = performance.getEntriesByType("resource").filter(e => e.name === url).map(() => 200);
          const quietAtBoot = !boot || boot.diagrams > 0 || boot.requests === 0;
          return (!inPage && got.includes(200) && quietAtBoot && /Copyright \(c\) 2014 - 2022 Knut Sveidqvist/.test(lic) && /Pele/.test(notice) && /kepano/.test(notice) && typeof window.mermaid === "undefined")
            || JSON.stringify({ inPage, got, boot, license: lic.length, notice: notice.length, mermaid: typeof window.mermaid });
        });
      } else skip("diagrams: this site has no org chart sample");
      boxes.forEach(b => b.remove()); hosts.forEach(h => h.remove());
    }

    // Reveal off leaves the tree alone
    const target =FILES.find(f => f.dir.includes("/") && "#/p/" + f.path !== savedHash);
    if (target) {
      PREFS.reveal = false; state.open.clear(); location.hash = "#/p/" + target.path; await wait(250);
      check("reveal off opens no folders", state.open.size === 0, `${state.open.size} opened`);
      PREFS.reveal = true; location.hash = savedHash || "#/"; await wait(250);
    } else skip("reveal: no nested file");

    // The demo bar, which examples/build_demo.py adds. RP_EMBED marks the demo build; an ordinary build has no bar.
    if (window.RP_EMBED) {
      const PROJECT = "https://github.com/prisant-labs/repo-pages";
      const bar = q("body > .demo-bar"), lay = q(".layout"), root = document.documentElement;
      if (!bar) check("the demo has the demo bar", false);
      else {
        const kids = [...document.body.children].filter(e => e.tagName !== "SCRIPT");
        check("the demo bar sits after the two skip links and before the layout",
          kids[0].id === "skipContent" && kids[1].id === "skipTree" && kids[2] === bar && kids[3] === lay, kids.slice(0, 4).map(e => e.id || e.className).join());
        check("the demo bar is a named region with its three links", bar.getAttribute("role") === "region" && !!bar.getAttribute("aria-label") &&
          [...bar.querySelectorAll("nav a")].map(a => a.getAttribute("href")).join() === `../setup/#preset=docs,${PROJECT},../docs/#/p/docs/README.md`,
          [...bar.querySelectorAll("nav a")].map(a => a.getAttribute("href")).join());
        const fits = () => { const b = bar.getBoundingClientRect(), l = lay.getBoundingClientRect(); return { top: Math.round(l.top - (bar.hidden ? 0 : b.bottom)), bottom: Math.round(l.bottom - innerHeight), scroll: document.scrollingElement.scrollTop, h: root.style.getPropertyValue("--demo-bar-h") }; };
        let f = fits();
        check("the layout fills the window below the demo bar", f.top === 0 && f.bottom === 0 && f.scroll === 0 && f.h === bar.offsetHeight + "px", JSON.stringify(f));
        for (const theme of ["light", "dark"]) {
          PREFS.theme = theme; applyTheme();
          const cs = getComputedStyle(bar), r = contrast(channels(cs.color), channels(cs.backgroundColor));
          check(`demo bar text reads at 4.5:1 in ${theme}`, r >= 4.5, r.toFixed(2));
        }
        PREFS.theme = "system"; applyTheme();
        check("the sidebar's GitHub button opens this project", q("#ghChip").href === PROJECT, q("#ghChip").href);
        check("the demo sandboxes its sample HTML", CONFIG.sandboxHtml === true);
        bar.querySelector(".db-close").click();
        f = fits();
        check("Dismiss hides the demo bar for the session and gives the height back", bar.hidden && sessionStorage.getItem("rp.demoBar") === "1" && f.top === 0 && f.bottom === 0 && f.h === "0px" && document.activeElement.id === "mainBody", JSON.stringify({ ...f, hidden: bar.hidden, focus: document.activeElement.id }));
        sessionStorage.removeItem("rp.demoBar"); bar.hidden = false; root.style.setProperty("--demo-bar-h", bar.offsetHeight + "px");
      }
    } else skip("demo bar: not the demo build");
  } catch (e) {
    res.fail.push("check stopped early: " + e.message);
  } finally {
    COMMITS = savedCommits;
    Object.assign(PREFS, savedPrefs);
    state.view = savedView; state.open = savedOpen;
    Object.keys(localStorage).filter(k => k.startsWith("rp.")).forEach(k => localStorage.removeItem(k));
    Object.entries(saved).forEach(([k, v]) => localStorage.setItem(k, v));
    if (typeof closedGroups !== "undefined") { closedGroups.clear(); loadClosedGroups().forEach(id => closedGroups.add(id)); }
    if (typeof closeSettings === "function") closeSettings();
    applyMdReaderPrefs(); applyTheme(); applyPrefs();
    if (location.hash !== savedHash) location.hash = savedHash;
  }
  return JSON.stringify(res);
};
window.rpChecksResult = window.rpChecks();
window.rpChecksResult;
