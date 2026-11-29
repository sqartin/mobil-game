// Deaths in the real city (bootAll, realistic skins): peds / cops / gang / SWAT / soldiers / workers / tourists killed
// by gunshot (rifle, sniper head shot), melee, explosion, a car at 50 km/h and kill(), in many states (idle, walking,
// running, talk / phone / sit / cower / hands_up poses, seated in a car, live peds-system pedestrians, off-screen and far
// away then approached). Every body must lie on the ground within 2 s and stay down (5 s later, and after the camera
// comes close). Screenshots of the corpses.
//   node tools/harness.mjs tests/harness/char_death_city.js --seconds 900 --mobile --quality potato
import * as THREE from 'three';
import { bootQA } from './qa_common.js';
import { BONE as B } from '../../src/entities/characterModel.js';

const Q = await bootQA();
const { game, R, check, run, putFoot, closeMenus, shot } = Q;
const { player, characters: C, vehicles, combat, npcs } = game;
const r2 = (v) => Math.round(v * 100) / 100;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const gy = (x, z) => (game.world.surfaceY ? game.world.surfaceY(x, z) : game.world.heightAt(x, z));
function measure(c) {
  c.group.updateWorldMatrix(true, true);
  const g = C.floorAt(c.position.x, c.position.y + 1.2, c.position.z);
  const hy = c.model.bones[B.HEAD].getWorldPosition(_v).y - g;
  const py = c.model.bones[B.HIPS].getWorldPosition(_v).y - g;
  c.group.getWorldQuaternion(_q); const upY = _v.set(0, 1, 0).applyQuaternion(_q).y;
  return { head: r2(hy), hips: r2(py), upY: r2(upY), st: c.state, skin: !!(c.skin && c.skin.near), vis: c.group.visible, gpy: r2(c.group.position.y), py: r2(c.position.y), g: r2(g), sy: r2(gy(c.position.x, c.position.z)), ph: c._phase, lie: r2(c._lie), rgy: r2(c._ragGy), wr: r2(c.anim.w.rag), dt: r2(c._deadT) };
}
const isDown = (m) => m.head < 0.65 && m.hips < 0.65;
let push = null;
game.addSystem('qaCruise', {
  fixedUpdate() {
    if (!push) return;
    const b = push.car.body; if (!b) { push = null; return; }
    if (game.time.elapsed > push.until) { push = null; return; }
    b.velocity.x = push.vx; b.velocity.z = push.vz; b.angularVelocity.y = 0; b.wakeUp();
  },
});
const cam = game.camera;
const view = (x, y, z, tx, ty, tz) => { game.cameraRig.cinematic({ position: new THREE.Vector3(x, y, z), lookAt: new THREE.Vector3(tx, ty, tz), blend: 0 }); };
const victims = [];
// each victim is measured exactly 2 s after its death (and flagged if anything ever stands it up again)
game.addSystem('qaDeathProbe', {
  lateUpdate() {
    for (const v of victims) {
      if (v.t === undefined && !v.c.alive) v.t = game.time.elapsed;
      if (v.t === undefined || !C.list.includes(v.c)) continue;
      const age = game.time.elapsed - v.t;
      if (age >= 2 && !v.m2) v.m2 = measure(v.c);
      if (age >= 2 && v.m2 && !v.up && (game.time.frame % 10) === 0) { const m = measure(v.c); if (!isDown(m)) v.up = { ...m, age: r2(age) }; }
    }
  },
});
try {
  game.setMode('play'); closeMenus();
  for (const s of ['traffic', 'police']) if (game[s] && game[s].setEnabled) game[s].setEnabled(false);
  if (game.wanted) game.wanted.suppressed = true;
  if (game.sky && game.sky.setTime) { game.sky.setTime(13); game.sky.setTimePaused && game.sky.setTimePaused(true); }
  const sq = game.world.poi('clock_square');
  const X = sq.x, Z = sq.z;
  putFoot(X, Z - 14, 0); player.setControl(false);
  player.inventory.give('rifle', 900); player.inventory.give('sniper', 200); player.inventory.select('rifle');
  await run(2);
  R.notes.skins = !!(C.skins && C.skins.available);
  const pc = player.character;
  // ---- victims in a grid north of the player
  const presets = ['civilian', 'cop', 'gang_a', 'gang_b', 'swat', 'soldier', 'worker', 'tourist', 'selin'];
  const statesL = ['idle', 'walk', 'run', 'talk', 'phone', 'sit', 'cower', 'hands_up'];
  const methods = ['rifle', 'head', 'melee', 'blast', 'kill'];
  let n = 0;
  const spot = (i) => ({ x: X - 12 + (i % 7) * 4, z: Z - 4 + Math.floor(i / 7) * 4 });
  for (const st of statesL) for (const m of methods) {
    const s = spot(n), preset = presets[n % presets.length];
    let ch;
    if (n % 3 === 0) {
      const npc = npcs.spawn({ preset, team: preset === 'cop' || preset === 'swat' ? 'police' : preset.startsWith('gang') ? 'gang' : 'civilian', position: [s.x, gy(s.x, s.z), s.z], yaw: n, behavior: 'idle', tag: 'death' });
      ch = npc.character;
    } else ch = C.create({ preset, seed: 100 + n, kind: 'ped', position: [s.x, gy(s.x, s.z), s.z], yaw: n * 0.9 });
    victims.push({ c: ch, key: `${st}/${m}/${preset}`, st, m, offscreen: n % 4 === 1 });
    n++;
  }
  // seated in a car (driver + passenger), killed by a rifle and by a blast
  const car = vehicles.spawn('sedan', { position: [X + 16, gy(X + 16, Z + 4) + 0.4, Z + 4], yaw: 0 });
  await run(0.5);
  const d1 = npcs.spawn({ preset: 'cop', team: 'police', position: [X + 14, gy(X + 14, Z + 4), Z + 4], behavior: 'idle', tag: 'death' });
  const d2 = C.create({ preset: 'civilian', seed: 77, kind: 'ped', position: [X + 14, gy(X + 14, Z + 4), Z + 6] });
  d1.character.enterVehicle(car, 0); d2.enterVehicle(car, 1);
  victims.push({ c: d1.character, key: 'seated/rifle/cop', st: 'seated', m: 'rifle' }, { c: d2, key: 'seated/kill/civ', st: 'seated', m: 'kill' });
  // a car at 50 km/h into two standing peds
  const car2 = vehicles.spawn('sedan', { position: [X + 26, gy(X + 26, Z - 20) + 0.4, Z - 20], yaw: 0 });
  const rv = [C.create({ preset: 'civilian', seed: 5, kind: 'ped', position: [X + 26, gy(X + 26, Z - 11), Z - 11], yaw: Math.PI }),
    C.create({ preset: 'gang_a', seed: 6, kind: 'ped', position: [X + 26.6, gy(X + 26.6, Z - 9), Z - 9], yaw: 0 })];
  for (const c of rv) { c.health = 30; victims.push({ c, key: 'car50/' + c.preset, st: 'idle', m: 'car' }); }
  await run(1);
  // states
  for (const v of victims) {
    const c = v.c;
    if (v.st === 'walk') c.move(1, 0, 1.6); else if (v.st === 'run') c.move(0, 1, 5.2);
    else if (['talk', 'phone', 'sit', 'cower', 'hands_up'].includes(v.st)) c.setPose(v.st);
  }
  await run(1.5);
  R.notes.clipW = r2(victims.filter((v) => v.st === 'walk' || v.st === 'idle').reduce((a, v) => a + v.c.anim.clipW, 0) / 10);
  // kill: on-screen ones first with the camera on them, the off-screen ones with the camera turned away
  const origin = new THREE.Vector3(), dir = new THREE.Vector3(), aim = new THREE.Vector3();
  const killOne = (v) => {
    const c = v.c;
    if (v.m === 'rifle' || v.m === 'head') {
      player.inventory.select(v.m === 'head' ? 'sniper' : 'rifle');
      if (v.m === 'head') c.head(aim); else c.chest(aim);
      origin.set(aim.x - 3, aim.y + 0.3, aim.z - 6);
      for (let k = 0; k < 12 && c.alive; k++) {
        if (v.m === 'head') c.head(aim); else c.chest(aim);
        dir.subVectors(aim, origin).normalize();
        const inv = player.inventory; const a = inv.ammo(inv.current); if (a && a.mag === 0) inv.reload();
        combat.fire(pc, origin, dir, { inventory: inv, spreadMul: 0 });
        game.advance(0.35);
      }
      if (c.alive) c.takeDamage(500, { type: 'bullet', source: pc, direction: dir.clone() });
    } else if (v.m === 'melee') c.takeDamage(500, { type: 'melee', source: pc, direction: new THREE.Vector3(1, 0, 0) });
    else if (v.m === 'blast') { _v.copy(c.position); _v.x += 1.2; combat.explode(_v, { radius: 3, damage: 400, source: pc }); if (c.alive) c.kill({ type: 'explosion' }); }
    else if (v.m === 'kill') c.kill();
  };
  view(X - 2, gy(X, Z) + 14, Z - 22, X - 2, gy(X, Z), Z + 4);
  for (const v of victims) if (!v.offscreen && v.m !== 'car') { killOne(v); v.t = game.time.elapsed; }
  push = { car: car2, vx: 0, vz: 50 / 3.6, until: game.time.elapsed + 1.5 };
  view(X - 2, gy(X, Z) + 60, Z - 240, X - 2, gy(X, Z) + 80, Z - 400);      // looking away
  await run(0.2);
  for (const v of victims) if (v.offscreen) { killOne(v); v.t = game.time.elapsed; }
  await run(2.2);
  view(X - 2, gy(X, Z) + 14, Z - 22, X - 2, gy(X, Z), Z + 4);
  await run(0.3);
  await run(5);
  R.notes.removed = [];
  for (const v of victims) {
    if (!C.list.includes(v.c)) { R.notes.removed.push(v.key); continue; }
    check('dead ' + v.key, !v.c.alive, v.c.health);
    check('down@2s ' + v.key, v.m2 && isDown(v.m2), v.m2 || null);
    check('stays down ' + v.key, !v.up, v.up || null);
    v.m7 = measure(v.c); check('down at end ' + v.key, isDown(v.m7), v.m7);
  }
  R.notes.measured = victims.filter((v) => v.m2).length;
  R.notes.sample = victims.slice(0, 4).map((v) => [v.key, v.m2, v.m7]);
  await shot('corpses_wide');
  view(X - 8, gy(X, Z) + 3.2, Z - 9, X - 6, gy(X, Z) + 0.2, Z);
  await run(0.2);
  await shot('corpses_close');
  view(X + 12, gy(X, Z) + 3, Z + 1, X + 15, gy(X, Z), Z + 4);
  await run(0.2);
  await shot('corpses_car');
  // ---- far away kill (procedural LOD, freeze-rate animation), then walk the camera up to it
  const far = C.create({ preset: 'civilian', seed: 999, kind: 'ped', position: [X + 2, gy(X + 2, Z + 60), Z + 60], yaw: 0 });
  far.move(1, 0, 1.6);
  view(X, gy(X, Z) + 3, Z - 80, X, gy(X, Z) + 1, Z - 120);
  await run(1);
  far.takeDamage(400, { type: 'bullet', source: pc, direction: new THREE.Vector3(0, 0, 1) });
  await run(3);
  view(X - 1, gy(X, Z) + 2.5, Z + 55, X + 2, gy(X, Z), Z + 60);
  await run(0.5);
  R.notes.farSeen = measure(far);
  check('far kill seen down', isDown(R.notes.farSeen), R.notes.farSeen);
  await shot('corpse_far_seen');
  // ---- live pedestrians from the peds system, killed where they walk
  game.cameraRig.endCinematic(0);
  await run(4);
  const live = (game.peds.list || []).filter((c) => c.alive && !c.vehicle).slice(0, 8);
  R.notes.livePeds = live.length;
  live.forEach((c, i) => { if (i % 2) c.takeDamage(500, { type: 'bullet', source: pc, direction: new THREE.Vector3(0, 0, 1) }); else c.kill({ type: 'melee', source: pc, direction: new THREE.Vector3(1, 0, 0) }); });
  await run(2.5);
  live.forEach((c, i) => { const m = measure(c); check('live ped down ' + i, isDown(m) || !C.list.includes(c), m); });
  Q.finish();
} catch (e) {
  R.fails.push('exception ' + (e && e.stack || e));
  Q.finish();
}
