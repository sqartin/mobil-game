// e2e (built game): nobody stays under a car. In the real city (Boğaz Köprüsü deck, traffic / peds / police off) on the
// phone preset, simulated with game.advance:
//   hit     cars driven into a standing ped / the player at town speed, braking hard right after the impact: the body
//           is knocked aside / over, never left lying under the stopped car (≤ 0.8 s under a stopped car, out at the end)
//   corpse  a car parked over a dead ped: the corpse slides out from under it (out within 1.5 s)
//   drop    a car dropped onto a standing player / ped: out and up again, ≤ 1.2 s under the stopped car
//   kin     a far-LOD ped (no physics body) inside a parked car's hull: pushed out (≤ 0.5 s)
//   wall    a car parked against a wall with a standing character wedged under it on the wall side: pushed out on the
//           free side (never through the wall / off the deck)
//   runover a car driving over a downed ped still runs it over (run-over damage + event), hit reactions unchanged
//   node tools/e2e.mjs tests/e2e/under_car.js --name under_car --mobile --quality potato --timeout 900
await sleep(1200);
const r = {};
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(4000);
for (let i = 0; i < 12; i++) { if (game.missions && game.missions.skip) game.missions.skip(); await sleep(300); }
// (the story opens with chapter / title cards: drop the opening mission and wait for free roam)
if (game.missions && game.missions.active) game.missions.abort();
for (let i = 0; i < 40 && game.mode !== 'play'; i++) await sleep(250);
for (const k of ['peds', 'traffic', 'police', 'npcs']) if (game[k] && game[k].setEnabled) game[k].setEnabled(false);
if (game.wanted) game.wanted.suppressed = true;
const pl = game.player, C = game.characters, VS = game.vehicles, V = pl.character.position.constructor;
const r2 = (v) => Math.round(v * 100) / 100;
const Z = -436;
const gy = (x, z) => game.world.heightAt(x, z);
const step = async (sec) => { for (let t = 0; t < sec - 1e-6; t += 0.1) { game.advance(0.1); if ((t * 10 | 0) % 5 === 4) await sleep(0); } };
const tv = new V();
// independent "under a car" test: the hips (or a corpse's middle) inside the hull boxes' footprint, in the body frame
function underOf(c) {
  c.group.updateWorldMatrix(true, true);
  const hp = c.model.bones[0].getWorldPosition(tv);
  for (const v of VS.list) {
    const b = v.body; if (!b || !b.shapes || v.def.kind === 'boat') continue;
    if (Math.hypot(hp.x - b.position.x, hp.z - b.position.z) > v.def.length) continue;
    const lp = b.pointToLocalFrame(new b.position.constructor(hp.x, hp.y, hp.z));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9;
    for (let k = 0; k < b.shapes.length; k++) {
      const he = b.shapes[k].halfExtents, o = b.shapeOffsets[k]; if (!he) continue;
      x0 = Math.min(x0, o.x - he.x); x1 = Math.max(x1, o.x + he.x); z0 = Math.min(z0, o.z - he.z); z1 = Math.max(z1, o.z + he.z); y1 = Math.max(y1, o.y + he.y);
    }
    if (lp.x > x0 + 0.1 && lp.x < x1 - 0.1 && lp.z > z0 + 0.1 && lp.z < z1 - 0.1 && lp.y < y1 - 0.2) return v;
  }
  return null;
}
// per-case probe in simulated time: seconds under a (nearly) stopped car, standing under any car, total
const probe = { c: null, stop: 0, up: 0, under: 0 };
game.addSystem('e2eUnderProbe', {
  fixedUpdate(h) {
    const c = probe.c; if (!c || !C.list.includes(c)) return;
    const u = underOf(c); if (!u) return;
    probe.under += h;
    if (Math.hypot(u.velocity.x, u.velocity.z) < 0.5) probe.stop += h;
    if (c.alive && c.state !== 'ragdoll' && c.state !== 'dead') probe.up += h;
  },
});
let push = [];
game.addSystem('e2eCruise', {
  fixedUpdate() {
    for (const q of push) {
      const v = q.car, b = v.body; if (!b || q.done) continue;
      if ((v.position.x - q.untilX) * Math.sign(q.vx) >= 0) { q.done = true; v.controls.throttle = 0; v.controls.brake = 1; v.controls.handbrake = 1; continue; }
      b.velocity.x = q.vx; b.velocity.z = 0; b.angularVelocity.y = 0; b.wakeUp();
    }
  },
});
const watch = (c) => { probe.c = c; probe.stop = probe.up = probe.under = 0; };
const car = (type, x, z, yaw = Math.PI / 2, dy = 0.5) => VS.spawn(type, { position: [x, gy(x, z) + dy, z], yaw });
let X = -150;
const subject = (k) => {
  if (k === 'player') { const c = pl.character; if (!c.alive) c.revive(); pl.teleport(X, gy(X, Z) + 0.05, Z, -Math.PI / 2); return c; }
  // the player watches from the roadside (keeps the area around the case streamed in and simulated)
  if (pl.inVehicle) pl.exitVehicle({ instant: true });
  pl.teleport(X - 8, gy(X - 8, Z + 6) + 0.05, Z + 6, 0);
  return C.create({ preset: 'civilian', seed: 31 + X, kind: 'ped', position: [X, gy(X, Z), Z], yaw: -Math.PI / 2 });
};
const done = (c, vs) => { push = []; probe.c = null; for (const v of vs) VS.despawn(v); if (c !== pl.character) C.remove(c); else if (!c.alive) c.revive(); X += 30; };
pl.teleport(-60, gy(-60, Z) + 0.05, Z, 0);
game.cameraRig.snap && game.cameraRig.snap(true);
await sleep(1500);
await step(1);
pl.character.invulnerable = true;

