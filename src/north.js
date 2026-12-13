// Draws the land north of the city (terrain.js): 64 m tiles streamed round the player, with water, trees, rocks and
// shrubs, plus a coarse silhouette of the mountain that can be seen from a long way off.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { NOISE_GLSL, U, fogUniforms } from './shared.js';
import { RIPPLES } from './ground.js';
import { Cards, GREENS, TILE } from './leaf.js';
import { leafMesh } from './materials.js';
import { tint } from './greens.js';
import { NZ, SUMMIT, WATER, heightAt, north, trailX, vnoise, canyonCut } from './terrain.js';

const CH = 64;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b); // the same linear numbers the flat jungle floor uses
const MOULD = rgb(0.018, 0.028, 0.01), MOSS = rgb(0.04, 0.08, 0.016), BRIGHT = rgb(0.06, 0.11, 0.02), EARTH = rgb(0.07, 0.045, 0.022),
  BED = rgb(0.012, 0.02, 0.012), ROCK = rgb(0.075, 0.08, 0.065), RED = rgb(0.2, 0.09, 0.048), RED2 = rgb(0.26, 0.15, 0.072);

/** Ground colour: moss and leaf mould everywhere; bare rock only where it is too steep to hold anything, and moss creeping over that. */
function colourAt(out, x, z, h, slope) {
  const d = north(z), n = vnoise(x / 7, z / 7), n2 = vnoise(x / 2.3, z / 2.3), n3 = vnoise(x / 4.1 + 9, z / 4.1);
  out.copy(MOULD).lerp(MOSS, n).lerp(BRIGHT, smooth(0.6, 0.85, n3) * 0.7);
  if (h < -0.05) out.lerp(BED, smooth(-0.05, -0.5, h));
  const canyon = smooth(650, 700, d) * (1 - smooth(1130, 1200, d));
  const steep = smooth(0.85, 1.6, slope);
  if (steep > 0) {
    const band = (Math.sin(h * 0.9 + n * 2) + 1) / 2;
    const rock = canyon > 0.5 ? (band > 0.5 ? RED : RED2) : ROCK;
    out.lerp(rock, steep * (1 - smooth(0.42, 0.7, n3 * 0.6 + n * 0.4) * (canyon > 0.5 ? 0.55 : 0.8)));
  }
  const track = 1 - smooth(0.9, 2.4, Math.abs(x - trailX(z)) + (n2 - 0.5) * 1.6);
  if (track > 0 && h > WATER) out.lerp(EARTH, track * 0.6);
  return out.multiplyScalar(0.7 + n2 * 0.6);
}

/** Lit the way the flat ground is (by the mood's ambient light), so there is no seam where the hills begin. */
function makeTerrainMaterial(ground) {
  return new THREE.ShaderMaterial({
    fog: true, vertexColors: true, uniforms: Object.assign(fogUniforms(), { ambient: ground.ambient, uClip: { value: 0 } }),
    vertexShader: `varying vec3 vW, vC; varying float vUp;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = color; vUp = normal.y; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 ambient; uniform float uClip; varying vec3 vW, vC; varying float vUp;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}
      void main(){
        if (uClip > 0.5 && vW.y < 0.03) discard; // in the mirror pass, nothing under the water may hide the reflection
        vec2 p = vW.xz + vW.y * vec2(0.37, 0.61);
        float grit = noise2(p * 9.0), blotch = noise2(p * 0.9);
        vec3 c = vC * (0.45 + 0.55 * blotch + 0.55 * grit);
        c = mix(c, vec3(0.12, 0.07, 0.02), step(0.84, noise2(p * 6.0 + 31.0)) * step(0.55, noise2(p * 0.5)) * 0.8); // fallen leaves
        gl_FragColor = vec4(c * ambient * (0.55 + 0.45 * clamp(vUp, 0.0, 1.0)), 1.0);
        #include <fog_fragment>
      }`,
  });
}

