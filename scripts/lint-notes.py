#!/usr/bin/env python3
"""Check that every markdown file follows the shape rules in docs/writing.md.

Run from the repo root:

    python3 scripts/lint-notes.py            # check every markdown file in your data folder
    python3 scripts/lint-notes.py <path>...  # check the named files only
    python3 scripts/lint-notes.py --kit      # check this repo's own guides, skills, and demo
    python3 scripts/lint-notes.py --stats    # print word counts, do not fail

A note is a research note or a prep note. It opens with `## Bottom line`. Every other file is
a reference document. It opens with one lede paragraph. The rules are in docs/writing.md.
This script is the test for them.
"""

import os
import re
import sys
from pathlib import Path

from tripdata import DATA, ROOT

# Prose only. A table row is a fact, not padding, so it does not count toward the limit.
# The total caps below are a backstop against a file that grew past what one subject holds.
MAX_NOTE_PROSE_WORDS = 900
MAX_REFERENCE_PROSE_WORDS = 1400
MAX_NOTE_WORDS = 3000
MAX_REFERENCE_WORDS = 4000
MAX_PARAGRAPH_WORDS = 60
MAX_LEDE_WORDS = 60
MAX_BULLET_WORDS = 25
MIN_BOTTOM_LINE_BULLETS = 3
MAX_BOTTOM_LINE_BULLETS = 5
CONTENTS_THRESHOLD = 900
MAX_SENTENCE_WORDS = 25

NOTE_EXEMPT_NAMES = {"README.md"}
# CLAUDE.md is one import line. It holds no prose.
EXEMPT_PATHS = {"CLAUDE.md"}
EXEMPT_DIRS = ("web/dist", "video/build", "node_modules", ".git/", ".live/")
# A template links to files that exist only after `trip.py new` copies it. test_trip.py checks a copy.
TEMPLATES = "templates"

# A long word, and the short word that carries the same fact.
PLAIN_WORDS = {
    "utilize": "use", "utilise": "use", "utilizing": "using", "utilization": "use",
    "purchase": "buy", "purchasing": "buying", "acquire": "get", "obtain": "get",
    "approximately": "about", "prior to": "before", "subsequent to": "after",
    "subsequently": "later", "in order to": "to", "in the event that": "if",
    "however": "but", "therefore": "so", "thus": "so", "hence": "so",
    "additionally": "also", "furthermore": "also", "moreover": "also",
    "numerous": "many", "a multitude of": "many", "a plethora of": "many",
    "myriad": "many", "additional": "more", "sufficient": "enough",
    "commence": "start", "terminate": "end", "demonstrate": "show",
    "facilitate": "help", "endeavour": "try", "endeavor": "try",
    "ascertain": "find out", "requires": "needs", "require": "need",
    "regarding": "about", "concerning": "about", "with respect to": "about",
    "in the vicinity of": "near", "adjacent to": "next to", "proximate to": "near",
    "optimal": "best", "utilizes": "uses", "comprises": "includes",
    "currently": "now", "presently": "now", "initiate": "start",
    "assist": "help", "attempt": "try", "sufficiently": "enough",
    "ubiquitous": "everywhere", "esoteric": "obscure", "aforementioned": "named above",
    "notwithstanding": "even so", "albeit": "though", "whilst": "while",
    "per se": "itself", "vis-a-vis": "against", "circa": "about",
}

BANNED = {
    "research narration": (
        r"\b(?:I|we) (?:searched|looked|checked|could not find|was not able)\b",
        r"\b(?:a |the )?first pass\b",
        r"\bthis (?:note|file|section) (?:covers|explains)\b",
    ),
    "filler": (
        r"\bit is worth noting\b",
        r"\bin conclusion\b",
        r"\bin summary\b",
        r"\bneedless to say\b",
        r"\bseamlessly\b",
        r"\bleverage\b",
    ),
}


SENTINEL = "\x00code\x00"


