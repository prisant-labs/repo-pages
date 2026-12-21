<a id="readme-top"></a>

# [Repo Pages](https://github.com/prisant-labs/repo-pages)

<!-- pitch:start. The landing page at /repo-pages/ is built from the two paragraphs between these markers. Keep them plain text with ** for bold. -->
**A website for any git repository, where every file is readable and the history is one click away. It needs no server and no frontend build.**

repo-pages renders Markdown, runs HTML pages, turns CSV files into sortable tables and charts and highlights code. It builds its folder tree and its New, Updated, Authors and History tabs from your commits. Publishing takes one small workflow file, and the site rebuilds on every push.
<!-- pitch:end -->

[**Live demo**](https://projects.prisantlabs.com/repo-pages/demo/) &nbsp;·&nbsp; [**What it is**](#-what-this-is) &nbsp;·&nbsp; [**Publish yours**](#publish-in-four-commands) &nbsp;·&nbsp; [**Agent prompt**](#publish-with-a-coding-agent) &nbsp;·&nbsp; [**Updates**](#get-updates) &nbsp;·&nbsp; [**FAQ**](#-faq) &nbsp;·&nbsp; [**Docs**](https://projects.prisantlabs.com/repo-pages/docs/#/p/docs/README.md)

<p>
  <a href="https://github.com/prisant-labs/repo-pages/issues/new?template=bug_report.yml">Report a Bug</a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/prisant-labs/repo-pages/issues/new?template=feature_request.yml">Request a Feature</a>
</p>

<p>
  <img src="https://img.shields.io/badge/status-active-success?style=flat-square" alt="Status: Active">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="License: MIT"></a>
  <a href="https://github.com/prisant-labs/repo-pages/releases"><img src="https://img.shields.io/badge/release-v1.7.2-blue?style=flat-square" alt="Latest release v1.7.2"></a>
  <a href="https://projects.prisantlabs.com/repo-pages/demo/"><img src="https://img.shields.io/badge/demo-live-success?style=flat-square" alt="Live demo"></a>
  <a href="https://github.com/prisant-labs/repo-pages/actions/workflows/demo.yml"><img src="https://github.com/prisant-labs/repo-pages/actions/workflows/demo.yml/badge.svg" alt="Demo workflow status"></a>
  <img src="https://img.shields.io/badge/server-none-brightgreen?style=flat-square" alt="Server: none">
  <img src="https://img.shields.io/badge/frontend%20build-none-brightgreen?style=flat-square" alt="Frontend build: none">
  <img src="https://img.shields.io/badge/generator-Python%20stdlib-3776AB?style=flat-square" alt="Generator: Python standard library">
  <a href="#-what-a-reader-gets"><img src="https://img.shields.io/badge/file%20views-8-brightgreen?style=flat-square" alt="File views: 8"></a>
  <a href="https://github.com/prisant-labs/repo-pages/actions/workflows/demo.yml"><img src="https://img.shields.io/github/actions/workflow/status/prisant-labs/repo-pages/demo.yml?branch=main&label=checks&style=flat-square" alt="Checks on main"></a>
</p>

<a href="https://projects.prisantlabs.com/repo-pages/demo/"><img src="docs/screenshots/overview.png" alt="The repo-pages viewer showing a fictional company's repository: a folder tree on the left, a rendered Markdown policy in the center, and an outline on the right."></a>

---

<details>
<summary><strong>Table of Contents</strong></summary>

- [What this is](#-what-this-is)
- [Quick start](#-quick-start)
  - [Try the demo](#try-the-demo) · [Do not use it if](#do-not-use-it-if) · [Publish in four commands](#publish-in-four-commands) · [Publish with a coding agent](#publish-with-a-coding-agent) · [Configure it](#configure-it) · [Get updates](#get-updates)
- [What makes it different](#-what-makes-it-different)
- [What a reader gets](#-what-a-reader-gets)
- [FAQ](#-faq)
- [Find your way in](#-find-your-way-in)
- [Documentation](#-documentation)
- [Project status](#-project-status)
  - [At a glance](#at-a-glance) · [Repo structure](#repo-structure) · [Changelog](#changelog)
- [Contributing](#-contributing)
- [License](#-license)
- [About the maintainer](#-about-the-maintainer)

</details>

---

## 📦 What this is

repo-pages has two parts, and neither of them runs on a server. A GitHub Action brings them to your repository, so you copy nothing.

- **A viewer:** one static HTML file with vendored `marked` and DOMPurify, plus Mermaid for sites that have diagrams.
- **A generator:** a Python script, using only the standard library, that reads git history and writes the site.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#eef2ff','primaryBorderColor':'#c7d2fe','lineColor':'#6366f1','fontFamily':'system-ui, sans-serif'}}}%%
flowchart LR
    classDef source fill:#fef9c3,stroke:#ca8a04,color:#713f12,font-weight:bold
    classDef build fill:#e0e7ff,stroke:#6366f1,color:#1e1b4b,font-weight:bold
    classDef site fill:#dcfce7,stroke:#16a34a,color:#14532d,font-weight:bold

    R["Your git repository<br/>files and history"]:::source
    G["Generator<br/>runs in GitHub Actions"]:::build
    S["Static site<br/>your files, site-data.json, viewer"]:::site
    B["Reader's browser<br/>no server involved"]:::site

    R --> G --> S --> B
```

| It is | It is not |
|---|---|
| **The whole repository** - data, code and HTML pages sit beside the Markdown | A documentation theme that publishes only curated pages |
| **Built from git** - the tabs and dates come from your commits | A site whose navigation you maintain by hand |
| **Static** - GitHub Pages or any file host can serve it | A service to run, or a database to keep alive |
| **Small** - one HTML file and one Python script, with no frontend build | An npm project with a dependency tree to maintain |
| **As private as GitHub Pages allows** - public by default, or limited to the repository's readers on GitHub Enterprise Cloud. See the [FAQ](#-faq) | Access control of its own: anyone who can open the site can read every page |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## ⚡ Quick start

### Try the demo

**[Open the live demo](https://projects.prisantlabs.com/repo-pages/demo/).** It runs the real viewer and generator over the [Initech sample](examples/README.md), a parody company intranet. Every change to the viewer, generator or sample rebuilds it, so it always shows the latest version.

Things to try:

1. Press the gear in the lower left, and change Interface text in the General tab and Tree text in the Sidebar tab. The document text does not change size.
2. Turn on **Alternating row colors** and **Folder icons**, then open and close some folders. A dot marks each setting you changed, and the group's **Reset** puts it back.
3. Open `projects/y2k-remediation/notes/standups/day-03.md` and press `?` to open the jump list.
4. Open `data/tps-reports-filed.csv` and sort a column.
5. Press **Take the tour** in the demo bar for a guided walk through six stops, an optional extra-credit stop and a last card. The tour points at each control and clicks nothing for you, and Escape closes it.

To build the same page yourself, run these commands in a terminal. They clone this repository and build the page inside the clone. They need `git` and Python 3.10 or later, and nothing else.

```bash
git clone https://github.com/prisant-labs/repo-pages
cd repo-pages
python3 examples/build_demo.py --viewer viewer --generator generator/build_site.py
python3 -m http.server 8000 --directory _site
```

Then open `http://localhost:8000`. On Windows, use `python` if `python3` is not found.

A successful build prints these lines and exits with no error. The first four come from the generator, and the last two from the demo script. The counts depend on the sample. The two `Wrote` lines print the full absolute path of `_site` on your machine, which these examples shorten:

```text
Built 88 files, 41 commits, 1 renames into <temporary folder>/_site/
Mermaid library copied: 1 published Markdown file holds diagrams.
Search index: 156 headings and 456 passages from 53 Markdown files, 1 shard, 37.9 KB under _viewer/search/.
Search index: 1 repeated passages left out as boilerplate.
Replayed 41 commits. Wrote _site/index.html (88 files, 41 commits, 605 KB)
Wrote _site/_viewer/vendor/mermaid-12.4.1.tiny.js beside it (2996 KB, fetched only for a page with a diagram)
```

The result is `_site/index.html` and the Mermaid library with its license under `_site/_viewer/vendor/`. Do not commit `_site/`.

### Do not use it if

repo-pages suits a repository whose files you want anyone to read. Choose another tool in these cases:

- **The repository is private and your plan has no private Pages sites.** A GitHub Pages site is public on the internet unless your plan supports private sites, so the site of a private repository would be public. The action refuses to publish it unless you set `allow-private-repository`. If your plan does have private sites, set `require-private-site` to `true` so the action publishes only when the site is private.
- **The repository holds files that must never be public.** The generator publishes every tracked file except `.github/**`, hidden files, symlinks, submodules and your `exclude` patterns, and it cannot tell a secret from a document. Do not publish a repository with a committed secret, because the secret stays in the history even after you remove the file. Otherwise list the files in `exclude`, and use `require-private-site` if only a private audience should read the site.
- **You need access control.** The site has none of its own. Anyone who can open the site can read every page.
- **You cannot show commit author names and subjects.** The site publishes both, and it cannot hide them.
- **You want curated documentation.** repo-pages shows the whole repository, and the navigation comes from its folders and commits, not from a list you write.
- **Your runner lacks `python3` 3.10 or later, or lacks `bash`.** The action needs both.

### Publish in four commands

> [!WARNING]
> repo-pages publishes nearly every tracked file. A GitHub Pages site is public on the internet, even when its repository is private, unless your plan has private sites. Read the [FAQ](#-faq) first. The action refuses a private repository whose site is public, unless you tell it otherwise.

Run these in the repository you want to publish. The `gh` command needs the [GitHub CLI](https://cli.github.com), or you can set **Settings > Pages > Source** to **GitHub Actions** instead.

```bash
mkdir -p .github/workflows
curl -fsSL https://raw.githubusercontent.com/prisant-labs/repo-pages/v1/templates/repo-pages.yml -o .github/workflows/repo-pages.yml
gh api -X POST "repos/{owner}/{repo}/pages" -f build_type=workflow
git add .github/workflows/repo-pages.yml && git commit -m "Publish with repo-pages" && git push
```

That is the whole install. The [workflow](templates/repo-pages.yml) is one small file, and the viewer and generator come from the action. If your default branch is not `main`, change the branch name in the workflow. Each run's summary page lists the files it published, up to 1,000 paths, so you can check what went public. It also lists any links in your Markdown that point at missing files.

To choose options first, use the **[setup page](https://projects.prisantlabs.com/repo-pages/setup/)**. It writes the workflow, a `repo-pages.json` when you change a default, and a Dependabot file when you pin a commit. It predicts what the action's preflight will say, and it shows which files would publish when you paste `git ls-files -s`. The page runs in your browser and sends nothing anywhere. It remembers only its theme and its open tab, and it keeps pasted file lists and imported configs in memory. It follows the latest release, which it names at the top.

After the workflow runs, a successful publish looks like this:

- The run's log shows the generator's lines, which start with `Built N files, M commits, K renames into` and name the output folder.
- The run's summary page shows the heading "Repo Pages published N files", a table of files per top-level folder, the commit author names the site will show, and a list of the published files, capped at 1,000 paths with a count of the rest. It also reports the Mermaid library, the search index and any broken links.
- The run page links the site's URL beside the `github-pages` environment. The action returns the same URL as its `page_url` output.

### Publish with a coding agent

Paste this prompt into a coding agent that is open in the repository you want to publish. It does the same install, and it first reviews what would go public, which a workflow cannot judge.

```text
Publish this repository as a repo-pages site on GitHub Pages, using the action at
https://github.com/prisant-labs/repo-pages.

Stop and wait for my answer at each step marked STOP.
Work on a new branch, and do not push to the default branch.

1. Show me what would go public.
   - Tell me this repository's visibility, and whether its GitHub Pages site is
     public or private. A site can be public on the internet even when its
     repository is private. The action publishes a repository that is private or
     has internal visibility only when its site is private, or when
     `allow-private-repository` is "true".
   - If the site must stay private, offer to set `require-private-site` to "true",
     which stops any deploy while the site is public.
   - Run `git ls-files`. repo-pages publishes every tracked file, except `.github/**`,
     hidden files, symlinks and submodules.
   - Point out anything that looks like a secret, personal data or a private note.
   - Point out HTML, XHTML, SVG or XML files and ask whether I trust them, because their
     own addresses run on the site's origin even with `sandboxHtml`.
   - Point out a top-level `index.html` or `site-data.json`, or any file under `_viewer/`.
     These collide with the viewer, so they must be excluded or renamed.
   - Remind me that the site shows commit author names and commit subjects.
   - STOP. Ask me to approve publishing, to name anything to exclude, and whether I
     want a site title.

2. Add the workflow.
   - Download https://raw.githubusercontent.com/prisant-labs/repo-pages/v1/templates/repo-pages.yml
     to `.github/workflows/repo-pages.yml`. If this repository's default branch is not
     `main`, change the branch there.
   - If I chose `require-private-site`, add it under `with:` as the workflow's
     comment shows.
   - If I named exclusions or a title, write `.github/repo-pages.json` with the keys
     `title` and `exclude`. If I said I do not fully trust the HTML in this repository,
     add `"sandboxHtml": true`, which contains HTML only inside the viewer, and also
     exclude every HTML, XHTML, SVG or XML file I named. If I do not want a search index of Markdown text
     published, add `"search": false`.
   - If I made the files with the setup page at
     https://projects.prisantlabs.com/repo-pages/setup/, use mine instead, and still show me what they change.

3. Open a pull request.

4. Turn on GitHub Pages.
   - STOP. Ask me whether to run this, or whether I will set Settings > Pages > Source
     to "GitHub Actions" myself:
     `gh api -X POST "repos/{owner}/{repo}/pages" -f build_type=workflow`
     If Pages already exists, the same command with `-X PUT` switches its source.

5. STOP. Ask me to merge the pull request. After the merge, confirm that the
   "Repo Pages" workflow succeeded, give me the site's URL, and point me to the run's
   summary page, which lists the published files, up to 1,000 paths.
```

### Configure it

Everything is optional. To change a default, add `.github/repo-pages.json`, which is never published:

```json
{
  "title": "My Docs",
  "description": "What this site is for.",
  "exclude": ["drafts/**"],
  "includeHidden": false,
  "sandboxHtml": false,
  "search": true
}
```

The title defaults to the repository's name. `exclude` is the only list of patterns, and the generator has no include key. Each pattern is matched against the whole path from the repository root, written with forward slashes. `*` and `?` stay inside one folder name, `**` spans any number of folders, and `**/` also matches no folder at all. So `drafts/**` hides a folder, `*.pem` hides only top-level files with that ending, and `**/*.pem` hides them everywhere. A pattern has no negation and no character classes. Three forms that work in `.gitignore` match no folder here, because a pattern must match a whole file path. `drafts` matches only a top-level file named `drafts`. `drafts/` ends in a slash and `/drafts/**` starts with one, and no file path does either, so they match nothing. Write `drafts/**` for the folder at the top, or `**/drafts/**` for a folder of that name anywhere. The [setup page](https://projects.prisantlabs.com/repo-pages/setup/) warns about each of these forms as you type a pattern. The generator already excludes `.github/**`, `**/.DS_Store` and `**/.gitkeep`.

`includeHidden`, `sandboxHtml` and `search` take `true` or `false` without quotes: a quoted `"false"` stops the build with an error rather than being read as on. Set `search` to `false` to publish no search index, so that Find matches file names, paths, descriptions and tags only. The action also takes these inputs:

| Input | Default | What it does |
|---|---|---|
| `deploy` | `true` | Set to `false` to build without publishing, for example on pull requests |
| `allow-private-repository` | `false` | Set to `true` to publish a private repository whose site is public. A private site needs no setting |
| `require-private-site` | `false` | Set to `true` to publish only when the site is private. `allow-private-repository` does not override it. Any value other than `true` or `false` stops the run |
| `token` | `github.token` | The token for the repository checks, checkout and deployment |

The [setup page](https://projects.prisantlabs.com/repo-pages/setup/) writes both files from a form and checks each value with the generator's own rules.

To preview a site on your own machine, build it from a clone of this repository, and do not commit `_site/`. The clone follows `main`, which can be ahead of the latest release. Add `--branch v1` to the clone to preview what your published site runs:

```bash
git clone --depth 1 https://github.com/prisant-labs/repo-pages /tmp/repo-pages
python3 /tmp/repo-pages/generator/build_site.py --viewer /tmp/repo-pages/viewer --out _site
python3 -m http.server 8000 --directory _site
```

### Get updates

A site picks up a new version when it rebuilds. Choose how much control you want:

- **Follow `@v1` (the default).** Each rebuild uses the latest `v1` release, so fixes arrive by themselves. A quiet repository rebuilds rarely, so the workflow has a weekly `schedule` line you can uncomment.
- **Pin a commit.** Reference a full commit SHA, and add a version comment on the same line. Nothing changes until you accept it. To move the pin by hand, use the commit that the release's tag points to, which the release page shows. [Dependabot](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/keeping-your-actions-up-to-date-with-dependabot) can open a pull request for each release:

  ```yaml
  # .github/dependabot.yml
  version: 2
  updates:
    - package-ecosystem: github-actions
      directory: /
      schedule:
        interval: weekly
  ```

- **Run your own fork.** Point `uses:` at your fork, and merge from this repository when you choose.

The viewer and generator always ship together, so they cannot get out of step. The action's inputs and the keys in `repo-pages.json` are the public contract. Anything that breaks them gets a new major version, `v2`, which you opt into.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 🔎 What makes it different

- **It shows the repository, not a curated subset.** A CSV opens as a table beside the Markdown that explains it, and an HTML page runs beside its notes.
- **History is part of the interface.** The New, Updated, Authors and History tabs come straight from commits, so they need no front matter or upkeep.
- **There is nothing to host or copy.** The output is static files, and the viewer and its libraries load from the site itself. Your repository holds one workflow file.
- **Fixes reach you.** A site that follows `@v1` picks up each release on its next rebuild, and a pinned site can take them as pull requests.
- **It checks before it publishes.** The action refuses a private repository whose site is public, and it names the exact setting when something is missing.
- **The demo cannot drift.** Each build uses the viewer and generator from the same commit. It publishes only if the generator tests, the render check, the browser, keyboard and tour checks and the setup page check pass.
- **Untrusted content is treated as data.** Rendered Markdown and diagrams pass through DOMPurify, and `sandboxHtml` contains HTML pages inside the viewer, but exclude HTML, XHTML, SVG and XML files you do not trust, because their own addresses run unsandboxed. [SECURITY.md](SECURITY.md) has the details.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 🧩 What a reader gets

- A folder tree, plus New, Updated, Authors and History tabs built from commits.
- A view for each file type, as the table below shows.
- Breadcrumb menus, a file jump list, folder pages and a command palette (`/` or Cmd+K).
- A map of the repository, with each file sized by its bytes and colored by type or by how long ago it changed.
- Mermaid diagrams in Markdown, drawn in the page's theme, with the source a click away.
- Paired notes, which show `page.md` beside `page.html`.
- A "Referenced by" button on any file that other documents link to, even a PDF or a CSV, with the sentence that links to it.
- Settings for the theme, interface text, tree text, row stripes, folder icons, sorting and more, in a panel that docks beside the file panel. A dot marks each changed setting, each group has its own Reset, and Quick look sets the tree's look in one click.

| File type | What the reader sees |
|---|---|
| Markdown | Rendered text, with front matter tags and an "On this page" outline |
| HTML | The page itself, running |
| CSV | A table that sorts and filters, or a line or bar chart |
| JSON and YAML | A dedicated view of the data |
| Code | Highlighted source |
| Images and PDF | The file itself, inline |
| Anything else | A download card |

[docs/features.md](docs/features.md) has the full list, including what is not built.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## ❓ FAQ

### Does every tracked file get published?

Yes, apart from `.github/**`, hidden files, symlinks, submodules and your `exclude` patterns. Check what you are publishing before you deploy.

### Does a site name people?

Yes. It shows commit author names and commit subjects, and the Authors tab lists everyone. It does not publish author email addresses.

### What is `_viewer/refs.json`?

It lists which published Markdown files link to which published files, with about 160 characters of text around each link. The Referenced by button reads it. It repeats only text that is already on the site, and a link to an unpublished file is left out, so it never names one.

### What is `_viewer/search/`?

It holds the search index: the headings, paragraphs, list items and table rows of your published Markdown files, with each one's line, in a few JSON files. Code blocks and diagrams are left out, and so is a passage that repeats in more than five files, such as a footer. It repeats only text that is already on the site, and a file that is excluded, hidden or not published is never in it. On prose-heavy documentation it is about as large as the Markdown itself before compression and about a third of it compressed, and it is capped at 256 KB per file and 20 MB per site. Find and the search page load it the first time a reader uses them, and match its text beside file names. Set `search` to `false` in `.github/repo-pages.json` and the build writes no index, with Find matching file names, paths, descriptions and tags only.

### Are Mermaid diagrams drawn?

Yes. A `mermaid` code block becomes a diagram in the page's theme, with its source behind a Source toggle. The library is 3.07 MB, so the build copies it only into a site whose Markdown has a diagram, and a reader's browser loads it only on a page that has one. Mindmap, architecture and zenuml diagrams show their source. Mermaid runs in a sandboxed frame whose policy blocks every load, and the drawing is shown as an image, so a diagram that names an image or style at another address does not fetch it, and an image shape shows its source. That was tested against the known cases in Edge only. A wide diagram keeps its size and scrolls sideways. An image in Markdown is different: one with a full URL loads from that host.

### Do HTML files run?

Yes, on the site's own origin by default. Set `sandboxHtml` to `true` to contain HTML inside the viewer. It does not cover New tab, Raw or a file's own address, so exclude HTML, XHTML, SVG and XML files you do not trust. [SECURITY.md](SECURITY.md) explains why.

### Is the site private?

Only if your GitHub plan has private sites. A GitHub Pages site is public on the internet, even when its repository is private, except on GitHub Enterprise Cloud. There, an organization can make a repository's site private when the repository is private or has internal visibility. Only people with read access to the repository can then open it. A private site gets a different URL, unless it uses a custom domain. repo-pages publishes a private site with no extra setting.

To keep the site private, add `require-private-site: 'true'` under `with:` in the workflow, where the template has it commented out. Each run then stops before deploying if the site is public. It cannot hide a site that someone has already made public, and runs with `deploy: false` skip the check. Check GitHub's current rules before you publish anything sensitive.

### Why does the Updated tab show one author for everything?

The site was built from a shallow clone. Build with full history.

### How current is the live demo?

A workflow rebuilds it on every push to `main` that touches the viewer, generator, sample, checks, setup page or template. It publishes only if the tests, browser checks, keyboard checks and tour checks pass.

### Is there a form that writes the files?

Yes. The [setup page](https://projects.prisantlabs.com/repo-pages/setup/) covers every action input, every config key and the common workflow choices. Its rules are copied from the action, the generator and the template, and a check compares them with the code on every pull request, so they cannot drift. It runs in your browser, sends nothing anywhere, and remembers only its theme and tab.

### Are reader settings shared between readers?

No. They live in each reader's browser storage. If storage is blocked, the defaults apply.

### How do I get fixes, including security fixes?

A workflow that uses `@v1` picks them up on its next rebuild. A workflow pinned to a commit needs that pin updated. [Get updates](#get-updates) compares the options.

### Can I publish from a private repository?

Yes. The action checks whether the site is public, not whether the repository is private. A private repository with a private site publishes with no setting. A private repository with a public site is refused, because anyone on the internet could read it. To publish it publicly anyway, set `allow-private-repository` to `true`. A repository with internal visibility counts as private, because GitHub reports it as private.

### What can make the workflow fail?

The action's error names the fix in each of these cases:

- GitHub Pages is off or set to a branch.
- The job lacks `id-token: write`.
- A private repository's site is public, or GitHub does not say whether it is.
- `require-private-site` is on and the site is not private.

A missing `pages: write` fails at deployment, and GitHub's message names it. The names `index.html` and `site-data.json` at the top level, and everything under `_viewer/`, belong to the viewer. A tracked file with one of those paths stops the build, so exclude or rename it.

### Why did a bot's commit not update the site?

A commit pushed by a workflow with `GITHUB_TOKEN` does not start other workflows. So a bot that commits to `main`, such as a changelog generator, does not rebuild the site. Add a `workflow_run` trigger for the bot's workflow to `.github/workflows/repo-pages.yml`. Use the `name:` from the top of the bot's workflow file:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:
  workflow_run:
    workflows: [Changelog]
    types: [completed]
    branches: [main]

jobs:
  publish:
    if: github.event_name != 'workflow_run' || github.event.workflow_run.conclusion == 'success'
```

The `if:` skips the rebuild when the bot's run fails. A `workflow_run` run builds the latest commit on the default branch, so it includes the bot's commit.

### Which runners does it support?

It is tested on `ubuntu-latest`. It needs `python3` 3.10 or later and `bash` on the runner. On an older Python, the action stops with a message that names the version it found.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 🧭 Find your way in

| If you want to... | Start here |
|---|---|
| See it working | The [live demo](https://projects.prisantlabs.com/repo-pages/demo/) |
| Read the docs as a website | The [docs site](https://projects.prisantlabs.com/repo-pages/docs/#/p/docs/README.md), this repository built by Repo Pages |
| Publish your repository | [Four commands](#publish-in-four-commands) or [a coding agent](#publish-with-a-coding-agent) |
| Choose options in a form | The [setup page](https://projects.prisantlabs.com/repo-pages/setup/) |
| Control how updates arrive | [Get updates](#get-updates) |
| Decide whether a site is safe to publish | The [FAQ](#-faq) and [SECURITY.md](SECURITY.md) |
| Know every setting a reader can change | [docs/settings-spec.md](docs/settings-spec.md) |
| Understand how the parts fit together | [docs/architecture.md](docs/architecture.md) |
| Report a problem or propose a change | [CONTRIBUTING.md](CONTRIBUTING.md) |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 📖 Documentation

The [docs site](https://projects.prisantlabs.com/repo-pages/docs/#/p/docs/README.md) publishes these documents, built by Repo Pages from this repository. It leaves out `docs/ideas.md` and the internal records.

| Document | Read it to learn |
|---|---|
| [docs/README.md](docs/README.md) | An index of these documents, grouped by what you want to do |
| [docs/features.md](docs/features.md) | What the viewer does today, and what is not built |
| [docs/settings-spec.md](docs/settings-spec.md) | Every reader setting, its values, default and storage key |
| [docs/design.md](docs/design.md) | Layout values, colors, tree geometry and screenshots |
| [docs/architecture.md](docs/architecture.md) | How the viewer, generator, demo and checks fit together |
| [docs/ideas.md](docs/ideas.md) | Features worth considering |
| [examples/README.md](examples/README.md) | The Initech sample and how to change it |
| [CHANGELOG.md](CHANGELOG.md) | What changed |
| [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) | Licenses for the vendored libraries and icon shapes |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to report a bug, run the checks and open a pull request |
| [SECURITY.md](SECURITY.md) | How to report a vulnerability, and what the project treats as in scope |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 📊 Project status

**Active.** The action, viewer and generator are at v1, and they run the live demo. Full history is in [`CHANGELOG.md`](CHANGELOG.md).

### At a glance

|  |  |
|---|---|
| **Latest release** | [v1.7.2](https://github.com/prisant-labs/repo-pages/releases/tag/v1.7.2) |
| **Install** | One workflow file, using `prisant-labs/repo-pages@v1` |
| **Website** | [projects.prisantlabs.com/repo-pages](https://projects.prisantlabs.com/repo-pages/), a landing page built from this README's opening |
| **Live demo** | [projects.prisantlabs.com/repo-pages/demo](https://projects.prisantlabs.com/repo-pages/demo/), rebuilt from `main` |
| **Setup page** | [projects.prisantlabs.com/repo-pages/setup](https://projects.prisantlabs.com/repo-pages/setup/), one HTML file published with the demo |
| **Docs site** | [projects.prisantlabs.com/repo-pages/docs](https://projects.prisantlabs.com/repo-pages/docs/#/p/docs/README.md), this repository built by Repo Pages, rebuilt from `main` |
| **Viewer** | One HTML file, plus `marked`, DOMPurify and Mermaid's tiny build at pinned versions |
| **Generator** | One Python script, using only the standard library |
| **Sample** | 88 parody files and a script of 41 commits |
| **Checks** | Generator tests, a render check, the browser and keyboard checks, a setup page check, a docs table check and a landing page check, required on every pull request |
| **License** | [MIT](LICENSE) |

### Repo structure

```
repo-pages/
├── action.yml             # the GitHub Action
├── viewer/                # the whole interface, in one HTML file
│   └── vendor/            #   pinned copies of marked, DOMPurify and Mermaid
├── generator/             # build_site.py, preflight.py and their tests
├── templates/             # the workflow to copy into your repository
├── setup/                 # the setup page, published beside the demo
├── examples/              # the Initech sample and the demo build
├── landing/               # the landing page and the docs site build
├── tests/                 # browser checks, the setup, docs and landing checks, their runners, and the vendor watch list
├── docs/                  # features, settings, design, architecture and ideas
├── .github/               # the demo workflow, this repository's site config, Dependabot, and issue forms
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
├── THIRD-PARTY-NOTICES.md
└── LICENSE
```

### Changelog

Full detail is in [`CHANGELOG.md`](CHANGELOG.md), and each version is on the [releases page](https://github.com/prisant-labs/repo-pages/releases).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 🤝 Contributing

Bug reports, ideas and code are all welcome. The project has three firm limits. The viewer stays one file with no build step, the generator uses only the Python standard library, and the sample stays fictional.

Run the checks before you open a pull request, so CI confirms your result rather than discovering a problem. [`CONTRIBUTING.md`](CONTRIBUTING.md) has the commands and the full process. Report security problems privately, as [`SECURITY.md`](SECURITY.md) describes.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 📄 License

repo-pages is under the [MIT license](LICENSE). The vendored libraries and icon shapes keep their own licenses, as [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) lists.

The Initech sample is a parody of the 1999 film *Office Space*, and it is not affiliated with the film or its owners. The license covers the sample's original text, and it grants no rights to the film's names or characters.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## 👋 About the maintainer

<a href="https://github.com/jprisant"><img src="https://img.shields.io/badge/Maintained_by-Jonathan_Prisant-blue?style=for-the-badge&logo=github" alt="Maintained by Jonathan Prisant"></a>

Built and maintained by **Jonathan Prisant** ([@jprisant](https://github.com/jprisant)) under the [`prisant-labs`](https://github.com/prisant-labs) organization, for anyone who wants a repository to be readable on the web.

*If repo-pages made a repository easier to read, consider starring the repo and sharing it.*

<p align="center">
  <strong>Built by <a href="https://github.com/prisant-labs">prisant-labs</a></strong><br>
  <sub>Every file in your repository, readable on the web, with no server to run</sub>
</p>

<div align="right"><a href="#readme-top">Back to top ↑</a></div>
