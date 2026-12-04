# Third-party notices

The viewer ships three vendored libraries and uses icon shapes from a fourth project.

| Component | Used for | License | Details |
|---|---|---|---|
| `marked` 18.3.0 | Rendering Markdown | MIT | [viewer/vendor/README.md](viewer/vendor/README.md) |
| DOMPurify 3.5.0 | Sanitizing rendered Markdown | Apache-2.0 or MPL-2.0 | [viewer/vendor/README.md](viewer/vendor/README.md) |
| `@mermaid-js/tiny` 12.4.0 | Mermaid diagrams. A build copies it only into a site whose published Markdown holds a diagram | MIT, and the bundled licenses below | [viewer/vendor/README.md](viewer/vendor/README.md) |
| [Lucide](https://lucide.dev) | The outline folder icons in the tree, and the link icon on the Referenced by button | ISC | The notice below |

## marked and DOMPurify

Their full license texts sit beside the code in `viewer/vendor/`, so they travel with the viewer into every built site. Each is byte for byte from the package's npm tarball.

| Library | License text |
|---|---|
| `marked` | [LICENSE-marked](viewer/vendor/LICENSE-marked) |
| DOMPurify, Apache-2.0 | [LICENSE-dompurify-apache](viewer/vendor/LICENSE-dompurify-apache) |
| DOMPurify, MPL-2.0 | [LICENSE-dompurify-mpl](viewer/vendor/LICENSE-dompurify-mpl) |

Each library's own file also starts with its copyright notice, so the self-contained demo page carries those notices.

## Mermaid

Mermaid's license text is [LICENSE-mermaid](viewer/vendor/LICENSE-mermaid), and the upstream notice for code it bundles is [THIRD_PARTY_NOTICES-mermaid](viewer/vendor/THIRD_PARTY_NOTICES-mermaid). Both are copied byte for byte from the `@mermaid-js/tiny` tarball, where the second is named `THIRD_PARTY_NOTICES`. They travel with the library, so a site gets all three files or none. The demo publishes them beside its page, at the same `_viewer/vendor/` path as an ordinary site.

Since 12.4.0 the notice covers the `layered` layout engine, which Mermaid ported from Pele (MIT, Copyright (c) 2026 kepano). Pele's license requires its copyright and permission notices to accompany copies of the code, and the tiny build includes that code, so the notice file ships with every site that carries the library.

`mermaid-12.4.0.tiny.js` is one esbuild bundle. It holds Mermaid's own code and the libraries Mermaid depends on, including a second copy of DOMPurify that is separate from the viewer's. The file ends with a "Bundled license information" comment, so every site that carries the file carries that comment.

These libraries are named in that comment, with the versions it states:

| Library | License |
|---|---|
| Pele, Copyright (c) 2026 kepano, the source of the `layered` layout engine. The notice is named in [THIRD_PARTY_NOTICES-mermaid](viewer/vendor/THIRD_PARTY_NOTICES-mermaid) rather than in the bundle's comment | MIT |
| DOMPurify 3.4.17, (c) Cure53 and other contributors | Apache-2.0 or MPL-2.0. The texts are [LICENSE-dompurify-apache](viewer/vendor/LICENSE-dompurify-apache) and [LICENSE-dompurify-mpl](viewer/vendor/LICENSE-dompurify-mpl) |
| regenerator-runtime, Copyright (c) 2014-present, Facebook, Inc. | MIT |
| Lodash 4.18.1 custom build, Copyright OpenJS Foundation and other contributors | MIT |
| Underscore.js 1.8.3, Copyright Jeremy Ashkenas, DocumentCloud and Investigative Reporters & Editors, on which Lodash is based | MIT |

These libraries are not named in the comment, but the file holds their code, which their own error messages, class names or module paths show:

| Library | License |
|---|---|
| Chevrotain | Apache-2.0. The full text is in [LICENSE-dompurify-apache](viewer/vendor/LICENSE-dompurify-apache) |
| Langium | MIT, read from the npm registry's metadata for the package |
| `vscode-jsonrpc` 9.0.3, `vscode-languageserver-protocol` 3.18.4 and `vscode-languageserver-types` 3.18.4 | MIT, read from the npm registry's metadata for each package at these versions |
| `marked`, a separate copy from the viewer's | MIT |
| Day.js | MIT |
| `dagre-d3-es` | MIT |
| Rough.js | MIT |
| `js-yaml` | MIT |
| `internmap`, part of D3 | ISC |

Mermaid 12.4.0 also declares these runtime dependencies, which the tiny build likely bundles but whose presence the minified file cannot confirm:

| Library | License |
|---|---|
| D3 7 modules | ISC, and BSD-3-Clause for `d3-ease` |
| `d3-sankey` | BSD-3-Clause |
| `@mermaid-js/parser` | MIT |
| `@braintree/sanitize-url` | MIT |
| `@iconify/utils` | MIT |
| `@upsetjs/venn.js` | MIT |
| `es-toolkit` | MIT |
| `stylis` | MIT |
| `ts-dedent` | MIT |
| `khroma` | Not stated in its npm metadata, and not verified |

The tiny build's own README says it leaves out mindmap diagrams, architecture diagrams and KaTeX rendering. Mermaid 12.4.0 also declares `cytoscape`, its two layout packages, `katex` and `elkjs`. A search of the file found no Cytoscape or ELK code, and the file's own warning says that the ELK flowchart layout moved to an external package.

## Lucide

The same notice is in a comment at the top of `viewer/index.html`, so every build carries it. Keep the two in step.

```text
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```
