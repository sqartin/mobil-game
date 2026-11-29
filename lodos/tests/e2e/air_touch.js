// e2e (built game, touch): aircraft boarding on the ground — dev-menu "Havalimanında" spawn (Martı + Şimşek), walk up
// with the stick from 7 sides and tap "Uçağa bin" (thumb still on the stick), take off with the touch throttle + stick,
// land (scripted approach), exit with the touch exit button and board again after the landing.
//   node tools/e2e.mjs tests/e2e/air_touch.js --name air_touch --mobile --quality potato --timeout 600
const r = { approach: [], takeoff: {}, landing: {} };
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
const R = (v) => Math.round(v * 100) / 100;
await sleep(1200);
const fp = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await fp;
await sleep(4000);
if (game.missions.active) { game.missions.abort(); await sleep(500); }
if (game.ui.menus && game.ui.menus.isOpen) game.ui.menus.hide();
try { game.devmenu.cheats.setPoliceOff(true); } catch (e) { /* none */ }
const pl = game.player, T = game.input.touch;
const tap = async (id, x, y) => { await touch([{ id, x, y }], 'start'); await sleep(60); await step(0.05); await touch([], 'end'); };
const tapCtl = async (name) => { const q = T.rect(name); if (!q || !q.visible) return false; await tap(7, q.cx, q.cy); return true; };
const STICK = { x: 110, y: 300 };