// ---- hit at speed, hard braking right after the impact
r.hit = {};
for (const [type, sp, k] of [['sedan', 14, 'ped'], ['sedan', 14, 'player'], ['super', 22, 'player'], ['van', 14, 'ped'], ['suv', 14, 'player'], ['otobus', 14, 'ped']]) {
  const c = subject(k); await step(0.4);
  const v = car(type, X - 40, Z); await step(0.5);
  watch(c); let hits = 0; const offH = game.events.on("character:hitByVehicle", (e) => { if (e.character === c && !e.runOver) hits++; });
  push.push({ car: v, vx: sp, untilX: X - v.def.length * 0.5 + 0.2 });
  await step(9);
  const u = underOf(c);
  const res = r.hit[`${type}_${sp}_${k}`] = { st: c.state, alive: c.alive, stopUnder: r2(probe.stop), upUnder: r2(probe.up), underEnd: !!u, hits };
  if (typeof offH === "function") offH();
  assert(hits >= 1 && probe.stop <= 0.8 && !u, `hit ${type} ${sp} m/s ${k}: not left under the stopped car ${JSON.stringify(res)}`);
  if (type === 'sedan' && k === 'ped') { game.cameraRig.cinematic && game.cameraRig.cinematic({ position: new V(c.position.x - 6, c.position.y + 4, c.position.z + 7), lookAt: new V(c.position.x, c.position.y + 0.5, c.position.z), blend: 0 }); game.tick(0.016, true); await shot('hit_sedan_ped'); game.cameraRig.endCinematic && game.cameraRig.endCinematic(0); }
  done(c, [v]);
}

// ---- a car parked over a corpse
r.corpse = {};
for (const type of ['sedan', 'van']) {
  const c = subject('ped'); await step(0.4); c.kill(); await step(2.5);
  const v = car(type, c.position.x, c.position.z + 0.3, Math.PI / 2 + 0.15, 0.9);
  await step(0.1); watch(c);
  const wasUnder = !!underOf(c);
  let t = 0; for (; t < 4 && underOf(c); t += 0.1) await step(0.1);
  await step(1);
  const res = r.corpse[type] = { wasUnder, outAfter: r2(t), underEnd: !!underOf(c), st: c.state };
  assert(wasUnder && t <= 1.5 && !res.underEnd, `corpse under a parked ${type} slides out ${JSON.stringify(res)}`);
  done(c, [v]);
}

