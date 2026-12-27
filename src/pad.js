/** One gamepad, read once per frame for every screen. A button that closed a screen does nothing else until it is let go. */
export const X = 2, A = 0, B = 1, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, BACK = 8, START = 9, STICK = 10, UP = 12, DOWN = 13;
export class Pad {
  constructor(get = () => navigator.getGamepads?.() || []) { this.get = get; this.on = false; this.used = false; this.axes = [0, 0, 0, 0]; this.b = []; this.was = []; this.stale = new Set(); }
  poll() {
    const p = [...this.get()].find((q) => q?.connected && q.mapping === 'standard'); this.on = !!p; this.was = this.b.map((q) => q.pressed); if (!p) { this.b = []; this.stale.clear(); this.used = false; return; }
    this.axes = p.axes; this.b = p.buttons.map((q) => ({ pressed: q.pressed, value: q.value })); for (const i of this.stale) if (!this.b[i]?.pressed) this.stale.delete(i); if (this.b.some((q) => q.pressed) || p.axes.some((v) => Math.abs(v) > 0.3)) this.used = true;
  }
  down(i) { return !!this.b[i]?.pressed && !this.stale.has(i); }
  hit(i) { return this.down(i) && !this.was[i]; }
  up(i) { return !this.b[i]?.pressed && !!this.was[i]; }
  value(i) { return this.stale.has(i) ? 0 : this.b[i]?.value || 0; }
  /** Ignore everything held now until it is released. */
  eat() { this.b.forEach((q, i) => { if (q.pressed) this.stale.add(i); }); }
}
