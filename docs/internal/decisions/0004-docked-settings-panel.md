---
status: accepted
date: 2026-12-04
---

# A docked settings panel in place of the popover

## Context and problem statement

Settings opens as a popover inside the file panel. It has four sections in one scrolling column, and its width follows the file panel [settings spec](../../settings-spec.md#settings-popover). The popover already holds 24 settings, and more are proposed. A single column that grows downward makes settings harder to find. While the popover is open, it also covers part of the tree that many of its settings change.

The settings spec lists "Full-panel settings sheet" under "Deliberately left out", with the note "Rejected in favor of the popover". No tracked document describes that sheet. A docked panel also replaces the popover with a full-height panel, so this record treats it as a reversal of that row and not as a new idea.

## Decision drivers

- Leave room for more settings without one long column.
- Let the reader see a change on the tree or the document while making it.
- Make the panel read clearly as settings, distinct from the file panel.
- Keep the keyboard, screen-reader and contrast rules in `AGENTS.md`.
- Keep a form that works on a phone.

## Considered options

The maintainer reviewed four rounds of prototypes between 2026-11-06 and 2026-12-04.

- **A. Beside the tree.** A panel between the file panel and the page.
- **B. Left of the tree.** A panel at the window's left edge, with the file panel to its right.
- **C. A flyout** from the gear, over the page.
- **D. A split sidebar.** Settings in the lower part of the file panel.
- **E. Options where they act.** Tree settings in the tree's toolbar, document settings in the doc footer, and so on.
- **F. Keep the popover**, with tabs and groups added inside it.

## Decision outcome

Chosen option: **B**, left of the tree, with a Dock button that moves it to position A. It is 360px wide, tinted, and has a title band. It holds three tabs, General, Sidebar and Documents, with collapsible groups inside them. It docks only while the page area stays at least 600px wide, and otherwise Settings opens as the popover. [S-02 (docked settings panel)](../release-plans/_unassigned/S-02_docked-settings-panel/spec.md) specifies the panel and its tabs. [S-03 (settings groups and reset)](../release-plans/_unassigned/S-03_settings-groups-and-reset/spec.md) specifies the groups, dots and resets inside them. [S-01 (settings groundwork)](../release-plans/_unassigned/S-01_settings-groundwork/spec.md) specifies the changes both depend on.

The maintainer dropped C and E after the first round, and D after the second. In the prototype, D left the tree about five rows in a 300px file panel. F was not prototyped. It keeps the popover's width, which follows the file panel, so tabs and groups would have less room than in a 360px panel. Below the docking width, and on phones, Settings still opens as the popover, with the same tabs and groups.

### Consequences

- The "Full-panel settings sheet" row in `docs/settings-spec.md` is replaced by a pointer to this record.
- A docked panel narrows the page area. Width rules that follow the window, such as the "On this page" outline, must follow the page area instead. S-01 (settings groundwork) does this for the outline.
- Per-group reset and changed-setting dots need one list of defaults, so the three document settings move into the settings registry first. S-01 (settings groundwork) does this as well.
- The browser checks that assume a popover inside the file panel change with the layout.
- The popover stays, for narrow windows and phones, so both forms need testing.
