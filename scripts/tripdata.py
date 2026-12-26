"""Read and write one trip's files. Every script in this folder goes through this module.

Your data lives in one folder, apart from this repo's code: `profile/`, `regions/`, and `trips/`.
`TRIP_DATA` names that folder, in the environment or in the `.env` file. Without it, the scripts
use `data/`, and the demo when `data/` does not exist.

| File | What it owns |
| --- | --- |
| `trip.json` | Dates, region settings, cities, and areas |
| `places.json` | Every live place: on a day, or a candidate |
| `archive.json` | Every place that was cut, with the full record |
| `schedule.json` | The day-by-day plan. The only place that says which day a stop is on |
"""

import contextlib
import fcntl
import json
import math
import os
import re
import subprocess
import tempfile
import urllib.parse
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read_env(path):
    """The `KEY=value` lines of an env file. Docker Compose reads the same file."""
    if not path.exists():
        return {}
    pairs = (line.split("=", 1) for line in path.read_text().splitlines() if re.match(r"[A-Z_]+=", line))
    return {key: value.strip().strip("\"'") for key, value in pairs}


def setting(name, default=""):
    """One setting for this machine. The environment wins over the `.env` file."""
    return os.environ.get(name) or read_env(ROOT / ".env").get(name) or default


def data_folder():
    named = setting("TRIP_DATA")
    if named:
        return (ROOT / Path(named).expanduser()).resolve()
    own = ROOT / "data"
    return own.resolve() if own.exists() else ROOT / "demo"


DATA = data_folder()
TRIPS = DATA / "trips"

# A place farther than this from every area center belongs to no area.
AREA_LIMIT_M = 4000
# These fields of a place hold JSON values. Every other field holds text.
STRUCTURED = {"anchor", "optional", "incomplete", "lat", "lng", "visit", "substitutes"}
TRAVEL_MODES = {"walk": "walking", "taxi": "driving", "transit": "transit"}


class TripError(Exception):
    """A message for the person who ran the command."""


def trip_ids():
    return read_json(TRIPS / "trips.json")


def read_json(path):
    try:
        return json.loads(path.read_text())
    except FileNotFoundError:
        raise TripError(f"{path} is missing") from None
    except json.JSONDecodeError as err:
        raise TripError(f"{path} is not valid JSON: {err}") from None


def write_text(path, text):
    """Replace the file in one step, so that a reader never sees half of it."""
    handle, name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}-")
    with os.fdopen(handle, "w") as out:
        out.write(text)
    os.chmod(name, 0o644)
    os.replace(name, path)


