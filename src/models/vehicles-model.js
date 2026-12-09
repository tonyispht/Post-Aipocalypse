// The wrecked saloon car and the chopper motorcycle, built in code. The car's body panels carry a 'paint' attribute
// (1 where the paint is, so the game can give each wreck its own colour) and a 'glass' attribute for the windows.
// Front is +z. Detail level: 1 for close by, 0 for far away.
import * as THREE from 'three';
import { box, cyl, ring, tube, lathe, paint, merge, place, canvasTexture, grime, reseed, rand } from './kit.js';

// ---- a little value noise for dents ----
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

/** tag a geometry with the paint and glass attributes */
function tag(g, p, gl) {
  if (g.index) g = g.toNonIndexed();
  const n = g.attributes.position.count;
  g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(n).fill(p), 1));
  g.setAttribute('glass', new THREE.BufferAttribute(new Float32Array(n).fill(gl), 1));
  return g;
}
const part = (g, colour, p = 0, gl = 0) => tag(paint(g, colour), p, gl);

const WHEEL_Z = 1.22, WHEEL_R = 0.31, WHEEL_X = 0.74, HALF = 0.86;

// side silhouette of the lower body: top height along z (front at +1.85)
function beltTop(z) {
  if (z > 0.78) return 0.71 - (z - 0.78) * 0.08 - Math.max(0, z - 1.62) * 0.5;   // the bonnet falls to the nose
  if (z < -1.3) return 0.74 - Math.max(0, -1.64 - z) * 0.45;                        // boot lid to the tail
  return 0.73;
}
function bottom(z) {
  let b = 0.3 - Math.max(0, Math.abs(z) - 1.6) * 0.3;
  for (const wz of [WHEEL_Z, -WHEEL_Z]) {
    const d = Math.abs(z - wz);
    if (d < WHEEL_R + 0.1) b = Math.max(b, 0.32 + Math.sqrt(Math.max(0, (WHEEL_R + 0.1) ** 2 - d * d)));
  }
  return b;
}

/** the lower body as a shaped box: sides tuck in near the ends and at the bottom */
function lowerBody(detail) {
  const g = new THREE.BoxGeometry(2, 1, 2, detail ? 6 : 2, detail ? 6 : 2, detail ? 30 : 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i) + 0.5, w = p.getZ(i);
    const z = w * 1.86;
    const side = u > 0.99 || u < -0.99;
    let y0 = 0.3 - Math.max(0, Math.abs(z) - 1.6) * 0.3;
    if (side) y0 = bottom(z); // the arches show on the sides only
    const y = y0 + (beltTop(z) - y0) * v;
    const end = Math.max(0, Math.abs(z) - 1.55) / 0.31;          // round the corners in plan
    const tuck = 1 - 0.12 * end * end - 0.04 * (1 - v) * (1 - v) - 0.03 * v * v;
    p.setXYZ(i, u * HALF * tuck, y, z * (1 - 0.02 * Math.abs(u) ** 4));
  }
  return g;
}

/** the cabin: dark glass all round, with the roof and the pillars over it */
const BELT = 0.73, ROOF = 1.1;
function cabinPoint(u, v, w, crush) { // u: -1..1 across, v: 0 belt .. 1 roof, w: 0 rear .. 1 front
  const lerp = (a, b, t) => a + (b - a) * t;
  const z = lerp(lerp(-1.3, -0.72, v), lerp(0.8, 0.12, v), w);
  let y = lerp(BELT, ROOF, v);
  if (v > 0.9) y -= crush * (v - 0.9) * 10 * (0.6 + 0.4 * Math.sin(u * 1.3 + w * 2.1)) * Math.sin(Math.PI * w) * (0.75 + 0.25 * u);
  return [u * lerp(0.82, 0.66, v), y, z];
}
function cabin(detail, crush) {
  const out = [];
  const shell = (scale, v0, v1, segs) => {
    const g = new THREE.BoxGeometry(2, 1, 2, segs[0], segs[1], segs[2]);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = cabinPoint(p.getX(i) * scale, v0 + (p.getY(i) + 0.5) * (v1 - v0), p.getZ(i) * 0.5 + 0.5, crush);
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  };
  out.push(part(shell(0.985, 0, 0.93, [1, 1, 2]), '#1d2124', 0, 1));                 // the glass (broken, dark)
  out.push(part(shell(1.0, 0.9, 1.0, detail ? [6, 1, 10] : [1, 1, 2]), '#ffffff', 1)); // roof skin
  const pillar = (u, w0, w1) => {
    const a = cabinPoint(u, 0, w0, crush), b = cabinPoint(u * 0.99, 0.95, w1, crush);
    return part(tube([a, b], 0.045, 2, 4), '#ffffff', 1);
  };
  for (const s of [-1, 1]) {
    out.push(pillar(s, 1, 1), pillar(s, 0.5, 0.42), pillar(s, 0, 0));
    out.push(part(tube([cabinPoint(s, 0, 0), cabinPoint(s, 0, 1)], 0.03, 2, 4), '#ffffff', 1)); // window sill
  }
  return out;
}

