// The alligators: the model builds and animates, they live in the swamps, timid ones flee, bold ones charge and bite (run: npm run test:gator).
import * as THREE from 'three';
import { makeGatorKit } from '../src/models/gator-model.js';
import { Gator, cellGator, CELL, BABY, MAX_PET, LARGEST, FEEDS_TO_FULL, petSize } from '../src/gator-ai.js';
import { setForestSeed, swampAt, beyond } from '../src/forestmap.js';

const stats = { fail: [] };
const ok = (cond, msg) => { if (!cond) stats.fail.push(msg); };

// ---- the model: size, skinning, animation
const kit = makeGatorKit(null);
kit.ensure(0.15);
const scene = new THREE.Group();
const inst = kit.spawn(scene);
const skinMesh = inst.holder.children.find((c) => c.isSkinnedMesh);
const box = (mesh) => {
  inst.holder.updateMatrixWorld(true); inst.skeleton.update();
  const b = new THREE.Box3(), v = new THREE.Vector3(), n = mesh.geometry.attributes.position.count;
  for (let i = 0; i < n; i += 7) { mesh.getVertexPosition(i, v); b.expandByPoint(v); }
  return b;
};
inst.place(0, 0, 0, 0, 1); inst.play('idle', 0); inst.update(0.01);
let b = box(skinMesh), size = b.getSize(new THREE.Vector3());
ok(size.x > 3 && size.x < 4.4, `length ${size.x.toFixed(2)} m should be about 3.5`);
ok(size.y < 1.3 && b.min.y > -0.1, `height ${size.y.toFixed(2)}, feet at ${b.min.y.toFixed(2)}`);
const c0 = b.getCenter(new THREE.Vector3());
inst.place(10, 0, -4, Math.PI / 2, 1); inst.update(0.01); b = box(skinMesh);
const c1 = b.getCenter(new THREE.Vector3());
ok(Math.abs(c1.x - 10) < 0.4 && Math.abs(c1.z + 4) < 0.4, `placed at (${c1.x.toFixed(1)}, ${c1.z.toFixed(1)}), wanted (10, -4)`);
const pos = (name, t) => { inst.play(name, 0, 1, true); inst.mixer.setTime(0); inst.mixer.update(0); inst.mixer.setTime(t); const bb = box(skinMesh); return bb; };
let finite = true;
for (const [name, t] of [['idle', 0.5], ['walk', 0.2], ['attack', 0.45], ['hit', 0.4]]) { const bb = pos(name, t); finite = finite && Number.isFinite(bb.min.x + bb.max.y + bb.max.z); }
ok(finite, 'a clip produced NaN');
const jawShut = pos('attack', 0.0).getSize(new THREE.Vector3()), jawOpen = pos('attack', 0.3).getSize(new THREE.Vector3());
ok(Math.abs(jawShut.x - jawOpen.x) > 0.02 || Math.abs(jawShut.y - jawOpen.y) > 0.02, 'the attack clip does not move the body');
stats.tris = kit.tris;

// ---- where they live
const seed = 2371;
setForestSeed(seed);
let found = 0, bold = 0, inCity = 0, dry = 0;
for (let i = -14; i <= 14; i++) for (let j = -14; j <= 28; j++) {
  const g = cellGator(seed, i, j);
  if (!g) continue;
  found++; if (g.kind === 'bold') bold++; if (beyond(g.x, g.z) < 60) inCity++; if (swampAt(g.x, g.z) < 0.25) dry++;
}
const km2 = (29 * 43 * CELL * CELL) / 1e6;
stats.perKm2 = +(found / km2).toFixed(1); stats.boldShare = +(bold / Math.max(1, found)).toFixed(2);
ok(found > 8, `only ${found} gators in ${km2.toFixed(1)} km2`);
ok(inCity === 0 && dry === 0, `${inCity} in the city, ${dry} on dry ground`);
ok(stats.boldShare > 0.15 && stats.boldShare < 0.45, `bold share ${stats.boldShare}`);
ok(cellGator(seed, 3, 9)?.x === cellGator(seed, 3, 9)?.x, 'not deterministic');