/** River and stream: the swamps' black, mirroring water, with a current and the ripples you make. */
const water = (ground) => new THREE.ShaderMaterial({
  fog: true,
  uniforms: Object.assign(fogUniforms(), { uTime: U.time, uSky: U.sky, mirror: ground.mirror, mirrorMatrix: ground.mirrorMatrix, useMirror: ground.useMirror, ripples: ground.ripples }),
  vertexShader: `uniform mat4 mirrorMatrix; varying vec3 vW; varying vec4 vMirror;
    #include <fog_pars_vertex>
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vMirror = mirrorMatrix * w; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    }`,
  fragmentShader: `uniform float uTime, useMirror; uniform vec3 uSky; uniform sampler2D mirror; uniform vec4 ripples[${RIPPLES}]; varying vec3 vW; varying vec4 vMirror;
    #include <fog_pars_fragment>
    ${NOISE_GLSL}
    void main(){
      vec2 w = vW.xz, flow = vec2(-uTime * 0.35, uTime * 0.12);
      vec2 slope = (vec2(noise2(w * 1.1 + flow), noise2(w * 1.1 + flow + 17.0)) - 0.5) * 0.022 + (vec2(noise2(w * 3.6 - flow * 2.0), noise2(w * 3.6 + 5.0 + flow)) - 0.5) * 0.008;
      for (int i = 0; i < ${RIPPLES}; i++) {
        float sc = clamp(ripples[i].w, 0.3, 4.0), life = 1.6 + 0.7 * clamp(sc - 1.0, 0.0, 2.0);
        float age = uTime - ripples[i].z;
        if (age < 0.0 || age > life) continue;
        vec2 d = w - ripples[i].xy;
        float r = length(d), ring = r - age * 0.75 * (0.7 + 0.45 * sc);
        slope += d / max(r, 0.001) * sin(ring * 34.0 / sqrt(sc)) * exp(-ring * ring * 60.0 / sc) * (1.0 - age / life) * 0.07 * (0.4 + 0.9 * sc);
      }
      vec3 view = normalize(cameraPosition - vW);
      float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 4.0);
      vec3 shine = uSky * 0.8;
      if (useMirror > 0.5) shine = textureLod(mirror, vMirror.xy / vMirror.w + slope * vec2(1.0, 2.2), 0.0).rgb;
      vec3 c = mix(vec3(0.004, 0.012, 0.01), shine, 0.55 + fres * 0.45);
      gl_FragColor = vec4(c, 1.0);
      #include <fog_fragment>
    }`,
});

