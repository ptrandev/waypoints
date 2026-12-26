// links.js — every link out of the app. Nothing here is stored in the trip files.

import { hasPin } from './geo.js';

const GOOGLE_MODES = { walk: 'walking', taxi: 'driving', transit: 'transit' };
const AMAP_MODES = { walk: 'walk', taxi: 'car', transit: 'bus' };

// A name with an address, so that the map app opens the place and not a coordinate.
function fullLabel(place, city) {
  const label = [place.name, place.address].filter(Boolean).join(', ');
  const cityName = city?.nameLocal ?? city?.name;
  return !cityName || label.toLowerCase().includes(cityName.toLowerCase()) ? label : `${label}, ${cityName}`;
}

function amapPoint(place) {
  return `${place.lng},${place.lat},${encodeURIComponent(place.nameLocal || place.name)}`;
}

const DIRECTIONS = {
  amap: (place, mode) =>
    `https://uri.amap.com/navigation?to=${amapPoint(place)}&mode=${AMAP_MODES[mode] ?? 'walk'}`
    + '&src=tripplanner&coordinate=wgs84&callnative=1',
  apple: (place, mode) =>
    `https://maps.apple.com/?daddr=${place.lat},${place.lng}&dirflg=${{ taxi: 'd', transit: 'r' }[mode] ?? 'w'}`,
  google: (place, mode, city) =>
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullLabel(place, city))}`
    + `&travelmode=${GOOGLE_MODES[mode] ?? 'walking'}`,
};

// Directions from wherever the phone is now.
export function directionsUrl(region, place, mode, city) {
  if (!hasPin(place)) return null;
  return (DIRECTIONS[region?.navigation] ?? DIRECTIONS.google)(place, mode, city);
}

// `region.searchLinks[].url` is a template. {query} is the best search term, {full} adds the
// address, and any other name in braces comes from the city, for example {dianpingId}.
export function searchLinks(region, place, city) {
  const values = {
    ...city,
    query: place.searchTerm || place.nameLocal || place.name,
    full: fullLabel(place, city),
  };
  return (region?.searchLinks ?? [])
    .filter(link => link.url)
    .map(link => ({
      ...link,
      href: link.url.replace(/\{(\w+)\}/g, (_, key) => encodeURIComponent(values[key] ?? '')),
    }));
}
