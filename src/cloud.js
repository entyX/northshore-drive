/**
 * Saves kept online, in Firestore over plain HTTPS. A backup is found by its long code, and only somebody who has the code can read or change it
 * (firestore.rules). Logging in works the code out from the username and password, slowly on purpose, so neither ever leaves the browser. Older
 * backups have a random code instead. A shared campaign also keeps its clock here, so the town goes on when nobody is in.
 * Without a connection everything carries on from the browser's own storage.
 */
const BASE = 'https://firestore.googleapis.com/v1/projects/northshore-drive/databases/(default)/documents', KEY = 'northshore.cloud', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LENGTH = 24, EVERY = 45;
export const newKey = () => { let o = ''; while (o.length < LENGTH) for (const n of crypto.getRandomValues(new Uint8Array(LENGTH))) if (n < 248 && o.length < LENGTH) o += ABC[n % 31]; return o; };
/** A typed or pasted code, or ''. */
export const readKey = (t) => { const c = String(t).toUpperCase().replace(/[\s-]/g, ''); return c.length === LENGTH && [...c].every((q) => ABC.includes(q)) ? c : ''; };
/** What may be a username: 3 to 16 letters, numbers, _ or -. */
export const readUser = (t) => (/^[\w-]{3,16}$/.test(String(t).trim()) ? String(t).trim() : '');
export const SHORTEST = 8;
/** The code behind a username and password; without a password, the spot that marks the username as taken. */
export async function userKey(user, pass = null) {
  const enc = new TextEncoder(), name = user.toLowerCase(), k = await crypto.subtle.importKey('raw', enc.encode(pass === null ? 'the name itself' : pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`northshore-drive/${pass === null ? 'name' : 'save'}/${name}`), iterations: pass === null ? 1000 : 400000 }, k, 512));
  let o = ''; for (const n of b) if (n < 248 && o.length < LENGTH) o += ABC[n % 31]; return o;
}
export const showKey = (k) => k.match(/.{6}/g).join('-');
const why = (s) => (s === 403 ? 'Online saving is not open yet. Your progress is safe in this browser' : s === 429 ? 'Online saving is full for today. It tries again later' : 'No connection. Your progress is safe in this browser');

