#!/usr/bin/env python3
"""Run the app in its container, update it, and go back when an update is bad.

    python3 scripts/deploy.py start      build the app from the code here, and start it
    python3 scripts/deploy.py update     get the newest code, then do the same
    python3 scripts/deploy.py rollback   start the version before this one
    python3 scripts/deploy.py status     is the app up, and does it answer

The build runs every web test. When a test fails, the running app stays as it is. When the new version
starts and does not answer, the script brings the last version back.
"""

import subprocess
import sys
import time
import urllib.error
import urllib.request

import live
import sync
import tripdata
from tripdata import ROOT, TripError

IMAGE = "trip-planner"
HEALTHY_WITHIN_S = 60


def run(*command, quiet=False):
    result = subprocess.run(command, cwd=ROOT, capture_output=quiet, text=True)
    if result.returncode:
        detail = f":\n{(result.stderr or result.stdout).strip()}" if quiet else ""
        raise TripError(f"`{' '.join(command)}` failed{detail}")
    return result.stdout


def image_id(tag):
    found = subprocess.run(["docker", "image", "inspect", "--format", "{{.Id}}", f"{IMAGE}:{tag}"],
                           capture_output=True, text=True)
    return found.stdout.strip() if found.returncode == 0 else None


def has_image(tag):
    return image_id(tag) is not None


def address():
    return f"http://127.0.0.1:{tripdata.setting('TRIP_PORT', '8080')}"


def answers():
    try:
        with urllib.request.urlopen(f"{address()}/healthz", timeout=3) as response:
            return response.status == 200
    except (urllib.error.URLError, OSError):
        return False


def start_container():
    """Start the current image, and wait until it answers. False when it never does."""
    run("docker", "compose", "up", "--detach", "--no-build", "--force-recreate", quiet=True)
    deadline = time.time() + HEALTHY_WITHIN_S
    while time.time() < deadline:
        if answers():
            return True
        time.sleep(1)
    return False


def start():
    tripdata.use_hooks()
    # The app shows a published copy, so there must be one before it starts.
    live.folder().mkdir(parents=True, exist_ok=True)
    with sync.one_at_a_time():
        sync.check_data()
        sync.publish()
    run("docker", "build", "--tag", f"{IMAGE}:next", ".")
    # A second build of the same code must not take the place of the version to go back to.
    if image_id("current") not in (None, image_id("next")):
        run("docker", "tag", f"{IMAGE}:current", f"{IMAGE}:previous", quiet=True)
    run("docker", "tag", f"{IMAGE}:next", f"{IMAGE}:current", quiet=True)
    if start_container():
        print(f"The app is up at {address()}")
        return
    if not has_image("previous"):
        raise TripError("the app started, but it does not answer. Read `docker compose logs`")
    rollback()
    raise TripError("the new version did not answer, so the last version is back")


def update():
    if run("git", "status", "--porcelain", quiet=True).strip():
        raise TripError("this folder holds unsaved code. Commit it, or put it back, and try again")
    run("git", "pull", "--ff-only", quiet=True)
    start()


def rollback():
    if not has_image("previous"):
        raise TripError("there is no earlier version to go back to")
    run("docker", "tag", f"{IMAGE}:previous", f"{IMAGE}:current", quiet=True)
    if not start_container():
        raise TripError("the earlier version does not answer either. Read `docker compose logs`")
    print(f"The earlier version is up at {address()}")


def status():
    print(f"The app {'answers' if answers() else 'does NOT answer'} at {address()}")
    sync.cmd_status(None)


COMMANDS = {"start": start, "update": update, "rollback": rollback, "status": status}


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1 or args[0] not in COMMANDS:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        COMMANDS[args[0]]()
    except (TripError, FileNotFoundError) as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