def strip_code(text):
    """Replace fenced code blocks and HTML comments with a sentinel line.

    The sentinel keeps the block as a body line, so a section that holds only a code block does
    not read as empty. It carries no words and it is not prose.
    """
    text = re.sub(r"^```.*?^```", SENTINEL, text, flags=re.S | re.M)
    return re.sub(r"<!--.*?-->", SENTINEL, text, flags=re.S)


def strip_quoted(text):
    """Drop inline code and double-quoted spans, so a document can name a banned phrase."""
    text = re.sub(r"`[^`\n]*`", " ", text)
    return re.sub(r'"[^"\n]*"', " ", text)


def words(text):
    return len(re.findall(r"\S+", text.replace(SENTINEL, " ")))


def prose_words(text):
    """Word count with table rows left out.

    A table row carries a fact per cell. The word limits exist to stop padded prose, so a
    file that answers with a long table must not be split on its row count.
    """
    keep = [line for line in text.splitlines() if not line.lstrip().startswith("|")]
    return words("\n".join(keep))


LIST_MARKER = re.compile(r"^(?:[-*+]|\d+\.)\s")


def is_prose(line):
    """True when the line is body prose, not a heading, list, table, quote, or code."""
    stripped = line.strip()
    if not stripped or stripped == SENTINEL:
        return False
    if stripped.startswith(("#", "|", ">", "```")):
        return False
    return not LIST_MARKER.match(stripped)


def paragraphs(lines):
    """Yield (start_line_number, text) for each run of prose lines.

    An indented line after a list item continues that item, so it is not prose. A blank line
    followed by an unindented line ends the list.
    """
    buffer, start, in_list = [], 0, False
    for number, line in enumerate(lines, 1):
        stripped = line.strip()
        indented = line[:1].isspace()
        if not stripped:
            if buffer:
                yield start, " ".join(buffer)
                buffer = []
            continue
        if LIST_MARKER.match(stripped):
            in_list = True
        elif not indented:
            in_list = False
        if in_list or not is_prose(line):
            if buffer:
                yield start, " ".join(buffer)
                buffer = []
            continue
        if not buffer:
            start = number
        buffer.append(stripped)
    if buffer:
        yield start, " ".join(buffer)


def check_lede(lines, report):
    """A reference document opens with one H1, then a paragraph of 60 words or fewer."""
    body = [(n, line) for n, line in enumerate(lines, 1) if line.strip()]
    if not body or not body[0][1].startswith("# "):
        report("no H1 on the first line")
        return
    rest = body[1:]
    if not rest:
        report("H1 with no body")
        return
    number, first = rest[0]
    if first.startswith("#"):
        report(f"line {number}: a heading follows the H1. Write a lede paragraph first.")
        return
    if not is_prose(first):
        report(f"line {number}: the opening is a list or a table. Write a lede paragraph first.")
        return
    # The lede is the first paragraph only. A blank line ends it.
    lede = []
    for line in lines[number - 1:]:
        if not line.strip() or not is_prose(line):
            break
        lede.append(line.strip())
    count = words(" ".join(lede))
    if count > MAX_LEDE_WORDS:
        report(f"line {number}: lede is {count} words, limit {MAX_LEDE_WORDS}")


# A file name says what the file holds. These suffixes say when it was written, or that it is
# the leftovers of another file. Both make the folder unreadable. Fold the facts into the file
# that owns the subject, or open a folder and split on the reader's job.
# Matched as whole hyphen segments, so "old-port" and "new-town" stay legal.
BANNED_NAME_SEGMENTS = frozenset((
    "more", "other", "others", "adds", "additional", "extras", "details",
    "continued", "cont", "part2", "misc", "leftovers", "v2", "candidates",
))
# A research pass is dated in the present, so only a current year names one. An older year is
# part of a name: a shop called 1964, a treaty of 1842.
YEAR_IN_NAME = re.compile(r"(?:^|-)(20[0-9]{2}|19[89][0-9])(?:-|$)")


