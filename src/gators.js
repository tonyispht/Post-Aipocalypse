// Alligators in the swamps outside the city: streamed in around the player (each swamp's gator is a pure function of the seed, see gator-ai.js),
// animated, and hidden when off screen or lost in the fog. The model and its brain live in models/gator-model.js and gator-ai.js.
import * as THREE from 'three';
import { Gator, CELL, cellGator } from './gator-ai.js';
import { swampAt, beyond } from './forestmap.js';
import { makeSpray } from './spray.js';

const NEAR = 105, FAR = 150, MAX = 6; // spawn inside 105 m, let go beyond 150 m, never more than six at once
const EVENT_RANGE = 60;

export function makeGators({ root, seed, kit, cells, density = () => 0.4, hooks }) {
  const live = new Map();   // key -> { g: Gator, inst }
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
      spray.update(dt);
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
          if (e === 'ripple') { // two bow waves off the flanks, bigger for a bigger gator, and a few drops kicked up
            const sx = Math.sin(g.h) * 0.5 * g.size, sz = Math.cos(g.h) * 0.5 * g.size;
            hooks.ripple?.(g.x + sx, g.z + sz, g.size); hooks.ripple?.(g.x - sx, g.z - sz, g.size * 0.9, 0.05);
            if (d < 90) spray.burst(g.x, 0.05, g.z, 2 + Math.round(g.size * 2), g.size * 0.6);
          } else if (e === 'splash') { if (d < 110) splash(g, 22); if (d < EVENT_RANGE) hooks.sound?.(e, d); }
          else if (e === 'bite') { hooks.sound?.('snap', d); splash(g, 14); hooks.bite?.(g); }
          else if (e !== 'gone' && d < EVENT_RANGE) hooks.sound?.(e, d);
        }
        const d = Math.hypot(g.x - p.x, g.z - p.z);
        if (d < 80 && g.state !== 'gone' && swampAt(g.x, g.z) > 0.2 && (g.idle = (g.idle ?? Math.random()) - dt) <= 0) { // even lying still it stirs the water
          g.idle = 0.9 + Math.random() * 0.9; hooks.ripple?.(g.x, g.z, g.size * 0.8); if (Math.random() < 0.4) spray.burst(g.x, 0.05, g.z, 3, g.size * 0.5);
        }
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
    dispose() { spray.dispose(); for (const key of [...live.keys()]) drop(key); spent.clear(); },
  };
}
