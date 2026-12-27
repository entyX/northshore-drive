/**
 * Talking to people: a panel with what they say and numbered answers, and a line of speech at the bottom of the screen for what is
 * said without waiting for an answer. The game goes on meanwhile, so walking off is an answer too.
 */
const $ = (s) => document.querySelector(s);
export class Talk {
  constructor() { this.at = 0; this.list = []; this.who = null; this.left = 0; this.line = null; }
  get on() { return this.list.length > 0; }
  /** options: [{ text, sub, run() }]. close(): told when the panel goes without an answer. cash: shown in the corner. */
  open({ name, text, options, cash = '', who = null, close = null }) {
    Object.assign(this, { list: options.slice(0, 7), at: -1, who, close }); this.hush(); const e = $('#talk'); e.hidden = false; e.querySelector('b').textContent = name; e.querySelector('span').textContent = cash; e.querySelector('q').textContent = text;
    e.querySelector('ol').replaceChildren(...this.list.map((o, i) => { const l = document.createElement('li'), b = document.createElement('button'), k = document.createElement('kbd'), t = document.createElement('em'), s = document.createElement('i'); k.textContent = i + 1; t.textContent = o.text; s.textContent = o.sub || ''; b.append(k, t, s); b.onclick = () => this.pick(i); l.append(b); return l; })); this.mark();
  }
  mark() { [...$('#talk').querySelectorAll('li')].forEach((l, i) => l.classList.toggle('on', i === this.at)); }
  /** Up and down with a gamepad. */
  move(d) { if (this.on) { this.at = this.at < 0 ? (d > 0 ? 0 : this.list.length - 1) : (this.at + d + this.list.length) % this.list.length; this.mark(); } }
  /** E: the first press only marks an answer, so nobody buys a bike by accident. */
  press() { if (this.at < 0) this.move(1); else this.pick(); }
  pick(i = this.at) { const o = this.list[i]; if (!o) return false; this.shut(); o.run?.(); return true; }
  shut() { this.list = []; this.who = null; const e = $('#talk'); if (e) e.hidden = true; }
  /** Closed by walking away or by a key. */
  end() { if (!this.on) return; const c = this.close; this.shut(); c?.(); }
  /** One line of speech, `secs` long. Returns false while a more important line is still being said. */
  say(name, text, secs = 3.2, weight = 1) { if (this.left > 0.4 && this.line && this.line.weight > weight) return false; this.line = { name, text, weight }; this.left = secs; const e = $('#say'); e.hidden = false; e.querySelector('b').textContent = name; e.querySelector('span').textContent = text; return true; }
  hush() { this.left = 0; this.line = null; const e = $('#say'); if (e) e.hidden = true; }
  update(dt) { if (this.left > 0 && (this.left -= dt) <= 0) this.hush(); }
}
/** Money in every mode: the campaign's cash, or play money kept in the slot. */
export class Purse {
  constructor(save) { this.save = save; }
  get campaign() { return this.save.mode === 'campaign'; }
  get cash() { return this.campaign ? this.save.slot.career.cash : this.save.slot.purse; }
  get text() { return `$${Math.floor(this.cash).toLocaleString('en-US')}`; }
  spend(n) { if (this.cash < n) return false; if (this.campaign) this.save.slot.career.cash -= n; else this.save.slot.purse -= n; this.save.write(); return true; }
  /** Pays all there is; the rest is owed out of later wages in the campaign and forgiven in the other modes. Returns what is still owed. */
  owe(n) { const all = Math.min(n, this.cash), rest = n - all; if (this.campaign) { const c = this.save.slot.career; c.cash -= all; c.owed = Math.min(1e5, c.owed + rest); } else this.save.slot.purse -= all; this.save.write(); return rest; }
}
