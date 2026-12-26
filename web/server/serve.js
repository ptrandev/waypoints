// serve.js — the server in the container. It sends the built app and the published trips. It takes no
// changes, and it holds no private file, because scripts/live.py copies only the allowlist.

import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findInside, isPublished, pathOf, sendFile } from './files.js';
import { workerSource } from './worker.js';

const HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex',
  // The map tile servers ask for the site that shows their map, and need no more than that.
  'referrer-policy': 'strict-origin-when-cross-origin',
};
const FOR_EVER = 'public, max-age=31536000, immutable';

export function createApp({ app, live }) {
  const trips = join(live, 'current');
  let worker = { release: null, source: '' };

  // Every publish makes a new folder, so its name says whether the worker is still right.
  async function sendWorker(res) {
    const release = await realpath(trips);
    if (worker.release !== release) worker = { release, source: await workerSource(app, release) };
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }).end(worker.source);
  }

  async function sendHealth(res) {
    const ids = JSON.parse(await readFile(join(trips, 'trips.json'), 'utf8'));
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, trips: ids.length }));
  }

  function findFile(path) {
    if (!path.startsWith('trips/')) return findInside(app, path || 'index.html');
    const inTrips = path.slice('trips/'.length);
    return isPublished(inTrips) ? findInside(trips, inTrips) : null;
  }

  async function answer(req, res, path) {
    if (path === 'healthz') return sendHealth(res);
    if (path === 'sw.js') return sendWorker(res);
    const file = await findFile(path);
    if (!file) return res.writeHead(404).end('Not found');
    return sendFile(req, res, file, path.startsWith('assets/') ? { 'cache-control': FOR_EVER } : {});
  }

  return createServer(async (req, res) => {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { allow: 'GET, HEAD' }).end('This copy is read-only.');
      return;
    }
    try {
      await answer(req, res, pathOf(req.url));
    } catch (error) {
      console.error(req.url, error.message);
      if (res.headersSent) res.destroy();
      else res.writeHead(503).end('The trips are not published yet.');
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT ?? 8080);
  const server = createApp({ app: join(import.meta.dirname, '../dist'), live: process.env.TRIP_LIVE_DIR ?? '/live' });
  server.listen(port, () => console.log(`The trip planner listens on port ${port}.`));
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}
