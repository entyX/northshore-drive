/**
 * Everything in the street besides traffic that friends have to see alike: people and officers on foot, cars left standing or wrecked,
 * dropped bikes, dents, and signs and benches that were knocked over. Each thing is run by one player and only shown by the others.
 * Who hits something of somebody else's sees it at once and tells its owner, who decides what comes of it. shared-road.js does the traffic.
 */
import { CLIPS } from './rig.js';
import { BIKES } from './bikeshapes.js';
import { ALL_CARS } from './cars.js';
import { uniform } from './uniform.js';
const NEAR = 230, FAR = 420, STALE = 1500, EVERY = 0.1, PROP = 3, hyp = Math.hypot, r2 = (v) => Math.round((v || 0) * 100) / 100, r3 = (v) => Math.round((v || 0) * 1000) / 1000;
const KIND = ['walk', 'bike', 'sit', 'stand'], RIDES = Object.keys(BIKES), MOVES = Object.keys(CLIPS), SPECS = new Map(ALL_CARS.map((c) => [c.id, c]));
const JOG = 1, RAIN = 2, SAT = 4, STOOD = 8, RODE = 16, TALK = 32, COP = 64, POST = 128, CROSS = 256, WAIT = 512, DOWN = 1024, BUSY = 2048; // then kind << 12, ride << 14, move << 18 and its side << 23
const nums = (l, n, most = 2e4) => Array.isArray(l) && l.length === n && l.every((v) => Number.isFinite(v) && Math.abs(v) <= most), list = (l, most) => (Array.isArray(l) ? l.slice(0, most) : []), hex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

export class SharedLife {
  /** g: { room(), road, people, fleet, furniture, cycles, player, impact(), seen: friends' cars and figures by id, blow(id, b) } */
  constructor(g) {
    Object.assign(this, { now: () => performance.now(), seen: new Map() }, g); this.peers = new Map(); this.known = new Set(); this.orphans = []; this.fell = []; this.dressed = new Set(); this.t = this.q = this.look = 0; this.epoch = 1; this.on = false; const P = this.people, F = this.furniture;
    Object.assign(P.shared = {}, { fell: (p, v, hits) => this.on && this.fell.push([p.id, v.map(r2), hits.map((h) => h.map(r2))]), struck: (p, m) => this.say({ hit: { id: p.rid, ...m } }, p.peer), mate: (id, p, dx, dz) => this.blow?.(id, { v: [dx * 2.2, 1, dz * 2.2], hit: [2, dx * 18, 4, dz * 18], down: Math.random() < 0.3 }), leaving: () => this.leave() });
    F?.on((o) => { if (this.on && !this.deaf && o.broken) this.say({ broke: [this.fallen(o)] }); }); if (this.cycles) this.cycles.told = (o) => { if (this.on && !this.deaf) this.say({ broke: [this.fallen(o)] }); };
    this.road.shed = (c) => this.forget(c); this.road.lose = (id) => { const v = this.fleet?.list.find((q) => q.nid === id); if (v && !v.keepsake && v !== this.player.car) this.fleet.remove(v); }; if (this.fleet) this.fleet.guests = () => this.guests();
  }
  say(m, to = -1, skip = false) { this.room().job({ a: 'life', ...m }, to, skip); }
  peer(id) { let q = this.peers.get(id); if (!q) this.peers.set(id, (q = { ghosts: new Map(), props: new Map(), bikes: new Map(), bends: new Map(), stalls: new Set(), at: this.now(), qp: -1, qc: -1 })); return q; }
  get me() { const s = this.room().api.state(); return { x: s[1], z: s[3] }; }
  /** Is this player the one closest to a spot, leaving out player `not`? */
  closest(x, z, not) { const m = this.me, d = hyp(m.x - x, m.z - z), my = this.room().id; for (const [id, o] of this.road.mates) if (id !== not && !o.hide) { const e = hyp(o.x - x, o.z - z); if (e < d || e === d && id < my) return false; } return true; }

