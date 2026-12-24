// All sound is synthesised; there are no audio files.
export class Sound {
  constructor() { this.vol = 0.6; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const c = (this.ctx = new AudioContext()), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }; this.master = g(this.vol, c.destination); const comp = c.createDynamicsCompressor(); comp.connect(this.master);
    this.eg = g(0, comp); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 1.2; this.lp.connect(this.eg); this.osc = [['sawtooth', 1, 0.34], ['square', 0.5, 0.26], ['triangle', 2.01, 0.2]].map(([t, m, v]) => { const o = c.createOscillator(); o.type = t; o.connect(g(v, this.lp)); o.start(); return [o, m]; });
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; const nz = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const k = c.createBiquadFilter(); k.type = type; k.frequency.value = f; k.Q.value = q; const v = g(0, comp); s.connect(k).connect(v); s.start(); return [v, k]; }; this.wind = nz('bandpass', 420, 0.4); this.skid = [nz('bandpass', 1150, 7), nz('bandpass', 950, 7)]; this.scrub = nz('lowpass', 340, 0.5); this.rain = nz('highpass', 2600, 0.3); this.comp = comp; this.g = g;
  }
  set volume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  /** s is the CarSim: pitch follows real engine speed, so gear changes are heard, and each axle squeals on its own slip. */
  update(s, inp, wet, on) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k), load = s.load, v = s.speed, f = Math.max(20, s.spec.idle * 3.9 * s.rpm), soft = s.kind === 0 || s.kind > 2, ground = on && !s.air;
    for (const [o, m] of this.osc) set(o.frequency, f * m, 0.025); set(this.lp.frequency, 200 + s.rpm * 1500 + load * 1100, 0.03); set(this.eg.gain, on ? 0.075 + load * 0.1 + s.rpm * 0.06 : 0, s.shifting ? 0.02 : 0.05);
    set(this.wind[0].gain, on ? Math.min(0.32, v * v * 0.00022 + (soft && v > 1 ? 0.07 : 0)) : 0); set(this.wind[1].frequency, 260 + v * 16);
    [[s.slipF, s.skidF, 1150], [s.slipR, s.skidR, 950]].forEach(([slip, skid, hz], i) => { set(this.skid[i][0].gain, ground && !soft ? slip * (wet ? 0.08 : 0.3) : 0, 0.04); set(this.skid[i][1].frequency, hz + Math.min(skid, 14) * 28); });
    set(this.scrub[0].gain, ground ? s.slip * (soft ? 0.3 : 0.07) : 0); set(this.rain[0].gain, wet && on ? 0.035 : 0);
  }
  thud(k) { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = 240 + k * 60; v.gain.setValueAtTime(Math.min(0.9, 0.12 + k * 0.06), c.currentTime); v.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.3); s.connect(f).connect(v).connect(this.comp); s.start(); s.stop(c.currentTime + 0.32); }
  horn(on) { if (!this.ctx) return; if (on && !this.h) { this.h = [392, 494].map((f) => { const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; const v = this.g(0.05, this.comp); o.connect(v); o.start(); return o; }); } else if (!on && this.h) { this.h.forEach((o) => o.stop()); this.h = null; } }
}
