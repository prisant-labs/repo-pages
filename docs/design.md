---
description: Visual design for the viewer's reader settings - screenshots, the Settings panel's contents and copy, tree geometry formulas, stripe and icon details, color tokens and the full type scale.
tags: [repo-pages, design, sidebar, settings-panel, tree-geometry, tokens, type-scale, folder-icons, alternating-rows, screenshots]
---

# Sidebar display settings: design

This document holds the measurements, colors and exact wording. [settings-spec.md](settings-spec.md) holds the behavior. All sizes below are in the units the viewer uses. The viewer's root font size is 115%, which makes `1rem` equal 18.4px in the screenshots. If your root size differs, `rem` values scale with it and `px` values do not.

The screenshots use the Initech sample repo, with the demo's bar dismissed. They were retaken on 2026-12-16, with the docked Settings panel.

## Focus rings

- **The default ring** is 2px of `--accent` with a 1px offset. Every ring needs at least 3 to 1 contrast with what it is drawn on, in both themes, and `tests/run_keyboard_checks.mjs` measures it.
- **Inside a clipping container**, the ring is drawn inside the control instead, with a -2px offset. This covers segmented buttons, the type filter, menu items and the palette input, whose containers have `overflow: hidden`. It also covers the CSV column buttons, which fill their sticky header cells inside a scrolling box.
- **On a pressed button** whose background is `--accent`, the inset ring uses `--surface`, so it does not vanish into the button.
- **Menu items** show the ring on focus. The current item keeps its tint and has no ring, so the two never look the same.
- **Text inputs** show the outset ring as well as their accent border.
- **The width handle** shows a 2px accent stripe on focus. In forced-colors mode the stripe disappears, so the handle draws a `Highlight` outline instead.
- **After a pointer press** in Settings, on the gear or in the doc footer, the focused button has no ring until the next key press. A `pointerdown` inside `#settingsDialog`, on `#settingsBtn` or inside a doc footer the viewer built (kept by reference, never found by class) adds the class `pointer-pressed` to the root, and any `keydown` removes it. While the class is set, `button:focus-visible` in those places has `outline: none`. Settings opened with a mouse therefore shows no ring on its selected tab, and closing it with a mouse shows none on the gear. Every other ring, and every ring after a key press, is unchanged.

## Screenshots

### The sidebar at default settings

The gear is at the lower left and the light/dark button at the lower right. Stripes and folder icons are off until a reader turns them on.

![Viewer at default settings](screenshots/01-defaults-closed.png)

### The docked Settings panel

In a 1440px window, Settings docks left of the file panel and leaves a 780px page area.

![Settings docked left of the file panel, on the General tab, with Theme set to Light so the Look group shows its dot and Reset](screenshots/02-settings-docked.png)

| Sidebar tab, with Quick look, groups as cards, and dots on changed settings | Documents tab, with no group header |
|---|---|
| ![Sidebar tab](screenshots/03-settings-sidebar-suboptions.png) | ![Documents tab](screenshots/04-settings-documents.png) |

### Stripes and folder icons

| Full row, Medium, Filled, Accent (light) | The same in dark | From indent, Subtle, Outline, Muted |
|---|---|---|
| ![Light tree](screenshots/05-tree-stripes-icons-light.png) | ![Dark tree](screenshots/06-tree-stripes-icons-dark.png) | ![Variant tree](screenshots/07-tree-from-indent-subtle-outline-muted.png) |

### XL text with wrapped names

Interface text and Tree text are both at XL. Option rows and tabs fit, names wrap, and the document text has not changed size.

![XL text](screenshots/08-xl-text-wrapped-names.png)

### Phone width

At 375px wide Settings opens as the popover, which stays inside the drawer, and the page does not scroll sideways.

![Phone width](screenshots/09-phone-375.png)

## Settings contents, tab by tab

Use this wording exactly. Both forms of Settings, docked and popover, hold the same tabs and rows.

### Tab introductions

Each tab opens with a sentence, the word "Changes:" with the parts of the window it changes, and a window map with those parts lit.

