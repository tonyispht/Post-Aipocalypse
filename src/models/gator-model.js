// The alligator: a rigged, skinned model built entirely in code (gator-gen.js makes the body, teeth, claws and eyes; the skin's scales, belly plates and
// wrinkles are drawn by a shader; gator-data.js holds the skeleton and the idle / walk / attack / hit curves). One kit makes the geometry and materials once;
// every gator is a cheap instance with its own skeleton and animation mixer. Units: the instance is scaled so a full-grown one is about 3.5 m nose to tail.
import * as THREE from 'three';
import { build as buildGator } from './gator-gen.js';
import DATA from './gator-data.js';

const lin = 'vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }';
function makeSkinMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.38, side: THREE.FrontSide });
  m.userData.uBump = { value: 0.027 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBump = m.userData.uBump;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSkin; varying vec3 vBP; varying vec3 vBN; varying vec4 vSk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal; vSk = aSkin;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBP; varying vec3 vBN; varying vec4 vSk; uniform float uBump;
float gH = 0.5; float gR = 0.55;
${lin}
float h11(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 h33(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453123); }
vec4 voro(vec3 x){ vec3 p=floor(x), f=fract(x); float F1=8., F2=8., id=0.;
  for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g=vec3(float(i),float(j),float(k)); vec3 o=h33(p+g); vec3 r=g+o-f; float d=dot(r,r);
    if(d<F1){F2=F1;F1=d;id=h11(p+g+7.);} else if(d<F2){F2=d;} }
  return vec4(sqrt(F1),sqrt(F2),id,0.); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h11(i),h11(i+vec3(1,0,0)),f.x),mix(h11(i+vec3(0,1,0)),h11(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h11(i+vec3(0,0,1)),h11(i+vec3(1,0,1)),f.x),mix(h11(i+vec3(0,1,1)),h11(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.3); a*=.5;} return s; }