def check_filename(path, report):
    """A note is named for its subject, not for the session that wrote it."""
    stem = path.stem
    for segment in stem.split("-"):
        if segment in BANNED_NAME_SEGMENTS:
            report(f"file name carries `{segment}`. Name the file for its subject. Fold the "
                   f"facts into the file that owns the subject, or split the folder by "
                   f"reader job.")
            return
    if YEAR_IN_NAME.search(stem):
        report("file name carries a year. Name the file for its subject, not for the research "
               "pass. Put the date on the fact, as a confidence marker.")


def check_contents(lines, total, report):
    if total <= CONTENTS_THRESHOLD:
        return
    if not any(re.match(r"^##\s+Contents\b", line, re.I) for line in lines):
        report(f"{total} words and no `## Contents` section. Add a link list of the H2 headings.")


def check_bottom_line(lines, report):
    heads = [n for n, line in enumerate(lines) if re.match(r"^##\s+Bottom line\b", line, re.I)]
    if not heads:
        report("no `## Bottom line` section")
        return
    start = heads[0]
    body = []
    for line in lines[start + 1:]:
        if line.startswith("#"):
            break
        body.append(line)
    bullets = [b for b in body if LIST_MARKER.match(b.strip())]
    if not MIN_BOTTOM_LINE_BULLETS <= len(bullets) <= MAX_BOTTOM_LINE_BULLETS:
        report(
            f"line {start + 1}: bottom line has {len(bullets)} bullets, "
            f"want {MIN_BOTTOM_LINE_BULLETS} to {MAX_BOTTOM_LINE_BULLETS}"
        )
    for bullet in bullets:
        count = words(bullet.strip().lstrip("-* "))
        if count > MAX_BULLET_WORDS:
            report(f"bottom line bullet is {count} words, limit {MAX_BULLET_WORDS}: {bullet.strip()[:60]}...")


def check_empty_sections(lines, report):
    for number, line in enumerate(lines, 1):
        if not line.startswith("#"):
            continue
        rest = [x for x in lines[number:] if x.strip()]
        if not rest:
            report(f"line {number}: section `{line.strip()}` has no body")
        elif rest[0].startswith("#") and len(rest[0]) - len(rest[0].lstrip("#")) <= len(line) - len(line.lstrip("#")):
            report(f"line {number}: section `{line.strip()}` has no body")


TODO_HEADING = re.compile(r"^#+\s.*\b(?:TODO|Open questions|To do)\b", re.I)
TICKED = re.compile(r"^\s*[-*+]\s*\[[xX]\]")


def check_answered_todos(lines, report):
    """An answered question belongs in the body, not in a TODO list."""
    in_todo = False
    for number, line in enumerate(lines, 1):
        if line.startswith("#"):
            in_todo = bool(TODO_HEADING.match(line))
            continue
        if in_todo and TICKED.match(line):
            report(f"line {number}: answered item still in the TODO section. "
                   f"Move it into the body and delete the item.")


LINK = re.compile(r"\]\(([^)#:]+\.md)(?:#[^)]*)?\)")


def check_links(path, text, report):
    """A link to a sibling note must resolve. A split that renames a file breaks one."""
    for match in LINK.finditer(text):
        target = match.group(1)
        if "<" in target:  # a template placeholder, for example <region>
            continue
        if not (path.parent / target).exists():
            report(f"broken link: {target}")


def check_banned(text, report):
    for label, patterns in BANNED.items():
        for pattern in patterns:
            for hit in re.finditer(pattern, text, re.I):
                report(f"{label}: \"{hit.group(0)}\"")


def is_note(path):
    as_text = str(path)
    if path.name in NOTE_EXEMPT_NAMES:
        return False
    parts = path.parts
    if parts[:2] == (TEMPLATES, "trip"):
        parts = ("trips", *parts[1:])
    if len(parts) >= 3 and parts[0] == "trips":
        return parts[2] in ("research", "prep")
    # A region's subfolders hold notes too. Facts about a place outlive one trip, so they live
    # in regions/<region>/<subject>/. The region's own top-level files stay reference documents.
    return len(parts) >= 4 and parts[0] == "regions"