function wheel(detail, x, z) {
  const seg = detail ? 16 : 8;
  const out = [];
  const tyre = place(new THREE.TorusGeometry(WHEEL_R - 0.09, 0.09, detail ? 8 : 4, seg), x, WHEEL_R, z, 0, Math.PI / 2, 0);
  out.push(part(tyre, '#151515'));
  out.push(part(cyl(0.2, 0.2, 0.16, seg, x, WHEEL_R, z, 0, 0, Math.PI / 2), '#8e9190'));
  if (detail) {
    out.push(part(cyl(0.07, 0.07, 0.2, 8, x, WHEEL_R, z, 0, 0, Math.PI / 2), '#b6b8b5'));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; out.push(part(box(0.03, 0.06, 0.03, x + Math.sign(x) * 0.085, WHEEL_R + Math.sin(a) * 0.14, z + Math.cos(a) * 0.14), '#333')); }
  }
  return out;
}

/** dents, buckles and a twist, seeded per vertex position so near and far agree */
function batter(g, amount) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = noise3(x * 2.3, y * 2.3, z * 2.3) - 0.5, big = noise3(x * 0.9 + 4, y * 0.9, z * 0.9) - 0.5;
    p.setXYZ(i, x * (1 + n * 0.06 * amount), y + (n * 0.035 + big * 0.05) * amount * (y > 0.5 ? 1 : 0.4), z + n * 0.03 * amount);
  }
  // the front left corner pushed in, as if it hit something
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = Math.hypot(x - 0.95, z - 2.0);
    if (d < 0.8) { const k = (1 - d / 0.8) ** 2 * 0.22 * amount; p.setXYZ(i, x - k * 0.6, y - k * 0.3, z - k); }
  }
  g.computeVertexNormals();
  return g;
}

export function buildCar(detail = 1) {
  const parts = [];
  const lower = batter(lowerBody(detail), 1);
  parts.push(part(lower, '#ffffff', 1, 0));
  for (const c of cabin(detail, 0.1)) parts.push(c.attributes.paint.array[0] ? batter(c, 0.6) : c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(...wheel(detail, sx * WHEEL_X, sz * WHEEL_Z));
  // bumpers, lamps, grille, mirrors, the black sills and wheel-arch shadows
  parts.push(part(box(1.62, 0.16, 0.12, 0, 0.42, 1.85), '#3a3c3b'), part(box(1.62, 0.16, 0.12, 0, 0.44, -1.84), '#3a3c3b'));
  parts.push(part(box(0.8, 0.1, 0.04, 0, 0.55, 1.86), '#141616'));
  for (const s of [-1, 1]) {
    parts.push(part(box(0.32, 0.1, 0.05, s * 0.6, 0.58, 1.84), '#cfd2c8'));            // headlamps
    parts.push(part(box(0.34, 0.12, 0.05, s * 0.6, 0.64, -1.83), '#a8140e'));          // tail lamps
    parts.push(part(box(0.16, 0.08, 0.06, s * 0.88, 0.8, 0.66), '#1d1f1f'));           // mirrors
    parts.push(part(box(0.04, 0.08, 2.0, s * 0.85, 0.35, 0), '#1b1c1c'));               // sills
    parts.push(part(box(0.02, 0.03, 0.18, s * 0.865, 0.62, 0.3), '#5c5f5e'), part(box(0.02, 0.03, 0.18, s * 0.865, 0.62, -0.6), '#5c5f5e')); // door handles
  }
  if (detail) { // the dark cabin inside: seats and dash, seen through the broken glass
    parts.push(part(box(1.4, 0.2, 0.4, 0, 0.72, 0.55), '#111'));
    for (const s of [-1, 1]) parts.push(part(box(0.5, 0.5, 0.12, s * 0.38, 0.75, -0.05, -0.2), '#1a1612'));
    parts.push(part(box(1.4, 0.45, 0.14, 0, 0.72, -0.95, -0.2), '#1a1612'));
  }
  const g = merge(parts, ['position', 'normal', 'uv', 'color', 'paint', 'glass']);
  // simple box uvs from position so the grime picture lands everywhere
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i));
    const [a, b] = ax > 0.6 ? [pos.getZ(i), pos.getY(i)] : ay > 0.6 ? [pos.getX(i), pos.getZ(i)] : [pos.getX(i), pos.getY(i)];
    uv.setXY(i, a * 0.27 + 0.5, b * 0.27 + 0.5);
  }
  g.computeBoundingSphere();
  return g;
}

