/** Address parsing and lookup. Pure and offline: nothing typed here ever leaves the page. */
const DIR = { n: 'n', north: 'n', s: 's', south: 's', e: 'e', east: 'e', w: 'w', west: 'w', ne: 'ne', northeast: 'ne', nw: 'nw', northwest: 'nw', se: 'se', southeast: 'se', sw: 'sw', southwest: 'sw' };
const TYPE = { street: 'st', st: 'st', str: 'st', avenue: 'ave', ave: 'ave', av: 'ave', aven: 'ave', place: 'pl', pl: 'pl', court: 'ct', ct: 'ct', crt: 'ct', drive: 'dr', dr: 'dr', drv: 'dr', lane: 'ln', ln: 'ln', road: 'rd', rd: 'rd', boulevard: 'blvd', blvd: 'blvd', boul: 'blvd', highway: 'hwy', hwy: 'hwy', hiway: 'hwy', parkway: 'pkwy', pkwy: 'pkwy', circle: 'cir', cir: 'cir', terrace: 'ter', ter: 'ter', trail: 'trl', trl: 'trl', loop: 'loop', lp: 'loop', way: 'way', wy: 'way' };
const CITIES = ['bothell', 'kenmore', 'kirkland', 'woodinville', 'brier', 'lynnwood', 'mill creek'], DIRS = new Set(Object.values(DIR)), TYPES = new Set(Object.values(TYPE));
const ORD = { first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10' };

const UNIT = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((k, i) => [k, i])), TENS = Object.fromEntries('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((k, i) => [k, 20 + i * 10]));
/** "one hundred five main st" -> [105, 3]: a leading number in words and how many words it took. */
function spoken(t) { let sum = 0, part = 0, n = 0; for (const k of t) { if (Object.hasOwn(UNIT, k)) part += UNIT[k]; else if (Object.hasOwn(TENS, k)) part += TENS[k]; else if (k === 'hundred' && n) part = (part || 1) * 100; else if (k === 'thousand' && n) { sum += (part || 1) * 1000; part = 0; } else break; n++; } return n ? [sum + part, n] : null; }
/** House numbers beyond any real one are all treated alike. */
const house = (s) => Math.min(+s, 1e6);

const words = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const canon = (t) => DIR[t] || TYPE[t] || ORD[t] || t.replace(/^(\d+)(st|nd|rd|th)$/, '$1');
/** "Northeast 180th St." -> ['ne', '180', 'st'] */
export function streetTokens(s) {
  const o = []; for (const t of words(s).map(canon)) { const l = o[o.length - 1]; if ((l === 'n' || l === 's') && (t === 'e' || t === 'w')) o[o.length - 1] = l + t; else o.push(t); } return o;
}
/** Edit distance with swapped neighbours, giving up above `max`. */
export function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1; let p = [], q = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const r = [i]; let lo = i; for (let j = 1; j <= b.length; j++) { r[j] = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p[j - 2] + 1); lo = Math.min(lo, r[j]); } if (lo > max) return max + 1; p = q; q = r; } return q[b.length];
}

