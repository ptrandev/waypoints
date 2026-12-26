// tripsPlugin.js — the dev server on your own computer. It reads the trip files from your data
// folder, saves a decision from the page, and tells the open page when a file changes.

import { copyFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { dataFolder, ROOT } from './config.js';
import { findInside, isPublished, pathOf, sendFile } from './files.js';
import { saveHandler } from './save.js';

// The page can bring back a cut place, so it reads the archive too. The container never sends it.
const ARCHIVE = /^[a-z0-9-]+\/archive\.json$/;

export const tripFiles = trips => async (req, res) => {
  const path = pathOf(req.url);
  const file = isPublished(path) || ARCHIVE.test(path) ? await findInside(trips, path) : null;
  if (file) await sendFile(req, res, file);
  else res.writeHead(404).end();
};

function watchTrips(server, trips) {
  server.watcher.add(trips);
  let timer = null;
  server.watcher.on('all', (_event, path) => {
    const file = relative(trips, resolve(path));
    // A script writes a hidden file first, then renames it. The rename is the change.
    if (file.startsWith('..') || file.split(sep).some(part => part.startsWith('.'))) return;
    clearTimeout(timer);
    timer = setTimeout(() => server.ws.send({ type: 'custom', event: 'trips:changed' }), 80);
  });
}

export function tripsPlugin() {
  let outDir = 'dist';
  return {
    name: 'trips',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    configureServer(server) {
      const data = dataFolder();
      server.config.logger.info(`  Trips: ${join(data, 'trips')}`);
      server.middlewares.use('/trips', tripFiles(join(data, 'trips')));
      server.middlewares.use('/api', saveHandler(data));
      watchTrips(server, join(data, 'trips'));
    },
    // The container fills in this file when a phone asks for it. See worker.js.
    async closeBundle() {
      if (!this.meta.watchMode) await copyFile(join(ROOT, 'web/src/sw.js'), join(outDir, 'sw.js'));
    },
  };
}
