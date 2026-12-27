/**
 * One counter worked by several players. The player who began the shift runs the station; the others hold a Mirror of it, which shows what
 * arrives and sends their presses back. Everything that arrives comes from another computer, so it is checked first. Runs in Node.
 */
import { Station } from './station.js';
const PIECE = 12000, KEEP = ['cfg', 'constructor', '__proto__'];

/** Plain data within sensible limits, whatever was sent. */
export function tame(v, deep = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.min(1e6, Math.max(-1e6, v)) : 0; if (typeof v === 'string') return v.slice(0, 240); if (typeof v === 'boolean' || v === null) return v; if (typeof v !== 'object' || deep > 6) return undefined;
  if (Array.isArray(v)) return v.slice(0, 260).map((x) => tame(x, deep + 1) ?? null); const o = {}; for (const k of Object.keys(v).slice(0, 40)) if (!KEEP.includes(k)) { const x = tame(v[k], deep + 1); if (x !== undefined) o[k] = x; } return o;
}
/** Everything worker `who` sees of a station. mine: what the player who runs it wears, as text. */
export function picture(s, who, mine, sounds = []) {
  return s.as(who, () => ({ look: { wall: s.cfg.wall, top: s.cfg.top }, room: s.room, view: s.view, goal: s.goal, marks: s.marks, left: s.left, over: s.over, note: s.note && { text: s.note.text, mood: s.note.mood, n: s.note.t }, things: s.things().map((t) => (t.look === 'me' ? { ...t, look: mine } : t)), tickets: s.tickets(), panel: s.panel(), hint: s.hint(), sounds }));
}
/** A message small enough for one packet each: [{ i, n, d }]. */
export function cut(o) { const d = JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1e3) / 1e3 : v)), n = Math.ceil(d.length / PIECE); return Array.from({ length: n }, (_, i) => ({ i, n, d: d.slice(i * PIECE, (i + 1) * PIECE) })); }
/** Puts the pieces together again. Old pictures are dropped. */
export class Joiner {
  constructor() { this.seq = -1; this.done = -1; this.parts = []; }
  add({ q, i, n, d }) {
    if (![q, i, n].every(Number.isInteger) || typeof d !== 'string' || d.length > PIECE || n < 1 || n > 12 || i < 0 || i >= n || q <= this.done || q < this.seq) return null; if (q > this.seq) { this.seq = q; this.parts = []; } this.parts[i] = d; for (let k = 0; k < n; k++) if (this.parts[k] === undefined) return null;
    this.done = q; try { return tame(JSON.parse(this.parts.join(''))); } catch { return null; }
  }
}
export class Mirror extends Station {
  /** send(id, phase, at): a press for whoever runs the counter. kinds: what can be drawn. */
  constructor(p, send, kinds) { super(p.look || {}, { n: 1 }); this.send = send; this.kinds = kinds; this.d = {}; this.rub = 0; this.take(p); }
  take(p) {
    const list = Array.isArray(p.things) ? p.things : [], seen = new Set(); this.d = { things: list.filter((t) => t && typeof t.id === 'string' && !seen.has(t.id) && seen.add(t.id) && this.kinds.has(t.kind) && [t.x, t.y, t.z].every(Number.isFinite)), tickets: (Array.isArray(p.tickets) ? p.tickets : []).filter((t) => t && Array.isArray(t.lines)), panel: p.panel?.title && Array.isArray(p.panel.buttons) ? p.panel : null, hint: String(p.hint || '') };
    this.room = p.room; if (!this.view && ['eye', 'at'].every((k) => p.view?.[k]?.length === 3) && p.view.half > 0) this.view = p.view; this.goal = Math.min(60, Math.max(1, Math.round(p.goal) || 1)); this.marks = (Array.isArray(p.marks) ? p.marks : []).filter(Number.isFinite).slice(0, this.goal); this.rest = Number.isFinite(p.left) ? p.left : null; this.over = !!p.over; if (p.note?.text && p.note.n !== this.said) { this.said = p.note.n; this.say(String(p.note.text), +p.note.mood || 0); } if (Array.isArray(p.sounds)) this.sounds.push(...p.sounds.filter((x) => typeof x === 'string').slice(0, 8));
  }
  get left() { return this.rest; }
  update(dt) { this.t += dt; if (this.rest !== null) this.rest = Math.max(0, this.rest - dt); }
  /** Dragging is reported ten times a second; it adds up to the same time. */
  act(id, phase, at) { if (phase !== 'rub') { this.rub = 0; this.send(id, phase); return; } this.rub += at || 0; if (this.rub >= 0.1) { this.send(id, 'rub', this.rub); this.rub = 0; } }
  things() { return this.d.things; } tickets() { return this.d.tickets; } panel() { return this.d.panel; } hint() { return this.d.hint; }
}
