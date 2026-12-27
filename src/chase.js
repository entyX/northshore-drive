// Ties the laws and the police to the game: modes, stars on screen, the search area on the maps, tickets and arrests.
import { Law } from './law.js';
import { Police } from './police.js';
import { Officers } from './officers.js';
import { PatrolView, Siren } from './patrol.js';
import { SkyUnits } from './skyunit.js';
import { Gun } from './arms.js';
const $ = (s) => document.querySelector(s);

export class Chase {
  /** g: { game, w, ground, roads, traffic, scene, sound, events, toast, night, view, release } ; release() puts an arrested player back on foot, takes stolen cars away and says whether there were any. */
  constructor(g) {
    Object.assign(this, g); const { w: world, roads, ground, events, traffic } = g; this.law = new Law({ world, roads, ground, events }); this.police = new Police({ world, roads, ground, law: this.law, events, traffic }); this.officers = g.people ? new Officers({ ground, people: g.people, law: this.law, police: this.police, on: { tackle: g.tackle, radio: (t) => this.sign(t, 'Bothell Police', 4), shot: (s) => g.shot?.(s) } }) : null; this.sky = new SkyUnits({ ground, on: { shot: (s) => g.shot?.(s), say: (t) => this.sign(t, 'Police radio', 4) } }); this.view3d = new PatrolView(g.scene); this.siren = new Siren(g.sound); this.flat = []; this.clock = 0; this.until = 0; this.stars = -1;
    const on = (n, f) => events.on(n, f); on('step', ({ dt, player }) => this.step(dt, player)); on('mode', () => this.reset()); on('start', () => this.reset()); on('teleport', () => { if (!this.law.stars) { this.police.clear(); this.officers?.clear(); } });
    on('offence', (e) => this.sign(e.text, 'New offence')); on('signal', () => this.sign('Pull over and stop', 'Bothell Police', 9)); on('ticket', ({ list }) => { this.repair(); this.sign(`Ticket: ${list.join(', ') || 'traffic stop'}`, 'You can go', 6); }); on('radio', ({ text }) => this.sign(text, 'Police radio', 3)); on('escaped', () => { this.repair(); this.sign('They lost you', 'No longer wanted'); });
    on('busted', () => { this.repair(); this.police.clear(); this.officers?.clear(); const stolen = g.release(); // any taken car is lost, also one left at the kerb
      this.sign(stolen ? 'The car went back to its owner' : 'Your car is where you left it', 'Arrested', 7); }); on('spiked', ({ car }) => { if (!car || car.flat) return; car.flat = true; this.flat.push([car, car.sim.spec]); car.sim.spec = { ...car.sim.spec, mu: car.sim.spec.mu * 0.62, top: 14 }; this.sign('Your tyres are flat', 'Spike strip'); g.sound.thud(6); });
    g.game.guards.teleport.push(() => (this.law.stars ? 'You cannot do that while police are looking for you' : ''));
  }
  reset() { this.repair(); this.law.clear(); this.police.clear(); this.officers?.clear(); this.sky.clear(); this.traffic.sirens = []; this.law.on = this.game.mode === 'driving'; this.hide(); }
  /** The player went down: whoever was after them lets it go. */
  forgive() { this.repair(); this.law.clear(); this.police.clear(); this.officers?.clear(); this.hide(); }
  repair() { for (const [v, spec] of this.flat) { v.sim.spec = spec; v.flat = false; } this.flat = []; }
  /** Helicopters to draw, in the form helis.js takes. */
  helis() { return this.sky.list; }
  /** The gunner on the roof of a Guard vehicle. */
  turrets(dt, p) { for (const u of this.police.units) { if (!u.sim.spec.turret || u.mode === 'return' || u.mode === 'down') continue; const s = u.sim, d = Math.hypot(p.x - s.x, p.z - s.z); u.aimAt = Math.atan2(p.x - s.x, p.z - s.z); if (!this.law.seen || d > 75 || d < 3 || p.down) continue; (u.gun ||= new Gun('turret')).update(dt, [s.x + Math.sin(u.aimAt) * 1.5, s.y + s.spec.roof + 0.4, s.z + Math.cos(u.aimAt) * 1.5], p, () => this.law.sight(s.x, s.z, p.x, p.z), (q) => this.shot?.(q)); } }
  sign(text, head, secs = 4) { const e = $('#police-note'); e.querySelector('i').textContent = head; e.querySelector('em').textContent = text; e.hidden = false; this.until = this.clock + secs; }
  /** Menus that stop the game also stop the sirens. */
  quiet(dt) { this.siren.update(dt, [], this.p || this.game.you, 0, false); }
  hide() { $('#police-note').hidden = true; this.until = 0; }

  step(dt, p) {
    this.clock += dt; if (this.until && this.clock > this.until) this.hide(); this.law.on = this.game.mode === 'driving'; const v = p.onFoot ? null : p.car; this.p = { ...p, sim: v?.sim, wheelbase: v?.spec.wb, half: v ? v.spec.L / 2 : 0, down: p.state === 'fallen' }; const eyes = [...(this.officers?.eyes || []), ...this.sky.eyes]; this.law.tick(dt, this.p, eyes.length ? [...this.police.officers, ...eyes] : this.police.officers, this.traffic.t, this.traffic); this.police.update(dt, this.p, { wet: this.wet() }); this.officers?.update(dt, this.p); if (this.law.on) { this.sky.update(dt, this.police.tier, this.p, this.law.seen, this.law.last); this.turrets(dt, this.p); } this.traffic.sirens = this.police.units.filter((u) => u.lights).map((u) => u.sim); // other drivers pull over
  }
  /** Every drawn frame, playing or not. */
  draw(dt, live) {
    const { law, police } = this, p = this.p || this.game.you, night = this.night(); this.view3d.update(dt, police, this.traffic, p, { night, stars: law.stars, seen: law.seen, spikes: police.spikes, ground: this.ground }); this.siren.update(dt, police.units, p, this.view(), live);
    const key = `${law.stars}${law.seen}`; if (key !== this.stars) { this.stars = key; const e = $('#stars'); e.hidden = !law.stars; e.classList.toggle('lost', !law.seen); e.setAttribute('aria-label', `${law.stars} of 5 stars, ${law.seen ? 'police can see you' : 'police are searching'}`); [...e.children].forEach((s, i) => s.classList.toggle('on', i < law.stars)); }
  }
  /** Search area and patrol cars on a map. at(x, z) gives canvas pixels, s is pixels per metre. */
  map(g, at, s) {
    const { law, police } = this; if (law.area && law.last) { const [x, y] = at(law.last.x, law.last.z); g.beginPath(); g.arc(x, y, law.area * s, 0, 7); g.fillStyle = 'rgba(32,86,255,.2)'; g.strokeStyle = 'rgba(18,57,92,.9)'; g.lineWidth = 3; g.fill(); g.stroke(); }
    const flash = Math.floor(this.clock * 4) % 2; const dot = (x, z, c) => { const [a, b] = at(x, z); g.beginPath(); g.arc(a, b, 11, 0, 7); g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 3; g.fill(); g.stroke(); }; for (const u of police.units) dot(u.sim.x, u.sim.z, u.sim.spec.corps === 'guard' ? '#5a6b2f' : u.lights && flash ? '#d92117' : '#1f4fd8'); for (const q of this.sky.list) dot(q.x, q.z, flash ? '#fff' : '#16181c'); if (law.on) for (const c of this.traffic.list) if (c.police) dot(c.x, c.z, '#12395c');
  }
}
