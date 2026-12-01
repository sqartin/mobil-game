// e2e (built game): wave 3 vehicle fixes in the real city on the phone preset — rider hands on the Kartal / bicycle
// grips (palm → grip distance + close-up), a motorbike launched into a lamp post throws the rider, two cars shoved
// into each other at low / medium speed end side by side (no stacking, no overlap), crash sounds counted per impact.
//   node tools/e2e.mjs tests/e2e/vehx_wave3.js --name vehx_wave3 --mobile --quality potato --timeout 600
await sleep(1200);
const r = {};
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(5000);
for (let i = 0; i < 12; i++) { if (game.missions && game.missions.skip) game.missions.skip(); await sleep(300); }
// (the 2.18.1 story opens with chapter / title cards: drop the opening mission and wait for free roam)
if (game.missions && game.missions.active) game.missions.abort();
for (let i = 0; i < 40 && game.mode !== 'play'; i++) await sleep(250);
game.peds?.setEnabled?.(false); game.police?.setEnabled?.(false); game.traffic?.setEnabled?.(false);
if (game.wanted) game.wanted.suppressed = true;
const pl = game.player, V = game.vehicles;
const audioCount = {};
const play0 = game.audio.play.bind(game.audio);
game.audio.play = (n, o) => { audioCount[n] = (audioCount[n] || 0) + 1; return play0(n, o); };
const r2 = (v) => Math.round(v * 100) / 100;
const grips = (v) => {
  const c = v.driver, b = v.model.anchors.bars, g = new game.camera.position.constructor(), h = g.clone();
  v.group.updateMatrixWorld(true);
  const out = [];
  for (const [s, hand] of [[1, c.model.leftHand], [-1, c.model.rightHand]]) {
    g.set(s * b.x, b.y, b.z).applyMatrix4(v.group.matrixWorld); hand.updateWorldMatrix(true, false); h.setFromMatrixPosition(hand.matrixWorld);
    out.push(r2(g.distanceTo(h)));
  }
  return out;
};
const spot = () => game.world.findSpawn(pl.position, { kind: 'car', min: 6, max: 60 });

// --- riders' hands on the grips
for (const t of ['kartal', 'kumru']) {
  const sp = spot();
  const v = V.spawn(t, { position: [sp.x, game.world.heightAt(sp.x, sp.z) + 0.3, sp.z], yaw: sp.yaw });
  await sleep(300);
  pl.enterVehicle(v, { instant: true }); game.cameraRig.snap?.(true);
  for (let i = 0; i < 40 && game.camera.position.distanceTo(v.position) > 12; i++) await sleep(150);
  await sleep(600);
  r['grip_' + t] = grips(v);
  r['cam_' + t] = r2(game.camera.position.distanceTo(v.position));
  assert(Math.max(...r['grip_' + t]) < 0.07, t + ' hands on the grips ' + JSON.stringify(r['grip_' + t]));
  await shot('rider_' + t);
  pl.exitVehicle({ instant: true }); await sleep(300); V.despawn(v);
}

// --- motorbike into a lamp post (launched at 9 m/s)
{
  // a fixed street lamp (Üsküdar side road, a straight road approach): the new game no longer starts there, and the
  // lamp nearest to the story's start sits behind a kerb
  pl.teleport(161.6, game.world.heightAt(161.6, -176) + 0.1, -176, 0); await sleep(1500);
  const lamp = game.world.props.find('lamp', pl.position.x, pl.position.z, 200) || game.world.props.find('tlPole', pl.position.x, pl.position.z, 200);
  r.lamp = lamp && { x: r2(lamp.x), z: r2(lamp.z) };
  if (lamp) {
    const lx = lamp.x, lz = lamp.z;
    let best = null;
    for (let k = 0; k < 16 && !best; k++) {
      const a = k / 16 * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      let ok = true; for (let d = 2; d < 9; d += 1) if (!game.world.isRoad(lx + dx * d, lz + dz * d)) ok = false;
      if (ok) best = { dx, dz };
    }
    if (best) {
      pl.teleport(lx + best.dx * 8 + 2, game.world.heightAt(lx, lz) + 0.1, lz + best.dz * 8, 0); await sleep(800);
      const yaw = Math.atan2(-best.dx, -best.dz);
      const v = V.spawn('kartal', { position: [lx + best.dx * 7, game.world.heightAt(lx, lz) + 0.3, lz + best.dz * 7], yaw });
      await sleep(300);
      pl.enterVehicle(v, { instant: true }); await sleep(500);
      v.body.velocity.set(-best.dx * 9, 0, -best.dz * 9);
      for (let i = 0; i < 20 && pl.inVehicle; i++) { v.body.velocity.set(-best.dx * 9, v.body.velocity.y, -best.dz * 9); await sleep(50); }
      await sleep(1500);
      r.pole = { thrown: !pl.inVehicle, state: pl.character.state };
      assert(r.pole.thrown, 'rider thrown by the lamp post ' + JSON.stringify(r.pole));
      await shot('pole');
      await sleep(3000);
      if (pl.inVehicle) pl.exitVehicle({ instant: true });
      V.despawn(v);
    } else r.pole = 'no clear approach';
  }
}

// --- car-car shoves: a hatch into a parked SUV at 4 and 9 m/s, side by side afterwards
for (const sp0 of [4, 9]) {
  const sp = spot();
  const s = Math.sin(sp.yaw), c = Math.cos(sp.yaw), y = game.world.heightAt(sp.x, sp.z) + 0.3;
  const b = V.spawn('suv', { position: [sp.x, y, sp.z], yaw: sp.yaw });
  const a = V.spawn('super', { position: [sp.x - s * 9, y, sp.z - c * 9], yaw: sp.yaw });
  await sleep(600);
  const n0 = (audioCount.crash_tap || 0) + (audioCount.crash_small || 0) + (audioCount.crash_medium || 0) + (audioCount.crash_big || 0);
  for (let i = 0; i < 12; i++) { a.body.velocity.set(s * sp0, a.body.velocity.y, c * sp0); await sleep(50); }
  await sleep(2500);
  const n1 = (audioCount.crash_tap || 0) + (audioCount.crash_small || 0) + (audioCount.crash_medium || 0) + (audioCount.crash_big || 0);
  const rise = Math.max(a.body.position.y, b.body.position.y) - y;
  const gap = (b.position.x - a.position.x) * s + (b.position.z - a.position.z) * c;
  r['shove' + sp0] = { rise: r2(rise), gap: r2(gap), minGap: r2((a.def.length + b.def.length) / 2), sounds: n1 - n0 };
  assert(rise < 0.6 && gap > (a.def.length + b.def.length) / 2 - 0.15, 'no stacking / overlap after a ' + sp0 + ' m/s shove ' + JSON.stringify(r['shove' + sp0]));
  await shot('shove' + sp0);
  V.despawn(a); V.despawn(b);
}
r.audio = audioCount;
r.errors = game.errors.length;
return r;
