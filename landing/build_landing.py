#!/usr/bin/env python3
# Repo Pages: https://github.com/prisant-labs/repo-pages
# MIT License. See LICENSE in that repository.

"""
Build the landing page that .github/workflows/demo.yml publishes at /repo-pages/.

It fills landing/index.html from three sources, so the page cannot drift from them:
  - the pitch between the <!-- pitch:start --> and <!-- pitch:end --> markers in README.md,
  - the release tag in the setup page's RELEASE constant,
  - the feature cards in landing/cards.json.
It stops with a message when any of them is missing or malformed.

  python landing/build_landing.py --out _site/index.html

The pictures come from landing/screenshots.mjs, which writes them to img/ beside the page.
Uses only the Python standard library.
"""

import argparse
import html
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO_URL = "https://github.com/prisant-labs/repo-pages"


class LandingError(Exception):
    pass


def inline(text: str) -> str:
    """Escape text for HTML and turn **bold** into <strong>."""
    out = html.escape(text, quote=False)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)


def read_pitch(readme: str) -> tuple[str, str, str]:
    """Return the headline, the tagline and the pitch paragraph from the README's marked block."""
    m = re.search(r"<!-- pitch:start[^>]*-->\n(.*?)\n<!-- pitch:end -->", readme, re.S)
    if not m:
        raise LandingError("README.md has no <!-- pitch:start --> ... <!-- pitch:end --> block.")
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", m.group(1).strip()) if p.strip()]
    if len(paragraphs) != 2:
        raise LandingError(f"The README pitch block must hold two paragraphs, a bold one and a plain one. It holds {len(paragraphs)}.")
    bold, pitch = paragraphs
    if not (bold.startswith("**") and bold.endswith("**")) or "**" in bold[2:-2]:
        raise LandingError("The first paragraph of the README pitch must be one bold run, **like this**.")
    sentences = re.split(r"(?<=\.)\s+", bold[2:-2].strip())
    if len(sentences) < 2:
        raise LandingError("The bold paragraph of the README pitch needs a headline sentence and at least one more.")
    return sentences[0], " ".join(sentences[1:]), " ".join(pitch.split())


def read_release(setup: str) -> str:
    m = re.search(r'const RELEASE = \{ tag: "(v\d+\.\d+\.\d+)"', setup)
    if not m:
        raise LandingError('setup/index.html has no RELEASE constant of the form const RELEASE = { tag: "vX.Y.Z", ... }.')
    return m.group(1)


def card_html(card: dict) -> str:
    for key in ("id", "title", "feature", "route", "alt"):
        if not isinstance(card.get(key), str) or not card[key]:
            raise LandingError(f"A card in landing/cards.json lacks {key}.")
    if not re.fullmatch(r"[a-z][a-z0-9-]*", card["id"]):
        raise LandingError(f"Card id {card['id']!r} must be lowercase letters, digits and hyphens.")
    if not card["route"].startswith("#/"):
        raise LandingError(f"Card {card['id']} has a route that is not a viewer route: {card['route']!r}.")
    e = lambda s: html.escape(s, quote=True)
    then = f'<span class="then">then {e(card["then"])}</span>' if card.get("then") else ""
    # screenshots.mjs keeps this part of the window; without a clip, the content area right of the sidebar.
    clip = card.get("clip", [300, 39, 800, 500])
    if not (isinstance(clip, list) and len(clip) == 4 and all(isinstance(n, int) and n >= 0 for n in clip)):
        raise LandingError(f"Card {card['id']} has a clip that is not four whole numbers.")
    w, h = clip[2], clip[3]
    return (
        f'      <li class="card">\n'
        f'        <div class="pic"><img class="light-img" src="img/{card["id"]}-light.jpg" width="{w}" height="{h}" loading="lazy" alt="{e(card["alt"])}">'
        f'<img class="dark-img" src="img/{card["id"]}-dark.jpg" width="{w}" height="{h}" loading="lazy" alt="{e(card["alt"])}"></div>\n'
        f'        <div class="body"><h3>{e(card["title"])}</h3>\n'
        f'          <p>{e(card["feature"])}</p>\n'
        f'          <a class="open" href="demo/{e(card["route"])}">Open this in the demo<span class="vh">: {e(card["title"])}</span> <span aria-hidden="true">&rarr;</span>{then}</a></div></li>'
    )


def build(readme: str, setup: str, cards: dict, template: str) -> str:
    headline, tagline, pitch = read_pitch(readme)
    release = read_release(setup)
    hero_alt = html.escape(cards["hero"]["alt"], quote=True)
    hero = (
        f'<img class="light-img" src="img/hero-light.jpg" width="1280" height="800" alt="{hero_alt}">\n'
        f'          <img class="dark-img" src="img/hero-dark.jpg" width="1280" height="800" alt="{hero_alt}">'
    )
    short = headline.split(",")[0].rstrip(".")
    values = {
        "HEADLINE": inline(headline),
        "HEADLINE_ATTR": html.escape(headline, quote=True),
        "HEADLINE_SHORT": inline(short),
        "TAGLINE": inline(tagline),
        "PITCH": inline(pitch),
        "RELEASE": release,
        "REPO": REPO_URL,
        "HERO_IMAGES": hero,
        "CARDS": "\n".join(card_html(c) for c in cards["cards"]),
    }
    out = template
    for key, value in values.items():
        out = out.replace("{{" + key + "}}", value)
    left = re.findall(r"\{\{[A-Z_]+\}\}", out)
    if left:
        raise LandingError(f"landing/index.html has placeholders this script does not fill: {', '.join(sorted(set(left)))}.")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.strip().splitlines()[0])
    ap.add_argument("--out", type=Path, default=ROOT / "_site" / "index.html")
    args = ap.parse_args(argv)
    try:
        text = build(
            (ROOT / "README.md").read_text(encoding="utf-8"),
            (ROOT / "setup" / "index.html").read_text(encoding="utf-8"),
            json.loads((HERE / "cards.json").read_text(encoding="utf-8")),
            (HERE / "index.html").read_text(encoding="utf-8"),
        )
    except LandingError as error:
        print(f"build_landing: {error}", file=sys.stderr)
        return 1
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(text, encoding="utf-8", newline="\n")
    print(f"Wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
