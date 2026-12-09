// The roadside signs: 22 kinds on thin poles, faces painted on one canvas. Each faces +x, about 1.3 m tall before scaling.
import * as THREE from 'three';
import { cyl, slab, polygon, paint, merge, place, canvasTexture } from './kit.js';

const COLS = 6, ROWS = 4, CELL = 128;
// shape, then how to draw the face
const KINDS = [
  ['oct', 'stop'], ['circle', 'limit', '30'], ['circle', 'no', 'bike'], ['circle', 'no', 'cars'], ['circle', 'no', 'motor'],
  ['circle', 'blue', 'right'], ['circle', 'sky', '50'], ['circle', 'noturn', 'right'], ['circle', 'blue', 'left'], ['circle', 'noturn', 'left'],
  ['diamond', 'yellow', 'signal'], ['diamond', 'yellow', 'tip'], ['diamond', 'yellow', 'merge'], ['diamond', 'yellow', 'twoway'],
  ['tri', 'warn', 'deer'], ['tri', 'warn', 'curve'], ['tri', 'warn', 'slip'], ['tri', 'warn', 'bumps'], ['tri', 'warn', 'hump'], ['tri', 'warn', 'works'],
  ['yield'], ['circle', 'blue', 'round'],
];
export const SIGN_COUNT = KINDS.length;

function arrow(g, dir) { // a bent arrow: up then across
  g.lineWidth = 11; g.lineCap = 'butt'; g.strokeStyle = g.fillStyle;
  g.beginPath(); g.moveTo(-8 * dir, 34); g.lineTo(-8 * dir, -6); g.quadraticCurveTo(-8 * dir, -18, 6 * dir, -18); g.lineTo(14 * dir, -18); g.stroke();
  g.beginPath(); g.moveTo(32 * dir, -18); g.lineTo(12 * dir, -34); g.lineTo(12 * dir, -2); g.fill();
}
function car(g, x, y, s, colour) {
  g.fillStyle = colour;
  g.beginPath(); g.moveTo(x - 12 * s, y + 6 * s); g.lineTo(x - 12 * s, y - 2 * s); g.lineTo(x - 7 * s, y - 10 * s); g.lineTo(x + 7 * s, y - 10 * s); g.lineTo(x + 12 * s, y - 2 * s); g.lineTo(x + 12 * s, y + 6 * s); g.fill();
  g.fillStyle = '#eee'; g.fillRect(x - 6 * s, y - 8 * s, 12 * s, 5 * s);
  g.fillStyle = '#111'; g.fillRect(x - 11 * s, y + 6 * s, 5 * s, 4 * s); g.fillRect(x + 6 * s, y + 6 * s, 5 * s, 4 * s);
}
function wheel(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }

