/** Playing with friends: the menu panel, and the other players' cars, figures and name tags. The connection is in net.js. */
import * as THREE from 'three';
import { Room, readCode, packAct, readAct, shove, BRAKE, LIGHTS, WALK, JUMP, DOWN, RIDE, packRide, readRide } from './net.js';
import { TIMES } from './materials.js';
import { buildCar } from './vehicles.js';
import { Character } from './character.js';
import { packLook, readLook } from './looks.js';
import { BIKES, KINDS, bikeModel, paintOf } from './bikeshapes.js';
import { ridePose } from './riding.js';
import { N, turns } from './rig.js';
import { arriveOnFoot, arriveByCar, standable, within } from './arrive.js';
import { terrain } from './data.js';
const $ = (s) => document.querySelector(s), v3 = new THREE.Vector3(), look = new THREE.Vector3(), round = (v) => Math.round(v * 1e4) / 1e4, clamp = (v, m) => Math.min(m, Math.max(-m, v));

export class Friends {
  /** g: shared objects, plus carNow() -> {id, color}, moved(spot), setTime(id), play(), playing(), lights(), view(), env() */
  constructor(g) {
    this.g = g; this.seen = new Map(); this.home = null; this.clock = 0; this.t = 0;
    this.room = new Room({ me: () => { const c = g.carNow(); return { name: g.S.name, car: c.id, paint: c.color, look: packLook(g.save.slot.look) }; }, state: () => this.state(), world: () => ({ time: g.S.time, t: g.traffic.t, seed: g.fleet.seed }), setWorld: (m) => this.setWorld(m), joined: (host) => { if (!host || this.near(host)) g.toast(host ? `Joined ${host.name}'s game` : 'Joined'); else $('#f-msg').textContent = `Joined ${host.name}'s game. You stayed where you were.`; }, message: (t) => { g.toast(t); $('#f-msg').textContent = t; }, hit: (dx, dz, arm, p) => { if (!g.playing() || !g.player.driving) return; const s = g.player.car.sim, l = Math.hypot(dx, dz) || 1; shove(s, dx, dz, arm); this.dent(p, dx / l, dz / l, l, arm); }, crash: (p, nx, nz, rel, arm) => this.dent(p, nx, nz, rel * 0.6, arm), blow: (b) => { const P = g.player, l = Math.hypot(b.v[0], b.v[2]) || 1; if (g.playing() && P.riding && b.down) { g.struck?.(b); P.thrown(b.v, { hits: [b.hit], wait: 0.3, bike: [b.v[0] * 0.9, Math.min(4, l * 0.22), b.v[2] * 0.9] }); return; } if (!g.playing() || !P.walking && !P.riding) return; g.struck?.(b); if (P.riding) { if (b.down || l > 2.5) P.thrown(b.v, { hits: [b.hit], wait: 0.5, bike: [b.v[0] * 0.9, 1.2, b.v[2] * 0.9] }); return; } if (!b.down || !P.fall({ v: b.v, hits: [b.hit], wait: 0.3, under: b.hit[0] === 8 && l > 4 })) P.flinch(b.hit[1] * Math.cos(P.walker.h) - b.hit[3] * Math.sin(P.walker.h) > 0 ? 1 : -1, (b.v[0] / l) * 2.4, (b.v[2] / l) * 2.4); }, ran: (p, v, b, car) => { this.topple(p, b, car); g.ran?.(p, v); }, change: () => this.show() });
    this.build();
  }
  /** What the others see. On foot the speed is the walking speed. */
  state() {
    const { player: P, playing, lights } = this.g, t = performance.now(), live = playing(); if (P.riding) { const s = P.ride.sim; return [t, s.x, s.y, s.z, s.h, s.pitch, s.roll, live ? s.vf : 0, live ? s.vl : 0, s.steer, WALK | (s.air ? JUMP : 0) | packRide(BIKES[P.ride.kind]?.net ?? 0)].map(round); } if (!P.driving) { const W = P.walker, a = this.g.act?.() || P.hurt; return [t, W.x, W.y, W.z, W.h, a ? a.t : 0, 0, live ? W.speed : 0, 0, 0, WALK | (W.air ? JUMP : 0) | (P.state === 'fallen' ? DOWN : 0) | packAct(a)].map(round); }
    const s = P.car.sim; return [t, s.x, s.y, s.z, s.h, s.pitch, s.roll, ...(live ? [s.vf, s.vl] : [0, 0]), s.steer, (live && s.braking ? BRAKE : 0) | (lights() ? LIGHTS : 0)].map(round);
  }
  /** The world whose parked cars this player sees while in somebody else's game, or ''. */
  get seed() { return this.room.active && !this.room.isHost ? this.town || '' : ''; }
  setWorld(m) { const { S, setTime } = this.g; if (typeof m?.seed === 'string' && /^\w{1,20}$/.test(m.seed)) { this.town = m.seed; this.g.plant?.(m.seed); } this.home ??= S.time; if (typeof m?.time === 'string' && Object.hasOwn(TIMES, m.time) && m.time !== S.time) setTime(m.time); if (Number.isFinite(m?.t)) this.clock = m.t - performance.now() / 1000; }
  /** The time the traffic lights go by, the same for everybody. */
  time() { return this.clock + performance.now() / 1000; }
  setClock(t) { const c = t - performance.now() / 1000; if (Math.abs(c - this.clock) > 0.25) this.clock = c; }
  /** Friends on foot, as people that can be struck: for punch.js. */
  *targets() { if (this.room.active) for (const p of this.room.players.values()) { const q = p.pose; if (q && q.flags & WALK && !(q.flags & DOWN) && !this.seen.get(p.id)?.fall) yield Object.assign(p.mark ||= { friend: true, id: p.id }, { x: q.x, y: q.y, z: q.z, h: q.h, name: p.name }); } }
  /** Two players' cars have met. n points into this player's car. Each player's own car bends, and shared-life.js shows that to the other. */
  dent(p, nx, nz, dv, arm) { const I = this.g.impact?.(), P = this.g.player; if (!I || !P.driving) return; I.dent(P.car, P.car.sim, P.car.spec, nx, nz, dv, arm); I.on.crash?.({ x: P.car.sim.x, y: P.car.sim.y, z: P.car.sim.z, power: dv * 1.6, mine: true, kind: 'car' }); }
  poses() { return [...this.room.players.values()].filter((p) => p.pose).map((p) => ({ ...p.pose, name: p.name, id: p.id })); }
  cars() { return [...this.room.players.values()].filter((p) => p.pose && !(p.pose.flags & WALK)).map((p) => ({ x: p.pose.x, z: p.pose.z, h: p.pose.h, spec: p.spec })); }
  collide(sim) { if (this.room.active) this.room.collide(sim); }
  brush(sim) { return this.room.active ? this.room.brush(sim) : null; }

