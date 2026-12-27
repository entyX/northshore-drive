/** How the player is doing. Blows, crashes and shots cost health, a few quiet seconds bring it back, and at nothing they wake up somewhere safe. */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** Health lost to a sudden stop of `v` m/s: nothing below a hard fall, and growing with the energy of it. */
export const harmOf = (v, soft = 4.5) => (v <= soft ? 0 : Math.min(140, ((v * v - soft * soft) / 2) * 0.62));
export class Vitals {
  /** on: { out(why) after the player has lain there, hit(n), low(on) } */
  constructor(player, on = {}) { this.player = player; this.on = on; this.full = 100; this.reset(); }
  reset() { this.hp = this.full; this.since = 99; this.out = 0; this.why = ''; this.red = 0; }
  get dead() { return this.out > 0; }
  /** n points off, for a reason the player is told. */
  harm(n, why = 'You were hurt', push = null) {
    if (this.dead || !(n > 0)) return false; this.hp = clamp(this.hp - n, 0, this.full); this.since = 0; this.red = Math.min(1, this.red + n / 40); this.on.hit?.(n); if (this.hp > 0) return false; this.out = 0.001; this.why = why; const P = this.player;
    if (P.riding) { if (P.ride.craft) P.overboard?.(push || [0, 0, 0], { wait: 90 }); else P.thrown?.(push || [0, 0.5, 0], { wait: 90 }); } else if (P.walking) P.fall?.({ v: push || [0, 0.4, 0], wait: 90, hits: [[1, 0, 0, -20]] }); if (P.fallen) P.fallen.wait = 90; return true;
  }
  update(dt) { this.red *= Math.exp(-dt * 1.4); if (this.dead) { this.out += dt; if (this.out > 3.4) { const why = this.why; this.reset(); this.hp = 60; this.on.out?.(why); } return; } this.since += dt; if (this.since > 6 && this.hp < this.full) this.hp = Math.min(this.full, this.hp + dt * 9); }
}
