---
description: How the repo-pages viewer, generator, demo build and browser checks fit together, the data contract between them, and the decisions behind the layout.
tags: [architecture, viewer, generator, demo, tests, repo-pages]
---

# Architecture

repo-pages has no server and no frontend build step. A generator turns a git repository into static files, and one HTML file reads those files in the browser.

```mermaid
flowchart LR
    Repo[("Git repository")] --> Gen["generator/build_site.py"]
    Gen --> Site["_site/: files, site-data.json, viewer"]
    Site --> Viewer["viewer/index.html in the browser"]
    Sample[("examples/initech + commit script")] --> Demo["examples/build_demo.py"]
    Gen --> Demo
    Viewer --> Demo
    Demo --> Page["One page, with Mermaid beside it"]
    Page --> Checks["tests/run_browser_checks.mjs"]
    Page --> Keys["tests/run_keyboard_checks.mjs"]
    Checks --> Live["Published demo, from main only"]
    Keys --> Live
    Setup["setup/index.html"] --> SetupCheck["tests/run_setup_checks.mjs"]
    SetupCheck --> Live
```

## Parts

| Part | Path | What it does |
|---|---|---|
| Viewer | `viewer/index.html` | The whole interface, in one file with inline CSS and JavaScript |
| Vendored libraries | `viewer/vendor/` | `marked` and DOMPurify, loaded on the first Markdown render, and Mermaid's tiny build, loaded on the first page with a diagram |
| Generator | `generator/build_site.py` | Copies published files, adds the viewer, and writes `site-data.json`, `_viewer/refs.json` and the search shards under `_viewer/search/` |
| Generator tests | `generator/test_build_site.py` | Standard library `unittest` tests that build temporary repositories |
| Sample | `examples/initech/`, `examples/initech-history.json` | 88 parody files, and a script of 41 commits that gives them a history |
| Demo build | `examples/build_demo.py` | Replays the history, runs the generator and folds the site into one page, with the Mermaid library and its license published beside it in `_viewer/vendor/` |
| Browser checks | `tests/browser_checks.js` | Settings behavior, Referenced by, search-index and map checks that run inside the page. The runner prints the current count |
| Check runner | `tests/run_browser_checks.mjs` | Opens a build or a URL in a browser and fails on any failed check |
| Engine choice | `tests/browser_engine.mjs` | Every runner launches its browser through it. `RP_BROWSER_ENGINE` picks Chromium, Firefox or WebKit, and `RP_BROWSER_CHANNEL` picks an installed Chromium browser. In Firefox and WebKit, one keyboard check that reads Chromium's accessibility tree skips by name. In WebKit, Tab skips links by default, as in Safari, so the keyboard checks stop at the first popover |
| Keyboard checks | `tests/run_keyboard_checks.mjs` | Presses real keys on the demo: skip links, the hidden panel and drawer, the file tree's Tab stop and arrow keys, the sidebar tabs, list links, CSV sorting, outline focus, the palette, Left and Right scoping, the `t` key, single-key shortcuts, popover and menu focus, Next, the settings close paths and visible focus rings. The in-page checks cannot Tab, so these run apart |
| Render check | `tests/run_render_check.mjs` | Opens a list of routes on an ordinary build and fails unless each makes the requests it needs and gets a 200: the libraries by URL, `_viewer/refs.json`, every search shard, and a second build with `"search": false` |
| Setup page | `setup/index.html` | A form that writes an adopter's workflow and config files. It is published beside the demo and is not part of any adopter's site |
| Setup check | `tests/run_setup_checks.mjs`, `tests/setup_compare.py` | Runs the setup page in a browser and compares its results with the generator, the preflight, the template and the sample |
| Workflow | `.github/workflows/demo.yml` | Runs the tests, build and checks, then publishes the demo and the setup page from `main` |
| Vendor watch | `tests/vendor-watch/package.json` | Lists the vendored versions so Dependabot reports updates. Nothing installs it |
| Action | `action.yml` | Checks, builds and deploys a repository, using this repository's viewer and generator |
| Preflight | `generator/preflight.py` | Refuses a private repository whose site is public, and turns setup mistakes into errors that name the fix |
| Adopter workflow | `templates/repo-pages.yml` | The one file an adopter adds. It carries the permissions and environment |

## The action

An adopter adds `templates/repo-pages.yml` and copies nothing. The workflow runs `prisant-labs/repo-pages@v1`, a composite action, and GitHub downloads this repository for the run. The action finds the viewer and generator through `$GITHUB_ACTION_PATH`, so they always come from the same commit.

