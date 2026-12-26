// config.js — where the private data lives. scripts/tripdata.py follows the same rule: the
// environment, then the .env file at the top of the repo, then data/, then the demo.

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '../..');

export function readEnv(text) {
  const pairs = text.split(/\r?\n/).map(line => /^([A-Z_]+)=(.*)$/.exec(line)).filter(Boolean);
  return Object.fromEntries(pairs.map(([, key, value]) => [key, value.trim().replace(/^["']|["']$/g, '')]));
}

export function dataFolder(env = process.env, root = ROOT) {
  const file = resolve(root, '.env');
  const named = env.TRIP_DATA || (existsSync(file) ? readEnv(readFileSync(file, 'utf8')).TRIP_DATA : '');
  if (named) return resolve(root, named.replace(/^~(?=\/|$)/, homedir()));
  return existsSync(resolve(root, 'data')) ? resolve(root, 'data') : resolve(root, 'demo');
}
