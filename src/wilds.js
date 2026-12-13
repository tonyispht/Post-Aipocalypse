// The endless jungle round the city, made as you walk: the world outside the city is cut into 50 m squares, and the squares around you
// are built (trees, lianas, giant ferns, undergrowth, reeds, rocks, grass, and the wrecks and signs where the road runs through) from dice
// seeded by the square's number, so the same place always comes out the same, in every direction, forever.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { EDGE } from './lots.js';
import { NZ, SUMMIT, heightAt, surfaceAt, slopeAt, trailX, north, atEdge } from './terrain.js';
import { cleared, ROAD_HALF, roadX, roadYaw, depth, swampAt, beyond, roadDist } from './forestmap.js';
import { Cards, GREENS, TILE } from './leaf.js';
import { leafMesh, weathered } from './materials.js';
import { tint } from './greens.js';
import { SCALE } from './wrecks.js';
import { SIGN_KINDS } from './forest.js';
import { homeAt } from './homes.js';
import { growGiant, GIANT_RARITY } from './giants.js';

const CH = 50;            // metres per jungle square (a multiple of the grass's 10 m)
const RING = 1;           // squares built each way round the one you are in (3 x 3)
const CITY_GRASS = Math.ceil(EDGE / 10); // the city's own grass covers 10 m cells -CITY_GRASS..CITY_GRASS-1 each way

