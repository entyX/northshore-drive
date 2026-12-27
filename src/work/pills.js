/** A pharmacy counter: the right bottle out of names that look alike, the right count, and the right person. The medicines are made up. */
import { Counter, clamp } from './station.js';
const NAMES = [['Lorvadin', 'Lorvastin', 'Norvadin'], ['Metrolex', 'Metrolax', 'Nitrolex'], ['Celobrex', 'Celebrin', 'Cerobrex']], COLORS = ['#e7ecef', '#f0c05a', '#e58f8f', '#8fc1e8', '#a8d49a'];
export class Pills extends Counter {
  constructor(cfg, o) { super({ patience: 62, gap: 15, limit: 140, n: 6, ...cfg }, o); const k = Math.min(3, 2 + (this.rank > 1)); this.stock = this.mix(NAMES).slice(0, k).flat().slice(0, k * 3).map((n, i) => ({ name: n, mg: 10 * (1 + (i % 4)), color: COLORS[i % COLORS.length] })); this.clear(); }
  clear() { this.med = null; this.count = 0; }
  order() { const m = this.pick(this.stock); return { med: m.name, n: this.pick([14, 20, 21, 28, 30, 42]) }; }
  act(id, phase) {
    if (phase !== 'down') return; const b = /^med(\d+)$/.exec(id), s = /^add(\d+)$/.exec(id), p = this.line.find((q) => q.id === id); if (b) { const m = this.stock[+b[1]]; if (this.count && this.med !== m) return this.say('Clear the tray first'); this.med = m; this.beep('tap'); return; } if (id === 'tray') { this.clear(); this.beep('drop'); return; } if (s) { if (!this.med) return this.say('Take a bottle first'); if (this.count + +s[1] <= 60) { this.count += +s[1]; this.beep('coin'); } return; }
    if (p) { if (!this.count) return this.say('Count the tablets first'); const right = this.med.name === p.order.med, off = Math.abs(this.count - p.order.n), q = right ? (off === 0 ? 1 : off < 3 ? 0.4 : 0.15) : 0, had = this.med.name; this.clear(); this.serve(p, clamp(q), right ? (off ? `The count is off by ${off}` : undefined) : `They were given ${had}. The pharmacist stopped it`); }
  }
  things() {
    const l = this.people(); this.stock.forEach((m, i) => l.push({ id: `med${i}`, kind: 'medbottle', x: -1.12 + (i % 3) * 0.24, y: 0.0 + (Math.ceil(this.stock.length / 3) - 1 - Math.floor(i / 3)) * 0.11, z: -0.36 + Math.floor(i / 3) * 0.3, text: m.name, color: m.color, use: true, held: this.med === m, tag: m.name })); l.push({ id: 'tray', kind: 'pilltray', x: 0.12, y: 0, z: 0.14, use: this.count > 0, tag: this.count ? `${this.count} tablets` : 'Tray' }); if (this.count) l.push({ id: 'heap', kind: 'tablets', x: 0.12, y: 0.015, z: 0.14, value: this.count, color: this.med.color }); [10, 5, 1].forEach((n, i) => l.push({ id: `add${n}`, kind: 'scoop', x: 0.62 + i * 0.24, y: 0, z: 0.14, value: n, color: this.med?.color || '#e7ecef', use: true, tag: n > 1 ? `Count ${n}` : 'One more' })); return l;
  }
  tickets() { return this.line.map((p) => ({ id: p.id, no: p.no, title: p.order.med, mood: p.mood, lines: [{ text: `${p.order.n} tablets`, done: this.med?.name === p.order.med && this.count === p.order.n }] })); }
  hint() { return !this.med ? 'Read the name closely and take that bottle' : 'Count the tablets onto the tray, then click the customer. Click the tray to start again'; }
}
