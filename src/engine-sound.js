// Engine sounds built from how engines work: one exhaust pulse each time a cylinder fires, ringing in the pipe.
// Each engine is made into short loops at three engine speeds, coasting and pulling, which the player then blends and speeds up.
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** fire: how strong each cylinder sounds, in firing order; late: how late it arrives, in parts of the gap between two firings;
 *  pipe: the note the exhaust rings at, in Hz; rasp: how much hiss and edge at full throttle; vol: loudness; pops: crackles when you lift off. */
export const ENGINES = {
  four: { fire: [1, 0.9, 0.96, 0.88], pipe: 165, rasp: 0.5, vol: 0.85 },
  flat4: { fire: [1, 0.55, 0.95, 0.5], late: [0, 0.16, 0, 0.13], pipe: 130, rasp: 0.55, vol: 0.95 },
  v6: { fire: [1, 0.86, 0.95, 0.84, 0.98, 0.88], pipe: 140, rasp: 0.42, vol: 0.85 },
  six: { fire: [1, 0.96, 0.98, 0.95, 0.99, 0.97], pipe: 190, rasp: 0.8, vol: 1, pops: 0.7 },
  flat6: { fire: [1, 0.94, 0.97, 0.92, 0.99, 0.95], pipe: 235, rasp: 1, vol: 1.05, pops: 1 },
  v8: { fire: [1, 0.46, 0.55, 0.97, 0.5, 1, 0.58, 0.44], late: [0, 0.07, 0.05, 0, 0.07, 0, 0.05, 0.07], pipe: 98, rasp: 0.7, vol: 1.1, pops: 0.8 }, // the two banks fire unevenly: that is the burble
  bigv8: { fire: [1, 0.38, 0.48, 0.96, 0.42, 1, 0.5, 0.36], late: [0, 0.1, 0.07, 0, 0.1, 0, 0.07, 0.1], pipe: 82, rasp: 0.85, vol: 1.2, pops: 0.6 },
  truck8: { fire: [1, 0.6, 0.66, 0.97, 0.62, 1, 0.68, 0.58], pipe: 92, rasp: 0.4, vol: 0.95 },
  diesel4: { fire: [1, 0.93, 0.98, 0.92], pipe: 88, rasp: 0.6, clatter: 0.8, vol: 0.95 },
  diesel6: { fire: [1, 0.95, 0.98, 0.94, 0.99, 0.96], pipe: 74, rasp: 0.5, clatter: 0.65, vol: 1 },
  twin: { fire: [1, 0.86], late: [0, 0.24], pipe: 78, rasp: 0.85, vol: 1.05, pops: 0.7 }, // a big V-twin: two beats close together, then a gap
  screamer: { fire: [1, 0.95, 0.98, 0.93], pipe: 270, rasp: 0.95, vol: 0.95, pops: 0.4 }, twin2: { fire: [1, 0.92], pipe: 150, rasp: 0.6, vol: 0.85 }, single: { fire: [1], pipe: 125, rasp: 0.7, vol: 0.75 },
  electric: { fire: [], pipe: 0, rasp: 0, vol: 0.35 },
};
const LAYOUT = { impreza12: 'flat4', outback18: 'flat4', wrx18: 'flat4', heron: 'v8', camaro16: 'v8', corvette20: 'v8', marlow: 'bigv8', charger69: 'bigv8', hauler: 'truck8', crestline: 'truck8', cascade: 'v6', ranger10: 'v6', rx350: 'v6', transit15: 'v6', m3: 'six', osprey: 'flat6', npr: 'diesel4', shuttle: 'diesel6', schoolbus: 'diesel6', model3: 'electric', modely: 'electric', models: 'electric', modelx: 'electric', cybertruck: 'electric' };
const TWO = { mcruiser: 'twin', mmuscle: 'twin', mtouring: 'twin', msport: 'screamer', msuper: 'screamer', mhyper: 'screamer', mnaked: 'screamer', madventure: 'twin2', mretro: 'twin2', mscrambler: 'twin2', mstreet: 'twin2', mpolice: 'twin2', mdual: 'single', mdirt: 'single', mvespa: 'single', mscooter: 'single', mmini: 'single', quad: 'single', utv: 'twin2' };
/** The kind of engine in a vehicle; most ordinary cars have four cylinders in a row. */
export const engineOf = (c) => (c.only && !c.electric && TWO[c.type]) || LAYOUT[c.lent || c.id] || (c.electric ? 'electric' : 'four');
/** The three engine speeds the loops are made at. */
export const speedsOf = (c) => { const lo = Math.max(500, c.idling || 700), hi = c.redline * 0.8; return [lo, Math.sqrt(lo * hi), hi]; };
/** Firings per second at an engine speed: each cylinder fires every second turn. */
export const firing = (kind, rpm) => (ENGINES[kind].fire.length * rpm) / 120;

