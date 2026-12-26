# Research Notes

Findings live here, one folder per city. Paths in the `research` field are relative to this folder.

## Where a file goes

`<city-id>/<category>/`. **The category is the one the place carries in `places.json`.** That is
the filter the app shows it under, so the tree and the interface agree. `shopping/` is the fallback for
what no other category covers. The full list is in `docs/trip-files.md` in the Waypoints repo.

A subject is one file, `<category>/<subject>.md`, until it earns a folder. Any one of three things earns it:

- The file holds more than one kind of table.
- More than about six places point at it.
- Its prose passes the limit.

A folder then splits on the reader's job, never on a rank range or a date:

| File | The reader's job |
| --- | --- |
| `README.md` | **Decide.** The index: a lede, the shortlist, and which file answers what. |
| `shops.md`, `places.md` | **Look up.** One row per entity. The file you open on the street. |
| a named topic, for example `sizing.md` | **Understand.** Background common to every entity. |
| `closed.md` | **Graveyard.** Closed, moved or rejected, one line and the reason. |

A later research pass edits the file that owns the subject. It never opens a `-more` or an
`-adds` file beside it. Read `docs/writing.md` in the Waypoints repo for the full rules.

See `docs/researching.md` in the Waypoints repo for what to research, how deep, and when to
look again. See [../RESEARCH.md](../RESEARCH.md) for which source to use for what.

## Per-place note template

Copy this block for each place. Then add the place with
`python3 scripts/trip.py add`. The fields are in `docs/trip-files.md`.

```md
### <English name> / <local name> (<romanization>)

- **Category:** food | history | museum | modern | nightlife | menswear | womenswear | clothing | vinyl | artists | shopping | tea | electronics | nature | family | accommodation
- **City:** <city-id>
- **Why / what to order:** <signature dishes, or why it is worth the stop>
- **Coords (WGS-84):** <lat, lng>
- **Nearest transit:** <line + station>
- **Hours:** <open to close; note closed days and holiday hours>
- **Est. cost:** <amount> per person
- **Rating:** <score + review count, and the source>
- **Sources:** <url> · <url>
- **Notes / tips:** <queues, reservations, best time, a quieter alternative>
- **`research` field:** <this file's path relative to `research/`, for example `<city-id>/food/brunch.md`>
```

Set the `research` field on the place in `places.json` to this file's path. The app then shows a
"Read the research" button on the place card. Do not store a navigation link: the app
builds it at run time from `lat`, `lng`, and the name.

## Topic note template (routes, comparisons, logistics)

```md
# <Topic> — <City>

## Bottom line

- <the answer, 25 words or fewer>
- <3 to 5 bullets in all>

## <The decision, the cluster, or the topic>

| <Option> | <Where> | <Why> | <Hours> |
| --- | --- | --- | --- |
| ... | ... | ... | ... |

## Sources

- <url> (language) — <one line on reliability, and whether the page was gated>
```

Mark confidence on the fact itself: `confirmed <date>`, `unverified`, or `sources conflict`.
Never put the date in the file name.
