---
status: accepted
date: 2026-12-01
---

# Age color and area scale for the map

## Context and problem statement

The first map slice colors cells by file type and sizes them by the square root of their bytes. The map plan listed a second slice: color by last change, and a choice between square root and actual size. That slice has to decide where the choices live, how files are put into age steps, and which colors the steps use. It adds two reader settings and five color tokens, and both are hard to change after readers have stored a value.

## Decision drivers

- Meet the contrast rules in `AGENTS.md` in both themes, with every fill at 3:1 and every label at 4.5:1.
- Never let color be the only cue.
- Follow the settings registry, so stored values are validated and Reset works.
- Keep the map readable on a repository where one commit touched most files, or one file is very old.
- Add no config key, no generated file and no library.

## Considered options

- **Where the controls live.** A. A toolbar above the map. B. The Settings popover. C. Both.
- **How files become steps.** A. Five steps by rank among the folder's files. B. Five equal spans of time.
- **Where the colors come from.** A. Five new tokens, `--age-1` to `--age-5`, with label tokens. B. Tints of the existing file type tokens. C. One hue with opacity.

## Decision outcome

Controls: **A**, the toolbar, as the plan recommended. The choices belong to one view and mean nothing in the tree or on a document, so the Settings popover would hold two controls that do nothing until the reader opens the map. The registry still gives them validation and Reset.

Steps: **A**, rank. A repository with one very old file and a thousand recent ones would put all but one file in the newest span under equal spans of time, and the picture would say nothing. Ranking keeps the steps useful whatever the dates are. The cost is that a step is not a fixed span, so the legend names the dates and file count of each step, and the page says that steps are ranks. Files that changed at the same moment share a step, which means a folder with fewer than five distinct dates shows fewer steps.

Colors: **A**, new tokens. Tints of the file type tokens would make a type legend and an age legend look alike, and an opacity ramp cannot keep 3:1 against both the page and a folder box at its pale end. The ramp is a sequence of hues, amber, green, teal, blue and violet, so the steps differ in hue as well as lightness. Light steps get darker as they get newer, and dark steps get lighter, so the newest is always the most prominent. No fill falls between relative luminance 0.183 and 0.200, because neither white nor `#111` reaches 4.5:1 there.

### Consequences

- Two storage keys, `rp.map.color` (`"type"` or `"age"`) and `rp.map.scale` (`"sqrt"` or `"linear"`), go through `KEYS` and `PREF_SPEC`. Storage keys are not part of the public contract, so this is a minor change.
- Ten new theme values appear in each of the three theme blocks. The values in the system dark block must equal the ones in the dark block, and a browser check compares them.
- A later change to the file type tokens does not affect the age steps, and the reverse.
- Actual size can let one large file hide small ones. The "too small" cell already catches the files that fall below the minimum, and the legend says so.

## More information

- [docs/settings-spec.md](../../settings-spec.md#map) describes the settings.
- [docs/design.md](../../design.md#age-steps-and-the-map-toolbar) holds the ratios and the luminance band.
