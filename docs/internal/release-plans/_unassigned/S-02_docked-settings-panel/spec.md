---
id: S-02
title: Docked settings panel
type: spec
status: committed
created: 2026-12-04
updated: 2026-12-16
linked-effort: "the maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04"
linked-plan: null
ac-count: 19
source-count: 8
requires-human-review: true
spec-dependencies: [S-01]
priority: P2
---

# Spec: Docked settings panel

## Task Summary

**Status:** committed. Every criterion is met on the branch `feat/docked-settings-panel`
**Last updated:** 2026-12-16 by the implementation session
**Linked plan:** none. The spec was implemented directly
**Open questions:** 0. D1 to D7 are decided
**Revisions:** 9

### Acceptance Criteria Fulfillment

- [x] **AC-1** - When the page area stays at least 600px, Settings opens as a 360px full-height panel left of the file panel · met 2026-12-16, keyboard check "in a 1440px window the gear docks Settings"
- [x] **AC-2** - The Dock button moves the panel to the other side of the file panel · met 2026-12-16, keyboard check "the Dock button moves the panel between the file panel and the page"
- [x] **AC-3** - The dock side is remembered across page loads, and Reset all leaves it alone · met 2026-12-16, keyboard checks "the Dock button moves the panel" and "a stored side that is neither left nor right docks on the left"
- [x] **AC-4** - The title band shows a gear and "Settings", with no byline · met 2026-12-16, keyboard check "the title band shows a gear and Settings, and no byline"
- [x] **AC-5** - The panel's background is a tint that differs from the file panel's · met 2026-12-16, keyboard check "in both forms and themes, Settings text has 4.5:1 contrast"
- [x] **AC-6** - General, Sidebar and Documents follow the tab list pattern · met 2026-12-16, keyboard check "in the Settings tabs, Left and Right wrap" and browser check "the Settings tabs are a tab list with one Tab stop"
- [x] **AC-7** - Each tab opens with a sentence, the parts it changes, and a window map · met 2026-12-16, browser check "each Settings tab opens with its introduction and holds its own settings"
- [x] **AC-8** - The gear toggles the panel, and opening it focuses the selected tab · met 2026-12-16, keyboard checks "Settings dock, gear closes it and returns focus to the gear" and "in a 1440px window the gear docks Settings"
- [x] **AC-9** - The × button and Esc close the panel and return focus to the gear · met 2026-12-16, keyboard checks "Settings dock, close button closes it" and "Settings dock, Esc closes it"
- [x] **AC-10** - The panel stays open across route changes · met 2026-12-16, keyboard check "a docked panel stays open across files"
- [x] **AC-11** - The panel is non-modal, so Tab can leave it · met 2026-12-16, keyboard checks "Tab leaves the docked panel for the file panel" and "Left and Right never step files from the docked panel"
- [x] **AC-12** - When docking would leave less than a 600px page area, Settings opens as the popover with the same tabs · met 2026-12-16, keyboard checks "the 600px rule" and "on a 375px phone Settings is the popover"
- [x] **AC-13** - When the page area falls below 600px while the panel is docked, the panel closes · met 2026-12-16, keyboard checks "widening the file panel closes the docked panel" and "narrowing the window closes the docked panel"
- [x] **AC-14** - Settings opened with a mouse shows no focus ring until the next key press · met 2026-12-16, keyboard checks "a click on the gear moves focus into Settings with no ring" and "Tab after the gear's click shows the standard ring"
- [x] **AC-15** - The docked panel stays open when the file panel collapses, and closing it then moves focus to the File panel button · met 2026-12-16, keyboard check "the docked panel stays when the file panel collapses"
- [x] **AC-16** - Opening Find leaves the docked panel open and closes the popover · met 2026-12-16, keyboard checks "opening Find leaves a docked Settings panel open and inert" and "opening Find closes the Settings popover"
- [x] **AC-17** - Settings is closed after a reload and opens on General, and the selected tab is kept until then · met 2026-12-16, keyboard check "a docked panel stays open across files, and the tab is kept until the page reloads"
- [x] **AC-18** - The second header row fits a 600px page area · met 2026-12-16, keyboard check "the second header row never runs past a 600px page area"
- [x] **AC-19** - The outline hides at a page area of 740px or less, with Settings docked or not · met 2026-12-16, keyboard check "the outline hides at a 740px page area and shows at 741px"

