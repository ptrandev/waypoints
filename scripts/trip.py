#!/usr/bin/env python3
"""Look up and change one trip, without reading the whole of places.json.

Run from the repo root. <trip> is a trip id, for example lisbon-2027. The trips sit in your data
folder. See tripdata.py for where that is.

    python3 scripts/trip.py show    <trip> <place>        one place, in full. <place> is an id or part of a name
    python3 scripts/trip.py find    <trip> [text] [--category C] [--area A] [--pick keep|none] [--archived]
    python3 scripts/trip.py day     <trip> [date]         one day with its times, fallbacks, and places nearby
    python3 scripts/trip.py near    <trip> <place> [--within METRES]
    python3 scripts/trip.py areas   <trip>                candidates in each area, against the cap

    python3 scripts/trip.py keep    <trip> <place>        mark a candidate as kept
    python3 scripts/trip.py undo    <trip> <place>        clear the mark, or bring a cut place back
    python3 scripts/trip.py cut     <trip> <place> [--reason TEXT]    move it to archive.json
    python3 scripts/trip.py add     <trip> < place.json   add one place, or an array of places
    python3 scripts/trip.py set     <trip> <place> <field> <value>    text, or JSON for anchor, visit, and so on
    python3 scripts/trip.py daynote <trip> <date> <text>  set the note on a day. An empty text clears it

    python3 scripts/trip.py build   <trip>                write SCHEDULE.md from schedule.json
    python3 scripts/trip.py check   [trip]                run every check on your trips and notes

    python3 scripts/trip.py init    [folder]              create your private data folder. The default is data/
    python3 scripts/trip.py new     <trip> <title> <start> <end>      create a trip from the template
    python3 scripts/trip.py list                          every trip, with its dates and its folder
    python3 scripts/trip.py link    <trip> [--view V] [--day D] [--place P]   a link into the app

    python3 scripts/trip.py now     [trip] [--at TIME]    the next stop, how to get there, and the fallbacks
    python3 scripts/trip.py brief   [--hour H]            the morning plan, or what is open before a trip
    python3 scripts/trip.py due     <trip>                every fact to confirm, and every open task
"""

import argparse
import contextlib
import json
import subprocess
import sys
from pathlib import Path

import newtrip
import schedule_md
import today
import tripdata
from tripdata import STRUCTURED, Trip, TripError, day_title, has_pin, metres, trip_lock

AREA_CAP = 10          # candidates per area. The rule is in docs/researching.md
NEAR_M = 800           # about 10 minutes on foot
LIST_LIMIT = 40
LONG_FIELDS = ("why", "toOrder", "booking", "allergy", "notes")
WRITERS = ("keep", "undo", "cut", "add", "set", "daynote", "build")
CHECKS = ("check-places.py", "check-routes.py", "lint-notes.py")


# ---------- lookups ----------

def match(places, text, only_id=False):
    """One place by id, by exact name, or by part of a name."""
    if only_id:
        places = [p for p in places if p["id"] == text]
    wanted = text.casefold()
    exact = [p for p in places if p["id"] == text or p["name"].casefold() == wanted or p.get("nameLocal") == text]
    found = exact or [p for p in places if wanted in f"{p['id']} {p['name']} {p.get('nameLocal') or ''}".casefold()]
    if not found:
        raise TripError(f"no place matches {text!r}")
    if len({p["id"] for p in found}) > 1:
        names = "\n".join(f"  {p['id']}  {p['name']}" for p in found[:LIST_LIMIT])
        raise TripError(f"{len(found)} places match {text!r}. Name one by its id:\n{names}")
    return found[0]


def area_name(trip, place):
    area = trip.area(place)
    return area["name"] if area else "Further out"


def line(trip, place, distance=None):
    marks = "".join([" ★" if place.get("anchor") else "", " [keep]" if place.get("pick") == "keep" else ""])
    days = trip.days_of(place["id"])
    where = f"on {', '.join(day_title(d) for d in days)}" if days else area_name(trip, place)
    far = f"  {round(distance)} m" if distance is not None else ""
    return f"{place['id']}  {place['name']}{marks}  ({place['category']}, {where}){far}\n    {place.get('why', '')}"


def print_lines(rows):
    print("\n".join(rows[:LIST_LIMIT]) or "Nothing matches.")
    if len(rows) > LIST_LIMIT:
        print(f"... and {len(rows) - LIST_LIMIT} more. Add a filter.")


