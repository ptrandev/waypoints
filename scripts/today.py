"""What the travelers need right now: the next stop, the morning plan, and what is still open.

Every answer uses the clock at the destination, from `timezone` in `trip.json`.
"""

import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import tripdata
from tripdata import Trip, TripError, app_url, day_title, has_pin, leg_url, metres

NEAR_M = 800                  # about 10 minutes on foot
NEAR_SHOWN = 3
CHECK_DAYS = (14, 7, 2)       # days before departure that send a warning
CONFIRMED = re.compile(r"\bconfirmed\b", re.I)
DOUBT = re.compile(r"\bunverified\b|\bunknown\b|sources conflict|\b(?:not|not yet|to be) confirmed\b", re.I)
OPEN_TASK = re.compile(r"^\s*[-*] \[ \] (.+)$", re.M)
MODES = {"walk": "Walk", "taxi": "Taxi", "transit": "Transit"}


def local_time(trip, at=None):
    """The time at the destination. `at` is a local time to rehearse, such as 2026-10-10T14:35."""
    if at:
        try:
            return datetime.fromisoformat(at).replace(tzinfo=None)
        except ValueError:
            raise TripError(f"{at!r} is not a time. Write it as 2026-10-10T14:35") from None
    try:
        return datetime.now(ZoneInfo(trip.meta["timezone"])).replace(tzinfo=None)
    except (KeyError, ZoneInfoNotFoundError, ValueError):
        raise TripError(f"{trip.id}: trip.json needs a time zone, such as Europe/Lisbon") from None


def is_dated(trip):
    try:
        return date.fromisoformat(trip.meta["startDate"]) <= date.fromisoformat(trip.meta["endDate"])
    except (KeyError, ValueError):
        return False


def on_trip(trip, now):
    return is_dated(trip) and trip.meta["startDate"] <= now.date().isoformat() <= trip.meta["endDate"]


def has_clock(trip):
    try:
        local_time(trip)
        return True
    except TripError:
        return False


def dated_trips():
    """A trip that still holds the words of the template must not silence the others."""
    return [trip for trip in map(Trip, tripdata.trip_ids()) if is_dated(trip) and has_clock(trip)]


def current_trip(at=None):
    """The trip that is under way. With two at once, the newest one."""
    active = [trip for trip in dated_trips() if on_trip(trip, local_time(trip, at))]
    if not active:
        raise TripError("no trip is under way. Name one, and add --at to rehearse a moment of it")
    return active[-1]


# ---------- the next stop ----------

def next_index(stops, clock):
    """The first stop that starts now or later. None after the last one."""
    for index, stop in enumerate(stops):
        if stop.get("time") and stop["time"] >= clock:
            return index
    return None if any(s.get("time") for s in stops) else 0


def leg_to(day, index):
    return next((leg for leg in day["legs"] if leg["stops"][0] < index <= leg["stops"][-1]), None)


def stop_lines(trip, day, index):
    entry, stops = day["stops"][index], [trip.stop_source(s["ref"]) for s in day["stops"]]
    stop = stops[index]
    lines = [f"{entry.get('time') or 'No time set'}: {name_of(stop)}. {entry.get('what') or ''}".rstrip()]
    leg = leg_to(day, index)
    if leg:
        note = f" {leg['note']}." if leg.get("note") else ""
        lines.append(f"{MODES[leg['mode']]}:{note} {leg_url(trip, stops, leg)}")
    labels = (("toOrder", "Order or buy"), ("booking", "Booking"), ("hours", "Hours"))
    lines += [f"{label}: {stop[key]}" for key, label in labels if stop.get(key)]
    lines += allergy_lines(trip, stop)
    for sub in stop.get("substitutes") or []:
        other = trip.by_id.get(sub["id"])
        if other:
            lines.append(f"If {sub.get('when') or 'it does not work'}: {name_of(other)}")
    return lines + near_lines(trip, stop)


def name_of(stop):
    local = stop.get("nameLocal")
    return f"{stop['name']} {local}" if local and local != stop["name"] else stop["name"]


def allergy_lines(trip, stop):
    """Silence reads as safe, so a food place with no note says so."""
    allergies = trip.meta.get("allergies") or []
    if not allergies or not (stop.get("allergy") or stop.get("category") == "food"):
        return []
    return [f"Allergy ({', '.join(allergies)}): {stop.get('allergy') or 'not checked. Ask before you order.'}"]


