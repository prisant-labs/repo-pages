---
id: P-01
title: Trust layer on the landing page and the setup page
type: spec
status: draft
created: 2026-12-19
updated: 2026-12-19
linked-effort: "the maintainer's public-experience decision walk of 2026-12-09, decision PD10 (trust layer placement), answer B"
linked-plan: null
ac-count: 10
source-count: 10
requires-human-review: true
priority: P2
---

# Spec: Trust layer on the landing page and the setup page

## Task Summary

**Status:** draft
**Last updated:** 2026-12-19 by plab-spec, after the maintainer's decision walk
**Linked plan:** not yet planned
**Open questions:** 0
**Revisions:** 3

### Acceptance Criteria Fulfillment

- [ ] **AC-1** - The landing page and the setup page each show a request counter in the footer
- [ ] **AC-2** - The counter counts only requests to other hosts, and it updates while the page is open
- [ ] **AC-3** - The counter opens a list of every request the page made
- [ ] **AC-4** - The list says what it cannot see, and how to check in the browser's own tools
- [ ] **AC-5** - A browser check proves the counter can count a request to another host
- [ ] **AC-6** - The landing page has a "What a reader can see" view with counts read at run time
- [ ] **AC-7** - The setup page has a "What a reader can see" view that follows the choices on the page
- [ ] **AC-8** - Both views and the list follow the dialog pattern and meet contrast in both themes
- [ ] **AC-9** - Neither page makes a request to another host because of the trust layer
- [ ] **AC-10** - No adopter's site and no demo page carries any part of the trust layer

### Currently In Progress

None.

---

## Purpose

Repo Pages says that its pages load nothing from other hosts and that adopters should know what their readers can see. Today a visitor can only read those claims, in `SECURITY.md` and the README [S2, S4]. The trust layer lets a visitor check them on the page in two clicks. A request counter reports the requests to other hosts, as the browser reports them. A "What a reader can see" view lists what a published site exposes [S1, S5]. On 2026-12-09 the maintainer placed both on the landing page and the setup page, and not in the demo [S1].

## Scope

### In Scope

- A request counter in the footer of the landing page and of the setup page, with a list of every request behind it.
- A plain statement, inside that list, of what the counter cannot see, and how to check with the browser's Network tab.
- A "What a reader can see" view on the landing page, with counts taken from a real build of this repository's docs site.
- A "What a reader can see" view on the setup page, which describes what the configuration being written would publish.
- Browser checks for each piece, including one that proves the counter counts.

### Non-Goals

- The demo. The demo carries its files inside its page, so its counter would read 0 by construction, and the maintainer chose to keep demo chrome out [S1, S5].
- Adopters' sites. Nothing goes into `viewer/index.html`, because that would put new chrome and a new code path in every adopter's site [S6].
- Decoy sample files under `examples/initech/` to fill a "left out" list. They change the sample's counts and the setup page's sample list [S7].
- Any claim about what a repository's own Markdown does on an adopter's site. Remote Markdown images load from their own hosts, as `SECURITY.md` says [S2].
- A replacement for the browser's Network tab. The counter is a convenience, and it says so [S6].

## Users / Actors

| Actor | Role | Interaction |
|-------|------|-------------|
| A skeptical visitor | Evaluates Repo Pages before adopting it | Opens the counter and the reader view on the landing page |
| An adopter | Configures a site on the setup page | Reads what their choices would publish before copying the files |
| A maintainer or agent | Keeps the pages honest | Runs the landing and setup checks, which hold the counter and views to these criteria |

## Requirements

### The request counter

1. The landing page and the setup page each show a counter in their footer, worded "Requests to other hosts: N, as this browser reports" [S1, S5, S6, S10].
2. N counts the entries in the browser's resource timing list whose origin differs from the page's own origin. It updates as new entries arrive while the page is open [S5, S6].
3. The counter opens a list of every request the page made. Each row shows the address, the host, the kind of resource and the size when the browser reports it. The page itself is listed from its navigation entry [S5].
4. The list states plainly what it cannot see: requests from inside frames, connections such as a WebSocket, sizes from other hosts, entries past the browser's buffer, and what an adopter's Markdown does on their own site. It says that the number is what this browser reports. It points to the browser's Network tab as the real check [S5, S6].

