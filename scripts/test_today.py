"""Tests for `trip.py now`, `brief`, and `due`: what a traveler reads on the phone, on the day."""

import copy
import json
import os
import unittest
from datetime import datetime, timezone
from unittest import mock

import today
import tripdata
from test_trip import META, PLACES, SCHEDULE, TripCase

DAY = "2027-04-09"      # the first day of the test trip. The second day is open.


def edited(places, place_id, **changes):
    return [{**p, **changes} if p["id"] == place_id else p for p in places]


def clock_at(*utc):
    """Stop the clock of today.py at one moment, in UTC."""
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(*utc, tzinfo=timezone.utc).astimezone(tz)
    return mock.patch.object(today, "datetime", Clock)


class TodayCase(TripCase):
    def setUp(self):
        super().setUp()
        patch = mock.patch.dict(os.environ, {"TRIP_APP_URL": "https://trips.example"})
        patch.start()
        self.addCleanup(patch.stop)

    def now(self, clock, day=DAY):
        code, text = self.run_cli("now", "--at", f"{day}T{clock}")
        self.assertEqual(0, code, text)
        return text

    def brief(self, moment, *more):
        code, text = self.run_alone("brief", "--at", moment, *more)
        self.assertEqual(0, code, text)
        return text

    def add_trip(self, trip_id, meta):
        folder = self.data / "trips" / trip_id
        folder.mkdir()
        (folder / "trip.json").write_text(json.dumps(meta))
        (folder / "places.json").write_text("[]")
        ids = tripdata.trip_ids()
        (self.data / "trips" / "trips.json").write_text(json.dumps([*ids, trip_id]))


class NextStop(TodayCase):
    def test_before_the_first_stop(self):
        self.assertIn("09:00: Station. Arrive", self.now("07:00"))

    def test_a_stop_that_starts_this_minute_is_the_next_one(self):
        self.assertIn("09:00: Station", self.now("09:00"))

    def test_between_two_stops(self):
        text = self.now("09:01")
        self.assertIn("12:00: Bistro. Lunch", text)
        self.assertIn("Transit: Blue line. https://www.google.com/maps/dir/", text)
        self.assertIn("If full: Diner", text)
        self.assertIn("https://trips.example/?trip=test-trip&view=go", text)

    def test_after_the_last_stop(self):
        self.assertIn("Every timed stop has started. The last one is Bistro.", self.now("12:01"))

    def test_an_open_day(self):
        self.assertIn("It is an open day", self.now("10:00", "2027-04-10"))

    def test_a_day_without_times_shows_its_first_stop(self):
        schedule = copy.deepcopy(SCHEDULE)
        for stop in schedule["days"][0]["stops"]:
            stop["time"] = None
        self.write("schedule", schedule)
        self.assertIn("No time set: Station", self.now("20:00"))

    def test_nearby_leaves_out_planned_and_skipped_places(self):
        text = self.now("11:00")
        self.assertIn("Nearby, 111 m: Diner", text)
        self.assertNotIn("Skipped", text)
        self.assertNotIn("m: Bistro", text)

    def test_the_clock_is_the_one_at_the_destination(self):
        # 23:30 UTC on Apr 8 is 08:30 on Apr 9 in Tokyo, and the trip has started there.
        self.write("trip", {**META, "timezone": "Asia/Tokyo"})
        with clock_at(2027, 4, 8, 23, 30):
            code, text = self.run_alone("now")
        self.assertEqual(0, code, text)
        self.assertIn("Fri Apr 9, 08:30", text)
        self.assertIn("09:00: Station", text)

    def test_outside_the_trip_it_says_when_the_trip_is(self):
        code, text = self.run_cli("now", "--at", "2027-05-01T10:00")
        self.assertEqual(1, code)
        self.assertIn("runs 2027-04-09 to 2027-04-10", text)

    def test_a_wrong_time_gets_an_example(self):
        code, text = self.run_cli("now", "--at", "noon")
        self.assertEqual(1, code)
        self.assertIn("2026-10-10T14:35", text)


class Allergies(TodayCase):
    def test_a_food_place_with_no_note_says_that_nobody_checked(self):
        self.write("trip", {**META, "allergies": ["peanuts"]})
        self.assertIn("Allergy (peanuts): not checked. Ask before you order.", self.now("11:00"))

    def test_the_note_shows_when_there_is_one(self):
        self.write("trip", {**META, "allergies": ["peanuts"]})
        self.write("places", edited(PLACES, "bistro", allergy="The satay holds peanuts."))
        self.assertIn("Allergy (peanuts): The satay holds peanuts.", self.now("11:00"))

    def test_a_stop_that_is_not_food_stays_quiet(self):
        self.write("trip", {**META, "allergies": ["peanuts"]})
        self.assertNotIn("Allergy", self.now("08:00"))

    def test_a_trip_without_allergies_stays_quiet(self):
        self.assertNotIn("Allergy", self.now("11:00"))


