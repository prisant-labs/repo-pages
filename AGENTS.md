# AGENTS.md - repo-pages

Instructions for any AI agent working in this repository. `CLAUDE.md` is a thin overlay on this file and does not repeat it.

## Project map

repo-pages turns a git repository into a static website where every file is readable. [docs/architecture.md](docs/architecture.md) explains how the parts fit together. Write the name as `repo-pages` in prose and code, and as "Repo Pages" in page titles and on the projects hub. Storage keys use the `rp.` prefix, and the setup page's use `rps.`.

| Path | What it is |
|---|---|
| `action.yml` | The GitHub Action adopters use. Its inner actions are pinned to commit SHAs |
| `viewer/index.html` | The whole interface, in one file. It is over 200 KB, so search it by name instead of reading it all |
| `viewer/vendor/` | Vendored `marked`, DOMPurify and Mermaid's tiny build. Follow `viewer/vendor/README.md` to update them |
| `generator/` | `build_site.py`, `preflight.py`, `refusal_table.py` and their tests, using only the Python standard library |
| `tests/vendor-watch/` | A list of vendored versions for Dependabot. Nothing installs it |
| `templates/repo-pages.yml` | The one workflow file adopters add to their repository |
| `setup/index.html` | The setup page, a form that writes an adopter's files. `demo.yml` publishes it at `/repo-pages/setup/` |
| `landing/` | The landing page `demo.yml` publishes at `/repo-pages/`: a template, `build_landing.py`, `screenshots.mjs` and the card list `cards.json`. Also `build_docs.py`, which builds this repository as the docs site at `/repo-pages/docs/` |
| `.github/repo-pages.json` | This repository's own site config. It decides what the docs site leaves out, and `docs/architecture.md` says why each exclusion is there |
| `examples/` | The Initech parody sample, its commit script, `build_demo.py` and the demo's guided tour: `tour.json`, `tour.js` and `tour.css` |
| `tests/` | The in-page browser checks, the real-key keyboard checks, the render check, the tour check, the setup page check, the landing page check, the docs table check `docs_compare.py` and their runners |
| `tests/heading-cases.json` | Markdown snippets with the headings `marked` renders for each. The generator tests and the browser checks both hold their heading scans to it |
| `docs/` | Features, settings spec, design notes, architecture and ideas |
| `docs/internal/decisions/` | Decision records in MADR format, numbered from `0001` |
| `docs/internal/release-plans/` | Feature specs with numbered acceptance criteria. A spec waits in `_unassigned/` until a release takes it |
| `_local/` | Gitignored working notes. Never commit it |

## Commands

```bash
python3 generator/test_build_site.py
python3 examples/build_demo.py --viewer viewer --generator generator/build_site.py
npm install --no-save --no-package-lock playwright
node tests/run_browser_checks.mjs
node tests/run_keyboard_checks.mjs
python3 generator/build_site.py --viewer viewer --out /tmp/repo-pages-site
node tests/run_render_check.mjs /tmp/repo-pages-site
node tests/run_tour_checks.mjs _site /tmp/repo-pages-site
node tests/run_setup_checks.mjs
python3 tests/docs_compare.py
# the published layout: landing page at the root, demo at demo/, docs at docs/, setup page at setup/
python3 examples/build_demo.py --viewer viewer --generator generator/build_site.py --out _site/demo/index.html
python3 landing/build_docs.py --out _site/docs
mkdir -p _site/setup && cp setup/index.html _site/setup/
node landing/screenshots.mjs _site
python3 landing/build_landing.py --out _site/index.html
node tests/run_landing_checks.mjs _site
```

