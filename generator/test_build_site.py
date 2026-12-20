from __future__ import annotations

import ast
import contextlib
import importlib.util
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock


SCRIPT = Path(__file__).resolve().parent / "build_site.py"

spec = importlib.util.spec_from_file_location("build_site", SCRIPT)
module = importlib.util.module_from_spec(spec)
assert spec and spec.loader
sys.modules[spec.name] = module
spec.loader.exec_module(module)

preflight_spec = importlib.util.spec_from_file_location("preflight", SCRIPT.parent / "preflight.py")
preflight = importlib.util.module_from_spec(preflight_spec)
assert preflight_spec and preflight_spec.loader
preflight_spec.loader.exec_module(preflight)


class GlobTests(unittest.TestCase):
    def match(self, pattern, path):
        return bool(module.glob_to_regex(pattern).match(path))

    def test_double_star_spans_folders(self):
        self.assertTrue(self.match("**/.DS_Store", ".DS_Store"))
        self.assertTrue(self.match("**/.DS_Store", "a/b/.DS_Store"))
        self.assertTrue(self.match("docs/**", "docs/a/b.md"))

    def test_single_star_stays_in_one_folder(self):
        self.assertTrue(self.match("docs/*.md", "docs/a.md"))
        self.assertFalse(self.match("docs/*.md", "docs/sub/a.md"))

    def test_hidden_segments_are_skipped_by_default(self):
        self.assertFalse(module.is_published(".claude/settings.json", [], False))
        self.assertFalse(module.is_published("a/.hidden/b.md", [], False))
        self.assertTrue(module.is_published("_unsorted/b.md", [], False))
        self.assertTrue(module.is_published(".claude/settings.json", [], True))


class FrontMatterTests(unittest.TestCase):
    def test_inline_tags_and_quoted_description(self):
        text = '---\ndescription: "A: quoted value"\ntags: [one, "two"]\n---\n# Title\n'
        self.assertEqual(module.front_matter(text), {"description": "A: quoted value", "tags": ["one", "two"]})

    def test_list_tags(self):
        text = "---\ntags:\n  - alpha\n  - beta\ntitle: x\n---\nbody"
        self.assertEqual(module.front_matter(text), {"tags": ["alpha", "beta"]})

    def test_no_front_matter(self):
        self.assertEqual(module.front_matter("# Just a heading\n"), {})


def run(repo, *args, env=None):
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True, env=env)


