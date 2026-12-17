---
id: S-01
title: Settings groundwork
type: spec
status: committed
created: 2026-12-04
updated: 2026-12-12
linked-effort: "the maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04"
linked-plan: null
ac-count: 11
source-count: 7
requires-human-review: true
priority: P2
---

# Spec: Settings groundwork

## Task Summary

**Status:** committed. Every criterion is met in pull request 79, which waits for the maintainer's review
**Last updated:** 2026-12-12 (UTC) by the implementation session
**Linked plan:** none. The spec was implemented directly, in pull request 79
**Open questions:** 0 in this spec. Its two remaining follow-ups are D6 and D7 in [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md)
**Revisions:** 6

### Acceptance Criteria Fulfillment

- [x] **AC-1** - A pointer press on a settings or doc footer control leaves focus on it with no focus ring · met 2026-12-12 in pull request 79, keyboard checks "a click on a Settings option leaves focus on it with no ring" and "a click on the doc footer's A+ leaves focus on it with no ring", in both themes, with a click that focuses the button and one that does not
- [x] **AC-2** - The next key press after a pointer press shows the standard focus ring · met 2026-12-12 in pull request 79, keyboard checks "Tab after a click in Settings shows the standard ring" and "Tab after a click in the doc footer shows the standard ring"
- [x] **AC-3** - The doc footer's Text group reads A−, A+, then the percent · met 2026-12-12 in pull request 79, browser check "the doc footer's Text group reads A−, A+, then the percent"
- [x] **AC-4** - The Settings Documents text row is an A−, A+, percent stepper over the same four steps · met 2026-12-12 in pull request 79, browser checks "Settings document text size reads A−, A+, then the percent" and "Settings document text steps through 80, 100, 120 and 150 percent"
- [x] **AC-5** - At an end of the steps in Settings, focus moves to the other button · met 2026-12-12 in pull request 79, browser check "focus stays on the pressed step button, and moves to the other one at an end" and keyboard check "in Settings, focus moves to the other text button at each end of the steps"
- [x] **AC-6** - The three document settings are registry entries · met 2026-12-12 in pull request 79, browser checks "the document settings are registry entries with unchanged keys", "defaults" and "stored values validated"
- [x] **AC-7** - Reset and every default read the document defaults from the registry alone · met 2026-12-12 in pull request 79, browser checks "Reset reads the document defaults from the registry" and "an invalid stored document value falls back to the registry default"
- [x] **AC-8** - The outline hides when the page area is narrower than 660px, whatever the window width · met 2026-12-12 in pull request 79, keyboard check "a 550px file panel in an 1100px window leaves a 550px page area and hides the outline"
- [x] **AC-9** - At the default panel width, the outline shows and hides as it does today · met 2026-12-12 in pull request 79, keyboard check "with the default file panel, the outline shows in a 1100px window and hides in a 900px one"
- [x] **AC-10** - A file row's content starts under the chevron of a folder at the same depth · met 2026-12-12 in pull request 79, browser check "tree geometry", at every indent mode and Tree text size, with folder icons and type badges on and off
- [x] **AC-11** - In a tablet-width window, where the file panel is a drawer, the outline shows · met 2026-12-12 in pull request 79, keyboard check "in a 768px window, where the file panel is a drawer, the outline shows beside the document"

### Currently In Progress

None.

---

## Purpose

This spec collects the changes that the docked settings panel in [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) and [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md) depends on. Each change also improves today's viewer, so each can ship on its own before the panel does. The maintainer asked for the focus fix, the text control order and the tree geometry during the settings panel design review [S1]. The settings spec parked the registry move "until the settings redesign" [S2]. The outline rule came from a measurement in the prototypes, and the maintainer then chose its threshold, a 660px page area, in decision D1 (outline threshold) [S6].

## Scope

### In Scope

- Hide the focus ring that appears after a pointer press on a control the viewer redraws, in the Settings popover and the doc footer.
- Reorder the doc footer's Text group to A−, A+, then the percent.
- Change the Settings popover's document Text size row from S, M, L and XL buttons to the same A−, A+ and percent stepper.
- Move the three document settings, Text size, Width and Doc theme, into the settings registry.
- Make the "On this page" outline hide on the width of the page area, not the width of the window.
- Start a file row's content under the chevron of a folder at the same depth.
- Update the docs that the `AGENTS.md` table names for each change.

### Non-Goals

