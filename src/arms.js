/**
 * Who shoots, how far, how fast and how well. Shots can miss, need a clear line, and get worse with distance and with a
 * target that moves: standing still in the open is the quickest way to lose.
 */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot;
/** reach: m; harm: health a hit costs; hit: chance on a standing target close by; burst: shots in a row; gap: seconds between them; rest: between bursts. */
export const ARMS = {
  patrol: { reach: 26, near: 7, harm: 6, hit: 0.3, burst: 1, gap: 0.3, rest: 1.25, hp: 120, seats: 1 }, swat: { reach: 46, near: 9, harm: 5, hit: 0.34, burst: 3, gap: 0.13, rest: 1.5, hp: 170, seats: 2, heavy: true },
  guard: { reach: 62, near: 13, harm: 7, hit: 0.4, burst: 4, gap: 0.11, rest: 1.35, hp: 190, seats: 2, heavy: true }, sniper: { reach: 115, harm: 11, hit: 0.4, burst: 1, gap: 0.2, rest: 2.6, heavy: true }, door: { reach: 105, harm: 6, hit: 0.35, burst: 5, gap: 0.1, rest: 2.2, heavy: true }, turret: { reach: 75, harm: 6, hit: 0.24, burst: 5, gap: 0.12, rest: 2.4, heavy: true },
};
/** Chance that one shot hits: d metres away, a target at v m/s, in a car or not. */
export const chance = (A, d, v, car) => clamp(A.hit * (1 - 0.65 * (d / A.reach) ** 1.5) / (1 + v * (car ? 0.055 : 0.13)), 0.02, 0.9);

/** One weapon in somebody's hands. */
export class Gun {
  constructor(kind, random = Math.random) { this.kind = kind; this.A = ARMS[kind]; this.random = random; this.wait = 0.7 + random() * 0.8; this.left = 0; }
  /** from: [x, y, z] of the muzzle; p: the player; clear(): is the line open? on(shot) with { a, b, hit, harm, heavy }. True while firing. */
  update(dt, from, p, clear, on) {
    this.wait -= dt; if (this.wait > 0) return this.left > 0; const A = this.A, d = hyp(p.x - from[0], p.z - from[2]); if (d > A.reach) { this.left = 0; this.wait = 0.3; return false; }
    if (!this.left) { if (!clear()) { this.wait = 0.35; return false; } this.left = A.burst; } this.left--; this.wait = this.left ? A.gap : A.rest * (0.75 + this.random() * 0.6); const hit = this.random() < chance(A, d, p.speed || 0, !p.onFoot), y = p.y + (p.down ? 0.25 : p.onFoot ? 1.15 : 0.9), off = hit ? 0.08 : 0.45 + d * 0.014, r = () => (this.random() - 0.5) * 2 * off, k = hit ? 1 : 1.25;
    on({ a: from, b: [from[0] + (p.x - from[0]) * k + r(), from[1] + (y - from[1]) * k + r() * 0.6, from[2] + (p.z - from[2]) * k + r()], hit, harm: A.harm * (p.onFoot ? 1 : 0.45), heavy: !!A.heavy, d }); return true;
  }
}
