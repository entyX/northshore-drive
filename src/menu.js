/** The start screen: place, mode, appearance, conditions, graphics and saved games. */
import { TIMES } from './materials.js';
import { OUTFITS, SKINS, HAIRS } from './character.js';
import { MODES } from './save.js';
import { SNOWFALL } from './weather.js';
import { S, keep, QUALITY, LOOKS, STARTS, HELPS } from './settings.js';
const $ = (s) => document.querySelector(s);
const NOTES = { freeplay: 'Go anywhere, drive anything you can find. No police.', driving: 'Traffic laws count and Bothell Police patrol. Its own save.', campaign: 'Start with nothing at Cascadia College. Work, eat, sleep, buy a car, rent a home. The clock sets the light.' };

function radios(id, items, get, set) {
  const el = $(id), sync = () => { for (const b of el.children) b.setAttribute('aria-checked', String(b._v === get())); };
  el.replaceChildren(...items.map(([v, html, colour, name]) => { const b = document.createElement('button'); b.type = 'button'; b._v = v; b.setAttribute('role', 'radio'); b.innerHTML = html; if (colour) { b.style.background = colour; b.setAttribute('aria-label', name); } b.onclick = () => { set(v); keep(); sync(); }; return b; })); sync(); return sync;
}
/** act: { start, mode, dress, time, quality, look, go, garage, address, volume, loaded } */
export class Menu {
  constructor(save, act) { this.save = save; this.act = act; this.build(); $('#go').onclick = act.go; $('#togarage').onclick = act.garage; $('#toaddress').onclick = act.address; for (const b of ['#go', '#togarage', '#toaddress']) $(b).disabled = false; this.files(); }
  build() {
    const { save, act } = this, camp = save.mode === 'campaign', L = save.slot.look, last = save.slot.last, starts = [...(last ? [['last', `<b>Where you left off</b><small>${last.driving ? 'In your car' : 'On foot'}</small>`]] : []), ...(camp ? (last ? [] : [['college', '<b>Cascadia College</b><small>On foot, with nothing in your pocket</small>']]) : STARTS.map((s, i) => [i, `<b>${s.name}</b><small>${s.note}</small>`]))], dress = (k) => (v) => { L[k] = v; save.write(); act.dress(L); };
    if (this.start === undefined || (this.start === 'last' && !last)) this.start = last ? 'last' : camp ? 'college' : S.start; if (!camp && this.start === 'college') this.start = S.start; this.again(camp && last); $('#toaddress').hidden = camp; $('#modenote').textContent = NOTES[save.mode];
    this.syncs = [radios('#starts', starts, () => this.start, (v) => { this.start = v; if (v !== 'last' && !camp) S.start = v; act.start(v); }), radios('#mode', Object.entries(MODES), () => save.mode, (v) => { if (v === save.mode) return; save.mode = v; this.start = undefined; act.mode(v); this.build(); }), radios('#outfits', OUTFITS.map((o, i) => [i, o.name]), () => L.outfit, dress('outfit')), radios('#skins', SKINS.map((c, i) => [i, '', c, `Skin tone ${i + 1}`]), () => L.skin, dress('skin')), radios('#hairs', HAIRS.map((h, i) => [i, h]), () => L.hair, dress('hair')), radios('#time', camp ? [['day', 'Dry'], ['rain', 'Seattle drizzle']] : Object.entries(TIMES).map(([k, t]) => [k, t.label]), () => (camp && S.time !== 'rain' ? 'day' : S.time), (v) => { S.time = v; act.time(); }), radios('#quality', Object.entries(QUALITY).map(([k, t]) => [k, t.label]), () => S.quality, (v) => { S.quality = v; act.quality(); }), radios('#look', Object.entries(LOOKS), () => S.look, (v) => { S.look = v; act.time(); })];
    const T = [['snow', 'Snowfall', SNOWFALL], ['lights', 'Winter lights'], ['shadows', 'Shadows'], ['trees', 'Trees'], ['detail', 'Surface detail'], ['view', 'View distance', 0.4, 1.6], ['scale', 'Resolution', 0.5, 1.5], ['auto', 'Hold 50+ fps'], ['traffic', 'Traffic', 0, 2], ['people', 'People', 0, 1.5], ['labels', 'Place names'], ['hints', 'Key hints'], ['mouse', 'Mouse speed', 0.3, 2.5], ['fps', 'Show fps'], ['sound', 'Sound', 0, 1]];
    const rows = (id, list, done) => $(id).replaceChildren(...list.map(([k, t, a, b]) => {
      const l = document.createElement('label'), o = document.createElement('output'), pick = a && typeof a === 'object', i = document.createElement(pick ? 'select' : 'input'), show = () => { o.textContent = typeof a === 'number' ? `${Math.round(S[k] * 100)}%` : ''; }; l.append(t, i, o);
      if (pick) { for (const [v, n] of Object.entries(a)) i.append(new Option(n, v)); i.value = S[k]; } else if (a === undefined) { i.type = 'checkbox'; i.checked = S[k]; } else Object.assign(i, { type: 'range', min: a, max: b, step: 0.05, value: S[k] }); show(); i.oninput = () => { S[k] = pick ? i.value : a === undefined ? i.checked : +i.value; show(); keep(); done(k); }; return l;
    }));
    rows('#tune', T, (k) => (k === 'sound' ? act.volume() : act.quality())); rows('#aids', [['help', 'Steering help', HELPS], ['abs', 'Anti-lock brakes'], ['tc', 'Traction control'], ['esc', 'Stability control'], ['manual', 'Manual gears (Q, E)'], ['smooth', 'Smooth keyboard']], act.aids);
  }
  /** Beginning the campaign again wipes its save, so it takes a second press. */
  again(on) { const b = $('#again'); b.hidden = !on; b.textContent = 'Start the campaign over'; b.onclick = () => { if (!b._sure) { b._sure = true; b.textContent = 'Press again to erase this campaign'; b.onblur = () => { b._sure = false; b.textContent = 'Start the campaign over'; }; return; } b._sure = false; this.start = undefined; this.act.again(); this.start = undefined; this.build(); }; }
  sync() { this.syncs.forEach((f) => f()); }
  label(t) { $('#go').textContent = t; }
  files() {
    $('#export').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([this.save.export()], { type: 'application/json' })); a.href = u; a.download = 'northshore-drive-save.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }; $('#import').onclick = () => $('#importfile').click();
    const ask = $('#replace'), done = () => { ask.hidden = true; $('#import').focus(); }; $('#replace-no').onclick = done;
    $('#importfile').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; ask.hidden = true; if (!f) return; let text, d; try { if (f.size > 1e6) throw new Error('That file is too large to be a save'); text = await f.text(); d = this.save.read(text); } catch (x) { this.act.say(x.message); return; }
      const sum = (q) => { const l = Object.values(q.slots), n = l.reduce((a, s) => a + s.owned.length, 0), m = l.reduce((a, s) => a + s.driven + s.walked, 0) / 1609.3; return `${n} kept ${n === 1 ? 'car' : 'cars'} and ${m.toFixed(1)} mi`; };
      $('#replace-text').textContent = `Replace your progress in every mode? You have ${sum(this.save.data)}. The file has ${sum(d)}.`; ask.hidden = false; $('#replace-no').focus();
      $('#replace-yes').onclick = () => { done(); this.start = undefined; try { this.save.import(text, () => this.act.loaded()); this.act.say('Save loaded'); } catch (x) { console.warn('import', x); this.act.say('That save could not be started, so your own was kept'); } this.start = undefined; this.build(); };
    };
  }
}
