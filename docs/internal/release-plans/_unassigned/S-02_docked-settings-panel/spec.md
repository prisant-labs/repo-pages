---
id: S-02
title: Docked settings panel
type: spec
status: draft
created: 2026-12-04
updated: 2026-12-04
linked-effort: "the maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04"
linked-plan: null
ac-count: 17
source-count: 6
requires-human-review: true
spec-dependencies: [S-01]
priority: P2
---

# Spec: Docked settings panel

## Task Summary

**Status:** draft
**Last updated:** 2026-12-05 03:17 (UTC) by plab-spec
**Linked plan:** not yet planned
**Open questions:** 5
**Revisions:** 0

### Acceptance Criteria Fulfillment

- [ ] **AC-1** - On a wide window, Settings opens as a 360px full-height panel left of the file panel
- [ ] **AC-2** - The Dock button moves the panel to the other side of the file panel
- [ ] **AC-3** - The title band shows a gear and "Settings", with no byline
- [ ] **AC-4** - The panel's background is a tint that differs from the file panel's
- [ ] **AC-5** - General, Sidebar and Documents follow the tab list pattern
- [ ] **AC-6** - Each tab opens with a sentence, the parts it changes, and a window map
- [ ] **AC-7** - Each tab shows the groups and settings in Requirement 9, in order
- [ ] **AC-8** - A group header opens and closes its group
- [ ] **AC-9** - A closed group's header shows a summary of its values
- [ ] **AC-10** - A tab with one group shows no group header
- [ ] **AC-11** - A changed setting marks its row, its group header and its tab
- [ ] **AC-12** - A changed group's header offers Reset for that group only
- [ ] **AC-13** - A tab with no group headers offers its reset in the footer
- [ ] **AC-14** - Theme, Doc theme, Width and Sort options show an icon beside the word
- [ ] **AC-15** - On/off settings sit one per line, with sub-options directly under them
- [ ] **AC-16** - Quick look sets several Sidebar settings at once
- [ ] **AC-17** - Below the docking width, Settings opens as the popover with the same tabs and groups

### Currently In Progress

None.

---

## Purpose

Settings moves from a popover inside the file panel to a panel docked beside it, with tabs and groups that leave room for more settings. The maintainer chose this layout and its details over four rounds of prototypes [S1]. It reverses "Full-panel settings sheet" under "Deliberately left out" in the settings spec [S2], so [decision 0004 (docked settings panel)](../../../decisions/0004-docked-settings-panel.md) records the reversal. The groundwork in [S-01 (settings groundwork)](../S-01_settings-groundwork/spec.md) ships first.

## Scope

### In Scope

- A docked Settings panel left of the file panel, 360px wide, with a Dock button that moves it to the right of the file panel.
- A tinted panel with a title band.
- Three tabs, General, Sidebar and Documents, each with an introduction and a window map.
- Collapsible groups drawn as cards, with summaries when closed.
- Changed-setting dots, a Reset in each changed group's header, a footer reset for a tab with no group headers, and "Reset all".
- Icons beside the words in four option rows.
- Quick look, three buttons that each set several Sidebar settings.
- The popover, with the same tabs and groups, below the docking width.
- The decision record, and the docs that `AGENTS.md` names.

### Non-Goals

- The changes in S-01 (settings groundwork): the pointer-focus fix, the A− A+ percent order, the registry move, the outline width and the tree geometry.
- A split sidebar, a flyout, or settings placed where they act. The maintainer dropped them in rounds 1 and 2 [S1].
- Thumbnails, picture tiles and picture preset cards. The maintainer found they add noise [S1].
- A hover preview of an option. The maintainer said no [S1].
- Scrolling tabs or a More menu. Three tabs squeeze into the panel for now [S1].
- Any new reader setting, other than Quick look. Settings proposed in the prototypes, such as "Folders before files", are not part of this spec.
- The map's Color and Area. [Decision 0003 (map age color)](../../../decisions/0003-map-age-color.md) keeps them in the map's toolbar [S5].

## Users / Actors

