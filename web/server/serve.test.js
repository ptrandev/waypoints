// The server in the container, over real HTTP. The requests use node:http, because fetch cleans up a
// path such as /../ before it sends it, and an attacker does not.
import { chmod, copyFile, mkdir, mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './serve.js';

let root;
let server;

function ask(path, { method = 'GET', headers = {} } = {}) {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port: server.address().port, path, method, headers, agent: false, timeout: 1000 }, res => {
      const chunks = [];
      res.on('data', chunk => { chunks.push(chunk); });
      res.on('end', () => {
        const bytes = Buffer.concat(chunks);
        done({ status: res.statusCode, headers: res.headers, body: bytes.toString(), bytes });
      });
      res.on('error', fail);
    });
    req.on('timeout', () => req.destroy(new Error('no answer')));
    req.on('error', fail);
    req.end();
  });
}

async function write(files) {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
}

// What scripts/live.py does: a new folder, then the link moves to it in one step.
async function publish(name, note = 'Go early.') {
  const release = `live/releases/${name}`;
  await write({
    [`${release}/trips.json`]: '["t"]',
    [`${release}/t/trip.json`]: '{"title":"Lisbon"}',
    [`${release}/t/research/food/bakeries.md`]: note,
    // These two are never in a release. The server must refuse them all the same.
    [`${release}/t/archive.json`]: '["secret"]',
    [`${release}/t/profile/group.md`]: 'secret',
  });
  await symlink(`releases/${name}`, join(root, 'live/next'));
  await rename(join(root, 'live/next'), join(root, 'live/current'));
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'serve-'));
  await write({ 'app/index.html': '<h1>Trips</h1>', 'app/assets/main-1a2b.js': 'run()', 'live/secret.md': 'secret', 'secret.md': 'secret' });
  await copyFile(join(import.meta.dirname, '../src/sw.js'), join(root, 'app/sw.js'));
  server = createApp({ app: join(root, 'app'), live: join(root, 'live') });
  await new Promise(done => { server.listen(0, '127.0.0.1', done); });
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise(done => { server.close(done); });
  await rm(root, { recursive: true });
});

describe('before the first publish', () => {
  it('shows the app, and says that the trips are not there yet', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await ask('/')).status).toBe(200);
    for (const path of ['/healthz', '/sw.js']) {
      expect(await ask(path)).toMatchObject({ status: 503, body: 'The trips are not published yet.' });
    }
    expect((await ask('/trips/trips.json')).status).toBe(404);
  });
});

