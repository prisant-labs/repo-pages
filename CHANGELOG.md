# Changelog

All notable changes to repo-pages are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). The action's inputs and the keys in `.github/repo-pages.json` are the public contract.

## [Unreleased]

## [1.7.2] - 2026-12-21

This patch makes the action stop with a clear message on a Python older than 3.10, fixes a Firefox keyboard problem in the Settings panel, and updates the vendored Markdown library, `marked`, from 18.4.1 to 18.4.2. No action input, config key or reader setting changed. It also records the setup page's preset links as a promise and corrects stale documentation.

### Added

- **The action stops with a clear message on a Python older than 3.10.** The preflight and the generator now check the Python version before anything else, and stop with one message that names the version found and says to add `actions/setup-python`. An older Python used to fail with a confusing error partway through. [`docs/preflight-refusals.md`](docs/preflight-refusals.md) lists the new message.
- **The keyboard checks run to the end in WebKit.** WebKit's Tab skips links by default, as in Safari, so the run used to stop at the first popover. In WebKit the runner now gives every link `tabindex="0"` and scrolls each element it focuses into view. The middle-click check and the two forced-colors checks skip by name there, because Playwright's WebKit opens no tab for a middle-click and forces no colors. `RP_VERBOSE=1` prints each check and page error as it happens, and the runner stops at once when its folder has no `index.html`. CI still runs Chromium only.
- **The render check reads a current search index with the 1.4.0 viewer.** Search shards stayed at version 1 when paragraph and table rows joined the headings in 1.5.0, because an older viewer reads only the heading rows. That had been confirmed once by hand. The render check now builds a small repository with the current generator and the 1.4.0 viewer, taken from its commit, and fails unless that viewer loads the index, finds a word in a heading, shows nothing for a word that is only in a paragraph, and raises no error.
- **Heading cases for indented code inside block quotes.** `tests/heading-cases.json` gains seven cases built on the forms that 1.5.2 fixed in the generator's scan, such as a quoted line indented far enough to be code with an underline below it. The browser checks now hold `marked` to them as well as the generator. Two of them fail on the scan from before that fix.
- **The keyboard checks fail on any error event.** An error event that is not an uncaught exception, such as a ResizeObserver loop, raises no page error in Chromium, so the runner now records every error event on the window and fails if one fires.

### Changed

- **`marked` is now 18.4.2.** The vendored Markdown library moves up from 18.4.1. Upstream fixes 26 problems: 19 parsing edge cases, one slow case when reading text that looks like an email address, three in its command-line tool and three in its extension interface, which the viewer does not use. Among the parsing fixes, paragraph lines and setext headings lose their leading spaces, a link definition's title can no longer span a blank line, and a GFM table ends before an ordered list. Upstream does not call the release a security fix. All 78 Markdown files in this repository render the same HTML under both versions. Of 6,593 other distinct Markdown files checked, 286 differ only in spaces that the viewer does not show, and one renders differently: a link definition whose title spans a blank line now shows as text, as CommonMark specifies. No heading in that sample changes. Two rare forms do change. Under a paragraph line, a numbered line that does not start at 1, such as `2. Next`, no longer starts a list, so an underline below the two lines makes them one heading. In a list item that holds a block quote, text after the quote's empty `>` line no longer becomes a heading when a `===` underline sits left of the item's content; the underline shows as text instead. The license file is unchanged, and no site needs any change.

### Fixed

- **In Firefox, Tab no longer stops on the Settings panel's scrolling body.** Firefox makes a scrolling area a Tab stop of its own while its content overflows, and the Settings panel clipped that area's focus ring, so one press of Tab showed no focus at all. Tab now goes from a Settings tab straight to the first control.
- **Narrowing the page area no longer raises a "ResizeObserver loop" error.** When the page area grew too narrow for the docked Settings panel, the viewer closed the panel inside the observer that measures the area. Chromium then fired an error event on the window, and WebKit reported it as a page error. The panel now closes a frame later, and readers see no other change.
- **The generator's heading scan reads a `===` under text that a quote leaves in a list item the way `marked` 18.4.2 does.** When the underline sits left of the item's content, the scan no longer counts a heading there, so heading links and search results below it keep their places. An underline at the item's content column still makes a heading. Two new cases in `tests/heading-cases.json` hold the scan and `marked` to this.
- **The generator's heading scan reads a numbered line that does not start at 1 the way `marked` 18.4.2 does.** Under a paragraph line in the same block quote and list item, such a line is more of the paragraph, so the scan no longer ends the paragraph there. A numbered line that leaves the paragraph's quote or item still starts a new list. Heading links and search results then count the same headings as the page. Six new cases in `tests/heading-cases.json` hold the scan and `marked` to this.

### Documentation

- Refreshed the phone-width Settings screenshot in `docs/design.md`, which showed the option rows inside each card with more padding than the shipped viewer has.
- The README now names three `.gitignore` habits that an `exclude` pattern does not follow: `drafts`, `drafts/` and `/drafts/**` all leave a `drafts` folder published. It gives the forms that work.
- Added [decision 0006 (setup preset links)](docs/internal/decisions/0006-setup-preset-links.md), which keeps the setup page's five `#preset=<id>` ids working for links from other pages. The setup check now fails if the page loses one of them.
- Corrected stale statements in `docs/ideas.md`, `docs/features.md` and `docs/architecture.md`, and split the search index description in `docs/architecture.md` into labeled paragraphs.

## [1.7.1] - 2026-12-18

This patch updates the vendored Markdown library, `marked`, from 18.4.0 to 18.4.1. No action input, config key or reader setting changed, and every Markdown file in this repository renders the same HTML as before.

### Changed

- **`marked` is now 18.4.1.** The vendored Markdown library moves up from 18.4.0. Upstream fixes 12 parsing edge cases and four problems outside parsing. Among the parsing fixes, raw HTML blocks and autolinks are read more strictly, lists keep lazy lines that follow indented text, and only an ASCII space or tab after `#` opens a heading, which is how the generator's heading scan already reads it. Upstream does not call the release a security fix. All 78 Markdown files in this repository, including the Initech sample, render the same HTML under both versions, and the heading cases in `tests/heading-cases.json` still match. The license file is unchanged, and no site needs any change.

## [1.7.0] - 2026-12-17

This release changes how a reader works with Settings. Settings docks beside the file panel, in three tabs, with its rows grouped in cards that open and close. A dot marks every setting that differs from its default, each group has its own Reset, and Quick look sets the tree's look in one click. Two fixes stop a rendered document from disturbing the sidebar's tabs, its type filter or the doc footer. The demo also gains a guided tour, which built sites do not get. No action input or config key changed, and stored reader settings keep their keys and values.

