/**
 * Trailers. One hangs on a pin: the plate of a semi or the ball behind a pickup. Its wheels do not slide sideways, so it cuts
 * corners, and it folds up when it is pushed back at an angle. While it is towed the truck weighs as much as both.
 * Backing up to a trailer couples it; a key drops it. A hard crash tears it off.
 */
const hyp = Math.hypot, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const FOLD = { fifth: 1.25, ball: 1.15 }, REACH = 0.75;
const HAUL = new Set(['hauler', 'ranger10', 'transit15', 'crestline', 'cascade', 'cybertruck', 'npr']), ABLE = /pickup|suv|\bvan|cvan|offroad|utility|boxtruck|flatbed|hivan|campervan|stepvan/;
/** What can hang behind this vehicle: { kind, z: where the pin sits ahead of its middle }, or null. */
export function hitchOf(c) {
  if (c.plate) return { kind: 'fifth', z: -c.plate }; if (c.tow) return c.type === 'tpup' ? { kind: 'fifth', z: -c.L / 2 - 0.85 } : null; if (c.class === 'moto' || c.bus || c.machine || c.badge) return null;
  return HAUL.has(c.id) || ABLE.test(c.type || '') ? { kind: 'ball', z: (c.mid || 0) - c.L / 2 - 0.12 } : null;
}
const at = (s, z) => [s.x + Math.sin(s.h) * z, s.z + Math.cos(s.h) * z];
/** Where a trailer wants to be held. */
export const pinOf = (t) => at(t.sim, t.spec.L / 2 - t.spec.tow[1]);

/** Moves a trailer after its leader. s and L are CarSims, c the trailer's spec, hz where the pin is on the leader. Returns true when it is folded as far as it goes. */
export function follow(s, c, L, hz, dt, ground) {
  const pin = c.L / 2 - c.tow[1], back = c.tow[2], D = pin + back, [hx, hzz] = at(L, hz), ax = s.x - Math.sin(s.h) * back, az = s.z - Math.cos(s.h) * back; let dx = hx - ax, dz = hzz - az, h = hyp(dx, dz) > D + 5 || hyp(dx, dz) < 0.5 ? L.h : Math.atan2(dx, dz), jam = false; const most = FOLD[c.tow[0]], off = wrap(h - L.h); if (Math.abs(off) > most) { h = L.h + Math.sign(off) * most; jam = true; }
  const ox = s.x, oz = s.z, turn = wrap(h - s.h); s.h += turn; const f = Math.sin(s.h), g = Math.cos(s.h); s.x = hx - f * pin; s.z = hzz - g * pin; dx = s.x - ox; dz = s.z - oz; const jump = hyp(dx, dz) > 6; s.vf = jump || !dt ? L.vf : clamp((dx * f + dz * g) / dt, -60, 60); s.vl = jump || !dt ? 0 : clamp((dx * g - dz * f) / dt, -20, 20); s.r = jump || !dt ? 0 : clamp(turn / dt, -4, 4);
  const y0 = L.y + Math.tan(clamp(L.pitch, -0.5, 0.5)) * hz, bx = s.x - f * back, bz = s.z - g * back, near = jump ? L.y : s.gy ?? L.y, hgt = (x, z) => { const y = ground.height(x, z, near + 0.6); return Math.abs(y - near) > 2.5 ? near : y; }, w = c.W * 0.4, l = hgt(bx + g * w, bz - f * w), r = hgt(bx - g * w, bz + f * w), gy = (l + r) / 2, k = jump ? 1 : 1 - Math.exp(-dt * 16); s.gy = gy;
  s.pitch += (Math.atan2(y0 - gy, D) - s.pitch) * k; s.roll += (Math.atan2(r - l, w * 2) - s.roll) * k; const y = gy + ((y0 - gy) * back) / D; s.y = jump ? y : s.y + (y - s.y) * k; s.vy = 0; s.sq = s.heave = 0; s.lean += (clamp(-s.vf * s.r * 0.012, -0.05, 0.05) - s.lean) * Math.min(1, dt * 3); const spin = (s.vf / c.r) * dt; s.spin += spin; s.spinR += spin; s.braking = L.braking; s.air = false; return jam;
}

