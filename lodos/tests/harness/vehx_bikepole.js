// Two-wheelers into street furniture (full city, bootAll): the player rides a motorbike / scooter / bicycle straight
// into a lamp post, a traffic-light pole, a sign and a bollard. Above a modest impact speed the rider must come off
// (ragdoll), at walking pace he must stay on. Logs the 'vehicle:collision' events (speed, other body) per run.
//   node tools/harness.mjs tests/harness/vehx_bikepole.js --seconds 900 [--mobile --quality potato]
import * as THREE from 'three';
import { bootQA } from './qa_common.js';

const Q = await bootQA();
const { game, R, check, run, drive, release, shot, putFoot, closeMenus } = Q;
const { player } = game;
const rig = game.cameraRig;
const r2 = (v) => Math.round(v * 100) / 100;
const props = game.world.props;
const runs = [];
R.notes.runs = runs;

const hits = [];
game.events.on('vehicle:collision', (e) => {
  if (!e.vehicle.isPlayerVehicle) return;
  const ob = e.other;
  hits.push({ sp: r2(e.speed), kind: e.otherEntity ? (e.otherEntity.propKind || e.otherEntity.kind) : (ob && ob.type === 2 ? 'static' : 'body'), ny: r2(e.normal.y) });
});
let knocked = 0;
game.events.on('prop:knocked', () => { knocked++; });

/** Find a standing prop of `kind` with a clear straight road approach of `len` metres. */
function findTarget(kind, near) {
  const cands = [];
  const W = game.world;
  for (let ring = 0; ring < 10 && !cands.length; ring++) {
    const f = props.find(kind, near.x + (ring % 3 - 1) * 90 * ring, near.z + (Math.floor(ring / 3) - 1) * 90 * ring, 120);
    if (!f) continue;
    const t = { x: f.x, z: f.z, index: f.index };
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      let ok = true;
      for (let d = 2.5; d < 34 && ok; d += 1.5) if (!W.isRoad(t.x + dx * d, t.z + dz * d)) ok = false;
      if (ok) { cands.push({ ...t, dx, dz }); break; }
    }
  }
  return cands[0] || null;
}

async function trial(vtype, kind, speed, near) {
  release();
  putFoot(near.x, near.z, 0); await run(0.3);
  const tg = findTarget(kind, near);
  if (!tg) { runs.push({ vtype, kind, speed, skipped: 'no target' }); return null; }
  const start = 30;
  const sx = tg.x + tg.dx * start, sz = tg.z + tg.dz * start, yaw = Math.atan2(-tg.dx, -tg.dz);
  putFoot(sx + 3, sz, 0); await run(0.6);           // the prop colliders follow the player
  const bike = game.vehicles.spawn(vtype, { position: [sx, game.world.heightAt(sx, sz) + 0.3, sz], yaw });
  await run(0.3);
  player.enterVehicle(bike, { instant: true }); rig.snap?.(true);
  await run(0.3);
  hits.length = 0; knocked = 0;
  let vAt = 0, thrown = false, minD = 99;
  for (let i = 0; i < 120; i++) {
    const d = Math.hypot(bike.position.x - tg.x, bike.position.z - tg.z);
    minD = Math.min(minD, d);
    const e = speed - bike.speed;
    // steer at the pole (right = +1): cross product of forward and the direction to the target
    const tx = (tg.x - bike.position.x) / (d || 1), tz = (tg.z - bike.position.z) / (d || 1);
    const crossY = bike.forward.z * tx - bike.forward.x * tz;
    drive({ throttle: Math.max(0, Math.min(1, e * 0.5 + 0.2)), brake: e < -2 ? 0.4 : 0, steer: d > 4 ? Math.max(-0.6, Math.min(0.6, -crossY * 3)) : 0 });
    if (d > 2.2) vAt = bike.speed;
    await run(0.1);
    if (!player.inVehicle) { thrown = true; break; }
    if (d < 1.6 && Math.abs(bike.speed) < 0.6 && i > 10) break;
    if (minD < 3 && d > minD + 4) break;          // rode past / through
  }
  release(); drive({ throttle: 0, brake: 0, steer: 0 });
  const st = player.character.state;
  if (thrown) { await run(0.2); await shot(`thrown_${vtype}_${kind}`); await run(2.5); }
  const row = { vtype, kind, speed, vAt: r2(vAt), thrown, state: st, knocked, minD: r2(minD), hits: hits.slice(0, 5) };
  runs.push(row);
  release();
  if (player.inVehicle) player.exitVehicle({ instant: true });
  await run(3.5);                 // get up from the ragdoll
  game.vehicles.despawn(bike);
  return row;
}

try {
  game.setMode('play'); closeMenus();
  game.peds?.setEnabled?.(false); game.police?.setEnabled?.(false); game.traffic?.setEnabled?.(false);
  if (game.wanted) game.wanted.suppressed = true;
  game.sky?.setTime?.(13); game.sky?.setTimePaused?.(true);
  const near = { x: player.position.x, z: player.position.z };
  const only = (window.__KINDS || 'lamp,tlPole,sign,bollard').split(',');
  for (const kind of only) {
    const a = await trial('kartal', kind, 11, near);
    // a run counts when the bike actually hit it at speed (bollards sit behind kerbs: the approach can slow / miss)
    const hitAt = (r) => r && r.hits.length ? r.hits[0].sp : 0;
    if (a && !a.skipped && (kind !== 'bollard' || hitAt(a) > 6)) check(`kartal thrown by ${kind} at ${a.vAt}`, a.thrown, a);
    const b = await trial('kumru', kind, 7, near);
    if (b && !b.skipped && (kind !== 'bollard' || hitAt(b) > 4.2)) check(`kumru thrown by ${kind} at ${b.vAt}`, b.thrown, b);
  }
  // moderate speed (below the old 8.5 m/s car-crash bar): a pole that stops the bike still throws the rider
  for (const kind of ['lamp', 'tlPole']) {
    const m = await trial('kartal', kind, 7, near);
    if (m && !m.skipped) check(`kartal thrown by ${kind} at moderate ${m.vAt}`, m.thrown, m);
  }
  const s = await trial('serce', 'lamp', 9, near);
  if (s && !s.skipped) check(`serce thrown by lamp at ${s.vAt}`, s.thrown, s);
  const slow = await trial('kartal', 'lamp', 2.5, near);
  if (slow && !slow.skipped) check('slow bump keeps the rider on', !slow.thrown, slow);
} catch (e) { check('exception', false, String(e && e.stack || e)); }
Q.finish();
