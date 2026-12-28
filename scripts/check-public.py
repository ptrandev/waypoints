#!/usr/bin/env python3
"""Refuse a commit to this repo that holds something private.

This repo is public, and your data is not. The git hooks in hooks/ run this script on the staged files,
on the commit message, and again on every new commit before a push. GitHub runs it too, but only your
own machine knows the names in your data. It looks for:

- a file from a private folder, or a settings file
- a name from your data folder: each person in `profile/`, each trip, each place, each hotel, and each
  line of `private-words.txt`, a list that you can write for anything else
- a key, an e-mail address, a home folder path, or the address of a private network
- a photo that says where somebody took it

    python3 scripts/check-public.py                   # the staged files
    python3 scripts/check-public.py --all             # every file in this repo
    python3 scripts/check-public.py --message <file>  # a commit message
    python3 scripts/check-public.py --push            # new commits, from the lines that git gives a pre-push hook
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

from tripdata import DATA, ROOT

PRIVATE_PATHS = re.compile(r"^(data|\.live)(/|$)|(^|/)\.env(\.(?!example$).*)?$")
# The copyright line names the author on purpose.
MAY_NAME_PEOPLE = {"LICENSE"}
PATTERNS = {
    "a key or a token": re.compile(
        r"sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|"
        r"xox[abprs]-[\w-]{10,}|\b\d{8,10}:[\w-]{35}\b|tskey-[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY"),
    # example.com is for examples, and the noreply addresses belong to nobody.
    "an e-mail address": re.compile(
        r"\b(?!git@|noreply@)[\w.+-]+@(?!example\.(?:com|org|net)\b|users\.noreply\.github\.com\b)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b", re.I),
    # /home/node is the user in the containers.
    "a home folder path": re.compile(r"/Users/(?!you\b|name\b)\w|/home/(?!you\b|name\b|node\b)\w|[A-Z]:\\Users\\\w"),
    "the address of a private network": re.compile(r"\b[\w-]+\.tail[0-9a-f]{4,}\.ts\.net\b", re.I),
}
# In the EXIF block of a photo, tag 0x8825 points at the place. JPEG, WebP, and PNG each name the block in
# their own way.
GPS_TAG = re.compile(rb"(?:Exif\0\0|EXIF|eXIf).{0,65536}?(?:\x88\x25\x00\x04|\x25\x88\x04\x00)", re.S)


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, check=True).stdout


# ---------- what is private ----------

def knows_your_data():
    """The demo is public, so its names are not private."""
    return DATA != ROOT / "demo" and DATA.exists()


def places():
    """Every place of every trip, the ones that were cut too."""
    for name in ("places.json", "archive.json"):
        for path in (DATA / "trips").glob(f"*/{name}"):
            yield from json.loads(path.read_text())


def private_words():
    if not knows_your_data():
        return set()
    folders = [p.name for top in ("profile", "trips") for p in (DATA / top).glob("*") if p.is_dir()]
    found = list(places())
    # The id of a place is yours. Its name is public, unless it says where you sleep or whom you visit.
    ids = [p["id"] for p in found if "-" in p.get("id", "")]
    stays = [p["name"] for p in found if p.get("category") in ("accommodation", "family")]
    extra = DATA / "private-words.txt"
    lines = extra.read_text().splitlines() if extra.exists() else []
    return {*folders, *ids, *stays, *(line.strip() for line in lines if line.strip() and not line.startswith("#"))}


def word_pattern(words):
    """One pattern for every word, because a long trip has hundreds of places."""
    if not words:
        return None
    options = "|".join(re.escape(word) for word in sorted(words, key=len, reverse=True))
    return re.compile(rf"(?<![A-Za-z0-9])(?:{options})(?![A-Za-z0-9])", re.I)


def is_private(path):
    """A data folder can sit in this repo under another name than data/."""
    in_data = DATA != ROOT / "demo" and (ROOT / path).is_relative_to(DATA)
    return in_data or PRIVATE_PATHS.search(path)


# ---------- the check ----------

def text_problems(name, text, words):
    problems = [f"{name}: it holds {what}" for what, pattern in PATTERNS.items() if pattern.search(text)]
    if words and name not in MAY_NAME_PEOPLE:
        hits = {hit.lower() for hit in words.findall(f"{name}\n{text}")}
        problems += [f"{name}: it holds the private word {hit!r}" for hit in sorted(hits)]
    return problems


def file_problems(path, data, words):
    if is_private(path):
        return [f"{path}: this file is private"]
    if b"\0" not in data[:8000]:
        return text_problems(path, data.decode("utf-8", errors="ignore"), words)
    # Random bytes can look like an address, so a picture gets its own check.
    place = [f"{path}: the photo says where somebody took it"] if GPS_TAG.search(data) else []
    return text_problems(path, "", words) + place


def on_disk(path):
    """A link counts as the path that it holds, which is also what git stores."""
    if path.is_symlink():
        return os.fsencode(os.readlink(path))
    return path.read_bytes() if path.is_file() else b""


def names(output):
    return filter(None, output.decode().split("\0"))


def staged():
    for path in names(git("diff", "--cached", "--name-only", "--diff-filter=d", "-z")):
        yield path, git("show", f":{path}")


def every_file():
    for path in names(git("ls-files", "-z", "--cached", "--others", "--exclude-standard")):
        yield path, on_disk(ROOT / path)


def new_commits(lines):
    """The commits that no remote has yet. A line holds: local ref, local commit, remote ref, remote commit."""
    tips = [line.split()[1] for line in lines if line.strip()]
    tips = [tip for tip in tips if set(tip) != {"0"}]      # a delete sends no commit
    return git("rev-list", *tips, "--not", "--remotes").decode().split() if tips else []


def commit_problems(commit, words):
    """A later commit can remove a private word, but the push still sends the earlier one."""
    short = commit[:8]
    problems = text_problems(f"the message of {short}", git("log", "-1", "--format=%B", commit).decode(), words)
    changed = git("diff-tree", "-r", "-z", "--root", "-m", "--no-commit-id", "--name-only", "--diff-filter=d", commit)
    for path in sorted(set(names(changed))):
        problems += [f"commit {short}, {p}" for p in file_problems(path, git("show", f"{commit}:{path}"), words)]
    return problems


def find_problems(args, words):
    if args[:1] == ["--message"]:
        return text_problems("the commit message", Path(args[1]).read_text(), words)
    if args == ["--push"]:
        return [p for commit in new_commits(sys.stdin) for p in commit_problems(commit, words)]
    files = every_file() if args == ["--all"] else staged()
    return [p for path, data in files for p in file_problems(path, data, words)]


def main():
    problems = find_problems(sys.argv[1:], word_pattern(private_words()))
    if problems:
        print("This repo is public, and this would make something private public:", file=sys.stderr)
        print("\n".join(f"  - {p}" for p in problems), file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
