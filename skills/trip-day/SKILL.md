---
name: trip-day
description: Plan or change one day of a trip. Use for "/trip-day", "plan Saturday", "swap X for Y", "move dinner", or "we are running late".
---

# Plan or change a day

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
`schedule.json` is the only file that holds a day, an order, or a time. `docs/planning.md` has the full rules.

1. **Get the newest data:** `python3 scripts/sync.py pull`.
2. **Read the day:** `python3 scripts/trip.py day <trip> <date>`. It prints the stops, the fallbacks, and what is
   nearby. Do not open `places.json`.
3. **Check the change against the rules.** One or two anchors a day. One walk, with no backtracking. Public transit
   before a taxi. Open time stays open. Make sure that each stop is open at its new time.
4. **Edit `<data>/trips/<trip>/schedule.json`.** Move every later time that the change pushes. Fix the `stops`
   positions in `legs`, because they count from 0. Keep a fallback for each anchor.
5. **Build and check:** `python3 scripts/trip.py build <trip>`, then `python3 scripts/trip.py check <trip>`. Fix what
   fails. If the check prints a shorter order, take it, unless the opening hours forbid it.
6. **Record a reason only.** If the anchor or the logic changed, edit that day in `ITINERARY.md`.
7. **Save:** `python3 scripts/sync.py save "<what changed>"`. The phones show it in seconds on the server, and
   within 5 minutes from another machine.
8. **Answer with the change and the link**, in a few lines: what moved, what it costs in time, and the link from
   `python3 scripts/trip.py link <trip> --view plan --day <date>`.

**When the travelers are on the street**, speed matters more than polish. Answer first with the new next stop and
how to get there. Then do the file work.

When the day is settled, run `python3 scripts/day-cards.py <trip>` for the pictures that work without a signal. It
needs Chrome or Chromium. If it is not installed, leave this step out.