### Added

- **The demo has a guided tour, First day at Initech.** The demo bar's new "Take the tour" button opens a card with six stops on real pages: the welcome page and its outline, a search, Referenced by, the CSV table and chart, the map, and the Updated tab. An optional extra-credit stop on the unsent memo says that a site publishes what its repository holds. A last card, "Day five: your own repository", recaps the features, shows how many files, commit subjects and author names a site like the demo publishes, and links to the setup page. The tour never opens by itself. Escape or Hide closes it and returns focus to the button, which then reads "Resume the tour (stop 3 of 7)". Escape works from anywhere on the page, including from the control a stop outlines, and leaves the Referenced by list or any other open menu to close first. The browser's Back button moves the card to the stop whose page it returns to. On a phone the button shows a short label such as "Tour 3/7", so the demo bar's notice still reads in full, and the card shrinks to a bar while the file panel is open over the page. On a wide window the open card moves the Markdown footer's buttons out from under it. Each stop outlines the control it names and clicks nothing for the reader, except the History stop's own button that shows the Updated tab. Only the demo has the tour. An ordinary site is unchanged. The stops live in one list, `examples/tour.json`, and `examples/build_demo.py` fails the build when a stop names a file that the sample does not have, so a renamed sample file can no longer leave a dead tour link. `tests/run_tour_checks.mjs` checks the tour in a browser, and CI runs it on every pull request.
- **Settings opens in a panel beside the file panel.** The gear now docks Settings as a 360px panel, the full height of the window, so a reader can change a setting and watch it act on the tree and the document. The panel stays open from file to file. Its Dock button moves it to the other side of the file panel, and the viewer remembers the side under a new storage key, `rp.settings.side`. Settings docks only while the page keeps at least 600px, which takes a 1260px window with the default file panel. In a narrower window, and on a phone, it opens as the popover, as before.
- **Settings has three tabs.** General, Sidebar and Documents replace one long column of four sections, in both forms. Each tab opens with a sentence, the parts of the window it changes and a small map of them. No setting was added or removed, and stored choices still apply.
- **Settings groups its rows in cards that open and close.** General holds Look and Keyboard, and Sidebar holds Text and spacing, Lines and stripes, Icons and badges, Order and names and Lists. A closed group's header shows its current values on one line, such as "Text M · Default indent · Default rows", and the line wraps at large interface text instead of being cut off. Documents has one group, so it shows its rows with no header. The viewer remembers the groups a reader closes under a new storage key, `rp.settings.closed`, and Reset all leaves them closed. Theme, Doc theme, Width and Sort now show a small icon before each option's word.
- **A dot marks every setting that differs from its default.** The dot sits on the setting's row, on its group's header and on its tab, and a screen reader hears "changed" with it. A changed group's header offers Reset, which restores only that group and keeps focus on the header. A tab with no group headers, which is Documents today, offers "Reset Documents (N)" in the footer while N of its settings differ, and focus moves to the tab after it. Defaults come from the settings registry, so the dots and the resets cannot disagree with Reset all.
- **Quick look sets five Sidebar settings at once.** Tidy, Balanced and Detailed set Folder indentation, Row density, Folder icons, Alternating row colors and Item counts on folders together, and each setting stays available on its own. The look that matches is shown pressed, and when none matches the hint reads "Your own mix". Quick look is not stored: the pressed look is worked out from the five settings each time.

### Changed

- **The "On this page" outline needs a wider page.** It now hides when the page area is 740px or less, instead of 660px, so it no longer squeezes a document into a very narrow column. The page area is the width beside the file panel and a docked Settings panel. The outline therefore hides in two ranges where it showed before: windows from 661px to 740px wide and, with the default file panel, from 961px to 1040px.
- **Opening Settings moves focus to its selected tab.** It used to move to the first selected option. Opened or closed with a mouse, Settings leaves no focus ring until the next key press.
- **A switch that is off is easier to see.** Its track now has at least 3 to 1 contrast with the panel in both themes. It had about 1.2 to 1.
- **The file's links no longer run off the header row.** When the second header row runs out of room, the GitHub, Raw and History links keep their icons and names and drop their words. On a Markdown file paired with an HTML page, History used to run past the edge in a 900px window.
- **This project's public pages can now be found in search.** The landing page, the demo, the docs site and the setup page no longer carry `noindex`, so search engines can list them. The landing check now fails if any of them carries the tag again. Sites built with Repo Pages never carried it, so no adopter's site changes.
- **"Reset to defaults" is now "Reset all".** It resets exactly the settings it reset before, and still leaves open folders, the dock side and the closed Settings groups alone.

### Fixed

- **A document can no longer disturb the sidebar's tabs or type filter.** Rendered Markdown can contain an element with the same class as a sidebar tab or a type filter button. The viewer used to search the whole page for those classes each time, so such an element could be marked selected or named as the file list's label. It now reads the real buttons once, from inside the file panel.
- **A document can no longer take over the doc footer.** Rendered Markdown can contain an element with the footer's class and buttons with its data attributes. The viewer used to find footers by that class each time, so a fake button could store a bad Width value, a fake footer was filled with real buttons, and pressing A+ could move focus into it. The viewer now keeps the footers it built, ignores clicks anywhere else, and checks every document value against its list of choices before storing it.
- **The Quick look card is named once for a screen reader.** It used to be announced three times, from the card, a hidden label and a second group around its buttons.
- **A changed dot no longer wraps onto a line by itself.** When a setting's name wraps at large interface text, its last word and the dot move together.
- **The custom indentation field shows all of "1.25" at large interface text.** Its width now scales with the interface text size instead of staying at 54px.

## [1.6.0] - 2026-12-12

