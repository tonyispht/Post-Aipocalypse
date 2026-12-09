// The security camera, built in code in the same units and frame cameras.js mounts it in: wall plate at z = -8.4,
// an arm out to the swivel at (0, 6.7, -0.45), the housing looking along +x, an aerial with its red light on top.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, slab, merge, place } from './kit.js';

const named = (name) => new THREE.MeshStandardMaterial({ name });

export function buildCameraModel() {
  const root = new THREE.Group();
  const baseMat = named('CameraBase'), boltMat = named('CameraBolt'), lensMat = named('Lens'), ledMat = named('OnButton'), dullMat = named('lambert1');

  // ---- the fixed part: plate and tapered arm
  const base = new THREE.Group();
  base.name = 'SecurityCameraBase';
  const plate = box(2.0, 3.1, 0.25, 0, 3.2, -8.42);
  // the arm: a tapered square section from the plate out under the head
  const arm = new THREE.CylinderGeometry(0.42, 0.75, 7.6, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2);
  place(arm, 0, 3.7, -4.55);
  const armTop = box(0.9, 0.35, 1.4, 0, 4.15, -0.75);
  const gusset = slab([[0, 0], [2.4, 0], [0, 1.4]], 0.18);
  place(gusset, 0, 3.4, -8.25, 0, -Math.PI / 2, 0);
  base.add(new THREE.Mesh(merge([plate, arm, armTop, gusset], ['position', 'normal', 'uv']), baseMat));
  const bolts = [];
  for (const [x, y] of [[-0.75, 1.95], [0.75, 1.95], [-0.75, 4.45], [0.75, 4.45]]) bolts.push(cyl(0.12, 0.12, 0.12, 8, x, y, -8.3, Math.PI / 2));
  base.add(new THREE.Mesh(merge(bolts, ['position', 'normal', 'uv']), boltMat));
  root.add(base);

  // ---- the head: housing, sunshield, front bezel and lens, swivel, aerial
  const head = new THREE.Group();
  head.name = 'SecurityCamera';
  const shell = [];
  const Z = 0.34;
  shell.push(place(new RoundedBoxGeometry(8.0, 2.9, 2.9, 3, 0.45), 0.6, 6.85, Z));
  shell.push(place(new RoundedBoxGeometry(7.6, 0.5, 2.6, 2, 0.2), 0.6, 5.35, Z));   // under-skirt
  shell.push(box(10.0, 0.16, 3.5, 1.6, 8.42, Z));                    // sunshield
  for (const s of [-1, 1]) shell.push(box(10.0, 0.6, 0.12, 1.6, 8.12, Z + s * 1.72)); // its side lips
  shell.push(place(new RoundedBoxGeometry(0.5, 3.0, 3.0, 2, 0.15), 4.65, 6.85, Z)); // front bezel
  shell.push(box(0.12, 0.14, 0.75, -2.78, 6.97, -1.85));              // aerial bracket
  shell.push(cyl(0.55, 0.75, 1.3, 12, 0, 4.6, -0.45));                // swivel
  shell.push(cyl(0.9, 0.9, 0.3, 12, 0, 5.3, -0.45));
  shell.push(cyl(0.08, 0.14, 4.1, 8, -3.03, 8.95, -2.43));               // aerial
  head.add(new THREE.Mesh(merge(shell, ['position', 'normal', 'uv']), baseMat));
  head.add(new THREE.Mesh(merge([box(0.18, 2.0, 1.94, 4.9, 6.77, 0.34)], ['position', 'normal', 'uv']), lensMat));
  head.add(new THREE.Mesh(merge([cyl(0.18, 0.18, 0.4, 10, 1.0, 5.6, -0.45, Math.PI / 2), cyl(0.14, 0.14, 0.35, 8, 4.85, 5.5, -1.2, 0, 0, Math.PI / 2)], ['position', 'normal', 'uv']), boltMat));
  head.add(new THREE.Mesh(merge([cyl(0.12, 0.12, 0.08, 8, -3.03, 11.0, -2.43)], ['position', 'normal', 'uv']), ledMat));
  head.add(new THREE.Mesh(merge([box(0.45, 0.11, 0.22, -2.77, 6.97, -2.35)], ['position', 'normal', 'uv']), dullMat));
  root.add(head);
  return root;
}
