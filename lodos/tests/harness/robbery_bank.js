// Robbery 1/3: shop hold-up (büfe) and bank teller robbery → wanted → escape → money, driven through the touch AIM button.
//   node tools/harness.mjs tests/harness/robbery_bank.js --seconds 400 --mobile --quality potato
import { bootRobbery } from './robbery_common.js';

const { game, run, shot, R, check, tap, aimAt, enterVenue, leaveRoom, local, cam, escape, perf, it, pl } = await bootRobbery();
const rb = game.robbery, w = game.wanted;
game.flow.newGame && (await Promise.race([game.flow.newGame(), new Promise((r) => setTimeout(r, 4000))]));
game.flow.finish && game.flow.finish();
await run(1);
if (game.missions.active) game.missions.abort();
check('sites placed', rb.sites.filter((s) => s.venue).length >= 12, rb.sites.map((s) => [s.id, !!s.venue, s.venue && Math.round(s.venue.x), s.venue && Math.round(s.venue.z)]));
pl.inventory.give('pistol', 120); pl.inventory.select('pistol');
const touchOn = await (async () => { await __touch([{ id: 1, x: 600, y: 200 }], 'start'); await run(0.1); await __touch([{ id: 1, x: 600, y: 200 }], 'end'); await run(0.2); return game.input.scheme === 'touch'; })();
check('touch scheme', touchOn, game.input.scheme);

// ------------------------------------------------------------------ shop hold-up (büfe)
const m0 = pl.money;
const bufe = rb.venue('bufe_uskudar');
check('büfe inside', await enterVenue(bufe), it().kind);
await shot('shop_inside');
await perf('shop');
const cashier = rb.room && rb.room.tellers[0];
check('cashier found', !!cashier);
await tap('aim');                                     // touch AIM toggle: draws the pistol + aims
check('weapon drawn + aiming', pl.weaponDrawn && pl.aiming, { drawn: pl.weaponDrawn, aiming: pl.aiming });
if (cashier) { const err = await aimAt(cashier.ch); R.n.shopAimErr = Math.round(err * 100) / 100; }
await run(1.2);
check('robbery started', rb.room && rb.room.started);
await shot('shop_holdup_meter');
await run(3);
check('cashier emptied the till', rb.bag.cash > 0, rb.bag);
R.n.shopCash = rb.bag.cash;
await tap('aim');                                     // aim off
await leaveRoom();
check('shop: wanted after leaving', w.level >= 1 && rb.bag.hot, { level: w.level, hot: rb.bag.hot });
check('shop: not banked yet', pl.money === m0, { money: pl.money, m0 });
await shot('shop_escape_hud');
await escape();
check('shop: banked after escape', pl.money === m0 + R.n.shopCash && !rb.bag.hot, { money: pl.money, want: m0 + R.n.shopCash });
check('shop: cooldown', rb.store.cool.bufe_uskudar > rb.store.day);

// ------------------------------------------------------------------ bank tellers
await run(2);
const m1 = pl.money;
const bank = rb.venue('bank_uskudar');
check('bank inside', await enterVenue(bank), it().kind);
await run(0.5);
cam([0, 3.2, -10], [0, 1.2, 3], 72); await run(0.4); await shot('bank_lobby'); game.cameraRig.endCinematic(0);
cam([2, 2.6, 3.2], [0, 1.2, 7.5], 70); await run(0.4); await shot('bank_back_vaultdoor'); game.cameraRig.endCinematic(0);
await perf('bank');
R.n.bankChars = game.characters.list.filter((c) => c.position.y > 300).length;
local(-3, -1.6, 0); await run(0.5);
await tap('aim');
check('bank: aiming', pl.aiming);
for (const t of rb.room.tellers) {
  local(t.ch.position.x - it().anchor.x, -1.4, 0); await run(0.3);
  await aimAt(t.ch); await run(0.5);
  if (t === rb.room.tellers[0]) await shot('bank_teller_meter');
  await run(BANK_T());
}
function BANK_T() { return 3.8; }
check('bank: tellers emptied', rb.room.tellers.every((t) => t.done), rb.room.tellers.map((t) => [t.done, Math.round(t.meter * 100)]));
R.n.bankCash = rb.bag.cash;
R.n.alarm = Math.round(rb.room.alarmT);
check('bank: silent alarm running', rb.room.alarmOn && rb.room.alarmT < 75);
check('bank: still no wanted inside', w.level === 0, w.level);
await shot('bank_robbed_hud');
await tap('aim');
await leaveRoom();
check('bank: 3+ stars after leaving', w.level >= 3, w.level);
check('bank: violent', w.violent);
await run(4);
R.n.policeUnits = game.police.units.length;
check('bank: police responded', game.police.units.length > 0 || game.police.stats.spawnedCars > 0, game.police.stats);
await shot('bank_street_police');
check('bank: not banked during pursuit', pl.money === m1);
await escape();
check('bank: banked after escape', pl.money === m1 + R.n.bankCash, { money: pl.money, want: m1 + R.n.bankCash });
check('bank: closed for days', rb.store.cool.bank_uskudar >= rb.store.day + 3);
// cooldown: the door refuses
pl.teleport(bank.x, 0, bank.z, bank.yaw + Math.PI); await run(2);
check('bank: closed door refuses', it().phase === 'street');
check('news headline', /Anadolu Yıldız/.test(rb.headline() || ''), rb.store.news);
check('no errors', game.errors.length === 0, game.errors.slice(0, 3).map((e) => String(e.error || e.message || e)));
window.__harnessResult = { fails: R.fails, n: R.n, stats: rb.store.stats };
window.__harnessDone = true;