This release changes how built sites read. The outline now follows the width beside the file panel, Settings sizes document text with the same A− and A+ stepper as the doc footer, a click no longer leaves a focus ring, and a Markdown file whose parser throws shows as plain text instead of a blank page. It also updates the vendored `marked` to 18.4.0, DOMPurify to 3.5.1 and Mermaid to 12.4.1. It changes no action input or config key, and stored reader settings keep their keys and values, so it is a minor release. No workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.6.0` tag points to. The landing page, the docs site, the demo bar and the setup page's preset links below are changes to this project's own website, not to the sites the action builds.

### Added

- **A docs site built by Repo Pages itself.** <https://projects.prisantlabs.com/repo-pages/docs/> is this repository, built by the real generator and viewer on every push to `main` that changes it. Its `.github/repo-pages.json` leaves out the internal records, `docs/ideas.md`, the Initech sample, raw HTML files and the vendored scripts. It carries `noindex` until the announcement, as the landing page, the demo and the setup page do. The landing page, the demo bar and the README link to its `#/p/docs/README.md` route.
- **A check that keeps the docs tables in step with the code.** `tests/docs_compare.py` fails when the README's action-input table or example config, or the settings tables in `docs/settings-spec.md`, disagree with `action.yml`, the generator's `CONFIG_TYPES`, or the viewer's `KEYS` and `PREF_SPEC`. CI runs it on every pull request.
- **A landing page at the site root.** <https://projects.prisantlabs.com/repo-pages/> now explains what Repo Pages does and links to the demo, the setup page, the docs and this repository. Its headline and pitch are built from the opening of `README.md`, its release chip from the setup page, and its pictures from the demo at build time, so none of them can fall behind. It carries `noindex` until the announcement, as the demo does.
- **A page that lists every preflight refusal.** [`docs/preflight-refusals.md`](docs/preflight-refusals.md) lists 17 situations, and the 13 in which the action stops before publishing, each with its exact message. A script writes it by running the real preflight, and a generator test fails when it falls behind.
- **A link can open the setup page on a preset.** Adding `#preset=<id>` to the setup page's address, as in `setup/#preset=docs`, selects that preset when the page opens, exactly as clicking it would. A note above the presets names the preset and, when it sets a title, description or patterns, says those are fictional Initech examples to replace. The page accepts only its own five preset ids, `template`, `docs`, `team`, `gallery` and `pinned`, so a link can choose a preset but cannot set any value. Any other hash is ignored. Choosing another preset or importing a file removes the note. The demo will use this for a "Make a site like this" button.
- **The demo has a bar that says what it is.** A bar above the demo says it is a Repo Pages demo with fictional content, and links to the setup page on its "Public docs site" preset, this repository and its docs. Its "Make a site like this" button uses the preset link above. On a phone the bar is one line with a Links button, and Dismiss hides it for the browser session. The skip links stay the first two Tab stops. Only the demo has the bar; an ordinary build does not.
- **The demo's GitHub button opens this repository.** The sidebar's GitHub button pointed at the sample's fictional remote. Per-file GitHub, History and commit links still point there, because the sample lives under `examples/initech/`.
- **The demo sandboxes its sample HTML.** The demo now turns `sandboxHtml` on, so its two sample HTML pages run in a sandboxed frame and cannot read the storage of the demo or the setup page. A page's "New tab" link still opens it on the site's origin, as on any site.

### Changed

- **The "On this page" outline follows the width beside the file panel.** It used to hide in a window narrower than 960px. It now hides while the page area, the width beside the file panel, is 660px or less. A wide file panel therefore hides the outline instead of squeezing the document, and collapsing the panel brings it back. With the default 300px panel nothing changes on a desktop. The outline now shows on a tablet, in a window from 661px to 860px where the file panel is a drawer, and in a window from 861px to 959px with the panel collapsed. The Hide outline button follows the same rule, so it shows wherever the outline does, a tablet included, and hides beside a wide file panel.
- **Settings sizes document text with A− and A+.** The Documents Text size row was four options, S, M, L and XL. It is now the doc footer's stepper, A−, A+ and then the percent, over the same 80, 100, 120 and 150 percent. At an end of the steps, focus moves to the other button. Interface text and Tree text keep their four options.
- **The doc footer reads A−, A+, then the percent.** The percent used to sit between the two buttons.
- **A click in Settings or the doc footer no longer draws a focus ring.** The pressed button already shows its selected style, so the ring stays hidden until the reader presses a key. Keyboard readers see no change. In tests the ring appeared when the click did not focus the button itself, which is how Safari and Firefox on macOS treat a click.
- **A file row's content starts under the chevron.** In the file tree, a file's badge, or its name when badges are off, now starts where a folder at the same depth draws its chevron, instead of one chevron to the right of it. The guide lines do not move.
- **The three document settings are in the settings registry.** Text size, Width and Doc theme now have registry entries, so Reset and the check of stored values read their defaults from one place. Their storage keys and values are unchanged, so stored choices still apply.
- **The demo moved to `/repo-pages/demo/`.** The landing page took the root. An old demo link such as `/repo-pages/#/p/README.md` still works, because the landing page sends any `#/` route on to the demo. The demo bar's setup link and the setup page's Demo chip follow the move, and a new check covers both.
- **`marked` is now 18.4.0.** The vendored Markdown library moves up from 18.3.0. Upstream fixes 14 parsing edge cases and three problems outside parsing. Lists and fences follow CommonMark more closely: a line after a list item whose marker is followed by four spaces now continues the item, a zero-padded ordered list such as `01.` can interrupt a paragraph, a backtick fence whose info string holds a backtick is no longer a fence, and a tilde fence strips its own indentation from the code inside it. Emphasis also pairs differently in a few places. Bold text that holds emphasis after a word, as in `word**bold *em* text**`, now renders as bold, and runs of `*` inside prose can pair differently. The generator needs no change. Across 6,843 Markdown files, none gains, loses or changes a link or heading, and the 71 files in this repository render the same HTML as before. The 212 inputs in the generator tests also render the same HTML under both versions. On upstream's own test files for these fixes, the generator's link and heading scan never matches 18.3.0 where it misses 18.4.0.
- **DOMPurify is now 3.5.1 and Mermaid is now 12.4.1.** The vendored sanitizer moves up from 3.5.0, and the vendored Mermaid tiny build moves up from 12.4.0. DOMPurify 3.5.1 fixes four edge cases in options and input types. It also hardens `IN_PLACE` input that holds `<selectedcontent>`. Upstream does not call the release a security fix, and repo-pages uses none of these, because the viewer passes a string with the default settings. Mermaid 12.4.1 stops state, flowchart, entity-relationship and class diagrams from hanging. They hung when a container sat inside itself, or when a class shared its namespace's name. The Mermaid file grows by 918 bytes, from 3,066,718 to 3,067,636, and still carries DOMPurify 3.4.17. The license and notice files are unchanged, and no site needs any change.

### Fixed

- **A Markdown file that stopped its page now renders.** `marked` 18.2.1 and 18.3.0 threw an error on a list item holding a quoted list that starts at a number other than 1, or an empty quoted item, when an unquoted line follows it, as in `- a`, `  > 2. b`, `c`. The viewer does not catch that error, so the file's page did not render. `marked` 18.4.0 renders it.
- **A Markdown parser error no longer blanks a page.** If `marked` throws on a file, the viewer now shows the file's source as plain text, under a note that names the error, instead of leaving the page empty. Folder READMEs and paired notes get the same fallback. This guards against a later parser bug like the one above.

