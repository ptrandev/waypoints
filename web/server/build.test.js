// @vitest-environment node
// What a phone downloads before the first screen. A new import can bring a large library back into
// the first script, and no other test sees that.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const FIRST_SCREEN_KB = 130;

let chunks;
let outDir;
beforeAll(async () => {
  const root = join(import.meta.dirname, '..');
  outDir = await mkdtemp(join(tmpdir(), 'build-'));
  // The test run sets this to `test`, and React then ships its large development copy.
  vi.stubEnv('NODE_ENV', 'production');
  const { output } = await build({ root, configFile: join(root, 'vite.config.js'), logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  vi.unstubAllEnvs();
  chunks = output.filter(file => file.type === 'chunk');
}, 60_000);
afterAll(() => rm(outDir, { recursive: true }));

const holds = (chunk, library) => chunk.moduleIds.some(id => id.includes(`/node_modules/${library}/`));

describe('the first script', () => {
  it.each(['leaflet', 'marked'])('leaves %s for later', library => {
    expect(chunks.filter(chunk => holds(chunk, library)).map(chunk => chunk.isDynamicEntry)).toEqual([true]);
  });

  it(`is ${FIRST_SCREEN_KB} kB or less, compressed`, () => {
    const byName = new Map(chunks.map(chunk => [chunk.fileName, chunk]));
    const first = new Set(chunks.filter(chunk => chunk.isEntry));
    for (const chunk of first) for (const name of chunk.imports) first.add(byName.get(name));
    const size = [...first].reduce((sum, chunk) => sum + brotliCompressSync(chunk.code).length, 0);
    expect(size / 1000).toBeLessThanOrEqual(FIRST_SCREEN_KB);
  });
});
