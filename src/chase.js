// Ties the laws and the police to the game: modes, stars on screen, the search area on the maps, tickets and arrests.
import { Law } from './law.js';
import { Police } from './police.js';
import { Officers } from './officers.js';
import { PatrolView, Siren } from './patrol.js';
import { SkyUnits } from './skyunit.js';
import { Gun } from './arms.js';
import { carMark } from './maps.js';
const $ = (s) => document.querySelector(s);

export class Chase {
  /** g: { game, w, ground, roads, traffic, scene, sound, events, toast, night, view, release } ; release() puts an arrested player back on foot, takes stolen cars away and says whether there were any. */
  constructor(g) {
    Object.assign(this, g); const { w: world, roads, ground, events, traffic } = g; this.law = new Law({ world, roads, ground, events }); this.police = new Police({ world, roads, ground, law: this.law, events, traffic }); this.officers = g.people ? new Officers({ ground, people: g.people, law: this.law, police: this.police, on: { tackle: g.tackle, radio: (t) => this.sign(t, 'Bothell Police', 4), shot: (s) => g.shot?.(s) } }) : null; this.sky = new SkyUnits({ ground, on: { shot: (s) => g.shot?.(s), say: (t) => this.sign(t, 'Police radio', 4) } }); this.view3d = new PatrolView(g.scene); this.siren = new Siren(g.sound); this.flat = []; this.clock = 0; this.until = 0; this.stars = -1;
    const on = (n, f) => events.on(n, f); on('step', ({ dt, player }) => this.step(dt, player)); on('mode', () => this.reset()); on('start', () => { const n = g.wanted?.() || 0; this.reset(); this.law.p = g.game.you; this.law.wake(n); }); on('teleport', () => { if (!this.law.stars) { this.police.clear(); this.officers?.clear(); } });
    on('offence', (e) => this.sign(e.text, 'New offence')); on('signal', () => this.sign(this.p?.onFoot ? 'Stop where you are' : 'Pull over and stop', 'Bothell Police', 9)); on('ticket', ({ list }) => { this.repair(); g.fine?.(list.length); this.sign(`Ticket: ${list.join(', ') || 'traffic stop'}`, 'You can go', 6); }); on('radio', ({ text }) => { if (!(this.firm > this.clock)) this.sign(text, 'Police radio', 3); }); on('escaped', () => { this.repair(); this.sign('They lost you', 'No longer wanted'); });
    on('busted', (e) => { this.handOver?.(); this.repair(); this.police.clear(); this.officers?.clear(); const stolen = g.release(); // any taken car is lost, also one left at the kerb
      this.sign(stolen ? 'The car went back to its owner' : 'Your car is where you left it', 'Arrested', 7); g.jailed?.(stolen, e); }); on('spiked', ({ car }) => { if (!car || car.flat) return; car.flat = true; this.flat.push([car, car.sim.spec]); car.sim.spec = { ...car.sim.spec, mu: car.sim.spec.mu * 0.62, top: 14 }; this.sign('Your tyres are flat', 'Spike strip'); g.sound.thud(6); });
    g.game.guards.teleport.push(() => (this.law.stars ? 'You cannot do that while police are looking for you' : ''));
  }
  reset() { this.repair(); this.law.clear(); this.police.clear(); this.officers?.clear(); this.sky.clear(); this.traffic.sirens = []; this.mode(); this.hide(); }
  /** Every law counts in Driving mode, only crimes in the campaign, and none in Freeplay. */
  mode() { const m = this.game.mode; this.law.on = m === 'driving' || m === 'campaign'; this.law.crimes = m === 'campaign'; }
  /** The player went down: whoever was after them lets it go. */
  forgive() { this.repair(); this.law.clear(); this.police.clear(); this.officers?.clear(); this.hide(); }
  repair() { for (const [v, spec] of this.flat) { v.sim.spec = spec; v.flat = false; } this.flat = []; }
  /** Helicopters to draw, in the form helis.js takes. */
  helis() { return this.sky.list; }
  /** The gunner on the roof of a Guard vehicle. */
  turrets(dt, p) { for (const u of this.police.units) { if (!u.sim.spec.turret || u.mode === 'return' || u.mode === 'down') continue; const s = u.sim, d = Math.hypot(p.x - s.x, p.z - s.z); u.aimAt = Math.atan2(p.x - s.x, p.z - s.z); if (!this.law.seen || d > 75 || d < 3 || p.down) continue; (u.gun ||= new Gun('turret')).update(dt, [s.x + Math.sin(u.aimAt) * 1.5, s.y + s.spec.roof + 0.4, s.z + Math.cos(u.aimAt) * 1.5], p, () => this.law.sight(s.x, s.z, p.x, p.z), (q) => this.shot?.(q)); } }
  sign(text, head, secs = 4) { const e = $('#police-note'); e.querySelector('i').textContent = head; e.querySelector('em').textContent = text; e.hidden = false; this.until = this.clock + secs; }
  /** Driving along with a friend the police are chasing: after a while they may take the two for a team. */
  team(dt, p) {
    const { law, traffic: T } = this, near = (o, r) => Math.hypot(o.x - p.x, o.z - p.z) < r, o = law.on && !law.stars && !p.onFoot && p.speed > 4 && (T.mates || []).find((q) => q.stars > 1 && q.speed > 4 && near(q, 45)); if (!o || !T.ghosts.some((c) => c.lights && near(c, 70))) { this.along = Math.max(0, (this.along || 0) - dt); return; }
    if ((this.along = (this.along || 0) + dt) < 6) return; this.along = 0; if (this.police.random() < 0.5) { law.wake(Math.min(3, o.stars)); this.sign(`Police think you are with ${o.name || 'your friend'}`, 'Wanted', 6); }
  }
  /** Menus that stop the game also stop the sirens. */
  quiet(dt) { this.siren.update(dt, [], this.p || this.game.you, 0, false); }
  hide() { $('#police-note').hidden = true; this.until = 0; }

