// e2e: starting a mission while sitting in your own car → the car brakes to a stop and the player steps out before the
// opening talk / cutscene.   node tools/e2e.mjs tests/e2e/mission_stepout.js --name stepout --mobile --quality potato --timeout 400
await sleep(1200);
const r = {};
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(3000);
for (let i = 0; i < 60 && game.mode !== 'play'; i++) { await key('Enter', 'down'); await sleep(60); await key('Enter', 'up'); await sleep(500); }
if (game.missions && game.missions.active) game.missions.abort();
await sleep(1500);
const pl = game.player, sp = game.world.poi('garage');
const gy = (x, z) => (game.world.heightAt ? game.world.heightAt(x, z) : game.world.groundAt ? game.world.groundAt(x, z) : 0);
async function carNearStart(type, dx) {
  const here = pl.position;
  const car = game.vehicles.spawn(type, { x: here.x + 4, y: here.y + 0.6, z: here.z, yaw: 0 });
  await sleep(400); pl.enterVehicle(car, { instant: true }); await sleep(500);
  const x = sp.x + dx, z = sp.z + 12;
  car.teleport(x, gy(x, z) + 0.6, z, 0);
  await sleep(3000);
  return car;
}
const car = await carNearStart('sedan', 8);
r.inCarBefore = pl.inVehicle; r.distToStart = Math.round(Math.hypot(pl.position.x - sp.x, pl.position.z - sp.z));
assert(r.inCarBefore && r.distToStart < 45, 'seated near the start (' + r.distToStart + ' m)');
game.missions.start('ilk_teslimat', { force: true });
let out = -1;
for (let i = 0; i < 40; i++) { await sleep(250); if (!pl.inVehicle) { out = i * 0.25; break; } }
r.steppedOutAfter = out;
await shot('stepped_out');
assert(out >= 0, 'player got out of their own car for the mission talk');
game.missions.abort(); await sleep(1500);
const car2 = await carNearStart('hatch', -8);
const f = { x: Math.sin(car2.yaw || 0), z: Math.cos(car2.yaw || 0) };
if (car2.body) { car2.body.velocity.x = f.x * 9; car2.body.velocity.z = f.z * 9; }
game.missions.start('ilk_teslimat', { force: true });
let out2 = -1, sp2 = 0;
for (let i = 0; i < 40; i++) { await sleep(150); if (!pl.inVehicle) { out2 = i * 0.15; sp2 = Math.abs(car2.speed || 0); break; } }
r.movingStepOut = out2; r.carSpeedAtExit = +sp2.toFixed(2);
assert(out2 >= 0 && sp2 < 2.5, 'moving own car: braked, then stepped out');
r.errors = game.errors.map((e) => e.system + '.' + e.hook + ':' + e.message).slice(0, 8);
assert(r.errors.length === 0, 'no game errors');
return r;
