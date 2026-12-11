// Giant trees: now and then, out in the jungle, one tree stands far taller and thicker than the rest, wrapped in vines you can
// climb to a broad lookout crown near the top. All code, no assets. `growGiant` adds the model to a jungle square's wood
// and leaf lists and returns the numbers the Climber needs (trunk radius at any height, crown height and radius).
// It uses its own dice (the square's `giant:i:j` stream), so adding it never reshuffles anything else in the jungle.
import * as THREE from 'three';
import { TILE, GREENS } from './leaf.js';
import { tint } from './greens.js';

export const GIANT_RARITY = 0.25; // chance a 50 m jungle square holds one (about one per 100-270 m of road)

const BARK = '#3a3228', LIMB = '#352d24', ROPE = '#2d3a1c';

/** Where is the player standing on a giant's crown? Returns the tree or null. */
export function onCrown(f, giants) {
  for (const g of giants) if (Math.abs(f.y - g.top) < 0.7 && Math.hypot(f.x - g.x, f.z - g.z) <= g.discR + 0.3) return g;
  return null;
}

export function growGiant({ x, z, rng, cards, solid, own }) {
  const top = rng.range(38, 50);          // crown height in metres
  const rBase = rng.range(2.0, 2.5);
  const rTop = rBase * 0.42;
  const discR = rTop + 2.0;               // the lookout crown you can walk on
  // trunk radius at height y: tapering, with a flare of buttress roots at the foot
  const rAt = (y) => rTop + (rBase - rTop) * Math.pow(Math.max(0, 1 - y / top), 1.4) + 0.9 * Math.pow(Math.max(0, 1 - y / 2.5), 2);
  const g = { x, z, top, rBase, rTop, discR, rAt };

  const leaf = (px, py, pz, nx, ny, nz, size, tile, shade, sway) => {
    const c = rng.pick(GREENS);
    cards.add(px, py, pz, nx, ny, nz, size, size, rng.range(-0.5, 0.5), c[0] * shade, c[1] * shade, c[2] * shade, tile, sway);
  };

  // the trunk: knotted bark, no caps (the roots go underground, the crown covers the top)
  const trunk = new THREE.CylinderGeometry(1, 1, top, 18, 44, true).translate(0, top / 2, 0);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i));
    const r = rAt(y) * (1 + 0.04 * Math.sin(a * 5 + y * 0.5) + 0.03 * Math.sin(a * 9 - y * 0.9));
    p.setXYZ(i, x + Math.cos(a) * r, y, z + Math.sin(a) * r);
  }
  trunk.computeVertexNormals();
  solid.push(tint(trunk, BARK));

  // thick vine ropes spiralling up the trunk
  for (let k = 0; k < 8; k++) {
    const phase = (k / 8) * Math.PI * 2 + rng.range(-0.3, 0.3), turns = rng.range(2.5, 5.5) * (rng() < 0.5 ? -1 : 1), pts = [];
    for (let s = 0; s <= 70; s++) {
      const t = s / 70, y = t * (top - 0.6), a = phase + turns * Math.PI * 2 * t, r = rAt(y) + 0.07;
      pts.push(new THREE.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r));
    }
    solid.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, rng.range(0.06, 0.1), 5, false), ROPE));
  }
  // leafy ivy over every metre of it: this is what you grab
  for (let y = 0.4; y < top - 0.8; y += 0.4) {
    const a0 = rng() * 6.283;
    for (let i = 0; i < 6; i++) {
      const a = a0 + (i / 6) * 6.283 + rng.range(-0.3, 0.3), r = rAt(y) + 0.05;
      leaf(x + Math.cos(a) * r, y + rng.range(-0.15, 0.15), z + Math.sin(a) * r, Math.cos(a), 0.15, Math.sin(a), rng.range(0.9, 1.5), TILE.ivy, 0.9, 0.1);
    }
  }

  // the crown: a broad platform of knitted limbs, mossy on top, with a ring of canopy kept below eye height so the view stays open
  solid.push(tint(new THREE.CylinderGeometry(discR, discR * 0.72, 0.8, 18, 1).translate(x, top - 0.4, z), '#3d3427'));
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (from, to, r0, r1, color) => {
    const d = to.clone().sub(from), geo = new THREE.CylinderGeometry(r1, r0, 1, 6).translate(0, 0.5, 0);
    geo.scale(1, d.length(), 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    solid.push(tint(geo.translate(from.x, from.y, from.z), color));
  };
  for (let k = 0; k < 7; k++) { // braces under the crown
    const a = (k / 7) * 6.283 + rng.range(-0.2, 0.2);
    limb(new THREE.Vector3(x + Math.cos(a) * rAt(top - 6), top - 6, z + Math.sin(a) * rAt(top - 6)), new THREE.Vector3(x + Math.cos(a) * discR * 0.9, top - 0.5, z + Math.sin(a) * discR * 0.9), 0.5, 0.2, LIMB);
  }
  for (let i = 0; i < 40; i++) { // moss and ivy underfoot
    const a = rng() * 6.283, q = Math.sqrt(rng()) * (discR - 0.3);
    leaf(x + Math.cos(a) * q, top + 0.03, z + Math.sin(a) * q, 0, 1, 0, rng.range(0.7, 1.1), TILE.ivy, 0.95, 0.05);
  }
  for (let i = 0; i < 8; i++) { // a few low ferns round the rim
    const a = rng() * 6.283;
    leaf(x + Math.cos(a) * (discR - 0.4), top + 0.35, z + Math.sin(a) * (discR - 0.4), Math.cos(a), 0.3, Math.sin(a), 0.9, TILE.fern, 1, 0.2);
  }
  for (let k = 0; k < 6; k++) { // vines draped from the rim
    const a = rng() * 6.283, r = discR * 0.88;
    for (let y = top - 0.5; y > top - rng.range(4, 8); y -= 0.45) leaf(x + Math.cos(a) * r + Math.sin(y * 1.3) * 0.1, y, z + Math.sin(a) * r, Math.cos(a), 0.05, Math.sin(a), 0.6, TILE.ivy, 0.95, 0.3);
  }
  for (let i = 0; i < 80; i++) { // canopy all round, all below the lookout's eye line
    const a = rng() * 6.283, q = rng.range(discR + 1.5, discR + 11), y = top - rng.range(-1.2, 6) - (q - discR) * 0.05;
    leaf(x + Math.cos(a) * q, Math.min(y, top + 1.2), z + Math.sin(a) * q, Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5, rng.range(2, 3.6), TILE.canopy, 0.8 + rng() * 0.5, 0.5);
  }
  for (let k = 0; k < 6; k++) { // great lower limbs with their own leaf clusters
    const a = rng() * 6.283, y0 = top * rng.range(0.42, 0.8), len = rng.range(5, 9), ex = x + Math.cos(a) * len, ez = z + Math.sin(a) * len, ey = y0 + len * 0.3;
    limb(new THREE.Vector3(x + Math.cos(a) * rAt(y0) * 0.8, y0, z + Math.sin(a) * rAt(y0) * 0.8), new THREE.Vector3(ex, ey, ez), 0.4, 0.1, LIMB);
    for (let i = 0; i < 22; i++) {
      const b = rng() * 6.283, h = rng.range(-1, 1), q = Math.sqrt(1 - h * h) * 2.6 * rng.range(0.4, 1.2);
      leaf(ex + Math.cos(b) * q, ey + h * 1.6, ez + Math.sin(b) * q, Math.cos(b), h + 0.3, Math.sin(b), rng.range(1.6, 2.8), TILE.canopy, 0.85 + h * 0.4, 0.5);
    }
  }

  own({ x, z, r: rBase + 0.6, h: top - 0.8 });
  return g;
}