// ---- a car dropped onto a standing character
r.drop = {};
for (const [type, k] of [['sedan', 'player'], ['super', 'ped'], ['van', 'player'], ['otobus', 'ped']]) {
  const c = subject(k); await step(0.4); watch(c);
  const v = car(type, c.position.x + 0.3, c.position.z + 0.2, Math.PI / 2 + 0.2, 1.7);
  await step(6);
  const u = underOf(c);
  const res = r.drop[`${type}_${k}`] = { stopUnder: r2(probe.stop), upUnder: r2(probe.up), underEnd: !!u, st: c.state };
  assert(probe.stop <= 1.2 && !u && c.state !== 'ragdoll', `car dropped on a standing ${k} (${type}): out and up ${JSON.stringify(res)}`);
  done(c, [v]);
}

// ---- a far-LOD ped (no physics body) inside a parked car's hull
{
  const c = subject('ped'); await step(0.3); c.setPhysics(false);
  const v = car('sedan', X + 0.2, Z + 0.1); await step(0.1); watch(c);
  await step(1.5);
  const u = underOf(c);
  r.kin = { under: r2(probe.under), underEnd: !!u, body: !!c.body };
  assert(probe.under <= 0.5 && !u, `kinematic ped pushed out of a parked car ${JSON.stringify(r.kin)}`);
  done(c, [v]);
}

// ---- wedged against the deck's side barrier: out on the free side, still on the deck
{
  // walk to the deck edge (the first spot where the deck surface drops / a barrier stands)
  let ez = Z; const y0 = gy(X, Z);
  for (let d = 0; d < 40; d += 0.25) {
    const hit = C.ray(X, y0 + 0.6, Z + d, X, y0 + 0.6, Z + d + 0.3, null);
    if (hit || gy(X, Z + d + 0.3) < y0 - 1) { ez = Z + d; r.wallKind = hit ? 'barrier' : 'drop'; break; }
  }
  r.wall = { edgeZ: r2(ez - Z) };
  if (ez > Z) {
    const v = car('sedan', X, ez - 1.0, Math.PI / 2); await step(1.5);
    const cz = Math.min(v.position.z + 0.75, ez - 0.45);   // between the car's middle and the barrier (clear of it)
    const c = subject('ped'); c.teleport(X, gy(X, cz), cz, 0); await step(0.1); watch(c);
    await step(2);
    const u = underOf(c);
    r.wall = { ...r.wall, carZ: r2(v.position.z - Z), z: r2(c.position.z - Z), y: r2(c.position.y - y0), underEnd: !!u, stand: c.state };
    assert(!u && c.position.z < v.position.z && Math.abs(c.position.y - y0) < 0.6, `wedged at the barrier: out on the free side, on the deck ${JSON.stringify(r.wall)}`);
    done(c, [v]);
  }
}

// ---- run-over still works: a car rolls over a downed ped
{
  const c = subject('ped'); await step(0.3);
  c.ragdoll(new V(0, 0, 0), 6); await step(0.8);
  const n0 = c.runOverCount || 0, h0 = c.health;
  let ev = 0; const off = game.events.on('character:hitByVehicle', (e) => { if (e.character === c && e.runOver) ev++; });
  const v = car('sedan', X - 12, c.position.z + 0.8); await step(0.4);       // the left wheels over the body
  push.push({ car: v, vx: 6, untilX: X + 8 });
  await step(5);
  if (typeof off === 'function') off();
  r.runOver = { wheels: (c.runOverCount || 0) - n0, events: ev, dmg: r2(h0 - c.health), alive: c.alive };
  assert(r.runOver.wheels >= 2 && ev >= 1, `run-over still registers ${JSON.stringify(r.runOver)}`);
  done(c, [v]);
}

pl.character.invulnerable = false;
r.errors = game.errors.map((e) => e.system + '.' + e.hook + ':' + e.message).slice(0, 8);
assert(r.errors.length === 0, 'no game errors');
return r;