### Currently In Progress

None.

---

## Purpose

Settings moves from a popover inside the file panel to a panel docked beside it, with tabs and groups that leave room for more settings. The maintainer chose this layout and its details over four rounds of prototypes [S1]. It reverses "Full-panel settings sheet" under "Deliberately left out" in the settings spec [S2], so [decision 0004 (docked settings panel)](../../../decisions/0004-docked-settings-panel.md) records the reversal.

This spec covers the panel's shell: where it sits, how it looks, its tabs and their introductions, how it opens and closes, and when Settings opens as the popover instead. [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md) covers what fills the tabs: groups, changed-setting dots, resets and the option controls. The maintainer split the two on 2026-12-04 [S5]. The groundwork in [S-01 (settings groundwork)](../S-01_settings-groundwork/spec.md) ships first.

## Scope

### In Scope

- A docked Settings panel left of the file panel, 360px wide, with a Dock button that moves it to the right of the file panel. The viewer remembers the side.
- A tinted panel with a title band.
- Three tabs, General, Sidebar and Documents, each with an introduction and a window map.
- How the gear, the × button, Esc and a route change open and close the panel.
- The 600px page-area rule that decides between the docked panel and the popover.
- The decision record, and the docs that `AGENTS.md` names.

### Non-Goals

- The changes in S-01 (settings groundwork): the pointer-focus fix, the A− A+ percent order, the registry move, the outline width and the tree geometry.
- Groups, changed-setting dots, resets, option icons, the on/off layout and Quick look. [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md) covers them.
- A split sidebar, a flyout, or settings placed where they act. The maintainer dropped them in rounds 1 and 2 [S1].
- Scrolling tabs or a More menu. Three tabs squeeze into the panel for now [S1].
- Any new reader setting.

## Users / Actors

| Actor | Role | Interaction |
|-------|------|-------------|
| Reader on a wide window | Changes settings while watching the result | Opens the docked panel with the gear, and keeps it open while moving between files |
| Reader on a narrow window or phone | Changes settings in a small space | Uses the popover with the same tabs |
| Keyboard or screen reader user | Same, without a pointer | Moves through the gear, the tabs and the panel's controls by key |

## Requirements

### Placement and look

1. Settings opens as a full-height panel to the left of the file panel, 360px wide [S1]. It sits beside the page, not over it, so the page area narrows while the panel is open [S1, S5].
2. A Dock button moves the panel to the right of the file panel, between the file panel and the page, and back [S1]. The viewer remembers the side under an `rp.` storage key, as remembered state like the sidebar's width [S2, S5]. Reset all does not change it [S5]. A stored value that is not one of the two sides is ignored, and the panel opens on the left [S1, S3, S6].
3. The panel has a title band with a gear icon and the word "Settings", and no byline under it [S1].
4. The panel's background is tinted, so it reads as a different panel from the file panel [S1]. Muted text inside the tint still meets the contrast rule [S3].

### Tabs and introductions

5. The panel has three tabs across the top: General, Sidebar and Documents [S1]. They use the tab list pattern that the sidebar tabs use [S2, S3]. They squeeze to fit the panel's width [S1].
6. Each tab opens with one sentence on what it changes, the names of the parts of the window it changes, and a small map of the window that highlights those parts [S1]. The sentence does not end with one word alone on its last line [S1]. The tab's reset does not sit in the introduction [S1].
7. The introduction sentences, from the prototype, are [S5]:
   - General: "The interface as a whole: its colors, the size of panel text, and single-key shortcuts."
   - Sidebar: "The file panel: the folder tree, and the New, Updated, Authors and History lists. Each change shows as you make it."
   - Documents: "How rendered Markdown reads. These match the Text, Width and Doc theme controls at the foot of every document."

### Opening and closing

8. The gear toggles the panel [S5]. Opening it moves focus to the selected tab, where today's popover moves focus to the first selected option [S2, S5].
9. The × button closes the panel and returns focus to the gear, and so does Esc while focus is in the panel [S2, S5, S6]. A docked panel has no backdrop, so a click outside it does not close it [S5, S6].
10. The panel stays open across route changes, so a reader can watch a setting act on different files [S5].
11. The panel is non-modal. Tab and Shift+Tab can move focus out of it, into the file panel and the page [S5]. Left and Right never step files while focus is in the panel [S2, S3].

