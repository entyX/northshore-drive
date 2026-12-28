// Traffic laws, stars and the search for the player. Pure logic: no drawing, no police driving, so it can
// be tested without a browser. The game feeds it the player's state and the officers who could be watching.
//   const law = new Law({ world, roads, ground, events }); law.on = true (Driving mode)
//   law.tick(dt, player, officers, clock, traffic)      player: { x, y, z, h, speed, onFoot, stolen, car, wheelbase }
// It reports through events: offence { type, name, place, heat, stars }, stars { from, to },
// signal { limit } (pull over now), ticket { list }, busted { stolen }, escaped {}.
import { surface } from './data.js';
import { CTL } from './traffic.js';
import { yellow } from './lanes.js';

export const MPH = 2.23694, FULL = 4 / MPH; // slower than this counts as stopped, a little kinder than 3 mph
/** Offences: what the player reads, how much heat it adds, seconds before the same one counts again. */
export const OFFENCES = {
  speeding: ['Speeding', 1, 15], reckless: ['Speeding by 20 or more', 2, 15], red: ['Red light', 2, 4], stop: ['Ran a stop sign', 1, 4], yield: ['Failed to yield', 1, 12], wrongWay: ['Wrong way', 2, 12], offRoad: ['Driving off the road', 1, 15],
  assault: ['Assault', 2, 6], killed: ['Killed someone', 5, 1], copDown: ['Killed an officer', 8, 1], officer: ['Attacked an officer', 5, 5], runDown: ['Hit someone with a car', 4, 5], hitRun: ['Left the scene of a crash', 2, 10], theft: ['Car theft', 4, 0], alarm: ['Attempted car theft', 4, 0], shoplift: ['Shoplifting', 1, 1], dash: ['Left without paying', 1, 1], pickpocket: ['Pickpocketing', 1, 1], package: ['Package theft', 1, 1], bike: ['Bike theft', 2, 1], warrant: ['Wanted on a warrant', 4, 30], licence: ['No licence for this vehicle', 1, 90], impersonate: ['Driving a stolen emergency vehicle', 5, 60], escape: ['Escaped from jail', 5, 1], burglary: ['Burglary', 3, 1], robbery: ['Robbery', 4, 1], ram: ['Rammed a patrol car', 4, 6], flee: ['Failed to stop for police', 4, 1e9],
};
/** What police leave alone in the campaign, where only real crimes count. */
const MINOR = new Set(['speeding', 'reckless', 'red', 'stop', 'yield', 'wrongWay', 'offRoad']), HARSH = { theft: 4, alarm: 3 };
const LEVEL = [0, 1, 4, 9, 15, 23], HIDE = [0, 14, 22, 32, 45, 60], SIGHT = 150, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Bumping into somebody is an accident, not a crime: a bike, or a car below 25 mph. Hurting them badly still counts, through 'killed'. */
export const bump = (e) => !!e?.bike || (e?.speed ?? 99) < 11;
/** Seconds of being held, boxed in or stood over before the cuffs go on. A tackle alone is not enough. */
export const ARREST = 7;
export class Law {
  constructor({ world, roads, ground, events }) { this.w = world; this.roads = roads; this.ground = ground; this.events = events; this.on = false; this.crimes = false; this.clear(); for (const [n, f] of Object.entries({ theft: (e) => this.theft(e, 'theft'), alarm: (e) => this.theft(e, 'alarm'), collision: (e) => this.crash(e), enterCar: (e) => this.swap(e), punch: (e) => { if (e.hit === 'person') this.harm(e.cop ? 'officer' : 'assault', e); }, killed: (e) => this.harm(e.cop ? 'copDown' : 'killed', e), struck: (e) => { if (bump(e)) return; this.harm(e.cop ? 'officer' : 'runDown', e); }, keepCar: () => { this.calls = []; } })) events?.on(n, f); }
  clear() { const from = this.stars || 0; this.heat = 0; this.stars = 0; this.seen = false; this.unseen = 0; this.last = null; this.search = 0; this.list = []; this.cool = {}; this.timer = {}; this.track = this.turning = this.stood = this.junction = null; this.crashed = null; this.calls = []; this.pushed = 0; this.coming = 0; this.still = 0; this.signed = 0; this.told = null; this.ran = 0; this.boxed = 0; this.limit = null; if (from) this.events?.emit('stars', { from, to: 0 }); }