### Documentation

- Added `docs/README.md`, an index of the documentation grouped by what a reader wants to do.
- Added [decision 0005 (docs site)](docs/internal/decisions/0005-docs-site.md), which records why the docs site is this repository built by Repo Pages, what it leaves out, and how every page drops `noindex` at the announcement.
- Made each question in the README's FAQ a heading, so every answer has its own link. The FAQ section's own link is unchanged.
- The contributor docs and the check runners now recommend Playwright's own Chromium, and they no longer suggest `RP_BROWSER_CHANNEL=msedge`. Installed Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync that user's browser data into it, so the checks avoid Edge. `RP_BROWSER_CHANNEL=chrome` still works. Built sites do not change.

## [1.5.2] - 2026-12-04

This release updates the vendored `marked` to 18.3.0 and Mermaid to 12.4.0. It also stops a false broken-link report for indented code inside a block quote, and it corrects what the docs say `sandboxHtml` protects. It changes no action input or config key. The only new file in a built site is Mermaid's third-party notice, which ships beside its license on a site with a diagram, so this is a patch release. No workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.5.2` tag points to.

### Changed

- **`marked` is now 18.3.0 and Mermaid is now 12.4.0.** The vendored Markdown library moves up from 18.2.1. Upstream removes a quadratic scan on runs of adjacent inline links, so a file with many of them renders faster, and it now checks own properties on renderer extensions. The vendored Mermaid tiny build moves up from 12.3.0. It fixes layout bugs and registers two new layout engines, `grid` and `layered`, beside the `dagre` and `swimlane` layouts it already had. The `layered` engine is code ported from Pele and carries its own MIT notice, so the build now ships that notice as `THIRD_PARTY_NOTICES-mermaid` beside `LICENSE-mermaid`, copied byte for byte from the tarball. A site gets the library with both files or with none. The generator stops when its viewer has the library without either file and the site has a diagram, the demo build checks before it writes anything, and the demo workflow and the browser checks fail if the notice is missing. The Mermaid file grows from 2.85 MB to 3.07 MB, which a site downloads only when a page has a diagram. The 71 Markdown files tracked in this repository produce the same `marked` HTML as before.
- **A link in indented code inside a block quote is no longer reported.** With `marked` 18.3.0 a quoted list item, a bare `>` line and then `>       [manual](guide.md)` render the last line as literal code, but the generator measured the indent before the quote marker, so it listed `guide.md` as a broken link and put the line in search as prose. The scan now counts indentation from inside the quote, with tabs expanded first, and a bare `>` ends the paragraph as it does in `marked`. Quoted lists also keep their own content column, so text that continues a quoted list item still counts, and that column ends with the quote. A quote that opens under a paragraph ends it, so `Intro` and then `>     [probe](missing.md)` is code, at any depth of quotes. Text after a bare `>` inside a list item stays in the item, so `---` under it is a thematic break and not a heading.

### Documentation

- Clarified the scope of `sandboxHtml`. It contains HTML shown inside the viewer only. The New tab and Raw links and a file's own address run HTML, XHTML, SVG and XML files on the site's origin, so exclude those files when you do not trust them. `SECURITY.md` and the README FAQ now say so.

## [1.5.1] - 2026-12-03

This release fixes links to hand-written anchors in Markdown documents. It changes no action input, config key or generated file, so it is a patch release. No workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.5.1` tag points to.

### Fixed

- **A link to a hand-written anchor lands on it.** A Markdown link such as `notes.md#entry-2` or `#entry-2`, pointing at `<a id="entry-2">` or `<a name="entry-2">`, opened the file and stayed at the top. Every fragment in a document link gets the heading prefix, so the viewer looked for `h-entry-2`, which only a heading has. It now falls back to an element inside the rendered document whose id or name matches. A heading with the same id still wins, and an id that only a viewer element has is not a target.

## [1.5.0] - 2026-12-01

This release puts the text of Markdown files in search, gives CSV charts more aggregations, sorting and keyboard points, lets the map color files by their last change, and loads the demo's Mermaid library only on a page with a diagram. It adds two reader settings, `rp.map.color` and `rp.map.scale`, and changes no action input or config key, so it is a minor release. No workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.5.0` tag points to. The search index under `_viewer/search/` now holds the paragraphs, list items and table rows of published Markdown files, not only their headings. That text is already readable on the site, and the index publishes nothing that is not. The index grows with it: on prose-heavy Markdown it is about as large as the Markdown before compression, within the same caps of 256 KB per file and 20 MB per site, and `"search": false` still turns it off.

### Added

- **Color the map by age, and choose how area works.** A toolbar above the map has two choices. Color is the file type, as before, or the last change, which gives each file one of five steps from Oldest to Newest. A step holds about a fifth of the folder's files ranked by their last change, so one very old file does not flatten the scale, and the legend names each step with its dates and file count. Area is the square root of the size, as before, or the actual size. Both are reader settings, `rp.map.color` and `rp.map.scale`, so the viewer remembers them, they are checked when read from browser storage, and Reset to defaults clears them, but their buttons are in the toolbar and not in the Settings popover. The age shows in words too: in each cell's name, in the details line and in the table, which keeps its Updated column on a phone while the map is colored by age. The five steps use new tokens, `--age-1` to `--age-5`, that keep 3 to 1 against the page in both themes, with labels at 4.5 to 1. It adds no config key and no generated file.
- **More control over CSV charts.** The aggregation picker now offers Average, Minimum and Maximum beside Sum and Count of rows. The Other group is worked out from the rows of the categories it holds, so its average is the average of those rows and not an average of averages. Bar charts get a Sort by value button, which puts bars largest first with Other last, and a second press returns to file order. The plot is one Tab stop. Left, Right, Home and End move a ring between bars or points, and a polite status line reads the label, the value and the position, such as "Offices: 149,950, 1 of 5". Left and Right on the plot never step files. A line with more points than the chart is wide, and never more than 2,000, is reduced to the lowest and highest point of each run. The note says how many points are shown, and the hover and spoken value of a kept point say which run it stands for, for example "highest of 10 points, 2020-01-01 to 2020-01-10". The chart gains an axis line in the muted text color, and its choices stay in the view, so it adds no setting and no config key. Checks measure chart text at 4.5 to 1 and marks, axes and focus rings at 3 to 1 in both themes, and a hostile-text check runs through every picker choice, sorting, the keys and the announcements.
- **Markdown text in search.** The search index now holds the paragraphs, list items and table rows of published Markdown files beside their headings, so Find and the search page match words in the body of a document. Code blocks and Mermaid diagrams stay out, and so does a passage that repeats in more than five files, such as a footer. A text result shows about 160 characters around the first match with the words marked, and opening it goes to that paragraph, list item or table row, which gets a tint and the words marked. Each file shows its best passage and says how many more of its passages match. File name and path matches still rank first, and a heading outranks a passage that matches as well. The index stays under `_viewer/search/`, listed in `outputs.search`, and keeps shard version 1: passage rows are new row kinds that a viewer from 1.4.0 skips. `"search": false` still writes no index at all. The caps stay at 256 KB per file and 20 MB per site, a file's headings fill its budget before its text, and a cap that is hit warns in the run summary, which now counts passages and the repeated ones left out. On prose-heavy Markdown the index is about as large as the Markdown before compression and about a third of it gzipped. [Decision 0002 (search index size)](docs/internal/decisions/0002-search-index-size.md) records why.
- **A passage in the link.** A text result's link ends in `&ps=` and the passage's first words, after the heading anchor, or after an empty anchor for text above the first heading, as in `#/p/file.md#?hl=words&ps=first%20words`.
- **A check that the demo fetches Mermaid lazily.** The browser runner records every request and response for the library. A check fails unless the page holds no copy of it, the first page, which has no diagram, asked for none, a later page got it from the site with a 200, and its license is served beside it. The demo workflow also fails if the build did not write the library and its license beside the page.

