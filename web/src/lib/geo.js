// geo.js — distance between pins. A pin is anything with `lat` and `lng`.

const EARTH_M = 6371000;
const rad = deg => deg * Math.PI / 180;

export function hasPin(point) {
  return Number.isFinite(point?.lat) && Number.isFinite(point?.lng);
}

export function metres(a, b) {
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(x));
}

// The points worth zooming to. The airport sits far from the day, and one far pin would shrink
// the rest to a dot. scripts/day-cards.py leaves out the same stops.
const FAR_M = 8000;
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

export function withoutFarPoints(points) {
  if (points.length < 3) return points;
  const middle = { lat: median(points.map(p => p.lat)), lng: median(points.map(p => p.lng)) };
  const near = points.filter(p => metres(middle, p) <= FAR_M);
  return near.length ? near : points;
}

// "120 m", then "1.4 km". A metre count above a kilometre reads as false precision.
export function distanceLabel(value) {
  return value < 950 ? `${Math.max(10, Math.round(value / 10) * 10)} m` : `${(value / 1000).toFixed(1)} km`;
}
