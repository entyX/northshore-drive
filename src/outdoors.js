/**
 * The outdoors in the campaign: what boats and helicopters cost to rent or buy, and the paid adventures Andy hands out.
 * Rules only, no drawing, so it runs in Node.
 */
import { DAY } from './life-sim/clock.js';
/** Dollars. rent: for one game day. */
export const HIRE = { kayak: { rent: 15, buy: 390 }, canoe: { rent: 18, buy: 560 }, sup: { rent: 12, buy: 340 }, rowboat: { rent: 20, buy: 850 }, pedalo: { rent: 14, buy: 690 }, raft: { rent: 30, buy: 980 }, jetski: { rent: 75, buy: 7900 }, sailboat: { rent: 90, buy: 9400 }, speedboat: { rent: 140, buy: 26500 }, yacht: { rent: 600, buy: 385000 }, heli: { rent: 750, buy: 620000 } };
export const newOutdoors = () => ({ own: [], rent: {}, quest: null, done: {} });
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), hyp = Math.hypot;
export function cleanOutdoors(s) {
  const o = newOutdoors(); if (!obj(s)) return o; for (const k of Object.keys(HIRE)) { if (Array.isArray(s.own) && s.own.includes(k)) o.own.push(k); if (obj(s.rent) && has(s.rent, k) && s.rent[k] > 0 && Number.isFinite(s.rent[k])) o.rent[k] = s.rent[k]; }
  const known = (id) => typeof id === 'string' && /^[a-z]+\d*$/.test(id); if (obj(s.done)) for (const [k, n] of Object.entries(s.done).slice(0, 40)) if (known(k) && Number.isInteger(n) && n > 0) o.done[k] = Math.min(n, 9999); const q = s.quest; if (obj(q) && known(q.id)) o.quest = { id: q.id, on: false, at: 0, m: Number.isFinite(q.m) && q.m > 0 ? Math.min(q.m, 1e5) : 0 }; return o;
}
/** May this kind be taken now? A raft for Andy's rapids is on him. */
export const mayTake = (o, kind, minute, quests = []) => !HIRE[kind] || o.own.includes(kind) || o.rent[kind] > minute || kind === 'raft' && !!quests.find((q) => q.id === o.quest?.id && q.kind === 'rapid');
export const rentOut = (o, kind, minute) => { o.rent[kind] = minute + DAY; };
export const buyOut = (o, kind) => { if (!o.own.includes(kind)) o.own.push(kind); delete o.rent[kind]; };

/** Every adventure on this map: { id, kind, text, why, pay, x, z, name, pts?, kinds?, metres? }. pay is what the first time brings. */
export function questsOf(w) {
  const a = w.adventure, out = []; if (!a) return out; const round = (n) => Math.round(n / 5) * 5, line = (p) => { const l = []; for (let i = 0; i + 1 < p.length; i += 2) l.push([p[i] / 10, p[i + 1] / 10]); return l; };
  const dock = a.docks[0]; if (dock) { const x = dock.x / 10, z = dock.z / 10; out.push({ id: 'dock', kind: 'go', text: 'Ride a bike to Kenmore Shores', why: 'Go and look at the boats for me. By BIKE. If you drive, I will know.', pay: 85, x, z, name: 'Kenmore Shores' }, { id: 'paddle', kind: 'far', kinds: ['kayak', 'canoe', 'sup'], metres: 700, text: 'Paddle 700 meters', why: 'Boats are bikes for ducks. Paddle one and tell me what the ducks said.', pay: 110, x, z, name: 'Kenmore Shores' }, { id: 'jet', kind: 'far', kinds: ['jetski'], metres: 2500, text: 'Ride a jet ski for 2.5 kilometers', why: 'I was banned from jet skis. You are not. Do it for both of us.', pay: 240, x, z, name: 'Kenmore Shores' }); }
  a.rapids.forEach((r, i) => { const pts = line(r.pts); out.push({ id: `rapid${i}`, kind: 'rapid', kinds: ['raft', 'kayak', 'canoe'], pts, wide: r.half + 6, text: `Run the ${r.name}`, why: 'The raft is paid for. The hospital is not. Go all the way down.', pay: 190, x: pts[0][0], z: pts[0][1], name: r.name }); });
  a.trails.forEach((t, i) => { const pts = line(t.pts); out.push({ id: `trail${i}`, kind: 'trail', pts, wide: 9, text: `Ride ${t.name}`, why: 'Top to bottom. I left a bike at the top. It has a name. Do not ask it.', pay: round(70 + t.len * 0.08 + t.drop * 0.8), x: pts[0][0], z: pts[0][1], name: t.name }); });
  const pad = a.pads[0]; if (pad) out.push({ id: 'jump', kind: 'jump', text: 'Jump out of a helicopter', why: 'Up, out, parachute, feet. In that order. Rent the helicopter on the roof in downtown Bothell.', pay: 1150, x: pad.lift[0] / 10, z: pad.lift[1] / 10, name: 'Helipad, downtown Bothell' }); return out;
}
/** A second time pays less. */
export const payOf = (o, q) => (o.done[q.id] ? Math.round((q.pay * 0.6) / 5) * 5 : q.pay);
/** The three adventures Andy has today: what was done least comes first, near ones before far ones. */
export function offers(o, quests, at) { const first = (q) => (q.id === 'dock' ? 0 : 1), d = (q) => hyp(q.x - at.x, q.z - at.z) + (q.id === 'jump' ? 9000 : 0), l = [...quests].sort((a, b) => (o.done[a.id] || 0) - (o.done[b.id] || 0) || first(a) - first(b) || d(a) - d(b)), out = []; for (const q of l) if (out.length < 3 && !out.some((p) => p.kind === q.kind)) out.push(q); return out; }
/**
 * One step of the adventure under way. s: { x, z, dt, speed, ride: what is ridden or null, bike: is that a bike, walking }.
 * Returns 'start', 'off', 'done' or ''.
 */
