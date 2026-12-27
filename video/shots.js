// Clicks through the real app and saves each screen, with the place of each control that promo.html
// points at. The app runs on a copy of the demo trip in build/, so no click changes the demo itself.

const { chromium } = require('playwright-core');
const { execFileSync, spawn } = require('node:child_process');
const { copyFileSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const ROOT = resolve(__dirname, '..');
const BUILD = join(__dirname, 'build');
const SHOTS = join(BUILD, 'shots');
const DATA = join(BUILD, 'trip-data');
const SCHEDULE = join(DATA, 'trips/lisbon-2027/schedule.json');
const PORT = 7070; // not 8000, where your own trips can be open
const APP = `http://localhost:${PORT}/?trip=lisbon-2027&`;

// ---------- the app, on a copy of the demo ----------

const useSchedule = state => copyFileSync(join(__dirname, 'states', `${state}.json`), SCHEDULE);

function copyDemo() {
  rmSync(DATA, { recursive: true, force: true });
  cpSync(join(ROOT, 'demo'), DATA, { recursive: true });
  useSchedule('before');
}

async function startApp() {
  const vite = join(ROOT, 'web/node_modules/vite/bin/vite.js');
  if (!existsSync(vite)) throw new Error('The app is not installed. Run: npm ci --prefix web');
  const app = spawn(process.execPath, [vite, '--port', String(PORT), '--strictPort'],
    { cwd: join(ROOT, 'web'), env: { ...process.env, TRIP_DATA: DATA, NO_COLOR: '1' } });
  let log = '';
  await new Promise((ready, fail) => {
    const read = text => { log += text; if (log.includes('ready in')) ready(); };
    app.stdout.on('data', read);
    app.stderr.on('data', read);
    app.on('exit', () => fail(new Error(`The app did not start.\n${log}`)));
  });
  return app;
}

// ---------- one open page ----------

// A map tile that is still on its way leaves a blurred square. A tile that fails stops the build.
async function mapToLoad(page) {
  const loaded = () => [...document.querySelectorAll('img.leaflet-tile')]
    .every(tile => tile.classList.contains('leaflet-tile-loaded'));
  await page.waitForFunction(loaded, null, { timeout: 30000 })
    .catch(() => { throw new Error('Some map tiles did not load. Check your connection, then try again.'); });
  await page.waitForTimeout(500); // the new tiles fade in
}

async function openView(browser, query, { width, height, density }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: density });
  page.setDefaultTimeout(8000);
  await page.goto(APP + query);
  await page.waitForTimeout(1500);
  const boxes = {};
  return {
    page,
    wait: ms => page.waitForTimeout(ms),
    async shot(name) {
      await mapToLoad(page);
      await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    },
    mark: async (name, control) => { boxes[name] = await control.first().boundingBox(); },
    async close(name) {
      writeFileSync(join(SHOTS, `${name}.json`), JSON.stringify(boxes));
      await page.close();
    },
  };
}

// Drags and zooms the map until the convent, in the middle of Friday's walk, sits at one point.
async function zoomToConvent({ page, wait }, to) {
  const convent = page.getByRole('button', { name: /\. Convento do Carmo/ }).first();
  const zoomLevel = () => page.locator('img.leaflet-tile')
    .evaluateAll(tiles => Math.max(...tiles.map(tile => +tile.src.split('/').at(-3))));
  const limit = distance => Math.max(-250, Math.min(250, distance));
  const pan = async () => {
    for (let i = 0; i < 6; i++) {
      const pin = await convent.boundingBox();
      const dx = to.x - pin.x - 14;
      const dy = to.y - pin.y - 14;
      if (Math.hypot(dx, dy) < 14) break;
      const from = { x: to.x - limit(dx) / 2 + 35, y: to.y - limit(dy) / 2 + 35 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + limit(dx), from.y + limit(dy), { steps: 10 });
      await wait(200);
      await page.mouse.up();
      await wait(300);
    }
  };
  await pan();
  for (let i = 0; i < 8 && await zoomLevel() < 16; i++) {
    const pin = await convent.boundingBox();
    await page.mouse.move(pin.x + 14, pin.y + 45);
    await page.mouse.wheel(0, -60);
    await wait(700);
    await pan();
  }
  await page.mouse.move(640, 8);
  await wait(1500);
}

