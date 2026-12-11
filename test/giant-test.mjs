// A robot walks up to a giant tree, climbs the vines to the crown, walks about on it, swings down off the rim and climbs to the ground.
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { Cards } from '../src/leaf.js';
import { growGiant } from '../src/giants.js';
import { Climber, standOnCrown } from '../src/climb.js';
import { Player } from '../vendor/building-generator/city/player.js';

const dt = 1 / 60, fails = [];
for (let seed = 1; seed <= 6; seed++) {
  const cards = new Cards(), solid = [], cols = [];
  const g = growGiant({ x: 100, z: 200, rng: makeRng(seed, 'g'), cards, solid, own: (c) => cols.push(c) });
  const col = cols[0], p = new Player(g.x + 12, g.z + 3), cl = new Climber(null), giants = [g];
  p.feet.y = 0;
  const bump = (f) => { const dx = f.x - col.x, dz = f.z - col.z, d = Math.hypot(dx, dz), m = col.r + 0.28; if (f.y <= col.h && d < m) { f.x += dx / d * (m - d); f.z += dz / d * (m - d); } };
  let t = 0, tag = `seed ${seed} top ${g.top.toFixed(1)}`;
  // walk at the trunk
  for (; t < 20 && !cl.on; t += dt) {
    const dx = g.x - p.feet.x, dz = g.z - p.feet.z, d = Math.hypot(dx, dz);
    p.step(dt, dx / d * 3, dz / d * 3, []); standOnCrown(p.feet, p, giants); bump(p.feet);
    cl.tryGrabTree(p.feet, dx / d, dz / d, p, giants);
  }
  if (!cl.on) { fails.push(`${tag}: never grabbed`); continue; }
  // climb to the top
  for (t = 0; t < 60 && cl.on; t += dt) cl.step(dt, p.feet, p, 1, t % 8 < 4 ? 0.5 : -0.5, 1, 0, []);
  for (let i = 0; i < 90; i++) { p.step(dt, 0, 0, []); standOnCrown(p.feet, p, giants); }
  const onTop = p.onFloor && Math.abs(p.feet.y - g.top) < 0.05 && Math.hypot(p.feet.x - g.x, p.feet.z - g.z) <= g.discR;
  if (!onTop) { fails.push(`${tag}: not on the crown (y ${p.feet.y.toFixed(1)}, on ${cl.on})`); continue; }
  // walk round the crown for a while without falling
  for (let k = 0; k < 360; k++) {
    const a = k * 0.05;
    p.step(dt, Math.cos(a) * 3, Math.sin(a) * 3, []); standOnCrown(p.feet, p, giants);
    if (Math.hypot(p.feet.x - g.x, p.feet.z - g.z) > g.discR) { p.feet.x = g.x; p.feet.z = g.z; } // test walker may not be careful; real player descends here
  }
  if (Math.abs(p.feet.y - g.top) > 0.05) { fails.push(`${tag}: fell off the crown`); continue; }
  // walk out to the rim pushing outward: should swing onto the vines
  let down = false;
  for (t = 0; t < 10 && !down; t += dt) {
    const dx = p.feet.x - g.x, dz = p.feet.z - g.z, d = Math.hypot(dx, dz) || 1, ux = dx / d || 1, uz = dx / d ? dz / d : 0;
    cl.step(dt, p.feet, p, 0, 0, 1, 0, []); // ticks the cooldown, as the game does every frame
    p.step(dt, ux * 2, uz * 2, []); standOnCrown(p.feet, p, giants);
    if (cl.tryDescendTree(p.feet, ux, uz, p, giants)) down = true;
  }
  if (!down) { fails.push(`${tag}: could not descend from the rim`); continue; }
  for (t = 0; t < 60 && cl.on; t += dt) cl.step(dt, p.feet, p, -1, 0, 1, 0, []);
  if (cl.on || p.feet.y > 0.1) fails.push(`${tag}: stuck climbing down (y ${p.feet.y.toFixed(1)})`);
  else console.log(`${tag}: up, across the crown, and back down OK`);
}
console.log(fails.length ? `FAIL\n${fails.join('\n')}` : 'all trees OK');
process.exit(fails.length ? 1 : 0);
