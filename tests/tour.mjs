// Screenshots of roadside furniture at real places: URL=http://localhost:5202/ node tests/tour.mjs <outdir> [name filter] [quality]
// Each stop names an object type and a spot; the car is parked in the lane that object faces, or straight in front of it with a `!`.
import { chromium } from 'playwright-core';
const [out, only = '', quality = 'high'] = process.argv.slice(2);
const TOUR = [
  ['bothell-way-main', 'poles', [-1213, 17], 0, 30], ['bothell-way-main-south', 'poles!', [-1200, 55], 0, 40], ['main-bothell-way-chase', 'poles', [-1213, 34], 1, 30, 0], ['campus-way-110th', 'poles', [-129, -185], 0, 24], ['campus-way-180th', 'stops', [90, 247], 0, 16],
  ['residential-stop', 'stops', [-2191, 870], 0, 13], ['all-way', 'stops', [-744, -21], 0, 14], ['school-zone', 'signs:14', [-2200, 34], 0, 16], ['school-crossing', 'signs:13', [-2200, 34], 0, 16], ['ramp-do-not-enter', 'signs:5!', [411, 1897], 0, 14], ['ramp-wrong-way', 'signs:6!', [411, 1897], 0, 14],
  ['freeway-merge', 'signs:7', [350, 1270], 0, 26], ['curve', 'signs:10', [0, 0], 0, 16], ['ped-crossing', 'signs:12', [-1200, 100], 0, 16], ['yield', 'yields', [43, -745], 0, 14], ['one-way', 'signs:3!', [-1200, 0], 0, 14], ['signal-ahead', 'signs:8', [-1200, 0], 0, 18], ['stop-ahead', 'signs:9', [0, 0], 0, 16], ['no-left', 'signs:17', [-1200, 0], 0, 12], ['speed-limit', 'signs:2', [-1200, 0], 0, 14], ['hump', 'signs:16', [0, 0], 0, 14], ['night-signal', 'poles', [-129, -185], 0, 30, 1, 'night'], ['night-stop', 'stops', [-450, 256], 0, 14, 1, 'night'], ['name-blade', 'blades', [-600, 500], 0, 12],
];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1440, height: 810 } }), errs = new Set();
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errs.add(m.text().slice(0, 900))); p.on('pageerror', (e) => errs.add(String(e.stack).slice(0, 900)));
await p.goto(process.env.URL || 'http://localhost:5199/'); await p.waitForFunction(() => window.__game?.state() === 'menu', null, { timeout: 40000 }); await p.evaluate((q) => { const g = __game; g.S.quality = q; g.S.auto = g.S.labels = false; g.applyQuality(); g.setState('drive'); }, quality);
for (const [name, what, spot, nth, back, cam = 1, time = 'day'] of TOUR) {
  if (!new RegExp(only).test(name)) continue;
  const at = await p.evaluate(({ what, spot, nth, back, cam, time }) => {
    const g = __game, [list, type] = what.replace('!', '').split(':'), o = g.w[list].filter((s) => type === undefined || s[3] === +type).sort((a, b) => Math.hypot(a[0] / 10 - spot[0], a[1] / 10 - spot[1]) - Math.hypot(b[0] / 10 - spot[0], b[1] / 10 - spot[1]))[nth]; g.S.time = time; g.applyTime(); g.setCam(cam);
    const free = what.endsWith('!'), h = o[2] / 100, x = o[0] / 10 - Math.sin(h) * back, z = o[1] / 10 - Math.cos(h) * back, n = free ? null : g.roads.nearest(x, z, 7, 1); let hh = h, px = x, pz = z; if (n) { hh = Math.cos(n.h - h) < 0 ? n.h + Math.PI : n.h; const e = g.w.edges[n.e], off = e[5] ? 0 : Math.min(e[6] / 20, 2.4); px = n.x - Math.cos(hh) * off; pz = n.z + Math.sin(hh) * off; } g.sim.place(px, pz, hh, n && g.w.edges[n.e][10] ? 200 : undefined); return [px, pz, hh].map((v) => +v.toFixed(1));
  }, { what, spot, nth, back, cam, time });
  await p.waitForTimeout(600); await p.waitForFunction(() => __game.world.settled(__game.sim.x, __game.sim.z) && !__game.world.pending, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${name}.png` });
  console.log(name, at.join(','), JSON.stringify(await p.evaluate(() => ({ ms: +(1000 / __game.fps()).toFixed(1), calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles }))));
}
for (const e of errs) console.log('  !', e); await b.close();
