// Draws the land north of the city (terrain.js): 64 m tiles streamed round the player, with water, trees, rocks and
// shrubs, plus a coarse silhouette of the mountain that can be seen from a long way off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { NOISE_GLSL, U, fogUniforms } from './shared.js';
import { Cards, GREENS, TILE } from './leaf.js';
import { leafMesh } from './materials.js';
import { tint } from './greens.js';
import { NZ, SUMMIT, WATER, heightAt, north, trailX, riverDist, vnoise } from './terrain.js';

const CH = 64;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = (hex) => new THREE.Color(hex);
const GRASS = C('#3f5a24'), MOSS = C('#2b4420'), DIRT = C('#6a5034'), SAND = C('#8a7a55'), BED = C('#2a3026'),
  ROCK = C('#6d6c66'), RED = C('#8a5136'), RED2 = C('#a8704a'), SCREE = C('#77736a'), SNOW = C('#d5dde2');

/** Ground colour from where it is, how high and how steep. */
function colourAt(out, x, z, h, slope) {
  const d = north(z), n = vnoise(x / 7, z / 7), n2 = vnoise(x / 2.3, z / 2.3);
  out.copy(MOSS).lerp(GRASS, n);
  if (riverDist(x, z) < 34 && h < 1.2) out.copy(h < -0.6 ? BED : SAND);
  const canyon = smooth(650, 700, d) * (1 - smooth(1130, 1200, d));
  if (canyon > 0) {
    const band = (Math.sin(h * 0.9 + n * 2) + 1) / 2;
    const rock = band > 0.5 ? RED : RED2;
    if (slope > 0.8) out.lerp(rock, canyon);
    else if (h < 6) out.lerp(SAND, canyon * 0.7);
    else out.lerp(DIRT, canyon * n2 * 0.7);
  }
  if (d > 1140) out.lerp(SCREE, smooth(1140, 1280, d) * (0.45 + 0.5 * n));
  if (slope > 0.95 && canyon < 0.5) out.lerp(ROCK, smooth(0.95, 1.4, slope));
  if (h > 140) out.lerp(SNOW, smooth(140, 175, h + n * 18) * (slope > 1.3 ? 0.3 : 1) * (0.15 + 0.85 * smooth(0.45, 0.62, n2 * 0.5 + n * 0.5))
    * smooth(20, 34, Math.hypot(x - SUMMIT.x, z - SUMMIT.z))); // bare, warm rock round the machine; snow in patches beyond
  const track = 1 - smooth(1.4, 3.2, Math.abs(x - trailX(z)) + (n2 - 0.5) * 1.6);
  if (track > 0 && h > WATER) out.lerp(DIRT, track * 0.85);
  return out.multiplyScalar(0.85 + n2 * 0.3);
}

function makeTerrainMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = U.night;
    shader.vertexShader = 'varying vec3 vW;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = 'uniform float uNight; varying vec3 vW;\n' + NOISE_GLSL + '\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = vW.xz + vW.y * vec2(0.37, 0.61);
        diffuseColor.rgb *= 0.62 + 0.45 * noise2(p * 1.9) + 0.3 * noise2(p * 7.0);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(0.05, 0.085, 0.12) * uNight;'); // moonlight, so the ground reads at night
  };
  return m;
}