export function follow(q, T, s) {
  if (T.kind === 'go') return s.bike && hyp(s.x - T.x, s.z - T.z) < 22 ? 'done' : '';
  if (T.kind === 'far') { if (!T.kinds.includes(s.ride)) return ''; q.m += s.speed * s.dt; return q.m >= T.metres ? 'done' : ''; }
  if (T.kind === 'jump') { if (s.ride === 'chute') { if (q.on) return ''; q.on = true; return 'start'; } return q.on && s.walking ? 'done' : ''; }
  const right = T.kind === 'trail' ? s.bike : T.kinds.includes(s.ride), d = (i) => hyp(T.pts[i][0] - s.x, T.pts[i][1] - s.z), last = T.pts.length - 1;
  if (!q.on) { if (!right || d(0) > T.wide + 6) return ''; q.on = true; q.at = 0; return 'start'; }
  if (right) for (let i = Math.min(last, q.at + 8); i > q.at; i--) if (d(i) < T.wide) { q.at = i; break; }
  if (q.at >= last - 1) return 'done'; if (d(q.at) > 70) { q.on = false; q.at = 0; return 'off'; } return '';
}
/** 0..1, for the bar under the goal; null when there is nothing to measure yet. */
export const partOf = (q, T) => (T.kind === 'far' ? Math.min(1, q.m / T.metres) : T.pts && q.on ? q.at / (T.pts.length - 1) : null);
export function noteOf(q, T, away) { return T.kind === 'far' ? `${Math.round(q.m)} of ${T.metres} meters` : T.kind === 'jump' ? (q.on ? 'Land on your feet' : 'Fly up, then press F to jump') : q.on ? 'Follow it to the end' : T.kind === 'go' ? `${away} to go` : `Starts ${away} from here`; }

