// Where the server looks for the trips. scripts/test_trip.py checks the same order for the scripts.
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { dataFolder, readEnv } from './config.js';

let root;
beforeEach(async () => { root = await realpath(await mkdtemp(join(tmpdir(), 'planner-'))); });
afterEach(() => rm(root, { recursive: true }));

it('takes the environment, then .env, then data/, then the demo', async () => {
  expect(dataFolder({}, root)).toBe(join(root, 'demo'));
  await mkdir(join(root, 'data'));
  expect(dataFolder({}, root)).toBe(join(root, 'data'));
  await writeFile(join(root, '.env'), 'TRIP_DATA=from-file\n');
  expect(dataFolder({}, root)).toBe(join(root, 'from-file'));
  expect(dataFolder({ TRIP_DATA: '~/from-env' }, root)).toBe(join(homedir(), 'from-env'));
});

it('takes an empty line in .env as unset', async () => {
  await writeFile(join(root, '.env'), 'TRIP_DATA=\n');
  expect(dataFolder({}, root)).toBe(join(root, 'demo'));
});

it('reads quotes, comments, and Windows line ends', () => {
  expect(readEnv('# TRIP_LIVE=no\r\nTRIP_DATA="my trips"\r\nTRIP_PORT=80\r\n')).toEqual({ TRIP_DATA: 'my trips', TRIP_PORT: '80' });
});
