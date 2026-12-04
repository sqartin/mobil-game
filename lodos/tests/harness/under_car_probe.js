// Investigation probe: how characters end up under cars. Cars driven at speed into standing peds / the player, then
// braked hard; cars dropped / tipped onto standing characters; cars parked on corpses. Reports, per case, how long the
// character stays with its hips inside a vehicle footprint (stop = under a stopped car, up = standing, late = still
// down after the knock-down time, dead = corpse) and where it ends. A kinematic (far-LOD) ped inside a parked car.
//   node tools/harness.mjs tests/harness/under_car_probe.js --seconds 1400 --mobile --quality potato
// (globalThis.__qaArgs = 'only=hit|drop|tip|dead|kin' in a wrapper entry runs one group)
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { bootQA } from './qa_common.js';
import { BONE as B } from '../../src/entities/characterModel.js';

const Q = await bootQA();
const { game, R, check, run, putFoot, closeMenus } = Q;
const { player, characters: C, vehicles } = game;
const r2 = (v) => Math.round(v * 100) / 100;
const Z = -436;
const deckY = (x, z) => game.world.heightAt(x, z);
const _v = new THREE.Vector3(), _cp = new CANNON.Vec3(), _cl = new CANNON.Vec3();
const args = location.search + (globalThis.__qaArgs || '');
const ONLY = (args.match(/only=(\w+)/) || [])[1] || '';

