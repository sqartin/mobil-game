// tankGun — system 'tankGun' (registered after 'gear'): the player's tank gun, the military base tank sentry and the
// tank gunnery HUD. The cannon itself (pooled shells, muzzle fx, impact → combat.explode) is gameplay/tankCannon.js,
// shared with the AI tank rig of ai/police.js; this system also ticks it every frame.
//
// Player in a tank (any vehicle with def.body 'tank': the dev menu tank, the military base tank, a stolen police tank):
//   * the turret follows the camera aim (cameraRig.aimRay → physics ray, 400 m): traverse 1.4 rad/s, elevation
//     0.8 rad/s within ELEV_MIN..ELEV_MAX (−7.5°..+19.5°) with ballistic compensation for the shell's drop; once the
//     chase camera has swung behind the hull after boarding (≤ 1.6 s, or at the first look input) its free look is held
//     in world heading (cameraRig.lookHold) so the hull can turn under the gun; the chase camera rides CAM_LIFT m higher
//     and CAM_PITCH rad more level (cameraRig.chaseLift / chasePitch) so the reticle clears the turret and reaches far;
//   * FIRE (LMB / touch FIRE button — forced visible with input.touch.setArmed(true) / gamepad) fires the main gun
//     along the barrel (SHELL_PLAYER: 125 m/s, blast radius 7.5 m / 320, direct hit 350: one shell wrecks a car), reload
//     RELOAD s; AIM held (RMB / LT), or FIRE held while the main gun reloads, runs the coaxial machine gun (combat.fire
//     with the rifle, infinite belt, source = a player proxy so wanted.js counts the crimes);
//   * the tank gets heavy armour while the player drives it (maxHealth ≥ 4000, bullets ×0.15, blasts ×0.55, crashes ×0.3,
//     its own shells ×0.08, explode() ignored above 5 % health);
//   * HUD (#tank-hud in #ui-root, z-index 11, pointer-events none): centre reticle with a brass reload ring, a gun marker
//     where the barrel actually points (it trails the reticle while the turret turns), "TOP HAZIR" / "DOLDURULUYOR"
//     and a control hint (first HINT_SEC s in each tank). DOM writes only when a value changes.
//   No firing outside game mode 'play', while paused, with input disabled or without player control (cutscenes,
//   mission intros, wasted / busted).
// Military base sentry: while game.military.alarm is on, the parked base tank (no driver, not the player's vehicle)
//   gets an AI gunner (tankCannon.createTankRig, team 'police') that tracks and shells the player.
//
// API (game.tankGun)
//   active (player is in a tank), vehicle (that tank | null), reload (s left), ready (bool), aimPoint (Vector3),
//   aimError (rad: barrel vs aim point), stats { shots, mg }, sentry (rig | null), cannon (tankCannon),
//   fire() → bool (fire the main gun now if loaded — tests), RELOAD, dispose()
import * as THREE from 'three';
import { GROUPS } from '../core/config.js';
import { injectCSS, injectTheme } from '../ui/theme.js';
import { armorExplode } from '../ai/armor.js';
import { tankCannon, createTankRig, isTank, aimTurret, animateGun, muzzleWorld, SHELL_PLAYER } from './tankCannon.js';

const CAM_LIFT = 1.6, CAM_PITCH = 0.12, HINT_SEC = 8, RELOAD = 2.5, RATES = { traverse: 1.4, elevate: 0.8 }, AIM_RANGE = 400, MG_HOLD = 0.3, ARMOR_HP = 4000;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const real = (s) => !!s && !s.isStub;