  // ---------------------------------------------------------- people
  /** One person as numbers: [id, looks, x, y, z, heading, speed, bits, how far into a move, crossing: street, which]. */
  person(p) {
    const a = p.as || {}, c = p.cross || p.ask; let e = -1, k = -1; if (c) for (const I of [p.I, p.to?.I]) if (I && (k = I.cross.indexOf(c)) >= 0) { e = I.i; break; } const m = p.clip ? MOVES.indexOf(p.clip.name) + 1 : 0;
    const bits = (a.jog && JOG) | (a.rain && RAIN) | (a.seated && SAT) | (a.stand && STOOD) | (a.bike && RODE) | (p.talk && TALK) | (p.cop && COP) | (p.post && POST) | (p.onRoad && CROSS) | (p.waits && WAIT) | (p.fall && !p.fall.rising && DOWN) | ((p.flee > 0 || p.watch > 0) && BUSY) | KIND.indexOf(p.kind) << 12 | (RIDES.indexOf(p.ride) + 1) << 14 | m << 18 | (p.clip?.side > 0 ? 1 << 23 : 0);
    return [p.id, p.cop ? p.cop.unit.id : p.tag, r2(p.x), r2(p.y), r2(p.z), r2(p.h), r2(p.v), bits, p.clip ? r2(p.clip.t) : 0, e, k];
  }
  folk(eyes = this.people.eyes) { return this.people.list.filter((p) => !p.ghost && !p.gone && eyes.some((o) => hyp(o.x - p.x, o.z - p.z) < NEAR)).slice(0, 220).map((p) => this.person(p)).filter((l) => l.every(Number.isFinite)); }
  /** Shows somebody else's person, or moves them on. */
  show(q, id, l, fresh) {
    if (!nums(l, 11, 2 ** 25)) return null; const [rid, tag, x, y, z, h, v, b, t, e, k] = l, P = this.people; let p = q.ghosts.get(rid); const m = this.me; if (Math.abs(x) > 2e4 || Math.abs(z) > 2e4 || hyp(x - m.x, z - m.z) > NEAR + 40) return null;
    const kind = KIND[(b >> 12) & 3], ride = RIDES[((b >> 14) & 15) - 1] || null, move = MOVES[((b >> 18) & 31) - 1]; if (kind === 'bike' && !ride) return null;
    if (!p || p.gone) { p = P.add({ ghost: true, peer: id, rid, x, y, z, h, kind, ride, tag, pace: b & JOG ? 2.8 : 1.3, rest: 1e9, held: 0, as: { bike: !!(b & RODE), jog: !!(b & JOG), seated: !!(b & SAT), stand: !!(b & STOOD), rain: !!(b & RAIN) } }); if (b & COP) p.wear = uniform(Math.abs(Math.round(tag))); q.ghosts.set(rid, p); }
    p.kind = kind; p.ride = ride; p.talk = !!(b & TALK); p.cop = b & COP ? { ghost: true } : null; p.posted = !!(b & POST); p.net = { x, y, z, h, v: Math.max(0, Math.min(14, v)), down: !!(b & DOWN), at: P.clock, on: !!(b & CROSS), wait: !!(b & WAIT), busy: !!(b & BUSY) }; p.crossAt = e >= 0 && b & (CROSS | WAIT) && P.net.w.edges[e]?.[2] >= 10 ? P.net.info(e).cross[k] : null;
    if (move && !p.clip && !p.fall && !fresh && (p.did !== move || t < p.clipAt)) p.clip = { name: move, t, side: b & 1 << 23 ? 1 : -1 }; p.did = move; p.clipAt = t; return p;
  }
  hide(p) { if (p.gone) return; p.gone = true; this.people.falls?.drop(p.fall); this.people.list = this.people.list.filter((o) => o !== p); }
  /** Whoever goes away leaves the people near a friend to that friend, so nobody vanishes in front of them. */
  leave() { const at = this.people.last; if (!this.on || !at) return; const by = new Map(); for (const p of this.people.list) { if (p.ghost || p.gone || p.cop || p.post) continue; let best = null, bd = NEAR; for (const o of this.people.eyes) { const d = hyp(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o.id; } } if (best !== null) (by.get(best) || by.set(best, []).get(best)).push(this.person(p)); } for (const [id, l] of by) this.say({ heir: l }, id); }
  inherit(p) { if (p.gone || p.cop || p.posted) return this.hide(p); this.orphans.push(p); }

