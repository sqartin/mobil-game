// e2e (built game): deaths end lying on the ground + nobody stuck under a car, in real time on the real city.
// Peds / cops / gang killed by rifle, head shot, melee, explosion, kill() (some while talking / walking) → down within
// ~2 s and still down 5 s later; a car parked on the downed player → the player slides out from under it and is up
// after the knock-down.
//   node tools/e2e.mjs tests/e2e/char_death.js --name char_death --mobile --quality potato --timeout 600
await sleep(1200);
const r = {};
// software GL runs at a few fps and the fixed steps per frame are capped: wait in SIMULATED seconds (fixed steps)
const clock = { t: 0 };
game.addSystem('e2eSimClock', { fixedUpdate(h) { clock.t += h; } });
const wait = async (sec) => { const t0 = clock.t; while (clock.t - t0 < sec) await sleep(50); };
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(3000);
for (const k of ['traffic', 'police']) if (game[k] && game[k].setEnabled) game[k].setEnabled(false);
if (game.wanted) game.wanted.suppressed = true;
const pl = game.player, C = game.characters, V = pl.character.position.constructor;
const sq = game.world.poi('clock_square');
const gy = (x, z) => (game.world.surfaceY ? game.world.surfaceY(x, z) : game.world.heightAt(x, z));
pl.teleport(sq.x, gy(sq.x, sq.z - 10) + 0.05, sq.z - 10, 0);
game.cameraRig.snap && game.cameraRig.snap(true);
await sleep(1500);
const HEAD = 4, HIPS = 0, tv = new V();
const lying = (c) => { c.group.updateWorldMatrix(true, true); const g = C.floorAt(c.position.x, c.position.y + 1.2, c.position.z); return c.model.bones[HEAD].getWorldPosition(tv).y - g < 0.65 && c.model.bones[HIPS].getWorldPosition(tv).y - g < 0.65; };
const presets = ['civilian', 'cop', 'gang_a', 'swat', 'soldier', 'worker', 'tourist', 'gang_b'];
const vs = [];
for (let i = 0; i < 16; i++) {
  const x = sq.x - 8 + (i % 8) * 2.3, z = sq.z - 4 + Math.floor(i / 8) * 3;
  const c = C.create({ preset: presets[i % 8], seed: 300 + i, kind: 'ped', position: [x, gy(x, z), z], yaw: i });
  if (i % 4 === 1) c.setPose('talk'); else if (i % 4 === 2) c.move(1, 0, 1.6);
  vs.push(c);
}
await wait(2.5);
const dir = new V(0, 0, 1);
vs.forEach((c, i) => {
  const m = i % 5;
  if (m === 0) c.takeDamage(500, { type: 'bullet', source: pl.character, direction: dir });
  else if (m === 1) c.takeDamage(500, { type: 'bullet', source: pl.character, direction: dir, headshot: true });
  else if (m === 2) c.takeDamage(500, { type: 'melee', source: pl.character, direction: new V(1, 0, 0) });
  else if (m === 3) { game.combat.explode(new V(c.position.x + 1, c.position.y + 0.3, c.position.z), { radius: 2.5, damage: 400, source: pl.character }); if (c.alive) c.kill(); }
  else c.kill();
});
await wait(2.1);
r.down2s = vs.filter((c) => !C.list.includes(c) || lying(c)).length;
const qy = (c) => { c.group.updateWorldMatrix(true, false); return +new V(0, 1, 0).applyQuaternion(c.group.quaternion).y.toFixed(2); };
r.notDown2s = vs.map((c, i) => (C.list.includes(c) && !lying(c) ? { i, m: i % 5, ph: c._phase, ragT: +c._ragT.toFixed(2), deadT: +c._deadT.toFixed(2), col: +c._colT.toFixed(2), upY: qy(c), v: c.body ? +c.body.velocity.length().toFixed(2) : null, w: c.body ? +c.body.angularVelocity.length().toFixed(2) : null, wr: +c.anim.w.rag.toFixed(2), vis: c.group.visible } : null)).filter(Boolean);
await shot('corpses_2s');
await wait(5);
r.down7s = vs.filter((c) => !C.list.includes(c) || lying(c)).length;
assert(r.down2s === vs.length, `all down within ~2 s (${r.down2s}/${vs.length})`);
assert(r.down7s === vs.length, `all still down 5 s later (${r.down7s}/${vs.length})`);
// a car parked on the downed player
const px = sq.x + 14, pz = sq.z - 14;
pl.teleport(px, gy(px, pz) + 0.05, pz, 0);
await wait(0.8);
pl.character.ragdoll(new V(0, 0, 0), 4);
await wait(0.6);
const car = game.vehicles.spawn('sedan', { position: [pl.character.position.x, gy(px, pz) + 0.6, pl.character.position.z], yaw: Math.PI / 2 });
// (the car lands on the body within ~0.3 s; a car stopped over a downed body now slides it out right away, so
// sample right after the landing instead of 0.5 s later)
await wait(0.05);
const _po = { nx: 0, nz: 0, pen: 0, vx: 0, vz: 0, vehicle: null };
const ins = () => { const c = pl.character, q = c.position; return C.vehicleOverlap(q.x, c.state === 'ragdoll' ? q.y - 0.6 : q.y, q.z, null, null, _po); };
r.underCar = false;
for (let i = 0; i < 20 && !r.underCar; i++) { r.underCar = ins(); if (!r.underCar) await wait(0.05); }
await shot('car_on_player');
const tf = clock.t; r.trace = []; let nt = 0;
while (clock.t - tf < 8 && (ins() || pl.character.state === 'ragdoll')) {
  await sleep(50);
  const c = pl.character;
  if (clock.t - tf >= nt) { nt += 0.5; r.trace.push([+(clock.t - tf).toFixed(2), c._phase, +c._ragT.toFixed(2), +c._ragDur.toFixed(2), +c._outT.toFixed(2), ins(), c.body ? +c.body.velocity.length().toFixed(2) : null]); }
}
const t = clock.t - tf;
r.freeSec = +t.toFixed(2);
r.freeState = pl.character.state;
assert(r.underCar, 'the car really stood over the downed player');
assert(!ins() && pl.character.state !== 'ragdoll', 'player out from under the car and up');
assert(t < 3.4 + 1 + 1.2, 'freed within ~1 s of the knock-down time (+ get-up)');
await shot('player_out');
game.vehicles.despawn(car);
r.fps = game.stats.fps;
r.errors = game.errors.map((e) => e.system + '.' + e.hook + ':' + e.message).slice(0, 8);
assert(r.errors.length === 0, 'no game errors');
return r;
