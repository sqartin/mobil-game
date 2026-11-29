// Racing for money (gameplay/streetRaces.js): three night meets + badges, closed by day, wager card, stake → pot,
// tuned rivals, street race won (pot paid) / lost (stake gone), police spotting the race (stars), pink slip won (the
// rival's car lands in the home garage) and lost (own car gone), self-bets on an open race (won by the pilot) and a
// stadium event, the stadium spectator bet (AI-only oval race, skip to the result).
//   node tools/harness.mjs tests/harness/earn_races.js --seconds 900
import { bootEarn } from './earn_common.js';
import { selfOdds, specOdds, WAGERS } from '../../src/gameplay/streetRaces.js';

const { game, run, shot, R, check, drive, startPlay } = await bootEarn();
const S = game.streetRaces, p = game.player, M = game.missions, dbg = M.debug, eu = () => game.jobs.ui;
const res = []; game.events.on('street:result', (e) => res.push({ ...e }));
const bets = []; game.events.on('bet:settled', (e) => bets.push({ ...e }));
let last = null; for (const n of ['mission:passed', 'mission:failed', 'mission:aborted']) game.events.on(n, (e) => { last = { n, ...e }; });
async function finishByPilot(limit = 300) { dbg.autopilot(true, false); await run(limit, () => !M.active); dbg.autopilot(false); await run(1); }
try {
  await startPlay();
  check('odds', selfOdds('car', 0) === 2.4 && selfOdds('car', 10) === 1.3 && specOdds([{ skill: 0.74 }, { skill: 0.58 }]).every((o) => o > 1.1), [selfOdds('car', 0), specOdds([{ skill: 0.74 }, { skill: 0.58 }])]);
  await run(3);
  R.n.meets = S.list.map((r) => ({ id: r.id, start: r.start && [Math.round(r.start.x), Math.round(r.start.z)], km: r.course && +(r.course.length / 1000).toFixed(2), cps: r.course && r.course.checkpoints.length }));
  check('three street meets placed', S.list.every((r) => r.start && r.course.length > 600), R.n.meets);
  const far = S.list.every((r) => game.races.list.every((q) => !q.start || Math.hypot(q.start.x - r.start.x, q.start.z - r.start.z) > 40));
  check('meets apart from the open races', far, R.n.meets);
  check('street race badges', game.ui.blips.list.filter((b) => b.badge === 'streetrace').length === 3, null);
  // ---- by day: the plate says "gece", no card
  game.sky.setTime(14);
  const r0 = S.list.find((r) => r.id === 'sanayi');
  const car = drive('muscle', r0.start.x, r0.start.z); await run(0.5);
  car.teleport(r0.start.x, 0.5, r0.start.z, r0.course.start.yaw); await run(1.2);
  check('street plate by day says night', eu().has('street') && /gece/.test(document.querySelector('.ev-act').textContent), document.querySelector('.ev-act') && document.querySelector('.ev-act').textContent);
  eu().press(); await run(0.5);
  check('no card by day', !eu().isPicking && !M.active, null);
  // ---- night: wager card
  game.sky.setTime(23); await run(1.2);
  p.addMoney(60000);
  eu().press(); await run(0.5);
  check('wager card at night', eu().isPicking && document.querySelectorAll('.ev-pick li').length === WAGERS.length + 1 && /Pembe kâğıt/.test(document.querySelector('.ev-pick').textContent), null);
  await shot('street_wager_card');
  const m0 = p.money;
  eu().choose(1); await run(1.5);           // 1.000 ₺
  check('street race started, stake taken', M.active && S.active && p.money === m0 - 1000, [M.current, m0 - p.money]);
  await run(4);
  const rivals = game.vehicles.list.filter((v) => v !== p.vehicle && v.mods && v.mods.engine >= 1);
  R.n.rivals = rivals.map((v) => ({ type: v.type, mods: v.mods }));
  check('rivals in tuned cars', rivals.length === 3 && rivals.every((v) => v.mods && v.mods.engine >= 1), R.n.rivals);
  await run(8); await shot('street_race_night');
  await finishByPilot();
  check('street race won → pot (4 × 1.000)', res.length === 1 && res[0].won && res[0].pot === 4000 && p.money === m0 - 1000 + 4000, [res[0], p.money - m0, last]);
  await run(2);
  // ---- lost: the stake is gone
  const m1 = p.money;
  S.debug.lose = true;
  check('second race starts', S.start('sanayi', { stake: 2500 }), null);
  await run(1); await finishByPilot();
  check('street race lost → stake gone', res.length === 2 && !res[1].won && p.money === m1 - 2500 && last.n === 'mission:failed', [res[1], p.money - m1, last]);
  await run(2);
  if (game.ui.menus.isOpen) game.ui.menus.hide();
  // ---- police: the otoban sprint spotted (forced), floor it
  if (game.wanted.level) game.wanted.clear();
  const r1 = S.list.find((r) => r.id === 'otoban');
  const car2 = drive('sport', r1.start.x, r1.start.z); await run(0.5);
  car2.teleport(r1.start.x, 0.5, r1.start.z, r1.course.start.yaw); await run(1);
  S.debug.heat = true;
  check('otoban starts', S.start('otoban', { stake: 500 }), null);
  await run(4.5);
  await __key('KeyW', 'down');
  await run(12, () => game.wanted.level > 0);
  await __key('KeyW', 'up');
  R.n.police = { level: game.wanted.level, speed: Math.round(Math.abs(p.vehicle ? p.vehicle.speed : 0)) };
  check('police spotted the race (stars mid-race)', game.wanted.level >= 1, R.n.police);
  await shot('street_police');
  M.abort(); await run(2);
  game.wanted.clear(); await run(0.5);
  // ---- pink slip won → the rival's car goes to the home garage
  const home = game.property.list.find((q) => q.kind === 'home' && q.garages.length);
  const bought = home ? await game.property.buy(home.id, { confirm: false }) : false;
  check('a home with a garage bought', !!bought, home && home.id);
  const own = drive('sedan', r0.start.x, r0.start.z); await run(0.5);
  own.teleport(r0.start.x, 0.5, r0.start.z, r0.course.start.yaw); await run(1);
  check('pink slip starts', S.start('sanayi', { slip: true }), null);
  await run(1); await finishByPilot(); await run(3);
  const won = res[res.length - 1];
  const g = home && home.garages.find((q) => q.rec);
  check('pink slip won → rival car stored in the garage', won && won.slip && won.won && won.car === 'muscle' && !!g && g.rec.type === 'muscle' && g.rec.mods && g.rec.mods.engine === 2, [won, g && g.rec]);
  // ---- pink slip lost → own car gone
  const own2 = drive('hatch', r0.start.x, r0.start.z); await run(0.5);
  own2.teleport(r0.start.x, 0.5, r0.start.z, r0.course.start.yaw); await run(1);
  S.debug.lose = true;
  S.start('sanayi', { slip: true }); await run(1); await finishByPilot(); await run(3);
  const lost = res[res.length - 1];
  check('pink slip lost → own car gone', lost && lost.slip && !lost.won && !p.inVehicle && !game.vehicles.list.includes(own2), [lost, p.inVehicle, game.vehicles.list.includes(own2)]);
  if (game.ui.menus.isOpen) game.ui.menus.hide();
  await run(1);
  // ---- self-bet on an open race: card through the races plate, then won by the pilot
  const rr = game.races.list.find((q) => q.id === 'avrupa_sprint');
  const car3 = drive('sedan', rr.start.x, rr.start.z); await run(0.5);
  car3.teleport(rr.start.x, 0.5, rr.start.z, car3.yaw); await run(1.2);
  check('race plate', eu().has('races'), null);
  eu().press(); await run(0.5);
  check('self-bet card from the race plate', eu().isPicking && /Bahissiz katıl/.test(document.querySelector('.ev-pick').textContent), null);
  await shot('race_selfbet_card');
  const m3 = p.money;
  eu().choose(2); await run(1.5);           // 1.000 ₺ on yourself
  check('race started with the bet', game.races.active && S.pending && S.pending.stake === 1000 && p.money === m3 - 1000, [game.races.active, S.pending]);
  await finishByPilot();
  const b0 = bets[bets.length - 1];
  check('self-bet paid on a win', b0 && b0.won && b0.payout === Math.round(1000 * selfOdds('car', 0)), [b0, p.money - m3]);
  await run(2);
  // ---- self-bet on a stadium event, lost by aborting
  const m4 = p.money;
  check('stadium bet + start', S.debug.wager('stadium', 'derbi', 500, () => game.stadium.start('derbi')), null);
  await run(3);
  check('stadium event running with the bet', game.stadium.active && S.pending && S.pending.kind === 'stadium', [game.stadium.active, S.pending]);
  M.abort(); await run(2);
  const b1 = bets[bets.length - 1];
  check('stadium self-bet lost on abort', b1 && b1.kind === 'stadium' && !b1.won && p.money <= m4 - 500, [b1, p.money - m4]);
  if (p.inVehicle) p.exitVehicle({ instant: true, silent: true });
  // ---- spectator bet at the stadium (plate beside the gate)
  await run(2.5);
  const sp = S.specPoint();
  check('stadium spectator point', !!sp, null);
  if (sp) {
    p.teleport(sp.x, 0, sp.z, 0); await run(1.2);
    check('spectator plate', eu().has('street-bet'), null);
    eu().press(); await run(0.5);
    check('driver card', eu().isPicking && document.querySelectorAll('.ev-pick li').length === 4, null);
    await shot('spectator_card');
    eu().choose(0); await run(0.4); const m5 = p.money; eu().choose(1); await run(2);
    check('spectator race running', M.active && p.money === m5 - 1000, [M.current, p.money - m5]);
    await run(4);
    check('spectator race on', !!S.spectator, null);
    await run(9); await shot('spectator_race');
    const cars = S.spectator ? S.spectator.cars : [];
    R.n.spec = cars.map((c) => Math.round(c.prog));
    check('AI cars race the oval', cars.filter((c) => c.prog > 40).length >= 3, R.n.spec);
    S.skipSpectator(); await run(3);
    await shot('spectator_result');
    eu().closeResults(); await run(3, () => !M.active);
    const b2 = bets[bets.length - 1];
    check('spectator bet settled', b2 && b2.kind === 'spectator' && (b2.won ? b2.payout > 1000 : b2.payout === 0) && !M.active, b2);
  }
  check('save', game.save.get('streetRaces').wins === 2 && game.save.get('streetRaces').slipsWon === 1 && game.save.get('streetRaces').slipsLost === 1, game.save.get('streetRaces'));
  R.n.money = p.money;
} catch (err) { R.fails.push('EXC ' + (err && err.stack || err)); console.error(err); }
R.n.errors = game.errors.length;
if (game.errors.length) R.fails.push('game.errors: ' + JSON.stringify(game.errors.slice(0, 3).map((e) => String(e.error || e.message || e).slice(0, 300))));
window.__harnessResult = { fails: R.fails, n: R.n };
window.__harnessDone = true;
