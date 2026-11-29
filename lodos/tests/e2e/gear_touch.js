// e2e (built game, touch): parachute + jetpack with the touch joystick. Freefall / canopy turn directions (stick right =
// turn right as seen by the chase camera, forward = dive, back = flare), open with the touch JUMP button, gear sounds
// silenced after the landing / on pause / on entering a vehicle, bail-out of a plane with the touch exit button (the
// abandoned plane's engine must not follow the parachutist), jetpack moves camera-relative.
//   node tools/e2e.mjs tests/e2e/gear_touch.js --name gear_touch --mobile --quality potato --timeout 600
const r = {};
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
const R = (v) => Math.round(v * 100) / 100;
await sleep(1200);
const fp = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await fp;
await sleep(4000);
if (game.missions.active) { game.missions.abort(); await sleep(500); }
if (game.ui.menus && game.ui.menus.isOpen) game.ui.menus.hide();
try { game.devmenu.cheats.setPoliceOff(true); } catch (e) { /* none */ }
const pl = game.player, G = game.gear, T = game.input.touch, cam = game.cameraRig;
// audio loop bookkeeping: every loop handle created from now on
const A = game.audio, live = [];
const origLoop = A.loop.bind(A);
A.loop = (name, o) => { const h = origLoop(name, o); if (h) live.push({ name, h }); return h; };
const loud = (maxDist = 400) => live.filter((x) => x.h.alive !== false && x.h.volume > 0.01 && (!x.h.spatial || Math.hypot(x.h.x - pl.position.x, x.h.z - pl.position.z) < maxDist)).map((x) => x.name);
const STICK = { x: 110, y: 300 };
const stick = async (dx, dy) => { await touch([{ id: 1, ...STICK }], 'start'); await step(0.05); await touch([{ id: 1, x: STICK.x + dx, y: STICK.y + dy }], 'move'); };
const release = async () => { await touch([], 'end'); await step(0.1); };
const tapCtl = async (name) => { const q = T.rect(name); if (!q || !q.visible) return false; await touch([{ id: 6, x: q.cx, y: q.cy }], 'start'); await sleep(60); await step(0.05); await touch([], 'end'); return true; };
const camYaw = () => Math.atan2(cam.forwardXZ.x, cam.forwardXZ.z);
const dAng = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

const rw = game.world.poi('airport_runway_start');
pl.teleport(rw.x + 300, undefined, rw.z, Math.PI / 2); await step(1.5);

// ---------------------------------------------------------------- 1. freefall directions
assert(G.skydive(1400), 'skydive');
await step(1.5);
assert(G.parachute === 'fall', 'freefall ' + G.parachute);
let h0 = G.para.heading, c0 = camYaw();
await stick(60, 0); await step(1.2);
r.fallRight = { moveX: R(game.input.moveX), dh: R(dAng(G.para.heading, h0)), dCam: R(dAng(camYaw(), c0)) };
await release();
// yaw grows to the LEFT (yaw 0 = +Z, +X = left): a right turn makes heading and camera yaw shrink
assert(r.fallRight.moveX > 0.5 && r.fallRight.dh < -0.5, 'freefall: stick right turns right ' + JSON.stringify(r.fallRight));
assert(r.fallRight.dCam < -0.2, 'freefall: the camera follows the right turn ' + JSON.stringify(r.fallRight));
h0 = G.para.heading;
await stick(-60, 0); await step(1.2);
r.fallLeft = { dh: R(dAng(G.para.heading, h0)) };
await release();
assert(r.fallLeft.dh > 0.5, 'freefall: stick left turns left ' + JSON.stringify(r.fallLeft));
await step(1.5);
const vy0 = pl.velocity.y, hs0 = Math.hypot(pl.velocity.x, pl.velocity.z);
await stick(0, -60); await step(2.5);
r.dive = { vy0: R(vy0), vy1: R(pl.velocity.y), hs0: R(hs0), hs1: R(Math.hypot(pl.velocity.x, pl.velocity.z)), moveY: R(game.input.moveY) };
// forward = along the heading (away from the camera)
const fwdDot = (pl.velocity.x * Math.sin(G.para.heading) + pl.velocity.z * Math.cos(G.para.heading));
r.dive.fwd = R(fwdDot);
await release();
assert(r.dive.moveY > 0.5 && r.dive.vy1 < r.dive.vy0 - 3 && r.dive.fwd > 6, 'freefall: stick forward dives forward ' + JSON.stringify(r.dive));
assert(G.soundsPlaying() >= 1, 'freefall wind playing');
await shot('freefall');
// open with the touch JUMP button
const opened = await tapCtl('jump');
await step(0.3);
assert(opened && G.parachute === 'open', 'canopy opened with the touch jump button ' + G.parachute);
await step(3);
assert(G.soundsPlaying() === 0, 'freefall wind stopped under the canopy (' + G.soundsPlaying() + ')');

