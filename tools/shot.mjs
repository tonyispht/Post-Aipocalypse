// Take a screenshot of the built game from anywhere in the city, headless.
//   npm run shot                                   the start view
//   npm run shot -- --at 37,14 --heading 90        stand at x=37, z=14 facing east
//   npm run shot -- --at 0,0,60 --pitch -20        stand at the top (y=60) and look down 20 degrees
// Options:  --seed N  --at x,z[,y]  --heading deg (compass: 0 faces -z, 90 faces +x)  --pitch deg (up is positive)
//           --mood 0|1|2 (Gloaming, Pale morning, Deep night)  --quality 0-3  --size 1280x720
//           --clean (hide the HUD and menus)  --frames N (frames to render before the shot, default 8)  --out file.png
//           --around N  take N shots turning evenly around from --heading (the city takes ~90 s to grow, so this is cheaper than N runs)
// Uses the BUILT index.html, so run `npm run build` (or `npm run ship`) after editing src/ first.
// Shots go in shots/ (git-ignored) unless --out says otherwise.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback; };
const has = (name) => argv.includes(`--${name}`);
if (has('help')) { console.log(readHelp()); process.exit(0); }
function readHelp() { return 'See the comment at the top of tools/shot.mjs.'; }

const seed = Number(opt('seed', 2371));
const at = opt('at') ? opt('at').split(',').map(Number) : null;
const heading = opt('heading') !== undefined ? Number(opt('heading')) : null;
const pitchDeg = opt('pitch') !== undefined ? Number(opt('pitch')) : null;
const mood = opt('mood') !== undefined ? Number(opt('mood')) : null;
const quality = opt('quality') !== undefined ? Number(opt('quality')) : null;
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const frames = Number(opt('frames', 8));
const around = Math.max(1, Number(opt('around', 1)));
if ([seed, W, H, frames].some((n) => !Number.isFinite(n)) || (at && at.some((n) => !Number.isFinite(n)))) { console.error('Bad option value. See the top of tools/shot.mjs.'); process.exit(2); }

const index = join(ROOT, 'index.html');
if (!existsSync(index)) { console.error('index.html is missing. Run `npm run build` first.'); process.exit(2); }

// Playwright is not a dependency of this repo; find the copy installed on this machine.
function loadPlaywright() {
  const roots = [ROOT, '/opt/npm-tools/node_modules', '/usr/lib/node_modules', '/usr/local/lib/node_modules'];
  try { roots.push(execSync('npm root -g', { encoding: 'utf8' }).trim()); } catch { /* no npm */ }
  for (const r of roots) {
    for (const sub of ['', '@playwright/mcp/node_modules/']) {
      try { return createRequire(join(r, 'x.js'))(`${sub ? join(r, sub) + 'playwright' : 'playwright'}`); } catch { /* try next */ }
    }
  }
  console.error('Could not find the playwright package. Install it (npm i -g playwright) and retry.');
  process.exit(2);
}
const { chromium } = loadPlaywright();
const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync);

const name = `shot-${seed}${at ? `-${at.join('_')}` : ''}${heading !== null ? `-h${heading}` : ''}${mood !== null ? `-m${mood}` : ''}.png`;
const out = resolve(opt('out', join(ROOT, 'shots', name)));
mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch({
  headless: true,
  ...(chrome ? { executablePath: chrome } : {}),
  args: ['--no-sandbox', '--disable-background-networking', '--disable-sync', '--disable-component-update', '--no-default-browser-check', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => errors.push(String(e.message || e).split('\n')[0]));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().split('\n')[0]); });
  await page.goto(`${pathToFileURL(index).href}#city-${seed}`);
  // The city has to be fully grown (the Begin button stops saying "Growing...") before play() is useful.
  await page.waitForFunction(() => window.__game && !/Growing/.test(document.getElementById('begin')?.textContent || 'Growing'), null, { timeout: 240000, polling: 500 });
  await page.evaluate(({ at, mood, quality }) => {
    const g = window.__game;
    if (quality !== null) g.quality(quality);
    g.play();
    if (mood !== null) g.mood(mood);
    if (at) g.go(at[0], at[1], at[2] ?? 0);
  }, { at, mood, quality });
  if (has('clean')) await page.addStyleTag({ content: 'body > *:not(canvas) { visibility: hidden !important; }' });
  for (let k = 0; k < around; k++) {
    const h = heading !== null || around > 1 ? (heading ?? 0) + (360 / around) * k : null;
    await page.evaluate(({ h, pitchDeg }) => {
      const yaw = h !== null ? (-h * Math.PI) / 180 : null;
      const pitch = pitchDeg !== null ? (pitchDeg * Math.PI) / 180 : null;
      if (yaw !== null || pitch !== null) window.__game.look(yaw ?? 0, pitch ?? 0.12);
    }, { h, pitchDeg });
    // let a few frames render so streamed-in things (grass, forest, lights) settle
    await page.evaluate((n) => new Promise((done) => { let i = 0; const f = () => (++i >= n ? done() : requestAnimationFrame(f)); requestAnimationFrame(f); }), frames);
    const file = around > 1 ? out.replace(/\.png$/, `-${k + 1}of${around}.png`) : out;
    await page.screenshot({ path: file });
    const where = await page.evaluate(() => { const f = window.__game.player.feet; return [f.x, f.y, f.z].map((v) => +v.toFixed(1)); });
    console.log(`${file}\n  ${W}x${H}, seed ${seed}, at x=${where[0]} y=${where[1]} z=${where[2]}${h !== null ? `, heading ${h}` : ''}`);
  }
} finally {
  await browser.close();
}
if (errors.length) console.log(`  ${errors.length} console/page error(s), first: ${errors[0]}`);