### Docking width

12. Settings docks only while the page area stays at least 600px wide after docking [S5]. The page area is the window's width less the file panel and the 360px panel. With the default 300px file panel, docking needs a window of 1260px or wider [model-inference]. The rule follows the file panel's width, which the reader can drag from 200 to 550px [S2, S5].
13. Below that, the gear opens the popover, which holds the same tabs [S1, S5]. [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md) puts the same groups in both forms.
14. The viewer checks the rule when the panel opens and whenever the window or the file panel changes width [S5]. When the page area falls below 600px while the panel is docked, the panel closes, and focus moves to the gear if it was inside the panel [S5, S6]. The reader's next press of the gear opens the popover.

### Docs and decision

15. Decision record 0004 is accepted, and the "Full-panel settings sheet" row in `docs/settings-spec.md` points to it [S2, S3, S5].
16. The change updates `docs/settings-spec.md`, with the dock side under Other remembered state, as well as `docs/design.md`, `docs/features.md`, `CHANGELOG.md`, `README.md` if its summary changes, and the screenshots in `docs/screenshots/` [S3, S5].

### Details settled for the build

17. A pointer press on the gear counts as a pointer press in Settings. Settings opened or closed with a mouse shows no focus ring until the next key press, and opened from the keyboard it shows the ring (D6).
18. When the file panel collapses, the docked panel stays open. If Settings closes while the gear is hidden, focus moves to the File panel button in the header [S8].
19. Opening Find closes the popover and leaves a docked panel open, inert behind Find [S8].
20. The viewer remembers neither the open state nor the selected tab across a reload. Settings starts closed, and first opens on General [S8].
21. While the file panel is collapsed, the floating Browse panel opens beside a docked panel, not over it, and a click in Settings leaves Browse open [model-inference].
22. Until S-03 adds groups, the settings keep their rows and order. Appearance becomes the General tab, and Tree and Lists are two headings in the Sidebar tab [S8].
23. When the second header row would run past the page area, the GitHub, Raw and History links drop their words and keep their icons and names [S8].
24. The outline hides when the page area is 740px wide or narrower, whatever form Settings takes. This replaces the 660px in S-01 (settings groundwork) (D7).

## Acceptance Criteria

```
AC-1: In a window where the page area would stay at least 600px wide after docking, the gear opens Settings as a full-height panel 360px wide, directly left of the file panel, with the page area beside it rather than under it. [S1, S5]
  Given: a 1440px window and the default 300px file panel
  When: the reader presses the gear
  Then: the panel is 360px wide and directly left of the file panel, and the page area is 780px wide

AC-2: The Dock button moves the docked panel to the other side of the file panel, and focus stays on the Dock button. [S1]

AC-3: After the reader docks the panel right of the file panel and reloads the page, the gear opens the panel right of the file panel. Reset all leaves the side unchanged, and a stored side that is not one of the two sides opens the panel on the left. [S1, S2, S3, S5]

AC-4: The panel's title band shows a gear icon and the word "Settings", and no byline. Its only other contents are the Dock and × buttons. [S1]

AC-5: The panel's computed background color differs from the file panel's in the light theme and in the dark theme. [S1]

AC-6: The three tabs, General, Sidebar and Documents, form a tablist in which Left and Right move between tabs and wrap, Home and End move to the first and last tab, and only the selected tab is a Tab stop. [S1, S2]

AC-7: Each tab's panel begins with its sentence from Requirement 7, a "Changes:" list naming the parts of the window it changes, and a window map with those parts highlighted. [S1, S5]

AC-8: With the panel closed, pressing the gear opens it and moves focus to the selected tab. With the panel open, pressing the gear closes it, and focus stays on the gear. [S5]

AC-9: Pressing the × button, or Esc while focus is in the panel, closes the panel and moves focus to the gear. [S2, S5, S6]

AC-10: With the panel open, opening another file from the tree keeps the panel open. [S5]

AC-11: With focus on the panel's last control, Tab moves focus out of the panel. Left and Right on a control in the panel do not step files. [S2, S3, S5]

AC-12: In a window where docking would leave a page area under 600px, the gear opens the popover with the same three tabs, and at 375px wide the page does not scroll sideways. [S5]
  Given: a 1100px window and the default 300px file panel
  When: the reader presses the gear
  Then: Settings opens as the popover, because docking would leave a 440px page area

AC-13: When the reader widens the file panel until the page area beside the docked panel falls under 600px, the panel closes, and focus moves to the gear if it was in the panel. [S5, S6]

AC-14: After a mouse click on the gear, the control in Settings that has focus shows no focus ring, and the next key press shows the standard ring. Opened from the keyboard, the ring shows at once. [D6]

AC-15: With the panel docked, collapsing the file panel leaves the panel open. Closing the panel then moves focus to the File panel button. [S8]

AC-16: With the panel docked, opening Find leaves the panel open and inert, and closing Find returns focus to it. With the popover open, opening Find closes the popover. [S8]

AC-17: After a reload Settings is closed, and the gear opens it on General. Before a reload, the gear opens it on the last selected tab. [S8]

AC-18: With a 600px page area, at M and XL interface text, the second header row does not scroll sideways, and its GitHub, Raw and History links keep their names. [S8]

AC-19: With the page area at 740px, the "On this page" outline and its Hide outline button are hidden. At 741px both show. Both hold with Settings docked and with it closed. [D7]
```

