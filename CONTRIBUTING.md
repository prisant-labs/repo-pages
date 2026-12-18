# Contributing

Thanks for your interest in repo-pages. Bug reports, ideas and code are all welcome.

## Ways to help

- **Report a bug.** Use the [bug form](https://github.com/prisant-labs/repo-pages/issues/new/choose). A small file or repository that shows the problem is the fastest way to a fix.
- **Suggest a feature.** Use the feature form. [docs/ideas.md](docs/ideas.md) lists ideas that have already come up, and [docs/settings-spec.md](docs/settings-spec.md) lists settings that were deliberately left out.
- **Report a security problem privately,** as [SECURITY.md](SECURITY.md) describes. Please do not open a public issue for it.

## Before you open a pull request

For anything larger than a small fix, please open an issue first. That way we can agree on the approach before you spend time on it.

The project has a few firm limits:

- **The viewer stays one file with no build step.** It loads nothing from the network.
- **The generator uses only the Python standard library.**
- **New third-party code needs a pinned version, a recorded hash and an entry in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).**
- **The sample stays fictional.** [examples/README.md](examples/README.md) has the content rules.

## Run it locally

You need Python 3, git, and Node 22 for the browser checks. CI uses Python 3.12. Run these from the repository root:

```bash
python3 generator/test_build_site.py
python3 examples/build_demo.py --viewer viewer --generator generator/build_site.py
npm install --no-save --no-package-lock playwright
npx playwright install chromium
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

Lines seven and eight build this repository as an ordinary site and check that its Markdown renders with the vendored libraries loaded by URL. The tour check presses real keys through the demo's guided tour, and checks that the ordinary site has no tour. The setup check compares the setup page with the generator, the preflight, the template and the sample. The docs check compares the README's input table and example config, and the settings tables, with the code. The last seven lines build the site as the workflow publishes it and check the landing page, the forwarding of old demo links, the links between the demo and the setup page, and the docs site. Use `python` on Windows if `python3` is not found. The checks run in Playwright's own Chromium, which `npx playwright install chromium` downloads. To use installed Google Chrome instead, set `RP_BROWSER_CHANNEL` to `chrome`. Do not use `msedge`: installed Microsoft Edge can sign a fresh profile in to the Windows user's Microsoft account and sync their browser data into it, so the checks avoid Edge. To run the checks in Firefox or WebKit, install the engine with `npx playwright install firefox webkit` and set `RP_BROWSER_ENGINE` to `firefox` or `webkit`.

The browser checks cover settings behavior and Referenced by. The keyboard checks press real keys for the focus rules in `docs/settings-spec.md`. A change to another view still needs a look in a browser:

```bash
python3 -m http.server 8000 --directory _site
```

## Pull requests

- Keep each pull request to one change, and explain why in its description.
- Add an entry under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) for any change that readers will notice.
- Update the documents that describe the behavior you changed. The table at the end of [AGENTS.md](AGENTS.md) says which ones.
- Do not commit the built demo, because its dates change on every build.
- Only name real companies, products or people when they are third-party projects the code depends on.

A pull request can merge once the `build` check passes and every review conversation is resolved. If you work from a fork, a maintainer approves the workflow run on your pull request before the check starts.

## License

By contributing, you agree that your contribution is licensed under the project's [MIT license](LICENSE).
