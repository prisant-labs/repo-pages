---
status: accepted
date: 2026-12-20
---

# Keep the setup page's `#preset=<id>` links working

## Context and problem statement

Since pull request 70, a link can open the setup page on one of its presets, as `setup/#preset=<id>`. The page reads the hash once, when it loads. It accepts the hash only when it is exactly `#preset=` followed by the id of one of its own presets, and it then applies that preset as a click would. [`docs/architecture.md`](../../architecture.md) describes the mechanism.

Other pages now depend on those ids. The demo bar links to `setup/#preset=docs`, from `examples/build_demo.py`. Pages outside this repository, such as a page that lists projects, can link to a preset too, and nobody here can find or update them. Renaming or removing a preset id would send each such link to the default preset with no error. The setup check could not catch it, because it reads the list of ids from the page itself.

## Decision drivers

- A link that someone published should keep doing what it did.
- A link may choose a preset, but must never set a value. That keeps a link from filling the form with a value a visitor did not choose.
- The presets themselves must stay free to improve, for example when a release changes the commit that the "Pinned and reviewed" preset pins.

## Considered options

- **A. The five current ids are a promise.** An id is never renamed or removed. New presets may add ids. What a preset sets may change, as long as it keeps the purpose its name gives it.
- **B. The ids are internal.** The setup page may rename them at any time, and callers update their links.
- **C. A versioned form**, such as `#preset=v1:docs`, so a later format can change the ids.

## Decision outcome

Option A, chosen by the maintainer on 2026-12-20 with the scope of issue 104. The promise covers:

| Id | Preset name | Purpose |
|---|---|---|
| `template` | Template as it is | Exactly `templates/repo-pages.yml`, with no config file |
| `docs` | Public docs site | A public documentation site with a title, exclusions and a weekly rebuild |
| `team` | Private team site | A private repository whose site must stay private |
| `gallery` | Prototype gallery | HTML prototypes beside their notes, sandboxed inside the viewer |
| `pinned` | Pinned and reviewed | A pinned release commit, with Dependabot proposing each update |

The link form stays exactly `#preset=` followed by lowercase letters. The page still ignores every other hash, including an unknown id, so it opens on the template preset.

If a preset must ever go away, its id stays in the page as another name for the closest remaining preset, and this record gains a line saying so.

### Consequences

- `tests/run_setup_checks.mjs` names the five ids and fails if the page loses one. It still opens every preset link and nine hashes the page must ignore.
- Changing what a preset sets needs no decision. Changing what a preset is for does, because old links would then open a different kind of site.
- Option C stays available if the ids ever need a new meaning. Until then, a version in the hash would only lengthen every link.
