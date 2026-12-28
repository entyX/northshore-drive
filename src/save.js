/**
 * Versioned progress, kept in localStorage: one slot each for Freeplay and Driving, and any number of campaign files.
 * A campaign file is played alone ('solo') or with friends ('multi'), and then keeps its own game code for good.
 * Version 3 starts everybody afresh (owner decision, December 2026): saves of versions 1 and 2 are erased, not converted.
 */
import { newOutdoors, cleanOutdoors } from './outdoors.js';
import { newCrime, cleanCrime } from './crime/rules.js';
import { cleanCareer, newCareer } from './career.js';
import { cleanLife, newLife } from './life-sim/needs.js';
import { cleanLook, newLook } from './looks.js';
import { cleanHurt } from './motors.js';
export const VERSION = 3, KEY = 'northshore.save.3', GONE = ['northshore.save', 'northshore.save.unreadable'];
export const MODES = { campaign: 'Campaign', freeplay: 'Freeplay', driving: 'Driving' };
/** Ways to play a campaign file. */
export const KINDS = { solo: 'Independent', multi: 'Multiplayer' };
export const MOST_FILES = 8;

const num = (v) => (Number.isFinite(v) ? v : null), id = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,48}$/.test(v) ? v : null), hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
const list = (v) => (Array.isArray(v) ? v : []), known = (m) => typeof m === 'string' && Object.hasOwn(MODES, m), obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const FAR = 1e5, place = (o) => [o.x, o.y, o.z, o.h].every((v) => Number.isFinite(v) && Math.abs(v) < FAR);

/** What the salesman at the bike shop remembers: visits, sales, refusals, fights, thefts, and whether he was told to stop texting. */
export const newAndy = () => ({ met: 0, sold: 0, no: 0, fights: 0, stolen: 0, mute: 0 });
export const newSlot = () => ({ car: 'wren', owned: [], paint: {}, hurt: {}, taken: [], look: newLook(), last: null, walked: 0, driven: 0, drift: 0, purse: 3500, andy: newAndy() });
/** A campaign slot also keeps money, jobs, the home, the clock and the player's needs. */
export const newCampaign = () => ({ ...newSlot(), career: newCareer(), life: newLife(), outdoors: newOutdoors(), crime: newCrime() });

/** Keep only fields we know, with the right types. Imported files are not trusted. */
function cleanSlot(s) {
  const o = newSlot(); if (!obj(s)) return o;
  o.car = id(s.car) || o.car; o.owned = [...new Set(list(s.owned).map(id).filter(Boolean))].slice(0, 200); o.taken = list(s.taken).filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)).slice(0, 2000);
  for (const [k, v] of Object.entries(obj(s.paint) ? s.paint : {}).slice(0, 200)) if (id(k) && hex(v)) o.paint[k] = hex(v);
  o.hurt = cleanHurt(s.hurt); o.look = cleanLook(s.look);
  o.walked = Math.max(0, num(s.walked) || 0); o.driven = Math.max(0, num(s.driven) || 0); o.drift = Math.max(0, Math.round(num(s.drift) || 0));
  const whole = (v, d, m) => (Number.isFinite(v) && v >= 0 ? Math.min(m, Math.round(v)) : d); o.purse = whole(s.purse, o.purse, 1e6); for (const k of Object.keys(o.andy)) o.andy[k] = whole(s.andy?.[k], 0, 9999);
  const l = s.last; if (obj(l) && place(l)) { const c = l.car; o.last = { x: l.x, y: l.y, z: l.z, h: l.h, driving: !!l.driving, car: obj(c) && id(c.id) && place(c) ? { id: id(c.id), color: hex(c.color), x: c.x, y: c.y, z: c.z, h: c.h, stolen: !!c.stolen, stall: typeof c.stall === 'string' && /^-?\d+,-?\d+$/.test(c.stall) ? c.stall : null } : null }; }
  return o;
}
const cleanCampaign = (s) => ({ ...cleanSlot(s), career: cleanCareer(s?.career), life: cleanLife(s?.life), outdoors: cleanOutdoors(s?.outdoors), crime: cleanCrime(s?.crime) });
export const CODE = /^[A-HJ-KMNP-Z2-9]{6}$/;
/** What a file may be called: one short line of plain text. */
export const cleanName = (v, or = 'My campaign') => (typeof v === 'string' ? v.slice(0, 200).replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 24).trim() : '') || or;
function cleanFile(f, n) {
  const kind = f?.kind === 'multi' && typeof f.code === 'string' && CODE.test(f.code) ? 'multi' : 'solo', when = (v) => (Number.isFinite(v) && v > 0 && v < 1e14 ? Math.round(v) : 0);
  return { id: n, name: cleanName(f?.name), kind, code: kind === 'multi' ? f.code : '', made: when(f?.made), played: when(f?.played), slot: cleanCampaign(f?.slot) };
}

