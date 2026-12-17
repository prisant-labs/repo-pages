/* The guided tour, added to the demo by examples/build_demo.py. An ordinary build has none of this.

   The build replaces the placeholder below with the stops from examples/tour.json, so the page never reads them back
   from an element. This script runs before the viewer's own script, when the page holds only the viewer's markup. It
   captures the few containers it needs once, and it finds every control it outlines by a path of direct children from
   one of them. Rendered Markdown lives deeper in the page and can carry any class or id, so it can never match a path
   that starts at a container and descends one child at a time. */
(() => {
  "use strict";
  const TOUR = __TOUR__;

  // The containers, captured once and checked for what they are.
  const bar = document.body.querySelector(":scope > .demo-bar");
  const launcher = bar && bar.querySelector(":scope > .db-tour");
  const dismiss = bar && bar.querySelector(":scope > .db-close");
  const navPanel = document.getElementById("navPanel");
  const row2 = document.getElementById("headerRow2");
  const main = document.getElementById("mainBody");
  const updatedTab = navPanel && navPanel.querySelector(':scope > .nav-tabs > .nav-tab[data-view="updated"]');
  if (!(launcher && dismiss && navPanel && navPanel.tagName === "NAV" && row2 && row2.classList.contains("header-row-2")
    && main && main.tagName === "MAIN" && updatedTab && updatedTab.tagName === "BUTTON")) return;

  // The stops, then the optional extra-credit stop, then the last card. Only the extra-credit stop is uncounted.
  const extra = TOUR.extra || null, last = TOUR.final;
  const seq = TOUR.stops.concat(extra ? [extra] : [], [last]);
  const total = TOUR.stops.length + 1;
  const isExtra = i => !!extra && seq[i] === extra;
  const isLast = i => i === seq.length - 1;
  const numberOf = i => (isExtra(i) ? 0 : isLast(i) ? total : i + 1);
  const routeOf = s => s.route || (s.path ? "#/p/" + s.path.split("/").map(encodeURIComponent).join("/") : "");
  const onRoute = s => { const r = routeOf(s), h = location.hash; return !!r && (h === r || h.startsWith(r + "#")); };

  // What each stop outlines: paths of direct children from a captured container. The first match that is on screen wins.
  const SPOTS = {
    outline: [[main, ":scope > .doc-page > .doc-wrap > nav.toc"], [row2, ":scope > .row2-right > .toc-toggle"]],
    search: [[main, ":scope > .search-page > .search-box"]],
    refs: [[row2, ":scope > .row2-right > #refsSlot > button"]],
    switch: [[main, ":scope > .csv-wrap > .csv-bar > .seg"]],
    map: [[main, ":scope > .map-page > .map-tools > .map-opt:first-child"]],
    updated: [[navPanel, ':scope > .nav-tabs > .nav-tab[data-view="updated"]']],
  };
  const INSET = new Set(["updated"]); // at the panel's edge, an outline outside the tab would be clipped

  let cur = 0, started = false, counts = null, hashWired = false, holdFocus = null;

  /* ---------- The card, built once ---------- */
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const btn = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", onclick); return b; };

  const card = el("div", "tour");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", TOUR.title + " tour");
  card.tabIndex = -1;
  card.hidden = true;

  const live = el("div"); // announced politely when the stop changes
  live.setAttribute("aria-live", "polite");
  const kick = el("p", "tour-kick"), kickPill = el("span", "tour-pill", "Extra credit"), kickNum = el("b"), kickFeature = el("span");
  const hideBtn = btn("tour-hide", "Hide", () => close(true));
  hideBtn.setAttribute("aria-label", "Hide the tour. Your place is kept.");
  kick.append(kickPill, kickNum, kickFeature, hideBtn);
  const heading = el("h2"), text = el("p");
  const finale = el("div");
  const recap = el("ul"), publishes = el("p"), fine = el("p", "tour-fine");
  const cells = {}, table = el("table"), tbody = el("tbody");
  [["files", "Every tracked file"], ["commits", "Commit subjects"], ["authors", "Author names"], ["emails", "Author emails"]].forEach(([k, label]) => {
    const tr = el("tr"), th = el("th", "", label), td = el("td");
    th.scope = "row"; cells[k] = td; tr.append(th, td); tbody.append(tr);
  });
  table.append(tbody);
  const intro = el("p", "", "You have seen what a site like this gives its readers:");
  last.recap.forEach(t => recap.append(el("li", "", t)));
  publishes.textContent = last.publishes || "";
  fine.textContent = last.fine || "";
  finale.append(intro, recap, publishes, table, fine);
  live.append(kick, heading, text, finale);

  const backBtn = btn("", "Back", () => move(cur - 1));
  const nextBtn = btn("tour-primary", "Next", () => move(cur + 1));
  const skipBtn = btn("", "Skip extra credit", () => move(cur + 2));
  const navRow = el("div", "tour-row"); navRow.append(backBtn, nextBtn, skipBtn);

  const againBtn = btn("", "Go there again", () => { go(seq[cur], againBtn); refreshSpot(); });
  const actionBtn = btn("", "", () => { if (seq[cur].action && seq[cur].action.id === "showUpdated") showUpdated(); });
  const setupLink = el("a", "tour-btn", "Open the setup page");
  setupLink.href = TOUR.setupHref;
  const stayBtn = btn("", "Stay in the demo", () => close(true));
  const actRow = el("div", "tour-row"); actRow.append(setupLink, actionBtn, againBtn, stayBtn);
  card.append(live, navRow, actRow);
  document.body.append(card);

  /* ---------- The outline on a real control ---------- */
  let spotEl = null;
  const clearSpot = () => { if (spotEl) spotEl.classList.remove("tour-spot", "tour-spot-inset"); spotEl = null; };
  function wanted() {
    if (card.hidden) return null;
    const stop = seq[cur], spec = stop.spot && SPOTS[stop.spot];
    if (!spec || !onRoute(stop)) return null;
    for (const [root, path] of spec) {
      const e = root.querySelector(path);
      if (e && e.getClientRects().length && !e.closest("[inert]")) return e;
    }
    return null;
  }
  function refreshSpot() {
    const e = wanted();
    if (e !== spotEl) clearSpot();
    if (!e) return;
    spotEl = e;
    e.classList.add("tour-spot");
    e.classList.toggle("tour-spot-inset", INSET.has(seq[cur].spot));
  }
  // The controls arrive as the page draws, so the outline waits for them without a timer. It watches only the containers
  // the paths start from, and only while the card is open.
  const watcher = new MutationObserver(refreshSpot);
  function watch(on) {
    watcher.disconnect();
    if (!on) return;
    watcher.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    watcher.observe(row2, { childList: true, subtree: true });
    watcher.observe(navPanel, { attributes: true, attributeFilter: ["class", "inert"] });
  }

  /* ---------- Moving between stops ---------- */
  function label() {
    const n = numberOf(cur), where = n ? `stop ${n} of ${total}` : "extra credit";
    if (!started) return "Take the tour";
    return card.hidden ? `Resume the tour (${where})` : `Tour: ${where}`;
  }
  function paintCounts() {
    const c = counts, word = (v, noun) => (c ? v + noun : c === false ? "not available" : "...");
    cells.files.textContent = word(c && c.files, " files");
    cells.commits.textContent = word(c && c.commits, "");
    cells.authors.textContent = word(c && c.authors, "");
    cells.emails.textContent = "None";
  }
  // The counts come from the demo's own data file, the one the viewer reads, so they cannot drift from the sample.
  function loadCounts() {
    if (counts !== null) return;
    counts = undefined; // asked, not answered
    fetch("site-data.json").then(r => r.json()).then(d => {
      if (!d || !Array.isArray(d.files) || !Array.isArray(d.commits)) throw new Error("no data");
      counts = { files: d.files.length, commits: d.commits.length, authors: new Set(d.commits.map(c => c[2])).size };
    }).catch(() => { counts = false; }).then(paintCounts);
  }
  function paint() {
    const stop = seq[cur], finalCard = isLast(cur), bonus = isExtra(cur);
    kickPill.hidden = !bonus;
    kickNum.textContent = bonus ? "Optional" : `Stop ${numberOf(cur)} of ${total}`;
    kickFeature.textContent = finalCard ? last.feature || "" : stop.feature;
    heading.textContent = stop.title;
    text.hidden = finalCard;
    text.textContent = finalCard ? "" : stop.text;
    finale.hidden = !finalCard;
    if (finalCard) { paintCounts(); loadCounts(); }
    backBtn.disabled = cur === 0;
    nextBtn.hidden = finalCard;
    skipBtn.hidden = !(extra && seq[cur + 1] === extra);
    againBtn.hidden = finalCard;
    actionBtn.hidden = !stop.action;
    actionBtn.textContent = stop.action ? stop.action.label : "";
    setupLink.hidden = !(bonus || finalCard);
    setupLink.textContent = bonus ? stop.link || "Open the setup page" : "Open the setup page";
    setupLink.classList.toggle("tour-primary", finalCard);
    stayBtn.hidden = !finalCard;
    launcher.textContent = label();
    card.scrollTop = 0;
  }
  // Takes the page to the stop's route. A page that moves focus when it draws, such as the search page, would pull focus
  // out of the card, so the card remembers what had it and takes it back when the route has changed (see onHash).
  function go(stop, keep) {
    const r = routeOf(stop);
    if (r && location.hash !== r) { holdFocus = keep || card; location.hash = r; }
  }
  function move(to) {
    if (to < 0 || to >= seq.length) return;
    const had = card.contains(document.activeElement) ? document.activeElement : null;
    cur = to;
    paint();
    // A button that was just hidden or disabled cannot keep focus. Next is the natural place, and the last card has none.
    if (had && (had.hidden || had.disabled || !had.getClientRects().length)) (nextBtn.hidden ? card : nextBtn).focus();
    go(seq[cur], card.contains(document.activeElement) ? document.activeElement : card);
    refreshSpot();
  }
  function onHash() {
    refreshSpot();
    const keep = holdFocus;
    holdFocus = null;
    if (keep && !card.hidden && !card.contains(document.activeElement) && keep.isConnected && !keep.disabled && keep.getClientRects().length) keep.focus({ preventScroll: true });
  }
  function open() {
    // Registered now and not at boot, so it runs after the viewer's own hashchange handler, which is what moves focus.
    if (!hashWired) { hashWired = true; window.addEventListener("hashchange", onHash); }
    started = true;
    card.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    paint();
    watch(true);
    card.focus();
    go(seq[cur], card);
    refreshSpot();
  }
  function close(refocus) {
    card.hidden = true;
    watch(false);
    clearSpot();
    holdFocus = null;
    launcher.setAttribute("aria-expanded", "false");
    launcher.textContent = label();
    if (refocus) { if (launcher.getClientRects().length) launcher.focus(); else main.focus({ preventScroll: true }); }
  }
  // The one thing the tour does for the reader: show the Updated tab, opening the file panel if it is shut.
  function showUpdated() {
    if (navPanel.inert) { const reopen = row2.querySelector(":scope > .nav-reopen"); if (reopen) reopen.click(); }
    updatedTab.click();
    refreshSpot();
  }

  launcher.addEventListener("click", () => (card.hidden ? open() : close(true)));
  dismiss.addEventListener("click", () => { if (!card.hidden) close(false); });
  // Escape hides the card and gives focus back to the button. Other plain keys stay in the card, so the viewer's
  // single-key shortcuts do not fire while a button of the card has focus.
  card.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key !== "Tab" && !e.altKey && !e.ctrlKey && !e.metaKey) e.stopPropagation();
  });
})();
