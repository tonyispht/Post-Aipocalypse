// What the alligators do, as plain numbers (no three.js, so it runs in the tests too).
//
// A gator lies in the swamp shallows. When the player comes near, or makes noise by running or wading, it notices:
//   timid (most of them): flinches, then bolts for deep water and sinks out of sight.
//   bold  (about three in ten): raises its head and hisses, then charges. A hit is a bite (see main.js: maul()).
// The player can outrun one on dry land (run 6.5 m/s against 4.8) but not in the water, where it is faster and he is slowed.
import { depth, swampAt, beyond } from './forestmap.js';
import { HEAD_REACH, LUNGE, UNIT } from './models/gator-model.js';

export const CELL = 72;          // one possible gator per cell of this size
export const BOLD = 0.3;         // share that charge instead of fleeing
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (a, b, c, d = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519) ^ Math.imul(d | 0, 3266489917); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

/** The gator (if any) that lives in cell (i, j) of this city: a pure function of the seed, so it is the same every visit. */
export function cellGator(seed, i, j) {
  if (hash(seed, i, j, 1) > 0.1 + 0.15 * depth(i * CELL, j * CELL)) return null;
  for (let k = 0; k < 6; k++) {
    const x = i * CELL + hash(seed, i, j, 10 + k) * CELL, z = j * CELL + hash(seed, i, j, 30 + k) * CELL;
    if (beyond(x, z) < 70) continue;
    const s = swampAt(x, z);
    if (s < 0.35 || s > 0.97) continue; // in the water, but where it is not too deep to lie
    return { key: `${i}:${j}`, x, z, h: hash(seed, i, j, 50) * 6.283, kind: hash(seed, i, j, 51) < BOLD ? 'bold' : 'timid', size: gatorSize(hash(seed, i, j, 52), hash(seed, i, j, 53)) };
  }
  return null;
}

/** a few babies, mostly grown ones, some big, and a rare giant (about 3 to 4 times the length of the smallest) */
export function gatorSize(r, u) {
  if (r < 0.14) return 0.45 + u * 0.25;   // young
  if (r < 0.62) return 0.85 + u * 0.4;    // grown
  if (r < 0.88) return 1.4 + u * 0.7;     // big
  return 2.3 + u * 1.2;                   // giant
}

export class Gator {
  constructor(spec) {
    Object.assign(this, spec);
    this.y = 0; this.state = 'rest'; this.t = 0; this.calm = 1.2; this.strikes = 0;
    this.anim = 'idle'; this.rate = 1; this.kick = 0; // kick goes up whenever a one-shot clip should restart
    this.speed = 0; this.ripple = 0; this.pick = 0; this.want = this.h;
    this.reach = HEAD_REACH * UNIT * this.size;  // nose, ahead of the middle of the body
    this.lunge = LUNGE * UNIT * this.size;       // what the attack clip adds
  }
  go(state) { this.state = state; this.t = 0; this.pick = -1; this.struck = false; this.said = false; }
  play(anim, rate = 1) { if (anim !== this.anim) { this.anim = anim; this.kick++; } this.rate = rate; }
  turn(to, rate, dt) { const d = wrap(to - this.h); this.h += clamp(d, -rate * dt, rate * dt); }