| Step | What it does |
|---|---|
| Preflight | Stops on a private repository whose site is public, and on missing Pages settings or `id-token: write`. It runs first, so nothing is checked out or built on a refusal |
| Checkout | Fetches full history, because authors and dates come from git. It keeps no credentials on disk, because the build does not need them |
| Build | Runs `build_site.py --viewer` into a temporary folder, and writes the published file list and the broken link report to the run's summary page |
| Upload and deploy | Publish the folder to GitHub Pages. The `deploy: false` input skips these steps and the preflight |

Some choices here are worth keeping:

- **The inner actions are pinned to commit SHAs,** because every adopter inherits them. A moved tag upstream cannot change what runs.
- **The upload sets `include-hidden-files: true`.** The upload action otherwise drops dotfiles, which would silently undo `includeHidden`. The generator stays the only place that decides what gets published.
- **A composite action cannot set permissions or an environment,** so the adopter's workflow carries them. The deploy needs `pages: write` and `id-token: write`. It succeeds without `environment`, but the template keeps it, because `deploy-pages` recommends it and it puts the URL on the run page.
- **The preflight decides on the site's visibility, not the repository's.** It reads `public` from the Pages settings. A repository that is private or has internal visibility publishes when `public` is exactly `false`. Otherwise it needs `allow-private-repository`. With `require-private-site`, only `false` publishes, whatever the repository's visibility. A missing or non-boolean `public` counts as public, so a change in GitHub's response can only refuse, never expose a site. If the Pages settings cannot be read, their own error stops the run, and the next run checks visibility.
- **The preflight cannot detect a missing `pages: write` on a public repository,** because reading the settings still succeeds. `deploy-pages` fails with a message that names the permission.

`demo.yml` runs the action with `deploy: false` on every pull request, and checks what it built.

## Two layouts

This repository keeps the viewer in `viewer/` and the generator in `generator/`, because they are the product here.

Without `--viewer`, the generator reads the viewer from `.github/site/` in the repository it publishes. `build_demo.py` sets up that layout in a temporary repository. `.github/**` is never published, so neither the viewer's source nor the config appears as a site file.

The generator reads its config from `.github/repo-pages.json`, and falls back to `.github/site/config.json`. It checks the config before it selects any file or touches the output folder. The config must be a JSON object. `title` and `description` must be strings, `exclude` must be a list of strings, and `includeHidden`, `sandboxHtml` and `search` must be `true` or `false`. `search` defaults to `true`. With `false`, the build writes no `_viewer/search/` folder and lists no `outputs.search`, and the run summary and log say that the index is off, in one line. Nothing else in the build changes. A wrong type stops the build with the file name and the key. The generator never coerces a value, because under Python truthiness the string `"false"` would turn `includeHidden` on. Unknown keys are ignored.

## What the generator publishes

The generator publishes tracked regular files, minus `.github/**`, hidden files and `exclude` patterns. It reads each file's mode from `git ls-files -s` and skips symlinks and submodules. Copying a symlink would publish its target, which can be outside the repository or a file that `exclude` hides.

The viewer's `vendor/` folder goes to `_viewer/vendor/`, except the Mermaid file and `LICENSE-mermaid`. The generator copies those two only when a published Markdown file has a line that may open a Mermaid fence: three or more backticks or tildes, then `mermaid`, after any indent, list marker or block quote marker. The test is looser than the Markdown scan and does not use its fence state. A false yes costs only the library's 2.85 MB, while a missed copy shows each diagram as its source. The run summary says "Mermaid library copied: N published Markdown files hold diagrams." or "Mermaid library not copied: no diagrams." `site-data.json` does not change.

## The data contract

The generator writes `site-data.json` next to the viewer. It holds the site config, the commit list and one entry per file. Each file entry holds the size, the last change, the first add and the Markdown front matter. A rename map comes from the `R` lines in `git log`. The viewer reads nothing else at boot, so another data source could replace git without viewer changes.

Generated side files are listed under an `outputs` key, so the viewer fetches only what this build wrote. The key is optional and additive, so `DATA_VERSION` stays 1. An entry is one path or a list of paths, and the viewer fetches only a `.json` path under `_viewer/`, in any subfolder, with no segment that starts with a dot. Today there are two entries. `outputs.refs` is `_viewer/refs.json`, written when at least one published document links to another published file. `outputs.search` is a list of search shards, described below. The refs file looks like this:

```json
{"version": 1,
 "refs": {"forms/tps-cover-sheet.pdf": [["handbook/policies/tps-reports.md", [{"h": "The cover sheet", "x": "Every TPS report gets the new cover sheet ...", "a": "", "k": "l", "n": 1}]]]},
 "more": {}}
```

