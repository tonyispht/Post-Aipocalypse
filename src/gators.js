// Alligators in the swamps outside the city: streamed in around the player (each swamp's gator is a pure function of the seed, see gator-ai.js),
// animated, and hidden when off screen or lost in the fog. The model and its brain live in models/gator-model.js and gator-ai.js.
import * as THREE from 'three';
import { Gator, CELL, cellGator } from './gator-ai.js';
import { swampAt, beyond } from './forestmap.js';

const NEAR = 105, FAR = 150, MAX = 6; // spawn inside 105 m, let go beyond 150 m, never more than six at once
const EVENT_RANGE = 60;

export function makeGators({ root, seed, kit, cells, density = () => 0.4, hooks }) {
  const live = new Map();   // key -> { g: Gator, inst }
  const spent = new Map();  // key -> clock after which it may return (one that dived or bit)
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  const events = [];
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
      if (live.has(key) || (spent.get(key) ?? 0) > clock) continue;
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

  return {
    get count() { return live.size; },
    get list() { return [...live.values()].map((c) => c.g); },
    /** call every frame. p: { x, y, z, speed, ok } (ok: the player can be attacked right now). camera is for hiding what is off screen. */
    update(dt, p, time, camera, fogFar = 120) {
      clock = time;
      const out = beyond(p.x, p.z);
      if (!warmed && out > -50) { warmed = true; kit.ensure(density()); } // build the model as the city edge nears, before the first swamp
      if (!kit.ready) return;
      if ((scan -= dt) <= 0) { scan = 0.5; if (out > 40) stream(p.x, p.z); }
      if (!live.size) return;
      world.px = p.x; world.pz = p.z; world.py = p.y; world.pspeed = p.speed; world.pok = p.ok;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { g, inst } of live.values()) {
        events.length = 0;
        const kick = g.kick;
        g.step(dt, world, events);
        for (const e of events) {
          const d = Math.hypot(g.x - p.x, g.z - p.z);
          if (e === 'ripple') hooks.ripple?.(g.x, g.z);
          else if (e === 'bite') { hooks.sound?.('snap', d); hooks.bite?.(g); }
          else if (e !== 'gone' && d < EVENT_RANGE) hooks.sound?.(e, d);
        }
        const d = Math.hypot(g.x - p.x, g.z - p.z);
        ball.center.set(g.x, 0.5, g.z); ball.radius = 3.4 * g.size;
        const show = g.state !== 'gone' && d < fogFar + 12 && (d < 5 || frustum.intersectsSphere(ball));
        inst.holder.visible = show;
        if (!show) continue;
        inst.play(g.anim, g.anim === 'attack' || g.anim === 'hit' ? 0.12 : 0.3, g.rate, g.kick !== kick && (g.anim === 'attack' || g.anim === 'hit'));
        inst.update(dt);
        inst.place(g.x, g.y, g.z, g.h, g.size);
      }
    },
    /** put every one back to sleep where it lies (after you wake somewhere else) */
    calmAll() { for (const { g } of live.values()) { g.calm = 5; if (g.state !== 'dive') g.go('rest'); } },
    dispose() { for (const key of [...live.keys()]) drop(key); spent.clear(); },
  };
}
