// Usage: node tests/shoot.mjs <outdir> <name> ['js to run in page with g = game handle'] [ms]
import { chromium } from 'playwright-core';
const [out, name, js = '', ms = '4000'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 810 } }); const errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 700)); }); p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 700)));
await p.goto(process.env.URL || 'http://localhost:5199/'); const t0 = Date.now();
await p.waitForFunction(() => window.__game?.state() === 'menu', null, { timeout: 30000 }).catch(() => errs.push('never reached menu')); const boot = Date.now() - t0;
let r = null; if (js) r = await p.evaluate(`(async()=>{const g=window.__game,wait=(m)=>new Promise(r=>setTimeout(r,m));${js}})()`).catch((e) => String(e)); await p.waitForTimeout(+ms);
await p.screenshot({ path: `${out}/${name}.png` });
const info = await p.evaluate(() => ({ fps: Math.round(__game.fps()), tris: __game.renderer.info.render.triangles, calls: __game.renderer.info.render.calls, tiles: __game.world.tiles.size, pending: __game.world.pending })).catch(() => null);
console.log(name, 'boot', boot, 'ms', JSON.stringify(info), r === null ? '' : JSON.stringify(r)); for (const e of [...new Set(errs)].slice(0, 6)) console.log('  !', e); await b.close();
