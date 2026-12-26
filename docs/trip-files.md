# trip-files.md: every trip file and key

If you're editing a trip by hand, look in `<data>/trips/` for the folder named after its id.
That folder is the only place the trip is stored. The app and scripts read its files.

| File | What belongs here | Who edits it |
| --- | --- | --- |
| `trip.json` | Dates, region settings, cities, and areas | The agent when you start a trip |
| `schedule.json` | Each day's stops, times, and legs | The agent when you change the plan |
| `places.json` | All live places, both scheduled stops and candidates | The agent or the Keep button |
| `archive.json` | The full record of every cut place | The Cut button |
| `SCHEDULE.md` | A readable copy of `schedule.json` | Script only. Never edit by hand |
| `ITINERARY.md` | Why each day is planned that way | The agent when the reason changes |
| `maps/`, `prep/day-cards/` | One map picture and one phone card per day | Script only. Never edit by hand |

The app opens the last id in `trips.json`, where the ids are listed oldest first.

## Contents

- [trip.json](#tripjson)
- [schedule.json](#schedulejson)
- [places.json](#placesjson)
- [Anchors and substitutes](#anchors-and-substitutes)
- [Visits](#visits)
- [Links](#links)
- [Category icons](#category-icons)
- [Coordinates](#coordinates)

## trip.json

| Key | Type | Meaning |
|---|---|---|
| `id` | string | Use a kebab-case id that matches the folder name and the entry in `trips.json`. |
| `title`, `emoji` | string | The name and icon you see in the trip picker. |
| `startDate`, `endDate` | `YYYY-MM-DD` | The trip's first and last day. |
| `timezone` | string | The destination's time zone, such as `Europe/Lisbon`. The Go view uses it to find the next stop. |
| `allergies` | array of text | List what the group can't eat, such as `["shellfish"]`, so the app can flag every unchecked food place. Leave the list empty if there are no allergies. |
| `hub` | city id | The default city for a place that doesn't name one. |
| `currency` | ISO code | For example `EUR` or `JPY`. |
| `region` | object | Region settings, listed below. |
| `cities` | array | `id`, `name`, `nameLocal`, `nameRoman`, `center`, `zoom`, and `color`. |
| `areas` | array | Parts of a city you can walk in half a day. Each has `id`, `name`, `city`, and `center`. |

A place belongs to the nearest area center within 4 km. You can add areas without editing
places because places don't store their area.

### `region`

| Key | Type | Meaning |
|---|---|---|
| `localName` | object or `null` | For the local-script name, set the form's `label` (like `中文`) and an example in `placeholder`. Use `null` if unneeded. |
| `romanization` | object or `null` | Set `label` and `placeholder` for romanization, such as `Pinyin`, or use `null` if unneeded. |
| `navigation` | `amap` \| `google` \| `apple` | The map provider the app opens for directions. |
| `tileLayers` | array | Pick from `osm`, `satellite`, and `amap` in the order you want in the layer control. The base layer is `osm`. |
| `transitLabel` | string | Label for the transit field, for example `Metro / 地铁`. |
| `transitPlaceholder` | string | Example transit value, for example `Line 1 — Tiananmen East`. |
| `costPlaceholder` | string | Example cost value, for example `¥60 (about €8)`. |
| `searchLinks` | array | List the searches this region supports. Each entry has `key`, `label`, `emoji`, and `url`. See [Links](#links). |

## schedule.json

This is the only file for what day a stop is on, when, and how you'll get there.

```json
{
  "accent": "#c0392b",
  "extraStops": {
    "airport": { "name": "Lisbon Airport", "address": "Alameda das Comunidades Portuguesas", "lat": 38.7742, "lng": -9.1342, "emoji": "🛬" }
  },
  "days": [
    {
      "date": "2027-05-14",
      "city": "lisbon",
      "theme": "Arrive, then an easy dinner",
      "note": "The flight can be late",
      "stops": [
        { "time": "13:40", "ref": "airport", "what": "Land" },
        { "time": "18:30", "ref": "lis-time-out-market", "what": "Dinner at a counter" }
      ],
      "legs": [ { "mode": "transit", "stops": [0, 1], "note": "Red line, then green line" } ]
    }
  ]
}
```

| Key | Rule |
| --- | --- |
| `accent` | Pick a color for the day cards. Use `null` to take the first city's color. |
| `extraStops` | Give each stop outside the place list a short id. An airport can go here. |
| `days[].theme` | Sum up the day in one line. Every view uses it as the day's title. |
| `days[].note` | Optional. Add one thing to remember that day. |
| `days[].stops[]` | List stops in visit order. Use a place id or an `extraStops` key for `ref`, and write one short line in `what`. |
| `days[].stops[].time` | Use `HH:MM`, or `null` if you haven't set a time. Keep times in order through the day. |
| `days[].legs[]` | Set `mode` to `walk`, `taxi`, or `transit`. In `stops`, use the positions in the day's stop list, starting at 0. |

Join two to five consecutive stops in each leg. Google Maps on a phone allows up to three stops
between the ends. For an open day, leave `stops` and `legs` empty.

After you edit the schedule, run `python3 scripts/trip.py build <trip>` to write `SCHEDULE.md`.

## places.json

Use `scripts/trip.py` to read and edit this array of live places. It's a long file.

| Key | Meaning |
|---|---|
| `id` | Required. Use a kebab-case id that's unique across the trip and its archive. Never change it. |
| `name`, `nameLocal`, `nameRoman` | Always fill in `name`. Fill in the other names when the region defines them. |
| `city`, `category` | Required. Use a city id from `trip.json` and a category from the [table](#category-icons). |
| `why` | Required. Say why you'd go in 25 words or fewer. |
| `toOrder` | Say what to order or buy in 30 words or fewer. |
| `booking` | Cover tickets and reservations, plus any walk-in, phone, or cash-only rules. |
| `allergy` | For each entry in `allergies`, start with the risk level (`None`, `Low`, `Medium`, or `High`), then say why and what to ask. |
| `hours`, `estimatedCost`, `nearestMetro`, `address` | Date each fact or mark it `unverified`. |
| `notes` | Every other fact worth keeping. |
| `lat`, `lng` | Use WGS-84. If the pin is approximate, explain why in `coordNote`. |
| `research` | The note's path relative to the trip's `research/` folder. |
| `pick` | Use `keep` when a traveler kept the place in the Choose view. |
| `anchor`, `optional`, `substitutes` | See [Anchors and substitutes](#anchors-and-substitutes). |
| `visit` | See [Visits](#visits). |
| `searchTerm` | Use this when the search words differ from the name. |
| `incomplete` | Set `true` if part of the record was lost, so the app shows a warning. |

Omit keys without values. The schedule and archive hold their own facts and the app builds links,
so `scripts/check-places.py` rejects `day`, `order`, `archived`, and `links` here.

```json
{
  "id": "lis-time-out-market",
  "name": "Time Out Market",
  "city": "lisbon",
  "category": "food",
  "why": "Many kitchens under one roof, so a group with different tastes can eat together.",
  "toOrder": "One small plate from two or three counters.",
  "booking": "Walk in.",
  "allergy": "Medium. Many counters cook shellfish. Ask each one before you order.",
  "hours": "Unverified. Check before you go.",
  "nearestMetro": "Cais do Sodré, green line",
  "address": "Avenida 24 de Julho 49",
  "lat": 38.7069,
  "lng": -9.1459,
  "research": "lisbon/food/markets.md"
}
```

## Anchors and substitutes

| Field | Rule |
|---|---|
| `anchor` | Set `true` for a place the group must visit before the trip ends. Ask before you mark it. |
| `optional` | Set `true` for a stop you can skip on the day. Never mark a place as both anchor and optional. |
| `substitutes` | List fallbacks in an array, in the order you'd try them. |
| `substitutes[].id` | Use the id of another live place on the same trip. |
| `substitutes[].when` | Say when to go there in 20 words or fewer. |

An anchor is a yes-or-no choice. A ranking of many places goes stale every time you add one.
Use geography and opening hours to plan the day.

## Visits

After the trip, use `visit` as the single record of whether the group went and what they thought.
Copy it forward with the research for a return trip.

```json
{
  "id": "lis-time-out-market",
  "visit": { "date": "2027-05-14", "verdict": "again", "note": "Go before noon. It fills up fast." }
}
```

| Field | Rule |
|---|---|
| `visit.verdict` | Use `again` if you'd go back next time or `fine` if you're glad you went once. Use `skip` if it wasn't worth it or `missed` if you planned to go but didn't. |
| `visit.date` | Always give a date in `YYYY-MM-DD` except for `missed`, which must omit the date. |
| `visit.note` | Optional. Use one line for what to order, what went wrong, or why you missed it. |

Leave the field out if nobody went or planned to go. If you found a place on the day, add it to
`places.json` with a `visit`.

Run `python3 scripts/check-places.py` after you edit the field. The verdicts also feed two files.
`<data>/regions/<region>/been-there.md` lists where to go back and what to avoid.
`<data>/profile/preferences.md` keeps the likes and dislikes that hold across trips.

## Links

The app builds every link when it opens, so leave finished links out of the files.
Set `region.navigation` to `amap`, `google`, or `apple` to choose where directions open.

Use a template for each search link in `region.searchLinks[].url`.

| Word in the template | What the app puts there |
| --- | --- |
| `{query}` | The first available of `searchTerm`, the local name, and the name |
| `{full}` | The name, the address, and the city |
| Any other word | The value with that key on the city, for example `{dianpingId}` |

## Category icons

| Category | Icon | Use for |
|---|---|---|
| food | 🍜 | Restaurants, street food, markets |
| history | 🏯 | Historic sites, temples, walls |
| museum | 🏛️ | Museums, galleries |
| modern | 🏙️ | Modern architecture, tech districts, skylines |
| nightlife | 🌃 | Bars, live music, night markets |
| menswear | 👔 | Men's clothing, shoes, and tailoring |
| womenswear | 👗 | Women's clothing, shoes, and innerwear |
| clothing | 👕 | A clothing shop that sells both |
| vinyl | 💿 | Record stores |
| artists | 🎨 | Maker collectives, artisan co-ops, craft fairs, local design shops, galleries |
| shopping | 🛍️ | Everything else you buy: malls, department stores, markets, watches, bags, food shops |
| tea | 🍵 | Tea markets and streets, old tea houses, teaware and antique markets |
| electronics | 🔌 | Electronics stores and districts |
| nature | 🌿 | Parks, lakes, gardens |
| family | 👨‍👩‍👧 | Family visit or family-specific location |
| accommodation | 🏨 | Hotels and stays |

## Coordinates

Always store WGS-84 because the Leaflet and OpenStreetMap layers use it. Look up the coordinates
with OSM Nominatim.

```
https://nominatim.openstreetmap.org/search?q=PLACE+CITY&format=json
```

Nominatim gives you WGS-84 directly. Some regional providers, such as Amap and Baidu, return GCJ-02
with a shift of 50 to 500 metres. Never copy their coordinates without converting them.

If Nominatim can't find the address, find the pin on `openstreetmap.org` and read the coordinates there.
For region-specific notes, see `<data>/regions/<region>/RESEARCH.md`.
