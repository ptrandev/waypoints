---
name: trip-debrief
description: Record what happened on a trip while it is fresh, so the next one starts smarter. Use for "/trip-debrief", "we are back", or "we just tried X".
---

# Debrief a trip

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
The job ends when each planned stop has a verdict, and when each lesson is in the file that the next trip reads.

**During the trip**, one message can hold one verdict, such as "the market was great". Record it with step 2, save, and
stop there.

1. **Ask one day per message.** List that day's stops from `python3 scripts/trip.py day <trip> <date>`, with a number
   each. Ask for a verdict per number: `again`, `fine`, `skip`, or `missed`. Then ask what they found that was not in
   the plan.
2. **Record each verdict:** `python3 scripts/trip.py set <trip> <id> visit '<json>'`. The rules are in
   `docs/trip-files.md`. Add a place that they found with `trip-add`. If they went to a place that was cut, bring it back
   first with `undo`.
3. **Update the region:** `<data>/regions/<region>/been-there.md` lists what to go back to, and what to avoid.
4. **Look for patterns.** A pattern needs two or more places, or one strong reaction. Ask the user to confirm it. Then
   add it to the log in `<data>/profile/preferences.md`.
5. **Write `RETRO.md`** in the trip folder: the numbers, what worked, what did not, and which file each lesson went to.
6. **Fix the process.** If the plan failed because of a rule, change the rule: your own in `<data>/AGENTS.md`, or the
   general one in `docs/`. A lesson that only sits in a retro helps nobody.
7. **Save:** `python3 scripts/trip.py check <trip>`, then `python3 scripts/sync.py save "Debrief <trip>"`.
