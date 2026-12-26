"""The published copy: the files that the phones may read, and nothing else.

Each publish writes a new folder under `.live/releases/`, then moves the `.live/current` link to it in
one step. A phone never sees half a change, and an undo moves the link back.
"""

import json
import os
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

import tripdata
from tripdata import ROOT, TripError

KEEP = 5


def folder():
    named = tripdata.setting("TRIP_LIVE", ".live")
    return (ROOT / Path(named).expanduser()).resolve()


def releases():
    """The published copies, oldest first. A name that starts with a dot is still being written."""
    return sorted(p for p in (folder() / "releases").glob("[0-9]*") if p.is_dir())


def current():
    link = folder() / "current"
    return link.resolve() if link.exists() else None


def allowed(path):
    """web/server/published.json holds the allowlist, and the web server reads it too."""
    patterns = json.loads((ROOT / "web" / "server" / "published.json").read_text())
    return any(re.search(pattern, path) for pattern in patterns)


def published_files():
    ids = set(tripdata.trip_ids())
    for path in sorted(tripdata.TRIPS.rglob("*")):
        name = path.relative_to(tripdata.TRIPS).as_posix()
        if path.is_file() and not path.is_symlink() and allowed(name) and name.split("/")[0] in ids | {"trips.json"}:
            yield path, name


def open_to_readers(top):
    """The container reads as another user. A strict umask would hide the files from it."""
    for path in (folder(), folder() / "releases", top, *top.rglob("*")):
        path.chmod(0o755 if path.is_dir() else 0o644)


def same_files(old, new):
    def contents(top):
        return {p.relative_to(top).as_posix(): p.read_bytes() for p in top.rglob("*") if p.is_file()}
    return old is not None and contents(old) == contents(new)


def undone():
    """The copy that an undo took away. Without this note, the next run of the timer brings it back."""
    note = folder() / "undone"
    release = folder() / "releases" / note.read_text() if note.exists() else None
    return release if release and release.is_dir() else None


def point_at(release):
    fresh = folder() / f".current-{os.getpid()}"
    fresh.unlink(missing_ok=True)
    # A relative link, because the container sees this folder under another path.
    fresh.symlink_to(Path("releases") / release.name)
    os.replace(fresh, folder() / "current")


def publish(again=False):
    """Write a new copy, and show it. Returns its name, or None when nothing changed. `again` also shows
    a copy that an undo took away."""
    top = folder() / "releases"
    top.mkdir(parents=True, exist_ok=True)
    draft = top / f".draft-{os.getpid()}"
    shutil.rmtree(draft, ignore_errors=True)
    for path, name in published_files():
        target = draft / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
    open_to_readers(draft)
    if same_files(current(), draft) or (not again and same_files(undone(), draft)):
        shutil.rmtree(draft)
        return None
    release = top / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%f")
    draft.rename(release)
    point_at(release)
    (folder() / "undone").unlink(missing_ok=True)
    for old in releases()[:-KEEP]:
        shutil.rmtree(old)
    return release.name


def undo():
    """Show the copy before the current one."""
    now = current()
    older = [r for r in releases() if now and r.name < now.name]
    if not older:
        raise TripError("there is no earlier copy to go back to")
    tripdata.write_text(folder() / "undone", now.name)
    point_at(older[-1])
    return older[-1].name