### The reader view

5. The landing page has a "What a reader can see" view. Its counts come from a real published build of this repository's docs site, read when the view opens, and never typed in by hand: files published, distinct author names, commit subjects, search index headings and passages, and files with a Referenced by list. Each count can expand to real values, and each data file is linked so the visitor can read it raw [S5, S8, S10].
6. When that data cannot load, the view says so and shows no number [model-inference].
7. The setup page has a "What a reader can see" view. It lists the kinds of data that the configuration being written would publish, and it changes as the choices on the page change. Those kinds are every committed file that no rule excludes, paths and sizes, the author name and subject of each file's last commit, the search index unless search is off, and Referenced by excerpts [S2, S9, S10].

### Rules every piece follows

8. Each list and view is a dialog: it takes focus when it opens, keeps Tab inside, and returns focus to its button on Escape or Close [S3, S5].
9. Text meets 4.5 to 1 contrast and focus rings 3 to 1, in both themes [S3].
10. Neither page requests another host. The landing check and the setup check already fail on such a request, and they stay that way [S7].
11. No part of the trust layer reaches `viewer/index.html`, the demo or an adopter's build [S1, S6].

## Acceptance Criteria

AC-1: The landing page and the setup page each show "Requests to other hosts: N, as this browser reports" in their footer, as a button. [S1, S5, S10]

AC-2: The counter counts only resource entries whose origin differs from the page's origin, and it updates while the page is open. [S5, S6]
  Given: the landing page is open and has loaded only its own files
  When: a script on the page loads an image from another host
  Then: the counter's number goes up by one without a reload

AC-3: Pressing the counter opens a list with one row per request, including the page itself, and each row shows the address, the host, the kind and the size when the browser reports it. Other-host rows are marked in words, not by color alone. [S5, S3]

AC-4: The list includes a statement of what it cannot see, naming frames, connections such as a WebSocket, other hosts' sizes, the buffer limit and an adopter's own Markdown. It also gives how to check the same thing in the browser's Network tab. [S5, S6]

AC-5: A browser check on each page proves that the counter counts. The check loads one resource from a reserved host such as `rp-beacon.invalid` and requires the number to rise. That load is the check's own act, so it is exempt from the "no other host" rule for that test only. The check fails if the counter is removed or always reads 0. [S3, S7, model-inference]

AC-6: The landing page's "What a reader can see" view shows the five counts in Requirement 5, computed when the view opens from the published docs site's own data files, and links each data file. With the data unavailable, the view shows a message and no number. [S5, S8, S10, model-inference]
  Given: the landing page is served beside a docs build at `docs/`
  When: the visitor opens the view
  Then: the file count equals the number of entries in `docs/site-data.json`
  And: with `docs/site-data.json` missing, the view says the data could not load

AC-7: The setup page's "What a reader can see" view lists the kinds of data in Requirement 7, and it drops the search index line when search is switched off on the page. [S2, S9, S10]

AC-8: The counter's list and both views open as dialogs that take focus, keep Tab inside and return focus to their button on Escape and Close. Their text and focus rings meet 4.5 to 1 and 3 to 1 in both themes. [S3]

AC-9: With the trust layer in place, the landing check and the setup check still pass and still fail on any request to another host, apart from AC-5's own deliberate load. [S7]

AC-10: A built demo and an ordinary site build contain no trust-layer element or script, and `viewer/index.html` is unchanged by this work. [S1, S6]

## Behavior / Examples

### Example 1: a skeptic on the landing page (AC-1 to AC-4)

The visitor opens `/repo-pages/` and sees "Requests to other hosts: 0" in the footer. They press it. A dialog lists the page itself and its screenshots, each marked as being on the same host. Under the list, a short paragraph says what the list cannot see and how to open the Network tab to compare. Escape closes the dialog and puts focus back on the counter.

### Example 2: an adopter on the setup page (AC-7)

The adopter picks the "Public docs site" preset and switches search off. The "What a reader can see" view lists every committed file outside the excluded folders, paths and sizes, the author name and subject of each file's last commit, and Referenced by excerpts. It no longer lists the search index. Switching search back on restores that line.

## Non-Functional Requirements

