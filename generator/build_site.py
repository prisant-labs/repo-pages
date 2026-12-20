#!/usr/bin/env python3
# Repo Pages: https://github.com/prisant-labs/repo-pages
#
# MIT License
#
# Copyright (c) 2026 Prisant Labs / Jonathan Prisant
#
# Permission is hereby granted, free of charge, to any person obtaining a copy
# of this software and associated documentation files (the "Software"), to deal
# in the Software without restriction, including without limitation the rights
# to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
# copies of the Software, and to permit persons to whom the Software is
# furnished to do so, subject to the following conditions:
#
# The above copyright notice and this permission notice shall be included in all
# copies or substantial portions of the Software.
#
# THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
# IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
# FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
# AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
# LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
# OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
# SOFTWARE.

"""
Build the repo-pages site for GitHub Pages.

Copies every published tracked file into the output folder at its own path,
adds the viewer, and writes site-data.json with each file's size, last change
and first add (from one `git log` pass), Markdown front matter, and a map of
renamed paths. It also writes _viewer/refs.json, which lists for each file the
Markdown documents that link to it, and _viewer/search/, the headings and text
passages of the published Markdown files, unless the config sets "search" to false. The viewer comes from --viewer, or from
.github/site/ without it.

Uses only the Python standard library. Needs the full git history: in
GitHub Actions, check out with fetch-depth: 0.

Local usage, from the repository you want to publish:
    python3 path/to/repo-pages/generator/build_site.py --viewer path/to/repo-pages/viewer --out _site
    python3 -m http.server 8000 --directory _site
"""

from __future__ import annotations

import argparse
import bisect
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path


def too_old(version):
    """The message for a Python older than 3.10, or "" for 3.10 or later. preflight.py holds the same function."""
    if tuple(version[:2]) >= (3, 10):
        return ""
    return (
        "Repo Pages needs Python 3.10 or later, and this is Python %d.%d.%d. Nothing was published. "
        "On GitHub Actions, add actions/setup-python before the Repo Pages step." % tuple(version[:3])
    )


# Stop before anything that needs 3.10 runs.
if too_old(sys.version_info):
    raise SystemExit(too_old(sys.version_info))


SITE_DIR = Path(".github/site")
CONFIG_FILES = [Path(".github/repo-pages.json"), SITE_DIR / "config.json"]
VIEWER_DIR = "_viewer"
DATA_FILE = "site-data.json"
RESERVED = {"index.html", DATA_FILE}
DATA_VERSION = 1

DEFAULT_EXCLUDE = [".github/**", "**/.DS_Store", "**/.gitkeep"]
REGULAR_MODES = {"100644", "100755"}


# ── Globs ──


def glob_to_regex(pattern: str) -> re.Pattern[str]:
    """gitignore-style glob: ** spans folders, * and ? stay inside one."""
    out, i = "", 0
    while i < len(pattern):
        c = pattern[i]
        if pattern.startswith("**/", i):
            out += "(?:.*/)?"
            i += 3
        elif pattern.startswith("**", i):
            out += ".*"
            i += 2
        elif c == "*":
            out += "[^/]*"
            i += 1
        elif c == "?":
            out += "[^/]"
            i += 1
        else:
            out += re.escape(c)
            i += 1
    return re.compile("^" + out + "$")


def is_published(path: str, exclude: list[re.Pattern[str]], include_hidden: bool) -> bool:
    if not include_hidden and any(seg.startswith(".") for seg in path.split("/")):
        return False
    return not any(p.match(path) for p in exclude)


# ── Git ──


