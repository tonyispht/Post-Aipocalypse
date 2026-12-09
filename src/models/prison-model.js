// The prison cell block, built in code: a two-storey hall with four cells a side on each floor, barred fronts with
// locked doors, galleries with railings and a bridge, two stairs up from the entrance, beds, toilets and sinks.
// Returns the meshes (in place, so their triangles make the collision) and the cell layout prison.js works from.
import * as THREE from 'three';
import { box, cyl, paint, merge, canvasTexture, grime, reseed } from './kit.js';

const UP = 2.579, TOP = 4.96, X0 = -9.13, X1 = 9.05, Z1 = 7.89, FRONT = 4.86, GALLERY = 2.73, WALL = 0.14;
const CELL0 = -5.263, PITCH = 2.602, CELL_W = 2.742; // the rows: four cells of 2.74 m on a 2.6 m pitch
const CONCRETE = '#c7c9c6', FLOOR = '#b9bbb8', IRON = '#1d1f20', ORANGE = '#c46a2c', SHEET = '#dcdcd6', PORCELAIN = '#e4e4e0';

// level, side, x0, door x, bed [x, z, w, d] or 0: the 16 cells, upper and lower, north (-1) and south (+1)
const CELLS = [
  [0, -1, -5.263, -3.401, 0], [0, -1, -2.658, -0.797, [-1.542, -6.109, 1.554, 2.134]], [0, -1, -0.053, 1.808, [0.842, -6.436, 1.138, 1.987]],
  [1, -1, 2.44, 4.301, 0], [1, -1, -5.263, -3.401, 0], [1, -1, -0.162, 1.699, [0.725, -6.443, 1.091, 1.966]],
  [0, -1, 2.441, 4.302, [3.658, -6.227, 1.505, 2.122]], [1, -1, -2.658, -0.797, [-1.317, -6.073, 2.115, 1.98]],
  [0, 1, -5.263, -3.401, [-4.487, 6.603, 0.994, 1.917]], [0, 1, -2.658, -0.797, [-1.805, 6.464, 1.366, 2.08]],
  [0, 1, -0.053, 1.808, [0.816, 6.445, 1.375, 2.083]], [1, 1, -0.053, 1.808, 0], [1, 1, -5.263, -3.401, [-4.245, 6.532, 1.299, 2.056]],
  [1, 1, 2.441, 4.302, [3.328, 6.503, 1.091, 1.966]], [0, 1, 2.441, 4.302, [3.474, 6.449, 1.418, 2.097]],
  [1, 1, -2.658, -0.797, [-1.759, 6.419, 1.291, 2.053]],
];

/** The 16 cells: which floor, which side of the hall, their walls, door and bed. */
export function prisonLayout() {
  const cells = CELLS.map(([level, side, x0, dx, b]) => {
    const floor = level * UP;
    return {
      level, side, floor, x0, x1: +(x0 + CELL_W - 0.001).toFixed(3), door: { x: dx, z: side < 0 ? -4.859 : 4.919 },
      bed: b ? { x: b[0], y: floor + 0.874, z: b[1], w: b[2], d: b[3] } : null,
    };
  });
  return { floors: [0, UP], cells };
}

function concreteTexture() {
  reseed(21);
  return canvasTexture(512, 512, (g) => {
    grime(g, 512, 512, { base: 228, spread: 70, stains: 220, scratches: 40 });
    // water streaks running down
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * 512, l = 40 + Math.random() * 220, w = 2 + Math.random() * 10;
      const gr = g.createLinearGradient(0, 0, 0, l);
      gr.addColorStop(0, 'rgba(70,72,70,0.22)'); gr.addColorStop(1, 'rgba(70,72,70,0)');
      g.fillStyle = gr; g.fillRect(x, Math.random() * 300, w, l);
    }
  }, { repeat: true });
}

/** world-scale uvs: each face takes the two axes it lies along */
function worldUV(g, scale = 0.33) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const [a, b] = ax > 0.6 ? [p.getZ(i), p.getY(i)] : ay > 0.6 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, a * scale, b * scale);
  }
  return g;
}

