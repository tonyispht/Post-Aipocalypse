// The end of the dream: sparks and arcs as the power tears itself apart, then a bedroom in some bright future.
import * as THREE from 'three';

// ---- sparks and arcs round the player ----
export function makeStorm(scene, dot) {
  const N = 700, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, color: new THREE.Color('#bfe8ff').multiplyScalar(3), size: 0.13, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sparks.frustumCulled = false;
  const ARCS = 16, SEG = 10, ap = new Float32Array(ARCS * SEG * 6);
  const ag = new THREE.BufferGeometry();
  ag.setAttribute('position', new THREE.BufferAttribute(ap, 3));
  const arcs = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: new THREE.Color('#9fd8ff').multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  arcs.frustumCulled = false;
  const light = new THREE.PointLight('#aee0ff', 0, 40, 1.2);
  sparks.visible = arcs.visible = false;
  scene.add(sparks, arcs, light); // the light is added at the start so no material has to be rebuilt later
  let on = false, wait = 0;
  const rnd = (a) => (Math.random() - 0.5) * a;
  const burst = (i, c) => {
    const bx = c.x + rnd(11), by = c.y + Math.random() * 3.5, bz = c.z + rnd(11);
    pos.set([bx, by, bz], i * 3); vel.set([rnd(7), Math.random() * 5 - 1, rnd(7)], i * 3); age[i] = Math.random() * 0.7;
  };
  return {
    start(c) { on = true; sparks.visible = arcs.visible = true; for (let i = 0; i < N; i++) burst(i, c); },
    stop() { on = false; sparks.visible = arcs.visible = false; light.intensity = 0; },
    update(dt, c) {
      if (!on) return;
      for (let i = 0; i < N; i++) {
        age[i] -= dt;
        if (age[i] <= 0) burst(i, c);
        vel[i * 3 + 1] -= 9 * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
      }
      g.attributes.position.needsUpdate = true;
      if ((wait -= dt) <= 0) {
        wait = 0.05;
        for (let a = 0; a < ARCS; a++) {
          const t = Math.random() * 6.283, r = 1.8 + Math.random() * 5;
          let x = c.x + Math.cos(t) * r, y = c.y + Math.random() * 4, z = c.z + Math.sin(t) * r;
          const ex = x + rnd(5), ey = y + rnd(4), ez = z + rnd(5);
          for (let s = 0; s < SEG; s++) {
            const k = 1 / (SEG - s), nx = x + (ex - x) * k + rnd(0.5), ny = y + (ey - y) * k + rnd(0.5), nz = z + (ez - z) * k + rnd(0.5);
            ap.set([x, y, z, nx, ny, nz], (a * SEG + s) * 6);
            x = nx; y = ny; z = nz;
          }
        }
        ag.attributes.position.needsUpdate = true;
        light.intensity = Math.random() < 0.3 ? 4 : 25 + Math.random() * 60;
        light.position.set(c.x + rnd(6), c.y + 2 + rnd(2), c.z + rnd(6));
      }
    },
  };
}

// ---- the bedroom: its own scene, its own walls ----
export const ROOM = { w: 9, d: 8, h: 3.2 };
export const BED = { x: -2.6, z: -2.4 };

