# trip-files.md: every trip file and key

Each trip is one folder in `<data>/trips/`, named by its id. The app and the scripts read these files, and
nothing else stores a trip. Read this guide before you edit one by hand.

| File | What it owns | Who edits it |
| --- | --- | --- |
| `trip.json` | Dates, region settings, cities, and areas | The agent, at the start of a trip |
| `schedule.json` | Every day: its stops, times, and legs | The agent, when a plan changes |
| `places.json` | Every live place: on a day, or a candidate | The agent, and the Keep button |
| `archive.json` | Every place that was cut, with its full record | The Cut button |
| `SCHEDULE.md` | A readable copy of `schedule.json` | A script. Never by hand |
| `ITINERARY.md` | The reasons behind each day | The agent, when a reason changes |
| `maps/`, `prep/day-cards/` | One map picture and one phone card per day | A script. Never by hand |

`trips.json` lists the trip ids, oldest first. The app opens the last one.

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
| `id` | string | Kebab-case trip id. It matches the folder name and the entry in `trips.json`. |
| `title`, `emoji` | string | What the trip picker shows. |
| `startDate`, `endDate` | `YYYY-MM-DD` | First and last day of the trip. |
| `timezone` | string | The time zone at the destination, for example `Europe/Lisbon`. The Go view uses it to find the next stop. |
| `allergies` | array of text | What the group cannot eat, for example `["shellfish"]`. The app then flags every food place that nobody checked. Leave it empty when there is none. |
| `hub` | city id | The city that a place belongs to when it names none. |
| `currency` | ISO code | For example `EUR` or `JPY`. |
| `region` | object | Region settings. See below. |
| `cities` | array | `id`, `name`, `nameLocal`, `nameRoman`, `center`, `zoom`, and `color`. |
| `areas` | array | The parts of each city that you walk in half a day: `id`, `name`, `city`, and `center`. |

A place belongs to the nearest area center within 4 km. No place names its area, so a new area
needs no edit to any place.

### `region`

