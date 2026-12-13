// Watchtowers: tall timber-and-steel lookouts with a ladder on the south face. Five of them hold a piece of the radio.
// Placement and climbing are pure (testable); makeWatchtowers draws them.
import * as THREE from 'three';
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { Cards, GREENS, TILE } from './leaf.js';
import { leafMesh } from './materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint } from './greens.js';
import { EDGE, PITCH } from './lots.js';
import { roadX } from './forestmap.js';
import { trailX, floorAt } from './terrain.js';

export const TOWER_H = 18, DECK = 2.2, LADDER = DECK + 0.3, CLIMB_SPEED = 3.2;
export const PARTS = ['Antenna', 'Speaker', 'Tuning crystal', 'Power cell', 'Handset'];

/** Where the towers stand in this city's world. part: index into PARTS, or -1 for a plain lookout. */
export function towerSites(seed) {
  const f = (k) => ((Math.sin(seed * 78.233 + k * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const j = (k) => (f(k) - 0.5) * 30;
  const spot = (x, z, part) => ({ x, z, part });
  const N = (d, off, part, k) => spot(trailX(-(EDGE + d)) + off + j(k) * 0.3, -(EDGE + d), part);
  const list = [
    N(175, 30, 0, 1),
    spot(EDGE + 195 + j(2), -45 + j(3), 1),
    spot(-(EDGE + 235) + j(4), 35 + j(5), 2),
    spot(roadX(EDGE + 255) + 42, EDGE + 255 + j(6), 3),
    spot(-(EDGE - 40) + j(7), -(EDGE + 335), 4),
    N(605, -24, -1, 8),
    N(935, 48, -1, 9),
    N(1290, 26, -1, 10),
  ];
  return list.map((t, i) => ({ ...t, i, y: Math.max(0, floorAt(t.x, t.z)) }));
}

/**
 * The ladder. s = { at: tower or null, deck: tower or null, latch }, f = feet, fwd = -1..1 input, (vx, vz) = the walk
 * velocity. Returns 'climb', 'deck' or null (walk normally). turn() is called when the player should face the tower.
 */
export function towerStep(s, f, towers, fwd, vx, vz, dt, turn) {
  if (s.at) {
    const t = s.at, top = t.y + TOWER_H;
    if (s.latch && fwd <= 0.1) s.latch = false;
    const push = s.latch ? 0 : fwd;
    f.x = t.x; f.z = t.z + LADDER;
    f.y += Math.max(-1, Math.min(1, push)) * CLIMB_SPEED * dt;
    if (f.y >= top) { f.y = top; f.z = t.z + DECK - 0.7; s.deck = t; s.at = null; s.latch = true; return 'deck'; }
    if (f.y <= t.y) { f.y = t.y; f.z = t.z + LADDER + 0.6; s.at = null; return null; }
    return 'climb';
  }
  if (s.deck) {
    const t = s.deck, top = t.y + TOWER_H;
    if (s.latch && fwd <= 0.1) s.latch = false;
    f.x = Math.max(t.x - DECK + 0.25, Math.min(t.x + DECK - 0.25, f.x + (s.latch ? 0 : vx) * dt));
    f.z = Math.max(t.z - DECK + 0.25, Math.min(t.z + DECK - 0.25, f.z + (s.latch ? 0 : vz) * dt));
    f.y = top;
    // walking off the deck at the ladder gap: over the edge and on to the rungs
    if (!s.latch && vz > 0.3 && Math.abs(f.x - t.x) < 0.6 && f.z > t.z + DECK - 0.3) { s.deck = null; s.at = t; s.latch = true; f.y = top - 0.3; f.z = t.z + LADDER; turn?.(); return 'climb'; }
    return 'deck';
  }
  for (const t of towers) {
    const dz = f.z - (t.z + LADDER);
    if (Math.abs(f.x - t.x) < 0.65 && dz > -0.45 && dz < 0.75 && f.y < t.y + 1 && f.y > t.y - 1.5 && vz < -0.3) { s.at = t; s.latch = false; f.x = t.x; f.z = t.z + LADDER; f.y = t.y + 0.05; turn?.(); return 'climb'; }
  }
  return null;
}

/** Solid legs, so you go round the tower rather than through it. */
export const towerColliders = (towers) => towers.flatMap((t) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: t.x + a * 2.6, z: t.z + b * 2.6, r: 0.25, y: t.y, h: TOWER_H })));

const box = (w, h, d, x, y, z, color) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
function beam(a, b, r, color) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return tint(g, color);
}

