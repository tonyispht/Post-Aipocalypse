// The land north of the city, as pure functions of (x, z): rolling hills, a wide river with one ford, a marsh bank,
// canyon country, rocky highlands and the mountain with the signal's source on top. North is -z. Nothing is stored, so the
// drawing (north.js), the walking (terrainStep below) and the tests all read the same ground.
import { EDGE, PITCH } from './lots.js';

export const NZ = -EDGE - 20;                 // terrain begins here; south of it the ground is flat (y = 0)
export const MILE = 1609.34;
export const SUMMIT = { x: PITCH / 2, z: -(EDGE + MILE), y: 200 };
export const SUMMIT_FLAT = 30;
export const WATER = 0.2;                     // river surface
export const SWIM_DEPTH = 1.15;               // how far under the surface your feet hang when swimming
export const RIVER_AT = 470, FORD_HALF = 9;

let PH = [0.4, 1.7, 3.1], SEED = 1;
export function setTerrainSeed(seed) {
  const f = (k) => ((Math.sin(seed * 12.9898 + k * 39.425) * 43758.5453) % 1 + 1) % 1;
  PH = [f(1) * 6.283, f(2) * 6.283, f(3) * 6.283];
  SEED = seed % 997;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;
const hash = (i, j) => { let h = Math.imul(i + SEED * 131, 374761393) ^ Math.imul(j - SEED * 57, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function vnoise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Metres north of the city's edge. */
export const north = (z) => -z - EDGE;

/** The old track north: it starts on your street and ends under the summit. */
export function trailX(z) {
  const d = north(z), k = smooth(0, 200, d) * (1 - smooth(1280, 1540, d));
  return PITCH / 2 + k * (70 * Math.sin(d / 230 + PH[0]) + 28 * Math.sin(d / 97 + PH[1]));
}
/** The river's middle line, as metres north of the city. */
export const riverAt = (x) => RIVER_AT + 34 * Math.sin(x / 140 + PH[2]) + 12 * Math.sin(x / 47 + PH[0]);
export const riverDist = (x, z) => Math.abs(north(z) - riverAt(x));

/** 0..1: how much of this point is cut away as canyon (1 = canyon floor). */
export function canyonCut(x, z) {
  const main = Math.abs(x - trailX(z)) - (11 + 9 * vnoise(x / 70, z / 70));
  const a = 1 - smooth(0, 3.5, main);
  const side = Math.abs(vnoise(x / 120 + 7, z / 85 + 3) - 0.5);
  const b = 1 - smooth(0.028, 0.045, side);
  return Math.max(a, b);
}

export const PADS = [];                       // { x, z, y }: level ground under each watchtower

export function heightAt(x, z) {
  if (z >= NZ) return 0;
  const h = rawHeight(x, z);
  for (const p of PADS) {
    if (Math.abs(x - p.x) > 13 || Math.abs(z - p.z) > 13) continue;
    const k = 1 - smooth(5, 12, Math.hypot(x - p.x, z - p.z));
    if (k > 0) return mix(h, p.y, k);
  }
  return h;
}

function rawHeight(x, z) {
  const d = north(z), ramp = smooth(24, 150, d);
  const off = Math.abs(x - trailX(z)), nearTrail = 1 - smooth(6, 40, off);
  // rolling hills, gentler along the track
  let h = ramp * (vnoise(x / 95, z / 95) * 22 + vnoise(x / 31, z / 31) * 5 - 7) * (1 - 0.55 * nearTrail);
  h = Math.max(h, -0.1 * ramp) + ramp * 0.5;
  // the river: a valley, then a channel; the track crosses at a shallow ford
  const rd = Math.abs(d - riverAt(x));
  h = mix(h, 1.4 + vnoise(x / 9, z / 9) * 0.5, 1 - smooth(30, 85, rd));
  if (rd < 34) {
    const ford = 1 - smooth(FORD_HALF, FORD_HALF + 7, Math.abs(x - trailX(z)));
    h = mix(h, mix(-3.2, -0.3, ford), 1 - smooth(15, 30, rd));
  }
  // canyon country: a high plateau cut through by winding canyons
  const plateau = smooth(655, 700, d) * (1 - smooth(1110, 1200, d));
  if (plateau > 0) {
    const top = 28 + vnoise(x / 60, z / 60) * 7 + vnoise(x / 13, z / 13) * 1.6;
    const floor = 1.2 + vnoise(x / 11, z / 11) * 1.3;
    const cut = canyonCut(x, z);
    h = mix(h, mix(top, floor, cut), plateau);
  }
  // rocky highlands climbing to the foot of the mountain
  const high = smooth(1140, 1330, d);
  if (high > 0) h = mix(h, 6 + high * 30 + Math.abs(vnoise(x / 55, z / 55) - 0.5) * 34 + vnoise(x / 14, z / 14) * 4, smooth(1120, 1220, d));
  // the mountain
  const r = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
  if (r < 390) {
    const k = Math.pow(Math.max(0, 1 - Math.max(0, r - SUMMIT_FLAT) / 360), 1.3);
    const rough = (vnoise(x / 26, z / 26) - 0.5) * 16 * smooth(SUMMIT_FLAT, SUMMIT_FLAT + 45, r) * (1 - smooth(8, 30, off));
    const cone = mix(h, SUMMIT.y, k) + rough * k;
    h = r < SUMMIT_FLAT ? SUMMIT.y : Math.min(SUMMIT.y, Math.max(h, cone));
  }
  return h;
}

/** Where your feet rest: the ground, or floating in deep water. */
export function floorAt(x, z) {
  const h = heightAt(x, z);
  return h < WATER - SWIM_DEPTH && riverDist(x, z) < 45 ? WATER - SWIM_DEPTH : h;
}
export const inWater = (x, z, y) => z < NZ && riverDist(x, z) < 45 && y < WATER - 0.1;

export const CLIMB = 3.6;
const WALL = 0.75; // a rise of this much half a metre ahead is a rock face, not a slope

/**
 * One step on the terrain. s = { vy, climbing }, kept between calls; f = feet (mutated). Walk up slopes, push into a
 * rock face to climb it, fall (gently) off edges.
 */
export function terrainStep(s, f, vx, vz, dt) {
  const speed = Math.hypot(vx, vz);
  if (speed > 0.01) {
    const ux = vx / speed, uz = vz / speed, step = speed * dt;
    const nx = f.x + vx * dt, nz = f.z + vz * dt;
    if (floorAt(f.x + ux * 0.5, f.z + uz * 0.5) - f.y > WALL) {
      s.climbing = true;
      s.vy = 0;
      f.y += CLIMB * dt;
      if (floorAt(f.x + ux * Math.max(step, 0.08), f.z + uz * Math.max(step, 0.08)) <= f.y + 0.35) { f.x = nx; f.z = nz; }
    } else {
      s.climbing = false;
      f.x = nx; f.z = nz;
    }
  }
  const h = floorAt(f.x, f.z);
  if (s.climbing) {
    if (h > f.y && h - f.y < 0.6) f.y = h;
    s.onFloor = false;
    return;
  }
  if (h >= f.y || (f.y - h < 0.7 && s.vy <= 0)) { f.y = h; s.vy = 0; s.onFloor = true; return; }
  s.vy = Math.max(-13, s.vy - 20 * dt);
  f.y = Math.max(h, f.y + s.vy * dt);
  s.onFloor = f.y <= h;
  if (s.onFloor) s.vy = 0;
}

/** What the HUD calls where you are. */
export function regionName(x, z) {
  const d = north(z);
  if (Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 60) return 'The Summit';
  if (d > 1300) return 'The Mountain';
  if (d > 1170) return 'The Highlands';
  if (d > 670) return canyonCut(x, z) > 0.5 ? 'The Canyon Floor' : 'The Canyon Rim';
  if (riverDist(x, z) < 45) return 'The Black River';
  if (d > 520) return 'The Far Bank';
  return 'The Northern Hills';
}
