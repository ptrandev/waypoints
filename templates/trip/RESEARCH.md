# Research — <Trip>

The region research guide lives in `regions/<region>/RESEARCH.md`. Link it here:
[../../regions/<region>/RESEARCH.md](../../regions/<region>/RESEARCH.md). If the region has no guide
yet, copy `templates/region/RESEARCH.md` from the Waypoints repo into `regions/<region>/` and fill it in.

This file holds what is true only for this trip.

## Dates that need an hours check

- <holidays, closures, or festival days that fall in the trip window>

## Coverage

One row per area. Read the row before a research pass, and update it after. The columns and the cap
are in `docs/researching.md` in the Waypoints repo.

| Area | Day | Last pass | Sources used | Status | Next |
| --- | --- | --- | --- | --- | --- |
| <area name> | <date, or none yet> | <Mon DD, research pass or refresh> | <source names> | <not started / done / due for refresh> | <action and date> |

## Research notes for this trip

Per-place notes live in [research/](research/), by city and category. A place in
[places.json](places.json) points at its note through the `research` field, as a path relative to
`research/`.
