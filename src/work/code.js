/** Fixing software: read what the program should do, find the line that is wrong, then choose what it should say. */
import { Station, clamp } from './station.js';
export const BUGS = [
  ['Add up every price in the cart', ['let total = 0', 'for (const item of cart) {', '  total = item.price', '}', 'show(total)'], 2, ['total += item.price', 'total = total', 'item.price = total']],
  ['Children under 12 ride free', ['function fare(age) {', '  if (age > 12) {', '    return 0', '  }', '  return 3', '}'], 1, ['if (age < 12) {', 'if (age === 0) {', 'if (age !== 12) {']],
  ['Print the numbers 1 to 10', ['let n = 1', 'while (n < 10) {', '  print(n)', '  n = n + 1', '}'], 1, ['while (n <= 10) {', 'while (n > 10) {', 'while (n < 9) {']],
  ['Lock the account after 5 wrong tries', ['if (password !== saved) {', '  tries = tries + 1', '  if (tries === 0) {', '    lock(account)', '  }', '}'], 2, ['if (tries >= 5) {', 'if (tries < 5) {', 'if (saved >= 5) {']],
  ['Show the last message in the list', ['const list = load()', 'const n = list.length', 'const last = list[n]', 'show(last)'], 2, ['const last = list[n - 1]', 'const last = list[0]', 'const last = n']],
  ['Give the average of the scores', ['let sum = 0', 'for (const s of scores) {', '  sum += s', '}', 'return sum'], 4, ['return sum / scores.length', 'return sum * scores.length', 'return scores.length']],
  ['Only signed-in people may edit', ['function edit(user, page) {', '  if (user.signedIn) {', "    return 'Please sign in'", '  }', '  open(page)', '}'], 1, ['if (!user.signedIn) {', 'if (page.signedIn) {', 'if (user) {']],
  ['Turn miles into kilometres', ['function km(miles) {', '  const rate = 1.609', '  return miles / rate', '}'], 2, ['return miles * rate', 'return rate - miles', 'return miles + rate']],
  ['Find the cheapest flight', ['let best = flights[0]', 'for (const f of flights) {', '  if (f.price > best.price) {', '    best = f', '  }', '}'], 2, ['if (f.price < best.price) {', 'if (f === best) {', 'if (best.price < 0) {']],
  ['Save the file, then say it is done', ['async function save(file) {', '  store.write(file)', "  say('Saved')", '}'], 1, ['await store.write(file)', 'store.read(file)', 'store.write()']],
];
export class Code extends Station {
  constructor(cfg, o) { super({ n: 4, limit: 160, ...cfg }, o); this.list = this.mix(BUGS).slice(0, this.goal); this.i = -1; this.view = { eye: [-0.15, 0.92, 1.75], at: [-0.15, 0.42, -0.3], half: 1.35 }; this.next(); }
  next() { this.i++; this.wait = 0; this.miss = 0; this.found = false; this.c = this.list[this.i]; if (this.c) { this.fixes = this.mix(this.c[3]); this.beep('bell'); } }
  step(dt) { if (this.wait > 0 && (this.wait -= dt) <= 0) this.next(); }
  act(id, phase) {
    if (phase !== 'down' || !this.c || this.wait > 0) return; const l = /^line(\d)$/.exec(id), f = /^fix(\d)$/.exec(id); if (l && !this.found) { if (+l[1] === this.c[2]) { this.found = true; this.beep('scan'); this.say('That is the line. What should it say?'); } else this.wrong('That line is fine'); }
    else if (f && this.found) { if (this.fixes[+f[1]] === this.c[3][0]) { this.fixed = true; this.mark(clamp(1 - this.miss * 0.35), this.miss ? 'All tests pass, at last' : 'All tests pass'); this.wait = 1.6; } else this.wrong('The tests still fail'); }
  }
  wrong(t) { this.beep('bad'); if (++this.miss > 3) { this.mark(0, 'Someone else took the ticket'); this.wait = 1.6; } else this.say(t, 0.1); }
  things() { const l = [{ id: 'screen', kind: 'monitor', x: 0, y: 0, z: -0.36 }]; if (this.c) this.c[1].forEach((t, i) => { const mine = this.found && i === this.c[2], ok = mine && this.wait > 0 && this.miss <= 3; l.push({ id: `line${i}`, kind: 'codeline', x: 0, y: 0.74 - i * 0.088, z: -0.325, text: ok ? t.match(/^ */)[0] + this.c[3][0] : t, n: i + 1, state: ok ? 'ok' : mine ? 'bad' : '', use: !this.found && !this.wait }); }); return l; }
  panel() { return this.found && !this.wait && this.c ? { title: 'What should it say?', code: true, buttons: this.fixes.map((t, i) => ({ id: `fix${i}`, text: t })) } : null; }
  tickets() { return this.c ? [{ id: `b${this.i}`, title: `Bug ${this.i + 1} of ${this.goal}`, mood: null, lines: [{ text: this.c[0], done: false }, { text: 'Find the wrong line', done: this.found }] }] : []; }
  hint() { return this.found ? 'Choose the right code' : 'Read the ticket, then click the line that breaks it'; }
}
