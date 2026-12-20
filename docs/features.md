---
description: What the repo-pages viewer and generator do today, what is deliberately not built yet, and the design rules that keep the viewer maintainable.
tags: [features, viewer, generator, status, repo-pages]
---

# Features

This list describes [viewer/index.html](../viewer/index.html) and [generator/build_site.py](../generator/build_site.py) as they are now. Change it in the same branch as the code.

## Built

### Layout and navigation

- A docked sidebar that collapses with `[` and resizes from 200 to 550px, with the width remembered.
- A floating Browse panel when the sidebar is collapsed. It is the same element as the docked panel, so the two cannot drift.
- A slide-in drawer on phones that closes after a pick.
- Tabs for Folders, New, Updated, Authors and History. Updated groups files by commit.
- A type filter, a name filter, and Expand and Collapse links.
- Breadcrumb menus that list each folder's folders and files.
- Previous and next arrows, a counter such as "3 / 6", and a jump list. The Left and Right arrow keys step through files while focus is on the page or in the content, and `?` opens the list.
- Folder pages, a home page with recent lists, a command palette (`/` or Cmd+K) and a search page.
- Thin scrollbars in theme colors.

### Reading

- Markdown rendered with vendored `marked`, with every result passed through vendored DOMPurify. If the library cannot load, or throws on a file, the file shows as plain text instead of a blank page.
- Mermaid diagrams in Markdown, drawn with the vendored `@mermaid-js/tiny` build, which loads on the first page that has a diagram. A diagram follows the document theme and redraws when the theme changes, and its source sits behind a Source toggle. Links inside a diagram are taken out. Mindmap, architecture and zenuml diagrams show their source as not supported, as does an image shape, because the diagram frame cannot load its image. A diagram is shown as an image with alt text, so its text cannot be selected or found with the browser's search, and Mermaid tooltips and click actions do nothing. A diagram wider than the column keeps its size and scrolls sideways, opening on its middle, and its box is then a named Tab stop. A Gantt chart fills the column, and is never narrower than 700 pixels, so on a phone it scrolls. A diagram over 50,000 characters, one with a style line over 500 characters or 5,000 characters of style lines, one with more than 1,000 statements or blocks nested more than 100 deep, one that would be drawn over 20,000 pixels across or down, or one that takes over 8 seconds to lay out shows its source, and after one such timeout the page's remaining diagrams show their source too, and a diagram that fails to parse shows its source and the parser's message.
- Front matter `description` and `tags`, shown under the title and fed to search.
- Find and the search page also match the headings and text of Markdown files: paragraphs, list items and table rows, but not code blocks or diagrams. A heading result shows the file and the heading, and a text result shows about 160 characters of the passage around the first match, both with the matched words marked. Opening one goes to that heading or passage in the file, which gets a tint and the words marked. Names and paths rank first, then headings, which outrank a passage that matches as well. Each file shows its three best headings and its best passage, which says how many more passages in the file match. A file whose heading matches at least as well as its best passage shows the heading alone, with that count. The index loads the first time a reader opens Find or the search page, not when the site opens. If it cannot load, a note says "Searching names only" and name search works as before. A site built with `"search": false` in its config has no index, so it always searches names only. A heading that appears twice in a file lands on the right one.
- An "On this page" outline, which hides when the page is 740px wide or less beside the file panel and a docked Settings panel, and reader controls for text size, width and document theme.
- Views for CSV (sortable and filterable, with a chart), code, JSON, YAML, images, PDF and HTML, with download cards for other types.
- Paired notes, in `hide` and `sidebar` modes.
- A Table and Chart switch on CSV files. The chart picks its columns from the values: a date, ISO week or number on the X axis draws a line, a category draws bars, and the Y axis starts on the last number column that varies. A file with no number column counts rows per category. The reader can change the X axis, the Y axis and how rows combine: sum, average, minimum, maximum or a count of rows. A Sort by value button on bar charts puts the bars largest first, with Other last, and pressing it again restores file order. A last row labeled Total, Totals, Sum or Grand total is left out with a note, and a checkbox brings it back. Numbers must use a decimal point, and a column where fewer than 90 percent of the filled cells are numbers or dates counts as text. The chart shows 30 bars at most and groups the rest as Other, and it reduces a line with more points than the chart is wide, and never more than 2,000, to the lowest and highest point of each run, with a note that says so. The hover and spoken value of a kept point name its run. The choices live in the view and reset when the reader opens another file. It is drawn in inline SVG with a text summary and a table of the plotted values for screen readers. The chart is part of the file view and has no setting.
- GitHub, Raw and History links, a last-commit stamp, a "Built from" line and a data load error banner.
- A "Referenced by" button on any file that other documents on the site link to, including a PDF, a CSV or an image. It lists each referring document with the section and sentence that hold the link, and each entry opens that section. The generator collects the links from Markdown, both Markdown syntax and HTML `<a href>` and `<img src>`.

