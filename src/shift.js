/** A shift at work: a handful of small tasks on one key, or four. The rules run without a page. */
const SETS = ['W', 'A', 'S', 'D'], LIMIT = 6.5;
export class Shift {
  /** `simple` leaves out the letter tasks, for players holding a pad. */
  constructor(job, { rnd = Math.random, simple = false } = {}) { this.job = job; this.rnd = rnd; this.list = job.tasks.map((t) => (simple && t.type === 'keys' ? { ...t, type: 'stop' } : t)); this.n = 0; this.marks = []; this.pause = 0; this.over = false; this.next(); }
  next() { const r = this.rnd; this.task = this.list[this.n]; this.t = 0; this.at = 0; this.down = false; this.wrong = 0; this.i = 0; const w = 0.2 - Math.min(0.06, this.n * 0.012); this.gap = this.task.type === 'fill' ? [0.72 + r() * 0.1, 0] : [0.18 + r() * (0.64 - w), 0]; this.gap[1] = this.gap[0] + (this.task.type === 'fill' ? 0.13 : w); this.keys = this.task.type === 'keys' ? Array.from({ length: 4 + Math.min(2, this.n >> 1) }, () => SETS[Math.floor(r() * 4)]) : []; this.speed = this.task.type === 'fill' ? 0.42 + r() * 0.2 : 0.62 + this.n * 0.07; }
  /** How close to the middle of the gap: 1 in the middle half, 0.7 inside, 0.35 just beside it. */
  rate(at) { const [a, b] = this.gap, m = (a + b) / 2, d = Math.abs(at - m) / ((b - a) / 2); return d <= 0.5 ? 1 : d <= 1.05 ? 0.75 : d <= 1.8 ? 0.35 : 0; }
  mark(s) { this.marks.push(s); this.pause = 0.55; }
  /** key: 'E', or one of W A S D. */
  press(key) {
    if (this.over || this.pause > 0) return; const { type } = this.task; if (type === 'stop' && key === 'E') this.mark(this.rate(this.at)); else if (type === 'fill' && key === 'E') this.down = true;
    else if (type === 'keys' && SETS.includes(key)) { if (key === this.keys[this.i]) { if (++this.i >= this.keys.length) this.mark(Math.max(0.2, 1 - this.wrong * 0.25 - Math.max(0, this.t - 3.4) * 0.15)); } else this.wrong++; }
  }
  release(key) { if (key === 'E' && this.down && this.pause <= 0) { this.down = false; this.mark(this.rate(this.at)); } }
  update(dt) {
    if (this.over) return; if (this.pause > 0) { if ((this.pause -= dt) <= 0) { if (++this.n >= this.list.length) { this.over = true; this.n = this.list.length - 1; } else this.next(); } return; } this.t += dt; const { type } = this.task;
    if (type === 'stop') { const q = (this.t * this.speed) % 2; this.at = q < 1 ? q : 2 - q; } else if (type === 'fill' && this.down) { this.at += dt * this.speed; if (this.at >= 1) { this.at = 1; this.down = false; this.mark(0); } } if (this.t > (type === 'keys' ? LIMIT : 12)) this.mark(0);
  }
  get score() { return this.marks.length ? this.marks.reduce((a, b) => a + b, 0) / this.list.length : 0; }
}
export const praise = (s) => (s >= 1 ? 'Perfect' : s >= 0.7 ? 'Good' : s > 0 ? 'Just about' : 'Missed');
