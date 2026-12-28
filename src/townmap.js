/** The map of the campaign: every job, meal and bed in town as a pin, the list of what is in view, and a page about one place. */
import { DEALERS } from './motors.js';
import { ALL_JOBS, HOME, closed, dollars, price, worked } from './career.js';
import { specOf } from './cars.js';
import { menuFor } from './life-sim/food.js';
import { hourText, isOpen } from './inside/plans.js';
import { NEEDS, LOW } from './life-sim/needs.js';
import { HOUR, dateText, timeText } from './life-sim/clock.js';
import { LEVELS, levelOf, quality } from './life-sim/resume.js';
const $ = (s) => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, miles = (m) => (m < 300 ? `${Math.max(50, Math.round((m * 3.28) / 50) * 50)}\u00a0ft` : `${(m / 1609.3).toFixed(1)}\u00a0mi`);
/** Kinds of work, each with a colour of its own on the map. */
export const FIELDS = { food: ['Food and drink', '#a8501f'], shop: ['Shops', '#6b4a96'], hands: ['Hands-on', '#5d6b2f'], desk: ['Offices, labs', '#1f5f8b'], care: ['Health', '#b0355c'], run: ['Deliveries', '#0b7d84'] };
const BY = { shop: ['market', 'deli', 't-cashier', 't-hardware', 't-phones', 't-thrift'], hands: ['t-tires', 't-wash', 't-mechanic', 't-bikes', 't-electric'], desk: ['library', 'helpdesk', 'tech', 't-mail', 't-page', 't-teller', 't-director', 't-lab', 't-code'], care: ['t-pharmacy', 't-vet', 't-clinic'] };
export const fieldOf = (j) => (j.kind === 'run' ? 'run' : Object.keys(BY).find((k) => BY[k].includes(j.id)) || 'food');
/** Pins closer together than `cell` on the screen become one. list: [{ x, y, ... }] in pixels. Returns [{ x, y, all }]. */
export function gather(list, cell) {
  const out = [], grid = new Map(), key = (a, b) => `${a},${b}`; for (const p of list) { const a = Math.floor(p.x / cell), b = Math.floor(p.y / cell); let best = null, bd = cell; for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const g of grid.get(key(a + i, b + k)) || []) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < bd) { bd = d; best = g; } } if (best) { best.all.push(p); continue; } const g = { x: p.x, y: p.y, all: [p] }; out.push(g); const k = key(a, b); grid.has(k) ? grid.get(k).push(g) : grid.set(k, [g]); }
  return out;
}
/** Places whose name, jobs or food hold every word typed, best first. */
export function look(entries, text) { const words = text.toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return []; return entries.map((e) => [e, `${e.name} ${e.words}`.toLowerCase()]).filter(([, t]) => words.every((q) => t.includes(q))).sort(([a, s], [b, t]) => t.startsWith(words[0]) - s.startsWith(words[0]) || a.d - b.d).map(([e]) => e); }
const TABS = { work: 'Work', food: 'Food', rest: 'Rest', more: 'More', resume: 'Resume' };

