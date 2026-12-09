// The doctor, built in code: a tall man in a long blue-teal trench coat, fedora and dark glasses, carrying a briefcase.
// A jointed figure (hips, spine, neck, arms, legs) posed by two code animations, 'Idle' and 'Walk With Case',
// behind a small mixer with the same calls prison.js makes on a three.js AnimationMixer.
import * as THREE from 'three';
import { box, cyl, ball, lathe, paint, merge, place } from './kit.js';

const COAT = '#2f5d66', COAT_DARK = '#244a52', SKIN = '#c99a7e', TROUSERS = '#1e2124', SHOE = '#4a2e1c', HAT = '#2a2d2e', BAND = '#141516', CASE = '#3b2617', METAL = '#a39c86';

function part(geos, material) {
  const m = new THREE.Mesh(merge(geos), material);
  m.castShadow = true;
  return m;
}
function joint(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function buildDoctor() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08 });
  const root = new THREE.Group();
  const hips = joint(root, 0, 1.0, 0);
  // the coat's skirt hangs from the hips, flaring to just below the knee, open a little at the front
  const skirt = lathe([[0.2, 0.02], [0.215, -0.12], [0.25, -0.4], [0.29, -0.62], [0.3, -0.64]], 18);
  skirt.scale(1, 1, 0.78);
  hips.add(part([paint(skirt, COAT), paint(box(0.42, 0.09, 0.3, 0, -0.02, 0), COAT_DARK)], mat));
  const spine = joint(hips, 0, 0.04, 0);
  const chest = [
    paint(place(lathe([[0.19, 0], [0.205, 0.16], [0.235, 0.36], [0.22, 0.48], [0.12, 0.56], [0.0, 0.57]], 16), 0, 0, 0, 0, 0, 0, 1, 1, 0.66), COAT),
    paint(box(0.43, 0.06, 0.3, 0, 0.05, 0), BAND),                        // belt
    paint(box(0.08, 0.06, 0.02, 0.03, 0.05, 0.155), METAL),               // buckle
    paint(box(0.05, 0.36, 0.02, -0.02, 0.27, 0.15, 0, 0, 0.05), COAT_DARK), // the overlap of the coat front
    paint(place(new THREE.ConeGeometry(0.16, 0.2, 4, 1, true), 0.09, 0.47, 0.11, 0.4, 0, -0.5), COAT_DARK), // lapels
    paint(place(new THREE.ConeGeometry(0.16, 0.2, 4, 1, true), -0.09, 0.47, 0.11, 0.4, 0, 0.5), COAT_DARK),
    paint(cyl(0.12, 0.14, 0.12, 12, 0, 0.53, -0.01), COAT), // the turned-up collar
  ];
  for (const s of [-1, 1]) for (const y of [0.17, 0.3]) chest.push(paint(ball(0.014, s * 0.08, y, 0.152, 6, 4), BAND));
  spine.add(part(chest, mat));
  const neck = joint(spine, 0, 0.56, 0);
  const face = [
    paint(cyl(0.05, 0.055, 0.1, 10, 0, 0.04, 0), SKIN),
    paint(place(new THREE.SphereGeometry(0.105, 14, 10), 0, 0.17, 0.005, 0, 0, 0, 0.9, 1.12, 1), SKIN),
    paint(box(0.03, 0.05, 0.04, 0, 0.16, 0.1), SKIN),                        // nose
    paint(box(0.19, 0.045, 0.02, 0, 0.19, 0.096), '#0b0c0d'),                // dark glasses
    paint(box(0.01, 0.01, 0.12, 0.095, 0.19, 0.04), '#0b0c0d'), paint(box(0.01, 0.01, 0.12, -0.095, 0.19, 0.04), '#0b0c0d'),
    paint(box(0.07, 0.012, 0.01, 0, 0.11, 0.098), '#7a4e3e'),                // mouth
    paint(place(lathe([[0, 0.0], [0.19, 0.0], [0.2, 0.012], [0.12, 0.018], [0.105, 0.12], [0.09, 0.15], [0.0, 0.14]], 18), 0, 0.235, 0, 0, 0, 0, 1, 1, 0.92), HAT),
    paint(cyl(0.112, 0.112, 0.035, 18, 0, 0.27, 0), BAND),                 // hat band
  ];
  neck.add(part(face, mat));
  const limbs = {};
  for (const s of [-1, 1]) {
    const sh = joint(spine, s * 0.21, 0.47, 0);
    sh.add(part([paint(ball(0.075, 0, 0, 0, 10, 8), COAT), paint(cyl(0.07, 0.06, 0.32, 10, 0, -0.17, 0), COAT)], mat));
    const el = joint(sh, 0, -0.32, 0);
    const fore = [paint(cyl(0.06, 0.065, 0.27, 10, 0, -0.13, 0), COAT), paint(cyl(0.068, 0.068, 0.05, 10, 0, -0.26, 0), COAT_DARK),
      paint(place(new THREE.SphereGeometry(0.045, 8, 6), 0, -0.32, 0, 0, 0, 0, 0.8, 1.25, 1), SKIN)];
    el.add(part(fore, mat));
    const hand = joint(el, 0, -0.33, 0);
    if (s < 0) { // the right hand (he faces +z, so his right is -x) carries the briefcase
      hand.add(part([
        paint(box(0.11, 0.3, 0.42, 0, -0.2, 0.02), CASE), paint(box(0.115, 0.012, 0.425, 0, -0.07, 0.02), '#2a1a10'),
        paint(box(0.03, 0.03, 0.14, 0, -0.03, 0.02), CASE), paint(box(0.12, 0.03, 0.04, 0, -0.06, -0.08), METAL), paint(box(0.12, 0.03, 0.04, 0, -0.06, 0.12), METAL),
      ], mat));
    }
    const hip = joint(hips, s * 0.1, -0.04, 0);
    hip.add(part([paint(cyl(0.085, 0.07, 0.44, 10, 0, -0.22, 0), TROUSERS)], mat));
    const knee = joint(hip, 0, -0.45, 0);
    const foot = [paint(cyl(0.065, 0.05, 0.44, 10, 0, -0.22, 0), TROUSERS),
      paint(place(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0, -0.47, 0.06, 0, 0, 0, 1, 0.9, 2.1), SHOE),
      paint(box(0.11, 0.025, 0.26, 0, -0.485, 0.05), '#2b1a10')];
    knee.add(part(foot, mat));
    limbs[s] = { sh, el, hand, hip, knee };
  }
  return { root, mat, rig: { hips, spine, neck, limbs } };
}