const CSS = `
#tank-hud { position: absolute; inset: 0; z-index: 11; pointer-events: none; display: none; color: var(--text);
  font-family: var(--font-display); letter-spacing: .06em; --p: 1; }
#tank-hud.on { display: block; }
#tank-hud .ret { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%;
  background: conic-gradient(var(--accent) calc(var(--p) * 1turn), rgba(236, 229, 216, .22) 0);
  -webkit-mask: radial-gradient(circle, transparent 24px, #000 25px, #000 27px, transparent 28px);
  mask: radial-gradient(circle, transparent 24px, #000 25px, #000 27px, transparent 28px); }
#tank-hud .x { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
#tank-hud .x i { position: absolute; background: var(--text); box-shadow: 0 0 0 1px rgba(0, 0, 0, .45); }
#tank-hud .x .h { left: -18px; top: -1px; width: 12px; height: 2px; } #tank-hud .x .h2 { left: 6px; top: -1px; width: 12px; height: 2px; }
#tank-hud .x .v { left: -1px; top: 6px; width: 2px; height: 12px; } #tank-hud .x .d { left: -1.5px; top: -1.5px; width: 3px; height: 3px; }
#tank-hud .gm { position: absolute; left: 0; top: 0; width: 14px; height: 14px; margin: -7px 0 0 -7px; border: 2px solid var(--accent);
  transform: translate3d(-100px, -100px, 0) rotate(45deg); box-shadow: 0 0 0 1px rgba(0, 0, 0, .4); will-change: transform; }
#tank-hud.loading .gm { border-color: rgba(236, 229, 216, .55); }
#tank-hud .lbl { position: absolute; left: 50%; top: calc(50% + 38px); transform: translateX(-50%); font-size: 13px; font-weight: 600;
  color: var(--accent); text-shadow: 0 1px 2px rgba(0, 0, 0, .7); white-space: nowrap; }
#tank-hud.loading .lbl { color: var(--muted); }
#tank-hud .hint { position: absolute; left: 50%; bottom: calc(var(--safe-b) + 108px); transform: translateX(-50%); font-size: 12px;
  color: var(--muted); text-shadow: 0 1px 2px rgba(0, 0, 0, .7); white-space: pre; }
`;

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _m = new THREE.Vector3(), _dir = new THREE.Vector3();
const _gm = new THREE.Vector3();
const _ignore = [null, null];
const _ray = { mask: GROUPS.STATIC | GROUPS.VEHICLE | GROUPS.CHARACTER | GROUPS.PROP, ignoreBodies: _ignore };

