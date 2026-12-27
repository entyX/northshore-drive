/**
 * Traffic and police that everybody in a shared game sees. Of the players near each other one runs the traffic; the others show those cars.
 * Police are run by the player they are after, and shown to everybody. Whatever a player stops telling about is taken away, so nothing is left behind.
 */
import { FLEET } from './police.js';
const NEAR = 260, APART = 340, FAR = 900, STALE = 1500, EVERY = 0.1, MOST = 70, r2 = (v) => Math.round((v || 0) * 100) / 100, r3 = (v) => Math.round((v || 0) * 1000) / 1000, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const CAR = 0, PATROL = 1, UNIT = 2, WRECK = 3, FIRST = [0, 2, 3, 1];

export class SharedRoad {
  /** g: { room(), traffic, police(), wrecks(), poses() -> [{ id, x, y, z, h, vf, flags }], spec(id), now } */
  constructor(g) { Object.assign(this, { now: () => performance.now() }, g); this.peers = new Map(); this.mates = new Map(); this.gone = new Map(); this.t = 0; this.steps = -1; this.moved = -1e9; this.lead = true; this.nid = 0; this.traffic.ghosts = []; this.traffic.mates = []; this.traffic.taken = (c) => this.take(c); }
  /** Back to playing alone. */
  clear() { this.peers.clear(); this.mates.clear(); this.gone.clear(); this.traffic.ghosts = []; this.traffic.mates = []; this.traffic.on = true; this.lead = true; }

  // ---------------------------------------------------------- what this player tells
  /** One line of numbers for each car: [what, id, kind, colour, x, y, z, h, pitch, roll, speed, lit]. */
  lines() {
    const T = this.traffic, out = []; for (const c of T.list) out.push(c.police ? [PATROL, c.id, FLEET.indexOf(c.police), 0, r2(c.x), r2(c.y), r2(c.z), r3(c.h), r3(c.p), 0, r2(c.v), 0] : [CAR, c.id, c.kind, c.col, r2(c.x), r2(c.y), r2(c.z), r3(c.h), r3(c.p), 0, r2(c.stun > 0 ? 0 : c.v), c.brake ? 1 : 0]);
    for (const u of this.police()?.units || []) { const s = u.sim; out.push([UNIT, u.id, Math.max(0, FLEET.indexOf(s.spec)), 0, r2(s.x), r2(s.y), r2(s.z), r3(s.h), r3(s.pitch), r3(s.roll), r2(s.vf), u.lights ? 1 : 0]); }
    for (const v of this.wrecks()) { const s = v.sim, k = T.kinds.findIndex((q) => q.spec === v.spec); if (k >= 0 && v.col !== undefined) out.push([WRECK, (v.nid ??= ++this.nid), k, v.col, r2(s.x), r2(s.y), r2(s.z), r3(s.h), r3(s.pitch), r3(s.roll), r2(s.vf), 0]); }
    return out.filter((l) => l.every(Number.isFinite)).sort((a, b) => FIRST[b[0]] - FIRST[a[0]]).slice(0, MOST); // police go first, so a busy street never pushes them out
  }
  /** A friend's car was hit here: it is this player's from now on. */
  take(c) { this.gone.set(c.key, this.now() + 4000); this.drop(c); this.room().job({ a: 'road', take: [c.what, c.id] }, c.peer); }
  drop(c) { this.peers.get(c.peer)?.cars.delete(c.key); c.dead = true; this.list(); }
  list() { this.traffic.ghosts = [...this.peers.values()].flatMap((p) => [...p.cars.values()]); }