class Brief(TodayCase):
    def test_the_morning_plan_lists_the_day(self):
        text = self.brief(f"{DAY}T07:00", "--hour", "7")
        self.assertIn("Fri Apr 9: Arrive", text)
        self.assertIn("12:00  Bistro ★", text)

    def test_an_open_day_still_gets_a_message(self):
        self.assertIn("Sat Apr 10: an open day", self.brief("2027-04-10T07:00"))

    def test_it_is_silent_at_another_hour(self):
        self.assertEqual("", self.brief(f"{DAY}T08:00", "--hour", "7"))

    def test_it_warns_14_7_and_2_days_before_and_on_no_other_day(self):
        for date, days in (("2027-03-26", 14), ("2027-04-02", 7), ("2027-04-07", 2)):
            with self.subTest(days=days):
                text = self.brief(f"{date}T07:00")
                self.assertIn(f"Lisbon 2027 starts in {days} days.", text)
                self.assertIn("Bistro: no hours", text)
        for date in ("2027-03-27", "2027-04-08", "2027-04-11"):
            with self.subTest(date=date):
                self.assertEqual("", self.brief(f"{date}T07:00"))


class Due(TodayCase):
    def due(self):
        code, text = self.run_cli("due")
        self.assertEqual(0, code, text)
        return text

    def test_planned_places_fallbacks_and_kept_places_need_their_facts(self):
        self.write("places", edited(PLACES, "deli", pick="keep"))
        text = self.due()
        for name in ("Bistro", "Diner", "Deli"):
            self.assertIn(f"{name}: no hours", text)
        self.assertNotIn("Bakery", text)

    def test_a_confirmed_place_drops_off_the_list(self):
        hours = "Daily 9:00-17:00, confirmed Apr 1, 2027"
        self.write("places", edited(edited(PLACES, "bistro", hours=hours), "diner", hours=hours))
        self.assertIn("Nothing is open", self.due())

    def test_doubtful_words_keep_a_place_on_the_list(self):
        for hours in ("Daily 9:00-17:00", "9:00-17:00, unverified", "sources conflict, confirmed Apr 1, 2027",
                      "9:00-17:00, not confirmed", "9:00-17:00, to be confirmed"):
            with self.subTest(hours):
                self.write("places", edited(PLACES, "bistro", hours=hours))
                self.assertIn("Bistro: hours not confirmed", self.due())

    def test_open_tasks_in_prep_are_on_the_list(self):
        (self.folder / "prep").mkdir()
        (self.folder / "prep" / "flights.md").write_text("- [ ] Pick a seat\n- [x] Buy the ticket\n")
        text = self.due()
        self.assertIn("To do: Pick a seat", text)
        self.assertNotIn("Buy the ticket", text)


class UnfinishedTrip(TodayCase):
    """Trips that still hold the words of the template, next to one that is under way."""

    def setUp(self):
        super().setUp()
        template = json.loads((tripdata.ROOT / "templates" / "trip" / "trip.json").read_text())
        self.add_trip("raw", template)
        # `trip.py new` fills in the dates. The time zone waits for the first conversation.
        self.add_trip("new", {**template, "startDate": "2027-04-09", "endDate": "2027-04-12",
                              "timezone": "Area/City"})

    def test_no_command_crashes(self):
        for trip in ("raw", "new"):
            for command in (["find", trip], ["day", trip], ["areas", trip], ["link", trip], ["build", trip],
                            ["due", trip], ["now", trip], ["show", trip, "x"], ["list"], ["now"], ["brief"]):
                with self.subTest(command):
                    code, text = self.run_alone(*command)
                    self.assertTrue(code == 0 or text.startswith("error: "), text)

    def test_it_does_not_silence_the_trip_that_is_under_way(self):
        with clock_at(2027, 4, 9, 7, 0):      # 08:00 in Lisbon
            for command, expected in (("brief", "Fri Apr 9: Arrive"), ("now", "09:00: Station")):
                with self.subTest(command):
                    code, text = self.run_alone(command)
                    self.assertEqual(0, code, text)
                    self.assertIn(expected, text)


if __name__ == "__main__":
    unittest.main()
