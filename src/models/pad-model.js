// The pin pad beside the HQ door, built in code: a black frame, a brushed steel face, a green "ENTER CODE" display
// and twelve raised keys. Model units (8.6 wide, 13.3 tall, face to +z); hq.js scales it by 0.04.
import * as THREE from 'three';
import { box, paint, merge, canvasTexture, grime, reseed } from './kit.js';

let shared = null;
export function buildPadModel() {
  if (shared) return shared.clone(true);
  reseed(11);
  const face = canvasTexture(256, 384, (g) => {
    grime(g, 256, 384, { base: 170, spread: 40, stains: 60, scratches: 80 });
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    g.fillStyle = '#050505'; g.fillRect(36, 26, 184, 82);
    g.fillStyle = '#5dff4a'; g.font = 'bold 34px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#5dff4a'; g.shadowBlur = 8;
    g.fillText('ENTER', 128, 50); g.fillText('CODE', 128, 86);
    g.shadowBlur = 0;
    keys.forEach((k, i) => {
      const x = 52 + (i % 3) * 76, y = 152 + Math.floor(i / 3) * 62;
      g.fillStyle = '#2b2d2e'; g.fillRect(x - 24, y - 24, 48, 48);
      g.fillStyle = '#f2f2ee'; g.font = `bold ${k === '*' || k === '#' ? 40 : 30}px Arial`; g.fillText(k, x, y + 2);
    });
  });
  const glow = canvasTexture(256, 384, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#4ce83a'; g.font = 'bold 34px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ENTER', 128, 50); g.fillText('CODE', 128, 86);
  });
  const W = 8.58, H = 13.27, D = 1.1;
  const frame = merge([paint(box(W, H, D * 0.8, 0, H / 2, D * 0.4), '#121212')]);
  const plate = new THREE.PlaneGeometry(W * 0.86, H * 0.9);
  plate.translate(0, H / 2, D * 0.81);
  const root = new THREE.Group();
  root.add(new THREE.Mesh(frame, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 })));
  root.add(new THREE.Mesh(plate, new THREE.MeshStandardMaterial({ map: face, emissiveMap: glow, emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.45, metalness: 0.6 })));
  shared = root;
  return root.clone(true);
}