// ---- behaviour
const world = (p) => ({ px: p.x, pz: p.z, py: 0, pspeed: p.speed, pok: true, swamp: swampAt, beyond, push: (x, z) => [x, z] });
const specs = [];
for (let i = -14; i <= 14; i++) for (let j = -14; j <= 28; j++) { const g = cellGator(seed, i, j); if (g) specs.push(g); }
const spec = (kind) => ({ ...specs.find((s) => s.kind === kind) });
function run(kind, plan, secs = 14) {
  const g = new Gator(spec(kind)), p = { x: g.x + 6 * Math.cos(0.7), z: g.z - 6 * Math.sin(0.7), speed: 0 }, seen = new Set(), ev = [];
  let minCity = 1e9;
  for (let t = 0; t < secs; t += 1 / 30) {
    plan(p, g, t);
    const out = []; g.step(1 / 30, world(p), out); out.forEach((e) => ev.push(e)); seen.add(g.state);
    minCity = Math.min(minCity, beyond(g.x, g.z));
  }
  return { g, ev, seen, minCity, p };
}
// timid: flinches, runs, sinks; never bites
const timid = run('timid', (p) => { p.speed = 0; });
ok(timid.ev.includes('splash') && !timid.ev.includes('bite') && !timid.seen.has('strike') && !timid.seen.has('rush'), `timid gator: ${[...timid.seen]} ${timid.ev}`);
ok(timid.g.state === 'gone' || timid.seen.has('flee'), 'timid gator did not run');
// bold: warns, charges, bites a player who stands still
const bold1 = run('bold', (p) => { p.speed = 0; });
ok(bold1.ev.includes('hiss') && bold1.ev.includes('bite') && bold1.seen.has('rush') && bold1.seen.has('strike'), `bold gator vs. a still player: ${[...bold1.seen]} ${bold1.ev}`);
const iHiss = bold1.ev.indexOf('hiss'), iBite = bold1.ev.indexOf('bite');
ok(iHiss >= 0 && iBite > iHiss, 'the hiss must come before the bite');
// bold vs a player who sprints away over dry ground as soon as it hisses: not caught
const dryDash = (() => {
  const g = new Gator(spec('bold')); g.x = 0; g.z = 400; // dry ground far from any swamp lookups
  const p = { x: 6, z: 400, speed: 0 }, ev = []; let hissed = false;
  for (let t = 0; t < 16; t += 1 / 30) {
    if (hissed) { p.x += 6.5 / 30; p.speed = 6.5; }
    const out = []; g.step(1 / 30, { px: p.x, pz: p.z, py: 0, pspeed: p.speed, pok: true, swamp: () => 0, beyond: () => 200, push: (x, z) => [x, z] }, out);
    out.forEach((e) => { ev.push(e); if (e === 'hiss') hissed = true; });
  }
  return ev;
})();
ok(dryDash.includes('hiss') && !dryDash.includes('bite'), `sprinting away on dry ground should work: ${dryDash}`);
// it never walks into the city
ok(bold1.minCity >= 13.5 && timid.minCity >= 13.5, 'a gator entered the city');
// a player up a tree (y above 1.8) is not noticed
const treed = (() => { const g = new Gator(spec('bold')); const ev = []; for (let t = 0; t < 8; t += 1 / 30) g.step(1 / 30, { ...world({ x: g.x + 6, z: g.z, speed: 4 }), py: 6 }, ev); return ev; })();
ok(!treed.includes('hiss'), 'noticed a player high in a tree');
// a player who is sleeping (not ok) is ignored
const asleep = (() => { const g = new Gator(spec('bold')); const ev = []; for (let t = 0; t < 8; t += 1 / 30) g.step(1 / 30, { ...world({ x: g.x + 3, z: g.z, speed: 0 }), pok: false }, ev); return ev; })();
ok(asleep.length === 0, `attacked a sleeping player: ${asleep}`);

// ---- babies: curious and friendly, never afraid, never bite
const babies = specs.filter((s) => s.kind === 'baby');
ok(babies.length > 3 && babies.every((s) => s.size < BABY), `${babies.length} babies, sizes ${babies.map((s) => s.size.toFixed(2))}`);
ok(!specs.some((s) => s.size < BABY && s.kind !== 'baby') && !specs.some((s) => s.size >= BABY && s.kind === 'baby'), 'a gator is a baby exactly when it is small');
const baby = run('baby', (p) => { p.speed = 0; }, 20);
const dBaby = Math.hypot(baby.g.x - baby.p.x, baby.g.z - baby.p.z);
ok(baby.seen.has('curious') && baby.ev.includes('chirp') && !baby.ev.includes('bite') && !baby.ev.includes('hiss') && !baby.seen.has('flee') && !baby.seen.has('rush'), `baby: ${[...baby.seen]} ${baby.ev}`);
ok(dBaby < baby.g.reach + 3, `baby stopped ${dBaby.toFixed(1)} m away, nose at ${baby.g.reach.toFixed(1)}`);
const babyRun = run('baby', (p) => { p.speed = 7; }, 10); // a player thundering about does not scare it
ok(!babyRun.seen.has('flee') && !babyRun.seen.has('startle'), 'a baby fled from a running player');

