# regions.md: what to keep about a place

Write down what stays true about a place in `<data>/regions/<region>/`. Your agent can reuse those notes
each time you go back.

| File | What it holds | Needed |
| --- | --- | --- |
| `RESEARCH.md` | Sources and blocked sites, plus notes on coordinates, naming, and currency | Yes |
| `city-cues.md` | What each city does best in food, history, and nightlife, plus which days places close | No |
| `<category>.md` | What's worth buying and what it costs locally | No |
| `been-there.md` | Where you'd go back and what you'd skip | After the first trip |

## Start a region

Copy `templates/region/RESEARCH.md` to `<data>/regions/<region>/RESEARCH.md` and fill it in. If the same
rules work across the country, name the folder for the country, like `japan`. If the rules vary by city,
use `<region>-<city>`, like `spain-barcelona`.

## What stays with the trip

Keep notes about individual restaurants or shops in `<data>/trips/<id>/research/` so the app can read them.
If you're going back, copy the notes that still apply into the new trip.