export class Towing {
  /** T: { fleet, ground, player, toast, impact(), on: { couple(car, trailer), drop(car, trailer), jam() } } */
  constructor(T) { Object.assign(this, { on: {}, impact: () => null }, T); this.t = 0; this.hinted = null; }
  /** Everything behind this car, nearest first. */
  chain(car) { const l = []; for (let v = car?.towing; v && l.length < 3; v = v.towing) l.push(v); return l; }
  get car() { return this.player.driving ? this.player.car : null; }
  weigh(car) { const l = this.chain(car); car.sim.car = l.length ? { ...car.spec, mass: car.spec.mass + l.reduce((n, t) => n + t.spec.mass, 0), haul: l[0].spec.tow[0] === 'fifth' ? 9 : 3.2 } : car.spec; }
  couple(car, t) { const l = this.chain(car), lead = l[l.length - 1] || car; this.fleet.unpark(t); lead.towing = t; t.towedBy = lead; t.locked = false; t.settled = true; t.sim.gy = undefined; t.fixed = null; this.weigh(car); this.on.couple?.(car, t); }
  /** Lets go of the last trailer. torn: ripped off, still moving. */
  drop(car, torn = false) { const l = this.chain(car), t = l[l.length - 1]; if (!t) return null; t.towedBy.towing = null; t.towedBy = null; t.fixed = null; this.weigh(car); if (!torn) { this.fleet.park(t); t.settled = true; } this.on.drop?.(car, t, torn); return t; }
  /** The key. Returns what to say. */
  press() { const car = this.car; if (!car?.towing) return ''; if (car.sim.speed > 0.8) return 'Stop before you drop the trailer'; this.drop(car); this.wait = 2.5; return 'Trailer dropped'; }
  /** A trailer that could be hooked up: { t, d: metres from pin to pin, side } */
  find(car) {
    const l = this.chain(car), lead = l[l.length - 1] || car, H = hitchOf(lead.spec); if (!H) return null; const [x, z] = at(lead.sim, H.z), s = Math.sin(lead.sim.h), g = Math.cos(lead.sim.h); let best = null; for (const t of this.fleet.list) { if (!t.spec.tow || t.towedBy || t.spec.tow[0] !== H.kind || Math.abs(t.sim.y - lead.sim.y) > 1.5 || t.sim.loose && t.sim.speed > 0.3) continue; const p = pinOf(t), dx = p[0] - x, dz = p[1] - z, d = hyp(dx, dz); if (d < (best?.d ?? 26)) best = { t, d, side: dx * g - dz * s, back: -(dx * s + dz * g), turn: Math.abs(wrap(t.sim.h - lead.sim.h)) }; } return best;
  }
  /** After the truck has moved. */
  step(dt) {
    const car = this.car; this.wait = Math.max(0, (this.wait || 0) - dt); if (!car) return; if (!car.towing) { if ((this.t -= dt) > 0 && !(this.close < 3)) return; this.t = 0.3; const q = car.sim.loose ? null : this.find(car); this.close = q ? q.d : 99; if (!q) { this.hinted = null; return; } if (q.d < 22 && this.hinted !== q.t && !this.wait) { this.hinted = q.t; this.toast('Back up straight to the trailer to hook it up'); } if (q.d < REACH && q.turn < 1.1 && car.sim.speed < 5 && !this.wait) { car.sim.vf *= 0.25; this.couple(car, q.t); } return; }
    let lead = car, load = this.chain(car); if (car.sim.loose) { while (car.towing) this.drop(car, true); return; }
    for (const t of load) {
      const s = t.sim, H = hitchOf(lead.spec); if (!H || !this.fleet.list.includes(t) || s.loose) { while (lead.towing) this.drop(car, true); this.toast('The trailer tore loose'); return; } if (t.solid) this.fleet.unpark(t);
      // what the trailer ran into holds the truck back as well
      if (t.fixed) { const f = Math.sin(s.h), g = Math.cos(s.h), e = clamp((s.x - t.fixed[0]) * f + (s.z - t.fixed[1]) * g, -0.3, 0.3), dv = s.vf - t.fixed[2], L = car.sim, share = t.spec.mass / (L.car.mass || 1); if (Math.abs(e) > 0.004) { L.x += Math.sin(L.h) * e * 0.9; L.z += Math.cos(L.h) * e * 0.9; } if (Math.abs(dv) > 0.05) { const was = L.vf; L.vf += clamp(dv * share, -12, 12); if (was * L.vf < 0) L.vf = 0; L.impact = Math.max(L.impact, Math.abs(dv * share)); } }
      if (!s.body) this.scrape(t, car); if (follow(s, t.spec, lead.sim, H.z, dt, this.ground) && lead.sim.vf * (wrap(s.h - lead.sim.h) || 1) !== 0 && car.sim.vf < -0.2) { car.sim.vf *= 0.8; car.sim.r *= 0.5; if (!this.jammed) { this.jammed = true; this.on.jam?.(); this.toast('Jack-knifed. Pull forward to straighten it'); } } else if (car.sim.vf > 1) this.jammed = false; t.fixed = [s.x, s.z, s.vf]; this.fleet.pose(t, 0); lead = t;
    }
  }
  /** Without the physics world: walls hold the trailer. */
  scrape(t, car) { const s = t.sim, c = t.spec, r = c.W / 2, f = Math.sin(s.h), g = Math.cos(s.h); for (let o = -c.L / 2 + r; o < c.L / 2 - 2.5; o += r * 1.6) { const k = this.ground.hit(s.x + f * o, s.z + g * o, r * 0.95, s.y); if (!k) continue; s.x += k[0] * k[2]; s.z += k[1] * k[2]; const into = Math.abs(k[0] * f + k[1] * g); if (into > 0.5 && car.sim.speed > 0.1) { car.sim.impact = Math.max(car.sim.impact, car.sim.speed * into); car.sim.vf *= -0.15; } } }
  /** Nobody at the wheel: it stands where it is. */
  rest(car) { for (const t of this.chain(car)) { this.fleet.park(t); t.fixed = null; } }
  lights(car, on, braking) { for (const t of this.chain(car)) t.vis.mats.tail.emissiveIntensity = braking ? 3 : on ? 0.9 : 0.1; }
}