Each key of `refs` is a published file. Each entry names a published Markdown file that links to it, with up to three mentions. A mention holds the nearest heading above the link (`h`), about 160 characters of plain text around it (`x`), the `#fragment` the link used (`a`), and `l` for a link or `i` for an image (`k`). A mention under a heading also holds `n`, which says which of the file's same-text headings it is, counted from 0. Two headings are the same text when they have the same slug, the viewer's `slugify` of the squashed text, which is what their ids are built from. So the second "Same" has `n` 1 whatever comes before it, including a raw HTML heading that the scan does not count. The viewer lands on the `n`th rendered heading with that slug. A mention above the first heading has no `n`, and a link with no `n` lands on the first heading with its slug, as links always did. The count is made in the generator because the refs file does not list every heading. Each file lists at most 25 referring files, and `more` counts the rest. `_viewer/` is reserved, so the file cannot collide with a file in the repository.

`outputs.search` lists the shards of the search index, in order, written when `search` is not `false` and at least one published Markdown file has a heading:

```json
{"outputs": {"refs": "_viewer/refs.json", "search": ["_viewer/search/index-0-9f3a1c7b2e.json"]}}
```

```json
{"v": 1,
 "docs": [["handbook/policies/tps-reports.md", [["h", 24, 3, "Required fields", 2]]]]}
```

Each document is a published path and its rows. A row is `[kind, line, ordinal, text, level]`. `kind` is `h` for a heading, the only kind so far. The format is shaped for passages, so later slices add kinds without changing it. `line` is the heading's line in the file. `ordinal` is the heading's position among all headings in the file, counted from 0. It keeps its value when an empty heading is not indexed. The viewer's heading-landing helper, `findHeading`, matches the text slug first and then takes the heading at the given place among those with that slug, so it never depends on the ordinal, because the scan counts only Markdown headings, so a raw HTML `<h2>` in a file shifts the rendered position of every heading below it. An underline below an HTML block, a comment or a link definition is not a heading, as in `marked`. `text` is the heading as plain text, cut at 300 characters, and `level` is 1 to 6. The index reads ATX and setext headings from published `.md` and `.markdown` files only. A shard closes once it holds about 1 MB. The file name carries the first ten hex digits of a SHA-256 of the content, so a browser that cached an older shard never reads it for a newer build. The index covers only the published file list, so an excluded file, a hidden file, a symlink, a submodule and a file that is not committed never contribute a row. A generator test checks this. The limits count the bytes a row takes in a shard, UTF-8 included, so many short headings cost what they weigh. They are 2000 headings and 256 KB per file, and 20 MB per site in path order. The viewer reads at most 64 shards, so the generator never writes more, and a file that would need a 65th is left out. A file with a NUL byte is left out. Hitting a limit never fails the build. Each file that lost rows is listed in the run summary with the reason, and a local run prints it.

The viewer loads the shards on first use, which means when Find opens or the search page draws, and never at boot. It fetches each with `cache: "no-cache"`, the way it fetches `refs.json`, and checks every row. A row that is malformed, or names a file that is not published, is dropped. The viewer keeps at most 100,000 rows, and a site with more shows the partial note. It checks every path with an own-property lookup, so a path such as `__proto__` is dropped, requires line and ordinal to be non-negative safe integers, and indexes a path that two shards both list once. Results are usable as each shard arrives, and a shard that has not answered in 15 seconds counts as failed. Find waits 80 ms for a pause in typing before it matches, and moving the highlight does not match again. The highlight stays on the same result, by identity, when results arrive, and otherwise moves to the first row. Matching is a linear scan over lowercase, accent-free words: every query word must start a word in the heading, and a file shows its three best headings. File name, path and front matter matches rank first, then headings, and Find keeps at least three of its ten rows for headings when any match. The viewer works out each row's place among same-text headings from the rows themselves, since a shard lists every heading it keeps, and a heading result is a link built by `pageHref` that ends in `?n=<place>&hl=<query>`. `parseRoute` reads those only when they start with `n=` or `hl=`, so an anchor that contains a question mark still works. On landing, `findHeading` picks the heading, the viewer scrolls to it, tints it, and wraps the matched words in `<mark>` through DOM text nodes. Stored text never reaches `innerHTML` unescaped. When no shard loads, the page says "Searching names only" and changes nothing else. When some load, a second note says so. Opening Find tries again after a total failure. The browser checks cover the load, the ranking, the landing on a repeated heading, the fallback and a heading that holds markup.

