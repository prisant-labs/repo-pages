---
status: accepted
date: 2026-12-12
---

# Publish this repository's docs as a Repo Pages site

## Context and problem statement

The project's public site had a landing page, the Initech demo and the setup page. Its documentation was readable only on GitHub, through the [docs index](../../README.md). A docs site needs a source, a scope, a home page and a rule for search engines. The demo and the setup page already carry `noindex` until the project is announced.

A normal Repo Pages build has no `noindex` tag, and it publishes every tracked file that the config does not exclude. This repository also holds working records that are not reader docs: `docs/internal/` and `docs/ideas.md`.

## Decision drivers

- Show the product working on a real repository, not only on the parody sample.
- Publish reader docs, not working records.
- Keep every public page out of search results until the announcement, and drop the tag everywhere at once.
- Add no public setting that only this site needs. The action's inputs and the config keys are the public contract.
- Make a local build publish the same files as the deployed site.

## Considered options

For the docs source:

- **A. This repository, built by Repo Pages**, at `/repo-pages/docs/`.
- **B. A separate static site** made with a docs framework such as Astro Starlight. It brings a conventional shell and search, but also a Node build, a copy step and a title in every page's front matter.
- **C. No docs site yet.** GitHub and the docs index serve readers until there are outside adopters.

For the announcement:

- **A. Ship the landing page and the docs site now under `noindex`**, and remove the tag from every page together at the announcement.
- **B. Hold the landing page until the announcement.**
- **C. Set the announcement date now.**

For the docs site's home page:

- **A. No new key.** Every link opens the `#/p/docs/README.md` route.
- **B. A `home` key** in `.github/repo-pages.json` that picks the file the site opens on. Adopters with a monorepo would gain the same choice, but it is a new public key, a minor version and a change to the viewer, the generator and the setup page.

## Decision outcome

The maintainer chose on 2026-12-09:

- **The source is option A:** this repository, built by Repo Pages, at `/repo-pages/docs/`, without `docs/internal/` and `docs/ideas.md`.
- **The announcement option is A:** the docs site ships now under `noindex`, and every public page drops the tag together.
- **The home page option is A:** no new key. The landing page, the demo bar and the README link to `#/p/docs/README.md`.

These implementation choices were made on 2026-12-12. They stand once the maintainer approves the pull request that adds this record:

- **The exclusions live in `.github/repo-pages.json`, not in the workflow.** The generator has no option for exclusions, so a workflow could only write a config during the run. The local build, the action's own build of this repository and the published site would then publish different files. The committed file is the mechanism adopters use, and the generator never publishes `.github/**`.
- **The config leaves out more than the working records:**
  - `examples/initech/**` and `examples/initech-history.json`. The sample belongs to the demo, where its HTML runs sandboxed. Here its 88 files would bury the docs.
  - `**/*.html`. A raw HTML file is served as itself, without `noindex` and without a sandbox. The raw `viewer/index.html` would be an indexable page, and the landing template and the setup page would be second copies.
  - `viewer/vendor/*.js`. The site already serves these libraries from `_viewer/vendor/`, and Mermaid alone is 3.07 MB.
- **`landing/build_docs.py` runs the generator and viewer, then adds the tag.** It stops if the clone is shallow, because every file would then show the same date. The workflow checks out with `fetch-depth: 0` for that reason.
- **The push filter of `demo.yml` includes `docs/**`, the root Markdown files, `LICENSE` and `.github/repo-pages.json`.** The docs site publishes them, so a change to them must redeploy it.

### Consequences

- The docs site is a working example of the product. A change to the viewer or the generator shows on it at the next deploy.
- The landing check fails if the docs site publishes an HTML, SVG or XML file, or one of the working records. A new raw page in the repository must therefore be excluded, or the check must change with a reason.
- `noindex` covers the site's one HTML page. Raw files such as `.md`, `.py` and `.png` under `/docs/` cannot carry it, because GitHub Pages sets no response headers.
- The docs site's own home page is the generator's overview, and it loads the README's remote badge images. Links avoid it by opening the docs index route.
- `tests/docs_compare.py` keeps the README's input table and example config, and the settings tables, in step with the code, because those tables are now published.

### At the announcement

Done on 2026-12-14, without an announcement. The maintainer judged that an announcement had no audience, and that search is how a stranger finds the project without one. The checklist below is kept as written; the landing check now fails if any public page carries `noindex`.

Remove `noindex` from every public page in one pull request:

1. `landing/index.html`: the robots tag and the comment above it.
2. `setup/index.html`: the robots tag.
3. `examples/build_demo.py`: the robots tag it adds to the demo.
4. `landing/build_docs.py`: the step that adds the tag, or the whole script if the workflow can call the generator directly.
5. `tests/run_landing_checks.mjs`: the two assertions that require `noindex`, on the landing page and on the docs site. Reverse them, so a tag left behind fails the check.
6. The sentences in `docs/architecture.md`, `AGENTS.md` and the README that say the pages carry `noindex`.