  // ---------------------------------------------------------- cars left standing, bikes, dents
  moved(v) { if (v.depot && !(v.alarm > 0) && !v.bends?.length) return false; if (!v.stall || !v.locked || v.alarm > 0 || v.bends?.length) return true; const s = this.fleet.byStall.get(v.stall); return !s || hyp(s[0] / 10 - v.sim.x, s[1] / 10 - v.sim.z) > 0.3; }
  things() {
    const c = [], s = [], b = [], eyes = [...this.road.mates.values()], close = (x, z) => eyes.some((o) => hyp(o.x - x, o.z - z) < FAR), mine = this.player.driving ? this.player.car : null;
    for (const v of this.fleet?.list || []) { if (v !== mine && (v.bay ? hyp(v.sim.x - v.bay.x, v.sim.z - v.bay.z) < 1 && !v.bends?.length : !this.moved(v))) continue; if (v.stall) s.push(v.stall); else if (v.bay) s.push(v.bay.key); else if (v.dep) s.push(v.dep); const q = v.sim; if (v === mine || !close(q.x, q.z)) continue; v.nid ??= ++this.road.nid; c.push([v.nid, v.spec.id, v.color, r2(q.x), r2(q.y), r2(q.z), r3(q.h), r3(q.pitch), r3(q.roll), r2(q.vf), (v.locked ? 1 : 0) | (v.alarm > 0 ? 2 : 0) | (v.keepsake || v.company || v.towedBy ? 4 : 0), v.stall || '']); this.bends(v, `${PROP}/${v.nid}`); }
    if (mine) this.bends(mine, 'me'); for (const u of this.road.police()?.units || []) this.bends(u, `2/${u.id}`); for (const q of this.cycles?.rides || []) if (!q.rider && close(q.x, q.z)) b.push([(q.nid ??= ++this.road.nid), q.kind, q.paint, r2(q.x), r2(q.y), r2(q.z), r3(q.h), r3(q.tilt), r3(q.pitch), q.q ? q.q.map(r3) : 0]); return { c: c.slice(0, 40), s: s.slice(0, 60), b: b.slice(0, 20) };
  }
  /** Tells the dents of a car when there are new ones, or somebody new, or it changed hands. */
  bends(v, key) { const n = v.bends?.length || 0, was = `${key}:${n}:${this.epoch}`; if (v.told === was) return; if (n || key === 'me' || v.told) this.say({ bent: [key, v.bends || []] }); v.told = was; }
  hearThings(q, id, m) {
    const now = this.now(), seen = new Set(); for (const l of list(m.c, 40)) {
      if (!Array.isArray(l) || l.length !== 12) continue; const [nid, sid, color, x, y, z, h, pitch, roll, v, bits, stall] = l, spec = SPECS.get(sid); if (!spec || !hex(color) || !nums([nid, x, y, z, h, pitch, roll, v, bits], 9, 1e6) || Math.abs(x) > 2e4 || Math.abs(z) > 2e4) continue; const key = `${id}/${PROP}/${nid}`; if ((this.road.gone.get(key) || 0) > now) continue; seen.add(key); let c = q.props.get(key);
      if (!c) { c = { ghost: true, prop: true, peer: id, key, what: PROP, id: nid, x, y, z, h, p: pitch, roll, legs: [], hl: spec.L / 2, hw: spec.W / 2, spec, kind: 0, col: 0, color, stun: 0 }; c.sim = c; q.props.set(key, c); } c.v = Math.max(-60, Math.min(60, v)); c.vf = c.v; c.speed = Math.abs(c.v); c.net = c.to = { x, y, z, h, p: pitch, roll, at: now }; c.locked = !!(bits & 1); c.alarm = bits & 2 ? 1 : 0; c.kept = !!(bits & 4); c.stall = typeof stall === 'string' && this.fleet.byStall.has(stall) ? stall : null;
    }
    for (const [key, c] of q.props) if (!seen.has(key)) { this.forget(c); q.props.delete(key); } q.stalls = new Set(list(m.s, 60).filter((k) => typeof k === 'string' && (this.fleet?.byStall.has(k) || /^(bay|dep)\d+\/\d+$/.test(k)))); this.stalls(); this.spread();
    const here = new Set(); for (const l of list(m.b, 20)) { if (!Array.isArray(l) || !BIKES[l[1]] || !hex(l[2]) || !nums([l[0], ...l.slice(3, 9)], 7, 1e6)) continue; const [nid, kind, paint, x, y, z, h, tilt, pitch, t] = l; if ((this.road.gone.get(`${id}/b/${nid}`) || 0) > now) continue; here.add(nid); let o = q.bikes.get(nid); if (!o) q.bikes.set(nid, (o = this.cycles.guest(kind, paint))); Object.assign(o, { x, y, z, h, tilt, pitch, q: nums(t, 4, 1.01) ? t : null }); this.cycles.pose(o); } for (const [k, o] of q.bikes) if (!here.has(k)) { this.cycles.farewell(o); q.bikes.delete(k); }
  }
  /** Parking stalls whose car a friend has moved or driven away are empty here too. */
  stalls() { const F = this.fleet; if (!F) return; const want = new Set(); for (const q of this.peers.values()) for (const k of q.stalls) want.add(k); F.loaned = new Set([...want].filter((k) => /^(bay|dep)/.test(k))); for (const k of F.loaned) want.delete(k); for (const k of want) if (!F.lent.has(k)) { const v = F.list.find((o) => o.stall === k); if (v && (v === this.player.car || !v.locked)) continue; if (v) F.remove(v); F.lent.add(k); F.hide(k); } for (const k of [...F.lent]) if (!want.has(k)) { F.lent.delete(k); if (!F.list.some((o) => o.stall === k)) F.giveBack(k); } }
  spread() { this.road.extra = [...this.peers.values()].flatMap((q) => [...q.props.values()]); this.road.list(); }
  /** A friend's car is not here any more, or belongs to this player now. */
  forget(c) { if (c.solid) this.fleet.unpark(c); c.dead = true; const q = this.peers.get(c.peer); if (q?.props.get(c.key) === c) { q.props.delete(c.key); this.spread(); } }
  /** Cars of friends that stand still are solid; the bent ones have a body of their own. */
  *guests() { const o = this.fleet.o; for (const c of this.road.extra) { if (c.vis) continue; if (c.wasAt !== `${c.x},${c.y},${c.z},${c.h},${c.p},${c.roll}`) { c.wasAt = `${c.x},${c.y},${c.z},${c.h},${c.p},${c.roll}`; o.rotation.order = 'YXZ'; o.position.set(c.x, c.y, c.z); o.rotation.set(-c.p, c.h, -c.roll); o.updateMatrix(); c.m = Float32Array.from(o.matrix.elements); } yield { spec: c.spec, m: c.m, c: (c.rgb ||= this.fleet.tint(c.color)) }; } }
  dress() {
    const I = this.impact?.(), F = this.fleet, m = this.me; if (!F) return; const alive = new Set(this.road.traffic.ghosts); for (const c of this.dressed) if (c.dead || !alive.has(c)) { F.unmodel(c.vis); c.vis = c.crumple = null; this.dressed.delete(c); }
    for (const c of this.road.extra) { const still = c.speed < 0.05 && hyp(c.x - c.to.x, c.z - c.to.z) < 0.02; if (still && !c.solid) F.park(c); else if (!still && c.solid) F.unpark(c); } if (!I) return;
    const fold = (o, vis, spec, l) => { if (l.length < (o.nb || 0)) { o.crumple?.reset(vis); o.peeled = null; o.nb = 0; } while ((o.nb || 0) < l.length) { I.fold(o, vis, spec, l[o.nb || 0]); o.nb = (o.nb || 0) + 1; } };
    for (const [id, q] of this.peers) { if (!q.bends.size) continue; const f = this.seen.get(id), p = this.room().players.get(id), l = q.bends.get('me'); if (l && f?.vis && p) { if (f.bentOn !== f.vis) { f.bentOn = f.vis; f.nb = 0; } fold(f, f.vis, p.spec, l); } }
    for (const c of alive) { const l = c.what > 1 && this.peers.get(c.peer)?.bends.get(`${c.what}/${c.id}`); if (!l?.length) continue; if (!c.vis) { if (hyp(c.x - m.x, c.z - m.z) > 160) continue; c.vis = F.model(c.spec, c.color || '#f4f5f3'); c.nb = 0; this.dressed.add(c); } fold(c, c.vis, c.spec, l); const r = c.vis.root; r.position.set(c.x, c.y, c.z); r.rotation.order = 'YXZ'; r.rotation.set(-c.p, c.h, -c.roll); }
  }
  /** A car this player now runs keeps what happened to it. */
  hand(c, v) { const l = this.peers.get(c.peer)?.bends.get(`${c.what}/${c.id}`); if (c.stall) v.stall = c.stall; if (!l?.length || !this.impact?.()) return; v.bends = [...l]; for (const b of l) this.impact().fold(v, v.vis, v.spec, b); }
  /** Something a friend left, with this player right beside it and the friend gone on: it can be used from now on. */
  claim() {
    const P = this.player, W = P.body; if (!P.walking || !this.fleet) return; const left = (id, x, z) => { const o = this.road.mates.get(id); return !o || o.hide || hyp(o.x - x, o.z - z) > 7; };
    for (const c of this.road.extra) { if (c.kept || !c.solid || hyp(c.x - W.x, c.z - W.z) > 4.5 || !left(c.peer, c.x, c.z)) continue; const { x, y, z, h, locked } = c; this.road.take(c); const v = this.fleet.add(c.spec, c.color, x, z, h, { y, locked, stall: c.stall }); this.hand(c, v); return; }
    for (const [id, q] of this.peers) for (const [nid, o] of q.bikes) { if (hyp(o.x - W.x, o.z - W.z) > 1.8 || !left(id, o.x, o.z)) continue; this.cycles.farewell(o); q.bikes.delete(nid); this.road.gone.set(`${id}/b/${nid}`, this.now() + 4000); const r = this.cycles.make(o.kind, o.paint, o); Object.assign(r, { tilt: o.tilt, pitch: o.pitch, q: o.q, kept: true }); this.cycles.pose(r); this.say({ bike: nid }, id); return; }
  }