  /** world: { px, pz, py, pspeed, pok, swamp(x,z), beyond(x,z), push(x,z) -> [x,z] }; returns the events of this step */
  step(dt, w, out) {
    this.t += dt; this.calm -= dt;
    const dx = w.px - this.x, dz = w.pz - this.z, d = Math.hypot(dx, dz), toP = Math.atan2(-dz, dx);
    const sw = w.swamp(this.x, this.z);
    let speed = 0, sink = -0.3 * smooth(0.1, 0.6, sw);

    switch (this.state) {
      case 'rest': {
        this.play('idle');
        const wet = w.swamp(w.px, w.pz) > 0.2 ? 1.25 : 1;
        const R = (w.pspeed < 0.6 ? 8 : w.pspeed < 3.6 ? 15 : 24) * wet;
        if (this.calm <= 0 && w.pok && w.py < 1.8 && d < R) { this.go(this.kind === 'bold' ? 'warn' : 'startle'); }
        break;
      }
      case 'warn': { // head up, mouth working, a hiss: the one fair warning
        this.play('idle', 1.5);
        if (!this.said) { this.said = true; out.push('hiss'); }
        this.turn(toP, 5, dt);
        if (!w.pok) this.go('rest');
        else if (this.t > 0.8) this.go('rush');
        break;
      }
      case 'startle': { // a flinch, then away
        this.play('hit', 1.4);
        if (!this.said) { this.said = true; out.push('splash'); }
        this.turn(toP + Math.PI, 6, dt);
        if (this.t > 0.45) { this.fleeFrom = toP; this.go('flee'); }
        break;
      }
      case 'flee': {
        const away = toP + Math.PI;
        if (this.t - this.pick > 0.6) { // look for the deepest water roughly away from the player
          this.pick = this.t; let best = -1e9;
          for (let k = -3; k <= 3; k++) {
            const a = away + k * 0.35, px = this.x + Math.cos(a) * 14, pz = this.z - Math.sin(a) * 14;
            if (w.beyond(px, pz) < 25) continue;
            const sc = w.swamp(px, pz) * 2 - Math.abs(k) * 0.12;
            if (sc > best) { best = sc; this.want = a; }
          }
        }
        this.turn(this.want, 4.5, dt);
        speed = sw > 0.15 ? 5.6 : 4.4;
        this.play('walk', clamp(speed / (3.4 * this.size), 0.3, 2.6));
        if (sw > 0.6 && this.t > 1) { out.push('splash'); this.go('dive'); }
        else if (this.t > 9 || d > 50) { this.calm = 6; this.go('rest'); }
        break;
      }
      case 'dive': { // slips under: the ground plane hides it, then it is gone
        speed = 1.6;
        this.play('walk', 0.6);
        sink = -1.7;
        this.y -= 1.1 * dt; // on top of the smoothing below, so it never stalls
        if (this.y < -1.3) { out.push('gone'); this.go('gone'); }
        break;
      }
      case 'rush': {
        this.turn(toP, 4.5, dt);
        speed = sw > 0.1 ? 6.0 : 4.8;
        this.play('walk', clamp(speed / (3.4 * this.size), 0.3, 2.6));
        const lined = Math.abs(wrap(toP - this.h)) < 0.45;
        if (!w.pok || this.t > 11 || d > 40) this.go('flee'), this.fleeFrom = toP;
        else if (lined && d < this.reach + this.lunge * 0.9 + 0.9) this.go('strike');
        break;
      }
      case 'strike': { // the attack clip: it lunges and the jaws shut about 0.42 s in
        this.play('attack', 1);
        if (this.t < 0.3) this.turn(toP, 6, dt);
        if (!this.struck && this.t >= 0.42) {
          this.struck = true;
          const hit = w.pok && w.py < 1.5 && d < this.reach + this.lunge + 0.7 && Math.abs(wrap(toP - this.h)) < 0.9;
          this.landed = hit;
          out.push(hit ? 'bite' : 'snap');
        }
        if (this.t >= 1.15) {
          if (this.landed) { this.calm = 99; this.go('flee'); this.fleeFrom = toP; }
          else if (++this.strikes < 3 && w.pok && d < 22) this.go('rush');
          else { this.calm = 8; this.fleeFrom = toP; this.go('flee'); }
        }
        break;
      }
      default: break; // 'gone'
    }

    if (speed > 0) {
      let nx = this.x + Math.cos(this.h) * speed * dt, nz = this.z - Math.sin(this.h) * speed * dt;
      if (w.beyond(nx, nz) < 14) { nx = this.x; nz = this.z; } // never into the city
      [nx, nz] = w.push(nx, nz);
      this.x = nx; this.z = nz;
      this.ripple -= dt;
      if (sw > 0.2 && this.ripple <= 0) { this.ripple = 0.14; out.push('ripple'); }
    }
    this.speed = speed;
    if (this.state !== 'dive') this.y += (sink - this.y) * (1 - Math.exp(-dt * 4));
    else this.y += (sink - this.y) * (1 - Math.exp(-dt * 2));
    return out;
  }
}
