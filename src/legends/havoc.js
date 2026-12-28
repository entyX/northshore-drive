/** Chunks that fly and bounce, lightning, and the music of an incursion. */
import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), col = new THREE.Color();

/** Up to `n` boxes thrown about by explosions: concrete, glass, car parts. */
export class Debris {
  constructor(scene, n = 700) { this.n = n; this.list = []; this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.85 }), n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.count = 0; this.m.castShadow = true; this.m.frustumCulled = false; this.m.setColorAt(0, col.set('#fff')); scene.add(this.m); }
  /** o: { n, size, speed, up, colors, life, spread: the radius they start in, h: height they start from } */
  burst(x, y, z, o = {}) {
    const { n = 20, size = 0.4, speed = 9, up = 7, colors = ['#7a746c', '#5d5852', '#9a948a'], life = 7, spread = 1, h = 0 } = o;
    for (let i = 0; i < n; i++) { if (this.list.length >= this.n) this.list.shift(); const a = Math.random() * 6.283, v = speed * (0.3 + Math.random()), s = size * (0.35 + Math.random() * 0.9), r = Math.random() * spread; this.list.push({ x: x + Math.cos(a) * r, y: y + Math.random() * h, z: z + Math.sin(a) * r, vx: Math.cos(a) * v, vy: up * (0.4 + Math.random()), vz: Math.sin(a) * v, rx: Math.random() * 6, ry: Math.random() * 6, rz: 0, sx: s * (0.6 + Math.random()), sy: s * (0.4 + Math.random() * 0.6), sz: s * (0.6 + Math.random()), spin: (Math.random() - 0.5) * 12, t: 0, life: life * (0.6 + Math.random() * 0.6), c: colors[i % colors.length], rest: false }); }
  }
  update(dt, ground) {
    let k = 0; for (const d of this.list) { d.t += dt; if (!d.rest) { d.vy -= 9.81 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.spin * dt; d.ry += d.spin * 0.7 * dt; const g = ground ? ground.height(d.x, d.z, d.y + 1) : -1e9; if (d.y < g + d.sy / 2) { d.y = g + d.sy / 2; if (Math.abs(d.vy) < 1.5) { d.rest = true; d.vx = d.vz = 0; } else { d.vy *= -0.32; d.vx *= 0.55; d.vz *= 0.55; d.spin *= 0.5; } } } const fade = Math.min(1, (d.life - d.t) / 1.2); if (fade <= 0 || k >= this.n) continue; this.m.setMatrixAt(k, M.compose(P.set(d.x, d.y, d.z), Q.setFromEuler(E.set(d.rx, d.ry, d.rz)), S.set(d.sx * fade, d.sy * fade, d.sz * fade))); this.m.setColorAt(k++, col.set(d.c)); }
    this.list = this.list.filter((d) => d.t < d.life); this.m.count = k; if (k) { this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  }
}

/** Forked bolts from the sky. */
export class Bolts {
  constructor(scene) { this.scene = scene; this.list = []; this.light = new THREE.PointLight('#cfe6ff', 0, 160, 1.4); scene.add(this.light); }
  strike(a, b) {
    const pts = [], n = 14; for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? (1 - Math.abs(t - 0.5) * 1.2) * 3.2 : 0; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t + (Math.random() - 0.5) * j, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + (Math.random() - 0.5) * j)); }
    const group = new THREE.Group(); for (const [w, c, o] of [[0, '#ffffff', 1], [0.35, '#9fd4ff', 0.6], [-0.35, '#bfe0ff', 0.5]]) { const g = new THREE.BufferGeometry().setFromPoints(pts.map((p, i) => p.clone().add(new THREE.Vector3(i && i < n ? w * Math.random() : 0, 0, i && i < n ? w * Math.random() : 0)))); group.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, fog: false, toneMapped: false }))); }
    for (let k = 0; k < 2; k++) { const s = 3 + Math.floor(Math.random() * (n - 6)), f = [pts[s]]; let p = pts[s].clone(); for (let i = 0; i < 5; i++) { p = p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, -(b[1] - a[1] < 0 ? 4 : -4) * Math.random(), (Math.random() - 0.5) * 6)); f.push(p); } group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(f), new THREE.LineBasicMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.6, fog: false }))); }
    this.scene.add(group); this.list.push({ group, t: 0 }); this.light.position.set(b[0], b[1] + 4, b[2]); this.light.intensity = 9000;
  }
  update(dt) { for (const q of this.list) { q.t += dt; const o = q.t < 0.25 ? (Math.random() < 0.7 ? 1 : 0.2) : 0; q.group.children.forEach((l) => { l.material.opacity = o; }); if (q.t > 0.3) { this.scene.remove(q.group); q.group.children.forEach((l) => { l.geometry.dispose(); l.material.dispose(); }); } } this.list = this.list.filter((q) => q.t <= 0.3); this.light.intensity *= Math.exp(-dt * 14); }
}