float plates(vec2 g, out float id){ vec2 c=floor(vec2(g.x,0.)); float row=floor(g.x); g.y+=row*.5; vec2 fr=fract(g); id=h11(vec3(row,floor(g.y),3.)); float d=min(min(fr.x,1.-fr.x),min(fr.y,1.-fr.y)); return d; }
void skinShade(inout vec4 dc){
  vec3 p=vBP; vec3 n=normalize(vBN); float fine=clamp(vSk.w,0.,1.); float mouth=vSk.x, dark=vSk.y, part=vSk.z;
  float scute=step(.9,part), jaw=step(.4,part)*(1.-scute);
  float fw=length(fwidth(p));
  float lowN=fbm(p*1.25), midN=fbm(p*4.3+3.);
  float bel=smoothstep(-.06,-.52,n.y+(lowN-.5)*.55);
  const float F0=6.8, F1=15.5;
  vec3 q0=p*F0; q0.x*=.82; vec4 v0=voro(q0); vec4 v1=voro(p*F1);
  float a0=1.-smoothstep(.28,.7,fw*F0), a1=1.-smoothstep(.28,.7,fw*F1);
  float e0=v0.y-v0.x, e1=v1.y-v1.x;
  float h0=smoothstep(0.,.2,e0)*(1.-.5*v0.x), h1=smoothstep(0.,.2,e1)*(1.-.5*v1.x);
  h0=mix(.5,h0,a0); h1=mix(.5,h1,a1);
  float h=mix(h0,h1,fine); float cid=mix(v0.z,v1.z,fine); float edge=mix(smoothstep(0.,.22,e0),smoothstep(0.,.22,e1),fine);
  edge=mix(.8,edge,mix(a0,a1,fine));
  // ventral plates (rows of rectangular scutes)
  float pid; vec2 gp=vec2(p.x/.30, p.z/.34);
  float pd=plates(gp,pid); float ph=smoothstep(0.,.13,pd)*(1.-.18*(1.-pd)); float pedge=smoothstep(0.,.1,pd);
  ph=mix(.5,ph,a0); float bw=bel*.92; h=mix(h,ph,bw); cid=mix(cid,pid,bw); edge=mix(edge,pedge,bw);
  // tail rings
  float tailM=smoothstep(-1.4,-3.0,p.x);
  float ring=abs(fract(p.x*3.7+lowN*.3)-.5)*2.; float groove=smoothstep(.8,1.,ring);
  h*=1.-.5*groove*tailM; edge*=1.-.35*groove*tailM;
  // skin folds / wrinkles
  h+=(midN-.5)*.28*(1.-scute);
  // ---- colour
  vec3 dA=lin(vec3(.19,.115,.07)), dB=lin(vec3(.43,.285,.17)), ol=lin(vec3(.26,.2,.1));
  vec3 dors=mix(dA,dB,smoothstep(.1,.95,cid*.7+midN*.55));
  dors=mix(dors,ol,smoothstep(.5,.78,lowN)*.3);
  dors*=.72+.55*smoothstep(.25,.75,fbm(p*2.3+9.));
  float band=smoothstep(.3,.62,sin(p.x*3.7+lowN*3.2));
  dors*=1.-.38*band*smoothstep(-.4,-2.4,p.x)*.8;
  vec3 bellyC=mix(lin(vec3(.70,.58,.45)),lin(vec3(.80,.70,.56)),smoothstep(2.3,4.2,p.x))*(.85+.22*cid);
  bellyC*=mix(.68,1.,pedge);
  vec3 col=mix(dors,bellyC,bel);
  // jaw sides lighter, mottled
  col=mix(col,lin(vec3(.62,.52,.37))*(.65+.5*midN),jaw*(1.-mouth)*.7*(1.-bel));
  col*=mix(.66,1.,edge);
  // scutes (horn)
  col=mix(col,lin(vec3(.23,.17,.11))*(.65+.7*cid)*mix(.7,1.,edge),scute*.9);
  gR=mix(.82,.5,edge); gR=mix(gR,.62,bel); gR=mix(gR,.74,scute);
  // eye ridge / orbit & snout darker
  // mouth tissue
  if(mouth>.001){
    vec3 pal=mix(lin(vec3(.80,.38,.12)),lin(vec3(.56,.17,.08)),midN);
    pal=mix(pal,lin(vec3(.30,.06,.04)),smoothstep(5.1,4.15,p.x));
    float rug=.5+.5*sin(p.x*64.+midN*4.);
    float gum=smoothstep(.0,.3,abs(p.z)/max(.001,.5));
    pal*=.78+.34*rug*step(4.3,p.x);
    float mm=smoothstep(.15,.7,mouth);
    col=mix(col,pal,mm); h=mix(h,.55+.3*rug+.2*midN,mm); gR=mix(gR,.26,mm);
  }
  col=mix(col,vec3(.004,.003,.003),dark); gR=mix(gR,.3,dark); h=mix(h,.1,dark);
  dc.rgb=col; gH=h;
}
`).replace('#include <color_fragment>', '#include <color_fragment>\nskinShade(diffuseColor);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float hh = gH*uBump; vec3 dpdx=dFdx(-vViewPosition), dpdy=dFdy(-vViewPosition); float dhdx=dFdx(hh), dhdy=dFdy(hh);
  vec3 R1=cross(dpdy,normal), R2=cross(normal,dpdx); float det=dot(dpdx,R1); vec3 grad=sign(det)*(dhdx*R1+dhdy*R2); normal=normalize(abs(det)*normal-grad); }`);
  };
  return m;
}
function eyeTexture() {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const img = x.createImageData(W, H); const d = img.data;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const lon = (i / W - .5) * Math.PI * 2, lat = (.5 - j / H) * Math.PI; const vx = Math.cos(lat) * Math.cos(lon), vy = Math.sin(lat), vz = Math.cos(lat) * Math.sin(lon);
    const ang = Math.acos(Math.max(-1, Math.min(1, vx))); const az = Math.atan2(vy, vz); // angle around the view axis
    let r = 20, g = 16, b = 10;
    if (ang < 1.05) {
      const t = ang / 1.05; const fib = .5 + .5 * Math.sin(az * 46 + Math.sin(az * 9) * 2) * (.5 + .5 * Math.sin(az * 17 + 2));
      r = 220 - 120 * t - 28 * fib; g = 178 - 98 * t - 30 * fib; b = 36 - 18 * t; // gold -> olive amber
      const ring = Math.max(0, 1 - Math.abs(ang - .42) / .12); r += 20 * ring; g += 18 * ring;
      if (ang > .86) { const k = (ang - .86) / .19; r *= 1 - .85 * k; g *= 1 - .85 * k; b *= 1 - .8 * k; }
      // vertical slit pupil
      const yy = vy / .30, zz = vz / (.045 + .05 * (1 - Math.abs(vy) / .4) * .0); const pu = zz * zz * 22 + yy * yy; if (pu < 1) { const k = Math.min(1, (1 - pu) * 8); r = r * (1 - k) + 3 * k; g = g * (1 - k) + 3 * k; b = b * (1 - k) + 3 * k; }
    }
    const k = (j * W + i) * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const BASE = new THREE.Matrix4().fromArray(DATA.skel.topMatrix);
/** world metres per model unit at scale 1 (the raw model is about 13.6 units long) */
export const UNIT = 0.26;
/** how far the nose reaches in front of the middle of the body, in model units, and the lunge the attack clip adds */
export const HEAD_REACH = 6.6, LUNGE = 1.9;

function buildRig() {
  const S = DATA.skel, rig = new THREE.Object3D();
  rig.matrixAutoUpdate = false; rig.matrix.copy(BASE); rig.name = 'rig';
  const ali = new THREE.Object3D(); ali.name = 'Aligatormon_B'; ali.quaternion.fromArray(S.ali.q); ali.scale.fromArray(S.ali.s); rig.add(ali);
  const bip = new THREE.Object3D(); bip.name = 'Bip01'; bip.quaternion.fromArray(S.bip.q); bip.position.fromArray(S.bip.t); ali.add(bip);
  const bones = S.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.r); o.scale.fromArray(b.s); return o; });
  S.bones.forEach((b, i) => (b.p < 0 ? bip : bones[b.p]).add(bones[i]));
  rig.updateMatrixWorld(true);
  return { rig, bones };
}

