// e2e (built game): regression checks for the QA bug sweep (Nov 2026).
//   node tools/e2e.mjs tests/e2e/qa_regression.js --name qa
// Each check reproduces a bug that was found and fixed; a failure means it came back.
const M = game.missions, F = game.flow, W = game.wanted;
const run = (s) => { for (let i = 0; i < s * 30; i++) game.advance(1 / 30, { render: false }); };
const tick = () => new Promise((r) => setTimeout(r, 0));
const out = {};

async function freeRoam() {
  if (game.mode !== 'play') { const p = F.newGame(); F.finish(); await p; }
  for (let i = 0; i < 40 && !M.active; i++) { run(0.5); await tick(); }
  if (M.active) M.abort();
  run(1);
  if (game.ui.menus.isOpen) game.ui.menus.back();
}
await freeRoam();

// 1. Mission aborted during its intro must not leave a "ghost" script running (police switched off for good)
{
  W.suppressed = false;
  M.start('siradan_bir_gun', { force: true }); run(0.1);
  M.abort();
  for (let i = 0; i < 8; i++) { run(1); await tick(); }
  out.ghostMission = { suppressed: W.suppressed, mode: game.mode };
  assert(W.suppressed === false, 'ghost mission: police stayed suppressed after an early abort');
  W.add(300, 'qa'); run(1);
  assert(W.level > 0, 'ghost mission: no wanted level after a crime');
  W.clear(); run(1);
}

// 2. The car a mission waits for is destroyed → the mission fails instead of soft-locking
{
  let failed = null; const off = game.events.on('mission:failed', (e) => { failed = e.reason; });
  let obj = null; const off2 = game.events.on('mission:objective', (e) => { obj = e && e.text; });
  M.start('siradan_bir_gun', { force: true }); M.debug.autopilot(true, true);
  for (let i = 0; i < 300 && obj !== 'Arabana bin'; i++) { run(0.25); await tick(); }
  M.debug.autopilot(false);
  const car = game.vehicles.list.find((v) => v.plate === '34 YSN 24');
  if (car) car.explode();
  for (let i = 0; i < 10 && !failed; i++) { run(1); await tick(); }
  out.wreckedCar = { reachedObjective: obj, failed };
  assert(!!car, 'wrecked car: mission car not found');
  assert(!!failed, 'wrecked car: mission still waiting for a destroyed car');
  off(); off2();
  for (let i = 0; i < 20 && !game.player.alive; i++) { run(1); await tick(); }
  if (game.ui.menus.isOpen) game.ui.menus.back();
  if (M.active) M.abort();
  run(1);
}

// 3. A save made inside an interior stores the street, not the room 600 m up
{
  const A = game.activities, I = A.interiors, zl = A.zones;
  const zone = zl.find((z) => z && z.kind === 'shop') || zl[0];
  I.enter(zone);
  for (let i = 0; i < 20 && I.phase !== 'inside'; i++) { run(0.25); await tick(); }
  const inY = game.player.position.y;
  F.saveGame();
  const saved = game.save.get('game').player.position;
  out.interiorSave = { phase: I.phase, playerY: +inY.toFixed(1), savedY: saved[1] };
  assert(I.phase === 'inside' && inY > 300, 'interior save: could not get inside a room');
  assert(saved[1] < 300, 'interior save: the save holds the room height');
  F.toMainMenu(); run(1);
  const q = F.continueGame(); F.finish(); await q; run(3);
  out.interiorSave.afterContinue = { y: +game.player.position.y.toFixed(1), alive: game.player.alive };
  assert(game.player.position.y < 300 && game.player.alive, 'interior save: continue dropped the player from the sky');
}

// 4. A room reset (death / mission start) while inside puts the player outside instead of dropping 600 m
{
  const I = game.activities.interiors, zone = game.activities.zones.find((z) => z && z.kind === 'shop');
  I.enter(zone);
  for (let i = 0; i < 20 && I.phase !== 'inside'; i++) { run(0.25); await tick(); }
  I.reset(); run(1);
  out.roomReset = { y: +game.player.position.y.toFixed(1) };
  assert(game.player.position.y < 300, 'room reset: player left 600 m up without a floor');
}

// 5. Pausing during a chapter card hides the card under the pause menu
{
  M.start('siradan_bir_gun', { force: true });
  for (let i = 0; i < 40 && !document.querySelector('.sbs-card'); i++) { run(0.1); await tick(); }
  run(0.5);
  game.events.emit('app:back', {}); run(0.2);
  const card = document.querySelector('.sbs-card');
  out.cardPause = { menu: game.ui.menus.current, cardVisibility: card && card.style.visibility, control: game.player.canControl };
  assert(game.ui.menus.current === 'pause', 'card pause: pause menu did not open');
  assert(!card || card.style.visibility === 'hidden', 'card pause: card still covers the pause menu');
  game.ui.menus.back(); run(0.2);
  assert(!card || card.style.visibility === '', 'card pause: card not shown again after resuming');
  M.abort(); run(1);
}

// 6. A damaged save file no longer switches saving off for the session
{
  const S = game.save.constructor, key = 'lodos.qa.' + Date.now();
  localStorage.setItem(key, '{"broken');
  const s = new S(key);
  s.set('x', 1);
  const ok = JSON.parse(localStorage.getItem(key)).x === 1;
  out.corruptSave = { available: s.available, savedAgain: ok, backup: localStorage.getItem(key + '.bad') !== null };
  assert(ok, 'corrupt save: saving stays disabled after a damaged save');
  localStorage.removeItem(key); localStorage.removeItem(key + '.bad');
}

// 7. Mission money (m.bonus) is taken back when the mission fails / is aborted
{
  const before = game.player.money;
  M.start('siradan_bir_gun', { force: true }); run(1);
  // pay through the running context's API the way a mission script does
  const ctx = M.debug && M.debug.ctx ? M.debug.ctx() : null;
  if (ctx && ctx.bonus) ctx.bonus(500);
  M.abort(); run(1);
  out.bonusRefund = { before, after: game.player.money, tested: !!(ctx && ctx.bonus) };
  if (ctx && ctx.bonus) assert(game.player.money === before, 'bonus: mission money kept after an abort');
}

// 8. Full story still plays through (all 15 missions, autopilot)
{
  M.reset(); M.debug.autopilot(true, true);
  let passed = 0; const fails = []; const o1 = game.events.on('mission:passed', () => passed++); const o2 = game.events.on('mission:failed', (e) => fails.push(e.id + ': ' + e.reason));
  const t0 = performance.now();
  while (performance.now() - t0 < 90000) {
    if (!M.active) { const next = M.list.find((x) => x.unlocked && !x.done); if (!next) break; M.start(next.id, { force: true }); }
    game.advance(2, { render: false }); await tick();
    if (fails.length) break;
  }
  M.debug.autopilot(false); o1(); o2();
  out.story = { passed, fails };
  assert(passed === 15 && !fails.length, 'story: not every mission passed');
  M.reset();
}

out.errors = game.errors.slice(0, 5);
assert(!game.errors.length, 'runtime errors were reported');
return out;
