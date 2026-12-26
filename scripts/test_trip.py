"""Tests for the scripts. Run from the repo root: python3 -m unittest discover -s scripts

Each test works on a small trip in a temporary folder, never on the real trips.
test_today.py uses the same trip.
"""

import contextlib
import copy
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

sys.path.insert(0, str(Path(__file__).parent))
import schedule_md
import trip as cli
import tripdata
from tripdata import Trip

check_places = import_module("check-places")

META = {
    "title": "Lisbon 2027", "startDate": "2027-04-09", "endDate": "2027-04-10", "hub": "lis",
    "timezone": "Europe/Lisbon", "region": {"navigation": "google"},
    "cities": [{"id": "lis", "name": "Lisbon", "nameLocal": "Lisboa"}],
    "areas": [{"id": "baixa", "name": "Baixa", "city": "lis", "center": [38.71, -9.137]},
              {"id": "belem", "name": "Belém", "city": "lis", "center": [38.697, -9.206]}],
}


def place(place_id, lat=38.71, lng=-9.137, **more):
    return {"id": place_id, "name": place_id.title(), "city": "lis", "category": "food",
            "why": "A good room.", "lat": lat, "lng": lng, **more}


PLACES = [
    place("bistro", anchor=True, substitutes=[{"id": "diner", "when": "full"}]),
    place("diner", 38.711), place("bakery", 38.712), place("deli", 38.713),
    place("skipped", 38.7101, visit={"date": "2027-04-09", "verdict": "skip"}),
    place("harbour", 38.697, -9.206),
]
SCHEDULE = {
    "extraStops": {"station": {"name": "Station", "address": "1 Main St", "lat": 38.714, "lng": -9.122}},
    "days": [{"date": "2027-04-09", "city": "lis", "theme": "Arrive", "stops": [
        {"time": "09:00", "ref": "station", "what": "Arrive"},
        {"time": "12:00", "ref": "bistro", "what": "Lunch, C$20"}],
        "legs": [{"mode": "transit", "stops": [0, 1], "note": "Blue line"}]}],
}


class TripCase(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.data = Path(temp.name).resolve()
        self.folder = self.data / "trips" / "test-trip"
        self.folder.mkdir(parents=True)
        self.write("../trips", ["test-trip"])
        for name, data in (("trip", META), ("places", PLACES), ("archive", []), ("schedule", SCHEDULE)):
            self.write(name, data)
        for name, folder in (("DATA", self.data), ("TRIPS", self.data / "trips")):
            patch = mock.patch.object(tripdata, name, folder)
            patch.start()
            self.addCleanup(patch.stop)

    def write(self, name, data):
        (self.folder / f"{name}.json").write_text(json.dumps(copy.deepcopy(data)))

    def read(self, name):
        return json.loads((self.folder / f"{name}.json").read_text())

    def ids(self, name):
        return [p["id"] for p in self.read(name)]

    def run_cli(self, command, *args, stdin=""):
        return self.run_alone(command, "test-trip", *args, stdin=stdin)

    def run_alone(self, *args, stdin=""):
        """A command, with its words as they are. `run_cli` adds the trip."""
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err), \
                mock.patch.object(sys, "stdin", io.StringIO(stdin)):
            code = cli.main(list(args))
        return code, out.getvalue() + err.getvalue()

    def problems(self):
        return "\n".join(check_places.check(Trip("test-trip")))