### Changed

- **The demo loads Mermaid only for a page with a diagram.** The demo page no longer carries the 2.85 MB Mermaid library inside it. The demo build publishes the library and `LICENSE-mermaid` at `_viewer/vendor/` beside the page, the same fixed URL an ordinary site serves them from, and the viewer fetches the library on the first page that has a diagram. The demo page drops from 3,269 KB to 478 KB. The demo opened straight from disk cannot fetch the library, so its diagram shows its source with a note there; serve the folder to see it drawn. Published sites are unchanged.
- **The viewer no longer reads a library from the page.** The demo's boot-time swap that took an inert copy of Mermaid from a `<script type="text/plain">` element is gone, along with `MERMAID_INLINE`. The library now comes only from its URL, on the demo as on every site, so no element in the page can stand in for it.

### Fixed

- **The run summary no longer says the search index holds no code.** It now says code blocks are left out, as the security notes and the setup page do, because unusual nesting of quotes, lists and fences can still let a few lines of code in as prose.

## [1.4.0] - 2026-11-30

This release adds keyboard and screen-reader support, heading search, CSV charts, a repository map and Mermaid diagrams. It adds one optional config key, `search`, and changes no action input or existing key, so it is a minor release. No workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.4.0` tag points to.

### Added

- **A `search` config key.** `"search": false` in `.github/repo-pages.json` builds the site with no search index. The build writes no `_viewer/search/` folder and no `outputs.search`, the run summary says in one line that the index is off, and Find matches file names, paths, descriptions and tags only. The key is optional and defaults to `true`, so no existing site changes, and a value that is not `true` or `false` stops the build. The setup page offers it as a switch, and the render check builds a repository both ways.
- **Charts for CSV files.** A CSV file with something to chart gets a Table and Chart switch beside its filter. The chart picks its columns from the values. A date, an ISO week such as `2026-W08` or a number on the X axis draws a line, and a category draws bars. The Y axis starts on the last number column that is not constant and is not an id. A file with no usable number column counts its rows per category that repeats. The reader can change the X axis, the Y axis and the aggregation, which is a sum or a count of rows. A last row labeled Total, Totals, Sum or Grand total is left out, with a note and a checkbox to include it. Hovering shows the value, a screen reader gets a text summary and a table of the plotted values, and the table view keeps its sort and filter. Numbers use a decimal point, so `1.234,56` reads as text. The chart draws inline SVG with no library, adds no setting and no config key, and shows 30 bars at most, with the rest grouped as Other.
- **A repository map.** `#/map` and `#/map/<folder>` draw the repository as nested rectangles, one for each file, colored by file type. Area is the square root of the size, so a large file does not hide small ones. It shows up to three levels, never draws a cell smaller than 24 by 16 pixels or more than 1,500 cells, and puts the files that do not fit in one "too small" strip. A folder cell zooms in, a file cell opens the file, and a breadcrumb goes back up. A details line gives the path, size, share, type and last change, and a table under the map lists the folder's contents by true size. The map is one Tab stop with arrow keys, and every cell is a link with a name. Open it from the "Map" card on the home page or the "Map" link in a folder page's header. It reads only data the site already has, so it adds no config key, no setting and no generated file.
- **A heading index for search.** The generator now writes the headings of published Markdown files, ATX and setext, to shards under `_viewer/search/`, and lists them under `outputs.search` in `site-data.json`. It is on by default, and the optional `search` config key turns it off. Each heading carries its line, its position in the file and its level. The index holds only the heading text of files that are already published, so an excluded, hidden or unpublished file adds nothing to it. A file is cut at 2000 headings or 256 KB and a site at 20 MB, the index never needs more than the 64 shards the viewer reads, and hitting any limit only warns in the run summary. The viewer does not use the index yet, so a reader sees no change.
- **Heading search in Find and on the search page.** The viewer loads the heading index the first time a reader opens Find or the search page, and merges heading matches into the results. File name and path matches still rank first. A heading result shows the file and the heading with the matched words marked, and opens the file at that heading, which gets a tint and the matched words marked. It adds no config key and no setting. If the index cannot load, a "Searching names only" note shows and name search is unchanged. Find announces how many files and headings it found.
- **A heading ordinal in the link.** A heading link can end in `?n=1&hl=words`, where `n` says which of the file's same-text headings it is and `hl` is the words to mark. Existing `#h-` links work as before.
- **Keyboard and screen-reader fixes.** "Skip to content" and "Skip to the file tree" are now the first two Tab stops. Each kind of page has one heading and a `main` landmark, and a route change is announced. The info and Referenced by popovers are dialogs that take focus and give it back. Buttons with a state say whether they are pressed, settings rows are named groups, and icons and code line numbers are hidden from screen readers. A Markdown image with no alt text gets its file name.
- **Keyboard checks.** `tests/run_keyboard_checks.mjs` presses real keys on the demo and runs on every pull request.
- **Checks in Firefox and WebKit.** `RP_BROWSER_ENGINE=firefox` or `webkit` runs every check runner in that Playwright engine. CI still runs Chromium.
- **A proxy and a positive control for the diagram network checks.** The browser and render checks now launch the browser through a local proxy that records every request for the fixtures' `rp-beacon.invalid` addresses from any browser process, instead of relying only on Playwright's routing. A frame sandboxed like the diagram frame but without its policy must reach the proxy, or the check fails as vacuous.
- **Real links in lists.** Rows in the New, Updated, Authors and History tabs, on the home and search pages and in folder-page tables are now links. Ctrl-click, Cmd-click and middle-click open them in a new tab, and Copy link works. Before, they opened only in place. Outline links work the same way, and open the section in a new tab.
- **A tab list for the sidebar tabs.** Left, Right, Home and End move between the Folders, New, Updated, Authors and History tabs, and Tab passes them in one stop. Screen readers hear which tab is selected.
- **Keyboard sorting for CSV tables.** Each column heading is a button, so Enter sorts it. Screen readers hear the sort order, and focus stays on the column after the table redraws.
- **Outline links move focus.** An outline link or an in-document anchor now moves focus to its heading, so the next Tab continues from there.
- **A Single-key shortcuts switch.** Settings > Appearance can turn off `/`, `?`, `[` and `t`, for readers whose speech input or assistive tools press keys by accident. Ctrl+K and Cmd+K always open Find. It is stored as `rp.keys.single`, and Reset turns it back on. `docs/settings-spec.md` has a table of every shortcut.
- **`t` moves to the file tree.** It opens the panel if it is hidden and focuses the tree's Tab stop.
- **Find works with a screen reader.** The palette is a modal dialog with a combobox and a list of options, so the highlighted result is announced. Tab stays inside it, and Esc or a click outside returns focus to where it was.
- **Arrow keys in the file tree.** The tree is now a single Tab stop that follows the WAI-ARIA tree pattern. Up and Down move between rows, Right and Left open, close and move between folder levels, and Home and End reach the ends. Enter opens a file and moves focus to the content, and Space opens it while keeping focus in the tree. Screen readers hear each row's name, level, position, open state and file count, and which row is the open page. Focus stays on the same row when the tree redraws, including after a Sort or filter change.
- **Mermaid diagrams.** A `mermaid` code block in Markdown is now drawn as a diagram by the vendored `@mermaid-js/tiny` 12.3.0, which loads on the first page that has a diagram. The diagram follows the document theme and redraws when it changes, and its source sits behind a Source toggle. Links inside a diagram are taken out. Mermaid runs in a sandboxed frame that can load nothing, and in the checks no known case fetched from another host. Mindmap, architecture and zenuml diagrams, and image shapes, show their source as not supported. Each diagram is shown as an image with alt text. A wide diagram keeps its size and scrolls sideways, opening on its middle. A Gantt chart fills the column, but is never narrower than 700 pixels. A diagram over 50,000 characters, with a style line over 500 characters or 5,000 characters of style lines, with more than 1,000 statements or nesting over 100 deep, drawn over 20,000 pixels in either direction, or slower than 8 seconds to lay out shows its source, and after a slow one the rest of the page does too, and one that fails shows its source and the parser's message.
- **The Mermaid library goes only where it is used.** The generator copies the 2.85 MB file and its license only into a site whose published Markdown may hold a Mermaid fence. The run summary says whether it was copied.
- **Diagram checks.** The browser checks cover drawing, the theme, the fallbacks, the locked settings, label sizes, sideways scroll, the layout timeout and a fixture for each known route by which a diagram could reach another host. The runners now count only requests that reach the network. The render check now records requests, opens a page with a diagram and one without, and builds two fixture repositories, one of them without the library.

