// tripModel.js — turns the trip files into what the three views show. Pure functions only.
//
// schedule.json names stops by id, and places.json holds the facts. This module joins them,
// so no view ever has to look a place up.

import { categoryMeta } from './categories.js';
import { hasPin, metres } from './geo.js';

// The cap comes from docs/researching.md. scripts/trip.py holds the same numbers.
export const AREA_CAP = 10;
const NEARBY_M = 800;
const AREA_LIMIT_M = 4000;

const HOTEL = 'accommodation';
const byName = (a, b) => a.name.localeCompare(b.name);

function substitutesOf(place, byId) {
  return (place.substitutes ?? [])
    .map(entry => ({ when: entry.when ?? '', place: byId.get(entry.id) }))
    .filter(row => row.place);
}

function resolveDay(day, extraStops, byId) {
  const legFrom = new Map((day.legs ?? []).map(leg => [leg.stops[0], leg]));
  const riding = index => (day.legs ?? []).find(leg => leg.stops[0] < index && index <= leg.stops.at(-1));
  const stops = day.stops.map((entry, index) => {
    const place = byId.get(entry.ref);
    // A stop with a wrong id still shows, under that id, so that the mistake is visible.
    const source = place ?? { name: entry.ref, ...extraStops[entry.ref], id: entry.ref };
    return {
      ...entry,
      number: index + 1,
      source,
      isPlace: Boolean(place),
      isHotel: source.category === HOTEL,
      emoji: source.emoji ?? categoryMeta(source.category).emoji,
      substitutes: place ? substitutesOf(place, byId) : [],
      leg: legFrom.get(index) ?? null,
      arriveBy: riding(index)?.mode ?? null,
    };
  });
  return { ...day, legs: day.legs ?? [], stops };
}

export function buildModel({ trip, places, schedule }) {
  const byId = new Map(places.map(p => [p.id, p]));
  const days = schedule.days.map(day => resolveDay(day, schedule.extraStops ?? {}, byId));
  const daysOf = new Map();
  for (const day of days) {
    for (const stop of day.stops) {
      const dates = daysOf.get(stop.ref) ?? [];
      if (!dates.includes(day.date)) daysOf.set(stop.ref, [...dates, day.date]);
    }
  }
  const extras = new Map(Object.entries(schedule.extraStops ?? {}).map(([id, stop]) => [id, { ...stop, id }]));
  const candidates = places.filter(p => !daysOf.has(p.id) && p.category !== HOTEL);
  return { trip, places, byId, extras, days, daysOf, candidates };
}

export function cityOf(trip, place) {
  return trip.cities.find(c => c.id === (place.city ?? trip.hub)) ?? trip.cities[0] ?? null;
}

export function areaOf(trip, place) {
  if (!hasPin(place)) return null;
  let best = null;
  for (const area of trip.areas ?? []) {
    if (area.city !== place.city) continue;
    const far = metres({ lat: area.center[0], lng: area.center[1] }, place);
    if (far <= AREA_LIMIT_M && (!best || far < best.far)) best = { area, far };
  }
  return best?.area ?? null;
}

// The day whose route passes closest, and how close. The hotel does not count, because the
// whole trip passes it.
function nearestDay(place, days) {
  let best = null;
  for (const day of days) {
    for (const stop of day.stops) {
      if (stop.isHotel || !hasPin(stop.source) || !hasPin(place)) continue;
      const far = metres(stop.source, place);
      if (!best || far < best.metres) best = { date: day.date, metres: far };
    }
  }
  return best;
}

// Kept places first, then the closest to a day's route.
const byWorth = (a, b) => Number(b.place.pick === 'keep') - Number(a.place.pick === 'keep')
  || (a.near?.metres ?? Infinity) - (b.near?.metres ?? Infinity)
  || byName(a.place, b.place);

// One group per area, busiest first, each with its places ready to compare.
export function areaGroups({ trip, days }, places) {
  const groups = new Map();
  for (const place of places) {
    const area = areaOf(trip, place) ?? { id: `far-${place.city}`, name: 'Further out', city: place.city };
    if (!groups.has(area.id)) groups.set(area.id, { area, rows: [] });
    groups.get(area.id).rows.push({ place, near: nearestDay(place, days) });
  }
  return [...groups.values()]
    .map(group => ({
      ...group,
      rows: group.rows.sort(byWorth),
      kept: group.rows.filter(row => row.place.pick === 'keep').length,
    }))
    .sort((a, b) => b.rows.length - a.rows.length || byName(a.area, b.area));
}

// Good places within a short walk of any of these points. A place with a `skip` verdict stays out.
export function nearby(candidates, points, { within = NEARBY_M, limit = AREA_CAP } = {}) {
  const pins = points.filter(hasPin);
  return candidates
    .filter(place => hasPin(place) && place.visit?.verdict !== 'skip')
    .map(place => ({ place, metres: Math.min(...pins.map(pin => metres(pin, place))) }))
    .filter(row => row.metres <= within)
    .sort((a, b) => Number(b.place.pick === 'keep') - Number(a.place.pick === 'keep') || a.metres - b.metres)
    .slice(0, limit);
}

export function dayNearby({ candidates }, day) {
  return nearby(candidates, day.stops.filter(s => !s.isHotel).map(s => s.source));
}
