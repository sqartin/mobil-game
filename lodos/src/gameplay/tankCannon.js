// tankCannon — the main gun of the 'tank' vehicle (body 'tank', model from ai/armorModel.js: turret / gun / muzzle
// nodes), shared by the AI tank rig (police 5-star armour, the military base sentry) and the player's tank
// (gameplay/tankGun.js). Not a system: one cannon object per game, created lazily, ticked by whoever uses it
// (tick() is frame-guarded, so several callers per frame advance the shells once).
//
//   tankCannon(game) → cannon
//     fire(vehicle, gunner, origin, dir, spec) → bool     launch a pooled shell from origin along dir (unit). spec =
//         { speed, drop, damage, radius, direct, life, spread, proximity, player } (SHELL_AI / SHELL_PLAYER below are the
//         presets; proximity (m): AI shells burst when they pass that close to their rig's target).
//         Feedback: muzzle flash + light, smoke, ground dust under the muzzle, hull recoil impulse (rocks the hull), barrel
//         recoil (kickGun), 'tank_cannon' one-shot (falls back to a pitched-down 'explosion'), camera shake / haptics for
//         a player within 80 m (stronger for the gunner), 'combat:shot' { owner: gunner, position, weapon: 'tank',
//         noise: 150 } (wanted.js counts the player's shots as gunfire; peds / npcs hear it).
//     tick(dt)          advance the shells: one physics ray per shell per frame (STATIC | VEHICLE | CHARACTER | PROP, the
//                       firing tank ignored) + terrain height check; impact → direct damage to the entity struck
//                       (type 'explosion', weapon 'tank'), then combat.explode(point, { radius, damage, source: gunner })
//                       — the combat explosion does the radial / vehicle damage, chain reactions, knock-down, fx, sound,
//                       scorch decal, shake. A shell is drawn as one bright slug mesh plus an fx.tracer streak per frame
//                       (additive particle batch: no extra draw call) and a thin smoke trail.
//     active (shells in flight), stats { fired, impacts, direct }, lastImpact (Vector3) / lastImpactT,
//     onImpact (fn(point, shell)|null: tests), clear() (drop shells in flight), clearOwner(gunner)
//   kickGun(model) / animateGun(model, dt)   barrel recoil animation (gun slides back 0.5 m, returns in ~0.6 s)
//   turretPivot(model, out) → out           world position of the gun trunnion
//   muzzleWorld(model, out, dir?) → out     world muzzle point (+ barrel direction)
//   aimTurret(vehicle, model, point, spec, dt, rates) → aimError (rad)   rotate turret / gun toward a world point with
//                       ballistic elevation for spec, limited by rates { traverse, elevate } (rad/s); elevation limits
//                       ELEV_MIN..ELEV_MAX (hull-relative), stabilised against the hull's pitch along the gun's heading.
//                       Writes model.turret.rotation.y (hull-relative) and model.gun.rotation.x.
//   isTank(vehicle) → bool
//   createTankRig(game, vehicle, gunner, opts?) → rig     AI gunner (re-exported by ai/armor.js for ai/police.js):
//       rig.target (entity|null), rig.engage (bool), rig.update(dt) every frame, rig.dispose(); rig.reload (s),
//       rig.aimError (rad), rig.los (clear line), rig.blocked (a friendly on the line of fire, 2+ friendlies on foot within 3 m of the aim point or 3+ bystanders
//       within 5 m of it; rig.blockInfo { onLine, atImpact, bystanders }),
//       rig.stats { shots, hits (impacts within 5 m of the target), mg (machine-gun rounds), held (shots withheld) },
//       rig.lastMiss (m, impact distance to the target). opts { mg?=true, minRange?=12, maxRange?=125 }.
//       Fires every 4–6 s with the barrel on the aim point (yaw within 0.06 rad, elevation within 0.01 rad — grazing
//       shots are range-sensitive), no building between muzzle and target, nobody friendly /
//       several bystanders in the way, in game mode 'play' while the player has control. Aim: lead 60 % of the target's
//       motion over the shell's flight time plus a "ranging" scatter — the first shot lands ~6 m off, each shot at a
//       target that stayed put closes in (×0.55), a target that keeps moving (> 5 m between shots) widens it again:
//       standing still is deadly, moving is dodgeable. Coaxial machine gun (opts.mg): short rifle bursts (combat.fire,
//       spread ×3) at a target on foot 6–60 m away while the main gun reloads.
import * as THREE from 'three';
import { GROUPS } from '../core/config.js';