// ---------------------------------------------------------------- 2. canopy directions
h0 = G.para.heading; c0 = camYaw();
await stick(60, 0); await step(2);
r.chuteRight = { dh: R(dAng(G.para.heading, h0)), dCam: R(dAng(camYaw(), c0)) };
await release();
assert(r.chuteRight.dh < -0.6 && r.chuteRight.dCam < -0.2, 'canopy: stick right turns right ' + JSON.stringify(r.chuteRight));
await shot('canopy_right');
h0 = G.para.heading;
await stick(-60, 0); await step(2);
r.chuteLeft = { dh: R(dAng(G.para.heading, h0)) };
await release();
assert(r.chuteLeft.dh > 0.6, 'canopy: stick left turns left ' + JSON.stringify(r.chuteLeft));
await step(1.5);
const hsA = Math.hypot(pl.velocity.x, pl.velocity.z);
await stick(0, 60); await step(1.6);
r.flare = { hs0: R(hsA), hs1: R(Math.hypot(pl.velocity.x, pl.velocity.z)) };
await release();
assert(r.flare.hs1 < r.flare.hs0 - 1.5, 'canopy: stick back brakes ' + JSON.stringify(r.flare));
// pause while gliding: no gear loop survives the pause
game.setPaused(true); await sleep(200);
r.pausedSounds = G.soundsPlaying();
game.setPaused(false); await step(0.2);
assert(r.pausedSounds === 0, 'no gear sound while paused');
// glide down
let t = 0;
while (G.parachute !== 'none' && t < 160) { await step(0.5); t += 0.5; }
await step(1.5);
r.landed = { st: G.parachute, alive: pl.alive, hp: Math.round(pl.health), gearSounds: G.soundsPlaying(), loud: loud() };
assert(G.parachute === 'none' && pl.alive, 'landed ' + JSON.stringify(r.landed));
assert(r.landed.gearSounds === 0 && r.landed.loud.length === 0, 'no gear / wind sound after the landing ' + JSON.stringify(r.landed));
await shot('landed');

// ---------------------------------------------------------------- 3. bail out of a plane (touch exit) → land → silence
pl.teleport(rw.x + 300, undefined, rw.z, Math.PI / 2); await step(1);
assert(G.dev('plane') && pl.inVehicle, 'in a flying plane');
await step(1.5);
assert(await tapCtl('exit'), 'exit button in the air');
await step(0.4);
assert(!pl.inVehicle && G.parachute === 'fall', 'bailed out with the parachute ' + G.parachute);
await step(2);
await tapCtl('jump'); await step(0.4);
assert(G.parachute === 'open', 'canopy after the bail-out ' + G.parachute);
t = 0;
while (G.parachute !== 'none' && t < 200) { await step(0.5); t += 0.5; }
await step(2);
const ab = game.aircraft.list[0];
r.bail = { st: G.parachute, gearSounds: G.soundsPlaying(), loud: loud(900), plane: ab ? { d: Math.round(ab.position.distanceTo(pl.position)), engine: ab.engineOn } : 'removed' };
assert(G.parachute === 'none' && r.bail.gearSounds === 0, 'bail-out landing: gear silent ' + JSON.stringify(r.bail));
assert(r.bail.loud.indexOf('wind_rush') < 0 && r.bail.loud.indexOf('prop_engine') < 0, 'bail-out landing: no wind / engine drone ' + JSON.stringify(r.bail));

// ---------------------------------------------------------------- 4. jetpack: camera-relative stick, sound off on landing / in a vehicle
assert(G.equipJetpack(true) && G.jetpack, 'jetpack on');
await step(0.5);
{ const q = T.rect('jump'); await touch([{ id: 6, x: q.cx, y: q.cy }], 'start'); await step(1.6); await touch([], 'end'); }
assert(G.jetpackFlying && G.soundsPlaying() === 1, 'jetpack flying with thruster sound ' + G.soundsPlaying());
cam.yaw = 0.7; await step(0.5);
const cy = camYaw(), fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx;      // right of the camera = (−fz, fx)
await stick(0, -60); await step(1.5);
r.jetFwd = { along: R(pl.velocity.x * fx + pl.velocity.z * fz), side: R(pl.velocity.x * rx + pl.velocity.z * rz) };
await release();
await stick(60, 0); await step(1.5);
r.jetRight = { along: R(pl.velocity.x * fx + pl.velocity.z * fz), side: R(pl.velocity.x * rx + pl.velocity.z * rz) };
await release();
assert(r.jetFwd.along > 2 && Math.abs(r.jetFwd.side) < r.jetFwd.along, 'jetpack: stick forward flies along the camera ' + JSON.stringify(r.jetFwd));
assert(r.jetRight.side > 2, 'jetpack: stick right flies to the camera right ' + JSON.stringify(r.jetRight));
// down plate (gear UI touch zone) until landed
{
  const el = document.querySelector('#gear-ui .gu-b[data-id="down"]');
  const b = el && el.getBoundingClientRect();
  assert(!!b && b.width > 0, 'jetpack down plate visible');
  if (b) { await touch([{ id: 6, x: b.x + b.width / 2, y: b.y + b.height / 2 }], 'start'); }
  t = 0; while (G.jetpackFlying && t < 30) { await step(0.3); t += 0.3; }
  await touch([], 'end');
}
await step(1.5);
r.jetLanded = { flying: G.jetpackFlying, sounds: G.soundsPlaying() };
assert(!G.jetpackFlying && r.jetLanded.sounds === 0, 'jetpack landed, thrusters silent ' + JSON.stringify(r.jetLanded));
await shot('jetpack_landed');
// take off again, then get into a car: the jetpack is dropped and silent
{ const q = T.rect('jump'); await touch([{ id: 6, x: q.cx, y: q.cy }], 'start'); await step(0.8); await touch([], 'end'); }
const car = game.devmenu.cheats.spawnVehicle('sedan');
if (car && !pl.inVehicle) pl.enterVehicle(car, { instant: true });
await step(0.3);
r.carSounds = G.soundsPlaying();
assert(!!car && pl.inVehicle && !G.jetpack && r.carSounds === 0, 'jetpack dropped + silent in a vehicle ' + JSON.stringify({ inV: pl.inVehicle, jet: G.jetpack, s: r.carSounds }));
r.errors = game.errors.slice(0, 5);
assert(game.errors.length === 0, 'no game errors');
return r;
