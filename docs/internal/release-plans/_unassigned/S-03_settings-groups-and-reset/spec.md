---
id: S-03
title: Settings groups and reset
type: spec
status: committed
created: 2026-12-07
updated: 2026-12-17
linked-effort: "the maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04"
linked-plan: null
ac-count: 11
source-count: 7
requires-human-review: true
spec-dependencies: [S-01, S-02]
priority: P2
---

# Spec: Settings groups and reset

## Task Summary

**Status:** committed. Every criterion is met on the branch `feat/settings-groups-reset`
**Last updated:** 2026-12-17 by the implementation session
**Linked plan:** none. The spec was implemented directly, in two parts: the groups, then the dots, resets and Quick look
**Open questions:** 0
**Revisions:** 4

### Acceptance Criteria Fulfillment

- [x] **AC-1** - Each tab shows the groups and settings in Requirement 2, in order, in the panel and the popover · met 2026-12-17, browser check "each Settings tab holds its groups and their settings, in order" and keyboard check "in the docked panel and in the popover, each tab shows its groups and their settings in order"
- [x] **AC-2** - A group header opens and closes its group · met 2026-12-17, browser check "pressing a group header hides and shows its settings, sets aria-expanded to match, and keeps focus on the header" and keyboard check "Enter and Space close and open a group from its header"
- [x] **AC-3** - Closed groups are remembered across page loads, and Reset all leaves them closed · met 2026-12-17, browser check "closing a group saves its name under rp.settings.closed, and Reset all leaves it closed and saved" and keyboard checks "a closed group stays closed after a reload and after Reset all" and "a stored list of closed groups that is damaged or names no group is ignored"
- [x] **AC-4** - A closed group's header shows a summary of its values · met 2026-12-17, browser check "a closed group's header shows its settings' values on one line, separated by middle dots"
- [x] **AC-5** - A tab with one group shows no group header · met 2026-12-17, browser check "the Documents tab shows Text size, Width and Doc theme directly under its introduction, with no group header"
- [x] **AC-6** - A changed setting marks its row, its group header and its tab · met 2026-12-17, browser checks "a changed setting shows a dot on its row, its group header and its tab, each with words for a screen reader" and "every setting that has a row shows its dot", keyboard checks "a screen reader hears a changed tab, group and row" and "with settings changed, dots have 3:1 contrast"
- [x] **AC-7** - A changed group's header offers Reset for that group only · met 2026-12-17, browser check "Reset in a changed group's header restores only that group, keeps focus on the header" and keyboard check "on a changed group, Tab goes from its header to its Reset"
- [x] **AC-8** - A tab with no group headers offers its reset in the footer · met 2026-12-17, browser check "a tab with no group headers shows 'Reset <tab name> (N)' in the footer only while N is above zero" and keyboard check "on a tab with no group headers, Tab reaches 'Reset <tab> (N)' just before Reset all"
- [x] **AC-9** - Theme, Doc theme, Width and Sort options show an icon beside the word · met 2026-12-17, browser check "Theme, Doc theme, Width and Sort options have an icon before the word, hidden from screen readers"
- [x] **AC-10** - On/off settings sit one per line, with sub-options directly under them · met 2026-12-17, browser check "on/off settings sit one per line in one column, and each one's sub-options follow it in its group, only while it is on"
- [x] **AC-11** - Quick look sets several Sidebar settings at once · met 2026-12-17, browser check "Quick look has Tidy, Balanced and Detailed, each sets its five settings and shows as pressed" and keyboard check "Quick look buttons press with Enter and Space"

### Currently In Progress

None.

---

## Purpose

This spec fills the tabs of the docked settings panel in [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md). It covers the groups inside each tab, the dots that mark changed settings, the resets, and the option controls. The maintainer chose these over four rounds of prototypes [S1], and split them out of S-02 on 2026-12-04 [S7]. They depend on two things: the single list of defaults that [S-01 (settings groundwork)](../S-01_settings-groundwork/spec.md) builds, and the panel and tabs that S-02 builds.

