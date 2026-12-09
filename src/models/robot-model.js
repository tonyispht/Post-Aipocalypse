// The sphere bot, built in code. Closed, it is a ball of twelve curved metal petals (six above the equator, six below)
// round a red-eyed core. The lower petals unfold on square struts into six legs; the upper six lift as a dome or open
// on their struts like a flower. Every pose is computed here: the clips below have the names and lengths robot.js
// expects, and a small mixer blends them the way it blends three.js animation actions.
import * as THREE from 'three';
import { FRIENDLY } from '../shared.js';
import { box, cyl, ball, ring, paint, merge, canvasTexture, grime, reseed, place } from './kit.js';

export const R = 0.665;
const T = 0.045;                  // shell thickness
const DELTA = 0.6;                // the angle from a petal's middle to its tip
const UP_POLAR = Math.PI / 4, LO_POLAR = (3 * Math.PI) / 4;
const AZ = Array.from({ length: 6 }, (_, k) => (k + 0.5) * (Math.PI / 3)); // petal middles, all round

const dir = (az, pol, r) => [r * Math.sin(pol) * Math.sin(az), r * Math.cos(pol), r * Math.sin(pol) * Math.cos(az)];

/** One band of a petal: a curved slab of shell between two azimuths and two polar angles, with its edges closed. */
function shell(a0, a1, p0, p1, r1 = R, r0 = R - T, na = 8, np = 5) {
  const pos = [], uv = [];
  const quad = (a, b, c, d) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  const P = (i, j, r) => dir(a0 + ((a1 - a0) * i) / na, p0 + ((p1 - p0) * j) / np, r);
  for (let i = 0; i < na; i++) for (let j = 0; j < np; j++) {
    quad(P(i, j, r1), P(i, j + 1, r1), P(i + 1, j + 1, r1), P(i + 1, j, r1)); // outside
    quad(P(i, j, r0), P(i + 1, j, r0), P(i + 1, j + 1, r0), P(i, j + 1, r0)); // inside
  }
  for (let i = 0; i < na; i++) { // edges along the polar ends
    quad(P(i, 0, r0), P(i, 0, r1), P(i + 1, 0, r1), P(i + 1, 0, r0));
    quad(P(i, np, r1), P(i, np, r0), P(i + 1, np, r0), P(i + 1, np, r1));
  }
  for (let j = 0; j < np; j++) {
    quad(P(0, j, r1), P(0, j, r0), P(0, j + 1, r0), P(0, j + 1, r1));
    quad(P(na, j, r0), P(na, j, r1), P(na, j + 1, r1), P(na, j + 1, r0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = (Math.atan2(pos[i * 3], pos[i * 3 + 2]) + Math.PI) * 0.9; uv[i * 2 + 1] = pos[i * 3 + 1] * 1.4; }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** A petal at azimuth 0, upper or lower, in ball coordinates: three bands with grooves between, a rib and a bolt hole. */
function petal(upper) {
  const w = Math.PI / 6 - 0.03, gap = 0.012;
  const [pa, pb] = upper ? [0.2, Math.PI / 2 - 0.012] : [Math.PI / 2 + 0.012, Math.PI - 0.2];
  const parts = [];
  const cuts = [0, 0.36, 0.7, 1];
  for (let b = 0; b < 3; b++) {
    const p0 = pa + (pb - pa) * cuts[b] + (b ? gap : 0), p1 = pa + (pb - pa) * cuts[b + 1] - (b < 2 ? gap : 0);
    parts.push(paint(shell(-w, w, p0, p1), b === 1 ? '#76797c' : '#707376'));
  }
  // the grooves show the dark inside
  for (const c of [0.36, 0.7]) { const p = pa + (pb - pa) * c; parts.push(paint(shell(-w, w, p - gap, p + gap, R - 0.01, R - T + 0.005, 8, 1), '#1c1e1f')); }
  // a bolt hole near the tip, and a thin raised rib down the middle
  const tip = upper ? pa + 0.22 : pb - 0.22;
  parts.push(paint(shell(-0.05, 0.05, tip - 0.05, tip + 0.05, R + 0.004, R - 0.002, 3, 3), '#151617'));
  parts.push(paint(shell(-0.012, 0.012, pa + 0.08, pb - 0.08, R + 0.008, R - 0.002, 1, 6), '#94989b'));
  const g = merge(parts);
  g.rotateX(-(upper ? UP_POLAR : LO_POLAR)); // into the frame of its strut, which points along +Y
  return g;
}

function strut() {
  // square, fluted: a box with a groove on each face, and a hex knuckle at the core end
  const parts = [paint(box(0.06, 1, 0.06), '#3b3e40')];
  for (const [x, z] of [[0.031, 0], [-0.031, 0], [0, 0.031], [0, -0.031]]) parts.push(paint(box(Math.abs(z) ? 0.014 : 0.004, 1, Math.abs(x) ? 0.014 : 0.004, x, 0, z), '#1d1f20'));
  return merge(parts);
}

function core() {
  const parts = [
    paint(new THREE.SphereGeometry(0.27, 16, 12), '#3c3f42'),
    paint(ring(0.272, 0.012, 0, 0.09, 0, Math.PI / 2, 0, 0, 24), '#202223'), paint(ring(0.272, 0.012, 0, -0.09, 0, Math.PI / 2, 0, 0, 24), '#202223'),
    paint(cyl(0.07, 0.09, 0.14, 8, 0, 0.32, 0), '#2c2e30'),         // neck
    paint(cyl(0.11, 0.11, 0.03, 12, 0, 0.27, 0), '#26282a'),
    paint(cyl(0.07, 0.07, 0.24, 8, 0, -0.33, 0), '#2c2e30'),         // the stem down to the bottom hub
    paint(cyl(0.14, 0.12, 0.05, 16, 0, -0.45, 0), '#4c5053'),        // bottom hub
  ];
  // the ribbed ball on top of the neck
  parts.push(paint(new THREE.SphereGeometry(0.085, 12, 8).translate(0, 0.44, 0), '#46494c'));
  for (let i = 0; i < 4; i++) parts.push(paint(ring(0.086, 0.008, 0, 0, 0, 0, (i * Math.PI) / 4, 0, 16).translate(0, 0.44, 0), '#25272a'));
  // hex knuckles where the struts join
  for (const az of AZ) for (const pol of [UP_POLAR + 0.35, LO_POLAR - 0.35]) {
    const g = new THREE.CylinderGeometry(0.05, 0.05, 0.07, 6);
    g.rotateX(pol); g.rotateY(az);
    const [x, y, z] = dir(az, pol, 0.27);
    parts.push(paint(g.translate(x, y, z), '#55595c'));
  }
  return merge(parts);
}

function eyes() {
  // a ring of small square red lights round the core, and a bigger lens at the front
  const parts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, g = box(0.05, 0.05, 0.02);
    g.translate(0, 0, 0.272); g.rotateY(a);
    parts.push(g);
  }
  parts.push(place(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16), 0, 0.02, 0.27, Math.PI / 2, 0, 0));
  return merge(parts.map((g) => paint(g, '#ff2a10')));
}

function shellTexture() {
  reseed(7);
  return canvasTexture(256, 256, (g) => grime(g, 256, 256, { base: 215, spread: 60, stains: 90, scratches: 120 }), { repeat: true });
}

// ---- poses: a pose is a flat list of numbers, so clips blend by simple weighted sums
// [0] core height, [1] dome lift, [2] core yaw, [3] core pitch, then for each of the 12 petals (6 upper, 6 lower):
// azimuth offset, tilt (away from closed), extension along its strut
const N = 4 + 12 * 3;
const closed = () => { const p = new Float32Array(N); p[0] = R; return p; };
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; };

