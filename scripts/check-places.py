#!/usr/bin/env python3
"""Check every trip's places.json, archive.json and schedule.json.

Run from the repo root:

    python3 scripts/check-places.py             # check every trip
    python3 scripts/check-places.py <trip-id>   # check one trip

The rules come from docs/trip-files.md:

- `places.json` holds live places only. It carries no `day`, `order`, `archived` or `links`:
  schedule.json owns the day, archive.json owns the cut places, and the app builds the links.
- `why` is required, in 25 words or fewer. `toOrder` takes 30 words or fewer.
- `anchor` and `optional` are booleans, and a place is never both.
- `pick` is `keep`, or it is absent.
- `substitutes` is an ordered array of `{ "id", "when" }`. Each id names another live place.
- `visit` is `{ "date", "verdict", "note" }`. A missed place carries no date.
- `schedule.json` names only live places and its own `extraStops`. Times go forward, and each
  leg joins stops in order. `SCHEDULE.md` matches it.
"""

import re
import sys

import schedule_md
from tripdata import STRUCTURED, TRAVEL_MODES, Trip, TripError, has_pin, trip_ids

MAX_WHEN_WORDS = 20
MAX_WORDS = {"why": 25, "toOrder": 30}
MAX_LEG_STOPS = 5      # Google Maps on a phone takes at most three waypoints
REQUIRED = ("name", "city", "category", "why")
RETIRED = {"day": "schedule.json owns the day", "order": "schedule.json owns the order",
           "archived": "a cut place belongs in archive.json", "links": "the app builds the links"}
TIME_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
VERDICTS = ("again", "fine", "skip", "missed")
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def check_fields(place, trip):
    place_id = place.get("id", "?")
    problems = [f"{place_id}: {key} is missing" for key in REQUIRED if not place.get(key)]
    problems += [f"{place_id}: remove {key}, because {why}" for key, why in RETIRED.items() if key in place]
    for key, limit in MAX_WORDS.items():
        count = len(str(place.get(key) or "").split())
        if count > limit:
            problems.append(f"{place_id}: {key} runs {count} words. The limit is {limit}. Put the detail in notes.")
    problems += [f"{place_id}: {key} must be text" for key, value in place.items()
                 if key not in STRUCTURED and value is not None and not isinstance(value, str)]
    problems += [f"{place_id}: {key} must be a number" for key in ("lat", "lng")
                 if place.get(key) is not None and not isinstance(place[key], (int, float))]
    if place.get("pick") not in (None, "keep"):
        problems.append(f"{place_id}: pick must be keep, or absent")
    if place.get("city") and not trip.city(place["city"]):
        problems.append(f"{place_id}: trip.json has no city {place['city']}")
    if place.get("research") and not (trip.folder / "research" / place["research"]).exists():
        problems.append(f"{place_id}: the note research/{place['research']} does not exist")
    return problems


def check_anchor(place):
    if "anchor" not in place:
        return []
    if not isinstance(place["anchor"], bool):
        return [f"{place.get('id', '?')}: anchor must be true or false"]
    return []


def check_optional(place):
    if "optional" not in place:
        return []
    place_id = place.get("id", "?")
    if not isinstance(place["optional"], bool):
        return [f"{place_id}: optional must be true or false"]
    if place["optional"] and place.get("anchor") is True:
        return [f"{place_id}: a place cannot be both an anchor and optional"]
    return []


def check_visit(place):
    if "visit" not in place:
        return []
    place_id = place.get("id", "?")
    visit = place["visit"]
    if not isinstance(visit, dict):
        return [f"{place_id}: visit must be an object with a verdict"]
    problems = []
    verdict = visit.get("verdict")
    if verdict not in VERDICTS:
        problems.append(f"{place_id}: visit.verdict must be one of {', '.join(VERDICTS)}")
    date = visit.get("date")
    if verdict == "missed" and date is not None:
        problems.append(f"{place_id}: a missed visit carries no date")
    if verdict in VERDICTS and verdict != "missed" and not (
        isinstance(date, str) and DATE_PATTERN.match(date)
    ):
        problems.append(f"{place_id}: visit.date must be YYYY-MM-DD")
    note = visit.get("note")
    if note is not None and not isinstance(note, str):
        problems.append(f"{place_id}: visit.note must be text")
    return problems


def check_entry_shape(place_id, entry, index):
    """One substitute entry, before its id is looked up."""
    where = f"{place_id}: substitutes[{index}]"
    if not isinstance(entry, dict):
        return [f"{where} must be an object with an id and a when"]
    problems = []
    if not isinstance(entry.get("id"), str) or not entry["id"]:
        problems.append(f"{where} needs an id")
    when = entry.get("when")
    if when is not None and not isinstance(when, str):
        problems.append(f"{where}: when must be text")
    elif isinstance(when, str) and len(when.split()) > MAX_WHEN_WORDS:
        problems.append(f"{where}: when runs over {MAX_WHEN_WORDS} words. Put the detail in the note.")
    return problems