| Category | Requirement | Source |
|----------|-------------|--------|
| Security | The trust layer adds no request to another host and loads no code from the network | [S2, S7] |
| Security | The landing view treats the docs site's data as text. It never renders that data as HTML | [S3] |
| Accessibility | Dialog pattern, words as well as color for other-host rows, 4.5 to 1 text and 3 to 1 focus contrast in both themes | [S3] |
| Honesty | The counter's wording says it reports what this browser reports, and it never claims more | [S5, S6] |

## Revisions

| Date | Author | Type | Description |
|------|--------|------|-------------|
| 2026-12-19 | plab-spec | added | Initial draft created |
| 2026-12-19 | plab-resolve-open-items | clarified | Requirement 1 and AC-1 now give the footer wording "Requests to other hosts: N, as this browser reports", per D3 |
| 2026-12-19 | plab-resolve-open-items | clarified | Requirements 5 and 7 and AC-6 and AC-7 cite the maintainer's choices in D1 and D2 in place of model inference. No behavior changed |
| 2026-12-19 | plab-resolve-open-items | clarified | The spec's identifier changed from T-01 to P-01, the first of a public-page series, per D4 |

## Sources & Evidence

- **[S1]** The maintainer's public-experience decision walk of 2026-12-09, a private record. Decision PD10 (trust layer placement), answer B: the request counter and the reader view go on the landing page and the setup page, not the demo. The walk's build order puts the trust layer after the demo tour - class A
- **[S2]** Security notes - `SECURITY.md`: what a published site exposes, and that Markdown images with an `https://` address load from their host - class A
- **[S3]** Repository rules - `AGENTS.md`: follow the keyboard and screen-reader patterns, meet contrast in both themes, prove each new check, and trust nothing the page itself holds - class A
- **[S4]** The README - `README.md`: the claims about network loads and what goes public - class A
- **[S5]** The trust-layer sketch of 2026-12-05, a private prototype. It built the counter from `performance.getEntriesByType("resource")` with a live observer, listed what the list cannot see, and built a reader drawer whose counts came from the demo's data at run time. It found that the demo's counter reads 0 by construction - class B
- **[S6]** The skeptic and evaluator proposals of 2026-12-04, private ideation notes. SK-03 (network witness) and EV-06 (network meter) proposed the counter, the "as the browser reports" wording and the Network tab as the real check. SK-03 said the counter must stay out of `viewer/index.html` - class B
- **[S7]** The page checks - `tests/run_landing_checks.mjs` and `tests/run_setup_checks.mjs`, each of which fails on any request to another host. A facts check of 2026-12-04 found that a new sample file also fails the setup check - class A
- **[S8]** The data contract - `docs/architecture.md`: `site-data.json`, `outputs.refs` and `outputs.search`, which the docs site build writes at `/repo-pages/docs/` - class A
- **[S9]** The setup page - `setup/index.html`: its presets, the search switch and its exclude choices - class A
- **[S10]** The maintainer's decision walk of 2026-12-19 on this spec's D1 to D4, recorded under Open Questions / Decisions - class A

### Unverified Claims

These are judgment calls in this draft, not the maintainer's words. The maintainer's walk of 2026-12-19 settled the two others that were listed here, in D1 and D2.

- "When that data cannot load, the view says so and shows no number" - Requirement 6 and AC-6
- "The check loads one resource from a reserved host" as the proof of AC-5

## Open Questions / Decisions

| ID | Title | Resolution | Status | Updated |
|----|-------|------------|--------|---------|
| D1 | Where the landing page's reader view gets its data | Option A | Decided | 2026-12-19 |
| D2 | What the setup page's reader view shows | Option A | Decided | 2026-12-19 |
| D3 | How the counter avoids overclaiming | Option A | Decided | 2026-12-19 |
| D4 | This spec's identifier | Option B | Decided | 2026-12-19 |

### D1: Where the landing page's reader view gets its data (Decided)

**Summary.** Should the landing page's view read the docs site's data at run time, take counts baked in when the landing page is built, or describe the data in prose?

**Context.** PD10 B moved the reader view off the demo, whose data sat in its own page. The landing page has no repository of its own. The docs site at `/repo-pages/docs/` is an ordinary build of this repository on the same host, so its data files are real and reachable.

