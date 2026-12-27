/**
 * The rules every job shares. A station knows what stands on the bench and what happens when a thing is pressed; bench.js draws it.
 * things(): { id, kind, x, y, z, use, tag, ... } in metres, with the bench top at y 0 and the worker on the +z side.
 * act(id, phase, at): 'down' and 'up' on a thing, or 'rub' while dragging over it. Runs in Node.
 */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export class Station {
  /** rank 0 to 3: how experienced the worker is, and so how busy it gets. strict: 1 at work, smaller in interviews. n: how many things to do. */
  constructor(cfg, { rnd = Math.random, rank = 0, strict = 1, n } = {}) { Object.assign(this, { cfg, rnd, rank, strict, goal: n || cfg.n || 5, marks: [], t: 0, over: false, note: null, sounds: [], end: 0 }); this.limit = (cfg.limit || 120) * (n ? Math.min(1, n / (cfg.n || 5) + 0.25) : 1); }
  pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  mix(l) { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }
  say(text, mood = 0.5) { this.note = { text, mood, t: this.t }; }
  beep(k) { this.sounds.push(k); this.heard?.push(k); }
  mark(v, text) { if (this.marks.length >= this.goal) return; this.marks.push(clamp(v)); this.say(text, v); this.beep(v > 0.7 ? 'good' : v > 0.3 ? 'fair' : 'bad'); if (this.marks.length >= this.goal) this.end = 1.4; }
  update(dt) { if (this.over) return; this.t += dt; if (this.end > 0) { if ((this.end -= dt) <= 0) this.over = true; return; } this.step(dt); if (this.t >= this.limit) this.over = true; }
  // ---- several people at one counter. `own` names what each has in their own hands; worker 0 is the one who runs it.
  own = []; who = 0; hands = new Map(); crew = new Map();
  /** Does something as one of the workers: their own things are in place while it runs. */
  as(who, run) { const was = this.who; if (who === was) return run(); const swap = (from, to) => { this.hands.set(from, this.own.map((k) => this[k])); const h = this.hands.get(to); this.own.forEach((k, i) => { this[k] = h ? h[i] : null; }); this.who = to; }; swap(was, who); try { return run(); } finally { swap(who, was); } }
  press(id, phase, at, who) { this.as(who, () => this.act(id, phase, at)); }
  join(who, look) { this.crew.set(who, look); if (this.crew.size === 1) this.busier?.(); }
  leaves(who) { this.crew.delete(who); this.hands.delete(who); }
  get score() { return this.marks.reduce((a, b) => a + b, 0) / this.goal; }
  get left() { return Math.max(0, this.limit - this.t); }
  step() {} act() {} things() { return []; } tickets() { return []; } panel() { return null; } hint() { return ''; }
}

/** A counter with customers who wait, and leave when it takes too long. */
export class Counter extends Station {
  constructor(cfg, o) { super(cfg, o); this.line = []; this.came = 0; this.wait = 0.4; this.patience = (cfg.patience || 55) * (1 - 0.07 * this.rank); this.gap = (cfg.gap || 13) * (1 - 0.1 * this.rank); }
  step(dt) {
    this.wait -= dt; if (this.came < this.goal && this.line.length < 3 && (this.wait <= 0 || !this.line.length)) { const slot = [1, 0, 2].find((s) => !this.line.some((p) => p.slot === s)); this.line.push({ id: `c${this.came}`, no: this.came + 1, slot, look: Math.floor(this.rnd() * 60), mood: 1, order: this.order(this.came) }); this.came++; this.wait = this.gap; this.beep('bell'); }
    for (const p of [...this.line]) if ((p.mood -= dt / this.patience) <= 0) { this.gone(p); this.mark(0, 'A customer gave up waiting'); } this.work(dt);
  }
  /** Two pairs of hands: more customers, closer together. */
  busier() { this.goal += Math.ceil(this.goal / 2); this.gap *= 0.62; }
  gone(p) { this.line = this.line.filter((q) => q !== p); }
  /** Quality of the work, a little less when it was slow. */
  serve(p, q, words) { this.gone(p); this.mark(q * (0.8 + 0.2 * Math.min(1, p.mood * 1.6)), words || (q > 0.95 ? 'Perfect. Thank you!' : q > 0.7 ? 'Thanks, that is good' : q > 0.4 ? 'Not quite what I asked for' : 'This is not what I ordered')); }
  people() { return this.line.map((p) => ({ id: p.id, kind: 'person', x: [-0.72, 0, 0.72][p.slot], y: -1.0, z: -1.05, look: p.look, use: true, tag: `${p.no}`, tagY: 1.36, from: [p.slot < 1 ? -2.6 : 2.6, -1, -1.3] })); }
  work() {} order() { return {}; }
}