The generator finds links with one standard-library scan per Markdown file, `scan_markdown`. It skips front matter, fenced code and code spans, and reads inline links and images plus HTML `<a href>` and `<img src>`. It resolves each link with the viewer's own rules: drop the `?query`, percent-decode, resolve `.` and `..`, then follow the rename map. It does not read reference-style links yet. It reads setext headings (a title underlined with `===` or `---`), headings inside list items and block quotes, and indented code, as `marked` does, and it drops a byte order mark as the browser does. It does not know lazy continuation lines inside a container, HTML comments, or HTML blocks in which `marked` leaves Markdown unparsed. Every search in the scan is bounded, by line, block, label and destination length, so a hostile file cannot make it slow. `tests/heading-cases.json` holds snippets with the headings `marked` renders for them. The generator test holds the scan to them and a browser check holds `marked` to them, so the two cannot drift apart. A browser check renders every Markdown file with `marked` and fails if the two link lists differ, or if a search row does not match the heading `marked` renders at its ordinal. The same scan result feeds Referenced by, the broken link report and the search index, and each file is read once.

The same scan feeds the broken link report. A link counts as broken when it would fail for a reader, judged with the viewer's own fallback in `rewriteLink`:

| The link points at | A link | An image |
|---|---|---|
| A published file | Works | Works |
| A folder that holds published files, or the site root | Works, in the viewer | Broken |
| A file in the repository that is not published | Works, on GitHub | Broken |
| A folder in the repository that is not published | Works, on GitHub | Broken |
| Nothing in the repository | Broken | Broken |

The generator publishes the files the index records as regular files, and it never follows a working-tree symlink to read or copy one. If the disk holds a symlink, or a path through a symlinked folder, where the index records a regular file, the generator leaves that file out and lists it in the run summary. A file that is staged but not committed counts as tracked, because the index is the source. The generator judges "in the repository" from `git ls-files`, not from the disk, so letter case counts as it does on GitHub Pages. A symlink or a submodule counts as in the repository, because it opens on GitHub. A wrong-case path gets a suggestion when a published file matches it. Each (file, destination) pair is listed once, at its first line, with a count. The summary lists at most 100 of them and counts the rest, and it cuts each path in a line to 120 characters, so even a hostile file keeps the summary well under GitHub's 1 MiB limit. The report goes only to the run summary, or to stderr on a local run. In a workflow run, stderr gets only the count, and every repository text is escaped with control characters replaced, so a link cannot start a workflow command. The report never reaches `site-data.json` or `_viewer/`. It does not check `#section` fragments yet. The gaps in the scan above can hide a broken link, and a link inside an indented code block or an HTML comment can be listed even though `marked` does not render it.

## How the demo works

`build_demo.py` does five things:

1. It replays `initech-history.json` into a temporary git repository, with backdated authors and commit dates.
2. It runs the real generator on that repository.
3. It swaps three lines in the viewer, so files load from the page instead of the server. Each swap must match exactly once, so the build stops if those lines change.
4. It writes one HTML file with `marked`, DOMPurify, the data file, the generated side files listed under `outputs`, and every published file inlined. It also adds a `noindex` tag, which matches the projects hub until the project is announced.
5. It copies the Mermaid library and `LICENSE-mermaid` from the generator's `_viewer/vendor/` to `_viewer/vendor/` beside the page. That is the fixed URL an ordinary site serves the library from, so the demo needs no swap for it, and the viewer fetches it only on the first page that has a diagram. Through 1.4.0 the demo inlined the 2.85 MB library as inert text, so every visitor downloaded it: the page was 3,269 KB, and it is now 478 KB. The demo workflow uploads all of `_site/`, so the library ships with the page, and it fails if either file is missing.

The page works opened straight from disk, but a browser refuses the library's fetch from a `file:` page, so a diagram there shows its source with a note. Serve the folder to see diagrams.

Dates are relative to the build, so the output changes on every run. **Do not commit the built page.** Build it where you need it.

## Mermaid diagrams

`renderMd` turns each `mermaid` code block into a `.mermaid-block`. It holds a label, a note, a slot for the SVG, and a `<details>` Source toggle around the original `pre`. Each caller attaches the nodes and then calls `drawDiagrams`, so the README card, the notes sidebar and the file view all draw. `drawDiagrams` starts the diagram frame on first use and draws one diagram at a time on a promise chain, because Mermaid keeps its configuration in global state. `applyDocTheme` calls `redrawDiagrams`, which redraws each drawn diagram whose theme no longer matches. A document follows `effectiveDocTheme()`, and a README card follows the interface theme.

Each render passes `securityLevel: "strict"`, `htmlLabels: false`, `suppressErrorRendering: true`, a `maxTextSize` of 50,000 and a `maxEdges` of 500. Mermaid applies `maxEdges` to flowcharts only. Each render also passes a `secure` list of 21 keys: Mermaid's own six; `htmlLabels`, `themeCSS`, `themeVariables`, `fontFamily` and `theme`; and ten size keys, `fontSize`, `nodeSpacing`, `rankSpacing`, `padding`, `diagramPadding`, `useWidth`, `barHeight`, `barGap`, `width` and `height`. Mermaid removes a listed key from a directive or front matter at any depth, so the reader's light or dark choice always wins, and a directive cannot ask for a drawing millions of pixels across. The library never runs in the page, so its own start on load cannot draw a `.mermaid` element there.