const PROX_AI = 2.2;
export const SHELL_AI = Object.freeze({ speed: 85, drop: 4, damage: 210, radius: 6.5, direct: 120, life: 2.6, spread: 0.004, proximity: PROX_AI, player: false });
export const SHELL_PLAYER = Object.freeze({ speed: 125, drop: 3, damage: 320, radius: 7.5, direct: 350, life: 3, spread: 0.0025, proximity: 0, player: true });
export const ELEV_MIN = -0.13, ELEV_MAX = 0.34;
const POOL = 6, MASK = GROUPS.STATIC | GROUPS.VEHICLE | GROUPS.CHARACTER | GROUPS.PROP;
const AI_RELOAD = [4, 6], AI_TRAVERSE = 1.1, AI_ELEVATE = 0.6, AI_TOL = 0.06, AI_PITCH_TOL = 0.01, LEAD = 0.6;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const real = (s) => !!s && !s.isStub;
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const Z = new THREE.Vector3(0, 0, 1);

export const isTank = (v) => !!v && !!v.def && v.def.body === 'tank';

// ------------------------------------------------------------------------------------------------ helpers
const _q = new THREE.Quaternion(), _hp = new THREE.Vector3(), _fw = new THREE.Vector3();
export function muzzleWorld(model, out, dir) {
  const gun = model.gun;
  gun.updateWorldMatrix(true, false);
  out.copy(model.muzzle).applyMatrix4(gun.matrixWorld);
  if (dir) { gun.getWorldQuaternion(_q); dir.copy(Z).applyQuaternion(_q).normalize(); }
  return out;
}
export function turretPivot(model, out) {
  model.gun.updateWorldMatrix(true, false);
  return out.setFromMatrixPosition(model.gun.matrixWorld);
}
export function kickGun(model) { if (model) model.__kick = 1; }
export function animateGun(model, dt) {
  const gun = model && model.gun;
  if (!gun) return;
  if (gun.userData.baseZ === undefined) gun.userData.baseZ = gun.position.z;
  const k = num(model.__kick);
  if (k <= 0) return;
  model.__kick = Math.max(0, k - dt * 1.7);
  const e = model.__kick;
  gun.position.z = gun.userData.baseZ - e * e * 0.5;
}
/** Rotate turret / gun toward a world point (ballistic elevation for spec). Returns the remaining aim error (rad). */
export function aimTurret(vehicle, model, point, spec, dt, rates) {
  const turret = model.turret, gun = model.gun;
  turretPivot(model, _hp);
  const dx = point.x - _hp.x, dz = point.z - _hp.z, dist = Math.max(1, Math.hypot(dx, dz));
  const yawGoal = wrap(Math.atan2(dx, dz) - num(vehicle.yaw));
  const tof = dist / spec.speed;
  let pitchGoal = Math.atan2(point.y - _hp.y + 0.5 * spec.drop * tof * tof, dist);
  // stabiliser: subtract the hull's pitch along the gun's heading (slopes, braking dive, recoil rock)
  const ry = turret.rotation.y;
  const g = vehicle.group;
  if (g && g.quaternion) {
    _fw.set(Math.sin(ry), 0, Math.cos(ry)).applyQuaternion(g.quaternion);
    pitchGoal -= Math.asin(_fw.y < -1 ? -1 : _fw.y > 1 ? 1 : _fw.y);
  }
  pitchGoal = pitchGoal < ELEV_MIN ? ELEV_MIN : pitchGoal > ELEV_MAX ? ELEV_MAX : pitchGoal;
  const dy = wrap(yawGoal - ry), stepY = rates.traverse * dt;
  turret.rotation.y = wrap(ry + (Math.abs(dy) < stepY ? dy : Math.sign(dy) * stepY));
  const pitch = -gun.rotation.x, dp = pitchGoal - pitch, stepP = rates.elevate * dt;
  gun.rotation.x = -(pitch + (Math.abs(dp) < stepP ? dp : Math.sign(dp) * stepP));
  AIM_ERR.yaw = Math.abs(wrap(yawGoal - turret.rotation.y)); AIM_ERR.pitch = Math.abs(pitchGoal + gun.rotation.x);
  return AIM_ERR.yaw + AIM_ERR.pitch;
}
/** Components of the last aimTurret() error (rad). */
export const AIM_ERR = { yaw: 0, pitch: 0 };
/** Turret / gun back to rest (hull forward, level). */
export function restTurret(model, dt, rates) {
  const turret = model.turret, gun = model.gun;
  const ry = turret.rotation.y, stepY = rates.traverse * dt;
  turret.rotation.y = Math.abs(ry) < stepY ? 0 : wrap(ry - Math.sign(ry) * stepY);
  const p = gun.rotation.x, stepP = rates.elevate * dt;
  gun.rotation.x = Math.abs(p) < stepP ? 0 : p - Math.sign(p) * stepP;
}

