// e2e (built game, touch): join every open race (6 flags) and the stadium with the touch "YARIŞA KATIL" / "STADYUMA
// GİR" plate — on foot at the flag pole, in a car at the grid, during a story mission (plate explains, nothing starts);
// the old story-gated race zones of activities.js are gone (no duplicate flags).
//   node tools/e2e.mjs tests/e2e/races_touch.js --name races_touch --mobile --quality potato --timeout 600
const r = { races: [] };
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
await sleep(1200);
const fp = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await fp;
await sleep(4000);
if (game.ui.menus && game.ui.menus.isOpen) game.ui.menus.hide();
try { game.devmenu.cheats.setPoliceOff(true); } catch (e) { /* none */ }
const pl = game.player, races = game.races, eu = game.jobs.ui;
pl.addMoney(5000);
const plate = () => { const el = document.querySelector('#hud-layer .ev-act.on'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, text: el.querySelector('b').textContent, sub: el.querySelector('i').textContent }; };
const tapPlate = async (q) => { await touch([{ id: 4, x: q.x, y: q.y }], 'start'); await sleep(60); await step(0.05); await touch([], 'end'); };
// the optional self-bet card (gameplay/streetRaces.js offerBet, shown when the wallet holds ≥ 500 ₺): "Bahissiz katıl"
const noBet = async () => { await step(0.3); const li = document.querySelector('#hud-layer .ev-pick.on li[data-i="0"]'); if (li && /Bahissiz/.test(li.textContent)) { const b = li.getBoundingClientRect(); await touch([{ id: 6, x: b.x + b.width / 2, y: b.y + b.height / 2 }], 'start'); await sleep(60); await step(0.05); await touch([], 'end'); } };

// ---- no duplicate race places: the old activities zones are gone, the open races + stadium have their badges
r.oldZones = game.activities && Array.isArray(game.activities.zones) ? game.activities.zones.filter((z) => z.kind === 'race').length : -1;
await step(3);
r.badges = game.ui.blips.list.filter((b) => b.badge === 'race').length;
assert(r.oldZones === 0, 'no old activities race zones ' + r.oldZones);
assert(r.badges === 7, 'six race flags + the stadium on the map ' + r.badges);

// ---- during a story mission the plate explains and nothing starts
const rc0 = races.list[0], c0 = races.course(rc0.id);
if (!game.missions.active) { try { game.missions.start(game.missions.list.find((m) => !m.done).id, { force: true }); } catch (e) { /* */ } await step(2); }
// the story mission may open with a cutscene: skip it (Enter = 'skip') until the game is back in play
for (let i = 0; i < 30 && game.missions.active && game.mode !== 'play'; i++) { await key('Enter', 'press'); await step(1); }
if (game.missions.active && game.mode === 'play') {
  game.devmenu.cheats.teleport(c0.flag.x, c0.flag.z, 0); await step(1.2);
  const q = plate();
  r.duringMission = { plate: q && q.text, sub: q && q.sub, mode: game.mode, mission: game.missions.current && game.missions.current.id };
  if (q) { await tapPlate(q); await step(1); }
  r.duringMission.started = races.active;
  assert(!!q && /görevi bitir/i.test(q.sub) && !races.active, 'during a mission: plate says finish the mission first ' + JSON.stringify(r.duringMission));
  game.missions.abort(); await step(1.5);
} else r.duringMission = { skipped: true, mode: game.mode, active: game.missions.active };
if (game.missions.active) { game.missions.abort(); await step(1.5); }

// ---- each race on foot at the flag pole
for (const rc of races.list) {
  const c = races.course(rc.id);
  const run = { id: rc.id };
  if (pl.inVehicle) pl.exitVehicle({ instant: true, silent: true });
  game.devmenu.cheats.teleport(c.flag.x, c.flag.z, 0);
  await step(1.5);
  const q = plate();
  run.plate = q && q.text; run.sub = q && q.sub;
  assert(!!q && q.text === 'Yarışa katıl', rc.id + ': join plate at the flag ' + JSON.stringify(run));
  if (q) { await tapPlate(q); await noBet(); await step(2.5); }
  run.started = races.active && races.current === rc.id;
  run.vehicle = pl.vehicle ? pl.vehicle.type : null;
  assert(run.started && !!pl.vehicle, rc.id + ': race started from the touch plate ' + JSON.stringify(run));
  await step(1.5);
  await shot('race_' + rc.id);
  if (game.missions.active) { game.missions.abort(); await step(2); }
  r.races.push(run);
}

// ---- in a car, stopped at the grid of a street race
{
  if (pl.inVehicle) pl.exitVehicle({ instant: true, silent: true });
  const rc = races.list.find((x) => x.kind === 'car'), c = races.course(rc.id);
  game.devmenu.cheats.teleport(rc.start.x + 30, rc.start.z, 0); await step(1);
  const car = game.devmenu.cheats.spawnVehicle('sedan');
  if (car && !pl.inVehicle) pl.enterVehicle(car, { instant: true });
  await step(0.5);
  car.teleport(rc.start.x, game.world.heightAt(rc.start.x, rc.start.z) + 0.6, rc.start.z, c.start.yaw); await step(1.5);
  const q = plate();
  r.inCar = { plate: q && q.text };
  if (q) { await tapPlate(q); await noBet(); await step(2.5); }
  r.inCar.started = races.active; r.inCar.ownCar = pl.vehicle === car;
  assert(r.inCar.started && r.inCar.ownCar, 'street race joined in the own car ' + JSON.stringify(r.inCar));
  if (game.missions.active) { game.missions.abort(); await step(2); }
}

// ---- stadium gate: plate → picker → first event, all by touch
if (pl.inVehicle) pl.exitVehicle({ instant: true, silent: true });
const e = game.stadium.entrance;
game.devmenu.cheats.teleport(e.x, e.z, e.yaw); await step(1.5);
const sq = plate();
r.stadium = { plate: sq && sq.text };
if (sq) { await tapPlate(sq); await step(0.5); }
r.stadium.picking = eu.isPicking;
await shot('stadium_picker');
const li = document.querySelector('#hud-layer .ev-pick.on li[data-i="0"]');
if (li) { const b = li.getBoundingClientRect(); await touch([{ id: 5, x: b.x + b.width / 2, y: b.y + b.height / 2 }], 'start'); await sleep(60); await step(0.05); await touch([], 'end'); await noBet(); await step(2.5); }
r.stadium.active = game.stadium.active; r.stadium.current = game.stadium.current;
assert(sq && sq.text === 'Stadyuma gir' && r.stadium.picking && r.stadium.active, 'stadium joined by touch ' + JSON.stringify(r.stadium));
await step(3); await shot('stadium_event');
if (game.missions.active) { game.missions.abort(); await step(2); }
r.errors = game.errors.slice(0, 5);
assert(game.errors.length === 0, 'no game errors');
return r;