  // ---------------------------------------------------------- who can see the player
  /** Is the straight line between two points clear of buildings? */
  sight(ax, az, bx, bz) {
    const g = this.ground, d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 18), done = new Set(); for (let k = 0; k <= n; k++) for (const i of g.near(ax + ((bx - ax) * k) / (n || 1), az + ((bz - az) * k) / (n || 1))) { if (done.has(i)) continue; done.add(i); const r = this.w.buildings[i][6]; for (let p = 0, q = r.length - 2; p < r.length; q = p, p += 2) { const x1 = r[q] / 10, z1 = r[q + 1] / 10, x2 = r[p] / 10, z2 = r[p + 1] / 10, D = (bx - ax) * (z2 - z1) - (bz - az) * (x2 - x1); if (!D) continue; const s = ((x1 - ax) * (z2 - z1) - (z1 - az) * (x2 - x1)) / D, t = ((x1 - ax) * (bz - az) - (z1 - az) * (bx - ax)) / D; if (s > 0 && s < 1 && t >= 0 && t <= 1) return false; } } return true;
  }
  /** The nearest officer who can see the point, or null. */
  watcher(x, z, officers, range = SIGHT) { let best = null, bd = range; for (const o of officers) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd && (d < 12 || o.sky || this.sight(o.x, o.z, x, z))) { bd = d; best = o; } } return best; }

  // ---------------------------------------------------------- heat and stars
  commit(type, place = this.place, sure = false) {
    if (!this.on || this.crimes && MINOR.has(type) || this.cool[type] > 0 || !(sure || this.eye)) return false; const [name, heat, wait] = OFFENCES[type]; this.cool[type] = wait; this.heat += heat; this.list.push(name); this.spot(); this.rank();
    this.events?.emit('offence', { type, name, place, heat, x: this.p?.x, z: this.p?.z, stars: this.stars, text: place ? `${name}, ${place}` : name }); return true;
  }
  /** At least this many stars, as when a game is picked up again with the police still looking. */
  wake(stars) { if (!this.on || this.stars >= stars) return; this.heat = Math.max(this.heat, LEVEL[stars]); this.spot(); this.rank(); }
  rank() { let s = 0; while (s < 5 && this.heat >= LEVEL[s + 1]) s++; if (s > this.stars) { const from = this.stars; this.stars = s; this.events?.emit('stars', { from, to: s }); } }
  spot() { this.unseen = 0; if (this.p) this.last = { x: this.p.x, z: this.p.z }; }
  drop() { const from = this.stars; this.unseen = 0; if (from <= 1) { this.clear(); this.events?.emit('escaped', {}); return; } this.stars = from - 1; this.heat = LEVEL[this.stars]; this.events?.emit('stars', { from, to: this.stars }); }
  /** In the campaign crime.js sets `heed(type, event)`: it works out who saw a crime and when it is reported. `knows()` is how close an officer has to come to recognise the player, and `met()` hears that one did. */
  /** Hurting people. Someone always phones it in, only later when no officer saw it. */
  harm(type, e) { if (!this.on) return; if (this.crimes && this.heed && type !== 'officer' && type !== 'copDown') return this.heed(type, e); if (this.eye || type === 'officer' || type === 'copDown') this.commit(type, this.place, true); else if (!this.calls.some((c) => c.type === type)) this.calls.push({ t: type === 'runDown' ? 7 : 11, type, x: e?.x, z: e?.z }); }
  /** In the campaign (`crimes`) the police know about a stolen car at once, and come in force. */
  theft(e, type) { if (!this.on) return; const hot = type === 'theft' ? e?.car?.spec?.heat || 0 : 0; if (hot >= 6) { this.cool.impersonate = 0; this.commit(e.car.spec.siren ? 'impersonate' : 'theft', this.place, true); this.wake(Math.min(5, hot - 3)); } // it has a tracker, and somebody is always looking
    if (this.crimes && this.heed) return this.heed(type, e); if (this.crimes) { this.cool[type] = 0; this.commit(type, this.place, true); this.wake(HARSH[type]); return; } const seen = this.eye || type === 'alarm'; if (seen) { this.cool[type] = 0; this.commit(type, this.place, true); } else this.calls.push({ t: 25, type, x: e?.x ?? this.p?.x, z: e?.z ?? this.p?.z }); } // someone notices the empty space a little later
  crash({ speed, police, own = speed }) { if (!this.on || !this.p) return; if (police) { if (speed > 3) this.commit('ram', this.place, true); return; } if (own < speed * 0.8) this.pushed = 1.5; // hit by someone else, or a hard landing: not the player's crash, nor what they are pushed into
    if (own > 3 && !(this.pushed > 0) && !this.crashed) this.crashed = { x: this.p.x, z: this.p.z, t: 25, stood: 0, seen: !!this.eye }; }
  swap({ car }) { if (this.stars && car && car !== this.ride && !this.seen && this.unseen > 1.5) this.unseen += HIDE[this.stars] * 0.5; this.ride = car; } // a new car out of sight is hard to follow
  /** Radius of the area police are searching, for the map. 0 while they can see the player or no one is looking. */
  get area() { return this.stars && !this.seen && this.last ? (90 + 55 * this.stars) * (1 - (0.75 * Math.min(this.unseen, HIDE[this.stars])) / HIDE[this.stars]) : 0; }

  tick(dt, p, officers = [], clock = 0, traffic = null) {
    this.p = p; if (!this.on) return; for (const k in this.cool) this.cool[k] -= dt; const eye = this.watcher(p.x, p.z, officers, this.stars ? 190 : SIGHT); this.eye = eye;
    for (const c of this.calls) c.t -= dt; const due = this.calls.filter((c) => c.t <= 0); if (due.length) { this.calls = this.calls.filter((c) => c.t > 0); for (const c of due) { this.commit(c.type, 'reported by phone', true); this.unseen = HIDE[this.stars] * 0.4; if (!p.stolen && c.x !== undefined) this.last = { x: c.x, z: c.z }; } } this.pushed -= dt;
    if (!p.onFoot) this.drive(dt, p, clock, traffic); else this.track = null; if (this.crashed) this.leaving(dt, p); if (!this.stars) return;
    const sure = !!eye && (!this.crimes || !this.knows || Math.hypot(eye.x - p.x, eye.z - p.z) < this.knows()); this.seen = sure; if (sure) { this.unseen = 0; this.coming = 0; this.last = { x: p.x, z: p.z }; this.met?.(); } else if (this.coming > 0 && this.last && !officers.some((o) => Math.hypot(o.x - this.last.x, o.z - this.last.z) < 70)) this.coming -= dt; /* they are still on their way to where it was reported */ else { this.coming = 0; const out = !this.last || Math.hypot(p.x - this.last.x, p.z - this.last.z) > this.area; this.unseen += dt * (out ? 1 : 0.4); if (this.unseen > HIDE[this.stars]) { this.drop(); if (!this.stars) return; } }
    if (sure && p.speed > (p.onFoot ? 3 : 6)) this.ran += dt; /* running from police who can see it */ this.stopping(dt, p, officers);
  }
  caught(p) { const e = { stolen: !!p.stolen, stars: this.stars, ran: this.ran, onFoot: !!p.onFoot, types: Object.keys(OFFENCES).filter((k) => k !== 'warrant' && this.list.includes(OFFENCES[k][0])) }; this.clear(); this.events?.emit('busted', e); }
  /** Pulling over, tickets and arrests. `hands`: there are officers on foot (officers.js), and only they can catch a walker. */
  stopping(dt, p, officers) {
    let near = 1e9, close = 0; for (const o of officers) { const d = Math.hypot(o.x - p.x, o.z - p.z); near = Math.min(near, d); if (d < 11) close++; } const slow = p.speed < (p.onFoot ? 2 : 0.8);
    const foot = this.hands ? 0 : p.onFoot && this.seen && near < 17 ? (slow ? 1 : p.speed < 3 ? 0.7 : 0.4) : 0; // walking off from a patrol car beside you only delays the arrest; running has to lead somewhere cars cannot follow
    if (this.stars === 1 && !p.stolen) { // a traffic stop: stopping in time costs a ticket and nothing else
      if (!this.signed && this.seen && near < 45) { this.signed = 1e-6; this.events?.emit('signal', { limit: 25 }); } if (!this.signed) return; if (slow && near < 30) { this.still += dt; if (this.still > 2.5) { const list = [...new Set(this.list)]; this.clear(); this.events?.emit('ticket', { list }); } return; }
      this.still = 0; if (p.speed > 4 && this.eye) { this.signed += dt; if (this.signed > 25) this.commit('flee', this.place, true); } return;
    }
    if (slow && (this.hands && p.onFoot ? near < 3.5 && !p.down : close) || foot) { this.boxed += dt * (slow ? 1 : foot); if (this.boxed > ARREST) { this.caught(p); } } else this.boxed = Math.max(0, this.boxed - dt * (p.onFoot ? (p.down ? 0 : 0.35) : 2)); if (this.boxed > ARREST) { this.caught(p); }
  }
  /** Drives away from a crash without stopping first. */
  leaving(dt, p) { const c = this.crashed; c.t -= dt; if (this.eye) c.seen = true; if (p.speed < 0.8) c.stood += dt; if (c.stood > 1.5) this.crashed = null; else if (Math.hypot(p.x - c.x, p.z - c.z) > 60) { this.crashed = null; if (c.seen) this.commit('hitRun', this.place, true); } else if (c.t < 0) this.crashed = null; }

  // ---------------------------------------------------------- driving offences
  hold(k, on, dt, need) { const t = (this.timer[k] = on ? (this.timer[k] || 0) + dt : 0); return t > need; }
  drive(dt, p, clock, traffic) {
    if (p.speed < FULL) this.stood = { x: p.x, z: p.z }; const w = this.w, n = this.roads.nearest(p.x, p.z, 7, 1, p.y), e = n && w.edges[n.e], hw = e ? e[6] / 10 : 0, v = p.speed, mph = v * MPH; const on = !!e && n.d < hw + 1.5; this.place = on ? w.names[e[3]] || '' : '';
    this.follow(p, on ? n : null, e, clock, dt); if (!on) { this.limit = null; this.wrong = 0; this.hold('fast', false); this.hold('over', false); this.hold('wrong', false); const soft = surface(w, p.x, p.z) === 0 && (!e || n.d > hw + 3) && p.y - this.ground.height(p.x, p.z, p.y) < 1.5; if (this.hold('soft', soft && v > 4, dt, 2)) this.commit('offRoad', ''); return; } this.hold('soft', false);
    // speed: a new lower limit only counts after a few seconds, and guessed limits get a wider margin
    const lim = e[7] || 25; if (!this.limit || lim >= this.limit.v) this.limit = { v: lim, t: 0 }; else if ((this.limit.t += dt) > 5) this.limit = { v: lim, t: 0 }; const over = mph - this.limit.v - (e[8] & 8 ? 10 : 0); this.over = over;
    if (this.hold('fast', over >= 20, dt, 0.6)) this.commit('reckless'); else if (this.hold('over', over >= 10 && over < 20, dt, 3)) this.commit('speeding');
    // wrong way: against a one-way street, or well over the centre line away from junctions
    const p0 = w.nodes[e[0]], p1 = w.nodes[e[1]], end = Math.min(Math.hypot(p0[0] / 10 - p.x, p0[1] / 10 - p.z), Math.hypot(p1[0] / 10 - p.x, p1[1] / 10 - p.z)), along = Math.cos(p.h - n.h), left = (p.x - n.x) * Math.cos(p.h) - (p.z - n.z) * Math.sin(p.h), line = yellow(w, n.e), mid = (along > 0 ? -line[0] : line[1]) + 1.1; // left of the centre line, seen from the driver
    const bad = e[2] <= 5 && v > 3 && end > 18 && !(e[8] & 16) && (e[5] ? along < -0.6 : e[4] > 1 && Math.abs(along) > 0.85 && left > mid); this.wrong = bad ? 1 : 0; if (this.hold('wrong', bad, dt, e[5] ? 2 : 3.5)) this.commit('wrongWay');
    if (traffic?.list) for (const c of traffic.list) { const was = c.lawV ?? c.v; c.lawV = c.v; if (was - c.v > 6.5 * dt && was > 4 && v > 2 && c.blk && c.blk === traffic.player && Math.hypot(c.x - p.x, c.z - p.z) < 22 && Math.abs(Math.cos(c.h - p.h)) < 0.75) c.lawT = (c.lawT || 0) + dt; else c.lawT = 0; if (c.lawT > 0.35) { c.lawT = 0; this.commit('yield'); } }
  }
  /** Watches the approach to stop lines. Right on red after a full stop is legal in Washington. */
  follow(p, n, e, clock, dt) {
    const T = this.track; if (this.turning) { const q = this.turning; q.t -= dt; const d = turn(p.h - q.h); if (d < -0.9) this.turning = null; else if (q.t < 0 || Math.hypot(p.x - q.x, p.z - q.z) > 32) { this.turning = null; this.commit('red', q.place); } }
    if (!n || e[2] > 6) { this.track = null; return; } const dir = Math.cos(p.h - n.h) >= 0 ? 1 : -1, c = this.roads.control(n.e, dir); if (!c || Math.abs(Math.cos(p.h - n.h)) < 0.6) { if (!c) this.track = null; return; }
    const q = e[9], pts = q.length / 2; let rest = 0; const a = n.k / 2; if (dir > 0) { rest = Math.hypot(q[2 * a] / 10 - n.x, q[2 * a + 1] / 10 - n.z); for (let i = a + 1; i < pts; i++) rest += Math.hypot(q[2 * i] - q[2 * i - 2], q[2 * i + 1] - q[2 * i - 1]) / 10; } else { rest = Math.hypot(q[2 * a - 2] / 10 - n.x, q[2 * a - 1] / 10 - n.z); for (let i = a - 1; i > 0; i--) rest += Math.hypot(q[2 * i] - q[2 * i - 2], q[2 * i + 1] - q[2 * i - 1]) / 10; }
    rest -= c.back; const id = n.e * 2 + (dir > 0 ? 1 : 0); // metres from the middle of the car to the stop line
    if (!T || T.id !== id) { this.track = { id, rest, crossed: rest < 0, legal: rest < (p.half || 2.3) }; return; } // already past the line when first seen: nobody can say how it got there
    if (rest > 3) T.crossed = false; const nose = rest - (p.half || 2.3); if (nose > 0) T.legal = false; else if (T.rest - (p.half || 2.3) > 0) T.legal = c.kind === CTL.SIGNAL && this.roads.phase(c.j, c.phase, clock) !== 0; // entering on yellow is legal, however slowly the rest of the car follows
    if (!T.crossed && T.rest >= -0.5 && rest < -0.5 && p.speed > 0.5) { T.crossed = true; const stopped = this.stood && Math.hypot(p.x - this.stood.x, p.z - this.stood.z) < 16, place = this.w.names[e[3]] || '';
      if (c.kind === CTL.SIGNAL) { const was = this.junction; this.junction = { j: c.j, t: clock }; if (was && was.j === c.j && clock - was.t < 14) { T.rest = rest; return; } // wide junctions have inner lines that do not count twice
        if (!T.legal && this.roads.phase(c.j, c.phase, clock) === 0 && this.roads.phase(c.j, c.phase, clock - 0.6) === 0) { if (stopped) this.turning = { h: p.h, x: p.x, z: p.z, t: 9, place }; else this.commit('red', place); } }
      else if ((c.kind === CTL.STOP || c.kind === CTL.ALLWAY) && !stopped) this.commit('stop', place); }
    T.rest = rest;
  }
}
