import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const HERE = window.location.origin;

// The worker registers its listeners on `self`. This catches them, and fakes the cache and
// the network around them.
const listeners = {};
const saved = new Map();
const pathOf = request => new URL(request.url ?? request).pathname;
const cache = {
  match: async request => saved.get(pathOf(request))?.clone(),
  put: async (request, response) => { saved.set(pathOf(request), response); },
  delete: async request => saved.delete(pathOf(request)),
};

// The notes sit in a cache of their own, under the full address with a version.
const notes = new Map();
const noteCache = {
  match: async request => [...notes].find(([key]) => key.split('?')[0] === (request.url ?? request).split('?')[0])?.[1].clone(),
  put: async (request, response) => { notes.set(request.url ?? request, response); },
  delete: async (request, { ignoreSearch } = {}) => {
    const wanted = request.url ?? request;
    for (const key of [...notes.keys()]) if (key === wanted || (ignoreSearch && key.split('?')[0] === wanted.split('?')[0])) notes.delete(key);
  },
  keys: async () => [...notes.keys()].map(url => ({ url })),
};

function respond(path, { mode = 'cors', method = 'GET', origin = HERE } = {}) {
  let answer;
  listeners.fetch({ request: { url: origin + path, mode, method }, respondWith: r => { answer = r; } });
  return answer;
}

function networkSays(response) {
  vi.stubGlobal('fetch', vi.fn(async () => { if (response instanceof Error) throw response; return response; }));
}
const basic = (body, extra = {}) => {
  const res = new Response(body, { status: extra.status ?? 200 });
  Object.defineProperty(res, 'type', { value: 'basic' });
  Object.defineProperty(res, 'redirected', { value: extra.redirected ?? false });
  return res;
};

const deleted = [];
beforeEach(async () => {
  saved.clear();
  vi.resetModules();
  vi.spyOn(self, 'addEventListener').mockImplementation((name, fn) => { listeners[name] = fn; });
  notes.clear();
  deleted.length = 0;
  vi.stubGlobal('caches', {
    open: async name => (name === 'trips-notes' ? noteCache : cache),
    keys: async () => ['trips-old', 'trips-notes', 'trips-__VERSION__', 'other-app'],
    delete: async name => { deleted.push(name); },
  });
  self.clients = { claim: async () => {} };
  self.registration = { scope: `${HERE}/` };
  await import('./sw.js');
});

const FILE = '/trips/t/schedule.json';

describe('trip files', () => {
  it('come from the network, and the copy is saved', async () => {
    networkSays(basic('new'));
    expect(await (await respond(FILE)).text()).toBe('new');
    expect(saved.has(FILE)).toBe(true);
  });

  it('come from the saved copy with no signal, and say so', async () => {
    saved.set(FILE, new Response('old', { headers: { date: 'Fri, 09 Oct 2026 12:00:00 GMT' } }));
    networkSays(new Error('offline'));
    const res = await respond(FILE);
    expect(await res.text()).toBe('old');
    expect(res.headers.get('x-saved-at')).toBe('Fri, 09 Oct 2026 12:00:00 GMT');
  });

  it('are never replaced by the sign-in page', async () => {
    saved.set(FILE, new Response('old'));
    networkSays(basic('<html>Sign in</html>', { redirected: true }));
    expect(await (await respond(FILE)).text()).toBe('old');
    expect(await saved.get(FILE).clone().text()).toBe('old');
  });

  it('pass a real 404 through', async () => {
    networkSays(basic('', { status: 404 }));
    expect((await respond(FILE)).status).toBe(404);
  });
});

describe('the page', () => {
  it('follows the network, so an expired sign-in can redirect', async () => {
    const login = basic('login');
    networkSays(login);
    expect(await respond('/?view=go', { mode: 'navigate' })).toBe(login);
  });

  it('opens from the saved copy with no signal', async () => {
    saved.set('/', new Response('the app'));
    networkSays(new Error('offline'));
    expect(await (await respond('/?view=go', { mode: 'navigate' })).text()).toBe('the app');
  });
});

it('an update asks the server about each file, and does not force a new download', async () => {
  const asked = [];
  cache.addAll = async requests => { asked.push(...requests); };
  self.skipWaiting = async () => {};
  let work;
  listeners.install({ waitUntil: promise => { work = promise; } });
  await work;
  expect(asked.length).toBeGreaterThan(0);
  expect(new Set(asked.map(request => request.cache))).toEqual(new Set(['no-cache']));
});

it('leaves other sites and changes alone', () => {
  expect(respond('/tile.png', { origin: 'https://tiles.test' })).toBeUndefined();
  expect(respond(FILE, { method: 'POST' })).toBeUndefined();
});

describe('research notes', () => {
  // Fills in the list the way the build does, then runs the file.
  function start(list) {
    const source = readFileSync('src/sw.js', 'utf8').replace("'__NOTES__'", JSON.stringify(list));
    new Function(source)();
  }
  const send = async () => {
    let work;
    listeners.message({ data: 'save-notes', waitUntil: promise => { work = promise; } });
    await work;
  };
  const urls = () => [...notes.keys()].map(key => key.replace(HERE, '')).sort();

  it('an update keeps the saved notes, and never downloads inside activate', async () => {
    start([['a.md', '2']]);
    networkSays(new Error('weak signal'));
    let work;
    listeners.activate({ waitUntil: promise => { work = promise; } });
    await work;
    expect(deleted).toEqual(['trips-old']);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fetches only what is missing or changed, and drops a note that left', async () => {
    notes.set(`${HERE}/same.md?v=1`, new Response('same'));
    notes.set(`${HERE}/new.md?v=1`, new Response('old text'));
    notes.set(`${HERE}/gone.md?v=1`, new Response('gone'));
    start([['same.md', '1'], ['new.md', '2']]);
    networkSays(basic('new text'));
    await send();
    expect(urls()).toEqual(['/new.md?v=2', '/same.md?v=1']);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the old text when the download fails, or when the sign-in expired', async () => {
    for (const answer of [new Error('weak signal'), basic('Sign in', { redirected: true })]) {
      notes.clear();
      notes.set(`${HERE}/new.md?v=1`, new Response('old text'));
      start([['new.md', '2']]);
      networkSays(answer);
      await send();
      expect(urls()).toEqual(['/new.md?v=1']);
    }
  });
});