- The docked settings panel and its tabs, which [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) covers, and its groups and resets, which [S-03 (settings groups and reset)](../S-03_settings-groups-and-reset/spec.md) covers.
- A stepper for Interface text or Tree text. The settings spec rejects it [S2].
- Other width rules that follow the window, such as the file toolbar. Only the outline is in scope here.
- Any change to how focus moves after a redraw. Focus still returns to the pressed control [S2].

## Users / Actors

| Actor | Role | Interaction |
|-------|------|-------------|
| Mouse or touch reader | Changes settings and reads documents | Clicks or taps controls in Settings and the doc footer |
| Keyboard reader | Same, without a pointer | Tabs to controls and presses Enter or Space |
| Reader on a narrow page area | Reads with a wide file panel or in a small window | Sees the document column with or without the outline |

## Requirements

### Focus after a pointer press

1. After a pointer press, the viewer redraws the Settings popover or the doc footer and returns focus to the pressed button. That rule stays [S2]. Chromium then draws the global `:focus-visible` ring around a button that already shows its selected style, so the reader sees two highlights [S5]. The maintainer found this "a bit much" [S1].
2. The ring must stay for keyboard readers. The ring hides only until the reader presses a key, and the focus ring rules in `design.md` are unchanged for keyboard use [S3, S4].

### Document text controls

3. The doc footer's Text group shows A− and A+ side by side, with the percent after them [S1]. Today it shows A−, the percent, then A+ [S2].
4. The Settings popover's document Text size row uses the same order and the same four steps, 80, 100, 120 and 150 percent, in place of S, M, L and XL [S1]. The settings spec rejects a stepper only for Interface text and Tree text, so this reverses no recorded decision [S2].
5. In both places, A− and A+ are disabled at the ends of the steps, and focus moves to the other button when one becomes disabled [S2].

### One registry of settings

6. Text size, Width and Doc theme keep their validators and defaults beside the Markdown reader controls today, and Reset sets their defaults by name [S2]. They move into the registry, so that every setting has one entry with its storage key, validator and default [S2, S4]. The per-group reset and changed-setting dots in S-03 (settings groups and reset) depend on that single list of defaults [model-inference].
7. The storage keys `rp.md.textScale`, `rp.md.width` and `rp.md.theme`, and the values they hold, do not change [S2]. Readers keep their stored choices.

### Outline width

8. The outline is 280px wide and hides when the window is narrower than 960px [S2, S5]. The file panel can be up to 550px wide [S2]. In a 1100px window with a 550px panel, the page area is 550px, and the outline leaves the document about 270px [model-inference]. The outline hides when the page area, not the window, is narrower than 660px [S6]. With the default 300px file panel, a 660px page area is a 960px window, so the default layout keeps today's behavior [S6].
9. A collapsed file panel gives the page area the whole window. So does a window of 860px or less, where the file panel becomes a drawer [S5]. The outline then follows the page area, so it shows in windows from 661px to 860px, where it is hidden today [S6]. In a 768px tablet window, the outline leaves the document about 488px [S6]. With the file panel collapsed, it also shows in windows from 861px to 959px, where it is hidden today [S7].

### Tree geometry

10. Today a file row's content starts one chevron width plus a gap to the right of where a folder row at the same depth draws its chevron, so it sits under that folder's icon or name [S5]. The maintainer chose to start it under the chevron instead [S1]. The guide line rule in `AGENTS.md` still holds at every indent mode and Tree text size [S4].

### Docs

11. Each change updates the docs that `AGENTS.md` names: `docs/features.md`, `CHANGELOG.md`, `docs/settings-spec.md` and `docs/design.md` [S4].

## Acceptance Criteria

