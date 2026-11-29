// e2e (built game): tank.js — the police tank at 5 stars tracks and shells the player (muzzle flash + impact screenshots,
// slow motion around the moment); the player boards a dev-menu tank, the turret follows the camera aim, the touch FIRE
// button fires the main gun and one shell wrecks a car; holding FIRE while reloading runs the coaxial machine gun.
//   node tools/e2e.mjs tests/e2e/tank.js --name tank --mobile --quality potato --timeout 600
const r = {};
const until = async (fn, gameSec = 6) => { const g0 = game.time.elapsed, t0 = performance.now(); while (game.time.elapsed - g0 < gameSec && performance.now() - t0 < 180000) { if (fn()) return true; await sleep(100); } return !!fn(); };
const gsleep = (sec) => until(() => false, sec);
const stats = async (n = 4) => { const s = []; for (let i = 0; i < n; i++) { await gsleep(0.4); s.push([game.stats.fps, game.stats.drawCalls, game.stats.triangles]); } const avg = (k) => Math.round(s.reduce((a, x) => a + x[k], 0) / s.length); return { fps: avg(0), draws: avg(1), tris: avg(2) }; };
const r1 = (v) => Math.round(v * 10) / 10;
const pl = game.player, G = game.tankGun, police = game.police, wanted = game.wanted, cam = game.cameraRig;

await sleep(1200);
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(5000);
if (game.missions.active) { game.missions.abort(); await sleep(500); }
if (game.ui.menus && game.ui.menus.isOpen) game.ui.menus.hide();
assert(!!G && !G.isStub, 'tankGun system present');
const cannon = G.cannon;
// slow motion right after a shot / an impact so the screenshot catches the flash
let slowFor = '';
const origFire = cannon.fire;
cannon.fire = function (...a) { const ok = origFire.apply(this, a); if (ok && slowFor === 'fire') { game.time.scale = 0.02; slowFor = 'fired'; } return ok; };
cannon.onImpact = () => { if (slowFor === 'impact') { game.time.scale = 0.02; slowFor = 'hit'; } };
const slowShot = async (label) => { await sleep(250); await shot(label); game.time.scale = 1; slowFor = ''; };

// a city road near the new-game spawn
const nav = game.world.nav;
const rq0 = nav.nearestRoad(pl.position.x, pl.position.z), rd = { x: rq0.x, z: rq0.z, yaw: rq0.yaw };
pl.teleport(rd.x, undefined, rd.z, rd.yaw);
await gsleep(2);
game.devmenu.cheats.setGod(true);

// ---------------------------------------------------------------- A. police tank at 5 stars
wanted.setLevel(5); wanted.lock(true);
let unit = null;
for (let k = 0; k < 6 && !unit; k++) { police.force('tank'); await gsleep(1); unit = police.tank; }
assert(!!unit, 'police tank spawned');
if (unit) {
  const v = unit.vehicle;
  r.tankSpawnDist = r1(Math.hypot(v.position.x - pl.position.x, v.position.z - pl.position.z));
  const placeCam = () => {
    const pp = pl.position, dx = pp.x - v.position.x, dz = pp.z - v.position.z, l = Math.hypot(dx, dz) || 1;
    cam.cinematic({ position: [pp.x + dx / l * 9 - dz / l * 7, pp.y + 4.5, pp.z + dz / l * 9 + dx / l * 7], lookAt: v, fov: 55 });
  };
  // wait until it is in range (it drives toward the player), then film the next shot
  await until(() => unit.rig && unit.rig.stats.shots > 0 && Math.hypot(v.position.x - pl.position.x, v.position.z - pl.position.z) < 80, 70);
  r.firstShotAt = r1(Math.hypot(v.position.x - pl.position.x, v.position.z - pl.position.z));
  placeCam(); await gsleep(0.5);
  slowFor = 'fire';
  const s0 = unit.rig ? unit.rig.stats.shots : 0;
  await until(() => slowFor === 'fired', 20);
  if (slowFor === 'fired') await slowShot('A_police_tank_fire');
  slowFor = 'impact';
  await until(() => slowFor === 'hit', 5);
  if (slowFor === 'hit') { await slowShot('A_police_tank_impact'); }
  slowFor = '';
  await until(() => unit.rig && unit.rig.stats.shots >= s0 + 2, 25);
  const rig = unit.rig;
  r.policeTank = rig ? { shots: rig.stats.shots, hits: rig.stats.hits, mg: rig.stats.mg, held: rig.stats.held, lastMiss: r1(rig.lastMiss), dist: r1(Math.hypot(v.position.x - pl.position.x, v.position.z - pl.position.z)) } : null;
  assert(rig && rig.stats.shots >= 2, 'police tank fires (' + JSON.stringify(r.policeTank) + ')');
  r.statsCombat = await stats(3);
  cam.endCinematic(0);
}
wanted.lock(false); wanted.clear(); police.clear();
game.devmenu.cheats.setPoliceOff(true);
await gsleep(2);