export class TownMap {
  /** camp: the Campaign; big: the full map this is drawn on. */
  constructor(camp, big) { this.camp = camp; this.big = big; this.tab = 'work'; this.field = ''; this.now = false; this.pick = null; this.shown = []; $('#jobs-now').onclick = () => { this.now = !this.now; this.fill(); }; }
  open() { this.pick = null; const b = this.big.game.you; this.all = Object.fromEntries(['work', 'food', 'rest', 'more'].map((k) => [k, this.entries(k, b)])); this.fill(); }
  /** Everything a tab can show: { p place, name, sub, words, d, field, colour, tag, jobs, stop } */
  entries(tab, b) {
    const C = this.camp, c = C.c, H = C.hiring, far = (p) => Math.hypot(p.x - b.x, p.z - b.z), out = [], add = (p, o) => out.push({ p, name: p.name, d: far(p), words: '', ...o });
    if (tab === 'work') for (const p of [...C.places, ...C.works, ...C.eats]) {
      const jobs = [...p.jobs, ...(p.work ? [p.work] : [])].map((j) => { const why = closed(c, j, C.cars), door = !why && H.door(j), state = H.state(j); return { j, pay: H.pay(j), why, say: H.line(j), stop: !!why || !!door?.stop, ready: !why && (state === 'in' || state === 'now') }; }); if (!jobs.length) continue; const best = [...jobs].sort((a, q) => a.stop - q.stop || q.pay - a.pay)[0], f = fieldOf(best.j);
      add(p, { jobs, field: f, colour: FIELDS[f][1], tag: dollars(best.pay), sub: jobs.map((q) => q.j.role).join(', '), note: best.why || best.say, stop: best.stop, ready: jobs.some((q) => q.ready), words: `${jobs.map((q) => q.j.role).join(' ')} ${FIELDS[f][0]} job work` });
    } else if (tab === 'food') for (const p of C.eats) { const m = menuFor(p.name), low = Math.min(...m.items.map((i) => i.cost)); add(p, { sub: m.title, tag: dollars(low), badge: 'food', note: `From ${dollars(low)}`, words: `${m.title} ${m.items.map((i) => i.name).join(' ')} food eat` }); }
    else if (tab === 'rest') { for (const p of C.places) if (p.kind === 'bed' || p.kind === 'wash') add(p, { badge: p.kind, sub: p.kind === 'wash' ? 'Shower' : p.cost ? 'Bed and shower' : 'A place to sleep', note: p.cost ? `${dollars(p.cost)} a night` : 'Free', words: 'sleep bed shower hotel' }); else if (p.kind === 'home' && c.home) add(p, { badge: 'home', name: 'Your apartment', sub: p.name, note: `${dollars(HOME.rent)} rent due ${dateText(c.rentDay * 24 * HOUR)}`, words: 'home bed' }); }
    else for (const p of C.places) if (p.kind === 'desk') add(p, { badge: 'desk', sub: 'Practice interviews', note: 'Free', words: 'interview practice' }); else if (p.kind === 'lot') { const D = DEALERS.find((q) => q.id === p.id); add(p, { badge: 'lot', sub: D.sub, note: `From ${dollars(Math.max(300, D.cheap && D.range[0] < 1000 ? 300 : D.range[0]))}`, words: 'buy sell car dealer' }); } else if (p.kind === 'fix') add(p, { badge: 'fix', sub: 'Car repairs', note: 'Drive in', words: 'repair mechanic garage fix car' }); else if (p.kind === 'home' && !c.home) add(p, { badge: 'home', sub: 'Apartment to rent', note: `${dollars(HOME.movein)} to move in`, words: 'home rent apartment' });
    return out.sort((a, q) => (a.stop || false) - (q.stop || false) || a.d - q.d);
  }
  /** What the filters leave. */
  get list() { const l = this.all?.[this.tab] || []; return this.tab === 'work' ? l.filter((e) => (!this.field || e.jobs.some((q) => fieldOf(q.j) === this.field)) && (!this.now || e.ready)) : l; }
  fill() {
    const C = this.camp, c = C.c, life = C.life, run = c.run && ALL_JOBS.find((j) => j.id === c.run.job), work = this.tab === 'work';
    $('#jobs-tabs').replaceChildren(...Object.entries(TABS).map(([k, t]) => { const b = el('button', '', t); b.type = 'button'; b.dataset.tab = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === this.tab)); b.onclick = () => { this.tab = k; this.pick = null; this.fill(); }; return b; }));
    $('#jobs-fields').hidden = $('#jobs-now').hidden = !work || !!this.pick; $('#jobs-now').setAttribute('aria-pressed', String(this.now)); if (work) $('#jobs-fields').replaceChildren(...[['', ['All work', '']], ...Object.entries(FIELDS)].map(([k, [t, colour]]) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(this.field === k)); if (colour) { const u = el('u'); u.style.background = colour; b.prepend(u); } b.onclick = () => { this.field = k; this.pick = null; this.fill(); }; return b; }));
    $('#jobs-sum').replaceChildren(el('span', '', `${timeText(life.minute)}, ${dateText(life.minute)}`), el('b', '', dollars(c.cash))); $('#jobs-needs').replaceChildren(...Object.entries(NEEDS).map(([k, n]) => { const e = el('label', life[k] < LOW ? 'low' : '', n), o = el('div'), u = el('u'); u.style.width = `${Math.round(life[k])}%`; o.append(u); e.append(o); return e; }));
    $('#jobs-run').hidden = !run; if (run) { $('#jobs-run span').textContent = `${run.role}: ${c.run.stops[c.run.done].name}`; $('#jobs-drop').onclick = () => { C.giveUp(); this.fill(); }; } this.big.dirty(); this.rows();
  }
  /** The list beside the map: what is in view, the closest first. */
  rows() {
    const box = $('#jobs-list'), head = $('#jobs-head'); if (this.tab === 'resume') return this.resume(box, head); if (this.pick) return this.page(box, head); const v = this.big.view, seen = this.list.filter((e) => e.p.x > v[0] && e.p.x < v[2] && e.p.z > v[1] && e.p.z < v[3]), what = { work: ['place hiring', 'places hiring'], food: ['place to eat', 'places to eat'], rest: ['place to rest', 'places to rest'], more: ['place', 'places'] }[this.tab], l = seen.slice(0, 40), more = seen.length < 10 ? this.list.filter((e) => !seen.includes(e)).slice(0, 14 - seen.length) : []; head.textContent = seen.length || more.length ? `${seen.length || 'No'} ${what[seen.length === 1 ? 0 : 1]} on this part of the map` : 'Nothing like that today. Try another filter';
    const ids = `${this.tab}${l.map((e) => e.name + e.note).join()}|${more.map((e) => e.name).join()}`; if (ids === this.ids && box.children.length) return; this.ids = ids; box.scrollTop = 0; box.replaceChildren(...l.map((e) => this.row(e)), ...(more.length ? [el('p', 'farther', 'Farther away')] : []), ...more.map((e) => this.row(e)));
  }
  row(e) { const b = el('button', e.stop ? 'shut' : ''), k = el('u', e.badge || ''); b.type = 'button'; if (e.colour) k.style.background = e.colour; b.append(k, el('b', '', e.name), el('i', '', miles(e.d)), el('small', '', e.jobs ? `${e.sub}, ${e.jobs[0].j.kind === 'shift' ? 'about' : 'from'} ${e.tag}` : e.sub), el('em', '', e.note || '')); b.onclick = () => this.select(e); return b; }
  /** One place: what it offers, when it is open, and the way there. */
  page(box, head) {
    const e = this.pick, C = this.camp, l = C.life, v = ['lot', 'fix', 'home'].includes(e.p.kind) ? { hours: [0, 24] } : C.visit(e.p), open = isOpen(v.hours, l.minute), always = v.hours[1] - v.hours[0] >= 24, street = this.big.game.streetAt(e.p.x, e.p.z), out = []; this.ids = null; head.replaceChildren(); const back = el('button', 'back', 'Back to the list'); back.type = 'button'; back.onclick = () => { this.pick = null; this.fill(); }; head.append(back);
    const top = el('div', 'place'); top.append(el('h3', '', e.name), el('p', '', `${street ? `${street}, ` : ''}${miles(e.d)} away, ${Math.max(1, Math.round((e.d * 1.25) / 2.1 / 60))} min on foot`), el('p', open ? 'open' : 'closed', always ? 'Always open' : open ? `Open until ${hourText(v.hours[1])}` : `Closed. Opens at ${hourText(v.hours[0])}`)); const go = el('button', 'main', 'Show me the way'); go.type = 'button'; go.onclick = () => { C.setRoute({ x: e.p.x, z: e.p.z, name: e.name }); C.closeBoard(); }; top.append(go); out.push(top);
    for (const q of (this.all.work.find((o) => o.p === e.p)?.jobs || [])) { const d = el('div', `job${q.stop ? ' shut' : ''}`), L = LEVELS[levelOf(q.j)], n = C.c.jobs[q.j.id]; d.append(el('b', '', q.j.role), el('i', '', `${q.j.kind === 'shift' ? 'about' : 'from'} ${dollars(q.pay)}`), el('small', '', q.j.kind === 'shift' ? `A four-hour shift.${L ? ` ${L.name} work.` : ''}${n ? ` You have done ${n}.` : ''}` : `Carry it to ${q.j.stops ? `${q.j.stops} addresses` : 'one address'}${q.j.foot ? ', on foot' : ', by car'}, plus a tip.`), el('em', '', q.why || q.say || 'Ask at the counter')); out.push(d); }
    if (C.eats.includes(e.p)) { const m = menuFor(e.p.name), d = el('div', 'menu'); d.append(el('b', '', m.title)); for (const i of m.items) d.append(el('span', '', i.name), el('i', '', dollars(i.cost))); out.push(d); } if (!out[1]) { const d = el('div', 'job'); d.append(el('b', '', e.sub), el('i', '', ''), el('small', '', e.note || '')); out.push(d); } box.scrollTop = 0; box.replaceChildren(...out);
  }
  resume(box, head) { const c = this.camp.c, l = ALL_JOBS.filter((j) => c.jobs[j.id]).sort((a, b) => c.jobs[b.id] - c.jobs[a.id]); this.ids = null; head.textContent = `Your resume is worth ${quality(c)} of 100. ${l.length ? `${worked(c)} ${worked(c) === 1 ? 'job' : 'jobs'} done, ${dollars(c.earned)} earned.` : 'No jobs on it yet.'}`; box.replaceChildren(...l.map((j) => { const b = el('button'), u = el('u'), n = c.jobs[j.id], L = LEVELS[levelOf(j)]; b.disabled = true; u.style.background = FIELDS[fieldOf(j)][1]; b.append(u, el('b', '', j.role), el('i', '', `${n} ${n === 1 ? 'time' : 'times'}`), el('small', '', c.best[j.id] ? `Best shift ${Math.round(c.best[j.id] * 100)}%` : L ? `${L.name} work` : 'No interview needed'), el('em')); return b; }), el('p', 'tip', 'Shifts, new kinds of work, high scores and a home of your own all help in interviews.')); }
  select(e) { if (!this.all[this.tab]?.includes(e)) this.tab = Object.keys(this.all).find((k) => this.all[k].includes(e)); this.pick = e; if (!this.list.includes(e)) { this.field = ''; this.now = false; } this.big.see(e.p.x, e.p.z); this.fill(); }
  /** For the search box. */
  find(text) { const s = new Set(); return look(Object.values(this.all).flat(), text).filter((e) => !s.has(e.p) && s.add(e.p)).slice(0, 12); }
  moved() { if (this.tab !== 'resume' && !this.pick) { clearTimeout(this.wait); this.wait = setTimeout(() => this.rows(), 90); } }
  // ---- on the map
  /** Works out where the pins go. Returns the boxes they fill, for the names of streets to keep clear of. */
  lay(at, s, d, W, H) {
    this.shown = []; if (this.tab === 'resume') return []; const pts = []; for (const e of this.list) { const [x, y] = at(e.p); if (e !== this.pick && x > -40 && y > -40 && x < W + 40 && y < H + 40) pts.push({ x, y, e }); } this.shown = gather(pts, (s / d > 2 ? 30 : 54) * d).sort((a, b) => a.y - b.y); const near = s / d > 0.95, box = (x, y, e, one) => [x, y + (one && near ? 10 * d : 0), one && near ? Math.max(24, e.name.length * 3.7) * d : 24 * d, (one && near ? 26 : 16) * d], me = at(this.big.game.you);
    return [...this.shown.map((q) => box(q.x, q.y, q.all[0].e, q.all.length === 1)), ...(this.pick ? [box(...at(this.pick.p), this.pick, true)] : []), [...me, 14 * d, 14 * d]];
  }
  draw(g, at, s, d) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.textBaseline = 'middle';
    for (const q of this.shown) this.pin(g, q, s, d); if (this.pick) { const [x, y] = at(this.pick.p); this.pin(g, { x, y, all: [{ e: this.pick }], on: true }, s, d); } this.drop(g, at, d);
  }
  pin(g, q, s, d) {
    const n = q.all.length, e = q.all[0].e, badge = n === 1 && e.badge && this.camp.badges[e.badge]?.c; if (badge) { const r = (q.on ? 21 : 15) * d; if (q.on) { g.fillStyle = '#f2b01e'; g.beginPath(); g.arc(q.x, q.y, r + 4 * d, 0, 7); g.fill(); } g.drawImage(badge, q.x - r, q.y - r, r * 2, r * 2); q.w = q.h = r; }
    else { // a tag with the pay, or how many there are here
      const t = n > 1 ? `${n}` : e.tag, dim = q.all.every((o) => o.e.stop), c = n > 1 ? '#00634a' : e.colour || '#7a4a21'; g.font = `800 ${(n > 1 ? 15 : 13) * d}px Overpass, sans-serif`; g.textAlign = 'center'; const w = Math.max(n > 1 ? 15 * d : 0, g.measureText(t).width / 2 + 9 * d), h = (n > 1 ? 15 : 12) * d; g.beginPath(); g.roundRect(q.x - w, q.y - h, w * 2, h * 2, n > 1 ? h : 6 * d); g.fillStyle = q.on ? '#f2b01e' : dim ? '#8b9691' : c; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * d; g.stroke(); g.fill(); g.fillStyle = q.on ? '#17150c' : '#fff'; g.fillText(t, q.x, q.y + 1.5 * d); q.w = w; q.h = h;
    }
    if (n === 1 && (q.on || s / d > 0.95)) { g.font = `700 ${12.5 * d}px Overpass, sans-serif`; g.textAlign = 'center'; g.lineWidth = 4 * d; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.95)'; const y = q.y + q.h + 10 * d; g.strokeText(e.name, q.x, y); g.fillStyle = '#14201c'; g.fillText(e.name, q.x, y); }
  }
  drop(g, at, d) { const r = this.camp.c?.run; if (!r) return; const [x, y] = at(r.stops[r.done]); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.camp.badges.drop.c, x - 18 * d, y - 18 * d, 36 * d, 36 * d); }
  /** A click on the map, in its pixels. True when it met a pin. */
  tap(x, y) { const q = [...this.shown].reverse().find((o) => Math.abs(o.x - x) <= o.w + 4 && Math.abs(o.y - y) <= o.h + 4); if (!q) return false; if (q.all.length === 1) this.select(q.all[0].e); else this.big.closer(q.all.map((o) => o.e.p)); return true; }
}