// ------------------------------------------------------------------------------------------------ shared cannon
let slugGeo = null, slugMat = null;
const _a = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3();
const _imp = { x: 0, y: 0, z: 0 }, _rel = { x: 0, y: 1.3, z: 0 };
const _ignore = [null];
const _ray = { mask: MASK, ignoreBodies: _ignore };
const _fx = { position: new THREE.Vector3(), normal: new THREE.Vector3(), velocity: new THREE.Vector3(), count: 1, scale: 1, color: undefined };
const _snd = { position: new THREE.Vector3(), volume: 1, pitch: 1 }, _snd2 = { volume: 1.1, pitch: 1 };
const _boom = { radius: 6.5, damage: 210, source: null };
const _info = { type: 'explosion', source: null, point: new THREE.Vector3(), direction: new THREE.Vector3(), weapon: 'tank' };
const _shotEvt = { owner: null, position: new THREE.Vector3(), weapon: 'tank', noise: 150 };
const UP = new THREE.Vector3(0, 1, 0);

export function tankCannon(game) {
  if (game.__tankCannon) return game.__tankCannon;
  if (!slugGeo) {
    slugGeo = new THREE.CylinderGeometry(0.07, 0.11, 1.8, 6, 1).rotateX(Math.PI / 2);
    slugMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false, toneMapped: false });
    slugMat.color.multiplyScalar(4);
  }
  const shells = [];
  let lastTick = -1;
  const cannon = {
    stats: { fired: 0, impacts: 0, direct: 0 },
    lastImpact: new THREE.Vector3(), lastImpactT: -1, onImpact: null,
    get active() { let n = 0; for (const s of shells) if (s.active) n++; return n; },
    fire, tick, clear, clearOwner,
  };
  game.__tankCannon = cannon;

  function shell() {
    let s = null, oldest = null;
    for (const x of shells) { if (!x.active) { s = x; break; } if (!oldest || x.t > oldest.t) oldest = x; }
    if (!s && shells.length < POOL) {
      const mesh = new THREE.Mesh(slugGeo, slugMat);
      mesh.visible = false; mesh.frustumCulled = false; mesh.name = 'tankShell';
      game.scene.add(mesh);
      s = { mesh, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, active: false, spec: SHELL_AI, gunner: null, vehicle: null, smokeT: 0 };
      shells.push(s);
    }
    if (!s && oldest) { detonate(oldest, oldest.pos, null, UP); s = oldest; }
    return s;
  }

  function fire(vehicle, gunner, origin, dir, spec) {
    spec = spec || SHELL_AI;
    const s = shell();
    if (!s || !origin || !dir) return false;
    const rng = game.rng;
    _d.copy(dir);
    const sp = num(spec.spread);
    if (sp > 0) { _d.x += (rng.next() - 0.5) * 2 * sp; _d.y += (rng.next() - 0.5) * sp; _d.z += (rng.next() - 0.5) * 2 * sp; }
    _d.normalize();
    s.active = true; s.t = 0; s.smokeT = 0; s.spec = spec; s.gunner = gunner || null; s.vehicle = vehicle || null;
    s.pos.copy(origin); s.vel.copy(_d).multiplyScalar(spec.speed);
    if (vehicle && vehicle.velocity) s.vel.addScaledVector(vehicle.velocity, 0.5);
    s.mesh.position.copy(origin); s.mesh.quaternion.setFromUnitVectors(Z, _d); s.mesh.visible = true;
    cannon.stats.fired++;
    if (vehicle && vehicle.model) kickGun(vehicle.model);
    // hull recoil: an impulse above the centre of mass rocks the hull back
    const b = vehicle && vehicle.body;
    if (b && typeof b.applyImpulse === 'function') {
      try {
        if (b.wakeUp) b.wakeUp();
        const m = num(b.mass, 9000) * 0.55;
        _imp.x = -_d.x * m; _imp.y = 0; _imp.z = -_d.z * m;
        b.applyImpulse(_imp, _rel);
      } catch (err) { /* optional */ }
    }
    const fx = game.fx;
    if (real(fx)) {
      _fx.color = undefined;
      _fx.position.copy(origin); _fx.normal.copy(_d); _fx.velocity.copy(_d).multiplyScalar(6); _fx.count = 2; _fx.scale = 3.6;
      fx.emit('muzzle', _fx);
      _fx.velocity.copy(_d).multiplyScalar(5); _fx.count = 7; _fx.scale = 2; fx.emit('smoke', _fx);
      if (typeof fx.flash === 'function') fx.flash(origin, 0xffb860, 7, 0.14);
      const gy = groundY(origin.x, origin.z);
      if (origin.y - gy < 3.2) {             // blast overpressure kicks up dust under the muzzle
        _fx.position.set(origin.x + _d.x * 1.5, gy + 0.2, origin.z + _d.z * 1.5); _fx.normal.copy(UP); _fx.velocity.set(0, 0, 0);
        _fx.count = 8; _fx.scale = 1.8; fx.emit('dust', _fx);
      }
    }
    const audio = game.audio;
    if (real(audio)) {
      const has = typeof audio.has !== 'function' || audio.has('tank_cannon');
      const name = has ? 'tank_cannon' : 'explosion';
      const o = spec.player ? _snd2 : _snd;
      o.pitch = has ? 1 : 0.55;
      if (!spec.player) _snd.position.copy(origin);
      audio.play(name, o);
    }
    // shake / haptics for the player near the gun (the gunner gets the full kick)
    const rig = game.cameraRig, pp = game.player && game.player.position;
    if (spec.player) {
      if (real(rig) && typeof rig.shake === 'function') rig.shake(0.5, 0.35);
      if (real(game.input) && typeof game.input.vibrate === 'function') game.input.vibrate(70);
    } else if (pp && real(rig) && typeof rig.shake === 'function') {
      const dd = Math.hypot(pp.x - origin.x, pp.z - origin.z);
      if (dd < 80) rig.shake(0.4 * (1 - dd / 80), 0.4);
    }
    _shotEvt.owner = gunner || null; _shotEvt.position.copy(origin);
    if (game.events) game.events.emit('combat:shot', _shotEvt);
    _shotEvt.owner = null;
    return true;
  }

  function groundY(x, z) {
    const w = game.world;
    return real(w) && typeof w.heightAt === 'function' ? num(w.heightAt(x, z)) : 0;
  }

  function tick(dt) {
    const now = game.time.elapsed;
    if (now === lastTick) return;
    lastTick = now;
    if (!(dt > 0)) return;
    const ph = game.physics, fx = game.fx;
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i];
      if (!s.active) continue;
      s.t += dt;
      _a.copy(s.pos);
      s.vel.y -= s.spec.drop * dt;
      s.pos.addScaledVector(s.vel, dt);
      let hit = null;
      if (real(ph)) {
        _ignore[0] = (s.vehicle && s.vehicle.body) || null;
        hit = ph.raycast(_a, s.pos, _ray);
        _ignore[0] = null;
      }
      if (hit) { _t.copy(hit.point); _n.copy(hit.normal); detonate(s, _t, hit.entity, _n); continue; }
      // AI shells: proximity fuse against the rig's target (a near miss still bursts next to it)
      const tg = s.rig && s.rig.target;
      if (tg && tg.position && s.spec.proximity > 0) {
        const tp = tg.position, cy = num(tp.y) + 0.9;
        const sx = s.pos.x - _a.x, sy = s.pos.y - _a.y, sz = s.pos.z - _a.z, l2 = sx * sx + sy * sy + sz * sz;
        let k = l2 > 0 ? ((tp.x - _a.x) * sx + (cy - _a.y) * sy + (tp.z - _a.z) * sz) / l2 : 0;
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        const qx = _a.x + sx * k - tp.x, qy = _a.y + sy * k - cy, qz = _a.z + sz * k - tp.z;
        if (qx * qx + qy * qy + qz * qz < s.spec.proximity * s.spec.proximity) { _t.set(_a.x + sx * k, _a.y + sy * k, _a.z + sz * k); detonate(s, _t, null, UP); continue; }
      }
      const gy = groundY(s.pos.x, s.pos.z);
      if (s.pos.y < gy) {
        // crossed the terrain this frame: back up to the crossing point
        const k = (_a.y - gy) / Math.max(1e-4, _a.y - s.pos.y);
        _t.copy(_a).lerp(s.pos, Math.max(0, Math.min(1, k))); _t.y = gy;
        detonate(s, _t, null, UP);
        continue;
      }
      if (s.t > s.spec.life) { detonate(s, s.pos, null, UP); continue; }       // air burst at the end of its range
      s.mesh.position.copy(s.pos);
      _d.copy(s.vel).normalize();
      s.mesh.quaternion.setFromUnitVectors(Z, _d);
      if (real(fx)) {
        fx.tracer(_a, s.pos, 0xffc45a);
        s.smokeT -= dt;
        if (s.smokeT <= 0) { s.smokeT = 0.05; _fx.color = undefined; _fx.position.copy(_a); _fx.normal.copy(UP); _fx.velocity.set(0, 0.4, 0); _fx.count = 1; _fx.scale = 0.45; fx.emit('tire_smoke', _fx); }
      }
    }
  }

  function detonate(s, point, entity, normal) {
    s.active = false; s.mesh.visible = false;
    _t.copy(point).addScaledVector(normal, 0.3);
    const src = s.gunner;
    cannon.stats.impacts++;
    // direct hit: the entity struck takes the penetrator's damage first
    if (entity && entity !== s.vehicle && typeof entity.takeDamage === 'function' && entity.alive !== false && s.spec.direct > 0) {
      _info.source = src; _info.point.copy(point); _info.direction.copy(s.vel).normalize();
      try { entity.takeDamage(s.spec.direct, _info); cannon.stats.direct++; } catch (err) { if (game._report) game._report('tankCannon', 'direct', err); }
      _info.source = null;
    }
    const cb = game.combat;
    _boom.radius = s.spec.radius; _boom.damage = s.spec.damage; _boom.source = src;
    if (real(cb) && typeof cb.explode === 'function') cb.explode(_t, _boom);
    else if (real(game.fx)) { _fx.color = undefined; _fx.position.copy(_t); _fx.normal.copy(UP); _fx.count = 1; _fx.scale = 1.6; game.fx.emit('explosion', _fx); }
    _boom.source = null;
    cannon.lastImpact.copy(_t); cannon.lastImpactT = game.time.elapsed;
    if (typeof cannon.onImpact === 'function') { try { cannon.onImpact(cannon.lastImpact, s); } catch (err) { /* test hook */ } }
    if (s.rig && typeof s.rig.onImpact === 'function') s.rig.onImpact(cannon.lastImpact, entity);
    s.rig = null; s.gunner = null; s.vehicle = null;
  }

  function clear() { for (const s of shells) { s.active = false; s.mesh.visible = false; s.gunner = null; s.vehicle = null; s.rig = null; } }
  function clearOwner(g) { for (const s of shells) if (s.active && s.gunner === g) { s.active = false; s.mesh.visible = false; s.gunner = null; s.vehicle = null; s.rig = null; } }
  /** Tag the most recently fired shell (the rig wants its impact). */
  cannon._tagLast = (rig) => { let best = null; for (const s of shells) if (s.active && (!best || s.t < best.t)) best = s; if (best) best.rig = rig; };
  return cannon;
}

