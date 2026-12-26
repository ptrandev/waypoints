"""Render `SCHEDULE.md`, the readable copy of a trip's `schedule.json`."""

import tripdata

MODE_LABELS = {"walk": "Walk", "taxi": "Taxi", "transit": "Transit"}


def cell(text):
    """Text for one table cell. A pipe ends a cell, and a dollar sign starts math on GitHub."""
    return (text or "").replace("|", "\\|").replace("$", "\\$").replace("~", "\\~")


def stop_name(stop):
    local = stop.get("nameLocal")
    return f"{stop['name']} {local}" if local and local != stop["name"] else stop["name"]


def day_lines(trip, day):
    stops = [trip.stop_source(s["ref"]) for s in day["stops"]]
    lines = [f"## {tripdata.day_title(day['date'])}", "", f"{cell(day['theme']).rstrip('.')}.", ""]
    if day.get("note"):
        lines += [f"**Note:** {cell(day['note'])}", ""]
    if not stops:
        return lines + ["No stops. This is an open day.", ""]
    timed = any(s.get("time") for s in day["stops"])
    leg_from = {leg["stops"][0]: leg for leg in day["legs"]}
    if not timed:
        lines += ["No stop times are recorded for this day.", ""]
    lines += ["| # | Time | Stop | What | Then |" if timed else "| # | Stop | What | Then |",
              "| --- | --- | --- | --- |" + (" --- |" if timed else "")]
    for i, (entry, stop) in enumerate(zip(day["stops"], stops)):
        mark = " ★" if stop.get("anchor") else " (optional)" if stop.get("optional") else ""
        lines.append(
            f"| {i + 1} | {(entry.get('time') or '') + ' | ' if timed else ''}{cell(stop_name(stop))}{mark} "
            f"| {cell(entry.get('what'))} | {then(trip, stops, leg_from.get(i))} |")
    return lines + [""]


def then(trip, stops, leg):
    if not leg:
        return ""
    link = f"[{MODE_LABELS[leg['mode']]} to {leg['stops'][-1] + 1}]({tripdata.leg_url(trip, stops, leg)})"
    return f"{link}. {cell(leg['note'])}" if leg.get("note") else link


def render(trip):
    lines = [
        f"# Schedule: {trip.meta['title']}",
        "",
        "This file shows each day as a table. A script writes it from [schedule.json](schedule.json), "
        "so do not edit it. A star marks an anchor. The reasons behind each day are in "
        "[ITINERARY.md](ITINERARY.md).",
        "",
    ]
    for day in trip.schedule["days"]:
        lines += day_lines(trip, day)
    return "\n".join(lines).rstrip() + "\n"


def path(trip):
    return trip.folder / "SCHEDULE.md"


def is_current(trip):
    return path(trip).exists() and path(trip).read_text() == render(trip)


def write(trip):
    tripdata.write_text(path(trip), render(trip))