  step(dt, p) {
    this.clock += dt; if (this.until && this.clock > this.until) this.hide(); this.mode(); const v = p.onFoot ? null : p.car; this.p = { ...p, sim: v?.sim, wheelbase: v?.spec.wb, half: v ? v.spec.L / 2 : 0, down: p.state === 'fallen' }; const eyes = [...(this.officers?.eyes || []), ...this.sky.eyes, ...this.traffic.ghosts.filter((c) => c.police)]; this.law.tick(dt, this.p, eyes.length ? [...this.police.officers, ...eyes] : this.police.officers, this.traffic.t, this.traffic); this.team(dt, this.p); // police of a friend have eyes too
    this.police.update(dt, this.p, { wet: this.wet() }); this.officers?.update(dt, this.p); if (this.law.on) { this.sky.update(dt, this.police.tier, this.p, this.law.seen, this.law.last); this.turrets(dt, this.p); } this.traffic.sirens = [...this.police.units.filter((u) => u.lights).map((u) => u.sim), ...this.traffic.ghosts.filter((q) => q.lights)]; // other drivers pull over
  }
  /** Every drawn frame, playing or not. */
  draw(dt, live) {
    const { law, police } = this, p = this.p || this.game.you, night = this.night(); this.view3d.update(dt, police, this.traffic, p, { night, stars: law.stars, seen: law.seen, spikes: police.spikes, ground: this.ground }); this.siren.update(dt, [...police.units, ...this.traffic.ghosts.filter((q) => q.lights).map((q) => ({ lights: true, sim: q }))], p, this.view(), live);
    const key = `${law.stars}${law.seen}`; if (key !== this.stars) { this.stars = key; const e = $('#stars'); e.hidden = !law.stars; e.classList.toggle('lost', !law.seen); e.setAttribute('aria-label', `${law.stars} of 5 stars, ${law.seen ? 'police can see you' : 'police are searching'}`); [...e.children].forEach((s, i) => s.classList.toggle('on', i < law.stars)); }
  }
  /** Search area and patrol cars on a map. at(x, z) gives canvas pixels, s is pixels per metre. */
  map(g, at, s) {
    g.setTransform(1, 0, 0, 1, 0, 0); const { law, police } = this; if (law.area && law.last) { const [x, y] = at(law.last.x, law.last.z); g.beginPath(); g.arc(x, y, law.area * s, 0, 7); g.fillStyle = 'rgba(32,86,255,.2)'; g.strokeStyle = 'rgba(18,57,92,.9)'; g.lineWidth = 3; g.fill(); g.stroke(); }
    const flash = Math.floor(this.clock * 4) % 2, car = (c, colour) => carMark(g, at, s, c, colour, '#fff', 24); for (const u of police.units) car(u.sim, u.sim.spec.corps === 'guard' ? '#5a6b2f' : u.lights && flash ? '#d92117' : '#1f4fd8'); for (const c of this.traffic.ghosts) if (c.police && (law.on || c.lights)) car(c, c.lights && flash ? '#d92117' : '#1f4fd8'); if (law.on) for (const c of this.traffic.list) if (c.police) car(c, '#12395c');
    for (const q of this.sky.list) { const [x, y] = at(q.x, q.z); g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = flash ? '#fff' : '#16181c'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.fill(); g.stroke(); }
  }
}
