/**
 * Buying, selling and mending cars at real places in town. The first half is rules only and runs in Node: what each dealer has
 * this week, what a repair costs, and what a damaged car is still worth. The prices are made up for the game.
 */
import { ALL_CARS, HAND_CARS, isFree, rankOf, specOf, title } from './cars.js';
import { MOTOS, RARE, RANKS, TRUCKS } from './catalog.js';
import { lacks } from './licence.js';
import { arriveOnFoot } from './arrive.js';
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), hyp = Math.hypot;

/** range: the cheapest and dearest car they sell. cheap: how many come from the bottom of the list, for a first car. */
export const DEALERS = [
  { id: 'lot', name: 'Brooks Biddle Automotive', sub: 'Trade-ins and family cars', at: [-1517, 247], range: [900, 48000], cheap: 5 },
  { id: 'flamingo', name: 'Flamingo Motors', sub: 'Cheap cars, sold as they stand', at: [-4508, 264], range: [200, 9500], cheap: 8 },
  { id: 'gallery', name: 'Best Gallery Auto', sub: 'Used cars for every budget', at: [-4363, 1059], range: [4000, 32000], cheap: 1 },
  { id: 'buttera', name: 'Buttera Motors', sub: 'Newer cars, trucks and performance', at: [-1246, 3516], range: [28000, 140000], cheap: 0 },
  { id: 'ride', name: 'Ride Motorsports', sub: 'Motorcycles and quads', at: [2688, -679], range: [300, 1e9], cheap: 3, sells: 'moto' },
  { id: 'sunbelt', name: 'Sunbelt Rentals', sub: 'Vans, trucks, semis and machines, sold after their rental years', at: [2762, -914], range: [9000, 1e9], cheap: 0, sells: 'work' },
  { id: 'exotic', name: 'Sports Cars International', sub: 'Exotics and collector cars', at: [-1564, 421], range: [90000, 1e9], cheap: 0 },
];
export const MECHANICS = [
  ['Midas', -1532, 643], ['Carstar', -3828, 391], ['Gerber Collision & Glass', 3120, -507], ['R&G Auto Body', 2852, -906], ['K&M Automotive', 2846, -1003], ['F&F Auto Clinic', -1221, -6696], ['Northwest Automotive', -1111, -7015], ['Bothell Toyota Specialists', -1096, -5744], ['Best Auto Repair', -1148, -6732], ['Kenmore Automotive', -5193, 185], ['Automotive Inc', -3583, 463], ['Sunset Transmission', -4343, 1054], ['Woodinville Sports Car Service', 1445, 342], ['Jiffy Lube', 2446, 607],
].map(([name, x, z], i) => ({ id: `fix${i}`, name, at: [x, z] }));
const EACH = 26, POOLS = { cars: ALL_CARS.filter((c) => !c.bus && !c.police && !c.only), moto: [...MOTOS, ...TRUCKS.filter((c) => c.type === 'quad' || c.type === 'utv')].filter((c) => !c.badge), work: TRUCKS.filter((c) => !c.badge && !/^(quad|utv|rig.*)$/.test(c.type)) };
/** What a dealer has in a given week, cheapest first. The same for everybody in that week. */
export function stockOf(d, week) {
  const SELLABLE = POOLS[d.sells || 'cars'];
  const k = (c) => hash(`${d.id}/${week}/${c.id}`), pick = (l, n) => l.map((c) => [k(c), c]).sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]); const fit = SELLABLE.filter((c) => c.price >= d.range[0] && c.price <= d.range[1]), low = d.cheap ? SELLABLE.filter((c) => c.price < (d.range[0] < 1000 ? 1000 : d.range[0] * 1.6) && c.price >= Math.min(d.range[0], 300)) : [];
  // spread over the ranks, so one week is not all one kind
  const by = new Map(); for (const c of fit) { const r = rankOf(c); if (!by.has(r)) by.set(r, []); by.get(r).push(c); } const each = Math.ceil((EACH - d.cheap) / by.size), out = new Set(pick(low, d.cheap)); for (const l of by.values()) for (const c of pick(l, each)) out.add(c); return [...out].slice(0, EACH + 6).sort((a, b) => a.price - b.price);
}

