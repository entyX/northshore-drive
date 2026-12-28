/** Everything drawn over the 3D view while playing. */
import * as THREE from 'three';
import { terrain } from './data.js';
import { Labels } from './labels.js';
import { arrow, bay, carMark, friendArrow, pointTo, rim } from './maps.js';
const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), v3 = new THREE.Vector3();
const KEYS = {
  thor: [['W A S D', 'walk'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'use, get in'], ['Click', 'swing Mjolnir'], ['Hold', 'throw (let go)'], ['Right-click', 'lightning, or call it back'], ['Y', 'fly'], ['8', 'thunder clap'], ['9', 'storm'], ['6', 'RPG'], ['1', 'back to the hammer'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']],
  thorfly: [['W A S D', 'fly'], ['Shift', 'faster'], ['Space', 'climb'], ['Q', 'drop'], ['Y', 'come down hard'], ['Click', 'swing Mjolnir'], ['Hold', 'throw (let go)'], ['Right-click', 'lightning'], ['8', 'thunder clap'], ['9', 'storm'], ['C', 'camera'], ['Esc', 'menu']],
  bike: [['W', 'pedal'], ['S', 'brake'], ['A D', 'steer'], ['Shift', 'sprint'], ['Space', 'hop'], ['F', 'get off'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']], bikepad: [['RT', 'pedal'], ['LT', 'brake'], ['B', 'sprint'], ['A', 'hop'], ['X', 'get off'], ['Y', 'camera'], ['Back', 'map'], ['Start', 'menu']],
  foot: [['W A S D', 'walk'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'open a car'], ['P', 'punch'], ['K', 'kick'], ['Q', 'block'], ['X', 'dive'], ['N', 'address'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']],
  camp: [['W A S D', 'walk'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'use, get in'], ['P', 'punch'], ['K', 'kick'], ['Q', 'block'], ['X', 'dive'], ['M', 'map, work, food'], ['I', 'pockets'], ['C', 'camera'], ['Esc', 'menu']],
  inside: [['W A S D', 'walk'], ['E', 'use, sit, talk'], ['F', 'stand up'], ['M', 'map, work, food'], ['I', 'pockets'], ['C', 'camera'], ['Esc', 'menu']], insidepad: [['L', 'walk'], ['X', 'use, sit, talk'], ['Back', 'map, work, food'], ['Y', 'camera'], ['Start', 'menu']],
  camppad: [['L', 'walk'], ['B', 'run'], ['A', 'jump'], ['X', 'use, get in'], ['RT', 'punch'], ['RB', 'kick'], ['LT', 'block'], ['Up', 'pockets'], ['Back', 'map, work, food'], ['Y', 'camera'], ['Start', 'menu']],
  footpad: [['L', 'walk'], ['B', 'run'], ['A', 'jump'], ['X', 'open a car'], ['RT', 'punch'], ['RB', 'kick'], ['LT', 'block'], ['Y', 'camera'], ['Back', 'map'], ['Start', 'menu']],
  carpad: [['RT', 'go'], ['LT', 'brake'], ['A', 'handbrake'], ['LB RB', 'signals'], ['Up', 'radio'], ['X', 'get out'], ['B', 'back to road'], ['Y', 'camera'], ['Back', 'map'], ['Start', 'menu']],
  gears: [['Q E', 'gear down, up']], gearspad: [['LB RB', 'gear down, up']],
  car: [['W A S D', 'drive'], ['Space', 'handbrake'], ['F', 'get out'], ['R', 'back to the road'], ['Z C', 'signal left, right'], ['X', 'radio'], [', .', 'station'], ['L', 'lights'], ['U', 'siren'], ['O', 'drop the trailer'], ['Q E', 'move the arm'], ['N', 'address'], ['M', 'map'], ['B', 'camera'], ['Esc', 'menu']],
};
const CRAFT = {
  paddle: [['W', 'paddle'], ['S', 'back-paddle'], ['A D', 'turn'], ['Shift', 'hard strokes'], ['Space', 'brace, roll up'], ['F', 'get out'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']], motor: [['W', 'throttle'], ['S', 'reverse'], ['A D', 'steer'], ['H', 'horn'], ['F', 'get off'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']], sail: [['A D', 'steer'], ['S', 'let the sail out'], ['Shift', 'lean out'], ['F', 'get off'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']],
  heli: [['W S', 'forward, back'], ['A D', 'turn'], ['Space', 'climb'], ['Shift', 'descend'], ['F', 'get out, or jump'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']], chute: [['Space', 'open the parachute'], ['A D', 'steer'], ['W', 'dive'], ['S', 'flare to land'], ['C', 'camera'], ['Esc', 'menu']],
};
Object.assign(KEYS, CRAFT);
const craftKeys = (q) => (q.kind === 'heli' || q.kind === 'chute' ? q.kind : q.sim.B.how === 'sail' ? 'sail' : q.sim.B.power ? 'motor' : 'paddle');
export const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
export const quiet = () => { clearTimeout(toast.t); $('#toast').classList.remove('on'); };

export class Hud {
  constructor(g) { this.g = g; this.t = 0; this.names = new Labels(g, $('#labels')); this.mg = $('#mini canvas').getContext('2d'); this.street = ''; this.keys = null; this.known = new Set(); this.till = 0; this.fold = null; }
  /** Shown only when it is not full. */
  health() { const v = this.g.vitals, e = $('#health'); if (!v || !e) return; const h = v.hp / v.full; e.hidden = h > 0.995; e.querySelector('u').style.transform = `scaleX(${h.toFixed(3)})`; e.classList.toggle('low', h < 0.35); $('#hurt').style.opacity = Math.min(0.75, v.red * 0.7 + (v.dead ? 0.5 : h < 0.35 ? 0.2 : 0)).toFixed(2); }
  /** The arrows and the engine lamp in the dashboard. side: 1 left, -1 right, 2 both, 0 dark. */
  turn(side, engine = 1) { const k = `${side}${engine < 0.7 ? (engine < 0.2 ? 2 : 1) : 0}`; if (k === this.lampKey) return; this.lampKey = k; const [l, r] = $('#turn').children; l.classList.toggle('on', side === 1 || side === 2); r.classList.toggle('on', side === -1 || side === 2); const e = $('#engine'); e.hidden = engine >= 0.7; e.classList.toggle('bad', engine < 0.2); }
  /** Station and song. */
  radio(text, sub) { const e = $('#radio'); e.hidden = !text; if (text) { e.querySelector('b').textContent = text; e.querySelector('i').textContent = sub || ''; } }
  /** Spotify's own player, which is what plays real releases. It is only loaded once such a channel has been chosen. */
  spotify(s) { const e = $('#spotify'); if (!s) { e.hidden = true; e.replaceChildren(); return; } const f = document.createElement('iframe'); f.title = `Spotify: ${s.name}`; f.src = `https://open.spotify.com/embed/playlist/${s.spotify}?utm_source=generator&theme=0`; f.width = '300'; f.height = '152'; f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'; f.loading = 'eager'; const p = document.createElement('p'); p.textContent = 'Press play here, then drive on'; e.replaceChildren(f, p); e.hidden = false; }
  prompt(p) { const e = $('#prompt'), k = p ? p.key + p.text + (p.sub || '') : ''; if (k !== this.shown) { this.shown = k; e.hidden = !p; if (p) { e.querySelector('kbd').textContent = p.key; e.querySelector('em').textContent = p.text; e.querySelector('i').textContent = p.sub || ''; } } $('#hold u').style.transform = `scaleX(${p?.hold || 0})`; }
  drift(d) { const e = $('#drift'); if (!d) { if (!e.hidden) e.hidden = true; return; } e.hidden = false; e.querySelector('b').textContent = Math.round(d.points).toLocaleString('en-US'); e.querySelector('i').textContent = `x${d.mult}`; }
  /** The keys are listed for a while the first time they are needed, then fold up until Tab is pressed. */
  hints(kind) { const u = $('#hints'); if (kind !== this.keys) { this.keys = kind; if (kind && !this.known.has(kind)) { this.known.add(kind); this.till = performance.now() + 16000; } this.fold = null; } const small = performance.now() > this.till; if (small === this.fold) return; this.fold = small; this.g.keysOpen = !!kind && !small; u.hidden = !kind || (small && kind.includes('pad')); u.classList.toggle('small', small); if (u.hidden) return; u.replaceChildren(...(small ? [['Tab', 'keys']] : this.list(kind)).map(([k, t]) => { const l = document.createElement('li'), d = document.createElement('div'), s = document.createElement('span'); for (const q of k.split(' ')) { const b = document.createElement('kbd'); b.textContent = q; d.append(b); } s.textContent = t; l.append(d, s); return l; })); }
  keyList() { this.till = this.fold ? Infinity : 0; }
  list(kind) { const l = this.rows(kind); const v = this.g.player.car; return l.filter((q) => (q[0] !== 'U' || v?.spec.siren) && (q[0] !== 'O' || v?.towing) && (q[0] !== 'Q E' || !/arm/.test(q[1]) || v?.spec.tool)); }
  rows(kind) { return kind.split(' ').flatMap((k) => (k === 'campcar' ? KEYS.car.filter((q) => q[0] !== 'N').map((q) => (q[0] === 'M' ? ['M', 'map, work, food'] : q)) : KEYS[k])); }
  update(dt) {
    const { g } = this, b = g.player.body, riding = g.player.riding, driving = g.player.driving || riding, S = g.settings; $('#dash').hidden = !driving; const pad = g.pad.used ? 'pad' : ''; this.hints(S.hints ? (riding && g.player.ride.craft ? craftKeys(g.player.ride) : riding ? `bike${pad}` : driving ? `${g.mode === 'campaign' && !pad ? 'camp' : ''}car${pad}${S.manual ? ` gears${pad}` : ''}` : (g.legends?.mighty && !pad ? (g.legends.flying ? 'thorfly' : 'thor') : `${g.mode === 'campaign' ? 'camp' : 'foot'}${pad}`)) : ''); if (driving) { $('#mph').textContent = Math.round(b.speed * 2.237); $('#gear').textContent = riding ? '' : b.rev || b.vf < -0.5 ? 'R' : b.speed < 0.3 && !g.input.throttle ? 'N' : b.gear; $('#rev i').style.transform = `scaleX(${(riding ? b.breath : b.rpm).toFixed(3)})`; }
    if ((this.mt = (this.mt || 0) - dt) <= 0) { this.mt = 0.03; this.mini(b, driving); } if ((this.t -= dt) > 0) return false; this.t = 0.05; const { w, roads } = g, n = roads.nearest(b.x, b.z, 7, 0, b.y), e = n && n.d < 24 ? w.edges[n.e] : null, nm = e && e[3] >= 0 ? w.names[e[3]] : '';
    this.street = riding && g.player.ride.craft ? this.water(b) : nm || (!e ? (driving ? g.trails?.named(b.x, b.z) || 'Off road' : this.place(b)) : e[2] >= 6 ? (e[8] & 2 ? 'Parking lot' : driving && !riding ? 'Private road' : this.place(b)) : this.street); $('#street').hidden = !this.street; $('#street span').textContent = this.street; $('#limit').hidden = !!(riding && g.player.ride.craft) || driving && !e; if (e) { $('#limit b').textContent = e[7]; $('#limit').classList.toggle('over', b.speed * 2.237 > e[7] + 5); } this.guide(b); this.names.place(); this.health(); return true;
  }
  /** Where a boat or a helicopter is: the water it is on, or its height. */
  water(b) { const q = this.g.player.ride; if (q.kind === 'heli' || q.kind === 'chute') return `${Math.round(b.up * 3.281).toLocaleString('en-US')} ft up`; const W = this.g.waters, r = W?.rapid(b.x, b.z); return r ? r.run.r.name : W?.id(b.x, b.z) === W?.main ? (b.x < -4900 ? 'Lake Washington' : 'Sammamish River') : this.place(b) || 'On the water'; }
  place(b) { let best = '', bd = 140; for (const p of this.g.w.pois) { const d = Math.hypot(p[2] - b.x, p[3] - b.z); if (d < bd) { bd = d; best = p[0]; } } return best; }
  mini(b, driving) {
    const { g, mg } = this, yaw = driving ? b.h : g.cams.view, s = driving ? clamp(1.5 - b.speed * 0.017, 0.75, 1.5) : 2, rot = yaw - Math.PI, cs = Math.cos(rot), sn = Math.sin(rot), at = (x, z) => [220 + ((x - b.x) * cs - (z - b.z) * sn) * s, 273 + ((x - b.x) * sn + (z - b.z) * cs) * s]; g.map.draw(mg, 440, 440, b.x, b.z, s, rot, { route: g.route?.pts, cy: 0.62 }); mg.setTransform(1, 0, 0, 1, 0, 0);
    // Only what is really there is drawn on the map. A few things further off get a pointer at its edge, with the distance.
    const off = (x, z, colour) => { const [px, py] = at(x, z), q = rim(px, py); if (q) pointTo(mg, q, Math.hypot(x - b.x, z - b.z), colour); return !!q; }; for (const c of g.traffic.list) if (!c.police && Math.abs(c.x - b.x) < 420 && Math.abs(c.z - b.z) < 420) carMark(mg, at, s, c, '#3e4a46', null, 11);
    const last = g.lastCar(); if (g.mode !== 'campaign' && g.bays.length) { const near = g.bays.reduce((a, q) => (!a || Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(a.x - b.x, a.z - b.z) ? q : a), null); for (const q of g.bays) { const [x, y] = at(q.x, q.z); if (!rim(x, y)) bay(mg, x, y, q === near ? 1.25 : 1); else if (q === near) off(q.x, q.z, '#00634a'); } }
    if (last && !driving && !off(last.sim.x, last.sim.z, '#a87400')) carMark(mg, at, s, last.sim, '#f2b01e', '#14201c', 20);
    g.chase?.map(mg, at, s); g.campaign?.map(mg, at);
    for (const f of g.friends) if (!off(f.x, f.z, '#1f62c4')) { const [x, y] = at(f.x, f.z); friendArrow(mg, x, y, rot + Math.PI - f.h, 1); }
    arrow(mg, 220, 273, driving ? 0 : wrap(yaw - b.h), 1.25); const a = rot - Math.PI / 2, q = 94 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); $('#north').style.transform = `translate(${106 + Math.cos(a) * q}px,${106 + Math.sin(a) * q}px)`;
  }
  guide(b) {
    const g = this.g, r = g.route; $('#guide').hidden = !r; if (!r) return; const p = r.pts; let bi = 0, bd = 1e9, bt = 0; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = dx * dx + dz * dz, t = l ? clamp(((b.x - p[i]) * dx + (b.z - p[i + 1]) * dz) / l, 0, 1) : 0, d = Math.hypot(b.x - p[i] - dx * t, b.z - p[i + 1] - dz * t); if (d < bd - 0.01) { bd = d; bi = i; bt = t; } }
    let left = 0; for (let i = bi; i + 3 < p.length; i += 2) left += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) * (i === bi ? 1 - bt : 1); if (left < 28 || Math.hypot(b.x - r.to.x, b.z - r.to.z) < 30) { toast(`Arrived: ${r.name}`); g.route = null; return; } if (bd > 55 && (r.again = (r.again || 0) + 1) > 30) { g.setRoute(r.to); return; } if (bd <= 55) r.again = 0;
    const H = (i) => Math.atan2(p[i + 2] - p[i], p[i + 3] - p[i + 1]); let run = -Math.hypot(b.x - p[bi], b.z - p[bi + 1]), turn = 0, at = left; for (let i = bi; i + 5 < p.length && run < 1500; i += 2) { run += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (Math.hypot(p[i + 4] - p[i + 2], p[i + 5] - p[i + 3]) < 0.5) continue; let j = i + 2, q = 0; while (j + 5 < p.length && q < 14) { q += Math.hypot(p[j + 2] - p[j], p[j + 3] - p[j + 1]); j += 2; } const d = wrap(H(Math.min(j, p.length - 4)) - H(i)); if (Math.abs(d) > 0.75) { turn = d; at = Math.max(0, run); break; } }
    $('#g-arrow').textContent = !turn ? '↑' : Math.abs(turn) > 2.4 ? '↶' : turn > 0 ? '←' : '→'; $('#g-name').textContent = r.name; const f = (m) => (m < 300 ? `${Math.max(50, Math.round((m * 3.28) / 50) * 50)} ft` : `${(m / 1609.3).toFixed(1)} mi`); $('#g-dist').textContent = turn ? `${turn > 0 ? 'Left' : 'Right'} in ${f(at)}, ${f(left)} to go` : `${f(left)} to go`;
  }
  moveLabels() { this.names.move(); }
  hideLabels() { this.names.hide(); }
}