### Map

- A "Map" route draws the repository as nested rectangles, one for each file, sized by its bytes. Open it from the "Map" card on the home page or the "Map" link in a folder page's header. `#/map` is the whole repository and `#/map/<folder>` is one folder.
- It shows up to three levels at a time: the folder's children, their children, and theirs. A folder with room has a name strip with its children inside. A folder with no room, and any folder at the third level, is one cell that says its file count and size when it is large enough. Selecting a folder cell zooms in, and the breadcrumb above the map goes back up. Selecting a file cell opens the file.
- A cell is never drawn smaller than 24 by 16 pixels, and at most 1,500 cells are drawn, counting folder strips and the "too small" cell. Only the files that would draw smaller after the layout, and any past the cap, share one "N files too small" cell in a strip along the bottom of their folder. The strip is at most a quarter of the folder's height, so its area is not to scale. Files of about the same size are laid out as a grid when that is what fits. In a zoomed folder, selecting the strip zooms into that folder. At the top level of the map it is a button that moves focus to the table. A cell's name always holds its full path, size and type, even when the text on it is cut short. The map is drawn again, after a short pause, when the window width changes, and focus stays on the same cell, or moves to the nearest one if that cell is no longer drawn.
- A toolbar above the map has two choices, and the viewer remembers both. Color is either "File type", the default, or "Last change". Area is either "Square root", the default, or "Actual size". A change applies at once, is announced, and leaves focus on the button. Both are in the reader settings and in Reset, but their buttons are in the toolbar, not in the Settings popover.
- File type color uses the same six colors as the type badges, and a legend names them.
- Last change color gives each file one of five steps, from Oldest to Newest. A step holds about a fifth of the folder's files, ranked by the date of their last change, so one very old file does not flatten the scale. Files that changed at the same moment share a step, so a folder with fewer than five distinct dates shows fewer steps. A file with no date has its own gray. The legend names each step with the dates it spans and the number of files in it. The details line, the cell's name and the table also give the age in words, and a phone keeps the table's Updated column while the map is colored by age.
- Square root area makes one large file unable to hide the small ones. Actual size makes the area follow the bytes, so a large file can hide small ones, and the files that come out too small to draw go into the "too small" cell as before. In both, a folder's area is the sum of its files' areas, and the details line and the table show true sizes and true shares.
- A details line under the map gives the path, size, share of the folder, type and last change of the cell under the pointer or with focus.
- A "Contents by size" table sits under the map. It lists the folder's children, largest first, with type, true size, share and last change. It is the way to reach every item without the map. It holds the largest 500 rows and says how many it leaves out, and "Show all" lists every one. Files inside a child folder are reached by opening that folder's row.
- The map is one Tab stop. Right and Down move to the next cell in layout order, Left and Up to the previous one, and Home and End reach the ends. Layout order is the order the map is built in, each folder strip followed by its children, so it is not always the order across the screen. The cell that gets focus scrolls into view. Enter opens a file or zooms into a folder. Every cell is a link, or for the "too small" cell at the top level a button, named with its path, size and type.
- It reads only fields the data file already has, so it needs no generator change and no config key. The two toolbar choices are reader settings that live in the browser.

### Keyboard and screen readers