def near_lines(trip, stop):
    if not has_pin(stop):
        return []
    rows = [(p, metres(stop, p)) for p in trip.places
            if has_pin(p) and p["id"] != stop.get("id") and not trip.days_of(p["id"])
            and p["category"] != "accommodation" and (p.get("visit") or {}).get("verdict") != "skip"]
    rows = sorted((r for r in rows if r[1] <= NEAR_M), key=lambda r: (r[0].get("pick") != "keep", r[1]))
    return [f"Nearby, {round(far)} m: {name_of(p)}. {p.get('why', '')}" for p, far in rows[:NEAR_SHOWN]]


def now_report(trip, at=None):
    now = local_time(trip, at)
    if not on_trip(trip, now):
        raise TripError(f"{trip.meta['title']} runs {trip.meta['startDate']} to {trip.meta['endDate']}, "
                        f"and it is {now:%Y-%m-%d} there")
    today = now.date().isoformat()
    day = next((d for d in trip.schedule["days"] if d["date"] == today), None)
    head = f"{trip.meta['title']}, {day_title(today)}, {now:%H:%M}"
    link = app_url(trip.id, view="go")
    if not day or not day["stops"]:
        return "\n".join([head, "Nothing is planned today. It is an open day.", link])
    index = next_index(day["stops"], f"{now:%H:%M}")
    if index is None:
        last = trip.stop_source(day["stops"][-1]["ref"])
        return "\n".join([head, f"Every timed stop has started. The last one is {name_of(last)}.", link])
    return "\n".join([head, *stop_lines(trip, day, index), link])


# ---------- the morning plan ----------

def morning_plan(trip, today):
    day = next((d for d in trip.schedule["days"] if d["date"] == today), None)
    link = app_url(trip.id, view="plan", day=today)
    if not day or not day["stops"]:
        return "\n".join([f"{day_title(today)}: an open day. Nothing is planned.", link])
    lines = [f"{day_title(today)}: {day['theme']}"]
    if day.get("note"):
        lines.append(f"Remember: {day['note']}")
    for entry in day["stops"]:
        stop = trip.stop_source(entry["ref"])
        lines.append(f"{entry.get('time') or '--:--'}  {name_of(stop)}{' ★' if stop.get('anchor') else ''}")
    return "\n".join([*lines, link])


# ---------- what is still open before departure ----------

def watched_places(trip):
    """Every place that the trip can depend on: planned stops, their fallbacks, and kept places."""
    planned = {s["ref"] for d in trip.schedule["days"] for s in d["stops"]}
    fallbacks = {s["id"] for p in trip.places if p["id"] in planned for s in p.get("substitutes") or []}
    return [p for p in trip.places
            if (p["id"] in planned | fallbacks or p.get("pick") == "keep") and p["category"] != "accommodation"]


def place_doubts(trip, place):
    hours = place.get("hours") or ""
    doubts = []
    if not hours:
        doubts.append("no hours")
    elif DOUBT.search(hours) or not CONFIRMED.search(hours):
        doubts.append("hours not confirmed")
    if DOUBT.search(place.get("booking") or ""):
        doubts.append("booking not confirmed")
    if place.get("incomplete"):
        doubts.append("the record is incomplete")
    if trip.meta.get("allergies") and place["category"] == "food" and not place.get("allergy"):
        doubts.append("allergies not checked")
    return doubts


def open_tasks(trip):
    notes = sorted((trip.folder / "prep").glob("*.md"))
    return [task for note in notes for task in OPEN_TASK.findall(note.read_text())]


def due_lines(trip):
    lines = [f"{p['name']}: {', '.join(d)}" for p in watched_places(trip) if (d := place_doubts(trip, p))]
    if not has_clock(trip):
        lines.insert(0, "trip.json: the time zone is missing, so the morning plan does not come")
    return lines + [f"To do: {task}" for task in open_tasks(trip)]


def days_until(trip, now):
    return (date.fromisoformat(trip.meta["startDate"]) - now.date()) // timedelta(days=1)


def warning(trip, days_left, shown=12):
    lines = due_lines(trip)
    head = f"{trip.meta['title']} starts in {days_left} days."
    if not lines:
        return f"{head} Every planned place is confirmed."
    more = [f"... and {len(lines) - shown} more"] if len(lines) > shown else []
    return "\n".join([f"{head} {len(lines)} things need attention:", *lines[:shown], *more,
                      f"Ask me to check the trip. {app_url(trip.id, view='plan')}"])


def brief(hour=None, at=None):
    """The message for this moment, or nothing. A scheduler can run it every hour: `hour` keeps it
    quiet until that hour at the destination."""
    messages = []
    for trip in dated_trips():
        now = local_time(trip, at)
        if hour is not None and now.hour != hour:
            continue
        if on_trip(trip, now):
            messages.append(morning_plan(trip, now.date().isoformat()))
        elif days_until(trip, now) in CHECK_DAYS:
            messages.append(warning(trip, days_until(trip, now)))
    return "\n\n".join(messages)
