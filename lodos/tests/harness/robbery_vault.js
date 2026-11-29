// Robbery 2/3: vault jobs — escort the manager (Kadıköy), thermal drill (Beşiktaş), C4 from the action plate (Levent);
// cash pallets, heavy bag → slower sprint, 4–5 stars + swat on leaving, escape → money. Touch controls throughout.
//   node tools/harness.mjs tests/harness/robbery_vault.js --seconds 600 --mobile --quality potato
import { bootRobbery } from './robbery_common.js';

const { game, run, shot, R, check, tap, tapEl, aimAt, enterVenue, leaveRoom, local, cam, escape, perf, it, pl } = await bootRobbery();
const rb = game.robbery, w = game.wanted;
game.flow.newGame && (await Promise.race([game.flow.newGame(), new Promise((r) => setTimeout(r, 4000))]));
game.flow.finish && game.flow.finish();
await run(1);
if (game.missions.active) game.missions.abort();
pl.inventory.give('pistol', 200); pl.inventory.select('pistol');
pl.heal(1000); pl.addArmor && pl.addArmor(100);
await __touch([{ id: 1, x: 600, y: 200 }], 'start'); await run(0.1); await __touch([{ id: 1, x: 600, y: 200 }], 'end'); await run(0.2);
const godmode = () => { pl.heal(1000); };
pl.character.invulnerable = true;            // the guard / swat shoot back; this test is about the vault flow

async function grabStacks(n) {
  const v = rb.room.rob.vault;
  let got = 0;
  for (let i = 0; i < v.stacks.length && got < n; i++) {
    const s = v.stacks[i];
    local(s.x + (s.x < 0 ? 1.3 : -1.3), s.z, s.x < 0 ? -Math.PI / 2 : Math.PI / 2); await run(0.3);
    await tap('interact');
    await run(1.4); godmode();
    if (!rb.room.vault.stackLeft[i]) got++;
  }
  return got;
}

// ------------------------------------------------------------------ 1. manager escort (Kadıköy)
const m0 = pl.money;
check('kadıköy inside', await enterVenue(rb.venue('bank_kadikoy')));
const man = rb.room.manager;
check('manager present', !!man && man.ch.alive);
local(5.5, 1.6, 0); await run(0.4);                     // behind the counter, at the office glass
await tap('aim');
await aimAt(man.ch); await run(0.4);
await shot('vault_manager_aim');
await run(2.6);
check('manager gives in', man.state === 'escort' || man.state === 'code', man.state);
await tap('aim');
local(3.2, 3.2, 0); await run(0.3);
await run(10, () => !rb.room || rb.room.vault.state === 'open'); godmode();
const ml = () => rb.room && man.ch && [Math.round((man.ch.position.x - it().anchor.x) * 10) / 10, Math.round((man.ch.position.z - it().anchor.z) * 10) / 10];
R.n.manager10s = { at: ml(), st: man.state, wp: man.wp };
await shot('vault_manager_keypad');
await run(8, () => rb.room.vault.state === 'open'); godmode();
check('vault opened by the manager', rb.room.vault.state === 'open' && rb.room.vault.how === 'manager', { st: rb.room.vault.state, man: man.state, wp: man.wp });
await run(2.5); godmode();
cam([0, 2.4, 4.6], [0, 1.0, 9.5], 72); await run(0.3); await shot('vault_open_inside'); game.cameraRig.endCinematic(0);
const before = rb.bag.cash;
const got = await grabStacks(3);
check('pallets grabbed', got === 3 && rb.bag.cash > before + 25000, { got, cash: rb.bag.cash });
check('heavy bag slows the sprint', rb.sprintMul < 0.85, rb.sprintMul);
R.n.sprintMul = rb.sprintMul;
await perf('vault');
// deposit box
const bx = rb.room.rob.vault.boxes[1]; local(bx.x, bx.z - 1.0, 0); await run(0.3); await tap('interact'); await run(2.2); godmode();
check('deposit box opened', !rb.room.vault.boxLeft[1]);
await shot('vault_loot_hud');
R.n.vaultCash = rb.bag.cash; R.n.vaultJewels = rb.bag.jewels;
await leaveRoom();
check('vault job: 4+ stars', w.level >= 4, w.level);
await run(3);
check('vault job: swat van', game.police.stats.swatVans >= 1, game.police.stats);
await shot('vault_street');
await escape();
check('vault: banked', pl.money === m0 + R.n.vaultCash, { money: pl.money, want: m0 + R.n.vaultCash });
check('sprint back to normal', rb.sprintMul === 1);

// ------------------------------------------------------------------ 2. thermal drill (Beşiktaş)
await run(1);
check('beşiktaş inside', await enterVenue(rb.venue('bank_besiktas')));
const vd = rb.room.rob.vault;
local(vd.drill.x, vd.drill.z - 0.4, 0); await run(0.4);
await tap('interact');
check('drill set up', rb.room.vault.state === 'drill', rb.room.vault.state);
await shot('drill_start');
let taps = 0;
for (let t = 0; t < 110 && rb.room.vault.state === 'drill'; t++) {
  const v = rb.room.vault;
  if (v.heat < 0.55 && v.stall <= 0) { await tap('interact', 0.05); taps++; } else await run(0.15);
  if (t === 12) await shot('drill_meter');
  godmode();
}
check('drill burned through', rb.room.vault.state === 'open' && rb.room.vault.how === 'drill', { st: rb.room.vault.state, p: rb.room.vault.progress, taps });
R.n.drillTaps = taps;
await run(2); godmode();
await grabStacks(1);
check('drill: loot', rb.bag.cash > 0, rb.bag.cash);
await leaveRoom();
check('drill job: 4+ stars', w.level >= 4, w.level);
await escape();

// ------------------------------------------------------------------ 3. C4 via the action plate (Levent)
rb.store.c4 = 1;
await run(1);
check('levent inside', await enterVenue(rb.venue('bank_levent')));
const vl = rb.room.rob.vault;
local(vl.drill.x, vl.drill.z - 0.4, 0); await run(0.6);
const plate = document.querySelector('#hud-layer .ev-act.on');
check('C4 action plate shown', !!plate && /C4/.test(plate.textContent), plate && plate.textContent);
await shot('c4_plate');
await tapEl(plate);
check('C4 placed', rb.room.vault.state === 'c4' && rb.store.c4 === 0, rb.room.vault.state);
local(vl.drill.x - 4, vl.drill.z - 4, 0);
await run(6, () => rb.room.vault.state === 'open'); godmode();
check('C4 blew the door', rb.room.vault.state === 'open' && rb.room.vault.how === 'c4', rb.room.vault.state);
await run(1); godmode();
cam([1.5, 2.4, 4.0], [0, 1.1, 8], 70); await run(0.3); await shot('c4_door_blown'); game.cameraRig.endCinematic(0);
// alarm runs out → swat comes in
rb.room.alarmT = 0.5; await run(6); godmode();
const swat = rb.room.npcs.filter((n) => n.swat).length;
check('special forces inside after the alarm', rb.room.cordon && swat > 0, { cordon: rb.room.cordon, swat });
await shot('swat_inside');
await leaveRoom();
check('levent: 5 stars (cordon)', w.level >= 5, w.level);
check('no errors', game.errors.length === 0, game.errors.slice(0, 3).map((e) => String(e.error && e.error.stack || e.message || e)));
window.__harnessResult = { fails: R.fails, n: R.n, stats: rb.store.stats };
window.__harnessDone = true;
