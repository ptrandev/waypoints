"""Tests for check-public.py, the guard that keeps private words out of this public repo.

This file is public too, so it builds its false key from two parts.
"""

import contextlib
import io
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


class Guard(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve() / "planner"
        self.root.mkdir()
        git(self.root, "init", "--quiet")
        self.use_data(Path(temp.name).resolve() / "private")
        for patch in (mock.patch.object(check_public, "ROOT", self.root), mock.patch.dict(os.environ, git_env(), clear=True)):
            patch.start()
            self.addCleanup(patch.stop)

    def use_data(self, folder):
        (folder / "profile" / "marisol").mkdir(parents=True)
        (folder / "trips" / "porto-2031").mkdir(parents=True)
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

    def check(self, *flags):
        err = io.StringIO()
        with mock.patch.object(sys, "argv", ["check-public.py", *flags]), contextlib.redirect_stderr(err):
            code = check_public.main()
        self.assertEqual(bool(code), bool(err.getvalue()))
        return err.getvalue()

    def test_clean_files_pass(self):
        self.stage("README.md", "A planner. The marisolas are not a name.\n")
        self.stage(".env.example", "TRIP_DATA=\n")
        self.assertEqual("", self.check())

    def test_it_finds_each_kind_of_private_word(self):
        for number, (text, word) in enumerate((("Ask Marisol first.", "marisol"), ("see trips/porto-2031/", "porto-2031"),
                                               ("We sleep at the blue heron hotel.", "Blue Heron Hotel"))):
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