- "Skip to content" and "Skip to the file tree" are the first two Tab stops.
- The file tree is a WAI-ARIA tree with one Tab stop. Up and Down move between rows, and Home and End reach the first and last rows. Right opens a folder or moves into it. Left closes a folder or moves to its parent.
- Enter opens a file or a folder page and moves focus to the content. Space opens a file and keeps focus on its row. Space also opens or closes a folder.
- Each tree row is named by its file or folder name, and a folder's file count is its description. The open file or folder is marked as the current page. Focus stays on the same row when the tree is rebuilt.
- The sidebar tabs are a tab list with one Tab stop. Left and Right move between tabs, and Home and End reach the first and last.
- Rows in the New, Updated, Authors and History lists, on the home and search pages, and in folder-page tables are real links. Ctrl-click, Cmd-click and middle-click open them in a new tab, and Copy link works.
- Each sortable CSV column heading is a button. Enter sorts, and screen readers hear the sort order.
- The CSV Table and Chart switch is two buttons that report whether they are pressed. The chart has a text summary and a table of its values, and the pickers are native selects. Left and Right in them do not step files. The plot is one Tab stop with a name. Left, Right, Home and End move a ring between its bars or points, and a polite status line reads the label, the value and the position. Left and Right there never step files. The Sort by value button reports whether it is pressed.
- Find is a modal dialog with a combobox and a list of options, and screen readers hear the highlighted result. Tab stays inside, and Esc returns focus to where it was.
- `t` moves to the file tree from anywhere outside a text field, opening the panel if it is hidden.
- A Single-key shortcuts switch in Settings turns off `/`, `?`, `[` and `t`. Ctrl+K and Cmd+K always open Find.
- An outline link or an in-document anchor moves focus to its heading. Outline links carry the section's address, so they open in a new tab too.
- A link to a hand-written anchor, such as `<a id="entry-2">` or `<a name="entry-2">`, lands on that anchor, from inside the document or from another file. A heading with the same id wins, and only an anchor inside the rendered document counts.
- A hidden panel, whether collapsed or a closed phone drawer, takes no focus. Opening the drawer moves focus into it, and Esc closes it and returns focus. While open, the drawer is a modal dialog: Tab stays inside it and the page behind it is inert.
- The info and Referenced by popovers are dialogs. Focus moves in when one opens, and Esc or a Tab past either end closes it and returns focus to its button.
- Next and Previous keep focus as the page changes. A choice in a breadcrumb or jump menu, or in Referenced by, moves focus to the content.
- Each map cell is a link named with its path, size and type. The map is one Tab stop with arrow keys, and Left and Right step cells there, never files.
- Each kind of page has one `h1`, the page has a `main` landmark, and a route change is announced. Toasts are announced, and error banners are alerts.
- Buttons that show a state say whether they are pressed, settings rows are named groups, and icons are hidden from screen readers.
- Focus rings stay visible inside clipping containers, on pressed buttons, and in forced-colors mode.

### Reader settings

The gear opens Settings in a panel beside the file panel, so a reader can change a setting and watch it act. The panel stays open from file to file, and a Dock button moves it to the other side of the file panel. In a narrow window or on a phone, Settings opens as a popover with the same three tabs. Each tab says which parts of the window it changes. [settings-spec.md](settings-spec.md) has every value and default.

| Tab | Settings |
|---|---|
| General | Theme (Light, Dark or System), Interface text, Single-key shortcuts |
| Sidebar | Quick look (Tidy, Balanced or Detailed, which set five settings at once), Tree text, Folder indentation, Row density, Sort, Vertical guide lines, Alternating row colors, Folder icons, File type badges, Item counts on folders, Wrap long names, Reveal the open file, Start on tab, New and Updated show |
| Documents | Text size (A−, A+ and the percent), Width, Doc theme |

General and Sidebar hold their settings in groups, each drawn as a card that opens and closes from its header. A closed group's header lists its current values on one line, such as "Text M · Default indent · Default rows", so a reader can check a group without opening it. The viewer remembers which groups the reader closed. Documents has one group, so it shows its settings with no header. Theme, Doc theme, Width and Sort show a small icon beside each option's word. On/off settings sit one per line, with their sub-options directly under them while they are on. A dot marks every setting that differs from its default, on its row, its group header and its tab, and a screen reader hears "changed". A changed group's header offers Reset, which restores only that group. A tab with no group headers, such as Documents, offers "Reset Documents (N)" in the footer while N of its settings differ. "Reset all" restores every setting and leaves the dock side and the closed groups as they were. Quick look has three buttons, Tidy, Balanced and Detailed, that each set five Sidebar settings at once, and the look that matches is shown pressed. When none matches, the hint reads "Your own mix".

