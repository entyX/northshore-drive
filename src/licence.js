/**
 * Licences: a car licence is something everybody has here; motorcycles need an endorsement, and heavy trucks and buses a
 * commercial licence. Each is earned with a few questions and a short course seen from above, driven with the mouse. The top
 * half is rules only and runs in Node. The questions follow the general ideas of the Washington driver guides, in our own words.
 */
import { LICENCES } from './catalog.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;

/** Where the tests are held, and what they cost. */
export const OFFICES = [
  { id: 'dol', name: 'Worthington Licensing', at: [-1079, -54], give: 'moto', fee: 50, sub: 'Motorcycle endorsement' },
  { id: 'cdl', name: 'Cascadia College truck yard', at: [-53, -63], give: 'cdl', fee: 180, sub: 'Commercial licence' },
  { id: 'lift', name: 'Pacific Topsoils yard office', at: [-3690, 440], give: 'lift', fee: 90, sub: 'Equipment certificate' },
];
/** [question, right answer, two wrong ones] */
export const QUESTIONS = {
  moto: [
    ['You are coming up to a bend on a motorcycle. When do you brake?', 'Before the bend, while upright', 'In the middle of it, leaning over', 'After it'],
    ['Which brake does most of the stopping?', 'The front one', 'The back one', 'Neither, you just let off the throttle'],
    ['A car waits to turn left across your path. What do you assume?', 'The driver has not seen you', 'The driver will wait', 'You can speed up and get past'],
    ['It has just started to rain. Where is the road most slippery?', 'On painted lines and oil in the middle of the lane', 'In the tyre tracks', 'It is the same everywhere'],
    ['How do you start a left turn at 40 mph?', 'Press the left grip forward', 'Pull the left grip back', 'Turn your head and wait'],
    ['How far behind a car do you ride?', 'Two seconds or more', 'One bike length', 'As close as you can, to be seen'],
    ['May two cars and a motorcycle share one lane?', 'No, a motorcycle has the whole lane', 'Yes, always', 'Only at night'],
    ['Gravel in the bend, and you are already in it. What now?', 'Stay smooth: no brakes, no throttle', 'Grab the front brake', 'Put a foot down'],
  ],
  cdl: [
    ['What do you do before you drive a truck out of the yard?', 'Walk around it and check brakes, tyres and lights', 'Warm up the cab', 'Nothing, the last driver did it'],
    ['A long truck turns right at a corner. Where do its back wheels go?', 'Closer to the kerb than the front ones', 'In the same tracks', 'Further out'],
    ['You drive a loaded truck down a long hill. How do you hold the speed?', 'A low gear, and short firm braking', 'Ride the brake all the way', 'Neutral saves fuel'],
    ['Air pressure drops and a buzzer sounds. What now?', 'Stop safely as soon as you can', 'Drive to the workshop across town', 'Pump the horn'],
    ['Compared with a car at 55 mph, a full truck needs', 'much more road to stop', 'the same road', 'less, it has more wheels'],
    ['A school bus ahead has red lights flashing on a two lane road.', 'Stop until they go off', 'Pass slowly', 'Sound the horn and pass'],
    ['Your truck is 13 ft 6 in high. The sign on the bridge says 13 ft 0 in.', 'Find another way', 'Let some air out and try', 'Go fast, it is an estimate'],
    ['You are tired after ten hours at the wheel.', 'Stop and sleep. The hours are limited by law', 'Open the window', 'Drink something and go on'],
  ],
  lift: [
    ['You carry a load on the forks. How high do you hold it while driving?', 'Just off the ground, tilted back', 'At eye level', 'As high as it goes'],
    ['The load is so tall that you cannot see past it.', 'Drive in reverse and look behind you', 'Lean out of the side', 'Go faster to get it over with'],
    ['A forklift starts to tip over. What do you do?', 'Stay in, hold on and lean away from the fall', 'Jump out', 'Turn the other way'],
    ['Somebody wants to ride along on the forks.', 'Never', 'If they hold on', 'Only a short way'],
    ['Before you dig, you call 811. Why?', 'They mark the pipes and cables', 'To rent the machine', 'To close the road'],
    ['An excavator works next to you. Where do you not stand?', 'Within reach of its swing', 'Where the driver sees you', 'Behind the fence'],
    ['The arm must pass below a power line.', 'Keep at least 10 feet away', 'Touch it quickly', 'Lower the cab window'],
    ['You park a wheel loader. Where does the bucket go?', 'Flat on the ground', 'All the way up', 'Halfway'],
  ],
};
export const ASK = 5, NEED = 4;
/** The questions of one test, each with its answers shuffled: [{ q, a: [text], right }]. r: a random number source. */
export function paper(kind, r = Math.random) {
  const l = [...QUESTIONS[kind]], out = []; while (out.length < ASK) { const [q, ...a] = l.splice(Math.floor(r() * l.length), 1)[0], order = a.map((t, i) => [r(), t, i]).sort((x, y) => x[0] - y[0]); out.push({ q, a: order.map((o) => o[1]), right: order.findIndex((o) => o[2] === 0) }); } return out;
}