/** Damage kept with a car you own: e engine left, p pull of the steering, b the dents. */
export const hurtOf = (v) => { const e = v.wear?.engine ?? 1, p = v.wear?.pull ?? 0, b = v.bends || []; return e < 0.995 || p || b.length ? { e: Math.round(e * 1000) / 1000, p: Math.round(p * 1e4) / 1e4, b: b.slice(0, 24) } : null; };
export function cleanHurt(o) { const out = {}; if (!o || typeof o !== 'object') return out; for (const [k, h] of Object.entries(o).slice(0, 200)) if (/^[a-z0-9-]{1,48}$/.test(k) && h && Number.isFinite(h.e) && Number.isFinite(h.p)) out[k] = { e: clamp(h.e, 0, 1), p: clamp(h.p, -0.085, 0.085), b: (Array.isArray(h.b) ? h.b : []).filter((q) => Array.isArray(q) && q.length === 8 && q.every((n) => Number.isFinite(n) && Math.abs(n) < 60)).slice(0, 24) }; return out; }
const five = (n) => Math.max(5, Math.round(n / 5) * 5);
/** What a shop asks: { engine, wheels, body, all }, in dollars; 0 for what is fine. Dear cars have dear parts. */
export function quote(c, h) { if (!h) return { engine: 0, wheels: 0, body: 0, all: 0 }; const engine = h.e < 0.995 ? five((1 - h.e) * (70 + c.price * 0.14)) : 0, wheels = h.p ? five(35 + Math.abs(h.p) * (400 + c.price * 0.05)) : 0, body = h.b.length ? five(Math.min(1, h.b.length / 12) * (60 + c.price * 0.07)) : 0; return { engine, wheels, body, all: engine + wheels + body }; }
/** Share of its price a car is still worth, 0.2 to 1. */
export const condition = (h) => (h ? clamp(0.35 + 0.65 * h.e - Math.min(0.22, h.b.length * 0.015) - Math.abs(h.p) * 0.6, 0.2, 1) : 1);
const round = (n) => { const s = n < 1000 ? 10 : n < 20000 ? 50 : 500; return Math.round(n / s) * s; };
/** What a dealer gives for your own car. */
export const offerFor = (c, h) => Math.max(40, round(c.price * (/Holds|collector/i.test(c.note || '') ? 0.78 : 0.66) * condition(h)));
/** Words for how bad it is. */
export const stateOf = (h) => { if (!h) return 'In good order'; const l = []; if (h.e <= 0) l.push('the engine is dead'); else if (h.e < 0.35) l.push('the engine barely runs'); else if (h.e < 0.7) l.push('the engine is weak'); else if (h.e < 0.995) l.push('the engine took a knock'); if (h.p) l.push(Math.abs(h.p) > 0.04 ? 'it pulls hard to one side' : 'it pulls a little to one side'); if (h.b.length) l.push(h.b.length > 8 ? 'the body is badly bent' : 'there are dents'); const t = l.join(', '); return t[0].toUpperCase() + t.slice(1); };

