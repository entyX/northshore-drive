/** Putting things where they belong: books by call number, groceries by aisle, letters by zip code. */
import { Station } from './station.js';
const LETTERS = ['BF', 'DS', 'E', 'GV', 'HD', 'ML', 'PN', 'PS', 'QA', 'QH', 'TK', 'TX'], cmp = (a, b) => (a.a === b.a ? a.n - b.n || (a.c < b.c ? -1 : a.c > b.c ? 1 : 0) : a.a < b.a ? -1 : 1);
export class Books extends Station {
  constructor(cfg, o) {
    super({ n: 8, limit: 130, ...cfg }, o); this.own = ['hand']; const all = new Map(); while (all.size < 18 + this.goal) { const a = this.pick(LETTERS.slice(0, 7 + this.rank)), n = 10 + Math.floor(this.rnd() * (this.rank ? 40 : 380)), c = this.rank ? `.${String.fromCharCode(65 + Math.floor(this.rnd() * 26))}${1 + Math.floor(this.rnd() * 9)}` : ''; all.set(a + n + c, { a, n, c, text: `${a} ${n}${c}`, color: this.pick(['#7a3b32', '#2f5470', '#4b6b46', '#8a6a2f', '#5a4773', '#a5532f', '#3d3f45', '#96835f']), h: 0.2 + this.rnd() * 0.05 }); }
    const l = [...all.values()].sort(cmp).map((b, i) => ({ ...b, id: `k${i}` })), out = new Set(this.mix(l.slice(1, -1)).slice(0, this.goal)); this.shelf = l.filter((b) => !out.has(b)); this.cart = this.mix([...out]).map((b) => ({ ...b, tries: 0 })); this.hand = null; this.view = { eye: [-0.24, 1.2, 2.2], at: [-0.24, 0.3, -0.3], half: 1.62 };
  }
  act(id, phase) {
    if (phase !== 'down') return; const b = this.cart.find((q) => q.id === id); if (b) { this.hand = this.hand === b ? null : b; this.beep('tap'); return; } const g = /^gap(\d+)$/.exec(id); if (!g) return; if (!this.hand) return this.say('Take a book from the cart first'); const i = +g[1], B = this.hand, left = this.shelf[i - 1], right = this.shelf[i];
    if ((!left || cmp(left, B) < 0) && (!right || cmp(B, right) < 0)) { this.shelf.splice(i, 0, B); this.cart = this.cart.filter((q) => q !== B); this.hand = null; this.mark([1, 0.5, 0.25][B.tries] ?? 0.1, B.tries ? 'That is where it goes' : 'Right place, first time'); } else { B.tries++; this.beep('bad'); this.say(left && cmp(left, B) > 0 ? `${B.text} comes before ${left.text}` : `${B.text} comes after ${right.text}`, 0.1); }
  }
  things() {
    const l = [{ id: 'case', kind: 'bookcase', x: 0, y: 0.16, z: -0.5 }], per = Math.ceil(26 / 2), row = (i) => { const low = i >= per; return [-1.02 + (i - (low ? per : 0)) * 0.162, low ? 0.2 : 0.62, -0.42]; }; this.shelf.forEach((b, i) => { const [x, y, z] = row(i); l.push({ id: b.id, kind: 'book', x: x + 0.05, y, z, text: b.text, color: b.color, h: b.h }); }); for (let i = 0; i <= this.shelf.length; i++) { const [x, y, z] = row(i); l.push({ id: `gap${i}`, kind: 'gap', x: x - 0.03, y, z: z + 0.09, use: true, show: !!this.hand }); }
    this.cart.forEach((b, i) => l.push({ id: b.id, kind: 'book', x: -0.62 + i * 0.17, y: this.hand === b ? 0.1 : 0.03, z: 0.28, text: b.text, color: b.color, h: b.h, use: true, held: this.hand === b })); l.push({ id: 'cart', kind: 'box', x: 0, y: 0, z: 0.28, w: 1.6, h: 0.03, d: 0.22, color: '#8b6b45' }); return l;
  }
  tickets() { return [{ id: 'r', title: 'Returns', mood: null, lines: [{ text: this.hand ? `In hand: ${this.hand.text}` : 'Letters first, then the number', done: false }, { text: `${this.cart.length} left on the cart`, done: !this.cart.length }] }]; }
  hint() { return this.hand ? `Click the gap where ${this.hand.text} belongs` : 'Click a book on the cart'; }
}

/** cfg: bins [{ id, name, color }], goods [{ name, bin, color, shape }], stale: some goods are past their date and go in the bin 'off'. */
export class Sort extends Station {
  constructor(cfg, o) { super({ n: 14, limit: 100, ...cfg }, o); this.own = ['hand']; this.belt = []; this.k = 0; this.wait = 0; this.hand = null; this.today = 12; }
  step(dt) {
    const speed = 0.13 * (1 + this.rank * 0.12); this.wait -= dt; if (this.k < this.goal && this.wait <= 0) { const g = this.pick(this.cfg.goods), old = this.cfg.stale && this.rnd() < 0.22, day = old ? 1 + Math.floor(this.rnd() * 11) : 13 + Math.floor(this.rnd() * 15); this.belt.push({ ...g, id: `g${this.k++}`, x: -1.25, bin: old ? 'off' : g.bin, text: this.cfg.stale ? `Dec ${day}` : g.text?.(this) || '' }); this.wait = 5 / (1 + this.rank * 0.12); }
    for (const g of [...this.belt]) { if (g === this.hand) continue; g.x += speed * dt; if (g.x > 1.2) { this.belt = this.belt.filter((q) => q !== g); this.mark(0, `${g.name} went past you`); } }
  }
  act(id, phase) { if (phase !== 'down') return; const g = this.belt.find((q) => q.id === id), b = this.cfg.bins.find((q) => `bin-${q.id}` === id); if (g) { this.hand = this.hand === g ? null : g; this.beep('tap'); } else if (b) { const h = this.hand; if (!h) return this.say('Pick something up from the belt first'); this.belt = this.belt.filter((q) => q !== h); this.hand = null; const right = h.bin === b.id; this.mark(right ? 1 : 0, right ? `${h.name}: right` : `${h.name} belongs in ${this.cfg.bins.find((q) => q.id === h.bin).name.toLowerCase()}`); } }
  things() { const { bins } = this.cfg, w = 2.3 / bins.length; return [{ id: 'belt', kind: 'belt', x: 0, y: 0, z: 0.22, t: this.t }, ...bins.map((b, i) => ({ id: `bin-${b.id}`, kind: 'crate', x: -1.15 + w * (i + 0.5), y: 0, z: -0.3, w: w * 0.88, color: b.color, text: b.name, use: true })), ...this.belt.map((g) => ({ id: g.id, kind: 'good', x: g.x, y: g === this.hand ? 0.2 : 0.05, z: g === this.hand ? 0.1 : 0.22, color: g.color, shape: g.shape, text: g.text, use: true, held: g === this.hand, tag: this.cfg.letters ? undefined : g.name }))]; }
  tickets() { return [{ id: 's', title: this.cfg.sheet || 'Delivery', mood: null, lines: [{ text: this.hand ? `In hand: ${this.hand.name}${this.hand.text ? `, ${this.hand.text.replace('|', ', ')}` : ''}` : 'Nothing in hand', done: false }, ...(this.cfg.stale ? [{ text: `Today is Dec ${this.today}. Older goes to Off sale`, done: false }] : []), { text: `${this.goal - this.marks.length} to go`, done: false }] }]; }
  hint() { return this.hand ? 'Click where it belongs' : 'Click something on the belt before it goes past'; }
}
