/** Making drinks and ice cream to order: take a cup, press what goes in by the piece, hold what is poured, hand it over. */
import { Counter, clamp } from './station.js';
const LINE = 0.85, SPEED = 0.34, WIDE = { machine: 0.46, jug: 0.2, pump: 0.17, tub: 0.22, tap: 0.18 };
export class Drinks extends Counter {
  constructor(cfg, o) { super(cfg, o); this.cup = null; this.hold = null; this.busy = null; this.queue = 0; }
  order(i) {
    const { menu, bases, extras = [] } = this.cfg, m = i === 0 ? menu[0] : this.pick(menu.slice(0, Math.min(menu.length, 4 + this.rank * 2))), need = { ...m.need }; let name = m.name; if (extras.length && this.rnd() < 0.2 + this.rank * 0.2) { const x = this.pick(extras); need[x] = (need[x] || 0) + 1; name += `, extra ${this.item(x).name.toLowerCase()}`; }
    return { name, base: this.pick(m.bases ? bases.filter((b) => m.bases.includes(b.id)) : bases).id, need, pour: m.pour || null };
  }
  /** "2 pumps of vanilla", or "2 espresso shots". */
  count(k, n) { const { name, unit } = this.item(k), s = n > 1 ? 's' : ''; return unit ? `${n} ${unit}${s} of ${name.toLowerCase()}` : `${n} ${name.toLowerCase()}${s}`; }
  item(id) { return this.cfg.items.find((i) => i.id === id); }
  act(id, phase) {
    if (phase === 'up') { this.hold = null; return; } if (phase !== 'down') return; const person = this.line.find((p) => p.id === id), base = this.cfg.bases.find((b) => `b-${b.id}` === id), it = this.item(id);
    if (person) { if (!this.cup) this.say('Make the order first'); else if (this.busy) this.say('It is still pouring'); else { const q = this.judge(person.order, this.cup); this.cup = null; this.serve(person, q); } return; }
    if (id === 'bin') { if (this.cup) { this.cup = null; this.busy = null; this.queue = 0; this.beep('drop'); } return; } if (base) { if (this.cup) this.say('There is already one on the tray. The bin is on the right'); else { this.cup = { base: base.id, n: {}, level: 0, layers: [], poured: new Set(), spill: false }; this.beep('tap'); } return; }
    if (!it) return; if (!this.cup) return this.say(`Take a ${this.cfg.holder || 'cup'} first`); if (it.type === 'pour') this.hold = it; else if (it.secs) { if (this.queue < 4) { this.queue++; this.busy ||= { it, left: it.secs }; } } else { this.add(it, it.h ?? 0.03); this.cup.n[it.id] = (this.cup.n[it.id] || 0) + 1; this.beep('tap'); }
  }
  add(it, h) { const c = this.cup, top = c.layers.at(-1); c.level += h; if (c.level > 1.02) { c.level = 1.02; if (!c.spill) { c.spill = true; this.say('Too full! It is running over', 0); this.beep('bad'); } return; } if (top && top.id === it.id && it.type === 'pour') top.h += h; else c.layers.push({ id: it.id, color: it.color, h, ball: !!it.ball }); }
  work(dt) {
    if (this.busy) { const b = this.busy; if ((b.left -= dt) <= 0) { if (this.cup) { this.add(b.it, b.it.h ?? 0.1); this.cup.n[b.it.id] = (this.cup.n[b.it.id] || 0) + 1; } this.busy = --this.queue > 0 ? { it: b.it, left: b.it.secs } : null; } }
    if (this.hold && this.cup) { this.add(this.hold, (dt * SPEED) / this.cfg.bases.find((b) => b.id === this.cup.base).size); this.cup.poured.add(this.hold.id); }
  }
  judge(o, c) {
    let q = 1; if (o.base !== c.base) q -= 0.35; for (const k of new Set([...Object.keys(o.need), ...Object.keys(c.n)])) q -= Math.min(0.5, Math.abs((o.need[k] || 0) - (c.n[k] || 0)) * 0.22);
    if (o.pour) { if (!c.poured.has(o.pour)) q -= 0.4; for (const k of c.poured) if (k !== o.pour) q -= 0.3; const off = Math.abs(c.level - LINE); q -= off < 0.06 * this.strict ? 0 : off < 0.13 * this.strict ? 0.12 : 0.3; } else if (c.poured.size) q -= 0.4; return clamp(q - (c.spill ? 0.15 : 0));
  }
  tickets() { return this.line.map((p) => { const o = p.order, c = this.cup, b = this.cfg.bases.find((q) => q.id === o.base); return { id: p.id, no: p.no, title: o.name, mood: p.mood, lines: [{ text: b.name, done: c?.base === o.base }, ...Object.entries(o.need).map(([k, n]) => ({ text: this.count(k, n), done: (c?.n[k] || 0) === n })), ...(o.pour ? [{ text: `${this.item(o.pour).name} to the line`, done: !!c && c.poured.has(o.pour) && Math.abs(c.level - LINE) < 0.06 * this.strict }] : [])] }; }); }
  things() {
    const l = this.people(), { bases, items } = this.cfg, W = items.reduce((a, i) => a + WIDE[i.look], 0); bases.forEach((b, i) => l.push({ id: `b-${b.id}`, kind: 'cups', x: -1.12 + i * 0.19, y: 0, z: 0.08, size: b.size, shape: b.shape || this.cfg.shape, color: b.color, use: true, tag: b.name })); let x = Math.max(-0.5, 0.36 - W / 2);
    for (const i of items) { const w = WIDE[i.look]; l.push({ id: i.id, kind: i.look, x: x + w / 2, y: 0, z: -0.24, color: i.color, use: true, tag: i.name, run: this.hold === i || this.busy?.it === i }); x += w; }
    const src = this.hold || this.busy?.it, at = src && l.find((q) => q.id === src.id); l.push({ id: 'bin', kind: 'bin', x: 1.24, y: 0, z: 0.05, use: true, tag: 'Bin' }, { id: 'tray', kind: 'box', x: -0.16, y: 0, z: 0.24, w: 0.34, h: 0.015, d: 0.26, color: '#3b4744' });
    if (this.cup) { const b = bases.find((q) => q.id === this.cup.base), cx = at && at.kind !== 'pump' ? at.x : -0.16; l.push({ id: 'cup', kind: 'cup', x: cx, y: 0.015, z: at && at.kind !== 'pump' ? -0.05 : 0.24, size: b.size, shape: b.shape || this.cfg.shape, color: b.color, layers: this.cup.layers, level: this.cup.level, line: this.cfg.items.some((i) => i.type === 'pour') ? LINE : 0 }); if (src) l.push({ id: 'stream', kind: 'stream', x: cx, y: 0.1, z: at.kind === 'pump' ? 0.24 : -0.05, color: src.color }); } return l;
  }
  hint() { return !this.cup ? `Take the right ${this.cfg.holder || 'cup'} from the left` : this.cfg.items.some((i) => i.type === 'pour') ? 'Click what goes in. Hold a jug to pour, and let go at the line. Then click the customer' : 'Click what goes in, then click the customer'; }
}