/** Point leg k's tip at a foot position (body coordinates, ground at y = 0) from a core at height h. */
function leg(p, k, h, fx, fy, fz) {
  const vx = fx, vy = fy - h, vz = fz, d = Math.hypot(vx, vy, vz);
  const az = Math.atan2(vx, vz), pol = Math.acos(vy / d) - DELTA;
  let off = az - AZ[k]; off = Math.atan2(Math.sin(off), Math.cos(off));
  const i = 4 + (6 + k) * 3;
  p[i] = off; p[i + 1] = pol - LO_POLAR; p[i + 2] = Math.max(0, d - R);
}
function upper(p, k, off, tilt, ext) { const i = 4 + k * 3; p[i] = off; p[i + 1] = tilt; p[i + 2] = ext; }

/** Standing on six legs, feet at radius F, with optional per-leg offsets (dz forward, lift). */
function stand(h, lift, F = 0.88, gait = null) {
  const p = closed();
  p[0] = h; p[1] = lift;
  for (let k = 0; k < 6; k++) {
    const [dz, up] = gait ? gait(k) : [0, 0];
    leg(p, k, h, Math.sin(AZ[k]) * F, up, Math.cos(AZ[k]) * F + dz);
  }
  return p;
}
/** a tripod gait: legs 0, 2, 4 together and 1, 3, 5 together; phase 0..1, stride S, step height H */
const tripod = (phase, S, H) => (k) => {
  const f = (phase + (k % 2) * 0.5) % 1;
  if (f < 0.5) return [S / 2 - (S * f) / 0.5, 0];                 // planted, sliding back
  const s = (f - 0.5) / 0.5;
  return [-S / 2 + S * smooth(s, 0, 1), Math.sin(s * Math.PI) * H]; // swinging forward through the air
};
function flower(p, t, amount, wave = 1) {
  for (let k = 0; k < 6; k++) {
    const w = Math.sin(t * 1.3 + k * 1.7) * 0.25 * wave, v = Math.sin(t * 0.9 + k * 2.3) * 0.2 * wave;
    upper(p, k, v * 0.6 * amount, (0.3 + w * 1.6) * amount, (0.85 + v * 1.5) * amount);
  }
  return p;
}

