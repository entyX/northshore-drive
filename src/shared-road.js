/**
 * Traffic and police that everybody in a shared game sees. Of the players near each other one runs the traffic; the others show those cars.
 * Police are run by the player they are after, and shown to everybody. When several players are wanted, each police car goes after the closest one. Whatever a player stops telling about is taken away, so nothing is left behind.
 */
import { FLEET } from './police.js';
const NEAR = 260, APART = 340, FAR = 900, STALE = 1500, EVERY = 0.1, MOST = 110, r2 = (v) => Math.round((v || 0) * 100) / 100, r3 = (v) => Math.round((v || 0) * 1000) / 1000, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const CAR = 0, PATROL = 1, UNIT = 2, FIRST = [0, 2, 3];

export class SharedRoad {
  /** g: { room(), traffic, police(), poses() -> [{ id, x, y, z, h, vf, flags }], spec(id), clock: { get(), set(t) }, now }. Cars left standing come from shared-life.js, as `extra`. */
  constructor(g) { Object.assign(this, { now: () => performance.now() }, g); this.peers = new Map(); this.mates = new Map(); this.gone = new Map(); this.t = 0; this.steps = -1; this.moved = -1e9; this.lead = true; this.nid = 0; this.extra = []; this.limbo = []; this.left = []; this.passed = []; this.traffic.ghosts = []; this.traffic.mates = []; this.traffic.taken = (c) => this.take(c); }
  /** Back to playing alone. */
  clear() { this.peers.clear(); this.mates.clear(); this.gone.clear(); this.limbo = []; this.passed = []; this.traffic.foci = null; this.list(); this.traffic.mates = []; this.traffic.on = true; this.lead = true; }

