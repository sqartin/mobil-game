// Tank gunnery checks (gameplay/tankCannon.js + gameplay/tankGun.js) on the data-only police world:
//   A  police tank at 5 stars tracks the player (turret), fires shells (every 4–6 s) and lands them near a player who
//      stands still; coax MG at a player on foot; holds fire when a cop stands at the aim point
//   B  player in a tank: turret follows the camera aim (rate-limited), camera free look is held while the hull turns
//   C  player tank fires (tankGun.fire / touch FIRE button on --mobile) and one shell destroys a car; reload ~2.5 s + HUD
//   D  screenshots: muzzle flash, explosion
//   node tools/harness.mjs tests/harness/tank_gun.js --seconds 600 [--mobile]
import { bootPolice, THREE, r2 } from './police_common.js';
import { createFx } from '../../src/fx/particles.js';
import { createTankGun } from '../../src/gameplay/tankGun.js';
import { tankCannon, createTankRig } from '../../src/gameplay/tankCannon.js';

const { game, R, check, shot, road, finish } = await bootPolice({ fx: createFx, tankGun: createTankGun });
const { player, wanted, police, vehicles, cameraRig, tankGun } = game;
const adv = (s) => game.advance(s);
const P = () => player.position;
const cannon = tankCannon(game);
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const turretWorldYaw = (v) => wrap(v.yaw + v.model.turret.rotation.y);
const impacts = [];
async function drive(steerKey, sec) {
  await window.__key('KeyW', 'down'); await window.__key(steerKey, 'down');
  for (let i = 0; i < sec * 4; i++) adv(0.25);
  await window.__key(steerKey, 'up'); await window.__key('KeyW', 'up');
  await window.__key('KeyS', 'down'); adv(1.2); await window.__key('KeyS', 'up'); adv(0.3);
}
cannon.onImpact = (p) => impacts.push({ x: p.x, y: p.y, z: p.z, t: game.time.elapsed });

