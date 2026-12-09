// Street furniture built in code: traffic-light mast, side signal, stop sign, street-name post, dumpster, two bins and
// two hydrants. Each comes back with its base centred on the origin and its front (the lamps, the sign face) to +z.
import * as THREE from 'three';
import { box, cyl, lathe, tube, ring, slab, polygon, paint, merge, place, canvasTexture, grime, reseed, rand } from './kit.js';

const IRON = '#3a3633', YELLOW = '#d6a924', GREEN = '#2f8a2c', LID = '#2a2b2a', TIN = '#c9cbc6', RED = '#c3231c', HYD_Y = '#e0b21c';

// the atlas: left half weathering, right half the stop sign face, a little warning label below it
const GRIME = [0, 0, 0.5, 1], STOP = [0.5, 0, 1, 0.5], LABEL = [0.5, 0.5, 0.75, 0.75], TAG = [0.75, 0.5, 1, 0.75];
export function propAtlas() {
  reseed(77);
  return canvasTexture(512, 512, (g) => {
    g.save(); grime(g, 256, 512, { base: 215, spread: 70, stains: 160, scratches: 120, rust: 40 }); g.restore();
    // stop face (u .5-1, v .5-1 is the top-right quarter with flipY)
    g.save(); g.translate(384, 128);
    const oct = polygon(8, 124, Math.PI / 8);
    g.fillStyle = '#f2f2ee'; g.beginPath(); oct.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill();
    const in8 = polygon(8, 112, Math.PI / 8);
    g.fillStyle = '#c4201a'; g.beginPath(); in8.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill();
    g.fillStyle = '#f4f2ea'; g.font = 'bold 64px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('STOP', 0, 4, 200);
    g.restore();
    // yellow hazard label for the dumpster and the plain tag
    g.fillStyle = '#d8d23a'; g.fillRect(256, 256, 128, 128);
    g.fillStyle = '#222'; for (let i = 0; i < 6; i++) g.fillRect(266, 270 + i * 18, 108, 6);
    g.fillStyle = '#ddd'; g.fillRect(384, 256, 128, 128);
    // a little dirt over the faces too
    g.globalAlpha = 0.25; reseed(3);
    for (let i = 0; i < 90; i++) { g.fillStyle = rand() < 0.5 ? '#3a2a1a' : '#555'; g.beginPath(); g.arc(256 + rand() * 256, rand() * 384, 1 + rand() * 6, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }, { flipY: false });
}

const P = (g, c, w = GRIME) => paint(g, c, w);

/** cast-iron pole with a bell base and a pointed finial */
function pole(h, parts, x = 0, z = 0) {
  parts.push(P(place(lathe([[0.0, 0], [0.14, 0], [0.14, 0.04], [0.1, 0.07], [0.075, 0.2], [0.07, 0.42], [0.055, 0.46], [0.045, 0.5], [0.045, h - 0.12], [0.06, h - 0.1], [0.03, h - 0.06], [0.012, h], [0, h + 0.02]], 10), x, 0, z), IRON));
}

/** yellow three-lamp signal head facing +z, centred at (x, y, z) */
function head(parts, x, y, z) {
  parts.push(P(box(0.3, 0.92, 0.22, x, y, z - 0.01), YELLOW));
  for (const dy of [-0.28, 0, 0.28]) {
    parts.push(P(cyl(0.11, 0.11, 0.04, 14, x, y + dy, z + 0.12, Math.PI / 2), '#141414')); // the game lights a disc over this
    parts.push(P(place(cyl(0.12, 0.12, 0.14, 14, 0, 0, 0, Math.PI / 2, 0, 0, true).toNonIndexed(), x, y + dy + 0.02, z + 0.18), YELLOW)); // visor
  }
  parts.push(P(box(0.36, 0.98, 0.02, x, y, z - 0.13), '#1c1c1a'));
}

function mast() {
  const p = [];
  pole(5.55, p);
  // the arm: rises a touch, then reaches out over the road to -x
  p.push(P(tube([[0, 4.7, 0], [-0.5, 5.02, 0], [-1.6, 5.1, 0], [-3.7, 5.05, 0]], 0.05, 20), IRON));
  p.push(P(tube([[0, 5.45, 0], [-1.8, 5.2, 0], [-3.4, 5.07, 0]], 0.008, 8, 4), '#222')); // tie cable
  p.push(P(tube([[0, 4.25, 0], [-0.25, 4.55, 0], [-0.7, 4.95, 0]], 0.03, 8), IRON)); // brace
  p.push(P(box(0.05, 0.25, 0.05, -3.609, 4.94, 0.02), IRON));
  head(p, -3.609, 4.39, 0.025);
  return merge(p);
}

function signal() {
  const p = [];
  pole(3.55, p);
  p.push(P(box(0.24, 0.05, 0.05, -0.12, 3.05, 0.02), IRON), P(box(0.24, 0.05, 0.05, -0.12, 2.7, 0.02), IRON));
  head(p, -0.276, 2.87, 0.025);
  return merge(p);
}

function stop() {
  const p = [];
  pole(3.55, p);
  const face = slab(polygon(8, 0.38, Math.PI / 8), 0.02);
  // uvs of the extruded front face: map the shape's x,y into the atlas window
  const pos = face.attributes.position, uv = face.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / 0.76, 0.5 - pos.getY(i) / 0.76);
  p.push(P(place(face, 0, 2.55, 0.07), '#ffffff', STOP));
  p.push(P(box(0.06, 0.12, 0.04, 0, 2.75, 0.04), IRON), P(box(0.06, 0.12, 0.04, 0, 2.35, 0.04), IRON));
  return merge(p);
}

function post() {
  const p = [];
  pole(3.55, p);
  p.push(P(box(0.022, 0.21, 0.85, 0.01, 3.095, 0.509), '#1f5a3a'));
  p.push(P(box(0.86, 0.21, 0.022, -0.51, 3.225, 0.014), '#1f5a3a'));
  p.push(P(box(0.07, 0.5, 0.07, 0, 3.15, 0), IRON));
  return merge(p);
}

function dumpster() {
  const p = [];
  // the body flares a little towards the top
  const body = new THREE.BoxGeometry(1.7, 0.95, 0.78, 1, 1, 1).toNonIndexed();
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i++) { const k = pos.getY(i) > 0 ? 1.05 : 0.94; pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * (pos.getY(i) > 0 ? 1.06 : 0.92)); }
  body.computeVertexNormals();
  p.push(P(place(body, 0, 0.575, 0), GREEN));
  for (const x of [-0.6, -0.2, 0.2, 0.6]) p.push(P(box(0.05, 0.86, 0.025, x, 0.56, 0.4, -0.06), '#2a7a27')); // front ribs
  p.push(P(box(1.84, 0.07, 0.86, 0, 1.06, 0), '#287524')); // top rim
  for (const s of [-1, 1]) p.push(P(box(0.12, 0.18, 0.72, s * 0.9, 0.8, 0), '#26701f')); // fork pockets
  // the lid: two black plastic halves with ridges, sloping back
  for (const s of [-1, 1]) {
    p.push(P(box(0.86, 0.05, 0.84, s * 0.44, 1.12, 0, -0.08), LID));
    for (let k = 0; k < 5; k++) p.push(P(box(0.8, 0.03, 0.05, s * 0.44, 1.155 - k * 0.012, 0.32 - k * 0.16, -0.08), '#1d1e1d'));
  }
  p.push(P(box(0.18, 0.12, 0.005, -0.6, 0.85, 0.43, -0.06), '#ffffff', LABEL));
  for (const x of [-0.7, 0.7]) for (const z of [-0.28, 0.28]) p.push(P(cyl(0.05, 0.05, 0.05, 10, x, 0.04, z, Math.PI / 2), '#111'));
  return merge(p);
}