function unfoldThen(t, from, to, target) { return mix(closed(), target, smooth(t, from, to)); }

function makeClips() {
  const clip = (name, duration, pose) => ({ name, duration, pose });
  const ROLL = clip('01_Sphere_bot_Roll', 14.13, () => closed());

  const gaitClip = (name, duration, up, back, fold, speed, h, lift, H) => {
    const cycles = Math.max(1, Math.round((back - up) / (h > 1.2 ? 1.667 : 0.6)));
    const period = (back - up) / cycles, S = speed * period * 0.5;
    return clip(name, duration, (t) => {
      if (t < up) return unfoldThen(t, 0.1, up, stand(h, lift));
      if (t < back) return stand(h, lift, 0.88, tripod(((t - up) / period) % 1, S, H));
      const settle = stand(h, lift);
      if (t < fold) return settle;
      return mix(settle, closed(), smooth(t, fold, duration - 0.05));
    });
  };
  const WALK = gaitClip('05_Sphere_bot_WalkCycle', 9.63, 1.633, 3.3, 8.6, 0.5, 1.2, 0.5, 0.16);
  const RUN = gaitClip('02_Sphere_bot_Run_Cycle', 7.88, 1.433, 5.6, 6.95, 2.06, 1.08, 0.4, 0.22);

  const OPEN = clip('03_Sphere_bot_Open', 19.96, (t) => {
    const p = stand(1.3, 0.12 * smooth(t, 1, 2.5));
    p[2] = Math.sin(t * 0.6) * 0.9 * smooth(t, 3, 5) * (1 - smooth(t, 15, 16)); // looking about
    p[3] = Math.sin(t * 0.43) * 0.15 * smooth(t, 3, 5) * (1 - smooth(t, 15, 16));
    flower(p, t, smooth(t, 1.8, 3.8) * (1 - smooth(t, 16.4, 18.4)), smooth(t, 3.5, 5));
    if (t < 2) return mix(closed(), p, smooth(t, 0.1, 1.9));
    if (t > 18.2) return mix(p, closed(), smooth(t, 18.2, 19.9));
    return p;
  });
  const SWEEP = clip('04_Sphere_bot_Attack', 8.33, (t) => {
    const p = stand(1.22, 0);
    const amount = smooth(t, 0.9, 1.8) * (1 - smooth(t, 6.2, 7.2));
    const spin = (Math.PI / 3) * 6 * smooth(t, 1.5, 6.6); // a whole turn and back to a petal's place
    for (let k = 0; k < 6; k++) upper(p, k, spin, (1.45 + Math.sin(t * 7 + k) * 0.25) * amount, (1.0 + Math.sin(t * 5 + k * 2) * 0.2) * amount);
    p[2] = -spin * 0.3 * amount;
    if (t < 1) return mix(closed(), p, smooth(t, 0.05, 0.95));
    if (t > 7.1) return mix(p, closed(), smooth(t, 7.1, 8.25));
    return p;
  });
  // two hops: crouch, spring, fly, land (the eye dips below 1 m on each landing), the second one opening in the air
  const hop = (t, a, b, peak) => (t > a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) * peak : 0);
  const JUMP = clip('07_Sphere_bot_Jump', 7.04, (t) => {
    const air = hop(t, 1.1, 2.5, 3.6) + hop(t, 3.3, 5.0, 5.2);
    const crouch = Math.max(0, 1 - Math.abs(t - 1.0) / 0.25) + Math.max(0, 1 - Math.abs(t - 2.55) / 0.25) * 0.9
      + Math.max(0, 1 - Math.abs(t - 3.2) / 0.25) + Math.max(0, 1 - Math.abs(t - 5.05) / 0.3);
    const h = 1.25 - crouch * 0.5 + air;
    const p = stand(1.25, 0.15);
    const tuck = Math.min(1, air / 0.8);
    // in the air the legs hang and gather in under it
    for (let k = 0; k < 6; k++) leg(p, k, h, Math.sin(AZ[k]) * (0.95 - tuck * 0.35), Math.max(0, h - 1.15 - tuck * 0.25), Math.cos(AZ[k]) * (0.95 - tuck * 0.35));
    p[0] = h;
    flower(p, t, hop(t, 3.3, 5.0, 1) ** 0.6, 0.6);
    if (t < 0.7) return mix(closed(), p, smooth(t, 0.05, 0.7));
    if (t > 5.4) return mix(p, closed(), smooth(t, 5.4, 6.95));
    return p;
  });
  return [ROLL, RUN, OPEN, SWEEP, WALK, JUMP];
}

