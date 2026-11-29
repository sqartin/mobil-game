// Death must always end lying on the ground (flat test world, characters + stand-in cars):
// every kill method (bullet, head shot, melee, explosion, vehicle, kill()/fall, fire) × character states (idle, walking,
// running, talk / sit / phone pose, seated in a car, leaning on a wall, physics off = far LOD, off-screen) → within 2 s
// the head and hips are near the ground and they stay there for 5 more seconds. Also: no physics / teleport while dying.
//   node tools/harness.mjs tests/harness/char_death.js --seconds 300
import * as THREE from 'three';
import { bootChars, r2 } from './char_common.js';
import { BONE as B } from '../../src/entities/characterModel.js';

const { game, C, box, spawnCar, look, shot } = await bootChars();
const R = { cases: {}, fails: [] };
const check = (name, ok, info) => { if (!ok) R.fails.push(name + (info === undefined ? '' : ' ' + JSON.stringify(info))); };
const step = (n = 1) => { for (let i = 0; i < n; i++) game.tick(1 / 60, false); };
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function measure(c) {
  c.group.updateWorldMatrix(true, true);
  const hy = c.model.bones[B.HEAD].getWorldPosition(_v).y;
  const py = c.model.bones[B.HIPS].getWorldPosition(_v).y;
  c.group.getWorldQuaternion(_q); const upY = _v.set(0, 1, 0).applyQuaternion(_q).y;
  return { head: r2(hy), hips: r2(py), upY: r2(upY), st: c.state };
}
const down = (m) => m.head < 0.62 && m.hips < 0.62;

box(40, 1.5, 0, 0.3, 1.5, 6);            // wall for the "leaning on a wall" case
const methods = {
  bullet: (c) => c.takeDamage(200, { type: 'bullet', direction: new THREE.Vector3(0, 0, 1), point: c.position.clone() }),
  headshot: (c) => c.takeDamage(120, { type: 'bullet', direction: new THREE.Vector3(1, 0, 0), headshot: true }),
  weakBullet: (c) => c.takeDamage(200, { type: 'bullet', direction: new THREE.Vector3(0, -1, 0) }),
  melee: (c) => c.takeDamage(200, { type: 'melee', direction: new THREE.Vector3(-1, 0, 0) }),
  explosion: (c) => { c.takeDamage(300, { type: 'explosion', direction: new THREE.Vector3(0.7, 0, 0.7) }); c.ragdoll(new THREE.Vector3(200, 300, 200), 2.5); },
  kill: (c) => c.kill(),
  fire: (c) => c.takeDamage(200, { type: 'fire' }),
};
const states = {
  idle: () => {},
  walk: (c) => c.move(0, 1, 1.6),
  run: (c) => c.move(1, 0, 5.2),
  talk: (c) => c.setPose('talk'),
  sit: (c) => c.setPose('sit'),
  phone: (c) => c.setPose('phone'),
  noPhys: (c) => c.setPhysics(false),
};
let x = -60;
const all = [];
for (const sn in states) {
  for (const mn in methods) {
    const z = (all.length % 8) * 4 - 16;
    if (all.length % 8 === 0) x += 6;
    const c = C.create({ preset: 'civilian', seed: all.length * 3 + 1, position: [x, 0, z], yaw: all.length * 0.7 });
    all.push({ c, sn, mn, key: sn + '/' + mn });
  }
}
// seated in a car (driver + passenger) and leaning against the wall
const car = spawnCar(70, 0, 0.3);
const drv = C.create({ preset: 'cop', seed: 91, position: [69, 0, 0] }); drv.enterVehicle(car, 0);
const pas = C.create({ preset: 'civilian', seed: 92, position: [69, 0, 0] }); pas.enterVehicle(car, 2);
all.push({ c: drv, sn: 'seated', mn: 'bullet', key: 'seated/bullet' }, { c: pas, sn: 'seated', mn: 'kill', key: 'seated/kill' });
const wl = C.create({ preset: 'gang_a', seed: 93, position: [39.4, 0, 0], yaw: Math.PI / 2 });
all.push({ c: wl, sn: 'wall', mn: 'weakBullet', key: 'wall/weakBullet' });
const wl2 = C.create({ preset: 'gang_b', seed: 94, position: [39.4, 0, 3], yaw: -Math.PI / 2 });
all.push({ c: wl2, sn: 'wall', mn: 'kill', key: 'wall/kill' });

const wl3 = C.create({ preset: 'cop', seed: 95, position: [39.45, 0, -3], yaw: Math.PI / 2 });
all.push({ c: wl3, sn: 'wall', mn: 'intoWall', key: 'wall/intoWall' });
methods.intoWall = (c) => c.takeDamage(200, { type: 'melee', direction: new THREE.Vector3(1, 0, 0) });
// frozen the instant it dies (physics LOD switched off mid-fall): scripted collapse
const fr = C.create({ preset: 'swat', seed: 96, position: [0, 0, -30] });
all.push({ c: fr, sn: 'frozen', mn: 'freeze', key: 'frozen/freeze' });
methods.freeze = (c) => { c.kill(); c.setPhysics(false); };
step(60);
for (const e of all) if (states[e.sn]) states[e.sn](e.c);
step(45);
// camera looking away for half of them (off-screen deaths: no animation updates)
look([0, 80, 300], [0, 80, 400]);
for (const e of all) methods[e.mn](e.c);
step(20);
look([-20, 40, 60], [10, 0, 0], 50);
step(100);           // 2 s total
for (const e of all) { e.m2 = measure(e.c); check('down@2s ' + e.key, down(e.m2) && !e.c.alive, e.m2); }
step(300);           // +5 s
for (const e of all) { e.m7 = measure(e.c); check('stays down ' + e.key, down(e.m7), e.m7); R.cases[e.key] = [e.m2, e.m7]; }

// ---- dead body teleported while still ragdolling (corpse moved by a script) stays down
const tp = C.create({ preset: 'civilian', seed: 7, position: [0, 0, 40] });
step(10); tp.kill(); step(10); tp.teleport(3, 0, 40, 0); step(120);
R.teleported = measure(tp); check('teleported corpse down', down(R.teleported), R.teleported);
// ---- revive gets up again
tp.revive(); step(150); R.revived = { ...measure(tp), alive: tp.alive }; check('revive stands', tp.alive && R.revived.head > 1.4, R.revived);
R.errors = game.errors.map((e) => e.system + '.' + e.hook + ': ' + e.message);
check('no errors', !R.errors.length, R.errors);
R.ok = R.fails.length === 0;
window.__harnessResult = R;
try { look([-20, 30, 50], [5, 0, 0], 50); await shot('death_flat'); } catch (e) { /* screenshot optional */ }
window.__harnessDone = true;
