#!/usr/bin/env python3
# Repo Pages: https://github.com/prisant-labs/repo-pages
# MIT License. See LICENSE in that repository.

"""
Build this repository's docs site, which .github/workflows/demo.yml publishes at /repo-pages/docs/.

It runs the real generator and viewer on this repository, as the action would, so the docs
site is the product working on a real repository. What gets published is decided by
.github/repo-pages.json, like any adopter's site, so a local build and the published one match.
The build then adds a noindex tag to the site's one page, as the landing page, the demo and the
setup page carry until the project is announced (decision PD5). It stops if the tag cannot go in
exactly once, or if the clone is shallow, because a shallow clone gives every file the same date.

  python landing/build_docs.py --out _site/docs

Readers reach the docs through the #/p/docs/README.md route, so the site needs no home-page key.
Uses only the Python standard library and git.
"""

import argparse
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
TITLE = "<title>Repo Pages</title>"
# Remove this tag, with the landing page's, the demo's and the setup page's, at the announcement.
ROBOTS = '<meta name="robots" content="noindex" />'


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.strip().splitlines()[0])
    ap.add_argument("--out", default=str(ROOT / "_site" / "docs"), help="output folder, replaced on each run")
    args = ap.parse_args(argv)
    out = Path(args.out)

    shallow = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--is-shallow-repository"],
                             check=True, capture_output=True, text=True).stdout.strip()
    if shallow == "true":
        raise SystemExit("The clone is shallow, so every file would show the same date. Check out with fetch-depth: 0.")

    subprocess.run([sys.executable, str(ROOT / "generator" / "build_site.py"),
                    "--repo", str(ROOT), "--viewer", str(ROOT / "viewer"), "--out", str(out)], check=True)

    page = out / "index.html"
    # Bytes in and out, so the viewer's line endings survive on Windows.
    html = page.read_bytes().decode("utf-8")
    if html.count(TITLE) != 1 or "noindex" in html:
        raise SystemExit(f"{page} does not hold exactly one {TITLE} and no noindex tag, so the tag cannot go in.")
    page.write_bytes(html.replace(TITLE, f"{ROBOTS}\n{TITLE}", 1).encode("utf-8"))
    print(f"Added noindex to {page}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
