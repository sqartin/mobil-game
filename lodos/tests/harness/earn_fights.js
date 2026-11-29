// Fights (gameplay/fights.js + fightEngine.js + fightUI.js + fightRooms.js): venues + badges, opening hours, the fight
// club interior, ladder bout won (purse + side bet paid, ladder advances), bout lost (fee + bet gone, injured, never
// wasted), knockdown + count + mash get-up, block / dodge, boxing rules, the boxing night, a spectator NPC-vs-NPC bet.
//   node tools/harness.mjs tests/harness/earn_fights.js --seconds 600 --mobile
import { bootEarn } from './earn_common.js';
import { LADDERS, betOdds, winChance, settleBet, playerRating, fighterStats, BET_STEPS } from '../../src/gameplay/fightData.js';

const { game, run, shot, R, check, startPlay } = await bootEarn();
const F = game.fights, p = game.player;
let wasted = 0; game.events.on('player:wasted', () => wasted++);
const results = []; game.events.on('fights:result', (e) => results.push({ ...e }));
try {
  await startPlay();
  // ---- pure numbers
  check('odds fall with a better rating', betOdds(winChance(70, 40)) < betOdds(winChance(40, 70)) && betOdds(0.5) === 1.8, [betOdds(winChance(70, 40)), betOdds(winChance(40, 70)), betOdds(0.5)]);
  check('bet settlement', settleBet(1000, 2.35, true) === 2350 && settleBet(1000, 2.35, false) === 0 && settleBet(1000, 2.35, false, true) === 1000, null);
  check('ladders 7 + 5 with rising ratings and purses', LADDERS.club.opponents.length === 7 && LADDERS.boks.opponents.length === 5 && LADDERS.club.opponents.every((o, i, a) => !i || (o.rating > a[i - 1].rating && o.purse > a[i - 1].purse)), null);
  check('styles on the club ladder', new Set(LADDERS.club.opponents.map((o) => o.style)).size === 4, [...new Set(LADDERS.club.opponents.map((o) => o.style))]);
  const r0 = playerRating(game.fitness, 0); game.fitness.addBody('muscle', 40); const r1 = playerRating(game.fitness, 0);
  check('muscle raises the rating', r1 > r0 + 10, [r0, r1]);
  R.n.stats = { me: fighterStats(0, true, game.fitness), top: fighterStats(76, false) };

  // ---- venues
  await run(1);
  R.n.sites = F.venues.list.map((v) => ({ id: v.id, x: Math.round(v.x), z: Math.round(v.z) }));
  check('two fight venues placed', F.venues.list.length === 2, R.n.sites);
  const badges = game.ui.blips.list.filter((b) => b.badge === 'fight').map((b) => b.label);
  check('map badges with labels', badges.length === 2 && badges.every((l) => /Dövüş|Boks/.test(l)), badges);
  // closed by day
  game.sky.setTime(13);
  const v0 = F.venues.byId('kazan');
  p.teleport(v0.x + v0.door.nx * 3, 0, v0.z + v0.door.nz * 3, v0.yaw + Math.PI); await run(0.5);
  p.teleport(v0.x, 0, v0.z, v0.yaw + Math.PI); await run(1.5);
  check('fight club closed at 13:00', !game.activities.interiors.inside, game.activities.interiors.phase);
  game.sky.setTime(22);
  p.teleport(v0.x + v0.door.nx * 3, 0, v0.z + v0.door.nz * 3, v0.yaw + Math.PI); await run(0.6);
  p.teleport(v0.x, 0, v0.z, v0.yaw + Math.PI);
  await run(3, () => F.inside === 'fightclub');
  await run(1);
  check('inside Kazan Dairesi at night', F.inside === 'fightclub' && !!F.referee, [F.inside, game.activities.interiors.kind]);
  const A = game.activities.interiors.anchor;
  game.cameraRig.cinematic({ position: [A.x - 5.4, A.y + 3.0, A.z - 4.4], lookAt: [A.x + 0.6, A.y + 0.8, A.z + 1.6], fov: 60 });
  await run(0.8); await shot('club_interior');
  game.cameraRig.endCinematic(0);
  // the bookie spot prompt + card
  const spot = game.activities.interiors.spec.spots.find((s) => s.id === 'bookie');
  p.teleport(A.x + spot.x, A.y + 0.05, A.z + spot.z, -Math.PI / 2); await run(0.6);
  check('bookie prompt', /Bahisçi/.test(game.input.getPrompt ? (game.ui.hud && document.body.textContent) : '') || game.input.getPrompt('interact') === 'Konuş', game.input.getPrompt && game.input.getPrompt('interact'));
  p.addMoney(20000);
  F.openMenu(); await run(0.5);
  check('fight card open', game.jobs.ui.isPicking && /Sıradaki maç/.test(document.querySelector('.ev-pick').textContent), null);
  await shot('club_card');
  game.jobs.ui.choose(0); await run(0.4);
  check('side-bet card', game.jobs.ui.isPicking && /Yan bahis/.test(document.querySelector('.ev-pick').textContent) && document.querySelectorAll('.ev-pick li').length === BET_STEPS.length, null);
  await shot('club_bet_card');
  // ---- bout 1: won (player beats Kasap Celal for real, then the finish shortcut if needed)
  const m0 = p.money;
  game.jobs.ui.choose(2); await run(0.5);        // 1.000 ₺ on yourself
  const b = F.bout;
  check('bout started (fee + bet taken)', F.active && !!b && p.money === m0 - 100 - 1000 && game.wanted.suppressed === true, [F.active, m0 - p.money]);
  await run(2.6);
  check('fight state after intro', b.state === 'fight', b.state);
  await shot('bout_start');
  // fight: punch the opponent (soft lock-on faces him), block a bit, dodge once
  const opp = b.f[1].char, me = p.character;
  let hits = 0; game.events.on('fight:hit', (e) => { if (e.attacker === 0) hits++; });
  for (let i = 0; i < 40 && !b.result; i++) {
    const dx = opp.position.x - me.position.x, dz = opp.position.z - me.position.z, d = Math.hypot(dx, dz);
    if (d > 1.3) me.move(dx / d, dz / d, 3); else me.move(0, 0, 0);
    game.combat.melee(me);
    await run(0.35);
    if (i === 10) await shot('bout_punch');
    if (i === 14) { b.setBlock(0, true); await run(0.6); await shot('bout_block'); b.setBlock(0, false); }
    if (i === 3) check('dodge works', b.state !== 'fight' || b.dodge(0, 1) === true, b.state);
  }
  R.n.bout1 = { hits, oppHp: Math.round(b.f[1].hp), myHp: Math.round(b.f[0].hp), sta: Math.round(b.f[0].sta), thrown: b.f[0].thrown, aiThrown: b.f[1].thrown };
  check('player strikes land and cost stamina', hits >= 3 && b.f[1].hp < b.f[1].hpMax, R.n.bout1);
  check('AI fights back', b.f[1].thrown >= 3, R.n.bout1);
  check('nobody dies in the ring', p.alive !== false && opp.alive !== false && wasted === 0, [p.health, opp.health]);
  // knockdown of the opponent: drain his HP and land one more hit
  if (!b.result) {
    b.f[1].hp = 2;
    for (let i = 0; i < 12 && b.state !== 'down' && !b.result; i++) { const dx = opp.position.x - me.position.x, dz = opp.position.z - me.position.z, d = Math.hypot(dx, dz); me.move(dx / d, dz / d, d > 1.2 ? 3 : 0); game.combat.melee(me); await run(0.35); }
    check('knockdown + referee count', b.state === 'down' || !!b.result, b.state);
    await run(1.6); await shot('knockdown_count');
  }
  if (!b.result) { await run(12, () => !!b.result || b.state === 'fight'); }
  if (!b.result) b.finish(0, 'KO');
  await run(5, () => !F.active);
  check('bout 1 won → purse + bet paid, ladder advanced', results.length === 1 && results[0].won && F.state.club === 1 && results[0].payout > 600 + 1000 && p.money === m0 - 1100 + results[0].payout, [results[0], F.state.club, p.money - m0]);
  await shot('bout_won_card');
  game.jobs.ui.closeResults(); await run(0.5);
  check('out of the ring, wanted restored', !F.active && game.wanted.suppressed === false && p.frozen === false, [F.active, game.wanted.suppressed]);

  // ---- bout 2: lost (player gets knocked down three times → TKO) — injured, alive, fee + bet gone
  const m1 = p.money;
  check('next opponent offered', F.offer('club').opp.id === 'rifat', F.offer('club').opp.id);
  F.startBout('club', 250); await run(2.6);
  const b2 = F.bout;
  check('bout 2 started', !!b2 && p.money === m1 - 200 - 250, m1 - p.money);
  let downs = 0;
  for (let k = 0; k < 3 && !b2.result; k++) {
    b2.f[0].hp = 1;
    await run(8, () => b2.state === 'down' || !!b2.result);
    if (b2.state === 'down') { downs++; if (k === 0) { await run(1.2); await shot('player_down'); for (let i = 0; i < 30 && b2.state === 'down'; i++) { b2.mash(0); await run(0.2); } check('mash gets the player up', b2.state === 'fight', b2.state); } else await run(10, () => b2.state !== 'down'); }
    await run(2);
  }
  if (!b2.result) b2.finish(1, 'TKO');
  await run(6, () => !F.active);
  const res2 = results[results.length - 1];
  check('bout 2 lost → injured, not wasted, money gone', res2 && !res2.won && wasted === 0 && p.alive !== false && p.health <= 25 && p.money <= m1 - 450, [res2, p.health, m1 - p.money, downs]);
  check('ladder stays on a loss', F.state.club === 1 && F.state.losses === 1, F.state);
  await shot('bout_lost_card');
  game.jobs.ui.closeResults(); await run(0.5);

  // ---- spectator bet (NPC vs NPC)
  p.heal(100);
  const m2 = p.money;
  check('spectator bout starts', F.spectate('club', 0, 500) && F.spectating, null);
  await run(4); await shot('spectator_bout');
  const sb = F.bout;
  await run(6);
  check('both AI fighters swing', sb.f[0].thrown > 1 && sb.f[1].thrown > 1, [sb.f[0].thrown, sb.f[1].thrown]);
  F.skip(); await run(5, () => !F.active);
  const res3 = results[results.length - 1];
  check('spectator bet settled', res3 && res3.spectator && (res3.won ? p.money > m2 : p.money === m2 - 500), [res3, p.money - m2]);
  game.jobs.ui.closeResults(); await run(0.5);

  // ---- leave, the boxing night (boxing rules: no kicks)
  game.activities.interiors.exit(); await run(3, () => !F.inside);
  game.sky.setTime(20);
  check('boxing hall open at 20:00', F.isOpen('halic') && !F.isOpen('kazan') === false, [F.isOpen('halic'), F.isOpen('kazan')]);
  F.enter('halic'); await run(3, () => F.inside === 'boxhall'); await run(1);
  check('inside the boxing hall', F.inside === 'boxhall', F.inside);
  const A2 = game.activities.interiors.anchor;
  game.cameraRig.cinematic({ position: [A2.x - 6.4, A2.y + 3.2, A2.z - 4.6], lookAt: [A2.x, A2.y + 0.8, A2.z + 2.2], fov: 62 });
  await run(0.8); await shot('boxhall_interior'); game.cameraRig.endCinematic(0);
  game.fitness.learnStyle && game.fitness.learnStyle('kickboks'); game.fitness.setStyle && game.fitness.setStyle('kickboks');
  F.startBout('boks', 0); await run(2.6);
  const b3 = F.bout;
  const kicks = []; const off = game.events.on('character:damaged', () => {});
  const strikes = [];
  const prevPunch = p.character.punch.bind(p.character);
  p.character.punch = (k) => { strikes.push(k); return prevPunch(k); };
  for (let i = 0; i < 12 && !b3.result; i++) { const o = b3.f[1].char, dx = o.position.x - p.character.position.x, dz = o.position.z - p.character.position.z, d = Math.hypot(dx, dz); p.character.move(dx / d, dz / d, d > 1.2 ? 3 : 0); game.combat.melee(p.character); await run(0.45); }
  p.character.punch = prevPunch; off(); void kicks;
  check('boxing rules: no kicks / knees / elbows', strikes.length > 3 && strikes.every((k) => k <= 3), strikes);
  await shot('boxing_bout');
  b3.forfeit(0); await run(6, () => !F.active);
  check('forfeit = loss', results[results.length - 1].won === false && results[results.length - 1].method === 'Pes', results[results.length - 1]);
  game.jobs.ui.closeResults(); await run(0.5);
  check('save written', game.save.get('fights').wins === 1 && game.save.get('fights').losses === 2, game.save.get('fights'));
  R.n.money = p.money; R.n.draw = game.stats.drawCalls;
} catch (err) { R.fails.push('EXC ' + (err && err.stack || err)); console.error(err); }
R.n.errors = game.errors.length;
if (game.errors.length) R.fails.push('game.errors: ' + JSON.stringify(game.errors.slice(0, 3).map((e) => String(e.error || e.message || e).slice(0, 300))));
window.__harnessResult = { fails: R.fails, n: R.n };
window.__harnessDone = true;