// ---------- the scenes ----------

// Keep is a real click, so the app saves it. The chat scene starts from that state.
async function choose(browser) {
  const view = await openView(browser, 'view=choose', { width: 920, height: 560, density: 3 });
  const { page, shot, mark, wait } = view;
  await shot('choose-0');
  const keep = page.getByRole('button', { name: 'Keep Manteigaria' });
  await mark('keep', keep);
  await mark('cut', page.getByRole('button', { name: 'Cut Manteigaria' }));
  await mark('row', page.locator('li', { hasText: 'Manteigaria' }));
  await keep.click();
  await page.getByRole('button', { name: 'Keep Manteigaria', pressed: true }).waitFor();
  await wait(500);
  await shot('choose-1');
  await view.close('choose');
}

async function plan(browser) {
  const view = await openView(browser, 'view=plan&day=2027-05-14', { width: 1280, height: 720, density: 2 });
  const { page, shot, mark, wait } = view;
  await zoomToConvent(view, { x: 950, y: 300 });
  await shot('plan-fri');
  await mark('louie', page.locator('li').getByRole('button', { name: /Louie Louie/ }));
  const saturday = page.getByRole('button', { name: /^Sat 15/ });
  await mark('sat', saturday);
  await saturday.click();
  await page.mouse.move(640, 8);
  await wait(1800);
  await shot('plan-sat');
  const castle = page.locator('li').getByRole('button', { name: /Castelo de São Jorge/ });
  await mark('castle', castle);
  await castle.click();
  await wait(1800);
  await shot('plan-castle');
  await mark('booking', page.getByRole('dialog').getByText('Booking', { exact: true }));
  await view.close('plan');
  // The map picture in the pile of tabs, in scene 1.
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(SHOTS, 'plan-fri.png'),
    '-vf', 'crop=1200:700:1200:300,scale=800:-1', join(SHOTS, 'plan-map.jpg')]);
}

async function chat(browser) {
  const view = await openView(browser, 'view=plan&day=2027-05-14', { width: 1280, height: 900, density: 2 });
  const { page, shot, mark, wait } = view;
  await zoomToConvent(view, { x: 950, y: 330 });
  await shot('chat-0');
  useSchedule('after');
  const added = page.locator('li').getByRole('button', { name: /Manteigaria/ });
  await added.waitFor();
  await wait(1500);
  await shot('chat-1');
  await mark('added', added);
  await mark('addedpin', page.getByRole('button', { name: /\. Manteigaria/ }));
  await view.close('chat');
}

async function go(browser) {
  const view = await openView(browser, 'view=go&at=2027-05-15T10:40', { width: 390, height: 800, density: 3 });
  const { page, shot, mark, wait } = view;
  await shot('go-0');
  const fallbacks = page.getByRole('button', { name: /If it falls through/ });
  await mark('fallbtn', fallbacks);
  await mark('dir', page.getByRole('link', { name: /Directions: walk/ }));
  await fallbacks.click();
  await wait(600);
  await shot('go-1');
  await view.close('go');
}

async function main() {
  rmSync(SHOTS, { recursive: true, force: true });
  mkdirSync(SHOTS, { recursive: true });
  copyDemo();
  const app = await startApp();
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', args: ['--hide-scrollbars'] });
    // One at a time, because the scenes share one copy of the trip.
    for (const scene of [choose, plan, chat, go]) await scene(browser);
    console.log('app pictures: done');
  } finally {
    await browser?.close();
    app.kill();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
