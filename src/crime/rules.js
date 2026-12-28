/**
 * Crime in the campaign: what each crime is, who notices it, what evidence it leaves and what stolen things are worth.
 * Rules only, no drawing, so it runs in Node.
 *
 * Nothing is known by magic. A crime is known to an officer who sees it, or to a witness, who has to get through to 911 first. They
 * can only tell where it happened and what the person looked like. Cameras call nobody, but what they film goes into a case file.
 */
import { DAY, HOUR, hourOf } from '../life-sim/clock.js';
import { cleanCase, newWatch, cleanWatch } from './court.js';
import { cleanJail } from './jail.js';
/**
 * name: on the wanted sign. text: in a sentence. heat: how hard police look (law.js). weight: how much evidence of it is worth.
 * near: metres from which a passer-by notices. call: how likely somebody who noticed phones. wait: seconds before they do.
 */
export const CRIMES = {
  shoplift: { name: 'Shoplifting', text: 'shoplifting', heat: 1, weight: 1, near: 10, call: 0.8, wait: 5 }, dash: { name: 'Left without paying', text: 'leaving without paying', heat: 1, weight: 0.8, near: 12, call: 0.8, wait: 6 },
  pickpocket: { name: 'Pickpocketing', text: 'pickpocketing', heat: 1, weight: 1, near: 14, call: 0.7, wait: 5 }, package: { name: 'Package theft', text: 'taking a package', heat: 1, weight: 0.9, near: 30, call: 0.45, wait: 7 }, bike: { name: 'Bike theft', text: 'stealing a bike', heat: 2, weight: 1.2, near: 26, call: 0.45, wait: 7 },
  theft: { name: 'Car theft', text: 'stealing a car', heat: 4, weight: 2.4, near: 45, call: 0.85, wait: 4, wake: 3 }, alarm: { name: 'Attempted car theft', text: 'breaking into a car', heat: 4, weight: 1.6, near: 70, call: 0.7, wait: 5, wake: 2 },
  assault: { name: 'Assault', text: 'an assault', heat: 2, weight: 1.6, near: 38, call: 0.65, wait: 5 }, runDown: { name: 'Hit someone with a car', text: 'a hit and run', heat: 4, weight: 2.2, near: 55, call: 0.9, wait: 4 }, killed: { name: 'Killed someone', text: 'a killing', heat: 5, weight: 4, near: 60, call: 1, wait: 3, wake: 3 },
  burglary: { name: 'Burglary', text: 'a burglary', heat: 3, weight: 1.8, near: 28, call: 0.65, wait: 6, wake: 1 }, robbery: { name: 'Robbery', text: 'a robbery', heat: 4, weight: 2.6, near: 40, call: 0.95, wait: 3, wake: 3 },
  escape: { name: 'Escaped from jail', text: 'escaping from jail', heat: 5, weight: 5, near: 40, call: 1, wait: 3, wake: 4 },
};
/** Everything that can be stolen: { name, value in dollars, size 1..3, shape and colour on the bench }. The fence pays part of the value. */
export const GOODS = {
  gum: ['Chewing gum', 2, 1, 'box', '#3f9a6a'], candy: ['Chocolate bars', 5, 1, 'box', '#7a3f22'], coffee: ['Coffee beans', 18, 2, 'bag', '#4a2f22'], steak: ['Two steaks', 36, 2, 'box', '#b03a34'], razor: ['Razor blades', 42, 1, 'box', '#2f6fb0'], wine: ['Good wine', 58, 3, 'bottle', '#4a1f2c'], vitamins: ['Vitamins', 24, 1, 'can', '#d9a31e'], shampoo: ['Shampoo', 14, 2, 'bottle', '#c98fb0'],
  socks: ['Wool socks', 16, 1, 'box', '#8d8f8c'], shades: ['Sunglasses', 85, 1, 'box', '#1f2428'], perfume: ['Perfume', 96, 1, 'bottle', '#d7a5b8'], headphones: ['Headphones', 180, 2, 'box', '#23272b'], speaker: ['Speaker', 130, 3, 'can', '#2f3a45'], shirt: ['Designer shirt', 74, 2, 'box', '#6b4a86'], watch: ['Watch', 220, 1, 'box', '#c9a24a'], case: ['Phone case', 25, 1, 'box', '#d0554a'],
  tools: ['Drill', 140, 3, 'box', '#e0a21c'], bits: ['Drill bits', 32, 1, 'box', '#4a5a66'], phone: ['Phone', 260, 1, 'box', '#14181a'], rings: ['Gold ring', 190, 1, 'box', '#d8b04a'], laptop: ['Laptop', 540, 3, 'box', '#8f979a'], console: ['Game console', 390, 3, 'box', '#e9ece8'], sneakers: ['Sneakers', 110, 3, 'box', '#c4472e'], dogfood: ['Dog food', 12, 3, 'bag', '#a8743f'], sock: ['One sock', 0, 1, 'box', '#d8d2c2'], paper: ['Toilet paper', 6, 3, 'box', '#f2f0ea'], gift: ['Wedding present', 150, 2, 'box', '#d9c9e2'],
  candle: ['Candlesticks', 60, 2, 'can', '#c9a24a'], silver: ['Silver spoons', 170, 2, 'box', '#b9c0c4'], camera: ['Camera', 420, 2, 'box', '#1d2226'], jewels: ['Necklace', 610, 1, 'box', '#e4e0ea'], saw: ['Chainsaw', 230, 3, 'box', '#d9661f'],
  package: ['Unopened package', 0, 3, 'box', '#b98d5c'], bmx: ['BMX', 220, 3, 'box', '#333'], city: ['City bike', 320, 3, 'box', '#333'], road: ['Road bike', 850, 3, 'box', '#333'], trail: ['Mountain bike', 900, 3, 'box', '#333'], ebike: ['E-bike', 1300, 3, 'box', '#333'], bike: ['Bike', 300, 3, 'box', '#333'],
};
export const goodOf = (id) => { const g = GOODS[id]; return g && { id, name: g[0], value: g[1], size: g[2], shape: g[3], color: g[4] }; };
const STOCK = { market: ['gum', 'candy', 'coffee', 'steak', 'razor', 'wine', 'vitamins', 'shampoo'], tools: ['tools', 'bits', 'razor', 'gum', 'speaker', 'socks', 'vitamins'], shop: ['socks', 'shades', 'perfume', 'headphones', 'speaker', 'shirt', 'watch', 'case'] };
/** What a shop has on the shelf a thief can reach: six different things, dear ones with an alarm tag. */
export function shelfOf(name, type, rnd = Math.random) { const l = [...STOCK[/depot|hardware|lumber|mclendon|tool/i.test(name) ? 'tools' : type === 'market' ? 'market' : 'shop']], out = []; while (out.length < 6 && l.length) { const g = goodOf(l.splice(Math.floor(rnd() * l.length), 1)[0]); out.push({ ...g, tagged: g.value >= 40 }); } return out; }
/** What is in a box from a doorstep: mostly nothing much. */
const BOXES = [['case', 14], ['vitamins', 12], ['dogfood', 11], ['paper', 10], ['sock', 7], ['socks', 10], ['sneakers', 11], ['shampoo', 7], ['headphones', 6], ['gift', 5], ['wine', 4], ['console', 2], ['laptop', 1]];
export function boxOf(rnd) { let k = rnd() * BOXES.reduce((a, b) => a + b[1], 0); for (const [id, n] of BOXES) if ((k -= n) < 0) return id; return 'socks'; }

