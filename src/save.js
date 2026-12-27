/**
 * Versioned progress, one slot per game mode, kept in localStorage.
 * Version 1 was the single settings blob of v1.0, which only knew the chosen car and its paint.
 */
import { cleanCareer, newCareer } from './career.js';
export const VERSION = 2, KEY = 'northshore.save', LEGACY = 'northshore';
export const MODES = { freeplay: 'Freeplay', driving: 'Driving', campaign: 'Campaign' };

const num = (v) => (Number.isFinite(v) ? v : null), id = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,24}$/.test(v) ? v : null), hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
const list = (v) => (Array.isArray(v) ? v : []), known = (m) => typeof m === 'string' && Object.hasOwn(MODES, m), obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** How many choices character.js has for each part of a look. */
export const LOOK = { outfit: 4, skin: 5, hair: 3 };
const FAR = 1e5, place = (o) => [o.x, o.y, o.z, o.h].every((v) => Number.isFinite(v) && Math.abs(v) < FAR);

/** What the salesman at the bike shop remembers: visits, sales, refusals, fights, thefts, and whether he was told to stop texting. */
export const newAndy = () => ({ met: 0, sold: 0, no: 0, fights: 0, stolen: 0, mute: 0 });
export const newSlot = () => ({ car: 'wren', owned: [], paint: {}, taken: [], look: { outfit: 0, skin: 1, hair: 0 }, last: null, walked: 0, driven: 0, drift: 0, purse: 3500, andy: newAndy() });
/** The campaign slot also keeps money, jobs and the home. */
const slotFor = (mode) => (mode === 'campaign' ? { ...newSlot(), career: newCareer() } : newSlot());

/** Keep only fields we know, with the right types. Imported files are not trusted. */
function cleanSlot(s) {
  const o = newSlot(); if (!obj(s)) return o;
  o.car = id(s.car) || o.car; o.owned = [...new Set(list(s.owned).map(id).filter(Boolean))].slice(0, 200); o.taken = list(s.taken).filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)).slice(0, 2000);
  for (const [k, v] of Object.entries(obj(s.paint) ? s.paint : {}).slice(0, 200)) if (id(k) && hex(v)) o.paint[k] = hex(v);
  for (const k of Object.keys(o.look)) { const v = s.look?.[k]; if (Number.isInteger(v) && v >= 0 && v < LOOK[k]) o.look[k] = v; }
  o.walked = Math.max(0, num(s.walked) || 0); o.driven = Math.max(0, num(s.driven) || 0); o.drift = Math.max(0, Math.round(num(s.drift) || 0));
  const whole = (v, d, m) => (Number.isFinite(v) && v >= 0 ? Math.min(m, Math.round(v)) : d); o.purse = whole(s.purse, o.purse, 1e6); for (const k of Object.keys(o.andy)) o.andy[k] = whole(s.andy?.[k], 0, 9999);
  const l = s.last; if (obj(l) && place(l)) { const c = l.car; o.last = { x: l.x, y: l.y, z: l.z, h: l.h, driving: !!l.driving, car: obj(c) && id(c.id) && place(c) ? { id: id(c.id), color: hex(c.color), x: c.x, y: c.y, z: c.z, h: c.h, stolen: !!c.stolen, stall: typeof c.stall === 'string' && /^-?\d+,-?\d+$/.test(c.stall) ? c.stall : null } : null }; }
  return o;
}

const UPGRADE = {
  1: (d) => { const slot = () => ({ ...newSlot(), car: id(d.car) || 'wren', paint: id(d.car) && hex(d.paint) ? { [d.car]: hex(d.paint) } : {} }); return { version: 2, mode: 'freeplay', slots: { freeplay: slot(), driving: slot() } }; },
};

/** Bring any older save up to the current version. Throws on something that is not a save. */
export function upgrade(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('This is not a Northshore Drive save');
  let d = data; if (d.version === undefined) { if (!('car' in d) && !('quality' in d)) throw new Error('This is not a Northshore Drive save'); d = { ...d, version: 1 }; }
  if (!Number.isInteger(d.version) || d.version < 1) throw new Error('This is not a Northshore Drive save'); if (d.version > VERSION) throw new Error('This save comes from a newer version of the game');
  while (d.version < VERSION) d = UPGRADE[d.version](d);
  return { version: VERSION, mode: known(d.mode) ? d.mode : 'freeplay', slots: { freeplay: cleanSlot(d.slots?.freeplay), driving: cleanSlot(d.slots?.driving), campaign: { ...cleanSlot(d.slots?.campaign), career: cleanCareer(d.slots?.campaign?.career) } } };
}

/** Where the player is and the car they last used, `v`, as kept in a slot. */
export function snapshot(player, v) { const b = player.body, s = v?.sim; return { x: b.x, y: b.y, z: b.z, h: b.h, driving: player.driving, car: v ? { id: v.spec.id, color: v.color, x: s.x, y: s.y, z: s.z, h: s.h, stolen: v.stolen, stall: v.stall } : null }; }

export class Save {
  constructor(store = globalThis.localStorage) {
    this.store = store; this.data = upgrade({ version: VERSION });
    try { const now = store.getItem(KEY), old = store.getItem(LEGACY); if (now) this.data = upgrade(JSON.parse(now)); else if (old) this.data = upgrade(JSON.parse(old)); }
    catch (e) { this.problem = e.message; try { const bad = store.getItem(KEY); if (bad) store.setItem(`${KEY}.unreadable`, bad); } catch { /* storage blocked */ } }
  }
  get mode() { return this.data.mode; }
  set mode(m) { if (known(m)) { this.data.mode = m; this.write(); } }
  get slot() { return this.data.slots[this.data.mode]; }
  write() { try { this.store.setItem(KEY, JSON.stringify(this.data)); return true; } catch { return false; } }
  reset() { this.data.slots[this.mode] = slotFor(this.mode); this.write(); }
  export() { return JSON.stringify({ game: 'Northshore Drive', ...this.data }, null, 2); }
  /** Checks an exported file and returns its contents, without changing anything. */
  read(text) { let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not readable as a save'); } if (!obj(d) || d.game !== 'Northshore Drive' || !obj(d.slots)) throw new Error('This is not a Northshore Drive save'); return upgrade(d); }
  /** Takes over an exported file. If `start` cannot begin a game from it, the old progress is put back and started again. */
  import(text, start = () => {}) { const old = this.data; this.data = this.read(text); try { start(); } catch (e) { this.data = old; this.write(); start(); throw e; } this.write(); }
  /** The stored game cannot be started: keep a copy of it and begin afresh. */
  abandon() { try { this.store.setItem(`${KEY}.unreadable`, JSON.stringify(this.data)); } catch { /* storage full or blocked */ } this.data = upgrade({ version: VERSION }); this.write(); }
}
