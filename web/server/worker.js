// worker.js — fills in the service worker, which keeps the trip on the phone.
//
// The text of sw.js changes when any file changes, and that is what makes a phone fetch the new copy.

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { filesUnder, isPublished } from './files.js';

const short = hash => hash.digest('hex').slice(0, 12);

async function versionsUnder(root, prefix = '', wanted = () => true) {
  const paths = (await filesUnder(root)).filter(wanted);
  return Promise.all(paths.map(async path => (
    [prefix + path, short(createHash('sha256').update(await readFile(join(root, path))))])));
}

export async function workerSource(app, trips) {
  const files = [
    ...await versionsUnder(app, '', path => path !== 'sw.js'),
    ...await versionsUnder(trips, 'trips/', isPublished),
  ];
  // Each note carries its own version, so an update fetches only the notes that changed.
  const notes = files.filter(([path]) => path.endsWith('.md'));
  const core = files.map(([path]) => path).filter(path => !path.endsWith('.md'));
  const version = short(createHash('sha256').update(JSON.stringify(files)));
  // A replacement string gives `$` a meaning, and a file name can hold one. A function does not.
  return (await readFile(join(app, 'sw.js'), 'utf8'))
    .replace("'__VERSION__'", () => JSON.stringify(version))
    .replace("'__CORE__'", () => JSON.stringify(core))
    .replace("'__NOTES__'", () => JSON.stringify(notes));
}
