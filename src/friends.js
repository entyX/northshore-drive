/** Playing with friends: the menu panel, and the other players' cars, figures and name tags. The connection is in net.js. */
import * as THREE from 'three';
import { Room, readCode, readLook, packLook, shove, BRAKE, LIGHTS, WALK, JUMP } from './net.js';
import { TIMES } from './materials.js';
import { buildCar } from './vehicles.js';
import { Character } from './character.js';
import { arriveOnFoot, arriveByCar, standable, within } from './arrive.js';
import { terrain } from './data.js';
const $ = (s) => document.querySelector(s), v3 = new THREE.Vector3(), look = new THREE.Vector3(), round = (v) => Math.round(v * 1e4) / 1e4;

export class Friends {
  /** g: shared objects, plus carNow() -> {id, color}, moved(spot), setTime(id), play(), playing(), lights(), view(), env() */
  constructor(g) {
    this.g = g; this.seen = new Map(); this.home = null; this.clock = 0; this.t = 0;
    this.room = new Room({ me: () => { const c = g.carNow(); return { name: g.S.name, car: c.id, paint: c.color }; }, state: () => this.state(), world: () => ({ time: g.S.time, t: g.traffic.t }), setWorld: (m) => this.setWorld(m), joined: (host) => { if (!host || this.near(host)) g.toast(host ? `Joined ${host.name}'s game` : 'Joined'); else $('#f-msg').textContent = `Joined ${host.name}'s game. You stayed where you were.`; }, message: (t) => { g.toast(t); $('#f-msg').textContent = t; }, hit: (dx, dz, arm) => { if (g.playing() && g.player.driving) shove(g.player.car.sim, dx, dz, arm); }, change: () => this.show() });
    this.build();
  }
  /** What the others see. On foot the speed is the walking speed and the flags say how the player looks. */
  state() {
    const { player: P, input, playing, lights, save } = this.g, t = performance.now(), live = playing(); if (!P.driving) { const W = P.walker; return [t, W.x, W.y, W.z, W.h, 0, 0, live ? W.speed : 0, 0, 0, WALK | (W.air ? JUMP : 0) | packLook(save.slot.look)].map(round); }
    const s = P.car.sim; return [t, s.x, s.y, s.z, s.h, s.pitch, s.roll, ...(live ? [s.vf, s.vl] : [0, 0]), s.steer, (live && input.brake && !s.rev ? BRAKE : 0) | (lights() ? LIGHTS : 0)].map(round);
  }
  setWorld(m) { const { S, setTime } = this.g; this.home ??= S.time; if (typeof m?.time === 'string' && Object.hasOwn(TIMES, m.time) && m.time !== S.time) setTime(m.time); if (Number.isFinite(m?.t)) this.clock = m.t - performance.now() / 1000; }
  poses() { return [...this.room.players.values()].filter((p) => p.pose).map((p) => ({ ...p.pose, name: p.name })); }
  cars() { return [...this.room.players.values()].filter((p) => p.pose && !(p.pose.flags & WALK)).map((p) => ({ x: p.pose.x, z: p.pose.z, h: p.pose.h, spec: p.spec })); }
  collide(sim) { if (this.room.active) this.room.collide(sim); }