// ---- the two animations, as poses over time
const R = -1, L = 1; // his right side is -x
function idle(t) {
  const breath = Math.sin(t * 1.7) * 0.02, sway = Math.sin(t * 0.55) * 0.03;
  const look = Math.sin(t * 0.37) * 0.35 * Math.max(0, Math.sin(t * 0.21 + 1));
  return {
    bob: 0, hips: [0, sway * 0.5, sway], spine: [breath, 0, -sway * 0.6], neck: [0.05 + Math.sin(t * 0.6) * 0.03, look, 0],
    [R]: { sh: [0.05, 0, -0.08], el: [-0.12, 0, 0], hip: [0, 0, -0.04], knee: [0.02, 0, 0] },
    [L]: { sh: [0.02 + breath, 0, 0.1], el: [-0.2, 0, 0], hip: [0, 0, 0.05], knee: [0.06 + Math.max(0, sway) * 2, 0, 0] },
  };
}
function walk(t) {
  const p = (t / 1.07) * Math.PI * 2, s = Math.sin(p), c = Math.cos(p);
  const bend = (ph) => Math.max(0, Math.sin(ph)) * 0.9 + 0.08;
  return {
    bob: Math.abs(c) * 0.035 - 0.02, hips: [0, s * 0.12, c * 0.03], spine: [0.06, -s * 0.1, -c * 0.02], neck: [0.02, s * 0.06, 0],
    [R]: { sh: [-s * 0.12, 0, -0.14], el: [-0.08, 0, 0], hip: [-s * 0.42, 0, -0.02], knee: [bend(p - 1.4), 0, 0] },
    [L]: { sh: [s * 0.45, 0, 0.07], el: [-0.25 - Math.max(0, s) * 0.3, 0, 0], hip: [s * 0.42, 0, 0.02], knee: [bend(p + Math.PI - 1.4), 0, 0] },
  };
}

/** A clip action with the bits of the three.js AnimationAction interface prison.js uses. */
class Action {
  constructor(pose, duration) { this.pose = pose; this.duration = duration; this.time = 0; this.weight = 0; this.target = 0; this.rate = 0; this.on = false; }
  reset() { this.time = 0; return this; }
  setEffectiveWeight(w) { this.weight = w; this.target = w; return this; }
  fadeIn(s) { this.weight = 0; this.target = 1; this.rate = 1 / s; return this; }
  fadeOut(s) { this.target = 0; this.rate = this.weight / s; return this; }
  play() { this.on = true; if (!this.rate) this.target = this.weight || 1, this.weight = this.target; return this; }
  getClip() { return { duration: this.duration }; }
}

/** The doctor, with a mixer: `{ root, mixer, idle, walk }`; mixer.update(dt) advances and poses him. */
export function makeDoctor() {
  const { root, mat, rig } = buildDoctor();
  const idleA = new Action(idle, 8.8), walkA = new Action(walk, 1.07);
  const acts = [idleA, walkA];
  const set = (o, a, k) => { o.rotation.x += a[0] * k; o.rotation.y += a[1] * k; o.rotation.z += a[2] * k; };
  const mixer = {
    update(dt) {
      let sum = 0;
      for (const a of acts) {
        if (!a.on) continue;
        a.time = (a.time + dt) % a.duration;
        if (a.weight !== a.target) {
          const step = (a.rate || 4) * dt;
          a.weight = a.weight < a.target ? Math.min(a.target, a.weight + step) : Math.max(a.target, a.weight - step);
          if (a.weight === 0 && a.target === 0) a.on = false;
        }
        sum += a.weight;
      }
      const joints = [rig.hips, rig.spine, rig.neck, ...[R, L].flatMap((s) => Object.values(rig.limbs[s]))];
      for (const j of joints) j.rotation.set(0, 0, 0);
      let bob = 0;
      if (sum > 0) for (const a of acts) {
        if (!a.on || !a.weight) continue;
        const k = a.weight / sum, P = a.pose(a.time);
        bob += P.bob * k;
        set(rig.hips, P.hips, k); set(rig.spine, P.spine, k); set(rig.neck, P.neck, k);
        for (const s of [R, L]) for (const n of ['sh', 'el', 'hip', 'knee']) set(rig.limbs[s][n], P[s][n], k);
      }
      rig.hips.position.y = 1.0 + bob;
    },
  };
  mixer.update(0);
  return { root, mixer, idle: idleA, walk: walkA, material: mat };
}