### Changed

- **Left and Right step files only from the page or the content.** They used to fire from almost anywhere, including the settings dialog and popovers. They now do nothing in the tree, the tabs, menus, dialogs, header and panel buttons and form fields.
- **Space no longer opens a list row, and folder-page rows are no longer Tab stops.** List rows are links now, and Space does not follow a link. In a folder page, Tab reaches each name's link instead of the whole row, and a click anywhere on the row still opens it.
- **Enter on a folder row opens the folder page.** It used to open or close the folder, which left the keyboard with no way to reach the folder page from the tree. Space, Right and Left now open and close folders. Clicking works as before.
- **More headings are read.** A title underlined with `===` or `---`, a heading inside a list item or a block quote, and indented code are now read as `marked` renders them, and a byte order mark no longer hides front matter. A link under a setext heading now names that section in Referenced by.
- **`outputs` entries can be lists.** The viewer accepts one path or a list of paths, each a `.json` file under `_viewer/`. The refs file is unchanged.

### Fixed

- **Image-shape diagrams say "not supported" in Firefox and WebKit, the engine behind Safari.** The viewer recognized the blocked image by Chromium's wording, so Firefox and WebKit said the diagram could not be drawn. It now reads the `EncodingError` that every engine raises. No image was loaded in any engine, before or after.
- **Enter on a list link moves focus to the content in Firefox.** Firefox gives that click a `detail` of 1, so focus stayed on the page. An empty `pointerType` now counts as a keyboard click too.
- **The sidebar is no longer an extra Tab stop in Firefox.** Firefox made its scrolling container a stop before the tree, with no name. The tree is one Tab stop again.

