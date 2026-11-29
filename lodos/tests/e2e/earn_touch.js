// e2e (built game, touch): the money side-activities on the real city, driven with touch input —
//   1. Kazan Dairesi fight club at night: front, interior, INTERACT button at the bookie, picker + bet card by touch,
//      a bout punched with the FIRE button, BLOK (hold) and KAÇ buttons, result card closed by a tap;
//   2. sokak yarışı: drive up to the meet at night, tap the plate, tap a wager, race start; abort;
//   3. kahvehane by day: tavla (stake by touch, "Zar at" + a checker tapped on the board, then the AI finishes),
//      bilek güreşi with rapid BAS! taps;
//   4. full map zoomed in on the new badges (glove, ₺ flag, tavla) with their labels.
//   node tools/e2e.mjs tests/e2e/earn_touch.js --name earn_touch --mobile --quality potato --timeout 800
const r = { fight: {}, street: {}, kahve: {}, map: {}, perf: {} };
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
const waitFor = async (fn, sec) => { for (let t = 0; t < sec; t += 0.25) { if (fn()) return true; await step(0.25); } return !!fn(); };
await sleep(1200);
const fp = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await fp;
await sleep(4000);
if (game.missions.active) { game.missions.abort(); await sleep(500); }
if (game.ui.menus && game.ui.menus.isOpen) game.ui.menus.hide();
try { game.devmenu.cheats.setPoliceOff(true); } catch (e) { /* none */ }
const pl = game.player, T = game.input.touch, it = game.activities.interiors, eu = game.jobs.ui, dm = game.devmenu;
pl.addMoney(60000);
const tap = async (id, x, y) => { await touch([{ id, x, y }], 'start'); await sleep(60); await step(0.05); await touch([], 'end'); await step(0.05); };
const tapCtl = async (name) => { const q = T.rect(name); if (!q || !q.visible) return false; await tap(7, q.cx, q.cy); return true; };
const tapEl = async (el, id = 8) => { if (!el) return false; const b = el.getBoundingClientRect(); if (!(b.width > 0)) return false; await tap(id, b.x + b.width / 2, b.y + b.height / 2); return true; };
const pickLi = async (i) => { await step(0.3); return tapEl(document.querySelector(`#hud-layer .ev-pick.on li[data-i="${i}"]`)); };
const stats = async (label, n = 4) => { const s = []; for (let i = 0; i < n; i++) { await sleep(350); s.push([game.stats.fps, game.stats.drawCalls, game.stats.triangles]); } const avg = (k) => Math.round(s.reduce((a, x) => a + x[k], 0) / s.length); r.perf[label] = { fps: avg(0), draws: avg(1), tris: avg(2) }; };
const front = async (v, label) => { const d = v.door; dm.cheats.teleport(d.x + d.nx * 5 + d.nz * 2.5, d.z + d.nz * 5 - d.nx * 2.5, d.yaw + Math.PI); await step(3); game.cameraRig.cinematic({ position: [d.x + d.nx * 9 - d.nz * 3, d.y + 2.6, d.z + d.nz * 9 + d.nx * 3], lookAt: [d.x, d.y + 2.2, d.z], fov: 55, blend: 0 }); await step(0.5); await sleep(300); await shot(label); game.cameraRig.endCinematic(0); };
const enter = async (v) => { dm.cheats.teleport(v.x + v.door.nx * 3, v.z + v.door.nz * 3, v.yaw + Math.PI); await step(0.6); dm.cheats.teleport(v.x, v.z, v.yaw + Math.PI); await waitFor(() => it.inside, 8); await step(1.2); return it.inside; };
try {
  // ---------------------------------------------------------------- 1. fight club
  game.sky.setTime(22.5);
  const F = game.fights, kv = F.venues.byId('kazan');
  r.fight.venue = kv && [Math.round(kv.x), Math.round(kv.z)];
  assert(!!kv, 'fight club placed');
  await front(kv, 'fight_front_night');
  r.fight.inside = await enter(kv);
  assert(r.fight.inside && F.inside === 'fightclub', 'inside Kazan Dairesi');
  await shot('fight_inside'); await stats('fight_inside');
  const sp = it.spec.spots.find((s) => s.id === 'bookie'), a = it.anchor;
  pl.teleport(a.x + sp.x, a.y + 0.05, a.z + sp.z, -Math.PI / 2); await step(0.8);
  r.fight.prompt = game.input.getPrompt('interact');
  await tapCtl('interact'); await step(0.6);
  r.fight.card = eu.isPicking;
  assert(eu.isPicking, 'bookie card opened with the touch INTERACT button ' + r.fight.prompt);
  await shot('fight_card');
  await pickLi(0); await step(0.4);
  await shot('fight_bet_card');
  await pickLi(1); await step(2.8);          // 250 ₺ on yourself
  const b = F.bout;
  r.fight.started = !!b; r.fight.state = b && b.state;
  assert(!!b, 'bout started by touch');
  if (b) {
    const me = pl.character, opp = b.f[1].char;
    let hits = 0; const off = game.events.on('fight:hit', (e) => { if (e.attacker === 0) hits++; });
    const fire = T.rect('fire');
    const getUp = async () => { for (let k = 0; k < 40 && b.f[0].down && !b.result; k++) { if (fire && fire.visible) await tap(3, fire.cx, fire.cy); await step(0.15); } };
    // BLOK (hold) + KAÇ (tap) once the player stands in a running round
    for (let k = 0; k < 40 && !b.result && (b.state !== 'fight' || b.f[0].down || b.f[0].getupT > 0); k++) { if (b.f[0].down) await getUp(); await step(0.25); }
    if (!b.result) {
      const blk = F.ui.buttons().block, bb = blk.getBoundingClientRect();
      await touch([{ id: 4, x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }], 'start'); await step(0.4);
      r.fight.blocked = b.f[0].block || b.f[0].wantBlock; await shot('fight_block');
      await touch([], 'end'); await step(0.1);
      r.fight.unblocked = !b.f[0].wantBlock;
      // the KAÇ button must reach bout.dodge (it may refuse: knocked down / out of stamina / cooling down)
      const od = b.dodge; let calls = 0, took = false; b.dodge = (...q) => { calls++; const ok = od(...q); took = took || ok; return ok; };
      for (let k = 0; k < 3 && !took && !b.result; k++) { await tapEl(F.ui.buttons().dodge, 5); await step(1.1); }
      b.dodge = od;
      r.fight.dodged = calls > 0; r.fight.dodgeTook = took;
    } else { r.fight.blocked = 'skipped (bout over)'; r.fight.dodged = 'skipped'; }
    for (let i = 0; i < 26 && !b.result; i++) {
      if (b.f[0].down) { await getUp(); r.fight.gotUp = !b.f[0].down; continue; }
      const dx = opp.position.x - me.position.x, dz = opp.position.z - me.position.z, d = Math.hypot(dx, dz);
      // walk in with the stick when too far, then the FIRE button
      if (d > 1.4) { await touch([{ id: 1, x: 110, y: 300 }], 'start'); await touch([{ id: 1, x: 110, y: 250 }], 'move'); game.cameraRig.yaw = Math.atan2(dx, dz); await step(0.3); await touch([], 'end'); }
      if (fire && fire.visible) await tap(3, fire.cx, fire.cy);
      await step(0.3);
      if (i === 8) await shot('fight_bout');
    }
    off();
    r.fight.hits = hits; r.fight.thrown = b.f[0].thrown; r.fight.aiThrown = b.f[1].thrown;
    assert(b.f[0].thrown >= 3 && hits >= 1, 'touch FIRE throws strikes that land ' + JSON.stringify(r.fight));
    assert(r.fight.blocked !== false && r.fight.unblocked !== false, 'BLOK button held = guard up, released = down ' + r.fight.blocked);
    assert(r.fight.dodged !== false, 'KAÇ button = side step');
    await stats('fight_bout');
    if (!b.result) b.finish(0, 'KO');
    await waitFor(() => !F.active, 8);
    r.fight.result = eu.resultsOpen;
    await shot('fight_result');
    await tap(9, 400, 200); await step(0.5);
    r.fight.closed = !eu.resultsOpen; r.fight.ladder = F.state.club; r.fight.record = [F.state.wins, F.state.losses];
    assert(r.fight.closed && F.state.wins + F.state.losses === 1 && pl.alive !== false, 'result closed by tap, bout counted, alive');
  }
  it.exit(); await waitFor(() => !it.inside, 6); await step(1);

  // ---------------------------------------------------------------- 2. street race at night
  const S = game.streetRaces, meet = S.list.find((q) => q.id === 'sanayi');
  dm.cheats.teleport(meet.start.x + 25, meet.start.z, 0); await step(1.5);
  const car = dm.cheats.spawnVehicle('sport');
  if (car && !pl.inVehicle) pl.enterVehicle(car, { instant: true });
  await step(0.5);
  car.teleport(meet.start.x, game.world.heightAt(meet.start.x, meet.start.z) + 0.6, meet.start.z, meet.course.start.yaw); await step(2);
  const plate = document.querySelector('#hud-layer .ev-act.on');
  r.street.plate = plate && plate.textContent;
  await tapEl(plate, 10); await step(0.6);
  r.street.card = eu.isPicking;
  await shot('street_card');
  await pickLi(0); await step(2.5);
  r.street.started = S.active; r.street.money = pl.money;
  assert(r.street.card && r.street.started, 'street race joined by touch ' + JSON.stringify(r.street));
  await step(5); await shot('street_race'); await stats('street_race');
  if (game.missions.active) { game.missions.abort(); await step(2); }
  if (game.ui.menus.isOpen) game.ui.menus.hide();
  if (pl.inVehicle) pl.exitVehicle({ instant: true, silent: true });

  // ---------------------------------------------------------------- 3. kahvehane
  game.sky.setTime(15);
  const K = game.kahvehane, kh = K.venues.list[0];
  r.kahve.venue = kh && [Math.round(kh.x), Math.round(kh.z)];
  await front(kh, 'kahve_front');
  r.kahve.inside = await enter(kh);
  assert(K.inside, 'inside the kahvehane');
  await shot('kahve_inside'); await stats('kahve_inside');
  const ka = it.anchor, ts = it.spec.spots.find((s) => s.id === 'tavla1');
  pl.teleport(ka.x + ts.x, ka.y + 0.05, ka.z + ts.z, 0); await step(0.8);
  await tapCtl('interact'); await step(0.8);
  r.kahve.card = eu.isPicking;
  await pickLi(1); await step(1);
  r.kahve.board = K.open;
  assert(r.kahve.card && K.open, 'tavla opened by touch');
  await waitFor(() => K.ui.phase === 'roll', 10);
  await tapEl(document.querySelector('.ek-root .ek-btn'), 11); await step(0.4);
  r.kahve.phase = K.ui.phase;
  // tap a movable checker on the canvas
  if (K.ui.phase === 'move') {
    const cv = document.querySelector('.ek-root canvas'), cb = cv.getBoundingClientRect();
    const g = K.ui.game, before = g.moves;
    for (let i = 0; i < 24 && g.moves === before && K.ui.phase === 'move'; i++) {
      const x = cb.x + 6 + ((i < 12 ? 11 - i : i - 12) + 0.5) * ((cb.width - 12 - Math.max(24, cb.width * 0.07) - Math.max(18, cb.width * 0.05)) / 12) + ((i < 12 ? 11 - i : i - 12) >= 6 ? Math.max(18, cb.width * 0.05) : 0);
      const y = i < 12 ? cb.y + cb.height - 20 : cb.y + 20;
      await tap(12, x, y); await step(0.2);
      if (K.ui.phase === 'move' && g.moves === before) { await tap(12, x, y); await step(0.1); }
    }
    r.kahve.tapped = g.moves > before;
  }
  await shot('tavla_touch');
  K.ui.auto(true);
  await waitFor(() => !K.open, 400);
  r.kahve.tavla = game.save.get('kahvehane');
  const bs = it.spec.spots.find((s) => s.id === 'bilek');
  pl.teleport(ka.x + bs.x, ka.y + 0.05, ka.z + bs.z, 0); await step(0.8);
  r.kahve.bilekPrompt = game.input.getPrompt('interact');
  await tapCtl('interact'); await step(0.8);
  r.kahve.bilekCard = eu.isPicking;
  await pickLi(0); await step(2);
  r.kahve.bilekOpen = K.open;
  const push = document.querySelector('.ek-push');
  // rapid taps in real time (the meter runs on the UI clock), like a thumb on a phone: ~8 per second
  const pb = push && push.getBoundingClientRect();
  // (headless software GL runs at a few fps, so the real-time tap rate here is ~2/s — far below a thumb: the e2e checks
  // that touch taps drive the meter; winning with fast taps is covered by tests/harness/earn_kahve.js)
  let maxRate = 0;
  for (let i = 0; i < 200 && K.open && pb; i++) { await touch([{ id: 13, x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 }], 'start'); await sleep(45); await touch([], 'end'); await sleep(70); if (K.ui.arm) maxRate = Math.max(maxRate, K.ui.arm.rate); if (i === 14) await shot('bilek_touch'); }
  r.kahve.bilekRate = +maxRate.toFixed(2);
  await waitFor(() => !K.open, 6);
  r.kahve.bilek = game.save.get('kahvehane');
  assert(r.kahve.bilekOpen && r.kahve.bilekRate > 0.5 && r.kahve.bilek && r.kahve.bilek.bilekW + r.kahve.bilek.bilekL === 1, 'arm wrestling driven by touch taps, bout settled ' + JSON.stringify([r.kahve.bilekRate, r.kahve.bilek]));
  it.exit(); await waitFor(() => !it.inside, 6); await step(1);

  // ---------------------------------------------------------------- 4. map badges + labels
  game.ui.menus.showMap(); await step(0.2); await sleep(800);
  const full = game.ui.hud.minimap && game.ui.hud.minimap.fullMap;
  if (full) {
    const lz = full.labelZoom;
    full.view(lz[1] * 1.3, kv.x, kv.z); await sleep(900); await step(0.2); await sleep(200); await shot('map_fight');
    full.view(lz[1] * 1.3, kh.x, kh.z); await sleep(900); await step(0.2); await sleep(200); await shot('map_kahve');
    full.view(lz[1] * 1.1, meet.start.x, meet.start.z); await sleep(900); await step(0.2); await sleep(200); await shot('map_street');
    r.map.legend = [...document.querySelectorAll('.mm-full .mm-legend span')].map((e) => e.textContent).filter((t) => /Dövüş|Sokak|Kahvehane/.test(t));
  }
  game.ui.menus.hide(); await step(0.3);
} catch (err) { assert(false, 'EXC ' + (err && err.stack || err)); }
r.errors = game.errors.slice(0, 5).map((e) => String(e.error || e.message || e).slice(0, 200));
assert(game.errors.length === 0, 'no game errors');
return r;