function cityView() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 384;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, '#5d8fd0'); sky.addColorStop(0.55, '#f2b9a0'); sky.addColorStop(1, '#ffe2b0');
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 384);
  g.fillStyle = 'rgba(255,245,215,.95)'; g.beginPath(); g.arc(760, 200, 40, 0, 7); g.fill();
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const [tone, base, tall] of [['#9b93b8', 330, 190], ['#6c6c98', 360, 220], ['#3f4a70', 384, 160]]) {
    for (let x = -10; x < 1024; x += 30 + r() * 50) {
      const w = 22 + r() * 36, h = 50 + r() * tall;
      g.fillStyle = tone; g.fillRect(x, base - h, w, h + 30);
      if (r() < 0.45) { g.beginPath(); g.ellipse(x + w / 2, base - h, w / 2, w * 0.7, 0, Math.PI, 0); g.fill(); g.fillRect(x + w / 2 - 1, base - h - w, 2, w); }
      g.fillStyle = 'rgba(255,240,190,.75)';
      for (let y = base - h + 8; y < base - 6; y += 11) for (let wx = x + 4; wx < x + w - 5; wx += 8) if (r() < 0.18) g.fillRect(wx, y, 3, 5);
    }
  }
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3;
  for (const y of [150, 196]) { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(512, y - 70, 1024, y + 24); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function screenArt(lines, bg, ink) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 144);
  g.fillStyle = ink; g.font = '15px monospace';
  lines.forEach((l, i) => g.fillText(l, 16, 30 + i * 24));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeBedroom(environment) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0e14');
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, envMap: environment, envMapIntensity: 0.15, ...o });
  const glow = (color, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
  const colliders = []; // [x, z, halfW, halfD]
  const box = (m, w, h, d, x, y, z, solid = false) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    scene.add(o);
    if (solid) colliders.push([x, z, w / 2, d / 2]);
    return o;
  };
  const cyl = (m, r1, r2, h, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 24), m); o.position.set(x, y, z); scene.add(o); return o; };
  const { w, d, h } = ROOM, W = w / 2, D = d / 2;
  const white = std('#e8e6e2'), warm = std('#b9a58c', { roughness: 0.45 }), navy = std('#33415e'), grey = std('#8b8f96'), black = std('#14161a', { roughness: 0.3, metalness: 0.5 }),
    linen = std('#f4f1ea', { roughness: 0.95 }), teal = std('#2f6b70', { roughness: 0.9 }), chrome = std('#c9ced4', { metalness: 0.95, roughness: 0.2, envMapIntensity: 0.8 }), green = std('#3f7a3a');

  box(warm, w, 0.1, d, 0, -0.05, 0);
  box(white, w, 0.1, d, 0, h + 0.05, 0);
  box(white, w, h, 0.1, 0, h / 2, D + 0.05);
  box(white, 0.1, h, d, -W - 0.05, h / 2, 0);
  box(white, 0.1, h, d, W + 0.05, h / 2, 0);
  box(white, w, 0.5, 0.1, 0, 0.25, -D - 0.05); box(white, w, 0.35, 0.1, 0, h - 0.17, -D - 0.05);
  // the long window on the city
  const view = new THREE.Mesh(new THREE.PlaneGeometry(w + 3, h + 0.6), new THREE.MeshBasicMaterial({ map: cityView() }));
  view.position.set(0, 1.75, -D - 0.5);
  scene.add(view);
  for (const x of [-W + 0.05, -1.5, 1.5, W - 0.05]) box(black, 0.09, h - 0.8, 0.12, x, (h - 0.8) / 2 + 0.5, -D);
  box(chrome, w, 0.05, 0.14, 0, 0.52, -D);
  // light strips
  for (const [x, z, lw, ld] of [[0, D - 0.04, w, 0.04], [-W + 0.04, 0, 0.04, d], [W - 0.04, 0, 0.04, d]]) box(glow('#7fd8ff', 1.3), lw, 0.05, ld, x, h - 0.12, z);
  box(glow('#fff4e0', 1.2), 2.2, 0.04, 1.2, 0, h - 0.02, 0);

  // bed, headboard to the west wall side of the window
  box(black, 2.0, 0.28, 2.5, BED.x, 0.16, BED.z + 0.15, true);
  box(linen, 1.9, 0.24, 2.4, BED.x, 0.42, BED.z + 0.15);
  box(navy, 1.96, 0.1, 1.55, BED.x, 0.58, BED.z + 0.62);
  for (const k of [-0.45, 0.45]) box(linen, 0.74, 0.16, 0.42, BED.x + k, 0.6, BED.z - 0.72);
  box(warm, 2.2, 1.0, 0.14, BED.x, 0.7, BED.z - 1.14);
  box(glow('#ffb46a', 1.8), 2.0, 0.03, 0.02, BED.x, 1.12, BED.z - 1.05);
  // nightstand and lamp
  box(warm, 0.55, 0.5, 0.5, BED.x + 1.35, 0.25, BED.z - 0.8, true);
  cyl(chrome, 0.03, 0.09, 0.3, BED.x + 1.35, 0.65, BED.z - 0.8);
  cyl(glow('#ffdca8', 1.5), 0.12, 0.18, 0.2, BED.x + 1.35, 0.88, BED.z - 0.8);
  // desk with a floating screen, and a chair
  box(white, 0.8, 0.05, 2.0, W - 0.45, 0.76, -1.4, true);
  for (const z of [-2.3, -0.5]) box(chrome, 0.7, 0.74, 0.04, W - 0.45, 0.37, z);
  const holo = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.68), new THREE.MeshBasicMaterial({ map: screenArt(['GOOD MORNING', 'sleep  8h 12m', 'dream log: saved', 'grid: nominal'], '#06222c', '#8ff0ff'), transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  holo.position.set(W - 0.3, 1.35, -1.4); holo.rotation.y = -Math.PI / 2;
  scene.add(holo);
  box(black, 0.35, 0.02, 0.6, W - 0.6, 0.8, -1.4);
  box(teal, 0.55, 0.1, 0.55, W - 1.25, 0.5, -1.3, true); box(teal, 0.1, 0.65, 0.55, W - 1.55, 0.86, -1.3); cyl(chrome, 0.04, 0.04, 0.45, W - 1.25, 0.23, -1.3); cyl(chrome, 0.3, 0.3, 0.04, W - 1.25, 0.03, -1.3);
  // sofa, rug, coffee table, wall screen
  box(teal, 0.9, 0.42, 2.6, -W + 0.5, 0.22, 1.9, true); box(teal, 0.28, 0.6, 2.6, -W + 0.18, 0.7, 1.9);
  for (const z of [0.66, 3.14]) box(teal, 0.9, 0.62, 0.18, -W + 0.5, 0.32, z);
  for (const [z, m] of [[1.35, linen], [2.45, navy]]) box(m, 0.18, 0.4, 0.55, -W + 0.45, 0.66, z);
  box(std('#7a6a78', { roughness: 1 }), 3.2, 0.02, 2.6, -1.9, 0.012, 1.9);
  cyl(black, 0.55, 0.55, 0.05, -2.0, 0.42, 1.9); cyl(chrome, 0.05, 0.28, 0.4, -2.0, 0.2, 1.9); colliders.push([-2.0, 1.9, 0.55, 0.55]);
  cyl(white, 0.07, 0.06, 0.12, -1.85, 0.51, 1.75);
  box(black, 0.06, 1.15, 2.1, W - 0.05, 1.6, 1.9);
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.05), new THREE.MeshBasicMaterial({ map: screenArt(['CITY NEWS  07:42', 'Clear skies today.', 'All systems normal.', '"Nothing to report."'], '#101a3a', '#dfe8ff') }));
  tv.position.set(W - 0.09, 1.6, 1.9); tv.rotation.y = -Math.PI / 2;
  scene.add(tv);
  box(white, 0.45, 0.4, 2.4, W - 0.25, 0.2, 1.9, true);
  // bookshelf and wardrobe on the back wall
  box(warm, 1.8, 2.2, 0.35, 0.3, 1.1, D - 0.18, true);
  for (let row = 0; row < 4; row++) { box(white, 1.7, 0.03, 0.36, 0.3, 0.35 + row * 0.5, D - 0.2); for (let k = 0, x = -0.45; x < 1.05; k++) { const bw = 0.05 + ((k * 7 + row) % 4) * 0.015; box(std(['#a4503a', '#3a6a8a', '#d0b060', '#5a7a4a', '#e8e0d0'][(k + row * 2) % 5]), bw, 0.28 + ((k + row) % 3) * 0.05, 0.22, x, 0.52 + row * 0.5, D - 0.3); x += bw + 0.012; } }
  box(grey, 1.6, 2.6, 0.6, -2.6, 1.3, D - 0.3, true); box(chrome, 0.02, 2.4, 0.02, -2.6, 1.3, D - 0.62);
  // plants
  for (const [px, pz, s] of [[W - 0.45, -D + 0.5, 1.2], [-W + 0.4, -0.2, 0.9]]) {
    cyl(white, 0.22 * s, 0.17 * s, 0.4 * s, px, 0.2 * s, pz);
    for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 0.08 + (i % 5) * 0.05 * s, leaf = new THREE.Mesh(new THREE.SphereGeometry(0.13 * s, 8, 6), green); leaf.scale.set(1, 0.18, 0.5); leaf.position.set(px + Math.cos(a) * r, (0.45 + i * 0.03) * s, pz + Math.sin(a) * r); leaf.rotation.set(Math.sin(a) * 0.6, a, 0.5); scene.add(leaf); }
    colliders.push([px, pz, 0.25 * s, 0.25 * s]);
  }
  scene.add(new THREE.HemisphereLight('#dfe9ff', '#8a735c', 1.1));
  const sun = new THREE.DirectionalLight('#ffd2a0', 0.9); sun.position.set(2, 3, -6); scene.add(sun);
  const lamp = new THREE.PointLight('#ffc888', 5, 8, 1.6); lamp.position.set(BED.x + 1.35, 1.1, BED.z - 0.7); scene.add(lamp);
  const cool = new THREE.PointLight('#9fdcff', 3, 9, 1.5); cool.position.set(2.6, 2.2, 0); scene.add(cool);

  return {
    scene,
    /** keep the feet inside the walls and out of the furniture */
    push(f) {
      for (const [x, z, hw, hd] of colliders) {
        const dx = f.x - x, dz = f.z - z, ex = hw + 0.25 - Math.abs(dx), ez = hd + 0.25 - Math.abs(dz);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) f.x += Math.sign(dx || 1) * ex; else f.z += Math.sign(dz || 1) * ez;
      }
      f.x = Math.max(-W + 0.3, Math.min(W - 0.3, f.x));
      f.z = Math.max(-D + 0.3, Math.min(D - 0.3, f.z));
      f.y = 0;
    },
    atBed: (f) => Math.abs(f.x - BED.x) < 1.75 && f.z < BED.z + 2.3,
  };
}