## Behavior / Examples

### Example 1: Docking and undocking (AC-1, AC-12, AC-13)

A reader in a 1440px window with the default 300px file panel presses the gear. Settings docks left of the file panel, and the page area is 780px. The reader drags the file panel to 550px. The page area would be 530px, so the panel closes. The reader presses the gear again, and Settings opens as the popover.

### Example 2: Watching settings act on files (AC-8, AC-10)

A reader presses the gear, and focus lands on the selected tab. The reader opens a file from the tree, then another. The panel stays open beside them, so the reader can change a setting and see it act on each file.

### Example 3: Keeping a side (AC-2, AC-3)

A reader presses the Dock button, and the panel moves between the file panel and the page. On the next visit, the panel opens on that side again. Reset all puts every setting back to its default and leaves the panel where it is.

## Non-Functional Requirements

| Category | Requirement | Source |
|----------|-------------|--------|
| Accessibility | Text, including muted text on the tint, meets 4.5 to 1 in both themes. Focus rings and graphics meet 3 to 1 | [S3] |
| Accessibility | Every control is a real button with a name, and the tabs use the tab list pattern | [S3] |
| Accessibility | At XL interface text, no tab label or title is clipped. The prototypes never checked this | [S2] |
| Security | The stored dock side is validated on load, because browser storage is untrusted | [S2, S3] |
| Testing | Each new check fails against the viewer from before the change. The checks "popover stays inside the panel" and "popover has four sections" in `tests/browser_checks.js` change with the layout | [S3, S4] |

## Revisions

| Date | Author | Type | Description |
|------|--------|------|-------------|
| 2026-12-04 | plab-spec | added | Initial draft created |
| 2026-12-07 | walk follow-up | added | Folded decisions D1 to D5 into the requirements and criteria: the 600px page-area docking rule (AC-1, AC-12, AC-13), the remembered dock side (AC-3), the open and close rules (AC-8 to AC-11), and the accepted decision 0004. Closed groups (D3) went to S-03 with the groups |
| 2026-12-07 | walk follow-up | superseded | Split on the maintainer's decision of 2026-12-04. The draft's AC-7 to AC-16, and the groups half of its AC-17, moved to [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md) as its AC-1, AC-2 and AC-4 to AC-11. The draft's AC-1 to AC-6 are now AC-1, AC-2 and AC-4 to AC-7, and the rest of its AC-17 is AC-12. This spec keeps the panel's shell |
| 2026-12-07 | walk follow-up | clarified | Recorded that the maintainer accepted the prototype details under Unverified Claims as written, on 2026-12-04 |
| 2026-12-07 | maintainer review | clarified | The maintainer accepted four rules the follow-ups had added without a decision: the left-side fallback, the Esc scope, no close on a click outside, and closing below a 600px page area. Requirements 2, 9 and 14, AC-9 and AC-13 now cite [S6] in place of model inference. The 1260px arithmetic and the toolbar assumption stay unverified |
| 2026-12-12 | S-01 implementation session | added | Added D6 (ring when the gear opens Settings with a mouse) and D7 (outline threshold beside a docked panel), on the maintainer's instruction. They are the two points that pull request 79 for S-01 (settings groundwork) left for this spec [S7]. Neither is decided |
| 2026-12-14 | maintainer decision walk | clarified | Recorded D6 as decided and D7 as provisional |
| 2026-12-16 | S-02 implementation session | added | Requirements 17 to 23 and AC-14 to AC-18: D6, three rules the spec did not cover (file panel collapse, Find, what a reload keeps) and the header row, which the maintainer approved before the build [S8]. Requirement 21 follows from them and was not asked about |
| 2026-12-16 | S-02 implementation session | clarified | AC-4 now allows for the Dock button, whose label is text in the title band. D1's two open measurements are taken, and D7 has the docked column widths |
| 2026-12-16 | maintainer review | added | D7 decided: the outline threshold rises from 660px to a 740px page area. Added Requirement 24 and AC-19 |

