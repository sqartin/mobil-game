// e2e (built game): shooting people inside vehicles (gameplay/combatCabin.js) in the real city on the phone preset —
//   A  a moving traffic car: rounds through the windscreen kill the (placeholder) driver, the windscreen pane is shot out,
//      a real body sits slumped at the wheel and the car coasts to a stop
//   B  a parked car with an NPC driver: rounds into the door panel (below the window line) do not reach him (penetration
//      chance forced to 0), the car takes the damage; a round through the side window kills him (slumped in the seat)
//   C  armoured: the swat van stops every round at the driver's window (no glass broken, driver unhurt)
//   D  aim assist ('medium'): with a wanted level the cop driving a police car is locked through the glass; the shot
//      fired by the player controller hits his head (combat:hit headshot + cabin)
//   E  a motorbike rider is hit directly (no glass)
//   F  NPC fire through the player's own car window hurts the player modestly
//   node tools/e2e.mjs tests/e2e/shoot_glass.js --name shoot_glass --mobile --quality potato --timeout 600
await sleep(1200);
const r = {};
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(5000);
for (let i = 0; i < 12; i++) { if (game.missions && game.missions.skip) game.missions.skip(); await sleep(300); }
if (game.missions && game.missions.active) game.missions.abort();
for (let i = 0; i < 40 && game.mode !== 'play'; i++) await sleep(250);
game.peds?.setEnabled?.(false); game.police?.setEnabled?.(false);
if (game.wanted) game.wanted.suppressed = true;
const pl = game.player, V = game.vehicles, C = game.combat, CAB = C.cabin;
const T3 = game.camera.position.constructor;
const r2 = (v) => Math.round(v * 100) / 100;
const hits = [];
game.events.on('combat:hit', (e) => { if (e.owner === pl.character) hits.push({ target: e.target, head: !!e.headshot, kind: e.target && e.target.kind, dmg: r2(e.damage) }); });
pl.inventory.give('rifle', 400); pl.inventory.select('rifle');
const inv = pl.inventory;
const fireOpts = { inventory: inv, spreadMul: 0 };
const o = new T3(), d = new T3(), w = new T3();
/** One player round from just in front of the chest at a world point. */
function shootAt(pt) {
  pl.character.chest(o);
  d.subVectors(pt, o).normalize();
  o.addScaledVector(d, 0.35);
  return C.fire(pl.character, o, d, fireOpts);
}
/** World point of a model-space point of vehicle v. */
const local = (v, x, y, z, out = new T3()) => { v.group.updateMatrixWorld(true); return out.set(x, y, z).applyMatrix4(v.group.matrixWorld); };
const clear = (a, b) => !game.physics.raycast(a, b, { mask: 1 });   // GROUPS.STATIC
/** A road spot with free space on the car's left side (player stands there). */
function sideSpot(minD = 8, maxD = 70) {
  for (let k = 0; k < 40; k++) {
    const sp = game.world.findSpawn(pl.position, { kind: 'car', min: minD, max: maxD });
    if (!sp) continue;
    const s = Math.sin(sp.yaw), c = Math.cos(sp.yaw), y = game.world.heightAt(sp.x, sp.z);
    const a = new T3(sp.x, y + 1.3, sp.z), b = new T3(sp.x + c * 6.5, y + 1.3, sp.z - s * 6.5);
    if (clear(a, b) && Math.abs(game.world.heightAt(b.x, b.z) - y) < 0.4) return sp;
  }
  return null;
}
/** Park vehicle type t with the player 6.5 m off its left side, facing it. */
async function setup(t) {
  const sp = sideSpot();
  const y = game.world.heightAt(sp.x, sp.z);
  const v = V.spawn(t, { position: [sp.x, y + 0.3, sp.z], yaw: sp.yaw, mode: 'physics' });
  const s = Math.sin(sp.yaw), c = Math.cos(sp.yaw);
  pl.teleport(sp.x + c * 6.5, y + 0.05, sp.z - s * 6.5, sp.yaw - Math.PI / 2);
  await sleep(900);
  return v;
}
function seatNpc(v, preset, team, seat = 0) {
  const n = game.npcs.spawn({ preset, team, position: [v.position.x + 3, v.position.y, v.position.z], health: 100, weapon: 'pistol' });
  n.character.enterVehicle(v, seat);
  return n;
}
const camOn = (v, side = 1) => {
  const pos = local(v, side * 3.2, 1.7, 1.6);
  const at = local(v, 0.35 * side, 0.9, 0);
  game.cameraRig.cinematic({ position: [pos.x, pos.y, pos.z], lookAt: [at.x, at.y, at.z], blend: 0 });
};

