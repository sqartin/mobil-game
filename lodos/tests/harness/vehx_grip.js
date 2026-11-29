// Two-wheeler riders' hands on the handlebar grips (vehicleRider.js): realistic skin + procedural fallback riders on
// the Kartal 600, Serçe 125 and the three bicycles; front / side close-ups, upright and leaning / steering; measures the
// palm → grip distance (model.leftHand / rightHand attach points vs anchors.bars) for every rider.
//   node tools/harness.mjs tests/harness/vehx_grip.js --seconds 300
import * as THREE from 'three';
import { bootWith } from '../../src/debug/boot.js';
import { createPhysics } from '../../src/physics/physics.js';
import { createFlatWorld as createWorld } from './flatWorld.js';
import { createVehicles } from '../../src/entities/vehicles.js';
import { createCharacters } from '../../src/entities/characters.js';
import { createGear } from '../../src/gameplay/gear.js';

const game = await bootWith({ physics: createPhysics, world: createWorld, vehicles: createVehicles, characters: createCharacters, gear: createGear }, { start: false });
const boot = document.getElementById('boot-screen'); if (boot) boot.style.display = 'none';
const { vehicles, characters } = game;
const cam = game.camera;
const R = { fails: [], grips: {} };
const TYPES = window.__TYPES || ['kartal', 'serce', 'kumru', 'cekirge', 'karaca'];
const r3 = (v) => Math.round(v * 1000) / 1000;
try { await characters.skins?.ready; } catch (e) { /* procedural */ }
const list = [];
function make(k) {                  // k 0: realistic skin (player preset), k 1: procedural body (no skin pack)
  TYPES.forEach((t, i) => {
    const z = i * 7, x = k * 6;
    const v = vehicles.spawn(t, { position: [x, 0.4, z], yaw: 0 });
    const d = characters.create({ preset: k === 0 ? 'player' : 'civilian', seed: 11 + i, kind: 'npc', position: [x + 2, 0, z] });
    d.enterVehicle(v, 0);
    list.push({ t, v, d, x, z, k });
  });
}
make(0);
game.advance(1.5);
const G = new THREE.Vector3(), H = new THREE.Vector3();
function measure(e, label) {
  const bars = e.v.model.anchors.bars;
  e.v.group.updateMatrixWorld(true);
  const out = {};
  for (const [s, hand] of [[1, e.d.model.leftHand], [-1, e.d.model.rightHand]]) {
    G.set(s * bars.x, bars.y, bars.z).applyMatrix4(e.v.group.matrixWorld);
    hand.updateWorldMatrix(true, false);
    H.setFromMatrixPosition(hand.matrixWorld);
    out[s > 0 ? 'L' : 'R'] = r3(G.distanceTo(H));
  }
  const key = `${e.t}_${e.k ? 'proc' : 'skin'}_${label}`;
  R.grips[key] = { ...out, skin: !!e.d.skin, pose: e.d.anim.in.pose, gear: !!(e.d.anim.in.gear) };
  if (out.L > 0.06 || out.R > 0.06) R.fails.push(`${key} hand off the grip ${JSON.stringify(out)}`);
}
async function view(e, label, pos, look) {
  cam.fov = 38; cam.updateProjectionMatrix();
  cam.position.set(e.x + pos[0], pos[1], e.z + pos[2]); cam.lookAt(e.x + look[0], look[1], e.z + look[2]); cam.updateMatrixWorld();
  game.advance(0.2); game.render(1 / 60);
  measure(e, label);
  game.render(1 / 60);
  await __shot(`${e.t}_${e.k ? 'proc' : 'skin'}_${label}`);
}
try {
  for (const e of list) await view(e, 'front', [0.6, 1.5, 3.2], [0, 1.0, 0]);
  // procedural fallback riders: the skin library answers "no pack"
  if (characters.skins) characters.skins.dress = async () => false;
  make(1);
  game.advance(1.5);
  for (const e of list) {
    await view(e, 'side', [3.4, 1.25, 0.1], [0, 0.95, 0.1]);
  }
  // leaning + steering: fake a right turn (lean is visual, the rider is parented to the leaning group)
  for (const e of list.filter((q) => q.k === 0)) {
    e.v.controls.steer = 0.8;
    e.v.lean = 0.45; e.v._updateLean = function () {};       // hold the lean for the shot
    await view(e, 'lean', [0.8, 1.45, 3.4], [0, 0.95, 0]);
  }
} catch (err) { R.fails.push('exception ' + String(err && err.stack || err)); }
R.errors = game.errors.map((x) => String(x.message || x));
window.__harnessResult = R;
window.__harnessDone = true;