**Desired outcome.** Counts that a visitor can trace to a real file, with no number typed by hand.

**Options / approaches.**

* **Option A:** Fetch `docs/site-data.json` and the docs site's side files when the view opens. It is live and checkable, but the landing page then depends on the docs build being deployed beside it.
* **Option B:** `landing/build_landing.py` reads the docs build and writes the counts into the page. It makes no fetch, but the numbers are only as fresh as the last landing build, and the links to raw files still need the docs build.
* **Option C:** A prose paragraph only, with links to the docs site's data files. It is cheapest, but it shows no count.

**Recommendation.** Option A. Both pages already publish together in one workflow, and a fetch from the same host keeps the counter at 0.

---

> **Maintainer decision:** Decided 2026-12-19 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** "D1 a". Fetching the docs site's own data files keeps the counts live and checkable, and a same-host fetch keeps the counter at 0.
> * **Follow-up:** Requirement 5 and AC-6 already describe option A. Cite this decision in place of [model-inference] there, in this spec.
> * **Decided by / date:** jprisant / 2026-12-19

### D2: What the setup page's reader view shows (Decided)

**Summary.** Should the setup page's view describe what the adopter's own configuration would publish, repeat the landing page's counts, or be left out?

**Context.** The setup page knows the adopter's choices, but it cannot see their repository. It can only describe kinds of data, not count them.

**Desired outcome.** An adopter learns, before copying the files, what their readers will see.

**Options / approaches.**

* **Option A:** A list of the kinds of data the configuration would publish, which follows the page's choices (Requirement 7).
* **Option B:** The landing page's counts from the docs site, as an example.
* **Option C:** The counter only, with no reader view on the setup page.

**Recommendation.** Option A. It is the only option that speaks about the adopter's own site, and the setup page already holds every choice it needs.

---

> **Maintainer decision:** Decided 2026-12-19 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** "d2 a". Only a list of what the adopter's own configuration would publish speaks about their site.
> * **Follow-up:** Requirement 7 and AC-7 already describe option A. Cite this decision in place of [model-inference] there, in this spec.
> * **Decided by / date:** jprisant / 2026-12-19

### D3: How the counter avoids overclaiming (Decided)

**Summary.** Is a counter that reads 0 persuasive on its own, or should the "cannot see" statement be visible without opening the list?

**Context.** The sketch raised this question [S5]. Both pages are held to 0 by their checks, so the number will rarely change. The limits are real: the browser's list does not see frames or WebSockets.

**Desired outcome.** A visitor trusts the number for what it is and no more.

**Options / approaches.**

* **Option A:** The footer shows "Requests to other hosts: 0, as this browser reports", and the limits sit inside the list.
* **Option B:** The footer shows the number and one line of limits beside it.
* **Option C:** The list opens with the limits first, above the rows.

**Recommendation.** Option A. The wording carries the main caveat in the footer, and the list keeps the page uncluttered.

---

> **Maintainer decision:** Decided 2026-12-19 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** "d3 a". The footer wording carries the main caveat, and the full limits stay inside the list.
> * **Follow-up:** Reword Requirement 1 and AC-1 to "Requests to other hosts: N, as this browser reports", with a Revisions row, in this spec.
> * **Decided by / date:** jprisant / 2026-12-19

### D4: This spec's identifier (Decided)

**Summary.** Is `T-01` the right identifier for this effort?

**Context.** The existing specs use `S-01` to `S-03` for the settings work. No identifier series exists yet for the public pages, so this draft uses `T-01`, for trust.

**Desired outcome.** An identifier that the backlog and later specs can share.

**Options / approaches.**

* **Option A:** Keep `T-01`.
* **Option B:** Start a `P-` series for public-page work and call this `P-01`.

**Recommendation.** Option B if more public-page specs are coming, such as tours for any site. Otherwise Option A.

---

> **Maintainer decision:** Decided 2026-12-19 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option B
> * **Reasoning:** "d4 b". A P- series keeps the public-page specs together, and more are coming.
> * **Follow-up:** Rename this spec to P-01 (trust layer): its folder, its frontmatter id and its title references, on branch docs/trust-layer-spec.
> * **Decided by / date:** jprisant / 2026-12-19