/** The same number for the same place and day, so a shared world has the same packages and cameras in it. */
export const hash = (...v) => { let a = 0x9e3779b1; for (const q of v) { a = Math.imul(a ^ Math.round(q * 10), 0x5bd1e995); a ^= a >>> 15; } return ((a >>> 0) % 100003) / 100003; };
export const isNight = (minute) => { const h = hourOf(minute); return h >= 20 || h < 6; };
/** How well somebody can be described or recognised, 0.1 to 1.3: a covered face, the dark, and distance all help. */
export const idFactor = ({ masked = false, night = false, d = 5, hat = false, glasses = false }) => Math.max(0.1, 1.25 * (masked ? 0.3 : 1) * (night ? 0.7 : 1) * (d > 18 ? 0.65 : d > 9 ? 0.85 : 1) * (hat && !masked ? 0.85 : 1) * (glasses && !masked ? 0.9 : 1));
/** The chance that somebody `d` metres away notices. facing: cosine between where they look and the crime. */
export function notices(type, { d, facing, night, masked }) { const C = CRIMES[type], r = C.near * (night ? 0.75 : 1); if (d > r) return 0; const look = facing > 0.3 ? 1 : facing > -0.3 ? 0.55 : d < 4 ? 0.45 : 0.12; return Math.min(1, look * (1 - (d / r) * 0.6) * (masked && !night ? 1.25 : 1)); }
/** Fewer people get involved in small things. A witness who does is likely to have a look first. */
export const calls = (type, night) => Math.min(1, CRIMES[type].call * (night ? 1.1 : 1));

