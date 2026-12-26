# regions.md: what to keep about a place

A region folder holds what stays true about a place between trips. Write it one time in
`<data>/regions/<region>/`, and every return trip there inherits it.

| File | What it holds | Needed |
| --- | --- | --- |
| `RESEARCH.md` | Sources, blocked sites, coordinates, naming, and currency | Yes |
| `city-cues.md` | What each city does best: food, history, nightlife, and closure days | No |
| `<category>.md` | What is worth buying there, and local prices | No |
| `been-there.md` | The places to go back to, and the places to skip | After the first trip |

## Start a region

Copy `templates/region/RESEARCH.md` to `<data>/regions/<region>/RESEARCH.md`, and fill it in. Use a
country as the folder name, such as `japan`, when the rules hold in the whole country. Use
`<region>-<city>` when they do not, such as `spain-barcelona`.

## What stays with the trip

The note about one restaurant or one shop stays in `<data>/trips/<id>/research/`, because the app reads it
from there. On a return trip, copy the notes that still hold into the new trip.
