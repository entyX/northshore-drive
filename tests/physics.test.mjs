// Vehicle dynamics on a flat, empty pad: no city data, so this file runs in a second or two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CarSim } from '../src/physics.js';
import { CARS } from '../src/vehicles.js';

export const pad = { w: { bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, decks: new Map() };
const I = (o) => ({ throttle: 0, brake: 0, steer: 0, hand: false, ...o }), dt = 1 / 60, MPH = 2.23694;
const car = (id) => { const s = new CarSim(pad); s.spec = CARS.find((c) => c.id === id); return s; };
// A deliberately simple energy: a uniform yaw inertia, the same for old and new code.
const energy = (s) => { const c = s.spec, a = c.wb / 2; return 0.5 * c.mass * (s.vf ** 2 + s.vl ** 2) + 0.5 * (s.inertia ?? c.mass * a * a * (c.bus ? 1.1 : 1.28)) * s.r ** 2; };
const SPEEDS = [-8, -3, 0, 2, 5, 12, 25, 40], STEER = [-1, -0.4, 0, 0.4, 1], SLIDE = [[0, 0], [4, 0], [-8, 1.5], [3, -2.5]];

/** Largest energy gain above the running minimum, as a fraction of the starting energy. */
function worstGain(inputs, wet = false) {
  let worst = { gain: 0 };
  for (const c of CARS) for (const v of SPEEDS) for (const steer of STEER) for (const [vl, r] of SLIDE) for (const inp of inputs) {
    const s = new CarSim(pad); s.spec = c; s.place(0, 0, 0, 0); s.vf = v; s.vl = vl; s.r = r;
    const e0 = energy(s); if (!e0) continue; let low = e0;
    for (let i = 0; i < 180; i++) { s.step(dt, I({ steer, ...inp }), wet); const e = energy(s), gain = (e - low) / e0; if (!(gain <= worst.gain)) worst = { gain, car: c.name, v, vl, r, steer, ...inp, t: +(i * dt).toFixed(2), speed: +s.speed.toFixed(1) }; low = Math.min(low, e); }
  }
  return worst;
}
test('B1: with no throttle the car never gains energy', () => {
  for (const [name, inputs] of [['coasting', [{}]], ['handbrake', [{ hand: true }]]]) { const w = worstGain(inputs); console.log(name, JSON.stringify(w)); assert.ok(w.gain < 1e-3, `${name}: ${JSON.stringify(w)}`); }
});
test('B1: holding S while turning never exceeds the reverse limit', () => {
  const LIMIT = 20 / MPH; let worst = { over: -1e9 };
  for (const c of CARS) for (const v of SPEEDS) for (const steer of STEER) for (const [vl, r] of SLIDE) for (const hand of [false, true]) {
    const s = new CarSim(pad); s.spec = c; s.place(0, 0, 0, 0); s.vf = v; s.vl = vl; s.r = r; const start = Math.sqrt(2 * energy(s) / c.mass);
    for (let i = 0; i < 900; i++) { s.step(dt, I({ brake: 1, steer, hand })); const over = s.speed - Math.max(LIMIT, start * 1.001); if (!(over <= worst.over)) worst = { over, speed: s.speed * MPH, car: c.name, v, vl, r, steer, hand, t: +(i * dt).toFixed(2) }; }
    if (s.speed > LIMIT) worst = { over: 99, speed: s.speed * MPH, car: c.name, v, vl, r, steer, hand, t: 'end' };
  }
  console.log('reverse', JSON.stringify(worst)); assert.ok(worst.over <= 0, JSON.stringify(worst));
});