def check_entry_target(place, entry, index, by_id):
    """One substitute entry, against the rest of the trip."""
    where = f"{place['id']}: substitutes[{index}]"
    target_id = entry.get("id")
    if not isinstance(target_id, str) or not target_id:
        return []
    if target_id == place["id"]:
        return [f"{where} points at itself"]
    target = by_id.get(target_id)
    if target is None:
        return [f"{where} points at {target_id}, which is not a live place in this trip"]
    return []


def check_substitutes(place, by_id):
    raw = place.get("substitutes")
    if raw is None:
        return []
    place_id = place.get("id", "?")
    if not isinstance(raw, list):
        return [f"{place_id}: substitutes must be an array"]

    problems = []
    seen = set()
    for index, entry in enumerate(raw):
        shape = check_entry_shape(place_id, entry, index)
        problems.extend(shape)
        if shape or not isinstance(entry, dict):
            continue
        problems.extend(check_entry_target(place, entry, index, by_id))
        target_id = entry.get("id")
        if target_id in seen:
            problems.append(f"{place_id}: substitutes lists {target_id} twice")
        seen.add(target_id)
    return problems


def check_ids(places):
    """Unique ids, because every substitute is looked up by id."""
    seen = set()
    problems = []
    for place in places:
        place_id = place.get("id")
        if not isinstance(place_id, str) or not place_id:
            problems.append("a place carries no id")
        elif place_id in seen:
            problems.append(f"{place_id}: two places share this id")
        else:
            seen.add(place_id)
    return problems


def check_stops(day, trip):
    problems, last = [], ""
    for index, stop in enumerate(day["stops"], 1):
        where = f"{day['date']}: stop {index}"
        source = trip.stop_source(stop.get("ref"))
        if source is None:
            problems.append(f"{where} names {stop.get('ref')}, which is neither a live place nor an extra stop")
        elif not has_pin(source):
            problems.append(f"{where} ({stop['ref']}) has no coordinates")
        time = stop.get("time")
        if time is None:
            continue
        if not TIME_PATTERN.match(str(time)):
            problems.append(f"{where}: time must be HH:MM, or null")
        elif time < last:
            problems.append(f"{where} starts at {time}, before the stop above it at {last}")
        else:
            last = time
    return problems


def check_legs(day):
    problems, count = [], len(day["stops"])
    for index, leg in enumerate(day["legs"], 1):
        where, stops = f"{day['date']}: leg {index}", leg.get("stops") or []
        if leg.get("mode") not in TRAVEL_MODES:
            problems.append(f"{where}: mode must be one of {', '.join(TRAVEL_MODES)}")
        if not 2 <= len(stops) <= MAX_LEG_STOPS:
            problems.append(f"{where} must join 2 to {MAX_LEG_STOPS} stops")
        elif stops != list(range(stops[0], stops[0] + len(stops))) or stops[0] < 0 or stops[-1] >= count:
            problems.append(f"{where} must join stops that follow each other on the day")
    starts = [leg["stops"][0] for leg in day["legs"] if leg.get("stops")]
    if len(starts) != len(set(starts)):
        problems.append(f"{day['date']}: two legs start at the same stop")
    return problems


def check_schedule(trip):
    problems, seen = [], set()
    start, end = trip.meta.get("startDate"), trip.meta.get("endDate")
    for day in trip.schedule["days"]:
        if day["date"] in seen:
            problems.append(f"{day['date']}: the schedule lists this day twice")
        seen.add(day["date"])
        if not start <= day["date"] <= end:
            problems.append(f"{day['date']}: outside the trip, which runs {start} to {end}")
        if not trip.city(day.get("city")):
            problems.append(f"{day['date']}: trip.json has no city {day.get('city')}")
        if not day.get("theme"):
            problems.append(f"{day['date']}: theme is missing")
        problems += check_stops(day, trip) + check_legs(day)
    return problems


def check(trip):
    problems = check_ids(trip.places + trip.archive)
    by_id = trip.by_id
    for place in trip.places:
        problems += check_fields(place, trip) + check_anchor(place) + check_optional(place)
        problems += check_visit(place) + check_substitutes(place, by_id)
    return problems + check_schedule(trip)


def check_trip(trip_id):
    try:
        trip = Trip(trip_id)
    except TripError as err:
        return [str(err)]
    problems = check(trip)
    if not problems and trip.schedule["days"] and not schedule_md.is_current(trip):
        problems.append(f"SCHEDULE.md is out of date. Run: python3 scripts/trip.py build {trip_id}")
    return problems


def main():
    ids = sys.argv[1:] or trip_ids()
    failed = 0
    for trip_id in ids:
        problems = check_trip(trip_id)
        if problems:
            failed += 1
            print(f"\n{trip_id}")
            for problem in problems:
                print(f"  - {problem}")
    print(f"\n{len(ids) - failed} of {len(ids)} trips pass.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