## Sources & Evidence

- **[S1]** The maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04. It was given against private prototypes, so its substance is summarized here. Round 1: the panel goes left of the tree, reads clearly as settings, and keeps the Dock button. Tabs go across the top, Quick look presets show, and a file's badge starts under the chevron. Tabs consolidate into tabs plus groups with room to grow, and each tab explains what it changes. Round 2: one highlight, not two. Layout B with no byline, at 360px. Tint and title band. On/off settings in one column, with no thumbnails. Three tabs with groups that are distinct and collapsible, squeezed for now. The introduction is a sentence and a window map, without runts, and without Reset. Words, with subtle icons where they mean something, such as width and light or dark. Dots and a tab reset. No hover preview. Round 3: a tab with one group drops its group header. Round 4: Card groups, Reset in the group header, and icons in options on. - class A
- **[S2]** Settings spec - `docs/settings-spec.md`: Rules for every preference, Storage, Settings popover, Reset to defaults, Other remembered state, Keyboard and screen readers (sidebar tabs, Settings), and Deliberately left out - class A
- **[S3]** Repository rules - `AGENTS.md`: Respect the registry, Follow the keyboard and screen-reader patterns, Meet contrast in both themes, Prove each new check, and the docs table - class A
- **[S4]** Browser checks - `tests/browser_checks.js` - class A
- **[S5]** The maintainer's decision walk of 2026-12-04: decisions D1 to D5 under Open Questions / Decisions below, the split of this spec into S-02 and S-03, and acceptance of the prototype details under Unverified Claims as written - class A
- **[S6]** The maintainer's acceptance, on 2026-12-07, of four rules the walk follow-ups added: the left-side fallback for a stored dock side, Esc only while focus is in the panel, no close on a click outside, and closing the panel when the page area falls below 600px - class A
- **[S7]** Pull request 79 for [S-01 (settings groundwork)](../S-01_settings-groundwork/spec.md), <https://github.com/prisant-labs/repo-pages/pull/79>: its open points 2 and 3, and the document column widths its keyboard checks log - class A
- **[S8]** The maintainer's approval, on 2026-12-16, of the three defaults, the placement of existing sections and the header row fix that the implementation session proposed before the build - class A

### Unverified Claims

The maintainer accepted these as written on 2026-12-04 [S5]. They still come from the prototypes, not from the maintainer's own words, so a review of the prototype on a desktop can amend them before this spec is built.

- "It sits beside the page, not over it, so the page area narrows while the panel is open" - Requirement 1
- The three introduction sentences - Requirement 7
- The "Changes:" list in each introduction - AC-7
- "Below that, the gear opens the popover, which holds the same tabs" - Requirement 13 and AC-12

These were added when the decisions were folded in. The maintainer accepted them as written on 2026-12-07 [S6], so they are no longer unverified, but the decisions themselves do not state them:

- "A stored value that is not one of the two sides is ignored, and the panel opens on the left" - Requirement 2 and AC-3
- "Esc while focus is in the panel" - Requirement 9 and AC-9. Because the panel is non-modal, Esc pressed in the tree or the page is left to the controls there
- "A click outside it does not close it" - Requirement 9
- "When the page area falls below 600px while the panel is docked, the panel closes, and focus moves to the gear if it was inside the panel" - Requirement 14 and AC-13

These two were open until the build measured them on 2026-12-16:

