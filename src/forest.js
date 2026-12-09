// The roadside signs, each on its pole (built in code: src/models/signs-model.js). Some of them lean, some are down in the weeds.
import * as THREE from 'three';
import { buildSigns, signAtlas, SIGN_COUNT } from './models/signs-model.js';

export const SIGN_KINDS = SIGN_COUNT;
const SIGN_SCALE = 2; // the signs are 1.3 m tall; make them a proper roadside height

export function makeSignKit(environment) {
  const material = new THREE.MeshStandardMaterial({ map: signAtlas(), vertexColors: true, roughness: 0.8, metalness: 0.2, envMap: environment, side: THREE.DoubleSide });
  material.color.setScalar(0.55);
  const parts = buildSigns();
  return {
    material,
    /** a sign mesh of the given kind */
    make(kind) {
      const mesh = new THREE.Mesh(parts[kind % parts.length], material);
      mesh.scale.setScalar(SIGN_SCALE);
      mesh.userData.shared = true; // the geometry belongs to the kit
      return mesh;
    },
    gleam(k) { material.envMapIntensity = k * 0.9; },
    dispose() { material.dispose(); parts.forEach((g) => g.dispose()); },
  };
}
