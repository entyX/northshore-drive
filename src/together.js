/** Doing things together in a shared campaign: friends work the same shift, share a delivery, are seen inside buildings, and keep one clock. The connection is in net.js. */
import * as THREE from 'three';
import { Character } from './character.js';
import { packLook, readLook } from './looks.js';
import { jobOf } from './career.js';
import { DAY } from './life-sim/clock.js';
import { MAKE } from './work/shapes.js';
import { Joiner, Mirror, cut, picture } from './work/shared.js';
const KINDS = new Set([...Object.keys(MAKE), 'person']), V = new THREE.Vector3(), text = (v, n = 80) => (typeof v === 'string' ? v.slice(0, n) : ''), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), SHARE = 60;
/** What working side by side adds to everybody's pay. */
export const TEAM = 1.1;

export class Together {
  /** g: { friends, camp, inside, bench, save, toast, env, open(station, title), state() } */
  constructor(g) { Object.assign(this, g); this.in = new Map(); this.shifts = new Map(); this.mates = new Map(); this.help = null; this.t = 0; this.slow = 0; this.q = 0; this.room.api.job = (m, p) => (m.a === 'road' ? this.road.hear(m, p) : m.a === 'life' ? this.life.hear(m, p) : this.hear(m, p)); this.camp.together = this.inside.together = this; }
  get room() { return this.friends.room; }
  /** Only files that share a code, not a freeplay visit. */
  get on() { return this.room.active && this.camp.on && !!this.room.keep && this.room.players.size > 0; }
  names(ids) { return ids.map((id) => this.room.players.get(id)?.name).filter(Boolean).join(' and '); }
  get look() { return packLook(this.save.slot.look); }

  // ---------------------------------------------------------- a shift
  /** This player has begun a shift. */
  begin(j, station, title) { this.mine = { j, station, title, crew: new Map(), heard: (station.heard = []) }; if (this.on) this.offer(true); }
  offer(first) { const s = this.mine; this.room.job({ a: 'open', job: s.j.id, place: s.j.place, first: !!first }); }
  /** The shift is over, or was left. Whoever helped is told. */
  end(score) { const s = this.mine; this.mine = null; if (!s) return 1; if (this.room.active) this.room.job({ a: 'end', score }); return s.crew.size ? TEAM : 1; }
  /** Somebody working at this place who could use a hand: { id, j }. */
  at(v) { if (!this.on) return null; for (const [id, s] of this.shifts) if ((s.place === v.name || v.jobs.some((j) => j.place === s.place)) && this.here(id)) return { id, ...s }; return null; }
  /** Whether a friend is at the same address, as shops share names. */
  here(id) { const d = this.room.players.get(id)?.buf.at(-1), W = this.camp.player.walker; return !!d && Math.hypot(d[1] - W.x, d[3] - W.z) < 90; }
  prompt(s) { return { text: `Work with ${this.room.players.get(s.id).name}`, sub: `${s.j.role}. You both get full pay and 10% extra`, run: () => this.join(s) }; }
  join(s) { this.help = { ...s, joiner: new Joiner(), mirror: null, since: performance.now() }; this.room.job({ a: 'in', look: this.look }, s.id); this.toast('Washing your hands'); }
  /** The helper walks away. */
  quit() { const h = this.help; if (!h) return false; this.help = null; this.room.job({ a: 'out' }, h.id); this.toast('You left early, so there is no pay'); return true; }
  close(h, score) { this.help = null; this.shifts.delete(h.id); if (!h.mirror) return; if (score > 0) this.camp.helped(h.j, score, TEAM); else { this.camp.closeBoard(); this.toast('The shift ended early, so there is no pay'); } }

  // ---------------------------------------------------------- a delivery
  /** A delivery begins: friends close by get the same one, and whoever hands over first counts for all. */
  share(run) { if (!this.on) return; run.with = Math.floor(Math.random() * 1e9); this.room.job({ a: 'run', run: { job: run.job, stops: run.stops, pay: run.pay, par: run.par, with: run.with }, x: this.camp.player.body.x, z: this.camp.player.body.z }); }
  stop(run) { if (this.on && run.with) this.room.job({ a: 'stop', with: run.with, done: run.done }); }