function structure() {
  const g = [], V = (x, y, z) => new THREE.Vector3(x, y, z), H = TOWER_H;
  const WOOD = '#55432f', OLD = '#43362a', STEEL = '#5a5f5c', RUST = '#7a4a2c';
  const at = (k) => 2.7 - 0.9 * (k / H); // the legs lean in
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.push(beam(V(a * 2.75, -3, b * 2.75), V(a * 1.8, H, b * 1.8), 0.16, WOOD));
  for (let k = 0; k < 4; k++) {
    const y0 = k * H / 4, y1 = (k + 1) * H / 4, s0 = at(y0), s1 = at(y1);
    for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) {
      g.push(beam(V(p[0] * s1, y1 - 0.1, p[1] * s1), V(q[0] * s1, y1 - 0.1, q[1] * s1), 0.07, OLD));
      if (p[1] === 1 && q[1] === 1) continue; // keep the ladder face open
      g.push(beam(V(p[0] * s0, y0, p[1] * s0), V(q[0] * s1, y1, q[1] * s1), 0.05, STEEL));
      g.push(beam(V(q[0] * s0, y0, q[1] * s0), V(p[0] * s1, y1, p[1] * s1), 0.05, STEEL));
    }
  }
  g.push(box(DECK * 2, 0.16, DECK * 2, 0, H - 0.08, 0, WOOD));
  // railing, with a gap at the ladder
  for (const y of [0.55, 1.05]) {
    g.push(box(DECK * 2, 0.08, 0.08, 0, H + y, -DECK, OLD), box(0.08, 0.08, DECK * 2, -DECK, H + y, 0, OLD), box(0.08, 0.08, DECK * 2, DECK, H + y, 0, OLD));
    g.push(box(DECK - 0.6, 0.08, 0.08, -(DECK + 0.6) / 2, H + y, DECK, OLD), box(DECK - 0.6, 0.08, 0.08, (DECK + 0.6) / 2, H + y, DECK, OLD));
  }
  for (const x of [-DECK, -0.6, 0.6, DECK]) g.push(box(0.1, 1.1, 0.1, x, H + 0.55, DECK, OLD));
  for (const [x, z] of [[-DECK, -DECK], [DECK, -DECK], [0, -DECK], [-DECK, 0], [DECK, 0]]) g.push(box(0.1, 1.1, 0.1, x, H + 0.55, z, OLD));
  for (const [x, z] of [[-DECK, -DECK], [DECK, -DECK], [-DECK, DECK], [DECK, DECK]]) g.push(box(0.12, 2.8, 0.12, x, H + 1.4, z, WOOD));
  g.push(tint(new THREE.ConeGeometry(DECK * 1.75, 1.3, 4).rotateY(Math.PI / 4).translate(0, H + 3.4, 0), RUST));
  // the ladder
  for (const x of [-0.32, 0.32]) g.push(box(0.07, H + 1.1, 0.07, x, (H + 1.1) / 2, LADDER - 0.14, STEEL));
  for (let y = 0.35; y < H + 0.1; y += 0.34) g.push(box(0.66, 0.05, 0.05, 0, y, LADDER - 0.14, '#8a8f88'));
  g.push(box(1.1, 0.8, 0.6, -1.3, H + 0.4, -1.4, '#3a3f3a')); // the bench the part rests on
  return mergeGeometries(g);
}

function partModel(i, mat) {
  const g = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  if (i === 0) g.push(beam(V(0, 0, 0), V(0, 0.75, 0), 0.02, '#c8d0d4'), beam(V(-0.2, 0.55, 0), V(0.2, 0.55, 0), 0.015, '#c8d0d4'), beam(V(-0.13, 0.72, 0), V(0.13, 0.72, 0), 0.015, '#c8d0d4'), box(0.14, 0.08, 0.14, 0, 0.04, 0, '#33383a'));
  else if (i === 1) g.push(box(0.36, 0.36, 0.16, 0, 0.18, 0, '#4a3a28'), tint(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 14).rotateX(Math.PI / 2).translate(0, 0.18, 0.09), '#111416'), tint(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0.18, 0.1), '#9aa0a0'));
  else if (i === 2) g.push(tint(new THREE.OctahedronGeometry(0.13).scale(0.8, 1.7, 0.8).translate(0, 0.3, 0), '#7fe8ff'), box(0.24, 0.08, 0.24, 0, 0.04, 0, '#6a5030'));
  else if (i === 3) g.push(box(0.3, 0.34, 0.18, 0, 0.17, 0, '#2f4a32'), box(0.06, 0.07, 0.06, -0.08, 0.37, 0, '#c9a040'), box(0.06, 0.07, 0.06, 0.08, 0.37, 0, '#c9a040'));
  else g.push(box(0.15, 0.36, 0.09, 0, 0.2, 0, '#20262a'), box(0.11, 0.09, 0.02, 0, 0.3, 0.052, '#5fd8a0'), beam(V(0.05, 0.38, 0), V(0.05, 0.56, 0), 0.015, '#20262a'));
  const m = new THREE.Mesh(mergeGeometries(g), mat);
  m.scale.setScalar(1.3);
  return m;
}

