/** Getting things clean: pick the right tool for each kind of dirt and rub it off. cfg.what: 'car' or 'plate'. */
import { Station, clamp } from './station.js';
export const TOOLS = { car: [['spray', 'Pressure washer', 'mud', '#6b4a2c'], ['sponge', 'Sponge', 'bugs', '#2f3b1e'], ['towel', 'Towel', 'water', '#bfe3f2']], plate: [['spray', 'Hot rinse', 'crumbs', '#b98a4a'], ['sponge', 'Sponge', 'sauce', '#b3402a'], ['wool', 'Steel wool', 'burnt', '#2a211c']] };
export class Scrub extends Station {
  constructor(cfg, o) { super({ n: cfg.what === 'car' ? 3 : 6, limit: 130, ...cfg }, o); this.own = ['tool']; this.tools = TOOLS[this.cfg.what]; this.tool = null; this.i = -1; this.rubbing = false; if (this.cfg.what === 'car') { this.view = { eye: [0, 1.5, 5.6], at: [0, 0.72, 0], half: 2.9 }; this.room = 'bay'; } else this.view = { eye: [-0.12, 1.1, 1.62], at: [-0.12, 0.06, -0.12], half: 1.14 }; this.next(); }
  next() {
    this.i++; this.wait = 0; this.age = 0; const car = this.cfg.what === 'car', n = (car ? 8 : 5) + this.rank; this.look = Math.floor(this.rnd() * 1000); this.spots = []; for (let k = 0, t = 0; k < n && t < 400; t++) { const [, , kind, color] = this.pick(this.tools), a = this.rnd() * 6.283, r = Math.sqrt(this.rnd()) * 0.17, s = { id: `d${this.i}-${k}`, kind, color, left: 1, x: car ? -1.7 + this.rnd() * 3.4 : Math.sin(a) * r, y: car ? 0.42 + this.rnd() * 0.42 : 0.05, z: car ? 1.02 : 0.05 + Math.cos(a) * r, r: car ? 0.13 + this.rnd() * 0.09 : 0.035 + this.rnd() * 0.02, turn: this.rnd() * 6 }; if (this.spots.every((q) => Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) > (q.r + s.r) * 0.9)) { this.spots.push(s); k++; } } this.par = (car ? 30 : 15) * (1 - this.rank * 0.05); this.beep('bell');
  }
  step(dt) { if (this.wait > 0) { if ((this.wait -= dt) <= 0) this.next(); return; } this.age += dt; }
  act(id, phase, dt = 0.05) {
    if (this.wait > 0) return; const t = this.tools.find((q) => q[0] === id); if (phase === 'down' && t) { this.tool = t; this.beep('tap'); return; } const s = this.spots.find((q) => q.id === id); if (!s || (phase !== 'rub' && phase !== 'down')) return;
    if (!this.tool) { if (phase === 'down') this.say('Pick up a tool first'); return; } if (this.tool[2] !== s.kind) { if (phase === 'down') { this.say(`The ${this.tool[1].toLowerCase()} does nothing to ${s.kind}`, 0.2); this.age += 1.5; } return; } if (phase === 'down') this.beep('sizzle'); s.left -= phase === 'rub' ? dt * (this.cfg.what === 'car' ? 2.4 : 2.8) : 0.12; if (s.left <= 0) { this.spots = this.spots.filter((q) => q !== s); if (!this.spots.length) { const q = clamp(1.35 - 0.35 * (this.age / this.par), 0.4); this.mark(q, q > 0.95 ? 'Spotless, and quick' : 'Clean'); this.wait = 1.3; } }
  }
  things() {
    const car = this.cfg.what === 'car', l = [car ? { id: `x${this.i}`, kind: 'car', x: 0, y: 0, z: 0, look: this.look, wet: this.tool?.[0] === 'spray' } : { id: `x${this.i}`, kind: 'bigplate', x: 0, y: 0.01, z: 0.05 }]; for (const s of this.spots) l.push({ id: s.id, kind: 'dirt', x: s.x, y: s.y, z: s.z, color: s.color, size: Math.round(s.r * 1000) / 1000, turn: s.turn, flat: !car, left: s.left, dirt: s.kind, use: true });
    this.tools.forEach((t, i) => l.push({ id: t[0], kind: 'tool', shape: t[0], x: car ? -1.1 + i * 1.1 : -0.95 + (i % 2) * 0.32, y: 0, z: car ? 1.75 : -0.25 + Math.floor(i / 2) * 0.4, big: car, use: true, tag: `${t[1]}: ${t[2]}`, held: this.tool === t })); return l;
  }
  tickets() { const c = (k) => this.spots.filter((q) => q.kind === k).length; return [{ id: 's', title: `${this.cfg.what === 'car' ? 'Car' : 'Plate'} ${Math.min(this.goal, this.i + 1)} of ${this.goal}`, mood: this.wait > 0 ? null : clamp(1 - this.age / (this.par * 2)), lines: this.tools.map((t) => ({ text: `${t[2][0].toUpperCase()}${t[2].slice(1)}: ${c(t[2]) || 'gone'}`, done: !c(t[2]) })) }]; }
  hint() { return this.tool ? `Hold the button and rub the ${this.tool[2]} away` : 'Pick up a tool'; }
}