SENTENCE_END = re.compile(r"(?<=[.!?])[*_)\]]*\s+(?=[*_`\[]*[A-Z\u4e00-\u9fff])")
ABBREVIATIONS = ("e.g.", "i.e.", "etc.", "vs.", "approx.", "St.", "Ave.", "Rd.", "no.", "Mt.")


def sentences(text):
    """Split prose into sentences. Link targets and inline code count as one word each."""
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"`[^`]*`", "CODE", text)
    for abbreviation in ABBREVIATIONS:
        text = text.replace(abbreviation, abbreviation.replace(".", "\x01"))
    for part in SENTENCE_END.split(text):
        part = part.replace("\x01", ".").strip()
        if part:
            yield part


def check_sentences(lines, report):
    for start, body in paragraphs(lines):
        for sentence in sentences(body):
            count = words(sentence)
            if count > MAX_SENTENCE_WORDS:
                report(f"line {start}: sentence is {count} words, limit {MAX_SENTENCE_WORDS}: "
                       f"\"{sentence[:70]}...\"")
    for number, line in enumerate(lines, 1):
        stripped = line.strip()
        if not LIST_MARKER.match(stripped):
            continue
        item = LIST_MARKER.sub("", stripped, count=1)
        for sentence in sentences(item):
            count = words(sentence)
            if count > MAX_SENTENCE_WORDS:
                report(f"line {number}: list item sentence is {count} words, "
                       f"limit {MAX_SENTENCE_WORDS}")


def check_plain_words(text, report):
    seen = set()
    for long_word, short_word in PLAIN_WORDS.items():
        pattern = r"\b" + re.escape(long_word) + r"\b"
        if re.search(pattern, text, re.I) and long_word not in seen:
            seen.add(long_word)
            report(f'"{long_word}" -> "{short_word}"')


def check_semicolons(lines, report):
    """A semicolon hides the logic between two statements. A table cell holds no sentence."""
    for number, line in enumerate(lines, 1):
        stripped = line.strip()
        if stripped.startswith("|") or stripped == SENTINEL:
            continue
        if ";" in re.sub(r"&\w+;", "", strip_quoted(line)):
            report(f"line {number}: semicolon. Write two sentences.")


def blank_front_matter(text):
    """A command file opens with a `---` block for the tool. Blank it, and keep the line numbers."""
    match = re.match(r"---\n.*?\n---\n", text, re.S)
    return "\n" * match.group().count("\n") + text[match.end():] if match else text


def check(path, stats_only=False):
    raw = path.read_text(encoding="utf-8")
    text = strip_code(blank_front_matter(raw))
    lines = text.splitlines()
    total = words(text)
    prose = prose_words(text)
    note = is_note(path)
    if stats_only:
        kind = "note" if note else "reference"
        print(f"{total:6d} total {prose:6d} prose  {kind:9s}  {path}")
        return []

    problems = []
    report = problems.append

    prose_limit = MAX_NOTE_PROSE_WORDS if note else MAX_REFERENCE_PROSE_WORDS
    if prose > prose_limit:
        report(f"{prose} words of prose, limit {prose_limit}. Cut the prose, or split the file "
               f"by the reader's job. Do not delete a fact.")
    limit = MAX_NOTE_WORDS if note else MAX_REFERENCE_WORDS
    if total > limit:
        report(f"{total} words, limit {limit}. The file covers more than one subject. "
               f"Split it into a folder. Do not delete a fact.")
    check_filename(path, report)
    if note:
        check_bottom_line(lines, report)
    else:
        check_lede(lines, report)
        # A folder index opens with a lede, then carries the answer as a Bottom line.
        if is_folder_index(path):
            check_bottom_line(lines, report)
    check_contents(lines, prose, report)
    check_empty_sections(lines, report)
    for start, body in paragraphs(lines):
        count = words(body)
        if count > MAX_PARAGRAPH_WORDS:
            report(f"line {start}: paragraph is {count} words, limit {MAX_PARAGRAPH_WORDS}")
    if path.parts[0] != TEMPLATES:
        check_links(path, text, report)
    check_link_labels(text, report)
    check_answered_todos(lines, report)
    check_sentences(lines, report)
    check_plain_words(strip_quoted(text), report)
    check_semicolons(lines, report)
    check_banned(strip_quoted(text), report)
    return problems


