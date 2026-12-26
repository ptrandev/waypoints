"""Create your data folder, and create a trip in it from the template."""

import re
import shutil
from datetime import date

import tripdata
from tripdata import ROOT, TripError, write_json, write_text

ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]*$")

DATA_README = """# My trips

This folder holds everything private: who travels, what they like, and each trip. The planner reads
it. Keep it in a private git repository, apart from the planner's own code.

| Folder | What it holds |
| --- | --- |
| `profile/` | One folder per person, plus `preferences.md` for the rules that hold on every trip |
| `regions/` | What stays true about a place. The next trip there inherits it |
| `trips/` | One folder per trip |
| `AGENTS.md` | Your own rules for the agent. They win over the planner's rules |
| `private-words.txt` | Words that must never reach the planner's public repo, one on each line |
"""

PRIVATE_WORDS = """# One word or phrase on each line. The planner refuses a commit to its public repo that holds one.
# It already knows the names of your people, trips, places, and hotels.
# Add the rest: last names, your employer, your street, an event that you go to.
"""

DATA_AGENTS = """# My rules

These rules win over the rules in the planner's own `AGENTS.md`. Write one rule per line, and say why.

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
