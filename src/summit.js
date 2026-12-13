// The source of the signal: an old AI brain hanging in glowing liquid on the mountain top, and the switch that feeds it.
import * as THREE from 'three';
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { Cards, GREENS, TILE } from './leaf.js';
import { leafMesh } from './materials.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tint } from './greens.js';
import { SUMMIT } from './terrain.js';

export const SWITCH = { x: SUMMIT.x, z: SUMMIT.z + 6.2 };
export const TANK_R = 2.1;

/** Two folded hemispheres and a stem. */
function brainGeometry() {
  const half = (side) => {
    const g = new THREE.SphereGeometry(1, 96, 72);
    const p = g.attributes.position, v = new THREE.Vector3(), c = [];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // winding ridges: warped waves, pinched into narrow grooves
      const w = Math.sin(v.x * 7 + Math.sin(v.y * 9 + v.z * 4) * 1.8) + Math.sin(v.y * 8 + Math.sin(v.z * 11) * 1.6) + Math.sin(v.z * 9 + Math.sin(v.x * 8) * 1.7);
      const groove = Math.min(1, Math.abs(w) * 1.3);
      const k = 0.88 + 0.12 * groove;
      v.multiplyScalar(k);
      v.x = v.x * 0.55; if (v.x * side < 0) v.x *= 0.12; // flat where the halves meet
      v.y *= v.y < 0 ? 0.6 : 0.82;
      v.z *= 1.18;
      p.setXYZ(i, v.x + side * 0.1, v.y, v.z);
      const shade = 0.35 + 0.65 * groove;
      c.push(0.62 * shade, 0.3 * shade, 0.34 * shade);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  };
  const stem = tint(new THREE.CylinderGeometry(0.17, 0.09, 0.8, 12).rotateX(-0.35).translate(0, -0.72, -0.2), '#7a4a4c').toNonIndexed();
  return mergeGeometries([half(1).toNonIndexed(), half(-1).toNonIndexed(), stem]);
}

