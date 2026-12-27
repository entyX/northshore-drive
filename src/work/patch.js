/** Cabling: join the socket on the work order to the right place with the right cable, and replace what is broken. */
import { Station } from './station.js';
export class Patch extends Station {
  constructor(cfg, o) {
    super({ n: 7, limit: 120, ...cfg }, o); this.own = ['from']; this.cables = []; this.colour = null; this.from = null; this.k = 0; const N = 8, c = Object.keys(this.cfg.cables), tops = this.mix([...Array(N).keys()]), low = this.mix([...Array(N).keys()]); this.rooms = [...Array(N).keys()].map((i) => this.cfg.rooms[i]); this.orders = [];
    const bad = this.goal > 3 ? 2 : 0; for (let i = 0; i < this.goal; i++) this.orders.push({ a: tops[i % N], b: low[i % N], color: this.pick(c), done: false, fault: i < bad }); for (const q of this.orders) if (q.fault) this.cables.push({ id: `w${this.k++}`, a: q.a, b: q.b, color: q.color, dead: true }); this.orders = this.mix(this.orders); this.view = { eye: [-0.24, 1.2, 2.2], at: [-0.24, 0.3, -0.3], half: 1.6 };
  }
  act(id, phase) {
    if (phase !== 'down') return; const reel = id.startsWith('reel-') && id.slice(5), a = /^a(\d)$/.exec(id), b = /^b(\d)$/.exec(id), w = this.cables.find((c) => c.id === id); if (reel) { this.colour = reel; this.from = null; this.beep('tap'); return; } if (w) { this.cables = this.cables.filter((c) => c !== w); for (const o of this.orders) if (o.a === w.a && o.b === w.b && o.done) o.done = false; this.beep('drop'); return; }
    if (a) { if (!this.colour) return this.say('Take a cable from the hooks first'); if (this.cables.some((c) => c.a === +a[1])) return this.say('That socket is in use. Click its cable to pull it out'); this.from = +a[1]; this.beep('tap'); return; }
    if (b) { if (this.from === null) return this.say('Start at a socket in the top row'); if (this.cables.some((c) => c.b === +b[1])) return this.say('That one is in use. Click its cable to pull it out'); const o = this.orders.find((q) => q.a === this.from && !q.done), hit = o && o.b === +b[1], fit = hit && o.color === this.colour; this.cables.push({ id: `w${this.k++}`, a: this.from, b: +b[1], color: this.colour, dead: !hit }); this.from = null;
      if (hit) { o.done = true; if (!o.paid) { o.paid = true; this.mark((fit ? 1 : 0.6) - Math.min(0.5, (o.miss || 0) * 0.25), fit ? 'Link is up' : 'It works, but that is the wrong colour'); } } else { if (o) o.miss = (o.miss || 0) + 1; this.beep('bad'); this.say('No link. Check the work order', 0.1); } }
  }
  things() {
    const X = (i) => -0.84 + i * 0.24, { cables, low } = this.cfg, l = [{ id: 'rack', kind: 'rack', x: 0, y: 0.02, z: -0.42 }]; for (let i = 0; i < 8; i++) { const c = this.cables.find((q) => q.b === i), t = this.cables.find((q) => q.a === i); l.push({ id: `a${i}`, kind: 'jack', x: X(i), y: 0.72, z: -0.36, use: true, tag: this.rooms[i], tagY: 0.11, lit: this.from === i ? 'sel' : t ? (t.dead ? 'bad' : 'ok') : '' }, { id: `b${i}`, kind: 'jack', x: X(i), y: 0.26, z: -0.36, use: true, tag: `${low} ${i + 1}`, tagY: -0.11, lit: c ? (c.dead ? 'bad' : 'ok') : '' }); }
    for (const c of this.cables) l.push({ id: c.id, kind: 'cable', x: 0, y: 0, z: 0, a: [X(c.a), 0.72, -0.33], b: [X(c.b), 0.26, -0.33], color: cables[c.color], use: true, dead: c.dead }); Object.entries(cables).forEach(([k, col], i) => l.push({ id: `reel-${k}`, kind: 'reel', x: -0.5 + i * 0.33, y: 0, z: 0.2, color: col, use: true, tag: k, held: this.colour === k })); return l;
  }
  tickets() { return [{ id: 'o', title: this.cfg.sheet || 'Work order', mood: null, lines: this.orders.map((o) => ({ text: `${this.rooms[o.a]} → ${this.cfg.low} ${o.b + 1}, ${o.color.toLowerCase()}${o.fault ? ' (replace)' : ''}`, done: o.done })) }]; }
  hint() { return this.colour ? (this.from === null ? 'Click a socket in the top row, or pull out a red-lit cable by clicking it' : `Now click its ${this.cfg.low.toLowerCase()} below`) : 'Take a cable of the right colour. Red lights are broken: click a cable to pull it out'; }
}