def targets(argv):
    if argv:
        return [Path(a) for a in argv]
    keep = []
    for path in sorted(Path(".").rglob("*.md")):
        as_text = str(path)
        if any(d in as_text for d in EXEMPT_DIRS) or as_text in EXEMPT_PATHS:
            continue
        keep.append(path)
    return keep


# Folders whose contents are notes, and which therefore need an index.
INDEXED_ROOTS = ("trips/*/prep", "trips/*/prep/*", "trips/*/research/*",
                 "trips/*/research/*/*", "trips/*/research/*/*/*", "regions/*/*")


def indexed_folders():
    """The folders that must carry a README.md index."""
    found = set()
    for pattern in INDEXED_ROOTS:
        for folder in Path(".").glob(pattern):
            if folder.is_dir() and any(folder.glob("*.md")):
                found.add(folder)
    return found


def is_folder_index(path):
    return path.name == "README.md" and path.parent in indexed_folders()


# A link whose visible text names a file must name the file it actually opens. A rename that
# moves the target but leaves the label behind sends a human reader to a file that is not there.
LABELLED_LINK = re.compile(r"\[([^\]]*?\.md)\]\(([^)\s]+\.md)(?:#[^)\s]*)?\)")


def check_link_labels(text, report):
    for label, href in LABELLED_LINK.findall(text):
        if Path(label).name != Path(href).name:
            report(f"link label `{label}` names a different file than its target `{href}`. "
                   f"Make the label match the file it opens.")


def check_folder_indexes():
    """Every folder of notes carries a README.md, which is its index.

    A reader opening a folder must not have to open every file to find out what is in it.
    """
    problems = []
    seen = set()
    for pattern in INDEXED_ROOTS:
        for folder in Path(".").glob(pattern):
            if not folder.is_dir() or folder in seen:
                continue
            seen.add(folder)
            if not any(folder.glob("*.md")):
                continue
            if not (folder / "README.md").exists():
                problems.append(f"{folder}: no README.md. Every folder of notes carries an "
                                f"index: a lede, a Bottom line, and one row per file.")
    return problems


def main():
    stats_only = "--stats" in sys.argv
    named = [Path(a).resolve() for a in sys.argv[1:] if not a.startswith("--")]
    # Every rule reads a path from the top of the folder that holds `trips/`.
    if "--kit" not in sys.argv:
        return lint(DATA, named, stats_only)
    return max(lint(ROOT, [], stats_only, skip=("data", "demo")), lint(ROOT / "demo", [], stats_only))


def lint(root, named, stats_only, skip=()):
    os.chdir(root)
    outside = [path for path in named if not path.is_relative_to(root)]
    if outside:
        sys.exit(f"error: {outside[0]} is not in {root}")
    argv = [path.relative_to(root) for path in named]
    files = [path for path in targets(argv) if path.parts[0] not in skip]
    failed = 0
    for path in sorted(files):
        problems = check(path, stats_only)
        if problems:
            failed += 1
            print(f"\n{path}")
            for problem in problems:
                print(f"  - {problem}")
    if stats_only:
        return 0
    folder_problems = check_folder_indexes() if not argv else []
    for problem in folder_problems:
        print(f"\n  - {problem}")
    summary = f"\n{len(files) - failed} of {len(files)} markdown files pass."
    if folder_problems:
        count = len(folder_problems)
        summary += f" {count} folder{'s' if count > 1 else ''} still needs a README index."
    print(summary)
    return 1 if failed or folder_problems else 0


if __name__ == "__main__":
    sys.exit(main())
