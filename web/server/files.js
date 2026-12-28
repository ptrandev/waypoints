// files.js — what a reader may see, and how one file goes out. The dev server and the container
// both use it.

import { createHash } from 'node:crypto';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

// The allowlist. Profiles, prep, the itinerary and the archive never leave your machine. A new
// kind of file stays private until someone adds it there. scripts/live.py reads the same list.
const PUBLISHED = JSON.parse(await readFile(join(import.meta.dirname, 'published.json'), 'utf8'))
  .map(pattern => new RegExp(pattern));

const TYPES = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.woff2': 'font/woff2',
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

// Text shrinks by two thirds or more. A picture is already compressed.
const TEXT = new Set(['.css', '.html', '.js', '.json', '.md', '.svg', '.webmanifest']);
const ONE_PACKET = 1024;   // a file this small gains nothing
const PACK = {
  br: (bytes, quality) => promisify(brotliCompress)(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: quality } }),
  gzip: bytes => promisify(gzip)(bytes, { level: constants.Z_BEST_COMPRESSION }),
};

function encodingFor(req) {
  const accepted = (req.headers['accept-encoding'] ?? '').split(',').map(part => part.trim().split(/\s*;\s*/));
  return Object.keys(PACK).find(name => accepted.some(([coding, weight]) => coding === name && !/^q=0(\.0*)?$/.test(weight ?? '')));
}

// The packed copies, by content, so that a new publish packs only the files that changed.
const packed = new Map();
const PACKED_COPIES = 500;

async function pack(bytes, encoding, quality, hash) {
  const key = `${hash}-${encoding}-${quality}`;
  if (!packed.has(key)) {
    if (packed.size >= PACKED_COPIES) packed.delete(packed.keys().next().value);
    packed.set(key, PACK[encoding](bytes, quality));
  }
  return packed.get(key);
}

// Sends `bytes` as the smallest copy that the browser can read. The tag comes from the content alone:
// each publish makes a new folder, and a phone must not fetch a file again because its folder changed.
export async function sendBytes(req, res, bytes, extension, { headers = {}, quality = 9 } = {}) {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const encoding = TEXT.has(extension) && bytes.length > ONE_PACKET ? encodingFor(req) : undefined;
  const etag = `"${encoding ? `${hash}-${encoding}` : hash}"`;
  const all = { 'cache-control': 'no-cache', etag, ...(TEXT.has(extension) && { vary: 'accept-encoding' }), ...headers };
  // A proxy can add a `W/` before the tag, so look for the tag inside the header.
  if (req.headers['if-none-match']?.includes(etag)) {
    res.writeHead(304, all).end();
    return;
  }
  const body = encoding ? await pack(bytes, encoding, quality, hash) : bytes;
  res.writeHead(200, {
    ...all,
    ...(encoding && { 'content-encoding': encoding }),
    'content-type': TYPES[extension] ?? 'application/octet-stream',
    'content-length': body.length,
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

export async function sendFile(req, res, file, options) {
  // Read it before the first header goes out, so that a file that nobody can read gets an error page.
  await sendBytes(req, res, await readFile(file), extname(file), options);
}
