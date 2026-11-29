// Robbery 3/3: kuyumcu (smash by interact + by a gunshot, grab, owner, alarm) → escape → jewels in the stash → fence
// (picker, touch) → cash; C4 purchase; armoured cash truck (damage → doors open → bags → escape → money); death drop.
//   node tools/harness.mjs tests/harness/robbery_jewel.js --seconds 500 --mobile --quality potato
import { bootRobbery } from './robbery_common.js';

const { game, run, shot, R, check, tap, tapEl, aimAt, enterVenue, leaveRoom, local, cam, escape, perf, it, pl, THREE } = await bootRobbery();
const rb = game.robbery, w = game.wanted;
game.flow.newGame && (await Promise.race([game.flow.newGame(), new Promise((r) => setTimeout(r, 4000))]));
game.flow.finish && game.flow.finish();
await run(1);
if (game.missions.active) game.missions.abort();
pl.inventory.give('pistol', 200); pl.inventory.select('pistol');
pl.character.invulnerable = true;
await __touch([{ id: 1, x: 600, y: 200 }], 'start'); await run(0.1); await __touch([{ id: 1, x: 600, y: 200 }], 'end'); await run(0.2);

// ------------------------------------------------------------------ jeweller
check('kuyumcu inside', await enterVenue(rb.venue('kuyumcu_carsi')));
cam([0, 2.8, -4.6], [0, 0.9, 1.5], 70); await run(0.4); await shot('jewel_inside'); game.cameraRig.endCinematic(0);
await perf('jeweller');
R.n.jewelChars = game.characters.list.filter((c) => c.position.y > 300).length;
const cases = rb.room.cases;
// 1) interact → elbow the glass
const c0 = cases[0];
local(c0.x + 0.9, c0.z, -Math.PI / 2); await run(0.4);
await tap('interact'); await run(0.8);
check('case smashed by interact', c0.broken, { broken: c0.broken });
check('alarm (loud) + robbery', rb.room.started && rb.room.alarmOn);
await run(0.6);
check('jewels grabbed next to the case', c0.taken && rb.bag.jewels >= 1, rb.bag);
await shot('jewel_smash_grab');
// 2) shoot a case on the centre island
const c1 = cases[6];
local(c1.x, c1.z - 3.2, 0); await run(0.3);
await tap('aim');
const tgt = { position: new THREE.Vector3(it().anchor.x + c1.x, it().anchor.y - 0.15, it().anchor.z + c1.z) };
await aimAt(tgt);
await tap('fire', 0.08); await run(0.3);
check('case smashed by a gunshot', c1.broken, { broken: c1.broken });
await tap('aim');
local(c1.x, c1.z - 0.9, 0); await run(1.0);
check('second case grabbed', c1.taken, rb.bag);
await shot('jewel_shot_case');
R.n.jewels = rb.bag.jewels; R.n.jewelValue = rb.bag.jewelValue;
const ow = rb.room.owner;
R.n.ownerArmed = ow && ow.armed;
await leaveRoom();
check('kuyumcu: wanted 2+', w.level >= 2, w.level);
await escape();
check('jewels in the stash', rb.store.jewels.count === R.n.jewels && rb.bag.jewels === 0, rb.store.jewels);

// ------------------------------------------------------------------ fence
await run(1);
pl.addMoney(3000);
const m0 = pl.money;
check('tefeci inside', await enterVenue(rb.venue('tefeci_hasanpasa')));
local(0, 0.6, 0); await run(0.4);
await tap('interact'); await run(0.4);
let pick = document.querySelector('#hud-layer .ev-pick');
check('fence picker open', !!pick && getComputedStyle(pick).display !== 'none');
await shot('fence_picker');
const price = rb.fencePrice();
const pay = Math.round(rb.store.jewels.value * price / 10) * 10;
const items = pick ? [...pick.querySelectorAll('[data-id], button, li, .ev-pi')] : [];
const sellEl = items.find((e) => /Mücevherleri sat/.test(e.textContent));
await tapEl(sellEl); await run(0.6);
check('jewels sold for cash', pl.money === m0 + pay && rb.store.jewels.count === 0, { money: pl.money, want: m0 + pay, price });
R.n.fencePay = pay; R.n.fenceRate = Math.round(price * 100) / 100;
// buy C4
await tap('interact'); await run(0.4);
pick = document.querySelector('#hud-layer .ev-pick');
const c4El = [...pick.querySelectorAll('[data-id], button, li, .ev-pi')].find((e) => /C4/.test(e.textContent));
await tapEl(c4El); await run(0.6);
check('C4 bought', rb.store.c4 === 1, rb.store.c4);
await leaveRoom();

// ------------------------------------------------------------------ armoured truck
const m1 = pl.money;
pl.teleport(320, 0, -150, 0); await run(1);
check('truck spawned', rb.truck.spawn() && rb.truck.vehicle, rb.truck.state);
const tv = rb.truck.vehicle;
await run(2);
pl.teleport(tv.position.x + 8, 0, tv.position.z + 8, 0); await run(0.5);
cam && game.cameraRig.cinematic({ position: [tv.position.x + 9, 4, tv.position.z + 9], lookAt: [tv.position.x, 1.2, tv.position.z], fov: 55, blend: 0 });
await run(0.3); await shot('truck_road'); game.cameraRig.endCinematic(0);
for (let i = 0; i < 12 && rb.truck.state !== 'open'; i++) { tv.takeDamage(120, { source: pl.character, type: 'bullet', weapon: 'pistol' }); await run(0.3); }
check('truck flees when attacked, wanted 2+', w.level >= 2, w.level);
check('rear doors open', rb.truck.state === 'open' && rb.truck.bags.length >= 4, { st: rb.truck.state, bags: rb.truck.bags.length });
await run(1.5);
const bags = rb.truck.bags.slice();
for (const b of bags) { pl.teleport(b.position.x, 0, b.position.z, 0); await run(0.4); }
check('bags collected into the robbery bag', rb.bag.cash > 9000 && pl.money === m1, { cash: rb.bag.cash, money: pl.money });
check('truck: 3 stars', w.level >= 3, w.level);
R.n.truckCash = rb.bag.cash;
await shot('truck_loot');
await escape();
check('truck: banked', pl.money === m1 + R.n.truckCash, { money: pl.money });

// ------------------------------------------------------------------ death drop
pl.character.invulnerable = false;
rb.bag.cash = 10000; rb.bag.hot = true;
const drops0 = game.pickups.count('robbery-drop');
pl.kill({ type: 'fall' }); await run(1);
check('wasted: 40 % dropped as money pickups', game.pickups.count('robbery-drop') > drops0 && rb.bag.cash === 0, { drops: game.pickups.count('robbery-drop') });
await run(6);
check('no errors', game.errors.length === 0, game.errors.slice(0, 3).map((e) => String(e.error && e.error.stack || e.message || e)));
window.__harnessResult = { fails: R.fails, n: R.n, stats: rb.store.stats };
window.__harnessDone = true;