/** Split what was typed into number, street, city and zip. Every part is optional. */
export function parse(text) {
  const raw = text.replace(/[,\s]+(apt|apartment|unit|suite|ste|space|spc|bldg)\.?\s*#?\s*[\w-]+/gi, ' ').replace(/#\s*[\w-]+/g, ' '), out = { num: null, suffix: '', city: '', zip: '', street: [], open: !/[\s,.]$/.test(text) };
  let t = words(raw); const z = t.findLastIndex((x, i) => i > 0 && /^98\d{3}$/.test(x)); if (z > 0 && z >= t.length - 2) { out.zip = t[z]; t = t.slice(0, z); }
  if (t.length > 1 && /^(wa|washington)$/.test(t[t.length - 1])) t.pop();
  if (t.length > 1) { const two = t.slice(-2).join(' '), last = t[t.length - 1]; let c = CITIES.find((k) => k === two), n = 2; if (!c) { n = 1; c = CITIES.find((k) => k === last || (last.length >= 6 && distance(k, last, 1) <= 1)); } if (c && t.length > n && !(t.length === n + 1 && /^\d+[a-z]?$/.test(t[0]))) { out.city = c; t = t.slice(0, -n); } }
  // A leading number is the house number unless it names the street ("228th St SE").
  const m = /^(\d+)([a-z]?)$/.exec(t[0] || ''); if (m && !(t.length > 1 && TYPES.has(canon(t[1])) && !/\d/.test(t.slice(1).join('')))) { out.num = house(m[1]); out.suffix = m[2]; t = t.slice(1); }
  else { const n = spoken(t); if (n && n[1] < t.length) { out.num = n[0]; t = t.slice(n[1]); } }
  out.words = words(raw);
  out.street = streetTokens(t.join(' ')); return out;
}

/** Other ways to read the same words: the number or the town somewhere else in the line. */
function readings(q) {
  const out = [], town = q.words.findIndex((t) => CITIES.includes(t)), city = q.city || (town >= 0 ? q.words[town] : ''), rest = q.words.filter((t, i) => i !== town && !/^(wa|washington)$/.test(t)), zip = rest.findIndex((t, i) => i > 0 && /^98\d{3}$/.test(t));
  rest.forEach((t, i) => { const m = /^(\d+)([a-z]?)$/.exec(t); if (m && !/^\d+(st|nd|rd|th)$/.test(t)) out.push({ ...q, city, zip: zip >= 0 && zip !== i ? rest[zip] : '', num: house(m[1]), suffix: m[2], open: false, street: streetTokens(rest.filter((_, j) => j !== i && j !== zip).join(' ')) }); });
  if (city && !q.city) out.push({ ...q, city, street: streetTokens(rest.filter((t) => !(q.num !== null && /^\d+[a-z]?$/.test(t))).join(' ')) }); return out.filter((r) => r.street.length);
}

/** How well typed tokens fit a street, 0 for no match. Order does not matter. */
export function fit(q, s, open) {
  if (!q.length) return 0; const left = [...s]; let sum = 0;
  for (let i = 0; i < q.length; i++) {
    const t = q[i], last = open && i === q.length - 1; let k = left.indexOf(t), v = 1;
    if (k < 0 && last) { k = left.findIndex((x) => x.startsWith(t)); v = 0.85; }
    if (k < 0 && last && !/\d/.test(t)) { const full = [...Object.entries(DIR), ...Object.entries(TYPE)].filter(([w]) => w.startsWith(t)).map((e) => e[1]); k = left.findIndex((x) => full.includes(x)); v = 0.8; }
    if (k < 0 && t.length > 3 && !/\d/.test(t)) { let bd = t.length > 7 ? 3 : 2; left.forEach((x, j) => { if (/\d/.test(x) || x.length < 3) return; const d = distance(t, x, 2); if (d < bd) { bd = d; k = j; v = 0.75 - d * 0.1; } }); if (k < 0) { const alt = [...Object.entries(TYPE), ...Object.entries(DIR)].find(([w]) => w.length > 3 && distance(w, t, 1) <= 1); if (alt) { k = left.indexOf(alt[1]); v = 0.65; } } }
    if (k < 0) return 0; sum += v; left.splice(k, 1);
  }
  const named = q.some((t) => !DIRS.has(t) && !TYPES.has(t)); if (!named && (q.length !== s.length || open && left.length)) return 0; // "North Road" is a name, "north" alone is not
  return sum / q.length - left.reduce((a, t) => a + (DIRS.has(t) ? 0.04 : TYPES.has(t) ? 0.03 : 0.12), 0);
}

export class AddressBook {
  constructor(data) {
    this.source = data.source; this.streets = new Map(); this.count = 0;
    for (const [street, city, zip, flat] of data.groups) {
      const tok = streetTokens(street), key = [...tok].sort().join(' '); let s = this.streets.get(key); if (!s) this.streets.set(key, (s = { name: street, tok, list: [] })); if (street.length > s.name.length) s.name = street;
      for (let i = 0; i < flat.length; i += 3) { const m = /^(\d+)[ -]?([a-z]?)/i.exec(flat[i]); s.list.push({ num: +m[1], suffix: m[2].toLowerCase(), text: flat[i], street: s, city, zip, x: flat[i + 1] / 10, z: flat[i + 2] / 10 }); this.count++; }
    }
  }
  label(a) { return `${a.text} ${a.street.name}`; }
  /**
   * Best matches first: { label, detail, x, z, exact, note, address }.
   * `near` breaks ties between towns that share a street name.
   */
  search(text, near = { x: 0, z: 0 }, max = 8) {
    const q = parse(text.slice(0, 200)), first = this.find(q, near, max); if (first[0]?.exact) return first; let other = null;
    for (const r of readings(q)) { const l = this.find(r, near, max); if (l[0]?.exact) return l; if (l.length && !other) other = l; } return first.length ? first : other || [];
  }
  /** Streets the map knows but nobody has recorded a house number on. */
  addMap(w) {
    const made = new Map(); for (const e of w.edges) {
      if (e[3] < 0 || e[2] > 12) continue; let s = made.get(e[3]); if (s === undefined) { const name = w.names[e[3]], tok = streetTokens(name), key = [...tok].sort().join(' '); s = this.streets.get(key); if (!s && tok.length) this.streets.set(key, (s = { name, tok, list: [], at: [] })); s = s?.at ? s : null; made.set(e[3], s); }
      if (!s) continue; const p = e[9], m = (p.length >> 2) * 2, B = w.bounds; let at = null; // the middle of this piece, or its nearest part inside the map
      for (let k = 0; k < p.length; k += 2) { const x = p[k] / 10, z = p[k + 1] / 10, off = Math.abs(k - m) + (x < B[0] + 30 || x > B[2] - 30 || z < B[1] + 30 || z > B[3] - 30 ? 1e4 : 0); if (!at || off < at[2]) at = [x, z, off]; } s.at.push(at);
    } return this;
  }
  find(q, near, max) {
    const out = []; if (!q.street.length) return [];
    for (const s of this.streets.values()) {
      const f = fit(q.street, s.tok, q.open); if (f <= 0.3) continue; const spot = f > 0.995 ? 1 : 0; // the right street beats the right number on a street that only sounds like it
      const away = (a) => Math.hypot(a.x - near.x, a.z - near.z);
      if (s.at) { let b = null, bd = Infinity; for (const [x, z, off] of s.at) { const d = away({ x, z }) + (off >= 1e4 ? 1e6 : 0); if (d < bd) { bd = d; b = { num: '', suffix: '', text: '', street: s, city: '', zip: '', x, z }; } } out.push([spot + f - Math.min(bd, 9000) / 1e6, b, false, q.num === null ? 'street' : 'bare']); continue; }
      const town = (a) => (q.city && a.city && a.city.toLowerCase() !== q.city ? 0.25 : 0) + (q.zip && a.zip && a.zip !== q.zip ? 0.15 : 0);
      if (q.num === null) { let b = null, bd = Infinity; for (const a of s.list) { const d = away(a) + town(a) * 1e5; if (d < bd) { bd = d; b = a; } } out.push([f - town(b) - Math.min(bd, 9000) / 1e6, b, false, 'street']); continue; }
      const hits = s.list.filter((a) => a.num === q.num && (!q.suffix || a.suffix === q.suffix)); let list = hits.length ? hits : s.list.filter((a) => a.num === q.num);
      if (list.length) { for (const a of list) out.push([1 + f - town(a) - (a.suffix !== q.suffix ? 0.02 : 0) - away(a) / 1e6, a, true, '']); continue; }
      let b = null, bs = Infinity; for (const a of s.list) { const d = Math.abs(a.num - q.num) + ((a.num ^ q.num) & 1 ? 0.5 : 0) + town(a) * 4000; if (d < bs) { bs = d; b = a; } } out.push([spot + f - town(b) - Math.min(0.3, bs / 20000), b, false, 'near']);
    }
    out.sort((a, b) => b[0] - a[0]); const seen = new Set(), res = [];
    for (const [score, a, exact, kind] of out) { const k = `${a.num}${a.suffix}|${a.street.name}|${a.city}`; if (seen.has(k)) continue; seen.add(k); res.push({ label: kind === 'street' || kind === 'bare' ? a.street.name : this.label(a), detail: [a.city, a.zip].filter(Boolean).join(' '), x: a.x, z: a.z, exact, street: a.street.name, score, address: a, note: kind === 'near' ? `No number ${q.num >= 1e6 ? 'that high' : q.num} on ${a.street.name}. Nearest is ${a.text}.` : kind === 'bare' ? `The exact number is not known on ${a.street.name}. This is the nearest part of it.` : '' }); if (res.length >= max) break; }
    return res;
  }
}

/** Loads the compiled address file the first time it is needed. */
export function loadAddresses(base, w) {
  return (loadAddresses.p ||= (async () => {
    const r = await fetch(`${base}data/addresses.json.gz`); if (!r.ok) throw new Error('Address list missing. Run "node scripts/build-addresses.mjs".'); let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
    if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); const book = new AddressBook(JSON.parse(new TextDecoder().decode(b))); return w ? book.addMap(w) : book;
  })().catch((e) => { loadAddresses.p = null; throw e; }));
}