- **The Find button has a name on a phone.** Its text is hidden below 860px, so a screen reader heard only "button". It now carries the label "Find files" at every width.
- **The search page's result count is spoken.** The page is redrawn on every keystroke, which replaced the count's own status element before a screen reader could read it. One status region in the page shell now takes the count after typing pauses for half a second.
- **A link inside a page's content moves focus to the content.** Following a link in a rendered Markdown file or a folder's README used to leave focus on the page body. It now goes to the content, as it does for the tree and the folder cards.
- **The phone drawer is a modal dialog.** While open it has the dialog role, `aria-modal` and the name "File browser", Tab and Shift+Tab stay inside it, and the page behind it is inert. Esc still closes it and returns focus to the button that opened it. The docked and floating panels on a wide window are unchanged.
- **The CSV filter's row count is a polite status.** A screen reader hears the new count as the filter changes.
- **The breadcrumb and the map have names.** The breadcrumb is a navigation landmark named "Folder path", and it is hidden when empty. The map's drawing container is a group named "Map of" and the folder.
- **Type badge labels are readable in the light theme.** The white label on the HTML and data badges measured 3.56 and 3.77 to 1, below the 4.5 to 1 that small text needs. The label is now `#111` on those two and stays white on the others, and in the dark theme it is `#111` on all six. The tree's geometry is unchanged.
- **Pressed buttons are readable in the dark theme.** The active segmented button, the active type filter and document footer buttons, and the primary buttons used white text on the dark accent, about 2.5 to 1. They now use the same label token as the badges, `#111` in dark and white in light.
- **A link under the second of two identical headings now lands on the second.** Referenced by and search results match the heading by its text first and use its position to choose between repeats. Before, Referenced by always landed on the first. `_viewer/refs.json` gains an optional `n` on each mention, which of the file's same-text headings it is. A raw HTML heading above them cannot shift it. That is an additive change, so the file's version stays 1.
- **Names that match an `Object.prototype` name.** A folder named `constructor`, a file named `toString` or an extension such as `.constructor` no longer reads a built-in as the file. The path lookups, the tree, the home page, the breadcrumb menu and the Authors tab were affected.
- **Files with `#` or `%` in their names open.** A name such as `notes#v2.txt` opened `notes`, or showed a missing file, and `literal%20.txt` became `literal .txt`. The tree, Find, Next, the lists and document links had this bug before this release. Every route now encodes each path segment, and the viewer splits a route before it decodes it.
- **An unstaged symlink no longer publishes an excluded file.** If the working tree held a symlink where the index recorded a regular file, the build followed it. It now leaves the file out and lists it in the run summary.
- **The demo build survives a heading like `__DATA__`.** The placeholders in the embedded page are filled in one pass.
- **A hidden panel no longer takes focus.** Tab used to move into the collapsed panel and the closed phone drawer, which could not be seen.
- **Focus no longer drops to the page.** Pressing Next kept focus only once, and closing the settings with the close button or the backdrop left focus nowhere. A disabled A+ or A− also dropped it. Each now keeps focus or moves it to a sensible neighbor.
- **Esc closes the phone drawer and the Browse panel, and returns focus.** Before, only the toggle or picking a file closed the drawer, and closing the Browse panel left focus behind.
- **Focus rings show everywhere.** Rings inside segmented buttons, the type filter, menus and the palette were clipped or matched the current item. Inputs and the width handle in forced-colors mode had none.

## [1.3.0] - 2026-11-29

This release adds a generated file to every site and changes no action input or config key, so it is a minor release. No workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.3.0` tag points to.

### Added

- **Referenced by.** A file that other documents on the site link to gets a "Referenced by" button in its header. The button works on every file type, so a PDF, a CSV or an image can say where it is used. It lists each referring document with the heading and sentence that hold the link, and each entry opens the document at that section. The generator collects the links from published Markdown, in Markdown syntax and as HTML `<a href>` and `<img src>`. It writes them to `_viewer/refs.json` and lists that file under a new `outputs` key in `site-data.json`. Links to unpublished files are never recorded, so an excluded file's name cannot appear. Each file lists at most 25 referring documents, and the button counts the rest.
- **A broken link report.** Each run's summary page now lists the links and images in published Markdown that point at files a reader cannot open, with the file and line of each. A link to a file that is not in the repository is broken. So is an image of a file the site does not publish, because the site cannot show it. A link to an unpublished file is not listed, because the viewer opens it on GitHub. A wrong-case path gets a suggestion. The report only warns, so the build never fails over a link. A local run prints the same list.

### Changed

- **Images in Markdown follow renames, like links do.** An image path now drops any `?query` or `#fragment` and follows the rename map, so an image moved in git still shows. The generator uses the same rules, so Referenced by agrees with what a reader sees.
- **DOMPurify is now 3.5.0.** The vendored sanitizer moves up from 3.4.18, and 3.4.x gets no further releases. The new version's security fixes and behavior changes cover `SAFE_FOR_TEMPLATES`, `IN_PLACE`, custom elements, hooks and DOM node input. repo-pages uses none of them, because the viewer passes a string with the default settings.

## [1.2.0] - 2026-11-24

This release changes what readers see, not how the action is set up. No action input or config key changed, so no workflow or `repo-pages.json` needs editing. A workflow on `@v1` gets it on its next rebuild. A workflow pinned to a commit gets it when the pin moves to the commit that the `v1.2.0` tag points to.

### Added