/** Any stored or imported save with everything unusable replaced. Throws on something that is not a save of this version. */
export function upgrade(data) {
  if (!obj(data) || !Number.isInteger(data.version) || data.version < 1) throw new Error('This is not a Northshore Drive save');
  if (data.version > VERSION) throw new Error('This save comes from a newer version of the game'); if (data.version < VERSION) throw new Error('This save is from before the new campaign, and cannot be used any more');
  const files = list(data.files).filter(obj).slice(0, MOST_FILES).map(cleanFile), file = Number.isInteger(data.file) && files[data.file] ? data.file : 0; let mode = known(data.mode) ? data.mode : 'freeplay'; if (mode === 'campaign' && !files.length) mode = 'freeplay';
  return { version: VERSION, mode, slots: { freeplay: cleanSlot(data.slots?.freeplay), driving: cleanSlot(data.slots?.driving) }, files, file };
}

/** Where the player is and the car they last used, `v`, as kept in a slot. */
export function snapshot(player, v) { const b = player.body, s = v?.sim; return { x: b.x, y: b.y, z: b.z, h: b.h, driving: player.driving, car: v ? { id: v.spec.id, color: v.color, x: s.x, y: s.y, z: s.z, h: s.h, stolen: v.stolen, stall: v.stall } : null }; }

export class Save {
  constructor(store = globalThis.localStorage) {
    this.store = store; this.data = upgrade({ version: VERSION }); try { for (const k of GONE) if (store.getItem(k) !== null) { store.removeItem(k); this.wiped = true; } } catch { /* storage blocked */ }
    try { const now = store.getItem(KEY); if (now) this.data = upgrade(JSON.parse(now)); }
    catch (e) { this.problem = e.message; try { const bad = store.getItem(KEY); if (bad) store.setItem(`${KEY}.unreadable`, bad); } catch { /* storage blocked */ } }
  }
  get mode() { return this.data.mode; }
  /** The campaign always has a file open, so choosing it with none makes one. */
  set mode(m) { if (!known(m)) return; if (m === 'campaign' && !this.files.length) this.add(); this.data.mode = m; this.write(); }
  get files() { return this.data.files; }
  /** The campaign file that is open, or undefined when there is none. */
  get file() { return this.data.files[this.data.file]; }
  get slot() { return this.data.mode === 'campaign' ? this.file.slot : this.data.slots[this.data.mode]; }
  /** Makes a campaign file and opens it. null when there is no room for another. */
  add({ name = '', kind = 'solo', code = '', look = null } = {}) { if (this.files.length >= MOST_FILES) return null; const n = this.files.length, f = cleanFile({ name: name || (n ? `Campaign ${n + 1}` : 'My campaign'), kind, code, made: Date.now(), played: Date.now(), slot: { look } }, n); this.files.push(f); this.data.file = n; this.write(); return f; }
  open(n) { if (!this.files[n]) return false; this.data.file = n; this.write(); return true; }
  rename(n, name) { const f = this.files[n]; if (f) { f.name = cleanName(name, f.name); this.write(); } }
  /** Erases a campaign file. With the last one gone the campaign is closed. */
  remove(n) { if (!this.files[n]) return; const open = this.file; this.files.splice(n, 1); this.files.forEach((f, i) => { f.id = i; }); this.data.file = Math.max(0, this.files.indexOf(open)); if (!this.files.length && this.mode === 'campaign') this.data.mode = 'freeplay'; this.write(); }
  write() { if (this.data.mode === 'campaign' && this.file) this.file.played = Date.now(); try { this.store.setItem(KEY, JSON.stringify(this.data)); return true; } catch { return false; } }
  reset() { if (this.mode === 'campaign') this.file.slot = newCampaign(); else this.data.slots[this.mode] = newSlot(); this.write(); }
  export() { return JSON.stringify({ game: 'Northshore Drive', ...this.data }, null, 2); }
  /** Checks an exported file and returns its contents, without changing anything. */
  read(text) { let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not readable as a save'); } if (!obj(d) || d.game !== 'Northshore Drive' || !obj(d.slots)) throw new Error('This is not a Northshore Drive save'); return upgrade(d); }
  /** Takes over an exported file. If `start` cannot begin a game from it, the old progress is put back and started again. */
  import(text, start = () => {}) { const old = this.data; this.data = this.read(text); try { start(); } catch (e) { this.data = old; this.write(); start(); throw e; } this.write(); }
  /** The stored game cannot be started: keep a copy of it and begin afresh. */
  abandon() { try { this.store.setItem(`${KEY}.unreadable`, JSON.stringify(this.data)); } catch { /* storage full or blocked */ } this.data = upgrade({ version: VERSION }); this.write(); }
}
