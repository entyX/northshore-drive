/** Cooking to order: put it on the heat, turn it, take it off in time, and build the plate in the order of the ticket. With `bake`, the whole thing goes in the oven. */
import { Counter, clamp } from './station.js';
const SIDE = 7, SLOTS = [[-0.7, -0.14], [-0.5, -0.14], [-0.3, -0.14], [-0.7, 0.1], [-0.5, 0.1], [-0.3, 0.1]];
/** How well a side is done after t seconds: raw, right between 0.55 and 1, burnt after that. */
export const done = (t) => (t < 0.35 ? 0.2 : t < 0.55 ? 0.2 + (t - 0.35) * 4 : t <= 1 ? 1 : t < 1.5 ? 1 - (t - 1) * 1.8 : 0.1);
export class Grill extends Counter {
  constructor(cfg, o) { super({ patience: 75, gap: 15, limit: 140, n: 5, ...cfg }, o); this.heat = []; this.plate = []; this.k = 0; }
  raw(id) { return (this.cfg.raw || []).find((r) => r.id === id); } part(id) { return this.raw(id) || (id === 'bake' ? { id: 'bake', name: 'Bake it' } : this.cfg.parts.find((p) => p.id === id)); }
  order(i) { const m = this.cfg.menu, q = i === 0 ? m[0] : this.pick(m.slice(0, Math.min(m.length, 3 + this.rank))); return { name: q.name, need: q.need }; }
  act(id, phase) {
    if (phase !== 'down') return; const person = this.line.find((p) => p.id === id), hot = this.heat.find((h) => h.id === id), raw = this.raw(id);
    if (person) { if (!this.plate.length) return this.say('There is nothing on the plate'); const q = this.judge(person.order.need, this.plate); this.plate = []; this.serve(person, q); return; } if (id === 'bin') { if (this.plate.length) { this.plate = []; this.beep('drop'); } return; }
    if (hot) return this.touch(hot); if (raw) { const free = SLOTS.findIndex((_, i) => !this.heat.some((h) => h.slot === i)); if (free < 0) this.say('The grill is full'); else { this.heat.push({ id: `h${this.k++}`, what: raw, slot: free, a: 0, b: 0, up: raw.one ? 1 : 0 }); this.beep('sizzle'); } return; }
    if (id === 'oven') { const ov = this.heat.find((h) => h.stack); if (ov) return this.touch(ov); if (!this.plate.length) this.say('Build it on the board first'); else if (this.plate.some((p) => p.id === 'bake')) this.say('It has been in the oven already'); else { this.heat.push({ id: 'baking', stack: this.plate, a: 0, b: 0, up: 1, slot: 9 }); this.plate = []; this.beep('drop'); } return; }
    const part = this.cfg.parts.find((p) => p.id === id); if (part) { if (this.plate.length < 12) { this.plate.push({ id, q: 1 }); this.beep('tap'); } }
  }
  touch(h) { if (h.stack) { if (this.plate.length) return this.say('Clear the board first'); this.plate = [...h.stack, { id: 'bake', q: done(h.b) }]; this.heat = this.heat.filter((q) => q !== h); this.beep('tap'); } else if (!h.up) { h.up = 1; this.beep('sizzle'); } else { this.plate.push({ id: h.what.id, q: h.what.one ? done(h.b) : (done(h.a) + done(h.b)) / 2 }); this.heat = this.heat.filter((q) => q !== h); this.beep('tap'); } }
  work(dt) { for (const h of this.heat) { const was = h.b; h[h.up ? 'b' : 'a'] += dt / (h.stack ? SIDE * 1.3 : (h.what.secs || SIDE)); if (was < 1.35 && h.b >= 1.35) this.say('Something is burning!', 0); } }
  judge(need, plate) {
    const ids = plate.map((p) => p.id), count = (l) => l.reduce((o, k) => ({ ...o, [k]: (o[k] || 0) + 1 }), {}), A = count(need), B = count(ids); let q = 1, wrong = 0; for (const k of new Set([...need, ...ids])) wrong += Math.abs((A[k] || 0) - (B[k] || 0)); q -= wrong * 0.22; if (!wrong && need.some((k, i) => k !== ids[i])) q -= 0.12;
    const cooked = plate.filter((p) => this.raw(p.id) || p.id === 'bake'); if (cooked.length) { const c = cooked.reduce((a, p) => a + p.q, 0) / cooked.length; q -= (1 - c) * (0.6 + (1 - this.strict)); } return clamp(q);
  }
  tickets() { return this.line.map((p) => { const have = [...this.plate.map((q) => q.id)]; let ok = true; return { id: p.id, no: p.no, title: p.order.name, mood: p.mood, lines: p.order.need.map((k, i) => ({ text: this.part(k).name, done: (ok &&= have[i] === k) })) }; }); }
  things() {
    const l = this.people(), { raw = [], parts, bake } = this.cfg, bar = (v) => ({ v: Math.min(1, v / 1.6), a: 0.55 / 1.6, b: 1 / 1.6 });
    raw.forEach((r, i) => l.push({ id: r.id, kind: 'pan', x: -1.12, y: (raw.length - 1 - i) * 0.07, z: -0.32 + i * 0.28, color: r.color, shape: r.shape, raw: true, use: true, tag: r.name })); if (raw.length) l.push({ id: 'grill', kind: 'grill', x: -0.5, y: 0, z: -0.02 }); if (bake) { const h = this.heat.find((q) => q.stack); l.push({ id: 'oven', kind: 'oven', x: raw.length ? 1.0 : -0.75, y: 0, z: -0.18, use: true, tag: h ? 'Take it out' : 'Oven', on: !!h, bar: h && bar(h.b) }); }
    for (const h of this.heat) if (!h.stack) { const [x, z] = SLOTS[h.slot], t = h.up ? h.b : h.a; l.push({ id: h.id, kind: 'piece', x, y: 0.055, z, shape: h.what.shape, color: h.what.color, brown: h.what.brown, done: h.what.one ? h.b : h.up ? h.a : 0, turned: h.up && !h.what.one, use: true, bar: bar(t), steam: t > 0.4 }); }
    l.push({ id: 'board', kind: 'board', x: 0.08, y: 0, z: 0.2, bowl: !!this.cfg.bowl }, { id: 'bin', kind: 'bin', x: raw.length ? 1.3 : -0.35, y: 0, z: raw.length ? -0.24 : 0.1, use: true, tag: 'Bin' }); if (this.plate.length) l.push({ id: 'plate', kind: 'stack', x: 0.08, y: 0.03, z: 0.2, layers: this.plate.map((p) => { const q = this.part(p.id); return { id: p.id, color: this.raw(p.id) ? q.brown || '#6e3f22' : q.color, shape: q.shape, q: p.q }; }) });
    const cols = 4; parts.forEach((p, i) => l.push({ id: p.id, kind: 'pan', x: 0.42 + (i % cols) * 0.21, y: (Math.ceil(parts.length / cols) - 1 - Math.floor(i / cols)) * 0.075, z: -0.36 + Math.floor(i / cols) * 0.29, color: p.color, shape: p.shape, use: true, tag: p.name, small: true })); return l;
  }
  hint() { return this.cfg.bake ? 'Build it on the board, click the oven, take it out while the marker is in the green, then click the customer' : this.cfg.raw?.length ? 'Click raw food to cook it. Click to turn it, and again to take it off in the green. Build from the top of the ticket down, then click the customer' : 'Build it from the top of the ticket down, then click the customer'; }
}