Use `python` on Windows if `python3` is not found. The render check also builds fixture repositories with `git` and the generator, so set `RP_PYTHON` if `python3` is not the right Python. The checks run in Playwright's own Chromium, which `npx playwright install chromium` downloads, or `npx playwright install --only-shell chromium` for the smaller headless-only build. Set `RP_BROWSER_CHANNEL=chrome` to use installed Google Chrome instead. Do not use `msedge`: installed Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync their browser data into it, so the checks avoid Edge. Set `RP_BROWSER_ENGINE=firefox` or `webkit` to run the same checks in another engine, after `npx playwright install firefox webkit`. CI runs Chromium only, and `docs/architecture.md` lists the checks that skip or fail by design in the other engines. After the published-layout commands, `RP_BROWSER_ENGINE=webkit node tests/run_keyboard_checks.mjs _site/demo` runs the keyboard checks in WebKit, and `RP_VERBOSE=1` makes that runner print each check and page error as it happens. The generator tests, the browser checks, the keyboard checks and the tour check on the demo, the render check on an ordinary build, the setup check, the docs check and the landing check must all pass before a merge, and `.github/workflows/demo.yml` repeats them on every pull request. In Git Bash on Windows, set `MSYS_NO_PATHCONV=1` before passing a `#/p/...` route to either runner. The "Protect main" ruleset blocks direct pushes to `main`, allows squash merges only, and requires the workflow's `build` check. Read the results rather than assuming them.

## Rules

- **Keep the repository neutral.** Name no company, organization or private repository, other than the fictional Initech sample and third-party projects. This covers code comments, docs, sample data, commit messages, branch names and pull request text.
- **Keep the demo honest.** The demo must come from the current viewer and generator. Do not commit the built page, because its dates change on every build.
- **Treat the demo as public.** Pushes to `main` publish it to <https://projects.prisantlabs.com/repo-pages/demo/>, beside the landing page at <https://projects.prisantlabs.com/repo-pages/>, the docs site at `/repo-pages/docs/` and the setup page. Anything in the viewer or `examples/` becomes readable by anyone, and so does every file the docs site does not exclude in `.github/repo-pages.json`. None of these pages carries `noindex`, so search engines can list them; `tests/run_landing_checks.mjs` fails if the tag comes back.
- **Keep the viewer dependency-free.** It has no frontend build step and loads no code from the network. One large optional library is vendored: Mermaid's tiny build, 3.07 MB. The generator copies it only into a site with a diagram, and the viewer runs it in a sandboxed frame on the first page that has one, never in the page. Add third-party code only with a pinned version, a recorded hash and an entry in `THIRD-PARTY-NOTICES.md`. Keep the MIT and Lucide notice comments at the top of `viewer/index.html`, because built pages must carry them.
- **Keep the public contract.** The action's inputs and the keys in `.github/repo-pages.json` are public. A change that breaks them needs a new major version. A new generated file that is on by default, such as `_viewer/refs.json` or a later search index, is a minor version, because it breaks neither. Put such files under `_viewer/`, which no repository file can use, and list them under `outputs` in `site-data.json`.
- **Pin what adopters inherit.** Keep every `uses:` in `action.yml` on a full commit SHA with a version comment.
- **Respect the registry.** Add a reader setting through `KEYS` and `PREF_SPEC`, so it gets validation and Reset, and give it a row in `SETTING_ITEMS` inside one group of `SETTINGS_TABS`, so it gets its dot and its group's Reset. The browser checks fail for a setting with no row. Validate everything read from browser storage.
- **Respect the rejected list.** Do not add anything under "Deliberately left out" in `docs/settings-spec.md` without a new decision.
- **Check geometry.** The guide line must pass through the chevron center in every indent mode at every Tree text size, and the browser checks test this. `docs/design.md` has the formulas, so keep them in step with the tree CSS.
- **Build links with the route helpers.** Every link to a file or folder uses `pageHref` or `folderHref`, and every piece of user text in a URL goes through `enc`. Building a route by joining strings broke files whose names contain `#` or `%`.
- **Look up paths as own properties.** A plain object keyed by repository path returns inherited properties for names such as `constructor` or `__proto__`. Use the viewer's `own(object, key)` helper, a `Map`, or an object made with `Object.create(null)`. Do not use `Object.hasOwn`, because no browser floor is documented and older Safari lacks it.
- **Follow the keyboard and screen-reader patterns.** `docs/settings-spec.md` and `docs/design.md` describe them.
  - **Routes:** a new route has one shell `h1`, sits inside `main`, and is announced through `announce`. Focus is placed by `placeFocusAfterRoute`.
  - **Controls:** a control is a real button or link with a name. A pressed state uses `aria-pressed`. A set of tabs uses the tab list pattern. A popover is a dialog that takes focus and gives it back.
  - **Keys:** Left and Right step files only when focus is on the page or in the content's text, never on a control. A new single-key shortcut must respect `rp.keys.single`, and any type-ahead must skip the reserved keys.