export function buildSphereBot() {
  const map = shellTexture();
  const metal = new THREE.MeshStandardMaterial({ name: 'Metal', vertexColors: true, map, roughness: 0.62, metalness: 0.45, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ name: 'Joints', vertexColors: true, roughness: 0.5, metalness: 0.8 });
  const glow = new THREE.MeshStandardMaterial({ name: 'Material_002', color: FRIENDLY ? '#03303a' : '#3a0703', emissive: FRIENDLY ? '#22d4ff' : '#ff2a10', emissiveIntensity: 0.1, roughness: 0.3, metalness: 0.2 });

  const root = new THREE.Group();
  const coreG = new THREE.Group(), dome = new THREE.Group(), lower = new THREE.Group();
  root.add(coreG, dome, lower);
  coreG.add(new THREE.Mesh(core(), dark));
  const eye = new THREE.Mesh(eyes(), glow);
  coreG.add(eye);
  // the top hub belongs to the dome
  dome.add(new THREE.Mesh(merge([paint(cyl(0.13, 0.15, 0.05, 16, 0, R - 0.02, 0), '#4c5053'), paint(cyl(0.05, 0.05, 0.06, 8, 0, R + 0.02, 0), '#2a2c2e')]), metal));

  const petalGeo = [petal(true), petal(false)], strutGeo = strut();
  const arms = [];
  for (let k = 0; k < 12; k++) {
    const up = k < 6, az = new THREE.Group(), tilt = new THREE.Group(), slide = new THREE.Group();
    az.rotation.y = AZ[k % 6];
    tilt.rotation.x = up ? UP_POLAR : LO_POLAR;
    az.add(tilt); tilt.add(slide);
    slide.add(new THREE.Mesh(petalGeo[up ? 0 : 1], metal));
    const s = new THREE.Mesh(strutGeo, dark);
    tilt.add(s);
    (up ? dome : lower).add(az);
    arms.push({ az, tilt, slide, strut: s, a: AZ[k % 6], base: up ? UP_POLAR : LO_POLAR });
  }
  for (const m of root.children) m.traverse?.((o) => { if (o.isMesh) o.castShadow = true; });

  function apply(p) {
    coreG.position.y = lower.position.y = p[0];
    dome.position.y = p[0] + p[1];
    coreG.rotation.set(p[3], p[2], 0, 'YXZ');
    for (let k = 0; k < 12; k++) {
      const i = 4 + k * 3, A = arms[k];
      A.az.rotation.y = A.a + p[i];
      A.tilt.rotation.x = A.base + p[i + 1];
      A.slide.position.y = p[i + 2];
      const len = Math.max(0.05, R - T - 0.27 + p[i + 2]);
      A.strut.scale.y = len;
      A.strut.position.y = 0.27 + len / 2;
    }
  }

  // ---- a mixer with the parts of three.js's AnimationMixer and AnimationAction robot.js uses
  const clips = makeClips(), actions = [];
  const mixer = {
    clipAction(clip) {
      const a = { clip, time: 0, weight: 0, play() { return this; }, getClip() { return clip; } };
      actions.push(a);
      return a;
    },
    update() {
      let sum = 0;
      const out = new Float32Array(N);
      for (const a of actions) {
        if (a.weight <= 0) continue;
        const p = a.clip.pose(Math.min(a.time, a.clip.duration));
        for (let i = 0; i < N; i++) out[i] += p[i] * a.weight;
        sum += a.weight;
      }
      if (sum > 0) { for (let i = 0; i < N; i++) out[i] /= sum; apply(out); } else apply(closed());
    },
  };
  apply(closed());
  return { root, mixer, clips, eye, materials: [metal, dark, glow] };
}
