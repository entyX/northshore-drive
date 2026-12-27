/** Finding out what is wrong: look at the things on the bench, and choose the fix that explains all of it. */
import { Station, clamp } from './station.js';
export class Cases extends Station {
  constructor(cfg, o) { super({ n: 4, limit: 150, ...cfg }, o); this.list = this.mix(cfg.cases).slice(0, this.goal); while (this.list.length < this.goal) this.list.push(this.pick(cfg.cases)); this.i = -1; this.next(); }
  next() { this.i++; this.c = this.list[this.i]; this.seen = {}; this.tries = 0; this.look = Math.floor(this.rnd() * 60); this.wait = 0; if (this.c) { const f = this.mix(Object.keys(this.cfg.fixes).filter((k) => k !== this.c.fix)).slice(0, 4); this.choices = this.mix([this.c.fix, ...f]); this.beep('bell'); } }
  step(dt) { if (this.wait > 0 && (this.wait -= dt) <= 0) this.next(); }
  act(id, phase) {
    if (phase !== 'down' || !this.c || this.wait > 0) return; const k = this.cfg.checks[id]; if (k) { if (!this.seen[id]) this.beep('tap'); this.seen[id] = this.c.finds[id] || k.fine; this.say(this.seen[id]); return; } if (!id.startsWith('fix-')) return;
    if (!Object.keys(this.seen).length) return this.say('Look at something first'); const f = id.slice(4); if (f === this.c.fix) { const clues = Object.keys(this.c.finds), missed = clues.filter((q) => !this.seen[q]).length, extra = Object.keys(this.seen).length - clues.length + missed; this.mark(clamp((this.tries ? 0.45 / this.tries : 1) - missed * 0.1 - Math.max(0, extra - 1) * 0.06), this.tries ? 'That did it, in the end' : this.c.thanks || 'That fixed it. Thank you!'); this.wait = 1.6; }
    else { this.tries++; this.choices = this.choices.filter((q) => q !== f); this.beep('bad'); if (this.tries > 2) { this.mark(0, 'They have gone to find somebody else'); this.wait = 1.6; } else this.say('That changed nothing', 0.1); }
  }
  things() { const C = Object.entries(this.cfg.checks), n = C.length, l = [{ id: `w${this.i}`, kind: this.cfg.animal ? 'pet' : 'person', x: 0.1, y: this.cfg.animal ? 0.02 : -1, z: this.cfg.animal ? -0.35 : -1.05, look: this.look, from: [2.4, this.cfg.animal ? 0.02 : -1, -1.3], color: this.c?.color }]; C.forEach(([id, k], i) => l.push({ id, kind: k.kind, x: -1.0 + (i * 2.0) / (n - 1), y: 0, z: i % 2 ? 0.02 : 0.2, use: true, tag: k.name, color: k.color, seen: !!this.seen[id] })); return l; }
  tickets() { return this.c ? [{ id: `q${this.i}`, title: this.cfg.desk || 'Ticket', mood: null, lines: [{ text: `“${this.c.says}”`, done: false }, ...Object.entries(this.seen).map(([k, v]) => ({ text: `${this.cfg.checks[k].name}: ${v}`, done: false }))] }] : []; }
  panel() { return this.c && !this.wait ? { title: this.cfg.ask || 'What will you do?', buttons: this.choices.map((f) => ({ id: `fix-${f}`, text: this.cfg.fixes[f] })) } : null; }
  hint() { return 'Click things on the bench to check them, then choose what to do'; }
}
