/**
 * The car radio. Five stations play music that is written and synthesised here, note by note, because recordings of real songs
 * belong to other people. Tempo, chords and song shape follow what is popular: pop and country at 100 to 120 beats a minute, choruses
 * within the first half minute, four chords that go round. Three more channels open Spotify's own player on its own playlists.
 *   compose(station, n) is pure: the same station and number always give the same song, so it can be tested without sound.
 */
const mod = (a, n) => ((a % n) + n) % n, hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
/** bpm range, scale, chord loops as scale degrees, drum patterns over 16 steps, and which voices play. */
export const STATIONS = [
  { id: 'hits', name: 'Northshore Hits', dial: '96.5', about: 'Pop', bpm: [104, 122], scale: MAJOR, loops: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 5, 0]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x..x..x...x..x..', lead: 'bell', pad: 'saw', pluck: 1, duck: 0.6 },
  { id: 'drive', name: 'Night Drive 405', dial: '103.3', about: 'Synthwave', bpm: [84, 104], scale: MINOR, loops: [[0, 5, 2, 6], [0, 3, 5, 6], [5, 6, 0, 0], [0, 6, 5, 6]], kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', lead: 'brass', pad: 'saw', pluck: 0.7, duck: 0.35, big: true },
  { id: 'disco', name: 'Sunset Disco', dial: '98.9', about: 'Dance', bpm: [116, 126], scale: MINOR, loops: [[0, 3, 6, 2], [5, 6, 4, 0], [3, 4, 0, 0], [0, 2, 3, 4]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.', bass: 'x.xx..x.x.xx..x.', lead: 'bell', pad: 'stab', pluck: 0.5, duck: 0.7 },
  { id: 'road', name: 'Gravel Road Country', dial: '100.7', about: 'Country rock', bpm: [92, 116], scale: MAJOR, loops: [[0, 3, 4, 0], [0, 4, 5, 3], [5, 3, 0, 4], [0, 3, 0, 4]], kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.......x...x...', lead: 'steel', pad: 'strum', pluck: 0.6, duck: 0 },
  { id: 'calm', name: 'Slough Radio', dial: '88.5', about: 'Lo-fi', bpm: [74, 86], scale: MAJOR, loops: [[1, 4, 0, 5], [3, 2, 1, 0], [0, 5, 1, 4]], kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', bass: 'x.....x...x.....', lead: 'keys', pad: 'keys', pluck: 0.3, duck: 0.2, seven: true, swing: 0.16 },
];
/** Playlists made by Spotify, played by Spotify's own embedded player. */
export const SPOTIFY = [
  { id: 'sp-hits', spotify: '37i9dQZF1DXcBWIGoYBM5M', name: "Today's Top Hits", dial: 'Spotify', about: 'Real pop' }, { id: 'sp-car', spotify: '37i9dQZF1DWWMOmoXKqHTD', name: 'Songs to Sing in the Car', dial: 'Spotify', about: 'Real driving songs' }, { id: 'sp-wave', spotify: '37i9dQZF1DXdLEN7aqioXM', name: 'Retrowave // Outrun', dial: 'Spotify', about: 'Real synthwave' },
];
const A = 'Late,Golden,Wet,Second,Northbound,Slow,Paper,Quiet,Neon,Little,Last,Silver'.split(','), B = 'Exit,Summer,Ferry,Lanes,Cedar,Weekend,Signal,Mile,Rain,Porch,Avenue,Horizon'.split(','), WHO = 'The Overpass,Kid Cascadia,Maple Static,June Okafor,Blue Heron Club,Ravine,The Park and Ride,Dana Vale,Salmon Run,Two Lane Radio'.split(',');
const RHYTHM = ['x..x..x.x...x...', 'x.x.x..x..x.....', '..x.x.x.x..x....', 'x...x.x...x.x...', 'x.xx..x.x.......', '...x..x.x.x.x...'];
const FORM = [['intro', 4], ['verse', 8], ['chorus', 8], ['verse', 8], ['chorus', 8], ['bridge', 4], ['chorus', 8], ['outro', 4]];

/** One song: { title, by, bpm, root, scale, loop, form, melody: { verse, chorus, bridge } as bars of [step, degree, length], bars }. */
export function compose(st, n) {
  const r = rnd(n * 7919 + st.id.length * 101 + st.id.charCodeAt(0) * 31 + 5), pick = (l) => l[Math.floor(r() * l.length)], loop = pick(st.loops), other = pick(st.loops.filter((l) => l !== loop)), part = (high, busy) => {
    // a two-bar hook, sung again with a new ending, is what makes a tune stay in the head
    const line = (chord, pat, end) => { const out = []; let at = chord + (high ? 7 : 4) - (r() < 0.5 ? 2 : 0); for (let i = 0; i < 16; i++) { if (pat[i] !== 'x' || r() > busy) continue; const strong = i % 8 === 0; if (strong) at = chord + pick([0, 2, 4]) + (high ? 7 : 0) + (at > chord + 9 ? 0 : 2); else at += pick([-1, 1, 1, -1, 0, -2, 2]); at = clamp(at, high ? 5 : 1, high ? 13 : 9); out.push([i, at, 1]); } if (end && out.length) out[out.length - 1][1] = chord + (high ? 7 : 0); out.forEach((q, i) => { q[2] = Math.min(6, (out[i + 1]?.[0] ?? 16) - q[0]); }); return out; };
    const p1 = pick(RHYTHM), p2 = pick(RHYTHM), a = line(loop[0], p1, false), b = line(loop[1], p2, false), move = (l, d) => l.map(([s, k, len]) => [s, k + d, len]); return [a, b, move(a, clamp(loop[2] - loop[0], -1, 1)), line(loop[3], p2, true)];
  };
  const bpm = Math.round(st.bpm[0] + r() * (st.bpm[1] - st.bpm[0])); return { title: `${pick(A)} ${pick(B)}`, by: pick(WHO), bpm, root: 45 + Math.floor(r() * 9), scale: st.scale, loop, other, form: FORM, bars: FORM.reduce((s, f) => s + f[1], 0), melody: { verse: part(false, 0.75), chorus: part(true, 0.95), bridge: part(true, 0.5) }, arp: pick([[0, 2, 4, 2], [0, 4, 2, 4], [4, 2, 0, 2], [0, 2, 4, 7]]) };
}
/** Midi note of a scale degree; degrees run on past the octave. */
export const note = (song, d) => song.root + song.scale[mod(d, 7)] + 12 * Math.floor(d / 7);
/** Which part a bar belongs to: [name, bar within it]. */
export function place(song, bar) { for (const [name, n] of song.form) { if (bar < n) return [name, bar]; bar -= n; } return null; }
/** Everything that starts on one sixteenth: [voice, midi note or 0, loudness, length in steps]. */
export function events(st, song, bar, i) {
  const P = place(song, bar); if (!P) return []; const [part, at] = P, out = [], full = part === 'chorus', loop = part === 'bridge' ? song.other : song.loop, chord = loop[at % 4], hit = (s) => s[i] === 'x', drums = part !== 'intro' || at > 1, last = at === song.form.find((f) => f[0] === part)[1] - 1, triad = st.seven ? [0, 2, 4, 6] : [0, 2, 4];
  if (drums && part !== 'bridge') { if (hit(st.kick)) out.push(['kick', 0, 1, 1]); if (hit(st.snare)) out.push([st.big ? 'bigsnare' : full && !st.swing ? 'clap' : 'snare', 0, full ? 1 : 0.8, 1]); if (last && i >= 12 && part !== 'outro') out.push(['snare', 0, 0.35 + (i - 12) * 0.14, 1]); } if (part !== 'intro' && st.hat[i] !== '.') out.push([st.hat[i] === 'o' ? 'open' : 'hat', 0, i % 4 === 2 ? 0.9 : 0.5, 1]);
  if (part !== 'intro' && hit(st.bass)) out.push(['bass', note(song, chord) - 12 + (st.id === 'disco' && i % 8 === 6 ? 12 : 0), 0.9, st.id === 'road' || st.swing ? 5 : 1.7]); if (st.pad === 'strum' ? i % 8 === 0 || i === 6 || i === 14 && full : st.pad === 'stab' ? i % 8 === 2 || i === 11 : i === 0) for (const [k, d] of triad.entries()) out.push([st.pad, note(song, chord + d) + 12, (full ? 1 : 0.7) * (k ? 0.85 : 1), st.pad === 'strum' ? 5 : st.pad === 'stab' ? 1.4 : 15.5]);
  if (st.pluck && (full || part === 'intro' || part === 'bridge' || st.big) && i % 2 === 0) out.push(['pluck', note(song, chord + song.arp[(i / 2) % 4]) + 24, st.pluck * (full ? 0.9 : 0.6), 1.5]);
  const M = song.melody[part === 'chorus' ? 'chorus' : part === 'verse' ? 'verse' : 'bridge']; if (/verse|chorus|bridge/.test(part)) for (const [s, d, len] of M[at % 4]) if (s === i) { out.push([st.lead, note(song, d) + 12, full ? 1 : 0.8, len]); if (full && !st.swing) out.push([st.lead, note(song, d + 2) + 12, 0.4, len]); } return out;
}

export class Radio {
  /** sound: the game's Sound. on: { show(text, sub), hide(), player(playlist or null) }. */
  constructor(sound, on = {}) { this.sound = sound; this.on = on; this.k = 0; this.power = false; this.n = STATIONS.map((_, i) => 1 + Math.floor(Math.random() * 60) + i); this.list = [...STATIONS, ...SPOTIFY]; this.loud = 0.55; }
  get station() { return this.list[this.k]; }
  setup() { const c = this.sound.ctx; if (this.out || !c) return; this.out = c.createGain(); this.out.gain.value = 0; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000; this.mix = c.createGain(); this.duck = c.createGain(); this.dry = c.createGain(); this.duck.connect(this.dry); this.dry.connect(this.mix); this.mix.connect(this.lp).connect(this.out).connect(this.sound.comp); this.echo = c.createDelay(1); const fb = c.createGain(), wet = c.createGain(); fb.gain.value = 0.32; wet.gain.value = 0.3; this.echo.connect(fb).connect(this.echo); this.echo.connect(wet).connect(this.mix); }
  toggle() { this.power = !this.power; if (this.power) this.tune(0); else this.off(); return this.power; }
  off() { this.power = false; this.song = null; this.cut(); this.on.player?.(null); this.on.hide?.(); }
  /** The notes already on their way stop as well. */
  cut() { if (this.out) { const t = this.sound.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.02); } this.mute = 0.12; }
  tune(d) { this.k = mod(this.k + d, this.list.length); this.power = true; this.cut(); const s = this.station; if (s.spotify) { this.song = null; this.on.player?.(s); this.on.show?.(s.name, `${s.dial}, ${s.about}`); return; } this.on.player?.(null); this.sound.burst?.('bandpass', 1800, 900, 0.8, 0.05, 0.16); this.next(); }
  next() { const s = this.station; this.song = compose(s, this.n[this.k]++); this.bar = this.step = 0; this.t = 0; this.on.show?.(`${this.song.title}, ${this.song.by}`, `${s.dial} ${s.name}`); }
  /** Every frame: puts the coming third of a second on the clock. inside: behind the wheel; else it is heard through the doors, or not at all. */
  update(dt, on, inside = true) {
    const c = this.sound.ctx; if (!c) return; if (!this.power || !on || !this.song) { if (this.out && !this.hushed) { this.hushed = true; this.out.gain.setTargetAtTime(0, c.currentTime, 0.04); } this.t = 0; return; } this.setup(); this.mute = Math.max(0, (this.mute || 0) - dt); if (this.mute > 0) return; this.hushed = false; this.out.gain.setTargetAtTime(this.loud, c.currentTime, 0.08); this.lp.frequency.setTargetAtTime(inside ? 11000 : 5200, c.currentTime, 0.1);
    const S = this.song, st = this.station, len = 60 / S.bpm / 4; if (!this.t || this.t < c.currentTime - 0.3) this.t = c.currentTime + 0.05; this.echo.delayTime.value = Math.min(0.9, len * 3); while (this.t < c.currentTime + 0.32) { const at = this.t + (this.step % 2 ? len * (st.swing || 0) : 0); for (const e of events(st, S, this.bar, this.step)) this.play(e, at, len, st); this.t += len; if (++this.step > 15) { this.step = 0; if (++this.bar >= S.bars) { this.next(); return; } } }
  }
  env(to, t, a, peak, d, len) { const g = this.sound.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(peak * d, t + a, 0.12); g.gain.setTargetAtTime(0.0001, t + len, 0.05); g.connect(to); return g; }
  osc(type, f, to, t, len, cents = 0) { const o = this.sound.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(t); o.stop(t + len + 0.4); return o; }
  hiss(type, f, q, v, secs, t, to = this.dry) { const c = this.sound.ctx, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.sound.noise; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + secs); s.connect(k).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + secs + 0.02); }
  filt(to, f, t, f1 = f, secs = 0.2, q = 0.8) { const k = this.sound.ctx.createBiquadFilter(); k.type = 'lowpass'; k.Q.value = q; k.frequency.setValueAtTime(f, t); if (f1 !== f) k.frequency.exponentialRampToValueAtTime(f1, t + secs); k.connect(to); return k; }
  play([v, m, loud, steps], t, step, st) {
    const c = this.sound.ctx, f = hz(m), len = steps * step, D = this.duck, wet = (g, k) => { const s = c.createGain(); s.gain.value = k; g.connect(s).connect(this.echo); };
    if (v === 'kick') { const g = c.createGain(), o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11); g.gain.setValueAtTime(0.62, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g).connect(this.dry); o.start(t); o.stop(t + 0.3); if (st.duck) { D.gain.setValueAtTime(1 - st.duck * 0.75, t); D.gain.linearRampToValueAtTime(1, t + 0.2); } }
    else if (v === 'snare' || v === 'clap' || v === 'bigsnare') { this.hiss('bandpass', v === 'clap' ? 1500 : 2100, 0.8, 0.3 * loud, v === 'bigsnare' ? 0.42 : 0.16, t); if (v === 'clap') for (const w of [0.012, 0.024]) this.hiss('bandpass', 1300, 1.2, 0.16 * loud, 0.05, t + w); else this.osc('triangle', 190, this.env(this.dry, t, 0.002, 0.17 * loud, 0.05, 0.06), t, 0.1); }
    else if (v === 'hat' || v === 'open') this.hiss('highpass', 7500, 0.6, 0.075 * loud, v === 'open' ? 0.2 : 0.045, t);
    else if (v === 'bass') { const k = this.filt(this.env(D, t, 0.006, 0.25 * loud, 0.75, len), 900, t, 260, 0.18, 2); this.osc('sawtooth', f, k, t, len); this.osc('sine', f, k, t, len); }
    else if (v === 'saw') { const g = this.env(D, t, 0.12, 0.034 * loud, 0.85, len), k = this.filt(g, 1500, t, 2400, len * 0.8); for (const q of [-11, 7]) this.osc('sawtooth', f, k, t, len, q); }
    else if (v === 'stab') { const k = this.filt(this.env(D, t, 0.004, 0.055 * loud, 0.3, len), 3400, t, 900, 0.16, 3); this.osc('sawtooth', f, k, t, len, -6); this.osc('square', f, k, t, len, 6); }
    else if (v === 'strum') { const g = this.env(D, t + (m % 5) * 0.006, 0.003, 0.075 * loud, 0.22, len), k = this.filt(g, 3600, t, 1100, 0.3); this.osc('sawtooth', f, k, t, len, 3); this.osc('triangle', f * 2, k, t, len); }
    else if (v === 'keys') { const g = this.env(D, t, 0.006, 0.07 * loud, 0.45, len); this.osc('sine', f, g, t, len); this.osc('sine', f * 2, this.env(g, t, 0.003, 0.35, 0.1, 0.3), t, 0.4, 4); wet(g, 0.25); }
    else if (v === 'pluck') { const g = this.env(D, t, 0.003, 0.034 * loud, 0.1, len); this.osc('square', f, this.filt(g, 3000, t, 700, 0.12, 2), t, len); wet(g, 0.5); }
    else { const steel = v === 'steel', brass = v === 'brass', g = this.env(this.dry, t, brass ? 0.04 : steel ? 0.03 : 0.01, (brass ? 0.062 : 0.075) * loud, steel || brass ? 0.8 : 0.35, len * 0.92), k = this.filt(g, brass ? 900 : 4200, t, brass ? 2600 : 2200, 0.15, brass ? 1.6 : 0.7), o = this.osc(steel || brass ? 'sawtooth' : 'triangle', f, k, t, len, -4), o2 = this.osc(steel ? 'triangle' : brass ? 'sawtooth' : 'sine', v === 'bell' ? f * 2 : f, k, t, len, 5); if (steel) for (const q of [o, o2]) { q.frequency.setValueAtTime(f * 0.944, t); q.frequency.exponentialRampToValueAtTime(f, t + 0.09); } if (len > 0.35) { const l = c.createOscillator(), a = c.createGain(); l.frequency.value = 5.4; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(f * 0.006, t + 0.35); l.connect(a); a.connect(o.frequency); a.connect(o2.frequency); l.start(t); l.stop(t + len + 0.4); } wet(g, 0.4); }
  }
}