  // ---------------------------------------------------------- messages
  hear(m, p) {
    if (!this.camp.on || !this.room.keep || !m) return; const h = this.help, mine = this.mine, id = p.id;
    if (m.a === 'open') { const j = jobOf(text(m.job)), place = text(m.place); if (!j || !place) return; this.shifts.set(id, { j: { ...j, place }, place }); if (m.first) this.toast(`${p.name} started work at ${place}. Go in and help`); }
    else if (m.a === 'end') { if (h?.id === id) this.close(h, Math.min(1, Math.max(0, +m.score || 0))); this.shifts.delete(id); }
    else if (m.a === 'in' && mine) { if (!mine.crew.has(id)) { mine.crew.set(id, 0); mine.station.join(id, packLook(readLook(text(m.look, 200)))); this.toast(`${p.name} is working with you`); this.bench.name(`${mine.title}, with ${this.names([...mine.crew.keys()])}`); } }
    else if (m.a === 'out' && mine) this.gone(id);
    else if (m.a === 'act' && mine?.crew.has(id)) { const phase = ['down', 'up', 'rub'].includes(m.phase) ? m.phase : 'down'; if (typeof m.id === 'string') mine.station.press(m.id.slice(0, 80), phase, Math.min(0.3, Math.max(0, +m.at || 0)), id); }
    else if (m.a === 'pic' && h?.id === id) { const o = h.joiner.add(m); if (!o) return; if (h.mirror) h.mirror.take(o); else { h.mirror = new Mirror(o, (t, phase, at) => this.room.job({ a: 'act', id: t, phase, at }, id), KINDS); this.open(h.mirror, `${h.j.role}, ${h.place}`); this.bench.name(`${h.j.role}, ${h.place}, with ${p.name}`); } }
    else if (m.a === 'here') { const v = [m.x, m.z, m.h, m.v].map(Number); if (!text(m.place)) this.in.delete(id); else if (v.every(Number.isFinite)) { const [x, z, hd, sp] = v; this.in.set(id, { place: text(m.place), x, z, h: hd, v: Math.min(6, Math.max(0, sp)), sit: !!m.sit }); } }
    else if (m.a === 'run') { const r = m.run, j = jobOf(text(r?.job)), b = this.camp.player.body, ok = j?.kind === 'run' && Array.isArray(r.stops) && r.stops.length > 0 && r.stops.length < 9 && r.stops.every((s) => [s?.x, s?.z].every(Number.isFinite) && typeof s.name === 'string') && [r.pay, r.par, r.with, m.x, m.z].every(Number.isFinite) && r.pay >= 0 && r.pay < 1000; if (ok && Math.hypot(m.x - b.x, m.z - b.z) < SHARE) this.camp.shared({ job: j.id, stops: r.stops.map((s) => ({ x: s.x, z: s.z, name: s.name.slice(0, 80) })), done: 0, pay: r.pay, par: Math.max(20, r.par), t: 0, bumps: 0, with: r.with }, p.name); }
    else if (m.a === 'stop') { const r = this.camp.c?.run; if (r && r.with === m.with && Number.isInteger(m.done) && m.done > r.done && m.done <= r.stops.length) { r.done = m.done - 1; this.camp.handOver(p.name); } }
    else if (m.a === 'clock' && id === 0 && Number.isFinite(m.m)) this.clock(m.m);
  }
  /** Guests take over the time of the player whose game it is, but never go back. */
  clock(m) { const l = this.camp.life, c = this.camp.c, ahead = m - l.minute; if (ahead < 5 || ahead > 400 * DAY || this.state() !== 'play' || c.run) return; const days = Math.floor(ahead / DAY); if (days && c.home) c.rentDay += days; if (days) this.camp.crime?.court.shift(days); l.minute = m; if (ahead > 60) this.toast('Your clock now follows the shared game'); }
  /** The town's clock is kept online too, so it goes on where the last one left. */
  keepClock(dt) {
    const f = this.save.file, code = this.camp.on && f?.kind === 'multi' ? f.code : ''; if (code !== this.townOf) { this.townOf = code; this.townAt = 60; this.known = !code; if (code) this.cloud.town(code).then((m) => { if (this.townOf !== code) return; this.known = true; if (m !== null) this.late = m; }); }
    if (!code) return; if (this.late && this.state() === 'play') { if (this.late - this.camp.life.minute < 60 * DAY) this.clock(this.late); this.late = 0; } if (this.known && (this.townAt -= dt) < 0 && (!this.room.active || this.room.isHost)) { this.townAt = 60; this.cloud.keepTown(code, this.camp.life.minute); }
  }
  gone(id) { const s = this.mine; if (!s?.crew.delete(id)) return; s.station.leaves(id); this.bench.name(s.crew.size ? `${s.title}, with ${this.names([...s.crew.keys()])}` : s.title); }