def commit(repo, message, author, date):
    env = dict(
        os.environ,
        GIT_AUTHOR_NAME=author,
        GIT_AUTHOR_EMAIL="a@example.com",
        GIT_COMMITTER_NAME=author,
        GIT_COMMITTER_EMAIL="a@example.com",
        GIT_AUTHOR_DATE=date,
        GIT_COMMITTER_DATE=date,
    )
    run(repo, "add", "-A", env=env)
    run(repo, "commit", "-q", "-m", message, env=env)


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self.tmp.name) / "repo"
        self.repo.mkdir()
        run(self.repo, "init", "-q", "-b", "main")
        (self.repo / ".github/site/vendor").mkdir(parents=True)
        (self.repo / ".github/site/index.html").write_text("<!doctype html><title>viewer</title>")
        (self.repo / ".github/site/vendor/lib.js").write_text("//")
        (self.repo / ".github/site/config.json").write_text(json.dumps({"title": "Test KB", "exclude": ["skip/**"]}))

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, path, text):
        p = self.repo / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)

    def build(self):
        out = Path(self.tmp.name) / "site"
        data = module.build(self.repo, out)
        return data, out

    def file(self, data, path):
        row = next(f for f in data["files"] if f["path"] == path)
        last, added = data["commits"][row["last"]], data["commits"][row["added"]]
        return row, last, added

    def test_authors_dates_and_renames(self):
        self.write("docs/a.md", "---\ndescription: First doc\n---\n# A\n")
        self.write("skip/hidden.md", "x")
        self.write("my notes/b c.txt", "spaces")
        commit(self.repo, "Add a", "Ann", "2026-01-01T10:00:00Z")

        self.write("docs/a.md", "---\ndescription: First doc\n---\n# A changed\n")
        commit(self.repo, "Edit a", "Bob", "2026-02-01T10:00:00Z")

        (self.repo / "guides").mkdir()
        run(self.repo, "mv", "docs/a.md", "guides/a.md")
        commit(self.repo, "Move a", "Cy", "2026-03-01T10:00:00Z")

        data, out = self.build()
        paths = [f["path"] for f in data["files"]]
        self.assertEqual(paths, ["guides/a.md", "my notes/b c.txt"])  # .github and skip/ are excluded

        row, last, added = self.file(data, "guides/a.md")
        self.assertEqual(row["description"], "First doc")
        self.assertEqual((last[2], last[4]), ("Cy", "Move a"))
        self.assertEqual((added[2], added[4]), ("Ann", "Add a"))  # followed back through the rename
        self.assertEqual(data["renames"], {"docs/a.md": "guides/a.md"})

        _, last, added = self.file(data, "my notes/b c.txt")
        self.assertEqual(last[4], "Add a")
        self.assertEqual(added[4], "Add a")

        self.assertEqual(data["config"]["title"], "Test KB")
        self.assertTrue((out / "guides/a.md").exists())
        self.assertTrue((out / "my notes/b c.txt").exists())
        self.assertTrue((out / "index.html").exists())
        self.assertTrue((out / "_viewer/vendor/lib.js").exists())
        self.assertFalse((out / "skip").exists())
        self.assertEqual(json.loads((out / "site-data.json").read_text())["version"], 1)

    def test_readded_path_counts_from_the_new_add(self):
        self.write("x.md", "one")
        commit(self.repo, "Add x", "Ann", "2026-01-01T10:00:00Z")
        (self.repo / "x.md").unlink()
        commit(self.repo, "Delete x", "Ann", "2026-01-02T10:00:00Z")
        self.write("x.md", "two")
        commit(self.repo, "Add x again", "Bob", "2026-01-03T10:00:00Z")

        data, _ = self.build()
        _, last, added = self.file(data, "x.md")
        self.assertEqual(added[4], "Add x again")
        self.assertEqual(last[4], "Add x again")

    def test_symlinks_are_not_published(self):
        outside = Path(self.tmp.name) / "outside.txt"
        outside.write_text("outside the repository")
        self.write("readme.md", "# Kept")
        run(self.repo, "config", "core.symlinks", "true")
        try:
            os.symlink(outside, self.repo / "link.txt")
        except OSError:
            self.skipTest("this machine cannot create symlinks")
        commit(self.repo, "Add a link", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        self.assertEqual([f["path"] for f in data["files"]], ["readme.md"])
        self.assertFalse((out / "link.txt").exists())

    def test_reserved_paths_fail_the_build(self):
        self.write("index.html", "<p>clash</p>")
        commit(self.repo, "Add root index", "Ann", "2026-01-01T10:00:00Z")
        with self.assertRaises(SystemExit):
            self.build()


class ViewerAndConfigTests(unittest.TestCase):
    """The action keeps its viewer outside the repository, and adopters keep only a config."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self.tmp.name) / "repo"
        self.repo.mkdir()
        run(self.repo, "init", "-q", "-b", "main")
        self.viewer = Path(self.tmp.name) / "elsewhere"
        (self.viewer / "vendor").mkdir(parents=True)
        (self.viewer / "index.html").write_text("<!doctype html><title>outside</title>")
        (self.viewer / "vendor/lib.js").write_text("//")
        self.write("a.md", "# A\n")
        commit(self.repo, "Add a", "Ann", "2026-01-01T10:00:00Z")

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, path, text):
        p = self.repo / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)

    def build_outside(self):
        out = Path(self.tmp.name) / "site"
        return module.build(self.repo, out, self.viewer), out

    def test_viewer_outside_the_repository(self):
        data, out = self.build_outside()
        self.assertIn("outside", (out / "index.html").read_text())
        self.assertTrue((out / "_viewer/vendor/lib.js").exists())
        self.assertEqual([f["path"] for f in data["files"]], ["a.md"])

    def test_config_is_optional(self):
        data, _ = self.build_outside()
        self.assertEqual(data["config"]["title"], "repo")

    def test_config_at_the_public_location_is_read_and_not_published(self):
        self.write(".github/repo-pages.json", json.dumps({"title": "Mine", "exclude": ["a.md"]}))
        self.write("b.md", "# B\n")
        commit(self.repo, "Add config", "Ann", "2026-01-02T10:00:00Z")
        data, out = self.build_outside()
        self.assertEqual(data["config"]["title"], "Mine")
        self.assertEqual([f["path"] for f in data["files"]], ["b.md"])
        self.assertFalse((out / ".github").exists())

    def test_invalid_config_names_the_file(self):
        self.write(".github/repo-pages.json", "{not json")
        with self.assertRaises(SystemExit) as caught:
            self.build_outside()
        self.assertIn(".github/repo-pages.json", str(caught.exception))

    def config_with_hidden_file(self, cfg):
        self.write(".hidden-note.txt", "tracked dotfile\n")
        if cfg is not None:
            self.write(".github/repo-pages.json", json.dumps(cfg))
        commit(self.repo, "Add a dotfile", "Ann", "2026-01-02T10:00:00Z")

    def test_hidden_files_stay_out_by_default_and_with_false(self):
        for cfg in (None, {"includeHidden": False}):
            with self.subTest(cfg=cfg):
                self.config_with_hidden_file(cfg)
                data, out = self.build_outside()
                self.assertNotIn(".hidden-note.txt", [f["path"] for f in data["files"]])
                self.assertFalse((out / ".hidden-note.txt").exists())

    def test_hidden_files_are_published_with_true(self):
        self.config_with_hidden_file({"includeHidden": True})
        data, out = self.build_outside()
        self.assertIn(".hidden-note.txt", [f["path"] for f in data["files"]])
        self.assertTrue((out / ".hidden-note.txt").exists())

    def test_a_string_false_is_refused_before_the_output_is_touched(self):
        self.config_with_hidden_file({"includeHidden": "false"})
        out = Path(self.tmp.name) / "site"
        out.mkdir()
        (out / "previous.txt").write_text("earlier build")
        with self.assertRaises(SystemExit) as caught:
            module.build(self.repo, out, self.viewer)
        message = str(caught.exception)
        self.assertIn(".github/repo-pages.json", message)
        self.assertIn('"includeHidden" must be true or false', message)
        self.assertTrue((out / "previous.txt").exists())
        self.assertFalse((out / ".hidden-note.txt").exists())

    def test_wrong_types_name_the_key(self):
        cases = {
            "sandboxHtml": {"sandboxHtml": "no"},
            "search": {"search": "false"},
            "exclude": {"exclude": "drafts/**"},
            "title": {"title": 7},
        }
        for key, cfg in cases.items():
            with self.subTest(key=key):
                self.write(".github/repo-pages.json", json.dumps(cfg))
                with self.assertRaises(SystemExit) as caught:
                    self.build_outside()
                self.assertIn(f'"{key}" must be', str(caught.exception))

    def test_config_must_be_an_object(self):
        self.write(".github/repo-pages.json", "[]")
        with self.assertRaises(SystemExit) as caught:
            self.build_outside()
        self.assertIn("must hold a JSON object", str(caught.exception))

    def test_missing_viewer_is_a_clear_error(self):
        with self.assertRaises(SystemExit) as caught:
            module.build(self.repo, Path(self.tmp.name) / "site")
        self.assertIn("No viewer found", str(caught.exception))

    def test_summary_lists_files_and_authors_and_escapes_them(self):
        data = {
            "files": [{"path": "a.md"}, {"path": "docs/x<b>.md"}],
            "commits": [["sha", "short", "A <script>", "date", "subject"]],
        }
        text = module.summary(data)
        self.assertIn("published 2 files", text)
        self.assertIn("| docs/ | 1 |", text)
        self.assertIn("docs/x&lt;b&gt;.md", text)
        self.assertNotIn("<b>", text)
        self.assertNotIn("<script>", text)
        self.assertIn("... and 1 more", module.summary(data, limit=1))


class PreflightTests(unittest.TestCase):
    REPO = "owner/name"
    GOOD_ENV = {"ACTIONS_ID_TOKEN_REQUEST_URL": "https://token"}

    def run_check(self, private=False, pages=(200, {"build_type": "workflow"}), repo_status=200, env=None, allow=False):
        def fetch(path):
            return pages if path.endswith("/pages") else (repo_status, {"private": private})

        return preflight.check(fetch, self.REPO, "https://github.com", self.GOOD_ENV if env is None else env, allow)

    def test_a_ready_public_repository_passes(self):
        self.assertEqual(self.run_check(), [])

    def test_a_private_repository_is_refused(self):
        errors = self.run_check(private=True)
        self.assertEqual(len(errors), 1)
        self.assertIn("private", errors[0])
        self.assertIn("allow-private-repository", errors[0])

    def test_a_private_repository_can_be_allowed(self):
        self.assertEqual(self.run_check(private=True, allow=True), [])

    def test_unknown_visibility_is_refused(self):
        self.assertIn("visibility is unknown", self.run_check(repo_status=500)[0])

    def test_pages_turned_off_says_how_to_turn_it_on(self):
        error = self.run_check(pages=(404, {}))[0]
        self.assertIn("https://github.com/owner/name/settings/pages", error)
        self.assertIn('gh api -X POST "repos/owner/name/pages" -f build_type=workflow', error)

    def test_pages_from_a_branch_is_refused(self):
        self.assertIn("publishing from a branch", self.run_check(pages=(200, {"build_type": "legacy"}))[0])

    def test_missing_permissions_are_named(self):
        self.assertIn("id-token: write", self.run_check(env={})[0])
        self.assertIn("pages: write", self.run_check(pages=(403, {}))[0])


MISSING = object()


class PrivateSiteTests(unittest.TestCase):
    """What decides publishing is whether the site is public, not whether the repository is private."""

    REPO = "owner/name"
    SETTINGS = "https://github.com/owner/name/settings/pages"
    ENV = {"ACTIONS_ID_TOKEN_REQUEST_URL": "https://token"}
    VISIBILITIES = ("public", "private", "internal")

    def fake_fetch(self, visibility, public=MISSING, pages_status=200, calls=None):
        pages = {"build_type": "workflow"}
        if public is not MISSING:
            pages["public"] = public
        repo = {"private": visibility != "public", "visibility": visibility}

        def fetch(path):
            if calls is not None:
                calls.append(path)
            if path.endswith("/pages"):
                return pages_status, pages if pages_status == 200 else {}
            return 200, repo

        return fetch

    def run_check(self, visibility="private", public=MISSING, allow=False, require=False, pages_status=200):
        fetch = self.fake_fetch(visibility, public, pages_status)
        return preflight.check(fetch, self.REPO, "https://github.com", self.ENV, allow, require_private=require)

    def test_a_public_repository_publishes_whatever_the_site_reports(self):
        for public in (True, False, MISSING, "false", None):
            with self.subTest(public=public):
                self.assertEqual(self.run_check("public", public), [])

    def test_a_private_site_publishes_without_a_flag(self):
        for visibility in ("private", "internal"):
            with self.subTest(visibility=visibility):
                self.assertEqual(self.run_check(visibility, public=False), [])

    def test_a_public_site_of_a_private_repository_is_refused(self):
        for visibility in ("private", "internal"):
            with self.subTest(visibility=visibility):
                errors = self.run_check(visibility, public=True)
                self.assertEqual(len(errors), 1)
                self.assertIn("Its GitHub Pages site is public", errors[0])
                self.assertIn(self.SETTINGS, errors[0])
                self.assertIn('set allow-private-repository to "true"', errors[0])

    def test_a_missing_or_odd_public_value_counts_as_public(self):
        for public in (MISSING, None, "false", 0, "no"):
            with self.subTest(public=public):
                errors = self.run_check("private", public)
                self.assertEqual(len(errors), 1)
                self.assertIn("did not report whether", errors[0])
                self.assertIn("treats it as public", errors[0])
                self.assertIn('set allow-private-repository to "true"', errors[0])

    def test_allow_private_repository_still_publishes_a_public_site(self):
        for visibility in ("private", "internal"):
            for public in (True, MISSING):
                with self.subTest(visibility=visibility, public=public):
                    self.assertEqual(self.run_check(visibility, public, allow=True), [])

    def test_an_internal_repository_says_it_counts_as_private(self):
        for public in (True, MISSING):
            with self.subTest(public=public):
                error = self.run_check("internal", public)[0]
                self.assertIn("This repository has internal visibility, which GitHub counts as private.", error)
        self.assertNotIn("internal", self.run_check("private", True)[0])

    def test_require_private_site_with_every_visibility_and_public_value(self):
        for visibility in self.VISIBILITIES:
            for public in (True, False, MISSING):
                with self.subTest(visibility=visibility, public=public):
                    errors = self.run_check(visibility, public, require=True)
                    if public is False:
                        self.assertEqual(errors, [])
                        continue
                    self.assertEqual(len(errors), 1)
                    self.assertIn('require-private-site is "true"', errors[0])
                    if visibility == "public":
                        self.assertIn("a site from a public repository is always public", errors[0])
                    elif public is True:
                        self.assertIn("GitHub Pages site is public", errors[0])
                        self.assertIn(self.SETTINGS, errors[0])
                        self.assertIn('gh api -X PUT "repos/owner/name/pages" -F public=false', errors[0])
                        self.assertIn("GitHub Enterprise Cloud", errors[0])
                        self.assertIn("remove require-private-site", errors[0])
                    else:
                        self.assertIn("did not report whether", errors[0])
                        self.assertIn("remove require-private-site", errors[0])

    def test_allow_private_repository_does_not_override_require_private_site(self):
        for visibility in ("private", "internal"):
            for public in (True, MISSING):
                with self.subTest(visibility=visibility, public=public):
                    errors = self.run_check(visibility, public, allow=True, require=True)
                    self.assertEqual(len(errors), 1)
                    self.assertIn("require-private-site", errors[0])
                    self.assertNotIn("allow-private-repository", errors[0])
        self.assertEqual(self.run_check("private", False, allow=True, require=True), [])

    def test_unreadable_pages_settings_still_stop_the_run_with_their_own_fix(self):
        expected = {404: "not turned on", 403: "pages: write", 500: "HTTP 500", 0: "HTTP 0"}
        for status, fix in expected.items():
            for require in (False, True):
                with self.subTest(status=status, require=require):
                    errors = self.run_check("private", pages_status=status, require=require)
                    self.assertEqual(len(errors), 1)
                    self.assertIn(fix, errors[0])

    def test_the_pages_settings_are_read_once(self):
        calls = []
        preflight.check(self.fake_fetch("private", False, calls=calls), self.REPO, "https://github.com", self.ENV, False)
        self.assertEqual(calls, ["repos/owner/name", "repos/owner/name/pages"])


class RefusalTableTests(unittest.TestCase):
    def test_the_committed_table_matches_the_preflight(self):
        spec = importlib.util.spec_from_file_location("refusal_table", SCRIPT.parent / "refusal_table.py")
        table = importlib.util.module_from_spec(spec)
        assert spec and spec.loader
        spec.loader.exec_module(table)
        committed = table.OUT.read_text(encoding="utf-8")
        self.assertEqual(committed, table.render(), "docs/preflight-refusals.md is out of date. Run: python generator/refusal_table.py")

    def test_every_refusal_says_nothing_was_published(self):
        spec = importlib.util.spec_from_file_location("refusal_table", SCRIPT.parent / "refusal_table.py")
        table = importlib.util.module_from_spec(spec)
        assert spec and spec.loader
        spec.loader.exec_module(table)
        stops = [m for _, _, m in table.VISIBILITY if m]
        self.assertGreaterEqual(len(stops), 6)
        for messages in stops:
            self.assertIn("Nothing was published.", messages[0])


class PythonFloorTests(unittest.TestCase):
    """The action needs Python 3.10. On an older python3, both scripts stop with one message naming the version."""

    files = {"build_site": SCRIPT, "preflight": SCRIPT.parent / "preflight.py"}
    OLD = (3, 9, 18, "final", 0)

    def test_the_message_names_the_version_found_and_the_floor(self):
        for name, mod in (("build_site", module), ("preflight", preflight)):
            with self.subTest(script=name):
                message = mod.too_old(self.OLD)
                self.assertIn("Python 3.10 or later", message)
                self.assertIn("Python 3.9.18.", message)
                self.assertIn("Nothing was published.", message)
                self.assertIn("2.7.18", mod.too_old((2, 7, 18, "final", 0)))
                for ok in ((3, 10, 0, "final", 0), (3, 13, 1, "final", 0), (4, 0, 0, "alpha", 1)):
                    self.assertEqual(mod.too_old(ok), "")
        self.assertEqual(module.too_old(self.OLD), preflight.too_old(self.OLD), "the two scripts must say the same thing")

    def test_the_check_runs_right_after_the_imports(self):
        # Code after the check may use 3.10 features, such as preflight's tuple[int, dict] annotations.
        for name, path in self.files.items():
            with self.subTest(script=name):
                body = ast.parse(path.read_text(encoding="utf-8")).body
                rest = [s for s in body if not isinstance(s, (ast.Import, ast.ImportFrom))
                        and not (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant))]
                self.assertIsInstance(rest[0], ast.FunctionDef)
                self.assertEqual(rest[0].name, "too_old")
                self.assertIsInstance(rest[1], ast.If)
                self.assertIn("too_old(sys.version_info)", ast.unparse(rest[1].test))
                first_other = body.index(rest[0])
                self.assertTrue(all(isinstance(s, (ast.Import, ast.ImportFrom, ast.Expr)) for s in body[:first_other]))

    def test_each_script_stops_on_an_old_python(self):
        for name, path in self.files.items():
            with self.subTest(script=name):
                spec = importlib.util.spec_from_file_location(f"old_{name}", path)
                fresh = importlib.util.module_from_spec(spec)
                out = io.StringIO()
                with mock.patch.object(sys, "version_info", self.OLD), contextlib.redirect_stdout(out), \
                        self.assertRaises(SystemExit) as stop:
                    spec.loader.exec_module(fresh)
                message = module.too_old(self.OLD)
                if name == "preflight":
                    self.assertEqual(stop.exception.code, 1)
                    self.assertEqual(out.getvalue(), f"::error title=Repo Pages::{message}\n")
                else:
                    self.assertEqual(stop.exception.code, message)


class PreflightMainTests(unittest.TestCase):
    """CI runs the action in build-only mode, so preflight never runs there. These cover the wiring."""

    root = SCRIPT.parent.parent

    def run_main(self, public, require=None, allow=None):
        pages = {"build_type": "workflow", "public": public}

        def fetch(path):
            return (200, pages) if path.endswith("/pages") else (200, {"private": True, "visibility": "private"})

        env = {"GITHUB_REPOSITORY": "owner/name", "ACTIONS_ID_TOKEN_REQUEST_URL": "https://token"}
        if require is not None:
            env["REPO_PAGES_REQUIRE_PRIVATE_SITE"] = require
        if allow is not None:
            env["REPO_PAGES_ALLOW_PRIVATE"] = allow
        out = io.StringIO()
        with mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(preflight, "github_fetch", return_value=fetch), \
                contextlib.redirect_stdout(out):
            code = preflight.main()
        return code, out.getvalue()

    def test_the_action_passes_require_private_site_to_preflight(self):
        text = (self.root / "action.yml").read_text(encoding="utf-8")
        self.assertRegex(text, r"(?m)^  require-private-site:\n    description: .+\n    default: 'false'$")
        self.assertIn("REPO_PAGES_REQUIRE_PRIVATE_SITE: ${{ inputs.require-private-site }}", text)

    def test_main_reads_require_private_site(self):
        self.assertEqual(self.run_main(public=False), (0, ""))
        self.assertEqual(self.run_main(public=False, require="false")[0], 0)
        for value in ("true", " TRUE "):
            with self.subTest(value=value):
                code, out = self.run_main(public=True, require=value, allow="true")
                self.assertEqual(code, 1)
                self.assertIn('::error title=Repo Pages::require-private-site is "true"', out)

    def test_an_unrecognized_require_private_site_value_stops_the_run(self):
        for value in ("yes", "ture", "1"):
            with self.subTest(value=value):
                code, out = self.run_main(public=False, require=value)
                self.assertEqual(code, 1)
                self.assertIn(f'require-private-site must be "true" or "false", not "{value}"', out)


class RepositoryTests(unittest.TestCase):
    root = SCRIPT.parent.parent

    def test_copied_files_carry_the_license_notice(self):
        line = next(l for l in (self.root / "LICENSE").read_text(encoding="utf-8").splitlines() if l.startswith("Copyright"))
        for path in ("viewer/index.html", "generator/build_site.py"):
            self.assertIn(line, (self.root / path).read_text(encoding="utf-8"), path)

    def test_action_keeps_history_and_hidden_files(self):
        """A shallow clone breaks authors and dates, and the upload action drops dotfiles by default."""
        text = (self.root / "action.yml").read_text(encoding="utf-8")
        self.assertIn("fetch-depth: 0", text)
        self.assertIn("persist-credentials: false", text)
        self.assertIn("include-hidden-files: true", text)

    def test_action_pins_its_inner_actions_to_commit_shas(self):
        """Adopters inherit whatever the action runs, so a moved tag must not change it."""
        text = (self.root / "action.yml").read_text(encoding="utf-8")
        uses = re.findall(r"uses: (\S+)", text)
        self.assertGreaterEqual(len(uses), 3)
        for ref in uses:
            self.assertRegex(ref, r"^[\w-]+/[\w-]+@[0-9a-f]{40}$")

    def test_template_carries_what_a_composite_action_cannot(self):
        """A composite action cannot set permissions or an environment, so the workflow must."""
        text = (self.root / "templates/repo-pages.yml").read_text(encoding="utf-8")
        for needed in ("pages: write", "id-token: write", "name: github-pages", "prisant-labs/repo-pages@v1"):
            self.assertIn(needed, text)

    def test_readme_install_commands_match_the_template_and_action(self):
        """The README is the install path, so its URL and every input it names must exist."""
        readme = (self.root / "README.md").read_text(encoding="utf-8")
        action = (self.root / "action.yml").read_text(encoding="utf-8")
        self.assertIn("repo-pages/v1/templates/repo-pages.yml", readme)
        for name in re.findall(r"^\| `([\w-]+)` \| `[^`]+` \| ", readme, flags=re.M):
            self.assertRegex(action, rf"(?m)^  {re.escape(name)}:$")

    def test_vendor_watch_matches_the_vendored_files(self):
        """A Dependabot bump to the watch list fails here until the library itself is updated."""
        watch = json.loads((self.root / "tests/vendor-watch/package.json").read_text(encoding="utf-8"))["dependencies"]
        vendor = self.root / "viewer/vendor"
        self.assertTrue((vendor / f"marked-{watch['marked']}.umd.js").exists())
        self.assertTrue((vendor / f"purify-{watch['dompurify']}.min.js").exists())
        self.assertTrue((vendor / f"mermaid-{watch['@mermaid-js/tiny']}.tiny.js").exists())
        # Every vendored script is on the watch list, so none can go stale unreported.
        named = {f"marked-{watch['marked']}.umd.js", f"purify-{watch['dompurify']}.min.js",
                 f"mermaid-{watch['@mermaid-js/tiny']}.tiny.js"}
        self.assertEqual({p.name for p in vendor.glob("*.js")}, named)
        self.assertEqual(len(watch), 3)


class MarkdownScanTests(unittest.TestCase):
    def dests(self, text):
        return [x["dest"] for x in module.scan_markdown(text)["links"]]

    def test_links_and_images(self):
        text = "See [the form](forms/a.pdf \"title\") and ![chart](../img/c.png).\n"
        self.assertEqual(self.dests(text), ["forms/a.pdf", "../img/c.png"])
        self.assertEqual([x["image"] for x in module.scan_markdown(text)["links"]], [False, True])

    def test_angle_brackets_parentheses_and_escapes(self):
        self.assertEqual(self.dests("[a](<my file.md>) [b](notes_(old).md) [c](x\\_y.md) \\[d](no.md)"),
                         ["my file.md", "notes_(old).md", "x_y.md"])

    def test_html_links_and_images(self):
        text = '<a href="docs/a.md"><img src=\'shot.png\' alt="x"></a> <img alt="y" src=b&amp;c.png> `<img src="code.png">` <a name="n">\n'
        self.assertEqual(self.dests(text), ["docs/a.md", "shot.png", "b&c.png"])

    def test_image_inside_a_link_counts_twice(self):
        self.assertEqual(self.dests("[![badge](b.svg)](docs/a.md)"), ["docs/a.md", "b.svg"])

    def test_code_and_front_matter_are_skipped(self):
        text = ("---\nlink: [x](front.md)\n---\n"
                "```\n[a](fenced.md)\n```\n"
                "~~~~ md\n[b](tilde.md)\n~~~~\n"
                "  ```\n  [c](indented-fence.md)\n  ```\n"
                "Use `[d](span.md)` or ``[e](double.md)`` but [f](real.md).\n")
        self.assertEqual(self.dests(text), ["real.md"])

    def test_headings_and_their_links(self):
        scan = module.scan_markdown("# Top\n\n[a](a.md)\n\n## The **cover** `sheet` [form](f.pdf) ##\n\n[b](b.md)\n")
        self.assertEqual([h["text"] for h in scan["headings"]], ["Top", "The cover sheet form"])
        self.assertEqual([(x["dest"], x["heading"]) for x in scan["links"]], [("a.md", 0), ("f.pdf", 1), ("b.md", 1)])

    def test_blocks_end_at_list_items_and_table_rows(self):
        scan = module.scan_markdown("Intro [a](a.md)\n- one [b](b.md)\n- two\n| x | [c](c.md) |\n|---|---|\n| y | z |\n")
        self.assertEqual([x["block"] for x in scan["links"]], ["Intro [a](a.md)", "- one [b](b.md)", "| x | [c](c.md) |"])

    def heads(self, text):
        return [(h["level"], h["text"], h["line"]) for h in module.scan_markdown(text)["headings"]]

    def test_setext_headings(self):
        text = ("Title\n=====\n\nIntro text.\n\nSecond *level* [link](a.md)\n---\n\n"
                "A paragraph\nover two lines\n===\n")
        self.assertEqual(self.heads(text), [(1, "Title", 1), (2, "Second level link", 6), (1, "A paragraph over two lines", 9)])
        scan = module.scan_markdown(text)
        self.assertEqual([(x["dest"], x["heading"]) for x in scan["links"]], [("a.md", 1)])

    def test_setext_and_atx_share_one_ordinal_sequence(self):
        text = "# One\n\nTwo\n---\n\n### Three\n\nFour\n===\n"
        self.assertEqual([h["text"] for h in module.scan_markdown(text)["headings"]], ["One", "Two", "Three", "Four"])

    def test_dashes_that_are_not_headings(self):
        text = ("---\nfront: matter\n---\n\n"
                "- list item\n---\n\n> quote\n---\n\n"
                "***\n\nabove\n\n---\n\n| a |\n|---|\n| b |\n\n- - -\n\n```\nCode\n---\n```\n\n    indented\n")
        self.assertEqual(self.heads(text), [])
        self.assertEqual(self.heads("Intro\n\n---\ntext\n---\nafter\n"), [(2, "text", 4)])

    def test_an_underline_below_html_or_a_link_definition_makes_no_heading(self):
        # marked 18.4.0 renders none of these as a heading, so counting one would shift every ordinal below it.
        for text in ("<div>\n---\n", "<!-- c -->\n---\n", "<div>\nfoo\n---\n", "Intro\n\n<div>\n---\n", "[ref]: http://x.com\n---\n"):
            self.assertEqual(self.heads(text), [], text)
        self.assertEqual(self.heads("<b>Bold</b> title\n---\n"), [(2, "Bold title", 1)])
        self.assertEqual(self.heads("<h2>Raw</h2>\n\n# Real\n"), [(1, "Real", 3)])  # a raw heading is not counted

    def test_headings_match_what_marked_renders(self):
        # The same cases are checked against marked in the browser (tests/browser_checks.js).
        cases = json.loads((SCRIPT.parent.parent / "tests/heading-cases.json").read_text(encoding="utf-8"))["cases"]
        self.assertGreater(len(cases), 10)
        for case in cases:
            got = [[h["level"], h["text"]] for h in module.scan_markdown(case["md"])["headings"]]
            self.assertEqual(got, case["headings"], case["md"])

    def test_a_byte_order_mark_does_not_hide_front_matter(self):
        self.assertEqual(self.heads("﻿---\na: b\n---\n# T\n"), [(1, "T", 4)])

    def test_setext_matches_marked(self):
        # Reference results from marked 18.4.2, which the browser checks compare against.
        self.assertEqual(self.heads("Foo\n---\nBar\n===\n"), [(2, "Foo", 1), (1, "Bar", 3)])
        self.assertEqual(self.heads("Foo\n--\n"), [(2, "Foo", 1)])
        self.assertEqual(self.heads("   Foo\n   ===\n"), [(1, "Foo", 1)])

    def test_mermaid_fence_is_noticed(self):
        self.assertTrue(module.scan_markdown("```mermaid\ngraph TD\n```\n")["mermaid"])
        self.assertFalse(module.scan_markdown("```js\nx\n```\n")["mermaid"])

    def test_mermaid_fence_forms(self):
        # The viewer draws a code block whose language is mermaid, as marked reads the fence.
        drawn = ["~~~mermaid\ngraph TD\n~~~\n", "~~~~ mermaid\nx\n~~~~\n", "```mermaid title\nx\n```\n",
                 " ```mermaid\nx\n```\n", "   ```mermaid\nx\n```\n", "Intro\n```mermaid\nx\n```\n",
                 "- item\n\n  ```mermaid\n  x\n  ```\n", "- ```mermaid\n  x\n  ```\n", "> ```mermaid\n> x\n> ```\n",
                 "```Mermaid\nx\n```\n"]  # any case: a false yes costs only bytes
        for text in drawn:
            self.assertTrue(module.scan_markdown(text)["mermaid"], text)
        code = ["    ```mermaid\nx\n```\n", "\t```mermaid\nx\n```\n", "```mermaidx\nx\n```\n", "```\nmermaid\n```\n",
                "``` js mermaid\nx\n```\n", "```mer`maid\nx\n```\n", "Use `mermaid` here.\n",
                "```md\n```mermaid\n```\n", "---\nx: |\n  ```mermaid\n---\n# T\n"]
        for text in code:
            self.assertFalse(module.scan_markdown(text)["mermaid"], text)

    def test_excerpt_is_plain_text_centered_on_the_link(self):
        self.assertEqual(module.excerpt("| [Form](f.pdf) | **PDF** | The top |", 2), "Form | PDF | The top")
        self.assertEqual(module.excerpt("- See the *memo* and <b>[the form](f.pdf)</b>.", 22), "See the memo and the form.")
        self.assertEqual(module.excerpt('<a href="x"><img src="s.png" alt="The viewer &amp; a tree"></a>', 12), "The viewer & a tree")
        long = " ".join(f"word{i}" for i in range(80)) + " [target](t.md) " + " ".join(f"tail{i}" for i in range(80))
        x = module.excerpt(long, long.index("[target]"))
        self.assertIn("target", x)
        self.assertTrue(x.startswith("… ") and x.endswith(" …"))
        self.assertLessEqual(len(x), module.EXCERPT_CHARS + 4)

    def test_link_target_follows_the_viewer_rules(self):
        renames = {"docs/old.md": "docs/new.md"}
        self.assertEqual(module.link_target("docs", "../a%20b.md?raw=1#Part%20two", renames), ("a b.md", "Part two"))
        self.assertEqual(module.link_target("docs", "./old.md", renames), ("docs/new.md", ""))
        self.assertEqual(module.link_target("docs/x", "/top.md", renames), ("top.md", ""))
        for outside in ("https://example.com/a.md", "mailto:a@example.com", "//host/a.md", "#local"):
            self.assertIsNone(module.link_target("docs", outside, renames))

    def test_hostile_text_does_not_stall(self):
        import time
        cases = {
            "one huge line": "[" * 200_000 + "](x.md)\n",
            "a paragraph of brackets": ("[" * 9_000 + "\n") * 10,
            "unclosed tags": ("<a " * 3_000 + "\n") * 10,
            "unmatched backticks": ("` " * 4_000 + "\n") * 10,
            "unclosed angle brackets": ("<" * 9_000 + "\n") * 10,
            "deep nesting": "[" * 5_000 + "x" + "](y.md)" * 5_000 + "\n",
            "destinations that never close": "[a](" * 4_000 + "\n",
        }
        for name, text in cases.items():
            started = time.perf_counter()
            scan = module.scan_markdown(text + "\n[ok](ok.md)\n")
            self.assertIn("ok.md", [x["dest"] for x in scan["links"]], name)
            self.assertLess(time.perf_counter() - started, 2, name)
        many = " ".join(f"[f{i}](f{i}.md)" for i in range(3_000))
        started = time.perf_counter()
        for link in module.scan_markdown(many)["links"]:
            module.excerpt(link["block"], link["start"])
        self.assertLess(time.perf_counter() - started, 4, "excerpts of a block with many links")


class RefsTests(BuildTests):
    def refs(self):
        data, out = self.build()
        path = out / "_viewer/refs.json"
        return data, (json.loads(path.read_text(encoding="utf-8")) if path.exists() else None)

    def test_references_are_collected_and_listed(self):
        self.write("docs/guide.md", "# Guide\n\n## Data\n\nThe numbers are in [the ledger](../data/ledger.csv). Again: [ledger](../data/ledger.csv).\n\n![chart](chart.png)\n")
        self.write("data/ledger.csv", "a,b\n1,2\n")
        self.write("docs/chart.png", "png")
        self.write("README.md", "Start with the [guide](docs/guide.md#data) and [itself](README.md).\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, refs = self.refs()
        self.assertEqual(data["outputs"]["refs"], "_viewer/refs.json")
        self.assertEqual(sorted(refs["refs"]), ["data/ledger.csv", "docs/chart.png", "docs/guide.md"])
        [[src, mentions]] = refs["refs"]["data/ledger.csv"]
        self.assertEqual(src, "docs/guide.md")
        self.assertEqual(mentions, [{"h": "Data", "x": "The numbers are in the ledger. Again: ledger.", "a": "", "k": "l", "n": 0}])  # one per block, with the heading's place among same-text headings
        self.assertEqual(refs["refs"]["docs/chart.png"][0][1][0]["k"], "i")
        self.assertEqual(refs["refs"]["docs/guide.md"][0][1][0]["a"], "data")
        self.assertNotIn("README.md", refs["refs"])  # a self link is not a reference

    def test_a_mention_carries_the_ordinal_of_a_repeated_heading(self):
        self.write("notes.md", "# Notes\n\n## Links\n\nFirst [one](a.md).\n\n## Links\n\nSecond [two](b.md) and [one again](a.md#x).\n")
        self.write("top.md", "A [link](a.md) before any heading.\n\n# Later\n")
        self.write("a.md", "a\n")
        self.write("b.md", "b\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, refs = self.refs()
        [[_, b_mentions]] = refs["refs"]["b.md"]
        self.assertEqual((b_mentions[0]["h"], b_mentions[0]["n"]), ("Links", 1))  # the second of two identical headings
        by_src = dict(refs["refs"]["a.md"])
        self.assertEqual(by_src["notes.md"][0]["n"], 0)
        self.assertNotIn("n", by_src["top.md"][0])  # no heading above it

    def test_a_raw_html_heading_above_repeats_does_not_shift_the_count(self):
        self.write("notes.md", "# Notes\n\n<h2>Raw heading</h2>\n\n## Same!\n\nFirst [one](a.md).\n\n## Same?\n\nSecond [two](b.md).\n")
        self.write("a.md", "a\n")
        self.write("b.md", "b\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, refs = self.refs()
        [[_, mentions]] = refs["refs"]["b.md"]
        self.assertEqual(mentions[0]["n"], 1)  # "Same!" and "Same?" share the slug "same", and the raw heading is not counted

    def test_unpublished_files_never_appear(self):
        self.write("a.md", "[secret](skip/secret.md) [hidden](.notes/n.md) [gone](missing.md) [folder](docs/)\n")
        self.write("skip/secret.md", "[back](../b.md)\n")
        self.write(".notes/n.md", "x")
        self.write("docs/b.md", "x")
        self.write("b.md", "x")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, refs = self.refs()
        self.assertIsNone(refs)
        self.assertNotIn("refs", data.get("outputs", {}))

    def test_links_follow_renames(self):
        self.write("docs/old.md", "x")
        self.write("index.md", "[doc](docs/old.md)\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        run(self.repo, "mv", "docs/old.md", "docs/new.md")
        commit(self.repo, "Rename", "Ann", "2026-01-02T10:00:00Z")
        _, refs = self.refs()
        self.assertEqual(list(refs["refs"]), ["docs/new.md"])

    def test_caps(self):
        self.write("t.md", "target")
        for i in range(module.REFS_PER_TARGET + 3):
            self.write(f"src/{i:02}.md", "\n\n".join(f"Para {n}: [t](../t.md)" for n in range(module.REFS_MENTIONS + 2)))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        _, refs = self.refs()
        listed = refs["refs"]["t.md"]
        self.assertEqual(len(listed), module.REFS_PER_TARGET)
        self.assertEqual(refs["more"], {"t.md": 3})
        self.assertTrue(all(len(m) == module.REFS_MENTIONS for _, m in listed))
        self.assertEqual([s for s, _ in listed], sorted(s for s, _ in listed))


class BrokenLinkTests(BuildTests):
    def broken(self):
        found: list = []
        out = Path(self.tmp.name) / "site"
        data = module.build(self.repo, out, broken=found)
        return data, out, found

    def test_broken_links_are_found_with_lines(self):
        self.write("a.md", "\n".join([
            "# A",
            "",
            "[gone](missing.md) and [gone again](missing.md)",      # 3: one entry, counted twice
            "",
            "![pic](skip/p.png)",                                    # 5: image of an unpublished file
            "",
            "[secret](skip/s.md) opens on GitHub, so it works",      # 7: not reported
            "",
            "[folder](docs/) [root](/) [here](#a) [web](https://example.com) [mail](mailto:x@example.com)",
            "",
            "[case](Docs/B.md)",                                     # 11: wrong case, with a hint
            "",
            "![a folder is not an image](docs)",                     # 13
            "",
            "```",
            "[in code](nope.md)",
            "```",
            "",
            "A paragraph that wraps",
            "onto [a second line](../outside.md).",                  # 20
            "",
        ]))
        self.write("docs/b.md", "x")
        self.write("skip/p.png", "png")
        self.write("skip/s.md", "x")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out, found = self.broken()
        got = [(b["line"], b["dest"], b["kind"], b["count"], b["hint"]) for b in found]
        self.assertEqual(got, [
            (3, "missing.md", "missing", 2, ""),
            (5, "skip/p.png", "unpublished", 1, ""),
            (11, "Docs/B.md", "missing", 1, "docs/b.md"),
            (13, "docs", "folder", 1, ""),
            (20, "../outside.md", "missing", 1, ""),
        ])
        # The report is for the run summary only: nothing of it goes into the site.
        self.assertNotIn("broken", data)
        for name in ("site-data.json", "_viewer/refs.json"):
            path = out / name
            if path.exists():
                self.assertNotIn("skip/p.png", path.read_text(encoding="utf-8"))

    def test_symlinks_submodules_and_front_matter(self):
        self.write("a.md", "---\ntitle: A\n---\n\n[link](link.md) [module](vendor/lib) [inside](vendor/lib/x.md)\n\n[gone](gone.md)\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        # Index entries need no files on disk, so this works where symlinks cannot be made.
        blob = subprocess.run(["git", "hash-object", "-w", "--stdin"], cwd=self.repo, input=b"a.md",
                              check=True, capture_output=True).stdout.decode().strip()
        head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=self.repo, check=True, capture_output=True).stdout.decode().strip()
        run(self.repo, "update-index", "--add", "--cacheinfo", f"120000,{blob},link.md")
        run(self.repo, "update-index", "--add", "--cacheinfo", f"160000,{head},vendor/lib")
        _, _, found = self.broken()
        # A symlink and a submodule are in the repository and open on GitHub. A path inside
        # a submodule is not in this repository's index, so it is reported.
        self.assertEqual([(b["line"], b["dest"]) for b in found], [(5, "vendor/lib/x.md"), (7, "gone.md")])

    def test_report_follows_renames_and_skips_non_markdown(self):
        self.write("docs/old.md", "x")
        self.write("index.md", "[doc](docs/old.md)\n")
        self.write("notes.txt", "[not markdown](missing.md)\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        run(self.repo, "mv", "docs/old.md", "docs/new.md")
        commit(self.repo, "Rename", "Ann", "2026-01-02T10:00:00Z")
        _, _, found = self.broken()
        self.assertEqual(found, [])

    def test_summary_lists_broken_links_safely(self):
        data = {"files": [{"path": "a.md"}], "commits": [], "outputs": {"refs": "_viewer/refs.json"}}
        hostile = {"src": "a<b>.md", "line": 4, "dest": "x%0A::warning::y.md", "target": "x\n::warning::y.md",
                   "kind": "missing", "count": 1, "hint": ""}
        text = module.summary(data, broken=[hostile])
        self.assertIn("#### 1 broken link in published Markdown", text)
        self.assertIn("a&lt;b&gt;.md:4", text)
        self.assertNotIn("\n::", text)
        self.assertIn("_viewer/refs.json", text)
        self.assertNotIn("broken link", module.summary(data))
        many = [dict(hostile, line=i) for i in range(5)]
        self.assertIn("... and 3 more", "\n".join(module.broken_report(many, limit=2)))
        # Worst case: every listed line at full length, and every character one that escapes to six.
        worst = [{"src": '"' * 4000, "line": i, "dest": '"' * 2000, "target": "&" * 2000, "kind": "missing",
                  "count": 9, "hint": "<" * 4000} for i in range(module.BROKEN_LIMIT + 50)]
        size = len(module.summary(data, broken=worst).encode("utf-8"))
        self.assertLess(size, 600_000)  # GitHub drops a step summary over 1 MiB

    def test_local_run_lists_them_and_an_actions_run_counts_them(self):
        self.write("a.md", "[gone](missing.md)\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = str(Path(self.tmp.name) / "site")
        argv = ["--repo", str(self.repo), "--out", out]
        err = io.StringIO()
        with mock.patch.dict(os.environ, {}, clear=False), contextlib.redirect_stderr(err):
            os.environ.pop("GITHUB_STEP_SUMMARY", None)
            module.main(argv)
        self.assertIn("a.md:1  missing.md: no such file in the repository", err.getvalue())
        step = Path(self.tmp.name) / "summary.md"
        err = io.StringIO()
        with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": str(step)}), contextlib.redirect_stderr(err):
            module.main(argv)
        self.assertIn("Found 1 broken link", err.getvalue())
        self.assertNotIn("missing.md", err.getvalue())
        self.assertIn("a.md:1  missing.md", step.read_text(encoding="utf-8"))


class DemoEmbedTests(unittest.TestCase):
    def test_a_value_holding_a_placeholder_is_not_rewritten(self):
        demo_spec = importlib.util.spec_from_file_location("build_demo", SCRIPT.parent.parent / "examples/build_demo.py")
        demo = importlib.util.module_from_spec(demo_spec)
        demo_spec.loader.exec_module(demo)
        # A heading such as "# prefix__DATA__suffix" reaches the embedded JSON through a shard.
        got = demo.fill(demo.EMBED_JS, {"DATA": '{"a":1}', "FILES": '{"h":"x__DATA__y"}', "GENERATED": '{"s":"__FILES__ __GENERATED__ __DATA__"}'})
        self.assertIn('{"h":"x__DATA__y"}', got)
        self.assertIn('{"s":"__FILES__ __GENERATED__ __DATA__"}', got)
        self.assertEqual(got.count('{"a":1}'), 1)
        for name in ("DATA", "FILES", "GENERATED"):
            self.assertIn(f"__{name}__", demo.EMBED_JS)  # the placeholders the build fills are the ones the template holds
        self.assertEqual(sorted(set(re.findall(r"__([A-Z]+)__", demo.EMBED_JS))), ["DATA", "FILES", "GENERATED"])

    def test_the_demo_publishes_mermaid_beside_the_page_and_never_inlines_it(self):
        demo_spec = importlib.util.spec_from_file_location("build_demo", SCRIPT.parent.parent / "examples/build_demo.py")
        demo = importlib.util.module_from_spec(demo_spec)
        demo_spec.loader.exec_module(demo)
        vendor = SCRIPT.parent.parent / "viewer/vendor"
        # The 3.07 MB library stays out of the page, so a visitor downloads it only for a page with a diagram.
        with self.assertRaises(SystemExit):
            demo.vendor_script(next(vendor.glob("mermaid-*.js")))
        self.assertTrue(demo.vendor_script(next(vendor.glob("marked-*.js"))).startswith("<script>\n"))
        with tempfile.TemporaryDirectory() as tmp:
            site, out = Path(tmp) / "site", Path(tmp) / "out" / "index.html"
            (site / "_viewer/vendor").mkdir(parents=True)
            (site / "_viewer/vendor/mermaid-2.0.0.tiny.js").write_text("// new")
            (site / "_viewer/vendor/LICENSE-mermaid").write_text("MIT")
            (site / "_viewer/vendor/THIRD_PARTY_NOTICES-mermaid").write_text("notices")
            (site / "_viewer/vendor/marked-1.0.0.min.js").write_text("// marked")
            stale = out.parent / "_viewer/vendor"
            stale.mkdir(parents=True)
            (stale / "mermaid-1.0.0.tiny.js").write_text("// old")
            (stale / "keep.txt").write_text("not ours")
            written = demo.publish_mermaid(site, out)
            # The same fixed URL an ordinary build serves, with its license beside it: a site gets both or neither.
            self.assertEqual(sorted(p.name for p in written), ["LICENSE-mermaid", "THIRD_PARTY_NOTICES-mermaid", "mermaid-2.0.0.tiny.js"])
            self.assertEqual(sorted(p.name for p in stale.iterdir()), ["LICENSE-mermaid", "THIRD_PARTY_NOTICES-mermaid", "keep.txt", "mermaid-2.0.0.tiny.js"])
            self.assertEqual((stale / "mermaid-2.0.0.tiny.js").read_text(), "// new")
            (site / "_viewer/vendor/LICENSE-mermaid").unlink()
            with self.assertRaises(SystemExit):
                demo.publish_mermaid(site, out)
            (site / "_viewer/vendor/LICENSE-mermaid").write_text("MIT")
            (site / "_viewer/vendor/THIRD_PARTY_NOTICES-mermaid").unlink()
            before = sorted(p.name for p in stale.iterdir())
            with self.assertRaises(SystemExit):
                demo.publish_mermaid(site, out)
            # A failed rebuild leaves the last good copy in place instead of removing it first.
            self.assertEqual(sorted(p.name for p in stale.iterdir()), before)
            self.assertEqual((stale / "mermaid-2.0.0.tiny.js").read_text(), "// new")
            with self.assertRaises(SystemExit):
                demo.mermaid_files(site)
            # A site with no diagram has no library, and the demo then publishes none.
            (site / "_viewer/vendor/mermaid-2.0.0.tiny.js").unlink()
            (site / "_viewer/vendor/LICENSE-mermaid").unlink()
            self.assertEqual(demo.publish_mermaid(site, out), [])
            self.assertEqual(sorted(p.name for p in stale.iterdir()), ["keep.txt"])

    def test_script_text_escapes_script_tags_and_comment_openers_in_any_case(self):
        demo_spec = importlib.util.spec_from_file_location("build_demo", SCRIPT.parent.parent / "examples/build_demo.py")
        demo = importlib.util.module_from_spec(demo_spec)
        demo_spec.loader.exec_module(demo)
        got = demo.script_text('a="</Script>"; b="<SCRIPT src=x>"; c=/<!--/; d="</sCrIpT"')
        self.assertEqual(got, 'a="<\\/Script>"; b="\\x3CSCRIPT src=x>"; c=/\\x3C!--/; d="<\\/sCrIpT"')
        for bad in ("</script", "<script", "<!--"):
            self.assertNotIn(bad, got.lower())


class DemoTourTests(unittest.TestCase):
    """examples/tour.json is the one route list for the demo's tour. The build checks every stop against the sample."""

    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("build_demo", SCRIPT.parent.parent / "examples/build_demo.py")
        cls.demo = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.demo)
        cls.corpus = SCRIPT.parent.parent / "examples/initech"
        cls.paths = {p.relative_to(cls.corpus).as_posix() for p in cls.corpus.rglob("*") if p.is_file() and p.name != ".DS_Store"}
        cls.tour = json.loads((SCRIPT.parent.parent / "examples/tour.json").read_text(encoding="utf-8"))

    def changed(self, **edits):
        tour = json.loads(json.dumps(self.tour))
        for key, value in edits.items():
            stop, field = key.split("__")
            target = tour["extra"] if stop == "extra" else tour["stops"][int(stop)]
            target[field] = value
        return tour

    def test_the_shipped_tour_matches_the_sample(self):
        self.demo.check_tour(self.tour, self.paths, "the sample")

    def test_a_stop_naming_a_renamed_or_missing_file_stops_the_build_and_says_which_stop(self):
        for edit in ({"2__path": "forms/tps-cover-sheet-v2.pdf"}, {"extra__path": "memos/_drafts/gone.md"}):
            with self.subTest(edit=edit), self.assertRaises(SystemExit) as caught:
                self.demo.check_tour(self.changed(**edit), self.paths, "the sample")
            message = str(caught.exception)
            self.assertIn("is not in the sample", message)
            self.assertIn(next(iter(edit.values())), message)
            self.assertIn("examples/tour.json", message)

    def test_the_path_of_a_file_the_commit_script_renamed_is_checked_by_its_final_name(self):
        # The commit script renames handbook/policies/staplers.md to office-supplies.md, so only the final name is in the sample.
        self.assertIn("handbook/policies/office-supplies.md", self.paths)
        self.assertNotIn("handbook/policies/staplers.md", self.paths)
        self.demo.check_tour(self.changed(**{"0__path": "handbook/policies/office-supplies.md"}), self.paths, "the sample")
        with self.assertRaises(SystemExit):
            self.demo.check_tour(self.changed(**{"0__path": "handbook/policies/staplers.md"}), self.paths, "the sample")

    def test_a_route_must_be_a_search_or_the_map_of_a_folder_the_sample_has(self):
        for good in ("#/search?q=cover%20sheet", "#/map", "#/map/projects", "#/map/handbook/policies"):
            self.demo.check_tour(self.changed(**{"1__route": good}), self.paths, "the sample")
        for bad in ("#/find?q=x", "#/map/no-such-folder", "#/p/handbook/welcome-to-initech.md", "https://example.com/"):
            with self.subTest(route=bad), self.assertRaises(SystemExit):
                self.demo.check_tour(self.changed(**{"1__route": bad}), self.paths, "the sample")

    def test_a_stop_needs_exactly_one_of_path_and_route_and_only_known_spots_and_actions(self):
        both = self.changed(**{"1__path": "handbook/welcome-to-initech.md"})
        with self.assertRaises(SystemExit):
            self.demo.check_tour(both, self.paths, "the sample")
        with self.assertRaises(SystemExit):
            self.demo.check_tour(self.changed(**{"0__spot": "toc"}), self.paths, "the sample")
        with self.assertRaises(SystemExit):
            self.demo.check_tour(self.changed(**{"5__action": {"id": "click", "label": "Do it"}}), self.paths, "the sample")
        # The script holds a selector for every spot a stop may name, so a name is never a selector.
        script = (SCRIPT.parent.parent / "examples/tour.js").read_text(encoding="utf-8")
        for spot in self.demo.TOUR_SPOTS:
            self.assertRegex(script, rf"\b{spot}: \[\[")

    def test_the_bar_and_the_tour_share_one_setup_link_and_the_page_gets_the_stops_as_a_literal(self):
        css, js = self.demo.tour_assets(self.tour)
        self.assertIn(f'href="{self.demo.SETUP_HREF}"', self.demo.DEMO_BAR_HTML)
        self.assertIn(json.dumps(self.demo.SETUP_HREF), js)
        self.assertIn("db-tour", self.demo.DEMO_BAR_HTML)
        self.assertEqual(sorted(set(re.findall(r"__([A-Z]+)__", self.demo.TOUR_JS_FILE.read_text(encoding="utf-8")))), ["TOUR"])
        # A stop's text can never close the script element or open a comment, and is not rewritten by a placeholder.
        nasty = self.changed(**{"0__text": "</script><!-- __TOUR__ <SCRIPT"})
        _, js = self.demo.tour_assets(nasty)
        for bad in ("</script", "<script", "<!--"):
            self.assertNotIn(bad, js.split("\n", 1)[1].rsplit("</script>", 1)[0].lower())
        self.assertIn("__TOUR__", js)