def nearby(trip, point, within, skip=()):
    """Live candidates around a point, kept places first, then the closest. A place that
    earned a `skip` verdict stays out."""
    rows = [(p, metres(point, p)) for p in trip.places
            if has_pin(p) and p["id"] not in skip and not trip.days_of(p["id"])
            and p["category"] != "accommodation" and (p.get("visit") or {}).get("verdict") != "skip"]
    rows = [r for r in rows if r[1] <= within]
    return sorted(rows, key=lambda r: (r[0].get("pick") != "keep", r[1]))


def cmd_show(trip, args):
    place = match(trip.places + trip.archive, args.place)
    print(json.dumps(place, indent=2, ensure_ascii=False))
    if place in trip.archive:
        print("This place is cut. It sits in archive.json.")
        return
    days = ", ".join(day_title(d) for d in trip.days_of(place["id"])) or "not on a day"
    print(f"Area: {area_name(trip, place)}. Schedule: {days}.")


def cmd_find(trip, args):
    wanted = (args.text or "").casefold()
    rows = trip.archive if args.archived else trip.places
    if args.category:
        rows = [p for p in rows if p["category"] == args.category]
    if args.area:
        rows = [p for p in rows if args.area.casefold() in area_name(trip, p).casefold()]
    if args.pick:
        rows = [p for p in rows if p.get("pick", "none") == args.pick]
    if wanted:
        rows = [p for p in rows if wanted in " ".join(
            str(p.get(k) or "") for k in ("id", "name", "nameLocal", *LONG_FIELDS)).casefold()]
    print(f"{len(rows)} places")
    print_lines([line(trip, p) for p in rows])


def cmd_day(trip, args):
    days = [trip.day(args.date)] if args.date else trip.schedule["days"]
    for day in days:
        print(f"{day_title(day['date'])} ({day['date']}): {day['theme']}")
        if day.get("note"):
            print(f"  Note: {day['note']}")
        legs = {leg["stops"][0]: leg for leg in day["legs"]}
        for i, entry in enumerate(day["stops"]):
            stop = trip.stop_source(entry["ref"])
            print(f"  {i + 1}. {entry.get('time') or '--:--'}  {stop['name']} [{entry['ref']}]  {entry.get('what', '')}")
            for sub in stop.get("substitutes") or []:
                name = trip.by_id.get(sub["id"], {}).get("name", f"{sub['id']} (not a live place)")
                print(f"       else {name}: {sub.get('when', '')}")
            if i in legs:
                print(f"       {legs[i]['mode']} to {legs[i]['stops'][-1] + 1}. {legs[i].get('note', '')}")
    if args.date:
        print_day_nearby(trip, days[0])


def print_day_nearby(trip, day):
    best = {}
    for entry in day["stops"]:
        stop = trip.stop_source(entry["ref"])
        if stop.get("category") == "accommodation" or not has_pin(stop):
            continue
        for place, far in nearby(trip, stop, NEAR_M):
            if far < best.get(place["id"], (None, NEAR_M + 1))[1]:
                best[place["id"]] = (place, far)
    rows = sorted(best.values(), key=lambda r: (r[0].get("pick") != "keep", r[1]))[:AREA_CAP]
    print(f"\nGood places within {NEAR_M} m of a stop:")
    print_lines([line(trip, p, far) for p, far in rows])


def cmd_near(trip, args):
    place = match(trip.places, args.place)
    print_lines([line(trip, p, far) for p, far in nearby(trip, place, args.within, {place["id"]})])


def cmd_areas(trip, _args):
    counts = {}
    for place in trip.places:
        if place["category"] == "accommodation" or trip.days_of(place["id"]):
            continue
        row = counts.setdefault(area_name(trip, place), [0, 0])
        row[0] += 1
        row[1] += place.get("pick") == "keep"
    for name, (total, kept) in sorted(counts.items(), key=lambda r: -r[1][0]):
        over = f"  over the cap by {total - AREA_CAP}" if total > AREA_CAP else ""
        print(f"{name}: {total} candidates, {kept} kept{over}")


# ---------- changes ----------

def used_by(trip, place_id):
    """Why a place cannot leave places.json, or None."""
    days = trip.days_of(place_id)
    if days:
        return f"it is on the schedule for {', '.join(day_title(d) for d in days)}"
    owners = [p["name"] for p in trip.places if any(s["id"] == place_id for s in p.get("substitutes") or [])]
    return f"it is the fallback for {', '.join(owners)}" if owners else None