export function makeSummit(root, dot, leaves) {
  const group = new THREE.Group();
  group.position.set(SUMMIT.x, SUMMIT.y, SUMMIT.z);
  root.add(group);
  const disposables = [];
  const mat = (m) => { disposables.push(m); return m; };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { disposables.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); group.add(o); return o; };
  const stone = mat(new THREE.MeshLambertMaterial({ color: '#4c5054' }));
  const metal = mat(new THREE.MeshStandardMaterial({ color: '#59646a', metalness: 0.8, roughness: 0.38 }));
  const dark = mat(new THREE.MeshStandardMaterial({ color: '#14181b', metalness: 0.5, roughness: 0.6 }));

  mesh(new THREE.CylinderGeometry(9, 9.6, 0.3, 48), stone, 0, 0.0, 0);
  // the ring of pylons and the hoop they carry
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * Math.PI * 2, x = Math.cos(a) * 8.2, z = Math.sin(a) * 8.2;
    mesh(new THREE.BoxGeometry(0.55, 6.4, 0.55), metal, x, 3.2, z).rotation.y = -a;
    mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mat(new THREE.MeshBasicMaterial({ color: '#40f0ff' })), x, 6.55, z);
  }
  mesh(new THREE.TorusGeometry(8.2, 0.13, 8, 64), metal, 0, 6.2, 0).rotation.x = Math.PI / 2;
  // the mountain has been taking it back: ivy up the pylons, along the hoop, and over the edge of the slab
  const rng = makeRng(SUMMIT.y, 'summit-ivy'), cards = new Cards();
  const leaf = (x, y, z, ny, size) => { const c = rng.pick(GREENS), sh = rng.range(0.8, 1.2); cards.add(x, y, z, rng.range(-1, 1), ny, rng.range(-1, 1), size, size, rng() * 6.283, c[0] * sh, c[1] * sh, c[2] * sh, TILE.ivy, 0.14); };
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * Math.PI * 2;
    for (let y = 0.1, high = rng.range(2.5, 6.4); y < high; y += 0.09) leaf(Math.cos(a) * 8.2 + rng.range(-0.4, 0.4), y, Math.sin(a) * 8.2 + rng.range(-0.4, 0.4), 0.3, rng.range(0.3, 0.7));
  }
  for (let k = 0; k < 40; k++) { const a = rng() * 6.283; for (let y = 0, long = rng.range(0.4, 2.2); y < long; y += 0.16) leaf(Math.cos(a) * 8.2, 6.2 - y, Math.sin(a) * 8.2, 0.2, rng.range(0.25, 0.5)); }
  for (let k = 0; k < 900; k++) { const a = rng() * 6.283, r = 9.4 - Math.pow(rng(), 2) * 4.5; leaf(Math.cos(a) * r, 0.19 + rng() * 0.1, Math.sin(a) * r, 4, rng.range(0.3, 0.75)); }
  const ivy = leafMesh(cards.pack(), leaves);
  group.add(ivy);
  disposables.push(ivy.geometry, ivy);
  // tank: base, glass, liquid, cap
  mesh(new THREE.CylinderGeometry(2.1, 2.5, 1.0, 32), metal, 0, 0.65, 0);
  mesh(new THREE.CylinderGeometry(2.05, 1.6, 0.7, 32), metal, 0, 5.3, 0);
  mesh(new THREE.TorusGeometry(1.8, 0.1, 8, 48), dark, 0, 1.2, 0).rotation.x = Math.PI / 2;
  const liquid = mat(new THREE.MeshBasicMaterial({ color: '#0f8f9a', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
  mesh(new THREE.CylinderGeometry(1.68, 1.68, 3.8, 40, 1, true), liquid, 0, 3.05, 0).renderOrder = 2;
  const glass = mat(new THREE.MeshStandardMaterial({ color: '#bdf4ff', transparent: true, opacity: 0.12, metalness: 0.9, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  mesh(new THREE.CylinderGeometry(1.75, 1.75, 3.9, 40, 1, true), glass, 0, 3.05, 0).renderOrder = 3;
  const flesh = mat(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color('#3a1a28') }));
  const brain = mesh(brainGeometry(), flesh, 0, 3.2, 0);
  brain.scale.setScalar(1.05);
  // thin leads from the lid into the brain, and fat cables across the ground
  const cable = (points, r, m) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 32, r, 6), m);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; cable([[Math.cos(a) * 1.0, 5.0, Math.sin(a) * 1.0], [Math.cos(a) * 1.15, 4.4, Math.sin(a) * 1.15], [Math.cos(a) * 0.4, 3.85, Math.sin(a) * 0.55]], 0.025, dark); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.3; cable([[Math.cos(a) * 2.2, 0.8, Math.sin(a) * 2.2], [Math.cos(a) * 3.3, 0.2, Math.sin(a) * 3.3], [Math.cos(a + 0.5) * 5.5, 0.22, Math.sin(a + 0.5) * 5.5], [Math.cos(a + 0.2) * 8.2, 0.3, Math.sin(a + 0.2) * 8.2]], 0.12, dark); }
  // bubbles
  const N = 160, bp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 1.55; bp.set([Math.cos(a) * r, 1.2 + Math.random() * 3.7, Math.sin(a) * r], i * 3); }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  disposables.push(bg);
  const bubbles = new THREE.Points(bg, mat(new THREE.PointsMaterial({ map: dot, color: '#9ffcff', size: 0.09, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })));
  group.add(bubbles);
  const glowMat = mat(new THREE.SpriteMaterial({ map: dot, color: '#1fbfd0', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0, 3.1, 0); glow.scale.setScalar(8);
  group.add(glow);
  // the switch: a pedestal with a long lever
  mesh(new THREE.BoxGeometry(1.0, 1.0, 0.6), dark, 0, 0.6, 6.2);
  mesh(new THREE.BoxGeometry(1.04, 0.1, 0.64), mat(new THREE.MeshBasicMaterial({ color: '#d8b020' })), 0, 1.0, 6.2);
  const lever = new THREE.Group();
  lever.position.set(0, 1.12, 6.2);
  group.add(lever);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 8), metal); rod.position.y = 0.4;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), mat(new THREE.MeshBasicMaterial({ color: '#ff3020' }))); knob.position.y = 0.82;
  disposables.push(rod.geometry, knob.geometry);
  lever.add(rod, knob);
  lever.rotation.x = 0.3;
  // seen from far off: a column of light over the tank
  const beamMat = mat(new THREE.MeshBasicMaterial({ color: '#2fe8ff', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  mesh(new THREE.CylinderGeometry(0.5, 1.2, 150, 12, 1, true), beamMat, 0, 81, 0);
  const light = new THREE.PointLight('#38dfee', 0, 45, 1.1);
  light.position.set(0, 3.4, 2.4);
  group.add(light);

  let life = 1;
  return {
    /** alive: the power is on. */
    update(dt, clock, alive) {
      life = THREE.MathUtils.damp(life, alive ? 1 : 0, alive ? 4 : 1.6, dt);
      const beat = 0.85 + 0.15 * Math.sin(clock * 1.8) + 0.07 * Math.sin(clock * 7.3);
      light.intensity = 60 * life * beat;
      liquid.opacity = 0.04 + 0.2 * life * beat;
      glowMat.opacity = 0.45 * life * beat;
      beamMat.opacity = 0.16 * life * beat;
      flesh.emissive.setRGB(0.09, 0.03, 0.06).multiplyScalar(0.2 + life * beat * 1.4);
      brain.position.y = 3.2 + Math.sin(clock * 0.7) * 0.08 * life;
      brain.rotation.y = Math.sin(clock * 0.23) * 0.25;
      lever.rotation.x = THREE.MathUtils.damp(lever.rotation.x, alive ? 0.3 : -0.9, 9, dt);
      for (let i = 0; i < N; i++) { bp[i * 3 + 1] += dt * (0.3 + (i % 7) * 0.08) * life; if (bp[i * 3 + 1] > 4.9) bp[i * 3 + 1] = 1.2; }
      bg.attributes.position.needsUpdate = true;
    },
    dispose() { root.remove(group); disposables.forEach((d) => d.dispose()); },
  };
}

export const summitColliders = () => {
  const list = [{ x: SUMMIT.x, z: SUMMIT.z, r: TANK_R + 0.2, y: SUMMIT.y, h: 6 }, { x: SWITCH.x, z: SWITCH.z, r: 0.55, y: SUMMIT.y, h: 1.6 }];
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; list.push({ x: SUMMIT.x + Math.cos(a) * 8.2, z: SUMMIT.z + Math.sin(a) * 8.2, r: 0.4, y: SUMMIT.y, h: 6 }); }
  return list;
};