/** The places in the running game. tools: { w, ground, roads, player, fleet, save, career, impact, wear, sheet, toast, open(dealer), mended(v), dollars } */
export class Motors {
  constructor(tools) { Object.assign(this, tools); this.spots = new Map(); this.t = 0; this.dealer = null; this.shop = null; }
  get slot() { return this.save.slot; }
  get camp() { return this.save.mode === 'campaign'; }
  get week() { return this.camp ? Math.floor(this.slot.life.minute / 10080) : Math.floor(Date.now() / 6048e5); }
  owns(id) { return this.slot.owned.includes(id); }
  /** Where one gets out: on foot in front of the place. */
  spot(p) { let s = this.spots.get(p.id); if (!s) { const at = arriveOnFoot(this.w, this.ground, this.roads, ...p.at); this.spots.set(p.id, (s = { x: at.x, z: at.z, h: at.h })); } return s; }
  near(list, x, z, r) { let best = null; for (const p of list) { if (hyp(p.at[0] - x, p.at[1] - z) > 90) continue; const s = this.spot(p), d = Math.min(hyp(s.x - x, s.z - z), hyp(p.at[0] - x, p.at[1] - z)); if (d < r && (!best || d < best.d)) best = { p, d }; } return best; }
  /** On foot: a dealer's lot, or a garage bay with your own cars. */
  offer(W) {
    const q = this.camp ? null : this.near(DEALERS, W.x, W.z, 12); if (q) return { text: 'Look at the cars', sub: q.p.name, d: 0.6, run: () => this.open(q.p) }; if (this.camp && !this.slot.owned.length) return null;
    const b = this.fleet.bays.find((o) => hyp(o.x - W.x, o.z - W.z) < 5); return b ? { text: this.camp ? 'Get one of your cars' : 'Choose a car', sub: `Garage, ${b.name}`, d: 1.3, run: () => this.open(null) } : null;
  }
  /** At the wheel, standing at a workshop. */
  get here() { const P = this.player; return P.driving && P.car.sim.speed < 0.5 ? this.shop : null; }
  prompt() { const s = this.here; return s ? { key: 'E', text: hurtOf(this.player.car) ? 'Ask for a repair' : 'Have the car looked at', sub: s.name } : null; }
  down() { const s = this.here; if (!s) return false; this.repair(s); return true; }
  repair(s) {
    const v = this.player.car, h = hurtOf(v), q = quote(v.spec, h), c = this.camp ? this.career.c : null, free = !c; if (c && this.career.wanted) { this.toast('Lose the police first'); return; }
    const can = (n) => (free || c.cash >= n ? '' : `${this.dollars(n - c.cash)} short`), row = (text, n, run) => (n ? [{ text, note: free ? 'Free' : this.dollars(n), off: can(n), run: () => { if (c && !this.career.bill(n)) return; run(); this.keep(v); this.save.write(); this.toast(`${title(v.spec)}: ${stateOf(hurtOf(v)).toLowerCase()}`); } }] : []);
    this.sheet.open({ title: s.name, sub: title(v.spec, true), text: h ? `${stateOf(h)}. ${h.e < 0.92 ? `It has ${Math.round(this.power(h.e) * 100)}% of its power left. ` : ''}${free ? '' : `As it stands, it is worth ${Math.round(condition(h) * 100)}% of its price.`}` : 'Nothing to do here. It is in good order.', rows: [...row('Repair everything', q.engine && q.wheels + q.body ? q.all : q.wheels && q.body ? q.all : 0, () => this.mended(v)), ...row('Repair the engine', q.engine, () => { v.wear.engine = 1; this.wear.tell(v); }), ...row('Straighten the steering', q.wheels, () => { v.wear.pull = 0; this.wear.tell(v); }), ...row('Repair the bodywork', q.body, () => this.impact.repair(v))], close: h ? 'Leave it' : 'Thanks' });
  }
  /** Writes down how an owned car is doing. */
  keep(v) { if (!v || v.stolen || !this.owns(v.spec.id)) return; const h = hurtOf(v); if (h) this.slot.hurt[v.spec.id] = h; else delete this.slot.hurt[v.spec.id]; }
  /** An owned car comes back the way it was left. */
  restore(v) { const h = !v.stolen && this.slot.hurt?.[v.spec.id]; if (!h) return v; Object.assign(this.wear.of(v), { engine: h.e, pull: h.p }); this.wear.tell(v); v.bends = h.b.map((b) => [...b]); for (const b of h.b) this.impact.fold(v, v.vis, v.spec, b); return v; }
  /** Sells an owned car. Returns what it brought in. */
  sell(id) { const c = specOf(id), slot = this.slot, i = slot.owned.indexOf(id); if (i < 0) return 0; const n = offerFor(c, slot.hurt[id]); slot.owned.splice(i, 1); delete slot.hurt[id]; delete slot.paint[id]; for (const v of [...this.fleet.list]) if (v.spec.id === id && v.keepsake && !v.stolen) { if (this.player.car === v) { if (this.player.driving) this.player.walk(v.sim.x + 2.4, v.sim.z, v.sim.h); this.player.car = null; } this.fleet.remove(v); } if (slot.car === id) slot.car = slot.owned[0] || 'wren'; this.career.earn(n); this.save.write(); return n; }
  /** The workshop a tow truck brings a dead car to: the closest one. */
  closest(x, z) { return [...MECHANICS].sort((a, b) => hyp(a.at[0] - x, a.at[1] - z) - hyp(b.at[0] - x, b.at[1] - z))[0]; }
  /** What the garage screen lists. */
  stock() { if (this.dealer) return stockOf(this.dealer, this.week); return this.camp ? [] : HAND_CARS; }
  status(c) { return this.owns(c.id) ? 'owned' : this.camp ? 'sale' : isFree(c) ? 'free' : 'locked'; }
  update(dt) { if ((this.t -= dt) > 0) return; this.t = 0.3; const P = this.player, b = P.body; this.shop = P.driving ? this.near(MECHANICS, b.x, b.z, 26)?.p || null : null; if (P.driving) this.keep(P.car); }
}
export { RARE, RANKS };