- "With the default 300px file panel, docking needs a window of 1260px or wider" - Requirement 12. Settings docks at 1260px and opens as the popover at 1259px
- D1 assumed that a 600px page area keeps the file toolbar on screen. It did for most files. On a Markdown file paired with an HTML page, the row ran 26px past the edge at M interface text and 81px at XL, so Requirement 23 fixes it

## Open Questions / Decisions

| ID | Title | Resolution | Status | Updated |
|----|-------|------------|--------|---------|
| D1 | Docking width | Option B, 600px page area | Decided | 2026-12-04 |
| D2 | Dock side remembered | Option A, remembered state | Decided | 2026-12-04 |
| D3 | Closed groups remembered | Option A, remembered state, now in S-03 | Decided | 2026-12-04 |
| D4 | Opening and closing the docked panel | Option A | Decided | 2026-12-04 |
| D5 | Decision 0004 accepted | Option A, accepted | Decided | 2026-12-04 |
| D6 | Ring when the gear opens Settings with a mouse | Option A, no ring after a mouse open | Decided | 2026-12-14 |
| D7 | Outline threshold beside a docked panel | Option D, 740px page area | Decided | 2026-12-16 |

### D1: Docking width (Decided)

**Summary.** Below what width does Settings open as the popover instead of docking?

**Context.** A docked 360px panel takes width from the page area. In the prototype, an 1100px window with a 300px file panel left a 440px page area, and the file toolbar ran off its right edge. S-01 (settings groundwork) makes the outline follow the page area, but other width rules still follow the window.

**Desired outcome.** Docking never leaves the page too narrow to read, and a reader can predict which form Settings takes.

**Options / approaches.**

* **Option A:** A fixed window width, such as 1200px. It is simple, but it ignores the file panel's width, which the reader can drag from 200 to 550px.
* **Option B:** Dock only when the page area would stay at least a set width, such as 600px, after docking. It holds for every file panel width, and the panel can undock when the reader widens the file panel.

**Recommendation.** Option B. It measures the thing that breaks, and it matches the page-area rule in S-01 (settings groundwork).

---

> **Maintainer decision:** Decided 2026-12-04 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option B
> * **Reasoning:** Chose the recommendation. It measures the page area, which is what breaks, and it matches the outline rule in S-01 (settings groundwork).
> * **Follow-up:** Write the rule into Requirement 20, AC-1 and AC-17 of this spec, as a clarified revision.
> * **Decided by / date:** jprisant / 2026-12-04
> * **Applied:** 2026-12-07, in Requirements 12 to 14, AC-1, AC-12 and AC-13

### D2: Dock side remembered (Decided)

**Summary.** Does the viewer remember which side the reader docked the panel on?

**Context.** The prototypes kept the Dock button, but did not store its side. The sidebar's width and collapsed state are remembered state today, and Reset does not touch them [S2].

**Desired outcome.** A reader who moves the panel does not have to move it again on every page load.

**Options / approaches.**

* **Option A:** Remember it as remembered state under an `rp.` key, which Reset does not touch.
* **Option B:** Make it a setting in the General tab, which Reset restores.
* **Option C:** Do not remember it.

**Recommendation.** Option A. The dock side is layout, like the sidebar's width, not a reading preference.

---

> **Maintainer decision:** Decided 2026-12-04 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** Chose the recommendation. The dock side is layout, like the sidebar's width, not a reading preference.
> * **Follow-up:** Add the dock side to Requirement 2 of this spec, and to Other remembered state in docs/settings-spec.md when the panel is built.
> * **Decided by / date:** jprisant / 2026-12-04
> * **Applied:** 2026-12-07, in Requirements 2 and 16 and AC-3

### D3: Closed groups remembered (Decided)

**Summary.** Does the viewer remember which groups the reader closed?

**Context.** The prototype remembered closed groups in browser storage. Open folders in the tree are remembered state today [S2].

**Desired outcome.** A reader who closes groups they never use does not see them open again.

**Options / approaches.**

* **Option A:** Remember them as remembered state under an `rp.` key, validated on load, and not reset by Reset all.
* **Option B:** Open every group each time Settings opens.

**Recommendation.** Option A. It matches open folders, and it keeps a growing panel short for each reader.

---