| Actor | Role | Interaction |
|-------|------|-------------|
| Reader on a wide window | Changes settings while watching the result | Opens the docked panel with the gear, and keeps it open while reading |
| Reader on a narrow window or phone | Changes settings in a small space | Uses the popover with the same tabs and groups |
| Keyboard or screen reader user | Same, without a pointer | Moves through tabs, group headers and options by key |

## Requirements

### Placement and look

1. Settings opens as a full-height panel to the left of the file panel, 360px wide [S1]. It sits beside the page, not over it, so the page area narrows while the panel is open [model-inference].
2. A Dock button moves the panel to the right of the file panel, between the file panel and the page, and back [S1].
3. The panel has a title band with a gear icon and the word "Settings", and no byline under it [S1].
4. The panel's background is tinted, so it reads as a different panel from the file panel [S1]. Muted text inside the tint still meets the contrast rule [S3].

### Tabs and introductions

5. The panel has three tabs across the top: General, Sidebar and Documents [S1]. They use the tab list pattern that the sidebar tabs use [S2, S3]. They squeeze to fit the panel's width [S1].
6. Each tab opens with one sentence on what it changes, the names of the parts of the window it changes, and a small map of the window that highlights those parts [S1]. The sentence does not end with one word alone on its last line [S1]. The tab's reset does not sit in the introduction [S1].
7. The introduction sentences, from the prototype, are [model-inference]:
   - General: "The interface as a whole: its colors, the size of panel text, and single-key shortcuts."
   - Sidebar: "The file panel: the folder tree, and the New, Updated, Authors and History lists. Each change shows as you make it."
   - Documents: "How rendered Markdown reads. These match the Text, Width and Doc theme controls at the foot of every document."

### Groups

8. Groups sit inside tabs, so the panel grows by adding groups before it adds tabs [S1]. Groups are drawn as cards, and each group opens and closes from its header [S1].
9. The tabs hold these groups, in this order [model-inference]:

   | Tab | Group | Settings |
   |---|---|---|
   | General | Look | Theme, Interface text |
   | General | Keyboard | Single-key shortcuts |
   | Sidebar | Quick look | Quick look |
   | Sidebar | Text and spacing | Tree text, Folder indentation, Row density |
   | Sidebar | Lines and stripes | Vertical guide lines, Alternating row colors |
   | Sidebar | Icons and badges | Folder icons, File type badges, Item counts on folders |
   | Sidebar | Order and names | Sort, Wrap long names, Reveal the open file |
   | Sidebar | Lists | Start on tab, New and Updated show |
   | Documents | Reading | Text size, Width, Doc theme |

10. A closed group's header shows its current values in one line, such as "Text M · Default indent · Default rows" [model-inference]. A reader can check a group without opening it.
11. A tab with one group shows its settings with no group header, because the header would separate nothing [S1].

### Changed settings and reset

12. A setting that differs from its default shows a dot on its row, and the dot appears on its group header and on its tab too [S1]. The defaults come from the registry [S2, S4].
13. A group with a changed setting shows "Reset" in its header [S1]. Reset restores only that group's settings.
14. A tab with no group headers has nowhere to put a group's Reset. Its reset sits in the footer instead, as "Reset Documents (N)", and it shows only while N is above zero [model-inference].
15. The footer's button that resets everything reads "Reset all", in place of "Reset to defaults" [model-inference]. What it resets does not change [S2].

### Controls

16. Options stay words [S1]. Theme, Doc theme, Width and Sort show a small icon beside each word, because the shape carries meaning there [S1]. Folder indentation, Row density and the on/off rows stay words only [S1].
17. On/off settings sit in one column, one per line [S1]. Their sub-options, such as Stripes and Strength, appear directly under the setting they belong to, only while it is on [S1, S2].
18. Quick look offers three buttons, Tidy, Balanced and Detailed [S1]. Each sets several Sidebar settings at once, and every setting stays available on its own [model-inference]. The values, from the prototype, are [model-inference]:

    | Look | Folder indentation | Row density | Folder icons | Alternating row colors | Item counts on folders |
    |---|---|---|---|---|---|
    | Tidy | Compact | Compact | Off | Off | Off |
    | Balanced | Default | Default | Off | Off | On |
    | Detailed | Default | Comfortable | On | On | On |

19. The look whose values all match is shown as pressed. When none matches, the hint under the buttons reads "Your own mix" [model-inference].

