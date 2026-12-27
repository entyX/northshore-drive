// Play with friends. Browsers connect directly (WebRTC); the host's browser relays between guests.
// PeerJS's public service is only used to introduce players by room code. It is loaded on demand,
// so single-player never contacts anything.
import { CARS } from './vehicles.js';
import { ALL_CARS } from './cars.js';
import { packLook, readLook } from './looks.js';

export const VERSION = 9, MAX_PLAYERS = 8;
const PREFIX = 'northshore-drive-v1-', ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE_LENGTH = 6;
const SEND_MS = 50, DELAY_MS = 110, SILENCE_MS = 12000, CONNECT_MS = 20000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (n) => ALPHABET[n % ALPHABET.length]).join('');
/** Accepts a typed code or a whole pasted link. Returns '' when it cannot be a code. */
export function readCode(text) { const link = /join=([a-z0-9]+)/i.exec(text), c = (link ? link[1] : String(text).replace(/[\s-]/g, '')).toUpperCase(); return c.length === CODE_LENGTH && [...c].every((q) => ALPHABET.includes(q)) ? c : ''; }

// Everything below arrives from another computer, so it is checked before use.
export function cleanPlayer(m) { const name = (typeof m?.name === 'string' ? m.name.slice(0, 200) : '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 16) || 'Driver', car = ALL_CARS.some((c) => c.id === m?.car) ? m.car : CARS[0].id, paint = typeof m?.paint === 'string' && /^#[0-9a-f]{6}$/i.test(m.paint) ? m.paint : ALL_CARS.find((c) => c.id === car).color; return { name, car, paint, look: packLook(readLook(m?.look)) }; }
/** [time ms, x, y, z, heading, pitch, roll, forward speed, side speed, steer, flags] */
export const cleanState = (d) => Array.isArray(d) && d.length === 11 && d.every(Number.isFinite) && Math.abs(d[1]) < 2e4 && Math.abs(d[2]) < 5e3 && Math.abs(d[3]) < 2e4 && Math.abs(d[7]) < 200 && Math.abs(d[8]) < 200 ? d : null;
export const BRAKE = 1, LIGHTS = 2, WALK = 4, JUMP = 8, DOWN = 1 << 16, RIDE = 1 << 17;
/** On foot, bits 11 to 14 say which move is being made, bit 15 its side, and the pitch carries how far into it they are. Riding: bits 18 and 19 say on what, and pitch, roll and steer mean what they do for a car. */
export const ACTS = ['', 'haymaker', 'hook', 'uppercut', 'kick', 'roundhouse', 'dropkick', 'shove', 'flinch', 'tackle'];
export const packAct = (a) => (a ? (Math.max(0, ACTS.indexOf(a.name)) << 11) | (a.side > 0 ? 1 << 15 : 0) : 0), readAct = (f, t) => { const name = ACTS[(f >> 11) & 15]; return name ? { name, t, side: f & (1 << 15) ? 1 : -1 } : null; };
export const packRide = (k) => RIDE | ((k & 3) << 18), readRide = (f) => (f & RIDE ? (f >> 18) & 3 : -1);
/** One other player: a short history of positions, played back slightly late so motion is smooth. */
export class Remote {
  constructor(id, info) { this.id = id; this.buf = []; this.offset = null; this.pose = null; this.ghost = true; this.hitUntil = 0; this.info(info); }
  info(m) { Object.assign(this, cleanPlayer(m)); this.spec = ALL_CARS.find((c) => c.id === this.car); }
  push(raw, now) {
    const d = cleanState(raw); if (!d) return; const last = this.buf[this.buf.length - 1]; if (last && d[0] <= last[0]) return;
    const o = now - d[0]; this.offset = this.offset === null || o < this.offset || o > this.offset + 2000 ? o : this.offset + (o - this.offset) * 0.01;
    if (last && Math.hypot(d[1] - last[1], d[3] - last[3]) > 25 + (d[0] - last[0]) * 0.1) { this.buf.length = 0; this.ghost = true; } // moved somewhere else
    this.buf.push(d); if (this.buf.length > 40) this.buf.shift();
  }
  sample(now) {
    const b = this.buf; if (!b.length) return null; const t = now - this.offset - DELAY_MS; while (b.length > 2 && b[1][0] <= t) b.shift();
    const a = b[0], c = b[1]; let q;
    if (c && t >= a[0] && t < c[0]) { const k = (t - a[0]) / (c[0] - a[0]); q = a.map((v, i) => i === 4 ? v + wrap(c[4] - v) * k : i === 10 ? v : v + (c[i] - v) * k); }
    else { q = [...(c && t >= c[0] ? c : a)]; const s = clamp((t - q[0]) / 1000, 0, 0.25), f = Math.sin(q[4]), g = Math.cos(q[4]); q[1] += (f * q[7] + g * q[8]) * s; q[3] += (g * q[7] - f * q[8]) * s; } // late packet: coast briefly
    const [, x, y, z, h, pitch, roll, vf, vl, steer, flags] = q; return (this.pose = { x, y, z, h, pitch, roll, vf, vl, steer, flags });
  }
}

/** Deepest overlap between two cars as [nx, nz, depth, arm on a, arm on b], pointing from b to a. */
export function overlap(a, A, b, B) {
  if (Math.abs(a.y - b.y) > 2.2 || (a.x - b.x) ** 2 + (a.z - b.z) ** 2 > ((A.L + B.L) / 2 + 0.5) ** 2) return null; let best = null;
  for (const i of [-1, -0.33, 0.33, 1]) for (const j of [-1, -0.33, 0.33, 1]) { const p = i * (A.L - A.W) / 2, q = j * (B.L - B.W) / 2, dx = a.x + Math.sin(a.h) * p - b.x - Math.sin(b.h) * q, dz = a.z + Math.cos(a.h) * p - b.z - Math.cos(b.h) * q, d = Math.hypot(dx, dz) || 0.01, dep = (A.W + B.W) / 2 - d; if (dep > 0 && (!best || dep > best[2])) best = [dx / d, dz / d, dep, p, q]; }
  return best;
}
/** Change a car's velocity by (dx, dz) applied `arm` metres ahead of its middle. */
export function shove(sim, dx, dz, arm) { const f = Math.sin(sim.h), g = Math.cos(sim.h); sim.vf += dx * f + dz * g; sim.vl += dx * g - dz * f; sim.r += clamp((arm * (g * dx - f * dz)) / (sim.spec.wb * 5), -1.6, 1.6); sim.impact = Math.max(sim.impact, Math.hypot(dx, dz)); }

export class Room {
  /** api: me() -> {name, car, paint}, state() -> pose array, world() -> {time, t}, and callbacks change(), joined(host), setWorld(w), message(text), hit(dx, dz, arm), job(m, player) */
  constructor(api) { this.api = api; this.players = new Map(); this.status = 'off'; this.code = ''; this.run = 0; this.links = new Map(); }
  get active() { return this.status === 'on'; }
  set(status) { this.status = status; this.api.change(); }

  /** A game that keeps its code for good, as a multiplayer campaign does: whoever is there first runs it, the others join, and when that player leaves another takes over. */
  meet(code) { this.keep = code; this.tries = 0; this.start(code, true); }
  /** The player is done with playing together. */
  quit() { this.keep = ''; clearTimeout(this.again); this.leave(); }
  async start(code, host = !code) { // no code: host a new room
    if (code !== this.keep) this.keep = ''; clearTimeout(this.again); this.leave(); const run = ++this.run, live = () => run === this.run; this.isHost = host; this.code = code || newCode(); this.set('wait'); this.timer = setTimeout(() => live() && this.fail(this.isHost ? 'Could not reach the matchmaking service. Check your connection' : 'Could not connect. The game may have ended, or a network is blocking it'), CONNECT_MS);
    let Peer; try { ({ Peer } = await import('peerjs')); } catch { if (live()) this.fail('Could not load multiplayer. Check your connection'); return; } if (!live()) return;
    const peer = (this.peer = this.isHost ? new Peer(PREFIX + this.code) : new Peer());
    peer.on('error', (e) => { if (!live()) return; if (e.type === 'unavailable-id' && this.isHost && this.status === 'wait') { if (this.keep) this.start(this.keep, false); else this.start(); return; } if (e.type === 'peer-unavailable') this.fail('No game found with that code. The host needs to keep the game open'); else if (this.status === 'wait') this.fail('Could not connect. Check your connection and try again'); });
    peer.on('disconnected', () => { if (live() && this.active && this.isHost) setTimeout(() => { if (live() && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000); }); // keep the code joinable
    peer.on('open', () => { if (!live() || this.active) return; if (this.isHost) { this.id = 0; this.nextId = 1; this.go(); } else this.toHost(peer.connect(PREFIX + this.code, { serialization: 'json', reliable: false }), live); });
    if (this.isHost) peer.on('connection', (c) => live() ? this.fromGuest(c, live) : c.close());
  }
  go() { clearTimeout(this.timer); this.sent = JSON.stringify(cleanPlayer(this.api.me())); this.sentWorld = this.worldKey(); this.beat = setInterval(() => this.tick(), SEND_MS); this.set('on'); }

  // ---- host side
  fromGuest(c, live) {
    let id = null; const early = setTimeout(() => id === null && c.close(), 10000);
    c.on('data', (m) => { if (!live() || !m) return;
      if (id === null) { if (m.k !== 'hi') return; clearTimeout(early); const no = m.v !== VERSION ? 'version' : this.links.size + 1 >= MAX_PLAYERS ? 'full' : ''; if (no) { id = -1; c.send({ k: 'no', why: no }); setTimeout(() => c.close(), 1000); return; }
        id = this.nextId++; const link = { c, heard: performance.now() }; this.links.set(id, link); const list = [{ id: 0, ...cleanPlayer(this.api.me()), d: this.api.state() }, ...[...this.players.values()].map((p) => ({ id: p.id, name: p.name, car: p.car, paint: p.paint, look: p.look, d: p.buf[p.buf.length - 1] }))]; c.send({ k: 'in', id, players: list, world: this.api.world() }); this.add(id, m); this.relay({ k: 'me', id, ...cleanPlayer(m) }, id); return; }
      const link = this.links.get(id); if (!link) return; link.heard = performance.now();
      if (m.k === 's') { const d = cleanState(m.d); if (d) { this.players.get(id)?.push(d, link.heard); this.relay({ k: 's', id, d }, id, true); } }
      else if (m.k === 'me') { this.add(id, m); this.relay({ k: 'me', id, ...cleanPlayer(m) }, id); }
      else if (m.k === 'job') this.passOn({ k: 'job', id, to: m.to, m: m.m });
      else if (m.k === 'hit') { const h = { k: 'hit', id, to: m.to, v: m.v }; if (m.to === 0) this.onHit(h); else this.post(this.links.get(m.to), h); }
      else if (m.k === 'blow') { const h = { k: 'blow', id, to: m.to, v: m.v, hit: m.hit, down: !!m.down }; if (m.to === 0) this.onBlow(h); else this.post(this.links.get(m.to), h); } });
    const gone = () => { clearTimeout(early); if (live() && id > 0) this.drop(id); }; c.on('close', gone); c.on('error', gone);
  }
  drop(id) { const l = this.links.get(id); if (!l) return; this.links.delete(id); l.c.close(); this.remove(id); this.relay({ k: 'bye', id }); }
  post(link, m, skippable) { if (!link?.c.open || skippable && link.c.dataChannel?.bufferedAmount > 32768) return; try { link.c.send(m); } catch { /* closing */ } }
  relay(m, except, skippable) { for (const [id, l] of this.links) if (id !== except) this.post(l, m, skippable); }

  // ---- guest side
  toHost(c, live) {
    const link = { c, heard: performance.now() }; this.links.set(0, link); c.on('open', () => live() && c.send({ k: 'hi', v: VERSION, ...cleanPlayer(this.api.me()) }));
    c.on('data', (m) => { if (!live() || !m) return; link.heard = performance.now();
      if (m.k === 'no') this.fail(m.why === 'full' ? `That game is full (${MAX_PLAYERS} players)` : 'You and the host have different versions of the game. Both reload the page');
      else if (m.k === 'in' && !this.active && Array.isArray(m.players)) { this.id = m.id; for (const p of m.players.slice(0, MAX_PLAYERS)) if (Number.isInteger(p?.id) && p.id !== m.id) { this.add(p.id, p, true); this.players.get(p.id).push(p.d, link.heard); } this.go(); this.api.setWorld(m.world); this.api.joined(this.players.get(0)); }
      else if (m.k === 's') this.players.get(m.id)?.push(m.d, link.heard);
      else if (m.k === 'me' && Number.isInteger(m.id) && m.id !== this.id) this.add(m.id, m);
      else if (m.k === 'bye') this.remove(m.id); else if (m.k === 'hit') this.onHit(m); else if (m.k === 'blow') this.onBlow(m); else if (m.k === 'job') this.onJob(m); else if (m.k === 'world') this.api.setWorld(m.world); });
    const gone = () => live() && this.fail(this.active ? 'The host left, so the game ended' : 'Could not connect. The game may have ended, or a network is blocking it'); c.on('close', gone); c.on('error', gone);
  }

  // ---- both
  worldKey() { const w = this.api.world(); return `${w.time}/${w.seed}`; }
  add(id, m, quiet) { const p = this.players.get(id); if (p) p.info(m); else { if (this.players.size >= MAX_PLAYERS) return; const q = new Remote(id, m); this.players.set(id, q); if (!quiet) this.api.message(`${q.name} joined`); } this.api.change(); }
  remove(id) { const p = this.players.get(id); if (!p) return; this.players.delete(id); this.api.message(`${p.name} left`); this.api.change(); }
  tick() {
    const now = performance.now(); for (const [id, l] of this.links) if (now - l.heard > SILENCE_MS) { if (this.isHost) this.drop(id); else { this.fail('Lost the connection to the host'); return; } }
    const me = cleanPlayer(this.api.me()), s = JSON.stringify(me); if (s !== this.sent) { this.sent = s; this.relay({ k: 'me', id: this.id, ...me }); this.api.change(); }
    if (this.isHost && this.worldKey() !== this.sentWorld) { this.sentWorld = this.worldKey(); this.relay({ k: 'world', world: this.api.world() }); }
    this.relay({ k: 's', id: this.id, d: this.api.state() }, undefined, true);
  }
  /** Something for one other player, or for all of them: what together.js says. */
  job(m, to = -1, skip = false) { const o = { k: 'job', id: this.id, to, m }; if (this.isHost) this.passOn(o, skip); else this.post(this.links.get(0), o, skip); }
  passOn(o, skip = (o.m?.a === 'road' || o.m?.a === 'life') && o.m.q !== undefined && !o.m.f?.length) { if (o.to === 0) return this.onJob(o); if (o.to > 0) return this.post(this.links.get(o.to), o); this.relay({ ...o, to: -1 }, o.id, skip); if (o.id !== this.id) this.onJob({ ...o, to: -1 }); }
  onJob(o) { const p = this.players.get(o.id); if (p && (o.to === -1 || o.to === this.id) && o.m && typeof o.m === 'object') this.api.job?.(o.m, p); }
  /** Another player's fist, foot or car has caught this one. Everything is limited, whatever they send. */
  onBlow(m) {
    const p = this.players.get(m.id), now = performance.now(), ok = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite); if (!p || m.k !== 'blow' || m.to !== this.id || now < (p.blowUntil || 0) || !ok(m.v, 3) || !ok(m.hit, 4)) return; p.blowUntil = now + 250; const l = Math.hypot(...m.v), k = l > 14 ? 14 / l : 1, i = Math.hypot(m.hit[1], m.hit[2], m.hit[3]), q = i > 120 ? 120 / i : 1; this.api.blow?.({ v: m.v.map((x) => x * k), hit: [clamp(Math.round(m.hit[0]), 0, 12), m.hit[1] * q, m.hit[2] * q, m.hit[3] * q], down: !!m.down }, p);
  }
  /** Tells another player that they were struck. b: { v, hit, down } as punch.js makes it. */
  blow(to, b) { this.post(this.links.get(this.isHost ? to : 0), { k: 'blow', id: this.id, to, v: b.v, hit: b.hit, down: !!b.down }); }
  onHit(m) { if (m.k !== 'hit') return; const p = this.players.get(m.id), v = m.v, now = performance.now(); if (!p || m.to !== this.id || now < p.hitUntil || !Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) return; const l = Math.hypot(v[0], v[1]), k = l > 25 ? 25 / l : 1; p.hitUntil = now + 350; this.api.hit(v[0] * k, v[1] * k, clamp(v[2], -7, 7), p); }
  /** Keep the local car out of the others. Whoever notices a crash first tells the other player. */
  collide(sim) {
    const now = performance.now(), jumped = this.at && Math.hypot(sim.x - this.at[0], sim.z - this.at[1]) > 15; this.at = [sim.x, sim.z];
    for (const p of this.players.values()) { if (jumped) p.ghost = true; const o = p.pose; if (!o) continue; if (o.flags & WALK) { p.ghost = true; this.runDown(sim, p, o, now); continue; } const c = overlap(sim, sim.spec, o, p.spec); if (!c) { p.ghost = false; continue; } if (p.ghost) continue; // arrived on top of each other: pass through until clear
      const [nx, nz, dep, arm, arm2] = c, share = p.spec.mass / (p.spec.mass + sim.spec.mass), f = Math.sin(sim.h), g = Math.cos(sim.h), F = Math.sin(o.h), C = Math.cos(o.h); sim.x += nx * dep * share; sim.z += nz * dep * share;
      const rel = (f * sim.vf + g * sim.vl - F * o.vf - C * o.vl) * nx + (g * sim.vf - f * sim.vl - C * o.vf + F * o.vl) * nz; if (rel > -0.5 || now < p.hitUntil) continue; // their screen needs a moment to show the last one
      const k = -rel * 1.15; shove(sim, nx * k * share, nz * k * share, arm); p.hitUntil = now + 350; const m = { k: 'hit', id: this.id, to: p.id, v: [-nx * k * (1 - share), -nz * k * (1 - share), arm2] }; this.post(this.links.get(this.isHost ? p.id : 0), m); this.api.crash?.(p, nx, nz, -rel, arm, arm2); }
    this.at = [sim.x, sim.z];
  }
  /** The same for someone on a bike or scooter: people go down, and a car in the way stops the bike. Returns what was met: { nx, nz, v, car } or null. */
  brush(sim) {
    const now = performance.now(); let met = null; for (const p of this.players.values()) { const o = p.pose; if (!o) continue; if (o.flags & WALK) { if (this.runDown(sim, p, o, now)) met = { nx: -Math.sin(sim.h), nz: -Math.cos(sim.h), v: Math.hypot(sim.vf, sim.vl) }; continue; } if (Math.abs(o.y - sim.y) > 1.8) continue;
      const s = p.spec, f = Math.sin(o.h), g = Math.cos(o.h), x = sim.x + Math.sin(sim.h) * 0.6 - o.x, z = sim.z + Math.cos(sim.h) * 0.6 - o.z, a = x * f + z * g, l = x * g - z * f; if (Math.abs(a) > s.L / 2 + 0.15 || Math.abs(l) > s.W / 2 + 0.15) continue; const end = s.L / 2 - Math.abs(a) < s.W / 2 - Math.abs(l), k = Math.sign(end ? a : l) || 1, nx = (end ? f : g) * k, nz = (end ? g : -f) * k, rel = (Math.sin(sim.h) * sim.vf - f * o.vf) * nx + (Math.cos(sim.h) * sim.vf - g * o.vf) * nz, deep = end ? s.L / 2 + 0.15 - Math.abs(a) : s.W / 2 + 0.15 - Math.abs(l); sim.x += nx * deep; sim.z += nz * deep; if (rel < 0) { met = { nx, nz, v: -rel, car: true }; sim.vf *= 0.3; } } return met;
  }
  /** A friend on foot or on a bike in the way: they fall on their own screen, and everybody sees it. A car is not slowed. Several points along this step are tried, so nobody is jumped over. */
  runDown(sim, p, o, now) {
    const v = Math.hypot(sim.vf, sim.vl), f = Math.sin(sim.h), g = Math.cos(sim.h), dx = o.x - sim.x, dz = o.z - sim.z, c = sim.spec, small = !!c.bike, ride = o.flags & RIDE ? 0.45 : 0, along = dx * f + dz * g, back = v * 0.05; if (v < (small ? 1.8 : 2.2) || o.flags & DOWN || now < p.hitUntil || Math.abs(o.y - sim.y) > 2 || along > c.L / 2 + 0.35 + ride || along < -c.L / 2 - 0.35 - back || Math.abs(dx * g - dz * f) > c.W / 2 + 0.3 + ride) return false;
    p.hitUntil = now + 1500; const x = f * sim.vf + g * sim.vl, z = g * sim.vf - f * sim.vl, m = Math.min(110, v * (small ? 5 : 8)), k = small ? 0.5 : 0.8; if (x * dx + z * dz < -0.4 * v) return false; const b = { v: [x * k, Math.min(3.4, v * 0.2), z * k], hit: [small ? 1 : 8, (x / v) * m, 0, (z / v) * m], down: true }; this.blow(p.id, b); this.api.ran?.(p, v, b, !small); return true;
  }
  fail(text) {
    const was = this.active; this.leave(); if (!this.keep) { this.api.message(text); return; } if (was) this.tries = 0; if (++this.tries > 8) { this.keep = ''; this.api.message(text); return; }
    if (was) this.api.message('The connection was lost. Finding the others again'); this.again = setTimeout(() => this.keep && this.start(this.keep, true), 1200 + Math.random() * 2500 * this.tries); // the old name is free again after a moment
  }
  leave() { this.run++; clearTimeout(this.timer); clearInterval(this.beat); const p = this.peer; this.peer = null; this.links.clear(); this.players.clear(); this.at = null; this.code = ''; try { p?.destroy(); } catch { /* already closed */ } if (this.status !== 'off') this.set('off'); }
}