  // ---------------------------------------------------------- signs, benches and lamps
  fallen(o, still) { return [`${o.kind}${o.id}`, r2(o.x), r2(o.z), ...(still || !o.push ? [0, 0] : o.push.map(r2))]; }
  tellFallen(id) { const l = [...this.furniture?.fallen.values() || []].map((o) => this.fallen(o, true)); for (let i = 0; i < l.length; i += 100) this.say({ broke: l.slice(i, i + 100) }, id); }
  topple(l) {
    const F = this.furniture, m = this.me; if (!F) return; this.deaf = true; try { for (const e of list(l, 100)) { if (!Array.isArray(e) || typeof e[0] !== 'string' || !nums(e.slice(1), 4)) continue; const o = F.items.get(e[0]), [, x, z, vx, vz] = e; if (!o || o.broken || o.breakAt > 100 || hyp(o.x - x, o.z - z) > 1) continue; if (o.kind === 'cycle') { this.cycles?.gone(o.slot); if (this.cycles) this.cycles.at = null; continue; }
      const s = hyp(vx, vz), k = Math.min(40, Math.max(s, o.breakAt + 0.5)), v = s ? [(vx / s) * k, (vz / s) * k] : [k, 0], I = this.impact?.(); if (s && I && hyp(x - m.x, z - m.z) < 120) I.topple(o, v); else F.strike(o, v[0], v[1], 900); } } finally { this.deaf = false; }
  }

