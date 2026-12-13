"""Compare the docs' reference tables with the code they describe.

  python tests/docs_compare.py

It checks three things, prints every difference, and exits 1 if there is any:
  1. The action-input table in README.md against the inputs in action.yml: names and defaults.
  2. The example repo-pages.json in README.md against CONFIG_TYPES in generator/build_site.py:
     the same keys, each value of the documented type, and a config the generator accepts.
     The config paragraph in docs/architecture.md must name every key too.
  3. The two settings tables in docs/settings-spec.md against KEYS and PREF_SPEC in
     viewer/index.html. Every storage key in the settings table is in KEYS, and every PREF_SPEC key
     has a row. A row for a PREF_SPEC key says "Toggle" for a true-or-false setting, or the number
     of options its list allows, and its bold value sits where the default sits in that list.
     The storage table lists exactly the keys in KEYS.
Each table must be found and must have rows, so a reworded heading cannot make the check pass
by finding nothing. It uses only the Python standard library.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generator"))
import build_site as bs  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
failures: list[str] = []


def expect(ok: bool, what: str) -> None:
    if not ok:
        failures.append(what)


def read(rel: str) -> str:
    return (ROOT / rel).read_bytes().decode("utf-8").replace("\r\n", "\n")


def table(text: str, header: str, where: str) -> list[list[str]]:
    """The rows of the Markdown table whose header line starts with header, as lists of cells."""
    lines = text.split("\n")
    start = next((i for i, line in enumerate(lines) if line.startswith(header)), None)
    if start is None:
        failures.append(f"{where}: no table with the header {header!r}")
        return []
    rows = []
    for line in lines[start + 2:]:
        if not line.startswith("|"):
            break
        rows.append([c.strip() for c in line.strip().strip("|").split("|")])
    if not rows:
        failures.append(f"{where}: the table {header!r} has no rows")
    return rows


def ticked(cell: str) -> list[str]:
    return re.findall(r"`([^`]+)`", cell)


# ── 1. Action inputs ──

readme = read("README.md")
action = read("action.yml")
block = re.search(r"^inputs:\n((?:[ \t]+.*\n|\n)+)", action, re.M)
code_inputs: dict[str, str] = {}
if block:
    name = None
    for line in block.group(1).split("\n"):
        m = re.match(r"^  ([\w-]+):\s*$", line)
        if m:
            name = m.group(1)
            code_inputs[name] = ""
            continue
        m = re.match(r"^    default:\s*(.*)$", line)
        if m and name:
            code_inputs[name] = m.group(1).strip().strip("'\"")
expect(bool(code_inputs), "action.yml: found no inputs")


def plain_default(value: str) -> str:
    """action.yml writes ${{ github.token }} where the README writes github.token."""
    m = re.fullmatch(r"\$\{\{\s*(.+?)\s*\}\}", value)
    return m.group(1) if m else value


doc_inputs = {}
for row in table(readme, "| Input | Default |", "README.md"):
    names, defaults = ticked(row[0]), ticked(row[1])
    expect(len(names) == 1, f"README.md input row {row[0]!r} does not hold one input name in backticks")
    if names:
        doc_inputs[names[0]] = defaults[0] if defaults else row[1]
for name in sorted(set(code_inputs) - set(doc_inputs)):
    failures.append(f"README.md input table: action.yml has the input {name!r}, but the table does not")
for name in sorted(set(doc_inputs) - set(code_inputs)):
    failures.append(f"README.md input table: {name!r} is not an input in action.yml")
for name in sorted(set(doc_inputs) & set(code_inputs)):
    want = plain_default(code_inputs[name])
    expect(doc_inputs[name] == want, f"README.md input table: {name!r} defaults to {doc_inputs[name]!r}, but action.yml says {want!r}")


# ── 2. Config keys ──

example = None
for m in re.finditer(r"```json\n(.*?)\n```", readme, re.S):
    try:
        candidate = json.loads(m.group(1))
    except json.JSONDecodeError:
        continue
    if isinstance(candidate, dict) and "exclude" in candidate:
        example = candidate
        break
if example is None:
    failures.append("README.md: found no example repo-pages.json, a JSON block with an exclude key")
else:
    for key in sorted(set(bs.CONFIG_TYPES) - set(example)):
        failures.append(f"README.md example config: CONFIG_TYPES has the key {key!r}, but the example does not")
    for key in sorted(set(example) - set(bs.CONFIG_TYPES)):
        failures.append(f"README.md example config: {key!r} is not in CONFIG_TYPES, so the generator ignores it")
    try:
        bs.check_config(example, "README.md example config")
    except SystemExit as error:
        failures.append(str(error))

architecture = read("docs/architecture.md")
para = next((p for p in architecture.split("\n\n") if p.startswith("The generator reads its config from")), None)
if para is None:
    failures.append("docs/architecture.md: no paragraph starts with 'The generator reads its config from'")
else:
    named = set(ticked(para))
    for key in bs.CONFIG_TYPES:
        expect(key in named, f"docs/architecture.md config paragraph: it does not name the key {key!r}")


# ── 3. Reader settings ──

viewer = read("viewer/index.html")


def js_object(name: str) -> str:
    m = re.search(r"^const " + name + r" = \{(.*?)^\};", viewer, re.S | re.M)
    if not m:
        failures.append(f"viewer/index.html: found no 'const {name} = {{' block")
        return ""
    return re.sub(r"//[^\n]*", "", m.group(1))


KEYS = dict(re.findall(r"(\w+):\s*\"([^\"]+)\"", js_object("KEYS")))
expect(bool(KEYS), "viewer/index.html: KEYS has no entries")
consts = {n: json.loads(v) for n, v in re.findall(r"^const (\w+) = (\[[^\]\n]*\]);", viewer, re.M)}
spec_body = js_object("PREF_SPEC")
PREF = {}  # storage key: (allowed values or "bool" or None, default)
for name, key_name, valid, default in re.findall(
        r"(\w+):\s*\[KEYS\.(\w+),\s*(isBool|oneOf\((?:\[[^\]]*\]|\w+)\)|v =>[^,]*),\s*([^\]\n]+?)\]", spec_body):
    if key_name not in KEYS:
        failures.append(f"viewer/index.html: PREF_SPEC.{name} uses KEYS.{key_name}, which KEYS does not have")
        continue
    if valid == "isBool":
        allowed = "bool"
    elif valid.startswith("oneOf("):
        inner = valid[len("oneOf("):-1]
        allowed = json.loads(inner) if inner.startswith("[") else consts.get(inner)
        if allowed is None:
            failures.append(f"viewer/index.html: PREF_SPEC.{name} uses {inner}, which is not a constant list this check can read")
    else:
        allowed = None  # a range test; its row still needs a bold default
    PREF[KEYS[key_name]] = (allowed, json.loads(default))
expect(len(PREF) == spec_body.count("KEYS."), f"viewer/index.html: read {len(PREF)} PREF_SPEC entries, but it names KEYS {spec_body.count('KEYS.')} times")

spec = read("docs/settings-spec.md")
rows = table(spec, "| Section | Setting | Control | Values | Key |", "docs/settings-spec.md")
in_table = set()
for section, setting, control, values, key_cell in rows:
    keys = ticked(key_cell)
    where = f"docs/settings-spec.md settings table, {setting!r}"
    if len(keys) != 1:
        failures.append(f"{where}: the Key column does not hold one key in backticks")
        continue
    key = keys[0]
    in_table.add(key)
    if key not in KEYS.values():
        failures.append(f"{where}: {key} is not in KEYS")
    if key not in PREF:
        continue  # a key the doc footer sets, with its own validation outside PREF_SPEC
    allowed, default = PREF[key]
    items = [v.strip() for v in values.split(",")]
    bold = [i for i, v in enumerate(items) if v.startswith("**") and v.endswith("**")]
    if len(bold) != 1:
        failures.append(f"{where}: the Values column has {len(bold)} bold defaults, not 1")
        continue
    if allowed == "bool":
        expect(control == "Toggle", f"{where}: {key} is true or false in PREF_SPEC, but the Control column says {control!r}")
        shown = items[bold[0]].strip("*")
        expect(shown == ("On" if default else "Off"), f"{where}: the bold default is {shown!r}, but PREF_SPEC's default is {json.dumps(default)}")
    elif isinstance(allowed, list):
        m = re.match(r"(\d+) options", control)
        expect(bool(m) and int(m.group(1)) == len(allowed), f"{where}: the Control column says {control!r}, but PREF_SPEC allows {len(allowed)} values")
        expect(len(items) == len(allowed), f"{where}: the Values column lists {len(items)} values, but PREF_SPEC allows {len(allowed)}")
        if default in allowed:
            expect(bold[0] == allowed.index(default), f"{where}: the bold value is number {bold[0] + 1}, but PREF_SPEC's default {json.dumps(default)} is number {allowed.index(default) + 1}")
    else:
        shown = re.sub(r"[^\d.]", "", items[bold[0]])
        expect(shown == str(default), f"{where}: the bold default is {items[bold[0]]!r}, but PREF_SPEC's default is {json.dumps(default)}")
for key in sorted(set(PREF) - in_table):
    failures.append(f"docs/settings-spec.md settings table: PREF_SPEC has {key}, but the table has no row for it")

stored = set()
for cells in table(spec, "| Keys | Holds |", "docs/settings-spec.md"):
    stored.update(ticked(cells[0]))
for key in sorted(set(KEYS.values()) - stored):
    failures.append(f"docs/settings-spec.md storage table: KEYS has {key}, but the table does not list it")
for key in sorted(stored - set(KEYS.values())):
    failures.append(f"docs/settings-spec.md storage table: {key} is not in KEYS")


for f in failures:
    print(f"FAIL: {f}")
counts = f"{len(code_inputs)} inputs, {len(bs.CONFIG_TYPES)} config keys, {len(KEYS)} storage keys, {len(PREF)} settings"
print(f"docs compare: {len(failures)} problem(s)" if failures else f"docs compare: all passed ({counts})")
sys.exit(1 if failures else 0)
