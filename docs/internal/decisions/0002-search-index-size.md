---
status: accepted
date: 2026-11-30
---

# Size limits for a search index of Markdown text

## Context and problem statement

The first search slice indexed Markdown headings only. Its plan held the index to about 5 percent of a site's Markdown bytes, and a larger index was to be read as a sign that the scan was wrong. Headings met that limit: the index was 5.3 percent of the Markdown in this repository and 3.7 percent on the kubernetes/website English docs.

The second slice indexes passages: paragraphs, list items and table rows. Body text is most of a Markdown file, so an index of it cannot stay near 5 percent. A prototype measured 38 to 44 percent of the Markdown before compression and 11 to 12 percent compressed on the kubernetes docs. The limit needed replacing before passages could ship.

## Decision drivers

- Keep the index bounded on a large or hostile repository, because every adopter on `@v1` gets it on by default.
- Make a limit that is hit visible, never silent, and never a failed build.
- Keep code and diagrams out of the index, which the maintainer decided separately: diagram text stays out of search, and code is a later slice.

## Considered options

- **A.** Replace the percentage with fixed caps: 256 KB of index per file and 20 MB per site, as the search plan proposed. A cap that is hit warns in the run summary. The index size is measured and reported on the sample and on one large repository.
- **B.** Keep a percentage limit, raised to fit body text.
- **C.** Index only part of the text, such as the first passages of each file, to stay small.

## Decision outcome

Chosen option: **A**, decided by the maintainer on 2026-11-30.

A percentage cannot hold for body text, because the index of a prose file is close to the file itself. Fixed caps bound the worst case, which is what a percentage was standing in for. Option C would make search miss text with no visible reason.

### Consequences

- On prose-heavy documentation the index is about as large as the Markdown before compression and about a third of it compressed. Measured in this change: 89.6 percent raw and 31.2 percent gzipped on the Initech sample, 95.6 and 32.2 percent on this repository, and 46.1 and 12.0 percent on the kubernetes/website English docs, where code blocks are a larger share of the Markdown.
- The index loads only when a reader first opens Find or the search page, so its size costs nothing until then.
- A file's headings take its budget before its passages, so a cap never removes a heading that the heading-only index held.
- `"search": false` remains the way to publish no index at all.
