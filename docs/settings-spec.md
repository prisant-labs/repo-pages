---
description: Behavior spec for the viewer's reader settings - every setting's values, defaults, storage key, scope and edge cases, the Markdown reader controls, remembered state, and known gaps with recommended fixes.
tags: [repo-pages, settings, spec, sidebar, tree, theme, text-size, alternating-rows, folder-icons, sort, localStorage]
---

# Settings spec

This spec says what a reader sees and what each setting does. Measurements, colors and exact labels are in [design.md](design.md).

Names such as `--ui-scale` and `.tree-file` are the ones in [viewer/index.html](../viewer/index.html).

## Rules for every preference

- **Save on change.** There is no Save button. Each change applies at once and is written to browser storage.
- **Validate on load.** A stored value outside the allowed list or range falls back to the default. Browser storage is untrusted, because any page on the same origin can write it.
- **Survive storage failure.** If storage is blocked, the defaults apply and the page still works.
- **One key registry.** All keys come from one constant with one prefix, `rp.`.

## Settings at a glance

Defaults are in bold. Every key uses the `rp.` prefix. The Section column names the tab in Settings, and then the group in it. Documents has one group and no header, so only the tab is named.

| Section | Setting | Control | Values | Key |
|---|---|---|---|---|
| General, Look | Theme | 3 options | Light, Dark, **System** | `rp.theme` |
| General, Look | Interface text | 4 options | S 90%, **M 100%**, L 110%, XL 125% | `rp.ui.scale` |
| General, Keyboard | Single-key shortcuts | Toggle | **On**, Off | `rp.keys.single` |
| Sidebar, Text and spacing | Tree text | 4 options | S 90%, **M 100%**, L 110%, XL 125% | `rp.tree.scale` |
| Sidebar, Text and spacing | Folder indentation | 3 options | Compact, **Default**, Custom | `rp.tree.indent` |
| Sidebar, Text and spacing | Custom indentation | Number, shown for Custom | 0.5 to 4.0 rem, **1.25** | `rp.tree.indentCustom` |
| Sidebar, Text and spacing | Row density | 3 options | Compact, **Default**, Comfortable | `rp.tree.density` |
| Sidebar, Order and names | Sort | 2 options | **Name**, Recently updated | `rp.tree.sort` |
| Sidebar, Lines and stripes | Vertical guide lines | Toggle | **On**, Off | `rp.tree.guideLines` |
| Sidebar, Lines and stripes | Alternating row colors | Toggle | On, **Off** | `rp.tree.zebra` |
| Sidebar, Lines and stripes | Stripes, shown when on | 2 options | **Full row**, From indent | `rp.tree.zebraSpan` |
| Sidebar, Lines and stripes | Strength, shown when on | 2 options | Subtle, **Medium** | `rp.tree.zebraStrength` |
| Sidebar, Icons and badges | Folder icons | Toggle | On, **Off** | `rp.tree.folderIcons` |
| Sidebar, Icons and badges | Style, shown when on | 2 options | Outline, **Filled** | `rp.tree.iconStyle` |
| Sidebar, Icons and badges | Color, shown when on | 2 options | Muted, **Accent** | `rp.tree.iconColor` |
| Sidebar, Icons and badges | File type badges | Toggle | **On**, Off | `rp.tree.typeBadges` |
| Sidebar, Icons and badges | Item counts on folders | Toggle | **On**, Off | `rp.tree.folderCounts` |
| Sidebar, Order and names | Wrap long names | Toggle | On, **Off** | `rp.tree.wrapNames` |
| Sidebar, Order and names | Reveal the open file | Toggle | **On**, Off | `rp.tree.reveal` |
| Sidebar, Lists | Start on tab | 5 options | **Folders**, New, Updated, Authors, History | `rp.nav.defaultTab` |
| Sidebar, Lists | New and Updated show | 4 options | **Latest**, 7d, 30d, 90d | `rp.nav.recentDays` |
| Documents | Text size | 4 options, stepped with A− and A+ | 80%, **100%**, 120%, 150% | `rp.md.textScale` |
| Documents | Width | 3 options | Narrow, **Normal**, Full | `rp.md.width` |
| Documents | Doc theme | 3 options | **Match**, Light, Dark | `rp.md.theme` |
| Map | Color | 2 options in the map's toolbar | **File type**, Last change | `rp.map.color` |
| Map | Area | 2 options in the map's toolbar | **Square root**, Actual size | `rp.map.scale` |

## Storage

- `rp.theme` stores `"light"`, `"dark"` or `"system"`. The script in `<head>` that applies the theme before first paint accepts only `"light"` and `"dark"`, so `"system"` sets no theme attribute and the CSS follows the operating system.
- Values are stored as JSON. `rp.nav.recentDays` holds a number (`0`, `7`, `30` or `90`), and `0` means Latest. The Interface and Tree text scales hold `0.9`, `1`, `1.1` or `1.25`. The document text scale holds `0.8`, `1`, `1.2` or `1.5`.
- Each setting has one registry entry with its storage key, validator and default, and that includes the three document settings, Text size, Width and Doc theme. Reset reads every default from the registry, and so does the fallback for an invalid stored value, so a new setting is reset and validated without extra code. The document settings kept their storage keys and values when they moved into the registry, so a reader's stored choices still apply.
- A stored value that fails its validator gives the default. This includes values from an earlier design, such as an icon color of `"amber"`.

