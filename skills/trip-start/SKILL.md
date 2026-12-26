---
name: trip-start
description: Start a new trip. Creates it, asks each traveler the questions, proposes the areas, then researches. Use for "/trip-start" or "plan a trip to X".
---

# Start a trip

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
Read `docs/researching.md` too. The job ends with a trip that opens in the app, with areas that the user
confirmed.

1. **Get the frame.** You need the place, the dates, who goes, and any fixed commitment. Ask only for what the
   request leaves out, one question at a time. If a traveler has no profile, use `trip-setup` for them.
2. **Create the trip:** `python3 scripts/sync.py pull`, then
   `python3 scripts/trip.py new <id> "<title>" <start> <end>`. An id looks like `lisbon-2027`.
3. **Fill in `trip.json`:** the emoji, currency, `timezone`, region settings, and cities. Copy every allergy of
   every traveler into `allergies`. The app then flags each food place that nobody checked.
4. **Link the region.** If `<data>/regions/<region>/` exists, read it and its `been-there.md`. If it does not
   exist, copy `templates/region/`, and fill in the sources and the blocked sites.
5. **Write the trip's `profile/` files:** the dates, the travel, and the group.
6. **Ask the questionnaire** in the trip's `profile/preferences.md`, one question at a time, for each traveler.
   Skip a question that a profile already answers, and say which answer you reused.
7. **Propose the areas:** one per day, each with its anchor. Take an anchor from what a traveler named, never
   from research. Write the areas into `trip.json` and the coverage table.
8. **Stop, and ask the user to confirm** the areas, the anchors, and the categories to search.
9. **Research** each confirmed area to its cap. Add places with `python3 scripts/trip.py add <id>`.
10. **Finish.** Run `python3 scripts/trip.py check <id>`, then `python3 scripts/sync.py save "Start <title>"`.
    Give the link from `python3 scripts/trip.py link <id> --view choose`.

Flights, lodging, and bookings with a deadline can start at any step. Never buy or book anything.