try {
  const at = road(0, 0);
  player.spawn({ x: at.x, z: at.z, yaw: at.yaw });
  adv(1);

  // ---------------------------------------------------------------- A. police tank at 5 stars
  player.character.invulnerable = true;
  wanted.setLevel(5); wanted.lock(true);
  let tk = null, t = 0;
  while (t < 40 && !tk) { adv(0.5); t += 0.5; if (wanted.state !== 'pursuit') wanted.reportSighting(); tk = police.tank; }
  if (!tk) { police.force('tank'); adv(0.5); tk = police.tank; }
  R.n.A0 = { spawnT: t, tank: !!tk };
  check('A: police tank spawns at 5 stars', !!tk, R.n.A0);
  let trackSamples = 0, trackGood = 0, nearAtShot = [], firstShotT = -1;
  if (tk) {
    // bring it closer (straight road ahead of the player) so the test does not depend on the chase route
    const v = tk.vehicle;
    const rd = road(P().x + 45, P().z);
    game.physics.setPose(v.body, rd.x, 1.2, rd.z);
    const impBefore = impacts.length;
    for (let i = 0; i < 160; i++) {
      adv(0.25);
      if (wanted.state !== 'pursuit') wanted.reportSighting();
      const rig = tk.rig;
      if (!rig) break;
      if (rig.stats.shots > 0 && firstShotT < 0) firstShotT = i * 0.25;
      const want = Math.atan2(P().x - v.position.x, P().z - v.position.z);
      if (Math.hypot(P().x - v.position.x, P().z - v.position.z) > 14) { trackSamples++; if (Math.abs(wrap(turretWorldYaw(v) - want)) < 0.25) trackGood++; }
      if (rig.stats.shots >= 4) break;
    }
    adv(2);
    const rig = tk.rig;
    const mine = impacts.slice(impBefore).map((p) => r2(Math.hypot(p.x - P().x, p.z - P().z)));
    R.n.A = { hitKind: rig && rig.lastHitKind, blockInfo: rig && { ...rig.blockInfo }, stats: rig && { ...rig.stats }, firstShotT, track: r2(trackGood / Math.max(1, trackSamples)), impactDist: mine, lastMiss: rig && r2(rig.lastMiss), dist: r2(Math.hypot(P().x - v.position.x, P().z - v.position.z)), los: rig && rig.los, blocked: rig && rig.blocked, health: r2(player.character.health) };
    check('A: turret tracks the player', trackSamples > 5 && trackGood / trackSamples > 0.7, R.n.A);
    check('A: tank fires shells (≥ 2)', rig && rig.stats.shots >= 2, R.n.A);
    check('A: coax machine gun fires at a player on foot', rig && rig.stats.mg > 0, R.n.A);
    // hold fire: a cop standing right at the aim point
    if (rig) {
      const cops = [1.5, -1.5].map((o) => game.npcs.spawn({ preset: 'cop', team: 'police', position: new THREE.Vector3(P().x + o, 0, P().z + 1.5) }));
      const held0 = rig.stats.held, shots0 = rig.stats.shots;
      for (let i = 0; i < 40; i++) { adv(0.25); cops.forEach((cop, k) => { if (cop.character) { cop.character.teleport(P().x + (k ? -1.5 : 1.5), 0, P().z + 1.5, 0); cop.setBehavior('idle'); } }); }
      R.n.A2 = { held: rig.stats.held - held0, shots: rig.stats.shots - shots0, blocked: rig.blocked, info: { ...rig.blockInfo } };
      check('A: holds fire with a cop at the aim point', rig.stats.held > held0 && rig.stats.shots - shots0 <= 1, R.n.A2);
      cops.forEach((c) => c.remove());
    }
  }
  wanted.lock(false); wanted.clear(); police.clear(); adv(1);
  police.setEnabled(false);

  // ---------------------------------------------------------------- A3. gunnery without the police swarm: a lone AI rig
  {
    const v = vehicles.spawn('tank', { position: [P().x + 40, 0.6, P().z + 6], yaw: -Math.PI / 2, color: 0x2c3542 });
    adv(0.5);
    const rig = createTankRig(game, v, { kind: 'npc', team: 'police', name: 'Test Tankı', alive: true, position: v.position, __police: true });
    rig.target = player; rig.engage = true;
    const i0 = impacts.length;
    let k = 0;
    for (; k < 120 && rig.stats.shots < 4; k++) { rig.update(0.25); adv(0.25); }
    for (let j = 0; j < 8; j++) { rig.update(0.25); adv(0.25); }
    const d = impacts.slice(i0).map((p) => r2(Math.hypot(p.x - P().x, p.z - P().z)));
    R.n.A3 = { shots: rig.stats.shots, hits: rig.stats.hits, mg: rig.stats.mg, impactDist: d, t: k * 0.25, dist: r2(Math.hypot(P().x - v.position.x, P().z - v.position.z)), hp: r2(player.character.health) };
    check('A3: AI tank fires every 4–6 s and brackets a player who stands still (last shells < 6 m)', rig.stats.shots >= 3 && d.length >= 3 && Math.min(...d.slice(1)) < 6, R.n.A3);
    rig.dispose(); vehicles.despawn(v); adv(0.2);
  }
  player.character.invulnerable = false;

  // ---------------------------------------------------------------- B. player tank: turret follows the aim
  const sp = road(P().x + 70, P().z - 30);
  const tank = vehicles.spawn('tank', { position: [sp.x, 0.6, sp.z], yaw: sp.yaw });
  adv(0.5);
  const dmgLog = []; R.n.dmgLog = dmgLog;
  { const td = tank.takeDamage; tank.takeDamage = function (a, info) { const r = td.call(this, a, info); if (a > 20 && dmgLog.length < 12) dmgLog.push([r2(game.time.elapsed), r2(a), info && info.type, info && info.source && (info.source.kind || info.source.name), r2(this.health)]); return r; }; }
  player.enterVehicle(tank, { instant: true });
  adv(2.5);
  R.n.B0 = { active: tankGun.active, hp: tank.maxHealth, lookHold: cameraRig.lookHold, hud: !!document.querySelector('#tank-hud.on') };
  check('B: tankGun active in the tank (armour, lookHold, HUD)', tankGun.active && tank.maxHealth >= 4000 && cameraRig.lookHold && R.n.B0.hud, R.n.B0);
  // steer the aim ray to a world heading 90° right of the hull and watch the turret follow at its turn rate
  const origAim = cameraRig.aimRay.bind(cameraRig);
  let aimYaw = wrap(turretWorldYaw(tank) - Math.PI / 2);
  cameraRig.aimRay = (o, d) => { o.set(tank.position.x, tank.position.y + 3.5, tank.position.z); d.set(Math.sin(aimYaw), -0.02, Math.cos(aimYaw)).normalize(); return d; };
  const y0 = turretWorldYaw(tank);
  adv(0.5);
  const y05 = turretWorldYaw(tank);
  adv(1.5);
  const y2 = turretWorldYaw(tank);
  R.n.B = { start: r2(wrap(y0 - aimYaw)), after05: r2(wrap(y05 - aimYaw)), after2: r2(wrap(y2 - aimYaw)), aimErr: r2(tankGun.aimError) };
  check('B: turret turns toward the aim, rate-limited', Math.abs(wrap(y05 - aimYaw)) > 0.4 && Math.abs(wrap(y2 - aimYaw)) < 0.06, R.n.B);
  // hull turns, turret keeps the world heading
  const hull0 = tank.yaw;
  const turnHull = (da) => { const yw = tank.yaw + da, b = tank.body; game.physics.setPose(b, b.position.x, b.position.y, b.position.z, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yw)); };
  for (let i = 0; i < 6; i++) { turnHull(-0.2); adv(0.1); }
  adv(0.6);
  R.n.B2 = { hullTurn: r2(wrap(tank.yaw - hull0)), turretErr: r2(wrap(turretWorldYaw(tank) - aimYaw)) };
  check('B: turret holds its world heading while the hull turns', Math.abs(R.n.B2.hullTurn) > 0.3 && Math.abs(R.n.B2.turretErr) < 0.12, R.n.B2);
  cameraRig.aimRay = origAim;
  // camera lookHold: the camera keeps its world yaw while the hull turns
  const camYaw0 = cameraRig.yaw;
  for (let i = 0; i < 6; i++) { turnHull(0.2); adv(0.1); }
  adv(0.5);
  await drive('KeyD', 0.75);
  R.n.B3 = { camDelta: r2(wrap(cameraRig.yaw - camYaw0)), hull: r2(tank.yaw), alive: tank.alive, inWater: !!game.world.isWater(tank.position.x, tank.position.z) };
  check('B: camera free look held in world heading', Math.abs(R.n.B3.camDelta) < 0.15, R.n.B3);

  // ---------------------------------------------------------------- C. fire at a car and destroy it
  const fwd = new THREE.Vector3(Math.sin(tank.yaw), 0, Math.cos(tank.yaw));
  const car = vehicles.spawn('sedan', { position: [tank.position.x + fwd.x * 38, 0.5, tank.position.z + fwd.z * 38], yaw: tank.yaw + 1.2 }) || vehicles.spawn(Object.keys(vehicles.defs || {})[0] || 'sedan', { position: [tank.position.x + fwd.x * 38, 0.5, tank.position.z + fwd.z * 38] });
  adv(0.5);
  R.n.car = car ? { type: car.type, hp: car.health } : null;
  cameraRig.aimRay = (o, d) => { o.set(tank.position.x, tank.position.y + 3.2, tank.position.z); d.set(car.position.x - o.x, car.position.y + 0.4 - o.y, car.position.z - o.z).normalize(); return d; };
  adv(2.5);
  // side camera for the screenshots
  const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
  cameraRig.cinematic({ position: [tank.position.x + side.x * 14 + fwd.x * 8, 4.5, tank.position.z + side.z * 14 + fwd.z * 8], lookAt: [tank.position.x + fwd.x * 14, 1.8, tank.position.z + fwd.z * 14], fov: 60 });
  adv(0.3);
  const shots0 = tankGun.stats.shots, imp0 = impacts.length;
  let usedTouch = false;
  if (game.isTouch || game.isMobile) {      // a neutral tap makes 'touch' the active scheme (shows the touch layer)
    await window.__touch([{ id: 5, x: innerWidth * 0.5, y: 30 }], 'start'); adv(1 / 60);
    await window.__touch([{ id: 5, x: innerWidth * 0.5, y: 30 }], 'end'); adv(1 / 60);
    await shot('C_touch_layout');
  }
  const tr = game.input.touch && game.input.touch.rect ? game.input.touch.rect('vfire') : null;
  R.n.vfire = tr ? { visible: tr.visible, x: r2(tr.cx), y: r2(tr.cy), scheme: game.input.scheme } : null;
  if (game.input.scheme === 'touch' && tr && tr.visible) {
    usedTouch = true;
    await window.__touch([{ id: 7, x: tr.cx, y: tr.cy }], 'start');
    adv(1 / 60);
    await window.__touch([{ id: 7, x: tr.cx, y: tr.cy }], 'end');
  } else tankGun.fire();
  adv(1 / 60); adv(1 / 60);
  await shot('C_muzzle_flash');
  const fired = tankGun.stats.shots > shots0;
  R.n.C0 = { fired, usedTouch, reload: r2(tankGun.reload), hudLoading: !!document.querySelector('#tank-hud.loading'), label: (document.querySelector('#tank-hud .lbl') || {}).textContent };
  check('C: main gun fires' + (usedTouch ? ' (touch FIRE button)' : ''), fired && tankGun.reload > 2, R.n.C0);
  check('C: HUD shows the reload', R.n.C0.hudLoading && /DOLDURULUYOR/.test(R.n.C0.label || ''), R.n.C0);
  // second shot right away is refused (reloading)
  const refused = !tankGun.fire();
  // second camera near the car for the impact
  cameraRig.cinematic({ position: [car.position.x + side.x * 13 - fwd.x * 9, 4, car.position.z + side.z * 13 - fwd.z * 9], lookAt: [car.position.x, 1.5, car.position.z], fov: 60, blend: 0 });
  let boomShot = false;
  for (let i = 0; i < 40; i++) {
    adv(1 / 30);
    if (!boomShot && impacts.length > imp0 && game.time.elapsed - impacts[impacts.length - 1].t > 0.1) { boomShot = true; await shot('D_explosion'); }
  }
  adv(2);
  R.n.C = { carAlive: car.alive, carHp: r2(car.health), refused, impacts: impacts.length, lastImpactToCar: impacts.length ? r2(Math.hypot(impacts[impacts.length - 1].x - car.position.x, impacts[impacts.length - 1].z - car.position.z)) : -1, tankHp: r2(tank.health), ready: tankGun.ready };
  check('C: one shell destroys the car', car.alive === false, R.n.C);
  check('C: reload refuses a second shot, ready after ~2.5 s', refused && tankGun.ready, R.n.C);
  check('C: own blast barely scratches the tank', tank.health > tank.maxHealth * 0.9, R.n.C);
  // coax MG from the player's tank (aim held)
  const origDown = game.input.down.bind(game.input);
  game.input.down = (a) => a === 'aim' || origDown(a);
  adv(1);
  game.input.down = origDown;
  R.n.C2 = { mg: tankGun.stats.mg };
  check('C: coax machine gun fires (aim held)', tankGun.stats.mg > 0, R.n.C2);
  cameraRig.endCinematic(0);
  cameraRig.aimRay = origAim;
  adv(0.5);
  await shot('E_tank_hud');
  // leaving the tank turns everything off
  player.exitVehicle({ instant: true });
  adv(0.5);
  R.n.E = { active: tankGun.active, lookHold: cameraRig.lookHold, hud: !!document.querySelector('#tank-hud.on'), shellsActive: cannon.active };
  check('E: leaving the tank resets gun state', !tankGun.active && !cameraRig.lookHold && !R.n.E.hud, R.n.E);
  R.n.cannon = { ...cannon.stats };
} catch (err) {
  R.fails.push('exception: ' + (err && err.stack || err));
}
check('no game errors', game.errors.length === 0, game.errors.length);
finish();