describe('after a publish', () => {
  beforeEach(() => publish('1'));

  it('sends the app, and tells the browser to keep an asset for ever', async () => {
    const page = await ask('/?trip=t&view=plan');
    expect(page).toMatchObject({ status: 200, body: '<h1>Trips</h1>' });
    expect(page.headers).toMatchObject({ 'cache-control': 'no-cache', 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' });
    const asset = await ask('/assets/main-1a2b.js');
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('sends a trip one time, and 304 while it stays the same', async () => {
    const first = await ask('/trips/t/trip.json');
    expect(first).toMatchObject({ status: 200, body: '{"title":"Lisbon"}' });
    expect(first.headers['cache-control']).toBe('no-cache');
    const again = await ask('/trips/t/trip.json', { headers: { 'if-none-match': first.headers.etag } });
    expect(again).toMatchObject({ status: 304, body: '' });
  });

  it('sends only what a publish changed', async () => {
    const paths = ['/trips/t/trip.json', '/trips/t/research/food/bakeries.md'];
    const tags = await Promise.all(paths.map(async path => (await ask(path)).headers.etag));
    await publish('2', 'Go late.');
    const again = await Promise.all(paths.map((path, i) => ask(path, { headers: { 'if-none-match': tags[i] } })));
    expect(again.map(({ status }) => status)).toEqual([304, 200]);
  });

  describe('compression', () => {
    const LONG = 'Go early, before the queue. '.repeat(200);
    const NOTE = '/trips/t/research/food/bakeries.md';
    const askFor = (path, encoding, more) => ask(path, { headers: { 'accept-encoding': encoding, ...more } });
    beforeEach(() => publish('2', LONG));

    it.each([
      ['gzip, deflate, br, zstd', 'br', brotliDecompressSync], ['gzip', 'gzip', gunzipSync],
      ['br;q=0, gzip;q=0.5', 'gzip', gunzipSync], ['identity', undefined, bytes => bytes],
    ])('answers "%s" with %s', async (accepted, encoding, unpack) => {
      const { headers, bytes } = await askFor(NOTE, accepted);
      expect(headers['content-encoding']).toBe(encoding);
      expect(headers.vary).toBe('accept-encoding');
      expect(Number(headers['content-length'])).toBe(bytes.length);
      expect(unpack(bytes).toString()).toBe(LONG);
      if (encoding) expect(bytes.length).toBeLessThan(LONG.length / 10);
    });

    it('gives each encoding its own tag, and knows it when a proxy made it weak', async () => {
      const [br, gzip] = await Promise.all(['br', 'gzip'].map(encoding => askFor(NOTE, encoding)));
      expect(br.headers.etag).not.toBe(gzip.headers.etag);
      expect((await askFor(NOTE, 'br', { 'if-none-match': `W/${br.headers.etag}` })).status).toBe(304);
    });

    it('packs the worker and a new script, and leaves a picture and a small file as they are', async () => {
      await write({ 'app/assets/big-3c4d.js': LONG, 'live/releases/2/t/maps/2027-04-09.webp': LONG });
      for (const path of ['/sw.js', '/assets/big-3c4d.js']) expect((await askFor(path, 'br')).headers['content-encoding']).toBe('br');
      const picture = await askFor('/trips/t/maps/2027-04-09.webp', 'br');
      expect(picture.headers).toMatchObject({ 'content-type': 'image/webp' });
      for (const { headers } of [picture, await askFor('/trips/t/trip.json', 'br')]) expect(headers['content-encoding']).toBeUndefined();
    });
  });

  it('answers a HEAD request with no body', async () => {
    expect(await ask('/trips/t/trip.json', { method: 'HEAD' })).toMatchObject({ status: 200, body: '' });
  });

  it.each([
    '/../secret.md', '/%2e%2e/secret.md', '/..%2fsecret.md', '/%2e%2e%2fsecret.md', '/assets/../../secret.md',
    '/trips/../secret.md', '/trips/%2e%2e/secret.md', '/trips/..%2f..%2fsecret.md',
    '/trips/t/research/../../../../secret.md', '/trips/t/research/../../t/profile/group.md',
    '/trips/t/research/%2e%2e/profile/group.md', '/trips/t/research/..%2fprofile%2fgroup.md',
    '/trips/t/archive.json', '/trips/t/profile/group.md', '/trips/t/research', '/trips/', '/%zz', '/%00',
    '/server/serve.js', '/assets',
  ])('gives 404 for %s', async path => {
    const { status, body } = await ask(path);
    expect({ status, body }).toEqual({ status: 404, body: 'Not found' });
  });

  it('does not follow a link out of either folder', async () => {
    await symlink(join(root, 'secret.md'), join(root, 'live/releases/1/t/research/link.md'));
    await symlink(join(root, 'secret.md'), join(root, 'app/link.md'));
    expect((await ask('/trips/t/research/link.md')).status).toBe(404);
    expect((await ask('/link.md')).status).toBe(404);
  });

  it.each(['POST', 'PUT', 'DELETE'])('refuses %s', async method => {
    const answer = await ask('/trips/t/trip.json', { method });
    expect(answer.status).toBe(405);
    expect(answer.headers.allow).toBe('GET, HEAD');
  });

  it('answers the health check', async () => {
    expect(JSON.parse((await ask('/healthz')).body)).toEqual({ ok: true, trips: 1 });
  });

  it('gives the phone a new worker for each publish, with a version for each note', async () => {
    const constant = (source, name) => JSON.parse(new RegExp(`^const ${name} = (.*?);`, 'm').exec(source)[1]);
    const first = await ask('/sw.js');
    expect(first.headers['cache-control']).toBe('no-cache');
    expect((await ask('/sw.js')).body).toBe(first.body);
    expect(constant(first.body, 'CORE')).toEqual(['assets/main-1a2b.js', 'index.html', 'trips/t/trip.json', 'trips/trips.json']);
    expect(constant(first.body, 'NOTES')).toEqual([['trips/t/research/food/bakeries.md', expect.stringMatching(/^[0-9a-f]{12}$/)]]);

    await publish('2', 'Go late.');
    const second = await ask('/sw.js');
    expect(constant(second.body, 'VERSION')).not.toBe(constant(first.body, 'VERSION'));
    expect(constant(second.body, 'NOTES')[0][1]).not.toBe(constant(first.body, 'NOTES')[0][1]);
  });

  // The administrator can read every file, so there the file does not fail.
  it.skipIf(process.getuid?.() === 0)('stays up when it cannot read a file', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await chmod(join(root, 'live/releases/1/t/trip.json'), 0o000);
    const answer = await ask('/trips/t/trip.json').catch(error => error.message);
    expect(answer).not.toBe('no answer');
    expect((await ask('/healthz')).status).toBe(200);
  });
});
