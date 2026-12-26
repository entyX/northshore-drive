// Plays the start of Campaign Mode with real keys and clicks: node tests/campaign-play.mjs [url] [folder for pictures]
import { chromium } from 'playwright-core';
const [url = 'http://localhost:5173/', shots] = process.argv.slice(2), errs = [];
let bad = 0;
const ok = (v, t) => { console.log(v ? '  ok  ' : '  FAIL', t); if (!v) bad++; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 500))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 500)));
const boot = async () => { await p.goto(url); await p.waitForFunction(() => window.__game?.state() === 'menu', null, { timeout: 60000 }); };
const pic = async (n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); }, wait = (n) => p.waitForTimeout(n), get = (f, a) => p.evaluate(f, a), text = (q) => p.textContent(q), key = (k) => p.keyboard.press(k);
const goTo = (id) => get((k) => { const g = window.__game, c = g.career, q = k === 'drop' ? c.c.run.stops[c.c.run.done] : c.places.find((x) => x.id === k); g.placeWalker(q.x, q.z); }, id);
const cash = () => get(() => window.__game.save.slot.career.cash);
/** Works the shift on screen by watching the marker, as a player would. */
async function work() {
  await get(() => {
    const c = window.__game.career, send = (k, up) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code: `Key${k}` }));
    const t = setInterval(() => {
      const s = c.shift; if (!s) { clearInterval(t); return; } if (s.pause > 0) return; const [a, z] = s.gap;
      if (s.task.type === 'stop') { if (Math.abs(s.at - (a + z) / 2) < 0.03) send('E'); } else if (s.task.type === 'fill') { if (!s.down) send('E'); else if (s.at > a + 0.03) send('E', true); } else send(s.keys[s.i]);
    }, 30);
  });
  await p.waitForFunction(() => !window.__game.career.shift, null, { timeout: 60000 });
}

await boot(); await p.click('#mode button:nth-child(3)'); await wait(400); await pic('01-menu'); ok(await p.isHidden('#toaddress'), 'no address jumps offered'); await p.click('#go'); await wait(2500);
const s0 = await get(() => { const g = window.__game, W = g.player.walker; return { mode: g.save.mode, foot: g.player.walking, x: Math.round(W.x), z: Math.round(W.z), cash: g.save.slot.career.cash, own: g.save.slot.owned.length }; });
ok(s0.mode === 'campaign' && s0.foot && s0.cash === 0 && s0.own === 0 && Math.hypot(s0.x + 12, s0.z + 45) < 60, `starts on foot at the college with nothing ${JSON.stringify(s0)}`);
ok(await p.isVisible('#career') && /first job/.test(await text('#c-goal')), `goal on screen: ${await text('#c-goal')}`); await pic('02-start');
await key('KeyJ'); await wait(300); ok(await p.isVisible('#jobs'), 'J opens the job board'); await pic('03-board'); await key('KeyJ'); await wait(200); await key('KeyN'); await wait(200); ok(await p.isHidden('#goto'), 'N cannot skip the walk');

await goTo('coffee'); await wait(1800); ok(/Barista/.test(await text('#prompt em')), `prompt: ${await text('#prompt em')}`); await pic('04-shop');
await key('KeyE'); await wait(900); ok(await p.isVisible('#shift'), 'a shift begins'); await pic('05-shift'); await work(); await wait(500); const c1 = await cash(); ok(c1 > 40 && c1 < 120, `paid ${c1}`); await pic('06-paid');
await goTo('bags'); await wait(1500); await key('KeyE'); await wait(1200); const run = await get(() => window.__game.save.slot.career.run); ok(!!run, `bag for ${run?.stops[0].name}, $${run?.pay}`); ok(await get(() => !!window.__game.game.route), 'the way is shown'); await pic('07-bag');
if (run) { await goTo('drop'); await wait(700); await key('KeyE'); await wait(500); ok((await cash()) > c1, `delivered, ${await cash()}`); }

await get(() => { window.__game.save.slot.career.cash = 760; }); await goTo('lot'); await wait(1500); await key('KeyE'); await wait(900); ok(await p.isVisible('#garage'), 'the lot opens the garage screen'); await pic('08-lot');
await p.click('#takecar'); await wait(400); ok((await cash()) === 60 && (await get(() => window.__game.save.slot.owned.join())) === 'versa12', 'bought the first car'); await pic('09-bought');
await p.click('#takecar'); await wait(1500); ok(await get(() => window.__game.player.driving), 'and drives off in it'); await pic('10-drive');
await key('KeyF'); await wait(1400); ok(await get(() => window.__game.player.walking), 'gets out'); await goTo('subs'); await wait(1200); await key('KeyE'); await wait(1000); const car = await get(() => window.__game.save.slot.career.run); ok(!!car, `car delivery to ${car?.stops[0].name}`);

await get(() => window.__game.setState('menu')); await boot(); ok((await get(() => window.__game.save.mode)) === 'campaign' && (await cash()) === 60, 'a reload keeps the campaign');
await p.click('#go'); await wait(1500); ok(await get(() => !!window.__game.save.slot.career.run && !!window.__game.game.route), 'and the delivery'); if (car) { await goTo('drop'); await wait(800); await key('KeyE'); await wait(400); ok((await cash()) > 60, `paid ${await cash()}`); }
await get(() => { window.__game.save.slot.career.cash = 950; }); await goTo('home'); await wait(1500); await key('KeyE'); await wait(400); ok((await get(() => window.__game.save.slot.career.home)) === 'edition', 'rented the apartment'); await wait(400); ok(/better job/.test(await text('#c-goal')), `goal: ${await text('#c-goal')}`); await pic('11-home');
await key('KeyP'); await wait(130); ok(await get(() => window.__game.punch.t < 0.6), 'P throws a punch'); await pic('12-punch');

await get(() => window.__game.setState('menu')); await p.click('#mode button:nth-child(1)'); await wait(400); await p.click('#go'); await wait(1500); ok(await p.isHidden('#career'), 'Freeplay shows no campaign'); ok(await get(() => window.__game.save.slot.career === undefined && window.__game.save.data.slots.campaign.career.home === 'edition'), 'and has its own save');
for (const e of [...new Set(errs)].slice(0, 6)) console.log('  !', e);
ok(!errs.length, 'no errors on the page'); await b.close(); process.exit(bad ? 1 : 0);
