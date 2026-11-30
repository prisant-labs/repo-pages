# Security policy

## Supported versions

The latest `v1` release is supported. A workflow that uses `@v1` picks up a fix on its next rebuild, and a workflow pinned to a commit needs that pin updated. The [live demo](https://projects.prisantlabs.com/repo-pages/) rebuilds from `main`.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately instead:

1. Open the repository's [Security tab](https://github.com/prisant-labs/repo-pages/security).
2. Choose **Report a vulnerability**. This opens a private advisory that only the maintainers can see.

Include the steps to reproduce the problem, the browser you used, and a small file or repository that triggers it. We will acknowledge your report and work on a fix. We will credit you in the advisory unless you would rather stay anonymous. This is a small project, so a reply can take a few days.

## What is in scope

repo-pages has no server. Its risks lie in what the generator publishes and in what the viewer does with a repository's files.

- **Files the generator should not publish.** The generator publishes tracked regular files, minus `.github/**`, hidden files and your `exclude` patterns. It skips symlinks and submodules, and it stops on a config value of the wrong type instead of guessing what it means. Anything that makes it publish something else is in scope.
- **The action.** It refuses a repository that is private or has internal visibility when its GitHub Pages site is public or GitHub does not report the site's visibility, unless `allow-private-repository` is `true`. With `require-private-site` set to `true`, it refuses any site that is not private. It checks out without keeping credentials. Anything that gets around these is in scope.
- **Markdown that runs code.** The viewer passes every rendered Markdown file through DOMPurify. A Markdown file that still runs script is in scope.
- **Diagrams that run code or reach out.** Mermaid fetches an image or style that a diagram names while it draws. So the viewer runs Mermaid in a frame that is sandboxed without same-origin access and whose Content-Security-Policy blocks every load. The page sanitizes the SVG the frame returns and shows it as an `<img>` of a `data:` URL, never as markup in the page. A browser draws an SVG image without script, without loading anything else, and without letting its styles reach the page. A `data:` URL has no origin of its own, so a drawing opened in a tab by itself does not run on the site's origin. The sanitizer also drops any CSS that still holds an escape, so an address hidden that way does not reach the drawing. The image is the layer that stops loads while the diagram is shown in the page; the sanitizer is what keeps a drawing that is opened by itself from naming another host. On an ordinary site the library is fetched from the site itself; only the demo reads it from the page, once, before any content is drawn. These were tested in Edge only, against the known cases in `tests/browser_checks.js` and `tests/run_render_check.mjs`. A diagram that makes the reader's browser request another host, runs script in the page, or changes the page outside the diagram is in scope.
- **Other file views.** CSV, JSON, YAML, code and image views treat a file's content as data. Any such file that runs script is in scope. The CSV chart builds its SVG with DOM calls and puts column names and cell values in as text, never as markup.
- **Commit data and references.** Author names, commit subjects, file paths, and the headings and excerpts that Referenced by shows appear in the page. If one of them can run script, that is in scope. So is a link to an unpublished file that makes its name appear in `_viewer/refs.json`, and so is an excluded, hidden or unpublished file that gets a row in `_viewer/search/`.
- **The run summary.** The file list and the broken link report repeat file paths and link text from the repository. A file whose name or link text can break out of the summary's markup, or start a workflow command in the log, is in scope.
- **Browser storage.** The viewer validates everything it reads from browser storage. A stored value that breaks the page or runs script is in scope.

## What is by design

- **HTML files run.** Showing a repository's HTML pages working is a feature. With `sandboxHtml: false`, those pages run on the site's own origin, so they can read its browser storage. With `sandboxHtml: true`, they run in a sandbox with no access to that origin. Set it to `true` if you publish HTML you do not fully trust.
- **A shared domain is a shared origin.** Project sites under one custom domain share an origin. An unsandboxed HTML page on one site can read the browser storage of the others.
- **Publishing is public by default.** A GitHub Pages site can be read by anyone unless your plan offers access control. The generator publishes what you track, including any secret you committed.
- **Published sites name people.** A site shows commit author names and commit subjects. It does not publish author email addresses.
- **Links between documents are public data.** `_viewer/refs.json` lists which published documents link to which published files, with a short excerpt around each link. It repeats text that is already on the site, and it never names a file that is not published.
- **The index is the source, and the disk must agree.** The generator reads which files to publish from the Git index, not from the last commit, so a file that is staged but not committed counts as tracked. If the working tree holds a symlink, or a symlinked folder, where the index records a regular file, the generator leaves the file out, so neither the copy nor the search index can follow the link to an excluded file. The run summary lists such files.
- **The search index is public data.** `_viewer/search/` holds the heading text of published Markdown files, with each heading's line and level. It repeats text that is already on the site, and it never lists a file that is not published. A file you publish can be read at its own path, so the index makes its headings easier to find and no more public. The viewer loads it only when a reader first opens Find or the search page, and shows its text as text, never as markup. Set `search` to `false` in `.github/repo-pages.json` and the build writes no index at all, and the run summary says so.
- **Markdown images load from where they point.** An image in a Markdown file with an `https://` or `//` address, or a raw `<img>`, loads from that host, so the host learns the reader's IP address and that they opened the page. Diagrams are stricter: Mermaid runs in a frame that can load nothing and the drawing is shown as an image, so an outside image or style in a diagram does not load, and an image shape shows its source.
- **A diagram can cost CPU.** Mermaid lays diagrams out in the diagram frame, one at a time. In Edge the frame has its own process, so the page stays responsive. Mermaid's handling of a line that holds `style` or `classDef` slows with the cube of the line's length, so the viewer refuses a diagram with such a line over 500 characters, or with more than 5,000 characters of such lines in all. Lines at those caps took a fraction of a second in the checks. Other slow inputs may exist. Layout time also grows faster than the diagram, so the viewer refuses a diagram with more than 1,000 statements or blocks nested more than 100 deep. In Edge, 1,000 class relations took about 3.5 seconds and 300 nested states about 6.4. A layout that runs past 8 seconds is stopped, and the rest of that page's diagrams show their source. In Edge, a stopped layout kept its process busy until the layout would have ended, over three minutes in one case, because the browser does not interrupt it. When the reader had changed pages meanwhile, a new frame landed in that process and could not start, so after 10 seconds the next page's diagrams say that the renderer is still busy and show their source. In a browser that runs the frame in the page's process, the page waits for the layout. The viewer also limits a diagram to 50,000 characters, a flowchart to 500 edges, and a drawing to 20,000 pixels in each direction, and a directive cannot change the spacing or size settings.
- **The broken link report stays in the run.** The run summary lists broken links with the destination as the document wrote it, which can name an unpublished file. That text is already in a published document. The report itself never goes into the site. Anyone who can see the repository's workflow runs can read it.

## What is out of scope

- **Bugs in `marked`, DOMPurify or Mermaid themselves.** Please report those to [marked](https://github.com/markedjs/marked), [DOMPurify](https://github.com/cure53/DOMPurify) or [Mermaid](https://github.com/mermaid-js/mermaid). Do tell us if our vendored copy is behind a security release.
- **GitHub Pages,** which hosts the sites.
- **The Initech sample.** It is fictional, and the addresses in it use `example.com` domains.
