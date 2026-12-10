// The courtyard in the middle of the city: a ring of cracked, mossy paving round a great round fountain, and on a
// stepped pedestal in its middle a tall robed figure holding an orb up to the sky. The water is lit from below by
// coloured lamps that drift slowly through the spectrum, the jets arc down from the pedestal, and ivy has taken the
// statue, the pedestal and the basin rim. The garden around it is grown by makeScatter (greens.js). All of it is code.
import * as THREE from 'three';
import { makeRng } from '../vendor/building-generator/src/core/rng.js';
import { U, NOISE_GLSL, POWER_GLSL, powerUniforms, fogUniforms } from './shared.js';
import { weathered, leafMesh } from './materials.js';
import { Cards, GREENS, TILE } from './leaf.js';

import { PLAZA_R } from './lots.js';

export const BASIN_R = 6.4, CX = 0, CZ = 0;
const RIM_H = 0.7, WATER_Y = 0.52, PED_R = 1.7, LAMPS = 8;

/** colour of underwater lamp i at time t (each drifts slowly round the hue wheel) */
const hueOf = (i, t) => (i / LAMPS + t * 0.035) % 1;

export function makeCourtyard(root, seed, leaves, dot) {
  const rng = makeRng(seed, 'courtyard');
  const group = new THREE.Group();
  root.add(group);
  const colliders = [];
  const cards = new Cards();
  const disposables = [];
  const stone = (geo, color) => { // weathered stone: the towers' streaks, moss and grime
    const m = weathered(new THREE.MeshLambertMaterial({ color, vertexColors: Boolean(geo.attributes.color) }), '0.0');
    const mesh = new THREE.Mesh(geo, m);
    group.add(mesh);
    disposables.push(geo, m);
    return mesh;
  };

  // ---- paving: concentric rings of worn slabs, a few lifted or missing, moss in the joints ----
  {
    const pos = [], col = [], idx = [];
    const quad = (a0, a1, r0, r1, y, c) => {
      const b = pos.length / 3;
      for (const [a, r] of [[a0, r0], [a1, r0], [a1, r1], [a0, r1]]) { pos.push(CX + Math.cos(a) * r, y, CZ + Math.sin(a) * r); col.push(...c); }
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    };
    for (let r = BASIN_R + 0.3; r < PLAZA_R; r += 0.95) {
      const n = Math.max(8, Math.round((Math.PI * 2 * r) / 1.15)), off = rng() * 6;
      for (let i = 0; i < n; i++) {
        if (rng() < 0.06 + (r / PLAZA_R) * 0.06) continue; // gone: the ground shows through
        const a0 = off + (i / n) * Math.PI * 2 + 0.012, a1 = off + ((i + 1) / n) * Math.PI * 2 - 0.012;
        const v = 0.5 + rng() * 0.35, green = rng() < 0.2 ? 0.08 : 0;
        quad(a0, a1, r + 0.03, r + 0.92, 0.035 + rng() * 0.03 + (rng() < 0.05 ? 0.08 : 0), [v * 0.72, v * (0.74 + green), v * 0.64]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    stone(g, '#8f8e80');
    // a low kerb round the edge of the paving
    const kerb = new THREE.RingGeometry(PLAZA_R - 0.05, PLAZA_R + 0.35, 96).rotateX(-Math.PI / 2).translate(CX, 0.09, CZ);
    stone(kerb, '#6f6e62');
  }

  // ---- the basin: a wide round stone wall with a lip ----
  {
    const pts = [[BASIN_R - 0.55, 0.3], [BASIN_R - 0.5, RIM_H - 0.08], [BASIN_R - 0.62, RIM_H], [BASIN_R + 0.12, RIM_H + 0.04], [BASIN_R + 0.15, RIM_H - 0.1], [BASIN_R + 0.02, RIM_H - 0.16], [BASIN_R + 0.05, 0.12], [BASIN_R + 0.3, 0.06], [BASIN_R + 0.3, 0]];
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 96).translate(CX, 0, CZ);
    stone(g, '#9a9786');
    for (let a = 0; a < Math.PI * 2; a += 0.11) colliders.push({ x: CX + Math.cos(a) * BASIN_R, z: CZ + Math.sin(a) * BASIN_R, r: 0.45, h: 1.5 });
  }

  // ---- the pedestal: three steps up out of the water, then a fluted drum ----
  {
    const pts = [[0, 0.3], [PED_R + 0.9, 0.3], [PED_R + 0.9, 0.85], [PED_R + 0.5, 0.85], [PED_R + 0.5, 1.25], [PED_R + 0.15, 1.25], [PED_R + 0.15, 1.6],
      [PED_R - 0.15, 1.7], [PED_R - 0.25, 3.3], [PED_R, 3.45], [PED_R + 0.1, 3.7], [0, 3.7]];
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40).translate(CX, 0, CZ);
    stone(g, '#a19d8a');
  }

  // ---- the statue: a robed figure, arms raised, holding an orb up to the sky; green with old bronze ----
  const TOP = 3.7;
  {
    const parts = [];
    // the robe and body, turned on a lathe
    const robe = [[0, 0], [1.05, 0], [1.12, 0.12], [0.95, 0.5], [0.78, 1.2], [0.62, 2.0], [0.5, 2.55], [0.56, 3.05], [0.62, 3.45], [0.5, 3.7], [0.2, 3.85], [0.17, 4.0], [0, 4.02]];
    const body = new THREE.LatheGeometry(robe.map(([r, y]) => new THREE.Vector2(r, y)), 28);
    // folds in the cloth: ripple the robe radially, most at the hem
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = Math.max(0, 1 - y / 3) * 0.09;
      const s = 1 + Math.sin(a * 9 + y * 0.8) * k + Math.sin(a * 4) * k * 0.5;
      p.setXYZ(i, x * s, y, z * s);
    }
    parts.push(body);
    const head = new THREE.SphereGeometry(0.34, 20, 14).scale(0.92, 1.1, 1).translate(0, 4.32, 0.02);
    const hood = new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 1.15, 1.05).translate(0, 4.3, -0.06);
    parts.push(head, hood);
    // arms: upper and lower, raised up and in toward the orb above the head
    const limb = (from, to, r0, r1) => {
      const d = new THREE.Vector3().subVectors(to, from), len = d.length();
      const g = new THREE.CylinderGeometry(r1, r0, len, 12).translate(0, len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      return g.translate(from.x, from.y, from.z);
    };
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Vector3(0.55 * s, 3.55, 0), elbow = new THREE.Vector3(0.85 * s, 4.45, 0.15), wrist = new THREE.Vector3(0.48 * s, 5.35, 0.12);
      parts.push(limb(shoulder, elbow, 0.2, 0.15), limb(elbow, wrist, 0.15, 0.1), new THREE.SphereGeometry(0.2, 12, 10).translate(elbow.x, elbow.y, elbow.z));
      // the sleeve hanging from the upper arm
      parts.push(limb(new THREE.Vector3(0.62 * s, 3.5, 0.05), new THREE.Vector3(0.9 * s, 3.9, 0.18), 0.32, 0.2));
      parts.push(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1.2, 0.8).translate(wrist.x * 0.92, wrist.y + 0.08, wrist.z));
    }
    const merged = [];
    for (const g of parts) merged.push(g.index ? g.toNonIndexed() : g);
    const all = mergeAll(merged);
    all.translate(CX, TOP, CZ);
    const statue = stone(all, '#5d7a69');
    statue.material.color.set('#55705f');
    // the orb it holds up: dark glass that takes the colours of the water lights
    const orbGeo = new THREE.SphereGeometry(0.62, 28, 18).translate(CX, TOP + 6.0, CZ + 0.12);
    const orbMat = new THREE.MeshLambertMaterial({ color: '#1b2624', emissive: '#000000' });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    group.add(orb);
    disposables.push(orbGeo, orbMat);
    group.userData.orb = orbMat;
  }

  // ---- ivy: up the pedestal and the statue's robe, over the basin rim, trailing into the water ----
  const leafAt = (x, y, z, nx, ny, nz, size, sway = 0.12, tile = TILE.ivy, shade = 1) => {
    const c = rng.pick(GREENS);
    cards.add(x, y, z, nx, ny, nz, size, size, rng.range(-0.6, 0.6), c[0] * shade, c[1] * shade, c[2] * shade, tile, sway);
  };
  for (let i = 0; i < 520; i++) { // pedestal and robe, thicker low down and on the north-west side
    const a = rng() * Math.PI * 2, y = Math.pow(rng(), 1.6) * 6.4 + 0.4;
    if (rng() > 0.55 + 0.4 * Math.cos(a - 2.4) && y > 1.5) continue;
    const r = y < 1.7 ? PED_R + 0.95 - Math.min(y, 1.6) * 0.48 : y < TOP ? PED_R - 0.1 : Math.max(0.35, 1.05 - (y - TOP) * 0.22);
    leafAt(CX + Math.cos(a) * (r + 0.05), y, CZ + Math.sin(a) * (r + 0.05), Math.cos(a), 0.15, Math.sin(a), rng.range(0.35, 0.6), 0.1);
  }
  for (let a = 0; a < Math.PI * 2; a += 0.06) { // over the rim, in clumps, some trailing down into the water
    if (Math.sin(a * 3 + 1) + Math.sin(a * 7) * 0.5 < 0.2) continue;
    const r = BASIN_R - 0.2 + rng.range(-0.25, 0.25);
    leafAt(CX + Math.cos(a) * r, RIM_H + 0.06, CZ + Math.sin(a) * r, 0, 1, 0, rng.range(0.4, 0.7), 0.06);
    for (let d = 0.1; d < 0.6; d += 0.18) leafAt(CX + Math.cos(a) * (BASIN_R + 0.2), RIM_H - d, CZ + Math.sin(a) * (BASIN_R + 0.2), Math.cos(a), 0, Math.sin(a), 0.4, 0.15);
    if (rng() < 0.4) for (let d = 0.1; d < 0.3; d += 0.15) leafAt(CX + Math.cos(a) * (BASIN_R - 0.65), RIM_H - d, CZ + Math.sin(a) * (BASIN_R - 0.65), -Math.cos(a), 0, -Math.sin(a), 0.38, 0.15);
    if (rng() < 0.3) leafAt(CX + Math.cos(a) * (BASIN_R - 1), WATER_Y + 0.01, CZ + Math.sin(a) * (BASIN_R - 1), 0, 1, 0, rng.range(0.5, 0.9), 0.02, TILE.broad, 0.8); // lily pads
  }
  for (let i = 0; i < 260; i++) { // weeds pushing up between the slabs
    const a = rng() * Math.PI * 2, r = rng.range(BASIN_R + 0.4, PLAZA_R + 0.5), x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r, size = rng.range(0.25, 0.6);
    for (let k = 0; k < 2; k++) leafAt(x, size * 0.42, z, Math.cos(k * 1.7 + i), 0.1, Math.sin(k * 1.7 + i), size, 0.08, TILE.fern);
  }
  const ivy = leafMesh(cards.pack(), leaves);
  group.add(ivy);
  disposables.push(ivy.geometry);

  // ---- the water: dark and still, with rings where the jets land and coloured pools of light from the lamps below ----
  const waterUniforms = powerUniforms(fogUniforms({ uSky: U.sky, uHue: { value: rng() }, uCentre: { value: new THREE.Vector2(CX, CZ) } }));
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(BASIN_R - 0.5, 72).rotateX(-Math.PI / 2).translate(CX, WATER_Y, CZ),
    new THREE.ShaderMaterial({
      fog: true, uniforms: waterUniforms,
      vertexShader: `
        varying vec3 vWorld;
        #include <fog_pars_vertex>
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uSky; uniform vec2 uCentre;
        varying vec3 vWorld;
        #include <fog_pars_fragment>
        ${NOISE_GLSL}
        ${POWER_GLSL}
        vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
        void main(){
          vec2 p = vWorld.xz - uCentre;
          float r = length(p), a = atan(p.y, p.x);
          // rings spreading from where the jets come down
          float rings = sin(r * 9.0 - uTime * 4.0) * 0.5 + 0.5;
          rings *= smoothstep(2.4, 3.6, r) * (1.0 - smoothstep(4.4, 5.6, r));
          float wob = noise2(p * 1.4 + uTime * 0.25) * 0.6 + noise2(p * 4.0 - uTime * 0.6) * 0.4;
          vec3 eye = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(eye.y, 0.0), 3.0);
          vec3 col = vec3(0.004, 0.012, 0.012) + uSky * (0.06 + fres * 0.55) * (0.7 + 0.5 * wob) + vec3(0.25) * rings * fres * 0.12;
          // the lamps: ${LAMPS} round the pedestal, each drifting through the colours
          float on = powered(uCentre, 0.2);
          vec3 glow = vec3(0.0);
          for (int i = 0; i < ${LAMPS}; i++) {
            float fi = float(i), la = fi / ${LAMPS}.0 * 6.2832 + 0.2;
            vec2 lp = vec2(cos(la), sin(la)) * 3.1;
            float d = length(p - lp);
            float caustic = 0.65 + 0.7 * noise2((p - lp) * 3.2 + uTime * vec2(0.5, -0.4));
            glow += hue(fract(fi / ${LAMPS}.0 + uTime * 0.035)) * (exp(-d * d * 0.55) * 1.6 + exp(-d * 0.9) * 0.35) * caustic;
          }
          col += glow * on * (0.8 + 0.4 * wob);
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
        }`,
    }),
  );
  group.add(water);
  disposables.push(water.geometry, water.material);

  // ---- the jets: eight streams arcing down from under the statue's feet into the lit water, and a fine spray ----
  const JETS = 8, PER = 70, SPRAY = 260;
  const n = JETS * PER + SPRAY;
  const seedA = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const jet = i < JETS * PER;
    const k = jet ? Math.floor(i / PER) : Math.floor(rng() * JETS);
    seedA.set([k, jet ? (i % PER) / PER : rng(), jet ? 0 : 1, rng()], i * 4);
  }
  const jetGeo = new THREE.BufferGeometry();
  jetGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  jetGeo.setAttribute('seed', new THREE.Float32BufferAttribute(seedA, 4));
  const jetMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: powerUniforms({ dot: { value: dot }, uCentre: waterUniforms.uCentre, uScale: { value: 300 } }),
    vertexShader: `
      attribute vec4 seed; uniform vec2 uCentre; uniform float uScale;
      varying vec3 vCol; varying float vFade;
      ${POWER_GLSL}
      vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
      void main(){
        float a = seed.x / ${JETS}.0 * 6.2832 + 0.2 + 0.3927;
        float t = fract(seed.y + uTime * (seed.z > 0.5 ? 0.9 : 0.55));
        vec3 p;
        if (seed.z < 0.5) { // a stream: out from the pedestal's drum and down in an arc
          float r = mix(${(PED_R + 0.2).toFixed(2)}, 3.1, t);
          p = vec3(cos(a) * r, 2.3 + t * 1.6 - t * t * 3.35, sin(a) * r);
        } else {             // spray thrown up where it lands
          float r = 3.1 + (seed.w - 0.5) * 0.8, aa = a + (fract(seed.w * 7.3) - 0.5) * 0.5;
          p = vec3(cos(aa) * r, ${WATER_Y.toFixed(2)} + sin(t * 3.1416) * (0.25 + seed.w * 0.35), sin(aa) * r);
        }
        p.y = max(p.y, ${WATER_Y.toFixed(2)});
        vec3 world = vec3(uCentre.x, 0.0, uCentre.y) + p;
        float on = powered(uCentre, 0.2);
        // lit by the lamp under where it falls, faintly white of its own
        float near = fract(seed.x / ${JETS}.0 + 0.5 / ${JETS}.0 + uTime * 0.035);
        vCol = vec3(0.16, 0.2, 0.22) + hue(near) * (0.25 + 0.75 * t) * on;
        vFade = seed.z < 0.5 ? (0.5 + 0.5 * smoothstep(0.0, 0.15, t)) : sin(t * 3.1416) * 0.6;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uScale * (seed.z < 0.5 ? 0.11 : 0.06) / -mv.z;
      }`,
    fragmentShader: `
      uniform sampler2D dot; varying vec3 vCol; varying float vFade;
      void main(){ float d = texture2D(dot, gl_PointCoord).a; gl_FragColor = vec4(vCol * d * vFade * 0.75, d * vFade); }`,
  });
  const jets = new THREE.Points(jetGeo, jetMat);
  jets.frustumCulled = false;
  group.add(jets);
  disposables.push(jetGeo, jetMat);

  // ---- two coloured lights that wash the statue and the rim with the lamps' colours ----
  const washes = [0, 1].map(() => { const l = new THREE.PointLight('#ffffff', 0, 13, 1.3); group.add(l); return l; });
  const tmp = new THREE.Color();

  return {
    group, colliders,
    /** every frame: the lamps' colours drift, the wash lights follow them; dark until the power reaches the courtyard */
    update(clock, renderer, cameraPos) {
      const k = THREE.MathUtils.clamp((U.power.value - Math.hypot(CX - U.origin.value.x, CZ - U.origin.value.y) - 6) / 6, 0, 1) * U.lit.value;
      washes.forEach((l, i) => {
        const a = (i * LAMPS / 2 / LAMPS) * Math.PI * 2 + 0.2 + clock * 0.05;
        l.position.set(CX + Math.cos(a) * 3, WATER_Y + 1.1, CZ + Math.sin(a) * 3);
        l.color.setHSL(hueOf(i * LAMPS / 2, clock), 1, 0.55);
        l.intensity = 6 * k;
      });
      group.userData.orb.emissive.copy(tmp.setHSL(hueOf(2, clock), 0.9, 0.5)).multiplyScalar(0.35 * k);
      if (renderer) jetMat.uniforms.uScale.value = renderer.domElement.height * renderer.getPixelRatio() * 0.9;
      // only worth drawing the jets when you can see them
      jets.visible = !cameraPos || Math.hypot(cameraPos.x - CX, cameraPos.z - CZ) < 80;
    },
    dispose() { root.remove(group); disposables.forEach((d) => d.dispose()); ivy.dispose(); },
  };
}

function mergeAll(geos) {
  let count = 0;
  for (const g of geos) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}