class Choosing(TripCase):
    def test_keep_then_undo(self):
        self.run_cli("keep", "bakery")
        self.assertEqual("keep", next(p for p in self.read("places") if p["id"] == "bakery")["pick"])
        self.run_cli("undo", "bakery")
        self.assertNotIn("pick", next(p for p in self.read("places") if p["id"] == "bakery"))

    def test_cut_moves_the_full_record_and_undo_brings_it_back(self):
        before = next(p for p in self.read("places") if p["id"] == "deli")
        self.run_cli("cut", "deli", "--reason", "too far")
        self.assertNotIn("deli", self.ids("places"))
        self.assertEqual([{**before, "cutReason": "too far"}], self.read("archive"))
        self.run_cli("undo", "deli")
        self.assertEqual([], self.read("archive"))
        self.assertEqual(before, next(p for p in self.read("places") if p["id"] == "deli"))

    def test_a_scheduled_place_cannot_be_cut(self):
        code, text = self.run_cli("cut", "bistro")
        self.assertEqual(1, code)
        self.assertIn("on the schedule for Fri Apr 9", text)
        self.assertIn("bistro", self.ids("places"))

    def test_a_fallback_cannot_be_cut(self):
        code, text = self.run_cli("cut", "diner")
        self.assertEqual(1, code)
        self.assertIn("fallback for Bistro", text)

    def test_many_cuts_at_once_lose_nothing(self):
        ids = [f"p{n}" for n in range(12)]
        self.write("places", PLACES + [place(i) for i in ids])
        script = Path(tripdata.__file__).with_name("trip.py")
        env = {**os.environ, "TRIP_DATA": str(self.data)}
        runs = [subprocess.Popen([sys.executable, str(script), "cut", "--exact", "test-trip", i],
                                 env=env, stdout=subprocess.DEVNULL) for i in ids]
        self.assertEqual([0] * len(ids), [run.wait() for run in runs])
        self.assertEqual(sorted(ids), sorted(self.ids("archive")))
        self.assertEqual([p["id"] for p in PLACES], self.ids("places"))

    def test_a_crash_between_the_two_files_never_loses_the_place(self):
        real, calls = tripdata.write_json, []

        def full_disk(path, data):
            calls.append(path.name)
            if len(calls) == 2:
                raise OSError("No space left on device")
            real(path, data)

        for command in ("cut", "undo"):
            calls.clear()
            with mock.patch.object(tripdata, "write_json", full_disk), self.assertRaises(OSError):
                self.run_cli(command, "deli")
            self.assertIn("deli", self.ids("places") + self.ids("archive"))
            self.assertEqual(0, self.run_cli(command, "deli")[0])
            self.assertEqual(1, (self.ids("places") + self.ids("archive")).count("deli"))

    def test_a_repeated_cut_by_id_never_takes_another_place(self):
        self.write("places", [*PLACES, place("deli-two")])
        self.run_cli("cut", "--exact", "deli")
        code, _ = self.run_cli("cut", "--exact", "deli")
        self.assertEqual(1, code)
        self.assertIn("deli-two", self.ids("places"))

    def test_places_with_old_records_do_not_block_each_other(self):
        old = [{k: v for k, v in place(i).items() if k != "why"} for i in ("old-a", "old-b")]
        self.write("archive", old)
        _, text = self.run_cli("undo", "old-a")
        self.assertIn("To fix: old-a: why is missing", text)
        self.run_cli("undo", "old-b")
        self.assertEqual(0, self.run_cli("set", "old-a", "why", "Good.")[0])
        self.assertIn("old-b: why is missing", self.problems())

    def test_undo_drops_a_fallback_that_is_gone(self):
        self.write("archive", [place("old", substitutes=[{"id": "gone", "when": "full"}, {"id": "deli", "when": "x"}])])
        self.run_cli("undo", "old")
        self.assertEqual([{"id": "deli", "when": "x"}], self.read("places")[-1]["substitutes"])
        self.assertEqual("", self.problems())

    def test_undo_refuses_a_city_that_left_the_trip(self):
        self.write("archive", [{**place("old"), "city": "porto"}])
        code, text = self.run_cli("undo", "old")
        self.assertEqual(1, code)
        self.assertIn("no city porto", text)
        self.assertEqual(["old"], self.ids("archive"))