function picture(g, kind, white = false) {
  if (!white) { g.fillStyle = '#111'; g.strokeStyle = '#111'; }
  g.lineWidth = 4;
  switch (kind) {
    case 'bike': wheel(g, -18, 8, 11); wheel(g, 18, 8, 11); g.beginPath(); g.moveTo(-18, 8); g.lineTo(-4, -10); g.lineTo(14, -10); g.lineTo(18, 8); g.moveTo(-4, -10); g.lineTo(2, 8); g.lineTo(14, -10); g.moveTo(-8, -16); g.lineTo(0, -16); g.moveTo(14, -10); g.lineTo(12, -18); g.stroke(); break;
    case 'cars': car(g, -15, 4, 1, '#111'); car(g, 15, 4, 1, '#c22'); break;
    case 'motor': car(g, 0, 18, 1, '#111'); wheel(g, -10, -14, 7); wheel(g, 10, -14, 7); g.beginPath(); g.moveTo(-10, -14); g.lineTo(0, -24); g.lineTo(10, -14); g.stroke(); break;
    case 'signal': g.fillStyle = '#222'; g.fillRect(-12, -32, 24, 64); [['#d22', -20], ['#e9b018', 0], ['#2a2', 20]].forEach(([c, y]) => { g.fillStyle = c; g.beginPath(); g.arc(0, y, 8, 0, 7); g.fill(); }); break;
    case 'tip': car(g, 2, 14, 1.1, '#111'); g.fillStyle = '#111'; g.beginPath(); g.moveTo(26, 34); g.lineTo(46, 0); g.lineTo(46, 34); g.fill(); g.beginPath(); g.arc(-4, -16, 5, 0, 7); g.arc(8, -24, 4, 0, 7); g.fill(); break;
    case 'merge': g.lineWidth = 9; g.beginPath(); g.moveTo(0, 40); g.lineTo(0, -16); g.moveTo(16, 34); g.quadraticCurveTo(16, 6, 0, 0); g.stroke(); g.beginPath(); g.moveTo(0, -38); g.lineTo(-14, -14); g.lineTo(14, -14); g.fill(); break;
    case 'twoway': g.lineWidth = 9; g.beginPath(); g.moveTo(-10, 36); g.lineTo(-10, -14); g.moveTo(10, -36); g.lineTo(10, 14); g.stroke(); g.beginPath(); g.moveTo(-10, -38); g.lineTo(-22, -14); g.lineTo(2, -14); g.fill(); g.beginPath(); g.moveTo(10, 38); g.lineTo(-2, 14); g.lineTo(22, 14); g.fill(); break;
    case 'deer': g.beginPath(); g.ellipse(-2, 10, 18, 8, -0.2, 0, 7); g.fill(); g.lineWidth = 4; g.beginPath(); g.moveTo(-14, 14); g.lineTo(-20, 28); g.moveTo(-8, 16); g.lineTo(-6, 28); g.moveTo(8, 14); g.lineTo(16, 28); g.moveTo(12, 10); g.lineTo(20, 22); g.moveTo(14, 6); g.lineTo(20, -8); g.stroke(); g.beginPath(); g.ellipse(22, -10, 6, 4, 0.4, 0, 7); g.fill(); g.lineWidth = 2.5; g.beginPath(); g.moveTo(20, -14); g.lineTo(14, -28); g.moveTo(16, -22); g.lineTo(10, -24); g.moveTo(22, -14); g.lineTo(28, -28); g.stroke(); break;
    case 'curve': g.lineWidth = 10; g.beginPath(); g.moveTo(-6, 34); g.lineTo(-6, -4); g.quadraticCurveTo(-6, -16, 10, -16); g.stroke(); g.beginPath(); g.moveTo(26, -16); g.lineTo(8, -30); g.lineTo(8, -2); g.fill(); break;
    case 'slip': car(g, 0, -6, 1.1, '#111'); g.lineWidth = 3; g.beginPath(); g.moveTo(-14, 10); g.bezierCurveTo(-24, 20, -2, 22, -12, 34); g.moveTo(10, 10); g.bezierCurveTo(0, 20, 22, 22, 12, 34); g.stroke(); break;
    case 'bumps': g.beginPath(); g.moveTo(-34, 24); g.quadraticCurveTo(-18, 4, -4, 24); g.quadraticCurveTo(12, 4, 28, 24); g.lineTo(34, 30); g.lineTo(-34, 30); g.fill(); break;
    case 'hump': g.beginPath(); g.moveTo(-34, 28); g.quadraticCurveTo(0, -4, 34, 28); g.fill(); break;
    case 'works': g.beginPath(); g.moveTo(4, 30); g.quadraticCurveTo(22, 8, 36, 30); g.fill(); g.lineWidth = 6; g.beginPath(); g.moveTo(-10, 30); g.lineTo(-4, 8); g.lineTo(-14, -6); g.moveTo(-4, 8); g.lineTo(6, 28); g.moveTo(-14, -6); g.lineTo(2, 4); g.lineTo(14, 20); g.stroke(); g.beginPath(); g.arc(-14, -16, 6, 0, 7); g.fill(); break;
    case 'right': case 'left': arrow(g, kind === 'right' ? 1 : -1); break;
    case 'round': g.lineWidth = 8; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, 28, k * 2.09 + 0.25, k * 2.09 + 1.75); g.stroke(); const a = k * 2.09 + 1.75; g.beginPath(); g.moveTo(Math.cos(a) * 28 + Math.cos(a + 1.57) * 10, Math.sin(a) * 28 + Math.sin(a + 1.57) * 10); g.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); g.lineTo(Math.cos(a) * 38, Math.sin(a) * 38); g.fill(); } break;
    default: break;
  }
}