// ---------------------------------------------------------------- A: moving traffic car, windscreen
{
  game.traffic.setEnabled(true); game.traffic.setDensity?.(1);
  let car = null;
  for (let i = 0; i < 60 && !car; i++) {
    await sleep(500);
    for (const v of game.traffic.list) {
      const dr = v.driver;
      if (v.mode === 'kinematic' && dr && dr.isTrafficDriver && dr.alive && !v.isBike && v.def.body !== 'van' && v.def.body !== 'truck' && Math.abs(v.speed) > 3) { car = v; break; }
    }
  }
  r.A = { found: !!car };
  if (car) {
    // stand 15 m ahead of it, 3.5 m to its right, and shoot through the windscreen at the driver's head
    const f = car.forward, y = car.position.y;
    const px = car.position.x + f.x * 15 - f.z * 3.5, pz = car.position.z + f.z * 15 + f.x * 3.5;
    pl.teleport(px, game.world.heightAt(px, pz) + 0.05, pz, Math.atan2(-f.x, -f.z));
    const drv = car.driver;
    r.A.type = car.def.id; r.A.speed0 = r2(car.speed);
    let shots = 0;
    for (let i = 0; i < 14 && drv.alive; i++) {
      drv.head(w);
      if (shootAt(w)) shots++;
      await sleep(160);
    }
    r.A.shots = shots;
    r.A.driverDead = !drv.alive;
    r.A.glass = car.model.glassBroken;
    const body = car.driver;
    r.A.body = body ? { slumped: !!body.slumped, alive: body.alive, state: body.state } : null;
    camOn(car, -1); await sleep(400); await shot('A_windscreen');
    let maxWait = 0;
    for (; maxWait < 24 && Math.abs(car.speed) > 0.5; maxWait++) await sleep(500);
    r.A.speedEnd = r2(car.speed); r.A.waited = maxWait / 2;
    r.A.stillSlumped = !!(car.driver && car.driver.slumped);
    await sleep(300); camOn(car, -1); await sleep(400); await shot('A_stopped');
    game.cameraRig.endCinematic(0);
    assert(r.A.driverDead, 'traffic driver killed through the windscreen ' + JSON.stringify(r.A));
    assert((r.A.glass & 1) !== 0, 'windscreen pane shot out ' + JSON.stringify(r.A));
    assert(r.A.body && r.A.body.slumped && !r.A.body.alive, 'dead driver slumped at the wheel ' + JSON.stringify(r.A));
    assert(Math.abs(car.speed) < 0.6, 'car coasted to a stop ' + JSON.stringify(r.A));
  } else assert(false, 'no moving traffic car found');
  game.traffic.setEnabled(false);
  await sleep(500);
}

// ---------------------------------------------------------------- B: door panel vs. side window
{
  const v = await setup('sedan');
  const n = seatNpc(v, 'civilian', 'civilian');
  await sleep(600);
  const pc = CAB.TUNING.panelChance; CAB.TUNING.panelChance = 0;
  const seat = v.model.anchors.seats[0];
  const doorPt = local(v, v.def.width / 2, 0.55, seat.z);
  const h0 = v.health;
  hits.length = 0;
  for (let i = 0; i < 6; i++) { shootAt(doorPt); await sleep(180); }
  r.B = { driverHealth: r2(n.character.health), carDamage: r2(h0 - v.health), glass: v.model.glassBroken, hits: hits.length };
  assert(n.character.alive && n.character.health >= 100, 'door panel shots do not reach the driver ' + JSON.stringify(r.B));
  assert(h0 - v.health > 0, 'door panel shots damage the car ' + JSON.stringify(r.B));
  assert(v.model.glassBroken === 0, 'door panel shots break no glass ' + JSON.stringify(r.B));
  CAB.TUNING.panelChance = pc;
  hits.length = 0;
  for (let i = 0; i < 8 && n.character.alive; i++) { n.character.head(w); shootAt(w); await sleep(180); }
  const hh = hits.filter((h) => h.target === n.character);
  r.B.window = { dead: !n.character.alive, slumped: !!n.character.slumped, inSeat: n.character.vehicle === v, glass: v.model.glassBroken, heads: hh.filter((h) => h.head).length, hits: hh.length };
  camOn(v, 1); await sleep(500); await shot('B_side_window');
  game.cameraRig.endCinematic(0);
  assert(r.B.window.dead && r.B.window.slumped && r.B.window.inSeat, 'side-window shots kill the driver, slumped in the seat ' + JSON.stringify(r.B.window));
  assert((r.B.window.glass & 4) !== 0, 'left front side window shot out ' + JSON.stringify(r.B.window));
  assert(r.B.window.heads > 0, 'head shots through the glass ' + JSON.stringify(r.B.window));
  // opening the door: the body is pulled out by whoever takes the seat
  const n2 = seatNpc(v, 'civilian', 'civilian', 0);
  await sleep(1500);
  r.B.pulled = { bodyOut: n.character.vehicle === null, bodyState: n.character.state, newDriver: v.driver === n2.character };
  assert(r.B.pulled.bodyOut && r.B.pulled.newDriver, 'a dead body is pulled out of the seat ' + JSON.stringify(r.B.pulled));
  await shot('B_body_out');
  n2.remove(); n.remove(); V.despawn(v);
}