function geoFrom(g) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(g.P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(g.N, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(g.J, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(g.W, 4));
  if (g.A) geo.setAttribute('aSkin', new THREE.BufferAttribute(g.A, 4));
  if (g.C) geo.setAttribute('color', new THREE.BufferAttribute(g.C, 3));
  geo.setIndex(new THREE.BufferAttribute(g.I, 1));
  return geo;
}

/** The animation clips (shared by every gator). The root-position track is made relative to its first key, as the original viewer does. */
function makeClips() {
  const clips = {};
  for (const [name, c] of Object.entries(DATA.clips)) {
    const tracks = c.tracks.map(([n, times, vals]) => {
      vals = vals.slice();
      if (n === 'Aligatormon_B.position') { const x0 = vals[0], y0 = vals[1], z0 = vals[2]; for (let i = 0; i < vals.length; i += 3) { vals[i] -= x0; vals[i + 1] -= y0; vals[i + 2] -= z0; } }
      return n.endsWith('.quaternion') ? new THREE.QuaternionKeyframeTrack(n, times, vals) : new THREE.VectorKeyframeTrack(n, times, vals);
    });
    clips[name] = new THREE.AnimationClip(name, c.d, tracks);
  }
  return clips;
}

/**
 * makeGatorKit(env): the shared part. `ensure(density)` builds the geometry the first time it is asked for (about a third of a second at the lower
 * densities, so it is done as the player nears the swamps, not at start-up); `spawn(parent)` then makes one gator.
 */
export function makeGatorKit(env = null) {
  let parts = null;
  const clips = makeClips();
  function ensure(density = 0.4) {
    if (parts) return parts;
    const g = buildGator(DATA.skel, { density });
    const skin = makeSkinMaterial();
    if (env) { skin.envMap = env; skin.envMapIntensity = 0.3; }
    const tooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0 });
    const claw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
    const eyeTex = typeof document !== 'undefined' ? eyeTexture() : null;
    const eye = new THREE.MeshPhysicalMaterial({ map: eyeTex, color: eyeTex ? 0xffffff : 0xb08a20, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 });
    if (env) eye.envMap = env, eye.envMapIntensity = 0.5;
    const headB = g.B.Bip01_Head_020, q = new THREE.Quaternion(), eyes = [];
    for (const e of g.eyes) {
      const geo = new THREE.SphereGeometry(e.r, 20, 14), dir = new THREE.Vector3(0.62, 0.3, e.s * 0.72).normalize();
      q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      geo.applyQuaternion(q); geo.translate(e.c[0], e.c[1], e.c[2]);
      const n = geo.attributes.position.count, J = new Uint16Array(n * 4), W = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { J[i * 4] = headB; W[i * 4] = 1; }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(J, 4));
      geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
      eyes.push(geo);
    }
    parts = { skin: geoFrom(g.skin), teeth: geoFrom(g.teeth), claws: geoFrom(g.claws), eyes, mats: { skin, tooth, claw, eye }, tris: g.skin.I.length / 3 };
    return parts;
  }

  /** one gator: an Object3D (put it in the scene; it stays at the origin, the animated rig inside it is what moves) and the controls */
  function spawn(parent) {
    const P = ensure(), { rig, bones } = buildRig();
    const skeleton = new THREE.Skeleton(bones), holder = new THREE.Group(), meshes = [];
    holder.add(rig);
    const add = (geo, mat) => { const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.bind(skeleton, new THREE.Matrix4()); holder.add(m); meshes.push(m); return m; };
    add(P.skin, P.mats.skin); add(P.teeth, P.mats.tooth); add(P.claws, P.mats.claw);
    for (const e of P.eyes) add(e, P.mats.eye);
    parent.add(holder);

    const mixer = new THREE.AnimationMixer(rig), actions = {};
    for (const [name, clip] of Object.entries(clips)) {
      const a = mixer.clipAction(clip);
      if (name === 'attack' || name === 'hit') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
      actions[name] = a;
    }
    let current = null;
    const m = new THREE.Matrix4(), s = new THREE.Matrix4(), r = new THREE.Matrix4();
    const api = {
      holder, rig, bones, skeleton, mixer, actions,
      get anim() { return current; },
      play(name, fade = 0.3, rate = 1, restart = false) {
        const next = actions[name];
        if (!next) return;
        if (current === name && !restart) { next.setEffectiveTimeScale(rate); return; }
        const prev = actions[current];
        next.reset(); next.enabled = true; next.setEffectiveTimeScale(rate); next.setEffectiveWeight(1);
        if (prev && prev !== next) next.crossFadeFrom(prev, fade, false);
        next.play(); current = name;
      },
      /** put it in the world: position, heading (the same convention as the player: it faces (cos h, -sin h)), size, and how far down it is sunk */
      place(x, y, z, h, size = 1) {
        const k = UNIT * size;
        m.makeTranslation(x, y, z); r.makeRotationY(h); s.makeScale(k, k, k);
        rig.matrix.copy(m).multiply(r).multiply(s).multiply(BASE);
        rig.matrixWorldNeedsUpdate = true;
      },
      update(dt) { mixer.update(dt); },
      set visible(v) { holder.visible = v; },
      get visible() { return holder.visible; },
      dispose() { parent.remove(holder); mixer.stopAllAction(); mixer.uncacheRoot(rig); },
    };
    return api;
  }
  return { ensure, spawn, clips, get ready() { return Boolean(parts); }, get tris() { return parts ? parts.tris : 0; } };
}
