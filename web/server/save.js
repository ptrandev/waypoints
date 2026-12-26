// save.js — saves a decision from the page through scripts/trip.py, so one program owns every
// write. Only the dev server on your own computer has it. The container never writes.

import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './config.js';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const ACTIONS = ['keep', 'cut', 'undo'];
const MAX_BODY = 20_000;

// Turns a request into arguments for scripts/trip.py, or null when it is not one we know.
export function commandFor(url, body) {
  const [, kind, tripId, group, id, ...rest] = url.split('?')[0].split('/').slice(1);
  if (kind !== 'trips' || rest.length || !SLUG.test(tripId ?? '')) return null;
  if (group === 'places' && SLUG.test(id ?? '') && ACTIONS.includes(body.action)) {
    return [body.action, '--exact', '--', tripId, id];
  }
  return null;
}

// Another website must not be able to change your files through this server. A page elsewhere
// cannot send JSON here without a preflight, and its Origin does not match the host.
export function isLocalRequest({ host = '', origin, 'content-type': type = '' }) {
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const sameOrigin = !origin || origin === `http://${host}`;
  return local && sameOrigin && type.startsWith('application/json');
}

async function readBody(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > MAX_BODY) throw new Error('The request is too large.');
  }
  return JSON.parse(text);
}

function runScript(args, data) {
  const script = join(ROOT, 'scripts/trip.py');
  return new Promise((done, fail) => {
    execFile('python3', [script, ...args], { env: { ...process.env, TRIP_DATA: data } }, (error, _out, stderr) => {
      if (error) fail(new Error(stderr.replace(/^error: /, '').trim() || error.message));
      else done();
    });
  });
}

export const saveHandler = data => async (req, res) => {
  const reply = (status, answer) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer));
  };
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!isLocalRequest(req.headers)) return reply(403, { error: 'This server takes changes from its own page only.' });
  try {
    const args = commandFor(`/api${req.url}`, await readBody(req));
    if (!args) return reply(400, { error: 'The request does not name a known change.' });
    await runScript(args, data);
    return reply(200, { ok: true });
  } catch (error) {
    return reply(409, { error: error.message });
  }
};