/** One loop: a whole number of engine cycles, so it repeats without a click. pull is 0 coasting, 1 full throttle. */
export function loop(kind, rpm, pull, rate) {
  const E = ENGINES[kind], r = dice(17 + Math.round(rpm) + pull * 7);
  if (kind === 'electric') { const n = Math.round(rate / (rpm / 60 / 4)), out = new Float32Array(n); for (const [m, v] of [[12, 1], [24, 0.35], [36, 0.3], [32, 0.12 + 0.2 * pull]]) for (let i = 0; i < n; i++) out[i] += v * Math.sin((i / n) * 6.2832 * m); return level(out, 0.16); }
  const cycle = 120 / rpm, turns = Math.max(3, Math.ceil(0.32 / cycle), Math.ceil(12 / E.fire.length)), n = Math.round(cycle * turns * rate), out = new Float32Array(n), N = E.fire.length, gap = n / (turns * N), w = (6.2832 * E.pipe) / rate, bright = 0.25 + 0.75 * pull;
  const ring = rate * (0.011 + 0.006 * (1 - pull)), last = Math.min(n - 1, Math.ceil(ring * 5)), hiss = rate * 0.0035 * (1 + pull), short = Math.min(last, Math.ceil(hiss * 5)), note = new Float32Array(last); // the ringing pipe is the same for every firing; only the hiss differs
  for (let i = 0; i < last; i++) note[i] = Math.min(1, i / (rate * 0.0009)) * Math.exp(-i / ring) * (Math.sin(w * i) + 0.5 * bright * Math.sin(w * 2.03 * i + 0.4) + 0.42 * bright * Math.sin(w * 3.1 * i + 1.1) + 0.26 * pull * Math.sin(w * 5.2 * i)) + (E.clatter ? E.clatter * (0.55 + 0.25 * pull) * Math.exp(-i / (rate * 0.0011)) * Math.sin((6.2832 * 1900 * i) / rate + r() * 0.7) : 0);
  const fade = new Float32Array(short).map((_, i) => E.rasp * (0.12 + 0.75 * pull) * Math.exp(-i / hiss));
  for (let k = 0; k < turns * N; k++) {
    const c = k % N, a = E.fire[c] * (0.94 + 0.12 * r()), start = Math.round((k + (E.late ? E.late[c] : 0)) * gap + (r() - 0.5) * gap * 0.035) + n; let low = 0;
    for (let i = 0, q = start % n; i < last; i++) { let v = note[i]; if (i < short) { low += (r() * 2 - 1 - low) * (0.25 + 0.4 * pull); v += low * fade[i]; } out[q] += a * v; if (++q === n) q = 0; }
  }
  let m = 0; for (const v of out) m += v / n; const drive = 0.7 + 1.5 * pull * E.rasp; for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] - m) * drive); m = 0; for (const v of out) m += v / n; for (let i = 0; i < n; i++) out[i] -= m; return level(out, 0.2);
}
/** Same average loudness for every loop. */
function level(a, want) { let s = 0; for (const v of a) s += v * v; const k = want / (Math.sqrt(s / a.length) || 1); for (let i = 0; i < a.length; i++) a[i] *= k; return a; }

/** How much of each of the three loops to play at this engine speed. */
export function blend(speeds, rpm) { const x = Math.log(Math.max(1, rpm)), s = speeds.map(Math.log); if (x <= s[0]) return [1, 0, 0]; if (x >= s[2]) return [0, 0, 1]; const i = x < s[1] ? 0 : 1, t = (x - s[i]) / (s[i + 1] - s[i]), out = [0, 0, 0]; out[i] = Math.cos(t * Math.PI / 2); out[i + 1] = Math.sin(t * Math.PI / 2); return out; }

const kept = new Map();
/** A running engine: six loops playing together, mixed to match engine speed and throttle. */
export class Engine {
  constructor(ctx, out) { this.ctx = ctx; this.out = out; this.car = null; this.parts = []; this.todo = []; }
  /** Swap to another vehicle's engine. */
  fit(c) {
    if (this.car === c.id) return; this.car = c.id; this.stop(); this.kind = engineOf(c); this.speeds = speedsOf(c); this.red = c.redline;
    this.todo = this.speeds.flatMap((rpm, i) => [0, 1].map((pull) => ({ rpm, i, pull })));
  }
  /** Make and start one loop. Called once a frame, so getting into a car never stutters. */
  build({ rpm, i, pull }) {
    const { ctx, kind } = this, key = `${kind},${Math.round(rpm)},${pull}`; let b = kept.get(key); if (!b) { const d = loop(kind, rpm, pull, ctx.sampleRate); b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); kept.set(key, b); }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.out); s.start(); this.parts.push({ s, g, i, pull, rpm });
  }
  stop() { const t = this.ctx.currentTime; for (const { s, g } of this.parts) { g.gain.setTargetAtTime(0, t, 0.03); s.stop(t + 0.2); } this.parts = []; this.todo = []; }
  /** share is engine speed as a part of the red line, load is the throttle 0 to 1, vol the loudness; bend shifts the pitch. */
  run(share, load, vol, bend = 1) {
    if (this.todo.length) this.build(this.todo.shift());
    const t = this.ctx.currentTime, rpm = Math.max(this.speeds[0] * 0.9, share * this.red), mix = blend(this.speeds, rpm), pull = Math.min(1, Math.max(0, load)), E = ENGINES[this.kind], shake = 1 + (Math.random() - 0.5) * 0.012 * Math.max(0, 1 - (rpm - this.speeds[0]) / 900);
    for (const p of this.parts) { p.s.playbackRate.setTargetAtTime((rpm / p.rpm) * shake * bend, t, 0.025); p.g.gain.setTargetAtTime(vol * E.vol * mix[p.i] * (p.pull ? Math.sin(pull * Math.PI / 2) : Math.cos(pull * Math.PI / 2) * 0.8), t, 0.04); }
  }
}
