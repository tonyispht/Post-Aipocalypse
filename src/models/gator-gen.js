// Procedural alligator geometry (ported from the standalone Alligator recreation page). Everything is built in code.
/* Procedural alligator geometry. Everything is built in bind-pose world space
   (x forward, y up, left side = -z) to match the original skeleton's bind pose. */
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const sgn = (x) => x < 0 ? -1 : 1;
const spow = (x, p) => sgn(x) * Math.pow(Math.abs(x), p);

// seeded rng
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// vector helpers
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const dist = (a, b) => len(sub(a, b));

// monotone cubic interpolation of a table
function pchip(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; } else {
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
function table(rows) { // rows: [x, a, b, c...] -> array of functions
  const xs = rows.map(r => r[0]); const out = [];
  for (let c = 1; c < rows[0].length; c++) out.push(pchip(xs, rows.map(r => r[c])));
  return out;
}
// Catmull-Rom through points (centripetal-ish uniform), returns fn(t in [0,n-1])
function catmull(pts) {
  const n = pts.length;
  return (u) => {
    u = clamp(u, 0, n - 1 - 1e-9); const i = Math.floor(u), t = u - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const t2 = t * t, t3 = t2 * t, r = [0, 0, 0];
    for (let k = 0; k < 3; k++) r[k] = 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
    return r;
  };
}

// ------------------------------------------------------------------ mesh builder
class MB {
  constructor() { this.P = []; this.I = []; this.J = []; this.W = []; this.A = []; this.C = []; this.n = 0; }
  vert(p, wl, a, c) {
    this.P.push(p[0], p[1], p[2]);
    // wl: list of [bone, weight]
    wl = wl.filter(e => e[1] > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4);
    let s = 0; for (const e of wl) s += e[1]; if (s <= 0) { wl = [[0, 1]]; s = 1; }
    for (let k = 0; k < 4; k++) { const e = wl[k]; this.J.push(e ? e[0] : 0); this.W.push(e ? e[1] / s : 0); }
    this.A.push(a[0], a[1], a[2], a[3]);
    if (c) this.C.push(c[0], c[1], c[2]);
    return this.n++;
  }
  tri(a, b, c) { this.I.push(a, b, c); }
  // grid of rows x cols; vertex ids supplied; wrap closes cols
  grid(ids, rows, cols, wrap, flip) {
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < (wrap ? cols : cols - 1); j++) {
        const j1 = (j + 1) % cols;
        const a = ids[i * cols + j], b = ids[i * cols + j1], c = ids[(i + 1) * cols + j1], d = ids[(i + 1) * cols + j];
        if (flip) { this.tri(a, c, b); this.tri(a, d, c); } else { this.tri(a, b, c); this.tri(a, c, d); }
      }
    }
  }
}

// position-hash smooth normals (so seams between parts shade seamlessly); verts in [flatA,flatB) get face normals
function smoothNormals(P, I, flatA, flatB) {
  flatA = flatA === undefined ? 1e12 : flatA; flatB = flatB === undefined ? -1 : flatB;
  const nv = P.length / 3;
  const key = (i) => Math.round(P[i * 3] * 2000) + ',' + Math.round(P[i * 3 + 1] * 2000) + ',' + Math.round(P[i * 3 + 2] * 2000);
  const map = new Map(), grp = new Int32Array(nv);
  for (let i = 0; i < nv; i++) { if (i >= flatA && i < flatB) { grp[i] = -1; continue; } const k = key(i); let g = map.get(k); if (g === undefined) { g = map.size; map.set(k, g); } grp[i] = g; }
  const gacc = new Float64Array(map.size * 3 + 3), N = new Float32Array(nv * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (grp[a] < 0) { const l = Math.hypot(nx, ny, nz) || 1; for (const v of [a, b, c]) { N[v * 3] = nx / l; N[v * 3 + 1] = ny / l; N[v * 3 + 2] = nz / l; } continue; }
    for (const v of [a, b, c]) { const g = grp[v] * 3; gacc[g] += nx; gacc[g + 1] += ny; gacc[g + 2] += nz; }
  }
  for (let i = 0; i < nv; i++) {
    if (grp[i] < 0) continue;
    const g = grp[i] * 3; const x = gacc[g], y = gacc[g + 1], z = gacc[g + 2], l = Math.hypot(x, y, z) || 1;
    N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
  }
  return N;
}

// ------------------------------------------------------------------ skin weights
function rampWeights(t, joints) { // joints: [{b,t,h}] ordered along chain
  const n = joints.length, c = new Array(n + 1);
  c[0] = 1; for (let i = 1; i < n; i++) c[i] = sstep(joints[i].t - joints[i].h, joints[i].t + joints[i].h, t); c[n] = 0;
  const out = [];
  for (let i = 0; i < n; i++) { const w = c[i] - c[i + 1]; if (w > 1e-4) out.push([joints[i].b, w]); }
  return out;
}
function mixWeights(a, wa, b, wb) {
  const m = new Map();
  for (const e of a) m.set(e[0], (m.get(e[0]) || 0) + e[1] * wa);
  for (const e of b) m.set(e[0], (m.get(e[0]) || 0) + e[1] * wb);
  return [...m.entries()];
}
// project point on polyline of joint positions -> arc-length param
function projectChain(p, pts) {
  let best = 1e9, bt = 0, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], ab = sub(b, a), L = len(ab);
    const s = clamp(dot(sub(p, a), ab) / (L * L), 0, 1), q = add(a, mul(ab, s)), d = dist(p, q);
    if (d < best) { best = d; bt = acc + s * L; }
    acc += L;
  }
  return bt;
}
function makeChain(boneIdx, J, hFrac) { // boneIdx: indices; J: joint positions
  const pts = boneIdx.map(i => J[i]); const ts = [0]; for (let i = 1; i < pts.length; i++) ts.push(ts[i - 1] + dist(pts[i], pts[i - 1]));
  const joints = boneIdx.map((b, i) => {
    const l0 = i > 0 ? ts[i] - ts[i - 1] : 1e9, l1 = i < pts.length - 1 ? ts[i + 1] - ts[i] : 1e9;
    return { b, t: ts[i], h: hFrac * Math.min(l0, l1, 1.2) };
  });
  return { pts, joints, weightsAt: (p) => rampWeights(projectChain(p, pts), joints) };
}

