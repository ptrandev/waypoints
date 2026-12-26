#!/usr/bin/env python3
"""Keep your private data in step with its git repository, and publish it to the phones.

    python3 scripts/sync.py pull             get the newest data. Run it before you change a trip
    python3 scripts/sync.py save "<message>" check, commit, push, and publish
    python3 scripts/sync.py update           for a timer: pull, then publish when the checks pass
    python3 scripts/sync.py undo             show the phones the copy before this one. The data stays
    python3 scripts/sync.py status           what is saved, and what the phones show

Your data folder can be a repository of its own, or one folder inside a larger private repository. A
save commits only the data folder. Two writers can work at once: a save merges the other's work first,
and stops when both changed the same lines. Nothing is ever forced or thrown away.
"""

import argparse
import contextlib
import fcntl
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import live
import tripdata
from tripdata import DATA, ROOT, TripError

PUSH_TRIES = 3


def git(*args, check=True):
    result = subprocess.run(["git", *args], cwd=DATA, capture_output=True, text=True)
    if check and result.returncode:
        raise TripError(f"git {args[0]} failed:\n{(result.stderr or result.stdout).strip()}")
    return result


def in_git():
    return git("rev-parse", "--is-inside-work-tree", check=False).returncode == 0


def has_upstream():
    return git("rev-parse", "@{upstream}", check=False).returncode == 0


@contextlib.contextmanager
def one_at_a_time():
    """The timer and the agent can both sync. The second one waits."""
    handle = os.open(DATA, os.O_RDONLY)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield
    finally:
        os.close(handle)


def count(revisions):
    return int(git("rev-list", "--count", revisions).stdout)


def merge_aside():
    """Merge both writers' commits in a folder of its own, and return the result. Git refuses a merge
    here while another job has staged files in the same repository."""
    with tempfile.TemporaryDirectory(prefix="trip-merge-") as temp:
        aside = str(Path(temp) / "merge")
        newest = git("rev-parse", "@{upstream}").stdout.strip()
        git("worktree", "add", "--quiet", "--detach", aside, "HEAD")
        try:
            merged = git("-C", aside, "merge", "--quiet", "-m", "Merge the other writer's changes", newest, check=False)
            if merged.returncode:
                clashes = git("-C", aside, "diff", "--name-only", "--diff-filter=U", "-z").stdout.split("\0")
                raise TripError("the newest data does not fit with the data here, and nothing changed: "
                                f"both writers changed {', '.join(filter(None, clashes))}")
            return git("-C", aside, "rev-parse", "HEAD").stdout.strip()
        finally:
            git("worktree", "remove", "--force", aside, check=False)


def merge_newest():
    """Bring in the other writer's work. This leaves unrelated unsaved files alone, and git refuses it
    when it would overwrite one."""
    if not in_git() or not has_upstream():
        return
    git("fetch", "--quiet")
    if not count("HEAD..@{upstream}"):
        return
    target = merge_aside() if count("@{upstream}..HEAD") else "@{upstream}"
    moved = git("merge", "--quiet", "--ff-only", target, check=False)
    if moved.returncode:
        raise TripError("an unsaved file here is in the way of the newest data, and nothing changed:\n"
                        f"{(moved.stderr or moved.stdout).strip()}")


def run_check(script):
    return subprocess.run([sys.executable, str(ROOT / "scripts" / script)], capture_output=True, text=True)


def check_data():
    """A broken trip file breaks the app, so it stops here. A long walk or an untidy note does not."""
    places = run_check("check-places.py")
    if places.returncode:
        raise TripError(f"the trip files have a problem. The phones keep the last good copy:\n{places.stdout}{places.stderr}")
    for script in ("check-routes.py", "lint-notes.py"):
        result = run_check(script)
        if result.returncode:
            print(f"Fix this soon. It does not stop the save.{result.stdout}")


def publish(again=False):
    """Only the machine that runs the app has a `.live` folder. scripts/deploy.py creates it."""
    if not live.folder().exists():
        return
    name = live.publish(again)
    if name:
        print(f"The phones now show copy {name}.")
    else:
        print("An undo hides this copy until the next save." if live.undone() else "The phones already show this.")


def commit(message):
    """Commit the data folder, and nothing else that sits in the same repository."""
    git("add", "--all", "--", ".")
    if git("diff", "--cached", "--quiet", "--", ".", check=False).returncode:
        git("commit", "--quiet", "--message", message, "--", ".")
        print(f"Saved: {message}")
    else:
        print("Nothing changed since the last save.")


def push():
    for _ in range(PUSH_TRIES):
        merge_newest()
        check_data()
        if not count("@{upstream}..HEAD"):
            return
        if git("push", "--quiet", check=False).returncode == 0:
            print("Pushed.")
            return
    raise TripError("the push failed. Run `git push` in the data folder to see why")


def cmd_pull(_args):
    merge_newest()
    print(f"{DATA} is up to date.")


def cmd_save(args):
    check_data()
    problem = None
    if in_git():
        commit(args.message)
        if has_upstream():
            problem = try_push()
        else:
            print("No remote is set, so the change is on this machine only.")
    # The data here passed its check, so the phones get it even when the network is down.
    publish(again=True)
    if problem:
        raise TripError(f"{problem}\nThe change is saved on this machine only. The next save sends it.")


def try_push():
    try:
        push()
    except TripError as err:
        return err
    return None


def cmd_update(_args):
    merge_newest()
    check_data()
    publish()


def cmd_undo(_args):
    print(f"The phones now show copy {live.undo()}. The data did not change, and the next save publishes it again.")


def cmd_status(_args):
    print(f"Data folder: {DATA}")
    if in_git():
        unsaved = git("status", "--short", "--", ".").stdout.splitlines()
        print(f"Unsaved files: {len(unsaved)}")
        if has_upstream():
            print(f"Not pushed: {count('@{upstream}..HEAD')} commits")
    now = live.current()
    print(f"The phones show: {now.name if now else 'nothing yet'}")


def main(argv=None):
    top = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = top.add_subparsers(dest="command", required=True)
    for name, run in (("pull", cmd_pull), ("save", cmd_save), ("update", cmd_update),
                      ("undo", cmd_undo), ("status", cmd_status)):
        sub = commands.add_parser(name)
        sub.set_defaults(run=run)
        if name == "save":
            sub.add_argument("message")
    args = top.parse_args(argv)
    try:
        with one_at_a_time():
            args.run(args)
    except (TripError, FileNotFoundError) as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
