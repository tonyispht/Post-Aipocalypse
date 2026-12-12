// Alligators in the swamps outside the city: streamed in around the player (each swamp's gator is a pure function of the seed, see gator-ai.js),
// animated, and hidden when off screen or lost in the fog. The model and its brain live in models/gator-model.js and gator-ai.js.
import * as THREE from 'three';
import { Gator, CELL, cellGator, petSize, FEEDS_TO_FULL } from './gator-ai.js';
import { swampAt, beyond } from './forestmap.js';
import { makeSpray } from './spray.js';

const NEAR = 105, FAR = 150, MAX = 6; // spawn inside 105 m, let go beyond 150 m, never more than six at once
const EVENT_RANGE = 60;

export function makeGators({ root, seed, kit, cells, density = () => 0.4, hooks }) {
  const live = new Map();   // key -> { g: Gator, inst }
  const pets = [];          // { g: Gator (g.pet), inst | null }: fed babies; they live as long as the game does, an instance only while near
  const adopted = new Set();// cell keys of the wild babies that became pets (so the swamp does not spawn them again)
  let still = 0;            // seconds the player has stood still
  const spent = new Map();  // key -> clock after which it may return (one that dived or bit)
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  const events = [];
  const spray = makeSpray(root);
  /** a big splash: spray plus a run of rings spreading one after another, wider and more of them for a bigger gator */
  function splash(g, n) {
    const s = g.size;
    spray.burst(g.x, 0.1, g.z, Math.round(n * Math.pow(s, 1.4)), s);
    const rings = Math.min(8, 3 + Math.round(s * 1.5));
    for (let k = 0; k < rings; k++) hooks.ripple?.(g.x + (Math.random() - 0.5) * s, g.z + (Math.random() - 0.5) * s, s * (1 + k * 0.18), k * 0.11);
  }
  let scan = 0, clock = 0, warmed = false;

  /** push a gator out of trees and rocks (circles filed by 8 m cell, as the player's are) */
  const push = (x, z) => {
    const i = Math.floor(x / 8), j = Math.floor(z / 8);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const c of cells.get(`${a}:${b}`) || []) {
      if ((c.h ?? 4) < 0.5) continue;
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = c.r + 0.9;
      if (d < min && d > 1e-4) { x += (dx / d) * (min - d); z += (dz / d) * (min - d); }
    }
    return [x, z];
  };
  const world = { px: 0, pz: 0, py: 0, pspeed: 0, pok: false, swamp: swampAt, beyond, push };

  function drop(key) { const c = live.get(key); if (!c) return; c.inst.dispose(); live.delete(key); }

  function stream(px, pz) {
    const ci = Math.floor(px / CELL), cj = Math.floor(pz / CELL), r = Math.ceil(FAR / CELL);
    for (const [key, c] of live) if (Math.hypot(c.g.x - px, c.g.z - pz) > FAR || c.g.state === 'gone') { if (c.g.state === 'gone') spent.set(key, clock + 120); drop(key); }
    const want = [];
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const key = `${i}:${j}`;
      if (live.has(key) || adopted.has(key) || (spent.get(key) ?? 0) > clock) continue;
      const s = cellGator(seed, i, j);
      if (!s) continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d < NEAR) want.push([d, s]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, s] of want) {
      if (live.size >= MAX) break;
      const inst = kit.spawn(root), g = new Gator(s);
      inst.place(g.x, g.y, g.z, g.h, g.size); inst.holder.visible = false;
      live.set(s.key, { g, inst });
    }
  }

  /** is the gator inside the camera's view (roughly) */
  const seen = (g) => { ball.center.set(g.x, 0.5, g.z); ball.radius = 3.4 * g.size; return frustum.intersectsSphere(ball); };

  /** carry a pet to a spot behind the player, out of view */
  const dir = new THREE.Vector3();
  function warp(g, p, camera) {
    camera.getWorldDirection(dir);
    const back = Math.atan2(-dir.z, dir.x) + Math.PI, R = 24 + g.reach + g.size * 2;
    for (let k = 0; k < 8; k++) {
      const a = back + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, x = p.x + Math.cos(a) * R, z = p.z - Math.sin(a) * R;
      if (beyond(x, z) < 8) continue;
      g.x = x; g.z = z; g.h = a + Math.PI; g.go('follow');
      return;
    }
  }

  /** one gator (wild or pet) for one frame: its brain, the sounds and splashes, whether to draw it, its pose */
  function tick(g, inst, dt, p, camera, fogFar) {
    events.length = 0;
    const kick = g.kick;
    g.step(dt, world, events);
    for (const e of events) {
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      if (e === 'ripple') { // two bow waves off the flanks, bigger for a bigger gator, and a few drops kicked up
        const sx = Math.sin(g.h) * 0.5 * g.size, sz = Math.cos(g.h) * 0.5 * g.size;
        hooks.ripple?.(g.x + sx, g.z + sz, g.size); hooks.ripple?.(g.x - sx, g.z - sz, g.size * 0.9, 0.05);
        if (d < 90) spray.burst(g.x, 0.05, g.z, 2 + Math.round(Math.min(g.size, 3) * 2), Math.min(g.size, 3) * 0.6);
      } else if (e === 'splash') { if (d < 110) splash(g, 22); if (d < EVENT_RANGE) hooks.sound?.(e, d); }
      else if (e === 'bite') { hooks.sound?.('snap', d); splash(g, 14); hooks.bite?.(g); }
      else if (e === 'chirp') { if (d < 40) hooks.sound?.(e, d); }
      else if (e !== 'gone' && d < EVENT_RANGE) hooks.sound?.(e, d);
    }
    const d = Math.hypot(g.x - p.x, g.z - p.z);
    if (d < 80 && g.state !== 'gone' && swampAt(g.x, g.z) > 0.2 && (g.idle = (g.idle ?? Math.random()) - dt) <= 0) { // even lying still it stirs the water
      g.idle = 0.9 + Math.random() * 0.9; hooks.ripple?.(g.x, g.z, g.size * 0.8); if (Math.random() < 0.4) spray.burst(g.x, 0.05, g.z, 3, Math.min(g.size, 3) * 0.5);
    }
    ball.center.set(g.x, 0.5, g.z); ball.radius = 3.4 * g.size;
    const show = g.state !== 'gone' && d < fogFar + 12 + g.size * 3 && (d < 5 || frustum.intersectsSphere(ball));
    inst.holder.visible = show;
    if (!show) return;
    inst.play(g.anim, g.anim === 'attack' || g.anim === 'hit' ? 0.12 : 0.3, g.rate, g.kick !== kick && (g.anim === 'attack' || g.anim === 'hit'));
    inst.update(dt);
    inst.place(g.x, g.y, g.z, g.h, g.size);
  }

  return {
    get count() { return live.size; },
    get list() { return [...live.values()].map((c) => c.g); },
    /** call every frame. p: { x, y, z, speed, ok } (ok: the player can be attacked right now). camera is for hiding what is off screen. */
    update(dt, p, time, camera, fogFar = 120) {
      clock = time;
      const out = beyond(p.x, p.z);
      if (!warmed && (out > -50 || pets.length)) { warmed = true; kit.ensure(density()); } // build the model as the city edge nears (or at once if there are pets to show)
      if (!kit.ready) return;
      spray.update(dt);
      if ((scan -= dt) <= 0) { scan = 0.5; if (out > 40) stream(p.x, p.z); }
      if (!live.size && !pets.length) return;
      still = p.speed < 0.6 ? still + dt : 0;
      world.px = p.x; world.pz = p.z; world.py = p.y; world.pspeed = p.speed; world.pok = p.ok;
      world.follow = p.free !== false && out > 2 && p.y < 2.5; // he is out in the open, on the ground, awake: pets keep him company
      world.idle = still;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { g, inst } of live.values()) tick(g, inst, dt, p, camera, fogFar);
      for (const c of pets) {
        const g = c.g, d = Math.hypot(g.x - p.x, g.z - p.z);
        if (world.follow && g.state !== 'eat' && (d > 150 || (d > 95 && !seen(g)))) warp(g, p, camera); // left far behind: it turns up near him again, out of sight
        const near = Math.hypot(g.x - p.x, g.z - p.z) < NEAR;
        if (!c.inst) { if (!near) continue; c.inst = kit.spawn(root); c.inst.place(g.x, g.y, g.z, g.h, g.size); c.inst.holder.visible = false; }
        else if (Math.hypot(g.x - p.x, g.z - p.z) > FAR) { c.inst.dispose(); c.inst = null; continue; }
        tick(g, c.inst, dt, p, camera, fogFar);
      }
    },
    /** the gator the player can feed right now: a wild baby, or any pet, close enough (measured to the nose); null if none */
    feedable(px, pz) {
      let best = null, bd = 1e9;
      const consider = (g) => { const gap = Math.hypot(g.x - px, g.z - pz) - g.reach; if (gap < 2.4 + 0.4 * g.size && gap < bd) { bd = gap; best = g; } };
      for (const { g } of live.values()) if (g.kind === 'baby' && g.state !== 'gone') consider(g);
      for (const { g } of pets) consider(g);
      return best;
    },
    /** feed it: a wild baby turns into a pet and follows from now on; a pet grows. Returns { first, n, size, full }. */
    feed(g) {
      const first = !g.pet;
      if (first) {
        const c = live.get(g.key);
        live.delete(g.key); adopted.add(g.key);
        g.pet = true; g.base = g.size; g.n = 0;
        pets.push({ g, inst: c ? c.inst : null });
      }
      g.n++;
      g.go('eat'); g.kick++; g.anim = 'attack';
      return { first, n: g.n, size: petSize(g.base, g.n), full: g.n >= FEEDS_TO_FULL };
    },
    get petCount() { return pets.length; },
    /** forget every pet (a new start) */
    clearPets() { for (const c of pets) c.inst?.dispose(); pets.length = 0; adopted.clear(); },
    /** what to save: the pets (their feedings, where they stand) and which swamp babies were taken in */
    petData() { return { adopted: [...adopted], pets: pets.map(({ g }) => ({ base: +g.base.toFixed(3), n: g.n, x: +g.x.toFixed(1), z: +g.z.toFixed(1), h: +g.h.toFixed(2) })) }; },
    /** bring saved pets back (they show up as the player comes near them, or are carried to him when he is out in the open) */
    loadPets(data) {
      if (!data) return;
      for (const k of data.adopted || []) adopted.add(k);
      for (const s of data.pets || []) {
        if (![s.base, s.n, s.x, s.z].every(Number.isFinite)) continue;
        const g = new Gator({ key: null, x: s.x, z: s.z, h: Number.isFinite(s.h) ? s.h : 0, kind: 'pet', size: petSize(s.base, s.n) });
        g.pet = true; g.base = s.base; g.n = s.n; g.state = 'follow';
        pets.push({ g, inst: null });
      }
    },
    /** put every one back to sleep where it lies (after you wake somewhere else) */
    calmAll() { for (const { g } of live.values()) { g.calm = 5; if (g.state !== 'dive') g.go('rest'); } },
    dispose() { spray.dispose(); for (const key of [...live.keys()]) drop(key); for (const c of pets) c.inst?.dispose(); pets.length = 0; spent.clear(); },
  };
}
