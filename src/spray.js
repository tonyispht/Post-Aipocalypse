// Water spray for the alligators: a pool of droplets thrown up from the swamp, falling back under gravity. One Points draw call, code only.
import * as THREE from 'three';

const N = 480;

export function makeSpray(root) {
  const pos = new Float32Array(N * 3).fill(-500), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0x8aa3a0, size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.6, depthWrite: false, fog: true });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  root.add(pts);
  let next = 0;
  return {
    /** throw n droplets up and out from (x, y, z); s scales how high and how wide (a gator's size) */
    burst(x, y, z, n, s = 1) {
      for (let k = 0; k < n; k++) {
        const i = next++ % N, a = Math.random() * 6.283, out = (0.6 + Math.random() * 2.2) * Math.sqrt(s);
        pos[i * 3] = x + Math.cos(a) * 0.3 * s; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z + Math.sin(a) * 0.3 * s;
        vel[i * 3] = Math.cos(a) * out; vel[i * 3 + 1] = (2.2 + Math.random() * 3.2) * Math.sqrt(s); vel[i * 3 + 2] = Math.sin(a) * out;
        life[i] = 1.2;
      }
    },
    update(dt) {
      let live = false;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        live = true;
        vel[i * 3 + 1] -= 9.8 * dt;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        life[i] -= dt;
        if (pos[i * 3 + 1] < 0 || life[i] <= 0) { life[i] = 0; pos[i * 3 + 1] = -500; }
      }
      if (live || this.was) geo.attributes.position.needsUpdate = true;
      this.was = live;
    },
    dispose() { root.remove(pts); geo.dispose(); mat.dispose(); },
  };
}