// ---------------------------------------------------------- the save
const MOST = 24, LINES = 10;
export const newCrime = () => ({ goods: [], masked: false, met: false, sold: 0, done: 0, run: 0, last: 0, taken: [], file: { pts: 0, at: 0, warrant: false, lines: [] }, case: null, watch: newWatch(), jail: null, cars: 0, order: null });
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), whole = (v, m) => (Number.isFinite(v) && v > 0 ? Math.min(m, Math.round(v)) : 0), line = (v) => (typeof v === 'string' ? v.replace(/[\p{C}]+/gu, ' ').slice(0, 90) : '');
export function cleanCrime(s) {
  const o = newCrime(); if (!obj(s)) return o; for (const g of (Array.isArray(s.goods) ? s.goods : []).slice(0, MOST)) if (obj(g) && Object.hasOwn(GOODS, g.id)) o.goods.push({ id: g.id, value: whole(g.value, 5000), from: line(g.from), ...(g.id === 'package' && Object.hasOwn(GOODS, g.holds) ? { holds: g.holds } : {}) });
  o.masked = s.masked === true; o.met = s.met === true; for (const k of ['sold', 'done', 'run', 'last']) o[k] = whole(s[k], 1e8); o.taken = (Array.isArray(s.taken) ? s.taken : []).filter((k) => typeof k === 'string' && /^\d+:-?\d+,-?\d+$/.test(k)).slice(-60);
  const f = s.file; if (obj(f)) o.file = { pts: whole(f.pts, 100), at: whole(f.at, 1e8), warrant: f.warrant === true, lines: (Array.isArray(f.lines) ? f.lines : []).slice(-LINES).filter(obj).map((l) => ({ what: line(l.what), at: whole(l.at, 1e8), pts: whole(l.pts, 100) })) }; o.case = cleanCase(s.case); o.watch = cleanWatch(s.watch); o.jail = cleanJail(s.jail); o.cars = whole(s.cars, 1e4); const q = s.order; if (obj(q) && typeof q.car === 'string' && /^[\w-]{1,40}$/.test(q.car) && [q.x, q.z].every((v) => Number.isFinite(v) && Math.abs(v) < 5e4)) o.order = { car: q.car, x: q.x, z: q.z, by: whole(q.by, 1e8), street: line(q.street) }; return o;
}
/** Several in one night are worth more. Called once for each crime that worked; returns what goods are multiplied by. */
export function streak(c, minute) { c.run = c.last && minute - c.last < 5 * HOUR ? c.run + 1 : 1; c.last = Math.max(1, Math.round(minute)); c.done++; return [1, 1, 1.1, 1.25, 1.5][Math.min(4, c.run)]; }
/** Puts a stolen thing away. False when nothing more can be carried. */
export function keep(c, id, from, k = 1, more = {}) { if (c.goods.length >= MOST) return false; c.goods.push({ id, value: Math.round(GOODS[id][1] * k), from, ...more }); return true; }
/** Fences pay a part, less for something the police are looking for hard. */
export const paysFor = (c, g) => Math.round(g.value * (c.file.warrant ? 0.35 : c.sold > 1500 ? 0.6 : c.sold > 300 ? 0.52 : 0.45));