// ---- pets: fed babies grow to twice the largest wild gator, follow, wander when he stands still
ok(Math.abs(MAX_PET - LARGEST) < 1e-9, 'a pet tops out at the size of the largest wild gator');
ok(petSize(0.5, 0) === 0.5 && petSize(0.5, FEEDS_TO_FULL) === MAX_PET && petSize(0.5, 999) === MAX_PET, 'pet growth runs from its own size to the cap and stops');
let prev = 0; for (let n = 0; n <= FEEDS_TO_FULL; n++) { const v = petSize(0.6, n); ok(v >= prev, 'pet growth went backwards'); prev = v; }
function pet(n, base = 0.55) { const g = new Gator({ ...spec('baby'), size: petSize(base, n) }); g.pet = true; g.base = base; g.n = n; g.state = 'follow'; return g; }
const ride = (g, plan, secs) => { // returns where it ended up and the states it went through
  const p = { x: g.x + 4, z: g.z, speed: 0 }, seen = new Set(); let minCity = 1e9, near = 0;
  for (let t = 0; t < secs; t += 1 / 30) {
    plan(p, t);
    g.step(1 / 30, { ...world(p), follow: true, idle: p.idle ?? 0 }, []); seen.add(g.state);
    minCity = Math.min(minCity, beyond(g.x, g.z));
    if (Math.hypot(g.x - p.x, g.z - p.z) < g.reach + 7 + g.size) near++;
  }
  return { p, seen, minCity, d: Math.hypot(g.x - p.x, g.z - p.z), near };
};
for (const n of [1, 12, FEEDS_TO_FULL]) { // from a hatchling to a giant, it keeps up with him walking away across open ground
  const g = pet(n); g.x = 0; g.z = 400;
  const r = ride(g, (p, t) => { p.speed = 3; p.x += 3 / 30; p.idle = 0; }, 30);
  ok(r.d < g.reach + 5 + 0.35 * g.size + 2 && !r.seen.has('wander'), `pet n=${n} fell behind: ${r.d.toFixed(1)} m, ${[...r.seen]}`);
}
{ // it grows toward the size its feedings earned, after a feeding
  const g = pet(0); g.size = 0.55; g.setSize(0.55); g.n = 12;
  ride(g, (p) => { p.speed = 0; }, 8);
  ok(Math.abs(g.size - petSize(g.base, 12)) < 0.05,`pet did not grow: ${g.size.toFixed(2)}`);
  g.n = FEEDS_TO_FULL; ride(g, (p) => { p.speed = 0; }, 20);
  ok(Math.abs(g.size - MAX_PET) < 0.05, `fully fed pet is ${g.size.toFixed(2)}, wanted ${MAX_PET}`);
}
{ // when he stops it explores near him (and when he moves again it comes back to heel), never into the city and never far off
  const g = pet(3); g.x = 0; g.z = 400;
  const r = ride(g, (p, t) => { p.speed = 0; p.idle = t; }, 40);
  ok(r.seen.has('wander') && r.seen.has('pause'), `pet never explored: ${[...r.seen]}`);
  ok(r.d < 8 + 3.5 * g.size + 3, `pet strayed ${r.d.toFixed(1)} m`);
  const back = ride(g, (p, t) => { p.speed = 3; p.x += 3 / 30; p.idle = 0; }, 20);
  ok(back.seen.has('follow'), 'pet did not return to follow');
}
{ // a pet that is far from him in the city has to wait at the edge
  const g = pet(2); g.x = 0; g.z = 400;
  const out = []; g.step(1 / 30, { ...world({ x: 0, z: 0, speed: 0 }), follow: false }, out);
  ok(g.state === 'wait', `pet state ${g.state} with no way to follow`);
  const edge = pet(2); edge.x = 0; edge.z = 400; const r = ride(edge, (p) => { p.x = 0; p.z = -1000; p.speed = 5; p.idle = 0; }, 20);
  ok(r.minCity >= 5.5, `a pet followed him into the city (${r.minCity.toFixed(1)} m past the edge)`);
}

console.log(JSON.stringify(stats));
process.exit(stats.fail.length ? 1 : 0);
