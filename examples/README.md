---
description: The Initech sample repo, its commit script, and the script that builds the repo-pages demo from them.
tags: [examples, sample-data, demo, fixture, initech]
---

# Examples

A sample repo for building, testing and showing repo-pages. It is a parody of the 1999 film *Office Space*, and it is not affiliated with the film or its owners. Every person and address in it is fictional.

| Path | What it is |
|---|---|
| [initech/](initech/) | 88 files: the intranet of Initech, a parody software company. Markdown with front matter, CSV, JSON, YAML, Python, SQL, shell, a Makefile, SVG, PNG, PDF, a zip and two HTML pages with paired notes |
| [initech-history.json](initech-history.json) | The commit script: 41 commits by 9 authors, including a rename and a delete. Paths are the names at the time of the commit; dates are days before the build |
| [tour.json](tour.json), [tour.js](tour.js), [tour.css](tour.css) | The demo's guided tour, First day at Initech. `tour.json` lists the stops, and `tour.js` and `tour.css` draw the card and the outline. The build adds them to the demo only |
| [build_demo.py](build_demo.py) | Replays the history into a temporary git repo, runs the real generator, and writes one page to `_site/index.html`, with the Mermaid library and its license beside it in `_site/_viewer/vendor/` |

## Build the demo

```bash
python3 examples/build_demo.py --viewer viewer --generator generator/build_site.py
```

`--viewer` is the folder with the viewer's `index.html` and `vendor/`. `--generator` is `build_site.py`. The build needs only the Python standard library and git. It swaps three lines in the viewer so files load from the page instead of the server, and a fourth so the sidebar's GitHub button opens this repository. It adds the demo bar, which says the content is fictional and links to the setup page, GitHub and the docs. It stops if any line it relies on has changed. The demo turns `sandboxHtml` on, so the two sample HTML pages run in a sandboxed frame. Everything but the 3.07 MB Mermaid library is inlined into the page. The library goes to `_site/_viewer/vendor/`, and the viewer fetches it only for a page with a diagram, so serve the folder, for example with `python3 -m http.server 8000 --directory _site`, to see the org chart drawn. Opened from disk, the page shows the diagram's source.

## The tour

The demo bar's "Take the tour" button opens First day at Initech: six counted stops, one uncounted extra-credit stop and a last card. The tour never opens by itself. `tour.json` is the one list of stops, and the build embeds it in the page. It has these parts:

- `stops`: each has an `id`, a `feature`, a `title` and a `text`, and exactly one of `path` and `route`. A `path` is a file in `initech/` by its final name, after the commit script's renames. A `route` is `#/search?q=...`, `#/map` or `#/map/<folder>`. It may also have a `spot`, the control the stop outlines, and an `action`.
- `spot` is a name and never a selector: `outline`, `search`, `refs`, `switch`, `map` or `updated`. `tour.js` holds the selector for each name, and finds the control through the viewer's own containers, so a Markdown page that imitates a control is never outlined.
- `action` is a name too. The only one is `showUpdated`, which the History stop offers as a button.
- `extra`: the extra-credit stop, which the counter skips.
- `final`: the last card, with its recap. Its counts of files, commit subjects and author names are read at run time from the demo's own data, so they need no editing here.

**The build fails on a dead route.** Before it replays a commit, `build_demo.py` checks every `path` against the files in `initech/`, and it checks them again against the files the generator built. A stop that names a file the sample no longer has stops the build with the stop's id and the path. If you rename a sample file, rename it in `tour.json` too. The same check stops the build for a `route` of another form, a folder the sample does not have, and an unknown `spot` or `action`.

To try a change to the stops without touching the real list, build with `--tour <copy of tour.json>`. Then run `node tests/run_tour_checks.mjs`, which checks the demo in `_site`. Give an ordinary build's folder as a second argument, as `CONTRIBUTING.md` does, to check that it has no tour as well. A run that passes prints the browser engine, the folder and `{"pass":N,"fail":[]}`, and exits 0. A run that fails names each failed check under `fail`, with the stop it was testing, and exits 1.

## Changing the sample

- **Edit a file:** change it under `initech/` and rebuild. Its final content is what the demo shows.
- **Add a file:** add it under `initech/`. It arrives in the first commit unless a commit in the history adds it.
- **Give a file a history:** name it in a commit's `add` or `modify` list. A file added later must not also be in the first commit; the script handles that.
- **Rename:** add `"rename": [["old/path.md", "new/path.md"]]` to a commit, and use the old path in earlier commits.
- **A file that no longer exists:** use `"create": {"path": "text"}` and a later `"delete"`.

The build stops if the history names a file that is not in `initech/`, if the replay does not end with the same bytes as `initech/`, or if `tour.json` names a file that is not in `initech/`.

## Content rules

- Parody, written for this sample. No dialogue from the film, beyond a few words.
- Fake addresses only: `@initech.example.com` and `example.com` links.
- No em dashes, and no real company or product names beyond the film parody.