  // ---------------------------------------------------------- what this player tells
  /** One line of numbers for each car: [what, id, kind, colour, x, y, z, h, pitch, roll, speed, lit]. */
  lines() {
    const T = this.traffic, out = []; for (const c of T.list) out.push(c.police ? [PATROL, c.id, FLEET.indexOf(c.police), 0, r2(c.x), r2(c.y), r2(c.z), r3(c.h), r3(c.p), 0, r2(c.v), 0] : [CAR, c.id, c.kind, c.col, r2(c.x), r2(c.y), r2(c.z), r3(c.h), r3(c.p), 0, r2(c.stun > 0 ? 0 : c.v), c.brake ? 1 : 0]);
    for (const u of this.police()?.units || []) out.push(this.unit(u));
    return out.filter((l) => l.every(Number.isFinite)).sort((a, b) => FIRST[b[0]] - FIRST[a[0]]).slice(0, MOST); // police go first, so a busy street never pushes them out
  }
  unit(u) { const s = u.sim; return [UNIT, u.id, Math.max(0, FLEET.indexOf(s.spec)), 0, r2(s.x), r2(s.y), r2(s.z), r3(s.h), r3(s.pitch), r3(s.roll), r2(s.vf), u.lights ? 1 : 0]; }
  /** Hands police cars to a wanted friend they are clearly closer to, so one chase of two players splits up when they do. Once this player is caught or has got away, all that are near go on to the friend. */
  share() {
    const P = this.police(), room = this.room(), now = this.now(), me = room.api.state(), others = [...this.mates.values()].filter((o) => o.stars && !o.hide); if (!P?.law || !others.length) return; const free = !P.law.stars;
    for (const u of [...P.units]) {
      if (u.crew || u.mode === 'down' || u.mode === 'block' || !free && now - (u.since ?? -1e9) < 4000) continue; const s = u.sim; let to = null, bd = free ? NEAR : Math.min(NEAR, Math.hypot(s.x - me[1], s.z - me[3]) * 0.6 - 8); for (const o of others) { const d = Math.hypot(s.x - o.x, s.z - o.z); if (d < bd) { bd = d; to = o; } } if (!to) continue;
      const l = this.unit(u), c = this.ghost(room.id, `own/${UNIT}/${u.id}`, l, now); P.units = P.units.filter((q) => q !== u); room.job({ a: 'road', cop: l }, to.id); if (c) { c.lights = !!u.lights; this.passed.push({ c, to: to.id, until: now + 900 }); }
    } this.list();
  }
  /** A friend's car was hit here: it is this player's from now on. */
  take(c) { this.gone.set(c.key, this.now() + 4000); this.drop(c); this.room().job({ a: 'road', take: [c.what, c.id] }, c.peer); }
  drop(c) { if (c.prop) return this.shed?.(c); this.peers.get(c.peer)?.cars.delete(c.key); c.dead = true; this.list(); }
  list() { this.traffic.ghosts = [...[...this.peers.values()].flatMap((p) => [...p.cars.values()]), ...this.limbo, ...this.passed.map((q) => q.c), ...this.extra]; }
  /** Somebody who ran the traffic has gone. Their cars stay for whoever runs it next. */
  leave(P) { for (const c of P.cars.values()) if (c.what === UNIT || !P.lead) c.dead = true; else this.left.push(c); P.cars.clear(); P.lead = false; }
  /** Cars without anybody to run them drive on here, if this player runs the traffic. */
  settle() { const T = this.traffic; for (const c of this.left) { if (this.lead && T.adopt && T.list.length < MOST - 20 && !T.list.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 4)) T.adopt(c); c.dead = true; } this.left = []; }
  /** Another player runs the traffic from now on and gets these cars. They stay in the picture here until the first word from there. */
  give(to) { const l = this.lines().filter((q) => q[0] !== UNIT), now = this.now(); if (!l.length) return; this.room().job({ a: 'road', heir: l }, to); this.limbo = l.map((q) => this.ghost(this.room().id, `own/${q[0]}/${q[1]}`, q, now)).filter(Boolean); this.limboAt = now + 600; this.list(); }
  /** A line of numbers as a car to show, or null when it makes no sense. */
  ghost(peer, key, l, now) {
    if (!Array.isArray(l) || l.length !== 12 || !l.every(Number.isFinite) || Math.abs(l[4]) > 2e4 || Math.abs(l[6]) > 2e4) return null; const [what, id, k, col, x, y, z, h, pitch, roll, v] = l, cop = what === PATROL || what === UNIT, spec = cop ? FLEET[k] : what === CAR ? this.traffic.kinds[k]?.spec : null; if (!spec) return null;
    return { ghost: true, peer, key, what, id, x, y, z, h, p: pitch, roll, legs: [], hl: spec.L / 2, hw: spec.W / 2, spec, kind: cop ? 0 : k, col: Math.abs(Math.round(col)), police: cop ? spec : null, stun: 0, v: Math.max(-60, Math.min(60, v)), speed: Math.abs(v), to: { x, y, z, h, p: pitch, roll, at: now } };
  }

  // ---------------------------------------------------------- what the others tell
  hear(m, p) {
    const now = this.now(), T = this.traffic; if (Array.isArray(m.take)) { const [what, id] = m.take; if (what === CAR) { const c = T.list.find((q) => q.id === id && !q.police); if (c) T.release(c); } else this.lose?.(id); return; }
    if (Array.isArray(m.heir)) { for (const l of m.heir.slice(0, MOST)) { const c = this.ghost(p.id, '', l, now); if (c && c.what !== UNIT) this.left.push(c); } return; }
    if (m.cop) { const c = this.ghost(p.id, '', m.cop, now), P = this.police(); if (P?.add && c?.what === UNIT && P.units.length < 10) { const u = P.add(c.x, c.z, c.h, P.law.stars ? 'pursue' : 'return', c.spec, c.v, c.y); u.since = now; u.lights = !!P.law.stars; } return; }
    let P = this.peers.get(p.id); if (!P) this.peers.set(p.id, (P = { cars: new Map(), q: -1 })); if (!Number.isInteger(m.q) || m.q <= P.q || !Array.isArray(m.c)) return; P.q = m.q; P.at = now; P.stars = [1, 2, 3, 4, 5].includes(m.w) ? m.w : 0; P.lead = !!m.lead; if (p.id === 0 && Number.isFinite(m.t)) this.clock?.set(m.t); if (P.lead && this.limbo.length) { this.limbo = []; } const seen = new Set();
    for (const l of m.c.slice(0, MOST)) {
      const key = Array.isArray(l) && `${p.id}/${l[0]}/${l[1]}`; if (!key || (this.gone.get(key) || 0) > now) continue; const n = this.ghost(p.id, key, l, now); if (!n) continue; seen.add(key); const [what, , , , x, y, z, h, pitch, roll, v, lit] = l;
      let c = P.cars.get(key); if (!c) { P.cars.set(key, (c = n)); if (what === UNIT) { const i = this.passed.findIndex((q) => q.to === p.id); if (i >= 0) this.passed.splice(i, 1); } } c.v = Math.max(-60, Math.min(60, v)); c.speed = Math.abs(c.v); c.to = { x, y, z, h, p: pitch, roll, at: now }; c.brake = what === CAR && !!lit; c.lights = what === UNIT && !!lit;
    }
    for (const [key, c] of P.cars) if (!seen.has(key)) { c.dead = true; P.cars.delete(key); } this.list();
  }

  // ---------------------------------------------------------- every frame
  tick(dt) {
    const room = this.room(), T = this.traffic, now = this.now(); if (!room.active || !room.players.size) { if (this.peers.size || this.mates.size || !T.on) { for (const P of this.peers.values()) this.leave(P); this.clear(); this.settle(); } this.steps = T.steps; return; }
    if (T.steps !== this.steps) { this.steps = T.steps; this.moved = now; } const running = now - this.moved < 900; // false in a shop's work view, where the street stands still
    for (const [id, P] of this.peers) if (!room.players.has(id)) { this.leave(P); this.peers.delete(id); this.list(); } else if (now - P.at > STALE && P.cars.size) { this.leave(P); this.list(); } for (const [k, t] of this.gone) if (t < now) this.gone.delete(k);
    const me = room.api.state(), at = { x: me[1], z: me[3] }, poses = this.poses(), keep = new Set(); let boss = null, mine = false; if (!running) this.lead = false;
    for (const q of poses) {
      keep.add(q.id); const walk = !!(q.flags & 4), P = this.peers.get(q.id), d = Math.hypot(q.x - at.x, q.z - at.z); let o = this.mates.get(q.id); if (!o) this.mates.set(q.id, (o = {})); Object.assign(o, { id: q.id, name: q.name, stars: P && now - P.at < STALE ? P.stars || 0 : 0, x: q.x, y: q.y, z: q.z, h: q.h, speed: Math.abs(q.vf), v: q.vf, vl: q.vl || 0, r: 0, walk, down: !!(q.flags & 1 << 16), spec: walk ? { L: 0.8, W: 0.8 } : this.spec(q.id), hide: this.indoors?.(q.id) }); if (d < FAR) mine = true;
      if (P?.lead && now - P.at < STALE && d < (this.lead ? NEAR : APART) && (!this.lead || q.id < room.id)) boss = q.id; // somebody close runs the traffic already
    }
    for (const id of this.mates.keys()) if (!keep.has(id)) this.mates.delete(id); T.mates = [...this.mates.values()].filter((o) => !o.hide && o.spec); const was = this.lead; this.lead = running && boss === null; if (was && running && !this.lead) this.give(boss); T.on = running ? this.lead : T.on; T.foci = this.lead ? T.mates.filter((o) => Math.hypot(o.x - at.x, o.z - at.z) < APART) : null;
    if (this.limbo.length && now > this.limboAt) { this.limbo = []; this.list(); } if (this.passed.some((q) => q.until < now)) { this.passed = this.passed.filter((q) => q.until >= now); this.list(); } if (running) this.settle();
    const k = 1 - Math.exp(-dt * 9); for (const c of T.ghosts) { const s = Math.min(0.4, (now - c.to.at) / 1000), f = Math.sin(c.to.h) * c.v, g = Math.cos(c.to.h) * c.v, x = c.to.x + f * s, z = c.to.z + g * s; if (Math.hypot(x - c.x, z - c.z) > 12) { c.x = x; c.y = c.to.y; c.z = z; c.h = c.to.h; } c.x += f * dt; c.z += g * dt; c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.y += (c.to.y - c.y) * k; c.h += wrap(c.to.h - c.h) * k; c.p += (c.to.p - c.p) * k; c.roll += wrap(c.to.roll - c.roll) * k; }
    if ((this.t -= dt) > 0) return; this.t = EVERY; this.q = (this.q || 0) + 1; if (running && this.q % 5 === 0) this.share(); if (running) room.job({ a: 'road', q: this.q, lead: this.lead, w: this.police()?.law?.stars || 0, ...(room.id === 0 && this.clock ? { t: this.clock.get() } : {}), c: mine ? this.lines() : [] }, -1, true);
  }
}