class PassageScanTests(unittest.TestCase):
    """The search scan against what marked 18.4.0 shows. Each expected result was checked by rendering the input with
    the vendored marked, and each test failed on the scan it guards against."""

    def scan(self, text):
        scan = module.scan_markdown(text)
        return [h["text"] for h in scan["headings"]], [x["dest"] for x in scan["links"]], scan["mermaid"], [
            row[3] for row in module.file_passages(scan)]

    def test_a_fence_in_a_quote_in_a_list_item_keeps_the_headings_links_and_diagrams_after_it(self):
        # The closing line "  > ```" once failed to close this fence, which then hid the rest of the file.
        heads, links, mermaid, passages = self.scan(
            "# Top\n\n- > ```\n  > quoteinlistcode\n  > ```\n\n## Later heading\n\nSee [the guide](guide.md) here.\n\n"
            "```mermaid\ngraph TD\n```\n")
        self.assertEqual((heads, links, mermaid), (["Top", "Later heading"], ["guide.md"], True))
        self.assertEqual(passages, ["See the guide here."])

    def test_indented_code_inside_a_quote_holds_no_link_and_no_passage(self):
        # marked 18.4.0 renders the quoted, indented lines as literal code. Each case was rendered to check it:
        # the indent is counted from inside the quote, and a bare ">" ends the paragraph.
        for text in (
            "> - Run this\n>       wrapping\n>\n>       [manual](guide.md)\n",  # code in a quoted list item
            "> > - Run this\n> >\n> >       [manual](guide.md)\n",  # the same, two quotes deep
            "> Note\n>\n>     [manual](guide.md)\n",  # code in a quote with no list
        ):
            _, links, _, passages = self.scan(text)
            self.assertEqual(links, [], text)
            self.assertFalse(any("manual" in p for p in passages), text)
        # Three spaces past the marker is still the item's own paragraph, and it keeps its link.
        _, links, _, passages = self.scan("> - Run this\n>\n>   [real](guide.md)\n")
        self.assertEqual((links, passages), (["guide.md"], ["Run this", "real"]))

    def test_a_tab_after_the_quote_marker_stops_at_the_column_marked_gives_it(self):
        # ">" then a tab leaves two spaces after the optional one, so the link is ordinary text, not code.
        for text in ("> \t[probe](missing.md)\n", ">\t[probe](missing.md)\n"):
            _, links, _, passages = self.scan(text)
            self.assertEqual(links, ["missing.md"], text)
            self.assertEqual(passages, ["probe"], text)

    def test_a_quoted_list_s_indent_ends_with_the_quote(self):
        # The last line follows a blank line and has no marker, so it is outside the quote and four spaces make it code.
        _, links, _, passages = self.scan("> - item\n\n    [probe](missing.md)\n")
        self.assertEqual((links, passages), ([], ["item"]))
        # Lazy text of the quoted item keeps its place, and so does a line that is still inside the quote.
        _, links, _, _ = self.scan("> - item\n    [real](guide.md)\n")
        self.assertEqual(links, ["guide.md"])

    def test_text_after_a_bare_quote_line_in_a_list_item_is_not_a_setext_heading(self):
        # marked keeps "b" in the list item and shows "---" as a thematic break. Since marked 18.4.2, "===" left of
        # the item's content is more of the text, and only an underline at the content column makes a heading.
        heads, _, _, passages = self.scan("- > a\n  >\nb\n---\n")
        self.assertEqual((heads, passages), ([], ["a", "b"]))
        for text in ("- > a\n  >\nb\n===\n", "- > a\n  >\n b\n =\n", "1. > a\n   >\nb\nc\n===\n"):
            heads, _, _, _ = self.scan(text)
            self.assertEqual(heads, [], text)
        for text in ("- > a\n  >\nb\n  ===\n", "- > a\n  >\n  b\n  ===\n"):
            heads, _, _, _ = self.scan(text)
            self.assertEqual(heads, ["b"], text)
        # The text still counts as part of the item, so a 4-space line after a blank line is a paragraph there.
        _, links, _, _ = self.scan("- > a\n  >\nb\n\n    [l](x.md)\n")
        self.assertEqual(links, ["x.md"])

    def test_a_quote_opening_under_a_paragraph_ends_it_and_holds_code(self):
        for text in (
            "Intro\n>     [probe](missing.md)\n",
            "Intro\n" + "> " * 7 + "    [probe](missing.md)\n",  # more than six markers deep
            "> " * 8 + "    [probe](missing.md)\n",
        ):
            _, links, _, passages = self.scan(text)
            self.assertEqual(links, [], text)
            self.assertFalse(any("probe" in p for p in passages), text)
        # Inside a quote that is already open, the next line is the same paragraph.
        _, links, _, _ = self.scan("Intro\n> a\n>       [real](guide.md)\n")
        self.assertEqual(links, ["guide.md"])

    def test_an_unclosed_fence_on_a_list_marker_line_ends_with_the_item(self):
        heads, _, _, passages = self.scan("- ```\n  markerlinecode\n\n# Heading after\n\nText after.\n")
        self.assertEqual(heads, ["Heading after"])
        self.assertEqual(passages, ["Text after."])

    def test_fenced_code_is_never_indexed_however_it_is_quoted(self):
        for text in (
            "> ```\n> - ```\n> stillcodeword\n> ```\n\nAfter.\n",  # a list marker inside the code closes nothing
            "> > > > > > > ```\n> > > > > > > deepquotecode\n> > > > > > > ```\n\nAfter.\n",  # seven quote levels
            "> - ```\n>   listinquotecode\n>   ```\n\nAfter.\n",
            "- > ```\n  > quoteinlistcode\n  > ```\n\nAfter.\n",
            "1. ```js\n   orderedcode()\n   ```\n2. two\n   - ~~~~\n     nestedtildecode\n     ~~~~\n\nAfter.\n",
            "> ```\n> unclosedcodeword\n\nAfter.\n",
            "- ```\n  first line\nlazycodeword\n  ```\n\nAfter.\n",  # marked adds an unindented line to the item's code
            "> - ```\n>   code one\n> lazycodeword\n\nAfter.\n",
            "<!-->\n> ```\n> quotedcodeword\n> ```\n\nAfter.\n",  # `<!-->` ends its HTML block on its own line
        ):
            with self.subTest(text=text):
                passages = self.scan(text)[3]
                self.assertEqual(passages[-1:], ["After."])
                self.assertNotRegex(" ".join(passages), r"code(word)?\b|\(\)")

    def test_headings_inside_quoted_code_are_kept_for_links_but_left_out_of_search(self):
        scan = module.scan_markdown("> ```bash\n> # install\n> ```\n\n# Install\n")
        self.assertEqual([(h["text"], h.get("code", False)) for h in scan["headings"]], [("install", True), ("Install", False)])

    def test_an_element_name_that_only_starts_like_pre_hides_nothing(self):
        _, _, _, passages = self.scan("<pre-wrap>\nCustom kiloword\n</pre-wrap>\n\nAfter limaword.\n\nAnd mikeword.\n")
        self.assertEqual(passages, ["Custom kiloword", "After limaword.", "And mikeword."])

    def test_comments_as_marked_reads_them(self):
        cases = {
            "<!-->\n\nVisible alphaword.\n": ["Visible alphaword."],  # an empty comment hides nothing after it
            "<!--->\n\nVisible charlieword.\n": ["Visible charlieword."],
            "- <!-- hidden in item\n\n  still item foxtrotword\n\nAfter golfword.\n": ["After golfword."],
            "> <!-- quoted\n> hotelword\n\nAfter indiaword.\n": ["After indiaword."],
            "Real \\\\<!-- comment --> julietword.\n": ["Real \\ julietword."],  # the backslash is itself escaped
            "Write \\<!-- literally --> kiloword.\n": ["Write <!-- literally --> kiloword."],
        }
        for text, passages in cases.items():
            with self.subTest(text=text):
                self.assertEqual(self.scan(text)[3], passages)

    def test_tags_are_removed_only_where_marked_reads_a_tag(self):
        long = "x" * 5000
        cases = {
            # marked reads a quoted attribute value to its closing quote, > included, however long it is.
            'A <span title="x > y">visiblespan</span> here.': "A visiblespan here.",
            f'A <a href="https://example.invalid/{long}">long link</a> here.': "A long link here.",
            # The quote closes at "{{< ref ", and #x" is no attribute, so marked shows the opening tag as text.
            'Read <a href="{{< ref "#x" >}}">the guide</a> now.': 'Read <a href="{{< ref "#x" >}}">the guide now.',
            "A <span title='it's'>dontword</span> here.": "A <span title='it's'>dontword here.",
            'Text {{<glossary_tooltip text="node" >}} <br/>more': 'Text {{<glossary_tooltip text="node" >}} more',
        }
        for text, shown in cases.items():
            with self.subTest(text=text[:60]):
                self.assertEqual(module.plain_text(text, shown=True), shown)
        # In a raw HTML block marked hands the tags to the browser, which ends a tag at the first > outside a value,
        # so the same link shows }}"> before its label, and the block's words match the page.
        table = ('<table>\n  <tr>\n    <td><code>spec</code><br/><em><a href="{{< ref "#Spec" >}}">Spec</a></em></td>\n'
                 '    <td>spec defines x &amp; y.</td>\n  </tr>\n</table>\n')
        self.assertEqual([row[3] for row in module.file_passages(module.scan_markdown(table))], ['spec }}">Spec spec defines x & y.'])

    def test_unclosed_openers_cost_linear_time(self):
        # Each unclosed opener once scanned to the end of its block, so a file of them took seconds.
        def seconds(unit):
            para = "\n".join([(unit * 1200)[:9000]] * 2)
            text = "\n\n".join([para] * 14)
            start = time.perf_counter()
            module.file_passages(module.scan_markdown(text))
            return time.perf_counter() - start
        plain = seconds("a b c d ")
        for unit in ("a <!-- ", "a <pre>x", "\\\\<!-- "):
            with self.subTest(unit=unit):
                self.assertLess(seconds(unit), max(1.0, 8 * plain))

        # An HTML block that never closes was once searched again in full for each quoted fence line in it.
        def block_seconds(opener, line):
            text = opener + "\n" + "\n".join([line] * 30000) + "\n"
            start = time.perf_counter()
            module.file_passages(module.scan_markdown(text))
            return time.perf_counter() - start
        plain = block_seconds("Text", "plain line")
        for opener in ("<!--", "<?"):
            with self.subTest(opener=opener):
                self.assertLess(block_seconds(opener, "> ```"), max(1.0, 8 * plain))

    def test_long_quotes_cost_linear_time(self):
        # The setext check once rebuilt every quoted line of the block for each new line, so 8,000 quoted
        # lines took about 15 seconds, as prose or inside a quoted fence.
        cases = {
            "quoted paragraph": "\n".join("> word%d" % i for i in range(8000)),
            "quoted fence": "> ```\n" + "\n".join("> code%d" % i for i in range(8000)) + "\n> ```",
            "nested quoted fence": "> > ```\n" + "\n".join("> > c%d" % i for i in range(8000)) + "\n> > ```",
        }
        for name, text in cases.items():
            with self.subTest(name=name):
                start = time.perf_counter()
                module.file_passages(module.scan_markdown(text + "\n"))
                self.assertLess(time.perf_counter() - start, 2, name)