  /** Move next to another player: in the lane behind them by car, or a clear spot close by on foot. False when that is not allowed. */
  near(p) {
    const { roads, w, ground, player, moved } = this.g, now = performance.now(), at = p.sample(now); if (!at) return true; if (!this.g.mayTravel({ x: at.x, z: at.z, name: p.name }, player.driving)) return false; const go = (spot) => { moved(spot, p.name); return true; }, all = [...this.room.players.values()].map((q) => q.sample(now)).filter(Boolean), free = (x, z, r) => all.every((q) => Math.hypot(q.x - x, q.z - z) > (q.flags & WALK ? Math.min(r, 3) : r)); let last = null;
    if (!player.driving) { for (let i = 0; i < 40; i++) { const a = at.h + Math.PI + i * 2.4, d = 3 + i * 0.45, x = at.x + Math.sin(a) * d, z = at.z + Math.cos(a) * d; if (Math.abs(terrain(w, x, z) - at.y) < 2.5 && standable(w, ground, roads, x, z) && free(x, z, 1.5)) return go({ x, z, h: Math.atan2(at.x - x, at.z - z) }); } return go(arriveOnFoot(w, ground, roads, at.x, at.z)); }
    // First choice is in line with them on the same road, then any road close by.
    for (const inline of [true, false]) for (const d of [10, 14, 20, 26, 32, 40, -10, -14, -20, -30, -40]) { const n = roads.nearest(at.x - Math.sin(at.h) * d, at.z - Math.cos(at.h) * d, 7, 3); if (!n) continue; const e = w.edges[n.e], to = inline ? at.h : Math.atan2(at.x - n.x, at.z - n.z), h = !e[5] && Math.cos(n.h - to) < 0 ? n.h + Math.PI : n.h, off = e[5] ? 0 : Math.min(e[6] / 20, 2.4), spot = { x: n.x - Math.cos(h) * off, z: n.z + Math.sin(h) * off, h, y: e[10] ? e[10][n.k / 2 - 1] / 100 : terrain(w, n.x, n.z) }; if (!within(w, spot.x, spot.z, 26)) continue; last = spot; const side = Math.abs((spot.x - at.x) * Math.cos(at.h) - (spot.z - at.z) * Math.sin(at.h)); if (inline && (side > 2 || Math.cos(h - at.h) < 0.95)) continue; if (free(spot.x, spot.z, 7)) return go(spot); }
    return go(last || arriveByCar(w, ground, roads, at.x, at.z, ''));
  }

