---
description: Start here. An index of the repo-pages documentation, grouped by what you are trying to do.
tags: [docs, index, start]
---

# Repo Pages documentation

Repo Pages turns a git repository into a website where every file is readable and the history is one click away. It needs no server and no frontend build. This page groups the documentation by what you want to do, so you can skip what is not for you. You can read it on GitHub, or on the [docs site](https://projects.prisantlabs.com/repo-pages/docs/#/p/docs/README.md), which is this repository built by Repo Pages.

## Set up a site

Read these if you want to see Repo Pages work, or publish your first site.

| Open this | To do this |
|---|---|
| [Try the demo](../README.md#try-the-demo) | See the real viewer and generator on the fictional Initech repository |
| [Publish in four commands](../README.md#publish-in-four-commands) | Add one workflow file and turn on GitHub Pages |
| [Publish with a coding agent](../README.md#publish-with-a-coding-agent) | Paste a prompt that makes the changes and stops where you must decide |
| [Do not use it if](../README.md#do-not-use-it-if) | Check that Repo Pages is the wrong tool before you spend time on it |

## Configure it and solve problems

Read these if you want to change a default, or if something went wrong.

| Your situation | Open this |
|---|---|
| I want to change a default | [Configure it](../README.md#configure-it) |
| I want fixes to arrive by themselves, or not at all | [Get updates](../README.md#get-updates) |
| My repository is private | [Can I publish from a private repository?](../README.md#can-i-publish-from-a-private-repository) |
| I want to keep the site private | [Is the site private?](../README.md#is-the-site-private) |
| The workflow failed | [What can make the workflow fail?](../README.md#what-can-make-the-workflow-fail) |
| A bot's commit did not update the site | [Why did a bot's commit not update the site?](../README.md#why-did-a-bots-commit-not-update-the-site) |
| The Updated tab shows one author for everything | [Why does the Updated tab show one author for everything?](../README.md#why-does-the-updated-tab-show-one-author-for-everything) |
| I want a form that writes the files | [Is there a form that writes the files?](../README.md#is-there-a-form-that-writes-the-files) |

## Look something up

Read these if you need the exact keys, values or behavior.

| Open this | What it lists |
|---|---|
| [Configure it](../README.md#configure-it) | The keys of `.github/repo-pages.json` and the action's inputs |
| [Settings spec](settings-spec.md) | Every reader setting, its values, default and storage key |
| [Features](features.md) | What the viewer and generator do today, and what is not built |
| [Design](design.md) | Layout values, colors, tree geometry and screenshots |

## What gets published, and security

Read these before you publish anything you do not want the public to read.

| Open this | Read it to learn |
|---|---|
| [Security policy](../SECURITY.md) | How to report a vulnerability, and what the project treats as in scope |
| [Does every tracked file get published?](../README.md#does-every-tracked-file-get-published) | What goes public, and how `exclude` changes it |
| [Does a site name people?](../README.md#does-a-site-name-people) | Which commit author details the site shows |
| [Do HTML files run?](../README.md#do-html-files-run) | What `sandboxHtml` contains and what it does not |
| [Is the site private?](../README.md#is-the-site-private) | When a GitHub Pages site is public, and how to refuse a public one |
| [What the preflight refuses](preflight-refusals.md) | Every situation in which the action stops before publishing, with its exact message |

## How it works

Read these if you want to understand the parts, or change them.

| Open this | Read it to learn |
|---|---|
| [Architecture](architecture.md) | How the viewer, generator, demo and checks fit together, and the data contract |
| [What is `_viewer/search/`?](../README.md#what-is-_viewersearch) | What the search index holds and how large it can grow |
| [What is `_viewer/refs.json`?](../README.md#what-is-_viewerrefsjson) | What the Referenced by button reads |
| [Are Mermaid diagrams drawn?](../README.md#are-mermaid-diagrams-drawn) | How a diagram is drawn without trusting its source |

## Project

Read these if you want to follow the project or contribute to it.

| Open this | Read it to learn |
|---|---|
| [Changelog](../CHANGELOG.md) | What changed in each release |
| [Contributing](../CONTRIBUTING.md) | How to report a bug, run the checks and open a pull request |
| [Sample repository](../examples/README.md) | The Initech sample and how to change it |
| [Third-party notices](../THIRD-PARTY-NOTICES.md) | Licenses for the vendored libraries and icon shapes |
| [README](../README.md) | The project overview, status and license |