Mermaid fetches what a diagram names while it lays the diagram out, before any sanitizer sees the result. The known routes are an image shape, which loads through `new Image()`; a CSS `url()` in the styles of a class, state, block or C4 diagram, including one that Mermaid completes itself when it drops the last semicolon from a style line; and HTML after `$$...$$` in a label, which Mermaid measures through `innerHTML`. So the library does not run in the page. The viewer runs it in one long-lived `<iframe>` built from `srcdoc` and sandboxed with `allow-scripts` but not `allow-same-origin`. The frame's Content-Security-Policy is `default-src 'none'`, with a nonce for its two inline scripts and `'unsafe-inline'` for styles, so the frame can load nothing and an event handler in diagram text cannot run. The frame is laid out off screen rather than hidden with `display: none`, because Mermaid measures text there. The page fetches the vendored file from its own origin and writes the text into the frame. The demo does the same, from the copy published beside it. The page never reads the library from an element, because a published Markdown file can hold an element with any id, and DOMPurify keeps ids. Through 1.4.0 the demo read an inert copy from the page once at boot, and removing that path removed the one place where an element could have stood in for the library. The page sends a diagram's source by `postMessage`, accepts a reply only when its `source` is the frame's window, and treats the reply as text. It sends the column's width too, which a Gantt chart uses as its own. The width is never less than 700 pixels, because a narrower chart's axis labels overlap, so on a phone a Gantt chart scrolls sideways.

The page never puts the SVG into its own markup. It passes the text through the vendored DOMPurify with the `svg` and `svgFilters` profiles, takes out links, and drops any outside `url()` it can see from style attributes and from each `<style>`. It also drops any declaration or rule that still holds a backslash, because Chromium keeps a CSS custom property exactly as written, escapes included, so the filter cannot read a `url()` escaped inside one. Mermaid's own CSS holds no backslash. Then it serializes the result into a `data:` URL and shows it as an `<img>`, sized from the `viewBox`, with alt text such as "Diagram: flowchart. The source is below." A browser draws an SVG image in a secure mode: no script, no outside loads, and no styles or ids that reach the page. While the drawing is in the page, the image is what stops any load the sanitizer missed. A reader can also open the drawing in a tab by itself. A blob URL would carry the site's origin there, so the drawing would run as a document on that origin. A `data:` URL has no origin, so a tab opened on one has none either. The render check opened each fixture drawing that way in Edge and saw a `null` origin and no request to another host. In a tab by itself the image's secure mode does not apply, so there the sanitizer is the barrier against script and outside loads. Inside an image the SVG cannot see the page's CSS variables, so its colors come from Mermaid's theme at render time, and a theme change redraws it. A diagram wider than the column scrolls sideways in its box, which opens scrolled to the middle and then becomes a Tab stop named "Diagram: ...". Left and Right scroll it instead of stepping files.

Mermaid's handling of a line that holds `style` or `classDef` slows with the cube of the line's length. The viewer refuses a diagram with such a line over 500 characters, or with more than 5,000 characters of such lines in all; lines at those caps draw in a fraction of a second in Edge. Layout time also grows faster than the text, so the viewer counts statements, split on new lines and semicolons, and the nesting of blocks. A block opens with a line that ends in `{` or starts with `subgraph`, and in a sequence diagram also with `loop`, `alt`, `opt`, `par`, `critical`, `break`, `rect` or `box`. It refuses more than 1,000 statements or nesting deeper than 100. A drawing whose `viewBox` is over 20,000 pixels in either direction shows its source too. A layout that runs past 8 seconds is stopped: the page drops the frame and shows the rest of that page's diagrams as source. The page that stops is the one where the layout started, so a reader who has moved on is not told that the new page was slow. The dropped frame's process can stay busy until the layout ends, and a new frame can land in that process and fail to start. A frame that does not start within 10 seconds is dropped, the diagrams waiting for it show a note that the renderer is still busy, and the next page tries again. In Edge the frame runs in its own process, so the page stays responsive meanwhile, and the browser checks measure that. Playwright's bundled Chromium, Firefox and WebKit all ran the frame in the page's process. There the page waits for the layout. In bundled Chromium and WebKit no page timer runs meanwhile, so the timeout cannot fire. In Firefox the timer fires once the layout yields, after the page has already waited. The checks that need an isolated frame skip by name in all three. On 2026-11-30, six inputs just under the caps were timed: class relations, state transitions, flowchart edges, sequence messages, entity relations and deep nesting. The longest froze the page for about 4.3 s in WebKit, 3.8 s in bundled Chromium and 2.8 s in Firefox, and never stalled Edge for more than 0.3 s. Those six are not a proven worst case. Other slow inputs may exist.

