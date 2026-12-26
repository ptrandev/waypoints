"""Create your data folder, and create a trip in it from the template."""

import re
import shutil
from datetime import date

import tripdata
from tripdata import ROOT, TripError, write_json, write_text

ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]*$")

DATA_README = """# My trips

Waypoints reads your traveler profiles, preferences, and trips from this folder. Keep it in a
private git repository separate from the code.

| Folder | What it holds |
| --- | --- |
| `profile/` | One folder per person, plus `preferences.md` for rules you follow on every trip |
| `regions/` | Notes about a place that carry over to the next trip there |
| `trips/` | One folder per trip |
| `AGENTS.md` | The rules your agent follows over the ones in Waypoints |
| `private-words.txt` | One word or phrase per line to keep out of the public Waypoints repo |
"""

PRIVATE_WORDS = """# Add one word or phrase per line. Git blocks commits to the public Waypoints repo if it finds a match.
# The check already uses names and IDs from your travelers, trips, places, and hotels.
# Add anything else you want to keep private, like your last name, employer, street, or an event you go to.
"""

DATA_AGENTS = """# My rules

Write one rule per line and say why it matters. Your agent follows these rules over the ones in the Waypoints repo's `AGENTS.md`.

| Rule | Why |
| --- | --- |
"""


def create_data_folder(folder):
    if folder.exists() and any(folder.iterdir()):
        raise TripError(f"{folder} exists already, and it is not empty")
    for name in ("profile", "regions", "trips"):
        (folder / name).mkdir(parents=True, exist_ok=True)
    shutil.copy(ROOT / "templates" / "profile" / "preferences.md", folder / "profile" / "preferences.md")
    write_json(folder / "trips" / "trips.json", [])
    write_text(folder / "README.md", DATA_README)
    write_text(folder / "AGENTS.md", DATA_AGENTS)
    write_text(folder / "private-words.txt", PRIVATE_WORDS)
    write_text(folder / ".gitignore", ".DS_Store\n.env\n.env.*\n")


def check_new_trip(trip_id, start, end):
    if not ID_PATTERN.match(trip_id):
        raise TripError(f"{trip_id!r} is not a trip id. Use small letters, digits, and hyphens, such as lisbon-2027")
    if (tripdata.TRIPS / trip_id).exists():
        raise TripError(f"the trip {trip_id} exists already")
    for day in (start, end):
        # Python also reads 20270515, but every script compares the dates as text.
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            raise TripError(f"{day!r} is not a date. Write it as YYYY-MM-DD")
    try:
        if date.fromisoformat(start) > date.fromisoformat(end):
            raise TripError(f"the trip ends on {end}, before it starts on {start}")
    except ValueError as err:
        raise TripError(f"write each date as YYYY-MM-DD: {err}") from None


def create_trip(trip_id, title, start, end):
    check_new_trip(trip_id, start, end)
    folder = tripdata.TRIPS / trip_id
    shutil.copytree(ROOT / "templates" / "trip", folder)
    meta = tripdata.read_json(folder / "trip.json")
    write_json(folder / "trip.json", {**meta, "id": trip_id, "title": title, "startDate": start, "endDate": end})
    for note in folder.rglob("*.md"):
        note.write_text(note.read_text().replace("<Trip>", title).replace("<trip-id>", trip_id))
    # The app opens the last trip in the list, so a new trip goes to the end.
    write_json(tripdata.TRIPS / "trips.json", [*tripdata.trip_ids(), trip_id])
    return folder
