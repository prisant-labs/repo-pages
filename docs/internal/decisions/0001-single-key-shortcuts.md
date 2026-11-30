---
status: accepted
date: 2026-11-29
---

# An off switch for single-key shortcuts

## Context and problem statement

The viewer has four shortcuts that use a single printable key. `/` opens Find, `?` opens the jump list of files in the folder, `[` hides or shows the panel, and `t` moves to the file tree. WCAG 2.1.4 (Character Key Shortcuts, level A) requires one of three things for such keys. A user can turn them off, a user can remap them, or the keys work only while a particular control has focus. Speech input users are the main reason for the rule. A spoken word can arrive as a string of letters, and each letter can then fire a shortcut by accident.

The viewer had none of the three. Arrow keys are not character keys, so the rule does not cover them.

## Decision drivers

- Meet WCAG 2.1.4 at level A.
- Keep the documented keys working for readers who use them today.
- Change the public settings list as little as possible, because `docs/settings-spec.md` treats it as a design.
- Keep Ctrl+K and Cmd+K, which are chords and outside the rule.

## Considered options

- **A.** Add a "Single-key shortcuts" switch to Settings, on by default, in the Appearance section. It covers `/`, `?`, `[` and `t`.
- **B.** Make the keys work only while a viewer control has focus.
- **C.** Replace the keys with modifier chords, such as Alt plus a letter.
- **D.** Accept the gap and document it.

## Decision outcome

Chosen option: **A**. It meets the rule and breaks nothing for current readers. A new row in an existing section also keeps the four-section layout of the settings popover.

Option B would make `/` fail from the content, which is where readers use it most. Option C breaks the documented keys, and Alt plus a letter collides with browser and operating-system menus. Option D leaves a level A failure.

### Consequences

- A new storage key, `rp.keys.single`, holds the switch. It goes through `KEYS` and `PREF_SPEC`, so it is validated on load and has a default.
- Reset to defaults turns the switch back on, like every other preference.
- `docs/settings-spec.md` gains a shortcuts table. The table lists every key, where it works and what the switch does to it. It also names the reserved keys: `/`, `?`, `[`, `t` and every chord with Ctrl, Cmd or Alt.
- The switch's hint lists the keys from the same list the code uses, and a browser check compares the two.
- A later type-ahead in the tree must skip the reserved keys.

## More information

- [docs/settings-spec.md](../../settings-spec.md#keyboard-shortcuts) holds the shortcuts table and the focus rules.
- [WCAG 2.1, Understanding Success Criterion 2.1.4](https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts.html) explains the rule.
