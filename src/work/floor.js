/** Running a room: seat each group at a table that fits, take the order, carry it out, bring the bill, clear up. You walk, so think ahead. */
import { Station } from './station.js';
const TABLES = [[-3.2, -1.6, 2], [-1.1, -1.7, 4], [1.2, -1.7, 4], [-3.1, 0.9, 4], [-0.9, 1.0, 6], [1.5, 1.0, 2]], DOOR = [3.6, 1.6], PASS = [3.5, -1.6], WANTS = { order: 'Order?', bill: 'Bill?' };
export class Floor extends Station {
  constructor(cfg, o) { super({ n: 6, limit: 150, ...cfg }, o); this.tables = TABLES.map(([x, z, seats], i) => ({ id: `t${i}`, no: i + 1, x, z, seats, group: null, dirty: false })); this.queue = []; this.groups = 0; this.wait = 1; this.waiters = new Map([[0, { x: 2, z: 0, go: null, carry: null }]]); this.pass = []; this.sel = null; this.own = ['sel']; this.view = { eye: [0, 7.4, 6.6], at: [0, 0, 0.1], half: 5.3 }; this.room = 'hall'; }
  step(dt) {
    this.wait -= dt; if (this.groups < this.goal && this.wait <= 0 && this.queue.length < 3) { const size = this.pick([1, 2, 2, 3, 4, 4, 5, 6]), i = this.groups++; this.queue.push({ id: `g${i}`, size, mood: 1, look: Math.floor(this.rnd() * 50), state: 'door', t: 0, dish: this.pick(this.cfg.dishes) }); this.wait = 14 * (1 - 0.1 * this.rank); this.beep('bell'); }
    const slow = 1 / (62 * (1 - 0.07 * this.rank)); for (const g of [...this.queue, ...this.tables.map((t) => t.group).filter(Boolean)]) { g.t += dt; if (['door', 'order', 'food', 'bill'].includes(g.state)) g.mood = Math.max(0, g.mood - dt * slow * (g.state === 'food' && !this.cfg.shelf && g.cook > 0 ? 0.3 : 1)); if (g.mood <= 0) this.lose(g); }
    for (const t of this.tables) { const g = t.group; if (!g) continue; if (g.state === 'menu' && g.t > 3) this.to(g, 'order'); else if (g.state === 'food' && g.cook > 0) { if ((g.cook -= dt) <= 0 && !this.cfg.shelf) { this.pass.push({ id: `p${g.id}`, table: t.no, dish: g.dish }); this.beep('bell'); } } else if (g.state === 'eat' && g.t > 7) this.to(g, 'bill'); }
    for (const [who, m] of this.waiters) if (m.go) { const { x, z } = m.go, d = Math.hypot(x - m.x, z - m.z), s = 4.2 * dt; if (d <= s + 0.02) { const f = m.go.then; m.go = null; this.as(who, f); } else { m.x += ((x - m.x) / d) * s; m.z += ((z - m.z) / d) * s; m.h = Math.atan2(x - m.x, z - m.z); } }
  }
  /** Every worker walks the floor in person. */
  get me() { return this.waiters.get(this.who); }
  join(who, look) { this.waiters.set(who, { x: 2, z: 0.8, go: null, carry: null, look }); super.join(who, look); }
  leaves(who) { this.waiters.delete(who); super.leaves(who); }
  busier() { this.goal += Math.ceil(this.goal / 2); }
  to(g, state) { g.state = state; g.t = 0; }
  lose(g) { this.queue = this.queue.filter((q) => q !== g); if (this.sel === g) this.sel = null; for (const t of this.tables) if (t.group === g) { t.group = null; t.dirty = true; this.pass = this.pass.filter((p) => p.table !== t.no); } this.mark(0, 'A group walked out'); }
  walk(x, z, then) { this.me.go = { x, z, then }; }
  act(id, phase) {
    if (phase !== 'down') return; const g = this.queue.find((q) => id.startsWith(`${q.id}-`) || id === q.id), t = this.tables.find((q) => q.id === id || (q.group && id.startsWith(`${q.group.id}-`))), p = this.pass.find((q) => q.id === id), s = this.cfg.shelf && this.cfg.dishes.find((d) => `d-${d}` === id);
    if (g) { this.sel = this.sel === g ? null : g; this.beep('tap'); if (this.sel) this.say(`A table for ${g.size}, please`); return; }
    if (p) return this.walk(PASS[0] - 0.9, PASS[1] + 0.3, () => { if (this.me.carry) return this.say('Your hands are full'); this.me.carry = p; this.pass = this.pass.filter((q) => q !== p); this.beep('tap'); }); if (s) return this.walk(PASS[0] - 0.9, PASS[1] + 0.3, () => { this.me.carry = { id: 'carry', dish: s }; this.beep('tap'); });
    if (!t) return; if (this.sel) { const q = this.sel; if (t.group) return this.say('That table is taken'); if (t.dirty) return this.say('That table needs clearing first'); if (q.size > t.seats) return this.say(`Only ${t.seats} can sit there`); this.sel = null; this.queue = this.queue.filter((k) => k !== q); t.group = q; q.waste = t.seats - q.size >= 3 ? 0.1 : 0; this.to(q, 'menu'); this.beep('tap'); return; }
    this.walk(t.x + Math.max(0.85, t.seats * 0.4) / 2 + 0.35, t.z, () => this.at(t));
  }
  at(t) {
    const g = t.group, c = this.me.carry; if (t.dirty && !g) { t.dirty = false; this.beep('drop'); return; } if (!g) return; if (g.state === 'order') { this.to(g, 'food'); g.cook = this.cfg.shelf ? 0 : 6 + this.rnd() * 4; this.say(this.cfg.shelf ? `Table ${t.no}: ${g.dish.toLowerCase()}, please` : `Table ${t.no} ordered. The kitchen is on it`); this.beep('tap'); }
    else if (g.state === 'food' && c) { if (this.cfg.shelf ? c.dish !== g.dish : c.table !== t.no) { g.mood = Math.max(0.05, g.mood - 0.25); this.beep('bad'); this.say('We did not order that', 0.1); if (this.cfg.shelf) this.me.carry = null; } else { this.me.carry = null; g.mood = Math.min(1, g.mood + 0.2); this.to(g, 'eat'); this.beep('good'); } }
    else if (g.state === 'bill') { t.group = null; t.dirty = true; const q = Math.min(1, 0.35 + g.mood) - g.waste; this.mark(q, q > 0.85 ? 'Lovely evening. Keep the change!' : q > 0.6 ? 'Thanks, bye' : 'That took a while'); }
  }
  things() {
    const l = [{ id: 'pass', kind: 'box', x: PASS[0] + 0.4, y: 0, z: PASS[1], w: 1.1, h: 0.95, d: 2, color: '#7c6247' }], P = (g, i, x, z, h, sit) => ({ id: `${g.id}-${i}`, kind: 'person', x, y: 0, z, ry: h, look: g.look + i * 7, sit, use: true, from: [DOOR[0] + 1.4, 0, DOOR[1] + 1] });
    for (const t of this.tables) { const g = t.group; l.push({ id: t.id, kind: 'table', x: t.x, y: 0, z: t.z, seats: t.seats, dirty: t.dirty, use: true, tag: g && WANTS[g.state] ? WANTS[g.state] : g?.state === 'food' && this.cfg.shelf ? g.dish : `${t.no}`, tagY: g ? 1.75 : 0.95, loud: !!(g && (WANTS[g.state] || (g.state === 'food' && this.cfg.shelf))), food: g?.state === 'eat' && !this.cfg.shelf ? g.size : 0, bar: g && g.state !== 'eat' && g.state !== 'menu' ? { v: g.mood, mood: true } : undefined, barY: 1.5 }); if (g?.state === 'eat' && this.cfg.shelf) l.push({ id: `on${t.id}`, kind: 'good', x: t.x, y: 0.77, z: t.z, shape: 'letter', big: true, color: this.cfg.colors[this.cfg.dishes.indexOf(g.dish)] }); if (g) for (let i = 0; i < g.size; i++) { const s = seat(t, i); l.push({ ...P(g, i, s[0], s[1], s[2], true), as: t.id }); } }
    this.queue.forEach((g, k) => { for (let i = 0; i < g.size; i++) { const p = P(g, i, DOOR[0] - 0.1 + (i % 2) * 0.55 - (this.sel === g ? 0.3 : 0), DOOR[1] - 0.7 + k * 1.15 + Math.floor(i / 2) * 0.42, -Math.PI / 2); if (!i) Object.assign(p, { tag: `${g.size}`, tagY: 2.05, loud: this.sel === g, bar: { v: g.mood, mood: true }, barY: 1.85 }); l.push(p); } });
    if (this.cfg.shelf) this.cfg.dishes.forEach((d, i) => l.push({ id: `d-${d}`, kind: 'good', x: PASS[0] + 0.15, y: 0.95, z: PASS[1] - 0.8 + i * 0.4, color: this.cfg.colors[i], shape: 'box', use: true, tag: d, big: true })); else this.pass.forEach((p, i) => l.push({ id: p.id, kind: 'dish', x: PASS[0] + 0.1, y: 0.97, z: PASS[1] - 0.7 + i * 0.45, use: true, tag: `${p.table}`, tagY: 0.4, loud: true }));
    for (const [who, m] of this.waiters) l.push({ id: who ? `me${who}` : 'me', kind: 'person', x: m.x, y: 0, z: m.z, ry: m.h || 0, look: who ? m.look : 'me', walk: !!m.go, fast: true, carry: !!m.carry, tag: m.carry ? `${this.cfg.shelf ? m.carry.dish : `For ${m.carry.table}`}` : undefined, tagY: 2.05 }); return l;
  }
  tickets() { return [{ id: 'f', title: 'Tonight', mood: null, lines: [{ text: `${this.goal - this.marks.length} groups to look after`, done: false }, ...(this.sel ? [{ text: `Seating ${this.sel.size}`, done: false }] : []), ...(this.me.carry ? [{ text: this.cfg.shelf ? `Carrying ${this.me.carry.dish.toLowerCase()}` : `Carrying table ${this.me.carry.table}'s food`, done: false }] : [])] }]; }
  hint() { return this.sel ? `Click a free table with ${this.sel.size} or more seats` : this.me.carry ? 'Click the table it is for' : this.cfg.shelf ? 'Click a waiting group, then a table. Take orders, fetch what they ask for, bring the bill, clear up' : 'Click a waiting group, then a table. Take orders, carry food from the kitchen, bring the bill, clear up'; }
}
const seat = (t, i) => { const side = i % 2 ? 1 : -1, n = Math.max(1, t.seats / 2), k = Math.floor(i / 2) - (n - 1) / 2; return [t.x + k * 0.75, t.z + side * 0.72, side > 0 ? Math.PI : 0]; };
