/** The "Go to an address" panel. Lookups run on the downloaded list; typed text is never sent. */
import { loadAddresses } from './address.js';
const $ = (s) => document.querySelector(s);
export class GoTo {
  constructor({ w, near, go, closed }) {
    this.w = w;    this.near = near; this.closed = closed; this.el = $('#goto'); this.q = $('#addr'); this.list = $('#addrs'); this.res = []; this.i = 0; this.q.oninput = () => this.search(); $('#closegoto').onclick = () => this.close(); this.el.onpointerdown = (e) => { if (e.target === this.el) this.close(); };
    const pick = (drive) => { const r = this.res[this.i]; if (!r) return; this.close(true); go(r, drive); }; $('#walkthere').onclick = () => pick(false); $('#drivethere').onclick = () => pick(true);
    this.el.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); this.close(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.select(this.i + (e.key === 'ArrowDown' ? 1 : -1)); } else if (e.key === 'Enter' && e.target === this.q) { e.preventDefault(); pick(e.shiftKey); } };
  }
  get on() { return !this.el.hidden; }
  open() { this.el.hidden = false; this.q.value = ''; this.search(); this.q.focus(); if (!this.book) { this.say('Loading addresses'); loadAddresses(import.meta.env.BASE_URL, this.w).then((b) => { this.book = b; this.search(); }).catch((e) => this.say(e.message)); } }
  close(quiet) { this.el.hidden = true; this.q.blur(); this.closed(quiet); }
  say(t) { $('#addrnote').textContent = t; }
  search() {
    const t = this.q.value.trim(); this.res = []; try { if (this.book && t) this.res = this.book.search(this.q.value, this.near(), 6); } catch (e) { console.warn('address search', e); } this.list.replaceChildren(...this.res.map((r, i) => { const b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.tabIndex = -1; b.setAttribute('role', 'option'); b.textContent = r.label; s.textContent = r.detail; b.append(s); b.onclick = () => this.select(i); return b; })); this.select(0);
    if (!this.res.length && this.book) this.say(!t ? 'Type a house number and street. Enter walks, Shift+Enter drives.' : /^\d+\s*$/.test(t) ? 'Now add the street name.' : 'No street like that on this map. Check the spelling, or try fewer words.');
  }
  select(i) { if (this.res.length) this.i = (i + this.res.length) % this.res.length; else this.i = 0; [...this.list.children].forEach((b, k) => b.setAttribute('aria-selected', String(k === this.i))); const r = this.res[this.i]; $('#walkthere').disabled = $('#drivethere').disabled = !r; if (r) this.say(r.note || (r.exact ? '' : `Nearest part of ${r.street}. Add a house number for an exact spot.`)); }
}