The browser checks hold a fixture for each known route: the style and image routes, the dropped-semicolon forms, CSS custom properties, the `$$` forms with an image, a stylesheet, a font, a video poster, a meta refresh, an iframe and an object, and two YAML spellings of the image key. The fixtures name `rp-beacon.invalid`. Each runner launches the browser through a local HTTP proxy, `tests/beacon_server.mjs`, and Playwright's routing lets requests for that host through to it. The proxy records every request for a host under `.invalid` that any browser process sends, and the check allows none. It refuses other hosts without counting them, because Edge sends its own background traffic through it. Routing still records and stops the page's own requests to other hosts, such as a README's badges. The site itself is served from 127.0.0.1, which bypasses the proxy. The fixtures keep a hostname without a port, because Mermaid's `style` parsing splits on a colon: with a port in the address, five style fixtures stopped fetching anything, so they would have passed whether or not the frame blocked them. A positive control runs after the fixtures and before the count. It is a frame sandboxed like the diagram frame, with `srcdoc` and `sandbox="allow-scripts"` but without the policy, and it loads an image and a CSS `url()` over http. The check fails as vacuous unless both reach the proxy, and the wait for them also lets any late fixture request arrive. A run against a deployed demo gets no proxy, because the proxy would carry the demo's own requests, so it skips the control by name. A separate check shows that an SVG with hidden `url()` values loads nothing as an image and does load when drawn inline. The render check opens each drawing of its outside-address fixture in a tab by itself and requires that the tab request no other host and not run on the site's origin. It runs through the same proxy and runs the same control. The render check opens a page whose Markdown holds an element with the id that the demo once read its library from, on an ordinary build, and requires the real library to draw it. On 2026-11-30 the browser and render checks also passed in Playwright's Firefox and WebKit: no fixture reached another host in either engine. An earlier note said that routing sees nothing from the frame in Edge, where the frame runs in its own process. On 2026-11-30 that held only in part. With the frame's policy taken out, routing alone recorded all 31 browser-check fixtures and all eight render-check fixtures in Edge, because the frame was slow enough to start that routing had joined it. A probe showed the gap: a frame's first requests in Edge, sent as soon as it loads, reached the proxy and never reached routing. The proxy does not depend on how Playwright attaches to a frame, and the control proves on each run that the recorder can see a frame like the diagram frame. The proxy cannot see a DNS prefetch or a preconnect, because it resolves names itself, and WebKit does not send a WebSocket through it. The checks cover the known cases, not every possible one. An image shape is recognized by the `EncodingError` that every engine raises when the frame's policy blocks the image, not by the error's text, which differs between engines.

The policy does not cover navigation. The sandbox stops the frame from navigating the page, opening a window or submitting a form, but the frame can still navigate itself. Script could do that, and the nonce keeps diagram text from running any. A `<meta http-equiv="refresh">` could too: one inserted with `innerHTML` does navigate a frame like this one. Mermaid's own sanitizer removed `<meta>` from `$$` labels in every form tested, including directives and front matter that try to allow it. So that one route depends on Mermaid's sanitizer, not on the frame.

An image shape shows its source as not supported, because the frame cannot load its image, as do the mindmap, architecture and zenuml types that the tiny build leaves out. A source over 50,000 characters shows its source, because Mermaid would otherwise draw a picture of its own error message. So does a diagram over the style-line caps, one that takes over 8 seconds to lay out, and every later diagram on that page. A diagram that fails shows its source and up to eight lines of the parser's message. When the library cannot load, as on a site where the generator did not copy it, each diagram shows its source.

## CSV charts

The CSV view parses the file once in the browser and hands the rows to `csvPlan`, which returns null when no chart would say anything, so the file gets no switch. The generator and `site-data.json` do not change. `csvInfer` types each column from up to 5,000 rows: a date or number when 90 percent of the filled cells parse, a category when it has 2 to 30 distinct values or fewer than half as many as rows, and text otherwise. `csvPlan` takes the first date column as X, else the first category, else the first number. Y is the last number column that is not X, not constant and not named `id` or `*_id`. With no usable Y, it counts rows by the first category whose values repeat. A last row whose first cell is exactly Total, Totals, Sum or Grand total, in any case, is held out of both inference and the sums unless the reader includes it. With no date or category column, X is a number column when another number column can serve as Y, and otherwise a text column with different labels, so many labels feed the Other group instead of hiding the chart. Each column is parsed once per file and cached, and a picker change only regroups the cached values. Ticks come from an integer count of at most 12, a scale with no span draws a note, and a sum that overflows is dropped with a note. `csvSeries` groups rows in a `Map`, so a value such as `__proto__` is only text. `csvChart` draws the SVG with `createElementNS` and `textContent`. Numbers read a leading plus, a currency symbol, thousands commas, a trailing percent and a bracketed negative, and never a decimal comma. Fills are the `--t-*` tokens, and the label on a fill comes from the matching `--on-*` token.