### Publishing a repository

- A GitHub Action that publishes any repository from one workflow file, with checks before it publishes and a list of what went public. The same summary lists the broken links and images in published Markdown, with file and line, and never fails the build over them.
- A [setup page](https://projects.prisantlabs.com/repo-pages/setup/) that writes the workflow and config files from a form. It runs in the browser, sends nothing anywhere, and remembers only its theme and tab. A link ending in `#preset=<id>`, such as `setup/#preset=docs`, opens it on one of its presets. A check compares its rules with the code on every pull request.
- Versioned releases, with a major tag that adopters can follow.

### Build and checks

- A generator with its own tests, and a rename map that makes links in docs and old `#/p/` links follow renames.
- Hash routes in the form `#/p/path`, `#/f/folder` and `#/search?q=`. Each path segment is percent-encoded, so a name with `#`, `%`, `?` or a space opens. A heading link looks like `#/p/path#h-slug?n=1&hl=words`, where `n` says which of the file's same-text headings it is, counted from 0, and `hl` is the words to mark. A heading inside a closed `<details>` opens it.
- A one-page demo built from the real viewer and generator, published at `/repo-pages/demo/`. Its demo bar has a "Take the tour" button that opens First day at Initech, a guided tour of six stops, an optional extra-credit stop and a last card. The tour never opens by itself, outlines the real control each stop names, and clicks nothing for the reader. `examples/tour.json` lists the stops, and the build fails if a stop names a file the sample lacks.
- A landing page at `/repo-pages/`, built from the README's opening, the latest release and pictures taken from the demo at build time. It forwards old demo links such as `#/p/README.md` to the demo.
- Tour checks that open the demo's guided tour and an ordinary build, and prove that only the demo has a tour, that its focus, address and outline are right at every stop, and that a Markdown page cannot imitate an outlined control.
- Browser checks for settings behavior, Referenced by, the search index, the map, the CSV chart and Mermaid diagrams, which the runner counts on every run. One of them renders every Markdown file with `marked` and fails if the generator's links differ from the rendered ones.
- A workflow that runs the tests and checks on every relevant change, and publishes the demo from `main`.

## Not built yet

- Row hover actions, more quick-link chips and a home page fragment.
- Notes modes `overlay` and `page`, and the `nav=` and `notes=` URL parameters.
- Share with a direct-file link. Share copies the current URL today.
- Mindmap and architecture diagrams, which the tiny Mermaid build leaves out, and a way to open a wide diagram larger.
- Full-text search of CSV rows and code. Search covers names, paths, descriptions, tags, and the headings and text of Markdown files, but not CSV files, code files or code blocks.
- `404.html` recovery of old paths and split data files.
- An automated hash test for the vendored libraries. The hashes are recorded in [viewer/vendor/README.md](../viewer/vendor/README.md).
- A check that opens one file of each type and fails on a console error. The browser checks cover settings, search, Referenced by, CSV charts and the map, but not every file type.

[settings-spec.md](settings-spec.md#known-gaps) records any known gaps in what is built. [ideas.md](ideas.md) lists other features worth considering.

## Design rules

| Rule | Why |
|---|---|
| Never keep two renderers of the same panel | Copies drift, so the Browse panel reuses the docked panel element |
| Use one SVG sprite, and render lists over 200 rows on scroll | The page stays small on large repositories |
| Use real buttons and links, and give every control a name and a state | The viewer works with a keyboard and a screen reader |
| Close the phone drawer after a pick | The page stays visible |
| Generate key tables from the key registry where possible | Docs stay in step with the code |
| Validate everything read from browser storage | A bad stored value must not break the layout |
| Never link a URL that changes state | A link must be safe to follow |
| Build with full git history | A shallow clone misreports authors and dates |