## Footer

The nav footer order is the gear, then the build stamp, then the light/dark button. The stamp takes the free space, so the gear sits at the left edge and the light/dark button at the right edge. As a popover, Settings opens directly above the gear.

## Settings panel

The gear opens Settings in one of two forms, with the same content. [Decision 0004 (docked settings panel)](internal/decisions/0004-docked-settings-panel.md) records the choice.

- **Docked.** A 360px panel, the full height of the window, beside the file panel. The page area narrows, so a reader can change a setting and watch it act.
- **Popover.** A box inside the file panel, above the gear. Narrow windows and phones use it.

| Behavior | Rule |
|---|---|
| Which form | Settings docks when the page area would stay at least 600px wide beside it. With the default 300px file panel, that takes a 1260px window. The rule follows the file panel's width, and a collapsed file panel leaves more room |
| Losing the room | A docked panel closes when a narrower window or a wider file panel takes the page area under 600px. The next press of the gear opens the popover. An open popover stays a popover when the window widens |
| Side | The docked panel starts left of the file panel. The Dock button moves it between the file panel and the page, and back. Focus stays on the button, and the viewer remembers the side |
| Tabs | General, Sidebar and Documents. Each opens with a sentence, the parts of the window it changes and a small map. [design.md](design.md#settings-contents-tab-by-tab) lists every row in order |
| Groups | General and Sidebar hold their settings in groups, drawn as cards. A tab with one group, Documents, shows its settings with no group header. See [Groups](#groups) |
| Changed settings and Reset | A dot marks a setting that differs from its default, on its row, its group header and its tab. A changed group's header offers Reset, and the footer offers "Reset all" and, on a tab with no group headers, a reset for that tab. See [Changed settings and Reset](#changed-settings-and-reset) |
| Quick look | The Sidebar's first group sets five tree settings at once. See [Quick look](#quick-look) |
| Open | The gear toggles Settings, and shows its active state while Settings is open. Settings opens on General. After that it opens on the last tab used, until the page reloads. It is always closed after a reload |
| Close | The gear, the × button, or Esc. Esc closes the popover from anywhere, and a docked panel only while focus is in it. A click outside closes the popover, when it lands on the file panel, and never a docked panel |
| Focus | Opening moves focus to the selected tab. Closing returns it to the gear, or to the File panel button in the header while the file panel is collapsed and hides the gear |
| Route changes | A docked panel stays open from file to file, and when the file panel collapses |
| Find | Opening Find closes the popover. A docked panel stays, inert like the rest of the page, and closing Find returns focus to it |
| Browse | With the file panel collapsed, the floating Browse panel opens beside a docked panel, not over it. A click in Settings leaves Browse open, because its tree shows the change |
| Applying a change | Each change applies at once and is saved at once. There is no Save button |
| Focus after a change | Focus stays on the pressed control, even though the body is rebuilt. After a pointer press, the control shows no focus ring until the reader presses a key. See [Keyboard and screen readers](#keyboard-and-screen-readers) |
| Scroll after a change | The body keeps its scroll position. Opening Settings or changing the tab starts at the top |
| Sub-options | Stripes and Strength appear only while Alternating row colors is on. Style and Color appear only while Folder icons is on. Their values are kept while hidden |
| Tall content | The body scrolls once a tab's settings are taller than the panel. The title band, the tabs and the footer stay in place |
| Changes made elsewhere | The footer light/dark button and the doc footer controls redraw open Settings, so both show the same values |

### Groups

Groups sit inside tabs, so the panel grows by adding groups before it adds tabs. The same groups appear in the docked panel and in the popover. [design.md](design.md#settings-contents-tab-by-tab) lists them, with their rows, in order.

| Behavior | Rule |
|---|---|
| Header | Each group's header is a button with `aria-expanded`. Enter, Space or a click opens or closes the group. Focus stays on the header, and the body keeps its scroll position |
| Body | The settings of a group are in a `group` named by its title. A closed group's settings are hidden, so they leave the Tab order |
| Summary | A closed group's header shows its settings' current values on one line, separated by middle dots, such as "Text M · Default indent · Default rows". An on/off setting appears only while it is on, and a group with nothing on reads "All off". The line wraps, so large interface text never cuts it off. An open group shows no summary |
| One group | A tab with one group, Documents, shows its settings with no header and no card, because a header would separate nothing |
| Remembered | The viewer remembers which groups the reader closed, under `rp.settings.closed`. See [Other remembered state](#other-remembered-state) |
| Changed | A group with a changed setting shows a dot and a Reset in its header. See [Changed settings and Reset](#changed-settings-and-reset) |

Every setting in `PREF_SPEC`, except the map's two, belongs to exactly one row, and every row to exactly one group. The browser checks fail otherwise. Quick look is the one row that holds no setting of its own.

### Changed settings and Reset

A setting is changed when its value differs from its default in the registry, the same default that Reset restores. There is no second list of defaults. Three things follow from one changed setting.

| Behavior | Rule |
|---|---|
| Dot | A dot sits after the label of a changed setting's row, after the title of its group's header, and after the name of its tab. The dot is a graphic, so it is hidden from screen readers, and a visually hidden " (changed)" follows it. A screen reader therefore hears "Row density (changed)", "Text and spacing (changed)" and "Sidebar (changed)". The dot has no tooltip. It meets 3 to 1 against the card and the tinted panel in both themes, and shows in forced-colors mode |
| Sub-options | A setting with sub-options counts as changed through the sub-options it shows. Stripes and Strength count only while Alternating row colors is on, Style and Color only while Folder icons is on, and the custom indentation only while Folder indentation is Custom. A sub-option row also carries its own dot while its value differs. A value kept while its switch is off draws no dot, and still returns to its default when the group or Reset all resets |
| Group Reset | A group with a changed setting shows Reset in its header, beside the button that opens the group. Its name is "Reset" followed by the group's title. Pressing it restores only that group's settings, including the sub-options it hides, and leaves every other group, the closed groups and the Settings side alone. Focus lands on the group's header, which stays where it was. A closed group offers Reset too, and stays closed. Where the header is too narrow for both, Reset drops to a line of its own |
| Tab reset | A tab with no group headers has nowhere to put a group's Reset. While N of its settings are changed, the footer shows "Reset <tab name> (N)" on the left, and it is hidden when N is zero. N counts settings, not storage keys. Pressing it restores that tab's settings, hides the button and moves focus to the tab. Today only Documents has one |
| Reset all | The footer's button on the right reads "Reset all". It restores every setting in the table above, including the theme, the three document settings and the map's two, whichever tab is open. It does not touch open folders, sidebar width, the collapsed state, the Settings side, closed groups, notes mode or history |
| Quick look | A Quick look button changes settings, so it can draw dots, but the Quick look group never shows a dot or a Reset, because it holds no setting of its own |

Reset does not switch the active tab. Start on tab takes effect on the next page load.

When the viewer looks wrong after a change, Reset all is the way back: it restores every setting, and no setting survives it. A dot that stays after a Reset means a sub-option still differs, so look for the dot on that sub-option's row. A browser that blocks storage shows the defaults on every visit, and the panel still works for that visit.

### Quick look

Quick look is the Sidebar's first group. It offers three buttons, Tidy, Balanced and Detailed. Each sets five tree settings at once, and every one of the five stays a setting on its own in the groups below.

| Look | Folder indentation | Row density | Folder icons | Alternating row colors | Item counts on folders |
|---|---|---|---|---|---|
| Tidy | Compact | Compact | Off | Off | Off |
| Balanced | Default | Default | Off | Off | On |
| Detailed | Default | Comfortable | On | On | On |

- The look whose five values all match is pressed. The buttons use `aria-pressed`, and the pressed one has the selected style. Balanced matches the defaults, so it is pressed on a first visit.
- When no look matches, none is pressed, and the hint under the buttons begins "Your own mix". A closed Quick look group shows the pressed look's name, or "Your own mix".
- A look is not a setting. Nothing about it is stored, and it has no entry in `KEYS` or `PREF_SPEC`: the pressed look is worked out from the five settings each time. A look changes only its five settings, so Tree text, guide lines and the rest stay as they were. The Sidebar tab's dot and the dots in the other groups show what a look changed.
- A look sets Folder indentation to Compact or Default, so it replaces a Custom indentation, and keeps the custom value for later.

## Appearance

### Theme

- **Light or Dark** sets the interface theme and stores it.
- **System** removes the theme attribute and stores `"system"`. The interface then follows the operating system, including when the operating system changes while the page is open. The doc footer's theme buttons redraw on that change.
- **The footer button** switches to the opposite of what is on screen and stores that explicit choice. Choosing System in Settings is the way back to following the operating system.
- A document whose Doc theme is Match follows the interface theme in all of these cases.

### Interface text

One multiplier, `--ui-scale`, applies to the fixed font sizes of the interface. [design.md](design.md#type-scale) lists each element and its base size.

- **Included:** the panel header, chips, tabs, toolbar and footer; Settings in both forms; the two header rows, breadcrumbs and buttons; dropdown menus; the file info popover; the doc footer; the whole search palette, including its result rows and headings; type badges in the header row, menus and palette; and the toast.
- **Not included:** document content, code, CSV and JSON views, the home, folder and search pages with their type badges, and the "On this page" outline.
- **Not changed:** icon buttons, header row heights and other pixel-sized controls keep their size.

Do not change the root font size to do this. Document styles use `rem` as well, so that would scale the content too.

### Single-key shortcuts

WCAG 2.1.4 (Character Key Shortcuts) asks for a way to turn off shortcuts that use a single printable key. The switch covers `/`, `?`, `[` and `t`. It is on by default. When it is off, those keys do nothing at all, and Ctrl+K and Cmd+K still open Find. Reset turns it back on. The hint under the switch lists the keys, from the same list the code uses. [The decision record](internal/decisions/0001-single-key-shortcuts.md) gives the reasons.

## Map

The two map settings sit in a toolbar above the map and not in Settings, because they belong to that view and mean nothing elsewhere. They go through `KEYS` and `PREF_SPEC` like every other setting, so a stored value that is not one of the allowed strings falls back to the default, and Reset all sets both back, including on a map that is open. [The decision record](internal/decisions/0003-map-age-color.md) says why the controls are in the toolbar, why age steps are ranks and why the colors are new tokens.

- **Color** is `type` or `age`. Type colors a file by its file type. Age colors it by how long ago it last changed, in five steps that hold about equal numbers of the folder's files. See [Map colors and layout](design.md#map-colors-and-layout) for the steps and their contrast.
- **Area** is `sqrt` or `linear`. Square root sizes a file by the square root of its bytes. Linear sizes it by its bytes. A folder is the sum of its files in both, and the details line and the table always show true sizes.
- **The controls.** Each choice is a group of two real buttons with `aria-pressed`, named by the word "Color" or "Area". Choosing one changes the setting, its stored copy, the pressed state, the legend and the map in place. The page is not redrawn, so focus stays on the button, and the choice is announced, for example "Map colored by last change, area by square root of size".
- **Age is not only color.** Each cell's name, the details line and the table's Updated column give the age in words, and on a phone the Updated column stays visible while the map is colored by age.

## Tree

### Tree text

One multiplier, `--tree-scale`, applies to everything inside the sidebar's scrolling list. That covers tree rows, count pills and type badges, and also the New, Updated, Authors and History lists.

The chevron and folder icon grow with it. So does the guide line's position, which keeps the line under the chevron at every size. See [Tree geometry](design.md#tree-geometry).

Tree text has no effect outside the sidebar's list, because the multiplier is scoped to that list. The same classes follow Interface text in menus and the palette, and keep fixed sizes on pages.

### Folder indentation

The indent per nesting level drives the tree. The vertical guide line sits at the folder row's left padding plus half the chevron width, so it runs under the chevron in every indent mode and at every Tree text size. The chevron is 13px wide at 100% tree text and grows with Tree text.

| Option | Indent per level |
|---|---|
| Compact | `0.7rem` |
| Default | `1rem` |
| Custom | The entered value, in `rem` |

A row's left padding is `0.85rem`, unless the indent is too small to hold it. Then the padding shrinks so that the chevron's center lands on the indent. [design.md](design.md#tree-geometry) has the formula.

- A custom entry that is not a number, or that is outside 0.5 to 4.0, is ignored while typing. A valid entry is rounded to two decimals.
- The value is applied as one CSS custom property on the root, `--tree-indent`. The CSS derives `--tree-row-px` and `--tree-line-x` from it, so the tree CSS never reads JavaScript state.
- With guide lines off, the left border of every nested list becomes transparent, and the layout does not shift.
- Each level starts exactly one indent to the right of its parent, plus the guide line's 1px border. The one exception is Custom at its 0.5rem minimum with XL tree text, where half the chevron is a fraction of a pixel wider than the indent.

### Row density

Row density sets the vertical padding of tree rows: Compact `0.1rem`, Default `0.22rem`, Comfortable `0.36rem`. It applies to tree rows only, not to the New, Updated, Authors or History lists.

### Sort

- **Name** compares names with locale rules.
- **Recently updated** puts the file with the newest last commit first. Files with the same date fall back to name order. A folder sorts by the newest file anywhere beneath it.
- Folders stay above files at every level, in both modes.
- The Previous and Next arrows, the "2 / 6" counter and the jump list follow the same order, so stepping through files matches the tree.
- Breadcrumb menus and folder pages follow the same order, using the same comparison. Changing Sort redraws an open folder page and the file counter at once.
- The home page's folder cards stay in name order, because they are a directory rather than a tree.

### Vertical guide lines

The lines have their own color, because the shared border color is too faint to read as a line. They keep at least 2:1 contrast against the panel in both themes, including on striped rows. Full-row stripes paint behind the lines.

### Alternating row colors

Every second visible row gets a stripe, counted from the top of the list after each render.

- **Counted rows:** tree folders, tree files and the file rows in the New, Updated, Authors and History lists. Commit headers and author headers are not counted.
- **Nesting:** counting runs across all levels, so `:nth-child` cannot do this. The viewer renders no children for a closed folder, so every rendered row is visible.
- **Open and close:** the count reruns on every render, so stripes stay even as folders open and close.
- **Groups:** each commit or author header restarts the count, so every group in the lists opens on the same shade.
- **Full row:** the stripe runs the full width of the panel, under the indent and under the guide lines.
- **From indent:** the stripe starts where the row starts.
- **Priority:** a stripe is a separate layer behind its row, in both spans. Hover and the selected color add to the stripe and never replace it, so both stay visible at every strength and in both themes.

### Folder icons

An icon sits between the chevron and the folder name, and it switches between closed and open with the folder. The chevron stays. File rows do not move, because a file row's content starts under the chevron of a folder at the same depth, whether icons are on or off.

Icons apply to tree rows only. Breadcrumb menus and folder pages keep their own folder icon.

### File type badges and item counts

Each toggle hides its element inside the sidebar's list. Badges and counts elsewhere stay, such as the header row badge and the counts in breadcrumb menus. Hiding badges moves file names left to the position the badge held, under the chevron of a folder at the same depth. Nothing else shifts.

### Wrap long names

Tree names wrap onto more lines instead of ending in an ellipsis. Wrapped names keep a minimum width of `7em`. Without that minimum, a deep row at large text wraps one letter per line. With it, a deep row runs past the panel and scrolls sideways, as an unwrapped row does.

The New, Updated, Authors and History lists already wrap, so this setting does not change them.

### Reveal the open file

- **On:** opening a file or folder page opens the folders on its path, saves them, and scrolls the row into view. The scroll is vertical only.
- **Off:** navigation does neither. The tree stays as the reader left it.
- The Browse panel still scrolls to the selected row when it opens, in both modes.

## Lists

### Start on tab

The tab that is active when the site loads. Choosing an option does not switch tabs at that moment.

### New and Updated show

- **Latest** shows the newest 40 commits that have a matching file.
- **7d, 30d or 90d** shows every matching commit in that window, with no 40-commit limit. A commit outside the window is skipped, and the search carries on. Author dates are not always in order, so a rebased commit with an old date must not hide newer commits below it.
- The empty message for a date window reads "Nothing in the last N days for this filter." Latest keeps "Nothing here for this filter."
- Authors and History are not affected.

## Documents

These three rows edit the same values as the doc footer. Both places stay in step, and the reader's scroll position is kept when text or width changes. The behavior of each value is in [Markdown reader controls](#markdown-reader-controls).

Text size is the doc footer's stepper: A−, A+, then the percent, over the same four steps. Stepping it changes the size by one step, and the buttons are disabled at the ends, as in the footer. The row is a group named "Text size", and both buttons are described by the percent, so a screen reader hears the new size when focus returns to the button. The doc footer's buttons have no such description, because the footer follows the document, and an element with the same id in the rendered Markdown would take its place. Interface text and Tree text keep their S, M, L and XL options, because a stepper for them is rejected under [Deliberately left out](#deliberately-left-out).

Settings offers Match, Light and Dark directly for Doc theme. The doc footer keeps its sun and moon buttons, where picking the theme the interface already has means Match.

## Markdown reader controls

A footer at the bottom of every rendered Markdown document has three groups, separated by thin dividers.

| Group | Controls | Values | Default | Where it applies |
|---|---|---|---|---|
| **Text** | A−, A+, then the current percent | 80, 100, 120, 150% | 100% | Full-page documents and the notes panels |
| **Width** | Narrow, Normal, Full (icon buttons with tooltips) | Narrow 720px, Normal 1600px, Full (no limit) | Normal | Full-page documents only |
| **Doc theme** | Sun, Moon | Stored as `match`, `light` or `dark` | `match` (follows the interface theme) | Every rendered document, independent of the interface theme |

- **A− and A+ are disabled at the ends** of the step list.
- **Text size is one multiplier.** Every fixed font size in the Markdown styles multiplies `--md-text-scale`.
- **Width is one attribute** on the root, `data-md-width`. Normal width is its own property, `--md-max-width: 1600px`.
- **The reader keeps their place.** Before a text or width change, the viewer finds the first block whose bottom is below the top of the view. It notes how much of that block is above the view, as a fraction. After the change, it scrolls so the same block has the same fraction above the view.
- **Focus stays on the pressed button.** Every footer on the page rebuilds to show the new value, and keyboard focus returns to the same button.
- **Phone width.** At 375px the three groups wrap to two lines, every button keeps its full size, and the page does not scroll sideways.

### "On this page" outline

A right-hand outline sits beside full-page Markdown documents and is 280px wide. It lists `h2` and `h3` headings, with `h3` indented, and highlights the section in view. It follows the document theme.

The outline is hidden while the page area is 740px wide or narrower. The page area is the width beside the file panel and a docked Settings panel. Without a docked Settings panel, it is the whole window when the panel is collapsed, and in a window of 860px or less, where the panel is a drawer. The rule follows the page area and not the window, so a wide file panel hides the outline and collapsing the panel brings it back. With the default 300px panel, the outline hides in a window of 1040px or less, and with Settings docked as well, in a window of 1400px or less. It shows in a drawer window from 741px to 860px, such as a 768px tablet, and in a wider window with the panel collapsed. [S-02 (docked settings panel)](internal/release-plans/_unassigned/S-02_docked-settings-panel/spec.md) records the choice of 740px, under D7 (outline threshold beside a docked panel). It replaced the 660px that [S-01 (settings groundwork)](internal/release-plans/_unassigned/S-01_settings-groundwork/spec.md) set.

The Hide outline button in the header row follows the same rule. It shows whenever the outline can show, and it is hidden while the page area is 740px or less. A reader can therefore hide the outline in the drawer range too, such as on a 768px tablet, and a wide file panel hides the button with the outline.

## Other remembered state

These preferences are not rows in Settings. Reset does not touch them.

| Preference | Values | Default | Notes |
|---|---|---|---|
| Sidebar collapsed | true, false | false (docked) | `[` toggles it. The viewer restores it without the slide animation |
| Sidebar width | Pixels, 200 to 550 | 300 | Drag the sidebar edge to resize. Left and Right arrow keys on the focused edge move it 20px a press, and a double-click resets it |
| Settings side | `left`, `right` | `left` | Where a docked Settings panel sits beside the file panel. The Dock button changes it. Any other stored value gives `left` |
| Closed Settings groups | List of group names: `look`, `keyboard`, `looks`, `text`, `lines`, `icons`, `order`, `lists` | Empty, so every group is open | The groups the reader closed in Settings. The names stand for the groups Look, Keyboard, Quick look, Text and spacing, Lines and stripes, Icons and badges, Order and names, and Lists, in that order, so `looks` is Quick look. The viewer keeps only names of groups that have a header, so Documents' group, an unknown name or a value that is not a list is dropped, and the groups then open. Reset does not reopen them |
| Open folders | Set of folder paths | Top-level folders open on first visit | Restored on return visits |
| Notes mode | `hide`, `sidebar` | `hide` | The default for any file with paired notes |
| History | List of recently viewed files | Empty | Shown in the History tab, with "Clear history". Each stored entry is checked before use |

## Keyboard and screen readers

These rules hold for every view. `tests/run_keyboard_checks.mjs` presses real keys to test them, and `tests/browser_checks.js` tests the names and states.

- **Find.** The palette is a modal dialog. Its input is a `combobox` that controls a `listbox`, each result is an `option`, and `aria-activedescendant` points at the highlighted one. Tab and Shift+Tab stay inside, between the input and See all results. Esc and a click on the backdrop close it and return focus to the control that had it before. Picking a result opens the file and moves focus to the content. Opening Find first closes the Settings popover, an info popover, a menu, the Browse panel and the phone drawer, and focus returns to whatever they hand it to, such as the gear. While Find is open, the page behind it is `inert` and no shortcut reaches it, so Esc closes only Find. Keys that are part of an IME composition never pick a result or fire a shortcut.
- **Left and Right.** On a file page, Left and Right step to the previous and next file only while focus is on the page itself, on the content box, or on plain content in it, such as a focused heading. They do nothing from the tree, a tab, a menu, the settings dialog, the palette, a popover, a header or panel button, or a form field. Inside the content they do nothing from a link, a button, a field, a `summary`, a frame, an embed or editable text. A CSV chart's plot is one Tab stop that keeps Left, Right, Home and End for itself: they move between its bars or points and announce each value, and never step files.
- **The `t` key.** `t` switches to the Folders tab, opens a hidden panel the way Skip to the file tree does, and focuses the tree's Tab stop.
- **Skip links.** "Skip to content" and "Skip to the file tree" are the first two Tab stops. They are buttons, not `#` links, because any unknown hash routes to home. Skip to the file tree opens a collapsed panel as the floating Browse panel, or opens the phone drawer.
- **A hidden panel takes no focus.** A collapsed panel that is not floating, and a closed phone drawer, are `inert`. If focus was inside when the panel closed, it moves to the control that brings the panel back.
- **The drawer and Browse panel.** Opening the drawer moves focus to the tree's Tab stop, or else the first row of a list, or else the filter box. Esc closes the drawer or the Browse panel, even from the filter box, and returns focus to the control that opened it. While the phone drawer is open it has `role="dialog"`, `aria-modal="true"` and the name "File browser", Tab and Shift+Tab stay inside it, and the skip links and the page behind it are `inert`. Closed, or on a wide window, it is a plain `nav` named "Files". The Browse panel is not modal.
- **Sidebar tabs.** The five tabs are a `tablist`, and each tab is a `tab` with `aria-selected`. The selected tab is the one Tab stop. Left and Right move to the next and previous tab and wrap. Home and End move to the first and last tab. A tab is selected as soon as it gets focus. The list below the tabs is a `tabpanel` named by the selected tab. Left and Right never step files from a tab.
- **List links.** Rows in New, Updated, Authors and History, home and search results, home folder cards and the folder-page name cell are real links. Each `href` is the route, such as `#/p/handbook/README.md`. A plain click or Enter opens the page in place and closes the drawer or Browse panel. A click with Ctrl, Cmd, Shift or Alt, or a middle-click, is left to the browser, so it opens a new tab or window. Space does not follow a link. A folder-page table row is not a Tab stop, but a click anywhere on it still opens it. Enter on a link moves focus to the content, in the docked panel, the drawer and the page alike.
- **CSV sorting.** Each column heading holds a button. Enter, Space or a click sorts by that column, and a second press reverses it. The sorted heading carries `aria-sort`. Focus stays on the same column's button after the table redraws.
- **Anchors.** An outline link or an in-document anchor scrolls to its heading and moves focus there, without changing the route. Outline links have the section's route as their `href`, so a new tab opens the same section. An in-document anchor keeps `href="#"`, so a click with a modifier still scrolls in place. A link to the same file with a section, such as `guide.md#setup` inside `guide.md`, changes only the route's section, and focus moves to the heading too.
- **Routes.** Every route is built from the file or folder path with each segment percent-encoded, so `#`, `%`, `?`, spaces and Unicode survive. The viewer splits the route before it decodes each part once. A hand-typed route that names a file literally, such as one with `%20` in its real name, still opens that file.
- **The file tree.** In the Folders tab, the tab panel holds a `tree` named "File tree". Each row is a `treeitem` with `aria-level`, `aria-setsize` and `aria-posinset`. Each children box is a `group` beside its folder row, so the markup order and the geometry do not change. The folder row owns its group through `aria-owns`, so a screen reader finds the group's rows under the folder. Folders carry `aria-expanded`. The open file or folder carries `aria-current="page"`. A row's name is its file or folder name, from `aria-label`. Type badges, the paired-notes mark, counts and the chevron are hidden from screen readers. A folder's count is its description, such as "4 files".
- **One Tab stop in the tree.** Exactly one row has `tabindex="0"`. After a chevron click, it is the clicked folder. Otherwise it is the open file's or folder's row when that row is shown. Failing that, it is the row that last had focus or was clicked, or the nearest shown folder above it. The first row is the last fallback.
- **Tree keys.** Down and Up move to the next and previous shown row, and do not wrap. Right opens a closed folder and moves into an open one. Right does nothing on a file. Left closes an open folder, and moves to the parent from a file or a closed folder. While a filter holds every folder open, Left moves to the parent. Home and End move to the first and last shown rows.
- **Enter and Space in the tree.** Enter on a file opens it, and Enter on a folder opens its folder page. Both move focus to the content and close the phone drawer or the Browse panel. Space on a file opens it and keeps focus on its row, and the drawer or Browse panel stays open. Space on a folder opens or closes it.
- **Keys the tree leaves alone.** There is no type-ahead, so `/`, `?` and `[` still work from a row. Left and Right never step files while a row has focus. Keys held with Shift, Alt, Ctrl or Cmd pass through to the browser untouched, in the tree and in the tab list. Alt+Left stays the browser's Back.
- **Focus across rebuilds.** Opening or closing a folder by key changes the open folders and their stored copy exactly as a click does. A toggle, a route change, a Sort change or a filter change rebuilds the tree. If a row had keyboard focus, focus returns to the same path, or to the nearest shown folder above it. If the tree is left empty, focus moves to the filter box.
- **The mouse in the tree.** A click does not leave focus in the tree, as before, so the arrow keys keep stepping files after a click. This holds when the clicked row already had keyboard focus too.
- **Reveal and focus.** While a tree row has keyboard focus, a route change keeps that row in view. Otherwise Reveal the open file scrolls the open file's row into view.
- **Picks from the panel.** Enter on the open file's own row closes the phone drawer and the Browse panel too, though the same-page route rebuilds the tree at once.
- **The map.** `#/map` and `#/map/<folder>` show one `h1` in the header, "Map of" and the folder, and announce "Opened Map of" and the folder. A folder that does not exist shows an alert, the heading "Map: name is not a folder", and its own announcement. Every cell is a real link (`a`) named by its path, its size and its type, or for a folder its file count and size. A cell too small for text has the name and no text. The cell that holds the files too small to draw is named with its file count and is a link that zooms in, or at the top level a button that moves focus to the table. Exactly one cell has `tabindex="0"`, and a redraw keeps it on the same cell. Down and Right move to the next cell in layout order, Up and Left to the previous one, and Home and End to the first and last. Layout order is each folder strip followed by its children, so it is not always the order across the screen. The cell that gets focus scrolls into view with `block: nearest`. Shift, Alt, Ctrl and Cmd pass through. Enter on a file cell opens the file, and Enter on a folder cell zooms the map. Both move focus to the content, and so does Back when a cell had focus. Left and Right never step files from a cell. The details line is not a live region, so moving across cells does not repeat it. A table of the folder's contents sits under the map as the way to reach each item without it, and it says how many rows it leaves out and offers Show all. Focus rings on a cell are two rings, so they show on any fill. The color and area toolbar comes before the map in the Tab order, as two groups of buttons that Space and Enter press, and pressing one leaves focus on it.
- **Popovers.** The info and Referenced by popovers are dialogs named "File info" and "Referenced by N files". Opening one moves focus into it. Esc, or Tab past the last item, or Shift+Tab past the first, closes it and returns focus to its button.
- **Focus after a route change.** The header row is rebuilt on every route, so a focused Next, Previous, counter or panel button is found again by its id. When Next becomes disabled, focus moves to Previous. A choice in a breadcrumb or jump menu, or in Referenced by, moves focus to the content.
- **Settings.** The tabs are a `tablist` with the same keys as the sidebar tabs, and the body is the selected tab's `tabpanel`. Every way to close Settings returns focus to the gear, or to the File panel button while the gear is hidden. Settings is not modal, so Tab can leave it without closing it. A docked panel comes before or after the file panel in the Tab order, as it does on the screen. A group header is a button with `aria-expanded` that controls the group's body, and the body is a `group` named by the header's title. Options in Theme, Doc theme, Width and Sort have an icon before the word. The icon is hidden from screen readers, so each button's name is its word. A changed row, group header and tab end in "(changed)" in their names, and a group's Reset is named "Reset" and the group's title. A Quick look button uses `aria-pressed`. After Reset in a group's header, focus is on that header, and after the footer's tab reset it is on the tab. Left and Right never step files from Settings, even after a click on its plain text.
- **Doc footer and the Text size stepper.** When A+ or A− reaches its limit and becomes disabled, focus moves to the other one, in the doc footer and in Settings alike.
- **Focus after a pointer press.** A click on the gear moves focus into Settings, and a click on × moves it back to the gear. Neither shows a focus ring until the next key press. Settings and the doc footer also redraw after a change and put focus back on the pressed button. After a pointer press, that button shows no focus ring, because its selected style already marks it. The ring stays hidden only until the reader presses a key, so Tab, Enter or any other key brings it back at once. The rule covers the gear and the buttons in Settings and the doc footer, and the Custom indentation field keeps its ring. In tests with Chromium, Firefox and WebKit, the redrawn button was ringed when the click itself focused nothing. Safari and Firefox on macOS do not focus a button on a click, so that is probably where the double highlight appears. Nobody has checked it on a Mac.
- **Announcements.** A route change puts "Opened" and the page name in a hidden status region. The toast is a polite status, and error banners are alerts. The search page's count goes to a second hidden status region in the page shell, which updates after typing pauses for half a second, because the page itself is redrawn on every keystroke. The CSV filter's row count is a polite status that keeps its element.
- **Names that hold at every width.** The Find button is labeled "Find files", because its text is hidden on a phone. The breadcrumb is a `nav` named "Folder path", and it is hidden when empty. The map's drawing container is a group named "Map of" and the folder. A link inside a page's content, such as a link in a rendered Markdown file, moves focus to the content when it opens a route.
- **Images.** A Markdown image with no `alt` attribute gets its file name. An empty `alt`, which `![](x)` gives, marks the image as decoration and is kept.

## Keyboard shortcuts

| Key | Does | Where it works | Single-key shortcuts off |
|---|---|---|---|
| Ctrl+K, Cmd+K | Opens Find | Everywhere, even in a text field | Still works |
| `/` | Opens Find | Outside text fields | Does nothing |
| `?` | Opens the jump list of files in this folder | On a file page outside text fields | Does nothing |
| `[` | Hides or shows the panel | Outside text fields | Does nothing |
| `t` | Moves to the file tree, opening the panel if needed | Outside text fields | Does nothing |
| Left, Right | Previous or next file in the folder | On a file page, with focus on the page or in the content | Still works |
| Esc | Closes the menu, popover, palette, drawer, Browse panel or Settings | Everywhere, except that a docked Settings panel closes only while focus is in it | Still works |
| Arrows, Home, End, Enter, Space | Move and act inside the tree, the tabs, menus, the palette and the width handle | While that control has focus | Still works |
| Arrows, Home, End, Enter | Move between map cells, and open or zoom | While a map cell has focus | Still works |

Reserved keys: `/`, `?`, `[` and `t`, and every chord with Ctrl, Cmd or Alt. The tree has no type-ahead, so a later type-ahead must not take these keys. Alt+Left and Alt+Right stay the browser's Back and Forward.

## Storage keys

All keys come from the `KEYS` constant in the viewer. The prefix changes in one place if the project name changes.

| Keys | Holds |
|---|---|
| `rp.theme`, `rp.ui.scale`, `rp.keys.single` | Appearance |
| `rp.tree.scale`, `rp.tree.indent`, `rp.tree.indentCustom`, `rp.tree.density`, `rp.tree.sort`, `rp.tree.guideLines` | Tree layout |
| `rp.tree.zebra`, `rp.tree.zebraSpan`, `rp.tree.zebraStrength` | Alternating rows |
| `rp.tree.folderIcons`, `rp.tree.iconStyle`, `rp.tree.iconColor` | Folder icons |
| `rp.tree.typeBadges`, `rp.tree.folderCounts`, `rp.tree.wrapNames`, `rp.tree.reveal` | Other tree display settings |
| `rp.nav.defaultTab`, `rp.nav.recentDays` | Lists |
| `rp.md.theme`, `rp.md.textScale`, `rp.md.width` | Documents |
| `rp.map.color`, `rp.map.scale` | Map |
| `rp.tree.open`, `rp.nav.collapsed`, `rp.nav.width`, `rp.settings.side`, `rp.settings.closed`, `rp.notes.mode`, `rp.history` | Remembered state |

Browser storage is shared by origin. Project sites under one domain share an origin, so they also share these preferences. That includes every site under a single custom domain. A per-site prefix would keep them apart, and that is not built.

## Known gaps

None are open. The Quick look buttons, a group's Reset and the footer's two buttons stay on one line in the popover at the default 300px file panel and in the docked panel, at any interface text size. At XL interface text in a popover as narrow as a 200px file panel, a group's Reset drops to a line of its own under a long header, the footer's two buttons wrap onto two lines, and the Quick look buttons wrap onto three. At XL interface text, Theme, Folder indentation, Row density, Sort, Start on tab and Width wrap onto two lines in the popover at the default 300px file panel, because the group card and the icons take room and their labels no longer fit on one. That is the intended fallback, and no label is clipped. In the docked panel at any size, and in the popover at M interface text, every option row stays on one line.

## Deliberately left out

These were prototyped or suggested and then rejected. Do not add them without a new decision.

| Option | Decision |
|---|---|
| Full-panel settings sheet | Reversed by [decision 0004 (docked settings panel)](internal/decisions/0004-docked-settings-panel.md). Settings docks beside the file panel, and the popover stays for narrow windows |
| Stepper or slider for Interface text and Tree text | Rejected in favor of S, M, L, XL |
| Amber folder icon color | Rejected. Color is Muted or Accent |
| Merge `.md` and `.html` twins into one row | Rejected |
| Reduce motion setting | Rejected |
| Icon only (no chevron) | Not chosen. Folders always show the chevron |
