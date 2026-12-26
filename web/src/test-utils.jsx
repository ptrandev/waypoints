// test-utils.jsx — one small trip on disk, and a render that boots the whole app against it.
//
// The tests drive the app the way a reader does: through the address bar and the screen. Only
// the network is faked, so a test never depends on how the parts are wired.

import { vi } from 'vitest';
import { render } from '@testing-library/react';
import App from './App.jsx';
import { TripProvider } from './store/TripContext.jsx';

const place = (id, name, lat, more = {}) => ({
  id, name, city: 'mtl', category: 'food', why: `Why ${name}.`, lat, lng: -73.58, ...more,
});

export function makeFiles() {
  return {
    'trips.json': ['old-trip', 'test-trip'],
    'old-trip/trip.json': { id: 'old-trip', title: 'Old trip', emoji: '🏯', cities: [], region: {} },
    'test-trip/trip.json': {
      id: 'test-trip', title: 'Test trip', emoji: '🍁', hub: 'mtl', timezone: 'America/Toronto', allergies: ['mussels'],
      startDate: '2026-10-09', endDate: '2026-10-10',
      region: {
        navigation: 'google', tileLayers: ['osm'], transitLabel: 'Metro',
        searchLinks: [{ key: 'reddit', label: 'Reddit', url: 'https://reddit.test/?q={query}' }],
      },
      cities: [{ id: 'mtl', name: 'Montreal', nameLocal: 'Montréal', center: [45.5, -73.58], zoom: 13, color: '#c0392b' }],
      areas: [
        { id: 'plateau', name: 'Plateau', city: 'mtl', center: [45.52, -73.58] },
        { id: 'south', name: 'South', city: 'mtl', center: [45.45, -73.58] },
      ],
    },
    'test-trip/places.json': [
      place('hotel', 'The Hotel', 45.5, { category: 'accommodation' }),
      place('bistro', 'Bistro', 45.52, {
        anchor: true, address: '1 Main St', allergy: 'Low. No mussels.', booking: 'Book at https://book.test/x.',
        substitutes: [{ id: 'diner', when: 'full' }], research: 'mtl/food/bistro.md',
      }),
      place('records', 'Records', 45.521, { category: 'vinyl', toOrder: 'Jazz' }),
      place('diner', 'Diner', 45.5215, { estimatedCost: 'C$20' }),
      place('bakery', 'Bakery', 45.523),
      place('faraway', 'Far Away', 45.45),
    ],
    'test-trip/archive.json': [place('cutplace', 'Cut Place', 45.522, { why: undefined, notes: 'Too loud.' })],
    'test-trip/schedule.json': {
      extraStops: { station: { name: 'Station', lat: 45.499, lng: -73.566, emoji: '🚆' } },
      days: [
        {
          date: '2026-10-09', city: 'mtl', theme: 'Arrive and eat', note: 'Bring cash',
          stops: [
            { time: '09:00', ref: 'station', what: 'Arrive' },
            { time: '10:00', ref: 'hotel', what: 'Drop bags' },
            { time: '12:00', ref: 'bistro', what: 'Lunch' },
            { time: '15:00', ref: 'records', what: '' },
          ],
          legs: [
            { mode: 'taxi', stops: [0, 1] },
            { mode: 'transit', stops: [1, 2], note: 'Orange line' },
            { mode: 'walk', stops: [2, 3] },
          ],
        },
        { date: '2026-10-10', city: 'mtl', theme: 'Open day', stops: [], legs: [] },
      ],
    },
    'test-trip/research/mtl/food/bistro.md': '# Bistro note\n\nThe long story.',
  };
}

// Serves `files`, and records what the app saves. `onPost` may change the files, as the real
// dev server does.
export function serve(files, onPost = () => null) {
  const posts = [];
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    if (options.method === 'POST') {
      const body = JSON.parse(options.body);
      posts.push({ url: url.replace('./api/', ''), body });
      const error = onPost(url, body);
      return new Response(JSON.stringify(error ? { error } : { ok: true }), { status: error ? 409 : 200 });
    }
    const data = files[url.replace('./trips/', '')];
    if (data === undefined) return new Response('', { status: 404 });
    return new Response(typeof data === 'string' ? data : JSON.stringify(data));
  }));
  return posts;
}

export function openApp(search) {
  window.history.replaceState(null, '', `/${search}`);
  return render(<TripProvider><App /></TripProvider>);
}

// Answers the width queries that the app asks, as a window of this width does.
export function setScreen(width) {
  vi.stubGlobal('matchMedia', query => {
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    const matches = Boolean(min || max) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return { matches, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  });
}