def git(repo: Path, *args: str) -> str:
    result = subprocess.run(
        ["git", "-c", "core.quotepath=off", *args],
        cwd=repo,
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    return result.stdout


def ls_files(repo: Path) -> list[tuple[str, str]]:
    """Every tracked path with its git mode, symlinks and submodules included."""
    rows = []
    for row in git(repo, "ls-files", "-s", "-z").split("\0"):
        if row:
            meta, path = row.split("\t", 1)
            rows.append((meta.split(" ", 1)[0], path))
    return rows


def tracked_files(repo: Path, rows: list[tuple[str, str]] | None = None) -> list[str]:
    """Tracked regular files only.

    A symlink is skipped because copying it would publish its target, which can
    be outside the repository or a file that `exclude` hides. A submodule is
    skipped because it has no content of its own here.
    """
    return [path for mode, path in (ls_files(repo) if rows is None else rows) if mode in REGULAR_MODES]


def drop_redirected(repo: Path, files: list[str]) -> tuple[list[str], list[str]]:
    """Split off the files whose working-tree path leads somewhere other than the file itself.

    The index says a path is a regular file, but the disk can differ: an unstaged symlink, or a
    symlinked folder, would make a read or a copy follow it to a file that `exclude` hides or
    that lies outside the repository. Such a file is left out, and the run summary lists it.
    A file that is staged but not committed counts as tracked, because the index is the source.
    """
    root = os.path.normcase(os.path.realpath(repo))
    kept, dropped = [], []
    for p in files:
        path = repo / p
        if os.path.normcase(os.path.realpath(path)) == os.path.join(root, os.path.normcase(p.replace("/", os.sep))) and path.is_file():
            kept.append(p)
        else:
            dropped.append(p)
    return kept, dropped


def read_log(repo: Path) -> list[dict]:
    """Every commit, newest first, with its name-status changes."""
    raw = git(
        repo,
        "log",
        "-z",
        "-M",
        "--name-status",
        "--format=%x1e%H%x1f%h%x1f%an%x1f%aI%x1f%s%x1f",
    )
    commits = []
    for chunk in raw.split("\x1e"):
        if not chunk.strip("\0\n"):
            continue
        head, _, rest = chunk.rpartition("\x1f")
        sha, short, author, date, subject = head.split("\x1f", 4)
        tokens = [t for t in rest.lstrip("\0\n").split("\0")]
        changes, i = [], 0
        while i < len(tokens):
            status = tokens[i].strip("\n")
            if not status:
                i += 1
                continue
            if status[0] in "RC":
                changes.append((status[0], tokens[i + 1], tokens[i + 2]))
                i += 3
            else:
                changes.append((status[0], tokens[i + 1], None))
                i += 2
        utc = datetime.fromisoformat(date).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
        commits.append(
            {"sha": sha, "short": short, "author": author, "date": utc, "subject": subject, "changes": changes}
        )
    return commits


def history(files: list[str], commits: list[dict]) -> tuple[dict, dict, dict]:
    """
    Walk the log newest first. For each live path, the first commit that
    touches it is its last change; the first add found (following renames
    back) is its first add. Returns last, added (path -> commit index) and
    renames (old path -> live path).
    """
    live = set(files)
    alias = {p: p for p in files}  # path as it appears in older commits -> live path
    last: dict[str, int] = {}
    added: dict[str, int] = {}
    renames: dict[str, str] = {}
    for idx, c in enumerate(commits):
        for status, a, b in c["changes"]:
            if status == "R":
                cur = alias.pop(b, None)
                if cur is None:
                    continue
                last.setdefault(cur, idx)
                alias[a] = cur
                if a not in live:
                    renames.setdefault(a, cur)
            elif status == "C":
                cur = alias.pop(b, None)
                if cur is not None:
                    last.setdefault(cur, idx)
                    added.setdefault(cur, idx)
            else:
                cur = alias.get(a)
                if cur is None:
                    continue
                if status != "D":
                    last.setdefault(cur, idx)
                if status == "A":
                    added.setdefault(cur, idx)
                    del alias[a]  # older commits on this path belong to an earlier file
    return last, added, renames


# ── Front matter ──


def front_matter(text: str) -> dict:
    """Read description and tags from simple YAML front matter."""
    m = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
    if not m:
        return {}
    out: dict = {}
    key = None
    for line in m.group(1).splitlines():
        item = re.match(r"^\s+-\s+(.*)$", line)
        if item and key == "tags":
            out.setdefault("tags", []).append(unquote(item.group(1)))
            continue
        kv = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", line)
        if not kv:
            continue
        key, value = kv.group(1), kv.group(2).strip()
        if key == "description" and value:
            out["description"] = unquote(value)
        elif key == "tags" and value:
            inner = value[1:-1] if value.startswith("[") and value.endswith("]") else value
            out["tags"] = [unquote(t) for t in inner.split(",") if t.strip()]
    return out


def unquote(s: str) -> str:
    s = s.strip()
    if len(s) >= 2 and s[0] == s[-1] and s[0] in "\"'":
        return s[1:-1]
    return s


# ── Markdown scan ──
#
# One pass over a Markdown file finds its headings and its inline links and images,
# skipping front matter, fenced code and code spans. Referenced by uses it now; search
# and the agent index can reuse it. A browser check compares its links with the links
# marked renders on the sample, so the two cannot drift apart unnoticed.

FRONT_MATTER = re.compile(r"^---\r?\n[\s\S]*?\r?\n---\r?\n?")
FENCE = re.compile(r"^\s*(`{3,}|~{3,})(.*)$")  # any indent: a fence in a list item is code too
ATX = re.compile(r"^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$")
LIST_ITEM = re.compile(r"^\s*(?:[-*+]|\d{1,9}[.)])\s+")
# An ordered item whose number is not 1 cannot interrupt a paragraph, so marked 18.4.2 reads it as more of the paragraph.
LATER_ITEM = re.compile(r"^\s*(\d{1,9})[.)]\s")
SETEXT = re.compile(r"^ {0,3}(=+|-+)[ \t]*$")
THEMATIC = re.compile(r"^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$")
# A paragraph that starts like one of these is not one, so an underline below it makes no heading.
# marked reads an HTML block (a comment, a block-level tag, or a lone tag) and a link definition as such.
HTML_BLOCK = re.compile(
    r"^ {0,3}(?:<!--|<[?!]|</?(?:address|article|aside|blockquote|body|caption|center|dd|details|dialog|dir|div|dl|dt"
    r"|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu"
    r"|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr"
    r"|track|ul)(?:\s|/?>|$)|</?[A-Za-z][A-Za-z0-9-]*(?:\s[^>]*)?/?>\s*$)|^ {0,3}\[[^\]]+\]:\s", re.I)
TABLE_ROW = re.compile(r"^\s{0,3}\|")
TABLE_RULE = re.compile(r"^\s*\|?\s*:?-{1,}:?\s*(?:\|\s*:?-{1,}:?\s*)*\|?\s*$")
SCHEME = re.compile(r"^[a-z][a-z0-9+.-]*:", re.I)
SCAN_LINE_CHARS = 10_000  # a hostile file cannot stall the build with one huge line
SCAN_BLOCK_CHARS = 20_000  # nor with a paragraph of many long lines
DEST_CHARS = 2_000  # a link destination or title longer than this is not read
EXCERPT_CHARS = 160


def code_spans(s: str) -> list[tuple[int, int]]:
    """Ranges of inline code spans: a run of backticks closed by a run of the same length."""
    return [m.span() for m in re.finditer(r"(?<!`)(`+)(?!`).{0,2000}?(?<!`)\1(?!`)", s, re.S)]


def in_spans(spans: list[tuple[int, int]], i: int) -> bool:
    """Whether i falls inside one of the sorted, non-overlapping spans."""
    k = bisect.bisect_right(spans, (i, float("inf"))) - 1
    return k >= 0 and spans[k][0] <= i < spans[k][1]


def bracket_pairs(s: str) -> dict[int, int]:
    """For each [ that is closed, the index of its ]. One pass, so hostile text stays linear."""
    stack: list[int] = []
    pairs: dict[int, int] = {}
    j = 0
    while j < len(s):
        c = s[j]
        if c == "\\":
            j += 2
            continue
        if c == "[":
            stack.append(j)
        elif c == "]" and stack:
            pairs[stack.pop()] = j
        j += 1
    return pairs


def link_destination(s: str, i: int) -> tuple[str, int] | None:
    """Read `(dest "title")` starting at the ( at i. Returns the destination and the index after )."""
    limit = min(len(s), i + DEST_CHARS)
    j = i + 1
    while j < limit and s[j] in " \t":
        j += 1
    if j < limit and s[j] == "<":
        end = s.find(">", j, limit)
        if end < 0 or "\n" in s[j:end]:
            return None
        dest, j = s[j + 1:end], end + 1
    else:
        start, depth = j, 0
        while j < limit and not s[j].isspace():
            c = s[j]
            if c == "\\" and j + 1 < limit:
                j += 2
                continue
            if c == "(":
                depth += 1
            elif c == ")":
                if depth == 0:
                    break
                depth -= 1
            j += 1
        dest = s[start:j]
    while j < limit and s[j] in " \t":
        j += 1
    if j < limit and s[j] in "\"'(":
        close = {"\"": "\"", "'": "'", "(": ")"}[s[j]]
        end = s.find(close, j + 1, limit)
        if end < 0:
            return None
        j = end + 1
        while j < limit and s[j] in " \t":
            j += 1
    if j >= limit or s[j] != ")":
        return None
    return re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", dest), j + 1


def inline_links(s: str, nested: bool = True) -> list[dict]:
    """Inline links and images in one block, in order.

    An image inside a link label, the usual badge pattern, counts too. Only one level is
    read, so deeply nested brackets cannot exhaust the stack.
    """
    code = code_spans(s)
    pairs = bracket_pairs(s)
    found, i = [], 0
    while True:
        i = s.find("[", i)
        if i < 0:
            return found
        end = pairs.get(i, -1)
        if (i and s[i - 1] == "\\") or in_spans(code, i) or end < 0 or end + 1 >= len(s) or s[end + 1] != "(":
            i += 1
            continue
        got = link_destination(s, end + 1)
        if not got:
            i += 1
            continue
        dest, after = got
        image = i > 0 and s[i - 1] == "!" and not (i > 1 and s[i - 2] == "\\")
        label = s[i + 1:end]
        found.append({"start": i - 1 if image else i, "end": after, "label": label, "dest": dest, "image": image})
        if nested:
            found.extend(dict(inner, start=inner["start"] + i + 1, end=inner["end"] + i + 1) for inner in inline_links(label, False))
        i = after


HTML_LINK = re.compile(r"<(a|img)\b[^>]{0,500}?\s(href|src)\s*=\s*(?:\"([^\"]{0,2000})\"|'([^']{0,2000})'|([^\s\"'>]{1,2000}))", re.I)
HTML_ALT = re.compile(r"\salt\s*=\s*(?:\"([^\"]{0,500})\"|'([^']{0,500})')", re.I)


def html_links(s: str) -> list[dict]:
    """<a href> and <img src> written as HTML inside Markdown, as READMEs often do for images."""
    code = code_spans(s)
    found = []
    for m in HTML_LINK.finditer(s):
        tag, attr = m.group(1).lower(), m.group(2).lower()
        if (tag == "a") != (attr == "href") or in_spans(code, m.start()):
            continue
        value = next(v for v in m.group(3, 4, 5) if v is not None)
        found.append({"start": m.start(), "end": m.end(), "label": "", "dest": html.unescape(value), "image": tag == "img"})
    return found


def img_alt(m: re.Match) -> str:
    """An HTML image tag as its alt text, so an excerpt around a screenshot is not empty."""
    alt = HTML_ALT.search(m.group(0))
    return f" {html.unescape(alt.group(1) or alt.group(2) or '')} " if alt else ""


def plain_text(s: str, nested: bool = True, shown: bool = False) -> str:
    """Markdown syntax removed, for headings and excerpts. Link labels and image alt text are kept.

    With shown set, the result is closer to the text a reader sees, which search passages need so
    that a landing can find them on the page. Images are dropped, since a rendered image shows no
    text. Only what marked reads as an inline tag is removed (see SHOWN_TAG), outside a code
    span. A line break or block tag becomes a space, and an autolink
    keeps its address.
    """
    out, i = [], 0
    for link in inline_links(s, False):
        if link["start"] < i:
            continue
        out.append(s[i:link["start"]])
        if not (shown and link["image"]):
            out.append(plain_text(link["label"], False, shown) if nested else link["label"])
        i = link["end"]
    out.append(s[i:])
    text = "".join(out)
    if shown:
        spans = code_spans(text)
        if spans:  # a < or > in a code span is text, so it is hidden from the tag patterns below
            chars = list(text)
            for a, b in spans:
                for k in range(a, b):
                    chars[k] = {"<": "\ue000", ">": "\ue001"}.get(chars[k], chars[k])
            text = "".join(chars)
        text = re.sub(r"<([a-z][a-z0-9+.-]{1,31}:[^\s<>]{1,2000})>", r"\1", text, flags=re.I)
        text = SHOWN_BREAK.sub(" ", text)
        text = SHOWN_TAG.sub("", text)
        text = text.replace("\ue000", "<").replace("\ue001", ">")
    text = re.sub(r"<img\b[^>]{0,500}>", img_alt, text, flags=re.I)
    text = re.sub(r"<[^>\n]{0,500}>", "", text) if not shown else text
    text = re.sub(r"(?<!\w)[*_~]+|[*_~]+(?!\w)", "", text)
    text = text.replace("`", "")
    text = re.sub(r"\\([!-/:-@\[-`{-~])", r"\1", text)
    return " ".join(text.split())


# What marked 18 reads as an inline HTML tag, from its own rule: a closing tag is a name of letters, digits and
# hyphens; an opening tag adds attributes, each a name with an optional value that is quoted or has no space,
# quote, =, <, > or backtick. Anything else after `<` is text, so {{<glossary_tooltip ...>}} stays, and so does
# <a href="{{< ref "#x" >}}">, since the quote closes at {{< ref and #x" is no attribute. A quoted value may
# hold > and run over lines, and has no length limit, since a diagram editor link can run to thousands of characters.
# Each try reads at most to the next quote of its kind, and every opening quote is one, so the scan stays linear.
TAG_ATTRS = r"""(?:\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*?\s*/?>"""
SHOWN_TAG = re.compile(r"</[a-zA-Z][a-zA-Z0-9-]*\s*>|<[a-zA-Z][a-zA-Z0-9-]*" + TAG_ATTRS)
BREAK_NAMES = ("br|p|div|li|td|th|tr|dt|dd|caption|table|thead|tbody|tfoot|ul|ol|dl|h[1-6]|blockquote"
               "|details|summary|img|hr|pre|section|figure|figcaption")
SHOWN_BREAK = re.compile(r"</(?:" + BREAK_NAMES + r")\s*>|<(?:" + BREAK_NAMES + r")(?![a-zA-Z0-9-])" + TAG_ATTRS, re.I)
QUOTE = re.compile(r"^ {0,3}>[ ]?")
CONTAINER = re.compile(r"^(?: {0,3}>[ ]?|\s*(?:[-*+]|\d{1,9}[.)])[ \t]+)")
MARKER_AT = re.compile(r" {0,3}>[ ]?|\s*(?:[-*+]|\d{1,9}[.)])[ \t]+")  # matched at a position, so no ^
QUOTE_AT = re.compile(r" {0,3}>[ ]?")
ITEM_AT = re.compile(r"( {0,3})([-*+]|\d{1,9}[.)])( +)")
FENCE_AT = re.compile(r" {0,3}(`{3,}|~{3,})(.*)")


def unwrap(line: str) -> str:
    """The line without the block quote and list markers that open it, so `- # Title` reads as `# Title`."""
    for _ in range(6):
        m = CONTAINER.match(line)
        if not m or m.end() == 0:
            break
        line = line[m.end():]
    return line


def strip_markers(line: str) -> str:
    """The line without all the block quote and list markers that open it, at any depth, in one pass."""
    pos = 0
    while True:
        m = MARKER_AT.match(line, pos)
        if not m or m.end() == pos:
            return line[pos:]
        pos = m.end()


def quote_depth(x: str) -> int:
    """How many block quote markers open the line x, among any list markers that also open it."""
    pos = depth = 0
    while True:
        m = MARKER_AT.match(x, pos)
        if not m or m.end() == pos:
            return depth
        depth += m.group(0).lstrip(" ").startswith(">")
        pos = m.end()


def fence_containers(x: str, item_col: int) -> tuple[list[tuple[str, int]], str]:
    """The block quote and list markers that open the tab-expanded line x, and the text after them.

    Each container is ("q", 0) for a quote marker or ("l", width) for a list item whose content
    starts width columns after the position where its marker was looked for. After five or more
    spaces the content is indented code, so it starts one space after the marker. A line indented
    to item_col, the content column of the list item above it, sits in that item, so the item is
    the first container.
    """
    stack: list[tuple[str, int]] = []
    pos = 0
    lead = len(x) - len(x.lstrip(" "))
    if item_col and lead >= item_col:
        stack.append(("l", item_col))
        pos = item_col
    while True:
        m = QUOTE_AT.match(x, pos)
        if m:
            stack.append(("q", 0))
            pos = m.end()
            continue
        m = ITEM_AT.match(x, pos)
        if not m:
            return stack, x[pos:]
        if len(m.group(3)) > 4:
            stack.append(("l", m.start(3) + 1 - pos))
            return stack, x[m.start(3) + 1:]
        stack.append(("l", m.end() - pos))
        pos = m.end()


def content_col(x: str) -> int:
    """The content column of the list item that opens the tab-expanded line x, as marked counts it."""
    m = re.match(r"( *)([-*+]|\d{1,9}[.)])( *)", x)
    if not m:
        return 0
    spaces = len(m.group(3))
    return m.end(2) + (1 if spaces > 4 or m.end() == len(x) or spaces == 0 else spaces)


def closes_fence(stripped: str, fence: str) -> bool:
    """Whether a stripped line closes the fence: a run of its character at least as long, and nothing else."""
    return stripped.startswith(fence[0] * len(fence)) and not stripped.strip(fence[0])


# A line that marked will not take as lazy text of a quoted paragraph: a blank line or one that starts a block.
LAZY_STOP = re.compile(
    r" {0,3}(?:#{1,6}(?:[ \t]|$)|>|`{3,}(?!.*`)|~~~|(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)"
    r"|(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$"
    r"|<(?:!--|\?|![A-Za-z]|(?:script|pre|style|textarea)(?:[\s>]|$)"
    r"|/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div"
    r"|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link"
    r"|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot"
    r"|th|thead|title|tr|track|ul)(?:[ \t]|/?>|$)))|[ \t]*$", re.I)
# What ends a list item's lazy text, as marked tests the next line: a fence, a heading, HTML, a quote, a list marker or
# a thematic break, after at most `n` spaces.
LIST_BREAK = re.compile(
    r" {0,%d}(?:`{3}|~{3}|#{1,6}(?:[ \t]|$)|>|(?:[*+-]|\d{1,9}[.)])(?:[ \t]|$)|<(?:[A-Za-z/!?])"
    r"|(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$)")
LIST_BREAKS = [re.compile(LIST_BREAK.pattern % k) for k in range(4)]
# The line before a lazy line must be plain text: not indented code, a fence, a heading, HTML or a thematic break.
LAZY_AFTER = re.compile(r" {4}| {0,3}(?:`{3}|~{3}|#{1,6}(?:[ \t]|$)|<[A-Za-z/!?]"
                        r"|(?:(?:-[ \t]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})$)")
# How each kind of raw HTML block ends, as marked reads them; a tag block ends at a blank line, so at the block's end.
HTML_ENDS = ((re.compile(r" {0,3}<(script|pre|style|textarea)(?=[\s>]|$)", re.I), None),
             (re.compile(r" {0,3}<!--"), re.compile(r"-->")), (re.compile(r" {0,3}<\?"), re.compile(r"\?>")),
             (re.compile(r" {0,3}<![A-Za-z]"), re.compile(">")), (re.compile(r" {0,3}<!\[CDATA\["), re.compile(r"\]\]>")))


def html_open(block: list[str], memo: list) -> bool:
    """Whether the paragraph so far is a raw HTML block that is still open, in which marked reads no fence.

    `memo` holds the block's first line, the lines already read, the answer and the end pattern, so each line of a
    long block is searched once and a block that never closes costs linear time. No end marker spans lines.
    """
    if not block:
        return False
    if memo and memo[0] is block[0] and memo[1] <= len(block):
        is_open, end = memo[2], memo[3]
        if is_open and end is not None:
            is_open = not any(end.search(line) for line in block[memo[1]:])
        memo[1:3] = [len(block), is_open]
        return is_open
    first, end, is_open = unwrap(block[0]), None, None
    for start, ending in HTML_ENDS:
        m = start.match(first)
        if m:
            # The opening line can hold the end, as in `<!-->`.
            end = ending or re.compile(r"</" + m.group(1) + r">", re.I)
            is_open = not any(end.search(line) for line in [first] + block[1:])
            break
    if is_open is None:
        is_open = bool(HTML_BLOCK.match(first)) and not LINK_DEF.match(first)
    memo[:] = [block[0], len(block), is_open, end]
    return is_open


class FenceReader:
    """Fenced code that opens after block quote or list markers, such as `> ```` or `- ````.

    marked reads such a fence as code until its closing line or until the quote or list item that
    holds it ends, whichever comes first. The scan's own fence test sees only a fence that opens
    its line, so this reader runs beside it. It only marks lines as code: the scan still reads
    each line for headings and links exactly as before, and search leaves the marked lines out.
    """

    def __init__(self) -> None:
        self.fence = ""
        self.stack: list[tuple[str, int]] = []
        self.next_item: list[int] = []  # for each container, the index of the first list at or after it
        self.next_quote: list[int] = []  # and of the first quote
        self.lazy_ok = False  # the last line had text, so a quote may take the next line lazily
        self.was_lazy = False  # the last line was such a lazy line
        self.prev_text = ""  # the last line's text inside its containers
        self.after_open = False  # the last line opened the fence
        self.html_memo = []  # what html_open learned about the current paragraph

    def inside(self, x: str) -> str | None:
        """The text of the tab-expanded line x past the open fence's containers, or None when x ends them.

        A quote line needs its `>`. marked reads a line without one as lazy text of the quote when
        the line before it had text and this one starts no block, and hands it to a list held in the
        quote, so a missing quote marker then skips to the next list in the stack. Fenced code
        directly in a quote has no lazy lines. After a lazy line, marked reads the next line with a
        quote marker afresh, so such a line ends the fence. A list item needs its content indent. A
        blank line stays inside it, unless a quote is left in the stack, since a blank line ends a quote.
        """
        stack, n = self.stack, len(self.stack)
        pos = i = 0
        end = len(x.rstrip())  # past this, the line is blank
        lazy = False
        while i < n:
            kind, width = stack[i]
            if kind == "q":
                m = QUOTE_AT.match(x, pos)
                if m:
                    if self.was_lazy:
                        return None
                    pos = m.end()
                    i += 1
                    continue
                i = self.next_item[i]
                if i >= n or not self.lazy_ok or LAZY_STOP.match(x, pos):
                    return None
                lazy = True
                continue
            if pos >= end:
                return "" if not self.was_lazy and self.next_quote[i] >= n else None
            if x[pos:pos + width].strip(" ") or end - pos < width:
                # A line indented less than the item's content ends the item, unless the fence is right in the item,
                # the line before was plain code and this one starts no block: marked then adds it to the item
                # lazily, and so to its code.
                if i != n - 1 or self.after_open or not self.prev_text or LAZY_AFTER.match(self.prev_text) \
                        or LIST_BREAKS[min(3, width - 1)].match(x, pos):
                    return None
                self.was_lazy = lazy
                return x[pos:]
            pos += width
            i += 1
        self.was_lazy = lazy
        return x[pos:]

    def read(self, line: str, block: list[str], item_col: int, may_open: bool) -> tuple[bool, bool, bool]:
        """(code, closing, diagram) for the next line of the file.

        code: the line is part of a fence that opened after markers, its opening and closing lines
        included. closing: the line closes such a fence. diagram: the line opens such a fence whose
        info string starts with mermaid. block is the paragraph the scan holds open, and item_col the
        content column of the list item above, as marked counts it. A new fence opens only when
        may_open is set, which the scan clears while it is inside a fence of its own.
        """
        x = line.expandtabs(4)
        if self.fence:
            rest = self.inside(x)
            if rest is not None:
                closing = bool(FENCE_AT.fullmatch(rest)) and closes_fence(rest.strip(), self.fence)
                if closing:
                    self.fence = ""
                self.lazy_ok = bool(rest.strip())
                self.prev_text, self.after_open = rest, False
                return True, closing, False
            self.fence = ""  # the line ends the quote or list item that held the fence; it may open another
        if not may_open or x[:1] not in " >-*+0123456789" or FENCE.match(line):
            return False, False, False
        if html_open(block, self.html_memo) and (x[:1] == ">" or not QUOTE.match(block[0])):
            return False, False, False  # marked reads the lines of an HTML block as HTML, with no fence in them
        stack, rest = fence_containers(x, item_col)
        f = FENCE_AT.fullmatch(rest) if stack else None
        if not f or (f.group(1)[0] == "`" and "`" in f.group(2)):
            return False, False, False
        item = ITEM_AT.match(x)
        if block and item and item.group(2)[0].isdigit() and int(item.group(2)[:-1]) != 1 and not (
                LIST_ITEM.match(block[0]) or QUOTE.match(block[0])):
            return False, False, False  # a numbered item other than 1 cannot interrupt a paragraph, so it is text
        self.stack = stack
        n = len(self.stack)
        self.next_item, self.next_quote = [n] * (n + 1), [n] * (n + 1)
        for k in range(n - 1, -1, -1):
            self.next_item[k] = k if self.stack[k][0] == "l" else self.next_item[k + 1]
            self.next_quote[k] = k if self.stack[k][0] == "q" else self.next_quote[k + 1]
        self.fence, self.lazy_ok, self.was_lazy = f.group(1), True, False
        self.prev_text, self.after_open = rest, True
        words = f.group(2).split()
        return True, False, bool(words) and words[0].lower() == "mermaid"


def mermaid_fence(line: str, list_col: int) -> bool:
    """Whether line opens a fenced block that the viewer draws as a Mermaid diagram.

    A backtick or tilde fence counts when the first word of its info string is mermaid, in any
    case, and it is indented by up to three spaces, measured from the list item or block quote
    that holds it. The test errs toward yes, because a missed diagram would show no picture,
    while a false yes costs only the library's bytes.
    """
    inner = unwrap(line)
    f = FENCE.match(inner)
    if not f or (f.group(1)[0] == "`" and "`" in f.group(2)):
        return False
    words = f.group(2).split()
    if not words or words[0].lower() != "mermaid":
        return False
    expanded = inner.expandtabs(4)
    indent = len(expanded) - len(expanded.lstrip(" "))
    return indent <= (3 if inner != line else list_col + 3)


INTERRUPTING_ITEM = re.compile(r"^\s*(?:[-*+]|1[.)])(?:\s|$)")


def setext_title(block: list[str], line: str, list_col: int) -> tuple[int, str] | None:
    """(level, text) when line underlines the paragraph in block, else None.

    The paragraph may be plain, the first one of a list item (the underline must then reach the
    item's content column) or a block quote whose lines and underline all carry the `>` marker.
    A paragraph that starts like an HTML block or a link definition is not one, nor is a list
    item or a quote underlined at the margin, which is a thematic break. All as marked reads them.
    """
    if not block:
        return None
    first = block[0]
    item = LIST_ITEM.match(first)
    if item:
        x = line.expandtabs(4)
        u = re.match(r"^( *)(=+|-+)[ \t]*$", x)
        col = len(first[:item.end()].expandtabs(4))
        if not u or not col <= len(u.group(1)) <= col + 3 or HTML_BLOCK.match(first[item.end():]):
            return None
        rest = [first[item.end():]] + [b.strip() for b in block[1:]]
        return (1 if u.group(2)[0] == "=" else 2), " ".join(rest)
    if QUOTE.match(first):
        u = SETEXT.match(line[QUOTE.match(line).end():]) if QUOTE.match(line) else None
        if not u:
            return None  # before the per-line work below, which made long quotes quadratic
        lines = [b[QUOTE.match(b).end():] if QUOTE.match(b) else None for b in block]
        if not u or None in lines or LIST_ITEM.match(lines[0]) or HTML_BLOCK.match(lines[0]) or QUOTE.match(lines[0]):
            return None
        # A thematic break is not a paragraph, and a bullet or a "1." line starts a list that ends the paragraph.
        if THEMATIC.match(lines[0]) or any(INTERRUPTING_ITEM.match(b) for b in lines[1:]):
            return None
        return (1 if u.group(1)[0] == "=" else 2), " ".join(lines)
    u = SETEXT.match(line)
    if not u or HTML_BLOCK.match(first) or any(QUOTE.match(b) for b in block[1:]):
        return None  # a block quote ends the paragraph above it
    return (1 if u.group(1)[0] == "=" else 2), " ".join(block)


def scan_markdown(text: str) -> dict:
    """Headings and inline links of a Markdown file.

    headings: [{"level", "text", "line"}], in order: ATX (`# Title`) and setext (a title
    underlined with `===` or `---`). A heading's ordinal is its index in this list. A heading
    that marked shows as fenced code, inside a fence that opens after quote or list markers,
    also has "code": True, so search leaves it out.
    links: [{"dest", "image", "heading", "block", "start", "line"}], where heading is the
    index of the nearest heading above the link (-1 for none), block is the raw text of
    the paragraph, list item, table row or heading that holds it, start is the link's
    offset in block, and line is the file line it sits on.
    blocks: [{"kind", "raw", "line", "heading"}], each paragraph or list item ("p") and table
    row ("r") outside code, in order, for search passages, where heading is the nearest heading
    above that is not code. Headings, fenced and indented code, and so diagrams, are never blocks.
    """
    if text.startswith("﻿"):
        text = text[1:]  # the browser drops a byte order mark when it decodes the file
    fm = FRONT_MATTER.match(text)
    offset = text[:fm.end()].count("\n") if fm else 0
    lines = text[fm.end():].splitlines() if fm else text.splitlines()
    list_col = 0  # the content column of the latest list item, so a line indented past it is code
    # The same column as marked counts it, which differs when five or more spaces follow the marker. Only the
    # fence reader uses it, so headings and links keep the column they have always had.
    item_col = 0
    headings: list[dict] = []
    links: list[dict] = []
    blocks: list[dict] = []
    block: list[str] = []
    block_code: list[bool] = []  # for each line in block, whether the fence reader marked it as code
    block_ns: list[int] = []
    block_line = 0
    section = -1  # the latest heading that is not code
    fence: str | None = None
    mermaid = False
    reader = FenceReader()
    # The fence state the scan has always kept, which decides headings, links and the diagram flag, opens at a
    # line such as the "   ```" under "1. ```js" and then hides the text after it. true_fence is the same state
    # except that a line closing a fence that the reader follows opens nothing. Where the two differ, a line the
    # scan skips is read as well, for search and for any heading or link in it, and a line it reads is marked as
    # code. Neither changes what the scan finds on the lines it reads, so it finds at least what it always found.
    true_fence: str | None = None
    saved_cols = (0, 0, 0)  # list_col, item_col and list_qd when the scan's fence opened, which reading inside it must not change
    list_qd = 0  # how many block quotes the latest list item sits inside; a line with fewer is outside that item
    block_qd = 0  # the quote depth of the paragraph being read, so a quote that opens inside it can end it
    qd = 0  # the quote depth of the line being read
    hold = 0  # the item column kept for a paragraph that follows a quote the item holds, at a smaller indent
    gap = False  # the line before was a bare ">" inside a quote that a list item holds

    def flush(kind: str | None = "p") -> None:
        nonlocal hold
        hold = 0
        if block:
            raw = "\n".join(block)[:SCAN_BLOCK_CHARS]
            if kind:
                # Each run of lines outside fenced code is a block of its own, as marked shows it.
                run: list[str] = []
                size = 0
                for text, code, k in zip(block, block_code, block_ns):
                    if size >= SCAN_BLOCK_CHARS:
                        break
                    size += len(text) + 1
                    if not code:
                        if not run:
                            first = k
                        run.append(text)
                    elif run:
                        blocks.append({"kind": kind, "raw": "\n".join(run)[:SCAN_BLOCK_CHARS], "line": first, "heading": section})
                        run = []
                if run:
                    blocks.append({"kind": kind, "raw": "\n".join(run)[:SCAN_BLOCK_CHARS], "line": first, "heading": section})
            found = sorted(inline_links(raw) + html_links(raw), key=lambda x: x["start"])
            breaks = [i for i, c in enumerate(raw) if c == "\n"] if found else []
            links.extend({"dest": x["dest"], "image": x["image"], "heading": len(headings) - 1, "block": raw,
                          "start": x["start"], "line": block_line + bisect.bisect_left(breaks, x["start"])}
                         for x in found)
            block.clear()
            block_code.clear()
            block_ns.clear()

    def add(text: str, n: int, code: bool) -> None:
        nonlocal block_line, block_qd
        if not block:
            block_line = n
            block_qd = qd
        else:
            block_qd = max(block_qd, qd)  # a quote that opens in the paragraph holds the lines after it
        block.append(text)
        block_code.append(code)
        block_ns.append(n)

    def heading(level: int, text: str, n: int, code: bool) -> None:
        nonlocal section
        headings.append({"level": level, "text": plain_text(text), "line": n, **({"code": True} if code else {})})
        if not code:
            section = len(headings) - 1

    for n, line in enumerate(lines, start=offset + 1):
        line = line[:SCAN_LINE_CHARS]
        code, closing, diagram = reader.read(line, block, item_col, not true_fence)
        mermaid = mermaid or diagram
        f = FENCE.match(line)
        opens = bool(f) and not (f.group(1)[0] == "`" and "`" in f.group(2))
        in_true = bool(true_fence)
        if true_fence:
            if closes_fence(line.strip(), true_fence):
                true_fence = None
        elif opens and not closing:
            true_fence, in_true = f.group(1), True
        if fence:
            if closes_fence(line.strip(), fence):
                fence = None
                flush()
                list_col, item_col, list_qd = saved_cols
                continue
            if in_true or closing:
                continue
            # Read again below: the scan skips this line, but it is not code.
        else:
            mermaid = mermaid or mermaid_fence(line, list_col)
            if opens:
                flush()
                fence = f.group(1)
                saved_cols = (list_col, item_col, list_qd)
                continue
            code = code or in_true
        # Indentation is counted from inside any block quote, as marked counts it: five spaces after "> " are
        # indented code, and a list item in a quote has its own content column. Tabs are expanded first, because
        # a tab after the marker stops at a column that depends on the marker.
        body = line.expandtabs(4)
        lead = pos = 0
        while True:
            quote = QUOTE_AT.match(body, pos)
            if not quote or quote.end() == pos:
                break
            pos = quote.end()
            lead += 1
        body = body[pos:]
        if not body.strip():
            flush()  # a bare ">" is an empty line inside the quote
            gap = list_col > 0 and lead > list_qd
            continue
        was_gap, gap = gap, False
        qd = quote_depth(line.expandtabs(4))
        indent = len(body) - len(body.lstrip(" "))
        if block and lead and qd > block_qd and indent >= 4:
            flush()  # a block quote can interrupt a paragraph, and five spaces after its marker are code
            continue
        item = LIST_ITEM.match(line)
        body_item = LIST_ITEM.match(body)
        # Only in the paragraph's own container: a line that leaves its quote or its list item starts a new list.
        later = LATER_ITEM.match(body) if block and body_item and indent >= list_col and qd == block_qd else None
        if later and int(later.group(1)) != 1:
            item = body_item = None  # "2. text" cannot interrupt a paragraph, so it continues it
        if not block and not body_item and (indent < list_col or lead < list_qd):
            if was_gap and lead >= list_qd and not hold:
                hold = list_col  # marked keeps the text after a quote's bare ">" in the item, however little it is indented
            else:
                list_col = item_col = list_qd = 0  # a new block outside the list item ends it
        if not block and indent >= list_col + 4:
            continue  # indented code: no heading and no link, as marked reads it
        if body_item:
            list_col, item_col, list_qd = len(body[:body_item.end()]), content_col(body), lead
        inner = unwrap(line)
        h = ATX.match(inner)
        if h:
            flush()
            heading(len(h.group(1)), h.group(2) or "", n, code)
            add(h.group(2) or "", n, code)
            flush(None)
            continue
        # Under text that a quote's bare ">" left in a list item, an underline left of the item's content underlines
        # nothing: "---" is a thematic break and, since marked 18.4.2, "===" is more of the text.
        title = None if hold and indent < hold and (SETEXT.match(line) or THEMATIC.match(line)) else setext_title(block, line, list_col)
        if title is not None:
            # An underline turns the paragraph above it into a heading, as marked reads it.
            heading(title[0], title[1][:SCAN_BLOCK_CHARS], block_line, code or any(block_code))
            flush(None)
            continue
        if THEMATIC.match(line):
            flush()
            continue
        if TABLE_ROW.match(line):
            flush()
            if not TABLE_RULE.match(line):
                add(line, n, code)
                flush("r")
            continue
        if item:
            flush()
        add(line, n, code)
    flush()
    return {"headings": headings, "links": links, "blocks": blocks, "mermaid": mermaid}


def excerpt(block: str, start: int) -> str:
    """About EXCERPT_CHARS of plain text from the block, centered on the link that starts at start."""
    mark = "\x01"
    lo = max(0, start - 1000)  # only the text near the link, however long the block
    raw = block[lo:start] + mark + block[start:start + 1000]
    if TABLE_ROW.match(raw):
        raw = " | ".join(c.strip() for c in raw.strip().strip("|").split("|"))
    raw = LIST_ITEM.sub("", raw, count=1)
    raw = re.sub(r"^\s{0,3}>\s?", "", raw, flags=re.M)
    text = plain_text(raw)
    at = max(text.find(mark), 0)
    text = text.replace(mark, "")
    if len(text) <= EXCERPT_CHARS:
        return text.strip()
    lo = max(0, min(at - EXCERPT_CHARS // 2, len(text) - EXCERPT_CHARS))
    hi = lo + EXCERPT_CHARS
    if lo:
        lo = text.find(" ", lo) + 1 or lo
    if hi < len(text):
        hi = text.rfind(" ", lo, hi) if text.rfind(" ", lo, hi) > lo else hi
    return ("… " if lo else "") + text[lo:hi].strip() + (" …" if hi < len(text) else "")


def resolve_rel(base: str, href: str) -> str:
    """The viewer's resolveRel: join href to the folder base, following . and .."""
    parts = [] if href.startswith("/") else (base.split("/") if base else [])
    for seg in href.split("/"):
        if seg == "..":
            if parts:
                parts.pop()
        elif seg and seg != ".":
            parts.append(seg)
    return "/".join(parts)


def link_target(base: str, dest: str, renames: dict) -> tuple[str, str] | None:
    """Where a relative link in a document opens, with the viewer's rewriteLink rules.

    Returns (path, fragment), or None for an outside link or a bare #anchor.
    """
    if SCHEME.match(dest) or dest.startswith("//"):
        return None
    path, _, frag = dest.partition("#")
    if not path:
        return None
    try:
        frag = urllib.parse.unquote(frag, errors="strict")
    except UnicodeDecodeError:
        pass
    try:
        target = resolve_rel(base, urllib.parse.unquote(path.split("?")[0], errors="strict"))
    except UnicodeDecodeError:
        target = resolve_rel(base, path)
    return renames.get(target, target), frag


# ── Referenced by ──

REFS_FILE = f"{VIEWER_DIR}/refs.json"
REFS_MENTIONS = 3  # per referring file
REFS_PER_TARGET = 25  # referring files listed per file; the rest are counted


def folders_of(paths) -> set[str]:
    """Every folder that holds one of paths, at any depth."""
    out: set[str] = set()
    for p in paths:
        parts = p.split("/")[:-1]
        for i in range(1, len(parts) + 1):
            out.add("/".join(parts[:i]))
    return out


def is_markdown(path: str) -> bool:
    return path.lower().endswith((".md", ".markdown"))


def scan_files(repo: Path, files: list[str]) -> dict[str, dict]:
    """scan_markdown of each published Markdown file, read once and shared by Referenced by and search.

    Each scan also says whether the file held a NUL byte, which marks it as not text.
    """
    scans = {}
    for src in files:
        if is_markdown(src):
            text = (repo / src).read_text(encoding="utf-8", errors="replace")
            scans[src] = {**scan_markdown(text), "nul": "\x00" in text}
    return scans


def heading_slug(text: str) -> str:
    """The viewer's slugify of a heading's squashed text, which is what its id is built from."""
    t = re.sub(r"[^\w\s-]", "", " ".join(text.split()).lower().strip(), flags=re.ASCII)
    return t.replace(" ", "-") or "section"


def heading_occurrences(headings: list[dict]) -> list[int]:
    """For each heading, how many headings before it have the same slug."""
    seen: dict[str, int] = {}
    out = []
    for h in headings:
        slug = heading_slug(h["text"])
        out.append(seen.get(slug, 0))
        seen[slug] = seen.get(slug, 0) + 1
    return out


def collect_refs(repo: Path, files: list[str], renames: dict, tracked: list[str] | None = None,
                 scans: dict[str, dict] | None = None) -> tuple[dict, list[dict]]:
    """For each published file, the published Markdown files that link to it, and the broken links.

    Links to unpublished files are never recorded in refs, so an excluded name cannot leak.
    The broken links are for the run summary only and never go into the site.
    """
    if scans is None:
        scans = scan_files(repo, files)
    published = set(files)
    published_dirs = folders_of(files)
    in_repo = set(tracked if tracked is not None else files)
    repo_dirs = folders_of(in_repo)
    by_lower = {p.lower(): p for p in files}
    found: dict[str, dict[str, list[dict]]] = {}
    broken: dict[tuple[str, str], dict] = {}
    for src in files:
        scan = scans.get(src)
        if scan is None:
            continue
        base = src.rsplit("/", 1)[0] if "/" in src else ""
        seen: set[tuple[str, str]] = set()
        for link in scan["links"]:
            got = link_target(base, link["dest"], renames)
            if not got or got[0] == src:
                continue
            if got[0] not in published:
                kind = broken_kind(got[0], link["image"], in_repo, repo_dirs, published_dirs)
                if kind:
                    entry = broken.setdefault((src, link["dest"]), {
                        "src": src, "line": link["line"], "dest": link["dest"], "target": got[0],
                        "kind": kind, "count": 0, "hint": by_lower.get(got[0].lower(), "") if kind == "missing" else ""})
                    entry["count"] += 1
                continue
            target, frag = got
            if (target, link["block"]) in seen:
                continue  # one mention per block, however often the block links the file
            seen.add((target, link["block"]))
            mentions = found.setdefault(target, {}).setdefault(src, [])
            if len(mentions) < REFS_MENTIONS:
                heading = scan["headings"][link["heading"]]["text"] if link["heading"] >= 0 else ""
                mention = {"h": heading, "x": excerpt(link["block"], link["start"]), "a": frag, "k": "i" if link["image"] else "l"}
                if link["heading"] >= 0:
                    # Which of the file's same-text headings this is, counted from 0, so a repeated heading lands on the right one.
                    # Counting among same-text headings means a raw HTML heading above them cannot shift it.
                    if "occurrences" not in scan:
                        scan["occurrences"] = heading_occurrences(scan["headings"])
                    mention["n"] = scan["occurrences"][link["heading"]]
                mentions.append(mention)
    refs, more = {}, {}
    for target in sorted(found):
        sources = sorted(found[target])
        refs[target] = [[s, found[target][s]] for s in sources[:REFS_PER_TARGET]]
        if len(sources) > REFS_PER_TARGET:
            more[target] = len(sources) - REFS_PER_TARGET
    order = sorted(broken.values(), key=lambda b: (b["src"], b["line"], b["dest"]))
    return {"version": 1, "refs": refs, "more": more}, order


def broken_kind(target: str, image: bool, in_repo: set, repo_dirs: set, published_dirs: set) -> str:
    """Why a link to an unpublished target fails on the site, or "" when it still works.

    Mirrors the viewer's rewriteLink: a published folder opens in the viewer, the root opens
    the home page, and anything else opens on GitHub, which works for a file in the repository.
    An image has no such fallback: unless the file is published, the site shows a broken image.
    """
    if target == "" or target in published_dirs or target in repo_dirs:
        return "folder" if image else ""
    if target in in_repo:
        return "unpublished" if image else ""
    return "missing"


# ── Config ──


# ── Search index ──

SEARCH_DIR = f"{VIEWER_DIR}/search"
SEARCH_HEADING_CHARS = 300  # one heading is cut here, so a hostile file cannot make a huge row
SEARCH_FILE_HEADINGS = 2000  # headings indexed per file; later ones are left out
SEARCH_FILE_BYTES = 256 * 1024  # serialized index bytes per file; later headings are left out
SEARCH_SITE_BYTES = 20 * 1024 * 1024  # serialized index bytes per site; later files, in path order, are left out
SEARCH_SHARD_BYTES = 1_000_000  # a shard closes once it holds about this much
SEARCH_MAX_SHARDS = 64  # the viewer reads no more than this many entries under outputs.search
SEARCH_SKIP_LIMIT = 20  # skipped files listed in the run summary; the rest are counted


def serialized(value) -> int:
    """The bytes a value takes in a shard, UTF-8 and the comma after it included."""
    return len(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) + 1


SEARCH_PASSAGE_CHARS = 500  # a longer paragraph is split into passages of about this size, and a longer table row is cut
SEARCH_REPEAT_FILES = 5  # a passage whose text is in more files than this is boilerplate and is left out everywhere
# Text inside these elements is not read as prose: script and style are removed by the sanitizer, and the viewer
# never lands inside a pre. The name must end at a space, a slash, a > or the line's end, so <pre-wrap> is not one.
RAW_OPEN = re.compile(r"<(script|style|pre|textarea)(?=[\s/>]|$)", re.I)
RAW_CLOSE = {name: re.compile(r"</" + name + r"\s*>", re.I) for name in ("script", "style", "pre", "textarea")}
# What starts an HTML block that marked reads to its end, over blank lines: a comment or one of the elements above,
# at the start of a line once its quote and list markers are gone. marked wants a space or > after the name here.
BLOCK_OPEN = re.compile(r" {0,3}<(?:(!--)|(script|style|pre|textarea)(?=[\s>]|$))", re.I)


def escaped(s: str, i: int) -> bool:
    """Whether the character at i follows an odd run of backslashes, which makes it text."""
    k = i
    while k > 0 and s[k - 1] == "\\":
        k -= 1
    return (i - k) % 2 == 1


def comment_end(s: str, start: int) -> int:
    """The end of the HTML comment that opens at start, or -1 when it is not closed.

    As marked reads it, `<!-->` and `<!--->` are whole comments, and any other closes at the next `-->`.
    """
    if s.startswith(">", start + 4):
        return start + 5
    if s.startswith("->", start + 4):
        return start + 6
    end = s.find("-->", start + 4)
    return end + 3 if end >= 0 else -1


def strip_comments(raw: str) -> str:
    """raw without its closed HTML comments. One in a code span or after a backslash is text, so it stays.

    One forward pass: once a comment has no closing `-->`, no later one has either, so the scan stops.
    """
    at = raw.find("<!--")
    if at < 0:
        return raw
    spans = code_spans(raw)
    out, done = [], 0
    while at >= 0:
        if in_spans(spans, at) or escaped(raw, at):
            at = raw.find("<!--", at + 1)
            continue
        end = comment_end(raw, at)
        if end < 0:
            break
        out.append(raw[done:at])
        out.append(" ")
        done = end
        at = raw.find("<!--", end)
    out.append(raw[done:])
    return "".join(out)


def strip_raw_elements(raw: str) -> str:
    """raw without its closed script, style, pre and textarea elements, except one in a code span.

    One forward pass: an element whose closing tag is missing marks its name as unclosed, so no
    later element of that name is searched for again, and a missing > ends the scan.
    """
    if "<" not in raw:
        return raw
    spans = code_spans(raw)
    out, done, pos = [], 0, 0
    unclosed: set[str] = set()
    while True:
        m = RAW_OPEN.search(raw, pos)
        if not m:
            break
        name = m.group(1).lower()
        pos = m.end()
        if name in unclosed or in_spans(spans, m.start()):
            continue
        gt = raw.find(">", pos)
        if gt < 0:
            break
        close = RAW_CLOSE[name].search(raw, gt + 1)
        if not close:
            unclosed.add(name)
            continue
        out.append(raw[done:m.start()])
        out.append(" ")
        done = pos = close.end()
    out.append(raw[done:])
    return "".join(out)


def block_opener(raw: str) -> tuple[int, re.Pattern, int] | None:
    """Where the first line of raw that opens an HTML block starts, the pattern that ends the block,
    and the indent a later block needs to stay inside the list item that holds it.

    The line may open after quote or list markers, as in `- <!-- note`. marked ends such a block
    with the quote or list item that holds it: a quote ends at a blank line, so the block does
    too (indent -1), and a list item ends at a block indented less than its content (indent > 0).
    A block that opens a line with no markers runs on to its end (indent 0).
    """
    if "<" not in raw:
        return None
    at = 0
    for line in raw.split("\n"):
        if "<" in line:
            inner = strip_markers(line)
            m = BLOCK_OPEN.match(inner)
            if m:
                ending = re.compile("-->") if m.group(1) else RAW_CLOSE[m.group(2).lower()]
                markers = line[:len(line) - len(inner)]
                indent = -1 if ">" in markers else len(markers.expandtabs(4))
                return at, ending, indent
        at += len(line) + 1
    return None


CELL_SPLIT = re.compile(r"(?<!\\)\|")


BREAK_TAG = re.compile(r"(?:" + BREAK_NAMES + r")$", re.I)


def browser_tags(s: str) -> str:
    """s without its tags, read as a browser reads the tags of a raw HTML block, where marked hands them over unread.

    A browser ends a tag at the first > outside a quoted attribute value, and a quote opens a value only after =.
    So <a href="{{< ref "#x" >}}"> ends at the > after "#x", and the text after it, }}">, is shown. A block-level
    tag becomes a space. A tag with no closing > is left as text. One pass, so the cost is linear.
    """
    out, done, i, n = [], 0, s.find("<"), len(s)
    while 0 <= i < n - 1:
        j = i + 1
        if s[j] == "/":
            j += 1
        if j >= n or not s[j].isascii() or not s[j].isalpha():
            i = s.find("<", i + 1)
            continue
        start = j
        while j < n and s[j] not in " \t\n\r\f/>":
            j += 1
        name = s[start:j]
        while j < n and s[j] != ">":
            if s[j] in " \t\n\r\f/":
                j += 1
                continue
            j += 1  # the first character of an attribute name may be anything, = included
            while j < n and s[j] not in " \t\n\r\f/>=":
                j += 1
            k = j
            while k < n and s[k] in " \t\n\r\f":
                k += 1
            if k < n and s[k] == "=":
                k += 1
                while k < n and s[k] in " \t\n\r\f":
                    k += 1
                if k < n and s[k] in "\"'":
                    close = s.find(s[k], k + 1)
                    j = close + 1 if close >= 0 else n
                else:
                    while k < n and s[k] not in " \t\n\r\f>":
                        k += 1
                    j = k
        if j >= n:
            break  # no closing >, so the rest stays as text
        out.append(s[done:i])
        out.append(" " if BREAK_TAG.match(name) else "")
        done = j + 1
        i = s.find("<", done)
    out.append(s[done:])
    return "".join(out)


def passage_text(block: dict) -> str:
    """The text a reader sees in one paragraph, list item or table row, as one line.

    Table cells are joined with " | ". List and block quote markers, tags, images and link
    destinations are dropped, and character references are decoded, so the words match the
    rendered page. The caller has already removed HTML comments and raw elements. Tags are
    read as marked reads them in Markdown text, and as a browser reads them in a raw HTML block.
    """
    raw = block["raw"]
    if block["kind"] == "r":
        cells = CELL_SPLIT.split(raw.strip().strip("|"))
        text = " | ".join(c for c in (plain_text(cell, shown=True) for cell in cells) if c)
    else:
        lines = [strip_markers(line) for line in raw.split("\n")]
        if HTML_BLOCK.match(lines[0]) and not LINK_DEF.match(lines[0]):
            # A raw HTML block: marked passes it to the browser unread, so its tags are the browser's to read.
            lines = [browser_tags("\n".join(lines))]
        text = plain_text("\n".join(lines), shown=True)
    return " ".join(html.unescape(text).split())


def split_passage(text: str, limit: int = SEARCH_PASSAGE_CHARS) -> list[str]:
    """Text cut into pieces of at most limit characters, at a sentence end when one falls in
    the second half of the piece, else at a space, else at the limit."""
    out = []
    while len(text) > limit:
        window = text[:limit + 1]
        cut = max(window.rfind(". ", limit // 2), window.rfind("? ", limit // 2), window.rfind("! ", limit // 2))
        cut = cut + 1 if cut > 0 else window.rfind(" ", limit // 2)
        if cut <= 0:
            cut = limit
        out.append(text[:cut].strip())
        text = text[cut:].strip()
    if text:
        out.append(text)
    return out


LINK_DEF = re.compile(r"^ {0,3}\[[^\]]+\]:\s*\S")


def file_passages(scan: dict) -> list[list]:
    """The passage rows of one scanned file: ["p" or "r", line, heading ordinal or -1, text].

    A block of link definitions shows nothing, so it is skipped, and so is the text of an HTML
    comment or of a script, style, pre or textarea element that opens a line and runs over
    several blocks.
    """
    rows = []
    skip_to = None  # the pattern that ends an HTML block still open from an earlier block
    skip_indent = 0  # a block indented less than this has left the list item that held it
    for block in scan["blocks"]:
        raw = block["raw"]
        if skip_to:
            first = raw.split("\n", 1)[0].expandtabs(4)
            if skip_indent and len(first) - len(first.lstrip(" ")) < skip_indent:
                skip_to = None
            else:
                end = skip_to.search(raw)
                if not end:
                    continue
                raw, skip_to = raw[end.end():], None
        raw = strip_raw_elements(strip_comments(raw))
        # An unclosed "<!--" in the middle of a line is text the reader sees. One that opens a line, even after
        # quote or list markers, starts an HTML block that hides the rest of the paragraph and runs on to its end.
        opener = block_opener(raw)
        if opener:
            at, ending, indent = opener
            raw = raw[:at]
            if indent >= 0:
                skip_to, skip_indent = ending, indent
        if all(LINK_DEF.match(line) for line in raw.split("\n") if line.strip()):
            continue
        text = passage_text(dict(block, raw=raw))
        if not WORDY.search(text):
            continue  # nothing a query could match, such as a lone shortcode or a row of dashes
        # The viewer counts UTF-16 units, two for a character outside the basic plane, so such text gets half the length.
        limit = SEARCH_PASSAGE_CHARS // 2 if ASTRAL.search(text) else SEARCH_PASSAGE_CHARS
        pieces = [text[:limit]] if block["kind"] == "r" else split_passage(text, limit)
        rows.extend([block["kind"], block["line"], block["heading"], piece] for piece in pieces)
    return rows


WORDY = re.compile(r"[^\W_]")
ASTRAL = re.compile("[\U00010000-\U0010ffff]")


def repeat_key(text: str) -> str:
    return " ".join(text.lower().split())


def collect_search(scans: dict[str, dict], files: list[str]) -> tuple[list[list], dict]:
    """The headings and passages of each published Markdown file, as search rows, in path order.

    A heading row is ["h", line, ordinal, text, level]. The ordinal is the heading's position
    among all headings in the file, so it stays valid when an empty heading is not indexed.
    A passage row is ["p", line, ordinal, text] for a paragraph or list item and ["r", ...] for
    a table row, where ordinal names the nearest heading above it, or is -1 when none is.
    A file's headings come first, so a size cap leaves out passages before any heading.

    The rows come from the published file list only, so an excluded, hidden or unpublished file
    never contributes a row. Fenced and indented code, diagrams included, is never indexed, nor is a heading inside it. A
    passage whose text is in more than SEARCH_REPEAT_FILES files, such as a license footer, is
    left out of every file. Budgets count the bytes a row takes in a shard, so a file of short
    rows costs as much as it weighs. A cap hit leaves rows out and is reported, and never fails
    the build.
    """
    docs: list[list] = []
    skipped: list[tuple[str, str]] = []
    total = headings = passages = 0
    found: dict[str, list[list]] = {}
    seen_in: dict[str, set[str]] = {}
    for path in files:
        scan = scans.get(path)
        if scan is None or scan["nul"]:
            continue
        found[path] = file_passages(scan)
        for row in found[path]:
            seen_in.setdefault(repeat_key(row[3]), set()).add(path)
    repeated = {key for key, where in seen_in.items() if len(where) > SEARCH_REPEAT_FILES}
    dropped = 0
    for path in files:
        scan = scans.get(path)
        if scan is None:
            continue
        if scan["nul"]:
            skipped.append((path, "not text"))
            continue
        budget = min(SEARCH_FILE_BYTES, SEARCH_SITE_BYTES - total - serialized(path) - 4)
        if budget <= 0:
            skipped.append((path, "site limit"))
            continue
        rows, used, nh, np_ = [], 0, 0, 0
        why = ""
        for ordinal, h in enumerate(scan["headings"]):
            text = h["text"][:SEARCH_HEADING_CHARS]
            if not text or h.get("code"):
                continue
            row = ["h", h["line"], ordinal, text, h["level"]]
            if nh >= SEARCH_FILE_HEADINGS:
                why = "heading limit"
                break
            if used + serialized(row) > budget:
                why = "file limit" if budget == SEARCH_FILE_BYTES else "site limit"
                break
            rows.append(row)
            used += serialized(row)
            nh += 1
        if not why:
            for row in found[path]:
                if repeat_key(row[3]) in repeated:
                    dropped += 1
                    continue
                if used + serialized(row) > budget:
                    why = "file limit" if budget == SEARCH_FILE_BYTES else "site limit"
                    break
                rows.append(row)
                used += serialized(row)
                np_ += 1
        if why:
            skipped.append((path, why))
        if rows:
            total += used + serialized(path) + 4
            headings += nh
            passages += np_
            docs.append([path, rows])
    return docs, {"files": len(docs), "headings": headings, "passages": passages, "repeated": len(repeated),
                  "repeated_rows": dropped, "skipped": skipped, "shards": 0, "bytes": 0}


def search_shards(docs: list[list]) -> tuple[list[tuple[str, str]], list[list]]:
    """Split the documents into shards of about SEARCH_SHARD_BYTES: ([(path, JSON text)], kept documents).

    The file name carries a hash of the content, so a browser that cached an older shard
    never reads it for a newer build. The viewer reads at most SEARCH_MAX_SHARDS shards, so the
    documents that would need more are not kept, and the caller reports them.
    """
    groups: list[list[list]] = []
    size = 0
    for doc in docs:
        n = serialized(doc)
        if not groups or size + n > SEARCH_SHARD_BYTES:
            if len(groups) == SEARCH_MAX_SHARDS:
                break
            groups.append([])
            size = 0
        groups[-1].append(doc)
        size += n
    shards = []
    for i, group in enumerate(groups):
        text = json.dumps({"v": 1, "docs": group}, ensure_ascii=False, separators=(",", ":"))
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:10]
        shards.append((f"{SEARCH_DIR}/index-{i}-{digest}.json", text))
    return shards, docs[:sum(len(g) for g in groups)]


def repo_url(repo: Path) -> str:
    server = os.environ.get("GITHUB_SERVER_URL")
    name = os.environ.get("GITHUB_REPOSITORY")
    if server and name:
        return f"{server}/{name}"
    try:
        url = git(repo, "remote", "get-url", "origin").strip()
    except subprocess.CalledProcessError:
        return ""
    url = re.sub(r"^git@([^:]+):", r"https://\1/", url)
    return re.sub(r"\.git$", "", url)


def branch_name(repo: Path) -> str:
    return os.environ.get("GITHUB_REF_NAME") or git(repo, "rev-parse", "--abbrev-ref", "HEAD").strip()


def run_url() -> str:
    server, name, run = (os.environ.get(k) for k in ("GITHUB_SERVER_URL", "GITHUB_REPOSITORY", "GITHUB_RUN_ID"))
    return f"{server}/{name}/actions/runs/{run}" if server and name and run else ""


# Each documented key and the type it must have. A wrong type fails the build rather than
# being coerced: under Python truthiness the string "false" would turn includeHidden on.
CONFIG_TYPES = {
    "title": (str, "a string"),
    "description": (str, "a string"),
    "exclude": (list, "a list of strings"),
    "includeHidden": (bool, "true or false"),
    "sandboxHtml": (bool, "true or false"),
    "search": (bool, "true or false"),
}


def check_config(cfg: object, name: str) -> dict:
    if not isinstance(cfg, dict):
        raise SystemExit(f"{name} must hold a JSON object, not {type(cfg).__name__}.")
    for key, (kind, wanted) in CONFIG_TYPES.items():
        if key not in cfg:
            continue
        value = cfg[key]
        ok = isinstance(value, kind)
        if key == "exclude" and ok:
            ok = all(isinstance(p, str) for p in value)
        if not ok:
            raise SystemExit(f'{name}: "{key}" must be {wanted}, not {json.dumps(value)}.')
    return cfg


def load_config(repo: Path) -> dict:
    for name in CONFIG_FILES:
        path = repo / name
        if path.exists():
            try:
                cfg = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError as error:
                raise SystemExit(f"{name.as_posix()} is not valid JSON: {error}")
            return check_config(cfg, name.as_posix())
    return {}


# ── Mermaid library ──
#
# The vendored Mermaid file is about 3.07 MB, so the build copies it, and its license and notice
# files, only into a site where a published Markdown file appears to hold a Mermaid fence.

MERMAID_FILES = re.compile(r"^(?:mermaid-[^/]*\.js|LICENSE-mermaid|THIRD_PARTY_NOTICES-mermaid)$")
# Deliberately looser than the scan, and independent of its fence state: a line that may open a
# Mermaid fence anywhere, after any indent, list marker or block quote marker. A false yes costs
# only the library's bytes, and a missed copy still shows the diagram's source.
MERMAID_FENCE_LOOSE = re.compile(r"^[\ufeff \t>*+\-0-9.)]*(?:`{3,}|~{3,})\s*mermaid\b|<code\b[^>]*\blanguage-mermaid\b", re.I | re.M)


def diagram_files(repo: Path, files: list[str]) -> int:
    """How many published Markdown files may hold a Mermaid diagram, by the loose fence test."""
    count = 0
    for path in files:
        if is_markdown(path) and MERMAID_FENCE_LOOSE.search((repo / path).read_text(encoding="utf-8", errors="replace")):
            count += 1
    return count


def copy_vendor(viewer: Path, out: Path, diagrams: int) -> dict:
    """Copy the viewer's vendor folder into the site, leaving out Mermaid when no file has a diagram.

    Returns the counts for the run summary: how many files hold diagrams, whether the viewer
    has a Mermaid library at all, and whether it was copied.
    """
    vendor = viewer / "vendor"
    if not vendor.is_dir():
        return {"files": diagrams, "library": False, "copied": False}
    library = any(MERMAID_FILES.match(p.name) and p.suffix == ".js" for p in vendor.iterdir())
    if library and diagrams:
        for notice in ("LICENSE-mermaid", "THIRD_PARTY_NOTICES-mermaid"):
            if not (vendor / notice).is_file():
                raise SystemExit(f"The viewer has the Mermaid library without {vendor / notice}; a site gets all three files or none.")

    def skip(folder: str, names: list[str]) -> list[str]:
        return [n for n in names if MERMAID_FILES.match(n)] if not diagrams and Path(folder) == vendor else []

    shutil.copytree(vendor, out / VIEWER_DIR / "vendor", ignore=skip)
    return {"files": diagrams, "library": library, "copied": library and bool(diagrams)}


def mermaid_line(mermaid: dict | None) -> str:
    """The run summary's line about the Mermaid library, or "" when the viewer has none."""
    if not mermaid or not mermaid["library"]:
        return ""
    if not mermaid["copied"]:
        return "Mermaid library not copied: no diagrams"
    n = mermaid["files"]
    return f"Mermaid library copied: {n} published Markdown file{'s hold' if n != 1 else ' holds'} diagrams"


def mermaid_report(mermaid: dict | None) -> list[str]:
    line = mermaid_line(mermaid)
    return ["", line + "."] if line else []


# ── Build ──


def build(repo: Path, out: Path, viewer: Path | None = None, broken: list | None = None,
          stats: dict | None = None) -> dict:
    """Write the site to out and return its site-data.json.

    When broken is a list, the broken links found in published Markdown are added to it.
    When stats is a dict, it receives the search index's counts and skipped files.
    Both go to the run summary, never into the site.
    """
    viewer = viewer or repo / SITE_DIR
    if not (viewer / "index.html").exists():
        raise SystemExit(f"No viewer found: {viewer / 'index.html'} does not exist.")
    cfg = load_config(repo)
    exclude = [glob_to_regex(p) for p in DEFAULT_EXCLUDE + cfg.get("exclude", [])]
    rows = ls_files(repo)
    files = sorted(p for p in tracked_files(repo, rows) if is_published(p, exclude, cfg.get("includeHidden", False)))
    files, redirected = drop_redirected(repo, files)
    if stats is not None:
        stats["redirected"] = redirected
    clash = [p for p in files if p in RESERVED or p.startswith(VIEWER_DIR + "/")]
    if clash:
        raise SystemExit(
            f"These files collide with the viewer's own paths: {', '.join(clash)}. "
            "Add them to exclude in .github/repo-pages.json, or rename them."
        )

    commits = read_log(repo)
    last, added, renames = history(files, commits)

    # Keep only the commits a file points at, newest first, plus the recent ones.
    keep = sorted(set(last.values()) | set(added.values()) | set(range(min(len(commits), 50))))
    remap = {old: new for new, old in enumerate(keep)}
    head = 0 if commits else None

    file_rows = []
    for p in files:
        src = repo / p
        row: dict = {"path": p, "bytes": src.stat().st_size}
        l_idx = last.get(p, head)
        a_idx = added.get(p, l_idx)
        if l_idx is not None:
            row["last"] = remap[l_idx]
            row["added"] = remap[a_idx]
        if p.lower().endswith(".md"):
            row.update(front_matter(src.read_text(encoding="utf-8-sig", errors="replace")))
        file_rows.append(row)

    data = {
        "version": DATA_VERSION,
        "config": {
            "title": cfg.get("title") or repo.resolve().name,
            "description": cfg.get("description", ""),
            "repoUrl": repo_url(repo),
            "branch": branch_name(repo),
            "builtAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "sha": commits[0]["sha"] if commits else "",
            "runUrl": run_url(),
            "sandboxHtml": bool(cfg.get("sandboxHtml", False)),
        },
        "commits": [
            [commits[i]["sha"], commits[i]["short"], commits[i]["author"], commits[i]["date"], commits[i]["subject"]]
            for i in keep
        ],
        "files": file_rows,
        "renames": {old: new for old, new in sorted(renames.items()) if new in set(files)},
    }
    # Generated side files, listed so the viewer fetches only what this build wrote.
    # Every tracked path counts as in the repository: a symlink or submodule opens on GitHub.
    scans = scan_files(repo, files)
    refs, found_broken = collect_refs(repo, files, data["renames"], [path for _, path in rows], scans)
    if broken is not None:
        broken.extend(found_broken)
    shards: list[tuple[str, str]] = []
    if cfg.get("search", True):
        docs, search = collect_search(scans, files)
        shards, kept = search_shards(docs)
        if len(kept) < len(docs):  # more shards than the viewer reads: report the files that did not fit
            search["skipped"] += [(d[0], "shard limit") for d in docs[len(kept):]]
            search["files"] = len(kept)
            search["headings"] = sum(1 for d in kept for r in d[1] if r[0] == "h")
            search["passages"] = sum(1 for d in kept for r in d[1] if r[0] != "h")
        search["shards"], search["bytes"] = len(shards), sum(len(t.encode("utf-8")) for _, t in shards)
    else:
        search = {"off": True}
    if stats is not None:
        stats["search"] = search
    outputs: dict = {}
    if refs["refs"]:
        outputs["refs"] = REFS_FILE
    if shards:
        outputs["search"] = [path for path, _ in shards]
    if outputs:
        data["outputs"] = outputs

    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for p in files:
        dest = out / p
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(repo / p, dest)
    shutil.copy2(viewer / "index.html", out / "index.html")
    mermaid = copy_vendor(viewer, out, diagram_files(repo, files))
    if stats is not None:
        stats["mermaid"] = mermaid
    if "refs" in outputs:
        (out / VIEWER_DIR).mkdir(exist_ok=True)
        (out / REFS_FILE).write_text(json.dumps(refs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for path, text in shards:
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        (out / path).write_text(text, encoding="utf-8")
    (out / DATA_FILE).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return data


def safe(text: str) -> str:
    """Text from a repository file, made safe for the run summary and the log.

    HTML is escaped, and control characters, which a percent-decoded link can hold, become
    U+FFFD, so one link can never start a new line or a workflow command.
    """
    return html.escape(CONTROL.sub("�", text))


CONTROL = re.compile(r"[\x00-\x1f\x7f  ]")
BROKEN_LIMIT = 100  # broken links listed in the run summary; the rest are counted
BROKEN_CHARS = 120  # each path or destination in a listed line, so the summary stays far under its 1 MiB limit
BROKEN_WHY = {
    "missing": "no such file in the repository",
    "folder": "image points at a folder",
    "unpublished": "image is not published, so it shows as broken",
}


def clip(text: str, limit: int = BROKEN_CHARS) -> str:
    return text if len(text) <= limit else text[:limit] + "…"


def broken_line(b: dict) -> str:
    where = f"{clip(b['src'])}:{b['line']}"
    resolved = "" if b["target"] == b["dest"] else f" (resolves to {clip(b['target']) or '/'})"
    times = f", {b['count']} times" if b["count"] > 1 else ""
    hint = f"; did you mean {clip(b['hint'])}?" if b["hint"] else ""
    return safe(f"{where}  {clip(b['dest'])}{resolved}: {BROKEN_WHY[b['kind']]}{times}{hint}")


def broken_report(broken: list[dict], limit: int = BROKEN_LIMIT) -> list[str]:
    if not broken:
        return []
    n = len(broken)
    lines = [
        "", f"#### {n} broken link{'s' if n != 1 else ''} in published Markdown", "",
        "These links or images point at files a reader cannot open. The build carries on regardless.",
        "", "<details open><summary>Each broken link, by file and line</summary>", "", "<pre>",
    ]
    lines += [broken_line(b) for b in broken[:limit]]
    if n > limit:
        lines.append(f"... and {n - limit} more")
    lines += ["</pre>", "", "</details>"]
    return lines


SEARCH_WHY = {
    "file limit": f"later text left out, over {SEARCH_FILE_BYTES // 1024} KB of index in one file",
    "heading limit": f"later headings and all passages left out, over {SEARCH_FILE_HEADINGS} headings in one file",
    "site limit": f"left out, the site is over {SEARCH_SITE_BYTES // 1048576} MB of index",
    "shard limit": f"left out, the index is over {SEARCH_MAX_SHARDS} shards",
    "not text": "left out, the file holds a NUL byte",
}


def search_line(search: dict) -> str:
    kb = search["bytes"] / 1024
    shards = f"{search['shards']} shard{'s' if search['shards'] != 1 else ''}"
    return (f"Search index: {search['headings']} headings and {search.get('passages', 0)} passages "
            f"from {search['files']} Markdown files, "
            f"{shards}, {kb:.1f} KB under {SEARCH_DIR}/")


def skipped_lines(skipped: list[tuple[str, str]], limit: int = SEARCH_SKIP_LIMIT) -> list[str]:
    lines = [safe(f"{clip(path)}: {SEARCH_WHY[why]}") for path, why in skipped[:limit]]
    if len(skipped) > limit:
        lines.append(f"... and {len(skipped) - limit} more")
    return lines


SEARCH_OFF_LINE = 'Search index: off, because the site\'s settings set "search" to false.'


def search_report(search: dict | None) -> list[str]:
    if search and search.get("off"):
        return ["", SEARCH_OFF_LINE]
    if not search or not search["shards"]:
        return []
    lines = ["", f"{search_line(search)}. It repeats the headings, paragraphs, list items and table rows "
                 "of published Markdown files, leaving code blocks out."]
    if search.get("repeated"):
        n = search["repeated"]
        lines += ["", f"{n} passage{'s' if n != 1 else ''} found in more than {SEARCH_REPEAT_FILES} files each, "
                  "such as a footer, left out as boilerplate."]
    if search["skipped"]:
        n = len(search["skipped"])
        lines += ["", f"#### {n} file{'s' if n != 1 else ''} not fully searchable", "",
                  "The search index has a size limit. The build carries on regardless.", "",
                  "<details open><summary>Each file and why</summary>", "", "<pre>"]
        lines += skipped_lines(search["skipped"])
        lines += ["</pre>", "", "</details>"]
    return lines


def redirected_report(redirected: list[str] | None) -> list[str]:
    if not redirected:
        return []
    n = len(redirected)
    lines = ["", f"#### {n} tracked file{'s' if n != 1 else ''} not published", "",
             "The repository records these as regular files, but the working tree holds a symlink or a missing file "
             "in their place. The build leaves them out rather than follow the link. The build carries on regardless.",
             "", "<pre>"]
    lines += [safe(clip(p)) for p in redirected[:SEARCH_SKIP_LIMIT]]
    if n > SEARCH_SKIP_LIMIT:
        lines.append(f"... and {n - SEARCH_SKIP_LIMIT} more")
    return lines + ["</pre>"]


def summary(data: dict, limit: int = 1000, broken: list[dict] | None = None, search: dict | None = None,
            redirected: list[str] | None = None, mermaid: dict | None = None) -> str:
    """Markdown for the workflow run's summary page, so a reader can check what went public."""
    paths = [f["path"] for f in data["files"]]
    folders: dict[str, int] = {}
    for p in paths:
        top = p.split("/")[0] + "/" if "/" in p else "(top level)"
        folders[top] = folders.get(top, 0) + 1
    lines = [f"### Repo Pages published {len(paths)} files", "", "| Folder | Files |", "|---|---|"]
    lines += [f"| {html.escape(name)} | {count} |" for name, count in sorted(folders.items())]
    authors = sorted({c[2] for c in data["commits"]})
    lines += ["", f"The site also shows commit subjects, and these author names: {html.escape(', '.join(authors))}."]
    if "refs" in data.get("outputs", {}):
        lines += ["", f"It also publishes `{REFS_FILE}`, which lists the links between published files."]
    lines += mermaid_report(mermaid)
    lines += redirected_report(redirected)
    lines += search_report(search)
    lines += broken_report(broken or [])
    lines += ["", "<details><summary>Every published file</summary>", "", "<pre>"]
    lines += [html.escape(p) for p in paths[:limit]]
    if len(paths) > limit:
        lines.append(f"... and {len(paths) - limit} more")
    lines += ["</pre>", "", "</details>", ""]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.strip().splitlines()[0])
    parser.add_argument("--repo", default=".", help="repository root (default: current folder)")
    parser.add_argument("--out", default="_site", help="output folder, replaced on each run (default: _site)")
    parser.add_argument("--viewer", help="folder holding the viewer (default: .github/site in the repository)")
    args = parser.parse_args(argv)
    broken: list[dict] = []
    stats: dict = {}
    data = build(Path(args.repo), Path(args.out), Path(args.viewer) if args.viewer else None, broken, stats)
    print(
        f"Built {len(data['files'])} files, {len(data['commits'])} commits, "
        f"{len(data['renames'])} renames into {args.out}/",
        file=sys.stderr,
    )
    step_summary = os.environ.get("GITHUB_STEP_SUMMARY")
    search = stats.get("search")
    redirected = stats.get("redirected") or []
    for line in mermaid_report(stats.get("mermaid"))[1:]:
        print(line, file=sys.stderr)
    if redirected:
        print(f"Left out {len(redirected)} tracked file{'s' if len(redirected) != 1 else ''} whose working-tree path is a symlink or missing.", file=sys.stderr)
        if not step_summary:
            for p in redirected[:SEARCH_SKIP_LIMIT]:
                print("  " + html.unescape(safe(clip(p))), file=sys.stderr)
    if search and search.get("off"):
        print(SEARCH_OFF_LINE, file=sys.stderr)
    elif search and search["shards"]:
        print(search_line(search) + ".", file=sys.stderr)
        if search.get("repeated"):
            print(f"Search index: {search['repeated']} repeated passages left out as boilerplate.", file=sys.stderr)
        skipped = search["skipped"]
        if skipped:
            print(f"Search index: {len(skipped)} file{'s' if len(skipped) != 1 else ''} not fully searchable.", file=sys.stderr)
            if step_summary:
                print("The run summary lists them.", file=sys.stderr)
            else:
                for line in skipped_lines(skipped):
                    print("  " + html.unescape(line), file=sys.stderr)
    if broken:
        n = len(broken)
        print(f"Found {n} broken link{'s' if n != 1 else ''} in published Markdown.", file=sys.stderr)
        if step_summary:
            print("The run summary lists them.", file=sys.stderr)
        else:  # a local run: list them here, since there is no summary page
            for b in broken[:BROKEN_LIMIT]:
                print("  " + html.unescape(broken_line(b)), file=sys.stderr)
            if n > BROKEN_LIMIT:
                print(f"  ... and {n - BROKEN_LIMIT} more", file=sys.stderr)
    if step_summary:
        with open(step_summary, "a", encoding="utf-8") as handle:
            handle.write(summary(data, broken=broken, search=search, redirected=redirected, mermaid=stats.get("mermaid")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
