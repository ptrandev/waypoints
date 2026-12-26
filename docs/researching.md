# researching.md: what to research, and when to stop

One four-day trip used about 20 of the 499 places collected for it. The best finds came from
wandering, so the research has a cap. Ask the travelers first, then fill one area at a time up to its cap.
For where to save what you find, see [writing.md](writing.md).

## Ask first, then work toward a plan

1. Ask each traveler to answer the questionnaire one question at a time. Save the answers in the
   trip's `profile/preferences.md`.
2. Pick one area per day and have the user confirm the choices. Save them under `areas` in `trip.json`.
3. Research up to the cap. Save places in `places.json` and notes in `research/`.
4. Have the travelers keep or cut each place in the app. Kept places get `pick`, and cut places move
   to `archive.json`.
5. Put anchors and kept places on days in `schedule.json`. See [planning.md](planning.md).
6. Before departure, check hours and prices again. Update each fact where it already belongs.

Flights, lodging, and bookings with a deadline can start any time.

## The cap for one area

Pick a part of the city you can walk in half a day.

| What | How many | Rule |
| --- | --- | --- |
| Anchor | 1, or 2 on a long day | Only a traveler can name one |
| Fallbacks for the anchor | 2 or 3 | Pick places close by that are open the same day. Give each a condition |
| Good places nearby | About 10 | Stay within 800 m, about 10 minutes on foot |

1. Read what's in the region notes and earlier trips.
2. Search only for things a traveler called a must or a nice-to-have.
3. If a place fails a hard filter like budget, size, diet, or a firm no, drop it. Give it one line in `closed.md`.
4. Rank places by how well they fit the group. Leave fame out of it.
5. Stop at 10 or as soon as two sources in a row add nothing.

To get the count for each area, run `python3 scripts/trip.py areas <trip>`. Only the user can raise the cap.

## Before you add a place

1. Run `python3 scripts/trip.py find <trip> "<name>"`, then run it again with `--archived`.
2. If you find a row for the place, edit it. Keep one row per place.
3. If the place is in `closed.md`, add it only if a new source says the reason no longer applies.

## Track what you've checked

The trip's `RESEARCH.md` has one row per area. Read it before each pass and update it afterward.

| Column | What it holds |
| --- | --- |
| Area, Day | The area and the day you'll walk it |
| Last pass | The date and whether you researched or refreshed the area |
| Sources used | What you've read so you can pick different sources next time |
| Status, Next | Not started, done, or due. Give the next action and its date |

## When to look again

| Kind of fact | Examples | When | For which places |
| --- | --- | --- | --- |
| Fast | Hours, prices, menus, booking rules | In the 14 days before departure | Planned stops, their fallbacks, and kept places |
| Status | Open or closed, address | If the last `confirmed` date will be more than 90 days old at departure | Every place |
| Slow | History, what to order, sizes | Only if a source says it changed | None |

Look again if the user asks, a questionnaire answer changes, or a planned day falls on a holiday.
Tell the user if a place on the plan has changed its hours.
