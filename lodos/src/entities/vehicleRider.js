// Two-wheeler rider hands (wave 3): both hands grip the handlebar of the bike model (motorbike, scooter, bicycles).
// The seated pose ('ride' / 'drive' / the gear 'pedal' layer) only places the arms roughly — every model has its bars
// somewhere else — so after the animator has written the bones, a world-space two-bone arm IK (the animator's own
// Animator._arm, as used for the weapon hold / climbing) pulls each palm (model.leftHand / rightHand attach point, which
// the realistic skins move to their own grip) onto the grip at ±bars.x of the model's `anchors.bars`. The anchors are
// in vehicle-group space, so the IK follows the lean (vehicle.lean rotates the group) and the suspension. The realistic
// skin copies the procedural bones at render time, so it holds the bars too. Elbows bend outward / down. Grips out of
// arm's reach (upright 'drive' pose on the scooter) fold the torso forward at the spine first.
// Runs from vehicles.lateUpdate (after every animator update, before rendering); no allocations.
//
// API
//   gripBars(vehicle, character, weight=1) → bool     (false = nothing done: no bars anchor / no animator)
import * as THREE from 'three';
import { BONE as B } from './characterModel.js';

const _G = new THREE.Vector3(), _W = new THREE.Vector3(), _P = new THREE.Vector3(), _H = new THREE.Vector3();
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3();
const SIDES = [
  { sh: B.SHL, ua: B.UAL, la: B.LAL, ha: B.HAL, s: 1 },
  { sh: B.SHR, ua: B.UAR, la: B.LAR, ha: B.HAR, s: -1 },
];

export function gripBars(vehicle, character, weight = 1) {
  const A = vehicle && vehicle.model && vehicle.model.anchors, bars = A && A.bars;
  const anim = character && character.anim, model = character && character.model;
  if (!bars || !anim || typeof anim._arm !== 'function' || !model || !model.group) return false;
  const bones = anim.bones || model.bones;
  if (!bones) return false;
  const W8 = anim.w || null;
  let w = weight;
  if (W8) w *= 1 - Math.min(1, (W8.rag || 0) * 2);           // tumbling off: arms go limp
  if (!(w > 0.01)) return false;
  const vg = vehicle.group;
  vg.updateWorldMatrix(true, false);
  bones[B.CHEST].updateWorldMatrix(true, false);
  const e = model.group.matrixWorld.elements;
  _bx.set(e[0], e[1], e[2]); _by.set(e[4], e[5], e[6]); _bz.set(e[8], e[9], e[10]);
  const sc = _bx.length() || 1;
  _bx.divideScalar(sc); _by.normalize(); _bz.normalize();
  // out of reach (an upright seated pose on a scooter / long-reach bars): fold the torso forward at the spine until the
  // shoulders are within arm's length of the grips
  const reach = ((bones[B.LAL].position.length() + bones[B.HAL].position.length()) * 0.96 + 0.07) * sc;
  const sp = bones[B.SPINE];
  for (let it = 0; it < 3; it++) {
    let ex = 0;
    for (let i = 0; i < 2; i++) {
      const S = SIDES[i];
      bones[S.sh].updateWorldMatrix(false, false); bones[S.ua].updateWorldMatrix(false, false);
      _G.set(S.s * bars.x, bars.y, bars.z).applyMatrix4(vg.matrixWorld);
      _H.setFromMatrixPosition(bones[S.ua].matrixWorld);
      ex = Math.max(ex, _G.distanceTo(_H) - reach);
    }
    if (ex < 0.01) break;
    sp.rotation.x += Math.min(0.35, ex / (0.55 * sc)) * w;
    bones[B.CHEST].updateWorldMatrix(true, false);
  }
  const aiming = W8 && W8.aim > 0.3;
  for (let i = 0; i < 2; i++) {
    const S = SIDES[i];
    if (S.s < 0 && aiming) continue;                          // drive-by: the gun hand stays with the weapon hold
    const hand = S.s > 0 ? model.leftHand : model.rightHand;
    if (!hand) continue;
    bones[S.sh].updateWorldMatrix(false, false); bones[S.ua].updateWorldMatrix(false, false);
    _G.set(S.s * bars.x, bars.y, bars.z).applyMatrix4(vg.matrixWorld);          // grip in the world
    // elbow pole: out to the side, a little down and back
    _P.set(0, 0, 0).addScaledVector(_bx, S.s * 0.9).addScaledVector(_by, -0.55).addScaledVector(_bz, -0.35);
    _W.copy(_G);
    for (let it = 0; it < 2; it++) {
      anim._arm(S.sh, S.ua, S.la, S.ha, _W, null, _P, sc, w);
      hand.updateWorldMatrix(false, false);
      _H.setFromMatrixPosition(hand.matrixWorld);
      _W.add(_G).sub(_H);                                     // aim the wrist so the palm lands on the grip
    }
  }
  return true;
}