export function createTankGun(game) {
  const cannon = tankCannon(game);
  let cur = null, reload = 0, heldT = 0, holdT = -1, hintT = 0, hud = null, mgInv = null, mgOwner = null, sentry = null;
  let shownP = -1, shownLbl = -2, shownLoading = null, shownHint = '', gmX = -1e4, gmY = -1e4;
  const api = {
    name: 'tankGun', RELOAD, cannon,
    active: false, vehicle: null, reload: 0, ready: false, aimPoint: new THREE.Vector3(), aimError: 0,
    stats: { shots: 0, mg: 0 }, sentry: null,
    update, fire: () => fireMain(true), dispose,
  };

  // ------------------------------------------------------------------ armour for the player's tank
  function armorize(v) {
    if (!v || v.__tankArmor) return;
    v.__tankArmor = true;
    if (num(v.maxHealth, 1000) < ARMOR_HP) {
      const k = num(v.health, 1000) / Math.max(1, num(v.maxHealth, 1000));
      v.maxHealth = ARMOR_HP; v.health = ARMOR_HP * Math.max(0, Math.min(1, k));
    }
    const orig = v.takeDamage;
    if (typeof orig !== 'function') return;
    v.takeDamage = function tankArmorDamage(amount, info) {
      const t = info && info.type, src = info && info.source, p = game.player;
      let k = t === 'bullet' ? 0.15 : t === 'explosion' ? 0.55 : t === 'vehicle' ? 0.3 : 1;
      if (t === 'explosion' && src && p && (src === p || src === p.character || src === mgOwner) && p.vehicle === v) k = 0.08;
      return orig.call(this, amount * k, info);
    };
    armorExplode(v, 0.05);
  }

  // ------------------------------------------------------------------ HUD
  function ensureHud() {
    if (hud || typeof document === 'undefined' || !game.uiRoot) return hud;
    try {
      injectTheme(); injectCSS('tank-hud-css', CSS);
      const el = document.createElement('div');
      el.id = 'tank-hud';
      el.innerHTML = '<div class="ret"></div><div class="x"><i class="h"></i><i class="h2"></i><i class="v"></i><i class="d"></i></div><div class="gm"></div><div class="lbl"></div><div class="hint"></div>';
      game.uiRoot.appendChild(el);
      hud = { el, gm: el.querySelector('.gm'), lbl: el.querySelector('.lbl'), hint: el.querySelector('.hint') };
    } catch (err) { hud = null; }
    return hud;
  }
  function hudShow(on) {
    if (!on && !hud) return;
    const h = ensureHud();
    if (h) h.el.classList.toggle('on', !!on);
    if (!on) { shownP = -1; shownLbl = -2; shownLoading = null; shownHint = ''; gmX = gmY = -1e4; }
  }
  function hudUpdate() {
    const h = hud;
    if (!h) return;
    const p = reload > 0 ? Math.round((1 - reload / RELOAD) * 40) / 40 : 1;
    if (p !== shownP) { shownP = p; h.el.style.setProperty('--p', String(p)); }
    const loading = reload > 0;
    if (loading !== shownLoading) { shownLoading = loading; h.el.classList.toggle('loading', loading); }
    const tenth = loading ? Math.ceil(reload * 10) : -1;
    if (tenth !== shownLbl) { shownLbl = tenth; h.lbl.textContent = loading ? 'DOLDURULUYOR ' + (tenth / 10).toFixed(1) : 'TOP HAZIR'; }
    const inp = game.input, touch = real(inp) && inp.scheme === 'touch', pad = real(inp) && inp.scheme === 'gamepad';
    const hint = touch ? 'ATEŞ · TOP     BASILI TUT · MAKİNELİ' : pad ? 'B · TOP     LT · MAKİNELİ' : 'SOL TIK · TOP     SAĞ TIK · MAKİNELİ';
    const hintNow = hintT < HINT_SEC ? hint : '';
    if (hintNow !== shownHint) { shownHint = hintNow; h.hint.textContent = hintNow; }
    // gun marker: where the barrel points at the aim distance
    const cam = game.camera, vp = game.viewport;
    if (cur && cur.model && cam && vp) {
      muzzleWorld(cur.model, _m, _dir);
      const dist = Math.max(10, _m.distanceTo(api.aimPoint));
      _gm.copy(_m).addScaledVector(_dir, dist).project(cam);
      let x = -1e4, y = -1e4;
      if (_gm.z < 1) { x = Math.round((_gm.x * 0.5 + 0.5) * num(vp.width, 800)); y = Math.round((-_gm.y * 0.5 + 0.5) * num(vp.height, 450)); }
      if (x !== gmX || y !== gmY) { gmX = x; gmY = y; h.gm.style.transform = `translate3d(${x}px,${y}px,0) rotate(45deg)`; }
    }
  }

  // ------------------------------------------------------------------ enter / leave
  function setArmed(on) { try { const t = game.input && game.input.touch; if (t && t.setArmed) t.setArmed(on ? true : null); } catch (e) { /* optional */ } }
  function enter(v) {
    cur = v; api.vehicle = v; api.active = true; heldT = 0;
    armorize(v);
    setArmed(true);
    hintT = 0;
    if (real(game.cameraRig)) { game.cameraRig.chaseLift = CAM_LIFT; game.cameraRig.chasePitch = CAM_PITCH; }
    holdT = 0;              // lookHold starts once the chase camera has swung behind the hull (or the player looks around)
    hudShow(true);
  }
  function leave() {
    cur = null; api.vehicle = null; api.active = false; heldT = 0; holdT = -1;
    setArmed(false);
    if (real(game.cameraRig)) { game.cameraRig.lookHold = false; game.cameraRig.chaseLift = 0; game.cameraRig.chasePitch = 0; }
    hudShow(false);
  }

  // ------------------------------------------------------------------ firing
  function canShoot() {
    const p = game.player, inp = game.input;
    if (game.mode !== 'play' || game.paused || !cur || cur.alive === false) return false;
    if (real(p) && p.canControl === false) return false;
    if (real(inp) && inp.enabled === false) return false;
    return true;
  }
  function fireMain(force) {
    if (!cur || reload > 0 || !cur.model || !cur.model.gun || (!force && !canShoot())) return false;
    muzzleWorld(cur.model, _m, _dir);
    if (!cannon.fire(cur, game.player, _m, _dir, SHELL_PLAYER)) return false;
    reload = RELOAD; api.stats.shots++;
    return true;
  }
  function fireMg() {
    const cb = game.combat, p = game.player;
    if (!real(cb) || typeof cb.fire !== 'function' || !cur || !cur.model) return;
    if (!mgInv || mgOwner.vehicle !== cur) {
      if (!mgOwner) mgOwner = { kind: 'player', team: 'player', name: 'Tank', alive: true, position: p.position, vehicle: cur };
      mgOwner.vehicle = cur; mgOwner.position = p.position;
      if (!mgInv) {
        try { mgInv = cb.createInventory(mgOwner); mgInv.give('rifle', 9999); mgInv.select('rifle'); mgInv.infiniteReserve = true; } catch (err) { mgInv = null; return; }
      }
    }
    const g = cur.model.gun;
    g.updateWorldMatrix(true, false);
    _m.set(-0.32, 0.05, 1.9).applyMatrix4(g.matrixWorld);
    _dir.subVectors(api.aimPoint, _m);
    if (_dir.lengthSq() < 1) return;
    _dir.normalize();
    if (cb.fire(mgOwner, _m, _dir, { inventory: mgInv, spreadMul: 1.6 })) api.stats.mg++;
  }

  // ------------------------------------------------------------------ military base sentry
  const sentryGunner = { kind: 'npc', team: 'police', name: 'Ordu Tankı', alive: true, position: null, __police: true };
  function updateSentry(dt) {
    const m = game.military, p = game.player;
    const tank = real(m) && m.parked ? m.parked.tank : null;
    const want = !!tank && !!m.alarm && tank.alive !== false && !tank.driver && (!real(p) || p.vehicle !== tank) && !!(tank.model && tank.model.turret);
    if (sentry && (!want || sentry.vehicle !== tank)) { sentry.dispose(); sentry = null; api.sentry = null; }
    if (want && !sentry) {
      sentryGunner.position = tank.position;
      sentry = createTankRig(game, tank, sentryGunner, { mg: true });
      api.sentry = sentry;
    }
    if (sentry) {
      sentry.target = real(p) ? p : null;
      const w = game.wanted;
      sentry.engage = !real(w) || num(w.level) > 0;
      sentry.update(dt);
    }
  }

  // ------------------------------------------------------------------ frame
  function update(dt) {
    dt = num(dt);
    cannon.tick(dt);
    const p = game.player;
    const v = real(p) ? p.vehicle : null;
    const ok = !!v && isTank(v) && v.alive !== false && !!(v.model && v.model.turret && v.model.gun);
    if (!ok) { if (cur) leave(); } else if (cur !== v) { if (cur) leave(); enter(v); }
    updateSentry(dt);
    reload = Math.max(0, reload - dt);
    api.reload = reload; api.ready = !!cur && reload <= 0;
    if (!cur) return;
    const model = cur.model;
    animateGun(model, dt);
    const cam = game.cameraRig;
    if (holdT >= 0 && real(cam)) {
      holdT += dt;
      const inp0 = game.input, looked = real(inp0) && Math.abs(num(inp0.lookX)) + Math.abs(num(inp0.lookY)) > 1e-4;
      const behind = Math.abs(Math.atan2(Math.sin(num(cam.yaw) - num(cur.yaw)), Math.cos(num(cam.yaw) - num(cur.yaw)))) < 0.2;
      if (holdT > 1.6 || behind || looked) { cam.lookHold = true; holdT = -1; }
    }
    // aim point: the camera ray against the world (own tank / player ignored)
    if (real(cam) && typeof cam.aimRay === 'function') {
      cam.aimRay(_o, _d);
      _e.copy(_o).addScaledVector(_d, AIM_RANGE);
      let hit = null;
      if (real(game.physics)) {
        _ignore[0] = cur.body || null; _ignore[1] = (p.character && p.character.body) || null;
        hit = game.physics.raycast(_o, _e, _ray);
        _ignore[0] = null; _ignore[1] = null;
      }
      if (hit && hit.distance > 6) api.aimPoint.copy(hit.point); else api.aimPoint.copy(_e);
    } else {
      api.aimPoint.set(cur.position.x + Math.sin(cur.yaw) * 60, cur.position.y + 1.5, cur.position.z + Math.cos(cur.yaw) * 60);
    }
    api.aimError = aimTurret(cur, model, api.aimPoint, SHELL_PLAYER, dt, RATES);
    const inp = game.input;
    if (real(inp) && canShoot()) {
      const down = !!inp.down('fire'), pressed = !!inp.pressed('fire');
      heldT = down ? heldT + dt : 0;
      if (pressed) fireMain(false);
      if (inp.down('aim') || (down && heldT > MG_HOLD && reload > 0)) fireMg();
    } else heldT = 0;
    hintT += dt;
    hudUpdate();
  }

  function dispose() {
    if (cur) leave();
    if (sentry) { sentry.dispose(); sentry = null; }
    if (mgInv && typeof mgInv.dispose === 'function') { try { mgInv.dispose(); } catch (err) { /* optional */ } }
    mgInv = null;
    if (hud && hud.el.parentNode) hud.el.parentNode.removeChild(hud.el);
    hud = null;
    cannon.clear();
  }
  return api;
}
