/** Working a till: scan the basket, key in what has no barcode, and count out the change. With `bank`, count out what they ask for. */
import { Counter, clamp } from './station.js';
export const cents = (n) => `$${(n / 100).toFixed(2)}`;
const DRAWER = [2000, 1000, 500, 100, 25, 10, 5];
export class Till extends Counter {
  constructor(cfg, o) { super({ patience: 70, gap: 16, limit: 150, n: 6, ...cfg }, o); this.drawer = this.cfg.drawer || DRAWER; this.fresh(); }
  fresh() { this.scanned = new Set(); this.tray = []; this.ask = null; this.miss = 0; }
  order() {
    if (this.cfg.bank) { const n = 20 * (2 + Math.floor(this.rnd() * 12)) + (this.rank ? 5 * Math.floor(this.rnd() * 4) : 0) + Math.floor(this.rnd() * 5); return { items: [], total: 0, paid: n * 100 }; }
    const items = Array.from({ length: 2 + Math.floor(this.rnd() * (2 + Math.min(2, this.rank))) }, (_, i) => ({ ...this.pick(this.cfg.goods), id: `i${i}` })), total = items.reduce((a, g) => a + g.price, 0), up = [100, 500, 1000, 2000].map((s) => Math.ceil(total / s) * s).filter((v) => v > total); return { items, total, paid: this.pick(up.length ? up : [total + 500]) };
  }
  get now() { return this.line[0]; } get due() { const o = this.now?.order; return o ? o.paid - o.total : 0; } get paying() { return !!this.now && this.now.order.items.every((g) => this.scanned.has(g.id)); } get given() { return this.tray.reduce((a, b) => a + b, 0); }
  gone(p) { if (p === this.now) this.fresh(); super.gone(p); }
  act(id, phase) {
    if (phase !== 'down' || !this.now) return; const p = this.now, g = p.order.items.find((q) => q.id === id), m = /^m(\d+)$/.exec(id), key = /^key-(.+)$/.exec(id);
    if (key) { if (this.ask) { if (this.ask.name === key[1]) { this.scanned.add(this.ask.id); this.ask = null; this.beep('scan'); } else { this.miss++; this.beep('bad'); this.say('Wrong key', 0.1); } } return; }
    if (g) { if (this.scanned.has(g.id)) return; if (g.loose) { this.ask = g; const other = this.mix(this.cfg.goods.filter((q) => q.loose && q.name !== g.name)).slice(0, 3); this.keys = this.mix([g, ...other]).map((q) => q.name); this.beep('tap'); } else { this.scanned.add(g.id); this.beep('scan'); } return; }
    if (m) { if (!this.paying) return this.say('Scan everything first'); if (this.tray.length < 24) { this.tray.push(+m[1]); this.beep('coin'); } return; } if (id === 'tray') { this.tray = []; this.beep('drop'); return; }
    if (this.line.some((q) => q.id === id)) { if (id !== p.id) return this.say(`Customer ${p.no} is first`); if (!this.paying) return this.say('Scan everything first'); if (!this.tray.length) return this.say(this.cfg.bank ? 'Count out the money first' : 'Count out the change first'); const off = Math.abs(this.given - this.due), q = off === 0 ? 1 : off <= 25 ? 0.5 : 0.15; this.serve(p, clamp(q - this.miss * 0.15), off === 0 ? undefined : this.given > this.due ? `${cents(off)} too much` : `Hey, that is ${cents(off)} short`); }
  }
  tickets() {
    return this.line.map((p) => { const o = p.order, me = p === this.now; if (this.cfg.bank) return { id: p.id, no: p.no, title: `Withdraw ${cents(o.paid)}`, mood: p.mood, lines: me ? [{ text: `Counted ${cents(this.given)}`, done: this.given === this.due }] : [] };
      return { id: p.id, no: p.no, title: me && this.paying ? `Change for ${cents(o.paid)}` : `${o.items.length} items`, mood: p.mood, lines: !me ? [] : [...o.items.map((g) => ({ text: `${g.name}${this.scanned.has(g.id) ? `, ${cents(g.price)}` : ''}`, done: this.scanned.has(g.id) })), ...(this.paying ? [{ text: `Total ${cents(o.total)}, paid ${cents(o.paid)}`, done: false }, ...(this.rank < 1 && this.strict === 1 ? [{ text: `Give back ${cents(this.due)}`, done: this.given === this.due }] : [])] : [])] }; });
  }
  panel() { return this.ask ? { title: `What is this? No barcode`, buttons: this.keys.map((k) => ({ id: `key-${k}`, text: k })) } : null; }
  things() {
    const l = this.people(), o = this.now?.order, D = this.drawer, bills = D.filter((d) => d >= 100), coins = D.filter((d) => d < 100); l.push({ id: 'mat', kind: 'box', x: -0.72, y: 0, z: 0.2, w: 0.95, h: 0.012, d: 0.4, color: '#2b302f' }, { id: 'scan', kind: 'scanner', x: -0.12, y: 0, z: -0.02 }, { id: 'reg', kind: 'register', x: 0.72, y: 0, z: -0.27, text: o ? (this.paying ? cents(o.total || o.paid) : `${this.scanned.size} of ${o.items.length}`) : 'Next' });
    if (o) o.items.forEach((g, i) => { const s = this.scanned.has(g.id); l.push({ id: g.id, kind: 'good', x: s ? -0.18 + (i % 3) * 0.1 : -1.08 + i * 0.21, y: 0.012, z: s ? -0.32 : 0.2, color: g.color, shape: g.shape, use: !s, held: this.ask === g, tag: s ? undefined : g.name, big: !s }); });
    bills.forEach((d, i) => l.push({ id: `m${d}`, kind: 'bill', x: 0.36 + i * (0.8 / Math.max(3, bills.length - 1)), y: 0, z: 0.08, value: d, use: true, tag: `$${d / 100}` })); coins.forEach((d, i) => l.push({ id: `m${d}`, kind: 'coin', x: 0.42 + i * 0.2, y: 0, z: 0.36, value: d, use: true, tag: `${d}¢`, stack: 5 }));
    l.push({ id: 'tray', kind: 'box', x: 0.02, y: 0, z: 0.32, w: 0.34, h: 0.02, d: 0.26, color: '#4d3b2a', use: this.tray.length > 0, tag: this.tray.length ? cents(this.given) : 'Change' }); this.tray.forEach((d, i) => l.push({ id: `t${i}`, kind: d >= 100 ? 'bill' : 'coin', x: -0.08 + (i % 6) * 0.04, y: 0.022 + i * 0.004, z: 0.27 + (i % 3) * 0.05, value: d, stack: 1, small: true })); return l;
  }
  hint() { return !this.now ? 'Wait for the next customer' : this.ask ? 'Choose the right key' : !this.paying ? 'Click each thing in the basket to scan it' : this.cfg.bank ? 'Click notes until it is right, then click the customer. Click the tray to start again' : 'Click notes and coins until the change is right, then click the customer. Click the tray to start again'; }
}