class SearchTests(BuildTests):
    def shards(self, out, data):
        return {p: json.loads((out / p).read_text(encoding="utf-8")) for p in data.get("outputs", {}).get("search", [])}

    def rows(self, out, data):
        """Every (path, row) in every shard."""
        return [(path, row) for shard in self.shards(out, data).values() for path, rows in shard["docs"] for row in rows]

    def test_headings_are_indexed_with_ordinal_level_text_and_line(self):
        self.write("docs/guide.md", "---\ntitle: G\n---\n# Guide\n\nText.\n\n```\n# not a heading\n```\n\n## Setup *steps*\n\nTwo\n---\n\n#\n\n### Last\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        [(name, shard)] = self.shards(out, data).items()
        self.assertRegex(name, r"^_viewer/search/index-0-[0-9a-f]{10}\.json$")
        self.assertEqual(data["outputs"]["search"], [name])
        self.assertEqual(shard["v"], 1)
        self.assertEqual(shard["docs"], [["docs/guide.md", [
            ["h", 4, 0, "Guide", 1],
            ["h", 12, 1, "Setup steps", 2],
            ["h", 14, 2, "Two", 2],
            ["h", 19, 4, "Last", 3],  # the empty heading is not indexed, but it keeps its ordinal
            ["p", 6, 0, "Text."],  # passages follow the headings; the fenced line and the underlined "Two" are not passages
        ]]])
        self.assertFalse(any(k == "refs" for k in data["outputs"]))

    def test_non_markdown_files_and_markdown_without_text_add_nothing(self):
        self.write("notes.txt", "# not markdown\n")
        self.write("data.csv", "# a,b\n1,2\n")
        self.write("code.md", "```\nonly code\n```\n\n    indented code\n\n<!-- a comment -->\n\n[ref]: https://example.invalid\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        self.assertNotIn("outputs", data)
        self.assertFalse((out / "_viewer/search").exists())

    def test_a_file_without_headings_is_searchable_by_its_text(self):
        self.write("plain.md", "Just text, no headings.\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        self.assertEqual(self.rows(out, data), [("plain.md", ["p", 1, -1, "Just text, no headings."])])

    def test_passages_are_paragraphs_list_items_and_table_rows_and_never_code(self):
        self.write("guide.md", "\n".join([
            "---", "description: Front matter is not a passage", "---",
            "Intro with a [link](other.md), ![an image](pic.png) and <b>bold</b> HTML &amp; an entity.",  # 4
            "",
            "# Title",  # 6
            "",
            "- First item, `code <kept>` and *emphasis*",  # 8
            "  continued on the next line",
            "- Second item",  # 10
            "",
            "> Quoted text<br>after a break",  # 12
            "",
            "| Name | Value |",  # 14
            "|------|-------|",
            "| Manager initials | One box |",  # 16
            "",
            "```mermaid",
            "graph TD",
            "  Diagram --> Secret",
            "```",
            "",
            "```python",
            "print('code secret')",
            "```",
            "",
            "    indented code secret",
            "",
            "Underlined heading",  # 29
            "------------------",
            "",
            "<!-- a comment that runs",
            "",
            "over two blocks -->Visible after the comment.",  # 34
            "",
            "[def]: https://example.invalid/defined",
            "",
            "Text with {{<glossary_tooltip text=\"node\" term_id=\"node\">}} shortcode.",  # 38
            "",
        ]))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        passages = [row for _, row in self.rows(out, data) if row[0] != "h"]
        self.assertEqual(passages, [
            ["p", 4, -1, "Intro with a link, and bold HTML & an entity."],
            ["p", 8, 0, "First item, code <kept> and emphasis continued on the next line"],
            ["p", 10, 0, "Second item"],
            ["p", 12, 0, "Quoted text after a break"],
            ["r", 14, 0, "Name | Value"],
            ["r", 16, 0, "Manager initials | One box"],
            ["p", 34, 1, "Visible after the comment."],
            ["p", 38, 1, 'Text with {{<glossary_tooltip text="node" term_id="node">}} shortcode.'],
        ])
        raw = "".join((out / p).read_text(encoding="utf-8") for p in data["outputs"]["search"])
        for secret in ("Diagram", "code secret", "Front matter", "example.invalid", "pic.png", "a comment"):
            self.assertNotIn(secret, raw)

    def test_fenced_code_inside_a_block_quote_or_list_item_is_never_indexed(self):
        self.write("quoted.md", "\n".join([
            "Before the quote.",
            "",
            "> ```mermaid",
            "> graph TD",
            ">   Alpha --> Quotediagramword",
            "> ```",
            "",
            "> Quoted prose stays.",
            ">",
            "> ```bash",
            "> # Not a heading",
            "> quotedcodeword --flag",
            "> ```",
            "",
            "- Item prose stays",
            "  ```python",
            "  listcodeword = 1",
            "  ```",
            "",
            "> ```",
            "> unclosedquoteword",
            "",
            "After the quote ends.",
            "",
        ]))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        rows = [row for _, row in self.rows(out, data)]
        self.assertEqual([r[3] for r in rows if r[0] == "p"],
                         ["Before the quote.", "Quoted prose stays.", "Item prose stays", "After the quote ends."])
        self.assertEqual([r for r in rows if r[0] == "h"], [])  # "# Not a heading" is code, not a heading
        raw = "".join((out / p).read_text(encoding="utf-8") for p in data["outputs"]["search"])
        for secret in ("Quotediagramword", "quotedcodeword", "listcodeword", "unclosedquoteword", "graph TD"):
            self.assertNotIn(secret, raw)

    def test_an_html_comment_opener_that_is_text_does_not_drop_the_rest_of_the_file(self):
        for name, body in {
            "codespan.md": "Start a comment with `<!--` in HTML.\n\nLater paragraph alphaword.\n\n- Item bravoword\n",
            "escaped.md": "Write \\<!-- literally.\n\nLater paragraph charlieword.\n",
            "middle.md": "Text then <!-- never closed\n\nLater paragraph deltaword.\n",
            "closed.md": "Keep <!-- hidden --> this echoword.\n\nLater paragraph foxtrotword.\n",
            "block.md": "<!--\nhiddenword\n\nstill hiddenword\n-->\n\nVisible golfword.\n",
        }.items():
            self.write(name, body)
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        text = " ".join(row[3] for _, row in self.rows(out, data))
        for word in ("alphaword", "bravoword", "charlieword", "deltaword", "echoword", "foxtrotword", "golfword"):
            self.assertIn(word, text)
        self.assertNotIn("hiddenword", text)
        self.assertNotIn("hidden -->", text)

    def test_script_style_and_pre_text_is_not_indexed(self):
        self.write("raw.md", "\n".join([
            "Before words.", "",
            "<script>", "window.pw = 10;", "", "pwnscripttext", "</script>", "",
            "<style>", "body{display:none}", "", "pwnstyletext", "</style>", "",
            "<pre>", "SecretPreCode", "", "more pre code", "</pre>", "",
            "Inline <script>evil()</script> removed.", "",
            "After words.", "",
        ]))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        passages = [row[3] for _, row in self.rows(out, data) if row[0] != "h"]
        self.assertEqual(passages, ["Before words.", "Inline removed.", "After words."])

    def test_a_passage_of_astral_characters_stays_within_the_viewers_length_limit(self):
        text = "\U00020000\U00020001 " * 170 + "kiloword\n\n| " + "\U00020000 " * 400 + "|\n"
        (self.repo / "astral.md").write_bytes(text.encode("utf-8"))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        rows = [row for _, row in self.rows(out, data)]
        self.assertGreater(len(rows), 2)
        self.assertTrue(all(len(r[3].encode("utf-16-le")) // 2 <= 600 for r in rows))

    def test_a_long_paragraph_is_split_and_a_long_row_is_cut(self):
        sentence = "This sentence is about forty characters. "
        self.write("long.md", sentence * 30 + "\n\n| " + "cell " * 200 + "|\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        rows = [row for _, row in self.rows(out, data)]
        paragraph = [r for r in rows if r[0] == "p"]
        self.assertGreater(len(paragraph), 2)
        self.assertTrue(all(len(r[3]) <= module.SEARCH_PASSAGE_CHARS for r in rows))
        self.assertTrue(all(r[3].endswith("characters.") for r in paragraph[:-1]))  # cut at a sentence end
        self.assertEqual(" ".join(r[3] for r in paragraph), (sentence * 30).strip())
        self.assertEqual([r[0] for r in rows if r[0] == "r"], ["r"])

    def test_a_passage_in_more_than_five_files_is_left_out_as_boilerplate(self):
        for i in range(6):
            self.write(f"many/{i}.md", f"# Page {i}\n\nUnique text {i}.\n\nCopyright the authors. All rights reserved.\n")
        for i in range(5):
            self.write(f"few/{i}.md", f"Shared note for five files.\n\nOwn {i}.\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        data = module.build(self.repo, out, stats=stats)
        texts = [row[3] for _, row in self.rows(out, data)]
        self.assertNotIn("Copyright the authors. All rights reserved.", texts)
        self.assertEqual(texts.count("Shared note for five files."), 5)
        self.assertIn("Unique text 3.", texts)
        self.assertEqual((stats["search"]["repeated"], stats["search"]["repeated_rows"]), (1, 6))
        self.assertIn("1 passage found in more than 5 files each", module.summary(data, search=stats["search"]))

    def test_a_size_cap_leaves_out_passages_before_headings(self):
        self.write("a.md", "# One\n\nFirst paragraph of text.\n\n## Two\n\nSecond paragraph of text.\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        with mock.patch.object(module, "SEARCH_FILE_BYTES", 80):
            data = module.build(self.repo, out, stats=stats)
        self.assertEqual([r[3] for _, r in self.rows(out, data)], ["One", "Two", "First paragraph of text."])
        self.assertEqual(stats["search"]["skipped"], [("a.md", "file limit")])
        self.assertIn("a.md: later text left out", module.summary(data, search=stats["search"]))

    def test_the_sample_answers_the_body_text_queries(self):
        # The demo's acceptance queries: each holds every word in one passage of the file named.
        root = Path(SCRIPT).parent.parent / "examples/initech"
        files = ["handbook/policies/tps-reports.md", "memos/from-bill-lumbergh/new-cover-sheets.md",
                 "projects/y2k-remediation/notes/runbook.md", "projects/rounding-incident/postmortem.md"]
        scans = {f: {**module.scan_markdown((root / f).read_text(encoding="utf-8")), "nul": False} for f in files}
        docs, _ = module.collect_search(scans, files)
        passages = {path: [r for r in rows if r[0] != "h"] for path, rows in docs}

        def holds(path, words, kind=None):
            return any(all(w in r[3].lower() for w in words) and (kind is None or r[0] == kind) for r in passages[path])

        self.assertTrue(holds("handbook/policies/tps-reports.md", ["manager", "initials"], "p"))
        self.assertTrue(holds("memos/from-bill-lumbergh/new-cover-sheets.md", ["manager", "initials"], "r"))
        self.assertTrue(holds("projects/y2k-remediation/notes/runbook.md", ["fractions", "of", "a", "cent", "missing"], "r"))
        self.assertTrue(holds("projects/rounding-incident/postmortem.md", ["fractions", "of", "a", "cent"], "p"))

    def test_excluded_hidden_symlinked_and_unpublished_files_contribute_nothing(self):
        self.write("README.md", "# Public Title\n")
        self.write("skip/secret.md", "# Excluded Secret\n\nBody text of the Secret.\n\n[back](../README.md)\n")  # exclude: skip/** in the test config
        self.write(".notes/hidden.md", "# Dotfolder Secret\n\nDotfolder body Secret.\n")
        self.write(".dot.md", "# Dotfile Secret\n")
        self.write(".github/notes.md", "# Workflow Secret\n")
        self.write("docs/ok.md", "# Visible Heading\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.write("untracked.md", "# Untracked Secret\n")  # never committed, so never published
        blob = subprocess.run(["git", "hash-object", "-w", "--stdin"], cwd=self.repo, input=b"README.md",
                              check=True, capture_output=True).stdout.decode().strip()
        run(self.repo, "update-index", "--add", "--cacheinfo", f"120000,{blob},link.md")
        data, out = self.build()
        rows = self.rows(out, data)
        self.assertEqual(sorted(p for p, _ in rows), ["README.md", "docs/ok.md"])
        raw = "".join((out / p).read_text(encoding="utf-8") for p in data["outputs"]["search"])
        for secret in ("Secret", "skip/", ".notes", ".dot", ".github", "untracked", "link.md"):
            self.assertNotIn(secret, raw)
        # With hidden files on, the dotfiles are published, so they are indexed. Excluded ones still are not.
        (self.repo / ".github/repo-pages.json").write_text(json.dumps({"includeHidden": True, "exclude": ["skip/**"]}))
        data, out = self.build()
        paths = {p for p, _ in self.rows(out, data)}
        self.assertIn(".dot.md", paths)
        self.assertNotIn("skip/secret.md", paths)

    def test_a_file_with_a_nul_byte_is_skipped(self):
        self.write("bin.md", "# Binary\x00Heading\n")
        self.write("ok.md", "# Fine\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        stats: dict = {}
        out = Path(self.tmp.name) / "site"
        data = module.build(self.repo, out, stats=stats)
        self.assertEqual([p for p, _ in self.rows(out, data)], ["ok.md"])
        self.assertEqual(stats["search"]["skipped"], [("bin.md", "not text")])

    def test_caps_leave_text_out_and_say_so_without_failing(self):
        self.write("a.md", "# One\n\n## Two\n\n## Three three three\n")
        self.write("b.md", "# Bee\n")
        self.write("c.md", "# See\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        with mock.patch.object(module, "SEARCH_FILE_BYTES", 40):
            data = module.build(self.repo, out, stats=stats)
        self.assertEqual([(p, r[3]) for p, r in self.rows(out, data)], [("a.md", "One"), ("a.md", "Two"), ("b.md", "Bee"), ("c.md", "See")])
        self.assertEqual(stats["search"]["skipped"], [("a.md", "file limit")])
        stats = {}
        with mock.patch.object(module, "SEARCH_SITE_BYTES", 47):
            data = module.build(self.repo, out, stats=stats)
        self.assertEqual([p for p, _ in self.rows(out, data)], ["a.md", "a.md"])
        self.assertEqual(stats["search"]["skipped"], [("a.md", "site limit"), ("b.md", "site limit"), ("c.md", "site limit")])
        with mock.patch.object(module, "SEARCH_HEADING_CHARS", 3):
            data = module.build(self.repo, out)
        self.assertEqual(self.rows(out, data)[2][1][3], "Thr")

    def test_budgets_count_bytes_and_headings(self):
        # Multi-byte text: 20 two-byte letters is 40 bytes, so it must not fit a 50 byte file budget twice.
        (self.repo / "a.md").write_bytes(("# " + "é" * 20 + "\n\n## " + "é" * 20 + "\n").encode("utf-8"))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        with mock.patch.object(module, "SEARCH_FILE_BYTES", 70):
            data = module.build(self.repo, out, stats=stats)
        self.assertEqual(len(self.rows(out, data)), 1)
        self.assertEqual(stats["search"]["skipped"], [("a.md", "file limit")])

    def test_one_file_of_many_headings_makes_a_bounded_shard(self):
        self.write("a.md", "".join("# x\n" for _ in range(100_000)))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        data = module.build(self.repo, out, stats=stats)
        self.assertEqual(len(self.rows(out, data)), module.SEARCH_FILE_HEADINGS)
        self.assertEqual(stats["search"]["skipped"], [("a.md", "heading limit")])
        [name] = data["outputs"]["search"]
        self.assertLess((out / name).stat().st_size, module.SEARCH_FILE_BYTES + 1000)

    def test_never_more_shards_than_the_viewer_reads(self):
        for i in range(6):
            self.write(f"d{i}.md", f"# Heading number {i}\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        with mock.patch.object(module, "SEARCH_SHARD_BYTES", 60), mock.patch.object(module, "SEARCH_MAX_SHARDS", 4):
            data = module.build(self.repo, out, stats=stats)
        self.assertEqual(len(data["outputs"]["search"]), 4)
        self.assertEqual([p for p, _ in self.rows(out, data)], ["d0.md", "d1.md", "d2.md", "d3.md"])
        self.assertEqual(stats["search"]["skipped"], [("d4.md", "shard limit"), ("d5.md", "shard limit")])
        self.assertEqual((stats["search"]["files"], stats["search"]["shards"]), (4, 4))
        self.assertIn("d4.md: left out, the index is over", module.summary(data, search=stats["search"]))
        # The viewer's own limit on the list is the generator's limit.
        viewer = (Path(SCRIPT).parent.parent / "viewer/index.html").read_text(encoding="utf-8")
        self.assertIn(f"v.slice(0, {module.SEARCH_MAX_SHARDS})", viewer)

    def test_a_symlink_where_the_index_has_a_file_is_left_out(self):
        self.write("public.md", "# Public Heading\n")
        self.write("skip/secret.md", "# Secret Heading\n")
        self.write("real.md", "# Real Heading\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        (self.repo / "public.md").unlink()
        try:
            os.symlink(self.repo / "skip/secret.md", self.repo / "public.md")
        except (OSError, NotImplementedError):
            self.skipTest("symlinks cannot be made here")
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        data = module.build(self.repo, out, stats=stats)
        self.assertEqual([f["path"] for f in data["files"]], ["real.md"])
        self.assertEqual(stats["redirected"], ["public.md"])
        self.assertFalse((out / "public.md").exists())
        raw = "".join((out / p).read_text(encoding="utf-8") for p in data["outputs"]["search"])
        self.assertNotIn("Secret", raw)
        self.assertIn("1 tracked file not published", module.summary(data, redirected=stats["redirected"]))

    def test_a_symlinked_folder_is_left_out_too(self):
        self.write("docs/a.md", "# Docs Heading\n")
        self.write("skip/b.md", "# Hidden Heading\n")
        self.write("skip/docs/a.md", "# Hidden Heading\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        import shutil
        shutil.rmtree(self.repo / "docs")
        try:
            os.symlink(self.repo / "skip/docs", self.repo / "docs", target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("symlinks cannot be made here")
        data, out = self.build()
        self.assertEqual([f["path"] for f in data["files"]], [])
        self.assertFalse((out / "docs").exists())

    def test_a_byte_order_mark_does_not_hide_front_matter(self):
        (self.repo / "a.md").write_bytes("\ufeff---\ndescription: With a mark\n---\n# Title\n".encode("utf-8"))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        self.assertEqual(self.file(data, "a.md")[0]["description"], "With a mark")
        self.assertEqual(self.rows(out, data)[0][1][1], 4)

    def test_shards_split_at_the_size_limit_and_hold_each_path_once(self):
        for i in range(6):
            self.write(f"d{i}.md", f"# Heading number {i}\n\n## Another {i}\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        with mock.patch.object(module, "SEARCH_SHARD_BYTES", 120):
            data, out = self.build()
        names = data["outputs"]["search"]
        self.assertGreater(len(names), 1)
        paths = [p for shard in self.shards(out, data).values() for p, _ in shard["docs"]]
        self.assertEqual(paths, [f"d{i}.md" for i in range(6)])
        self.assertEqual([n.split("-")[1] for n in names], [str(i) for i in range(len(names))])

    def test_shard_names_follow_the_content(self):
        self.write("a.md", "# One\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        first, _ = self.build()
        again, _ = self.build()
        self.assertEqual(first["outputs"]["search"], again["outputs"]["search"])
        self.write("a.md", "# One changed\n")
        commit(self.repo, "Edit", "Ann", "2026-01-02T10:00:00Z")
        changed, _ = self.build()
        self.assertNotEqual(first["outputs"]["search"], changed["outputs"]["search"])

    def test_outputs_lists_refs_and_search_together(self):
        self.write("a.md", "# A\n\n[b](b.md)\n")
        self.write("b.md", "# B\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        self.assertEqual(data["outputs"]["refs"], "_viewer/refs.json")
        self.assertIsInstance(data["outputs"]["search"], list)
        self.assertTrue((out / "_viewer/refs.json").exists())

    def search_site(self, setting):
        """A site with headings and links, built with "search" set to setting, or absent when setting is None."""
        self.write("a.md", "# Alpha heading\n\n[b](b.md)\n")
        self.write("b.md", "# Beta heading\n")
        if setting is not None:
            self.write(".github/repo-pages.json", json.dumps({"search": setting}))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        return self.build()

    def test_search_false_writes_no_index_and_leaves_the_rest_alone(self):
        on, _ = self.search_site(None)
        self.write(".github/repo-pages.json", json.dumps({"search": False}))
        commit(self.repo, "Turn search off", "Ann", "2026-01-02T10:00:00Z")
        off, off_out = self.build()
        self.assertFalse((off_out / "_viewer/search").exists())
        self.assertNotIn("search", off["outputs"])
        self.assertEqual(off["outputs"]["refs"], "_viewer/refs.json")
        self.assertTrue((off_out / "_viewer/refs.json").exists())
        self.assertEqual([f["path"] for f in off["files"]], [f["path"] for f in on["files"]])

    def test_search_false_with_no_links_has_no_outputs_at_all(self):
        self.write("a.md", "# Alpha heading\n")
        self.write(".github/repo-pages.json", json.dumps({"search": False}))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        self.assertNotIn("outputs", data)
        self.assertFalse((out / "_viewer/search").exists())

    def test_search_true_and_absent_build_the_same_index(self):
        absent, _ = self.search_site(None)
        self.write(".github/repo-pages.json", json.dumps({"search": True}))
        commit(self.repo, "Say true", "Ann", "2026-01-02T10:00:00Z")
        true, out = self.build()
        self.assertEqual(absent["outputs"]["search"], true["outputs"]["search"])
        self.assertTrue(all((out / p).exists() for p in true["outputs"]["search"]))

    def test_search_must_be_true_or_false(self):
        self.write("a.md", "# Alpha heading\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        for value in ("false", "true", 0, None, ["a"]):
            with self.subTest(value=value):
                self.write(".github/repo-pages.json", json.dumps({"search": value}))
                with self.assertRaises(SystemExit) as caught:
                    self.build()
                self.assertIn('"search" must be true or false', str(caught.exception))

    def test_the_summary_and_log_say_the_index_is_off(self):
        self.search_site(False)
        out = str(Path(self.tmp.name) / "site")
        step = Path(self.tmp.name) / "summary.md"
        err = io.StringIO()
        with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": str(step)}), contextlib.redirect_stderr(err):
            module.main(["--repo", str(self.repo), "--out", out])
        text = step.read_text(encoding="utf-8")
        self.assertIn('Search index: off, because the site\'s settings set "search" to false.', text)
        self.assertIn('Search index: off, because the site\'s settings set "search" to false.', err.getvalue())
        for words in ("0 headings", "not fully searchable", "under _viewer/search/"):
            self.assertNotIn(words, text + err.getvalue())

    def test_hostile_heading_text_stays_text_and_bounded(self):
        self.write("a.md", "# <img src=x onerror=alert(1)>\n\n# " + "x" * 5000 + "\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out = self.build()
        rows = self.rows(out, data)
        self.assertEqual(len(rows), 1)  # the tag is stripped, and the long one is cut
        self.assertEqual(len(rows[0][1][3]), module.SEARCH_HEADING_CHARS)

    def test_summary_reports_the_index_and_what_it_left_out(self):
        data = {"files": [{"path": "a.md"}], "commits": []}
        search = {"files": 2, "headings": 9, "chars": 80, "shards": 1, "bytes": 2048,
                  "skipped": [("a<b>.md", "file limit")]}
        text = module.summary(data, search=search)
        self.assertIn("Search index: 9 headings and 0 passages from 2 Markdown files, 1 shard, 2.0 KB under _viewer/search/", text)
        self.assertIn("a&lt;b&gt;.md: later text left out", text)
        self.assertIn("leaving code blocks out", text)
        self.assertIn("9 headings and 40 passages", module.summary(data, search={**search, "passages": 40}))
        self.assertNotIn("Search index", module.summary(data))
        many = {**search, "skipped": [(f"f{i}.md", "site limit") for i in range(25)]}
        self.assertIn("... and 5 more", module.summary(data, search=many))


class MermaidCopyTests(BuildTests):
    """The 3.07 MB Mermaid library and its license go only into a site with a published diagram."""

    LIBRARY = "_viewer/vendor/mermaid-1.0.0.tiny.js"
    LICENSE = "_viewer/vendor/LICENSE-mermaid"
    NOTICES = "_viewer/vendor/THIRD_PARTY_NOTICES-mermaid"
    DIAGRAM = "```mermaid\ngraph TD\n  A --> B\n```\n"

    def setUp(self):
        super().setUp()
        (self.repo / ".github/site/vendor/mermaid-1.0.0.tiny.js").write_text("// mermaid")
        (self.repo / ".github/site/vendor/LICENSE-mermaid").write_text("MIT")
        (self.repo / ".github/site/vendor/THIRD_PARTY_NOTICES-mermaid").write_text("notices")

    def build_with_stats(self):
        out = Path(self.tmp.name) / "site"
        stats: dict = {}
        data = module.build(self.repo, out, stats=stats)
        return data, out, stats

    def assert_copied(self, files=1):
        data, out, stats = self.build_with_stats()
        self.assertEqual(stats["mermaid"], {"files": files, "library": True, "copied": True})
        self.assertTrue((out / self.LIBRARY).exists())
        self.assertTrue((out / self.LICENSE).exists())  # the license travels with the library
        self.assertTrue((out / self.NOTICES).exists())  # and so does the upstream notice for the code it bundles
        self.assertTrue((out / "_viewer/vendor/lib.js").exists())
        noun = "file holds" if files == 1 else "files hold"
        self.assertIn(f"Mermaid library copied: {files} published Markdown {noun} diagrams.",
                      module.summary(data, mermaid=stats["mermaid"]))
        return out

    def assert_not_copied(self):
        data, out, stats = self.build_with_stats()
        self.assertEqual(stats["mermaid"], {"files": 0, "library": True, "copied": False})
        self.assertFalse((out / self.LIBRARY).exists())
        self.assertFalse((out / self.LICENSE).exists())
        self.assertFalse((out / self.NOTICES).exists())
        self.assertTrue((out / "_viewer/vendor/lib.js").exists())  # the other libraries are still copied
        self.assertIn("Mermaid library not copied: no diagrams.", module.summary(data, mermaid=stats["mermaid"]))
        return out

    def test_a_backtick_fence_copies_the_library(self):
        self.write("a.md", "# A\n\n" + self.DIAGRAM)
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied()

    def test_a_tilde_fence_copies_the_library(self):
        self.write("a.md", "~~~ mermaid\ngraph TD\n~~~\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied()

    def test_a_fence_indented_up_to_three_spaces_counts(self):
        for n in (1, 2, 3):
            with self.subTest(indent=n):
                self.write("a.md", " " * n + self.DIAGRAM)
                commit(self.repo, f"Indent {n}", "Ann", f"2026-01-0{n}T10:00:00Z")
                self.assert_copied()

    def test_a_fence_in_a_list_item_or_block_quote_counts(self):
        self.write("a.md", "- Step one\n\n  ```mermaid\n  graph TD\n  ```\n")
        self.write("b.markdown", "> ~~~mermaid\n> graph TD\n> ~~~\n")
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied(files=2)

    def test_no_fence_leaves_the_library_out(self):
        self.write("a.md", "# A\n\nThe word mermaid, and `mermaid` in code.\n\n```js\nx\n```\n\n```mermaidx\nx\n```\n")
        self.write("chart.mmd", "graph TD\n  A --> B\n")  # only Markdown files are drawn
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_not_copied()

    def test_a_viewer_with_the_library_but_a_missing_notice_stops_the_build(self):
        # A site gets all three files or none, so a diagram with an incomplete viewer is an error, not a half copy.
        self.write("a.md", self.DIAGRAM)
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        for name in ("LICENSE-mermaid", "THIRD_PARTY_NOTICES-mermaid"):
            vendor_file = self.repo / ".github/site/vendor" / name
            kept = vendor_file.read_text()
            vendor_file.unlink()
            with self.subTest(missing=name), self.assertRaises(SystemExit) as caught:
                self.build_with_stats()
            self.assertIn(name, str(caught.exception))
            vendor_file.write_text(kept)

    def test_a_fence_indented_four_spaces_still_copies(self):
        # It is code to marked, but the copy test is loose on purpose: a false yes costs only bytes.
        self.write("a.md", "Intro.\n\n    " + self.DIAGRAM.replace("\n", "\n    "))
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied()

    def test_a_fence_after_a_list_marker_fence_still_counts(self):
        # A fence that opens on a list marker line confuses the scan's fence state, so the copy does not use it.
        self.write("a.md", "- ```js\n  x\n  ```\n\nText.\n\n" + self.DIAGRAM)
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied()

    def test_the_loose_fence_test_finds_every_drawn_form(self):
        drawn = ["```mermaid", "~~~mermaid", "~~~~ mermaid", "````mermaid", "```mermaid title", " ```mermaid",
                 "   ```mermaid", "    ```mermaid", "\t```mermaid", "- ```mermaid", "* ~~~mermaid", "+ ```mermaid",
                 "1. ```mermaid", "1) ```mermaid", "> ```mermaid", "> - ```Mermaid", "```MERMAID"]
        for line in drawn:
            self.assertTrue(module.MERMAID_FENCE_LOOSE.search("Intro\n" + line + "\nx\n```\n"), line)
        for line in ["```mermaidx", "``` js mermaid", "Use `mermaid` here.", "mermaid", "```", "text ```mermaid"]:
            self.assertFalse(module.MERMAID_FENCE_LOOSE.search(line + "\n"), line)
        # The viewer also draws a fence on a first line that starts with a byte-order mark, and raw HTML code blocks.
        self.assertTrue(module.MERMAID_FENCE_LOOSE.search("﻿```mermaid\nflowchart TD\n```\n"))
        for html in ['<pre><code class="language-mermaid">graph TD; A-->B</code></pre>', "<pre><code class='x language-mermaid'>", '<PRE><CODE CLASS="language-mermaid">']:
            self.assertTrue(module.MERMAID_FENCE_LOOSE.search("Intro\n\n" + html + "\n"), html)
        self.assertFalse(module.MERMAID_FENCE_LOOSE.search('<pre><code class="language-js">mermaid</code></pre>\n'))

    def test_a_fence_after_a_byte_order_mark_copies_the_library(self):
        (self.repo / "a.md").write_bytes(("﻿" + self.DIAGRAM).encode("utf-8"))  # written as bytes, the platform's codec may lack the mark
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied()

    def test_a_raw_html_mermaid_code_block_copies_the_library(self):
        self.write("a.md", '# A\n\n<pre><code class="language-mermaid">graph TD; A-->B</code></pre>\n')
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.assert_copied()

    def test_a_fence_in_an_excluded_hidden_or_unpublished_file_does_not_count(self):
        self.write("a.md", "# A\n")
        self.write("skip/excluded.md", self.DIAGRAM)  # excluded by the config
        self.write(".notes/hidden.md", self.DIAGRAM)  # a hidden folder
        self.write(".github/docs.md", self.DIAGRAM)  # excluded by default
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        self.write("draft.md", self.DIAGRAM)  # in the working tree, never committed
        self.assert_not_copied()

    def test_a_viewer_without_mermaid_says_nothing(self):
        for name in ("mermaid-1.0.0.tiny.js", "LICENSE-mermaid", "THIRD_PARTY_NOTICES-mermaid"):
            (self.repo / ".github/site/vendor" / name).unlink()
        self.write("a.md", self.DIAGRAM)
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        data, out, stats = self.build_with_stats()
        self.assertEqual(stats["mermaid"], {"files": 1, "library": False, "copied": False})
        self.assertTrue((out / "_viewer/vendor/lib.js").exists())
        self.assertNotIn("Mermaid", module.summary(data, mermaid=stats["mermaid"]))

    def test_the_run_prints_and_summarizes_the_choice(self):
        self.write("a.md", self.DIAGRAM)
        commit(self.repo, "Add", "Ann", "2026-01-01T10:00:00Z")
        argv = ["--repo", str(self.repo), "--out", str(Path(self.tmp.name) / "site")]
        step = Path(self.tmp.name) / "summary.md"
        err = io.StringIO()
        with mock.patch.dict(os.environ, {"GITHUB_STEP_SUMMARY": str(step)}), contextlib.redirect_stderr(err):
            module.main(argv)
        self.assertIn("Mermaid library copied: 1 published Markdown file holds diagrams.", err.getvalue())
        self.assertIn("Mermaid library copied: 1 published Markdown file holds diagrams.", step.read_text(encoding="utf-8"))
        self.write("a.md", "# No diagram\n")
        commit(self.repo, "Edit", "Ann", "2026-01-02T10:00:00Z")
        err = io.StringIO()
        with mock.patch.dict(os.environ, {}, clear=False), contextlib.redirect_stderr(err):
            os.environ.pop("GITHUB_STEP_SUMMARY", None)
            module.main(argv)
        self.assertIn("Mermaid library not copied: no diagrams.", err.getvalue())


if __name__ == "__main__":
    unittest.main()