  // ---------------------------------------------------------- what the others tell
  hear(m, p) {
    const now = this.now(), T = this.traffic; if (Array.isArray(m.take)) { const [what, id] = m.take; if (what === CAR) { const c = T.list.find((q) => q.id === id && !q.police); if (c) T.release(c); } else if (what === WRECK) this.lose?.(this.wrecks().find((v) => v.nid === id)); return; }
    let P = this.peers.get(p.id); if (!P) this.peers.set(p.id, (P = { cars: new Map(), q: -1 })); if (!Number.isInteger(m.q) || m.q <= P.q || !Array.isArray(m.c)) return; P.q = m.q; P.at = now; P.lead = !!m.lead; const seen = new Set();
    for (const l of m.c.slice(0, MOST)) {
      if (!Array.isArray(l) || l.length !== 12 || !l.every(Number.isFinite) || Math.abs(l[4]) > 2e4 || Math.abs(l[6]) > 2e4) continue; const [what, id, k, col, x, y, z, h, pitch, roll, v, lit] = l, cop = what === PATROL || what === UNIT, spec = cop ? FLEET[k] : T.kinds[k]?.spec, key = `${p.id}/${what}/${id}`; if (!spec || (this.gone.get(key) || 0) > now) continue; seen.add(key);
      let c = P.cars.get(key); if (!c) P.cars.set(key, (c = { ghost: true, peer: p.id, key, what, id, x, y, z, h, p: pitch, roll, legs: [], hl: spec.L / 2, hw: spec.W / 2, spec, kind: cop ? 0 : k, col: Math.abs(Math.round(col)), police: cop ? spec : null, stun: 0 })); c.v = Math.max(-60, Math.min(60, v)); c.speed = Math.abs(c.v); c.to = { x, y, z, h, p: pitch, roll, at: now }; c.brake = what === CAR && !!lit; c.lights = what === UNIT && !!lit;
    }
    for (const [key, c] of P.cars) if (!seen.has(key)) { c.dead = true; P.cars.delete(key); } this.list();
  }

  // ---------------------------------------------------------- every frame
  tick(dt) {
    const room = this.room(), T = this.traffic, now = this.now(); if (!room.active || !room.players.size) { if (this.peers.size || this.mates.size || !T.on) this.clear(); this.steps = T.steps; return; }
    if (T.steps !== this.steps) { this.steps = T.steps; this.moved = now; } const running = now - this.moved < 900; // false in a shop's work view, where the street stands still
    for (const [id, P] of this.peers) if (!room.players.has(id)) { for (const c of P.cars.values()) c.dead = true; this.peers.delete(id); this.list(); } else if (now - P.at > STALE && P.cars.size) { for (const c of P.cars.values()) c.dead = true; P.cars.clear(); P.lead = false; this.list(); } for (const [k, t] of this.gone) if (t < now) this.gone.delete(k);
    const me = room.api.state(), at = { x: me[1], z: me[3] }, poses = this.poses(), keep = new Set(); let boss = null, mine = false; if (!running) this.lead = false;
    for (const q of poses) {
      keep.add(q.id); const walk = !!(q.flags & 4), P = this.peers.get(q.id), d = Math.hypot(q.x - at.x, q.z - at.z); let o = this.mates.get(q.id); if (!o) this.mates.set(q.id, (o = {})); Object.assign(o, { x: q.x, y: q.y, z: q.z, h: q.h, speed: Math.abs(q.vf), spec: walk ? { L: 0.8, W: 0.8 } : this.spec(q.id), hide: this.indoors?.(q.id) }); if (d < FAR) mine = true;
      if (P?.lead && now - P.at < STALE && d < (this.lead ? NEAR : APART) && (!this.lead || q.id < room.id)) boss = q.id; // somebody close runs the traffic already
    }
    for (const id of this.mates.keys()) if (!keep.has(id)) this.mates.delete(id); T.mates = [...this.mates.values()].filter((o) => !o.hide && o.spec); this.lead = running && boss === null; T.on = running ? this.lead : T.on;
    const k = 1 - Math.exp(-dt * 9); for (const c of T.ghosts) { const s = Math.min(0.4, (now - c.to.at) / 1000), f = Math.sin(c.to.h) * c.v, g = Math.cos(c.to.h) * c.v, x = c.to.x + f * s, z = c.to.z + g * s; if (Math.hypot(x - c.x, z - c.z) > 12) { c.x = x; c.y = c.to.y; c.z = z; c.h = c.to.h; } c.x += f * dt; c.z += g * dt; c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.y += (c.to.y - c.y) * k; c.h += wrap(c.to.h - c.h) * k; c.p += (c.to.p - c.p) * k; c.roll += wrap(c.to.roll - c.roll) * k; }
    if ((this.t -= dt) > 0) return; this.t = EVERY; this.q = (this.q || 0) + 1; if (running) room.job({ a: 'road', q: this.q, lead: this.lead, c: mine ? this.lines() : [] }, -1, true);
  }
}