  // ---------------------------------------------------------- every frame, whatever is on the screen
  tick(dt) {
    this.road.tick(dt); this.life.tick(dt); this.keepClock(dt);
    if (!this.on) { if (this.help) { const h = this.help; this.close(h, 0); } this.in.clear(); this.shifts.clear(); return; } if (this.state() !== 'play') for (const f of this.mates.values()) f.tag.hidden = true; const P = this.room.players, I = this.inside, s = this.mine, h = this.help;
    for (const m of [this.in, this.shifts]) for (const id of m.keys()) if (!P.has(id)) m.delete(id); if (s) for (const id of s.crew.keys()) if (!P.has(id)) this.gone(id); if (h && (!P.has(h.id) || (!h.mirror && performance.now() - h.since > 6000))) { if (!h.mirror) this.toast('They are not at the counter any more'); this.close(h, 0); }
    if ((this.t -= dt) < 0) { this.t = 0.1; if (s?.crew.size) { const heard = s.heard.splice(0); this.q++; for (const id of s.crew.keys()) for (const c of cut(picture(s.station, id, this.look, heard))) this.room.job({ a: 'pic', q: this.q, ...c }, id); } else if (s) s.heard.length = 0; const W = I.W; if (I.on) this.room.job({ a: 'here', place: I.v.name, x: W.x, z: W.z, h: W.h, v: I.seat || I.lie ? 0 : W.speed, sit: !!I.seat }); else if (this.was) this.room.job({ a: 'here', place: '' }); this.was = I.on; }
    if ((this.slow -= dt) < 0) { this.slow = 3; if (s) this.offer(); if (this.room.isHost) this.room.job({ a: 'clock', m: this.camp.life.minute }); }
  }
  /** Friends in the same room as the player. */
  draw(dt) {
    const I = this.inside, seen = new Set(), k = 1 - Math.exp(-dt * 12); if (this.on && I.on) for (const [id, q] of this.in) { const p = this.room.players.get(id); if (!p || q.place !== I.v.name || !this.here(id)) continue; seen.add(id); let f = this.mates.get(id); if (!f || f.look !== p.look) { this.drop(id); f = { look: p.look, who: new Character(readLook(p.look)), tag: document.createElement('div') }; f.who.setEnv(this.env()); f.tag.className = 'player'; f.tag.textContent = p.name; document.querySelector('#labels').append(f.tag); f.who.root.position.set(q.x, 0, q.z); f.who.root.rotation.y = q.h; this.mates.set(id, f); }
      const r = f.who.root; if (r.parent !== I.scene) I.scene.add(r); r.position.x += (q.x - r.position.x) * k; r.position.z += (q.z - r.position.z) * k; r.rotation.y += wrap(q.h - r.rotation.y) * k; f.who.pose(dt, { speed: q.v, air: false, sit: q.sit ? 1 : 0 }); V.set(r.position.x, 1.95, r.position.z).project(I.cam); f.tag.hidden = V.z > 1; f.tag.style.transform = `translate(${((V.x + 1) / 2) * innerWidth}px,${((1 - V.y) / 2) * innerHeight}px) translate(-50%,-100%)`; }
    for (const id of [...this.mates.keys()]) if (!seen.has(id)) this.drop(id);
  }
  drop(id) { const f = this.mates.get(id); if (!f) return; f.who.root.removeFromParent(); f.who.dispose(); f.tag.remove(); this.mates.delete(id); }
}
