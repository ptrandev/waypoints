# planning.md: How to plan and change a day

This file sets how a day's stops become one walk, and how a change reaches every view. It applies
to every trip, because it is about distance and not taste. Read it before you edit a
`schedule.json`. The rules on pace are in
`<data>/profile/preferences.md`.

## Bottom line

- One file holds the plan: `<data>/trips/<id>/schedule.json`. The app, `SCHEDULE.md` and the day cards
  all read it.
- Order each day as one walk, the way a person on foot takes it.
- After a change, run `python3 scripts/trip.py build <trip>`, then `python3 scripts/trip.py check <trip>`.

## Plan a day

1. Start from the anchor. The day is a success when the group reaches it.
2. Fix the ends: where the day starts, and where it must end, such as dinner.
3. Pick one shape: a line down one street, or one loop. Put the end nearest the next fixed stop.
4. Visit stops within about 150 m of each other as one group, in one pass.
5. Never return to a block that the walk already left. A short out-and-back to one shop is the
   only exception.
6. Fit opening hours into the shape. If the shops open late, put the coffee or the food first.
7. Choose public transit for each leg first. Take a taxi only when it saves real time or carries bags.
8. Leave open time. The app lists the good places nearby, so do not add them as stops.

## Change a day

1. Edit the stops and the legs in `schedule.json`. The app shows the change at once.
2. Run `python3 scripts/trip.py build <trip>`. It writes `SCHEDULE.md`.
3. Run `python3 scripts/trip.py check <trip>`. It finds a wrong id, a time that goes backward, a
   leg that skips a stop, and a walk that backtracks.
4. If the reason for the day changed, edit that day in `ITINERARY.md`. Never copy a time into it.
5. Run `python3 scripts/day-cards.py <trip>` once the day is settled. It draws the phone cards and
   the map pictures that the Go view shows without a signal.
6. Run `python3 scripts/sync.py save "<what changed>"`. The phones read the published copy.
7. Give the user the link: `python3 scripts/trip.py link <trip> --view plan --day <date>`.

## What the check does

The script splits each day into walks. A leg over 1.5 km is a ride, so it ends one walk and
starts the next. For each walk, it keeps the first and the last stop, and finds the shortest
order for the stops between them.

A walk fails when that order saves more than 300 m and more than 15% of the walk. The script then
prints the shorter order and exits with 1. Days before today are skipped, because a day already
walked cannot change.

The distances are straight lines between pins, so the real walk is longer. The comparison still
holds, because both orders cross the same streets.

## When the check is wrong

The script does not know opening hours or bookings. Before you take its order, make sure that each
stop is open when the walk reaches it. If the hours force the longer order, keep it, and say why in
the day's section of `ITINERARY.md`.

## Example

A day held ten stops within 1 km of each other. The first order crossed the neighbourhood four times, and
walked about 4.4 km. One loop through the same stops walked about 2.2 km: along the first street, north, back
along the second street, and south to dinner. One shop sat 200 m off the loop, as a short out-and-back.