function bin() { // a galvanised can with a domed lid
  const p = [];
  const prof = [[0, 0.01], [0.22, 0.01], [0.235, 0.03]];
  for (let i = 0; i <= 6; i++) { const h = 0.05 + i * 0.105; prof.push([0.235 + h * 0.06 + (i % 2 ? 0.012 : 0), h]); }
  prof.push([0.28, 0.72], [0.28, 0.74], [0, 0.74]);
  p.push(P(lathe(prof, 20), TIN));
  p.push(P(lathe([[0.29, 0.73], [0.29, 0.76], [0.2, 0.79], [0.05, 0.8], [0, 0.8]], 20), '#b9bbb6'));
  p.push(P(place(ring(0.05, 0.012, 0, 0.83, 0, 0, 0, 0, 10, Math.PI), 0, 0, 0), '#9a9c98'));
  for (const s of [-1, 1]) p.push(P(box(0.03, 0.04, 0.12, s * 0.28, 0.6, 0), '#9a9c98'));
  return merge(p);
}

function bin2() { // a slatted iron basket with a dark liner
  const p = [];
  p.push(P(lathe([[0.22, 0.06], [0.25, 0.8], [0.0, 0.8]], 16).scale(1, 1, 1), '#242220'));
  p.push(P(ring(0.33, 0.018, 0, 0.9, 0, Math.PI / 2), '#2a2724'), P(ring(0.28, 0.015, 0, 0.62, 0, Math.PI / 2), '#2a2724'));
  p.push(P(ring(0.27, 0.025, 0, 0.1, 0, Math.PI / 2), '#5a3018'), P(ring(0.26, 0.02, 0, 0.03, 0, Math.PI / 2), '#5a3018'));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    p.push(P(tube([[c * 0.27, 0.08, s * 0.27], [c * 0.28, 0.55, s * 0.28], [c * 0.33, 0.9, s * 0.33]], 0.012, 4, 4), '#2a2724'));
  }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; p.push(P(box(0.04, 0.06, 0.03, Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28, 0, -a), '#4a2814')); }
  return merge(p);
}