  /** Move next to another player: in the lane behind them by car, or a clear spot close by on foot. False when that is not allowed. */
  near(p) {
    const { roads, w, ground, player, moved } = this.g, now = performance.now(), at = p.sample(now); if (!at) return true; if (!this.g.mayTravel({ x: at.x, z: at.z, name: p.name }, player.driving)) return false; const go = (spot) => { moved(spot, p.name); return true; }, all = [...this.room.players.values()].map((q) => q.sample(now)).filter(Boolean), free = (x, z, r) => all.every((q) => Math.hypot(q.x - x, q.z - z) > (q.flags & WALK ? Math.min(r, 3) : r)); let last = null;
    if (!player.driving) { for (let i = 0; i < 40; i++) { const a = at.h + Math.PI + i * 2.4, d = 3 + i * 0.45, x = at.x + Math.sin(a) * d, z = at.z + Math.cos(a) * d; if (Math.abs(terrain(w, x, z) - at.y) < 2.5 && standable(w, ground, roads, x, z) && free(x, z, 1.5)) return go({ x, z, h: Math.atan2(at.x - x, at.z - z) }); } return go(arriveOnFoot(w, ground, roads, at.x, at.z)); }
    // First choice is in line with them on the same road, then any road close by.
    for (const inline of [true, false]) for (const d of [10, 14, 20, 26, 32, 40, -10, -14, -20, -30, -40]) { const n = roads.nearest(at.x - Math.sin(at.h) * d, at.z - Math.cos(at.h) * d, 7, 3); if (!n) continue; const e = w.edges[n.e], to = inline ? at.h : Math.atan2(at.x - n.x, at.z - n.z), h = !e[5] && Math.cos(n.h - to) < 0 ? n.h + Math.PI : n.h, off = e[5] ? 0 : Math.min(e[6] / 20, 2.4), spot = { x: n.x - Math.cos(h) * off, z: n.z + Math.sin(h) * off, h, y: e[10] ? e[10][n.k / 2 - 1] / 100 : terrain(w, n.x, n.z) }; if (!within(w, spot.x, spot.z, 26)) continue; last = spot; const side = Math.abs((spot.x - at.x) * Math.cos(at.h) - (spot.z - at.z) * Math.sin(at.h)); if (inline && (side > 2 || Math.cos(h - at.h) < 0.95)) continue; if (free(spot.x, spot.z, 7)) return go(spot); }
    return go(last || arriveByCar(w, ground, roads, at.x, at.z, ''));
  }