/** dents and dirt for the car: light grey picture the paint is multiplied by */
export function carGrime() {
  reseed(5);
  return canvasTexture(512, 512, (g) => grime(g, 512, 512, { base: 215, spread: 120, stains: 260, scratches: 260 }), { repeat: true });
}

// ---- the motorcycle: a rat-rod chopper with knobbly tyres and a ram's skull on the front ----
function knobbly(detail, z, r) {
  const seg = detail ? 40 : 12;
  const g = new THREE.TorusGeometry(r - 0.075, 0.075, detail ? 8 : 4, seg);
  if (detail) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), a = Math.atan2(y, x), rr = Math.hypot(x, y);
      if (rr > r - 0.09) { const k = (Math.floor((a / (Math.PI * 2)) * seg * 1.5) % 2) * 0.018; p.setXYZ(i, x * (1 + k / rr), y * (1 + k / rr), p.getZ(i) * (1 + k * 3)); }
    }
    g.computeVertexNormals();
  }
  return place(g, 0, r, z, 0, Math.PI / 2, 0);
}

export function buildBike(detail = 1) {
  const P = [], c = (g, col) => P.push(paint(g, col));
  const R = 0.34, FZ = 0.7, BZ = -0.7, seg = detail ? 14 : 6;
  const BLACK = '#18191a', STEEL = '#8a8c8a', CHROME = '#b5b7b4', BONE = '#d8d2c2', RUST = '#5a3a24';
  c(knobbly(detail, FZ, R), '#1b1c1a'); c(knobbly(detail, BZ, R), '#1b1c1a');
  // front wheel: spokes; back wheel: a solid disc
  c(cyl(0.05, 0.05, 0.12, seg, 0, R, FZ, 0, 0, Math.PI / 2), STEEL);
  c(place(new THREE.TorusGeometry(R - 0.15, 0.012, 4, seg * 2), 0, R, FZ, 0, Math.PI / 2, 0), STEEL);
  if (detail) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; c(cyl(0.004, 0.004, R - 0.16, 3, 0, R + Math.sin(a) * (R - 0.16) / 2, FZ + Math.cos(a) * (R - 0.16) / 2, a + Math.PI / 2), STEEL); }
  c(cyl(R - 0.15, R - 0.15, 0.06, seg * 2, 0, R, BZ, 0, 0, Math.PI / 2), '#2a2b2a');
  c(cyl(0.09, 0.09, 0.14, seg, 0, R, BZ, 0, 0, Math.PI / 2), STEEL);
  c(cyl(0.12, 0.12, 0.02, seg, 0.08, R, BZ, 0, 0, Math.PI / 2), CHROME); // brake disc
  // front forks, long and raked, and the bars
  for (const s of [-1, 1]) c(tube([[s * 0.09, R, FZ], [s * 0.09, 0.78, FZ - 0.2], [s * 0.08, 0.98, FZ - 0.3]], 0.022, 6, 6), CHROME);
  c(box(0.24, 0.05, 0.08, 0, 0.92, FZ - 0.28), STEEL);
  c(tube([[-0.36, 1.12, FZ - 0.45], [-0.2, 1.04, FZ - 0.36], [0, 1.0, FZ - 0.32], [0.2, 1.04, FZ - 0.36], [0.36, 1.12, FZ - 0.45]], 0.014, 12, 6), BLACK);
  for (const s of [-1, 1]) { c(cyl(0.022, 0.022, 0.12, 8, s * 0.34, 1.11, FZ - 0.44, 0, 0, Math.PI / 2), '#111'); c(box(0.06, 0.012, 0.03, s * 0.3, 1.1, FZ - 0.37), '#222'); }
  // frame: a backbone and the cradle round the engine
  c(tube([[0, 0.98, FZ - 0.32], [0, 0.88, 0.0], [0, 0.82, -0.35], [0, 0.66, BZ + 0.05]], 0.03, 10, 6), BLACK);
  for (const s of [-1, 1]) {
    c(tube([[s * 0.05, 0.94, FZ - 0.34], [s * 0.1, 0.4, 0.25], [s * 0.1, 0.24, -0.05], [s * 0.1, 0.3, -0.4], [s * 0.08, R, BZ]], 0.02, 12, 6), BLACK);
    c(tube([[s * 0.08, 0.72, -0.3], [s * 0.09, R + 0.04, BZ]], 0.016, 4, 6), BLACK);
  }
  // teardrop tank and the seat
  c(place(new THREE.SphereGeometry(0.15, seg, 8), 0, 0.93, 0.18, 0, 0, 0, 0.9, 0.62, 1.7), BLACK);
  c(place(new THREE.SphereGeometry(0.16, seg, 6), 0, 0.82, -0.3, 0, 0, 0, 0.95, 0.35, 1.5), '#151413');
  c(box(0.18, 0.04, 0.3, 0, 0.82, -0.62, 0.35), '#1d1d1d'); // fender stub
  // the v-twin: two finned cylinders, crankcase, pipes
  c(box(0.2, 0.2, 0.32, 0, 0.36, -0.02), '#3a3b3a');
  for (const [a, z] of [[0.45, 0.06], [-0.45, -0.12]]) {
    c(cyl(0.07, 0.075, 0.3, seg, 0, 0.58, z, a), STEEL);
    if (detail) for (let f = 0; f < 6; f++) c(cyl(0.09, 0.09, 0.012, seg, 0, 0.47 + f * 0.04, z + Math.sin(a) * (f * 0.04 - 0.1) * -1, a), '#6d6f6d');
  }
  c(cyl(0.09, 0.09, 0.05, seg, 0.12, 0.36, -0.02, 0, 0, Math.PI / 2), CHROME);
  for (const s of [0, 1]) c(tube([[0.08, 0.6, 0.12 - s * 0.2], [0.17, 0.42, 0.0 - s * 0.15], [0.17, 0.3, -0.4], [0.16, 0.42, -0.95 + s * 0.1]], 0.025, 12, 6), '#2b2b2a');
  // a bash plate and the side stand
  c(box(0.22, 0.02, 0.5, 0, 0.2, 0.05), RUST);
  c(tube([[-0.11, 0.25, -0.15], [-0.25, 0.02, -0.05]], 0.012, 2, 4), BLACK);
  // the skull: a bony face plate with long curling horns, strapped over the headlamp
  c(place(new THREE.SphereGeometry(0.11, seg, 8), 0, 0.86, FZ - 0.18, 0, 0, 0, 0.9, 1.15, 0.6), BONE);
  c(place(new THREE.ConeGeometry(0.07, 0.2, seg), 0, 0.74, FZ - 0.14, Math.PI, 0, 0), BONE);
  for (const s of [-1, 1]) {
    c(place(new THREE.SphereGeometry(0.025, 8, 6), s * 0.04, 0.88, FZ - 0.12), '#2a1a14'); // eye holes
    const horn = [];
    for (let k = 0; k <= 10; k++) { const t = k / 10; horn.push([s * (0.06 + t * 0.44), 0.92 + Math.sin(t * 2.6) * 0.1 - t * t * 0.08, FZ - 0.2 - Math.sin(t * 3.2) * 0.1]); }
    const ht = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(horn.map((q) => new THREE.Vector3(...q))), detail ? 16 : 6, 0.035, detail ? 6 : 4, false);
    const hp = ht.attributes.position; // taper to a point
    for (let i = 0; i < hp.count; i++) { const t = Math.floor(i / ((detail ? 6 : 4) + 1)) / (detail ? 16 : 6); const q = horn[Math.min(10, Math.round(t * 10))]; const k = 1 - t * 0.85; hp.setXYZ(i, q[0] + (hp.getX(i) - q[0]) * k, q[1] + (hp.getY(i) - q[1]) * k, q[2] + (hp.getZ(i) - q[2]) * k); }
    ht.computeVertexNormals();
    c(ht, BONE);
  }
  P.push(paint(box(0.02, 0.06, 0.006, 0.03, 0.88, FZ - 0.11, 0, 0, 0.6), '#7a1010')); // a smear of red paint
  // straps and spikes, the rat-rod touches
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) c(box(0.012, 0.3, 0.03, s * 0.13, 0.55, 0.32 - k * 0.12, 0.1), '#101010');
  if (detail) for (let k = 0; k < 4; k++) c(place(new THREE.ConeGeometry(0.012, 0.12, 5), 0.12 * (k % 2 ? 1 : -1), 0.86, -0.75 - k * 0.05, -1.1, 0, 0), STEEL);
  const g = merge(P);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getZ(i) * 0.6 + pos.getX(i) * 0.3, pos.getY(i) * 0.6);
  return g;
}
export { rand };