// ------------------------------------------------------------------ main build
function build(skel, opts) {
  opts = opts || {}; const D = opts.density || 1;
  const names = skel.bones.map(b => b.n); const bi = (n) => names.indexOf(n);
  const J = skel.bones.map(b => b.w);
  const B = {}; for (const n of names) B[n] = bi(n);
  const R = rng(1337);

  // ---------------- trunk weighting (x based)
  const tailJ = [['Bip01_Pelvis_02', 0, .2], ['BN_Tail_01_027', .6, .4], ['BN_Tail_02_030', 1.8, .5], ['BN_Tail_03_029', 3.01, .55], ['BN_Tail_04_031', 4.39, .6], ['BN_Tail_05_032', 5.82, .6]].map(a => ({ b: B[a[0]], t: a[1], h: a[2] }));
  const spineJ = [['Bip01_Pelvis_02', 0, .2], ['Bip01_Spine_01', .51, .22], ['Bip01_Spine1_011', 1.37, .38], ['Bip01_Spine2_012', 2.29, .4], ['Bip01_Neck_013', 3.26, .38], ['Bip01_Neck1_018', 3.76, .22], ['Bip01_Head_020', 4.19, .2]].map(a => ({ b: B[a[0]], t: a[1], h: a[2] }));
  function trunkW(x) { return x < 0 ? rampWeights(-x, tailJ) : rampWeights(x, spineJ); }

  // ---------------- trunk profile tables [x, cy, W, ht, hb]
  const [cyF, WF, htF, hbF] = table([
    [-7.12, .60, .008, .008, .008], [-6.95, .62, .045, .06, .055], [-6.55, .67, .12, .16, .15], [-6.0, .71, .21, .25, .23], [-5.5, .71, .29, .30, .28],
    [-5.0, .72, .365, .35, .31], [-4.5, .78, .43, .40, .34], [-4.0, .86, .485, .45, .38], [-3.5, .96, .54, .51, .42], [-3.0, 1.08, .605, .57, .46],
    [-2.5, 1.22, .68, .65, .50], [-2.0, 1.38, .77, .73, .55], [-1.5, 1.54, .86, .81, .61], [-1.0, 1.69, .93, .87, .68], [-.5, 1.79, .965, .92, .76],
    [0.0, 1.84, .99, .95, .82], [0.5, 1.88, 1.02, .96, .86], [1.0, 1.9, 1.04, .97, .88], [1.5, 1.91, 1.04, .97, .88], [2.0, 1.96, 1.0, .95, .86],
    [2.5, 2.05, .95, .93, .84], [3.0, 2.14, .905, .915, .84], [3.3, 2.22, .87, .90, .84]]);
  const X_TAIL = -7.12, X_JUNC = 3.3;

  // limb root bulges: hips & shoulders (center, radii, amp)
  const bumps = [];
  for (const s of [-1, 1]) {
    bumps.push({ c: [0.05, 1.55, s * 0.78], r: [.8, .85, .55], a: .16, b: s < 0 ? B.Bip01_L_Thigh_00 : B.Bip01_R_Thigh_07 });
    bumps.push({ c: [3.0, 1.75, s * 0.75], r: [.7, .85, .5], a: .13, b: s < 0 ? B.Bip01_L_UpperArm_014 : B.Bip01_R_UpperArm_024 });
  }
  function bumpAt(p) { let d = 0; for (const b of bumps) { const q = [(p[0] - b.c[0]) / b.r[0], (p[1] - b.c[1]) / b.r[1], (p[2] - b.c[2]) / b.r[2]]; d += b.a * Math.exp(-(q[0] * q[0] + q[1] * q[1] + q[2] * q[2])); } return d; }
  function bumpW(p) { let r = []; for (const b of bumps) { const q = [(p[0] - b.c[0]) / b.r[0], (p[1] - b.c[1]) / b.r[1], (p[2] - b.c[2]) / b.r[2]]; const g = Math.exp(-(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) * 1.4); if (g > .02) r.push([b.b, g * .55]); } return r; }

  function trunkSection(x, th) {
    const c = Math.cos(th), s = Math.sin(th), top = s >= 0;
    const e = top ? 2.35 : 3.0;
    const a = WF(x) * spow(c, 2 / e), b = (top ? htF(x) : hbF(x)) * spow(s, 2 / e);
    return [x, cyF(x) + b, a];
  }
  // outward direction in the ring plane
  const ringDir = (x, p) => norm([0, p[1] - cyF(x), p[2]]);

  // ================= TRUNK =================
  const mb = new MB();
  const NR_T = Math.round((X_JUNC - X_TAIL) / (0.02 / D)), NC = 2 * Math.round(72 * Math.sqrt(D));
  function ringTheta(j) { return (j / NC) * Math.PI * 2; }
  const trunkIds = [];
  for (let i = 0; i <= NR_T; i++) {
    const u = i / NR_T; const x = mix(X_TAIL, X_JUNC, Math.pow(u, 1)); // uniform
    for (let j = 0; j < NC; j++) {
      const th = ringTheta(j); let p = trunkSection(x, th);
      const dir = ringDir(x, p);
      // body detail: hip/shoulder bulges, neck folds, belly roll
      const jf = 1 - sstep(2.7, 3.3, x);
      let off = bumpAt(p) * jf;
      const neck = sstep(1.8, 2.6, x) * jf * .012 * Math.sin(x * 38);
      const belly = Math.sin(th) < -.2 ? 0.012 * Math.sin(x * 26) * sstep(-4, -1, x) : 0;
      off += neck + belly;
      // lateral dorsal ridges
      p = add(p, mul(dir, off));
      // subtle spine ridge (vertebral) on top
      const top = Math.max(0, Math.sin(th)); p[1] += .018 * jf * Math.exp(-Math.pow((Math.cos(th)) / .08, 2)) * top;
      const w = mixWeights(trunkW(x), 1, bumpW(p), 0.0);
      let wl = trunkW(x); const bw = bumpW(p); if (bw.length) { let tot = 0; for (const e of bw) tot += e[1]; tot = Math.min(tot, .7); wl = mixWeights(wl, 1 - tot, bw.map(e => [e[0], e[1] / (bw.reduce((s, q) => s + q[1], 0))]), tot); }
      const belly01 = sstep(-.1, -.7, Math.sin(th));
      trunkIds.push(mb.vert(p, wl, [0, 0, 0, x > 1.5 ? .35 : x < -3 ? .6 : 0.2]));
    }
  }
  mb.grid(trunkIds, NR_T + 1, NC, true, true);
  // close the tail tip (degenerate ring at x=X_TAIL already tiny)

  // ================= HEAD (upper) =================
  const [HcyT, HM, HW] = table([[3.3, 3.12, 2.22, .87], [3.6, 3.25, 2.28, .87], [4.0, 3.33, 2.35, .85], [4.4, 3.34, 2.42, .81], [4.8, 3.27, 2.53, .67], [5.2, 3.17, 2.61, .52], [5.6, 3.1, 2.66, .43], [6.0, 3.07, 2.69, .395], [6.3, 3.04, 2.71, .43], [6.46, 3.0, 2.72, .39]]).map((f, i) => f);
  const TOPF = HcyT, MLF = HM, WHF = HW; // top y, mouth-line y, halfwidth
  const X_SNOUT = 6.53;
  const eyeC = (s) => [4.98, 3.14, s * 0.36];
  function headBumps(p) {
    let off = 0;
    for (const s of [-1, 1]) {
      const e = eyeC(s);
      // orbit ridge
      const q = [(p[0] - e[0]) / .26, (p[1] - e[1]) / .2, (p[2] - e[2]) / .23]; off += .10 * Math.exp(-(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) * 1.2);
      // eyeball socket depression
      const q2 = [(p[0] - e[0]) / .15, (p[1] - e[1] - .02) / .12, (p[2] - e[2]) / .13]; off -= .06 * Math.exp(-(q2[0] * q2[0] + q2[1] * q2[1] + q2[2] * q2[2]) * 1.5);
      // cranial crest rows
      off += .028 * Math.exp(-Math.pow((p[2] - s * .16) / .045, 2)) * sstep(3.9, 4.5, p[0]) * (1 - sstep(5.0, 5.6, p[0]));
      // ear flap
      const ear = [4.38, 3.2, s * .62]; const q3 = [(p[0] - ear[0]) / .26, (p[1] - ear[1]) / .09, (p[2] - ear[2]) / .12]; off += .04 * Math.exp(-(q3[0] * q3[0] + q3[1] * q3[1] + q3[2] * q3[2]));
      // nostril swells
      const nn = [6.36, 3.05, s * .1]; const q4 = [(p[0] - nn[0]) / .09, (p[1] - nn[1]) / .06, (p[2] - nn[2]) / .08]; off += .035 * Math.exp(-(q4[0] * q4[0] + q4[1] * q4[1] + q4[2] * q4[2]));
    }
    // nasal bulb
    const nb = [6.33, 3.0, 0]; const q5 = [(p[0] - nb[0]) / .28, (p[1] - nb[1]) / .12, (p[2] - nb[2]) / .38]; off += .05 * Math.exp(-(q5[0] * q5[0] + q5[1] * q5[1] + q5[2] * q5[2]));
    // premaxilla notch behind nose
    off -= .022 * Math.exp(-Math.pow((p[0] - 6.02) / .09, 2));
    return off;
  }
  function nostrilDark(p) {
    let d = 0; for (const s of [-1, 1]) { const nn = [6.41, 3.06, s * .105]; const q = [(p[0] - nn[0]) / .05, (p[1] - nn[1]) / .06, (p[2] - nn[2]) / .035]; d = Math.max(d, Math.exp(-(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) * 1.3)); } return d;
  }
  const headRingN = NC / 2 + Math.round(NC * .36); // top arc (matches trunk) + palate
  const lipTh = []; // lip sampling for teeth
  function headW(x) { // head weights: Neck1/Head ramp, same as trunk until head
    return x < 4.45 ? trunkW(x) : [[B.Bip01_Head_020, 1]];
  }
  const NR_H = Math.round((X_SNOUT - X_JUNC) / (0.02 / D));
  const headIds = [];
  const NT = headRingN; // columns: first half top arc θ 0..π, second half palate returning π..2π
  const NTOP = NC / 2, NPAL = NT - NTOP;
  function headRing(x, k) { // k in [0,NT)
    const top = TOPF(x), M = MLF(x), W = WHF(x);
    if (k < NTOP) { // top arc from θ=0 (right lip) to π (left lip)
      const th = (k / NTOP) * Math.PI; const c = Math.cos(th), s = Math.sin(th);
      const e = 2.35; const ht = top - M;
      return { p: [x, M + ht * spow(s, 2 / e), W * spow(c, 2 / e)], mouth: 0, pal: 0 };
    } else { // palate: from left lip (z=-W) across to right lip (z=+W), slightly domed
      const f = (k - NTOP) / NPAL; // 0..1 (excludes endpoint)
      const z = -W * Math.cos(f * Math.PI) ; // -W -> +W
      const e = 4.0; const hb = .055;
      const s = -Math.sin(f * Math.PI);
      const y = M + hb * spow(s, 2 / e) * 0.55 + .0;
      // lip roll: rim slightly lower, centre raised (palate vault)
      const vault = .035 * (1 - Math.pow(Math.abs(z) / W, 2)) * (sstep(4.2, 4.8, x));
      return { p: [x, y + vault, z], mouth: 1, pal: f };
    }
  }
  for (let i = 0; i <= NR_H; i++) {
    const u = i / NR_H; let x = mix(X_JUNC, X_SNOUT, u);
    // snout rounding: shrink last 2%.. via cap factor
    const capT = sstep(6.40, X_SNOUT, x);
    for (let k = 0; k < NT; k++) {
      const r = headRing(Math.min(x, 6.46), k); let p = r.p;
      const ctr = [x, MLF(Math.min(x, 6.46)) + (TOPF(Math.min(x, 6.46)) - MLF(Math.min(x, 6.46))) * .35, 0];
      if (capT > 0) { // spherical cap closing the snout
        const sc = Math.sqrt(Math.max(0, 1 - capT * capT)); p = [mix(p[0], x, 1) , ctr[1] + (p[1] - ctr[1]) * sc, p[2] * sc]; p[0] = 6.46 + (X_SNOUT - 6.46) * Math.sqrt(Math.max(0, 1 - (1 - capT) * (1 - capT) * 0 )) * 0 + (x - 6.46);
      }
      const out = norm([0, p[1] - ctr[1], p[2]]);
      let off = r.mouth ? 0 : headBumps(p);
      if (!r.mouth) { const nd = nostrilDark(p); off -= .03 * nd; }
      p = add(p, mul(out, off));
      const dark = r.mouth ? 0 : nostrilDark(p);
      const wl = headW(x);
      headIds.push(mb.vert(p, wl, [r.mouth, dark, 0, .9]));
    }
  }
  mb.grid(headIds, NR_H + 1, NT, true, true);
  // weld head start ring onto trunk end ring: first NTOP ring verts coincide w/ trunk (handled by smoothNormals hash)

  // ================= LOWER JAW =================
  const [JF, JB, JW] = table([[3.3, 2.22, 1.38, .87], [3.6, 2.26, 1.52, .85], [4.0, 2.31, 1.72, .80], [4.4, 2.37, 1.90, .72], [4.8, 2.47, 2.06, .60], [5.2, 2.55, 2.18, .485], [5.6, 2.61, 2.27, .41], [6.0, 2.655, 2.32, .36], [6.3, 2.675, 2.36, .325], [6.4, 2.68, 2.38, .30]]);
  const PIV = [4.16, 2.59, 0]; const ALPHA = 12 * Math.PI / 180;
  const jawAng = (x) => ALPHA * sstep(3.5, 4.95, x);
  function openJaw(p) { // rotate about hinge (z axis), clockwise, angle depends on x
    const a = jawAng(p[0]); if (a === 0) return p; const dx = p[0] - PIV[0], dy = p[1] - PIV[1], c = Math.cos(a), s = Math.sin(a);
    return [PIV[0] + dx * c + dy * s, PIV[1] - dx * s + dy * c, p[2]];
  }
  function jawW(x) {
    const wj = sstep(3.6, 4.7, x);
    const base = x < 4.45 ? trunkW(x) : [[B.Bip01_Head_020, 1]];
    return mixWeights(base, 1 - wj, [[B.BN_Jaw_03, 1]], wj);
  }
  const NR_J = Math.round((6.42 - X_JUNC) / (0.02 / D)), NJ = headRingN;
  const jawIds = [];
  const NJB = NC / 2, NJT = NJ - NJB;
  function jawRing(x, k) {
    const top = JF(x), bot = JB(x), W = JW(x), cy = (top + bot) / 2;
    if (k < NJB) { // bottom arc: θ from 0 (right) down to π (left) going below: use s = -sin
      const th = (k / NJB) * Math.PI; const c = Math.cos(th), s = -Math.sin(th);
      const e = 2.6; return { p: [x, top - (top - bot) * 0 + (cy - top) * 0 + mix(top, bot, 0) , 0], mouth: 0, th, c, s, e };
    }
    return null;
  }
  for (let i = 0; i <= NR_J; i++) {
    const u = i / NR_J; const x = mix(X_JUNC, 6.42, u);
    const xc = Math.min(x, 6.40); const capT = sstep(6.30, 6.42, x);
    const top = JF(xc), bot = JB(xc), W = JW(xc);
    const hs = top - bot; // total depth
    for (let k = 0; k < NJ; k++) {
      let p, mouth = 0;
      if (k < NJB) { // outer shell: right lip (θ=0) round the bottom to left lip
        const th = (k / NJB) * Math.PI, c = Math.cos(th), s = Math.sin(th);
        const e = 3.0; p = [x, top, W * spow(c, 2 / e)];
        // lower arcs go from lip level down to bot at s=1
        p[1] = top - (top - bot) * spow(s, 2 / e);
      } else { // floor from left lip to right lip, with tongue + raised rim
        const f = (k - NJB) / NJT; const z = -W * Math.cos(f * Math.PI);
        const rim = Math.pow(Math.abs(z) / W, 6);
        const tongue = (sstep(3.9, 4.5, xc) * (1 - sstep(5.6, 6.2, xc))) * .06 * Math.exp(-Math.pow(z / (.38 * W), 2));
        p = [x, top + .035 * rim - .03 * (1 - rim) * 0 + tongue - .025 * (1 - rim) * 0, z]; mouth = 1;
        p[1] += .04 * Math.pow(Math.abs(z) / W, 3) - .02;
      }
      if (capT > 0) { const sc = Math.sqrt(Math.max(0, 1 - capT * capT)); const cyj = (top + bot) / 2; p = [6.40 + (x - 6.40), cyj + (p[1] - cyj) * sc, p[2] * sc]; }
      // chin / throat fold detail
      if (!mouth) { const out = norm([0, p[1] - (top + bot) / 2, p[2]]); p = add(p, mul(out, .012 * Math.sin(x * 30) * (1 - sstep(4.5, 5.2, x)))); }
      p = openJaw(p);
      jawIds.push(mb.vert(p, jawW(x), [mouth, 0, .5, .85]));
    }
  }
  mb.grid(jawIds, NR_J + 1, NJ, true, false);

  // ================= SCUTES (osteoderms) =================
  const scuteStart = mb.n; let scuteEnd = 0;
  function addScute(P, ex, n, L, Wd, H, wl, ridgeBack, a) {
    const ez = norm(cross(n, ex)); const ex2 = norm(cross(ez, n));
    const hl = L / 2, hw = Wd / 2;
    const q = (dx, dz, h) => add(add(add(P, mul(ex2, dx)), mul(ez, dz)), mul(n, h));
    const rb = ridgeBack, A = [0, 0, 1, a];
    // base slightly sunk into skin
    const v = [q(-hl, -hw, -.012), q(hl, -hw, -.012), q(hl, hw, -.012), q(-hl, hw, -.012), q(-hl * .55, 0, H * .62), q(hl * rb, 0, H)];
    // faces: flat shaded -> separate verts
    const faces = [[0, 1, 5, 4], [3, 4, 5, 2], [0, 4, 3, -1], [1, 2, 5, -1], [4, 5, 2, 3], [0, 3, 2, 1]];
    const cen = add(P, mul(n, H * .3));
    const tri = (a1, b1, c1) => {
      const fn = cross(sub(v[b1], v[a1]), sub(v[c1], v[a1])); const fc = mul(add(add(v[a1], v[b1]), v[c1]), 1 / 3);
      if (dot(fn, sub(fc, cen)) < 0) { const t = b1; b1 = c1; c1 = t; }
      const i0 = mb.vert(v[a1], wl, A), i1 = mb.vert(v[b1], wl, A), i2 = mb.vert(v[c1], wl, A); mb.tri(i0, i1, i2); };
    // left face (z -), right face (z +), front, back, bottom
    tri(0, 5, 1); tri(0, 4, 5);        // -z side
    tri(3, 2, 5); tri(3, 5, 4);        // +z side
    tri(0, 3, 4);                       // front
    tri(1, 5, 2);                       // back
  }
  const sc = { pitch: .27 };
  const scuteRows = [{ d: .075, k: 1.0 }, { d: .23, k: .85 }, { d: .40, k: .62 }, { d: .56, k: .4 }];
  for (const row of scuteRows) {
    for (const side of [-1, 1]) {
      const stagger = row.d > .1 ? ((row.d > .3) ? .5 : 0) : 0;
      for (let xm = -6.35 + (stagger * sc.pitch); xm < 3.9; xm += sc.pitch * (xm < -1.2 ? .8 : 1.0)) {
        const x = xm; const thC = Math.PI / 2 - side * row.d * (1 - .2 * sstep(-2, -6, x)); // right (z+) is th small
        const taper = sstep(-7.0, -6.1, x) * (1 - .35 * sstep(2.5, 3.9, x));
        const onHead = x > X_JUNC;
        let P, ex, n;
        if (!onHead) {
          const th = thC; P = trunkSection(x, th);
          const Px = trunkSection(x + .02, th), Pt = trunkSection(x, th + .02);
          ex = norm(sub(Px, P)); n = norm(cross(sub(Pt, P), sub(Px, P))); if (n[1] < 0) n = mul(n, -1);
          // outward check
          if (dot(n, ringDir(x, P)) < 0) n = mul(n, -1);
          // apply the same off as the body
          P = add(P, mul(ringDir(x, P), bumpAt(P)));
        } else {
          if (x > 3.85 || row.d > .3) continue;
          const th = thC; const top = TOPF(x), M = MLF(x), W = WHF(x);
          const pf = (t) => [x, M + (top - M) * spow(Math.sin(t), .8), W * spow(Math.cos(t), .8)];
          P = pf(th); const Px = [x + .02, M + (TOPF(x + .02) - M) * Math.sin(th), P[2]]; const Pt = pf(th + .02);
          ex = norm(sub(Px, P)); n = norm(cross(sub(Pt, P), sub(Px, P))); if (n[1] < 0) n = mul(n, -1);
        }
        const tail = sstep(-1.0, -3.2, x);
        const wRow = (.20 - .08 * row.d) * (1 - .2 * tail);
        const jit = .85 + .3 * R();
        const L = sc.pitch * (.78 + .18 * R()) * (xm < -1.2 ? .8 : 1), Wd = (row.d < .1 ? .16 : .15) * (.6 + .6 * (WF(clamp(x, -7, 3.3)) / 1.0));
        let H = (.085 + .11 * tail * (row.d < .3 ? 1 : .3)) * row.k * jit;
        if (x < -3.5) H += .05 * (row.d < .3 ? 1 : 0) * sstep(-3.5, -5.5, x) * row.k;
        H *= taper; if (H < .015) continue;
        const wl = x > 3.6 ? [[B.Bip01_Neck1_018, .6], [B.Bip01_Head_020, .4]] : (x > X_JUNC ? trunkW(x) : trunkW(x));
        addScute(P, ex, n, L * taper + .02, Math.max(.05, Wd * (.65 + .35 * taper)), H, wl, .25 + .15 * R(), .5);
      }
    }
  }

  scuteEnd = mb.n;
  // ================= LIMBS =================
  function tube(pts, radii, o) {
    o = o || {}; const nAlong = Math.round((o.nAlong || 40) * D), nAr = o.nAround || Math.round(40 * Math.sqrt(D));
    const path = catmull(pts); const np = pts.length;
    const rw = pchip(pts.map((_, i) => i), radii.map(r => r[0])), rh = pchip(pts.map((_, i) => i), radii.map(r => r[1]));
    const ref = o.ref || [1, 0, 0]; const frames = []; let T0 = null, N0 = null, B0 = null;
    const ids = []; const rows = nAlong + 1 + (o.capEnd ? 6 : 0) + (o.capStart ? 6 : 0);
    const samples = [];
    for (let i = 0; i <= nAlong; i++) {
      const u = (i / nAlong) * (np - 1); const p = path(u), p2 = path(Math.min(np - 1 - 1e-9, u + .01)), p1 = path(Math.max(0, u - .01));
      let T = norm(sub(p2, p1));
      if (!N0) { B0 = norm(cross(T, ref)); N0 = norm(cross(B0, T)); } else { // parallel transport
        const Tp = T0; const axis = cross(Tp, T); const sa = len(axis); if (sa > 1e-6) { const ang = Math.asin(clamp(sa, -1, 1)); const k = norm(axis); const rot = (v) => add(add(mul(v, Math.cos(ang)), mul(cross(k, v), Math.sin(ang))), mul(k, dot(k, v) * (1 - Math.cos(ang)))); N0 = rot(N0); B0 = rot(B0); }
      }
      T0 = T; samples.push({ p, T, N: N0, B: B0, rw: rw(u), rh: rh(u), u });
    }
    const emit = (s, scale, shift, ucap) => {
      for (let k = 0; k < nAr; k++) {
        const th = (k / nAr) * Math.PI * 2, c = spow(Math.cos(th), 2 / (o.e || 2)), sn = spow(Math.sin(th), 2 / (o.e || 2));
        let q = add(add(add(s.p, mul(s.B, s.rw * c * scale)), mul(s.N, s.rh * sn * scale)), mul(s.T, shift));
        let p = q;
        if (o.warp) p = o.warp(p, s, th);
        const wl = o.weights(p, s, ucap); const a = (o.attr ? o.attr(p, s, th) : [0, 0, 0, .8]);
        ids.push(mb.vert(p, wl, a));
      }
    };
    let nrows = 0;
    if (o.capStart) { const s = samples[0]; for (let m = 6; m >= 1; m--) { const f = m / 6; emit(s, Math.sqrt(1 - Math.pow(1 - f + 0.0, 2)) , -Math.sin(Math.acos(Math.sqrt(1 - Math.pow(1 - f, 2)))) * Math.max(s.rw, s.rh) * 0 - (1 - Math.sqrt(1 - Math.pow(1 - f, 2))) * 0, 0); nrows++; } }
    for (const s of samples) { emit(s, 1, 0, 0); nrows++; }
    if (o.capEnd) { const s = samples[samples.length - 1]; const r = Math.max(s.rw, s.rh) * (o.capLen || 1); for (let m = 1; m <= 6; m++) { const a = (m / 6) * Math.PI / 2; emit(s, Math.cos(a), Math.sin(a) * r, 0); nrows++; } }
    mb.grid(ids, nrows, nAr, true, !!o.flip);
    return samples;
  }
  const J_ = (n) => J[B[n]];
  const limbs = [];
  for (const side of [-1, 1]) {
    const S = side < 0 ? 'L' : 'R'; const zf = (v) => [v[0], v[1], side * Math.abs(v[2])];
    // ---- hind leg
    const th = zf(J_('Bip01_L_Thigh_00')), kn = zf(J_('Bip01_L_Calf_04')), an = zf(J_('Bip01_L_Foot_05')), toeJ = zf(J_('Bip01_L_Toe0_06'));
    const hindChain = makeChain([B['Bip01_' + S + '_Thigh_' + (S === 'L' ? '00' : '07')], B['Bip01_' + S + '_Calf_' + (S === 'L' ? '04' : '08')], B['Bip01_' + S + '_Foot_' + (S === 'L' ? '05' : '09')]], J, .3);
    const hipRoot = [-.02, 2.0, side * .42];
    const thighPts = [hipRoot, add(th, [0, .02, 0]), lerp3(th, kn, .5), kn, lerp3(kn, an, .45), add(an, [-.02, .1, 0])];
    const thighRad = [[.60, .70], [.60, .66], [.50, .52], [.33, .34], [.275, .27], [.20, .19]];
    const pelvis = B.Bip01_Pelvis_02;
    tube(thighPts, thighRad, {
      nAlong: 90, nAround: 56, ref: [1, 0, 0], capEnd: true, capLen: .6, flip: true,
      weights: (p) => { const wl = hindChain.weightsAt(p); const d = dist(p, th); const k = 1 - sstep(.25, 1.0, d); return mixWeights(wl, 1 - k * .75, [[pelvis, 1]], k * .75); },
      attr: (p, s) => [0, 0, 0, .7]
    });
    // ---- hind foot
    const fwd = [1, 0, 0]; const footPts = [add(an, [-.38, -.16, 0]), add(an, [-.12, -.17, 0]), add(an, [.2, -.25, 0]), add(toeJ, [.06, .07, 0])];
    const footChain = makeChain([B['Bip01_' + S + '_Foot_' + (S === 'L' ? '05' : '09')], B['Bip01_' + S + '_Toe0_' + (S === 'L' ? '06' : '010')]], J, .45);
    const footAx = norm(sub(toeJ, an)), footL = dist(toeJ, an);
    const footW = (p) => { const t = sstep(.55, 1.2, dot(sub(p, an), footAx) / footL); return [[B['Bip01_' + S + '_Foot_' + (S === 'L' ? '05' : '09')], 1 - t], [B['Bip01_' + S + '_Toe0_' + (S === 'L' ? '06' : '010')], t]]; };
    tube(footPts, [[.22, .12], [.27, .12], [.31, .105], [.33, .095]], {
      nAlong: 40, nAround: 40, ref: [0, 1, 0], capEnd: false, capStart: false, flip: true,
      weights: footW, attr: () => [0, 0, 0, .9], e: 2.6
    });
    // heel cap sphere
    // toes + claws
    const toeCount = 4, fan = [-.52, -.18, .17, .5];
    const toesBase = add(toeJ, [.18, .07, 0]);
    const toeMat = [];
    for (let t = 0; t < toeCount; t++) {
      const ang = fan[t] * side; // yaw
      const dir = [Math.cos(ang), 0, Math.sin(ang) * side * -1 * -1]; // z outward
      const dz = side * (-.2 + (t / (toeCount - 1)) * .4) * -1;
      const base = add(toesBase, [0, 0, (t - 1.5) * .15 * side]);
      const dv = [Math.cos(fan[t]), 0, side * Math.sin(fan[t]) * -1];
      // outer toes go outward (away from body = side*), mirror consistent
      const outward = side * (fan[t] < 0 ? -1 : 1);
      const dir2 = norm([Math.cos(fan[t]), 0, side * Math.sin(fan[t])]);
      const Ltoe = .5 - Math.abs(t - 1.5) * .05;
      const pts = [base, add(base, mul(dir2, Ltoe * .4)), add(add(base, mul(dir2, Ltoe * .75)), [0, -.02, 0]), add(add(base, mul(dir2, Ltoe)), [0, -.06, 0])];
      tube(pts, [[.095, .085], [.08, .07], [.068, .06], [.055, .05]], { nAlong: 14, nAround: 14, ref: [0, 1, 0], capEnd: true, capLen: .8, flip: true, weights: () => [[B['Bip01_' + S + '_Toe0_' + (S === 'L' ? '06' : '010')], 1]], attr: () => [0, 0, 0, 1] });
      toeMat.push({ end: pts[3], dir: dir2 });
    }
    limbs.push({ side, S, toes: toeMat, kind: 'hind', toeBone: B['Bip01_' + S + '_Toe0_' + (S === 'L' ? '06' : '010')] });

    // ---- foreleg
    const clav = zf(J_('Bip01_L_Clavicle_015')), ua = zf(J_('Bip01_L_UpperArm_014')), fa = zf(J_('Bip01_L_Forearm_016')), hd = zf(J_('Bip01_L_Hand_017')), fg = zf(J_('Bip01_L_Finger0_019'));
    const idxS = (a, b) => S === 'L' ? a : b;
    const foreChain = makeChain([B['Bip01_' + S + '_UpperArm_' + idxS('014', '024')], B['Bip01_' + S + '_Forearm_' + idxS('016', '025')], B['Bip01_' + S + '_Hand_' + idxS('017', '026')]], J, .3);
    const clavB = B['Bip01_' + S + '_Clavicle_' + idxS('015', '023')];
    const shRoot = [3.0, 2.28, side * .4];
    const armPts = [shRoot, add(ua, [0, .03, 0]), lerp3(ua, fa, .5), fa, lerp3(fa, hd, .5), add(hd, [-.02, .08, 0])];
    const armRad = [[.50, .58], [.48, .50], [.40, .38], [.30, .31], [.29, .27], [.20, .19]];
    tube(armPts, armRad, {
      nAlong: 90, nAround: 56, ref: [1, 0, 0], capEnd: true, capLen: .6, flip: true,
      weights: (p) => { const wl = foreChain.weightsAt(p); const d = dist(p, ua); const k = 1 - sstep(.2, .95, d); return mixWeights(wl, 1 - k * .8, [[clavB, .6], [B.Bip01_Spine2_012, .4]], k * .8); },
      attr: () => [0, 0, 0, .7]
    });
    // forefoot
    const yaw = .34; const fdir = norm([Math.cos(yaw), 0, side * Math.sin(yaw)]); const lat = [-fdir[2] * -1, 0, fdir[0] * 0 + 0]; // not used
    const ffw = [fdir[0], 0, fdir[2]], side3 = norm(cross([0, 1, 0], ffw));
    const fb0 = add(hd, [-.2, -.2, 0]);
    const ffPts = [fb0, add(hd, [.0, -.17, 0]), add(hd, [.22 * fdir[0], -.2, .22 * fdir[2]]), add(fg, [.14 * fdir[0], .06, .14 * fdir[2]])];
    const fingerB0 = B['Bip01_' + S + '_Finger0_' + idxS('019', '028')];
    tube(ffPts, [[.20, .12], [.25, .115], [.30, .10], [.32, .09]], { nAlong: 40, nAround: 40, ref: [0, 1, 0], flip: true, weights: (p) => { const ax = norm(sub(fg, hd)), L = dist(fg, hd); const t = sstep(.55, 1.2, dot(sub(p, hd), ax) / L); return [[B['Bip01_' + S + '_Hand_' + idxS('017', '026')], 1 - t], [fingerB0, t]]; }, attr: () => [0, 0, 0, .9], e: 2.6 });
    const fingerB = B['Bip01_' + S + '_Finger0_' + idxS('019', '028')];
    const fToes = [], fanF = [-.65, -.33, 0, .33, .65];
    const base0 = add(fg, [.12 * fdir[0], .1, .12 * fdir[2]]);
    for (let t = 0; t < 5; t++) {
      const a = yaw + fanF[t] * 0.0; const dirv = norm([Math.cos(fanF[t] * 1.0) * fdir[0] - Math.sin(fanF[t]) * fdir[2] * side * 0, 0, 0]);
      // rotate fdir about y by fanF*side
      const fa2 = fanF[t]; const c = Math.cos(fa2), s = Math.sin(fa2);
      const dd = norm([fdir[0] * c + fdir[2] * s * -side * -1 * 0 - fdir[2] * s * 0, 0, 0]);
      const rot = [fdir[0] * c - fdir[2] * s, 0, fdir[0] * s + fdir[2] * c];
      const dir2 = norm(rot);
      const sd = (t - 2) * .13 * side;
      const base = add(add(base0, mul(side3, (t - 2) * .13 * 1)), [0, 0, 0]);
      const Lt = .46 - Math.abs(t - 2) * .035;
      const pts = [base, add(base, mul(dir2, Lt * .4)), add(add(base, mul(dir2, Lt * .75)), [0, -.03, 0]), add(add(base, mul(dir2, Lt)), [0, -.07, 0])];
      tube(pts, [[.09, .08], [.075, .068], [.062, .056], [.05, .046]], { nAlong: 14, nAround: 14, ref: [0, 1, 0], capEnd: true, capLen: .8, flip: true, weights: () => [[fingerB, 1]], attr: () => [0, 0, 0, 1] });
      fToes.push({ end: pts[3], dir: dir2 });
    }
    limbs.push({ side, S, toes: fToes, kind: 'fore', toeBone: fingerB });
  }

  // ================= extra: cheek / jaw angle & gular =================
  // (handled by loft profiles)

  const skinGeo = finalize(mb, scuteStart, scuteEnd);

  // ================= TEETH =================
  const tb = new MB();
  function addCone(tbld, base, dir, up, r, L, curve, wl, col0, col1, seg) {
    seg = seg || 10; const rows = 7; const side = norm(cross(dir, up)); const upv = norm(cross(side, dir));
    const ids = [];
    for (let i = 0; i <= rows; i++) {
      const f = i / rows, rad = r * Math.pow(1 - f, .9) * (f > .985 ? 0 : 1) + (i === rows ? 0 : 0);
      const cpos = add(add(base, mul(dir, L * f)), mul(up, curve * L * f * f));
      for (let k = 0; k < seg; k++) {
        const th = (k / seg) * Math.PI * 2;
        const p = add(add(cpos, mul(side, Math.cos(th) * rad)), mul(upv, Math.sin(th) * rad * .9));
        const c = lerp3(col0, col1, Math.pow(f, .7));
        ids.push(tbld.vert(p, wl, [0, 0, 0, 0], c));
      }
    }
    tbld.grid(ids, rows + 1, seg, true, true);
  }
  // upper teeth
  const uWl = [[B.Bip01_Head_020, 1]], lWl = [[B.BN_Jaw_03, 1]];
  const toothSize = (x, up) => {
    let L = .105 + .045 * Math.sin(x * 17);
    L += .20 * Math.exp(-Math.pow((x - (up ? 6.3 : 6.18)) / .16, 2)) + .27 * Math.exp(-Math.pow((x - (up ? 5.2 : 5.65)) / .14, 2)) + .08 * Math.exp(-Math.pow((x - (up ? 4.9 : 5.05)) / .3, 2));
    return L;
  };
  for (const s of [-1, 1]) {
    for (let x = 4.6; x < 6.42; x += .2 + .03 * R()) {
      const W = WHF(x), M = MLF(x); const z = s * (W - .04 - .02 * R());
      const L = toothSize(x + (s > 0 ? 0 : .07), true) * (.8 + .2 * R()), r = .026 + L * .15;
      const base = [x, M + .035, z];
      const dir = norm([.09 + .12 * R(), -1, s * .09]);
      addCone(tb, base, dir, [1, 0, 0], r, L, .35, uWl, [.40, .32, .22], [.86, .8, .66]);
    }
    for (let x = 4.65; x < 6.36; x += .21 + .03 * R()) {
      const top = JF(x), W = JW(x); const z = s * (W - .075 - .02 * R());
      const L = toothSize(x, false) * (.8 + .2 * R()), r = .025 + L * .14;
      const p0 = openJaw([x, top + .04, z]);
      const a = jawAng(x); const dir0 = [0.12 * R() + .06, 1, -s * .14];
      const c = Math.cos(a), sn = Math.sin(a);
      const dir = norm([dir0[0] * c + dir0[1] * sn, -dir0[0] * sn + dir0[1] * c, dir0[2]]);
      addCone(tb, p0, dir, [1, 0, 0], r, L, .35, lWl, [.40, .32, .22], [.86, .8, .66]);
    }
  }
  // claws
  const cb = new MB();
  for (const l of limbs) {
    for (const t of l.toes) {
      const dir = norm([t.dir[0], -.45, t.dir[2]]); const base = add(t.end, [0, .02, 0]);
      addCone(cb, base, norm([dir[0], dir[1] + .1, dir[2]]), [0, -1, 0], .052, .21, .5, [[l.toeBone, 1]], [.12, .09, .07], [.62, .53, .4], 10);
    }
  }
  // dorsal back-side claw-ish: none

  // ================= EYES =================
  const eyes = [];
  for (const s of [-1, 1]) { const e = eyeC(s); eyes.push({ c: [e[0] + .02, e[1] + .015, e[2]], r: .105, s }); }

  function finalize(m, fa, fb) {
    const P = new Float32Array(m.P), I = new Uint32Array(m.I);
    return { P, I, N: smoothNormals(P, I, fa, fb), J: new Uint16Array(m.J), W: new Float32Array(m.W), A: new Float32Array(m.A), C: m.C.length ? new Float32Array(m.C) : null };
  }
  return { skin: skinGeo, teeth: finalize(tb), claws: finalize(cb), eyes, B, names, eyeC, J, jawPivot: PIV };
}

export { build };
