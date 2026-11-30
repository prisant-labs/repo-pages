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
- **The broken link report stays in the run.** The run summary lists broken links with the destination as the document wrote it, which can name an unpublished file. That text is already in a published document. The report itself never goes into the site. Anyone who can see the repository's workflow runs can read it.

## What is out of scope

- **Bugs in `marked` or DOMPurify themselves.** Please report those to [marked](https://github.com/markedjs/marked) or [DOMPurify](https://github.com/cure53/DOMPurify). Do tell us if our vendored copy is behind a security release.
- **GitHub Pages,** which hosts the sites.
- **The Initech sample.** It is fictional, and the addresses in it use `example.com` domains.