- **Meet contrast in both themes.** Text needs 4.5 to 1, and focus rings and graphics need 3 to 1. Label a `--t-*` fill with its `--on-*` token. A focus ring inside an `overflow: hidden` box is inset, so it is not clipped. `tests/run_keyboard_checks.mjs` measures the rings.
- **Prove each new check.** Run a new check against the viewer from before the change and confirm that it fails. A check that passes on the old code proves nothing.
- **Trust nothing the page itself holds.** Rendered Markdown can create any element and any `id`, because DOMPurify keeps ids. Never take code, data or settings from an element found by id or selector at run time, except one the build placed there, checked for its tag and type, and read once at boot. On an ordinary build, code comes from fixed `_viewer/` URLs. A Markdown element posing as the Mermaid library once ran inside the diagram frame.
- **Contain untrusted output; do not filter it.** A third-party library that renders repository text runs in the sandboxed frame, whose Content Security Policy blocks every load, and its result enters the page only as an `<img>` of a `data:` URL, after DOMPurify. Do not insert such SVG or HTML inline, and do not make a deny-list on the source the main defense. Two deny-lists and one CSS filter were bypassed in review before this design held. `SECURITY.md` lists what each layer stops.
- **Review security changes with someone who did not write them.** Give the reviewer the code and the goals, not the author's conclusions, and have it run every case in a browser against reserved hosts such as `*.invalid`. Fixtures written by the author of a defense prove little about that defense.

## Docs to change with the code

| When you change | Update |
|---|---|
| A reader-visible feature | `docs/features.md`, `CHANGELOG.md`, and `README.md` if the summary changes |
| A setting | `docs/settings-spec.md`, and `docs/design.md` for wording or measurements |
| The build, data contract or checks | `docs/architecture.md` |
| What gets published, or how untrusted files are handled | `SECURITY.md` and the README FAQ |
| A vendored library | `viewer/vendor/README.md`, `THIRD-PARTY-NOTICES.md` and `tests/vendor-watch/package.json` |
| Commands or repository rules | This file |
| A decision with lasting consequences, such as a new setting or a reversed rule | A new record in `docs/internal/decisions/`, linked from the doc it changes |
| The action, its inputs or the config keys | `templates/repo-pages.yml`, `docs/architecture.md`, `setup/index.html`, and the README's Quick start, agent prompt and FAQ |
| The template, preflight messages or publish rules | `setup/index.html`. The setup check fails until the page matches |
| A preflight message | `docs/preflight-refusals.md`, by running `python3 generator/refusal_table.py`. The generator tests fail until it matches |
| An action input, a config key, a reader setting or its default | The README's input table and example config, or the tables in `docs/settings-spec.md`. `tests/docs_compare.py` fails until they match |
| The README's opening paragraphs, or a sentence a landing card quotes from `docs/features.md` | Nothing by hand: the landing page is built from them. The landing check fails if a card's sentence is no longer in `docs/features.md` |

## Releases

Pushing tags and creating releases needs the maintainer's yes. After the release pull request merges to `main`:

1. Move the "Unreleased" entries in `CHANGELOG.md` to a new version, and update the version in the README badge and status table. Do this in the release pull request.
2. Tag the squash commit `vX.Y.Z`, and move the major tag `vX` to the same commit. Adopters who use `@vX` get the release on their next rebuild.
3. Create the GitHub release from `vX.Y.Z`.
4. In a small pull request, set `RELEASE` in `setup/index.html` to the new tag and `git rev-parse vX.Y.Z^{commit}`. The setup check fails on every pull request until this lands.

## Sample content

Follow the content rules in `examples/README.md`. The build stops if the commit script and `examples/initech/` disagree.