function drawFace(g, [shape, style, sym]) {
  const r = 58;
  const path = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  if (shape === 'oct') {
    g.fillStyle = '#f0f0ec'; path(polygon(8, r, Math.PI / 8)); g.fill();
    g.fillStyle = '#c4231c'; path(polygon(8, r - 5, Math.PI / 8)); g.fill();
    g.fillStyle = '#f3f1ea'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOP', 0, 2, 100);
  } else if (shape === 'circle') {
    const ring = style === 'no' || style === 'limit' || style === 'noturn';
    g.fillStyle = ring ? '#d32b22' : style === 'sky' ? '#2a8fd0' : '#1c3f93'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    if (ring) { g.fillStyle = '#f2f2ee'; g.beginPath(); g.arc(0, 0, r - 10, 0, 7); g.fill(); }
    if (sym === '30' || sym === '50') { g.fillStyle = sym === '50' ? '#f2f2ee' : '#111'; g.font = 'bold 52px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sym, 0, 3); }
    else {
      if (!ring) { g.save(); g.fillStyle = '#f2f2ee'; g.strokeStyle = '#f2f2ee'; picture(g, sym, true); g.restore(); } else picture(g, sym);
    }
    if (style === 'noturn') { g.strokeStyle = '#d32b22'; g.lineWidth = 10; g.beginPath(); g.moveTo(-34, -34); g.lineTo(34, 34); g.stroke(); }
  } else if (shape === 'diamond') {
    g.fillStyle = '#111'; path(polygon(4, r + 2)); g.fill();
    g.fillStyle = '#e6b61e'; path(polygon(4, r - 3)); g.fill();
    g.save(); g.scale(0.8, 0.8); picture(g, sym); g.restore();
  } else if (shape === 'tri' || shape === 'yield') {
    const up = shape === 'tri' ? 1 : -1;
    const tri = (s) => [[0, -s * up], [s * 0.95, s * 0.6 * up], [-s * 0.95, s * 0.6 * up]];
    g.translate(0, 8 * up);
    g.fillStyle = '#d32b22'; path(tri(r)); g.fill();
    g.fillStyle = '#f2f2ee'; path(tri(r - 14)); g.fill();
    if (sym) { g.save(); g.translate(0, 6); g.scale(0.62, 0.62); picture(g, sym); g.restore(); }
  }
}

let atlas = null;
export function signAtlas() {
  atlas ??= canvasTexture(COLS * CELL, ROWS * CELL, (g) => {
    g.fillStyle = '#8a8c88'; g.fillRect(0, 0, COLS * CELL, ROWS * CELL);
    KINDS.forEach((k, i) => {
      g.save(); g.translate((i % COLS) * CELL + CELL / 2, Math.floor(i / COLS) * CELL + CELL / 2);
      drawFace(g, k);
      g.restore();
    });
    // a little dirt and fade over everything
    g.globalAlpha = 0.18;
    for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? '#3a3020' : '#ffffff'; g.beginPath(); g.arc(Math.random() * COLS * CELL, Math.random() * ROWS * CELL, 1 + Math.random() * 4, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }, { flipY: false });
  return atlas;
}

// outlines in canvas pixels about the cell centre (y down), the same shapes drawFace paints
function outline(shape) {
  const r = 58;
  if (shape === 'oct') return polygon(8, r, Math.PI / 8);
  if (shape === 'circle') return polygon(28, r);
  if (shape === 'diamond') return polygon(4, r + 2);
  const up = shape === 'tri' ? 1 : -1;
  return [[0, -r * up], [r * 0.95, r * 0.6 * up], [-r * 0.95, r * 0.6 * up]].map(([x, y]) => [x, y + 8 * up]);
}
const PX = 0.18 / 58; // metres per pixel of face

/** The 22 sign geometries: pole on the origin, face towards +x. */
export function buildSigns() {
  return KINDS.map((k, i) => {
    const [shape] = k;
    const top = 1.11;
    const px = outline(shape);
    const face = slab(px.map(([x, y]) => [x * PX, -y * PX]), 0.012);
    const pos = face.attributes.position, uv = face.attributes.uv, nor = face.attributes.normal;
    const u0 = (i % COLS) / COLS, v0 = Math.floor(i / COLS) / ROWS;
    for (let n = 0; n < pos.count; n++) {
      if (nor.getZ(n) > 0.5) uv.setXY(n, u0 + (CELL / 2 + pos.getX(n) / PX) / CELL / COLS, v0 + (CELL / 2 - pos.getY(n) / PX) / CELL / ROWS);
      else uv.setXY(n, 0.995, 0.995);
    }
    // turn the face to +x
    place(face, 0.016, top, 0, 0, Math.PI / 2, 0);
    const pole = cyl(0.012, 0.012, top + 0.1, 8, 0, (top + 0.1) / 2, 0);
    const clamps = [cyl(0.016, 0.016, 0.03, 8, 0, top - 0.08, 0), cyl(0.016, 0.016, 0.03, 8, 0, top + 0.08, 0)];
    return merge([paint(face, '#ffffff'), paint(pole, '#6b6d6a', [0.99, 0.99, 1, 1]), ...clamps.map((c) => paint(c, '#555', [0.99, 0.99, 1, 1]))]);
  });
}
