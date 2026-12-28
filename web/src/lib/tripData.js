// tripData.js — reads the trip files, and sends a decision to the dev server.
//
// Your data folder is the only store. The browser keeps no copy of its own, so what you see is
// what the agent sees.

const MANIFEST_URL = './trips/trips.json';

// The dev server on your computer can write to your data folder. The container is read-only.
export const CAN_EDIT = import.meta.env.DEV;

// The service worker sets this header on a saved copy. See sw.js.
const SAVED_HEADER = 'x-saved-at';

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
  return { data: await res.json(), savedAt: res.headers?.get(SAVED_HEADER) ?? null };
}

export async function fetchManifest() {
  const { data } = await fetchJSON(MANIFEST_URL);
  if (!Array.isArray(data) || !data.length) throw new Error('There is no trip yet. Ask in the chat to start one.');
  return data;
}

export async function fetchTrip(tripId, { withArchive = CAN_EDIT } = {}) {
  const names = ['trip', 'places', 'schedule', ...(withArchive ? ['archive'] : [])];
  const files = await Promise.all(names.map(name => fetchJSON(`./trips/${tripId}/${name}.json`)));
  const [trip, places, schedule, archive] = files.map(f => f.data);
  return { trip, places, schedule, archive: archive ?? [], savedAt: files.find(f => f.savedAt)?.savedAt ?? null };
}

export async function fetchTripList(ids) {
  const trips = await Promise.all(ids.map(id => fetchJSON(`./trips/${id}/trip.json`)));
  return trips.map(({ data }) => ({ id: data.id, title: data.title, emoji: data.emoji }));
}

export async function fetchResearch(tripId, path) {
  const res = await fetch(`./trips/${tripId}/research/${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// The picture of a day, best first. A trip that was drawn before version 2.0.1 holds a JPEG.
export function mapPictureUrls(tripId, date) {
  return ['webp', 'jpg'].map(type => `./trips/${tripId}/maps/${date}.${type}`);
}

async function post(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return;
  const { error } = await res.json().catch(() => ({}));
  throw new Error(error || `The dev server refused the change (HTTP ${res.status})`);
}

// `action` is keep, cut, or undo.
export function postDecision(tripId, placeId, action) {
  return post(`./api/trips/${tripId}/places/${placeId}`, { action });
}