- **A setup page, at [projects.prisantlabs.com/repo-pages/setup](https://projects.prisantlabs.com/repo-pages/setup/).** It writes `.github/workflows/repo-pages.yml`, a `.github/repo-pages.json` when a default changes, and a Dependabot file for a pinned commit. It covers every action input, every config key and the common workflow choices, such as pull-request builds and a rebuild after a bot's workflow. It predicts the action's preflight with the action's own messages, and it classifies a pasted `git ls-files -s` with the generator's rules. It runs in the browser and sends nothing anywhere. It follows the latest release and names that release at the top of the page. A new check, `tests/run_setup_checks.mjs`, compares its rules with the generator, the preflight, the template and the sample on every pull request.

### Changed

- **The folder tree is tighter.** Default indentation is now `1rem` per level, down from `1.55rem`, and Compact is `0.7rem`, down from `1rem`. A file's type badge now sits in the same column as a folder icon, so turning on folder icons no longer pushes files to the right. A reader's saved indentation choice is kept, and a saved Custom value stays as it was. Only the sizes behind Default and Compact changed.
- **Document text size uses S, M, L and XL.** The Documents row in the settings is now labeled "Text size" and matches the other two text sizes. The sizes are 80%, 100%, 120% and 150%, and the doc footer's A− and A+ step through the same four. A saved size of 90%, 110% or 135% goes back to 100% until the reader picks S, M, L or XL.

### Fixed

- **Vertical guide lines are now visible.** They were drawn in the panel's border color, at about 1.2:1 contrast, which made the setting look broken. They now have their own color, at more than 2:1 in both themes.

## [1.1.0] - 2026-11-22

### Added

- **A `require-private-site` input.** Set it to `"true"` to publish only when the GitHub Pages site is private. The run stops before deploying if the site is public, or if GitHub does not say, whatever the repository's visibility. `allow-private-repository` does not override it. A value other than `"true"` or `"false"` stops the run, so a typo cannot turn it off. It replaces the guard step that some adopters wrote by hand.

### Changed

- **A private site publishes without a setting.** The action now checks whether the GitHub Pages site is public, not whether the repository is private. A private repository whose site is private, which needs GitHub Enterprise Cloud, now publishes. Before, it was refused unless `allow-private-repository` was `"true"`. A private repository whose site is public is still refused by default. If GitHub does not say whether the site is public, the action treats it as public. A repository with internal visibility counts as private, and the error messages say so.
- **`marked` is now 18.2.1.** Upstream fixes edge cases in block quotes, lazy lines, tabs, task items, link destinations in angle brackets and code spans inside link text. It also keeps trailing blank lines in fenced code. Every Markdown file in this repository renders to the same HTML as with 18.2.0, but a file that relies on one of those edge cases can render differently.

### Security

- **Hostile Markdown is even less able to slow a reader's tab.** `marked` 18.2.1 follows up the 18.1.3 fix. It closes a remaining case of quadratic parse time on runs of unmatched emphasis and strikethrough delimiters.

## [1.0.2] - 2026-11-20

### Added

- **A render check on an ordinary site.** `tests/run_render_check.mjs` opens a Markdown file on the site the action builds, which loads `marked` and DOMPurify by URL, unlike the demo. CI now fails if either library does not load or the file falls back to plain text. Before this, a wrong vendored file name passed every check while published sites lost rendered Markdown.

### Changed

- **`marked` is now 18.2.0.** The vendored Markdown library moves up from 18.1.2, taking in 18.1.3 as well. Upstream fixes edge cases in setext headings, emphasis, link labels and references, nested lists, and lazy lines after HTML blocks and tables. Every Markdown file in this repository renders exactly as it did before, but a file that relies on one of those edge cases can render differently.
- **DOMPurify is now 3.4.18.** The vendored sanitizer moves up from 3.4.17.

### Security

- **A quoted `"false"` no longer publishes hidden files.** Before this fix, `"includeHidden": "false"` in `.github/repo-pages.json` counted as on, because any non-empty string is true in Python, so tracked dotfiles were published. The generator now checks every documented config key's type before it selects files or touches the output folder. A wrong type stops the build with the file name and the key. Real `true` and `false` work as before. If your build now stops on this error, remove the quotes. If your config said `"includeHidden": "false"`, check your published site for dotfiles you did not mean to publish.
- **Hostile Markdown is less able to slow a reader's tab.** `marked` 18.1.3 removes a quadratic scan over unmatched emphasis delimiters.
- **DOMPurify hardening.** 3.4.18 fixes a direct property read in its clobbering check and drops several SVG attribute names from its element allow-list. Its `SAFE_FOR_TEMPLATES` and hook fixes do not affect repo-pages, which uses neither.

## [1.0.1] - 2026-11-06

### Changed

- **`marked` is now 18.1.2.** The vendored Markdown library moves up from 18.0.14. Upstream fixes edge cases in lists, block quotes, emphasis, link destinations and HTML blocks, and parsing is faster. Every Markdown file in this repository renders exactly as it did before, but a file that relies on one of those edge cases can render differently.

### Security

- **Hostile Markdown is less able to slow a reader's tab.** `marked` 18.1.0 fixes cubic backtracking on Unicode whitespace in a link destination. No published advisory covers this. DOMPurify still sanitizes everything `marked` produces.

## [1.0.0] - 2026-11-05

### Added

- **The viewer.** It is one static HTML file with views for Markdown, HTML, CSV, JSON, YAML, code, images and PDF. It also has a folder tree, commit-based tabs, breadcrumb menus, a jump list and a command palette.
- **The generator.** `generator/build_site.py` reads git history and writes the site, using only the Python standard library.
- **Reader settings in a popover.** Readers can set the theme and resize interface text and tree text separately. They can also turn on row stripes and open or closed folder icons, and change row density and tree sorting. Other settings choose the starting tab and the date range for New and Updated.
- **The Initech sample and demo.** `examples/build_demo.py` builds the real viewer and generator into one self-contained page.
- **Browser checks.** `tests/run_browser_checks.mjs` runs 64 settings behavior checks against a demo build or a live site.
- **A live demo that stays current.** `.github/workflows/demo.yml` tests the generator, builds the demo from the same commit and runs the browser checks. Pushes to `main` that pass are published to <https://projects.prisantlabs.com/repo-pages/>.
- **Project docs.** These cover features, settings, design and architecture, with third-party notices and agent instructions.
- **An MIT license.** The viewer and generator each carry the notice, because built sites and copies include those files without the rest of the repository. Full license texts for `marked` and DOMPurify now sit in `viewer/vendor/`.
- **Contributor and security guides.** `CONTRIBUTING.md`, `SECURITY.md`, issue forms and a pull request template.
- **Dependabot.** It reports new versions of the workflow actions and the vendored libraries.
- **A GitHub Action.** `prisant-labs/repo-pages@v1` builds a repository with full history and deploys it to GitHub Pages. Adopters add one workflow file, `templates/repo-pages.yml`, and copy nothing.
- **Checks before publishing.** The action refuses a private repository unless `allow-private-repository` is `true`. Its errors say exactly what to change when Pages is off or set to a branch, or when `id-token: write` is missing.
- **A list of what went public.** Each run's summary page shows the published files and the author names.
- **A build-only mode.** Setting `deploy` to `false` builds without publishing.
- **An agent prompt in the README.** It installs the action, and it first stops to show what would go public.

### Changed

- **A fuller README.** It now has badges, a screenshot, a table of contents, status and maintainer sections, and complete publishing steps.
- **The config moved to `.github/repo-pages.json`.** The generator still reads `.github/site/config.json` when the new file is absent.
- **The generator takes `--viewer`,** so the viewer can live outside the repository being published.
- **The browser check runner takes a route,** so it can run on any built site.
- **One name everywhere.** The default page title is now "Repo Pages", and docs, sample content and tags say repo-pages instead of "repo browser". Storage keys moved from the `rb.` prefix to `rp.`, so settings saved in a browser reset once.
- **Sort reaches menus and folder pages.** Under Recently updated, breadcrumb menus and folder pages now use the tree's order. An open folder page re-sorts as soon as the setting changes.
- **Date options have shorter labels.** New and Updated show now offers 7d, 30d and 90d, so the row stays on one line. Tooltips spell out each window.
- **The demo is marked `noindex` until launch,** which matches the projects hub.
- **Every pull request now runs the checks,** including docs-only ones.

### Security

- **DOMPurify is now 3.4.17.** This version patches GHSA-cg2g-xh64-v4q7, GHSA-mrv2-3pqr-j5jr and GHSA-c6gr-qvv4-5v3f. The viewer calls DOMPurify with its default string output and no hooks, which appears to avoid the affected modes.

### Fixed

- **Search palette rows follow Interface text.** Result names, paths and headings now grow with the rest of the palette.
- **Interface badges follow Interface text.** Type badges in the header row, menus and palette now grow with it. Badges on pages stay the same size.
- **The guide line follows the chevron in every indent mode.** Compact and Custom now use the same formula as Default, and each level moves right by exactly the chosen indent.
- **Start on tab stays on one line** at default text size in the default panel width.
- **Stripes restart at each group.** Every commit and author group now opens on the same shade.
- **The generator no longer publishes through symlinks.** It copied a tracked symlink's target into the site, even when that target was outside the repository. It now skips symlinks and submodules.