def cmd_keep(trip, args):
    place = match(trip.places, args.place, args.exact)
    place["pick"] = "keep"
    trip.save_places()
    print(f"Kept {place['name']}")


def cmd_cut(trip, args):
    place = match(trip.places, args.place, args.exact)
    reason = used_by(trip, place["id"])
    if reason:
        raise TripError(f"cannot cut {place['name']}, because {reason}")
    trip.places.remove(place)
    place.pop("pick", None)
    if args.reason:
        place["cutReason"] = args.reason
    trip.archive = [p for p in trip.archive if p["id"] != place["id"]] + [place]
    trip.save_places(archive_first=True)
    print(f"Cut {place['name']}. It is in archive.json.")


def cmd_undo(trip, args):
    place = match(trip.places + trip.archive, args.place, args.exact)
    if place["id"] not in trip.by_id:
        bring_back(trip, place)
    trip.archive = [p for p in trip.archive if p["id"] != place["id"]]
    place.pop("pick", None)
    trip.save_places()
    print(f"{place['name']} is a candidate again")
    for problem in all_problems(trip):
        if problem.startswith(f"{place['id']}: "):
            print(f"  To fix: {problem}")


def bring_back(trip, place):
    if not trip.city(place.get("city")):
        raise TripError(f"cannot bring back {place['name']}, because trip.json has no city {place.get('city')}")
    place.pop("cutReason", None)
    trip.places.append(place)
    live = [s for s in place.get("substitutes") or [] if s["id"] in trip.by_id]
    place.pop("substitutes", None)
    if live:
        place["substitutes"] = live


def cmd_add(trip, _args):
    try:
        data = json.load(sys.stdin)
    except json.JSONDecodeError as err:
        raise TripError(f"the input is not valid JSON: {err}") from None
    new = data if isinstance(data, list) else [data]
    taken = {p["id"] for p in trip.places + trip.archive}
    for place in new:
        if place.get("id") in taken:
            raise TripError(f"{place['id']} exists already. Use `set` to change it, or `undo` when it is cut.")
        taken.add(place.get("id"))
    trip.places.extend(new)
    save_checked(trip)
    print(f"Added {len(new)}: {', '.join(p['id'] for p in new)}")


def parse_value(field, text):
    if text in ("", "null"):
        return None
    if field not in STRUCTURED:
        return text
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        raise TripError(f"{field} takes a JSON value, and {text!r} is not one") from None


def cmd_set(trip, args):
    place = match(trip.places, args.place)
    if args.field == "id":
        raise TripError("an id never changes, because the schedule and the fallbacks point at it")
    value = parse_value(args.field, args.value)
    if value in (None, ""):
        place.pop(args.field, None)
    else:
        place[args.field] = value
    save_checked(trip)
    print(f"{place['id']}: {args.field} = {json.dumps(value, ensure_ascii=False)}")


def cmd_daynote(trip, args):
    day = trip.day(args.date)
    if args.text.strip():
        day["note"] = args.text.strip()
    else:
        day.pop("note", None)
    tripdata.write_json(trip.folder / "schedule.json", trip.schedule)
    schedule_md.write(trip)
    print(f"Set the note on {args.date}")


def all_problems(trip):
    from importlib import import_module
    return import_module("check-places").check(trip)


def save_checked(trip):
    """Refuse a change that breaks a rule of check-places.py. A problem that was there before
    does not block it, or two broken places would block the fix for each other."""
    before = set(all_problems(Trip(trip.id)))
    problems = [p for p in all_problems(trip) if p not in before]
    if problems:
        raise TripError("nothing was saved:\n" + "\n".join(f"  - {p}" for p in problems))
    trip.save_places()


# ---------- build and check ----------

def cmd_build(trip, _args):
    from importlib import import_module
    problems = import_module("check-places").check_schedule(trip)
    if problems:
        raise TripError("fix schedule.json first:\n" + "\n".join(f"  - {p}" for p in problems))
    schedule_md.write(trip)
    print(f"Wrote {schedule_md.path(trip).relative_to(tripdata.TRIPS.parent)}")


# ---------- your data folder, and the day of travel ----------

