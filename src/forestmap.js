// The road out of the city, and the endless jungle and swamps all round the city, as functions of (x, z): nothing is stored, so it goes on forever in every direction.
// The road leaves by the street you start on (x = 37), runs south and wanders; the forest closes in and wet swamps open up the further you follow it.
import { PITCH, EDGE } from './lots.js';

export const ROAD_X = PITCH / 2;       // the street it grows out of
export const ROAD_HALF = 4;            // 8 m wide
export const FOREST_HALF = 62;         // (old) half-width of the forest strip along the road; the jungle is now endless on every side

export const NORTH = -EDGE - 20;      // beyond this the hills, river and mountain take over (terrain.js)
export const CLEARINGS = [];           // { x, z, r }: nothing grows or floods here (the watchtowers)
export const cleared = (x, z, m = 0) => CLEARINGS.some((c) => Math.abs(x - c.x) < c.r + m && Math.abs(z - c.z) < c.r + m);

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// every city has its own road: three waves with their own phases
const WAVES = [[14, 64], [6, 29], [28, 230]];
let PH = [0, 1, 2], SW = 0;
export const roadPhases = () => PH;
export function setForestSeed(seed) {
  const f = (k) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  PH = [f(1) * 6.283, f(2) * 6.283, f(3) * 6.283];
  SW = f(4) * 100;
}
/** The shader draws the same road: keep this in step with roadX / roadSlope below. */
export const ROAD_GLSL = `
  uniform vec3 roadPh;
  float roadX(float z) {
    float s = z - ${EDGE.toFixed(1)}, k = smoothstep(0.0, 70.0, s);
    return ${ROAD_X.toFixed(1)} + k * (${WAVES[0][0].toFixed(1)} * sin(s / ${WAVES[0][1].toFixed(1)} + roadPh.x) + ${WAVES[1][0].toFixed(1)} * sin(s / ${WAVES[1][1].toFixed(1)} + roadPh.y) + ${WAVES[2][0].toFixed(1)} * sin(s / ${WAVES[2][1].toFixed(1)} + roadPh.z));
  }
  float roadSlope(float z) {
    float s = z - ${EDGE.toFixed(1)}, t = clamp(s / 70.0, 0.0, 1.0), k = t * t * (3.0 - 2.0 * t), dk = (6.0 * t - 6.0 * t * t) / 70.0 * step(0.0, s) * step(s, 70.0);
    float sum = ${WAVES[0][0].toFixed(1)} * sin(s / ${WAVES[0][1].toFixed(1)} + roadPh.x) + ${WAVES[1][0].toFixed(1)} * sin(s / ${WAVES[1][1].toFixed(1)} + roadPh.y) + ${WAVES[2][0].toFixed(1)} * sin(s / ${WAVES[2][1].toFixed(1)} + roadPh.z);
    float d = ${(WAVES[0][0] / WAVES[0][1]).toFixed(5)} * cos(s / ${WAVES[0][1].toFixed(1)} + roadPh.x) + ${(WAVES[1][0] / WAVES[1][1]).toFixed(5)} * cos(s / ${WAVES[1][1].toFixed(1)} + roadPh.y) + ${(WAVES[2][0] / WAVES[2][1]).toFixed(5)} * cos(s / ${WAVES[2][1].toFixed(1)} + roadPh.z);
    return dk * sum + k * d;
  }`;

/** Metres outside the city's square (negative inside). */
export const beyond = (x, z) => Math.max(Math.abs(x), Math.abs(z)) - EDGE;
/** How deep into the jungle a point is: 0 at the city's edge, 1 900 m out and beyond. */
export const depth = (x, z) => Math.min(1, Math.max(0, beyond(x, z) / 900));
/** Sideways distance from the road's middle line (the road only exists south of the city). */
export const roadDist = (x, z) => (z > EDGE - 6 ? Math.abs(x - roadX(z)) : 1e9);

/** The road's middle line. */
export function roadX(z) {
  const s = z - EDGE, k = smooth(0, 70, s);
  return ROAD_X + k * (WAVES[0][0] * Math.sin(s / WAVES[0][1] + PH[0]) + WAVES[1][0] * Math.sin(s / WAVES[1][1] + PH[1]) + WAVES[2][0] * Math.sin(s / WAVES[2][1] + PH[2]));
}
/** Which way it runs: the angle to turn something that points along +z (its right-hand side is then (cos, -sin)). */
export const roadYaw = (z) => Math.atan2((roadX(z + 1) - roadX(z - 1)) / 2, 1);

const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const vnoise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

/** Standing water, 0 (dry) to 1 (deep). The road itself is always a dry causeway. */
export function swampAt(x, z) {
  const out = beyond(x, z);
  if (out < 50 || z < NORTH || cleared(x, z, 5)) return 0;
  const d = roadDist(x, z), g = SW;
  const n = vnoise(x / 52 + g, z / 52) * 0.58 + vnoise(x / 18, z / 18 + g) * 0.28 + vnoise(x / 6.5, z / 6.5) * 0.14;
  return smooth(0.57, 0.7, n) * smooth(ROAD_HALF + 2.5, ROAD_HALF + 9, d) * smooth(50, 170, out);
}

/** Grass density out here (the same numbers the blades and the ground shader read). */
export function forestGrass(x, z) {
  const out = beyond(x, z);
  if (out <= -6 || z < NORTH || cleared(x, z, -3)) return 0;
  const t = depth(x, z), off = roadDist(x, z);
  const n = vnoise(x / 6, z / 6) * 0.6 + vnoise(x / 1.7, z / 1.7) * 0.4;
  if (off < ROAD_HALF - 0.4) return Math.max(0, (n - 0.55) * 1.4 * (0.3 + t) + (off > ROAD_HALF - 1.4 ? 0.12 * t : 0)); // the carriageway: tufts in the cracks
  const edgeIn = smooth(-6, 18, out); // the city's pavement gives way
  const dry = 1 - smooth(0.04, 0.3, swampAt(x, z));
  return Math.min(1, (0.7 + 0.3 * t + (n - 0.5) * 0.4) * edgeIn + (off < ROAD_HALF + 2 ? 0.1 : 0)) * dry;
}
