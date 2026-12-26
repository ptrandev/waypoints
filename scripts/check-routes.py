#!/usr/bin/env python3
"""Check that each scheduled day in schedule.json walks without backtracking.

Run from the repo root:

    python3 scripts/check-routes.py             # check every trip
    python3 scripts/check-routes.py <trip-id>   # check one trip

The rule comes from docs/planning.md: order each day as one walk, a line or a loop.

The script splits each day into walks. A leg longer than WALK_LIMIT_M is a ride, and it
ends one walk and starts the next. For each walk, it keeps the first and the last stop
where they are, and finds the shortest order for the stops between them. A walk fails
when the shortest order saves more than MIN_SAVING_M and more than MIN_SAVING_SHARE.
It skips days before today, because a day already walked cannot change.

Distances are straight lines between pins, so the real walk is longer. The comparison
still holds, because both orders pay the same street grid. The script does not know
opening hours. Before you take its order, make sure that each stop is open when the
walk reaches it.
"""

import sys
from datetime import date

from tripdata import Trip, TripError, has_pin, metres, trip_ids

WALK_LIMIT_M = 1500
MIN_SAVING_M = 300
MIN_SAVING_SHARE = 0.15
MAX_MIDDLE_STOPS = 12


def length(stops):
    return sum(metres(a, b) for a, b in zip(stops, stops[1:]))


def shortest_order(stops):
    """Shortest path from stops[0] to stops[-1] through every stop, by Held-Karp."""
    first, middle, last = stops[0], stops[1:-1], stops[-1]
    n = len(middle)
    # best[(mask, j)] = (length, previous j) for a path from first through mask, ending at j.
    best = {(1 << j, j): (metres(first, middle[j]), None) for j in range(n)}
    for mask in range(1, 1 << n):
        for j in range(n):
            if (mask, j) not in best:
                continue
            here = best[(mask, j)][0]
            for k in range(n):
                if mask & (1 << k):
                    continue
                key = (mask | (1 << k), k)
                cand = here + metres(middle[j], middle[k])
                if key not in best or cand < best[key][0]:
                    best[key] = (cand, j)
    full = (1 << n) - 1
    end = min(range(n), key=lambda j: best[(full, j)][0] + metres(middle[j], last))
    order, mask = [], full
    while end is not None:
        order.append(middle[end])
        mask, end = mask ^ (1 << end), best[(mask, end)][1]
    return [first] + order[::-1] + [last]


def split_walks(stops):
    walks = [[stops[0]]]
    for prev, stop in zip(stops, stops[1:]):
        if metres(prev, stop) > WALK_LIMIT_M:
            walks.append([])
        walks[-1].append(stop)
    return walks


def check_walk(day, walk):
    if len(walk) < 4:
        return []
    if len(walk) - 2 > MAX_MIDDLE_STOPS:
        return [f"{day}: one walk holds {len(walk)} stops. Split the day."]
    now, best = length(walk), shortest_order(walk)
    saving = now - length(best)
    if saving <= MIN_SAVING_M or saving <= MIN_SAVING_SHARE * now:
        return []
    names = "\n      ".join(f"{i}. {p['id']}" for i, p in enumerate(best, 1))
    return [
        f"{day}: the walk from {walk[0]['id']} to {walk[-1]['id']} is {now:.0f} m. "
        f"This order is {length(best):.0f} m:\n      {names}"
    ]


def day_stops(trip, day):
    """The day's stops with a pin. A stop that repeats, such as the hotel, stays in both places."""
    stops = [{**(trip.stop_source(s["ref"]) or {}), "id": s["ref"]} for s in day["stops"]]
    return [s for s in stops if has_pin(s)]


def check_trip(trip_id):
    try:
        trip = Trip(trip_id)
    except TripError as err:
        return [str(err)]
    problems, today = [], date.today().isoformat()
    for day in trip.schedule["days"]:
        stops = day_stops(trip, day)
        if day["date"] < today or not stops:
            continue
        for walk in split_walks(stops):
            problems.extend(check_walk(day["date"], walk))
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
