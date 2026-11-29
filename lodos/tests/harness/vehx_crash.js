// Vehicle-vehicle collisions on the flat proving ground (vehphys_lib rig): light / medium / hard impacts between
// cars of very different heights (super vs SUV, hatch vs van, sport vs pickup …), rear-end / head-on / T-bone / offset,
// and slow "push" contacts. Measures: how far a car rises (climbing on top), tilt, footprint overlap (2D SAT
// penetration of the two body rectangles — interpenetration), final stacking, and the crash sound events (counted by
// the recorder audio: one sound per impact, no machine-gun repeats).
//   node tools/harness.mjs tests/harness/vehx_crash.js --seconds 400
import * as THREE from 'three';
import { bootRig, run, setControls, hold, r2, pose } from './vehphys_lib.js';

const rig = await bootRig();
const { game, rec } = rig;
const R = { rows: [], fails: [] };
const fail = (n, info) => { R.fails.push(n + ' ' + JSON.stringify(info)); console.error('[FAIL]', n, JSON.stringify(info)); };

// footprint rectangle (x, z centre, yaw, half length, half width) of a vehicle
function rect(v, o) {
  o.x = v.position.x; o.z = v.position.z; o.yaw = v.yaw; o.hl = v.def.length / 2 - 0.08; o.hw = v.def.width / 2 - 0.05;
  return o;
}
const ra = {}, rb = {};
// 2D SAT penetration depth between two oriented rectangles (0 = apart / touching)
function overlap(a, b) {
  let best = Infinity;
  for (const r of [a, b]) {
    for (let k = 0; k < 2; k++) {
      const ang = r.yaw + (k ? Math.PI / 2 : 0), ax = Math.sin(ang), az = Math.cos(ang);
      const proj = (q) => {
        const c = q.x * ax + q.z * az;
        const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw), lx = Math.cos(q.yaw), lz = -Math.sin(q.yaw);
        const e = Math.abs(fx * ax + fz * az) * q.hl + Math.abs(lx * ax + lz * az) * q.hw;
        return [c - e, c + e];
      };
      const [a0, a1] = proj(a), [b0, b1] = proj(b);
      const d = Math.min(a1 - b0, b1 - a0);
      if (d <= 0) return 0;
      if (d < best) best = d;
    }
  }
  return best;
}

const counts = () => { const a = rec.calls.audio; return (a.crash_tap || 0) + (a.crash_small || 0) + (a.crash_medium || 0) + (a.crash_big || 0); };

/**
 * One scenario: `a` drives into the parked `b`. kind: 'rear' (same heading), 'head' (opposite), 'tbone' (b turned 90°),
 * 'offset' (head-on, 0.8 m lateral offset). push = keep the throttle on after the contact for `push` seconds.
 */