class Editing(TripCase):
    def test_add_refuses_a_bad_place_and_saves_nothing(self):
        code, text = self.run_cli("add", stdin=json.dumps({**place("new"), "day": "2027-04-09"}))
        self.assertEqual(1, code)
        self.assertIn("schedule.json owns the day", text)
        self.assertNotIn("new", self.ids("places"))

    def test_add_refuses_a_place_that_was_cut(self):
        self.run_cli("cut", "deli")
        code, text = self.run_cli("add", stdin=json.dumps(place("deli")))
        self.assertEqual(1, code)
        self.assertIn("exists already", text)

    def test_set_takes_json_and_plain_text(self):
        self.run_cli("set", "deli", "hours", "Daily 9:00-17:00")
        self.run_cli("set", "deli", "optional", "true")
        deli = next(p for p in self.read("places") if p["id"] == "deli")
        self.assertEqual(("Daily 9:00-17:00", True), (deli["hours"], deli["optional"]))

    def test_set_keeps_text_as_text_and_refuses_bad_json(self):
        self.run_cli("set", "deli", "estimatedCost", "20")
        self.assertEqual("20", next(p for p in self.read("places") if p["id"] == "deli")["estimatedCost"])
        self.assertIn("takes a JSON value", self.run_cli("set", "deli", "anchor", "yes")[1])
        self.assertIn("must be a number", self.run_cli("set", "deli", "lat", '"north"')[1])

    def test_add_refuses_a_number_where_text_belongs(self):
        self.assertIn("estimatedCost must be text", self.run_cli("add", stdin=json.dumps(place("new", estimatedCost=20)))[1])

    def test_daynote_updates_the_readable_schedule(self):
        self.run_cli("daynote", "2027-04-09", "Bring cash")
        self.assertIn("**Note:** Bring cash", (self.folder / "SCHEDULE.md").read_text())


class Lookups(TripCase):
    def test_an_unclear_name_lists_the_matches(self):
        code, text = self.run_cli("show", "b")
        self.assertEqual(1, code)
        self.assertIn("bistro", text)
        self.assertIn("bakery", text)

    def test_day_shows_fallbacks_and_leaves_out_skipped_places(self):
        _, text = self.run_cli("day", "2027-04-09")
        self.assertIn("else Diner: full", text)
        self.assertIn("bakery", text)
        self.assertNotIn("skipped", text)

    def test_nearby_puts_kept_places_first(self):
        self.run_cli("keep", "deli")
        _, text = self.run_cli("near", "bistro")
        self.assertLess(text.index("deli"), text.index("diner"))

    def test_area_is_the_nearest_center(self):
        trip = Trip("test-trip")
        self.assertEqual("belem", trip.area(trip.by_id["harbour"])["id"])
        self.assertIsNone(trip.area(place("far", 39.5)))


class Maps(unittest.TestCase):
    def test_two_stops_far_apart_both_stay_on_the_map(self):
        far_flags = import_module("day-cards").far_flags
        airport, hotel, cafe = ({"lat": lat, "lng": -9.1} for lat in (39.7, 38.7, 38.71))
        self.assertEqual([False, False], far_flags([airport, hotel]))
        self.assertEqual([True, False, False], far_flags([airport, hotel, cafe]))


class Checking(TripCase):
    def edit_day(self, **changes):
        schedule = copy.deepcopy(SCHEDULE)
        schedule["days"][0].update(changes)
        self.write("schedule", schedule)

    def test_the_fixture_passes(self):
        self.assertEqual("", self.problems())

    def test_a_stop_must_exist(self):
        self.edit_day(stops=[{"time": "09:00", "ref": "ghost"}], legs=[])
        self.assertIn("neither a live place nor an extra stop", self.problems())

    def test_times_go_forward(self):
        self.edit_day(stops=[{"time": "12:00", "ref": "station"}, {"time": "09:00", "ref": "bistro"}])
        self.assertIn("before the stop above it", self.problems())

    def test_a_leg_joins_neighbours(self):
        self.edit_day(legs=[{"mode": "walk", "stops": [0, 5]}])
        self.assertIn("follow each other", self.problems())

    def test_a_long_why_fails(self):
        self.write("places", [*PLACES, place("wordy", why="word " * 26)])
        self.assertIn("why runs 26 words", self.problems())

    def test_a_stale_schedule_file_fails(self):
        self.run_cli("build")
        self.assertEqual([], check_places.check_trip("test-trip"))
        self.edit_day(theme="Changed")
        self.assertIn("SCHEDULE.md is out of date", check_places.check_trip("test-trip")[0])


class Rendering(TripCase):
    def test_a_leg_links_by_name_and_mode(self):
        text = schedule_md.render(Trip("test-trip"))
        self.assertIn("[Transit to 2](https://www.google.com/maps/dir/?api=1&origin=Station%2C%201%20Main%20St", text)
        self.assertIn("travelmode=transit", text)
        self.assertIn("Lunch, C\\$20", text)

    def test_amap_links_put_longitude_first(self):
        self.write("trip", {**META, "region": {"navigation": "amap"}})
        text = schedule_md.render(Trip("test-trip"))
        self.assertIn("from=-9.122,38.714,Station", text)


