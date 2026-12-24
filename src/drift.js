// Drift scoring for Freeplay: angle x speed x time. Linked slides raise the multiplier; hitting something loses the lot.
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const START = 12, LINK = 1.4; // degrees to count as a slide, seconds allowed between two linked slides

export class Drift {
  constructor(events) { this.events = events; this.best = 0; this.reset(); }
  reset() { this.points = 0; this.mult = 1; this.time = 0; this.gap = 0; this.side = 0; this.kept = 0; this.angle = 0; this.on = false; }
  get score() { return Math.round(this.points * this.mult); }
  /** s is the CarSim. Returns true while a chain is alive. */
  update(dt, s, hit = 0) {
    const v = Math.hypot(s.vf, s.vl), a = v > 5 && s.vf > 0 ? Math.atan2(Math.abs(s.vl), s.vf) * DEG : 0; this.angle = a; if (hit > 2.5 && this.points) { const lost = this.score; this.reset(); this.events?.emit('driftLost', { score: lost }); return false; }
    const sliding = a > START && a < 100 && !s.air && s.slipR > 0.15; this.on = sliding;
    // the other way only counts after a real slide, not a flick of the wheel
    if (sliding) { const side = Math.sign(s.vl); if (side !== this.side) { if (this.side && this.kept > 0.7) this.mult = Math.min(8, this.mult + 0.5); this.kept = 0; } this.side = side; this.kept += dt; this.time += dt; this.gap = 0; this.points += clamp(a, 0, 60) * v * dt * 0.35; const held = 1 + Math.floor(this.time / 2.5) * 0.5; if (held > this.mult) this.mult = Math.min(8, held); return true; }
    if (!this.points) return false; this.gap += dt; if (this.gap < LINK && v > 3) return true;
    const score = this.score, best = score > this.best; if (score >= 100) { if (best) this.best = score; this.events?.emit('drift', { score, best }); } this.reset(); return false;
  }
}
