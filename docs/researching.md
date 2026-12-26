# researching.md: what to research, and when to stop

Good research is small. One four-day trip collected 499 places and used about 20, and the best finds came from
wandering. So ask first, research one area at a time, and stop at the cap. [writing.md](writing.md) says where the
findings go.

## The order of work

| Step | What happens | Where it goes |
| --- | --- | --- |
| 1. Ask | Each traveler answers the questionnaire, one question at a time | `profile/preferences.md` in the trip |
| 2. Pick the areas | One area for each day. The user confirms them | `areas` in `trip.json` |
| 3. Research | Fill each area up to its cap | `places.json`, and `research/` |
| 4. Choose | The travelers keep or cut each place in the app | `pick`, or `archive.json` |
| 5. Plan | Put the anchors and the kept places on days. See [planning.md](planning.md) | `schedule.json` |
| 6. Confirm | Check hours and prices again before departure | The file that owns each fact |

Flights, lodging, and bookings with a deadline can start at any time.

## The cap for one area

An area is a part of the city that you can walk in half a day.

| What | How many | Rule |
| --- | --- | --- |
| Anchor | 1, or 2 on a long day | A traveler names it. Research never does |
| Fallbacks for the anchor | 2 or 3 | Close by, open the same day, each with its condition |
| Good nearby | About 10 | Within 800 m, about 10 minutes on foot |

1. Read what the region and earlier trips already hold.
2. Search only what a traveler called a must or a nice-to-have.
3. Drop a place that fails a hard filter: budget, size, diet, or a firm no. Give it one line in `closed.md`.
4. Rank by what fits this group, not by fame.
5. Stop at 10, or when two sources in a row add nothing.

`python3 scripts/trip.py areas <trip>` counts each area. Only the user can raise the cap.

## Before you add a place

1. Search for it: `python3 scripts/trip.py find <trip> "<name>"`, and again with `--archived`.
2. If it has a row, edit that row. Never add a second.
3. If it is in `closed.md`, add it only when a new source says that the reason is gone.

## The coverage table

`RESEARCH.md` in the trip has one row per area. Read the row before a pass, and update it after.

| Column | What it holds |
| --- | --- |
| Area, Day | The area, and the day that walks it |
| Last pass | The date, and whether it was a research pass or a refresh |
| Sources used | So that the next pass picks others |
| Status, Next | Not started, done, or due. Then the next action, with a date |

## When to look again

| Kind of fact | Examples | When | For which places |
| --- | --- | --- | --- |
| **Fast** | Hours, prices, menus, booking rules | In the 14 days before departure | Planned stops, their fallbacks, and kept places |
| **Status** | Open or closed, address | When the last `confirmed` date is over 90 days old at departure | Every place |
| **Slow** | History, what to order, sizes | Never, unless a source says that it changed | None |

Also look again when the user asks, when an answer in the questionnaire changes, or when a planned day is a holiday. If
a planned place changed its hours, tell the user.