| Key | Type | Meaning |
|---|---|---|
| `localName` | object or `null` | Local-script name field. `label` names the field in forms, for example `中文`. `placeholder` is an example value. Set `null` when the region needs no local name. |
| `romanization` | object or `null` | Romanization field, with the same `label` and `placeholder` keys. For example `Pinyin`. Set `null` when the region needs none. |
| `navigation` | `amap` \| `google` \| `apple` | Which map provider the app opens for navigation. |
| `tileLayers` | array | Subset of `osm`, `satellite`, `amap`, in the order the layer control lists them. `osm` is the base layer. |
| `transitLabel` | string | Label for the transit field, for example `Metro / 地铁`. |
| `transitPlaceholder` | string | Example transit value, for example `Line 1 — Tiananmen East`. |
| `costPlaceholder` | string | Example cost value, for example `¥60 (about €8)`. |
| `searchLinks` | array | The search links this region supports. Each entry has `key`, `label`, `emoji`, and `url`. See [Links](#links). |

## schedule.json

The one place that says which day a stop is on, when, and how you get there.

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
| `accent` | The color of the day cards. `null` takes the first city color. |
| `extraStops` | Stops that are not places, such as the airport, keyed by a short id. |
| `days[].theme` | One line on what the day is. It is the day's title everywhere. |
| `days[].note` | Optional. One thing to remember on the day. |
| `days[].stops[]` | In visit order. `ref` is a place id or an `extraStops` key. `what` is one short line. |
| `days[].stops[].time` | `HH:MM`, or `null` when no time is set. Times go forward through the day. |
| `days[].legs[]` | `mode` is `walk`, `taxi`, or `transit`. `stops` holds positions in the day, counted from 0. |

A leg joins two to five stops that follow each other, because Google Maps on a phone takes at most
three stops between the ends. An open day has empty `stops` and `legs`.

After an edit, run `python3 scripts/trip.py build <trip>`. It writes `SCHEDULE.md`.

## places.json

An array of live places. Read and change it with `scripts/trip.py`, because the whole file is long.

| Key | Meaning |
|---|---|
| `id` | Required. Kebab-case, and unique across the trip and its archive. It never changes. |
| `name`, `nameLocal`, `nameRoman` | `name` is required. Fill the others when the region defines them. |
| `city`, `category` | Required. A city id from `trip.json`, and a category from the [table](#category-icons). |
| `why` | **Required.** Why this place earns a visit, in 25 words or fewer. |
| `toOrder` | What to order or buy, in 30 words or fewer. |
| `booking` | Tickets, reservations, walk-in, phone, and cash-only rules. |
| `allergy` | The risk for each entry in `allergies`. Start with the level: `None`, `Low`, `Medium`, or `High`. Then say why, and what to ask. |
| `hours`, `estimatedCost`, `nearestMetro`, `address` | Practical facts, with a date or `unverified`. |
| `notes` | Every other fact worth keeping. |
| `lat`, `lng` | WGS-84. Add `coordNote` when the pin is approximate, and say why. |
| `research` | The path of the note, relative to the trip's `research/` folder. |
| `pick` | `keep` when a traveler kept it in the Choose view. |
| `anchor`, `optional`, `substitutes` | See [Anchors and substitutes](#anchors-and-substitutes). |
| `visit` | See [Visits](#visits). |
| `searchTerm` | The search words, when they differ from the name. |
| `incomplete` | `true` when part of the record was lost. The app shows a warning. |

Leave out a key that has no value. `scripts/check-places.py` rejects `day`, `order`, `archived`, and
`links`, because other files own those facts now.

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
| `anchor` | `true` marks a place that the trip must not end without. Ask before you mark one. |
| `optional` | `true` marks a stop that you may skip on the day. A place is never both. |
| `substitutes` | An array in fallback order. The first entry is the first place you try. |
| `substitutes[].id` | Another live place in the same trip. |
| `substitutes[].when` | The condition that sends you there, in 20 words or fewer. |

An anchor is a yes or a no, not a rank. A rank over many places goes stale on every insert, and
geography and opening hours plan a day, not a rank.

## Visits

After a trip, the `visit` field records whether the travelers went to a place, and what they
thought of it. It is the single source for what the trip taught. A return trip copies it forward
with the research.

```json
{
  "id": "lis-time-out-market",
  "visit": { "date": "2027-05-14", "verdict": "again", "note": "Go before noon. It fills up fast." }
}
```

| Field | Rule |
|---|---|
| `visit.verdict` | `again`: go back on the next trip. `fine`: glad we went, no need to repeat. `skip`: not worth it. `missed`: planned, but we did not go. |
| `visit.date` | `YYYY-MM-DD`. Required, except on a `missed` visit, which carries no date. |
| `visit.note` | Optional. One line: what to order, what went wrong, or why we missed it. |

Leave the field out when nobody went and nobody planned to go. A place the travelers found on the
day gets a new entry in `places.json` with a `visit`.

Two other files read from these verdicts:

- `<data>/regions/<region>/been-there.md` lists the places to go back to and the places to avoid.
- `<data>/profile/preferences.md` logs the likes and dislikes that hold on any trip.

Run `python3 scripts/check-places.py` after you edit the field.

## Links

The app builds every link when it opens, so no file stores one. `region.navigation` picks the map
app for directions: `amap`, `google`, or `apple`.

Each search link is a template in `region.searchLinks[].url`:

| Word in the template | What the app puts there |
| --- | --- |
| `{query}` | `searchTerm`, or the local name, or the name |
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

Always store WGS-84, because the Leaflet and OpenStreetMap layers use it. Look coordinates up
with OSM Nominatim:

```
https://nominatim.openstreetmap.org/search?q=PLACE+CITY&format=json
```

Nominatim returns WGS-84 directly. Some regional providers do not. For example, Amap and Baidu
return GCJ-02, shifted by 50 to 500 metres. Never copy coordinates from them without
converting. If Nominatim cannot resolve an address, find the pin on `openstreetmap.org` and
read the coordinates there. Region-specific notes live in `<data>/regions/<region>/RESEARCH.md`.