export class Cloud {
  /** save: the Save; changed(): the state to show is different. */
  constructor(save, changed = () => {}, { store = globalThis.localStorage, net = (...a) => fetch(...a) } = {}) { Object.assign(this, { save, changed, store, net }); this.t = 5; this.state = ''; this.text = ''; let d = {}; try { d = JSON.parse(store.getItem(KEY)) || {}; } catch { /* nothing kept */ } this.key = readKey(d.key || ''); this.user = this.key ? readUser(d.user || '') : ''; this.seen = typeof d.seen === 'string' ? d.seen : ''; this.sent = typeof d.sent === 'string' ? d.sent : ''; }
  keep() { try { this.store.setItem(KEY, JSON.stringify({ key: this.key, user: this.user, seen: this.seen, sent: this.sent })); } catch { /* storage blocked */ } }
  say(state, text) { this.state = state; this.text = text; this.changed(); }
  /** A short mark of what a save holds, to notice changes. */
  mark(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return `${s.length}.${h}`; }
  async call(path, body, query = '', keepalive = false) { const r = await this.net(`${BASE}/${path}${query}`, body ? { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive } : {}); if (r.ok) return r.json(); throw Object.assign(new Error(why(r.status)), { status: r.status }); }
  async on() { this.key = newKey(); this.seen = this.sent = ''; const ok = await this.push(); if (!ok) { this.key = ''; this.changed(); } this.keep(); return ok; }
  /** Makes an account and puts this browser's progress in it. Returns what went wrong, or ''. */
  async signUp(user, pass) {
    try { const name = await userKey(user); if (await this.has(name)) return 'That username is taken. Try another, or log in'; const key = await userKey(user, pass); await this.call(`saves/${name}`, { fields: { v: { integerValue: '1' }, at: { integerValue: String(Date.now()) }, data: { stringValue: '' } } }, '?currentDocument.exists=false'); Object.assign(this, { key, user, seen: '', sent: '', state: '' }); this.keep(); await this.push(); return this.state === 'ok' ? '' : this.text; }
    catch (e) { return [400, 409, 412].includes(e.status) ? 'That username is taken. Try another, or log in' : e.status ? e.message : why(0); }
  }
  /** Opens an account. `fresh`: nothing worth keeping is in this browser. Returns { error } or { got }, the progress to load, or { choose } when the player has to pick one. */
  async logIn(user, pass, fresh) {
    try {
      const key = await userKey(user, pass), got = await this.pull(key); if (got && fresh) { this.user = user; return { got }; }
      if (got) { Object.assign(this, { key, user, seen: '', sent: '' }); this.keep(); this.say('newer', 'Your account and this browser both have progress. Which one do you want to keep?'); return { choose: true }; }
      return { error: await this.has(await userKey(user)) ? 'Wrong password' : 'There is no account with that username' };
    } catch (e) { return { error: e.status || !(e instanceof TypeError) ? e.message : why(0) }; }
  }
  async has(key) { try { await this.call(`saves/${key}`, null, '?mask.fieldPaths=at'); return true; } catch (e) { if (e.status === 404) return false; throw e; } }
  off() { this.key = this.user = this.seen = this.sent = ''; this.keep(); this.say('', ''); }
  /** Sends the progress, unless nothing changed. Never writes over something newer from another device without `force`. */
  async push(force = false, last = false) {
    if (!this.key || this.busy || (this.state === 'newer' && !force)) return false; const data = this.save.export(), m = this.mark(data); if (m === this.sent && !force) return true; this.busy = true;
    try { const cond = force ? '' : this.seen ? `?currentDocument.updateTime=${encodeURIComponent(this.seen)}` : '?currentDocument.exists=false', d = await this.call(`saves/${this.key}`, { fields: { v: { integerValue: '1' }, at: { integerValue: String(Date.now()) }, data: { stringValue: data } } }, cond, last && data.length < 60000); this.seen = d.updateTime; this.sent = m; this.keep(); this.say('ok', `Saved online at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`); return true; }
    catch (e) { if ([400, 404, 409, 412].includes(e.status)) this.say('newer', 'Another device has saved newer progress'); else this.say('off', e.status ? e.message : why(0)); return false; } finally { this.busy = false; }
  }
  /** The progress behind a code, as text for Save.import, or null when there is none. */
  async pull(key = this.key) { try { const d = await this.call(`saves/${key}`), data = d.fields?.data?.stringValue; this.save.read(data); return { data, seen: d.updateTime, key }; } catch (e) { if (e.status === 404) return null; throw e.status || e instanceof TypeError ? Object.assign(e, { message: e.status ? e.message : why(0) }) : e; } }
  /** The progress of `got` has been taken over. */
  took(got) { this.key = got.key; this.seen = got.seen; this.sent = this.mark(this.save.export()); this.keep(); this.say('ok', 'Your online progress is loaded'); }
  /** Has another device gone further since this one last saved? */
  async look() { if (!this.key) return; try { const d = await this.call(`saves/${this.key}`, null, '?mask.fieldPaths=at'); if (d.updateTime !== this.seen) this.say('newer', 'Another device has saved newer progress'); else this.say('ok', 'Saved online'); } catch (e) { if (e.status === 404) { this.seen = ''; this.sent = ''; } else this.say('off', e.status ? e.message : why(0)); } }
  tick(dt) { if ((this.t -= dt) < 0) { this.t = EVERY; this.push(); } }

  // ---------------------------------------------------------- the clock of a shared town
  async town(code) { try { const d = await this.call(`towns/${code}`), m = Number(d.fields?.m?.doubleValue ?? d.fields?.m?.integerValue); return Number.isFinite(m) ? m : null; } catch { return null; } }
  async keepTown(code, minute) { try { await this.call(`towns/${code}`, { fields: { m: { doubleValue: Math.round(minute) + 0.5 }, at: { integerValue: String(Date.now()) } } }); } catch { /* tried again in a minute */ } }
}