  // ---------------------------------------------------------- messages
  hear(m, p) {
    if (!this.room().active) return; this.on = true; const id = p.id, q = this.peer(id), P = this.people; q.at = this.now();
    if (m.p && Number.isInteger(m.q) && m.q > q.qp) { q.qp = m.q; const seen = new Set(); for (const l of list(m.p, 220)) { const o = this.show(q, id, l); if (o) seen.add(o.rid); } for (const [rid, o] of q.ghosts) if (!seen.has(rid)) { this.hide(o); q.ghosts.delete(rid); } for (const f of list(m.f, 20)) { const o = Array.isArray(f) && q.ghosts.get(f[0]); if (o && !o.fall && P.clock > o.held && this.blowOk(f[1], f[2])) P.tumble(o, f[1], f[2]); } }
    else if (m.c && Number.isInteger(m.q) && m.q > q.qc) { q.qc = m.q; this.hearThings(q, id, m); }
    else if (m.heir) for (const l of list(m.heir, 220)) { const o = this.show(q, id, l, true); if (o) { q.ghosts.delete(o.rid); this.inherit(o); } }
    else if (m.hit) { const h = m.hit, o = P.list.find((b) => b.id === h.id && !b.ghost), w = this.road.mates.get(id); if (!o || o.fall || !w || !this.blowOk(h.v, h.hits) || !h.car && hyp(w.x - o.x, w.z - o.z) > 25) return; const by = h.car ? { x: o.x - h.v[0], z: o.z - h.v[2], y: o.y, mate: id } : { x: w.x, z: w.z, y: w.y, mate: id }; if (h.car) { P.fright(o, by); if (P.knock(o, h.v, h.hits, by)) o.mad = 0; } else P.strike(o, { v: h.v, hit: h.hits[0] || [1, 0, 0, 0], side: h.side > 0 ? 1 : -1, down: h.down ? 1 : 0 }, by); }
    else if (Array.isArray(m.bent) && typeof m.bent[0] === 'string') { if (q.bends.size < 80 || q.bends.has(m.bent[0])) q.bends.set(m.bent[0], list(m.bent[1], 24).filter((b) => nums(b, 8, 60))); }
    else if (m.broke) this.topple(m.broke); else if (m.ask) this.tellFallen(id);
    else if (Number.isInteger(m.bike)) { const r = this.cycles?.rides.find((o) => o.nid === m.bike && !o.rider); if (r) this.cycles.remove(r); }
    else if (m.push && nums(m.push.v, 6, 60)) { const I = this.impact?.(), v = this.fleet?.list.find((o) => o.nid === m.push.id), t = v && v !== this.player.car && I?.cars.get(v.sim); if (t?.how === 'free') I.R.push(t, m.push.v.slice(0, 3), m.push.v.slice(3)); }
  }
  blowOk(v, hits) { return nums(v, 3, 45) && Array.isArray(hits) && hits.length < 4 && hits.every((h) => nums(h, 4, 200) && Number.isInteger(h[0]) && h[0] >= 0 && h[0] < 13); }

