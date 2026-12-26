# planning.md: How to plan and change a day

Read this before editing a `schedule.json` to see how to order the walk and publish your changes.
The same distance rules apply to every trip. For pace, see `<data>/profile/preferences.md`.

## Bottom line

Keep the plan in one place, `<data>/trips/<id>/schedule.json`, which the app, `SCHEDULE.md`,
and the day cards all read. List stops in the order you'd walk them.

After you make a change, run `python3 scripts/trip.py build <trip>`, then
`python3 scripts/trip.py check <trip>`.

## Plan a day

1. Start with the anchor. If the group gets there, the day is a success.
2. Set the start and the place you have to end up, which might be dinner.
3. Plan a line along one street or a single loop. End the walk as close as you can to the next fixed stop.
4. If stops are within about 150 m of each other, visit them together in one pass.
5. Once you leave a block, don't go back. The only exception is a short out-and-back to one shop.
6. Fit opening hours into the route. If shops open late, get coffee or food first.
7. Look at public transit first for each leg. Take a taxi only if it saves real time or carries bags.
8. Leave some time open. Keep the good nearby places off the schedule, since you can find them in the app.

## Change a day

1. Edit the day's stops and legs in `schedule.json`. You'll see the change in the app right away.
2. Run `python3 scripts/trip.py build <trip>` to write `SCHEDULE.md`.
3. Run `python3 scripts/trip.py check <trip>` to catch bad ids, times that go backward, skipped
   stops in a leg, and walks that backtrack.
4. If the reason for the day changed, update that day in `ITINERARY.md`. Keep times out of it.
5. Once the day is set, run `python3 scripts/day-cards.py <trip>`. This makes the phone cards and
   map pictures for the Go view when you're offline.
6. Run `python3 scripts/sync.py save "<what changed>"` so the phones can read the published copy.
7. Run `python3 scripts/trip.py link <trip> --view plan --day <date>` and give the user the link.

## What the check does

For the route check, a leg over 1.5 km counts as a ride and splits one walk from the next.
The check keeps each walk's first and last stop in place while it looks for the shortest order
for the stops in between.

The walk fails if the new order saves more than 300 m and more than 15% of the walk.
The script then prints the shorter order and exits with 1. It skips days before today because
you can't change a walk you've already done.

The check measures straight lines between pins, so you'll walk farther than the numbers it shows.
You can still compare the two orders because they cross the same streets.

## When to keep the longer walk

The check can't see opening hours or bookings, so make sure each stop will be open when you get there.
If the hours force the longer route, keep it and explain why in that day's section of `ITINERARY.md`.

## What one loop saved

One day had ten stops within 1 km of each other. The original order crossed the neighbourhood
four times for about 4.4 km. One loop through the same stops came to about 2.2 km.

It went along the first street, north, back along the second street, and south to dinner.
One shop was a short out-and-back, 200 m off the loop.