export const newLicence = () => ({ moto: 0, cdl: 0, lift: 0 });
export const cleanLicence = (o) => ({ moto: o?.moto ? 1 : 0, cdl: o?.cdl ? 1 : 0, lift: o?.lift ? 1 : 0 });
/** What somebody would need for this vehicle and does not have, in words, or ''. A badge cannot be earned here. */
export function lacks(licence, spec) { const n = spec?.badge ? 'badge' : spec?.lic; return !n || n !== 'badge' && licence?.[n] ? '' : LICENCES[n]; }

/** Metres. Motorcycle: a slalom, a swerve and a stop. Truck: a square corner, a chicane and a dock. Gates are [x, z, x, z] and count in order. */
const row = (l) => l.map(([x, z]) => ({ x, z, down: false }));
export const COURSES = {
  moto: { size: [64, 40], start: [5, 33, Math.PI / 2], L: 2.1, W: 0.7, wb: 1.4, lock: 0.62, top: 8, pull: 4.5, brake: 7, time: 50, misses: 1, text: 'Weave between the five cones, go through the gate at the top right, and stop in the box.',
    cones: row([[14, 33], [21, 33], [28, 33], [35, 33], [42, 33], [56, 22], [62, 22], [43, 8], [43, 13], [35, 8], [35, 13], [28, 7], [28, 14], [20, 7], [20, 14]]), gates: [[14, 33, 14, 24], [21, 33, 21, 40], [28, 33, 28, 24], [35, 33, 35, 40], [42, 33, 42, 24], [56, 22, 62, 22], [43, 8, 43, 13], [35, 8, 35, 13]], box: [20, 7, 8, 7] },
  cdl: { size: [96, 60], start: [10, 52, Math.PI / 2], L: 11, W: 2.5, wb: 6.4, back: 3, lock: 0.66, top: 6.5, pull: 1.6, brake: 4.5, time: 85, misses: 2, text: 'A truck cuts its corners. Swing wide at the turn, take the chicane, and stop with the whole truck in the dock.',
    cones: row([[30, 47], [30, 57], [48, 47], [48, 57], [66, 44], [58, 44], [82, 44], [66, 32], [82, 32], [62, 27], [62, 12], [50, 23], [50, 12], [36, 29], [36, 16], [18, 16.5], [18, 23.5], [10, 16.5], [10, 23.5]]), gates: [[30, 47, 30, 57], [48, 47, 48, 57], [66, 44, 82, 44], [66, 32, 82, 32], [62, 27, 62, 12], [36, 29, 36, 16]], box: [4, 16, 16, 8] },
  lift: { size: [48, 32], start: [5, 27, Math.PI / 2], L: 3.6, W: 1.4, wb: 1.6, back: 1.1, lock: 0.95, top: 4, pull: 2.4, brake: 6, time: 60, misses: 1, text: 'Take the forklift down the aisle, around the end of the shelves, back up the next one, and stop in the box.',
    cones: row([[12, 24.5], [12, 29.5], [20, 24.5], [20, 29.5], [28, 24.5], [28, 29.5], [36, 24.5], [38, 18], [44, 18], [36, 8.5], [36, 13.5], [28, 8.5], [28, 13.5], [20, 8.5], [20, 13.5]]), gates: [[12, 24.5, 12, 29.5], [28, 24.5, 28, 29.5], [38, 18, 44, 18], [36, 8.5, 36, 13.5], [20, 8.5, 20, 13.5]], box: [6, 8, 7, 6] },
};
/** The course while it is driven. x to the right, z down, heading 0 is down, as on the map. */
export class Course {
  constructor(kind) { const c = COURSES[kind]; this.kind = kind; this.c = c; this.cones = c.cones.map((q) => ({ ...q })); [this.x, this.z, this.h] = c.start; this.v = 0; this.steer = 0; this.gate = 0; this.hits = 0; this.t = c.time; this.done = ''; this.still = 0; }
  /** The middle of the body: the position is that of the back axle. */
  get mid() { const { c } = this, o = c.L / 2 - (c.back ?? (c.L - c.wb) / 2); return [this.x + Math.sin(this.h) * o, this.z + Math.cos(this.h) * o]; }
  /** go: the button is held. (px, pz): where the pointer is. */
  step(dt, go, px, pz) {
    if (this.done) return; const { c } = this, fx = this.x + Math.sin(this.h) * c.wb, fz = this.z + Math.cos(this.h) * c.wb, want = hyp(px - fx, pz - fz) > 0.8 ? clamp(wrap(Math.atan2(px - fx, pz - fz) - this.h), -c.lock, c.lock) : 0; this.steer += clamp(want - this.steer, -2.2 * dt, 2.2 * dt); this.v = clamp(this.v + (go ? c.pull : -c.brake) * dt, 0, c.top);
    const a = [this.mid[0], this.mid[1]]; this.h = wrap(this.h + ((this.v * Math.tan(this.steer)) / c.wb) * dt); this.x += Math.sin(this.h) * this.v * dt; this.z += Math.cos(this.h) * this.v * dt; const b = this.mid, s = Math.sin(this.h), g = Math.cos(this.h);
    for (const q of this.cones) { if (q.down) continue; const dx = q.x - b[0], dz = q.z - b[1]; if (Math.abs(dx * s + dz * g) < c.L / 2 + 0.15 && Math.abs(dx * g - dz * s) < c.W / 2 + 0.15) { q.down = true; this.hits++; } }
    const G = c.gates[this.gate]; if (G && cross(a, b, G)) this.gate++; this.t -= dt; const [bx, bz, bw, bh] = c.box, inside = [[c.L / 2, 0], [-c.L / 2, 0]].every(([f]) => { const x = b[0] + s * f, z = b[1] + g * f; return x > bx - 0.6 && x < bx + bw + 0.6 && z > bz - 0.3 && z < bz + bh + 0.3; }); this.still = inside && this.v < 0.05 ? this.still + dt : 0;
    if (this.hits > c.misses) this.done = 'Too many cones'; else if (b[0] < -2 || b[1] < -2 || b[0] > c.size[0] + 2 || b[1] > c.size[1] + 2) this.done = 'You left the course'; else if (this.t <= 0) this.done = 'Out of time'; else if (this.still > 0.6) this.done = this.gate < c.gates.length ? 'You missed a gate' : 'passed';
  }
}
/** Does the way from a to b cross the line [x, z, x, z]? */
function cross(a, b, [x1, z1, x2, z2]) { const o = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]), A = [x1, z1], B = [x2, z2]; return o(a, b, x1, z1) * o(a, b, x2, z2) <= 0 && o(A, B, a[0], a[1]) * o(A, B, b[0], b[1]) <= 0 && (a[0] !== b[0] || a[1] !== b[1]); }

