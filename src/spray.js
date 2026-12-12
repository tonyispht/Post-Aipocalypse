// Water spray for the alligators: a pool of droplets thrown up from the swamp, falling back under gravity, over a
// low puff of mist. One Points draw call, code only. Each point is shaped in the shader (never a bare square):
// droplets are round, drawn out into short streaks while they fly fast; mist is a big, faint, soft blob.
import * as THREE from 'three';

const N = 900;

export function makeSpray(root) {
  const pos = new Float32Array(N * 3).fill(-500), vel = new Float32Array(N * 3), life = new Float32Array(N), span = new Float32Array(N);
  const size = new Float32Array(N), alpha = new Float32Array(N), base = new Float32Array(N), soft = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  const attr = (name, array, n) => { const a = new THREE.BufferAttribute(array, n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const moving = [attr('position', pos, 3), attr('aVel', vel, 3), attr('aSize', size, 1), attr('aAlpha', alpha, 1), attr('aSoft', soft, 1)];
  const mat = new THREE.PointsMaterial({ color: 0xa9c4c2, size: 1, sizeAttenuation: true, transparent: true, depthWrite: false, fog: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 aVel; attribute float aSize, aAlpha, aSoft; varying vec2 vDir; varying float vStretch, vAlpha, vSoft;\nvoid main() {')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec2 v = (modelViewMatrix * vec4(aVel, 0.0)).xy;
        float speed = length(v);
        vDir = speed > 0.001 ? v / speed : vec2(0.0, 1.0);
        vStretch = aSoft > 0.5 ? 1.0 : 1.0 + min(speed * 0.3, 1.4);
        vAlpha = aAlpha; vSoft = aSoft;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec2 vDir; varying float vStretch, vAlpha, vSoft;\nvoid main() {')
      .replace('#include <map_particle_fragment>', `
        vec2 p = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
        float d = length(vec2(dot(p, vDir), dot(p, vec2(-vDir.y, vDir.x)) * vStretch));
        float shape = vSoft > 0.5 ? pow(max(1.0 - d, 0.0), 1.6) : 1.0 - smoothstep(0.55, 1.0, d);
        if (shape * vAlpha < 0.004) discard;
        diffuseColor.a *= shape * vAlpha;`);
  };
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  root.add(pts);
  let next = 0, was = false;
  const spawn = (x, y, z, vx, vy, vz, seconds, metres, mist) => {
    const i = next++ % N;
    pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3);
    life[i] = span[i] = seconds; base[i] = metres; soft[i] = mist;
  };
  return {
    /** throw n lots of water up and out from (x, y, z); s scales how high and how wide (a gator's size) */
    burst(x, y, z, n, s = 1) {
      const r = Math.sqrt(s);
      for (let k = 0; k < n * 2; k++) { // two fine drops each: a few heavy ones, mostly small
        const a = Math.random() * 6.283, out = (0.4 + Math.random() * 1.9) * r, big = Math.random() ** 3;
        spawn(x + Math.cos(a) * 0.3 * s, y, z + Math.sin(a) * 0.3 * s, Math.cos(a) * out, (1.6 + Math.random() * 3.2) * r * (1 - big * 0.35), Math.sin(a) * out,
          1.4, (0.09 + Math.random() * 0.07 + big * 0.14) * Math.min(r, 1.5), 0);
      }
      for (let k = 0; k < Math.ceil(n / 3); k++) { // the churned white water and mist around the body
        const a = Math.random() * 6.283, out = Math.random() * 0.9 * r;
        spawn(x + Math.cos(a) * 0.45 * s, y + 0.05, z + Math.sin(a) * 0.45 * s, Math.cos(a) * out, (0.3 + Math.random() * 0.9) * r, Math.sin(a) * out,
          0.45 + Math.random() * 0.35, (0.55 + Math.random() * 0.5) * r, 1);
      }
    },
    update(dt) {
      let live = false;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        live = true;
        const mist = soft[i] > 0.5;
        vel[i * 3 + 1] -= (mist ? 2.5 : 9.8) * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        life[i] -= dt;
        const t = Math.max(0, life[i] / span[i]); // 1 new, 0 gone
        size[i] = base[i] * (mist ? 1 + (1 - t) * 1.6 : 0.7 + 0.3 * t);
        alpha[i] = mist ? 0.34 * t : Math.min(0.75, t * 2);
        if (life[i] <= 0 || (!mist && pos[i * 3 + 1] < 0)) { life[i] = 0; alpha[i] = 0; pos[i * 3 + 1] = -500; }
      }
      if (live || was) for (const a of moving) a.needsUpdate = true;
      was = live;
    },
    dispose() { root.remove(pts); geo.dispose(); mat.dispose(); },
  };
}
