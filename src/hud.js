/** Everything drawn over the 3D view while playing. */
import * as THREE from 'three';
import { terrain } from './data.js';
import { Labels } from './labels.js';
import { arrow, bay, friendArrow } from './maps.js';
const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), v3 = new THREE.Vector3();
const KEYS = {
  bike: [['W', 'pedal'], ['S', 'brake'], ['A D', 'steer'], ['Shift', 'sprint'], ['Space', 'hop'], ['F', 'get off'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']], bikepad: [['RT', 'pedal'], ['LT', 'brake'], ['B', 'sprint'], ['A', 'hop'], ['X', 'get off'], ['Y', 'camera'], ['Back', 'map'], ['Start', 'menu']],
  foot: [['W A S D', 'walk'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'open a car'], ['P', 'punch'], ['K', 'kick'], ['N', 'address'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']],
  camp: [['W A S D', 'walk'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'use, get in'], ['P', 'punch'], ['K', 'kick'], ['M', 'map, work, food'], ['C', 'camera'], ['Esc', 'menu']],
  inside: [['W A S D', 'walk'], ['E', 'use, sit, talk'], ['F', 'stand up'], ['M', 'map, work, food'], ['C', 'camera'], ['Esc', 'menu']], insidepad: [['L', 'walk'], ['X', 'use, sit, talk'], ['Back', 'map, work, food'], ['Y', 'camera'], ['Start', 'menu']],
  camppad: [['L', 'walk'], ['B', 'run'], ['A', 'jump'], ['X', 'use, get in'], ['RT', 'punch'], ['RB', 'kick'], ['Back', 'map, work, food'], ['Y', 'camera'], ['Start', 'menu']],
  footpad: [['L', 'walk'], ['B', 'run'], ['A', 'jump'], ['X', 'open a car'], ['RT', 'punch'], ['RB', 'kick'], ['Y', 'camera'], ['Back', 'map'], ['Start', 'menu']],
  carpad: [['RT', 'go'], ['LT', 'brake'], ['A', 'handbrake'], ['X', 'get out'], ['B', 'back to road'], ['Y', 'camera'], ['Back', 'map'], ['Start', 'menu']],
  gears: [['Q E', 'gear down, up']], gearspad: [['LB RB', 'gear down, up']],
  car: [['W A S D', 'drive'], ['Space', 'handbrake'], ['F', 'get out'], ['R', 'back to road'], ['L', 'lights'], ['N', 'address'], ['M', 'map'], ['C', 'camera'], ['Esc', 'menu']],
};
export const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
export const quiet = () => { clearTimeout(toast.t); $('#toast').classList.remove('on'); };

export class Hud {
  constructor(g) { this.g = g; this.t = 0; this.names = new Labels(g, $('#labels')); this.mg = $('#mini canvas').getContext('2d'); this.street = ''; this.keys = null; this.known = new Set(); this.till = 0; this.fold = null; }
  prompt(p) { const e = $('#prompt'), k = p ? p.key + p.text + (p.sub || '') : ''; if (k !== this.shown) { this.shown = k; e.hidden = !p; if (p) { e.querySelector('kbd').textContent = p.key; e.querySelector('em').textContent = p.text; e.querySelector('i').textContent = p.sub || ''; } } $('#hold u').style.transform = `scaleX(${p?.hold || 0})`; }
  drift(d) { const e = $('#drift'); if (!d) { if (!e.hidden) e.hidden = true; return; } e.hidden = false; e.querySelector('b').textContent = Math.round(d.points).toLocaleString('en-US'); e.querySelector('i').textContent = `x${d.mult}`; }
  /** The keys are listed for a while the first time they are needed, then fold up until Tab is pressed. */
  hints(kind) { const u = $('#hints'); if (kind !== this.keys) { this.keys = kind; if (kind && !this.known.has(kind)) { this.known.add(kind); this.till = performance.now() + 16000; } this.fold = null; } const small = performance.now() > this.till; if (small === this.fold) return; this.fold = small; this.g.keysOpen = !!kind && !small; u.hidden = !kind || (small && kind.includes('pad')); u.classList.toggle('small', small); if (u.hidden) return; u.replaceChildren(...(small ? [['Tab', 'keys']] : this.list(kind)).map(([k, t]) => { const l = document.createElement('li'), d = document.createElement('div'), s = document.createElement('span'); for (const q of k.split(' ')) { const b = document.createElement('kbd'); b.textContent = q; d.append(b); } s.textContent = t; l.append(d, s); return l; })); }
  keyList() { this.till = this.fold ? Infinity : 0; }
  list(kind) { return kind.split(' ').flatMap((k) => (k === 'campcar' ? KEYS.car.filter((q) => q[0] !== 'N').map((q) => (q[0] === 'M' ? ['M', 'map, work, food'] : q)) : KEYS[k])); }
  update(dt) {
    const { g } = this, b = g.player.body, riding = g.player.riding, driving = g.player.driving || riding, S = g.settings; $('#dash').hidden = !driving; const pad = g.pad.used ? 'pad' : ''; this.hints(S.hints ? (riding ? `bike${pad}` : driving ? `${g.mode === 'campaign' && !pad ? 'camp' : ''}car${pad}${S.manual ? ` gears${pad}` : ''}` : `${g.mode === 'campaign' ? 'camp' : 'foot'}${pad}`) : ''); if (driving) { $('#mph').textContent = Math.round(b.speed * 2.237); $('#gear').textContent = riding ? '' : b.rev || b.vf < -0.5 ? 'R' : b.speed < 0.3 && !g.input.throttle ? 'N' : b.gear; $('#rev i').style.transform = `scaleX(${(riding ? b.breath : b.rpm).toFixed(3)})`; }
    if ((this.t -= dt) > 0) return false; this.t = 0.05; const { w, roads } = g, n = roads.nearest(b.x, b.z, 7, 0, b.y), e = n && n.d < 24 ? w.edges[n.e] : null, nm = e && e[3] >= 0 ? w.names[e[3]] : '';
    this.street = nm || (!e ? (driving ? 'Off road' : this.place(b)) : e[2] >= 6 ? (e[8] & 2 ? 'Parking lot' : driving && !riding ? 'Private road' : this.place(b)) : this.street); $('#street').hidden = !this.street; $('#street span').textContent = this.street; if (e) { $('#limit b').textContent = e[7]; $('#limit').classList.toggle('over', b.speed * 2.237 > e[7] + 5); } this.mini(b, driving); this.guide(b); this.names.place(); return true;
  }
  place(b) { let best = '', bd = 140; for (const p of this.g.w.pois) { const d = Math.hypot(p[2] - b.x, p[3] - b.z); if (d < bd) { bd = d; best = p[0]; } } return best; }
  mini(b, driving) {
    const { g, mg } = this, yaw = driving ? b.h : g.cams.view, s = driving ? clamp(1.5 - b.speed * 0.017, 0.75, 1.5) : 2, rot = yaw - Math.PI, cs = Math.cos(rot), sn = Math.sin(rot), at = (x, z) => [220 + ((x - b.x) * cs - (z - b.z) * sn) * s, 273 + ((x - b.x) * sn + (z - b.z) * cs) * s]; g.map.draw(mg, 440, 440, b.x, b.z, s, rot, { route: g.route?.pts, cy: 0.62 }); mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.fillStyle = '#3e4a46'; for (const c of g.traffic.list) mg.fillRect(...at(c.x, c.z).map((v) => v - 4), 8, 8); for (const q of g.mode === 'campaign' ? [] : g.bays) { const [x, y] = at(q.x, q.z), dx = x - 220, dy = y - 220, m = Math.max(Math.abs(dx), Math.abs(dy)), k = m > 195 && Math.hypot(q.x - b.x, q.z - b.z) < 600 ? 195 / m : 1; if (m * k < 200) bay(mg, 220 + dx * k, 220 + dy * k); } const last = g.lastCar(); if (last && !driving) { const [x, y] = at(last.sim.x, last.sim.z); mg.setTransform(1, 0, 0, 1, clamp(x, 14, 426), clamp(y, 14, 426)); mg.fillStyle = '#f2b01e'; mg.strokeStyle = '#14201c'; mg.lineWidth = 3; mg.beginPath(); mg.arc(0, 0, 9, 0, 7); mg.fill(); mg.stroke(); }
    g.chase?.map(mg, at, s); g.campaign?.map(mg, at);
    for (const f of g.friends) { const [x, y] = at(f.x, f.z), px = x - 220, py = y - 273, k = Math.min(1, 200 / (Math.abs(px) || 1), (py < 0 ? 253 : 147) / (Math.abs(py) || 1)); friendArrow(mg, 220 + px * k, 273 + py * k, rot + Math.PI - f.h, 1); }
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
