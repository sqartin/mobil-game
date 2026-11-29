// Characters vs vehicles in the real city (bootAll, real vehicle physics) on the Boğaz Köprüsü deck: nobody may end up
// stuck under / inside a car. Cars (sedan, van, small car) creep into a standing player and ped, drive over and park on
// a downed player / ped, a car is dropped onto a standing player, the player exits a car whose doors are blocked by
// cars parked against them. Every case: the character is free (outside every hull, on the ground, upright) within 1 s
// of the get-up / contact and can walk away.
//   node tools/harness.mjs tests/harness/char_carstuck_city.js --seconds 900 --mobile --quality potato
import * as THREE from 'three';
import { bootQA } from './qa_common.js';
import { BONE as B } from '../../src/entities/characterModel.js';

const Q = await bootQA();
if (/nopush/.test(location.search + (globalThis.__qaArgs || ''))) Q.game.characters.pushOut = false;
const { game, R, check, run, putFoot, closeMenus, shot } = Q;
const { player, characters: C, vehicles } = game;
const r2 = (v) => Math.round(v * 100) / 100;
const Z = -436;
const deckY = (x, z) => game.world.heightAt(x, z);
const _po = { nx: 0, nz: 0, pen: 0, vx: 0, vz: 0, vehicle: null }, _v = new THREE.Vector3();
let push = [];
// subject probe: longest time the subject spends inside / under a vehicle hull (alive)
const probe = { c: null, t: 0, max: 0 };
game.addSystem('qaStuckProbe', {
  fixedUpdate(h) {
    const c = probe.c; if (!c || !c.alive) return;
    const down = c.state === 'ragdoll';
    const p = c.position, ins = C.vehicleOverlap(p.x, down ? p.y - 0.6 : p.y, p.z, null, null, _po);
    probe.t = ins ? probe.t + h : 0; if (probe.t > probe.max) probe.max = probe.t;
    if (ins) probe.lastIn = game.time.elapsed;
  },
});
const watchC = (c) => { probe.c = c; probe.t = 0; probe.max = 0; probe.lastIn = -1; };
game.addSystem('qaCruise', {
  fixedUpdate() {
    for (const p of push) {
      const b = p.car.body; if (!b || p.done) continue;
      const d = (p.car.position.x - (p.target ? p.target.position.x : p.untilX)) * Math.sign(p.vx);
      if (d >= 0) { p.done = true; b.velocity.set(0, b.velocity.y, 0); b.angularVelocity.set(0, 0, 0); continue; }
      b.velocity.x = p.vx; b.velocity.z = 0; b.angularVelocity.y = 0; b.wakeUp();
    }
  },
});
function car(type, x, z, yaw = Math.PI / 2) { return vehicles.spawn(type, { position: [x, deckY(x, z) + 0.5, z], yaw }); }
function state(c) {
  const p = c.position, g = deckY(p.x, p.z);
  c.group.updateWorldMatrix(true, true);
  const head = c.model.bones[B.HEAD].getWorldPosition(_v).y - g;
  const inside = C.vehicleOverlap(p.x, p.y, p.z, null, null, _po);
  return { st: c.state, x: r2(p.x), z: r2(p.z), y: r2(p.y - g), head: r2(head), inside, by: _po.vehicle && inside ? _po.vehicle.type : null };
}
const free = (s) => !s.inside && s.y > -0.25 && s.y < 0.6 && s.head > 1.3 && s.st !== 'ragdoll' && s.st !== 'dead';
async function freeWithin(c, sec) { let t = 0; for (; t < sec; t += 0.1) { await run(0.1); if (free(state(c))) return r2(t); } return -1; }
async function walks(c) {
  const x0 = c.position.x, z0 = c.position.z;
  // walk away from the nearest car
  let best = null, bd = 1e9;
  for (const v of vehicles.list) { const d = Math.hypot(v.position.x - x0, v.position.z - z0); if (d < bd) { bd = d; best = v; } }
  let dx = 0, dz = -1;
  if (best) { dx = x0 - best.position.x; dz = z0 - best.position.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
  if (c === player.character) {
    const f = game.cameraRig.forwardXZ; player.setControl(true);
    Q.drive({ moveY: dx * f.x + dz * f.z, moveX: dx * -f.z + dz * f.x }); await run(1); Q.release(); player.setControl(false);
  } else { c.move(dx, dz, 1.6); await run(1); c.move(0, 0, 0); }
  return r2(Math.hypot(c.position.x - x0, c.position.z - z0));
}
const view = (x, z) => game.cameraRig.cinematic({ position: new THREE.Vector3(x - 6, deckY(x, z) + 4, z + 7), lookAt: new THREE.Vector3(x, deckY(x, z) + 0.5, z), blend: 0 });
try {
  game.setMode('play'); closeMenus();
  for (const s of ['peds', 'traffic', 'police', 'npcs']) if (game[s] && game[s].setEnabled) game[s].setEnabled(false);
  if (game.wanted) game.wanted.suppressed = true;
  if (game.sky && game.sky.setTime) { game.sky.setTime(13); game.sky.setTimePaused && game.sky.setTimePaused(true); }
  putFoot(-60, Z, 0); player.setControl(false);
  await run(1);
  Q.watch('carstuck');
  const pc = player.character;
  const res = R.notes.cases = {};
  let X = -150;
  const who = (k) => (k === 'player' ? pc : C.create({ preset: 'civilian', seed: 31 + X, kind: 'ped', position: [X, deckY(X, Z), Z], yaw: 0 }));
  // ---- 1) creeping cars into a standing player / ped (below the knock-down speed): pushed along, never under it
  for (const type of ['sedan', 'van', 'hatch']) for (const k of ['player', 'ped']) {
    const c = who(k);
    if (k === 'player') putFoot(X, Z, 0); else c.teleport(X, deckY(X, Z), Z, 0);
    const v = car(type, X - 6, Z); await run(0.6); watchC(c);
    push.push({ car: v, vx: 1.1, untilX: X + 1.5 });
    await run(6.5);
    const s = state(c); const ft = free(s) ? 0 : await freeWithin(c, 1);
    const w = ft >= 0 ? await walks(c) : 0;
    res[`creep_${type}_${k}`] = { ...s, freeAfter: ft, walked: w, maxInside: r2(probe.max) };
    check(`creep ${type} ${k} free`, ft >= 0 && w > 0.6 && probe.max < 1, res[`creep_${type}_${k}`]);
    if (type === 'van' && k === 'player') { view(X, Z); await shot('creep_van_player'); game.cameraRig.endCinematic(0); }
    push = []; vehicles.despawn(v); if (k !== 'player') C.remove(c);
    X += 25;
  }
  // ---- 2) a downed player / ped and a car that drives onto the body and parks there
  for (const type of ['sedan', 'van']) for (const k of ['player', 'ped']) {
    const c = who(k);
    if (k === 'player') putFoot(X, Z, 0); else c.teleport(X, deckY(X, Z), Z, 0);
    await run(0.3);
    c.ragdoll(new THREE.Vector3(0, 0, 0), 6); const tDown = game.time.elapsed;
    await run(0.8);
    const v = car(type, X - 9, Z); await run(0.5); watchC(c);
    push.push({ car: v, vx: 4, target: c });              // parks with its centre right over the body
    let under = false;
    for (let t = 0; t < 3.2; t += 0.1) { await run(0.1); under = under || C.vehicleOverlap(c.position.x, c.position.y - 0.6, c.position.z, null, null, _po); }
    if (type === 'sedan' && k === 'player') { view(X, Z); await shot('downed_car_parked_on_player'); }
    const ft = await freeWithin(c, 6);
    const s = state(c);
    const w = ft >= 0 ? await walks(c) : 0;
    const outAfter = r2(probe.lastIn - (tDown + 6));          // seconds under the car after the knock-down time ran out
    res[`parked_${type}_${k}`] = { wasUnder: under, ...s, freeAfter: ft, walked: w, carX: r2(v.position.x), outAfter };
    check(`parked ${type} on downed ${k}: out + up`, under && ft >= 0 && w > 0.6 && outAfter <= 1, res[`parked_${type}_${k}`]);
    if (type === 'sedan' && k === 'player') { await shot('downed_player_out'); game.cameraRig.endCinematic(0); }
    push = []; vehicles.despawn(v); if (k !== 'player') C.remove(c);
    X += 25;
  }
  // ---- 3) a car dropped onto a standing player (spawned overlapping him)
  {
    putFoot(X, Z, 0); await run(0.3); watchC(pc);
    const v = car('sedan', X + 0.4, Z + 0.3, 0.3); await run(0.1);
    const ft = await freeWithin(pc, 1.5);
    res.dropped = { ...state(pc), freeAfter: ft };
    check('car spawned on the player: free within 1 s', ft >= 0 && ft <= 1.05, res.dropped);
    vehicles.despawn(v); X += 25;
  }
  // ---- 4) exit with both doors blocked by cars parked against them
  {
    const v = car('sedan', X, Z, Math.PI / 2);
    const bl = car('sedan', X, Z - 2.1, Math.PI / 2), br = car('sedan', X, Z + 2.1, Math.PI / 2);
    await run(1);
    putFoot(X, Z - 4, 0); await run(0.3);
    player.enterVehicle(v, { instant: true }); await run(1);
    player.exitVehicle({ instant: true }); await run(0.3);
    const ft = free(state(pc)) ? 0 : await freeWithin(pc, 1);
    res.exitBlocked = { ...state(pc), freeAfter: ft, inVeh: player.inVehicle };
    check('exit between parked cars: outside every hull', ft >= 0 && !player.inVehicle, res.exitBlocked);
    view(X, Z); await shot('exit_blocked'); game.cameraRig.endCinematic(0);
    for (const c of [v, bl, br]) vehicles.despawn(c);
    X += 25;
  }
  // ---- 5) a car parked tight against the left door only: exit on the free side
  {
    const v = car('sedan', X, Z, Math.PI / 2), bl = car('van', X, Z - 2.3, Math.PI / 2);
    await run(1);
    putFoot(X, Z + 4, 0); await run(0.3);
    player.enterVehicle(v, { instant: true }); await run(1);
    player.exitVehicle({ instant: true }); await run(0.3);
    const ft = free(state(pc)) ? 0 : await freeWithin(pc, 1);
    res.exitLeftBlocked = { ...state(pc), freeAfter: ft };
    check('exit with one door blocked: free', ft >= 0 && !player.inVehicle, res.exitLeftBlocked);
    for (const c of [v, bl]) vehicles.despawn(c);
  }
  R.notes.charFixedMs = r2(C.stats.fixedMs);
  Q.finish();
} catch (e) {
  R.fails.push('exception ' + (e && e.stack || e));
  Q.finish();
}