## Scope

### In Scope

- Collapsible groups drawn as cards, with summaries when closed. The viewer remembers which groups the reader closed.
- The same groups in the docked panel and in the popover.
- Changed-setting dots, a Reset in each changed group's header, a footer reset for a tab with no group headers, and "Reset all".
- Icons beside the words in four option rows.
- On/off settings one per line, with their sub-options under them.
- Quick look, three buttons that each set several Sidebar settings.
- The docs that `AGENTS.md` names.

### Non-Goals

- The panel's shell: its placement, look, tabs, introductions, opening and closing, and the docking width. [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) covers them.
- The changes in S-01 (settings groundwork), including the registry move this spec relies on.
- Thumbnails, picture tiles and picture preset cards. The maintainer found they add noise [S1].
- A hover preview of an option. The maintainer said no [S1].
- Any new reader setting, other than Quick look. Settings proposed in the prototypes, such as "Folders before files", are not part of this spec.
- The map's Color and Area. [Decision 0003 (map age color)](../../../decisions/0003-map-age-color.md) keeps them in the map's toolbar [S5].

## Users / Actors

| Actor | Role | Interaction |
|-------|------|-------------|
| Reader on a wide window | Changes settings while watching the result | Opens and closes groups, changes options and resets them in the docked panel |
| Reader on a narrow window or phone | Changes settings in a small space | Uses the same groups in the popover |
| Keyboard or screen reader user | Same, without a pointer | Moves through group headers, options and resets by key, and hears which settings changed |

## Requirements

### Groups

1. Groups sit inside tabs, so the panel grows by adding groups before it adds tabs [S1]. Groups are drawn as cards, and each group opens and closes from its header [S1].
2. The tabs hold these groups, in this order [S7]:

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

3. The viewer remembers which groups the reader closed, under an `rp.` storage key, as remembered state like open folders in the tree [S2, S7]. The stored value is validated on load, and anything that is not a known group is ignored [S3, S7]. Reset all does not reopen closed groups [S7].
4. A closed group's header shows its current values in one line, such as "Text M · Default indent · Default rows" [S7]. A reader can check a group without opening it.
5. A tab with one group shows its settings with no group header, because the header would separate nothing [S1].
6. The popover that opens below the docking width holds the same groups as the docked panel [S1, S7].

### Changed settings and reset

7. A setting that differs from its default shows a dot on its row, and the dot appears on its group header and on its tab too [S1]. The defaults come from the registry [S2, S4], which holds every setting's default once S-01 moves the three document settings into it.
8. A group with a changed setting shows "Reset" in its header [S1]. Reset restores only that group's settings.
9. A tab with no group headers has nowhere to put a group's Reset. Its reset sits in the footer instead, as "Reset Documents (N)", and it shows only while N is above zero [S7]. This follows from combining round 3's headerless tab with round 4's Reset in the header [S1].
10. The footer's button that resets everything reads "Reset all", in place of "Reset to defaults" [S7]. What it resets does not change [S2]. It leaves remembered state alone, including the dock side and closed groups [S2, S7].

### Controls

11. Options stay words [S1]. Theme, Doc theme, Width and Sort show a small icon beside each word, because the shape carries meaning there [S1]. Folder indentation, Row density and the on/off rows stay words only [S1].
12. On/off settings sit in one column, one per line [S1]. Their sub-options, such as Stripes and Strength, appear directly under the setting they belong to, only while it is on [S1, S2].
13. Quick look offers three buttons, Tidy, Balanced and Detailed [S1]. Each sets several Sidebar settings at once, and every setting stays available on its own [S7]. The values, from the prototype, are [S7]:

    | Look | Folder indentation | Row density | Folder icons | Alternating row colors | Item counts on folders |
    |---|---|---|---|---|---|
    | Tidy | Compact | Compact | Off | Off | Off |
    | Balanced | Default | Default | Off | Off | On |
    | Detailed | Default | Comfortable | On | On | On |

14. The look whose values all match is shown as pressed. When none matches, the hint under the buttons reads "Your own mix" [S7].