> **Maintainer decision:** Decided 2026-12-04 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** Chose the recommendation. It matches open folders, and it keeps a growing panel short for each reader.
> * **Follow-up:** Add closed groups to Requirement 8 of this spec, and to Other remembered state in docs/settings-spec.md when the panel is built.
> * **Decided by / date:** jprisant / 2026-12-04
> * **Applied:** 2026-12-07, in Requirement 3 and AC-3 of [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md), where the groups moved

### D4: Opening and closing the docked panel (Decided)

**Summary.** How do the gear, the × button, Esc and a route change behave for a docked panel?

**Context.** Today the gear toggles the popover, and ×, Esc and a click on the backdrop close it and return focus to the gear [S2]. A docked panel has no backdrop, and a reader may want it open while moving between files.

**Desired outcome.** The panel stays open as long as the reader wants it, and closing it always returns focus to the gear.

**Options / approaches.**

* **Option A:** The gear toggles the panel. Opening it moves focus to the selected tab, where today's popover moves it to the first selected option [S2]. × and Esc close it and return focus to the gear. The panel stays open across route changes, and it stays non-modal, so Tab can leave it.
* **Option B:** As Option A, but the panel closes on a route change.

**Recommendation.** Option A. Watching settings act on different files is the reason to dock the panel.

---

> **Maintainer decision:** Decided 2026-12-04 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** Chose the recommendation. Watching settings act on different files is the reason to dock the panel.
> * **Follow-up:** Add the open, close, focus and route-change rules to this spec as requirements and acceptance criteria.
> * **Decided by / date:** jprisant / 2026-12-04
> * **Applied:** 2026-12-07, in Requirements 8 to 11 and AC-8 to AC-11

### D5: Decision 0004 accepted (Decided)

**Summary.** Should decision 0004 (docked settings panel) be accepted?

**Context.** The settings spec lists "Full-panel settings sheet" under "Deliberately left out", with the note "Rejected in favor of the popover" [S2]. No tracked document says what that sheet looked like, so it is not certain that a docked side panel is the rejected design. The record treats it as a reversal, because both replace the popover with a full-height panel.

**Desired outcome.** The rejected list and the shipped design agree.

**Options / approaches.**

* **Option A:** Accept 0004. It replaces the row with a pointer to the record.
* **Option B:** Reject 0004 and keep the popover, with tabs and groups added inside it.

**Recommendation.** Option A. The maintainer chose the docked layout over four rounds.

---

> **Maintainer decision:** Decided 2026-12-04 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** Chose the recommendation, after four rounds of prototypes that chose the docked layout.
> * **Follow-up:** Set decision 0004's status to accepted, and replace the Full-panel settings sheet row in docs/settings-spec.md with a pointer to it.
> * **Decided by / date:** jprisant / 2026-12-04
> * **Applied:** 2026-12-07. Decision 0004 is accepted, and the row in `docs/settings-spec.md` points to it

### D6: Ring when the gear opens Settings with a mouse (Decided)

**Summary.** When a mouse click on the gear opens Settings, should the button that receives focus show a focus ring?

**Context.** S-01 (settings groundwork) removed the ring that a mouse press left on a button inside Settings or the doc footer. A `pointerdown` inside `#settingsDialog` or a `.md-footer` sets the class `pointer-pressed` on the root, and the next key press clears it [S7]. The gear sits outside both, so a mouse click on the gear still opens the popover with a ring on the first selected option. Pull request 79 left this as its open point 2 [S7]. Under D4, opening the docked panel moves focus to the selected tab, so the same ring would land on the tab. The ring was reported from the S-01 work, but it has not been measured in each browser engine.

**Desired outcome.** A reader who opens Settings with a mouse sees one highlight, and a keyboard reader still sees where focus went.

**Options / approaches.**

* **Option A:** Extend the pointer rule to the gear. A panel opened with a mouse shows no ring until the next key press, and a panel opened from the keyboard keeps the ring.
* **Option B:** Keep the ring. It shows a mouse reader where focus went, at the cost of a second highlight beside the selected tab's own.

**Recommendation.** Option A, with medium confidence. It applies S-01's rule to one more button, and it matches "one highlight, not two" from round 2 of the design review [S1]. The check would follow S-01's pattern in `tests/run_keyboard_checks.mjs`, in both of its click modes.

---