  /** Opens the shared game of a multiplayer campaign file, or closes it for any other game. */
  world(file) { const { room } = this; if (file?.kind === 'multi') { if (room.keep !== file.code) { room.quit(); room.meet(file.code); } } else if (room.keep) room.quit(); }
  // ---- menu panel
  join(text) { const c = readCode(text); if (c) this.room.start(c); else this.room.api.message('That code does not look right. It has 6 letters and numbers'); }
  build() {
    const { S, keep, toast } = this.g; $('#friends').hidden = false; $('#f-name').value = S.name || ''; $('#f-name').oninput = (e) => { S.name = e.target.value.trim(); keep(); }; $('#f-host').onclick = () => this.room.start(); $('#f-join').onsubmit = (e) => { e.preventDefault(); this.join($('#f-code').value); }; $('#f-leave').onclick = () => { this.room.quit(); $('#f-msg').textContent = ''; history.replaceState(null, '', location.pathname + location.search); };
    $('#f-copy').onclick = async () => { const link = `${location.origin}${location.pathname}#join=${this.room.code}`; try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Copy this link', link); } };
    const fromLink = () => { if (location.hash.startsWith('#join=')) this.join(location.hash); }; addEventListener('hashchange', fromLink); addEventListener('pagehide', () => this.room.leave()); this.show(); setTimeout(fromLink);
  }
  show() {
    const { room } = this, { traffic, S, setTime, carNow, play } = this.g; if (!room) return; const on = room.active, wait = room.status === 'wait'; if (on && this.clocked !== room.run) { this.clocked = room.run; this.clock = traffic.t - performance.now() / 1000; }
    if (room.status === 'off' && this.home) { const t = this.home; this.home = null; if (t !== S.time) setTime(t); } $('#f-off').hidden = on; $('#f-on').hidden = !on; for (const e of document.querySelectorAll('#f-off button')) e.disabled = wait; if (wait) $('#f-msg').textContent = room.isHost ? 'Opening your game' : 'Joining'; if (!on) return;
    $('#f-show').textContent = room.code; $('#f-msg').textContent = room.players.size ? 'You all see the same streets.' : 'Send the link to your friends and keep this page open. The game ends when you leave.';
    const row = (name, paint, p) => { const li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = paint; li.append(dot, name); if (p) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Go to'; b.setAttribute('aria-label', `Go to ${name}`); b.onclick = () => { if (this.near(p)) play(); }; li.append(b); } return li; };
    $('#f-list').replaceChildren(row(`${S.name || 'Driver'} (you)`, carNow().color), ...[...room.players.values()].map((p) => row(p.name, p.paint, p)));
  }

  // ---- drawing
  drop(id, f) { const { scene } = this.g; this.g.falls?.()?.drop(f.fall); if (f.vis) { scene.remove(f.vis.root); f.vis.dispose(); } if (f.who) { scene.remove(f.who.root); f.who.dispose(); } this.unbike(f); f.tag.remove(); this.seen.delete(id); }
  setEnv(tex) { for (const f of this.seen.values()) { f.who?.setEnv(tex); for (const m of Object.values(f.vis?.mats || {})) { m.envMap = tex; m.needsUpdate = true; } } }
  draw() {
    const { room, g } = this; for (const [id, f] of this.seen) { const p = room.players.get(id); if (!p) this.drop(id, f); else if (f.vis && p.car !== f.car) { g.scene.remove(f.vis.root); f.vis.dispose(); f.vis = f.crumple = f.peeled = null; } } if (!room.active) return; const now = performance.now(); g.traffic.t = this.clock + now / 1000;
    for (const p of room.players.values()) {
      const q = p.sample(now); if (!q) continue; let f = this.seen.get(p.id); if (!f) { f = { now, spin: 0, tag: document.createElement('div') }; f.tag.className = 'player'; $('#labels').append(f.tag); this.seen.set(p.id, f); } const dt = Math.min(0.1, (now - f.now) / 1000), walk = !!(q.flags & WALK), shown = !g.indoors?.(p.id) && Math.hypot(q.x - g.cam.position.x, q.z - g.cam.position.z) < g.view(); f.in = !!g.indoors?.(p.id); f.now = now; if (f.tag.textContent !== p.name) f.tag.textContent = p.name;
      if (walk) { const l = p.look; if (!f.who) { f.who = new Character(readLook(l)); f.who.setEnv(g.env()); f.look = l; g.scene.add(f.who.root); } else if (f.look !== l) { f.look = l; f.who.dress(readLook(l)); } if (q.flags & RIDE && !f.fall) this.ride(f, q, dt, p.id); else { if (f.bike) this.unbike(f); this.move(f, q, dt); } } else if (f.bike) this.unbike(f);
      if (walk) { if (f.bike) f.bike.root.visible = shown; }
      else { if (!f.vis) { f.car = p.car; f.vis = buildCar({ ...p.spec, color: p.paint }, g.env(), 1); g.scene.add(f.vis.root); } f.spin += (q.vf / p.spec.r) * dt; f.vis.mats.paint.color.set(p.paint); const r = f.vis.root; r.position.set(q.x, q.y, q.z); r.rotation.order = 'YXZ'; r.rotation.set(-q.pitch, q.h, -q.roll); for (const k of f.vis.wheels) { k.steer.rotation.y = k.front ? q.steer : 0; k.spin.rotation.x = f.spin; } f.vis.mats.tail.emissiveIntensity = q.flags & BRAKE ? 3 : q.flags & LIGHTS ? 0.9 : 0.1; f.vis.mats.head.emissiveIntensity = q.flags & LIGHTS ? 3 : 0.15; if (p.spec.rider) this.saddle(f, p, q, dt); }
      f.top = walk ? 2.05 : p.spec.roof + 0.7; if (f.who) f.who.root.visible = (walk || !!p.spec.rider) && shown; if (f.vis) f.vis.root.visible = !walk && shown;
    }
  }
  /** A friend on a motorcycle: it leans as fast as it turns. */
  saddle(f, p, q, dt) {
    if (!f.who) { f.who = new Character(readLook(p.look)); f.who.setEnv(this.g.env()); f.look = p.look; this.g.scene.add(f.who.root); } const turn = dt > 0 ? Math.atan2(Math.sin(q.h - (f.ph ?? q.h)), Math.cos(q.h - (f.ph ?? q.h))) / dt : 0; f.ph = q.h; const want = p.spec.class === 'moto' ? -Math.max(-0.9, Math.min(0.9, Math.atan2(q.vf * turn, 9.81))) : 0; f.tilt = (f.tilt || 0) + (want - (f.tilt || 0)) * Math.min(1, dt * 6); f.vis.body.rotation.z = f.tilt;
    const F = f.who, r = F.root, P = ridePose((f.RP ||= new Float32Array(N)), p.spec.rider, { steer: q.steer * 0.5, t: (f.age = (f.age || 0) + dt) }); F.P.set(P); F.chest.scale.set(1, 1, 1); F.set(turns(P, F.q), P); r.position.set(q.x, q.y, q.z); r.rotation.order = 'YXZ'; r.rotation.set(-q.pitch, q.h, f.tilt - q.roll); f.was = false;
  }
  /** A friend on a bike, e-bike or scooter. */
  ride(f, q, dt, id) {
    const n = readRide(q.flags); if (f.bike && f.bike.net !== n) this.unbike(f); if (!f.bike) { const kind = ['hybrid', 'ebike', 'scooter'][n] || KINDS[0], mat = this.g.bikes(), paint = paintOf(kind, [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 7)); f.bike = Object.assign(bikeModel(kind, paint, mat), { net: n, kind, paint }); this.g.scene.add(f.bike.root); }
    const S = f.bike.spec, F = f.who, r = F.root, v = q.vf; f.spin = (f.spin + (v / S.r) * dt) % 6.2832; if (v > 0.6 && !S.small) f.turn = ((f.turn || 0) + Math.min(8.6, Math.max(2.4, v)) * dt) % 6.2832; const P = ridePose((f.RP ||= new Float32Array(N)), S, { turn: f.turn || 0, steer: q.steer, lean: q.roll, stand: 0, effort: v > 1 ? 0.5 : 0, air: q.flags & JUMP ? 1 : 0, t: (f.age = (f.age || 0) + dt) });
    F.P.set(P); F.chest.scale.set(1, 1, 1); F.set(turns(P, F.q), P); r.position.set(q.x, q.y - 0.02, q.z); r.rotation.order = 'YXZ'; r.rotation.set(-q.pitch, q.h, -q.roll); const b = f.bike.root; b.position.set(q.x, q.y - 0.02, q.z); b.rotation.set(-q.pitch, q.h, -q.roll); f.bike.pose({ spin: f.spin, turn: f.turn || 0, steer: q.steer, up: true }); f.at = [q.x, q.z]; f.was = false;
  }
  unbike(f) { if (f.bike) { this.g.scene.remove(f.bike.root); f.bike.dispose(); f.bike = null; } if (f.who) f.who.root.rotation.set(0, 0, 0); }
  /** Struck by this player: they go down on this screen at once, without waiting for word from theirs. */
  topple(p, b, car) {
    const f = this.seen.get(p.id), q = p.pose, F = this.g.falls?.(); if (!f?.who || f.fall || !q || !F) return; const root = f.who.root, at = { x: q.x, y: q.y - (f.bike ? 0.02 : 0.07), z: q.z, h: q.h }; if (f.bike) this.unbike(f, true); root.position.set(at.x, at.y, at.z); root.rotation.y = at.h; f.fall = F.start({ world: f.who.spread(at), v: b.v, hits: [b.hit], owner: f, wait: 0.6, under: car, up: () => { f.fall = null; } }); if (f.fall) { f.guess = performance.now() + 1100; f.was = true; }
  }
  /** A friend on foot: walking, in the middle of a move, or lying where they were knocked down. */
  move(f, q, dt) {
    const F = this.g.falls?.(), root = f.who.root; if (q.flags & DOWN && !f.fall && !f.was && F) { const s = Math.sin(q.h), c = Math.cos(q.h), v = f.at && dt > 0 ? [clamp((q.x - f.at[0]) / dt, 8), 0.8, clamp((q.z - f.at[1]) / dt, 8)] : [0, 0, 0]; if (Math.hypot(v[0], v[2]) < 1) { v[0] = -s * 1.8; v[2] = -c * 1.8; } root.position.set(q.x, q.y - 0.07, q.z); root.rotation.y = q.h; f.fall = F.start({ world: f.who.spread({ x: q.x, y: q.y - 0.07, z: q.z, h: q.h }), v, hits: [[2, v[0] * 8, 4, v[2] * 8]], owner: f, wait: 0.4, up: () => { f.fall = null; } }); }
    const down = !!(q.flags & DOWN), sure = down || performance.now() > (f.guess || 0); if (down) f.guess = 0; f.was = down || !sure; f.at = [q.x, q.z]; if (f.fall) { if (!f.was && f.fall.doll) F.rise(f.fall); f.who.show(f.fall.joints()); return; }
    f.who.pose(dt, { speed: q.vf, air: !!(q.flags & JUMP), act: readAct(q.flags, q.pitch) }); root.position.set(q.x, q.y - 0.07, q.z); root.rotation.y = q.h;
  }
  /** While the full map is open, keep friends' arrows moving. */
  mapTick(dt, map) { if (map && this.room.active && (this.t -= dt) < 0) { this.t = 0.2; map.dirty(); } }
  hideTags() { for (const f of this.seen.values()) f.tag.hidden = true; }
  moveTags() { const { cam } = this.g; for (const [id, f] of this.seen) { const q = this.room.players.get(id)?.pose; if (!q) continue; v3.set(q.x, q.y + f.top, q.z); const ahead = v3.clone().sub(cam.position).dot(cam.getWorldDirection(look)) > 1, d = v3.distanceTo(cam.position); f.tag.hidden = f.in || !ahead || d > 900; if (f.tag.hidden) continue; v3.project(cam); f.tag.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px,${((1 - v3.y) / 2) * innerHeight}px) translate(-50%,-100%)`; } }
}