```
AC-1: A pointer press on a control in the Settings popover or the doc footer leaves focus on that control with no focus ring drawn. [S1, S2]
  Given: the Settings popover is open, or a Markdown document with its footer is shown
  When: the reader clicks an option button, such as Row density Comfortable or the doc footer's A+
  Then: document.activeElement is the pressed button, and its computed outline-style is none

AC-2: After a pointer press, the next key press that moves focus shows the standard focus ring on the newly focused control. [S3, S4]
  Given: AC-1 has just happened
  When: the reader presses Tab
  Then: the newly focused control draws the ring that design.md describes, measured at 3 to 1 or more by tests/run_keyboard_checks.mjs

AC-3: The doc footer's Text group shows, in order, A−, A+, then the current percent. [S1]

AC-4: The Settings popover's document Text size row shows A−, A+, then the percent, and steps through 80, 100, 120 and 150 percent. [S1, S2]

AC-5: In the Settings popover, when A− or A+ becomes disabled at an end of the steps, focus moves to the other button. [S2]

AC-6: Text size, Width and Doc theme each have a registry entry holding their storage key, validator and default, with the storage keys unchanged. [S2, S4]

AC-7: Changing a document setting's default in its registry entry alone changes the value that Reset restores and the value that an invalid stored value falls back to. [S2]

AC-8: The "On this page" outline is hidden when the page area is narrower than 660px, whatever the window width. [S6]
  Given: a 1100px window, a 550px file panel, and a full-page Markdown document with h2 headings
  When: the document renders
  Then: the page area is 550px, and the outline is not displayed

AC-9: With the default 300px file panel, the outline is displayed in a 1100px window and hidden in a 900px window. [S2, S6]

AC-10: The left edge of a file row's first item is within 2px of the left edge of the chevron that a folder row at the same depth draws, with folder icons on or off, at every indent mode and Tree text size. [S1, S4]

AC-11: In a 768px window, where the file panel is a drawer and the page area is the whole window, the outline is displayed beside a full-page Markdown document with h2 headings. [S5, S6]
```

## Behavior / Examples

### Example 1: Mouse, then keyboard (AC-1, AC-2)

A reader clicks Comfortable under Row density. Comfortable shows its selected style, and no ring appears around it. The reader then presses Tab. The ring appears on the next control as usual. A reader who uses only the keyboard sees no change from today.

### Example 2: A wide file panel (AC-8, AC-9)

A reader drags the file panel to 550px in an 1100px window. Today the outline still shows and squeezes the document. After this change the outline hides, and the document takes the page area. When the reader collapses the panel with `[`, the page area becomes the whole window, and the outline returns.

### Example 3: A tablet (AC-11)

A reader opens a long document on a 768px tablet. The file panel is a drawer, so the page area is the whole 768px. Today the outline is hidden there. After this change the outline shows, and the document column is about 488px wide.

## Non-Functional Requirements

| Category | Requirement | Source |
|----------|-------------|--------|
| Accessibility | Focus rings keep 3 to 1 contrast in both themes wherever they still show | [S3, S4] |
| Accessibility | A keyboard reader can always see which control has focus | [S4] |
| Compatibility | Stored values from today's viewer stay valid, and the storage keys do not change | [S2] |
| Testing | Each new check fails against the viewer from before the change | [S4] |

## Revisions

| Date | Author | Type | Description |
|------|--------|------|-------------|
| 2026-12-04 | plab-spec | added | Initial draft created |
| 2026-12-07 | walk follow-up | clarified | Set the outline threshold to a 660px page area, as decided under D1 (outline threshold), in Requirements 8 and 9 and AC-8 and AC-9. Pointed the groups and resets at the new S-03 (settings groups and reset) |
| 2026-12-07 | walk follow-up | added | AC-11 and Example 3, for the tablet range where the outline now shows under D1 |
| 2026-12-07 | maintainer review | clarified | The maintainer accepted the 861px to 959px range in Requirement 9, which the follow-ups had added without a decision. It now cites [S7] and has left Unverified Claims |
| 2026-12-12 | implementation session | promoted | Implemented every criterion and set the status to committed. Provisionally, the outline hides at a page area of 660px or less, which keeps the default layout exactly as before and matches "661px to 860px" in Requirement 9 and D1. AC-8 says "narrower than 660px", which leaves a 660px page area open. The keyboard checks hold the edge: a 661px drawer window shows the outline, and a 660px one hides it. The focus ring in Requirement 1 was reproduced only with a click that does not focus the button, as in Safari and Firefox on macOS. A click that focuses the button, as in Chromium on Windows, showed no ring before the change. Nothing was run on a Mac. No AC text changed |
| 2026-12-12 | maintainer review | clarified | On the maintainer's instruction, the Hide outline button now follows the same page-area rule as the outline, in pull request 79. It used to hide in a window of 860px or less, so the outline could not be hidden on a tablet. The pull request's other two follow-ups moved to [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) as D6 (ring when the gear opens Settings with a mouse) and D7 (outline threshold beside a docked panel). No AC text changed |
| 2026-12-16 | S-02 implementation session | superseded | The maintainer raised the outline threshold from a 660px to a 740px page area, as D7 (outline threshold beside a docked panel) in [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md). It replaces the 660px in Requirements 8 and 9, AC-8 and D1 here, and the outline no longer shows in drawer windows from 661px to 740px. No AC text changed |

## Sources & Evidence

