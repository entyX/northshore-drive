// Plays a job on screen with the real mouse.
import { move } from './careful.mjs';
/** Does the job on screen with the real mouse, the way a careful person would. Returns what share of clicks landed on the thing meant. */
export async function hands(p, { mid, secs = 190 } = {}) {
  const get = (f, a) => p.evaluate(f, a), wait = (n) => p.waitForTimeout(n); await p.waitForFunction(() => window.__game.state() === 'work', null, { timeout: 5000 }); await p.evaluate(`window.__move = ${move}`); const missed = []; let tries = 0, n = 0, hit = 0, seen = false; const end = Date.now() + secs * 1000;
  while (Date.now() < end) {
    const q = await get(() => { const g = window.__game, B = g.bench, s = B.s; if (g.state() !== 'work' || !s) return 'over'; const m = window.__move(s, s.constructor.name); if (!m || m[0] === 'up') return m && { m }; const id = m[1], o = B.nodes.get(id); if (!o) { const i = (s.panel()?.buttons || []).findIndex((k) => k.id === id); return i < 0 ? null : { m, key: i + 1 }; } const v = o.o.position.clone(), t = o.t; if (t.kind === 'cable') v.set((t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2 - 0.05, t.a[2] + 0.17); else v.y += o.top * (o.man ? (t.sit ? 0.5 : 0.72) : 0.5); v.project(B.cam); return { m, x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; });
    if (q === 'over') break; if (!q) { await wait(60); continue; } if (q.m[0] === 'up') { await p.mouse.up(); await wait(60); continue; } if (q.key) { await p.keyboard.press(`Digit${q.key}`); await wait(120); continue; }
    await p.mouse.move(q.x, q.y); const hot = await get(() => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(() => d(window.__game.bench.hot))))), on = hot === q.m[1] || hot?.split('-')[0] === q.m[1].split('-')[0]; if (!on && ++tries % 4) { await wait(40); continue; } tries = 0; n++; if (on) hit++; else missed.push(`${q.m[1]} got ${hot}`); await p.mouse.down(); if (q.m[0] === 'rub') { await p.waitForFunction((id) => !window.__game.bench.nodes.has(id), q.m[1], { timeout: 3000 }).catch(() => missed.push(`${q.m[1]} will not come off`)); await p.mouse.up(); } if (q.m[0] === 'click') { await wait(30); await p.mouse.up(); } await wait(90); if (!seen && mid && n > 7) { seen = true; await mid(); }
  }
  return { share: n ? hit / n : 0, n, missed };
}
