// e2e (built game, real city): robberies driven through the touch controls — bank tellers → wanted → escape → money,
// vault (thermal drill), kuyumcu smash + fence, büfe hold-up, armoured cash truck, map badges, potato draw calls.
//   node tools/e2e.mjs tests/e2e/robbery.js --name robbery --mobile --quality potato --timeout 800
await sleep(1200);
const r = { checks: {}, perf: {}, fails: [] };
const ok = (k, v, info) => { r.checks[k] = info === undefined ? !!v : [!!v, info]; if (!v) r.fails.push(k); };
const p0 = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p0;
await sleep(3000);
game.missions.abort(); await sleep(400);
const pl = game.player, rb = game.robbery, it = game.activities.interiors, w = game.wanted, dm = game.devmenu;
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
const waitFor = async (fn, sec) => { for (let t = 0; t < sec; t += 0.25) { if (fn()) return true; await step(0.25); } return !!fn(); };
const stats = async (label, n = 4) => { const s = []; for (let i = 0; i < n; i++) { await sleep(350); s.push([game.stats.fps, game.stats.drawCalls, game.stats.triangles]); } const avg = (k) => Math.round(s.reduce((a, x) => a + x[k], 0) / s.length); r.perf[label] = { fps: avg(0), draws: avg(1), tris: avg(2) }; };
const look = async () => { await sleep(350); };
const tapRect = async (id, hold = 0.12) => { const q = game.input.touch && game.input.touch.rect(id); if (!q || !q.visible) return false; await touch([{ id: 5, x: q.cx, y: q.cy }], 'start'); await step(hold); await touch([{ id: 5, x: q.cx, y: q.cy }], 'end'); await step(0.1); return true; };
const tapEl = async (el) => { if (!el) return false; const b = el.getBoundingClientRect(); await touch([{ id: 6, x: b.left + b.width / 2, y: b.top + b.height / 2 }], 'start'); await step(0.12); await touch([{ id: 6, x: b.left + b.width / 2, y: b.top + b.height / 2 }], 'end'); await step(0.1); return true; };
const local = (lx, lz, yaw = 0) => { const a = it.anchor; pl.teleport(a.x + lx, a.y + 0.05, a.z + lz, yaw); };
const cam = (pp, t, fov = 64) => { const a = it.anchor; game.cameraRig.cinematic({ position: [a.x + pp[0], a.y + pp[1], a.z + pp[2]], lookAt: [a.x + t[0], a.y + t[1], a.z + t[2]], fov, blend: 0 }); };
const front = async (v, label) => { const d = v.door; dm.cheats.teleport(d.x + d.nx * 6 + d.nz * 2, d.z + d.nz * 6 - d.nx * 2, d.yaw + Math.PI); await step(3); game.cameraRig.cinematic({ position: [d.x + d.nx * 11 - d.nz * 4, d.y + 3, d.z + d.nz * 11 + d.nx * 4], lookAt: [d.x, d.y + 2.4, d.z], fov: 55, blend: 0 }); await step(0.5); await look(); await shot(label); game.cameraRig.endCinematic(0); };
const enter = async (v) => { dm.cheats.teleport(v.x + v.door.nx * 3, v.z + v.door.nz * 3, v.yaw + Math.PI); await step(1.5); pl.teleport(v.x, pl.position.y, v.z, v.yaw + Math.PI); await waitFor(() => it.inside, 6); await step(1); return it.inside; };
const leave = async () => { const ex = it.spec.exit; local(ex.x, ex.z + 1.6, Math.PI); await step(0.4); local(ex.x, ex.z, Math.PI); await waitFor(() => it.phase === 'street', 5); await step(0.8); return it.phase === 'street'; };
const escape = async () => { w.holdMin(0); w.clear(); await step(0.5); };
const aimAt = async (pos) => {
  const rig = game.cameraRig, o = { x: 0, y: 0, z: 0 }, d = { x: 0, y: 0, z: 0 };
  const O = new pl.position.constructor(), D = new pl.position.constructor();
  for (let k = 0; k < 4; k++) {
    rig.aimRay(O, D);
    const tx = pos.x - O.x, ty = pos.y - O.y, tz = pos.z - O.z;
    let dy = Math.atan2(tx, tz) - Math.atan2(D.x, D.z); while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    rig.yaw = rig.yaw + dy;
    rig.pitch = rig.pitch + (Math.atan2(ty, Math.hypot(tx, tz)) - Math.asin(Math.max(-1, Math.min(1, D.y)))) * 0.9;
    await step(0.1);
  }
};
const chest = (ch) => ({ x: ch.position.x, y: ch.position.y + 1.25, z: ch.position.z });
try {
  pl.inventory.give('pistol', 240); pl.inventory.select('pistol');
  pl.addMoney(5000);
  await touch([{ id: 1, x: 500, y: 150 }], 'start'); await step(0.1); await touch([{ id: 1, x: 500, y: 150 }], 'end'); await step(0.2);
  ok('touch scheme', game.input.scheme === 'touch', game.input.scheme);
  r.sites = rb.sites.map((s) => [s.id, s.venue ? [Math.round(s.venue.x), Math.round(s.venue.z)] : null]);
  ok('all sites placed', rb.sites.every((s) => s.venue), r.sites.filter((s) => !s[1]));
  // ---------------------------------------------------------------- map badges (zoomed full map)
  const bk = rb.venue('bank_uskudar');
  dm.cheats.teleport(bk.x + 30, bk.z + 30, 0); await step(2);
  if (game.ui.menus && game.ui.menus.showMap) { game.ui.menus.showMap(); await step(0.5); await look(); await shot('map_full'); game.ui.menus.hide(); await step(0.3); }
  // ---------------------------------------------------------------- bank: tellers → wanted → escape → money
  await front(bk, 'bank_front');
  ok('bank inside', await enter(bk));
  pl.character.invulnerable = true;
  cam([0, 3.0, -9.5], [0, 1.4, 3], 72); await step(0.3); await look(); await shot('bank_lobby'); game.cameraRig.endCinematic(0);
  await stats('bank_inside');
  const m0 = pl.money;
  local(-3, -1.6, 0); await step(0.4);
  await tapRect('aim');
  ok('drawn+aiming via touch AIM', pl.weaponDrawn && pl.aiming);
  for (const t of rb.room.tellers) { local(t.ch.position.x - it.anchor.x, -1.4, 0); await step(0.3); await aimAt(chest(t.ch)); await step(4.0); if (t === rb.room.tellers[1]) { await look(); await shot('bank_holdup'); } }
  ok('tellers emptied', rb.room.tellers.every((t) => t.done), rb.room.tellers.map((t) => t.done));
  const loot = rb.bag.cash; r.bankCash = loot;
  await tapRect('aim');
  await leave();
  ok('bank: 3+ stars', w.level >= 3, w.level);
  await step(5); await look(); await shot('bank_street_police');
  r.police = { units: game.police.units.length, stats: game.police.stats };
  ok('police responded', game.police.stats.spawnedCars > 0);
  ok('not banked during pursuit', pl.money === m0);
  await escape();
  ok('bank: banked after escape', pl.money === m0 + loot, [pl.money, m0 + loot]);
  // ---------------------------------------------------------------- vault (thermal drill), Kadıköy
  const bk2 = rb.venue('bank_kadikoy');
  ok('kadıköy inside', await enter(bk2));
  const vd = rb.room.rob.vault;
  local(vd.drill.x, vd.drill.z - 0.4, 0); await step(0.5);
  await tapRect('interact');
  ok('drill set', rb.room.vault.state === 'drill', rb.room.vault.state);
  for (let t = 0; t < 140 && rb.room.vault.state === 'drill'; t++) { const v = rb.room.vault; if (v.heat < 0.55 && v.stall <= 0) await tapRect('interact', 0.05); else await step(0.15); if (t === 20) { await look(); await shot('vault_drill'); } pl.heal(1000); }
  ok('vault drilled open', rb.room.vault.state === 'open', [rb.room.vault.state, rb.room.vault.progress]);
  await step(2.5);
  cam([0, 2.3, 4.8], [0, 1.0, 9.5], 72); await step(0.3); await look(); await shot('vault_open'); game.cameraRig.endCinematic(0);
  for (let i = 0; i < 2; i++) { const s = vd.stacks[i]; local(s.x + (s.x < 0 ? 1.3 : -1.3), s.z, 0); await step(0.3); await tapRect('interact'); await step(1.4); }
  ok('vault pallets', rb.bag.cash > 18000, rb.bag.cash);
  ok('heavy bag sprint', rb.sprintMul < 0.9, rb.sprintMul);
  await stats('vault_inside');
  await look(); await shot('vault_loot');
  await leave();
  ok('vault: 4+ stars', w.level >= 4, w.level);
  await step(3); await look(); await shot('vault_street');
  await escape();
  // ---------------------------------------------------------------- kuyumcu → fence
  const jv = rb.venue('kuyumcu_carsi');
  await front(jv, 'jewel_front');
  ok('kuyumcu inside', await enter(jv));
  cam([0, 2.8, -4.4], [0, 0.9, 1.5], 70); await step(0.3); await look(); await shot('jewel_inside'); game.cameraRig.endCinematic(0);
  await stats('jewel_inside');
  for (const i of [0, 2, 4]) { const c = rb.room.cases[i]; local(c.x + (c.x < 0 ? 0.9 : -0.9), c.z, c.x < 0 ? -Math.PI / 2 : Math.PI / 2); await step(0.3); await tapRect('interact'); await step(1.2); }
  ok('jewels grabbed', rb.bag.jewels >= 3, rb.bag.jewels);
  await look(); await shot('jewel_smashed');
  await leave();
  ok('kuyumcu: 2+ stars', w.level >= 2, w.level);
  await escape();
  ok('jewels stashed', rb.store.jewels.count >= 3, rb.store.jewels);
  const fv = rb.venue('tefeci_hasanpasa');
  await front(fv, 'fence_front');
  ok('fence inside', await enter(fv));
  local(0, 0.6, 0); await step(0.4);
  const m1 = pl.money, pay = Math.round(rb.store.jewels.value * rb.fencePrice() / 10) * 10;
  await tapRect('interact'); await step(0.3);
  await look(); await shot('fence_picker');
  const li = [...document.querySelectorAll('#hud-layer .ev-pick li')].find((e) => /Mücevherleri sat/.test(e.textContent));
  await tapEl(li); await step(0.5);
  ok('fence paid', pl.money === m1 + pay, [pl.money, m1 + pay]);
  r.fence = pay;
  await leave();
  // ---------------------------------------------------------------- büfe hold-up
  const sv = rb.venue('bufe_uskudar');
  await front(sv, 'shop_front');
  ok('büfe inside', await enter(sv));
  const m2 = pl.money;
  await tapRect('aim');
  await aimAt(chest(rb.room.tellers[0].ch)); await step(1.0); await look(); await shot('shop_holdup');
  await step(3);
  ok('till emptied', rb.bag.cash > 0, rb.bag.cash);
  const sc = rb.bag.cash;
  await tapRect('aim');
  await leave();
  ok('shop: 1+ star', w.level >= 1, w.level);
  await escape();
  ok('shop: banked', pl.money === m2 + sc);
  // ---------------------------------------------------------------- armoured truck
  pl.character.invulnerable = true;
  ok('truck spawned', rb.truck.spawn());
  const tv = rb.truck.vehicle;
  await step(3);
  game.cameraRig.cinematic({ position: [tv.position.x + 10, tv.position.y + 4, tv.position.z + 10], lookAt: [tv.position.x, tv.position.y + 1.4, tv.position.z], fov: 55, blend: 0 });
  await step(0.3); await look(); await shot('truck_road'); game.cameraRig.endCinematic(0);
  for (let i = 0; i < 14 && rb.truck.state !== 'open'; i++) { tv.takeDamage(120, { source: pl.character, type: 'bullet', weapon: 'pistol' }); await step(0.3); }
  ok('truck open', rb.truck.state === 'open', rb.truck.state);
  await step(1.5);
  const m3 = pl.money;
  const b0 = rb.truck.bags[0];
  if (b0) { pl.teleport(b0.position.x + 3, tv.position.y, b0.position.z + 3, 0); await step(0.6); game.cameraRig.cinematic({ position: [b0.position.x + 6, b0.position.y + 3.5, b0.position.z + 6], lookAt: [b0.position.x, b0.position.y + 0.6, b0.position.z], fov: 55, blend: 0 }); await step(0.3); await look(); await shot('truck_open_bags'); game.cameraRig.endCinematic(0); }
  for (const b of rb.truck.bags.slice()) { pl.teleport(b.position.x, b.position.y, b.position.z, 0); await step(0.5); }
  ok('truck bags in the bag', rb.bag.cash > 9000 && pl.money === m3, [rb.bag.cash, pl.money]);
  await look(); await shot('truck_escape_hud');
  r.truckCash = rb.bag.cash;
  await escape();
  ok('truck banked', pl.money === m3 + r.truckCash);
  r.store = rb.store;
} catch (err) {
  r.error = String(err && err.stack || err);
}
r.errors = game.errors.slice(0, 5).map((e) => String(e.error && e.error.stack || e.message || e));
return r;
