// Abandoned interiors, all in code: drifts of dead leaves and grit in the corners, empty metal shelving, old shop counters
// with a till, broken patches in the ceiling with ivy hanging through them, ivy curtains along the window walls,
// loose leaves and weeds on the floor. Runs in the worker with the tower build. Output: one vertex-coloured mesh,
// collision triangles for the furniture, and leaf cards (packed like the flora) for the vines and litter.
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { Cards, TILE, GREENS } from './leaf.js';

const DEAD = [[0.16, 0.085, 0.03], [0.11, 0.07, 0.03], [0.2, 0.13, 0.05], [0.09, 0.08, 0.035], [0.13, 0.1, 0.04], [0.06, 0.07, 0.03]];
const LITTER = [[0.075, 0.05, 0.022], [0.12, 0.075, 0.03], [0.05, 0.055, 0.025], [0.1, 0.09, 0.045], [0.035, 0.03, 0.018], [0.15, 0.1, 0.045]];
const STEEL = [0.17, 0.18, 0.14], RUST = [0.2, 0.09, 0.04], WOOD = [0.07, 0.06, 0.045], CONCRETE = [0.26, 0.27, 0.23];

class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.index = []; this.tris = []; }
  vert(x, y, z, nx, ny, nz, c) { this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(c[0], c[1], c[2]); return this.pos.length / 3 - 1; }
  /** an axis-aligned box in tower coordinates; solid adds it to collision */
  box(x0, x1, y0, y1, z0, z1, c, solid = false) {
    const F = [
      [[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
      [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
      [[0, 0, 1], [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]], [[0, 0, -1], [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
    ];
    for (const [n, cs] of F) {
      const shade = n[1] > 0 ? 1 : n[1] < 0 ? 0.55 : 0.8;
      const k = cs.map((q) => this.vert(q[0] ? x1 : x0, q[1] ? y1 : y0, q[2] ? z1 : z0, n[0], n[1], n[2], c.map((v) => v * shade)));
      this.index.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      if (solid) for (const i of [0, 1, 2, 0, 2, 3]) this.tris.push(...this.pos.slice(k[i] * 3, k[i] * 3 + 3));
    }
  }
  /** a low lumpy drift of leaves and grit: a squashed dome with a ragged edge and mottled colour */
  mound(cx, y, cz, rx, rz, h, rng) {
    const SEG = 14, RINGS = 4, centre = this.vert(cx, y + h, cz, 0, 1, 0, rng.pick(LITTER));
    const edge = [];
    for (let i = 0; i < SEG; i++) edge.push(0.7 + rng() * 0.45);
    let prev = [centre];
    for (let r = 1; r <= RINGS; r++) {
      const t = r / RINGS, ring = [];
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, e = 1 + (edge[i] - 1) * t;
        const lift = h * (1 - t * t) * (0.8 + rng() * 0.4) + 0.01;
        const nx = Math.cos(a) * t, nz = Math.sin(a) * t, l = Math.hypot(nx, 1.2 - t, nz);
        ring.push(this.vert(cx + Math.cos(a) * rx * t * e, y + lift, cz + Math.sin(a) * rz * t * e, nx / l, (1.2 - t) / l, nz / l, rng.pick(LITTER).map((v) => v * (0.75 + rng() * 0.5))));
      }
      for (let i = 0; i < SEG; i++) {
        const j = (i + 1) % SEG;
        if (prev.length === 1) this.index.push(centre, ring[j], ring[i]);
        else this.index.push(prev[i], prev[j], ring[j], prev[i], ring[j], ring[i]);
      }
      prev = ring;
    }
  }
  /** a flat ragged dark patch just under the ceiling: a hole broken through into the floor above */
  hole(cx, y, cz, r, rng) {
    const SEG = 11, c = this.vert(cx, y, cz, 0, -1, 0, [0.006, 0.008, 0.006]), ring = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, e = r * (0.55 + rng() * 0.6);
      ring.push(this.vert(cx + Math.cos(a) * e, y, cz + Math.sin(a) * e, 0, -1, 0, [0.012, 0.014, 0.011]));
    }
    for (let i = 0; i < SEG; i++) this.index.push(c, ring[i], ring[(i + 1) % SEG]);
  }
  pack() {
    if (!this.index.length) return null;
    const mesh = {
      pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), col: new Float32Array(this.col),
      uv: new Float32Array((this.pos.length / 3) * 2), index: new Uint32Array(this.index),
      mat: { slot: 'props', color: 0xffffff, map: null, emissive: 0, double: false, opacity: 1 },
    };
    return { mesh, tris: new Float32Array(this.tris) };
  }
}

export function decay(plan, rooms) {
  const B = new Builder(), cards = new Cards();
  rooms.forEach((room, n) => {
    const rng = makeRng(plan.cfg.seed, 'decay', n);
    const { P, ok, y0, y1 } = room;
    const s = Math.sign(room.bOut - room.bIn) || 1;
    // usable floor, in the room's own (a, b) axes: a along the corridor, b from the corridor wall (bIn) out to the outside wall
    const A0 = Math.min(room.a0, room.a1) + 0.1, A1 = Math.max(room.a0, room.a1) - 0.1;
    const bNear = room.bIn + s * 0.1, bFar = room.bOut - s * 0.05;
    const B0 = Math.min(bNear, bFar), B1 = Math.max(bNear, bFar);
    if (A1 - A0 < 1.2 || B1 - B0 < 1.2) return;
    const doorAt = room.door !== undefined ? P(room.door, room.bIn) : null;
    const clearOfDoor = (x, z, r) => !doorAt || Math.hypot(x - doorAt[0], z - doorAt[1]) > r + 0.9;
    const okRect = (a0, a1, b0, b1) => ok(a0, b0) && ok(a1, b0) && ok(a0, b1) && ok(a1, b1) && ok((a0 + a1) / 2, (b0 + b1) / 2);
    // a box given in room axes
    const rbox = (a0, a1, yA, yB, b0, b1, c, solid) => {
      const [xa, za] = P(a0, b0), [xb, zb] = P(a1, b1);
      B.box(Math.min(xa, xb), Math.max(xa, xb), yA, yB, Math.min(za, zb), Math.max(za, zb), c, solid);
    };
    const tall = y1 - y0;

    // drifts of leaves and grit, mostly against the walls and in the corners
    const drifts = room.corridor ? (rng() < 0.5 ? 1 : 0) : rng.int(2, 4);
    const driftAt = [];
    for (let i = 0; i < drifts; i++) {
      const a = rng() < 0.6 ? (rng() < 0.5 ? A0 + 0.5 : A1 - 0.5) : rng.range(A0 + 0.5, A1 - 0.5);
      const b = room.corridor ? rng.range(B0 + 0.3, B1 - 0.3) : rng() < 0.65 ? (s > 0 ? B1 - 0.55 : B0 + 0.55) : rng.range(B0 + 0.5, B1 - 0.5);
      const [x, z] = P(a, b);
      // keep the drift inside the room
      const room_r = Math.min(a - A0, A1 - a, b - B0, B1 - b) + 0.35;
      const rx = Math.min(rng.range(0.6, 1.5), room_r + 0.3), rz = Math.min(rng.range(0.5, 1.2), room_r + 0.3);
      if (!ok(a, b) || !clearOfDoor(x, z, Math.max(rx, rz) * 0.6)) continue;
      B.mound(x, y0, z, rx, rz, rng.range(0.1, room.corridor ? 0.18 : 0.38), rng);
      driftAt.push([x, z]);
    }
    // loose dead leaves and the odd weed
    for (let i = 0, k = room.corridor ? 8 : rng.int(10, 18); i < k; i++) {
      const [x, z] = P(rng.range(A0, A1), rng.range(B0, B1));
      const c = rng.pick(DEAD), size = rng.range(0.25, 0.5);
      cards.add(x, y0 + 0.015 + rng() * 0.02, z, 0, 1, 0, size, size, rng() * 6.283, c[0], c[1], c[2], TILE.ivy, 0);
    }
    for (const [x, z] of driftAt) if (rng() < 0.45) {
      const c = rng.pick(GREENS), size = rng.range(0.35, 0.7);
      for (let k = 0; k < 2; k++) cards.add(x + rng.range(-0.4, 0.4), y0 + size * 0.42, z + rng.range(-0.4, 0.4), Math.cos(k * 1.7 + x), 0.1, Math.sin(k * 1.7 + x), size, size, 0, c[0], c[1], c[2], TILE.fern, 0.06);
    }

    if (!room.corridor) {
      // empty metal shelving against a solid cross wall
      for (const side of [0, 1]) {
        if (rng() > 0.4 || (side ? room.openHigh : room.openLow) || A1 - A0 < 2.4) continue;
        const depth = 0.42, width = Math.min(rng.range(1.2, 2.1), B1 - B0 - 0.9);
        if (width < 0.9) continue;
        const a0 = side ? A1 - depth : A0, a1 = a0 + depth;
        const bOuter = s > 0 ? B1 - 0.08 : B0 + 0.08, b0 = s > 0 ? bOuter - width : bOuter, b1 = b0 + width;
        if (!okRect(a0, a1, b0, b1)) continue;
        const h = Math.min(rng.range(1.7, 2.1), tall - 0.3), shelves = rng.int(4, 5), post = 0.035;
        const col = rng() < 0.3 ? RUST : STEEL.map((v) => v * rng.range(0.8, 1.15));
        for (const pa of [a0, a1 - post]) for (const pb of [b0, b1 - post]) rbox(pa, pa + post, y0, y0 + h, pb, pb + post, col);
        for (let k = 0; k < shelves; k++) {
          const y = y0 + 0.12 + (k / (shelves - 1)) * (h - 0.16);
          rbox(a0, a1, y, y + 0.025, b0, b1, col);
        }
        // a back panel would hide the wall; one solid collision box for the unit instead
        const [xa, za] = P(a0, b0), [xb, zb] = P(a1, b1);
        pushSolid(B, Math.min(xa, xb), Math.max(xa, xb), y0, y0 + h, Math.min(za, zb), Math.max(za, zb));
      }
      // an old shop counter with its till (mostly on the street floor)
      if (rng() < (room.lobby ? 0.55 : 0.1) && A1 - A0 > 2.8 && B1 - B0 > 3) {
        const len = Math.min(rng.range(1.5, 2.3), A1 - A0 - 1.4), am = rng.range(A0 + 0.7 + len / 2, A1 - 0.7 - len / 2);
        const bm = (B0 + B1) / 2 + s * rng.range(0, 0.5), dep = 0.6;
        const a0 = am - len / 2, a1 = am + len / 2, b0 = bm - dep / 2, b1 = bm + dep / 2;
        const [cx, cz] = P(am, bm);
        if (okRect(a0, a1, b0, b1) && clearOfDoor(cx, cz, 1)) {
          rbox(a0, a1, y0, y0 + 0.92, b0 + 0.04, b1 - 0.04, WOOD, true);
          rbox(a0 - 0.04, a1 + 0.04, y0 + 0.92, y0 + 0.97, b0, b1, [0.045, 0.045, 0.04]);
          const ta = rng.range(a0 + 0.3, a1 - 0.5);
          rbox(ta, ta + 0.38, y0 + 0.97, y0 + 1.09, bm - 0.17, bm + 0.17, [0.05, 0.05, 0.048]); // till
          rbox(ta + 0.05, ta + 0.33, y0 + 1.09, y0 + 1.33, bm - 0.02 - s * 0.1, bm + 0.02 - s * 0.1, [0.03, 0.035, 0.035]); // its screen
        }
      }
    }

    // broken patches in the ceiling with ivy hanging through, and chunks of concrete fallen beneath
    const breaks = room.corridor ? (rng() < 0.5 ? 1 : 0) : rng() < 0.8 ? rng.int(1, 2) : 0;
    for (let i = 0; i < breaks; i++) {
      const a = rng.range(A0 + 0.5, A1 - 0.5), b = rng.range(B0 + 0.5, B1 - 0.5);
      if (!ok(a, b)) continue;
      const [x, z] = P(a, b), r = rng.range(0.45, 0.9);
      B.hole(x, y1 - 0.012, z, r, rng);
      for (let k = 0, m = rng.int(1, 4); k < m; k++) {
        const cx = x + rng.range(-r, r), cz = z + rng.range(-r, r), w = rng.range(0.12, 0.35), d = rng.range(0.1, 0.3);
        B.box(cx - w / 2, cx + w / 2, y0, y0 + rng.range(0.05, 0.16), cz - d / 2, cz + d / 2, CONCRETE.map((v) => v * rng.range(0.7, 1.1)));
      }
      vines(cards, rng, x, z, r, y1, Math.min(tall - 0.55, 2.1), rng.int(4, 7));
    }
    // an ivy curtain coming in along the top of the window wall
    if (!room.corridor && rng() < 0.45) {
      const len = Math.min(rng.range(1, 2.6), A1 - A0 - 0.4), start = rng.range(A0 + 0.2, A1 - len - 0.2);
      const bw = s > 0 ? B1 - 0.12 : B0 + 0.12;
      for (let a = start; a < start + len; a += rng.range(0.25, 0.4)) {
        const [x, z] = P(a, bw);
        if (!ok(a, bw)) continue;
        strand(cards, rng, x, z, y1, rng.range(0.35, Math.min(1.5, tall - 0.6)), rng.range(-0.3, 0.3), rng.range(-0.3, 0.3));
      }
    }
  });
  const built = B.pack();
  return { mesh: built?.mesh || null, tris: built?.tris || new Float32Array(0), vines: cards.count ? cards.pack() : null };
}

function pushSolid(B, x0, x1, y0, y1, z0, z1) {
  // collision only: the same six faces as Builder.box, no geometry
  const c = (a, b, d) => [a ? x1 : x0, b ? y1 : y0, d ? z1 : z0];
  const quads = [
    [c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)], [c(0, 0, 1), c(0, 1, 1), c(0, 1, 0), c(0, 0, 0)],
    [c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0)], [c(0, 0, 1), c(0, 0, 0), c(1, 0, 0), c(1, 0, 1)],
    [c(1, 0, 1), c(1, 1, 1), c(0, 1, 1), c(0, 0, 1)], [c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0)],
  ];
  for (const q of quads) for (const i of [0, 1, 2, 0, 2, 3]) B.tris.push(...q[i]);
}