function scenario(ta, tb, kind, speed, push = 0) {
  for (const v of game.vehicles.list.slice()) game.vehicles.despawn(v);
  const x0 = 0, z0 = 0;
  const lb = game.vehicles.spawn(tb, { position: [x0, 0, z0], yaw: kind === 'tbone' ? Math.PI / 2 : kind === 'rear' ? 0 : Math.PI });
  const off = kind === 'offset' ? 0.8 : 0;
  const gap = 26 + game.vehicles.list[0].def.length;
  const la = game.vehicles.spawn(ta, { position: [x0 + off, 0, z0 - gap], yaw: 0 });
  run(game, 0.8);
  const yA0 = la.body.position.y, yB0 = lb.body.position.y;
  // run-up: hold the target speed until the noses meet
  let contactT = -1, t = 0;
  const audio0 = counts();
  run(game, 12, () => {
    t += 1 / 60;
    hold(la, speed);
    const d = lb.position.z - la.position.z - (la.def.length / 2 + (kind === 'tbone' ? lb.def.width / 2 : lb.def.length / 2));
    return d < 0.6;
  });
  const vAt = r2(la.speed);
  let maxRiseA = 0, maxRiseB = 0, minUy = 1, maxOver = 0, overSum = 0, n = 0;
  const step = () => {
    maxRiseA = Math.max(maxRiseA, la.body.position.y - yA0); maxRiseB = Math.max(maxRiseB, lb.body.position.y - yB0);
    minUy = Math.min(minUy, pose(la).uy, pose(lb).uy);
    const o = overlap(rect(la, ra), rect(lb, rb));
    maxOver = Math.max(maxOver, o); overSum += o; n++;
  };
  // impact + aftermath: throttle off (or pushing), then brake
  run(game, 0.4 + push, () => { if (push > 0) setControls(la, 0.6); else setControls(la, 0, 0); step(); });
  run(game, 2.5, () => { setControls(la, 0, 0.6); step(); });
  const endOver = overlap(rect(la, ra), rect(lb, rb));
  const row = {
    a: ta, b: tb, kind, speed, push, vAt,
    riseA: r2(maxRiseA), riseB: r2(maxRiseB), minUy: r2(minUy), maxOver: r2(maxOver), meanOver: r2(overSum / Math.max(1, n), 3), endOver: r2(endOver),
    endYA: r2(la.body.position.y - yA0), endYB: r2(lb.body.position.y - yB0),
    sounds: counts() - audio0,
  };
  R.rows.push(row);
  // checks: nobody ends on top of the other / under it, no deep overlap
  const lim = speed <= 4 ? 0.12 : speed <= 9 ? 0.25 : 0.45;
  if (Math.max(row.endYA, row.endYB) > 0.25 || Math.min(row.endYA, row.endYB) < -0.25) fail('stacked', row);
  if (Math.max(row.riseA, row.riseB) > (speed <= 9 ? 0.3 : 0.7)) fail('climbed', row);
  if (row.endOver > 0.06) fail('interpenetrating at rest', row);
  if (row.maxOver > lim) fail('deep overlap', row);
  if (row.sounds > 2 + (push > 0 ? 1 : 0)) fail('crash sound repeats', row);
  if (row.sounds < 1) fail('no crash sound', row);
  return row;
}

const PAIRS = [['hatch', 'sedan'], ['super', 'suv'], ['sport', 'pickup'], ['hatch', 'van'], ['yildirim', 'suv'], ['suv', 'super'], ['sedan', 'sedan'], ['pickup', 'hatch'], ['kartal', 'sedan']];
const KINDS = ['rear', 'head', 'tbone', 'offset'];
for (const [a, b] of PAIRS) {
  for (const kind of KINDS) {
    for (const sp of [3, 8, 16]) scenario(a, b, kind, sp);
  }
  scenario(a, b, 'rear', 2.5, 2.5);       // slow push into a parked car
}
// scraping along a wall: one impact sound, then the 'scrape' loop (no machine-gun crash sounds while sliding)
{
  for (const v of game.vehicles.list.slice()) game.vehicles.despawn(v);
  rig.addBox([502.2, 1, 100], [0.3, 1, 90]);
  game.camera.position.set(496, 4, 60); game.camera.lookAt(500, 1, 70);         // impact audio / scrape only near the camera
  const v = game.vehicles.spawn('sedan', { position: [500.4, 0, 20], yaw: 0 });
  run(game, 0.6);
  const a0 = counts(), l0 = rec.calls.loops.scrape || 0;
  run(game, 4, () => { hold(v, 12); });
  let slid = 0;
  run(game, 3, () => { hold(v, 12); v.controls.steer = -0.08; if (v._scrapeSnd) slid++; });
  const row = { scrape: true, sounds: counts() - a0, loops: (rec.calls.loops.scrape || 0) - l0, slidFrames: slid, x: r2(v.position.x), speed: r2(v.speed) };
  R.scrape = row;
  if (row.loops < 1 || row.slidFrames < 60) fail('no scrape loop along the wall', row);
  if (row.sounds > 3) fail('crash sounds repeat while scraping', row);
}

R.summary = {
  scrape: R.scrape,
  n: R.rows.length, fails: R.fails.length,
  maxRise: r2(Math.max(...R.rows.map((r) => Math.max(r.riseA, r.riseB)))),
  maxEndOver: r2(Math.max(...R.rows.map((r) => r.endOver))),
  maxSounds: Math.max(...R.rows.map((r) => r.sounds)),
};
R.errors = game.errors.map(String);
window.__harnessResult = R;
window.__harnessDone = true;