  // ---- menu panel
  join(text) { const c = readCode(text); if (c) this.room.start(c); else this.room.api.message('That code does not look right. It has 6 letters and numbers'); }
  build() {
    const { S, keep, toast } = this.g; $('#friends').hidden = false; $('#f-name').value = S.name || ''; $('#f-name').oninput = (e) => { S.name = e.target.value.trim(); keep(); }; $('#f-host').onclick = () => this.room.start(); $('#f-join').onsubmit = (e) => { e.preventDefault(); this.join($('#f-code').value); }; $('#f-leave').onclick = () => { this.room.leave(); $('#f-msg').textContent = ''; history.replaceState(null, '', location.pathname + location.search); };
    $('#f-copy').onclick = async () => { const link = `${location.origin}${location.pathname}#join=${this.room.code}`; try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Copy this link', link); } };
    const fromLink = () => { if (location.hash.startsWith('#join=')) this.join(location.hash); }; addEventListener('hashchange', fromLink); addEventListener('pagehide', () => this.room.leave()); this.show(); setTimeout(fromLink);
  }
  show() {
    const { room } = this, { traffic, S, setTime, carNow, play } = this.g; if (!room) return; const on = room.active, wait = room.status === 'wait'; if (on && traffic.on) this.clock = traffic.t - performance.now() / 1000; traffic.on = !on; // each browser has its own AI cars, so they would not match between players
    if (room.status === 'off' && this.home) { const t = this.home; this.home = null; if (t !== S.time) setTime(t); } $('#f-off').hidden = on; $('#f-on').hidden = !on; for (const e of document.querySelectorAll('#f-off button')) e.disabled = wait; if (wait) $('#f-msg').textContent = room.isHost ? 'Opening your game' : 'Joining'; if (!on) return;
    $('#f-show').textContent = room.code; $('#f-msg').textContent = room.players.size ? 'AI traffic is off while you play together.' : 'Send the link to your friends and keep this page open. The game ends when you leave.';
    const row = (name, paint, p) => { const li = document.createElement('li'), dot = document.createElement('i'); dot.style.background = paint; li.append(dot, name); if (p) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Go to'; b.setAttribute('aria-label', `Go to ${name}`); b.onclick = () => { if (this.near(p)) play(); }; li.append(b); } return li; };
    $('#f-list').replaceChildren(row(`${S.name || 'Driver'} (you)`, carNow().color), ...[...room.players.values()].map((p) => row(p.name, p.paint, p)));
  }

  // ---- drawing
  drop(id, f) { const { scene } = this.g; if (f.vis) { scene.remove(f.vis.root); f.vis.dispose(); } if (f.who) { scene.remove(f.who.root); f.who.root.traverse((o) => o.geometry?.dispose()); f.who.mat.dispose(); } f.tag.remove(); this.seen.delete(id); }
  setEnv(tex) { for (const f of this.seen.values()) { f.who?.setEnv(tex); for (const m of Object.values(f.vis?.mats || {})) { m.envMap = tex; m.needsUpdate = true; } } }
  draw() {
    const { room, g } = this; for (const [id, f] of this.seen) { const p = room.players.get(id); if (!p) this.drop(id, f); else if (f.vis && p.car !== f.car) { g.scene.remove(f.vis.root); f.vis.dispose(); f.vis = null; } } if (!room.active) return; const now = performance.now(); g.traffic.t = this.clock + now / 1000;
    for (const p of room.players.values()) {
      const q = p.sample(now); if (!q) continue; let f = this.seen.get(p.id); if (!f) { f = { now, spin: 0, tag: document.createElement('div') }; f.tag.className = 'player'; $('#labels').append(f.tag); this.seen.set(p.id, f); } const dt = Math.min(0.1, (now - f.now) / 1000), walk = !!(q.flags & WALK), shown = Math.hypot(q.x - g.cam.position.x, q.z - g.cam.position.z) < g.view(); f.now = now; if (f.tag.textContent !== p.name) f.tag.textContent = p.name;
      if (walk) { const l = q.flags >> 4; if (!f.who) { f.who = new Character(readLook(q.flags)); f.who.setEnv(g.env()); f.look = l; g.scene.add(f.who.root); } else if (f.look !== l) { f.look = l; f.who.dress(readLook(q.flags)); } f.who.pose(dt, { speed: q.vf, air: !!(q.flags & JUMP) }); f.who.root.position.set(q.x, q.y - 0.07, q.z); f.who.root.rotation.y = q.h; }
      else { if (!f.vis) { f.car = p.car; f.vis = buildCar({ ...p.spec, color: p.paint }, g.env()); g.scene.add(f.vis.root); } f.spin += (q.vf / p.spec.r) * dt; f.vis.mats.paint.color.set(p.paint); const r = f.vis.root; r.position.set(q.x, q.y, q.z); r.rotation.order = 'YXZ'; r.rotation.set(-q.pitch, q.h, -q.roll); for (const k of f.vis.wheels) { k.steer.rotation.y = k.front ? q.steer : 0; k.spin.rotation.x = f.spin; } f.vis.mats.tail.emissiveIntensity = q.flags & BRAKE ? 3 : q.flags & LIGHTS ? 0.9 : 0.1; f.vis.mats.head.emissiveIntensity = q.flags & LIGHTS ? 3 : 0.15; }
      f.top = walk ? 2.05 : p.spec.roof + 0.7; if (f.who) f.who.root.visible = walk && shown; if (f.vis) f.vis.root.visible = !walk && shown;
    }
  }
  /** While the full map is open, keep friends' arrows moving. */
  mapTick(dt, map) { if (map && this.room.active && (this.t -= dt) < 0) { this.t = 0.2; map.dirty(); } }
  hideTags() { for (const f of this.seen.values()) f.tag.hidden = true; }
  moveTags() { const { cam } = this.g; for (const [id, f] of this.seen) { const q = this.room.players.get(id)?.pose; if (!q) continue; v3.set(q.x, q.y + f.top, q.z); const ahead = v3.clone().sub(cam.position).dot(cam.getWorldDirection(look)) > 1, d = v3.distanceTo(cam.position); f.tag.hidden = !ahead || d > 900; if (f.tag.hidden) continue; v3.project(cam); f.tag.style.transform = `translate(${((v3.x + 1) / 2) * innerWidth}px,${((1 - v3.y) / 2) * innerHeight}px) translate(-50%,-100%)`; } }
}