/** Ivy winding up the four legs of a tower, and some hanging from the deck. */
function vines(t, leaves) {
  const rng = makeRng(Math.round(t.x * 31 + t.z), 'tower-ivy'), cards = new Cards();
  const leaf = (x, y, z, size, shade) => { const c = rng.pick(GREENS); cards.add(x, y, z, rng.range(-1, 1), 0.3, rng.range(-1, 1), size, size, rng() * 6.283, c[0] * shade, c[1] * shade, c[2] * shade, TILE.ivy, 0.12); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const reach = rng.range(0.55, 1);
    for (let y = -0.5; y < TOWER_H * reach; y += 0.14) {
      const r = 2.75 - 0.95 * (y + 3) / (TOWER_H + 3); // where the leg is at this height
      leaf(t.x + a * r + rng.range(-0.28, 0.28), t.y + y, t.z + b * r + rng.range(-0.28, 0.28), rng.range(0.35, 0.8), rng.range(0.8, 1.2));
    }
  }
  for (let k = 0; k < 14; k++) { // strands off three sides of the deck (the ladder's side stays clear)
    const side = rng.int(0, 2), u = rng.range(-DECK, DECK), x = side === 0 ? u : (side === 1 ? -DECK : DECK), z = side === 0 ? -DECK : u;
    for (let y = 0, long = rng.range(1, 5); y < long; y += 0.2) leaf(t.x + x, t.y + TOWER_H - y, t.z + z, rng.range(0.3, 0.6), 0.95);
  }
  return leafMesh(cards.pack(), leaves);
}

export function makeWatchtowers(root, towers, dot, leaves) {
  const shared = structure();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#2a5a55') });
  const materials = [mat, glowMat];
  const sprite = (color, size, x, y, z, fog) => {
    const m = new THREE.SpriteMaterial({ map: dot, color: new THREE.Color(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog });
    materials.push(m);
    const s = new THREE.Sprite(m);
    s.scale.setScalar(size);
    s.position.set(x, y, z);
    root.add(s);
    return s;
  };
  const list = towers.map((t) => {
    const mesh = new THREE.Mesh(shared, mat);
    mesh.position.set(t.x, t.y, t.z);
    mesh.updateMatrix();
    root.add(mesh);
    const lantern = sprite('#ffb257', 1.3, t.x + 1.7, t.y + TOWER_H + 2.1, t.z + 1.7, true);
    const beacon = sprite('#ff5030', 2.6, t.x, t.y + TOWER_H + 4.4, t.z, false);
    let part = null, halo = null;
    if (t.part >= 0) {
      part = partModel(t.part, glowMat);
      part.position.set(t.x - 1.3, t.y + TOWER_H + 0.8, t.z - 1.4);
      root.add(part);
      halo = sprite('#6fffe0', 0.9, t.x - 1.3, t.y + TOWER_H + 1.15, t.z - 1.4, false);
      halo.material.opacity = 0.35;
    }
    const ivy = vines(t, leaves);
    root.add(ivy);
    return { t, mesh, lantern, beacon, part, halo, ivy };
  });
  return {
    /** have: which parts are in your pack; target: the tower the objective points to */
    update(clock, have, target) {
      for (const o of list) {
        const taken = o.t.part < 0 || have[o.t.part];
        if (o.part) { o.part.visible = o.halo.visible = !taken; o.part.rotation.y = clock * 0.8; }
        const blink = Math.sin(clock * 3 + o.t.i) > 0.3 ? 1 : 0.15;
        o.beacon.visible = !taken;
        o.beacon.material.opacity = blink * (target === o.t ? 1 : 0.45);
      }
    },
    /** the part within arm's reach, or null */
    reachPart(f, have) {
      for (const t of towers) if (t.part >= 0 && !have[t.part] && Math.abs(f.y - (t.y + TOWER_H)) < 0.6 && Math.hypot(f.x - (t.x - 1.3), f.z - (t.z - 1.4)) < 2.1) return t;
      return null;
    },
    dispose() { for (const o of list) { root.remove(o.mesh, o.lantern, o.beacon, o.ivy); o.ivy.geometry.dispose(); o.ivy.dispose(); if (o.part) { root.remove(o.part, o.halo); o.part.geometry.dispose(); } } shared.dispose(); materials.forEach((m) => m.dispose()); },
  };
}
