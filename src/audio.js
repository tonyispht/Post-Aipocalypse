// All sound is synthesised: wind, a low grid hum, drips, birds and wet footsteps.
export function makeAudio() {
  let ctx, master, noise, hum, wind, on = true;

  const burst = (freq, q, gain, length, type = 'bandpass', delay = 0) => {
    if (!ctx || !on) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 1.5, length + 0.05);
  };
  const tone = (from, to, gain, length, delay = 0, type = 'sine') => {
    if (!ctx || !on) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + length + 0.05);
  };

  let chirpAt = 3;
  return {
    /** must be called from a tap or a key press */
    start() {
      if (ctx) { ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = on ? 0.8 : 0;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = noise; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 340;
      wind = ctx.createGain(); wind.gain.value = 0.09;
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 0.07; depth.gain.value = 190;
      lfo.connect(depth).connect(f.frequency);
      src.connect(f).connect(wind).connect(master);
      src.start(); lfo.start();
      hum = ctx.createGain(); hum.gain.value = 0;
      for (const [freq, level] of [[50, 0.6], [100, 0.3], [150.6, 0.12]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = freq; g.gain.value = level;
        o.connect(g).connect(hum);
        o.start();
      }
      hum.connect(master);
    },
    toggle() { on = !on; if (master) master.gain.value = on ? 0.8 : 0; return on; },
    surge() {
      tone(38, 30, 0.5, 2.2);
      tone(60, 420, 0.07, 3.5, 0.2, 'sawtooth');
      for (let i = 0; i < 14; i++) burst(1800 + Math.random() * 3000, 8, 0.09, 0.05, 'bandpass', 0.2 + Math.random() * 5);
    },
    step(surface) {
      if (surface === 'water') { burst(900 + Math.random() * 500, 0.8, 0.16, 0.22); burst(2600, 2, 0.05, 0.12, 'bandpass', 0.04); }
      else if (surface === 'grass') burst(3200 + Math.random() * 1500, 0.6, 0.07, 0.24);
      else burst(420 + Math.random() * 200, 1.2, 0.13, 0.09);
    },
    /** the sphere bot's noises, fading out with distance */
    robot(kind, distance) {
      const alarm = kind === 'alarm', range = alarm ? 90 : 34;
      if (distance > range) return;
      const k = alarm ? 0.4 + 0.6 * (1 - distance / range) : (1 - distance / range) / (1 + distance * 0.18);
      if (kind === 'tick') { burst(2400 + Math.random() * 900, 6, 0.13 * k, 0.05); burst(300, 2, 0.1 * k, 0.06); }
      else if (kind === 'rumble') burst(130 + Math.random() * 60, 1.5, 0.4 * k, 0.3, 'lowpass');
      else if (kind === 'servo') { tone(180, 520, 0.05 * k, 0.7, 0, 'sawtooth'); tone(420, 260, 0.03 * k, 0.5, 0.65, 'square'); }
      else if (kind === 'beep') { const f = 1100 + Math.random() * 900; tone(f, f, 0.05 * k, 0.09); tone(f * 1.5, f * 1.5, 0.04 * k, 0.12, 0.13); }
      else if (kind === 'thud') { tone(95, 38, 0.5 * k, 0.4); burst(600, 0.8, 0.25 * k, 0.25); }
      else if (alarm) {
        // a rising two-note siren and a heavy pulse: long enough to turn and run
        for (let i = 0; i < 4; i++) { tone(520, 900, 0.07 * k, 0.34, i * 0.66, 'square'); tone(900, 520, 0.07 * k, 0.3, i * 0.66 + 0.34, 'square'); }
        tone(70, 44, 0.45 * k, 2.6, 0, 'sine');
        for (let i = 0; i < 5; i++) burst(1800, 4, 0.1 * k, 0.05, 'bandpass', i * 0.5);
      } else if (kind === 'wake') { tone(90, 720, 0.1 * k, 1.1, 0, 'triangle'); tone(1440, 1440, 0.05 * k, 0.2, 1.1); }
    },
    /** an alligator: a hiss (the warning before a charge), a splash (startled, or sliding under), the jaws snapping shut; distance in metres */
    gator(kind, distance) {
      const range = 60;
      if (distance > range) return;
      const k = (1 - distance / range) / (1 + distance * 0.1);
      if (kind === 'hiss') { burst(3200, 0.7, 0.3 * k, 0.9, 'highpass'); burst(1400, 1.2, 0.2 * k, 0.8); tone(95, 60, 0.18 * k, 1, 0, 'sawtooth'); }
      else if (kind === 'splash') { burst(900, 0.6, 0.35 * k, 0.5, 'lowpass'); burst(2200, 0.8, 0.2 * k, 0.3, 'bandpass', 0.05); burst(500, 1, 0.2 * k, 0.4, 'lowpass', 0.2); }
      else if (kind === 'chirp') { if (distance > 40) return; tone(820, 1350, 0.16 * k, 0.09, 0, 'triangle'); tone(1020, 1650, 0.12 * k, 0.08, 0.13, 'triangle'); } // a baby's peep
      else if (kind === 'snap') { burst(2600, 2, 0.45 * k, 0.07); burst(420, 1, 0.4 * k, 0.16, 'lowpass', 0.02); tone(120, 50, 0.3 * k, 0.25); }
    },
    /** the bite itself, heard from inside: crunch, a heavy thump, a ringing in the ears */
    bite() { burst(2200, 1.5, 0.5, 0.09); burst(300, 1, 0.55, 0.4, 'lowpass', 0.03); tone(90, 34, 0.6, 0.8, 0.03); tone(2300, 2100, 0.04, 2.4, 0.4, 'sine'); },
    /** the cell door slamming and locking */
    jail() { tone(150, 55, 0.5, 0.7); burst(800, 2, 0.35, 0.35); burst(2400, 6, 0.25, 0.12, 'bandpass', 0.4); tone(300, 200, 0.12, 0.2, 0.55, 'square'); },
    /** the radio: a wash of static, and sometimes a broken voice. Returns what can be made out. */
    radio(voice) {
      for (let i = 0; i < 46; i++) burst(900 + Math.random() * 2600, 0.5 + Math.random(), 0.05 + Math.random() * 0.09, 0.08 + Math.random() * 0.14, 'bandpass', i * 0.095);
      tone(1900, 500, 0.025, 1.2, 0.1, 'sine'); tone(640, 2300, 0.018, 0.9, 2.6, 'sine');
      if (!voice || !ctx || !on) return;
      // a throat (a buzzing tone) through two moving mouth resonances: "h-el-p ... me"
      const say = (at, len, f0, a, b) => {
        const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.78, t + len);
        const wob = ctx.createOscillator(), wg = ctx.createGain();
        wob.frequency.value = 23; wg.gain.value = 9; wob.connect(wg).connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        for (const k of [0, 1]) {
          const f = ctx.createBiquadFilter();
          f.type = 'bandpass'; f.Q.value = 9;
          f.frequency.setValueAtTime(a[k], t); f.frequency.linearRampToValueAtTime(b[k], t + len);
          o.connect(f).connect(g);
        }
        g.connect(master);
        o.start(t); wob.start(t); o.stop(t + len + 0.05); wob.stop(t + len + 0.05);
      };
      burst(2500, 1, 0.12, 0.09, 'highpass', 1.45);
      say(1.52, 0.55, 165, [650, 1800], [420, 950]); burst(3000, 2, 0.14, 0.04, 'bandpass', 2.12);
      say(2.45, 0.6, 140, [320, 1100], [300, 2250]);
    },
    /** the mains dying */
    powerDown() { tone(520, 28, 0.3, 2.4, 0, 'sawtooth'); tone(120, 30, 0.45, 2.2); burst(400, 1, 0.3, 0.5, 'lowpass'); },
    /** an arc cracking nearby */
    zap(loud = 1) { burst(2500 + Math.random() * 4000, 2, 0.28 * loud, 0.05 + Math.random() * 0.12, 'highpass'); tone(100 + Math.random() * 90, 60, 0.12 * loud, 0.14, 0, 'square'); },
    pickup() { tone(520, 780, 0.09, 0.14, 0, 'triangle'); tone(780, 1170, 0.08, 0.2, 0.13, 'triangle'); },
    /** drifting off */
    sleep() { tone(330, 110, 0.07, 3.2, 0, 'triangle'); tone(220, 82, 0.05, 3.6, 0.4, 'sine'); },
    /** a fire crackling; level 0 to 1 (nearer and brighter is louder). Called every frame while one burns. */
    fire(dt, level) {
      if (!ctx || level < 0.02) return;
      if (Math.random() < dt * (7 + level * 14)) burst(1200 + Math.random() * 2800, 3 + Math.random() * 4, 0.05 * level + 0.01, 0.02 + Math.random() * 0.05);
      if (Math.random() < dt * 2.2) burst(220 + Math.random() * 160, 0.8, 0.035 * level, 0.28);
    },
    /** a water drop: a tiny wet splash with a very quick upward 'plip' (a real drop's bubble), not a held tone */
    drip(distance) {
      const k = 1 / (1 + distance * 0.35), f = 380 + Math.random() * 320;
      burst(1400 + Math.random() * 1200, 1.1, 0.03 * k, 0.045, 'bandpass');
      tone(f, f * (2.2 + Math.random() * 0.8), 0.022 * k, 0.03, 0.006);
    },
    flush() { for (let i = 0; i < 14; i++) burst(500 + Math.random() * 600, 1, 0.12, 0.07, 'bandpass', i * 0.065 + Math.random() * 0.03); },
    update(dt, lampDistance, power, indoors) {
      if (!ctx) return;
      hum.gain.value = power * 0.05 / (1 + lampDistance * lampDistance * 0.08);
      wind.gain.value = indoors ? 0.03 : 0.09;
      chirpAt -= dt;
      if (chirpAt < 0 && !indoors) {
        chirpAt = 2 + Math.random() * 8;
        const base = 1800 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4), quiet = 0.012 + Math.random() * 0.025;
        // quick falling twitters with a little variation, so they read as birds rather than electronic beeps
        for (let i = 0; i < n; i++) { const f = base * (1 + Math.random() * 0.2); tone(f * 1.25, f * 0.7, quiet, 0.05 + Math.random() * 0.03, i * (0.09 + Math.random() * 0.08)); }
      }
    },
  };
}
