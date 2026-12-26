---
name: trip-check
description: Confirm hours, prices, bookings, and closures before a trip. Use for "/trip-check", "are we ready", or in the 14 days before departure.
---

# Check a trip before departure

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
The refresh rules are in `docs/researching.md`. The job ends when nothing planned rests on a guess.

1. **Get the list:** `python3 scripts/sync.py pull`, then `python3 scripts/trip.py due <trip>`. It prints each planned
   stop, fallback, and kept place with an open fact, and each open task in `prep/`.
2. **Confirm the fast facts** for the exact date and time of the visit: open or closed, hours, holiday hours, price, and
   booking window. Read `docs/browsing.md` first. Two sources must agree, and one must be the place itself.
3. **Work in parallel** when you can start other agents. Give each one about 10 places and the exact dates.
4. **Record each fact** with `python3 scripts/trip.py set`, and put `confirmed <date>` in the text. If a source did not
   load, write `unverified`, and say why. Never guess.
5. **Check the allergies** on every food place that has no note.
6. **Fix the plan.** If a stop is closed at its time, use `trip-day` for that day.
7. **Draw the pictures** when Chrome is installed: `python3 scripts/day-cards.py <trip>`.
8. **Update the coverage table**, and save: `python3 scripts/sync.py save "Check <trip>"`.
9. **Report in this order:** what must be fixed, what only the user can do, what is still unverified, and how many facts
   are confirmed.
