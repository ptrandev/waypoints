#!/usr/bin/env python3
"""Refuse a commit to this repo that holds something private.

This repo is public, and your data is not. The git hook in hooks/ runs this script before each commit.
It reads the staged files, and looks for:

- a file from a private folder, or a settings file
- a name from your data folder: each person in `profile/`, each trip id, and each line of
  `private-words.txt`, a list that you can write for anything else
- a key or a token

    python3 scripts/check-public.py          # the staged files
    python3 scripts/check-public.py --all    # every file in this repo
"""

import os
import re
import subprocess
import sys

from tripdata import DATA, ROOT

PRIVATE_PATHS = re.compile(r"^(data|\.live)(/|$)|(^|/)\.env(\.(?!example$).*)?$")
# The copyright line names the author on purpose.
MAY_NAME_PEOPLE = {"LICENSE"}
KEYS = re.compile(r"sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[0-9A-Z]{16}|"
                  r"AIza[\w-]{30,}|xox[abprs]-[\w-]{10,}|\b\d{8,10}:[\w-]{35}\b|tskey-[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY")


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, check=True).stdout


def private_words():
    """The demo is public, so its names are not private."""
    if DATA == ROOT / "demo" or not DATA.exists():
        return set()
    people = {p.name for p in (DATA / "profile").glob("*") if p.is_dir()}
    trips = {p.name for p in (DATA / "trips").glob("*") if p.is_dir()}
    extra = DATA / "private-words.txt"
    lines = extra.read_text().splitlines() if extra.exists() else []
    return people | trips | {line.strip() for line in lines if line.strip() and not line.startswith("#")}


def is_private(path):
    """A data folder can sit in this repo under another name than data/."""
    in_data = DATA != ROOT / "demo" and (ROOT / path).is_relative_to(DATA)
    return in_data or PRIVATE_PATHS.search(path)


def problems_in(path, text, words):
    if is_private(path):
        return [f"{path}: this file is private"]
    problems = [f"{path}: it holds a key or a token"] if KEYS.search(text) else []
    if path not in MAY_NAME_PEOPLE:
        problems += [f"{path}: it holds the private word {word!r}" for word in sorted(words)
                     if re.search(rf"(?<![A-Za-z0-9]){re.escape(word)}(?![A-Za-z0-9])", f"{path}\n{text}", re.I)]
    return problems


def files(everything):
    if everything:
        names = git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    else:
        names = git("diff", "--cached", "--name-only", "--diff-filter=d", "-z")
    for name in filter(None, names.decode().split("\0")):
        yield name, (on_disk(ROOT / name) if everything else git("show", f":{name}")).decode("utf-8", errors="ignore")


def on_disk(path):
    """A link counts as the path that it holds, which is also what git stores."""
    if path.is_symlink():
        return os.fsencode(os.readlink(path))
    return path.read_bytes() if path.is_file() else b""


def main():
    words = private_words()
    problems = [p for path, text in files("--all" in sys.argv) for p in problems_in(path, text, words)]
    if problems:
        print("This repo is public, and these files hold something private:", file=sys.stderr)
        print("\n".join(f"  - {p}" for p in problems), file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