/**
 * The incursion theme, made in code: D minor, i - VI - III - VII, brass chords, a low choir, timpani on one and three
 * and a horn line on top. It schedules a little ahead, so it keeps time when the frame rate drops.
 */
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12), CHORDS = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], TUNE = [[62, 1], [69, 1], [74, 1.5], [72, 0.5], [69, 1], [65, 1], [67, 1.5], [69, 0.5], [62, 2], [70, 1], [69, 1], [65, 1.5], [67, 0.5], [64, 2], [62, 2]];
export class Anthem {
  constructor(sound) { this.sound = sound; this.on = false; this.bpm = 84; }
  get ctx() { return this.sound.ctx; }
  play() {
    const c = this.ctx; if (!c || this.on) return; this.on = true; this.out = c.createGain(); this.out.gain.value = 0; this.out.gain.linearRampToValueAtTime(0.32 * (this.sound.vol ?? 0.6), c.currentTime + 2.5); const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.verb = c.createConvolver(); const L = c.sampleRate * 2.4, b = c.createBuffer(2, L, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 2.6; } this.verb.buffer = b; const wet = c.createGain(); wet.gain.value = 0.45; this.verb.connect(wet).connect(this.out);
    this.next = c.currentTime + 0.1; this.bar = 0; this.note = 0; this.noteAt = this.next; this.timer = setInterval(() => this.ahead(), 150); this.ahead();
  }
  stop(secs = 3) { const c = this.ctx; if (!this.on || !c) return; this.on = false; clearInterval(this.timer); const o = this.out; o.gain.cancelScheduledValues(c.currentTime); o.gain.setValueAtTime(o.gain.value, c.currentTime); o.gain.linearRampToValueAtTime(0, c.currentTime + secs); setTimeout(() => o.disconnect(), secs * 1000 + 200); }
  ahead() {
    const c = this.ctx, beat = 60 / this.bpm; if (!c) return;
    while (this.next < c.currentTime + 1.2) { const t = this.next, ch = CHORDS[this.bar % 4]; for (const n of ch) { this.brass(NOTE(n), t, beat * 4); this.voice(NOTE(n + 12), t, beat * 4); } this.bass(NOTE(ch[0] - 24), t, beat * 4); this.drum(t, 1); this.drum(t + beat * 2, 0.7); if (this.bar % 2) { this.drum(t + beat * 3.5, 0.45); this.drum(t + beat * 3.75, 0.55); } this.next += beat * 4; this.bar++; }
    while (this.bar >= 2 && this.noteAt < c.currentTime + 1.2) { const [n, len] = TUNE[this.note % TUNE.length]; this.horn(NOTE(n), this.noteAt, len * beat); this.noteAt += len * beat; this.note++; }
    if (this.bar < 2) this.noteAt = this.next;
  }
  env(g, t, len, a = 0.25, peak = 1) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + len - 0.25); g.gain.linearRampToValueAtTime(0, t + len + 0.1); }
  send(node) { node.connect(this.out); node.connect(this.verb); }
  brass(f, t, len) { const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1700, t + 0.5); lp.frequency.linearRampToValueAtTime(900, t + len); for (const d of [-7, 0, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + 0.2); } this.env(g, t, len, 0.35, 0.045); lp.connect(g); this.send(g); }
  voice(f, t, len) { const c = this.ctx, g = c.createGain(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 800; bp.Q.value = 0.9; for (const d of [-12, 0, 11]) { const o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = d; v.frequency.value = 5 + Math.random(); vg.gain.value = 4; v.connect(vg).connect(o.detune); o.connect(bp); o.start(t); o.stop(t + len + 0.2); v.start(t); v.stop(t + len + 0.2); } this.env(g, t, len, 0.8, 0.06); bp.connect(g); this.send(g); }
  bass(f, t, len) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp).connect(g); this.env(g, t, len, 0.05, 0.16); g.connect(this.out); o.start(t); o.stop(t + len + 0.2); }
  horn(f, t, len) { const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, t); lp.frequency.linearRampToValueAtTime(2400, t + 0.12); for (const [m, d] of [[1, 0], [1, 5], [2, 0]]) { const o = c.createOscillator(); o.type = m === 2 ? 'square' : 'sawtooth'; o.frequency.value = f * (m === 2 ? 0.5 : 1); o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + 0.2); } this.env(g, t, Math.max(0.3, len - 0.05), 0.06, 0.07); lp.connect(g); this.send(g); }
  drum(t, k) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.45); g.gain.setValueAtTime(0.55 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9); o.connect(g); this.send(g); o.start(t); o.stop(t + 1); const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.sound.noise; f.type = 'lowpass'; f.frequency.value = 700; v.gain.setValueAtTime(0.25 * k, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.3); if (s.buffer) { s.connect(f).connect(v); this.send(v); s.start(t); s.stop(t + 0.35); } }
}
