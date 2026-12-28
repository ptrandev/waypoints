// sw.js — keeps the whole trip on the phone, so that it opens with no signal.
//
// The build fills in the three constants. See server/tripsPlugin.js.

const VERSION = '__VERSION__';
const CORE = '__CORE__';     // the app, the plan, the places and the map pictures
const NOTES = '__NOTES__';   // research notes, as [path, version]: worth having, never worth a wait
const CACHE = `trips-${VERSION}`;
const NOTE_CACHE = 'trips-notes';   // outlives an update, so a weak signal never empties it
const NOTES_AT_ONCE = 6;     // leaves room on a weak signal for what the reader opens
const SLOW_MS = 4000;        // on a weak signal, a saved copy beats a spinner

const urlOf = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // `no-cache` asks the server if each file changed, so an update downloads only the files that did.
    await cache.addAll([...CORE, './'].map(path => new Request(urlOf(path), { cache: 'no-cache' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith('trips-') && ![CACHE, NOTE_CACHE].includes(key));
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// A redirect means that the sign-in expired. That page is not the file, so never save it.
const isRealFile = response => response.ok && !response.redirected && response.type === 'basic';

const cacheFor = url => caches.open(new URL(url).pathname.endsWith('.md') ? NOTE_CACHE : CACHE);

// Fetches the notes that are missing or out of date. The page asks for this each time it
// opens. The browser holds every page request until `activate` ends, so it must not run there.
async function saveNotes() {
  const cache = await caches.open(NOTE_CACHE);
  const wanted = new Map(NOTES.map(([path, version]) => [`${urlOf(path)}?v=${version}`, urlOf(path)]));
  const kept = new Set((await cache.keys()).map(request => request.url));
  const missing = [...wanted].filter(([key]) => !kept.has(key));
  const saveOne = async ([key, url]) => {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!isRealFile(response)) return;
    await cache.delete(url, { ignoreSearch: true });
    await cache.put(key, response);
  };
  for (let i = 0; i < missing.length; i += NOTES_AT_ONCE) {
    await Promise.allSettled(missing.slice(i, i + NOTES_AT_ONCE).map(saveOne));
  }
  const paths = new Set(wanted.values());
  const gone = [...kept].filter(key => !paths.has(key.split('?')[0]));
  await Promise.all(gone.map(key => cache.delete(key)));
}

let saving = null;
self.addEventListener('message', event => {
  if (event.data !== 'save-notes') return;
  saving ??= saveNotes().finally(() => { saving = null; });
  event.waitUntil(saving);
});

async function fromNetwork(request) {
  const response = await fetch(request);
  if (response.status === 404) return response;
  if (!isRealFile(response)) throw new Error(`not usable: ${response.status}`);
  const cache = await cacheFor(request.url);
  await cache.delete(request, { ignoreSearch: true });
  await cache.put(request, response.clone());
  return response;
}

async function fromCache(request) {
  const cache = await cacheFor(request.url);
  const saved = await cache.match(request, { ignoreSearch: true });
  if (!saved) return null;
  const headers = new Headers(saved.headers);
  headers.set('x-saved-at', saved.headers.get('date') ?? 'unknown');
  return new Response(saved.body, { status: 200, headers });
}

const after = ms => new Promise((_, fail) => { setTimeout(() => fail(new Error('slow')), ms); });

async function networkFirst(request) {
  const network = fromNetwork(request);
  network.catch(() => {});
  try {
    return await Promise.race([network, after(SLOW_MS)]);
  } catch {
    return await fromCache(request) ?? network;
  }
}

// The page itself: when the sign-in expired, the browser must follow the redirect to it.
async function openPage(request) {
  try {
    return await Promise.race([fetch(request), after(SLOW_MS)]);
  } catch {
    return await fromCache(new Request(urlOf('./'))) ?? fetch(request);
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(openPage(request));
  else if (url.pathname.includes('/trips/')) event.respondWith(networkFirst(request));
  else event.respondWith(fromCache(request).then(saved => saved ?? fetch(request)));
});
