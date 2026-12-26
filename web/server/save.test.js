// The save path end to end: a request, the real scripts/trip.py, and a trip on disk.
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandFor, isLocalRequest, saveHandler } from './save.js';

let root;
let server;
let base;
const read = async name => JSON.parse(await readFile(join(root, 'trips/t', `${name}.json`), 'utf8'));
const place = id => ({ id, name: id, city: 'c', category: 'food', why: 'Good.', lat: 38.7, lng: -9.1 });

async function send(path, body, headers = { 'content-type': 'application/json' }, method = 'POST') {
  const res = await fetch(`${base}${path}`, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'data-'));
  await mkdir(join(root, 'trips/t'), { recursive: true });
  const files = {
    trip: { title: 'T', startDate: '2027-04-09', endDate: '2027-04-09', hub: 'c', cities: [{ id: 'c', name: 'C' }], region: {} },
    places: [place('planned'), place('spare')],
    schedule: { days: [{ date: '2027-04-09', city: 'c', theme: 'Day', stops: [{ time: null, ref: 'planned' }], legs: [] }] },
  };
  await writeFile(join(root, 'trips/trips.json'), '["t"]');
  await Promise.all(Object.entries(files).map(([name, data]) => writeFile(join(root, 'trips/t', `${name}.json`), JSON.stringify(data))));
  // Vite strips the /api prefix before it calls the handler.
  server = createServer(saveHandler(root));
  await new Promise(done => { server.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  server.close();
  await rm(root, { recursive: true });
});

it('keeps, cuts, and brings back a place in the files', async () => {
  expect(await send('/trips/t/places/spare', { action: 'keep' })).toEqual({ status: 200, ok: true });
  expect((await read('places'))[1].pick).toBe('keep');
  await send('/trips/t/places/spare', { action: 'cut' });
  expect((await read('archive')).map(p => p.id)).toEqual(['spare']);
  await send('/trips/t/places/spare', { action: 'undo' });
  expect(await read('archive')).toEqual([]);
  expect((await read('places')).map(p => p.id)).toEqual(['planned', 'spare']);
});

it('passes on the reason when the script refuses', async () => {
  const { status, error } = await send('/trips/t/places/planned', { action: 'cut' });
  expect(status).toBe(409);
  expect(error).toContain('it is on the schedule for Fri Apr 9');
});

it('refuses other methods, other pages, and unknown changes', async () => {
  expect((await send('/trips/t/places/planned', null, {}, 'GET')).status).toBe(405);
  expect((await send('/trips/t/places/planned', { action: 'cut' }, { 'content-type': 'text/plain' })).status).toBe(403);
  expect((await send('/trips/t/places/planned', { action: 'rename' })).status).toBe(400);
  expect((await send('/trips/t/days/2027-04-09', { note: 'x' })).status).toBe(400);
});

it('refuses a very large request', async () => {
  const { status, error } = await send('/trips/t/places/spare', { action: 'keep', more: 'x'.repeat(30_000) });
  expect(status).toBe(409);
  expect(error).toContain('too large');
});

describe('what the page may change', () => {
  it('turns a decision into arguments for the script', () => {
    for (const action of ['keep', 'cut', 'undo']) {
      expect(commandFor('/api/trips/t-1/places/a-b', { action })).toEqual([action, '--exact', '--', 't-1', 'a-b']);
    }
  });

  it.each([
    ['/api/trips/../places/a', { action: 'cut' }],
    ['/api/trips/t/places/--help', { action: 'cut' }],
    ['/api/trips/t/places/a', { action: 'add' }],
    ['/api/trips/t/places/a/b', { action: 'cut' }],
    ['/api/trips/t/days/2027-04-09', { note: 'x' }],
    ['/api/other/t/places/a', { action: 'cut' }],
  ])('refuses %s %o', (url, body) => expect(commandFor(url, body)).toBeNull());

  const json = { host: 'localhost:8000', 'content-type': 'application/json' };
  it('takes changes from its own page only', () => {
    expect(isLocalRequest({ ...json, origin: 'http://localhost:8000' })).toBe(true);
    expect(isLocalRequest({ ...json, origin: 'https://evil.test' })).toBe(false);
    expect(isLocalRequest({ ...json, host: 'evil.test' })).toBe(false);
    expect(isLocalRequest({ ...json, 'content-type': 'text/plain' })).toBe(false);
  });
});