// ---------------------------------------------------------------- C: armoured (swat van)
{
  const v = await setup('swat');
  const n = seatNpc(v, 'cop', 'civilian');
  await sleep(600);
  hits.length = 0;
  for (let i = 0; i < 6; i++) { n.character.head(w); shootAt(w); await sleep(180); }
  r.C = { armored: !!v.armored, alive: n.character.alive, health: r2(n.character.health), glass: v.model.glassBroken, carHits: hits.filter((h) => h.kind === 'vehicle').length };
  assert(r.C.alive && r.C.health >= 100 && r.C.glass === 0, 'armoured van protects its driver ' + JSON.stringify(r.C));
  n.remove(); V.despawn(v);
}

// ---------------------------------------------------------------- D: aim lock on a hostile police driver
{
  const v = await setup('police');
  const n = seatNpc(v, 'cop', 'police');
  n.character.kind = 'cop';
  game.wanted.suppressed = false; game.wanted.setLevel(2); game.wanted.lock(true);
  game.setSetting ? game.setSetting('aimAssist', 'medium') : (game.settings.aimAssist = 'medium');
  const rig = game.cameraRig;
  rig.yaw = Math.atan2(v.position.x - pl.position.x, v.position.z - pl.position.z) + 0.12; rig.pitch = -0.05;
  const inp = game.input, down0 = inp.down.bind(inp), pressed0 = inp.pressed.bind(inp);
  let fireN = 0;
  inp.down = (a) => a === 'aim' || down0(a);
  inp.pressed = (a) => (a === 'fire' && fireN > 0 ? (fireN--, true) : pressed0(a));
  let locked = false;
  for (let i = 0; i < 20 && !locked; i++) { await sleep(150); locked = pl.lockTarget === n.character; }
  r.D = { locked, lock: pl.lockTarget ? (pl.lockTarget.name || pl.lockTarget.kind) : null };
  await sleep(500);
  await shot('D_lock');
  hits.length = 0;
  for (let i = 0; i < 14 && n.character.alive; i++) { fireN = 1; await sleep(450); }
  const hh = hits.filter((h) => h.target === n.character);
  r.D.hits = hh.length; r.D.heads = hh.filter((h) => h.head).length; r.D.dead = !n.character.alive; r.D.slumped = !!n.character.slumped;
  inp.down = down0; inp.pressed = pressed0;
  await sleep(300); await shot('D_after');
  assert(r.D.locked, 'aim assist locks the police driver through the glass ' + JSON.stringify(r.D));
  assert(r.D.hits > 0 && r.D.dead, 'player shots through the glass kill the locked driver (medium: chest) ' + JSON.stringify(r.D));
  game.wanted.lock(false); game.wanted.setLevel(0); game.wanted.suppressed = true;
  n.remove(); V.despawn(v);
}

// ---------------------------------------------------------------- E: motorbike rider (no glass)
{
  const v = await setup('kartal');
  const n = seatNpc(v, 'civilian', 'civilian');
  await sleep(600);
  hits.length = 0;
  n.character.chest(w); shootAt(w); await sleep(250);
  r.E = { hit: hits.some((h) => h.target === n.character), health: r2(n.character.health) };
  assert(r.E.hit && r.E.health < 100, 'motorbike rider can be shot ' + JSON.stringify(r.E));
  n.remove(); V.despawn(v);
}

// ---------------------------------------------------------------- F: NPC fire through the player's own window
{
  const v = await setup('hatch');
  const gx = pl.position.x, gz = pl.position.z;
  pl.enterVehicle(v, { instant: true });
  await sleep(800);
  const g = game.npcs.spawn({ preset: 'gang_a', team: 'gang', position: [gx, game.world.heightAt(gx, gz), gz], weapon: 'rifle', behavior: 'idle', health: 100 });
  await sleep(600);
  const hp0 = pl.health, ginv = g.inventory || C.inventoryOf(g.character);
  ginv.give && ginv.give('rifle', 100); ginv.select && ginv.select('rifle');
  let n = 0;
  for (let i = 0; i < 4; i++) {
    g.character.chest(o); pl.character.head(w);
    d.subVectors(w, o).normalize(); o.addScaledVector(d, 0.4);
    if (C.fire(g.character, o, d, { inventory: ginv, spreadMul: 0 })) n++;
    await sleep(300);
  }
  r.F = { shots: n, hp0: r2(hp0), hp1: r2(pl.health), glass: v.model.glassBroken, alive: pl.alive !== false };
  assert(r.F.hp1 < r.F.hp0 && r.F.alive, 'NPC rounds through the window hurt the player (modestly) ' + JSON.stringify(r.F));
  g.remove();
  pl.exitVehicle({ instant: true }); await sleep(300); V.despawn(v);
}
r.combatStats = { shots: C.stats.shots, raysPeak: C.stats.raysPeak };
r.errors = game.errors.length;
if (game.errors.length) r.errorList = game.errors.slice(0, 5).map(String);
assert(game.errors.length === 0, 'game.errors empty');
return r;
