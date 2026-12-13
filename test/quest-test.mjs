// The story's ground rules, without a browser: the walker gets from the city to the summit, every watchtower can be
// climbed and climbed down, and the canyon walls can be scaled.
import { setForestSeed } from '../src/forestmap.js';
import { NZ, SUMMIT, PADS, setTerrainSeed, heightAt, floorAt, terrainStep, trailX, canyonCut, riverAt } from '../src/terrain.js';
import { towerSites, towerStep, TOWER_H, LADDER } from '../src/watch.js';

const fails = [];
const out = {};
for (const seed of [2371, 7, 991, 123456]) {
  setForestSeed(seed); setTerrainSeed(seed); PADS.length = 0;
  const towers = towerSites(seed); PADS.push(...towers);
  const dt = 1 / 60;
  // walk the track north to the switch
  const f = { x: trailX(NZ + 5), y: 0, z: NZ + 5 }, s = { vy: 0, climbing: false };
  let t = 0;
  while (t < 900 && Math.hypot(f.x - SUMMIT.x, f.z - (SUMMIT.z + 9)) > 2) {
    const tz = Math.max(SUMMIT.z + 9, f.z - 6), tx = trailX(tz);
    const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1;
    terrainStep(s, f, dx / d * 6.5, dz / d * 6.5, dt);
    t += dt;
  }
  if (Math.abs(f.y - SUMMIT.y) > 1 || t >= 900) fails.push(`${seed}: walker stopped at ${f.x.toFixed(0)},${f.y.toFixed(0)},${f.z.toFixed(0)}`);
  out[seed] = `summit in ${t.toFixed(0)} s running`;
  // towers: up the ladder, round the deck, down again
  for (const tw of towers) {
    const p = { x: tw.x, y: floorAt(tw.x, tw.z + LADDER + 0.5), z: tw.z + LADDER + 0.5 }, st = { at: null, deck: null, latch: false };
    let mode = null;
    for (let i = 0; i < 1200 && mode !== 'deck'; i++) mode = towerStep(st, p, towers, 1, 0, -3, dt);
    if (mode !== 'deck' || Math.abs(p.y - tw.y - TOWER_H) > 0.01) { fails.push(`${seed}: tower ${tw.i} not climbed (${mode}, ${p.y.toFixed(1)} of ${tw.y.toFixed(1)})`); continue; }
    towerStep(st, p, towers, 0, 0, 0, dt);
    for (let i = 0; i < 300 && st.deck; i++) towerStep(st, p, towers, 1, 0, 3, dt);
    for (let i = 0; i < 1200 && st.at; i++) towerStep(st, p, towers, i > 10 ? 1 : 0, 0, 0, dt); // forward is still up: hold
    if (!st.at) continue;
    for (let i = 0; i < 1200 && st.at; i++) towerStep(st, p, towers, -1, 0, 0, dt);
    if (st.at || Math.abs(p.y - tw.y) > 0.1) fails.push(`${seed}: tower ${tw.i} stuck coming down`);
  }
  // a canyon wall: push sideways off the floor until you stand on the rim
  let climbed = false;
  for (let d = 760; d < 1000 && !climbed; d += 20) {
    const z = SUMMIT.z + 1609.34 - d, x0 = trailX(z);
    if (heightAt(x0 + 35, z) < 20 || canyonCut(x0, z) < 0.9) continue;
    const p = { x: x0, y: floorAt(x0, z), z }, st = { vy: 0, climbing: false };
    for (let i = 0; i < 1500; i++) terrainStep(st, p, 3, 0, dt);
    climbed = p.y > 22;
  }
  if (!climbed) fails.push(`${seed}: no canyon wall could be climbed`);
  if (floorAt(trailX(NZ - 400), NZ) < -2) fails.push(`${seed}: odd floor`);
  if (heightAt(trailX(-(116.5 + riverAt(37))), -(116.5 + riverAt(37))) > 0.2) fails.push(`${seed}: no river at the ford`);
}
console.log(JSON.stringify({ out, fails }, null, 1));
process.exit(fails.length ? 1 : 0);
