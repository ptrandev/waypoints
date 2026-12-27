// Draws promo.html one frame at a time.
//
//   node render.js               every frame, into build/frames/
//   node render.js sheet 10 42   the frames at 10 and 42 seconds, on one picture: build/sheet.png

const { chromium } = require('playwright-core');
const { execFileSync } = require('node:child_process');
const { mkdirSync, readFile, rmSync } = require('node:fs');
const { createServer } = require('node:http');
const { extname, join } = require('node:path');

const FPS = 30;
const PAGES = 5; // pages that draw at the same time
const TYPES = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const files = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  readFile(join(__dirname, path), (error, body) => {
    if (error) res.writeHead(404).end();
    else res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  });
});

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const problems = [];
  page.on('console', message => problems.push(message.text()));
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(`http://127.0.0.1:${files.address().port}/promo.html`);
  page.seconds = await page.evaluate(() => init());
  if (problems.length) throw new Error(`promo.html: ${problems.join('\n')}`);
  return page;
}

async function draw(page, folder, index, seconds, quality) {
  await page.evaluate(t => seek(t), seconds);
  await page.screenshot({ path: `${folder}/${String(index).padStart(5, '0')}.jpg`, type: 'jpeg', quality });
}

function emptyFolder(path) {
  rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
  return path;
}

async function drawSheet(browser, times) {
  const folder = emptyFolder(join(__dirname, 'build/sheet'));
  const page = await openPage(browser);
  for (const [i, t] of times.entries()) await draw(page, folder, i, t, 85);
  const columns = Math.min(4, times.length);
  const grid = `scale=640:-1,tile=${columns}x${Math.ceil(times.length / columns)}`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', `${folder}/%05d.jpg`, '-vf', grid,
    '-frames:v', '1', join(__dirname, 'build/sheet.png')]);
}

async function drawEveryFrame(browser) {
  const folder = emptyFolder(join(__dirname, 'build/frames'));
  const pages = await Promise.all(Array.from({ length: PAGES }, () => openPage(browser)));
  const count = Math.round(pages[0].seconds * FPS);
  let next = 0;
  await Promise.all(pages.map(async page => {
    while (next < count) {
      const frame = next++;
      await draw(page, folder, frame, frame / FPS, 94);
    }
  }));
  console.log(`frames: ${count}`);
}

async function main([mode, ...times]) {
  if (mode === 'sheet' && !times.length) throw new Error('Name the times: npm run sheet -- 10 42');
  await new Promise(done => files.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    if (mode === 'sheet') await drawSheet(browser, times.map(Number));
    else await drawEveryFrame(browser);
  } finally {
    await browser.close();
    files.close();
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exit(1);
});