// ---------------------------------------------------------- the case file
/** A quiet week makes a case go cold: it loses this many points each day. */
export const COOL = 6;
export function cool(c, minute) { const f = c.file; if (!f.at || f.warrant) { f.at = f.at || Math.round(minute); return; } const days = Math.floor((minute - f.at) / DAY); if (days > 0) { f.pts = Math.max(0, f.pts - days * COOL); f.at += days * DAY; if (!f.pts) f.lines = []; } }
const WORTH = { camera: 13, witness: 9, officer: 24, plate: 20, victim: 10 };
/** Adds a piece of evidence. id: idFactor of the moment. Returns true when it was the one that got a warrant signed. */
export function evidence(c, kind, type, id, minute, place = '') {
  cool(c, minute); const f = c.file, pts = Math.max(1, Math.round(WORTH[kind] * CRIMES[type].weight * id)), was = f.warrant; f.pts = Math.min(100, f.pts + pts); f.at = Math.round(minute);
  f.lines.push({ what: `${{ camera: 'Camera footage', witness: 'A witness', officer: 'An officer saw it', plate: 'Your license plate', victim: 'The victim' }[kind]}: ${CRIMES[type].text}${place ? `, ${place}` : ''}`.slice(0, 90), at: Math.round(minute), pts }); if (f.lines.length > LINES) f.lines.shift(); f.warrant = was || f.pts >= 100; return f.warrant && !was;
}
export const caseText = (f) => (f.warrant ? 'There is a warrant for your arrest' : f.pts >= 70 ? 'A detective is close to a warrant' : f.pts >= 35 ? 'A detective is working on your case' : f.pts > 0 ? 'Police have a little to go on' : 'Police have nothing on you');
/** After an arrest: stolen things are taken, and what was in the file has been dealt with. Returns how many things were taken. */
export function settle(c) { const n = c.goods.length; c.goods = []; c.run = 0; c.file = newCrime().file; return n; }
/** After a ticket for something small: the goods go back, but the file stays. */
export function handBack(c) { const n = c.goods.length; c.goods = []; c.run = 0; return n; }

// ---------------------------------------------------------- what a caller says
const COLOUR = [['black', '#23272b'], ['grey', '#6d757a'], ['light', '#d8d6ce'], ['blue', '#2f5f90'], ['green', '#4a7050'], ['red', '#8a3230'], ['yellow', '#d08a1e'], ['purple', '#6b4a86'], ['pink', '#cf8f9b'], ['brown', '#6b4f35']], rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const colourName = (hex) => { if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return 'dark'; const a = rgb(hex); return COLOUR.reduce((b, [n, h]) => { const q = rgb(h), d = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2; return d < b[1] ? [n, d] : b; }, ['', 1e9])[0]; };
/** seen: { top, topColour, legs, masked, car: { name, colour } or null, bike }. */
export const describe = (s) => (s.car ? `${colourName(s.car.colour)} ${s.car.name}` : `${colourName(s.topColour)} ${s.top.toLowerCase()}, ${s.legs.toLowerCase()}${s.masked ? ', face covered' : ''}${s.bike ? ', on a bike' : ''}`);
/** How much of the description still fits, 0 to 1. It is what police go by until they get close. */
export function fits(told, now) { if (!told) return 1; if (told.car && now.car) return told.car.name === now.car.name && told.car.colour === now.car.colour ? 1 : 0.18; if (told.car || now.car) return now.car ? 0.3 : 0.45; const same = told.top === now.top && told.topColour === now.topColour, legs = told.legs === now.legs && told.legsColour === now.legsColour; return same && legs && told.masked === now.masked ? 1 : same ? 0.7 : legs ? 0.35 : 0.15; }