- **[S1]** The maintainer's settings panel design review, rounds 1 to 4, 2026-11-06 to 2026-12-04. It was given against private prototypes, so its substance is summarized here. For this spec it said four things. Two highlights after a click are "a bit much". The doc footer text sizer reads A−, A+, then the percent, and so does the settings row. A file's badge starts under the chevron. The settings redesign goes ahead as a docked panel, which [S-02 (docked settings panel)](../S-02_docked-settings-panel/spec.md) specifies. - class A
- **[S2]** Settings spec - `docs/settings-spec.md`: Storage (the parked registry move), Settings popover (focus after a change), Markdown reader controls, "On this page" outline, Other remembered state (panel width), Keyboard and screen readers (the doc footer rule), and Deliberately left out - class A
- **[S3]** Design notes - `docs/design.md`, Focus rings - class A
- **[S4]** Repository rules - `AGENTS.md`: Respect the registry, Check geometry, Meet contrast in both themes, Prove each new check, and the docs table - class A
- **[S5]** The viewer - `viewer/index.html`: the global `:focus-visible` rule, the redraw that refocuses the pressed control, the outline's `max-width: 960px` rule, the file panel's `max-width: 860px` drawer rule, and the `.tree-file` left padding - class A
- **[S6]** The maintainer's decision D1 (outline threshold), 2026-12-04, recorded under Open Questions / Decisions below - class A
- **[S7]** The maintainer's acceptance, on 2026-12-07, of the rule the walk follow-ups added: with the file panel collapsed, the outline also shows in windows from 861px to 959px - class A

### Unverified Claims

- "The outline rule came from a measurement in the prototypes" - appears in Purpose
- "The per-group reset and changed-setting dots in S-03 depend on that single list of defaults" - appears in Requirements 6
- "In a 1100px window with a 550px panel, the page area is 550px, and the outline leaves the document about 270px" - appears in Requirements 8. It is arithmetic from [S2]. On 2026-12-12 the viewer from before the change measured a 141px document column there, because the page's padding and the gap beside the outline also take width
- "In a 768px tablet window, the outline leaves the document about 488px" - appears in Requirements 9. It is arithmetic from [S2] and [S5]. On 2026-12-12 the implemented viewer measured a 419px document column at 768px and 312px at 661px. The default desktop layout, a 1100px window with the 300px panel, measured 391px

## Open Questions / Decisions

| ID | Title | Resolution | Status | Updated |
|----|-------|------------|--------|---------|
| D1 | Outline threshold | Option A, 660px page area. Superseded on 2026-12-16 by D7 in S-02, which set 740px | Superseded | 2026-12-16 |

### D1: Outline threshold (Decided)

**Summary.** Below what page-area width should the outline hide?

**Context.** Today the outline hides below a 960px window [S2]. Between 861px and 960px the file panel is docked, so with the default 300px panel the outline hides below a page area of about 660px. At 860px or less the file panel is a drawer, and the page area is the whole window [S5]. No single page-area width reproduces both cases, so every option changes something in the drawer range.

**Desired outcome.** The outline never squeezes the document column below a readable width, and the docked default layout behaves as it does today.

**Options / approaches.**

* **Option A:** Hide below a 660px page area. The docked default layout keeps today's behavior. In the drawer range, the outline starts to show in windows from 661px to 860px, such as a 768px tablet, leaving the document about 488px.
* **Option B:** Hide when the document column would fall below a reading width, such as 480px, beside the 280px outline. That is a 760px page area. The document always gets at least 480px. With the default panel the outline hides below a 1060px window instead of 960px, and it shows in drawer windows from 761px to 860px.
* **Option C:** Use the page area while the file panel is docked, and keep hiding the outline at 860px or less. Nothing changes in the drawer range, at the cost of two rules.

**Recommendation.** Option A, with medium confidence. It keeps the docked default unchanged, and a 488px document column beside the outline is still readable. Choose C if tablets should keep today's layout exactly.

---

> **Maintainer decision:** Decided 2026-12-04 by jprisant
>
> * **Status:** Decided
> * **Choice:** Option A
> * **Reasoning:** Chose the recommendation. The docked default layout keeps today's behavior, and a 488px column beside the outline is still readable.
> * **Follow-up:** Set the threshold in Requirement 8 and AC-8 of this spec to a 660px page area, as a clarified revision.
> * **Decided by / date:** jprisant / 2026-12-04
> * **Applied:** 2026-12-07, in Requirements 8 and 9, AC-8, AC-9 and the new AC-11