## The setup page

`setup/index.html` is one self-contained file, like the viewer. It has no build step, loads nothing from the network and sends nothing anywhere. An adopter fills in a form, and the page writes the files to commit: the workflow, a `repo-pages.json` with only the keys that differ from their defaults, and a Dependabot file for a pinned commit. It also predicts the preflight and classifies a pasted file list.

The page copies its rules from four places, so a check keeps them in step:

| Rule in the page | Copied from | What the check compares |
|---|---|---|
| The default workflow | `templates/repo-pages.yml` | The page's output with every option at its default, byte for byte after line endings are normalized |
| Publish rules | `DEFAULT_EXCLUDE`, `RESERVED`, `VIEWER_DIR`, `REGULAR_MODES` and `glob_to_regex` in `build_site.py` | The constants, and every path of the page's sample list under three pattern sets |
| Config errors | `CONFIG_TYPES` and `check_config` | The key names and wording, and the first error for 17 configs |
| Preflight | `site_refusal` in `preflight.py` | All 36 combinations of repository visibility, site visibility and the two privacy inputs |
| Sample list | `examples/initech/` | The page's plain file list with the files in the folder |
| Latest release | The `vX.Y.Z` tags on `origin` | `RELEASE` in the page, which must name the latest tag and its commit |

`tests/run_setup_checks.mjs` opens the page, reads its rules through `window.__setup`, and pipes the results to `tests/setup_compare.py`, which recomputes each one with the real code. The runner also fails if the page requests anything from another host, logs an error, or scrolls sideways at 375px wide. Nothing on the page uses `window.__setup`.

The page shares an origin with the demo, whose sample HTML runs without a sandbox. It therefore stores only its theme and its active tab, under keys with the `rps.` prefix, so they cannot collide with the viewer's `rp.` keys. Pasted file lists and imported configs stay in memory.

After each release, `RELEASE` in the page must name the new tag and `git rev-parse vX.Y.Z^{commit}`. The check reads the tags from `origin`, so the first pull request after a release fails until that line is updated.

## Continuous integration

`.github/workflows/demo.yml` runs on every pull request, and on pushes to `main` that touch `viewer/`, `generator/`, `examples/`, `tests/`, `setup/`, `templates/`, `action.yml` or the workflow. It can also be started by hand. Pull requests have no path filter because a required check must report on every pull request, including docs-only ones.

| Job | Runs on | What it does |
|---|---|---|
| `build` | Every trigger | Runs the action in build-only mode, tests the generator, builds the demo, runs the render check on the action's site and the browser and keyboard checks on the demo, copies the setup page to `_site/setup/`, runs the setup check on that copy, and uploads the folder |
| `deploy` | `main` only, not pull requests | Publishes the uploaded folder to GitHub Pages |

The demo comes from the viewer and generator in the same commit, so it cannot fall behind them. A failed test or check stops the run before anything is published.

The "Protect main" ruleset requires the `build` check on every pull request. It also requires a pull request for every change to `main`, allows squash merges only, and blocks force pushes and branch deletion. Repository admins can bypass only the pull request requirement.

The built page is the viewer, the generator's output and the sample content. It is served at <https://projects.prisantlabs.com/repo-pages/>, because the organization's site owns that domain. The setup page is served at <https://projects.prisantlabs.com/repo-pages/setup/>.

## Settings

Reader settings go through one registry, `PREF_SPEC`, in the viewer. Each entry holds a storage key, a validator and a default. The popover is built from a settings list, and Reset reads its defaults from the registry. A new setting therefore gets validation and reset without extra code.

The three document settings are the exception. Text size (`rp.md.textScale`), Width (`rp.md.width`) and Doc theme (`rp.md.theme`) are read with their own validators next to the Markdown reader controls, and the Reset handler sets their defaults by name. A change to one of them must update both places. Moving them into `PREF_SPEC` is parked until the settings redesign. [settings-spec.md](settings-spec.md) has the behavior, and [design.md](design.md) has the measurements.

## Verifying a change

Run these from the repository root. Playwright is not a project dependency, so install it when you need it.