def write_json(path, data):
    write_text(path, json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n")


@contextlib.contextmanager
def trip_lock(trip_id):
    """One change at a time. The app and the chat can both save, and each save rewrites a file."""
    if trip_id not in trip_ids():
        yield          # Trip() reports the wrong name
        return
    handle = os.open(TRIPS / trip_id, os.O_RDONLY)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield
    finally:
        os.close(handle)


class Trip:
    def __init__(self, trip_id):
        if trip_id not in trip_ids():
            raise TripError(f"no trip named {trip_id}. The trips are: {', '.join(trip_ids())}")
        self.id = trip_id
        self.folder = TRIPS / trip_id
        self.meta = read_json(self.folder / "trip.json")
        self.places = read_json(self.folder / "places.json")
        archive = self.folder / "archive.json"
        self.archive = read_json(archive) if archive.exists() else []
        schedule = self.folder / "schedule.json"
        self.schedule = read_json(schedule) if schedule.exists() else {"extraStops": {}, "days": []}
        for name, data in (("places.json", self.places), ("archive.json", self.archive)):
            if not isinstance(data, list):
                raise TripError(f"{self.folder / name} must hold an array of places")

    @property
    def by_id(self):
        return {p["id"]: p for p in self.places if isinstance(p.get("id"), str)}

    def save_places(self, archive_first=False):
        """Write the file that gains a place first. A crash between the two then leaves the
        place in both files, never in neither."""
        files = [("places.json", self.places), ("archive.json", self.archive)]
        for name, data in reversed(files) if archive_first else files:
            write_json(self.folder / name, data)

    def day(self, day_date):
        for day in self.schedule["days"]:
            if day["date"] == day_date:
                return day
        dates = ", ".join(d["date"] for d in self.schedule["days"]) or "none"
        raise TripError(f"{self.id} has no day {day_date}. The days are: {dates}")

    def stop_source(self, ref):
        """The record behind a stop: an extra stop, or a live place. None when neither has it."""
        return (self.schedule.get("extraStops") or {}).get(ref) or self.by_id.get(ref)

    def days_of(self, place_id):
        return [d["date"] for d in self.schedule["days"] if any(s["ref"] == place_id for s in d["stops"])]

    def city(self, city_id):
        return next((c for c in self.meta.get("cities", []) if c["id"] == city_id), {})

    def area(self, place):
        """The nearest area in the place's city, or None when the place is far from all of them."""
        areas = [a for a in self.meta.get("areas", []) if a["city"] == place.get("city")]
        if not areas or not has_pin(place):
            return None
        nearest = min(areas, key=lambda a: metres(area_point(a), place))
        return nearest if metres(area_point(nearest), place) <= AREA_LIMIT_M else None


def area_point(area):
    return {"lat": area["center"][0], "lng": area["center"][1]}


def has_pin(place):
    return all(isinstance(place.get(k), (int, float)) for k in ("lat", "lng"))


def metres(a, b):
    """Great-circle distance between two points, in metres."""
    lat1, lat2 = math.radians(a["lat"]), math.radians(b["lat"])
    dlat = lat2 - lat1
    dlng = math.radians(b["lng"] - a["lng"])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def day_title(day_date):
    """`2026-10-11` becomes `Sun Oct 11`."""
    return date.fromisoformat(day_date).strftime("%a %b %-d")


def use_hooks():
    """Turn on the git hooks that keep your data out of this public repo. A hook of your own stays."""
    if (ROOT / ".git").exists():
        found = subprocess.run(["git", "config", "core.hooksPath"], cwd=ROOT, capture_output=True, text=True)
        if not found.stdout.strip():
            subprocess.run(["git", "config", "core.hooksPath", "hooks"], cwd=ROOT, check=True)


def app_url(trip_id, **position):
    """A link to one place in the app. `TRIP_APP_URL` names the app that this machine shows."""
    query = urllib.parse.urlencode({"trip": trip_id, **{k: v for k, v in position.items() if v}})
    return f"{setting('TRIP_APP_URL', 'http://localhost:8000').rstrip('/')}/?{query}"


def leg_url(trip, stops, leg):
    """The navigation link for one leg, for the map provider that the trip's region names."""
    chain = [stops[i] for i in leg["stops"]]
    if (trip.meta.get("region") or {}).get("navigation") == "amap":
        return _amap_url(chain, leg["mode"])
    labels = [_google_label(trip, stop) for stop in chain]
    url = f"https://www.google.com/maps/dir/?api=1&origin={labels[0]}&destination={labels[-1]}"
    if len(labels) > 2:
        url += "&waypoints=" + "%7C".join(labels[1:-1])
    return f"{url}&travelmode={TRAVEL_MODES[leg['mode']]}"


def _google_label(trip, stop):
    """A name and an address, so that Google Maps shows the place and not a coordinate."""
    label = ", ".join(x for x in (stop["name"], stop.get("address")) if x)
    city = trip.city(stop.get("city") or trip.meta.get("hub"))
    names = [n for n in (city.get("nameLocal"), city.get("name")) if n]
    if names and not any(n.lower() in label.lower() for n in names):
        label += f", {names[0]}"
    return urllib.parse.quote(label, safe="")


def _amap_url(chain, mode):
    def point(stop):
        name = urllib.parse.quote(stop.get("nameLocal") or stop["name"], safe="")
        return f"{stop['lng']},{stop['lat']},{name}"
    travel = {"walk": "walk", "taxi": "car", "transit": "bus"}[mode]
    url = f"https://uri.amap.com/navigation?from={point(chain[0])}&to={point(chain[-1])}"
    if len(chain) > 2:
        url += "&via=" + "%7C".join(point(s) for s in chain[1:-1])
    return f"{url}&mode={travel}&src=tripplanner&coordinate=wgs84&callnative=1"