export function makeNorth({ root, seed, leaves, cells, clearings, ground }) {
  const live = new Map();
  const material = makeTerrainMaterial(ground), waterMat = water(ground);
  const wood = new THREE.MeshLambertMaterial({ vertexColors: true });
  const rockMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
  const MOSSY = new THREE.Color('#4c6136'), STONE = new THREE.Color('#66705a'), REDSTONE = new THREE.Color('#7a5138');
  const rockShape = new THREE.DodecahedronGeometry(0.6, 0);
  const pine = mergeGeometries([
    tint(new THREE.CylinderGeometry(0.1, 0.18, 2.2, 6).translate(0, 1.1, 0), '#3a2c20'),
    tint(new THREE.ConeGeometry(1.7, 3, 7).translate(0, 3, 0), '#1d3a24'),
    tint(new THREE.ConeGeometry(1.3, 2.6, 7).translate(0, 4.4, 0), '#234428'),
    tint(new THREE.ConeGeometry(0.85, 2.2, 7).translate(0, 5.8, 0), '#2b4e2d'),
  ]);
  const key8 = (x, z) => `${Math.floor(x / 8)}:${Math.floor(z / 8)}`;
  const clear = (x, z, m) => clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + m) || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 16;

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
    meshes[0].layers.enable(1); // on both layers: the water mirrors the banks and canyon walls
    if (low < WATER) {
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
    for (let k = 0; k < 90; k++) { // only what gives the distance its shape: the jungle itself (wilds.js) fills in close by
      const x = rng.range(x0, x0 + CH), z = rng.range(z0, z1), y = heightAt(x, z), d = north(z);
      const kind = rng(), size = rng.range(0.6, 1.8);
      if (y < WATER + 0.3 || steep(x, z) > 0.85 || clear(x, z, 1) || Math.abs(x - trailX(z)) < 3) continue;
      if (kind < 0.3 && (canyonCut(x, z) < 0.5 || d < 660 || d > 1140)) {
        if (d < 700 || rng() < 0.45) { // broad jungle trees, all the way up
          const tall = rng.range(7, 13) * (y > 130 ? 0.7 : 1);
          trunks.push(tint(new THREE.CylinderGeometry(tall * 0.02, tall * 0.045, tall * 0.85, 6).translate(x, y + tall * 0.4, z), '#3a3228'));
          for (let l = 0; l < 45; l++) { const a = rng() * 6.283, v = rng.range(-1, 1), q = Math.sqrt(1 - v * v) * tall * 0.32; leaf(x + Math.cos(a) * q, y + tall * 0.83 + v * tall * 0.18, z + Math.sin(a) * q, Math.cos(a), v + 0.3, Math.sin(a), rng.range(1.8, 3.1), TILE.canopy, 0.85 + v * 0.4, 0.45); }
          own({ x, z, r: tall * 0.045, y, h: tall });
        } else { const s = rng.range(0.7, 1.5); pines.push([x, y - 0.2, z, s]); own({ x, z, r: 0.2 * s, y, h: 6 * s }); }
      } else if (kind < 0.45) {
        const s = rng.range(0.3, 1.4) * (d > 1150 ? 1.6 : 1);
        rocks.push([x, y, z, s, d > 690 && d < 1150]);
        if (s > 0.9) own({ x, z, r: s * 0.55, y, h: s * 0.8 });
      }
    }
    // ivy and hanging vines over every steep face: canyon walls, river banks, the mountain's flanks
    for (let k = 0; k < 300; k++) {
      const x = rng.range(x0, x0 + CH), z = rng.range(z0, z1);
      const gx = heightAt(x + 1, z) - heightAt(x - 1, z), gz = heightAt(x, z + 1) - heightAt(x, z - 1), s = Math.hypot(gx, gz);
      if (s < 2 || clear(x, z, 0)) continue;
      const long = rng.int(3, 11);
      for (let l = 0; l < long; l++) {
        const px = x - (gx / s) * l * 0.16 + rng.range(-0.3, 0.3), pz = z - (gz / s) * l * 0.16 + rng.range(-0.3, 0.3);
        leaf(px - (gx / s) * 0.25, heightAt(px, pz) + 0.05, pz - (gz / s) * 0.25, -gx / s, 0.35, -gz / s, rng.range(0.7, 1.4), rng() < 0.8 ? TILE.ivy : TILE.fern, rng.range(0.8, 1.2), 0.1);
      }
    }
    if (cards.count) meshes.push(leafMesh(cards.pack(), leaves));
    if (trunks.length) meshes.push(new THREE.Mesh(mergeGeometries(trunks), wood));
    for (const g2 of trunks) g2.dispose();
    const o = new THREE.Object3D();
    if (rocks.length) {
      const m = new THREE.InstancedMesh(rockShape, rockMat, rocks.length);
      rocks.forEach(([x, y, z, s, red], k) => {
        o.position.set(x, y + s * 0.1, z); o.rotation.set(rng() * 3, rng() * 3, rng() * 3); o.scale.set(s * rng.range(0.8, 1.6), s * rng.range(0.4, 0.9), s * rng.range(0.8, 1.4)); o.updateMatrix();
        m.setMatrixAt(k, o.matrix); m.setColorAt(k, colour.copy(red ? REDSTONE : STONE).lerp(MOSSY, rng() * 0.8).multiplyScalar(rng.range(0.7, 1.15)));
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
        want.push([i, j, dist < 70 ? 2 : 4, dist]);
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
    /** for the mirror pass: leave out whatever is under the water */
    clip(on) { material.uniforms.uClip.value = on ? 1 : 0; },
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
