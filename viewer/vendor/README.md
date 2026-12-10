# vendor/

Third-party scripts the site viewer loads from the site itself instead of a CDN. Each file is the published build copied byte for byte from its npm tarball.

| File | Package | From the tarball | SHA-256 | License |
|------|---------|------------------|---------|---------|
| `marked-18.4.0.umd.js` | `marked@18.4.0` | `lib/marked.umd.js` | `ab94b9fb8f0be18b3f0e3e25982653014149e36edde6a16367e327f10e273bdc` | MIT |
| `purify-3.5.0.min.js` | `dompurify@3.5.0` | `dist/purify.min.js` | `f69a46022ab1f53e969c8ebbca98172c8995785a9b3be72ea4a12d25b1a1bf67` | Apache-2.0 or MPL-2.0 |
| `mermaid-12.4.0.tiny.js` | `@mermaid-js/tiny@12.4.0` | `dist/mermaid.tiny.js` | `a8dfc9308a24d5615530800936a4837391746c9c0d9271a4f6e9fc6e45f7eb6f` | MIT, with bundled libraries under other licenses |

The viewer (`../index.html`) loads `marked` and DOMPurify on the first Markdown render and passes every `marked.parse` result through `DOMPurify.sanitize` before it reaches the page. If either file fails to load, Markdown shows as plain text.

`mermaid-12.4.0.tiny.js` is one script of 3,066,718 bytes that sets the global `mermaid`. It came from the tarball `mermaid-js-tiny-12.4.0.tgz`, whose SHA-256 is `3cdf7c097d6c27ff134023e2ee41289663f35382a1b5591295d82df43bcce97b`. Because the file is large, the generator copies it, with `LICENSE-mermaid` and `THIRD_PARTY_NOTICES-mermaid`, only into a site where a published Markdown file appears to hold a Mermaid fence. The test is deliberately looser than the scan, so a file whose fence is indented four spaces, which is code, can still bring the files in. A viewer that has the library without both notice files stops the build. The run summary says which way each build went. The viewer reads the file's text on the first page that has a diagram and runs it only inside a sandboxed frame. The demo publishes the file and both notices beside its page at the same `_viewer/vendor/` path, and fetches it the same way. The file carries its own copy of DOMPurify 3.4.17 and other libraries, and `../../THIRD-PARTY-NOTICES.md` lists them.

`LICENSE-marked`, `LICENSE-dompurify-apache`, `LICENSE-dompurify-mpl` and `LICENSE-mermaid` are the packages' `LICENSE` and `LICENSE-MPL` files, copied byte for byte. `THIRD_PARTY_NOTICES-mermaid` is the `@mermaid-js/tiny` tarball's `THIRD_PARTY_NOTICES` file, copied byte for byte. It carries the Pele copyright and MIT permission notice for the `layered` layout engine, and Pele's license requires that notice to travel with the code.

## Knowing when to update

`tests/vendor-watch/package.json` lists the vendored versions. Nothing installs it. It exists so Dependabot reports new versions and security advisories for these files. A generator test checks that it matches the files here, and that every script here is on it, so a Dependabot pull request fails CI until someone follows the steps below.

## Updating a library

1. In a temporary folder, run `npm pack marked@<version>` (or `dompurify@<version>` or `@mermaid-js/tiny@<version>`) and unpack the tarball.
2. Copy the file named above into this folder with the new version in its name, and delete the old one.
3. Run `shasum -a 256 <file>` and update the file name and hash here and the `MARKED_SRC`, `PURIFY_SRC` or `MERMAID_SRC` constant in `../index.html`. For Mermaid, also record the tarball's own hash.
4. Copy the package's license files over the matching `LICENSE-*` files here. For Mermaid, also copy the tarball's `THIRD_PARTY_NOTICES` file over `THIRD_PARTY_NOTICES-mermaid`, and read it for any new library or copyright holder.
5. Update the version in `tests/vendor-watch/package.json` and `THIRD-PARTY-NOTICES.md`. For Mermaid, read the "Bundled license information" comment at the end of the file again, and update the bundled list in `THIRD-PARTY-NOTICES.md` to match.
6. Build the site locally and open a few Markdown files. `node tests/run_render_check.mjs <site>` checks one of them automatically, and CI runs it on every pull request.