| Tab | Sentence | Changes |
|---|---|---|
| General | The interface as a whole: its colors, the size of panel text, and single-key shortcuts. | Whole window |
| Sidebar | The file panel: the folder tree, and the New, Updated, Authors and History lists. Each change shows as you make it. | Folder tree, Lists |
| Documents | How rendered Markdown reads. These match the Text, Width and Doc theme controls at the foot of every document. | Documents |

The sentence's last two words stay together, so its last line never holds one word alone.

### Rows

A dash in the Hint column means the row has no hint. General and Sidebar hold their rows in groups, drawn as cards, and the first column names the tab and the group. Documents has one group, so it shows its rows with no group header.

| Tab and group | Label | Options, in order | Hint |
|---|---|---|---|
| General, Look | Theme | Light (sun icon), Dark (moon icon), System (monitor icon) | System follows your computer. The button beside the build stamp switches between light and dark. |
| General, Look | Interface text, with the percent at the right | S, M, L, XL (each has its percent as a tooltip) | Panels, header, menus and the doc footer. Document text has its own size, in the Documents tab. |
| General, Keyboard | Single-key shortcuts | Toggle | / finds files, ? lists the files in this folder, [ hides or shows the panel and t moves to the file tree. Ctrl+K and Cmd+K find files either way. |
| Sidebar, Quick look | Quick look (the label is read by screen readers only) | Tidy, Balanced, Detailed | The look's description, or "Your own mix", then "Each look sets five settings in the groups below, and each of them stays available on its own." |
| Sidebar, Text and spacing | Tree text, with the percent at the right | S, M, L, XL | The folder tree and the New, Updated, Authors and History lists. |
| Sidebar, Text and spacing | Folder indentation | Compact, Default, Custom | - |
| Sidebar, Text and spacing | Indentation, for Custom only | Number field with the unit `rem` | - |
| Sidebar, Text and spacing | Row density | Compact, Default, Comfortable | - |
| Sidebar, Lines and stripes | Vertical guide lines | Toggle | - |
| Sidebar, Lines and stripes | Alternating row colors | Toggle | - |
| Sidebar, Lines and stripes, sub-option | Stripes | Full row, From indent | - |
| Sidebar, Lines and stripes, sub-option | Strength | Subtle, Medium | - |
| Sidebar, Icons and badges | Folder icons | Toggle | A closed or open folder beside each folder name. |
| Sidebar, Icons and badges, sub-option | Style | Outline, Filled | - |
| Sidebar, Icons and badges, sub-option | Color | Muted, Accent | - |
| Sidebar, Icons and badges | File type badges | Toggle | - |
| Sidebar, Icons and badges | Item counts on folders | Toggle | - |
| Sidebar, Order and names | Sort | Name (lines icon), Recently updated (clock icon) | - |
| Sidebar, Order and names | Wrap long names | Toggle | - |
| Sidebar, Order and names | Reveal the open file | Toggle | Opens its folders and scrolls the tree to it. |
| Sidebar, Lists | Start on tab | Folders, New, Updated, Authors, History | The tab the panel opens on when you load the site. |
| Sidebar, Lists | New and Updated show | Latest, 7d, 30d, 90d | Latest is the last 40 commits. 7d is the last 7 days. |
| Documents | Text size | A−, A+, then the percent | - |
| Documents | Width | Narrow, Normal, Full, each with the footer's shape for it | - |
| Documents | Doc theme | Match (half-filled circle), Light (sun icon), Dark (moon icon) | - |

Icons appear only in those four rows, because the shape carries meaning there. Folder indentation, Row density and the on/off rows stay as words. An icon is 0.8rem at the interface text size, sits before the word, and is hidden from screen readers.

The footer holds "Reset all", aligned right. While a tab with no group headers has a changed setting, it also holds "Reset <tab name> (N)" at the left, as in [Changed settings](#changed-settings-and-reset-buttons).

## Settings layout

Settings is one column: a title band, the tabs, a scrolling body and a fixed footer. One element, `#settingsDialog`, holds it. It sits in `#settingsDock` while it is docked and in `#settingsBackdrop` as the popover, so the two forms cannot drift apart.

| Form | Values |
|---|---|
| Docked | `--settings-width` (360px) wide, the full height of the layout, with a 1px border on its right. It is a flex item beside the file panel, so the page area narrows. While the file panel is collapsed, the floating Browse panel starts 12px to its right |
| Popover | The position, width and height in the table below |

The title band holds an 18px gear, the word "Settings", the Dock button in the docked form only, and the close button. The Dock button reads "Dock right" or "Dock left", for the side it moves the panel to.

The three tabs share the width. A label never clips. In a popover too narrow for all three at XL interface text, "Documents" wraps to a second line.

The window map is 84 by 52 px and is hidden from screen readers, because the Changes list says the same. It draws Settings where it is now: left or right of the file panel, or over it.

### Settings groups

A group is a card: a 1px border in `--nav-border`, an 8px radius and the `--surface` fill. Its header is a button with a 12px chevron that points down while the group is open and right while it is closed. The title is 0.7rem and bold. The cards sit 0.6rem apart.

| Part | Values |
|---|---|
| Header | A button across the card, padded 0.4rem by 0.3rem. Its focus ring is inset, so the card's border does not clip it |
| Summary | 0.6rem in `--text-muted`, on the title's line when it fits and on the next line when it does not. It wraps and is never cut off, at any interface text size. It shows only while the group is closed |
| Body | A 1px rule under the header, then 0.55rem above and 0.7rem below the rows and 0.65rem at the sides, with 0.75rem between rows |
| One group | A tab with one group shows its rows with 0.75rem between them, and no card, rule or header |
| Quick look | The first group of the Sidebar. Three buttons in the same track and style as other options, with the pressed one in the selected style. Its closed summary is the pressed look's name, or "Your own mix" |

Options with an icon take their own width and share the spare room, so a long word such as "Recently updated" never forces a clip. In a track too narrow for one alone, the word wraps.

### Changed settings and Reset buttons

| Part | Values |
|---|---|
| Dot | A 6px circle in `--accent`, 0.35rem after the label, the group title or the tab name, centered on the text. It is a graphic with 3 to 1 contrast against the card (`--surface`) and the tinted panel (`--settings-bg`) in both themes, and the keyboard checks measure it. In forced-colors mode it takes `Highlight`. A visually hidden " (changed)" follows it, and it has no tooltip |
| Group Reset | In the group's header, after the button that opens the group. Text 0.6rem, bold, underlined, `--accent`, with a 0.1rem by 0.3rem padding. Its focus ring is inset. The header wraps, so where the opening button would get less than 7rem, Reset drops to a line of its own at the right |
| Footer | The footer is a wrapping flex row with a 0.2rem by 0.75rem gap. "Reset all" is 0.62rem in the muted color, pushed to the right. "Reset <tab name> (N)" is 0.62rem, bold, underlined and in `--accent`, at the left. Accent text on the tinted panel is 4.57 to 1 in light and 6.36 to 1 in dark, so the footer button needs no other color |
| Hidden state | The tab reset carries the `hidden` attribute, and the stylesheet keeps `display: none` for it, so it cannot show through a `display` rule |


### Settings colors

Settings has its own tokens in all three theme blocks, so it reads as a different panel from the file panel. Inside it, `--text-muted` and `--nav-border` take the Settings values.

| Token | Use | Light | Dark |
|---|---|---|---|
| `--settings-bg` | Panel background | `#edf1f9` | `#1e2125` |
| `--settings-band` | Title band | `#e1e9f8` | `#222933` |
| `--settings-line` | Borders | `#c9d3e6` | `#363d48` |
| `--settings-muted` | Muted text | `#5c5f66` | `#a4a4a4` |
| `--settings-off` | A switch that is off | `#7c828c` | `#7d828a` |

A selected option lays `--hover-accent` over `--surface`, not over the tint, because accent text on the tinted wash would fall under 4.5 to 1. The keyboard checks measure every text in each tab at 4.5 to 1, and the switches, the dots and the map's lit parts at 3 to 1, in both forms and both themes, with settings at their defaults and with settings changed.

| Part | Values |
|---|---|
| Popover position | `bottom: calc(0.5rem + 26px + 0.5rem)`, `left: 0.85rem`, so it sits above the gear |
| Popover width | `calc(var(--nav-width) - 1.7rem)`, which follows the resizable sidebar |
| Popover height | `calc(100% - 26px - 1.6rem)` of the file panel on every tab, so the tabs do not move under the pointer |
| Body | Padding `0.65rem 0.75rem 0.8rem`, gap `0.8rem`, scrolls vertically, `min-height: 0` so the column can shrink |
| Section label | Gains `margin-top: 0.15rem` |
| Toggle row | Label and switch on one line, with a `0.5rem` gap |
| Hint | Muted color, line height 1.4, `margin-top: -0.1rem` to sit close to its control |
| Value at the right of a label | Muted color, tabular numbers |
| Sub-option group | Column with gap `0.55rem`, `margin: -0.35rem 0 0 0.2rem`, `padding: 0.15rem 0 0.1rem 0.65rem`, and a 2px left border in the border color |
| Sub-option label | Muted color and smaller than a normal label |

### Option buttons

The option rows use flexbox rather than a fixed grid, so they can wrap at large text.

- The row wraps, with a `0.25rem` gap.
- Each button has `flex: 1 0 0`, `min-width: max-content`, `white-space: nowrap` and padding `0.3rem 0.4rem`.
- A row of five options, which is only Start on tab, adds the class `tight`. It has a `0.15rem` gap and no side padding, and each button has `flex: 1 1 auto`. This keeps the row on one line at default text size in the 300px panel, and the buttons share what is left over. In the popover the group cards take some of that width, so there the Settings body keeps `0.5rem` of side padding instead of `0.75rem`, a group's body keeps `0.4rem` instead of `0.65rem`, and the row has no gap. At the default 300px file panel that leaves 38px to spare in Windows fonts, against 33px before the cards. Linux fonts set the five labels wider, and the browser checks run on Linux in CI.
- The date buttons use short labels, `7d`, `30d` and `90d`, and spell out the window in their tooltips.
- Buttons are equal width while they fit. When they stop fitting, they wrap to a second line and keep their labels whole.
- The selected style is the existing one: accent border, accent text and the accent hover background.

The Documents Text size row is a stepper, not a set of options. It uses the same `indent-opt` buttons, with `flex: 0 0 auto` and `min-width: 2.6rem`, so A− and A+ keep their width and the percent follows them. The percent is `0.62rem` times the interface scale, in the muted color with tabular numbers, `0.2rem` after A+. A disabled button has `opacity: 0.4`, the plain surface and border, and no hover change, as in the doc footer.

## Footer and tabs

| Element | Values |
|---|---|
| Nav footer gap | `0.45rem`, up from `0.3rem` |
| Build stamp | `flex: 1` with an ellipsis when it does not fit |
| Nav tabs | A flex row in place of the five-column grid. Each tab has `flex: 1 1 auto`, `min-width: 0`, `white-space: nowrap`, an ellipsis as the fallback, and side padding `0.2rem` |

With the flex row, tabs take their width from their labels. All five fit at XL in the default 300px panel without clipping.

## Tree geometry

Four rules keep the tree aligned at every text size:

1. The guide line runs under the center of the chevron.
2. A file row's first item, its badge or else its name, starts where a folder row at the same depth draws its chevron. Folder icons on or off do not move it.
3. Everything that belongs to a row grows with `--tree-scale`.
4. One nesting level moves a row right by exactly the indent, in every indent mode.

| Value | Formula |
|---|---|
| Chevron size, `--tree-chev` | `13px × tree scale` |
| Folder icon size | `15px × tree scale` |
| Row left padding, `--tree-row-px` | `max(0, min(0.85rem, indent − 6.5px × tree scale))`. Indents below about 1.2rem shrink it, which includes Compact and Default |
| Row padding | `var(--tree-row-py) 0.85rem var(--tree-row-py) var(--tree-row-px)` |
| Chevron right margin | `0.3rem` |
| Icon right margin | `0.35rem` |
| File row left padding | `--tree-row-px`, the same as a folder row, so a file's content starts under the chevron |
| Guide-line x, `--tree-line-x` | `--tree-row-px + 6.5px × tree scale`, in every indent mode |
| Nested list | `margin-left` is the guide-line x, `padding-left` is `max(0px, indent − guide-line x)`, and the left border is the guide line |

Tree rows need `position: relative`, because full-row stripes are placed against them.

### Row density

| Option | `--tree-row-py` |
|---|---|
| Compact | `0.1rem` |
| Default | `0.22rem` |
| Comfortable | `0.36rem` |

### Wrapped names

Wrapping turns off `white-space: nowrap` on tree rows. The name gets `overflow-wrap: anywhere` and `min-width: 7em`. The chevron and icon stay vertically centered on the row.

## Alternating rows

A stripe is always a pseudo-element behind its row, with `z-index: -1` and `pointer-events: none`. The row itself keeps a transparent background. Hover and selected colors are backgrounds on the row, so they add to the stripe instead of replacing it.

| Layer | How it is painted |
|---|---|
| From indent | The pseudo-element fills the row: `left: 0`, `right: 0`, `border-radius: 4px` |
| Full row | The pseudo-element runs the panel's width: `left: -400px`, `right: -0.4rem`, `border-radius: 0` |
| The list container | `isolation: isolate`. This keeps the negative layer in front of the panel background and behind the guide lines, which are borders on the nested lists |

The negative left offset does not add a horizontal scrollbar, because scrollable overflow only extends to the right in a left-to-right layout.

A hovered row measured 9 to 12 brightness levels away from its resting color, on striped and plain rows alike, in both spans, both strengths and both themes.

### Color tokens

The three tokens need defining in all three theme blocks: the default, the explicit dark attribute and the `prefers-color-scheme: dark` block.

| Token | Light | Dark |
|---|---|---|
| `--zebra` (Subtle) | `rgba(0,0,0,0.022)` | `rgba(255,255,255,0.022)` |
| `--zebra-strong` (Medium) | `rgba(0,0,0,0.045)` | `rgba(255,255,255,0.045)` |
| `--tree-line` (guide lines) | `#a0a5ab` | `#585858` |

The existing hover token is `rgba(0,0,0,0.04)` in light and `rgba(255,255,255,0.05)` in dark, which is close to Medium. Painting a stripe as the row's own background would let hover replace it with a nearly equal color, so the hover would not show.

## Chart and badge colors

Chart fills and the file type badges use the six file type tokens (`--t-md`, `--t-html`, `--t-data`, `--t-code`, `--t-media`, `--t-other`). Each one meets 3:1 against `--bg`, `--nav-bg` and `--surface` in both themes (WCAG 1.4.11), so a chart needs no variant of its own. They were chosen as badge colors, so no single text color works on all of them. Each has a label token, `--on-md` and the other five, defined in all three theme blocks. In the light theme the label is white on md, code, media and other, and `#111` on html and data. In the dark theme it is `#111` on all six. Every label then has at least 4.5:1, and the lowest is 4.60 on light media, so do not lighten `--t-media`. Neighboring bars are separated by a 1px stroke in `--bg`, and color is never the only signal, because the chart has a text summary and a table of its values. Axis text and the axis lines are `--text-muted`, which reaches 3:1 against `--bg` in both themes. Gridlines are `--nav-border` and are decoration, so they are not held to a ratio. The ring on the focused bar or point is `--text`, because `--accent` is the same color as the fill and would vanish against a bar. The plot itself shows an `--accent` outline when it has focus. A check in `tests/browser_checks.js` measures chart text at 4.5:1 and marks, axes and rings at 3:1 in both themes. The ratios were computed from the hex values in `viewer/index.html`. Recompute them whenever a `--t-*` value changes.

## Map colors and layout

Map cells reuse the six file-type tokens (`--t-md`, `--t-html`, `--t-data`, `--t-code`, `--t-media`, `--t-other`). Each one meets 3:1 against `--bg`, `--nav-bg` and `--surface` in both themes (WCAG 1.4.11), so the map has no variant of its own. The tokens were chosen as badge colors, so no single text color works on all of them. In the light theme a cell label is white on md, code, media and other, and `#111` on html and data. In the dark theme it is `#111` on every fill. Every label then has at least 4.5:1, and the lowest is 4.60 on light media, so do not lighten `--t-media`. Folder cells and folder strips use `--nav-bg` with `--text` and a 1px inset `--text-muted` outline, which is 4.8:1 on `--bg` in light and 5.5:1 in dark. Neighboring fills differ by less than 1.6:1, so each cell draws a 1px `--bg` line on its right and bottom edge. Color is never the only signal, because the cell has a text label when it is large enough, and the details line and the table name the type. The ratios were computed from the hex values, so recompute them when a `--t-*` value changes. A browser check reads the computed label and fill colors for all six types in both themes.

### Age steps and the map toolbar

Last change color has five tokens, `--age-1` for the oldest step to `--age-5` for the newest, each with a label token `--on-age-1` to `--on-age-5`, defined in all three theme blocks. The ramp changes hue as well as lightness, from amber through green and teal to blue and violet, so adjacent steps differ in more than one way. In the light theme the steps get darker as they get newer, and in the dark theme they get lighter, so the newest is always the most prominent against the page. Each fill reaches 3:1 against `--bg`, `--nav-bg` and `--surface`, because cells sit on the page and inside folder boxes. The lowest ratio is 3.14 on light step 1 against `--nav-bg`, so do not lighten it. Labels reach 4.5:1: `#111` on light steps 1 and 2 (5.71 and 4.60), white on light steps 3 to 5 (5.29 or more), and `#111` on every dark step (4.71 or more). No fill sits between relative luminance 0.183 and 0.200, where neither white nor `#111` reaches 4.5:1, so a new value has to stay out of that band. A file with no date uses `--t-other` and `--on-other`. Neighboring cells are separated by the same 1px `--bg` line as in type color, and the legend and the details line name each step, so color is never the only cue. The ratios were computed from the hex values. A browser check measures every step against all three backgrounds and every label in both themes, and another compares the three theme blocks, because the system dark block is not reachable by setting the theme.

The toolbar is a flex row above the map with two labeled groups. It reuses the `.seg` button group, so it takes that group's focus ring and pressed colors, which are already measured. It wraps onto a second line when it is narrow.

Cells are positioned in pixels from the width of the map, which is drawn again, after about 100 milliseconds, when the width changes. The map is as high as 60% of its width, and at least 300px. A folder cell has an 18px name strip when it is at least 60px wide and 34px high, and its children are drawn inside it, down to three levels. A folder cell with no strip says its file count and size when it is at least 70px wide and 36px high, in `--text-muted` on `--nav-bg`. A label is drawn when the cell is at least 48px wide and 18px high. Cells have no padding, so the smallest cell is 1px of border and nothing can overlap. Layout then enforces a 24 by 16 minimum: it is run with cells as wide as the minimum (3 to 2), so a cell that has the minimum area has the minimum shape, and a folder of near-equal files that fits a grid is laid out as a grid. Only the cells that come out too small move into one "too small" cell, which sits in a strip along the bottom of the folder. The strip is at least 16px high and at most a quarter of the folder's height, so its area is not to scale. The layout repeats until every drawn cell fits. The cell count is capped at 1,500, counting every level, strip and "too small" cell. A cell's key is `f:`, `d:` or `agg:` and its path, so a file, a folder and a "too small" cell never share one. A focused cell has an outer ring in `--bg` and an inner ring in `--text` inside it, 2px each, drawn inside the cell so `overflow: hidden` cannot clip them. Cell labels take their color from the `--on-*` tokens through the `.g-*` classes.

## Folder icons

Every folder row holds both shapes, and the row's `.open` class chooses which one shows. A folder that opens or closes needs no icon change in code.

| Style | Closed | Open |
|---|---|---|
| Outline | Lucide `folder` shape, no fill, stroke in `currentColor`, stroke width 1.9, round joins and caps | Lucide `folder-open` shape, same stroke |
| Filled | The `folder` shape, filled with `currentColor` | Two filled layers: a back panel at 50% opacity, and a solid front flap that slants forward. Draw these on a 24 × 24 grid to match the `folder-open` silhouette |

| Color | Value |
|---|---|
| Muted | `--text-muted` |
| Accent | `--accent` |

### License for the icon shapes

The outline shapes come from [Lucide](https://lucide.dev), which uses the ISC license. Its `folder-open` path is used as it stands, and the `folder` shape is the same outline. The Lucide copyright and permission notice is in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md), and it must stay with the viewer.

## Marked words

A `<mark>` has a fill and a text color of its own, set together by `--mark` and `--mark-fg`, so it never takes its text color from whatever it sits in. Each theme sets the pair, and a document theme sets it too, because a document can be dark while the interface is light and the reverse.

| Theme | Fill | Text | Text on fill | Fill on its surroundings |
|---|---|---|---|---|
| Light, and a light document | `#b45309` | `#ffffff` | 5.0 to 1 | 5.0 to 1 on white |
| Dark, and a dark document | `#fde047` | `#111111` | 14 to 1 or better | 12 to 1 or better on `#111111` and `#222222` |

The rule is text at 4.5 to 1 or better on the fill, and the fill at 3 to 1 or better on what surrounds it, in all four pairs of interface and document theme. A browser check measures it with `getComputedStyle` on a mark in a landed heading and on a mark in a selected Find row, so a new theme that sets only `--mark` fails it.

## Type scale

Each size below is multiplied by its scale. All other font sizes in the viewer are unchanged.

### Multiplied by `--ui-scale`

| Area | Element and base size (rem) |
|---|---|
| Panel header | Title 0.78, file count 0.68, Collapse button 0.65 |
| Chips | Chip 0.62, its key hint 0.55 |
| Tabs and toolbar | Tab 0.66, filter input 0.74, type filter 0.6, Expand and Collapse 0.62 |
| Panel footer | Footer text 0.6 |
| Counts | Folder count pill 0.58 (the sidebar overrides this, see below) |
| Settings | Title 0.86, Dock button 0.62, tab 0.68, introduction 0.66, Changes 0.6, section 0.6, label 0.72, toggle label 0.72, sub-option label 0.66, value 0.62, hint 0.6, option 0.62, custom label 0.63, custom input 0.68, unit 0.63, Reset 0.62 |
| Header | Home button 0.7, site title 0.9, breadcrumb 0.76, search trigger 0.7, its key hint 0.6, Share 0.72, file counter 0.66, Browse 0.7, file name 0.82, info icon 0.6, source links 0.68, segmented buttons 0.64 |
| Menus and info | Menu item 0.76, menu number 0.6, info popover 0.7, info code 0.66 |
| Doc footer | Footer 0.64, buttons 0.66 |
| Palette | Input 0.9, heading 0.66, result name 0.74, result path 0.6, result snippet 0.66, note under the list 0.64, footer 0.6 |
| Type badges | 0.5, in the header row, menus and palette only. Page badges are content and keep this size unscaled |
| Toast | 0.72 |

### Multiplied by `--tree-scale`, inside the sidebar's list only

| Element | Base size (rem) |
|---|---|
| Folder row | 0.78 |
| File row | 0.74 |
| Count pill | 0.58 |
| Type badge | 0.5 |
| Paired-notes marker | 0.55 |
| Author group heading | 0.66 |
| Commit message | 0.72 |
| Commit details | 0.6 |
| List row name | 0.74 |
| List row path | 0.6 |
| Added or Updated label | 0.52 |
| Empty message | 0.72 |

Document text keeps its own multiplier, `--md-text-scale`, and is unchanged. At XL interface and tree text, body text measured 15.8px, which is its 100% size.