/** a bunch of ivy strands hanging from a hole in the ceiling */
function vines(cards, rng, x, z, r, top, longest, count) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r * 0.9;
    strand(cards, rng, x + Math.cos(a) * d, z + Math.sin(a) * d, top, rng.range(0.5, Math.max(0.6, longest)), Math.cos(a), Math.sin(a));
  }
}

/** one hanging strand: leaf cards down a gently wandering line, smaller and lighter toward the tip */
function strand(cards, rng, x, z, top, length, nx, nz) {
  const c = rng.pick(GREENS), seed = rng() * 6.283;
  for (let d = 0.05; d < length; d += 0.2) {
    const k = d / length, jit = Math.sin(d * 1.9 + seed) * 0.07;
    const face = seed + d * 2.3;
    cards.add(x + jit + Math.cos(face) * 0.04, top - d, z + Math.cos(d * 1.4 + seed) * 0.07 + Math.sin(face) * 0.04,
      Math.cos(face) + nx * 0.3, 0.05, Math.sin(face) + nz * 0.3, 0.46 - k * 0.2, 0.46 - k * 0.2, rng.range(-0.4, 0.4),
      c[0] * (0.85 + k * 0.4), c[1] * (0.85 + k * 0.4), c[2] * (0.85 + k * 0.4), TILE.ivy, 0.08 + k * 0.5);
  }
}