```bash
python3 generator/test_build_site.py
python3 examples/build_demo.py --viewer viewer --generator generator/build_site.py
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node tests/run_browser_checks.mjs
node tests/run_keyboard_checks.mjs
python3 generator/build_site.py --viewer viewer --out /tmp/repo-pages-site
node tests/run_render_check.mjs /tmp/repo-pages-site
node tests/run_setup_checks.mjs
# the same checks in another engine, which CI does not run
npx playwright install firefox webkit
RP_BROWSER_ENGINE=firefox node tests/run_browser_checks.mjs
```

The map reads only the `path`, `bytes` and `last` fields that `site-data.json` already carries, so it needed no generator change. `treemapLayout` is a hand-written squarified layout, so the viewer takes no new library. The viewer builds the folder tree on the first visit to `#/map` and keeps it. The browser checks call `treemapLayout` with synthetic input for the layout rules, and open the map route on the demo for its cells, links, table, keys and label colors.

The generator tests do not cover the viewer. The browser checks cover settings behavior on one Markdown file, Referenced by on the sample, the search index against the headings `marked` renders, the map, and the landmarks, headings, names and states that screen readers use, including the tree's roles, levels and names, the tab list, list links, the palette's combobox and the Single-key shortcuts switch. They also cover the CSV chart: column types, the automatic choice on the sample files, the Total row, counts, the table fallback, hostile text and the type badge label contrast. They cover Mermaid diagrams too: drawing, the theme redraw, the fallbacks, directives that try to loosen the settings, link removal, label sizes, the natural size and sideways scroll, the layout timeout, and a fixture for each known route by which a diagram reached another host without the frame. The runner records requests to other hosts, and the diagram checks compare that list before and after their own fixtures. The keyboard checks press real keys for the focus rules, the tree and tab keys, list links, CSV sorting, the CSV chart switch, the palette, Left and Right scoping, the shortcuts and a diagram's Source toggle. The browser checks also compare the generator's links with the links `marked` renders in every Markdown file. A change to another view still needs a look in the browser.

The browser checks run on the demo, which inlines `marked` and DOMPurify into the page, so they cannot notice a wrong `MARKED_SRC` or `PURIFY_SRC`. The demo serves Mermaid by URL from `_viewer/vendor/`, as an ordinary site does. The browser runner records every request and response for that file, and one check fails unless the page holds no copy of the library, the first page, which has no diagram, asked for none, a later page got it with a 200 from the site, and `LICENSE-mermaid` is served beside it. With the file missing, every diagram check fails as well, so the network checks cannot pass by drawing nothing. The render check covers that gap. It builds this repository the way the action builds an adopter's, opens `README.md`, and fails if either library does not load from `_viewer/vendor/` or the file falls back to plain text. It takes a list of routes. Each entry holds a route and the requests it must make and get a 200 for, and each route runs in a fresh browser context so an earlier route cannot cache a file for the next. The entries today are the README, which must load both libraries from `_viewer/vendor/`, a file that has references, which must request `_viewer/refs.json` and show the right Referenced by count, and the search page for the first indexed heading, which must request and get a 200 for every shard named under `outputs.search`, load the index, and show a heading result that links to that heading. A page with a diagram, `docs/architecture.md` when it is published, must load the Mermaid file by URL, draw every diagram and request nothing from another host. A page with no diagram must not request the library. The check then builds two fixture repositories with the real generator, which needs `git` and Python (set `RP_PYTHON` to choose one). In the first, a diagram page draws while a raw `.mermaid` element stays text. A diagram in the README card on the home page draws, and so does a diagram in the notes beside an HTML page, with the notes sidebar turned on. Each of those three places calls `drawDiagrams` itself, so each has its own route. A page of diagrams that name outside resources shows the image shape's source as not supported, draws the rest with the addresses taken out, and requests nothing from another host, and a plain page does not request the library. The second is built with a viewer that has no Mermaid file, and its diagram page must get a 404 for the library and show the source with no page error. Only the diagram routes forbid requests to another host, because a README's badges and any Markdown image with a full URL load from where they point. An entry can also list paths it must not request, and the README route lists the shards, which proves the index loads on first use and not at boot. The check also fails when a build has Markdown headings and lists no `outputs.search`, and the in-page checks do the same on the demo. It also builds a small repository twice, once with `"search": false` in its config and once without. The word it types into Find sits only in a heading, so the build with the index must show a heading result, and the build without it must show none, no error and no request for a file under `_viewer/search/`. The viewer needs no code for this, because a build with no `outputs.search` already puts the index in its `none` state, which shows the "Searching names only" note. In Git Bash on Windows, set `MSYS_NO_PATHCONV=1` before passing a `#/p/...` route, or the shell rewrites it as a drive path.
