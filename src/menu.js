/** The start screen: place, mode, appearance, conditions, graphics and saved games. */
import { readKey, showKey } from './cloud.js';
import { TIMES } from './materials.js';
import { PARTS, OUTFITS, KEYS, anyLook, wears } from './looks.js';
import { KINDS, MODES, MOST_FILES } from './save.js';
import { dollars, worked } from './career.js';
import { dateText } from './life-sim/clock.js';
import { newCode, readCode } from './net.js';
import { SNOWFALL } from './weather.js';
import { S, keep, QUALITY, LOOKS, STARTS, HELPS } from './settings.js';
const $ = (s) => document.querySelector(s);
const NOTES = { freeplay: 'Go anywhere, drive anything you can find. No police.', driving: 'Traffic laws count and Bothell Police patrol. Its own save.', campaign: 'Start with nothing at Cascadia College. Find work, eat, sleep, buy a car, rent a home.' };
const KINDNOTE = { solo: 'Yours alone. Nobody else can join.', multi: 'You and up to seven friends in the same city, with one code that never changes. Everyone keeps their own money and jobs.' }, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

const TABS = { sets: 'Outfits', clothes: 'Clothes', hair: 'Hair', body: 'Body', extras: 'Extras' };
function radios(id, items, get, set) {
  const el = typeof id === 'string' ? $(id) : id, sync = () => { for (const b of el.children) b.setAttribute('aria-checked', String(b._v === get())); };
  el.replaceChildren(...items.map(([v, html, colour, name]) => { const b = document.createElement('button'); b.type = 'button'; b._v = v; b.setAttribute('role', 'radio'); b.innerHTML = html; if (colour) { b.style.background = colour; b.setAttribute('aria-label', name); } b.onclick = () => { set(v); keep(); sync(); }; return b; })); sync(); return sync;
}
/** act: { start, mode, dress, time, quality, look, go, garage, address, volume, loaded } */
export class Menu {
  constructor(save, act) { this.save = save; this.act = act; for (const b of $('#pages').children) b.onclick = () => this.page(b.dataset.page); this.kind = 'solo'; this.fileForm(); this.build(); $('#go').onclick = act.go; $('#togarage').onclick = act.garage; $('#toaddress').onclick = act.address; for (const b of ['#go', '#togarage', '#toaddress']) $(b).disabled = false; this.files(); this.onlineForm(); }
  /** Shows one page of the menu. */
  page(name) { this.at = name; for (const b of $('#pages').children) { const on = b.dataset.page === name; b.setAttribute('aria-selected', String(on)); $(`#p-${b.dataset.page}`).hidden = !on; } this.act.page?.(name); if (name === 'you') this.act.closeup?.(this.tab === 'hair' || this.tab === 'extras'); }
  build() {
    const { save, act } = this, camp = save.mode === 'campaign', last = save.slot.last, starts = [...(last ? [['last', `<b>Where you left off</b><small>${last.driving ? 'In your car' : 'On foot'}</small>`]] : []), ...(camp ? [] : STARTS.map((s, i) => [i, `<b>${s.name}</b><small>${s.note}</small>`]))]; this.you(); $('#startbox').hidden = camp; $('#campfiles').hidden = !camp; this.files_();
    if (this.start === undefined || (this.start === 'last' && !last)) this.start = last ? 'last' : camp ? 'college' : S.start; if (!camp && this.start === 'college') this.start = S.start; $('#toaddress').hidden = camp; $('#modenote').textContent = NOTES[save.mode];
    this.syncs = [radios('#starts', starts, () => this.start, (v) => { this.start = v; if (v !== 'last' && !camp) S.start = v; act.start(v); }), radios('#mode', Object.entries(MODES), () => save.mode, (v) => { if (v === save.mode) return; save.mode = v; this.start = undefined; act.mode(v); this.build(); }), radios('#time', camp ? [['day', 'Dry'], ['rain', 'Seattle drizzle']] : Object.entries(TIMES).map(([k, t]) => [k, t.label]), () => (camp && S.time !== 'rain' ? 'day' : S.time), (v) => { S.time = v; act.time(); }), radios('#quality', Object.entries(QUALITY).map(([k, t]) => [k, t.label]), () => S.quality, (v) => { S.quality = v; act.quality(); }), radios('#look', Object.entries(LOOKS), () => S.look, (v) => { S.look = v; act.time(); })];
    const T = [['snow', 'Snowfall', SNOWFALL], ['lights', 'Winter lights'], ['shadows', 'Shadows'], ['trees', 'Trees'], ['detail', 'Surface detail'], ['view', 'View distance', 0.4, 1.6], ['scale', 'Resolution', 0.5, 1.5], ['auto', 'Hold 50+ fps'], ['traffic', 'Traffic', 0, 2], ['people', 'People', 0, 1.5], ['labels', 'Place names'], ['hints', 'Key hints'], ['mouse', 'Mouse speed', 0.3, 2.5], ['meter', 'Show fps'], ['sound', 'Sound', 0, 1]];
    const rows = (id, list, done) => $(id).replaceChildren(...list.map(([k, t, a, b]) => {
      const l = document.createElement('label'), o = document.createElement('output'), pick = a && typeof a === 'object', i = document.createElement(pick ? 'select' : 'input'), show = () => { o.textContent = typeof a === 'number' ? `${Math.round(S[k] * 100)}%` : ''; }; l.append(t, i, o);
      if (pick) { for (const [v, n] of Object.entries(a)) i.append(new Option(n, v)); i.value = S[k]; } else if (a === undefined) { i.type = 'checkbox'; i.checked = S[k]; } else Object.assign(i, { type: 'range', min: a, max: b, step: 0.05, value: S[k] }); show(); i.oninput = () => { S[k] = pick ? i.value : a === undefined ? i.checked : +i.value; show(); keep(); done(k); }; return l;
    }));
    rows('#tune', T, (k) => (k === 'sound' ? act.volume() : act.quality())); rows('#aids', [['help', 'Steering help', HELPS], ['abs', 'Anti-lock brakes'], ['tc', 'Traction control'], ['esc', 'Stability control'], ['manual', 'Manual gears (Q, E)'], ['smooth', 'Smooth keyboard']], act.aids);
  }
  /** The page for the person: ready outfits, or one part at a time. The picture beside it follows every change. */
  you() {
    const { save, act } = this, L = save.slot.look, changed = () => { save.write(); act.dress(L); }, tab = (this.tab ||= 'sets'), box = $('#y-parts'), out = [];
    radios('#y-tabs', Object.entries(TABS), () => this.tab, (v) => { this.tab = v; this.you(); act.closeup?.(v === 'hair' || v === 'extras'); }); for (const b of $('#y-tabs').children) { b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', b.getAttribute('aria-checked')); b.removeAttribute('aria-checked'); }
    if (tab === 'sets') { const g = el('div', 'rows sets'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Outfit'); radios(g, OUTFITS.map((o, i) => [i, `${o.name}<i>${['topColour', 'legsColour', 'shoesColour'].map((k) => `<u style="background:${PARTS[k].colours[o.wear[k]]}"></u>`).join('')}</i>`]), () => OUTFITS.findIndex((o) => wears(L, o)), (v) => { Object.assign(L, OUTFITS[v].wear); changed(); }); out.push(g); }
    else for (const k of KEYS) { const p = PARTS[k]; if (p.tab !== tab) continue; const g = el('div', p.colours ? 'dots' : 'seg three'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', p.name); radios(g, (p.of || p.colours).map((v, i) => (p.colours ? [i, '', v, `${p.name} ${i + 1}`] : [i, v])), () => L[k], (v) => { L[k] = v; changed(); }); if (p.of || !k.endsWith('Colour') || k === 'extraColour') out.push(el('h2', '', p.name)); out.push(g); }
    box.replaceChildren(...out); $('#y-any').onclick = () => { const n = anyLook(Math.floor(Math.random() * 1e6)); for (const k of KEYS) if (tab === 'sets' || PARTS[k].tab === tab) L[k] = n[k]; changed(); this.you(); };
  }
  /** The campaign's save files as road signs: the tab on top says who can play, or gives the code friends join with. */
  files_() {
    const { save, act } = this, open = save.file; $('#newfile').hidden = true; $('#files').hidden = $('#fileacts').hidden = false; $('#files').replaceChildren(...save.files.map((f) => {
      const b = el('button', `file ${f.kind}`), c = f.slot.career, tab = el('i', '', f.kind === 'multi' ? `${KINDS.multi}, code ${f.code}` : KINDS.solo), n = worked(c); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(f === open)); b.append(tab, el('b', '', f.name), el('span', '', f.slot.last ? `${dateText(f.slot.life.minute)}. ${dollars(c.cash)}, ${n} ${n === 1 ? 'job' : 'jobs'} done${f.slot.owned.length ? `, ${f.slot.owned.length} ${f.slot.owned.length === 1 ? 'car' : 'cars'}` : ''}` : 'Not started yet')); b.onclick = () => { if (f === save.file) return; save.open(f.id); this.start = undefined; act.file(); this.build(); }; return b;
    })); $('#f-new').disabled = save.files.length >= MOST_FILES; this.sure(false);
  }
  /** Erasing takes a second press. */
  sure(on) { const b = $('#f-erase'); b._sure = on; b.textContent = on ? 'Erase it for good' : 'Erase'; b.classList.toggle('danger', on); }
  fileForm() {
    const form = $('#newfile'), kind = radios('#n-kind', Object.entries(KINDS), () => this.kind, (v) => { this.kind = v; show(); }), show = () => { $('#n-note').textContent = KINDNOTE[this.kind]; $('#n-codebox').hidden = this.kind !== 'multi'; }, close = () => this.files_(); $('#n-cancel').onclick = close;
    $('#f-new').onclick = () => { this.renaming = false; $('#n-kind').hidden = $('#n-note').hidden = false; $('#n-name').value = ''; $('#n-code').value = ''; form.querySelector('.main').textContent = 'Create'; kind(); show(); form.hidden = false; $('#files').hidden = $('#fileacts').hidden = true; $('#n-name').focus(); };
    $('#f-rename').onclick = () => { this.renaming = true; $('#n-kind').hidden = $('#n-note').hidden = $('#n-codebox').hidden = true; $('#n-name').value = this.save.file.name; form.querySelector('.main').textContent = 'Rename'; form.hidden = false; $('#files').hidden = $('#fileacts').hidden = true; $('#n-name').select(); };
    $('#f-erase').onclick = () => { if (!$('#f-erase')._sure) return this.sure(true); this.save.remove(this.save.data.file); if (!this.save.files.length) this.save.mode = 'campaign'; this.start = undefined; this.act.file(); this.build(); }; $('#f-erase').onblur = () => this.sure(false);
    form.onsubmit = (e) => { e.preventDefault(); const name = $('#n-name').value; if (this.renaming) { this.save.rename(this.save.data.file, name); return close(); } let code = ''; if (this.kind === 'multi') { const typed = $('#n-code').value.trim(); code = typed ? readCode(typed) : newCode(); if (!code) return this.act.say('That code does not look right. It has 6 letters and numbers'); } this.save.add({ name, kind: this.kind, code, look: { ...this.save.slot.look } }); this.start = undefined; this.act.file(); this.build(); };
  }
  /** The online backup: its code, its state, and what can be done about it. */
  online() {
    const C = this.act.cloud, newer = C.state === 'newer'; $('#o-text').textContent = C.key ? C.text || 'Saving online' : C.text || 'Keep your progress online and carry on from any browser. You get a code; anybody who has it can load your save.'; $('#o-code').hidden = !C.key; $('#o-code b').textContent = C.key ? showKey(C.key) : ''; $('#o-on').hidden = !!C.key; $('#o-off').hidden = !C.key || newer; $('#o-load').hidden = $('#o-keep').hidden = !newer; $('#o-form').hidden = !!C.key;
  }
  onlineForm() {
    const C = this.act.cloud, say = (t) => this.act.say(t), load = async (key) => { if (!key) return say('That code does not look right. It has 24 letters and numbers'); let got; try { got = await C.pull(key); } catch (e) { return say(e.message); } if (!got) return say('There is no save with that code'); try { this.start = undefined; this.save.import(got.data, () => this.act.loaded()); C.took(got); say('Online save loaded'); } catch (x) { console.warn('online save', x); say('That save could not be started, so your own was kept'); } this.start = undefined; this.build(); };
    $('#o-on').onclick = async () => { if (await C.on()) say('Your progress is saved online. Write the code down'); else say(C.text); }; $('#o-off').onclick = () => { C.off(); say('Your progress stays in this browser now'); }; $('#o-copy').onclick = async () => { try { await navigator.clipboard.writeText(showKey(C.key)); say('Code copied'); } catch { prompt('Copy this code', showKey(C.key)); } }; $('#o-load').onclick = () => load(C.key); $('#o-keep').onclick = () => C.push(true); $('#o-form').onsubmit = (e) => { e.preventDefault(); load(readKey($('#o-key').value)); }; this.online();
  }
  sync() { this.syncs.forEach((f) => f()); }
  label(t) { $('#go').textContent = t; }
  files() {
    $('#export').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([this.save.export()], { type: 'application/json' })); a.href = u; a.download = 'northshore-drive-save.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }; $('#import').onclick = () => $('#importfile').click();
    const ask = $('#replace'), done = () => { ask.hidden = true; $('#import').focus(); }; $('#replace-no').onclick = done;
    $('#importfile').onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = ''; ask.hidden = true; if (!f) return; let text, d; try { if (f.size > 1e6) throw new Error('That file is too large to be a save'); text = await f.text(); d = this.save.read(text); } catch (x) { this.act.say(x.message); return; }
      const sum = (q) => { const l = [...Object.values(q.slots), ...q.files.map((f) => f.slot)], n = l.reduce((a, s) => a + s.owned.length, 0), m = l.reduce((a, s) => a + s.driven + s.walked, 0) / 1609.3; return `${n} kept ${n === 1 ? 'car' : 'cars'} and ${m.toFixed(1)} mi`; };
      $('#replace-text').textContent = `Replace your progress in every mode and save file? You have ${sum(this.save.data)}. The file has ${sum(d)}.`; ask.hidden = false; $('#replace-no').focus();
      $('#replace-yes').onclick = () => { done(); this.start = undefined; try { this.save.import(text, () => this.act.loaded()); this.act.say('Save loaded'); } catch (x) { console.warn('import', x); this.act.say('That save could not be started, so your own was kept'); } this.start = undefined; this.build(); };
    };
  }
}
