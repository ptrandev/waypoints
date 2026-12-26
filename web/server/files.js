// files.js — what a reader may see, and how one file goes out. The dev server and the container
// both use it.

import { createHash } from 'node:crypto';
import { open, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { extname, join, relative, sep } from 'node:path';

// The allowlist. Profiles, prep, the itinerary and the archive never leave your machine. A new
// kind of file stays private until someone adds it there. scripts/live.py reads the same list.
const PUBLISHED = JSON.parse(await readFile(join(import.meta.dirname, 'published.json'), 'utf8'))
  .map(pattern => new RegExp(pattern));

const TYPES = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2',
};

export function isPublished(path) {
  return !path.split('/').includes('..') && PUBLISHED.some(pattern => pattern.test(path));
}

// The path that an address asks for. A malformed address names no file.
export function pathOf(url) {
  try {
    return decodeURIComponent(url.split('?')[0]).slice(1);
  } catch {
    return 'malformed';
  }
}

export async function filesUnder(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter(entry => entry.isFile())
    .map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

// The path of a file inside `root`, or null. A link must not lead out of the folder.
export async function findInside(root, path) {
  if (path.includes('\0')) return null;
  try {
    const top = await realpath(root);
    const file = await realpath(join(top, path));
    return file.startsWith(top + sep) && (await stat(file)).isFile() ? file : null;
  } catch {
    return null;
  }
}

export async function sendFile(req, res, file, headers = {}) {
  // Open it before the first header goes out, so that a file that nobody can read gets an error page.
  const handle = await open(file);
  const { size, mtimeMs } = await handle.stat();
  const etag = `"${createHash('sha256').update(`${file}:${size}:${mtimeMs}`).digest('hex').slice(0, 16)}"`;
  const all = { 'cache-control': 'no-cache', etag, ...headers };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, all).end();
    await handle.close();
    return;
  }
  res.writeHead(200, { ...all, 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': size });
  if (req.method === 'HEAD') {
    res.end();
    await handle.close();
  } else {
    // The reader can hang up half way. The pipeline then closes the file.
    await pipeline(handle.createReadStream(), res).catch(() => res.destroy());
  }
}