const water = () => new THREE.ShaderMaterial({
  fog: true, transparent: true, uniforms: Object.assign(fogUniforms(), { uTime: U.time, uSky: U.sky }),
  vertexShader: `varying vec3 vW;
    #include <fog_pars_vertex>
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `uniform float uTime; uniform vec3 uSky; varying vec3 vW;
    #include <fog_pars_fragment>
    ${NOISE_GLSL}
    void main(){
      vec2 p = vW.xz * vec2(0.35, 0.9) + vec2(-uTime * 0.7, 0.0);
      float ripple = noise2(p) * 0.6 + noise2(p * 2.7 + vec2(-uTime * 0.9, 3.0)) * 0.4;
      vec3 view = normalize(cameraPosition - vW);
      float fres = pow(1.0 - clamp(abs(view.y), 0.0, 1.0), 3.0);
      vec3 c = mix(vec3(0.006, 0.022, 0.026), uSky * 1.6 + 0.02, fres * 0.6 + smoothstep(0.62, 0.9, ripple) * 0.5);
      gl_FragColor = vec4(c, 0.86);
      #include <fog_fragment>
    }`,
});

export function makeNorth({ root, seed, leaves, cells, clearings }) {
  const live = new Map();
  const material = makeTerrainMaterial(), waterMat = water();
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true });
  const rockMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
  const rockShape = new THREE.DodecahedronGeometry(0.6, 0);
  const pine = mergeGeometries([
    tint(new THREE.CylinderGeometry(0.1, 0.18, 2.2, 6).translate(0, 1.1, 0), '#3a2c20'),
    tint(new THREE.ConeGeometry(1.7, 3, 7).translate(0, 3, 0), '#1d3a24'),
    tint(new THREE.ConeGeometry(1.3, 2.6, 7).translate(0, 4.4, 0), '#234428'),
    tint(new THREE.ConeGeometry(0.85, 2.2, 7).translate(0, 5.8, 0), '#2b4e2d'),
  ]);
  const key8 = (x, z) => `${Math.floor(x / 8)}:${Math.floor(z / 8)}`;
  const clear = (x, z, m) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + m) || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 34;

  /** Tile (i, j): x from i * CH, z from NZ - (j + 1) * CH to NZ - j * CH. res = metres per quad. */
  function build(i, j, res) {
    const x0 = i * CH, z1 = NZ - j * CH, z0 = z1 - CH, n = CH / res;
    const pos = [], col = [], index = [], colour = new THREE.Color();
    let low = 1e9;
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) {
      const x = x0 + a * res, z = z0 + b * res, h = heightAt(x, z);
      const slope = Math.hypot(heightAt(x + 1.2, z) - heightAt(x - 1.2, z), heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
      colourAt(colour, x, z, h, slope);
      pos.push(x, h, z); col.push(colour.r, colour.g, colour.b);
      low = Math.min(low, h);
    }
    const W = n + 1;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const v = b * W + a; index.push(v, v + W, v + 1, v + 1, v + W, v + W + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    // skirts hide the hairline cracks between tiles of different detail
    const edge = [];
    for (let a = 0; a < n; a++) edge.push([a, a + 1], [n * W + a + 1, n * W + a], [(a + 1) * W, a * W], [a * W + n, (a + 1) * W + n]);
    const p = g.attributes.position, nm = g.attributes.normal, c = g.attributes.color;
    const sp = [...p.array], sn = [...nm.array], sc = [...c.array], si = [...index];
    for (const [a, b] of edge) {
      const base = sp.length / 3;
      for (const [v, drop] of [[a, 0], [b, 0], [a, 4], [b, 4]]) { sp.push(p.getX(v), p.getY(v) - drop, p.getZ(v)); sn.push(nm.getX(v), nm.getY(v), nm.getZ(v)); sc.push(c.getX(v), c.getY(v), c.getZ(v)); }
      si.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    const full = new THREE.BufferGeometry();
    full.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    full.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3));
    full.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    full.setIndex(si);
    g.dispose();
    const meshes = [new THREE.Mesh(full, material)];
    meshes[0].layers.set(1);
    if (low < WATER && riverDist(x0 + CH / 2, z0 + CH / 2) < 90) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(CH, CH).rotateX(-Math.PI / 2).translate(x0 + CH / 2, WATER, z0 + CH / 2), waterMat);
      w.layers.set(1);
      meshes.push(w);
    }

    // growth
    const rng = makeRng(seed, `north:${i}:${j}`);
    const cards = new Cards(), rocks = [], pines = [], trunks = [], colliders = [];
    const own = (c) => { colliders.push(c); const k = key8(c.x, c.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(c); };
    const steep = (x, z) => Math.hypot(heightAt(x + 1.5, z) - heightAt(x - 1.5, z), heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) / 3;
    const leaf = (x, y, z, nx, ny, nz, size, tile, shade, sway) => { const c2 = rng.pick(GREENS); cards.add(x, y, z, nx, ny, nz, size, size, rng.range(-0.5, 0.5), c2[0] * shade, c2[1] * shade, c2[2] * shade, tile, sway); };
    for (let k = 0; k < 190; k++) {
      const x = rng.range(x0, x0 + CH), z = rng.range(z0, z1), y = heightAt(x, z), d = north(z);
      const kind = rng(), size = rng.range(0.6, 1.8);
      if (y < WATER + 0.3 || steep(x, z) > 0.8 || clear(x, z, 1) || Math.abs(x - trailX(z)) < 3) continue;
      if (y > 150) continue;
      const dry = (d > 680 && d < 1160) || d > 1200;
      if (kind < (dry ? 0.05 : 0.17) && y < 120) {
        if (d < 640) { // broad jungle trees in the lower country
          const tall = rng.range(7, 13);
          trunks.push(tint(new THREE.CylinderGeometry(tall * 0.02, tall * 0.045, tall * 0.85, 6).translate(x, y + tall * 0.4, z), '#3a3228'));
          for (let l = 0; l < 70; l++) { const a = rng() * 6.283, v = rng.range(-1, 1), q = Math.sqrt(1 - v * v) * tall * 0.3; leaf(x + Math.cos(a) * q, y + tall * 0.83 + v * tall * 0.18, z + Math.sin(a) * q, Math.cos(a), v + 0.3, Math.sin(a), rng.range(1.2, 2.3), TILE.canopy, 0.85 + v * 0.4, 0.45); }
          own({ x, z, r: tall * 0.045, y, h: tall });
        } else { const s = rng.range(0.7, 1.5); pines.push([x, y - 0.2, z, s]); own({ x, z, r: 0.2 * s, y, h: 6 * s }); }
      } else if (kind < 0.62) {
        if (dry && rng() < 0.6) continue;
        const tile = rng() < 0.5 ? TILE.fern : TILE.broad;
        for (let l = 0; l < 4; l++) { const a = (l / 4) * 6.283 + rng(); leaf(x + Math.cos(a) * size * 0.15, y + size * 0.42, z + Math.sin(a) * size * 0.15, Math.cos(a), 0.35, Math.sin(a), size, tile, dry ? 0.7 : 1.1, 0.2); }
      } else if (kind < 0.8) {
        const s = rng.range(0.3, 1.4) * (d > 1150 ? 1.8 : 1);
        rocks.push([x, y, z, s, d > 690 && d < 1150]);
        if (s > 0.9) own({ x, z, r: s * 0.55, y, h: s * 0.8 });
      }
    }
    // hanging vines on the canyon walls, to show where a climb is
    if (north(z0) > 640) for (let k = 0; k < 60; k++) {
      const x = rng.range(x0, x0 + CH), z = rng.range(z0, z1), d = north(z);
      if (d < 690 || d > 1140) continue;
      const gx = heightAt(x + 1, z) - heightAt(x - 1, z), gz = heightAt(x, z + 1) - heightAt(x, z - 1), s = Math.hypot(gx, gz);
      if (s < 8) continue;
      let y = heightAt(x, z);
      for (let l = 0; l < 14; l++) { const px = x - (gx / s) * l * 0.12, pz = z - (gz / s) * l * 0.12; y = heightAt(px, pz); leaf(px - (gx / s) * 0.25, y, pz - (gz / s) * 0.25, -gx / s, 0.15, -gz / s, 0.9, TILE.ivy, 0.9, 0.08); }
    }
    if (cards.count) meshes.push(leafMesh(cards.pack(), leaves));
    if (trunks.length) meshes.push(new THREE.Mesh(mergeGeometries(trunks), wood));
    for (const g2 of trunks) g2.dispose();
    const o = new THREE.Object3D();
    if (rocks.length) {
      const m = new THREE.InstancedMesh(rockShape, rockMat, rocks.length);
      rocks.forEach(([x, y, z, s, red], k) => {
        o.position.set(x, y + s * 0.1, z); o.rotation.set(rng() * 3, rng() * 3, rng() * 3); o.scale.set(s * rng.range(0.8, 1.6), s * rng.range(0.4, 0.9), s * rng.range(0.8, 1.4)); o.updateMatrix();
        m.setMatrixAt(k, o.matrix); m.setColorAt(k, colour.copy(red ? RED : ROCK).multiplyScalar(rng.range(0.7, 1.15)));
      });
      m.computeBoundingSphere();
      meshes.push(m);
    }
    if (pines.length) {
      const m = new THREE.InstancedMesh(pine, wood, pines.length);
      pines.forEach(([x, y, z, s], k) => { o.position.set(x, y, z); o.rotation.set(0, rng() * 6.3, 0); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
      m.computeBoundingSphere();
      meshes.push(m);
    }
    root.add(...meshes);
    return { meshes, colliders };
  }

  function drop(t) {
    for (const m of t.meshes) {
      root.remove(m);
      if (m.geometry !== rockShape && m.geometry !== pine) m.geometry.dispose();
      m.dispose?.();
    }
    for (const c of t.colliders) { const a = cells.get(key8(c.x, c.z)); const i = a ? a.indexOf(c) : -1; if (i >= 0) a.splice(i, 1); }
  }

  // the mountain seen from far away: a coarse, flat-shaded copy that sits a little under the real ground
  const far = (() => {
    const g = new THREE.PlaneGeometry(1000, 1000, 50, 50).rotateX(-Math.PI / 2).translate(SUMMIT.x, 0, SUMMIT.z);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), r = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
      p.setY(k, r > 470 ? -20 : heightAt(x, z) - 9 - smooth(300, 470, r) * 50);
    }
    const m = new THREE.ShaderMaterial({
      uniforms: { sky: U.sky, fade: { value: 0 } }, transparent: true, depthWrite: true,
      vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 sky; uniform float fade; varying float vY; void main(){ vec3 c = sky * mix(0.95, 0.35, smoothstep(5.0, 120.0, vY)); c = mix(c, sky * 2.6 + 0.015, smoothstep(150.0, 185.0, vY)); gl_FragColor = vec4(c, fade * smoothstep(-10.0, 30.0, vY)); }',
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = -0.5;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  })();

  return {
    /** Build what is near (a couple of tiles a call) and drop what is far. view = how far you can see. */
    update(x, z, view, count = 2) {
      const reach = view + 40;
      const want = [];
      const ic = Math.floor(x / CH), jc = Math.floor((NZ - z) / CH), ring = Math.ceil(reach / CH);
      for (let i = ic - ring; i <= ic + ring; i++) for (let j = Math.max(0, jc - ring); j <= jc + ring; j++) {
        const dist = Math.hypot(Math.max(0, Math.abs(x - (i + 0.5) * CH) - CH / 2), Math.max(0, Math.abs(z - (NZ - (j + 0.5) * CH)) - CH / 2));
        if (dist > reach) continue;
        want.push([i, j, dist < 40 ? 2 : 4, dist]);
      }
      for (const [k, t] of live) if (Math.hypot(x - (t.i + 0.5) * CH, z - (NZ - (t.j + 0.5) * CH)) > reach + CH * 1.6) { drop(t); live.delete(k); }
      want.sort((a, b) => a[3] - b[3]);
      let made = 0;
      for (const [i, j, res] of want) {
        const k = `${i}:${j}`, was = live.get(k);
        if (was && was.res <= res) continue;
        const t = Object.assign(build(i, j, res), { i, j, res });
        if (was) drop(was);
        live.set(k, t);
        if (++made >= count) break;
      }
    },
    /** fade the distant mountain in (0..1) */
    horizon(k) { far.material.uniforms.fade.value = k; far.visible = k > 0.01; },
    get tiles() { return live.size; },
    dispose() {
      for (const t of live.values()) drop(t);
      live.clear();
      root.remove(far); far.geometry.dispose(); far.material.dispose();
      material.dispose(); waterMat.dispose(); wood.dispose(); rockMat.dispose(); rockShape.dispose(); pine.dispose();
    },
  };
}