/** A run of vertical bars between two x positions (or z if alongZ), with rails. */
function bars(out, a, b, fixed, y0, y1, alongZ = false, gap = 0.13) {
  const n = Math.max(2, Math.round(Math.abs(b - a) / gap));
  const at = (t, y, h, s) => (alongZ ? box(s, h, s, fixed, y, t) : box(s, h, s, t, y, fixed));
  for (let i = 0; i <= n; i++) out.push(paint(at(a + (b - a) * (i / n), (y0 + y1) / 2, y1 - y0, 0.05), IRON));
  for (const y of [y0 + 0.06, y0 + (y1 - y0) * 0.62, y1 - 0.04]) {
    out.push(paint(alongZ ? box(0.05, 0.06, Math.abs(b - a), fixed, y, (a + b) / 2) : box(Math.abs(b - a), 0.06, 0.05, (a + b) / 2, y, fixed), IRON));
  }
}
function railing(out, a, b, fixed, y, alongZ = false) {
  const h = 1.0, n = Math.max(2, Math.round(Math.abs(b - a) / 0.16));
  for (let i = 0; i <= n; i++) {
    const t = a + (b - a) * (i / n);
    out.push(paint(alongZ ? box(0.025, h, 0.025, fixed, y + h / 2, t) : box(0.025, h, 0.025, t, y + h / 2, fixed), IRON));
  }
  out.push(paint(alongZ ? box(0.06, 0.05, Math.abs(b - a), fixed, y + h, (a + b) / 2) : box(Math.abs(b - a), 0.05, 0.06, (a + b) / 2, y + h, fixed), IRON));
  out.push(paint(alongZ ? box(0.04, 0.04, Math.abs(b - a), fixed, y + 0.1, (a + b) / 2) : box(Math.abs(b - a), 0.04, 0.04, (a + b) / 2, y + 0.1, fixed), IRON));
}

function furniture(out, c) {
  const f = c.floor, s = c.side;
  if (c.bed) {
    const { x, z, w, d } = c.bed;
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) out.push(paint(box(0.04, 0.42, 0.04, x + dx * (w / 2 - 0.03), f + 0.21, z + dz * (d / 2 - 0.03)), IRON));
    out.push(paint(box(w, 0.05, d, x, f + 0.42, z), IRON));
    out.push(paint(box(w - 0.06, 0.13, d - 0.08, x, f + 0.51, z), ORANGE));
    out.push(paint(box(w - 0.04, 0.02, d * 0.55, x, f + 0.585, z - s * d * 0.18), '#a9561f')); // the blanket, folded down
    out.push(paint(box(w * 0.55, 0.08, 0.32, x, f + 0.62, z + s * (d / 2 - 0.25)), '#efefe9'));
    // a headboard rail at the wall end
    const zh = z + s * (d / 2 - 0.02);
    out.push(paint(box(0.04, 0.5, 0.04, x - w / 2 + 0.03, f + 0.65, zh), IRON), paint(box(0.04, 0.5, 0.04, x + w / 2 - 0.03, f + 0.65, zh), IRON), paint(box(w, 0.04, 0.04, x, f + 0.9, zh), IRON));
  }
  // toilet and sink in the far corner away from the bed
  const tx = c.x1 - WALL - 0.32, tz = s * (Z1 - WALL - 0.35);
  out.push(paint(cyl(0.17, 0.13, 0.38, 12, tx, f + 0.19, tz), PORCELAIN), paint(box(0.38, 0.32, 0.16, tx, f + 0.5, tz + s * 0.2), PORCELAIN));
  out.push(paint(cyl(0.19, 0.19, 0.05, 12, tx, f + 0.4, tz), '#d0d0cc'));
  const sz = s * (Z1 - WALL - 1.05);
  if (c.bed && c.bed.x + c.bed.w / 2 > c.x1 - 0.6 && Math.abs(c.bed.z - sz) < c.bed.d / 2 + 0.3) return; // no room for a sink
  out.push(paint(box(0.32, 0.12, 0.42, c.x1 - WALL - 0.17, f + 0.82, sz), PORCELAIN), paint(box(0.06, 0.18, 0.06, c.x1 - WALL - 0.08, f + 0.94, sz), '#9a9c9a'));
}