/** The shop side of it in the game: prices at the shore, Andy's list, and the adventure under way. */
export class Outdoors {
  /** g: { camp, save, player, talk, purse, cycles, toast, setRoute, w } */
  constructor(g) { Object.assign(this, g); this.quests = questsOf(g.w); this.from = null; this.left = false; }
  get o() { return this.camp.on ? (this.save.slot.outdoors ||= newOutdoors()) : null; }
  get quest() { const q = this.o?.quest; return q ? this.quests.find((t) => t.id === q.id) || null : null; }
  usd(n) { return `$${n.toLocaleString('en-US')}`; }
  /** What the prompt adds for a boat or helicopter; nothing outside the campaign. */
  sub(kind) { const o = this.o; if (!o) return ''; const m = this.camp.life.minute; if (o.own.includes(kind)) return 'Yours'; if (o.rent[kind] > m) { const h = Math.ceil((o.rent[kind] - m) / 60); return `Rented for ${h} more hour${h > 1 ? 's' : ''}`; } return mayTake(o, kind, m, this.quests) ? 'Andy has paid for it' : `Rent for ${this.usd(HIRE[kind].rent)} a day, or buy`; }
  /** Boards at once, or asks for money first. */
  board(kind, name, go) {
    const o = this.o; if (!o || mayTake(o, kind, this.camp.life.minute, this.quests)) return go(); const p = HIRE[kind], b = this.player.body, pay = (n, then) => () => { if (!this.purse.spend(n)) return this.toast(`That costs ${this.usd(n)}. You have ${this.purse.text}`); then(); this.save.write(); go(); }; this.from = [b.x, b.z];
    this.talk.open({ name: 'Bothell Outdoor Rentals', text: `Take the ${name}?`, cash: this.purse.text, who: this, options: [{ text: 'Rent it for a day', sub: this.usd(p.rent), run: pay(p.rent, () => { rentOut(o, kind, this.camp.life.minute); this.toast(`Rented until this time tomorrow. Any ${name} will do`); }) }, { text: 'Buy one for good', sub: this.usd(p.buy), run: pay(p.buy, () => { buyOut(o, kind); this.toast(`You own a ${name} now. Use any one you find`); }) }, { text: 'Not now', run: () => {} }] });
  }
  /** Andy's answers when asked for work. menu(text, options) draws them, happy() is told when one is taken. */
  ask(menu, back, happy) {
    const o = this.o, T = this.quest; if (T) return menu(`You already have one. "${T.text}." I wrote it on my arm.`, [{ text: 'I am on it', run: back }, { text: 'Give it back', run: () => { o.quest = null; this.save.write(); this.camp.game.route = null; this.toast('Adventure handed back'); } }]);
    menu('I need footage. For the channel. You do the thing, I pay the money, nobody asks questions.', [...offers(o, this.quests, this.player.body).map((q) => ({ text: q.text, sub: this.usd(payOf(o, q)), run: () => menu(q.why, [{ text: 'I will do it', sub: this.usd(payOf(o, q)), run: () => { this.take(q); happy(); } }, { text: 'Something else', run: () => this.ask(menu, back, happy) }]) })), { text: 'Not today', run: back }]);
  }
  take(T) { this.o.quest = { id: T.id, on: false, at: 0, m: 0 }; this.left = false; this.save.write(); this.toast(T.text); this.setRoute({ x: T.x, z: T.z, name: T.name }); }
  update(dt, live) {
    if (this.talk.on && this.talk.who === this) { const b = this.player.body; if (!this.camp.on || hyp(b.x - this.from[0], b.z - this.from[1]) > 3) this.talk.end(); }
    const T = live && this.quest; if (!T) return; const o = this.o, P = this.player, b = P.body, R = P.riding ? P.ride : null, bike = !!R && !R.craft;
    if (T.kind === 'trail' && !this.left && !R && hyp(b.x - T.x, b.z - T.z) < 45) { this.left = true; const [p, n] = T.pts, h = Math.atan2(n[0] - p[0], n[1] - p[1]); this.cycles.make('trail', '#d9611e', { x: p[0], y: b.y, z: p[1], h }); this.toast('Andy left you a bike at the top'); }
    const r = follow(o.quest, T, { x: b.x, z: b.z, dt, speed: b.speed || 0, ride: R?.kind || null, bike, walking: P.walking && !P.walker.air }); if (r === 'start') this.toast(T.kind === 'jump' ? 'Now land on your feet' : 'Go! Follow it to the end'); else if (r === 'off') this.toast('You left the course. Start again from the top'); else if (r === 'done') this.done(T);
  }
  done(T) { const o = this.o, n = payOf(o, T), c = this.camp.c; o.quest = null; o.done[T.id] = (o.done[T.id] || 0) + 1; c.cash = Math.round((c.cash + n) * 100) / 100; c.earned += n; this.camp.flash(n); this.camp.chime(true); this.toast(`Adventure done. Andy paid you ${this.usd(n)}`); this.talk.say('Text from Andy', 'I watched the whole thing. I am crying. The money is real. Come back for more', 6, 2); this.save.write(); }
  /** For the goal sign. */
  get goal() { const T = this.quest, b = this.player.body; if (!T) return null; const q = this.o.quest, d = hyp(T.x - b.x, T.z - b.z) / 1609.3; return { text: T.text, note: noteOf(q, T, `${d.toFixed(1)} mi`), part: partOf(q, T) }; }
}
