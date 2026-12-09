// A tiny modelling kit: every model in the game is built from these few primitives, painted with vertex colours and
// textures drawn on canvases at start-up. No model or picture files are loaded.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

/** Move/turn/scale a geometry in place. Rotations are radians, order XYZ. */
export function place(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));
  return g.applyMatrix4(M);
}

/** Give a geometry one flat colour (and optionally a uv window into an atlas: [u0, v0, u1, v1]). */
export function paint(g, colour, uvWindow) {
  if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(colour), n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (uvWindow) {
    const uv = g.attributes.uv, [u0, v0, u1, v1] = uvWindow;
    for (let i = 0; i < n; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
  }
  return g;
}

/** Merge painted parts into one geometry (position, normal, uv, color). */
export function merge(parts, keep = ['position', 'normal', 'uv', 'color']) {
  const list = parts.map((g) => {
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.color && keep.includes('color')) g = paint(g, '#ffffff');
    if (!g.attributes.uv && keep.includes('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    return g;
  });
  const out = mergeGeometries(list, false);
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

export const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => place(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
export const cyl = (rt, rb, h, seg = 12, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, open = false) => place(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), x, y, z, rx, ry, rz);
export const ball = (r, x = 0, y = 0, z = 0, ws = 12, hs = 8) => place(new THREE.SphereGeometry(r, ws, hs), x, y, z);
export const ring = (r, t, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 16, arc = Math.PI * 2) => place(new THREE.TorusGeometry(r, t, 6, seg, arc), x, y, z, rx, ry, rz);
/** A turned shape: profile is [[radius, height], ...] from bottom to top. */
export const lathe = (profile, seg = 16) => new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
/** A tube along points ([[x,y,z],...]). */
export const tube = (pts, r, seg = 16, radial = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, radial, false);
/** A flat shape extruded to a depth, centred on z. */
export function slab(points, depth, bevel = 0) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}
/** A regular polygon's corners (for octagon signs and the like). */
export const polygon = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * Math.PI * 2) * r, Math.sin(turn + (i / n) * Math.PI * 2) * r]);

// ---- pictures drawn in code ----
let seed = 1;
export const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export function reseed(s) { seed = s; }

/** A canvas texture: draw(ctx, w, h). */
export function canvasTexture(w, h, draw, { srgb = true, repeat = false, flipY = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = flipY;
  t.anisotropy = 4;
  return t;
}

/** Blotchy weathering: stains, scratches and specks over a mid grey (multiply it over a colour). */
export function grime(g, w, h, { base = 205, spread = 50, stains = 140, scratches = 60, rust = 0 } = {}) {
  g.fillStyle = `rgb(${base},${base},${base})`;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < stains; i++) {
    const x = rand() * w, y = rand() * h, r = (0.02 + rand() * 0.12) * w, v = base - spread * (0.3 + rand());
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},0.35)`);
    gr.addColorStop(1, `rgba(${v | 0},${v | 0},${v | 0},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < rust; i++) {
    const x = rand() * w, y = rand() * h, r = (0.01 + rand() * 0.05) * w;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(120,55,20,0.55)');
    gr.addColorStop(1, 'rgba(120,55,20,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.lineWidth = 1;
  for (let i = 0; i < scratches; i++) {
    const x = rand() * w, y = rand() * h, a = rand() * Math.PI, l = 4 + rand() * w * 0.06;
    g.strokeStyle = `rgba(${rand() < 0.5 ? 255 : 40},${rand() < 0.5 ? 255 : 40},${rand() < 0.5 ? 255 : 40},0.18)`;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rand() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}