class WhereTheDataLives(unittest.TestCase):
    """The environment, then .env, then data/, then the demo. web/server/config.js does the same."""

    def test_each_place_wins_over_the_next_one(self):
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(tripdata, "ROOT", Path(temp).resolve()), \
                mock.patch.dict(os.environ):
            root = tripdata.ROOT
            os.environ.pop("TRIP_DATA", None)
            self.assertEqual(root / "demo", tripdata.data_folder())
            (root / "data").mkdir()
            self.assertEqual(root / "data", tripdata.data_folder())
            (root / ".env").write_text("# mine\nTRIP_DATA='from-file'\n")
            self.assertEqual(root / "from-file", tripdata.data_folder())
            os.environ["TRIP_DATA"] = "~/from-env"
            self.assertEqual((Path.home() / "from-env").resolve(), tripdata.data_folder())

    def test_an_empty_line_in_env_counts_as_unset(self):
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(tripdata, "ROOT", Path(temp).resolve()), \
                mock.patch.dict(os.environ, {"TRIP_DATA": ""}):
            (tripdata.ROOT / ".env").write_text("TRIP_DATA=\n")
            self.assertEqual(tripdata.ROOT / "demo", tripdata.data_folder())


class StartingOut(unittest.TestCase):
    """A new user's first commands, run as they type them."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.data = Path(temp.name).resolve() / "my trips"

    def trip(self, *args):
        script = Path(tripdata.__file__).with_name("trip.py")
        done = subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True,
                              env={**os.environ, "TRIP_DATA": str(self.data)})
        self.assertNotIn("Traceback", done.stderr)
        return done.returncode, done.stdout + done.stderr

    def new(self, trip_id="lisbon-2027", start="2027-04-09", end="2027-04-12"):
        return self.trip("new", trip_id, "Lisbon 2027", start, end)

    def test_a_new_folder_and_a_new_trip_pass_every_check(self):
        self.assertEqual(0, self.trip("init", str(self.data))[0])
        self.assertEqual(0, self.trip("check")[0])
        self.assertEqual(0, self.new()[0])
        code, text = self.trip("check")
        self.assertEqual(0, code, text)
        self.assertIn("lisbon-2027  Lisbon 2027  2027-04-09 to 2027-04-12", self.trip("list")[1])

    def test_init_refuses_a_folder_that_is_not_empty(self):
        self.data.mkdir()
        (self.data / "diary.txt").write_text("mine")
        code, text = self.trip("init", str(self.data))
        self.assertEqual(1, code)
        self.assertIn("not empty", text)
        self.assertEqual(["diary.txt"], [p.name for p in self.data.iterdir()])

    def test_new_refuses_a_bad_trip_and_leaves_nothing_behind(self):
        self.trip("init", str(self.data))
        self.new()
        for wrong, reason in ((("Lisbon 2028",), "is not a trip id"), (("../out",), "is not a trip id"),
                              (("lisbon-2027",), "exists already"),
                              (("porto", "2027-04-12", "2027-04-09"), "before it starts"),
                              (("porto", "April 9", "2027-04-12"), "YYYY-MM-DD")):
            with self.subTest(wrong):
                code, text = self.new(*wrong)
                self.assertEqual(1, code)
                self.assertIn(reason, text)
        self.assertEqual(["lisbon-2027"], json.loads((self.data / "trips" / "trips.json").read_text()))
        self.assertEqual(["lisbon-2027"], [p.name for p in (self.data / "trips").iterdir() if p.is_dir()])

    def test_new_refuses_a_date_without_hyphens(self):
        # Python reads 20270409 as a date, but every script compares the dates as text.
        self.trip("init", str(self.data))
        code, text = self.new("lisbon-2027", "20270409", "20270412")
        self.assertEqual(1, code)
        self.assertIn("YYYY-MM-DD", text)


class Links(TripCase):
    def test_a_link_opens_one_place_on_one_day(self):
        with mock.patch.dict(os.environ, {"TRIP_APP_URL": "https://trips.example/"}):
            _, text = self.run_cli("link", "--day", "2027-04-09", "--place", "bistro")
        self.assertEqual("https://trips.example/?trip=test-trip&view=plan&day=2027-04-09&place=bistro\n", text)


if __name__ == "__main__":
    unittest.main()
