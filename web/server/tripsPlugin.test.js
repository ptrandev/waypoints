// The allowlist, and the trip files that the dev server sends to the page on your own computer.
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isPublished } from './files.js';
import { tripFiles } from './tripsPlugin.js';

describe('what the published copy may hold', () => {
  it.each([
    'trips.json', 'lisbon-2027/trip.json', 'lisbon-2027/places.json', 'lisbon-2027/schedule.json',
    'lisbon-2027/maps/2027-04-09.webp', 'lisbon-2027/maps/2027-04-09.jpg', 'lisbon-2027/research/lisbon/food/bakeries.md',
  ])('publishes %s', path => expect(isPublished(path)).toBe(true));

  it.each([
    'lisbon-2027/archive.json', 'lisbon-2027/profile/group.md', 'lisbon-2027/prep/transport.md',
    'lisbon-2027/ITINERARY.md', 'lisbon-2027/RETRO.md', 'lisbon-2027/prep/research/x.md',
    'lisbon-2027/new-file.json', '_template/trip.json', '../profile/ana/README.md',
    'lisbon-2027/research/../profile/group.md',
  ])('keeps %s private', path => expect(isPublished(path)).toBe(false));
});

describe('the dev server', () => {
  let root;
  let server;
  let base;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'trips-'));
    await mkdir(join(root, 'trips/t/research'), { recursive: true });
    await mkdir(join(root, 'trips/t/profile'));
    await writeFile(join(root, 'secret.md'), 'secret');
    await writeFile(join(root, 'trips/t/trip.json'), '{}');
    await writeFile(join(root, 'trips/t/archive.json'), '[]');
    await writeFile(join(root, 'trips/t/profile/group.md'), 'secret');
    await symlink(join(root, 'secret.md'), join(root, 'trips/t/research/link.md'));
    // Vite does not wait for the handler, so a handler that throws stops the server. Here it gives 500.
    const files = tripFiles(join(root, 'trips'));
    server = createServer((req, res) => files(req, res).catch(() => res.writeHead(500).end()));
    await new Promise(done => { server.listen(0, '127.0.0.1', done); });
    base = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(async () => {
    server.close();
    await rm(root, { recursive: true });
  });

  it.each([
    ['/t/trip.json', 200], ['/t/trip.json?v=1', 200],
    ['/t/archive.json', 200],       // the page can bring back a cut place
    ['/t/profile/group.md', 404], ['/t/research/link.md', 404], ['/t/research/%2e%2e%2fprofile/group.md', 404],
    ['/t/none.json', 404], ['/%zz', 404],
  ])('%s gives %i', async (path, status) => expect((await fetch(base + path)).status).toBe(status));
});