// ---------------------------------------------------------------- 1. walk up from every side, tap the plate
for (const type of ['marti', 'simsek']) {
  const plane = game.devmenu.cheats.spawnAircraft(type, 'airport');
  assert(!!plane && plane.onGround, type + ' spawned at the airport');
  await step(1);
  // right after the dev-menu spawn the player stands at the door: the plate is up at once
  r[type + '_spawnPrompt'] = game.input.getPrompt('interact');
  assert(r[type + '_spawnPrompt'] === 'Uçağa bin', type + ' prompt after the dev-menu spawn: ' + r[type + '_spawnPrompt']);
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.3, -Math.PI * 0.75, Math.PI, 0, Math.PI * 0.62]) {
    if (pl.inVehicle) pl.exitVehicle({ instant: true, silent: true });
    await step(0.3);
    const ang = plane.heading + a, x = plane.position.x + Math.sin(ang) * 14, z = plane.position.z + Math.cos(ang) * 14;
    game.devmenu.cheats.teleport(x, z, ang + Math.PI);
    await step(0.5);
    const run = { type, a: R(a) };
    await touch([{ id: 1, ...STICK }], 'start'); await step(0.05);
    await touch([{ id: 1, x: STICK.x, y: STICK.y - 50 }], 'move');
    let t = 0;
    while (t < 8 && game.input.getPrompt('interact') !== 'Uçağa bin') {
      game.cameraRig.yaw = Math.atan2(plane.position.x - pl.position.x, plane.position.z - pl.position.z);
      await step(0.1); t += 0.1;
    }
    run.dPrompt = R(Math.hypot(pl.position.x - plane.position.x, pl.position.z - plane.position.z));
    const q = T.rect('interact');
    run.plate = !!(q && q.visible);
    if (run.plate) {
      await touch([{ id: 1, x: STICK.x, y: STICK.y - 50 }, { id: 2, x: q.cx, y: q.cy }], 'start');
      await sleep(80); await step(0.05);
      await touch([{ id: 1, x: STICK.x, y: STICK.y - 50 }], 'end');
    }
    let k = 0; while (k < 5 && !pl.inVehicle) { await step(0.1); k += 0.1; }
    await touch([], 'end');
    run.boarded = pl.vehicle === plane; run.boardT = R(k);
    assert(run.boarded, `${type} boarded from angle ${run.a} (${JSON.stringify(run)})`);
    if (!run.boarded) await shot(`board_fail_${type}_${run.a}`);
    r.approach.push(run);
  }
  // ---------------------------------------------------------------- 2. take off with the touch controls
  if (pl.vehicle !== plane) pl.enterVehicle(plane, { instant: true });
  await step(0.5);
  assert(game.input.context === 'air', 'air context ' + game.input.context);
  const up = T.rect('thrUp');
  assert(!!(up && up.visible), 'throttle-up pedal visible');
  if (up) { await touch([{ id: 3, x: up.cx, y: up.cy }], 'start'); await step(2.4); await touch([], 'end'); }
  const vRot = plane.def.flight.vRot;
  let t = 0;
  while (t < 30 && plane.speed < vRot * 1.08) { await step(0.2); t += 0.2; }
  // pull the stick back (thumb down) to rotate
  await touch([{ id: 1, ...STICK }], 'start'); await step(0.05);
  await touch([{ id: 1, x: STICK.x, y: STICK.y + 45 }], 'move');
  t = 0;
  while (t < 10 && (plane.onGround || plane.position.y - game.aircraft.groundY(plane.position.x, plane.position.z, plane.position.y) < 12)) { await step(0.2); t += 0.2; }
  await touch([], 'end');
  const agl = plane.position.y - game.aircraft.groundY(plane.position.x, plane.position.z, plane.position.y);
  r.takeoff[type] = { kmh: Math.round(plane.speed * 3.6), agl: Math.round(agl), throttle: R(plane.controls.throttle) };
  assert(!plane.onGround && agl > 8 && plane.alive, type + ' took off ' + JSON.stringify(r.takeoff[type]));
  await shot('takeoff_' + type);
  // ---------------------------------------------------------------- 3. land (scripted approach), exit + board again
  if (type === 'marti') {
    const S = { pitch: 0, roll: 0, yaw: 0, throttle: 0.5, brake: 0 };
    plane.scripted = S;
    let landed = false, tt = 0;
    const off = game.events.on('aircraft:landed', () => { landed = true; });
    while (tt < 90 && !(landed && plane.speed < 1.5) && plane.alive) {
      const g = game.aircraft.groundY(plane.position.x, plane.position.z, plane.position.y);
      const h = plane.position.y - g;
      const vsT = plane.onGround ? 0 : h > 14 ? -1.6 : h > 4 ? -1.0 : -0.45;
      S.throttle = plane.onGround ? 0 : h > 14 ? 0.32 : h > 4 ? 0.22 : 0.1;
      S.pitch = plane.onGround ? 0 : Math.max(-1, Math.min(1, (vsT - plane.vs) * 0.35 + 0.05 - plane.pitchRate * 0.3));
      S.roll = Math.max(-1, Math.min(1, -plane.bank * 2 - plane.rollRate * 0.3));
      S.brake = plane.onGround ? 1 : 0;
      await step(0.1); tt += 0.1;
    }
    off();
    plane.scripted = null;
    r.landing = { landed, alive: plane.alive, kmh: Math.round(plane.speed * 3.6), t: R(tt), canExit: plane.canExit };
    assert(landed && plane.alive && plane.canExit, 'Martı landed and stopped ' + JSON.stringify(r.landing));
    await shot('landed');
    if (plane.alive && plane.canExit) {
      await step(0.5);
      const ex = T.rect('exit');
      assert(!!(ex && ex.visible), 'exit button visible after the landing');
      if (ex) await tap(4, ex.cx, ex.cy);
      await step(1.2);
      r.landing.exited = !pl.inVehicle; r.landing.exitState = pl.character.state;
      r.landing.exitGap = R(Math.hypot(pl.position.x - plane.position.x, pl.position.z - plane.position.z));
      assert(!pl.inVehicle && pl.character.state !== 'ragdoll' && pl.position.y < plane.position.y, 'exited on the ground ' + JSON.stringify(r.landing));
      await shot('exited');
      await step(0.5);
      r.landing.prompt = game.input.getPrompt('interact');
      const q = T.rect('interact');
      if (q && q.visible) await tap(5, q.cx, q.cy);
      let k = 0; while (k < 4 && !pl.inVehicle) { await step(0.1); k += 0.1; }
      r.landing.reboarded = pl.vehicle === plane;
      assert(r.landing.reboarded, 'boarded again after the landing ' + JSON.stringify(r.landing));
      // and away again
      if (up && pl.vehicle === plane) {
        const up2 = T.rect('thrUp');
        await touch([{ id: 3, x: up2.cx, y: up2.cy }], 'start'); await step(2.4); await touch([], 'end');
        let k2 = 0; while (k2 < 25 && plane.speed < vRot * 0.6) { await step(0.2); k2 += 0.2; }
        r.landing.rollKmh = Math.round(plane.speed * 3.6);
        assert(plane.speed > vRot * 0.5, 'takeoff roll after re-boarding ' + r.landing.rollKmh);
      }
    }
  }
  if (pl.inVehicle) pl.exitVehicle({ instant: true, silent: true });
  game.aircraft.despawn(plane);
  await step(0.5);
}
// ---------------------------------------------------------------- 4. keyboard: F next to the tail of a parked jet, F to leave
{
  const plane = game.devmenu.cheats.spawnAircraft('simsek', 'airport');
  await step(1);
  const h = plane.heading, x = plane.position.x - Math.sin(h) * 6.5 + Math.cos(h) * 1.5, z = plane.position.z - Math.cos(h) * 6.5 - Math.sin(h) * 1.5;
  game.devmenu.cheats.teleport(x, z, h);
  await step(0.8);
  r.keyboard = { prompt: game.input.getPrompt('interact') };
  await key('KeyF', 'down'); await step(0.1); await key('KeyF', 'up');
  let k = 0; while (k < 4 && !pl.inVehicle) { await step(0.1); k += 0.1; }
  r.keyboard.boarded = pl.vehicle === plane;
  await step(0.5);
  await key('KeyF', 'down'); await step(0.1); await key('KeyF', 'up');
  await step(1);
  r.keyboard.exited = !pl.inVehicle && pl.character.state !== 'ragdoll';
  assert(r.keyboard.prompt === 'Uçağa bin' && r.keyboard.boarded && r.keyboard.exited, 'keyboard F boards / leaves the jet ' + JSON.stringify(r.keyboard));
}
r.errors = game.errors.slice(0, 5);
assert(game.errors.length === 0, 'no game errors');
return r;