### Docs

15. The change updates `docs/settings-spec.md`, with closed groups under Other remembered state and the "Reset all" wording, as well as `docs/design.md`, `docs/features.md` and `CHANGELOG.md` [S3, S7].

## Acceptance Criteria

```
AC-1: Each tab, in the docked panel and in the popover, shows the groups and settings in the table in Requirement 2, in that order. [S1, S7]

AC-2: Each group header is a button whose aria-expanded state matches whether its settings are shown, and pressing it shows or hides them. [S1]
  Given: the Sidebar tab, with Text and spacing open
  When: the reader presses the Text and spacing header with Enter
  Then: its three settings are hidden, aria-expanded is false, and focus stays on the header

AC-3: A group the reader closes stays closed after a page reload and after Reset all. A stored value that names no known group is ignored, and every group opens. [S2, S3, S7]
  Given: the Sidebar tab, with Lines and stripes closed
  When: the reader reloads the page, opens Settings, and presses Reset all
  Then: Lines and stripes is still closed, and its header shows its values

AC-4: A closed group's header shows its settings' current values on one line, separated by middle dots. [S7]

AC-5: The Documents tab shows Text size, Width and Doc theme directly under its introduction, with no group header. [S1]

AC-6: A setting that differs from its default shows a dot on its row, on its group header, and on its tab, and the tab's dot has a text equivalent for screen readers. [S1]

AC-7: A group with a changed setting shows Reset in its header, and pressing Reset restores that group's settings to their defaults, leaves other groups unchanged, and keeps focus on the group header. [S1]

AC-8: On a tab with no group headers, the footer shows "Reset <tab name> (N)" while N of its settings differ from their defaults, and pressing it restores them, hides the button, and moves focus to the tab. [S1, S7]
  Given: the Documents tab, with Width set to Full
  When: the reader presses "Reset Documents (1)"
  Then: Width is Normal, the button is hidden, and focus is on the Documents tab

AC-9: Every option in Theme, Doc theme, Width and Sort shows an icon beside its word, the icons are hidden from screen readers, and no other option row shows icons. [S1]

AC-10: On/off settings are one per line, and each sub-option row appears directly under its setting only while that setting is on. [S1, S2]

AC-11: Pressing a Quick look button sets the five settings in the table in Requirement 13 to that look's values, and that button then shows as pressed. [S1, S7]
```

## Behavior / Examples

### Example 1: Changing and undoing one group (AC-6, AC-7)

A reader opens Sidebar and sets Row density to Comfortable. A dot appears on the Row density row, on the "Text and spacing" header, and on the Sidebar tab. "Reset" appears in the "Text and spacing" header. The reader presses it. Row density returns to Default, the dots go, and focus stays on the "Text and spacing" header.

### Example 2: The tab with no group header (AC-5, AC-8)

The Documents tab has one group, so it shows its three rows without a header. A reader sets Width to Full. The footer shows "Reset Documents (1)" on its left and "Reset all" on its right. The reader presses "Reset Documents (1)". Width returns to Normal, the footer button hides, and focus moves to the Documents tab.

### Example 3: A closed group (AC-2, AC-3, AC-4)

A reader closes "Text and spacing". Its header now reads "Text and spacing", then "Text M · Default indent · Default rows". The reader can see the values without opening it. On the next visit the group is still closed.

## Non-Functional Requirements

| Category | Requirement | Source |
|----------|-------------|--------|
| Accessibility | Text, including summaries and muted text on the tint, meets 4.5 to 1 in both themes. Dots, focus rings and graphics meet 3 to 1 | [S3] |
| Accessibility | Every control is a real button with a name, and a pressed state uses `aria-pressed` | [S3] |
| Accessibility | At XL interface text, no group header, summary or option label is clipped. The prototypes never checked this | [S2] |
| Security | The stored list of closed groups is validated on load, because browser storage is untrusted | [S2, S3] |
| Testing | Each new check fails against the viewer from before the change. The check "popover has four sections" in `tests/browser_checks.js` changes with the groups | [S3, S6] |

