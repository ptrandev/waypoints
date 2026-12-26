"""Tests for sync.py, live.py, and deploy.py.

Two writers share one private repository. Each one has a clone, and the trips are one folder in it,
next to files that have nothing to do with a trip. The commands run as separate programs, with real git.
"""

import contextlib
import functools
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import deploy
import live
import sync
import tripdata
from tripdata import TripError

SYNC = Path(sync.__file__)
TRIP = {"title": "Lisbon", "startDate": "2027-04-09", "endDate": "2027-04-10", "timezone": "Europe/Lisbon",
        "cities": [{"id": "lis", "name": "Lisbon"}]}
NOTE = "# Bakeries\n\n## Bottom line\n\n- Go early.\n- Take cash.\n- Sit outside.\n"


def git_env():
    """The environment without your git settings. A git hook also sets some, such as GIT_DIR."""
    clean = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    who = {f"GIT_{role}_{part}": value for role in ("AUTHOR", "COMMITTER")
           for part, value in (("NAME", "Test"), ("EMAIL", "test@example.com"))}
    return {**clean, **who, "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}


def git(folder, *args):
    done = subprocess.run(["git", *args], cwd=folder, env=git_env(), capture_output=True, text=True, check=True)
    return done.stdout


def write_trip(data):
    """A small data folder that passes every check, with private files in it."""
    files = {
        "trips/trips.json": json.dumps(["lisbon"]),
        "trips/lisbon/trip.json": json.dumps(TRIP),
        "trips/lisbon/places.json": json.dumps([{
            "id": "bakery", "name": "Bakery", "city": "lis", "category": "food", "why": "Good bread."}], indent=2),
        "trips/lisbon/schedule.json": json.dumps({"extraStops": {}, "days": []}),
        "trips/lisbon/archive.json": "[]",
        "trips/lisbon/ITINERARY.md": "# Itinerary\n\nThe reasons.\n",
        "trips/lisbon/profile/group.md": "# Group\n\nWho comes.\n",
        "trips/lisbon/prep/README.md": "# Prep\n\nWhat to do.\n\n## Bottom line\n\n- Book.\n- Pack.\n- Go.\n",
        "trips/lisbon/research/lisbon/food/README.md": "# Food\n\nWhere to eat.\n\n## Bottom line\n\n- Eat.\n- Drink.\n- Rest.\n",
        "trips/lisbon/research/lisbon/food/bakeries.md": NOTE,
        "profile/ana/README.md": "# Ana\n\nLikes bread.\n",
    }
    for name, text in files.items():
        (data / name).parent.mkdir(parents=True, exist_ok=True)
        (data / name).write_text(text)


class Writer:
    """One person or agent, with a clone, and a machine that shows the phones a copy when it has `live`."""

    def __init__(self, home):
        self.repo, self.data, self.live = home / "repo", home / "repo" / "travel", home / "live"

    def start(self, *args):
        env = {**git_env(), "TRIP_DATA": str(self.data), "TRIP_LIVE": str(self.live)}
        return subprocess.Popen([sys.executable, str(SYNC), *args], env=env, text=True,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT)

    def sync(self, *args):
        run = self.start(*args)
        text, _ = run.communicate()
        assert "Traceback" not in text, text
        return run.returncode, text

    def push(self, message):
        """Send every change with plain git, so nothing checks it."""
        git(self.repo, "commit", "--quiet", "--all", "--message", message)
        git(self.repo, "push", "--quiet")

    def edit(self, name, old, new):
        path = self.data / "trips" / "lisbon" / name
        assert old in path.read_text()
        path.write_text(path.read_text().replace(old, new))

    def shown(self, name):
        """What a phone reads now."""
        return (self.live / "current" / "lisbon" / name).read_text()

    def places(self):
        return json.loads((self.data / "trips" / "lisbon" / "places.json").read_text())


@functools.cache
def shared_repository():
    """A remote and two clones. Each test takes a copy, because git needs a moment to make them."""
    temp = tempfile.TemporaryDirectory()
    unittest.addModuleCleanup(temp.cleanup)
    top = Path(temp.name)
    ana, ben = Writer(top / "ana"), Writer(top / "ben")
    git(top, "init", "--quiet", "--bare", "--initial-branch=main", "remote.git")
    git(top, "clone", "--quiet", "remote.git", str(ana.repo))
    write_trip(ana.data)
    for name in ("staged.txt", "dirty.txt"):
        (ana.repo / name).write_text("old\n")
    git(ana.repo, "add", ".")
    git(ana.repo, "commit", "--quiet", "--message", "start")
    git(ana.repo, "push", "--quiet", "origin", "main")
    git(top, "clone", "--quiet", "remote.git", str(ben.repo))
    for writer in (ana, ben):       # a relative address, so that a copy uses its own remote
        git(writer.repo, "remote", "set-url", "origin", "../../remote.git")
    return top


class SyncCase(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.top = Path(temp.name).resolve()

    def two_writers(self):
        self.remote = self.top / "remote.git"
        shutil.copytree(shared_repository(), self.top, dirs_exist_ok=True)
        return Writer(self.top / "ana"), Writer(self.top / "ben")

    def one_folder(self):
        """A data folder that is not in git, on the machine that runs the app."""
        ana = Writer(self.top / "ana")
        write_trip(ana.data)
        ana.live.mkdir()
        return ana

    def ok(self, result):
        self.assertEqual(0, result[0], result[1])
        return result[1]


class Saving(SyncCase):
    def leave_other_work(self, writer):
        """Work in the same repository that is not about a trip."""
        (writer.repo / "staged.txt").write_text("staged\n")
        git(writer.repo, "add", "staged.txt")
        (writer.repo / "dirty.txt").write_text("dirty\n")
        (writer.repo / "new.txt").write_text("new\n")

    def check_other_work(self, writer):
        self.assertEqual([" M dirty.txt", "?? new.txt", "M  staged.txt"],
                         sorted(git(writer.repo, "status", "--porcelain").splitlines()))

    def test_a_save_takes_the_data_folder_and_nothing_else(self):
        ana, _ = self.two_writers()
        self.leave_other_work(ana)
        ana.edit("places.json", "Good bread.", "Great bread.")
        (ana.data / "trips/lisbon/ITINERARY.md").unlink()
        (ana.data / "profile/ana/shoes.md").write_text("# Shoes\n\nSize 40.\n")
        self.ok(ana.sync("save", "Better bread"))
        self.assertEqual(["travel/profile/ana/shoes.md", "travel/trips/lisbon/ITINERARY.md",
                          "travel/trips/lisbon/places.json"],
                         git(self.remote, "show", "--name-only", "--format=", "main").split())
        self.check_other_work(ana)

    def test_other_staged_work_does_not_block_a_save_after_the_other_writer(self):
        ana, ben = self.two_writers()
        ben.edit("trip.json", "Lisbon", "Lisboa")
        ben.push("Title")
        self.leave_other_work(ana)
        ana.edit("places.json", "Good bread.", "Great bread.")
        self.ok(ana.sync("save", "Bread"))
        self.check_other_work(ana)

    def test_two_writers_at_once_both_succeed(self):
        ana, ben = self.two_writers()
        ana.edit("places.json", "Good bread.", "Great bread.")
        ben.edit("ITINERARY.md", "The reasons.", "Better reasons.")
        runs = [ana.start("save", "Bread"), ben.start("save", "Reasons")]
        for run in runs:
            text, _ = run.communicate()
            self.assertEqual(0, run.returncode, text)
        self.assertIn("Great bread.", git(self.remote, "show", "main:travel/trips/lisbon/places.json"))
        self.assertIn("Better reasons.", git(self.remote, "show", "main:travel/trips/lisbon/ITINERARY.md"))

    def test_the_same_line_twice_stops_and_loses_nothing(self):
        ana, ben = self.two_writers()
        ben.edit("places.json", "Good bread.", "Ben says fine.")
        ben.push("Ben")
        ana.edit("places.json", "Good bread.", "Ana says great.")
        code, text = ana.sync("save", "Ana")
        self.assertEqual(1, code)
        self.assertIn("both writers changed travel/trips/lisbon/places.json", text)
        self.assertEqual("Ana says great.", ana.places()[0]["why"])     # valid JSON, so no conflict markers
        self.assertEqual("Ana\n", git(ana.repo, "log", "-1", "--format=%s"))
        self.assertEqual("", git(ana.repo, "status", "--porcelain"))
        self.assertIn("Ben says fine.", git(self.remote, "show", "main:travel/trips/lisbon/places.json"))

    def test_a_save_with_no_connection_keeps_the_commit_for_the_next_one(self):
        ana, _ = self.two_writers()
        self.remote.rename(self.top / "away.git")
        ana.edit("places.json", "Good bread.", "Great bread.")
        code, text = ana.sync("save", "Offline")
        self.assertEqual(1, code)
        self.assertIn("Saved: Offline", text)
        self.assertIn("Not pushed: 1 commits", self.ok(ana.sync("status")))
        (self.top / "away.git").rename(self.remote)
        self.assertIn("Pushed.", self.ok(ana.sync("save", "Again")))

    def test_a_repository_with_no_remote_still_commits(self):
        ana = self.one_folder()
        git(ana.repo, "init", "--quiet")
        self.assertIn("on this machine only", self.ok(ana.sync("save", "First")))
        self.assertEqual("First\n", git(ana.repo, "log", "--format=%s"))


class Publishing(SyncCase):
    def test_a_folder_that_is_not_in_git_still_publishes(self):
        ana = self.one_folder()
        self.ok(ana.sync("save", "First"))
        self.assertIn("Good bread.", ana.shown("places.json"))
        self.assertIn("already show this", self.ok(ana.sync("save", "Same")))

    def test_a_machine_without_the_app_publishes_nothing(self):
        ana = self.one_folder()
        ana.live.rmdir()
        self.ok(ana.sync("save", "First"))
        self.assertFalse(ana.live.exists())

    def test_broken_data_stops_the_save_and_the_phones_keep_the_last_copy(self):
        ana, _ = self.two_writers()
        ana.live.mkdir()
        self.ok(ana.sync("save", "First"))
        before = git(ana.repo, "rev-parse", "HEAD")
        ana.edit("places.json", '"why"', '"wrong"')
        code, text = ana.sync("save", "Broken")
        self.assertEqual(1, code)
        self.assertIn("bakery: why is missing", text)
        self.assertEqual(before, git(ana.repo, "rev-parse", "HEAD"))
        self.assertIn("Good bread.", ana.shown("places.json"))

    def test_an_untidy_note_does_not_stop_a_save(self):
        ana = self.one_folder()
        ana.edit("research/lisbon/food/bakeries.md", "- Go early.", "- " + "Go early. " * 30)
        text = self.ok(ana.sync("save", "Long note"))
        self.assertIn("Fix this soon", text)
        self.assertIn("Go early. Go early.", ana.shown("research/lisbon/food/bakeries.md"))

    def test_update_shows_the_work_of_the_other_writer(self):
        ana, ben = self.two_writers()
        ana.live.mkdir()
        ben.edit("places.json", "Good bread.", "Great bread.")
        ben.push("Bread")
        (ana.data / "trips/lisbon/ITINERARY.md").write_text("# Itinerary\n\nNot saved yet.\n")
        self.ok(ana.sync("update"))
        self.assertIn("Great bread.", ana.shown("places.json"))
        self.assertIn("Not saved yet.", (ana.data / "trips/lisbon/ITINERARY.md").read_text())

    def test_update_never_writes_over_unsaved_work(self):
        ana, ben = self.two_writers()
        ben.edit("places.json", "Good bread.", "Great bread.")
        ben.push("Bread")
        ana.edit("places.json", "Good bread.", "Not saved yet.")
        self.assertEqual(1, ana.sync("update")[0])
        self.assertEqual("Not saved yet.", ana.places()[0]["why"])

    def test_update_does_not_show_broken_work_of_the_other_writer(self):
        ana, ben = self.two_writers()
        ana.live.mkdir()
        self.ok(ana.sync("update"))
        ben.edit("places.json", '"why"', '"wrong"')
        ben.push("Broken")
        self.assertEqual(1, ana.sync("update")[0])
        self.assertIn("Good bread.", ana.shown("places.json"))

    def test_undo_shows_the_copy_before(self):
        ana = self.one_folder()
        self.ok(ana.sync("save", "First"))
        self.assertIn("no earlier copy", ana.sync("undo")[1])
        ana.edit("places.json", "Good bread.", "Great bread.")
        self.ok(ana.sync("save", "Second"))
        self.ok(ana.sync("undo"))
        self.assertIn("Good bread.", ana.shown("places.json"))
        self.assertEqual("Great bread.", ana.places()[0]["why"])
        self.assertIn("An undo hides", self.ok(ana.sync("update")))     # the timer runs again
        self.assertIn("Good bread.", ana.shown("places.json"))
        self.ok(ana.sync("save", "Third"))
        self.assertIn("Great bread.", ana.shown("places.json"))


    def test_with_no_network_the_phones_still_get_the_change(self):
        ana, _ = self.two_writers()
        ana.live.mkdir()
        self.remote.rename(self.top / "gone.git")
        ana.edit("places.json", "Good bread.", "Great bread.")
        code, text = ana.sync("save", "Better words")
        self.assertEqual(1, code)
        self.assertIn("saved on this machine only", text)
        self.assertIn("Great bread.", ana.shown("places.json"))


class PublishedCopy(SyncCase):
    def test_the_container_can_read_it_on_a_machine_that_hides_new_files(self):
        ana = self.one_folder()
        old = os.umask(0o077)
        self.addCleanup(os.umask, old)
        self.ok(ana.sync("save", "First"))
        modes = {oct(p.stat().st_mode & 0o777) for p in (ana.live, *ana.live.rglob("*")) if p.name != "current"}
        self.assertEqual({"0o755", "0o644"}, modes)

    """live.py on its own, with no checks and no git."""

    def setUp(self):
        super().setUp()
        self.data = self.top / "data"
        write_trip(self.data)
        for patch in (mock.patch.object(tripdata, "TRIPS", self.data / "trips"),
                      mock.patch.dict(os.environ, {"TRIP_LIVE": str(self.top / "live")})):
            patch.start()
            self.addCleanup(patch.stop)

    def published(self):
        live.publish()
        return sorted(p.relative_to(live.current()).as_posix() for p in live.current().rglob("*") if not p.is_dir())

    def test_it_holds_the_allowlist_and_no_private_file(self):
        trips = self.data / "trips"
        secret = self.data / "profile/ana/README.md"
        (trips / "lisbon/research/lisbon/link.md").symlink_to(secret)
        (trips / "lisbon/research/people").symlink_to(self.data / "profile")
        (trips / "lisbon/passport.json").write_text("{}")
        (trips / "draft").mkdir()
        (trips / "draft/trip.json").write_text("{}")       # not in trips.json
        (trips / "lisbon/maps").mkdir()
        (trips / "lisbon/maps/2027-04-09.jpg").write_bytes(b"map")
        self.assertEqual(["lisbon/maps/2027-04-09.jpg", "lisbon/places.json",
                          "lisbon/research/lisbon/food/README.md", "lisbon/research/lisbon/food/bakeries.md",
                          "lisbon/schedule.json", "lisbon/trip.json", "trips.json"], self.published())

    def test_a_trip_that_leaves_the_list_leaves_the_phones(self):
        self.published()
        (self.data / "trips/trips.json").write_text("[]")
        self.assertEqual(["trips.json"], self.published())

    def test_only_the_last_five_copies_stay(self):
        names = []
        for number in range(7):
            (self.data / "trips/lisbon/trip.json").write_text(json.dumps({**TRIP, "title": f"Copy {number}"}))
            names.append(live.publish())
        self.assertEqual(names[-5:], [p.name for p in live.releases()])
        self.assertEqual(names[-1], live.current().name)
        # The container sees the folder under another path, so the link must be a relative one.
        self.assertFalse(os.readlink(live.folder() / "current").startswith("/"))


class FakeDocker:
    """The image tags, and the version that runs. `broken` versions start and never answer."""

    def __init__(self, tags=None, broken=(), code_status=""):
        self.tags, self.broken, self.code_status = dict(tags or {}), broken, code_status
        self.running, self.commands = self.tags.get("current"), []

    def run(self, *command, quiet=False):
        self.commands.append(command[:2])
        if command[:2] == ("docker", "build"):
            self.tags["next"] = "new"
        elif command[:2] == ("docker", "tag"):
            source, target = (name.split(":")[1] for name in command[2:])
            self.tags[target] = self.tags[source]
        elif command[:2] == ("docker", "compose"):
            self.running = self.tags["current"]
        return self.code_status if command[:2] == ("git", "status") else ""

    def answers(self):
        return self.running not in (None, *self.broken)


class Deploying(SyncCase):
    def deploy(self, command, docker, publish=None):
        clock = mock.Mock()
        clock.time.side_effect = range(0, 10_000, 10)
        with mock.patch.multiple(deploy, run=docker.run, image_id=docker.tags.get,
                                 answers=docker.answers, time=clock), \
                mock.patch.multiple(sync, check_data=mock.Mock(), publish=publish or mock.Mock(),
                                    one_at_a_time=contextlib.nullcontext), \
                mock.patch.object(live, "folder", lambda: self.top / "live"), \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()) as err:
            return deploy.main([command]), err.getvalue()

    def test_the_first_start(self):
        docker = FakeDocker()
        self.assertEqual((0, ""), self.deploy("start", docker))
        self.assertEqual("new", docker.running)
        self.assertNotIn("previous", docker.tags)

    def test_a_first_start_that_fails_has_nothing_to_go_back_to(self):
        code, text = self.deploy("start", FakeDocker(broken=("new",)))
        self.assertEqual(1, code)
        self.assertIn("docker compose logs", text)

    def test_a_good_update_keeps_the_last_version_for_rollback(self):
        docker = FakeDocker({"current": "old"})
        self.assertEqual(0, self.deploy("update", docker)[0])
        self.assertEqual(("new", "old"), (docker.running, docker.tags["previous"]))
        self.assertEqual(0, self.deploy("rollback", docker)[0])
        self.assertEqual("old", docker.running)

    def test_the_same_code_twice_keeps_the_version_to_go_back_to(self):
        docker = FakeDocker({"current": "new", "previous": "old"})
        self.assertEqual(0, self.deploy("start", docker)[0])
        self.assertEqual("old", docker.tags["previous"])

    def test_a_version_that_does_not_answer_brings_the_last_one_back(self):
        docker = FakeDocker({"current": "old"}, broken=("new",))
        code, text = self.deploy("start", docker)
        self.assertEqual(1, code)
        self.assertIn("the last version is back", text)
        self.assertEqual("old", docker.running)

    def test_unsaved_code_stops_an_update_before_it_changes_anything(self):
        docker = FakeDocker({"current": "old"}, code_status=" M web/src/App.jsx\n")
        code, text = self.deploy("update", docker)
        self.assertEqual(1, code)
        self.assertIn("unsaved code", text)
        self.assertEqual([("git", "status")], docker.commands)

    def test_broken_trips_stop_a_start_before_the_build(self):
        docker = FakeDocker({"current": "old"})
        code, _ = self.deploy("start", docker, publish=mock.Mock(side_effect=TripError("broken")))
        self.assertEqual((1, "old", []), (code, docker.running, docker.commands))

    def test_rollback_needs_an_earlier_version(self):
        self.assertIn("no earlier version", self.deploy("rollback", FakeDocker({"current": "old"}))[1])


if __name__ == "__main__":
    unittest.main()
