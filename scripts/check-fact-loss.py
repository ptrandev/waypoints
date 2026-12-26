#!/usr/bin/env python3
"""Report facts that a rewrite dropped.

It reads your data folder. The linter in scripts/lint-notes.py checks the shape of a file. It cannot see a fact that went
missing. This script can. It compares each changed markdown file at a git ref against the
working tree, and reports the fact tokens that no file in the same folder carries any more.

Folder scope is deliberate. A note that splits into siblings moves facts between files in the
same folder, and that is not a loss.

    python3 scripts/check-fact-loss.py [ref]     # ref defaults to HEAD

Exit code 1 when it finds a candidate loss. Read each one. A reformatted number, for example
"¥10–17" written as "¥10 to ¥17", is noise. A missing coordinate, URL, place id, or Chinese
name is real.
"""

import os
import re
import subprocess
import sys
from pathlib import Path

from tripdata import DATA

# High-precision first. A loss in these classes is almost always real.
PATTERNS = {
    "url": re.compile(r"https?://[^\s)\]<>\"']+"),
    # No leading sign or digit, so "30.5845-30.5920" does not read as a negative number.
    "coord": re.compile(r"(?<![\d.\-])\d{1,3}\.\d{4,}"),
    "place id": re.compile(r"`([a-z]{2,}-[a-z0-9-]{3,})`"),
    "local name": re.compile(r"[一-鿿]{2,}"),
    # A dollar sign may be escaped as \$ in markdown, so allow the backslash.
    "money": re.compile(r"(?:C\\?\$|\\?\$|¥|€)\s?\d[\d,.]*"),
}


def tokens(text):
    text = text.replace("\\$", "$")
    # A range such as "30.5845-30.5920" holds two numbers, not one negative number.
    text = re.sub(r"(?<=\d)[-–](?=\d)", " ", text)
    found = {}
    for name, pattern in PATTERNS.items():
        found[name] = {hit.strip().rstrip(".,;:") for hit in pattern.findall(text)}
    return found


def scope_root(path):
    """The tree a fact may move within: one trip, or the repo when the file is outside a trip."""
    parts = Path(path).parts
    if len(parts) >= 2 and parts[0] == "trips":
        return Path(parts[0], parts[1])
    return Path(".")


def scope_text(root, cache={}):
    key = str(root)
    if key not in cache:
        cache[key] = "\n".join(
            p.read_text(encoding="utf-8", errors="ignore") for p in sorted(root.rglob("*.md"))
        )
    return cache[key]


def main():
    ref = sys.argv[1] if len(sys.argv) > 1 else "HEAD"
    os.chdir(DATA)     # the data folder can sit inside a larger repository
    changed = subprocess.run(
        ["git", "diff", "--name-only", "--relative", ref, "--", "*.md"], capture_output=True, text=True
    ).stdout.split()

    total = 0
    for path in sorted(changed):
        old = subprocess.run(["git", "show", f"{ref}:./{path}"], capture_output=True, text=True)
        if old.returncode:
            continue
        # Compare against the whole trip, not one folder. A restructure moves a fact between
        # folders, and a folder-scoped check reads that move as a loss, or misses a real loss
        # when the file itself is gone.
        after_text = scope_text(scope_root(path))
        before, after = tokens(old.stdout), tokens(after_text)
        gone_file = not Path(path).exists()
        lost = {}
        for name in PATTERNS:
            gone = before[name] - after[name]
            if name in ("local name", "place id"):
                # A short name inside a longer retained name is not lost.
                kept = "\n".join(after[name])
                gone = {g for g in gone if g not in kept}
            lost[name] = sorted(gone)
        if not any(lost.values()):
            continue
        where = f"{path} (file is gone)" if gone_file else path
        print(f"\n{where}")
        for name, items in lost.items():
            if items:
                total += len(items)
                shown = ", ".join(items[:12])
                more = f" ... and {len(items) - 12} more" if len(items) > 12 else ""
                print(f"  - {name}: {shown}{more}")

    scope = "its trip" if changed else "the repo"
    print(f"\n{len(changed)} files compared against {ref}, each across {scope}. "
          f"{total} candidate losses.")
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main())