### Narrow windows

20. Below the docking width, the gear opens the popover, which holds the same tabs and groups [model-inference]. The docking width is open decision D1 (docking width).

### Docs and decision

21. Decision record 0004 replaces the "Full-panel settings sheet" row in `docs/settings-spec.md` [S2, S4].
22. The change updates `docs/settings-spec.md`, `docs/design.md`, `docs/features.md`, `CHANGELOG.md`, `README.md` if its summary changes, and the screenshots in `docs/screenshots/` [S4].

## Acceptance Criteria

```
AC-1: In a window at or above the docking width, the gear opens Settings as a full-height panel 360px wide, directly left of the file panel, with the page area beside it rather than under it. [S1, model-inference]

AC-2: The Dock button moves the docked panel to the other side of the file panel, and focus stays on the Dock button. [S1]

AC-3: The panel's title band shows a gear icon and the word "Settings", and no other text. [S1]

AC-4: The panel's computed background color differs from the file panel's in the light theme and in the dark theme. [S1]

AC-5: The three tabs, General, Sidebar and Documents, form a tablist in which Left and Right move between tabs and wrap, Home and End move to the first and last tab, and only the selected tab is a Tab stop. [S1, S2]

AC-6: Each tab's panel begins with its sentence from Requirement 7, a "Changes:" list naming the parts of the window it changes, and a window map with those parts highlighted. [S1, model-inference]

AC-7: Each tab shows the groups and settings in the table in Requirement 9, in that order. [S1, model-inference]

AC-8: Each group header is a button whose aria-expanded state matches whether its settings are shown, and pressing it shows or hides them. [S1]
  Given: the Sidebar tab, with Text and spacing open
  When: the reader presses the Text and spacing header with Enter
  Then: its three settings are hidden, aria-expanded is false, and focus stays on the header

AC-9: A closed group's header shows its settings' current values on one line, separated by middle dots. [model-inference]

AC-10: The Documents tab shows Text size, Width and Doc theme directly under its introduction, with no group header. [S1]

AC-11: A setting that differs from its default shows a dot on its row, on its group header, and on its tab, and the tab's dot has a text equivalent for screen readers. [S1]

AC-12: A group with a changed setting shows Reset in its header, and pressing Reset restores that group's settings to their defaults, leaves other groups unchanged, and keeps focus on the group header. [S1]

AC-13: On a tab with no group headers, the footer shows "Reset <tab name> (N)" while N of its settings differ from their defaults, and pressing it restores them, hides the button, and moves focus to the tab. [model-inference]
  Given: the Documents tab, with Width set to Full
  When: the reader presses "Reset Documents (1)"
  Then: Width is Normal, the button is hidden, and focus is on the Documents tab

AC-14: Every option in Theme, Doc theme, Width and Sort shows an icon beside its word, the icons are hidden from screen readers, and no other option row shows icons. [S1]

AC-15: On/off settings are one per line, and each sub-option row appears directly under its setting only while that setting is on. [S1, S2]

AC-16: Pressing a Quick look button sets the five settings in the table in Requirement 18 to that look's values, and that button then shows as pressed. [S1, model-inference]

AC-17: In a window below the docking width, the gear opens the popover with the same tabs and groups, and at 375px wide the page does not scroll sideways. [model-inference]
```

## Behavior / Examples

### Example 1: Changing and undoing one group (AC-11, AC-12)

A reader opens Sidebar and sets Row density to Comfortable. A dot appears on the Row density row, on the "Text and spacing" header, and on the Sidebar tab. "Reset" appears in the "Text and spacing" header. The reader presses it. Row density returns to Default, the dots go, and focus stays on the "Text and spacing" header.

### Example 2: The tab with no group header (AC-10, AC-13)

The Documents tab has one group, so it shows its three rows without a header. A reader sets Width to Full. The footer shows "Reset Documents (1)" on its left and "Reset all" on its right. The reader presses "Reset Documents (1)". Width returns to Normal, the footer button hides, and focus moves to the Documents tab.

### Example 3: A closed group (AC-8, AC-9)

A reader closes "Text and spacing". Its header now reads "Text and spacing", then "Text M · Default indent · Default rows". The reader can see the values without opening it.