def cmd_init(args):
    folder = Path(args.folder or tripdata.setting("TRIP_DATA") or "data").expanduser()
    folder = (tripdata.ROOT / folder).resolve()
    newtrip.create_data_folder(folder)
    tripdata.use_hooks()
    print(f"Created {folder}")
    if folder != tripdata.ROOT / "data":
        print(f"Add this line to {tripdata.ROOT / '.env'}:\nTRIP_DATA={folder}")


def cmd_new(args):
    if tripdata.DATA == tripdata.ROOT / "demo":
        raise TripError("you have no data folder yet. Run `python3 scripts/trip.py init` first")
    print(f"Created {newtrip.create_trip(args.trip, args.title, args.start, args.end)}")


def cmd_list(_args):
    print(f"Data folder: {tripdata.DATA}")
    for trip in map(Trip, tripdata.trip_ids()):
        print(f"{trip.id}  {trip.meta['title']}  {trip.meta['startDate']} to {trip.meta['endDate']}")


def cmd_link(args):
    trip = Trip(args.trip)
    place = match(trip.places, args.place)["id"] if args.place else None
    print(tripdata.app_url(trip.id, view=args.view, day=args.day, place=place))


def cmd_now(args):
    print(today.now_report(Trip(args.trip) if args.trip else today.current_trip(args.at), args.at))


def cmd_brief(args):
    message = today.brief(args.hour, args.at)
    if message:
        print(message)


def cmd_due(args):
    print("\n".join(today.due_lines(Trip(args.trip))) or "Nothing is open. Every planned place is confirmed.")


def run_checks(trip_id):
    failed = []
    for name in CHECKS:
        takes_trip = trip_id and name != "lint-notes.py"
        print(f"== {name}", flush=True)
        command = [sys.executable, str(tripdata.ROOT / "scripts" / name), *([trip_id] if takes_trip else [])]
        if subprocess.run(command).returncode:
            failed.append(name)
    print(f"\nFailed: {', '.join(failed)}" if failed else "\nEvery check passes.")
    return 1 if failed else 0


def parser():
    top = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = top.add_subparsers(dest="command", required=True)

    def command(name, run, *positional):
        sub = commands.add_parser(name)
        sub.add_argument("trip")
        for arg in positional:
            sub.add_argument(arg)
        sub.set_defaults(run=run)
        return sub

    command("show", cmd_show, "place")
    find = command("find", cmd_find)
    find.add_argument("text", nargs="?")
    find.add_argument("--category")
    find.add_argument("--area")
    find.add_argument("--pick", choices=("keep", "none"))
    find.add_argument("--archived", action="store_true")
    command("day", cmd_day).add_argument("date", nargs="?")
    command("near", cmd_near, "place").add_argument("--within", type=int, default=NEAR_M)
    command("areas", cmd_areas)
    cut = command("cut", cmd_cut, "place")
    cut.add_argument("--reason")
    for sub in (cut, command("keep", cmd_keep, "place"), command("undo", cmd_undo, "place")):
        sub.add_argument("--exact", action="store_true", help="take <place> as an id only")
    command("add", cmd_add)
    command("set", cmd_set, "place", "field", "value")
    command("daynote", cmd_daynote, "date", "text")
    command("build", cmd_build)
    commands.add_parser("check").add_argument("trip", nargs="?")
    add_folder_commands(commands)
    return top


def add_folder_commands(commands):
    """The commands that do not open one trip first."""
    def command(name, run):
        sub = commands.add_parser(name)
        sub.set_defaults(run_alone=run)
        return sub

    command("init", cmd_init).add_argument("folder", nargs="?")
    new = command("new", cmd_new)
    for arg in ("trip", "title", "start", "end"):
        new.add_argument(arg)
    command("list", cmd_list)
    link = command("link", cmd_link)
    link.add_argument("trip")
    link.add_argument("--view", choices=("plan", "choose", "go"), default="plan")
    link.add_argument("--day")
    link.add_argument("--place")
    now = command("now", cmd_now)
    now.add_argument("trip", nargs="?")
    now.add_argument("--at")
    brief = command("brief", cmd_brief)
    brief.add_argument("--hour", type=int)
    brief.add_argument("--at")
    command("due", cmd_due).add_argument("trip")


def main(argv=None):
    args = parser().parse_args(argv)
    try:
        if args.command == "check":
            return run_checks(args.trip)
        if hasattr(args, "run_alone"):
            args.run_alone(args)
            return 0
        with trip_lock(args.trip) if args.command in WRITERS else contextlib.nullcontext():
            args.run(Trip(args.trip), args)
    except TripError as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
