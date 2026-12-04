// armor — helpers for the police module (ai/police.js): damage shields for police units and the tank rig.
//
//   shield(entity, { bullet?=1, explosion?=1, crash?=1, other?=1, seatedBullet? }) wraps entity.takeDamage on the
//       instance: damage whose source is the police (friendly fire: stray bullets, a team-mate's car, a tank shell) is
//       ignored, the rest is scaled per damage type. seatedBullet: multiplier for bullets while the entity sits in a
//       vehicle (tank crew) — not for rounds that came through a window (info.cabin, gameplay/combatCabin.js).
//       unshield(entity) restores the class method. Idempotent.
//   armorExplode(vehicle, minShare) makes vehicle.explode() a no-op while health > maxHealth·minShare (a chain blast
//       next to the tank cannot detonate it outright).
//   isPoliceSource(src) → bool
//   createTankRig(game, vehicle, gunner, opts?) → rig — turret aiming + main gun (+ coaxial MG) for a 'tank' vehicle,
//       re-exported from gameplay/tankCannon.js (see its header): rig.target, rig.engage, rig.update(dt), rig.dispose(),
//       rig.stats { shots, hits, mg, held }, rig.reload, rig.aimError, rig.los, rig.blocked. Shells are pooled per game
//       (tankCannon); impact → combat.explode (radius 6.5, damage 210, source = gunner: the police are never blamed on
//       the player and other police units ignore it).
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function isPoliceSource(src) {
  if (!src) return false;
  if (src.team === 'police' || src.__police) return true;
  return !!(src.kind === 'vehicle' && src.team === 'police' && !src.isPlayerVehicle);
}

export function shield(e, opts = {}) {
  if (!e || typeof e.takeDamage !== 'function' || e.__polShield) return;
  const own = Object.prototype.hasOwnProperty.call(e, 'takeDamage');
  const orig = e.takeDamage;
  const m = { bullet: num(opts.bullet, 1), explosion: num(opts.explosion, 1), vehicle: num(opts.crash, 1), other: num(opts.other, 1), seated: opts.seatedBullet };
  e.__polShield = { orig, own, m };
  e.takeDamage = function polShieldDamage(amount, info) {
    const src = info && info.source;
    if (src && src !== e && isPoliceSource(src)) {
      // a police car hitting a cop on foot still knocks him over, but does not hurt him
      return 0;
    }
    const t = info && info.type;
    let k = t === 'bullet' ? m.bullet : t === 'explosion' ? m.explosion : t === 'vehicle' ? m.vehicle : m.other;
    // aimed rounds through a window (combatCabin: info.cabin) hit as usual; any other bullet reaching a seated crew is scaled
    if (t === 'bullet' && m.seated !== undefined && e.vehicle && !(info && info.cabin)) k = m.seated;
    if (!(k > 0)) return 0;
    return orig.call(e, amount * k, info);
  };
}
export function unshield(e) {
  const s = e && e.__polShield;
  if (!s) return;
  if (s.own) e.takeDamage = s.orig; else delete e.takeDamage;
  delete e.__polShield;
  if (e.__polExplode) { if (e.__polExplode.own) e.explode = e.__polExplode.orig; else delete e.explode; delete e.__polExplode; }
}
export function armorExplode(v, minShare) {
  if (!v || typeof v.explode !== 'function' || v.__polExplode) return;
  const own = Object.prototype.hasOwnProperty.call(v, 'explode');
  const orig = v.explode;
  v.__polExplode = { orig, own };
  v.explode = function polArmorExplode(info) {
    if (v.health > v.maxHealth * minShare) return;
    orig.call(v, info);
  };
}

// ------------------------------------------------------------------------------------------------ tank rig
// The AI tank gunner lives in gameplay/tankCannon.js (shared shell pool with the player's tank, gameplay/tankGun.js).
export { createTankRig } from '../gameplay/tankCannon.js';