// ---------------------------------------------------------------- B. player tank
const rq = nav.nearestRoad(pl.position.x + 40, pl.position.z + 40), rd2 = { x: rq.x, z: rq.z, yaw: rq.yaw };
pl.teleport(rd2.x + 3, undefined, rd2.z + 3, rd2.yaw);
await gsleep(1.5);
const tank = game.vehicles.spawn('tank', { position: [rd2.x, game.world.heightAt(rd2.x, rd2.z) + 0.6, rd2.z], yaw: rd2.yaw, color: 0x4f5a37 });
assert(!!tank, 'tank spawned');
await gsleep(1);
pl.enterVehicle(tank, { instant: true });
await gsleep(3);
r.inTank = { active: G.active, lookHold: cam.lookHold, hp: tank.maxHealth, hud: !!document.querySelector('#tank-hud.on'), lift: cam.chaseLift };
assert(G.active && cam.lookHold && r.inTank.hud, 'tank gun active ' + JSON.stringify(r.inTank));
r.statsTank = await stats(3);
await shot('B_in_tank');
// a car 32 m down the road
const fx = Math.sin(tank.yaw), fz = Math.cos(tank.yaw);
const cx = tank.position.x + fx * 32, cz = tank.position.z + fz * 32;
const car = game.vehicles.spawn('sedan', { position: [cx, game.world.heightAt(cx, cz) + 0.6, cz], yaw: tank.yaw + 1.4 });
await gsleep(1);
// a neutral tap makes touch the active scheme, then drag-look (right half, empty sky) until the aim sits on the car
await touch([{ id: 5, x: innerWidth * 0.5, y: 20 }], 'start'); await sleep(120); await touch([{ id: 5, x: innerWidth * 0.5, y: 20 }], 'end'); await sleep(300);
const aimDist = () => Math.hypot(G.aimPoint.x - tank.position.x, G.aimPoint.z - tank.position.z);
const carDist = () => Math.hypot(car.position.x - tank.position.x, car.position.z - tank.position.z);
const aimOff = () => Math.hypot(G.aimPoint.x - car.position.x, G.aimPoint.z - car.position.z);
const drag = async (dy) => { const x = innerWidth * 0.55, y = innerHeight * 0.3; await touch([{ id: 9, x, y }], 'start'); await sleep(60); await touch([{ id: 9, x, y: y + dy * 0.5 }], 'move'); await sleep(60); await touch([{ id: 9, x, y: y + dy }], 'move'); await sleep(60); await touch([{ id: 9, x, y: y + dy }], 'end'); await gsleep(0.4); };
let step = 10;
r.look = [];
for (let k = 0; k < 14 && aimOff() > 2.5; k++) {
  const want = aimDist() > carDist() ? -1 : 1;           // −1: bring the aim closer (look down)
  const before = aimDist();
  await drag(step * want);
  const after = aimDist();
  r.look.push([Math.round(before), Math.round(after)]);
  if (want < 0 ? after > before + 0.5 : after < before - 0.5) step = -step;   // drag sign is the other way round
}
await gsleep(2.5);
r.car = { dist: r1(carDist()) };
r.aim = { err: r1(G.aimError * 100) / 100, aimToCar: r1(aimOff()) };
await shot('B_aimed');
const tr = game.input.touch && game.input.touch.rect('vfire');
r.vfire = tr ? { visible: tr.visible, scheme: game.input.scheme } : null;
assert(tr && tr.visible, 'touch FIRE button shown in the tank');
const shots0 = G.stats.shots;
slowFor = 'fire';
if (tr) { await touch([{ id: 7, x: tr.cx, y: tr.cy }], 'start'); await sleep(150); await touch([{ id: 7, x: tr.cx, y: tr.cy }], 'end'); }
await until(() => slowFor === 'fired', 3);
if (slowFor === 'fired') await slowShot('B_player_tank_fire');
assert(G.stats.shots > shots0, 'player tank fired via touch');
slowFor = 'impact';
await until(() => slowFor === 'hit', 4);
if (slowFor === 'hit') await slowShot('B_player_tank_explosion');
slowFor = '';
await gsleep(2.5);
r.carResult = { alive: car.alive, hp: r1(car.health), tankHp: r1(tank.health), reload: r1(G.reload) };
assert(car.alive === false, 'one shell wrecks the car ' + JSON.stringify(r.carResult));
await shot('B_wreck');
// hold FIRE while reloading → coaxial machine gun
G.fire();
const mg0 = G.stats.mg;
if (tr) { await touch([{ id: 8, x: tr.cx, y: tr.cy }], 'start'); await gsleep(1.2); await touch([{ id: 8, x: tr.cx, y: tr.cy }], 'end'); }
r.mg = G.stats.mg - mg0;
assert(r.mg > 0, 'coax MG on held FIRE');
r.statsAfter = await stats(3);
pl.exitVehicle({ instant: true });
await gsleep(1);
r.exit = { active: G.active, lookHold: cam.lookHold, hud: !!document.querySelector('#tank-hud.on') };
assert(!G.active && !cam.lookHold && !r.exit.hud, 'gun state reset on exit');
r.cannon = { ...cannon.stats };
r.errors = game.errors.length;
assert(game.errors.length === 0, 'no game errors: ' + JSON.stringify(game.errors.slice(0, 3).map((e) => String(e && (e.message || e.error) || e).slice(0, 200))));
return r;
