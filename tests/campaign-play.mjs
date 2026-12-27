// Plays the start of Campaign Mode with real keys and clicks: node tests/campaign-play.mjs [url] [folder for pictures, or -] [start or life, to run half of it]
import { chromium } from 'playwright-core';
import { hands } from './hands.mjs';
const [url = 'http://localhost:5173/', dir, part] = process.argv.slice(2), shots = dir === '-' ? '' : dir, errs = [];
let bad = 0;
const ok = (v, t) => { console.log(v ? '  ok  ' : '  FAIL', t); if (!v) bad++; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 500))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 500)));
const boot = async () => { await p.goto(url); await p.waitForFunction(() => window.__game?.state() === 'menu', null, { timeout: 60000 }); };
const pic = async (n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.png` }); }, wait = (n) => p.waitForTimeout(n), get = (f, a) => p.evaluate(f, a), text = (q) => p.textContent(q), key = (k) => p.keyboard.press(k);
const goTo = (id) => get((k) => { const g = window.__game, c = g.career, q = k === 'drop' ? c.c.run.stops[c.c.run.done] : c.places.find((x) => x.id === k); g.placeWalker(q.x, q.z); }, id);
const cash = () => get(() => window.__game.save.slot.career.cash);
await boot(); await p.click('#mode button:nth-child(3)'); await wait(400);
if (part !== 'life') {
await pic('01-menu'); ok(await p.isHidden('#toaddress'), 'no address jumps offered'); await p.click('#go'); await wait(2500);
const s0 = await get(() => { const g = window.__game, W = g.player.walker; return { mode: g.save.mode, foot: g.player.walking, x: Math.round(W.x), z: Math.round(W.z), cash: g.save.slot.career.cash, own: g.save.slot.owned.length }; });
ok(s0.mode === 'campaign' && s0.foot && s0.cash === 0 && s0.own === 0 && Math.hypot(s0.x + 12, s0.z + 45) < 60, `starts on foot at the college with nothing ${JSON.stringify(s0)}`);
ok(await p.isVisible('#career') && /first job/.test(await text('#c-goal')), `goal on screen: ${await text('#c-goal')}`); await pic('02-start');
await key('KeyJ'); await wait(300); ok(await p.isVisible('#jobs'), 'J opens the job board'); await pic('03-board'); await key('KeyJ'); await wait(200); await key('KeyN'); await wait(200); ok(await p.isHidden('#goto'), 'N cannot skip the walk');

await goTo('coffee'); await wait(1800); ok(/Barista/.test(await text('#prompt em')), `prompt: ${await text('#prompt em')}`); await pic('04-shop');
await key('KeyE'); await wait(900); ok(await p.isVisible('#work'), 'a shift begins'); const aim = await hands(p, { mid: () => pic('05-shift') }); ok(aim.share > 0.95, `${Math.round(aim.share * 100)}% of clicks land on what they are meant for`); await wait(500); const c1 = await cash(); ok(c1 > 40 && c1 < 120, `paid ${c1}`); await pic('06-paid');
await goTo('bags'); await wait(1500); await key('KeyE'); await wait(1200); const run = await get(() => window.__game.save.slot.career.run); ok(!!run, `bag for ${run?.stops[0].name}, $${run?.pay}`); ok(await get(() => !!window.__game.game.route), 'the way is shown'); await pic('07-bag');
if (run) { await goTo('drop'); await wait(700); await key('KeyE'); await wait(500); ok((await cash()) > c1, `delivered, ${await cash()}`); }

await get(() => { window.__game.save.slot.career.cash = 760; }); await goTo('lot'); await wait(1500); await key('KeyE'); await wait(900); ok(await p.isVisible('#garage'), 'the lot opens the garage screen'); await pic('08-lot');
await p.click('#takecar'); await wait(400); ok((await cash()) === 60 && (await get(() => window.__game.save.slot.owned.join())) === 'versa12', 'bought the first car'); await pic('09-bought');
await p.click('#takecar'); await wait(1500); ok(await get(() => window.__game.player.driving), 'and drives off in it'); await pic('10-drive');
await key('KeyF'); await wait(1400); ok(await get(() => window.__game.player.walking), 'gets out'); await goTo('subs'); await wait(1200); await key('KeyE'); await wait(1000); const car = await get(() => window.__game.save.slot.career.run); ok(!!car, `car delivery to ${car?.stops[0].name}`);

await get(() => window.__game.setState('menu')); await boot(); ok((await get(() => window.__game.save.mode)) === 'campaign' && (await cash()) === 60, 'a reload keeps the campaign');
await p.click('#go'); await wait(1500); ok(await get(() => !!window.__game.save.slot.career.run && !!window.__game.game.route), 'and the delivery'); if (car) { await goTo('drop'); await wait(800); await key('KeyE'); await wait(400); ok((await cash()) > 60, `paid ${await cash()}`); }
await get(() => { window.__game.save.slot.career.cash = 950; }); await goTo('home'); await wait(1500); await key('KeyE'); await wait(400); ok((await get(() => window.__game.save.slot.career.home)) === 'edition', 'rented the apartment'); await wait(400); ok(/better job/.test(await text('#c-goal')), `goal: ${await text('#c-goal')}`); await pic('11-home');

}
if (part !== 'start') {
if (part) { await get(() => { const s = window.__game.save.slot; Object.assign(s.career, { cash: 50, home: 'edition', rentDay: 7, jobs: { coffee: 1, bags: 1, subs: 1 } }); s.owned.push('versa12'); }); await p.click('#go'); await wait(1500); }
// the clock, food, a shower and a bed
const life = () => get(() => ({ ...window.__game.save.slot.life })), set = (o) => get((q) => { Object.assign(window.__game.save.slot.life, q); }, o), eatAt = (name, drive) => get(([n, d]) => { const g = window.__game, q = g.career.eats.find((x) => x.name === n); if (d) g.placeOnRoad(q.x, q.z, 7); else g.placeWalker(q.x, q.z); }, [name, drive]);
ok(/\d+:\d\d [AP]M, \w+, \w+ \d+/.test(await text('#c-time')), `clock: ${await text('#c-time')}`); const m0 = (await life()).minute; await wait(2000); const m1 = (await life()).minute - m0; ok(m1 > 2.5 && m1 < 6, `${m1.toFixed(1)} minutes went by in two seconds`);
await get(() => { const g = window.__game; g.S.snow = 'snow'; g.save.slot.life.minute = 17 * 60; }); await wait(5000); const see = await get(() => window.__game.scene.fog.far); ok(see > 900, `can see ${Math.round(see)} m while it snows at sunset`); await pic('12-sunset'); await get(() => { window.__game.S.snow = 'auto'; });
await set({ food: 20, minute: 12 * 60 + 24 * 60 }); await eatAt('Burgermaster'); await wait(3500); const door = await get(() => { const g = window.__game, q = g.career.near.find((x) => x.name === 'Burgermaster'); if (q) g.player.walk(q.x, q.z, 0); return q && [q.x, q.z]; }); await wait(900); ok(!!door && /Order food/.test(await text('#prompt em')), `prompt: ${await text('#prompt em')}, ${await text('#prompt i')}`); ok(/Hungry/.test(await text('#c-needs')), 'the screen says hungry'); await pic('13-restaurant');
await key('KeyE'); await wait(300); ok(await p.isVisible('#order') && /Cheeseburger/.test(await text('#order-list')), 'E opens the menu'); await key('Digit1'); await p.click('#order-list button:nth-child(4)'); await wait(100); await pic('14-order'); const c5 = await cash(); await key('KeyE'); await wait(1200); const fed = await life(); ok(await p.isHidden('#order') && fed.food > 75 && (await cash()) === c5, `ate for free, food ${fed.food.toFixed(0)}`); await pic('15-ate');
await key('KeyE'); await wait(300); await key('Escape'); await wait(200); ok(await p.isHidden('#order') && (await life()).food < fed.food + 1, 'leaving orders nothing');
await key('KeyE'); await wait(300); ok(/Work here: Burger cook/.test(await text('#order-work')), `at the counter: ${await text('#order-work')}`); await p.click('#order-work'); await wait(500); ok(await p.isVisible('#work') && /Burgermaster/.test(await text('#w-title')), 'and work starts there'); await key('KeyF'); await wait(200);
const shop = await get(() => { const g = window.__game, q = g.career.works.find((x) => /Les Schwab/.test(x.name)); g.placeWalker(q.x, q.z); return q.name; }); await wait(3500); await get((n) => { const g = window.__game, q = g.career.near.find((x) => x.name === n); if (q) g.player.walk(q.x, q.z, 0); }, shop); await wait(900); ok(/Tire fitter/.test(await text('#prompt em')), `${shop}: ${await text('#prompt em')}, ${await text('#prompt i')}`); await pic('21-shop'); await eatAt('Burgermaster'); await wait(2500); await get(() => { const g = window.__game, q = g.career.near.find((x) => x.name === 'Burgermaster'); g.player.walk(q.x, q.z, 0); }); await wait(600);
await get(() => window.__game.setCar('versa12')); await get(() => { const g = window.__game, q = g.career.eats.find((x) => x.name === 'Burgermaster'), v = g.fleet.list.find((c) => c.keepsake); v.sim.place(q.x + 5, q.z + 5, 0); g.player.sit(v); }); await wait(1500); ok(/drive-through/.test(await text('#prompt em')), `in the car: ${await text('#prompt em')}`); await key('KeyE'); await wait(300); ok(await p.isVisible('#order'), 'and orders from the seat'); await pic('16-drive-through'); await key('Escape');
await set({ clean: 10 }); await goTo('showers'); await wait(1500); await key('KeyE'); await wait(1300); ok((await life()).clean > 98, 'a shower at the ARC'); await set({ energy: 12, minute: 22 * 60 + 24 * 60 }); await goTo('couch'); await wait(1200); await pic('17-night'); ok(await get(() => window.__game.U.uNight.value > 0.9), 'dark at ten in the evening'); await key('KeyE'); await wait(1400); const up = await life(); ok(up.energy >= 74 && Math.abs((up.minute % 1440) - 420) < 8, `slept until ${await text('#c-time')}`); await pic('18-morning'); ok(await get(() => window.__game.U.uNight.value < 0.6), 'light again');
await set({ food: 0.01 }); await wait(1500); const ill = await life(); ok(ill.food > 55 && (await get(() => { const g = window.__game, W = g.player.walker, q = g.career.clinic; return Math.hypot(W.x - q.x, W.z - q.z) < 12; })), 'with no food at all, wakes up in the clinic'); await pic('19-clinic'); await key('KeyJ'); await wait(300); await pic('20-board'); await p.click('#jobs-tabs [data-tab=places]'); await wait(150); await pic('22-places'); await key('KeyJ'); await wait(200);
ok(/Burger|Sandwich|Pizza|Chinese|Coffee|Grill|Teriyaki|Tacos|Thai|Japanese|Vietnamese|Chicken|sweet|Italian|Indian|Korean|tea|Seafood|Mediter|Breakfast/.test(await get(() => { const g = window.__game; g.career.tab = 'places'; g.setState('jobs'); const t = document.querySelector('#jobs-list').textContent; g.setState('play'); return t; })), 'the board always knows somewhere to eat');
}
if (part !== 'life') { await key('KeyP'); await wait(130); ok(await get(() => window.__game.punch.t < 0.6), 'P throws a punch'); await pic('12-punch'); }

await get(() => window.__game.setState('menu')); await p.click('#mode button:nth-child(1)'); await wait(400); await p.click('#go'); await wait(1500); ok(await p.isHidden('#career'), 'Freeplay shows no campaign'); ok(await get(() => window.__game.save.slot.career === undefined && window.__game.save.data.slots.campaign.career.home === 'edition'), 'and has its own save');
for (const e of [...new Set(errs)].slice(0, 6)) console.log('  !', e);
ok(!errs.length, 'no errors on the page'); await b.close(); process.exit(bad ? 1 : 0);