> **Maintainer decision:** Decided 2026-12-14 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** Chose the recommendation. It applies S-01's pointer rule to one more button, so a reader who opens Settings with a mouse sees one highlight.
> * **Follow-up:** Add the gear to the pointer rule as a requirement and acceptance criterion of this spec, with a check in `tests/run_keyboard_checks.mjs` in both click modes, when S-02 is built.
> * **Decided by / date:** jprisant / 2026-12-14

### D7: Outline threshold beside a docked panel (Decided)

**Summary.** Is a 660px page area still the right width at which to hide the outline, once a docked Settings panel can take 360px of the window?

**Context.** S-01 (settings groundwork) hides the outline while the page area is 660px or less, a choice its pull request marked as provisional [S7]. S-01's D1 (outline threshold) estimated that a 768px tablet window would leave the document about 488px beside the 280px outline. The keyboard checks in pull request 79 measured the document column instead [S7]:

| Page area | Window and file panel | Document column |
|---|---|---|
| 800px | 1100px window, default 300px file panel | 391px |
| 768px | 768px window, file panel a drawer | 419px |
| 661px | 661px window, file panel a drawer | 312px |
| 550px | 1100px window, 550px file panel, viewer from before S-01 | 141px |

This spec docks Settings only while the page area stays at least 600px (Requirement 12). Between 600px and 660px the outline is hidden. Just above 660px it returns, and the document keeps about 310px. A 488px column would need a page area of about 840px in the drawer range, and about 900px beside a docked file panel. Those two figures are inferred from the measurements above, not measured, so their confidence is low.

**Measured on 2026-12-16**, with Settings docked, the default 300px file panel, the demo's TPS reports page and the 660px threshold of that time:

| Window | Page area | Outline | Document column | Characters a line |
|---|---|---|---|---|
| 1260px | 600px | hidden | 508px | not counted |
| 1320px | 660px | hidden | 568px | not counted |
| 1321px | 661px | shown | 252px | not counted |
| 1366px | 706px | shown | 297px | about 41 |
| 1440px | 780px | shown | 371px | about 51 |
| 1536px | 876px | shown | 467px | not counted |
| 1680px | 1020px | shown | 611px | not counted |

Beside a docked file panel, the column is 409px narrower than the page area while the outline shows. The 310px estimate above came from the drawer layout, whose margins are smaller, so the real column just above the threshold is 252px. The same widths apply without Settings, in a 961px window.

**Desired outcome.** The outline shows only where the document beside it stays readable, and one rule serves both forms of Settings.

**Options / approaches.**

* **Option A:** Keep 660px. The default layouts stay as they are, and a docked panel can leave the document about 310px beside the outline.
* **Option B:** Raise the threshold so that the column stays near 488px, at a page area of about 840px to 900px. This also hides the outline in the default 1100px window, where it shows today.
* **Option C:** Let the outline narrow below 280px before it hides, so the document gives up less width.
* **Option D:** Raise the threshold to 740px. Added on 2026-12-16, after the measurements.

**Recommendation.** None yet. Measure the column with the panel docked while building S-02, and then choose. If the rule must stay the same for both forms of Settings, Option A changes the least.

**Recommendation after measuring, 2026-12-16.** Reopen D7, with medium confidence, and take Option D: hide the outline at a page area of 740px or less. The column then never falls under about 331px beside the file panel, which is about 45 characters a line. A 1366px window with Settings docked would hide the outline and give the document 614px. A 1440px one would keep it, and so would the default 1100px window and a 768px tablet. The cost is that the outline also hides without Settings in two ranges where it shows today: windows from 961px to 1040px, and windows from 661px to 740px, where the file panel is a drawer. The drawer range is the weaker case, because its column there is already 312px to about 391px.

---

> **Maintainer decision:** Decided 2026-12-16 by jprisant
>
> * **Status:** Decided. It replaces the provisional Option A of 2026-12-14, which kept 660px until the docked column was measured
> * **Choice:** Option D, hide the outline at a page area of 740px or less
> * **Reasoning:** Approved the recommendation after the measurements and the comparison pictures, with its cost stated.
> * **Decided by / date:** jprisant / 2026-12-16
> * **Applied:** 2026-12-16, in Requirement 24 and AC-19, and in S-01 (settings groundwork) as a superseded revision