/** The test on screen, on the same card as other choices. T: { sheet, toast, career, save, dollars } */
export class Tests {
  constructor(T) { Object.assign(this, T); }
  get licence() { return (this.career.c.licence ||= newLicence()); }
  /** At the desk. */
  ask(o) {
    const c = this.career.c, name = LICENCES[o.give], has = this.licence[o.give]; if (has) return this.sheet.open({ title: o.name, sub: name, text: 'You already have it.', close: 'Thanks' });
    this.sheet.open({ title: o.name, sub: o.sub, text: `${ASK} questions, then a short course. ${{ moto: 'It lets you ride motorcycles on the road.', cdl: 'It lets you drive heavy trucks and buses.', lift: 'It lets you run forklifts, loaders, excavators and cranes.' }[o.give]}`, rows: [{ text: 'Take the test', note: this.dollars(o.fee), off: c.cash < o.fee ? `${this.dollars(o.fee - c.cash)} short` : '', run: () => { if (this.career.bill(o.fee)) this.write(o, paper(o.give), 0, 0); } }], close: 'Not today' });
  }
  write(o, l, i, right) {
    if (i === l.length) { if (right < NEED) return this.sheet.open({ title: 'Not this time', sub: `${right} of ${ASK} right`, text: `You need ${NEED}. Come back and try again.`, close: 'Leave' }); return this.ready(o, right); }
    const q = l[i]; this.sheet.open({ title: `Question ${i + 1} of ${ASK}`, sub: LICENCES[o.give], text: q.q, rows: q.a.map((t, k) => ({ text: t, run: () => { const ok = k === q.right; this.toast(ok ? 'Right' : `No: ${q.a[q.right].toLowerCase()}`); this.write(o, l, i + 1, right + ok); } })), close: 'Walk out' });
  }
  ready(o, right) { this.sheet.open({ title: 'Now the course', sub: right === undefined ? 'Another go' : `${right} of ${ASK} right`, text: `${COURSES[o.give].text} Hold the mouse button to go, let go to brake, and it steers toward the pointer.`, rows: [{ text: 'Start', run: () => this.drive(o) }], close: 'Walk out' }); }
  drive(o) {
    const C = new Course(o.give), [w, h] = C.c.size, k = 600 / w, box = document.createElement('canvas'), g = box.getContext('2d'), R = Math.min(2, devicePixelRatio || 1); box.width = 600 * R; box.height = h * k * R; box.className = 'course'; box.setAttribute('aria-label', 'The test course from above'); let go = false, px = C.x + 20, pz = C.z, last = 0, on = true; const at = (e) => { const r = box.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width) * w; pz = ((e.clientY - r.top) / r.height) * h; }; box.onpointerdown = (e) => { at(e); go = true; box.setPointerCapture(e.pointerId); }; box.onpointermove = at; box.onpointerup = box.onpointercancel = () => { go = false; };
    this.sheet.open({ title: 'The course', sub: `At most ${C.c.misses} ${C.c.misses > 1 ? 'cones' : 'cone'}`, body: box, close: 'Give up', quit: () => { on = false; } });
    const frame = (t) => { if (!on) return; const dt = Math.min(0.05, last ? (t - last) / 1000 : 0); last = t; for (let i = 0; i < 4; i++) C.step(dt / 4, go, px, pz); draw(g, C, k * R); if (C.done) { on = false; setTimeout(() => this.result(o, C), 500); return; } requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  }
  result(o, C) {
    if (C.done !== 'passed') return this.sheet.open({ title: 'Not passed', sub: C.done, rows: [{ text: 'Try the course again', run: () => this.ready(o) }], close: 'Leave' }); this.licence[o.give] = 1; this.save.write(); this.career.chime(true); this.sheet.open({ title: 'You passed', sub: LICENCES[o.give], text: { moto: 'You may ride any motorcycle now. Ride Motorsports sells them.', cdl: 'You may drive any truck or bus now. Matheus Lumber and Costco look for drivers with trailers.', lift: 'You may run any machine now. Sunbelt Rentals sells them.' }[o.give], close: 'Thanks' });
  }
}
function draw(g, C, k) {
  const { c } = C, [w, h] = c.size; g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#4a5054'; g.fillRect(0, 0, w, h); const [bx, bz, bw, bh] = c.box; g.fillStyle = 'rgba(242,176,30,.25)'; g.fillRect(bx, bz, bw, bh); g.strokeStyle = '#f2b01e'; g.lineWidth = 0.4; g.strokeRect(bx, bz, bw, bh);
  c.gates.forEach(([a, b, x, z], i) => { if (i < C.gate) return; g.strokeStyle = i === C.gate ? '#fff' : 'rgba(255,255,255,.28)'; g.lineWidth = i === C.gate ? 0.5 : 0.25; g.setLineDash([1, 1]); g.beginPath(); g.moveTo(a, b); g.lineTo(x, z); g.stroke(); g.setLineDash([]); }); for (const q of C.cones) { g.fillStyle = q.down ? '#8a4a2a' : '#ff7a2b'; g.beginPath(); g.arc(q.x, q.z, 0.55, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(q.x, q.z, 0.22, 0, 7); g.fill(); }
  const [x, z] = C.mid; g.save(); g.translate(x, z); g.rotate(-C.h); const L = c.L, W = c.W; if (C.kind === 'moto') { g.fillStyle = '#16181a'; g.fillRect(-0.18, -L / 2, 0.36, L); g.fillStyle = '#c4372e'; g.fillRect(-0.32, -0.3, 0.64, 1); g.fillStyle = '#f7f8f4'; g.beginPath(); g.arc(0, -0.1, 0.32, 0, 7); g.fill(); } else { g.fillStyle = '#eef0ec'; g.fillRect(-W / 2, -L / 2, W, L * 0.72); g.fillStyle = '#00634a'; g.fillRect(-W / 2, L * 0.25, W, L * 0.25); g.fillStyle = '#1b2326'; g.fillRect(-W / 2 + 0.2, L * 0.4, W - 0.4, L * 0.05); } g.restore();
  g.fillStyle = '#fff'; g.font = '700 2.6px Overpass, sans-serif'; g.textAlign = 'right'; g.fillText(`${Math.ceil(C.t)} s`, w - 1.5, h - 1.5); g.textAlign = 'left'; g.fillText(`${C.hits} ${C.hits === 1 ? 'cone' : 'cones'}`, 1.5, h - 1.5);
}