## Non-Functional Requirements

| Category | Requirement | Source |
|----------|-------------|--------|
| Accessibility | Text, including muted text on the tint, meets 4.5 to 1 in both themes. Focus rings and graphics meet 3 to 1 | [S3] |
| Accessibility | Every control is a real button with a name, a pressed state uses `aria-pressed`, and the tabs use the tab list pattern | [S3] |
| Accessibility | Left and Right never step files while focus is in the panel | [S2, S3] |
| Accessibility | At XL interface text, no tab, group header or option label is clipped. The prototypes never checked this | [S2] |
| Security | Any state the panel stores, such as closed groups or the dock side, is validated on load, because browser storage is untrusted | [S2, S3] |
| Testing | Each new check fails against the viewer from before the change. The checks "popover stays inside the panel" and "popover has four sections" in `tests/browser_checks.js` change with the layout | [S3, S6] |

## Revisions

| Date | Author | Type | Description |
|------|--------|------|-------------|
| 2026-12-04 | plab-spec | added | Initial draft created |

## Sources & Evidence

- **[S1]** The maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04. It was given against private prototypes, so its substance is summarized here. Round 1: the panel goes left of the tree, reads clearly as settings, and keeps the Dock button. Tabs go across the top, Quick look presets show, and a file's badge starts under the chevron. Tabs consolidate into tabs plus groups with room to grow, and each tab explains what it changes. Round 2: one highlight, not two. Layout B with no byline, at 360px. Tint and title band. On/off settings in one column, with no thumbnails. Three tabs with groups that are distinct and collapsible, squeezed for now. The introduction is a sentence and a window map, without runts, and without Reset. Words, with subtle icons where they mean something, such as width and light or dark. Dots and a tab reset. No hover preview. Round 3: a tab with one group drops its group header. Round 4: Card groups, Reset in the group header, and icons in options on. - class A
- **[S2]** Settings spec - `docs/settings-spec.md`: Rules for every preference, Storage, Settings popover, Reset to defaults, Keyboard and screen readers (sidebar tabs, Settings), and Deliberately left out - class A
- **[S3]** Repository rules - `AGENTS.md`: Respect the registry, Follow the keyboard and screen-reader patterns, Meet contrast in both themes, Prove each new check, and the docs table - class A
- **[S4]** The settings registry in the viewer - `viewer/index.html`, `KEYS` and `PREF_SPEC` - class A
- **[S5]** Decision 0003 (map age color) - `docs/internal/decisions/0003-map-age-color.md` - class A
- **[S6]** Browser checks - `tests/browser_checks.js` - class A

### Unverified Claims

These come from the prototypes, not from the maintainer's words. The maintainer saw them but did not choose them one by one.

- "It sits beside the page, not over it, so the page area narrows while the panel is open" - Requirement 1
- The three introduction sentences - Requirement 7
- The group names and which settings each holds - Requirement 9 and AC-7
- "A closed group's header shows its current values in one line" - Requirement 10 and AC-9
- The "Changes:" list in each introduction - AC-6
- "Its reset sits in the footer instead, as 'Reset Documents (N)'" - Requirement 14 and AC-13. It follows from combining two decisions, round 3's headerless tab and round 4's Reset in the header
- "The footer's button that resets everything reads 'Reset all'" - Requirement 15
- The Quick look values, and that every setting stays available on its own - Requirement 18
- "When none matches, the hint under the buttons reads 'Your own mix'" - Requirement 19
- "Below the docking width, the gear opens the popover, which holds the same tabs and groups" - Requirement 20 and AC-17

## Open Questions / Decisions

| ID | Title | Resolution | Status | Updated |
|----|-------|------------|--------|---------|
| D1 | Docking width | Option B, 600px page area | Decided | 2026-12-04 |
| D2 | Dock side remembered | Option A, remembered state | Decided | 2026-12-04 |
| D3 | Closed groups remembered | Option A, remembered state | Decided | 2026-12-04 |
| D4 | Opening and closing the docked panel | Option A | Decided | 2026-12-04 |
| D5 | Decision 0004 accepted | Option A, accepted | Decided | 2026-12-04 |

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