export function buildPrison() {
  const layout = prisonLayout();
  const solid = [];  // concrete
  const iron = [];   // bars, rails, furniture
  // floor and outer walls
  solid.push(paint(box(X1 - X0 + 1.2, 0.1, Z1 * 2 + 1.2, (X0 + X1) / 2, -0.05, 0), FLOOR));
  solid.push(paint(box(WALL * 2, TOP, Z1 * 2, X0, TOP / 2, 0), CONCRETE));
  for (const s of [-1, 1]) solid.push(paint(box(X1 - X0, TOP, WALL * 2, (X0 + X1) / 2, TOP / 2, s * Z1), CONCRETE));
  // the east end: entrance wall with a double door, flanked by the two stair wings
  solid.push(paint(box(WALL * 2, TOP, Z1 * 2, X1, TOP / 2, 0), CONCRETE));
  iron.push(paint(box(0.08, 2.2, 1.9, X1 - 0.16, 1.1, 0), '#2b2e30'), paint(box(0.04, 2.0, 0.02, X1 - 0.21, 1.05, 0), '#111'));
  for (const s of [-1, 1]) {
    iron.push(paint(box(0.04, 0.4, 0.3, X1 - 0.21, 1.6, s * 0.45), '#3a3f42')); // the door's little windows
    solid.push(paint(box(X1 - 5.3, TOP, WALL, (X1 + 5.3) / 2, TOP / 2, s * 4.6), CONCRETE)); // wing walls
    solid.push(paint(box(X1 - 5.3, 0.25, 3.3, (X1 + 5.3) / 2, UP - 0.12, s * 2.9), CONCRETE)); // landing over the wing
    // stairs: up from the entrance end to the gallery
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const h = (UP / steps) * (i + 1), x = X1 - 0.4 - i * ((X1 - 5.6) / steps);
      solid.push(paint(box((X1 - 5.6) / steps + 0.02, h, 1.3, x, h / 2, s * 1.85), FLOOR));
    }
    railing(iron, X1 - 0.3, 5.4, s * 1.18, 0, false);
  }
  // cell walls, fronts, ceilings
  for (const c of layout.cells) {
    const f = c.floor, s = c.side;
    solid.push(paint(box(WALL, UP, Z1 - FRONT, c.x0, f + UP / 2, s * (FRONT + Z1) / 2), CONCRETE));
    solid.push(paint(box(WALL, UP, Z1 - FRONT, c.x1, f + UP / 2, s * (FRONT + Z1) / 2), CONCRETE));
    // barred front with its door (door bars are a little heavier)
    const d0 = c.door.x - 0.56, d1 = c.door.x + 0.56, fz = s * FRONT;
    bars(iron, c.x0 + 0.08, d0, fz, f, f + 2.38);
    bars(iron, d1, c.x1 - 0.08, fz, f, f + 2.38);
    bars(iron, d0, d1, fz + s * 0.02, f + 0.07, f + 1.98, false, 0.14);
    iron.push(paint(box(0.06, 1.95, 0.07, d0, f + 1.0, fz + s * 0.02), IRON), paint(box(0.06, 1.95, 0.07, d1, f + 1.0, fz + s * 0.02), IRON));
    solid.push(paint(box(c.x1 - c.x0, UP - 2.38, 0.2, (c.x0 + c.x1) / 2, f + (UP + 2.38) / 2, fz), CONCRETE)); // lintel
    furniture(iron, c);
  }
  // the gaps at either end of the cell rows
  for (const s of [-1, 1]) for (const lv of [0, 1]) {
    solid.push(paint(box(CELL0 - X0, UP, Z1 - FRONT, (X0 + CELL0) / 2, lv * UP + UP / 2, s * (FRONT + Z1) / 2), CONCRETE));
    solid.push(paint(box(5.3 - (CELL0 + 3 * PITCH + CELL_W), UP, Z1 - FRONT, (5.3 + CELL0 + 3 * PITCH + CELL_W) / 2, lv * UP + UP / 2, s * (FRONT + Z1) / 2), CONCRETE));
  }
  // upper floor: galleries along both rows, a bridge across the middle, and the cell ceilings
  for (const s of [-1, 1]) {
    solid.push(paint(box(5.3 - X0, 0.23, FRONT - GALLERY, (X0 + 5.3) / 2, UP - 0.115, s * (FRONT + GALLERY) / 2), FLOOR));
    solid.push(paint(box(5.3 - X0, 0.23, Z1 - FRONT, (X0 + 5.3) / 2, UP - 0.115, s * (FRONT + Z1) / 2), FLOOR));
    solid.push(paint(box(5.3 - X0, 0.23, Z1 - FRONT, (X0 + 5.3) / 2, TOP - 0.06, s * (FRONT + Z1) / 2), CONCRETE));
    railing(iron, X0 + 0.2, -1.1, s * GALLERY, UP);
    railing(iron, 1.03, 5.3, s * GALLERY, UP);
    for (const x of [-6.5, -3.6, -1.1, 1.03, 3.6]) solid.push(paint(box(0.22, UP - 0.23, 0.22, x, (UP - 0.23) / 2, s * (GALLERY + 0.1)), CONCRETE)); // columns
  }
  solid.push(paint(box(2.13, 0.23, GALLERY * 2, -0.035, UP - 0.115, 0), FLOOR));
  for (const s of [-1, 1]) railing(iron, -GALLERY, GALLERY, s > 0 ? 1.03 : -1.1, UP, true);
  // a ceiling over it all (dark, it is night outside), with conduit along it
  solid.push(paint(box(X1 - X0, 0.1, Z1 * 2, (X0 + X1) / 2, TOP + 0.05, 0), '#6c6f6d'));
  for (const s of [-1, 1]) iron.push(paint(box(X1 - X0 - 0.4, 0.06, 0.06, (X0 + X1) / 2, TOP - 0.06, s * 1.6), '#4a4d4c'));

  const concrete = new THREE.MeshStandardMaterial({ vertexColors: true, map: concreteTexture(), roughness: 0.92, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 });
  const meshes = [
    new THREE.Mesh(worldUV(merge(solid)), concrete),
    new THREE.Mesh(worldUV(merge(iron)), metal),
  ];
  return { meshes, layout };
}
