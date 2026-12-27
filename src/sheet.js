/** A short list of choices on a card: ways to sleep, a locked door, news that needs an answer. Number keys, mouse and gamepad all work. */
const $ = (s) => document.querySelector(s), el = (t, x) => { const e = document.createElement(t); if (x !== undefined) e.textContent = x; return e; };
export class Sheet {
  /** show(): the screen changes to the card. done(): it goes away again. */
  constructor({ show, done }) { this.show = show; this.done = done; $('#sheet-close').onclick = () => this.quit(); }
  /** Away without choosing anything. */
  quit() { this.done(); this.o?.quit?.(); }
  /** body: an element to show under the text. o: { title, sub, text, rows: [{ text, note, off, run }], close: label of the button that leaves, quit: called when nothing was chosen } */
  open(o) {
    this.o = o; $('#sheet-title').textContent = o.title; $('#sheet-sub').textContent = o.sub || ''; $('#sheet-text').textContent = o.text || ''; $('#sheet-text').hidden = !o.text; $('#sheet-body').replaceChildren(...(o.body ? [o.body] : [])); $('#sheet-close').textContent = o.close || 'Not now';
    $('#sheet-rows').replaceChildren(...(o.rows || []).map((r, i) => { const b = el('button'); b.type = 'button'; b.disabled = !!r.off; b.append(el('kbd', i + 1), el('span', r.text), el('i', r.off || r.note || '')); b.onclick = () => { this.done(); r.run(); }; return b; })); this.show(); ($('#sheet-rows button:not(:disabled)') || $('#sheet-close')).focus();
  }
  key(code) { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code), l = $('#sheet-rows').children; if (n) l[n[1] - 1]?.click(); else if (['Escape', 'KeyF', 'KeyE'].includes(code)) this.quit(); else return false; return true; }
  move(d) { const l = [...document.querySelectorAll('#sheet button:not(:disabled)')], i = l.indexOf(document.activeElement); l[(Math.max(0, i) + d + l.length) % l.length]?.focus(); }
}