## Revisions

| Date | Author | Type | Description |
|------|--------|------|-------------|
| 2026-12-07 | walk follow-up | added | Split from [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) on the maintainer's decision of 2026-12-04. S-02's draft AC-7 to AC-16 became AC-1, AC-2 and AC-4 to AC-11 here, and AC-1 gained the groups half of S-02's draft AC-17. AC-3 is new, from S-02 decision D3 (closed groups remembered) |
| 2026-12-07 | walk follow-up | clarified | Recorded that the maintainer accepted the prototype details under Unverified Claims as written, on 2026-12-04 |
| 2026-12-07 | desktop review | clarified | The maintainer reviewed the v3 prototype on a desktop, in a 1798 by 1143 window in light theme, and kept Card groups, Reset in the group header and icons in options. No requirement or criterion changed. The prototype does not implement the dock rules, so this review did not cover the rules S-02 lists as unreviewed |
| 2026-12-17 | S-03 implementation session | clarified | Settled the points the requirements left open. The Quick look group has a header and can close, so `looks` joins the group names the viewer remembers (Requirement 3), and it holds no setting of its own, so it never shows a dot or a Reset. A setting with sub-options counts as changed through the sub-options it shows, so a value kept while its switch is off draws no dot (Requirement 7). A sub-option row carries its own dot. N in "Reset <tab name> (N)" counts settings and not storage keys (Requirement 9). A dot's words for a screen reader are " (changed)" inside the row's label, the group's header and the tab's name (AC-6). Where a header is too narrow for Reset beside its button, Reset drops to its own line

## Sources & Evidence

- **[S1]** The maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04. It was given against private prototypes, so its substance is summarized here. Round 1: tabs consolidate into tabs plus groups with room to grow, and Quick look presets show. Round 2: on/off settings in one column, with no thumbnails. Three tabs with groups that are distinct and collapsible. Words, with subtle icons where they mean something, such as width and light or dark. Dots and a tab reset. No hover preview. Round 3: a tab with one group drops its group header. Round 4: Card groups, Reset in the group header, and icons in options on. A desktop review of the v3 prototype on 2026-12-07, in a 1798 by 1143 window in light theme, kept all three. [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) carries the full summary - class A
- **[S2]** Settings spec - `docs/settings-spec.md`: Rules for every preference, Storage, Settings popover, Reset to defaults, Other remembered state, and Keyboard and screen readers - class A
- **[S3]** Repository rules - `AGENTS.md`: Respect the registry, Follow the keyboard and screen-reader patterns, Meet contrast in both themes, Prove each new check, and the docs table - class A
- **[S4]** The settings registry in the viewer - `viewer/index.html`, `KEYS` and `PREF_SPEC` - class A
- **[S5]** Decision 0003 (map age color) - `docs/internal/decisions/0003-map-age-color.md` - class A
- **[S6]** Browser checks - `tests/browser_checks.js` - class A
- **[S7]** The maintainer's decision walk of 2026-12-04, recorded in [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) under Open Questions / Decisions: D3 (closed groups remembered), the split of S-02 into S-02 and this spec, and acceptance of the prototype details under Unverified Claims as written - class A

### Unverified Claims

The maintainer accepted these as written on 2026-12-04 [S7]. They still come from the prototypes, not from the maintainer's own words, so a review of the prototype on a desktop can amend them before this spec is built.

- The group names and which settings each holds - Requirement 2 and AC-1
- "A closed group's header shows its current values in one line" - Requirement 4 and AC-4
- "Its reset sits in the footer instead, as 'Reset Documents (N)'" - Requirement 9 and AC-8
- "The footer's button that resets everything reads 'Reset all'" - Requirement 10
- The Quick look values, and that every setting stays available on its own - Requirement 13
- "When none matches, the hint under the buttons reads 'Your own mix'" - Requirement 14

## Open Questions / Decisions

None. The one decision about groups, D3 (closed groups remembered), was settled in [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) before the split.
