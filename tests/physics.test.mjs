// Vehicle dynamics on a flat, empty pad: no city data, so this file runs in a second or two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CarSim, InputFilter } from '../src/physics.js';
import { Sound } from '../src/audio.js';
import { CARS } from '../src/vehicles.js';

const pad = { w: { bounds: [-1e6, -1e6, 1e6, 1e6] }, height: () => 0, onDeck: () => false, kind: () => 1, hit: () => null, decks: new Map() };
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
test('B1: energy also falls in the wet, with driver aids off, and at other frame rates', () => {
  for (const c of CARS) for (const fps of [20, 30, 144]) for (const wet of [false, true]) for (const steer of [-1, 0.4]) for (const [vl, r] of SLIDE) for (const hand of [false, true]) {
    const s = new CarSim(pad).setOptions({ abs: false, tc: false, esc: false, help: 'off' }); s.spec = c; s.vf = 28; s.vl = vl; s.r = r; const e0 = energy(s); let low = e0;
    for (let i = 0; i < 3 * fps; i++) { s.step(1 / fps, I({ steer, hand }), wet); const e = energy(s); assert.ok(e <= low + e0 * 1e-3, `${c.name} ${fps} fps gained ${(e - low) / e0}`); low = Math.min(low, e); }
  }
});
// Published 0-60 times, which magazines clock after a 1 ft rollout. The bus has none, so it keeps the CLAUDE.md B2 range.
const PUBLISHED = { wren: 8, alder: 7.9, heron: 4.5, cascade: 7.7, hauler: 5.9 };
test('B2: 0 to 60 and braking distances match published figures or targets', () => {
  for (const c of CARS) {
    const s = car(c.id); let t = 0, roll = 0; while (s.vf < 60 / MPH && t < 60) { s.step(1 / 120, I({ throttle: 1 })); t += 1 / 120; if (!roll && s.z >= 0.3048) roll = t; }
    s.reset(); s.vf = 60 / MPH; const z = s.z; while (s.vf > 0.05) s.step(dt, I({ brake: 1 })); const d = s.z - z, pub = PUBLISHED[c.id]; console.log(c.name.padEnd(15), '0-60', t.toFixed(2), 's,', (t - roll).toFixed(2), 's with rollout, published', pub ?? 'none', '| 60-0', d.toFixed(1), 'm');
    if (pub) assert.ok(Math.abs(t - roll - pub) < 0.4, `${c.name} 0-60 ${t - roll}`); else assert.ok(t >= 30 && t <= 40, `${c.name} 0-60 ${t}`);
    assert.ok(d >= 36 && d <= (c.bus ? 65 : 50), `${c.name} stop ${d}`);
    const kw = Math.max(...c.tq.map(([n, m]) => (n * m) / 9549)); assert.ok(Math.abs(kw / c.power - 1) < 0.04, `${c.name} torque curve gives ${kw} kW, spec says ${c.power}`); assert.equal(c.ratios.length, c.gears);
    for (const k of ['maker', 'model', 'year', 'drivetrain', 'tier', 'source']) assert.ok(c[k], `${c.name} has no ${k}`); assert.equal(c.drivetrain, c.bias === 1 ? 'FWD' : c.bias === 0 ? 'RWD' : '4WD');
  }
});
test('gearbox shifts up in order with a torque cut, and manual mode waits for the driver', () => {
  const s = car('alder'); let g = 1, cut = 0; for (let i = 0; i < 1500; i++) { s.step(dt, I({ throttle: 1 })); assert.ok(s.gear === g || s.gear === g + 1); if (s.gear !== g) assert.ok(s.shifting && s.load === 0); g = s.gear; cut += s.shifting; } assert.ok(g >= 4 && cut > 30);
  const m = car('alder').setOptions({ manual: true }); for (let i = 0; i < 900; i++) m.step(dt, I({ throttle: 1 })); assert.equal(m.gear, 1); assert.ok(m.vf < 20, 'held by the rev limiter'); assert.ok(m.shift(1)); assert.equal(m.gear, 2);
});
test('lifting off slows the car by engine braking', () => { const s = car('alder'); s.vf = 20; for (let i = 0; i < 120; i++) s.step(dt, I({})); assert.ok(s.vf < 19.4 && s.vf > 15, `${s.vf}`); });
test('S stops the car, pauses, then reverses at 15 to 20 mph', () => {
  for (const c of CARS) { const s = car(c.id); s.vf = 10; let stopped = 0; for (let i = 0; i < 1200; i++) { s.step(dt, I({ brake: 1 })); if (Math.abs(s.vf) < 0.05) stopped++; } assert.ok(stopped * dt >= 0.2 && stopped * dt < 0.8, `${c.name} paused ${stopped * dt}`); assert.ok(s.rev && s.vf < -15 / MPH && s.vf > -20 / MPH, `${c.name} ${s.vf * MPH}`); }
});
const slideOf = (s) => -Math.atan2(s.vl, s.vf) * 57.3;
test('B7: the coupe holds a 20 to 40 degree drift for 3 s on keyboard keys, then recovers', () => {
  for (const v of [14, 18, 24]) for (const lead of [0.25, 0.45]) {
    const s = car('heron'); s.vf = v; let held = 0, best = 0, rate = 0, last = 0;
    for (let i = 0; i < 420; i++) { const t = i * dt, b = slideOf(s); rate += ((b - last) / dt - rate) * 0.2; last = b; const p = b + rate * lead; s.step(dt, t < 0.4 ? I({ steer: 1, hand: t > 0.15 }) : I({ steer: p > 33 ? -1 : p < 26 ? 1 : 0, throttle: p < 38 ? 1 : 0 })); held = b >= 20 && b <= 40 ? held + dt : 0; best = Math.max(best, held); }
    let t = 0; while (t < 5 && (Math.abs(slideOf(s)) > 3 || Math.abs(s.r) > 0.1)) { s.step(dt, I({})); t += dt; } console.log(`drift from ${v} m/s held ${best.toFixed(1)} s, recovered in ${t.toFixed(1)} s`); assert.ok(best >= 3, `held ${best}`); assert.ok(t < 2.5, `recovery ${t}`); assert.ok(s.vf > 5);
  }
});
test('power in a corner: front drive pushes wide, rear drive steps out', () => {
  const run = (id, throttle) => { const s = car(id).setOptions({ tc: false, esc: false, help: 'off' }); s.vf = 11; for (let i = 0; i < 60; i++) s.step(dt, I({ steer: 0.7, throttle: 0.15 })); let slide = 0; for (let i = 0; i < 75; i++) { s.step(dt, I({ steer: 0.7, throttle })); slide = Math.max(slide, slideOf(s)); } return { yaw: s.h, slide }; };
  const f0 = run('wren', 0.15), f1 = run('wren', 1), r1 = run('heron', 1); console.log('wren turned', f0.yaw.toFixed(2), 'gentle,', f1.yaw.toFixed(2), 'full power, slide', f1.slide.toFixed(0), '| heron slide', r1.slide.toFixed(0)); assert.ok(f1.yaw < f0.yaw * 0.95 && f1.slide < 8); assert.ok(r1.slide > 20);
});
test('normal keyboard driving stays tidy with the default aids', () => {
  for (const c of CARS) for (const v of [8, 15, 25]) for (const wet of [false, true]) { const s = car(c.id); s.vf = v; for (let i = 0; i < 240; i++) { s.step(dt, I({ throttle: 1, steer: i < 120 ? 1 : -1 }), wet); assert.ok(Math.abs(slideOf(s)) < 18, `${c.name} at ${v} slid ${slideOf(s)}`); } }
});
test('no jolt while crossing walking pace, speeding up or slowing down', () => {
  for (const c of CARS) for (const from of [0, 8]) { const s = car(c.id); s.vf = from; for (let i = 0; i < 30; i++) s.step(dt, I({ steer: 0.5 })); let r = s.r, worst = 0, k0 = null; for (let i = 0; i < 240; i++) { s.step(dt, I({ steer: 0.5, throttle: from ? 0 : 0.35, brake: from ? 0.15 : 0 })); if (s.rev || s.speed < 0.3) { r = s.r; k0 = null; continue; } const k = s.r / s.speed; if (k0 !== null && s.speed > 1 && s.speed < 6) worst = Math.max(worst, Math.abs(k - k0)); k0 = k; assert.ok(Math.abs(s.r - r) < 0.05, `${c.name} yaw jumped ${s.r - r} at ${s.speed}`); r = s.r; } assert.ok(worst < 0.008, `${c.name} path curvature jumped ${worst}`); }
});
test('keys ramp, analogue pads pass straight through', () => {
  const f = new InputFilter(), raw = { throttle: 1, brake: 0, steer: 1, hand: false }; f.update(0.1, raw, 0); assert.ok(f.throttle > 0.2 && f.throttle < 0.4 && f.steer < 1); for (let i = 0; i < 6; i++) f.update(0.05, raw, 0); assert.equal(f.throttle, 1); f.update(1 / 60, { ...raw, throttle: 0.43, steer: -0.3 }, 20); assert.equal(f.throttle, 0.43); assert.equal(f.steer, -0.3); f.reset(); f.update(1 / 60, { ...raw, analog: true }, 20); assert.equal(f.throttle, 1);
});
test('handbrake locks the rear wheels only; ABS keeps the wheels turning', () => {
  const s = car('heron'); s.vf = 20; for (let i = 0; i < 20; i++) s.step(dt, I({ hand: true })); assert.ok(s.lockR && s.wr === 0 && s.wf > 10 && s.slipR > 0.5 && s.slipF < 0.1);
  for (const abs of [true, false]) { const b = car('alder').setOptions({ abs }); b.vf = 25; for (let i = 0; i < 40; i++) b.step(dt, I({ brake: 1 })); assert.equal(b.wf > b.vf * 0.7, abs, `abs ${abs} wheel ${b.wf} car ${b.vf}`); }
});
test('grass and rain lengthen stopping distances', () => { const stop = (kind, wet) => { const s = new CarSim({ ...pad, kind: () => kind }); s.spec = CARS[1]; s.vf = 20; while (s.vf > 0.05) s.step(dt, I({ brake: 1 }), wet); return s.z; }; const dry = stop(1, false); assert.ok(stop(1, true) > dry * 1.15 && stop(0, false) > dry * 1.15); });
test('body settles on its springs and leans with the ground', () => {
  const s = new CarSim({ ...pad, height: (x) => x * 0.15 }); s.spec = CARS[0]; for (let i = 0; i < 120; i++) s.step(dt, I({})); assert.ok(s.roll < -0.1, 'left side higher is negative roll, which main.js draws as left side up'); assert.ok(s.speed === 0, 'parked cars hold on a side slope');
  const b = car('alder'); b.vf = 25; let dive = 0; for (let i = 0; i < 40; i++) { b.step(dt, I({ brake: 1 })); dive = Math.min(dive, b.sq); } assert.ok(dive < -0.01); for (let i = 0; i < 600; i++) b.step(dt, I({ hand: true })); assert.ok(b.speed === 0 && Math.abs(b.sq) < 0.004 && Math.abs(b.heave) < 0.004);
});
test('sound follows engine speed and slip without bad values', () => {
  const param = (n) => ({ value: 0, setTargetAtTime(v) { assert.ok(Number.isFinite(v), n); this.value = v; }, setValueAtTime() {} }), node = () => ({ gain: param('gain'), frequency: param('frequency'), Q: param('Q'), connect: (n) => n, start() {}, stop() {} }); globalThis.AudioContext = class { constructor() { this.sampleRate = 100; this.currentTime = 0; } createGain() { return node(); } createOscillator() { return node(); } createBiquadFilter() { return node(); } createDynamicsCompressor() { return node(); } createBufferSource() { return node(); } createBuffer(a, n) { return { getChannelData: () => new Float32Array(n) }; } resume() {} };
  const a = new Sound(); a.start(); const s = car('heron'), inp = I({ throttle: 1 }); let drop = 0, last = 0, g = 1; for (let i = 0; i < 500; i++) { s.step(dt, inp); a.update(s, inp, false, true); const f = a.osc[0][0].frequency.value; if (s.gear !== g) { last = f; g = s.gear; } drop = Math.max(drop, last - f); } assert.ok(drop > 10, 'pitch falls on an upshift');
  const quiet = a.skid[1][0].gain.value; for (let i = 0; i < 25; i++) { s.step(dt, I({ hand: true })); a.update(s, I({ hand: true }), false, true); } assert.ok(a.skid[1][0].gain.value > quiet + 0.1, 'locked rear tyres squeal');
});
test('a step is cheap enough for nine cars', () => { const s = car('heron'); const t = performance.now(); for (let i = 0; i < 60000; i++) s.step(1 / 120, I({ throttle: 0.6, steer: 0.3 })); const us = ((performance.now() - t) / 60000) * 1000; console.log(`${us.toFixed(2)} us per physics step without map lookups`); assert.ok(us < 20); });