// ------------------------------------------------------------------------------------------------ AI rig
const _m = new THREE.Vector3(), _dir = new THREE.Vector3(), _aim = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _los = { mask: GROUPS.STATIC, ignoreBodies: [null, null] };
const RATES_AI = { traverse: AI_TRAVERSE, elevate: AI_ELEVATE };

export function createTankRig(game, vehicle, gunner, opts = {}) {
  const cannon = tankCannon(game);
  const model = vehicle.model;
  const minRange = num(opts.minRange, 12), maxRange = num(opts.maxRange, 125), useMg = opts.mg !== false;
  let reload = 2.5, losT = 0, los = false, blocked = false, disposed = false;
  let zero = 1, missAng = 0, lastShotPos = null, mgT = 0, mgInv = null, mgOwner = null;
  const rig = {
    vehicle, gunner, target: null, engage: false, reload: 0, aimError: 0, los: false, blocked: false, lastMiss: -1,
    blockInfo: { onLine: 0, atImpact: 0, bystanders: 0 }, lastHitKind: '',
    stats: { shots: 0, hits: 0, mg: 0, held: 0 },
    update(dt) {
      if (disposed) return;
      cannon.tick(dt);
      const turret = model && model.turret, gun = model && model.gun;
      if (!turret || !gun) return;
      animateGun(model, dt);
      reload -= dt; rig.reload = Math.max(0, reload);
      if (vehicle.alive === false) return;
      const tg = rig.target;
      const on = rig.engage && tg && tg.position && tg.alive !== false && allowed();
      if (!on) { if (!rig.engage || !tg) restTurret(model, dt, RATES_AI); rig.aimError = 9; return; }
      aimPoint(tg, _aim);
      rig.aimError = aimTurret(vehicle, model, _aim, SHELL_AI, dt, RATES_AI);
      turretPivot(model, _b);
      const dist = Math.hypot(_aim.x - _b.x, _aim.z - _b.z);
      losT -= dt;
      if (losT <= 0) {
        losT = 0.3;
        los = clearShot(tg); rig.los = los;
        blocked = los && crowded(tg); rig.blocked = blocked;
      }
      if (reload <= 0 && los && AIM_ERR.yaw < AI_TOL && AIM_ERR.pitch < AI_PITCH_TOL && dist > minRange && dist < maxRange) {
        if (blocked) { reload = 0.6; rig.stats.held++; }
        else fireShell(tg);
      }
      if (useMg) machineGun(tg, dist, dt);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      rig.target = null;
      if (mgInv && typeof mgInv.dispose === 'function') { try { mgInv.dispose(); } catch (err) { /* optional */ } }
      mgInv = null;
    },
    onImpact(p, entity) {
      rig.lastHitKind = entity ? entity.kind || 'entity' : 'ground';
      const tg = rig.target;
      if (!tg || !tg.position) return;
      const d = Math.hypot(p.x - tg.position.x, p.z - tg.position.z);
      rig.lastMiss = d;
      if (d < 5) rig.stats.hits++;
    },
  };

  function allowed() {
    if (game.mode !== 'play' || game.paused) return false;
    const p = game.player;
    if (p && !p.isStub && (p.wasted || p.busted || p.canControl === false)) return false;
    return true;
  }
  /** Where the barrel should point: ground level at the target (blast shells), led and scattered. */
  function aimPoint(tg, out) {
    const tp = tg.position, inVeh = !!tg.vehicle || tg.kind === 'vehicle';
    out.set(tp.x, num(tp.y) + (inVeh ? 0.6 : 0.05), tp.z);     // on foot: the ground at their feet (a grazing shell aimed higher lands long)
    turretPivot(model, _b);
    const dist = Math.hypot(out.x - _b.x, out.z - _b.z);
    const tof = dist / SHELL_AI.speed;
    const v = tg.velocity || (tg.vehicle && tg.vehicle.velocity);
    if (v) { out.x += num(v.x) * tof * LEAD; out.z += num(v.z) * tof * LEAD; }
    const r = 0.8 + 5.5 * zero;
    out.x += Math.sin(missAng) * r; out.z += Math.cos(missAng) * r;
    return out;
  }
  function clearShot(tg) {
    const ph = game.physics;
    if (!real(ph)) return true;
    muzzleWorld(model, _m, null);
    _c.set(tg.position.x, num(tg.position.y) + 1.0, tg.position.z);
    _los.ignoreBodies[0] = vehicle.body || null;
    _los.ignoreBodies[1] = (tg.vehicle && tg.vehicle.body) || null;
    const hit = ph.raycast(_m, _c, _los);
    _los.ignoreBodies[0] = null; _los.ignoreBodies[1] = null;
    return !hit;
  }
  // crowd test state (module-free, no closures per call)
  const C = { ax: 0, az: 0, bx: 0, bz: 0, lx: 0, lz: 0, L2: 1, L: 1, onLine: 0, atImpact: 0, bystanders: 0, team: 'police', tg: null };
  function crowdTest(e, isVeh) {
    const tg = C.tg;
    if (!e || e === tg || e.alive === false || !e.position || e === vehicle) return;
    if (tg && (e === tg.character || e === tg.vehicle)) return;
    const px = e.position.x, pz = e.position.z;
    const ex = px - C.bx, ez = pz - C.bz, dImp2 = ex * ex + ez * ez;
    if (e.team === C.team) {
      // on the line close to the gun (3 m .. min(18 m, 60 % of the range)): the shell would burst on them right in
      // front of the tank. Whoever stands further out, near the target, is caught by the blast anyway — and police
      // shells cannot hurt the police (ai/armor.js shield)
      const t = ((px - C.ax) * C.lx + (pz - C.az) * C.lz) / C.L2, along = t * C.L;
      if (along > 3 && along < Math.min(18, C.L * 0.6)) {
        const qx = C.ax + C.lx * t - px, qz = C.az + C.lz * t - pz, r = isVeh ? 1.9 : 1.0;
        const over = _m.y + (_aim.y - _m.y) * t - num(e.position.y) > (isVeh ? 1.7 : 1.95);   // the shell passes above them
        if (!over && qx * qx + qz * qz < r * r) C.onLine++;
      }
      if (!isVeh && tg && tg.position) { const fx = px - tg.position.x, fz = pz - tg.position.z; if (fx * fx + fz * fz < 3 * 3) C.atImpact++; }
    } else if (!isVeh && e.team === 'civilian' && dImp2 < 5 * 5) C.bystanders++;
  }
  /** Heavily blocked: a friendly (police / army) on the line close to the gun, two friendlies on foot right at the
   *  target, or a crowd of bystanders (3+) at the aim point. */
  function crowded(tg) {
    muzzleWorld(model, _m, null);
    C.ax = _m.x; C.az = _m.z; C.bx = _aim.x; C.bz = _aim.z;
    C.lx = C.bx - C.ax; C.lz = C.bz - C.az; C.L2 = C.lx * C.lx + C.lz * C.lz || 1; C.L = Math.sqrt(C.L2);
    C.onLine = 0; C.atImpact = 0; C.bystanders = 0; C.team = (gunner && gunner.team) || 'police'; C.tg = tg;
    const chars = game.characters && game.characters.list;
    if (Array.isArray(chars)) for (let i = 0; i < chars.length; i++) { const c = chars[i]; if (c && !c.vehicle && c.state !== 'ragdoll') crowdTest(c, false); }
    const vs = game.vehicles && game.vehicles.list;
    if (Array.isArray(vs)) for (let i = 0; i < vs.length; i++) { const v = vs[i]; if (v && v.team === C.team && v.alive !== false) crowdTest(v, true); }
    C.tg = null;
    rig.blockInfo.onLine = C.onLine; rig.blockInfo.atImpact = C.atImpact; rig.blockInfo.bystanders = C.bystanders;
    return C.onLine > 0 || C.atImpact >= 2 || C.bystanders >= 3;
  }
  function fireShell(tg) {
    muzzleWorld(model, _m, _dir);
    if (!cannon.fire(vehicle, gunner, _m, _dir, SHELL_AI)) return;
    cannon._tagLast(rig);
    reload = AI_RELOAD[0] + game.rng.next() * (AI_RELOAD[1] - AI_RELOAD[0]);
    rig.stats.shots++;
    // ranging: a target that stayed put gets bracketed, one that keeps moving resets the solution
    const tp = tg.position;
    if (lastShotPos) {
      const moved = Math.hypot(tp.x - lastShotPos.x, tp.z - lastShotPos.z);
      zero = moved < 5 ? zero * 0.55 : Math.min(1, zero + 0.35);
    } else lastShotPos = new THREE.Vector3();
    lastShotPos.copy(tp);
    missAng = game.rng.next() * Math.PI * 2;
  }
  function machineGun(tg, dist, dt) {
    const onFoot = !tg.vehicle && tg.kind !== 'vehicle';
    mgT += dt;
    if (mgT > 2.2) mgT = 0;
    if (!onFoot || !los || blocked || dist < 6 || dist > 60 || reload < 0.8 || mgT > 0.75) return;
    if (Math.abs(wrap(Math.atan2(_aim.x - vehicle.position.x, _aim.z - vehicle.position.z) - num(vehicle.yaw) - model.turret.rotation.y)) > 0.35) return;
    const cb = game.combat;
    if (!real(cb) || typeof cb.fire !== 'function' || typeof cb.createInventory !== 'function') return;
    if (!mgInv) {
      mgOwner = { kind: 'npc', team: (gunner && gunner.team) || 'police', name: (gunner && gunner.name) || 'Tank', alive: true, position: vehicle.position, vehicle, __police: !!(gunner && gunner.__police) };
      try { mgInv = cb.createInventory(mgOwner); mgInv.give('rifle', 9999); mgInv.select('rifle'); mgInv.infiniteReserve = true; } catch (err) { mgInv = null; return; }
    }
    // coaxial gun: right of the main gun on the mantlet
    model.gun.updateWorldMatrix(true, false);
    _m.set(-0.32, 0.05, 1.9).applyMatrix4(model.gun.matrixWorld);
    _c.set(tg.position.x, num(tg.position.y) + 1.0, tg.position.z);
    _dir.subVectors(_c, _m).normalize();
    if (cb.fire(mgOwner, _m, _dir, { inventory: mgInv, spreadMul: 3 })) rig.stats.mg++;
  }
  return rig;
}