  // ---------------------------------------------------------- every frame
  drop(id, q) { for (const p of q.ghosts.values()) if (this.closest(p.x, p.z, id)) this.inherit(p); else this.hide(p); for (const c of [...q.props.values()]) this.forget(c); for (const o of q.bikes.values()) this.cycles.farewell(o); this.peers.delete(id); this.stalls(); this.spread(); }
  clear() { this.on = false; for (const [id, q] of [...this.peers]) this.drop(id, q); this.road.extra = []; this.road.list(); this.known.clear(); this.people.eyes = this.people.feet = null; this.fell = []; if (this.fleet) this.dress(); }
  tick(dt) {
    const room = this.room(), now = this.now(), P = this.people, I = this.impact?.(), late = now - (this.last || now) > STALE; this.last = now; if (I && I !== this.I) { this.I = I; Object.assign(I.on, { inherit: (c, v) => this.hand(c, v), nudge: (c, v) => { if (now - (c.pushed || 0) < 250) return; c.pushed = this.now(); this.say({ push: { id: c.id, v: v.map(r2) } }, c.peer); } }); }
    for (let n = 0; n < 4 && this.orphans.length; n++) { const p = this.orphans.shift(); if (p.gone) continue; P.adopt(p); this.hide(p); }
    if (!room.active || !room.players.size) { if (this.on) this.clear(); return; } this.on = true; if (late) { P.clear(); this.epoch++; } // the page was asleep: friends run those people by now
    for (const id of room.players.keys()) if (!this.known.has(id)) { this.known.add(id); this.epoch++; this.tellFallen(id); } for (const id of this.known) if (!room.players.has(id)) this.known.delete(id); if (this.furniture && this.furniture.turn !== this.turn) { if (this.turn !== undefined) this.say({ ask: 1 }); this.turn = this.furniture.turn; }
    const m = this.me; P.my = room.id; P.eyes = []; P.feet = []; for (const [id, o] of this.road.mates) { o.id = o.mate = id; if (o.hide || hyp(o.x - m.x, o.z - m.z) > 900) continue; P.eyes.push(o); if (o.walk) P.feet.push(o); }
    for (const [id, q] of [...this.peers]) if (!room.players.has(id) || now - q.at > STALE) this.drop(id, q); if (this.fleet) this.dress(); if ((this.look -= dt) < 0) { this.look = 0.25; this.claim(); }
    if ((this.t -= dt) > 0) return; this.t = EVERY; if (this.q++ % 2) { const f = this.fell.splice(0, 20); this.say({ q: this.q, p: this.folk(), f }, -1, !f.length); } else if (this.fleet) this.say({ q: this.q, ...this.things() }, -1, true);
  }
}
