/** The start screen: place, mode, appearance, conditions, graphics and saved games. */
import { TIMES } from './materials.js';
import { OUTFITS, SKINS, HAIRS } from './character.js';
import { MODES } from './save.js';
import { S, keep, QUALITY, LOOKS, STARTS } from './settings.js';
const $ = (s) => document.querySelector(s);
const NOTES = { freeplay: 'Go anywhere, drive anything you can find.', driving: 'Its own save, kept apart from Freeplay.' };

function radios(id, items, get, set) {
  const el = $(id), sync = () => { for (const b of el.children) b.setAttribute('aria-checked', String(b._v === get())); };
  el.replaceChildren(...items.map(([v, html, colour, name]) => { const b = document.createElement('button'); b.type = 'button'; b._v = v; b.setAttribute('role', 'radio'); b.innerHTML = html; if (colour) { b.style.background = colour; b.setAttribute('aria-label', name); } b.onclick = () => { set(v); keep(); sync(); }; return b; })); sync(); return sync;
}
/** act: { start, mode, dress, time, quality, look, go, garage, address, volume, loaded } */
export class Menu {
  constructor(save, act) { this.save = save; this.act = act; this.build(); $('#go').onclick = act.go; $('#togarage').onclick = act.garage; $('#toaddress').onclick = act.address; for (const b of ['#go', '#togarage', '#toaddress']) $(b).disabled = false; this.files(); }
  build() {
    const { save, act } = this, L = save.slot.look, last = save.slot.last, starts = [...(last ? [['last', `<b>Where you left off</b><small>${last.driving ? 'In your car' : 'On foot'}</small>`]] : []), ...STARTS.map((s, i) => [i, `<b>${s.name}</b><small>${s.note}</small>`])], dress = (k) => (v) => { L[k] = v; save.write(); act.dress(L); };
    if (this.start === undefined || (this.start === 'last' && !last)) this.start = last ? 'last' : S.start; $('#modenote').textContent = NOTES[save.mode];
    this.syncs = [radios('#starts', starts, () => this.start, (v) => { this.start = v; if (v !== 'last') S.start = v; act.start(v); }), radios('#mode', Object.entries(MODES), () => save.mode, (v) => { if (v === save.mode) return; save.mode = v; this.start = undefined; act.mode(v); this.build(); }), radios('#outfits', OUTFITS.map((o, i) => [i, o.name]), () => L.outfit, dress('outfit')), radios('#skins', SKINS.map((c, i) => [i, '', c, `Skin tone ${i + 1}`]), () => L.skin, dress('skin')), radios('#hairs', HAIRS.map((h, i) => [i, h]), () => L.hair, dress('hair')), radios('#time', Object.entries(TIMES).map(([k, t]) => [k, t.label]), () => S.time, (v) => { S.time = v; act.time(); }), radios('#quality', Object.entries(QUALITY).map(([k, t]) => [k, t.label]), () => S.quality, (v) => { S.quality = v; act.quality(); }), radios('#look', Object.entries(LOOKS), () => S.look, (v) => { S.look = v; act.time(); })];
    const T = [['shadows', 'Shadows'], ['trees', 'Trees'], ['detail', 'Surface detail'], ['view', 'View distance', 0.4, 1.6], ['scale', 'Resolution', 0.5, 1.5], ['auto', 'Hold 50+ fps'], ['traffic', 'Traffic', 0, 2], ['labels', 'Place names'], ['hints', 'Key hints'], ['mouse', 'Mouse speed', 0.3, 2.5], ['fps', 'Show fps'], ['sound', 'Sound', 0, 1]];
    $('#tune').replaceChildren(...T.map(([k, t, a, b]) => { const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'), show = () => { o.textContent = a === undefined ? '' : `${Math.round(S[k] * 100)}%`; }; l.append(t, i, o); if (a === undefined) { i.type = 'checkbox'; i.checked = S[k]; } else Object.assign(i, { type: 'range', min: a, max: b, step: 0.05, value: S[k] }); show(); i.oninput = () => { S[k] = a === undefined ? i.checked : +i.value; show(); keep(); if (k === 'sound') act.volume(); else act.quality(); }; return l; }));
  }
  sync() { this.syncs.forEach((f) => f()); }
  label(t) { $('#go').textContent = t; }
  files() {
    $('#export').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([this.save.export()], { type: 'application/json' })); a.href = u; a.download = 'northshore-drive-save.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }; $('#import').onclick = () => $('#importfile').click();
    $('#importfile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 1e6) throw new Error('That file is too large to be a save'); this.save.import(await f.text()); this.start = undefined; this.act.loaded(); this.build(); } catch (x) { this.act.say(x.message); } };
  }
}