export function makeWilds({ root, seed, leaves, wrecks, grass, signs, cells, towers, mask }) {
  const live = new Map();
  const rockShape = new THREE.DodecahedronGeometry(0.6, 0);
  const rockMaterial = weathered(new THREE.MeshLambertMaterial({ color: '#77766a', flatShading: true }), '0.0');
  const woodMaterial = weathered(new THREE.MeshLambertMaterial({ vertexColors: true }), '0.0');
  const gridKey = (x, z) => `${Math.floor(x / 8)}:${Math.floor(z / 8)}`;
  const addCollider = (c) => { const k = gridKey(c.x, c.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(c); };
  const removeCollider = (c) => { const a = cells.get(gridKey(c.x, c.z)); const i = a ? a.indexOf(c) : -1; if (i >= 0) a.splice(i, 1); };
  const crowded = (x, z, d) => {
    const i = Math.floor(x / 8), j = Math.floor(z / 8);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const c of cells.get(`${a}:${b}`) || []) if (Math.hypot(c.x - x, c.z - z) < d + c.r) return true;
    return false;
  };

  function build(i, j) {
    const rng = makeRng(seed, `jungle:${i}:${j}`);
    const x0 = i * CH, x1 = x0 + CH, z0 = j * CH, z1 = z0 + CH;
    // a lone house in this square, if the dice say so (homes.js; its own dice, so the rest of the jungle is unchanged); nothing grows inside it
    const home = homeAt(seed, i, j);
    const near = (x, z, m) => home && Math.abs(x - home.x) < home.w / 2 + m && Math.abs(z - home.z) < home.d / 2 + m;
    const wild = (x, z) => beyond(x, z) > 1.5 && !cleared(x, z) && !near(x, z, 2.4) // nothing grows inside the city from here (greens.js does the city)
      && (z >= NZ || (heightAt(x, z) > 0.12 && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > 11)); // nor in the river, nor under the machine
    let lift = 0; // the height of the ground under the plant being made
    const open = (x, z) => (z < NZ ? Math.abs(x - trailX(z)) : roadDist(x, z)); // distance from the road, or up north the old track
    const cards = new Cards(), solid = [], rubble = [], colliders = [], cars = [], standing = [], crowns = [];
    const own = (c) => { colliders.push(c); addCollider(c); };
    const leaf = (x, y, z, nx, ny, nz, size, tile, shade, sway) => {
      const c = rng.pick(GREENS);
      cards.add(x, y + lift, z, nx, ny, nz, size, size, rng.range(-0.5, 0.5), c[0] * shade, c[1] * shade, c[2] * shade, tile, sway);
    };
    const shrub = (x, z, size, tile = rng() < 0.42 ? TILE.fern : rng() < 0.4 ? TILE.broad : TILE.canopy) => {
      const n = tile === TILE.canopy ? 7 : 4;
      lift = surfaceAt(x, z);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rng(), r = tile === TILE.canopy ? size * 0.4 : size * 0.12;
        leaf(x + Math.cos(a) * r, size * (tile === TILE.canopy ? rng.range(0.25, 0.7) : 0.46), z + Math.sin(a) * r, Math.cos(a), 0.3, Math.sin(a), size, tile, rng.range(0.85, 1.35), 0.22);
      }
    };
    const tree = (x, z, tall) => {
      lift = surfaceAt(x, z);
      const lean = rng.range(-0.12, 0.12), lean2 = rng.range(-0.12, 0.12);
      const trunk = new THREE.CylinderGeometry(tall * 0.022, tall * 0.055, tall, 7, 3).translate(0, tall / 2, 0);
      const p = trunk.attributes.position;
      for (let i = 0; i < p.count; i++) { const kk = p.getY(i) / tall; p.setX(i, p.getX(i) + x + lean * tall * kk * kk); p.setZ(i, p.getZ(i) + z + lean2 * tall * kk * kk); }
      solid.push(tint(trunk.translate(0, lift, 0), '#3a3228'));
      own({ x, z, r: tall * 0.055, y: lift });
      const tx = x + lean * tall, tz = z + lean2 * tall, R = tall * rng.range(0.28, 0.4);
      crowns.push([tx, tz, tall, R, lift]);
      for (let bough = 0; bough < 6; bough++) {
        const ba = rng() * 6.283, bd = bough ? R * rng.range(0.5, 1.15) : 0;
        const bx = tx + Math.cos(ba) * bd, bz = tz + Math.sin(ba) * bd, by = tall * rng.range(0.68, 1.02), br = R * rng.range(0.45, 0.75);
        for (let i = 0; i < 20; i++) {
          const a = rng() * 6.283, h = rng.range(-1, 1), q = Math.sqrt(1 - h * h) * br * rng.range(0.5, 1.25);
          leaf(bx + Math.cos(a) * q, by + h * br * 0.6, bz + Math.sin(a) * q, Math.cos(a), h + 0.3, Math.sin(a), rng.range(0.8, 1.5), TILE.canopy, 0.85 + h * 0.45, 0.5);
        }
        const limb = new THREE.CylinderGeometry(0.03, tall * 0.02, 1, 5).translate(0, 0.5, 0);
        const from = new THREE.Vector3(x + lean * tall * 0.36, tall * 0.6, z + lean2 * tall * 0.36), to = new THREE.Vector3(bx, by, bz).sub(from);
        limb.scale(1, to.length(), 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.normalize()));
        solid.push(tint(limb.translate(from.x, from.y + lift, from.z), '#3a3228'));
      }
      for (let y = 0.3; y < tall * 0.6; y += 0.28) { // ivy up the trunk
        const a = rng() * 6.283, kk = y / tall;
        leaf(x + lean * tall * kk * kk + Math.cos(a) * 0.3, y, z + lean2 * tall * kk * kk + Math.sin(a) * 0.3, Math.cos(a), 0.2, Math.sin(a), 0.6, TILE.ivy, 0.9, 0.1);
      }
    };
    const at = (z) => { const cx = roadX(z), ry = roadYaw(z); return (off) => [cx + Math.cos(ry) * off, z - Math.sin(ry) * off]; };

    // undergrowth: thick and tall in the dry, giant ferns and broad leaves, reeds where the water begins
    for (let n = 0; n < 560; n++) {
      const x = rng.range(x0, x1), z = rng.range(z0, z1);
      if (!wild(x, z)) continue;
      const t = depth(x, z), off = open(x, z), sw = swampAt(x, z), edge = Math.min(1, beyond(x, z) / 14);
      if (sw > 0.55) continue;
      if (off < ROAD_HALF + 0.4 && rng() > 0.05 + 0.3 * t) continue; // a few have crept onto the tarmac
      if (rng() > (0.75 + 0.25 * t) * (0.55 + 0.45 * edge)) continue;
      if (sw > 0.12) { shrub(x, z, rng.range(0.7, 1.5), TILE.fern); continue; }
      if (atEdge(x, z, 4)) { shrub(x, z, rng.range(0.25, 0.55)); continue; } // low growth along the drop, so you can see over
      const giant = rng() < 0.24;
      shrub(x, z, (giant ? rng.range(1.8, 3) : rng.range(0.5, 1.4) * (1 + t * 0.8)) * (off < ROAD_HALF + 0.4 ? 0.6 : 1), giant ? (rng() < 0.6 ? TILE.broad : TILE.fern) : undefined);
    }
    // trees: a jungle that closes in the further you go, kept back from the road
    let grown = 0;
    for (let n = 0; n < 380 && grown < 44; n++) {
      const x = rng.range(x0, x1), z = rng.range(z0, z1);
      if (!wild(x, z)) continue;
      const t = depth(x, z), off = open(x, z), sw = swampAt(x, z), edge = Math.min(1, beyond(x, z) / 20);
      if (off < ROAD_HALF + 1.2 + (1 - t) * 3.5 || sw > 0.5) continue;
      if (z < NZ && (slopeAt(x, z) > 0.85 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 30)) continue;
      // canyon country: keep the big trees off the rims, so you can see over the edge, and thin them on the floor so the walls show
      let small = 1;
      if (z < NZ && north(z) > 660 && north(z) < 1140) {
        const h = heightAt(x, z);
        if (Math.abs(heightAt(x + 7, z) - h) > 9 || Math.abs(heightAt(x - 7, z) - h) > 9) continue;
        if (h < 6) { if (rng() < 0.85) continue; small = 0.5; } // only a few young trees down there
      }
      if (rng() > (0.7 + 0.3 * t) * (0.45 + 0.55 * edge)) continue;
      if (sw > 0.2 && rng() > 0.35) continue;
      if (crowded(x, z, 1.3)) continue;
      const tall = rng.range(8, 15) * (1 + t * 0.45) * (sw > 0.2 ? 0.8 : 1) * small;
      tree(x, z, tall);
      // lianas hanging from the canopy
      for (let l = small < 1 ? 0 : rng.int(2, 5); l > 0; l--) {
        const a = rng() * 6.283, d = tall * rng.range(0.15, 0.35), lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d, top = tall * rng.range(0.6, 0.85), len = rng.range(2, top - 0.8);
        for (let y = top; y > top - len; y -= 0.45) leaf(lx + Math.sin(y * 1.3) * 0.1, y, lz + Math.cos(y * 1.1) * 0.1, Math.cos(a + y), 0.05, Math.sin(a + y), 0.5, TILE.ivy, 0.95, 0.35);
      }
      grown++;
    }
    // now and then a giant: a far taller, thicker tree wrapped in climbable vines, with a lookout crown (own dice, so nothing else shifts)
    const giants = [], grng = makeRng(seed, `giant:${i}:${j}`);
    if (grng() < GIANT_RARITY) {
      for (let n = 0; n < 12; n++) {
        const x = grng.range(x0 + 8, x1 - 8), z = grng.range(z0 + 8, z1 - 8);
        if (z < NZ + 20 || !wild(x, z) || beyond(x, z) < 30 || roadDist(x, z) < ROAD_HALF + 8 || swampAt(x, z) > 0.2 || crowded(x, z, 7)) continue;
        lift = 0;
        giants.push(growGiant({ x, z, rng: grng, cards, solid, own }));
        break;
      }
    }
    for (let n = 0; n < 16; n++) { // stones, root heaves and fallen masonry
      const x = rng.range(x0, x1), z = rng.range(z0, z1);
      if (!wild(x, z) || swampAt(x, z) > 0.5) continue;
      rubble.push([x, z, rng.range(0.2, 0.9) * (1 + depth(x, z)), surfaceAt(x, z)]);
    }

    // old cars: in the lanes, across the road, in pile-ups and in the ditches
    const park = (x, z, yaw, sunk = 0) => {
      if (crowded(x, z, 4)) return;
      lift = 0;
      const car = new THREE.Mesh(wrecks.far, wrecks.materials[Math.floor(rng() * wrecks.materials.length)]);
      car.position.set(x, rng.range(-0.12, -0.06) - sunk, z);
      car.rotation.set(sunk ? rng.range(-0.18, 0.18) : 0, yaw, rng.range(-0.04, 0.04) + (sunk ? rng.range(-0.25, 0.25) : 0), 'YXZ');
      car.scale.setScalar(SCALE);
      car.updateMatrix();
      car.matrixAutoUpdate = false;
      root.add(car);
      cars.push(car);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      for (const kk of [-1.35, 0, 1.35]) own({ x: x + sin * kk, z: z + cos * kk, r: 0.95, h: 1.4 });
      for (let c = 0; c < 4; c++) { // vines over the body
        const side = rng() < 0.5 ? -1 : 1, on0 = rng.range(-1.8, 1.8), reach = rng.range(0.5, 1.3);
        for (let j = 0; j < 13; j++) {
          const on = on0 + rng.range(-0.9, 0.9), out = side * rng.range(0.7, 0.98), h = rng.range(0.15, 0.3 + reach) - sunk;
          if (h < 0) continue;
          leaf(x + cos * out + sin * on, h, z - sin * out + cos * on, cos * side, rng.range(0.2, 0.9), -sin * side, rng.range(0.5, 0.95), TILE.ivy, 0.95, 0.1);
        }
      }
      for (let j = 0; j < 14; j++) { const out = rng.range(-0.55, 0.55), on = rng.range(-1.5, 1.4); leaf(x + cos * out + sin * on, rng.range(1.12, 1.4) - sunk, z - sin * out + cos * on, rng.range(-0.4, 0.4), 1, rng.range(-0.4, 0.4), rng.range(0.5, 0.9), TILE.ivy, 0.9, 0.1); }
    };
    const put = (z, off, yaw) => {
      const [x, zz] = at(z)(off), sw = swampAt(x, zz);
      if (sw > 0.85 || !mine(x, zz) || near(x, zz, 5)) return;
      park(x, zz, yaw, sw > 0.25 ? 0.15 + sw * 0.5 : 0);
    };
    // the road (south of the city only): wrecks and signs, only along the stretch inside this square
    const road = z1 > EDGE && (() => { for (let z = Math.max(z0, EDGE); z <= z1; z += 5) { const rx = roadX(z); if (rx > x0 - 10 && rx < x1 + 10) return true; } return false; })();
    const mine = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1 && z > EDGE + 2;
    if (road) {
    for (let z = z0 + rng.range(2, 10); z < z1; z += rng.range(11, 24)) {
      const lane = rng() < 0.5 ? -1 : 1;
      put(z, lane * rng.range(1.5, 2.6), roadYaw(z) + (lane < 0 ? 0 : Math.PI) + rng.range(-0.25, 0.25));
    }
    if (rng() < 0.35) { const z = rng.range(z0 + 4, z1 - 4); put(z, rng.range(-2, 2), roadYaw(z) + Math.PI / 2 + rng.range(-0.7, 0.7)); }
    if (rng() < 0.3) { const zc = rng.range(z0 + 10, z1 - 10); for (let j = 0; j < 4; j++) put(zc + rng.range(-8, 8), rng.range(-3, 3), roadYaw(zc) + rng.range(-1.8, 1.8)); }
    for (let j = rng.int(0, 2); j > 0; j--) { const z = rng.range(z0, z1); put(z, (rng() < 0.5 ? -1 : 1) * rng.range(5.8, 18), roadYaw(z) + rng.range(-2.6, 2.6)); }

    // signs on the verges
    for (let z = z0 + rng.range(2, 12); z < z1; z += rng.range(14, 30)) {
      const side = rng() < 0.5 ? -1 : 1, [x, zz] = at(z)(side * (ROAD_HALF + rng.range(0.9, 2.2))), yaw = roadYaw(z), fate = rng();
      if (swampAt(x, zz) > 0.3 || !mine(x, zz) || near(x, zz, 3)) continue;
      const mesh = signs.make(rng.int(0, SIGN_KINDS - 1));
      const lean = fate < 0.55 ? rng.range(-0.06, 0.06) : fate < 0.88 ? rng.range(0.18, 0.5) * (rng() < 0.5 ? -1 : 1) : 1.45 * (rng() < 0.5 ? -1 : 1);
      mesh.position.set(x, fate >= 0.88 ? 0.12 : -0.05, zz);
      mesh.rotation.set(0, yaw + (rng() < 0.5 ? 0 : Math.PI) + Math.PI / 2 + rng.range(-0.4, 0.4), lean, 'YXZ');
      root.add(mesh);
      standing.push(mesh);
      if (fate < 0.88) own({ x, z: zz, r: 0.12, h: 2.2 });
    }

    }

    // the house itself, and no grass inside it
    let house = null, clearing = null;
    if (home) {
      clearing = [home.x - home.w / 2 - 0.5, home.x + home.w / 2 + 0.5, home.z - home.d / 2 - 0.5, home.z + home.d / 2 + 0.5];
      mask.clear(clearing);
      house = towers.addHome(home);
    }

    // fill the gaps overhead: broad sheets of leaf between the boughs (own dice, so nothing else shifts; added last, so
    // the lower graphics levels, which show only the first part of the cards, leave some of these out)
    const fill = makeRng(seed, `canopy:${i}:${j}`);
    for (const [tx, tz, tall, R, base] of crowns) for (let k = 0; k < 48; k++) {
      const a = fill() * 6.283, q = Math.sqrt(fill()) * R * 1.6, c = fill.pick(GREENS), size = fill.range(1.7, 3), shade = fill.range(0.75, 1.25);
      cards.add(tx + Math.cos(a) * q, base + tall * fill.range(0.74, 1.08), tz + Math.sin(a) * q, fill.range(-0.7, 0.7), 1, fill.range(-0.7, 0.7), size, size, fill() * 6.283, c[0] * shade, c[1] * shade, c[2] * shade, TILE.canopy, 0.45);
    }

    // put it all in the world
    const meshes = [];
    const leafM = leafMesh(cards.pack(), leaves);
    meshes.push(leafM);
    if (solid.length) meshes.push(new THREE.Mesh(mergeGeometries(solid), woodMaterial));
    if (rubble.length) {
      const rocks = new THREE.InstancedMesh(rockShape, rockMaterial, rubble.length), o = new THREE.Object3D();
      rubble.forEach(([x, z, s, y], i) => {
        o.position.set(x, y + s * 0.12, z);
        o.rotation.set(rng() * 3, rng() * 3, rng() * 3);
        o.scale.set(s * rng.range(0.7, 1.8), s * rng.range(0.25, 0.8), s * rng.range(0.7, 1.4));
        o.updateMatrix();
        rocks.setMatrixAt(i, o.matrix);
        if (s > 0.9) own({ x, z, r: s * 0.5, y, h: s });
      });
      rocks.frustumCulled = false;
      meshes.push(rocks);
    }
    root.add(...meshes);
    const blades = [];
    for (let cz = z0 / 10; cz < z1 / 10; cz++) for (let cx = x0 / 10; cx < x1 / 10; cx++) {
      if (cx >= -CITY_GRASS && cx < CITY_GRASS && cz >= -CITY_GRASS && cz < CITY_GRASS) continue; // the city's grass is already there
      const g = grass.add(cx, cz);
      if (g) blades.push(g);
    }
    return { meshes, leafM, total: leafM.count, cars, standing, colliders, blades, house, clearing, giants };
  }

  function drop(c) {
    for (const m of c.meshes) { root.remove(m); m.geometry.dispose(); m.dispose?.(); }
    for (const car of c.cars) root.remove(car);
    for (const s of c.standing) root.remove(s);
    c.colliders.forEach(removeCollider);
    c.blades.forEach((g) => grass.remove(g));
    if (c.house) towers.removeHome(c.house);
    if (c.clearing) mask.unclear(c.clearing);
  }

  let density = 1;
  return {
    /** build the lengths ahead (one a call, so walking never stalls) and let go of those far behind */
    update(x, z) {
      const ic = Math.floor(x / CH), jc = Math.floor(z / CH);
      for (const [key, c] of live) if (Math.abs(c.i - ic) > RING + 1 || Math.abs(c.j - jc) > RING + 1) { drop(c); live.delete(key); }
      // nearest first, one a call, so walking never stalls; squares wholly inside the city have nothing to build
      let best = null, bd = 1e9;
      for (let i = ic - RING; i <= ic + RING; i++) for (let j = jc - RING; j <= jc + RING; j++) {
        if (live.has(`${i}:${j}`)) continue;
        const far = Math.max(Math.abs(i * CH + CH / 2), Math.abs(j * CH + CH / 2)) - CH / 2;
        if (far < EDGE - 40) continue;
        const d = Math.hypot(i - ic, j - jc);
        if (d < bd) { bd = d; best = [i, j]; }
      }
      if (best) {
        const c = Object.assign(build(...best), { i: best[0], j: best[1] });
        c.leafM.count = Math.floor(c.total * density);
        live.set(`${best[0]}:${best[1]}`, c);
      }
    },
    /** how many leaf cards to show (graphics level) */
    density(d) { density = d; for (const c of live.values()) c.leafM.count = Math.floor(c.total * d); },
    /** detailed cars close by, light ones further off */
    focus(x, z, reach) {
      for (const c of live.values()) for (const car of c.cars) {
        const d = Math.hypot(car.position.x - x, car.position.z - z);
        car.geometry = d < reach ? wrecks.near : wrecks.far;
        car.visible = d < 95;
      }
    },
    /** the giant climbing trees in the squares built so far */
    giants() { const a = []; for (const c of live.values()) for (const g of c.giants) a.push(g); return a; },
    /** is this square of jungle built yet? */
    has(i, j) { return live.has(`${i}:${j}`); },
    dispose() { for (const c of live.values()) drop(c); live.clear(); rockShape.dispose(); rockMaterial.dispose(); woodMaterial.dispose(); },
  };
}