function hydrant(colour) {
  const p = [];
  p.push(P(lathe([[0, 0], [0.19, 0], [0.19, 0.04], [0.13, 0.06], [0.12, 0.09], [0.11, 0.3], [0.12, 0.31], [0.12, 0.33], [0.105, 0.34], [0.1, 0.5], [0.15, 0.52], [0.15, 0.55], [0.1, 0.56], [0.09, 0.62], [0.05, 0.67], [0.02, 0.69], [0, 0.7]], 16), colour));
  p.push(P(cyl(0.02, 0.03, 0.05, 6, 0, 0.71, 0), colour));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.push(P(cyl(0.012, 0.012, 0.03, 6, Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.16), '#555'), P(cyl(0.01, 0.01, 0.03, 6, Math.cos(a) * 0.135, 0.54, Math.sin(a) * 0.135), '#555')); }
  for (const s of [-1, 1]) p.push(P(cyl(0.055, 0.06, 0.08, 10, s * 0.14, 0.4, 0, 0, 0, Math.PI / 2), colour), P(cyl(0.045, 0.045, 0.03, 6, s * 0.19, 0.4, 0, 0, 0, Math.PI / 2), colour));
  p.push(P(cyl(0.07, 0.075, 0.08, 12, 0, 0.4, 0.13, Math.PI / 2), colour), P(cyl(0.05, 0.05, 0.04, 6, 0, 0.4, 0.18, Math.PI / 2), colour));
  return merge(p);
}

/** Every prop, keyed the way props.js asks for them. */
export function buildProps() {
  return {
    mast: mast(), signal: signal(), stop: stop(), post: post(), dumpster: dumpster(), bin: bin(), bin2: bin2(),
    hydrantRed: hydrant(RED), hydrantYellow: hydrant(HYD_Y),
  };
}
export { TAG };
