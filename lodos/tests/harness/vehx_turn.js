// Turning ability per type on the flat proving ground: steady-state turning radius at full steer for 5 / 12 / 20 / 30 m/s
// (speed held), the time + distance of a 90° and 180° turn entered at 15 m/s, a slalom (cones 18 m apart at 14 m/s),
// and a high-speed stability probe (full steer at 35 m/s: body slip angle must stay bounded, no spin). Player-driven
// (vehicle.isPlayerVehicle = true: the turning pass of vehiclePhysics applies).
//   node tools/harness.mjs tests/harness/vehx_turn.js --seconds 300
import { bootRig, run, setControls, hold, r2, reset } from './vehphys_lib.js';
const TYPES = (window.__TYPES || 'hatch,sedan,taxi,police,sport,muscle,super,suv,pickup,van,truck,yildirim,kartal,serce,kumru').split(',');
const rig = await bootRig();
const { game } = rig;
const rows = [];
const yawOf = (v) => v.yaw;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function radiusAt(v, speed, steer) {
  reset(game, v, 0, 0, 0);
  run(game, 20, () => { setControls(v); hold(v, speed); return v.speed >= speed - 0.3; });
  // ramp the steer in, then measure the circle over 2 s
  run(game, 1.0, (t) => { hold(v, speed); v.controls.steer = Math.min(steer, t * 2 * steer); });
  let yaw0 = yawOf(v), dist = 0, turned = 0, beta = 0, n = 0;
  const p = v.body.position; let px = p.x, pz = p.z;
  run(game, 2.5, () => {
    hold(v, speed); v.controls.steer = steer;
    const y = yawOf(v); turned += wrap(y - yaw0); yaw0 = y;
    dist += Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z;
    const vx = v.body.velocity.x, vz = v.body.velocity.z;
    if (Math.hypot(vx, vz) > 1) { beta = Math.max(beta, Math.abs(wrap(Math.atan2(vx, vz) - y))); n++; }
  });
  const R = Math.abs(turned) > 1e-3 ? dist / Math.abs(turned) : 999;
  return { R: r2(R, 1), v: r2(v.speed, 1), latG: r2(Math.abs(v.sim.lateralG), 2), betaDeg: r2(beta * 57.3, 1) };
}

function uturn(v, speed, angle) {
  reset(game, v, 0, 0, 0);
  run(game, 20, () => { setControls(v); hold(v, speed); return v.speed >= speed - 0.3; });
  let yaw0 = yawOf(v), turned = 0;
  const p = v.body.position, x0 = p.x, z0 = p.z;
  const t = run(game, 10, () => {
    v.controls.steer = 1; v.controls.throttle = 0.25; v.controls.brake = 0;
    const y = yawOf(v); turned += wrap(y - yaw0); yaw0 = y;
    return Math.abs(turned) >= angle;
  });
  // lateral extent of the manoeuvre (how wide the U-turn is)
  return { t: r2(t, 2), w: r2(Math.abs(p.x - x0), 1), fwd: r2(p.z - z0, 1) };
}

function slalom(v, speed) {
  // cones on the z axis every 18 m; pass them alternately left / right (±2.2 m) with a simple pursuit driver
  reset(game, v, 0, -30, 0);
  run(game, 20, () => { setControls(v); hold(v, speed); return v.speed >= speed - 0.3; });
  const p = v.body.position; let maxErr = 0, k = 0, ok = true;
  const z0 = p.z;
  run(game, 9, () => {
    hold(v, speed);
    const seg = Math.floor((p.z - z0 + 9) / 18), target = (seg % 2 ? 2.2 : -2.2);
    const look = p.z + 9, tx = (Math.floor((look - z0 + 9) / 18) % 2 ? 2.2 : -2.2);
    const want = Math.atan2(tx - p.x, 9);
    const err = wrap(want - v.yaw);
    v.controls.steer = Math.max(-1, Math.min(1, -err * 2.5));        // + = right = −x
    if (p.z - z0 > 9 && Math.abs(p.z - z0 - 9 - seg * 18) < 1) { maxErr = Math.max(maxErr, Math.abs(p.x - target)); k++; }
    if (Math.abs(v.speed) < speed * 0.6) ok = false;
  });
  return { err: r2(maxErr, 2), ok };
}

function stability(v) {
  reset(game, v, 0, 0, 0);
  run(game, 30, () => { setControls(v, 1); return v.speed >= 35; });
  let beta = 0, spin = false;
  run(game, 2.5, () => {
    v.controls.throttle = 0.5; v.controls.steer = 1;
    const vx = v.body.velocity.x, vz = v.body.velocity.z;
    const b = Math.abs(wrap(Math.atan2(vx, vz) - v.yaw));
    beta = Math.max(beta, b); if (b > 1.2) spin = true;
  });
  return { betaDeg: r2(beta * 57.3, 1), spin };
}

for (const id of TYPES) {
  const v = game.vehicles.spawn(id, { position: [0, 0.3, 0], yaw: 0 });
  v.isPlayerVehicle = window.__AI ? false : true;      // the wave 3 turning pass applies to the player's car only
  run(game, 1);
  const row = { id };
  row.R5 = radiusAt(v, 5, 1).R;
  const r12 = radiusAt(v, 12, 1); row.R12 = r12.R; row.g12 = r12.latG;
  const r20 = radiusAt(v, 20, 1); row.R20 = r20.R; row.g20 = r20.latG; row.b20 = r20.betaDeg;
  if (!v.def.pedal) { const r30 = radiusAt(v, 30, 1); row.R30 = r30.R; row.g30 = r30.latG; row.b30 = r30.betaDeg; }
  const u90 = uturn(v, 15, Math.PI / 2); row.t90 = u90.t;
  const u180 = uturn(v, 10, Math.PI); row.t180 = u180.t; row.w180 = u180.w;
  const sl = slalom(v, v.def.pedal ? 7 : 14); row.slalomErr = sl.err; row.slalomOk = sl.ok;
  if (!v.def.pedal && v.def.topSpeed > 140) { const st = stability(v); row.hsBeta = st.betaDeg; row.hsSpin = st.spin; }
  rows.push(row);
  game.vehicles.despawn(v);
}
window.__harnessResult = { rows, errors: game.errors.map(String) };
window.__harnessDone = true;
