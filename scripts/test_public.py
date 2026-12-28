"""Tests for check-public.py, the guard that keeps private words out of this public repo.

This file is public too, so it builds its false key from two parts.
"""

import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from importlib import import_module
from pathlib import Path
from unittest import mock

from test_sync import git, git_env

check_public = import_module("check-public")
KEY = "ghp_" + "a1B2c3D4e5" * 4
MAIL = "marta@" + "home.test"


class Guard(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve() / "waypoints"
        self.root.mkdir()
        git(self.root, "init", "--quiet")
        self.use_data(Path(temp.name).resolve() / "private")
        for patch in (mock.patch.object(check_public, "ROOT", self.root), mock.patch.dict(os.environ, git_env(), clear=True)):
            patch.start()
            self.addCleanup(patch.stop)

    def use_data(self, folder):
        (folder / "profile" / "marisol").mkdir(parents=True)
        trip = folder / "trips" / "porto-2031"
        trip.mkdir(parents=True)
        for name, rows in (("places", [("por-old-press", "Old Press", "food"), ("por-inn", "Ribeira Inn", "accommodation")]),
                           ("archive", [("por-cut-bar", "Cut Bar", "nightlife")])):
            (trip / f"{name}.json").write_text(json.dumps([dict(zip(("id", "name", "category"), row)) for row in rows]))
        (folder / "private-words.txt").write_text("# One on each line\nBlue Heron Hotel\n\n")
        patch = mock.patch.object(check_public, "DATA", folder)
        patch.start()
        self.addCleanup(patch.stop)

    def write(self, name, text="Nothing private.\n"):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        return name

    def stage(self, name, text="Nothing private.\n"):
        git(self.root, "add", "--force", self.write(name, text))

    def check(self, *flags, stdin=""):
        err = io.StringIO()
        with mock.patch.object(sys, "argv", ["check-public.py", *flags]), contextlib.redirect_stderr(err), \
                mock.patch.object(sys, "stdin", io.StringIO(stdin)):
            code = check_public.main()
        self.assertEqual(bool(code), bool(err.getvalue()))
        return err.getvalue()

    def test_clean_files_pass(self):
        self.stage("README.md", "A planner. The marisolas are not a name.\n")
        self.stage(".env.example", "TRIP_DATA=\n")
        self.assertEqual("", self.check())

    def test_it_finds_each_kind_of_private_word(self):
        for number, (text, word) in enumerate((("Ask Marisol first.", "marisol"), ("see trips/porto-2031/", "porto-2031"),
                                               ("We sleep at the Blue Heron Hotel.", "blue heron hotel"),
                                               ("place=por-old-press", "por-old-press"), ("and por-cut-bar", "por-cut-bar"),
                                               ("the ribeira inn", "ribeira inn"))):
            with self.subTest(word):
                self.stage(f"docs/{number}.md", text)
                self.assertIn(f"docs/{number}.md: it holds the private word {word!r}", self.check())

    def test_it_finds_a_private_word_in_a_file_name(self):
        self.stage("docs/marisol.md")
        self.assertIn("'marisol'", self.check())

    def test_it_finds_a_key_and_does_not_print_it(self):
        self.stage("web/config.js", f"const token = '{KEY}';\n")
        text = self.check()
        self.assertIn("web/config.js: it holds a key or a token", text)
        self.assertNotIn(KEY, text)

    def test_the_name_of_a_public_place_passes(self):
        self.stage("README.md", "Dinner at Old Press.\n")
        self.assertEqual("", self.check())

    def test_it_finds_an_address_or_a_home_folder(self):
        for number, (text, what) in enumerate((
                (f"Write to {MAIL}.", "an e-mail address"), ("cd /Users/" + "marta/trips", "a home folder path"),
                ("cd /home/" + "marta/trips", "a home folder path"), ("https://nas.tail" + "1a2b3.ts.net/", "a private network"))):
            with self.subTest(what):
                self.stage(f"docs/{number}.md", text)
                self.assertIn(f"docs/{number}.md: it holds ", self.check())
                self.assertIn(what, self.check())

    def test_an_example_address_passes(self):
        self.stage("a.md", "git@github.com:you/trips.git, you@example.com, noreply@anthropic.com, /home/node, /Users/you/x\n")
        self.assertEqual("", self.check())

    def test_a_photo_with_a_place_in_it(self):
        jpg, webp, png = b"\xff\xd8\xff\xe1\0\0Exif\0\0II*\0", b"RIFF\0\0\0\0WEBPEXIF\0\0\0\0II*\0", b"\x89PNG\0\0\0\0eXIfII*\0"
        place, other = b"\x25\x88\x04\0", b"\x12\x01\x03\0"
        for name, head, tag, found in (("home.jpg", jpg, place, True), ("map.jpg", jpg, other, False), ("home.webp", webp, place, True),
                                       ("map.webp", webp, other, False), ("home.png", png, place, True)):
            (self.root / name).write_bytes(head + tag + bytes(20))
            git(self.root, "add", name)
            self.assertEqual(found, f"{name}: the photo says where" in self.check())

    def test_a_commit_message(self):
        note = self.root / "message"
        note.write_text("Fix the map for Marisol\n")
        self.assertIn("the commit message: it holds the private word 'marisol'", self.check("--message", str(note)))
        note.write_text("Fix the map\n")
        self.assertEqual("", self.check("--message", str(note)))

    def push_check(self):
        tip = git(self.root, "rev-parse", "HEAD").strip()
        return self.check("--push", stdin=f"refs/heads/main {tip} refs/heads/main {'0' * 40}\n")

    def test_a_push_reads_the_commits_that_skipped_the_first_check(self):
        self.stage("a.md", "Marisol\n")
        git(self.root, "commit", "--quiet", "--message", "one")
        self.stage("a.md", "Clean\n")
        git(self.root, "commit", "--quiet", "--message", f"two, ask {MAIL}")
        text = self.push_check()
        self.assertIn("a.md: it holds the private word 'marisol'", text)      # the second commit removed it
        self.assertIn("an e-mail address", text)
        git(self.root, "update-ref", "refs/remotes/origin/main", "HEAD")      # GitHub has them already
        self.assertEqual("", self.push_check())
        self.assertEqual("", self.check("--push", stdin=f"(delete) {'0' * 40} refs/heads/old {'1' * 40}\n"))

    def test_the_license_may_name_its_author_but_holds_no_key(self):
        self.stage("LICENSE", "Copyright 2031 Marisol\n")
        self.assertEqual("", self.check())
        self.stage("LICENSE", KEY)
        self.assertIn("LICENSE: it holds a key", self.check())

    def test_private_files_never_pass(self):
        for name in ("data/README.md", ".live/current/trips.json", ".env", ".env.local", "web/.env"):
            with self.subTest(name):
                self.stage(name)
                self.assertIn(f"{name}: this file is private", self.check())

    def test_a_data_folder_with_another_name_in_this_repo_is_private_too(self):
        self.use_data(self.root / "my-trips")
        self.stage("my-trips/profile/preferences.md")
        self.assertIn("my-trips/profile/preferences.md: this file is private", self.check())

    def test_it_reads_the_staged_version(self):
        self.stage("README.md", "Marisol\n")
        self.write("README.md", "Clean again, but not staged.\n")
        self.assertIn("'marisol'", self.check())
        self.stage("README.md", "Clean.\n")
        self.write("README.md", "Marisol, but not staged.\n")
        self.assertEqual("", self.check())

    def test_a_staged_delete_passes(self):
        self.stage("old.md", "Marisol\n")
        git(self.root, "commit", "--quiet", "--message", "before the guard")
        git(self.root, "rm", "--quiet", "old.md")
        self.assertEqual("", self.check())

    def test_all_reads_every_file_that_git_does_not_ignore(self):
        self.write(".gitignore", "/data/\n")
        self.write("data/diary.md", "Marisol\n")
        self.write("docs/new.md", "Marisol\n")
        text = self.check("--all")
        self.assertIn("docs/new.md", text)
        self.assertNotIn("diary", text)

    def test_all_works_with_a_deleted_file_and_a_linked_folder(self):
        # This repo links .claude/skills to skills/.
        self.stage("old.md")
        (self.root / "old.md").unlink()
        self.write("skills/trip.md")
        (self.root / "linked").symlink_to("skills")
        self.assertEqual("", self.check("--all"))

    def test_the_names_in_the_demo_are_public(self):
        self.use_data(self.root / "demo")
        self.stage("README.md", "Marisol goes to Porto.\n")
        self.assertEqual("", self.check())

    def test_the_command_fails_so_that_git_stops_the_commit(self):
        done = subprocess.run([sys.executable, check_public.__file__], capture_output=True, text=True,
                              env={**os.environ, "GIT_DIR": str(self.root / ".git"), "GIT_WORK_TREE": str(self.root)})
        self.assertEqual((0, ""), (done.returncode, done.stderr))
        self.stage("a.txt", KEY)
        done = subprocess.run([sys.executable, check_public.__file__], capture_output=True, text=True,
                              env={**os.environ, "GIT_DIR": str(self.root / ".git"), "GIT_WORK_TREE": str(self.root)})
        self.assertEqual(1, done.returncode)
        self.assertIn("a.txt: it holds a key", done.stderr)


if __name__ == "__main__":
    unittest.main()