/** hips (or feet) point inside a vehicle's hull footprint (body frame, all chassis boxes), below its top → vehicle. */
function underOf(c) {
  c.group.updateWorldMatrix(true, true);
  const hp = c.model.bones[B.HIPS].getWorldPosition(_v);
  for (const v of vehicles.list) {
    const b = v.body; if (!b || !b.shapes || v.def.kind === 'boat') continue;
    if (Math.hypot(hp.x - b.position.x, hp.z - b.position.z) > v.def.length) continue;
    _cp.set(hp.x, hp.y, hp.z); b.pointToLocalFrame(_cp, _cl);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let k = 0; k < b.shapes.length; k++) {
      const he = b.shapes[k].halfExtents, o = b.shapeOffsets[k];
      if (!he) continue;
      x0 = Math.min(x0, o.x - he.x); x1 = Math.max(x1, o.x + he.x); z0 = Math.min(z0, o.z - he.z); z1 = Math.max(z1, o.z + he.z);
      y0 = Math.min(y0, o.y - he.y); y1 = Math.max(y1, o.y + he.y);
    }
    if (_cl.x > x0 + 0.1 && _cl.x < x1 - 0.1 && _cl.z > z0 + 0.1 && _cl.z < z1 - 0.1 && _cl.y < y1 - 0.2 && _cl.y > y0 - 2) return v;
  }
  return null;
}
const probe = { c: null, stopUnder: 0, under: 0, upUnder: 0, downUnderLate: 0, deadUnder: 0, t: 0 };
game.addSystem('qaUnderProbe', {
  fixedUpdate(h) {
    const c = probe.c; if (!c) return;
    probe.t += h;
    if (!C.list.includes(c)) return;
    const u = underOf(c);
    if (!u) return;
    probe.under += h;
    if (Math.hypot(u.velocity.x, u.velocity.z) < 0.5) probe.stopUnder += h;
    const st = c.state;
    if (!c.alive) probe.deadUnder += h;
    else if (st !== 'ragdoll') probe.upUnder += h;
    else if (c._ragT > c._ragDur + 1) probe.downUnderLate += h;
  },
});
let push = [];
game.addSystem('qaCruise', {
  fixedUpdate() {
    for (const p of push) {
      const v = p.car, b = v.body; if (!b || p.done) continue;
      const along = (v.position.x - p.untilX) * Math.sign(p.vx);
      if (along >= 0) {
        p.done = true;
        if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; v.controls.handbrake = 1; }
        continue;
      }
      b.velocity.x = p.vx; b.velocity.z = 0; b.angularVelocity.y = 0; b.wakeUp();
    }
  },
});
const watchC = (c) => { probe.c = c; probe.stopUnder = probe.under = probe.upUnder = probe.downUnderLate = probe.deadUnder = probe.t = 0; };
function car(type, x, z, yaw = Math.PI / 2, dy = 0.5) { return vehicles.spawn(type, { position: [x, deckY(x, z) + dy, z], yaw }); }
const res = R.notes.cases = {};
let X = -150;
const subject = (k, dead) => {
  let c;
  if (k === 'player') { c = player.character; putFoot(X, Z, -Math.PI / 2); if (!c.alive) c.revive(); }
  else { c = C.create({ preset: 'civilian', seed: 31 + X, kind: 'ped', position: [X, deckY(X, Z), Z], yaw: -Math.PI / 2 }); }
  return c;
};
function end(c) {
  const u = underOf(c);
  return { st: c.state, alive: c.alive, underEnd: u ? u.type : null, under: r2(probe.under), stop: r2(probe.stopUnder), upUnder: r2(probe.upUnder), downLate: r2(probe.downUnderLate), deadUnder: r2(probe.deadUnder) };
}
const cleanup = (c, vs) => { push = []; for (const v of vs) vehicles.despawn(v); if (c !== player.character) C.remove(c); else if (!c.alive) c.revive(); X += 30; probe.c = null; };
try {
  game.setMode('play'); closeMenus();
  for (const s of ['peds', 'traffic', 'police', 'npcs']) if (game[s] && game[s].setEnabled) game[s].setEnabled(false);
  if (game.wanted) game.wanted.suppressed = true;
  player.invulnerable = true;
  putFoot(-60, Z, 0); player.setControl(false);
  await run(1);
  // ---- A) hit at speed, then brake hard right after the impact
  if (!ONLY || ONLY === 'hit') for (const type of ['sedan', 'super', 'suv', 'van', 'otobus']) for (const sp of [7, 14, 22]) for (const k of ['ped', 'player']) {
    const c = subject(k); await run(0.4);
    const v = car(type, X - 40, Z, Math.PI / 2); await run(0.5);
    if (k === 'player') c.invulnerable = true;
    watchC(c);
    push.push({ car: v, vx: sp, untilX: X - v.def.length * 0.5 + 0.2 });
    await run(9);
    res[`hit_${type}_${sp}_${k}`] = end(c);
    if (k === 'player') c.invulnerable = false;
    cleanup(c, [v]);
  }
  // ---- B) a car dropped onto a standing character from 1.2 m
  if (!ONLY || ONLY === 'drop') for (const type of ['sedan', 'super', 'van', 'truck', 'otobus']) for (const k of ['ped', 'player']) {
    const c = subject(k); await run(0.4); watchC(c);
    const v = car(type, X + 0.3, Z + 0.2, Math.PI / 2 + 0.2, 1.7);
    await run(6);
    res[`drop_${type}_${k}`] = end(c);
    cleanup(c, [v]);
  }
  // ---- C) a car tipping over onto a character (spawned on its side next to the character)
  if (!ONLY || ONLY === 'tip') for (const type of ['sedan', 'van']) for (const k of ['ped', 'player']) {
    const c = subject(k); await run(0.4); watchC(c);
    const v = car(type, X, Z - 1.9, Math.PI / 2, 1.2);
    // rolled 69° and rolling on towards +z (the character)
    const b = v.body, qq = new CANNON.Quaternion(), qy = new CANNON.Quaternion();
    qq.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), 1.2); qy.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), Math.PI / 2);
    b.quaternion.copy(qq.mult(qy)); b.angularVelocity.set(2.0, 0, 0); b.wakeUp();
    await run(6);
    res[`tip_${type}_${k}`] = end(c);
    cleanup(c, [v]);
  }
  // ---- D) a corpse and a car parked over it
  if (!ONLY || ONLY === 'dead') for (const type of ['sedan', 'van']) {
    const c = subject('ped'); await run(0.4); c.kill(); await run(2); watchC(c);
    const v = car(type, X - 10, Z); await run(0.4);
    push.push({ car: v, vx: 4, untilX: X });
    await run(6);
    res[`dead_${type}`] = end(c);
    cleanup(c, [v]);
  }
  // ---- E) a kinematic (physics LOD off) ped with a car parked on it, then physics back on
  if (!ONLY || ONLY === 'kin') {
    const c = subject('ped'); await run(0.4); c.setPhysics(false); watchC(c);
    const v = car('sedan', X + 0.2, Z + 0.1, Math.PI / 2); await run(1.5);
    res.kin_before = end(c);
    c.setPhysics(true); await run(3);
    res.kin_after = end(c);
    cleanup(c, [v]);
  }
  Q.finish();
} catch (e) {
  R.fails.push('exception ' + (e && e.stack || e));
  Q.finish();
}
