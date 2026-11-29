// Kahvehane (gameplay/kahvehane.js + tavla.js + kahvehaneUI.js): venues + badges, interior + spots, tavla rules
// (AI vs AI games keep 15 + 15 checkers, someone wins), a tavla game for money through the board UI (manual roll +
// move, then the AI plays Deniz's side) with the payout, bilek güreşi won (fast taps) and lost (strong opponent, slow
// taps), the ladder unlock, a glass of tea.
//   node tools/harness.mjs tests/harness/earn_kahve.js --seconds 600 --mobile
import { bootEarn } from './earn_common.js';
import { createTavla, roll, aiTurn, legalMoves, applyMove, pips } from '../../src/gameplay/tavla.js';
import { tavlaPayout, armPower } from '../../src/gameplay/kahvehane.js';

const { game, run, shot, R, check, startPlay } = await bootEarn();
const K = game.kahvehane, p = game.player;
const out = []; game.events.on('kahve:result', (e) => out.push({ ...e }));
try {
  await startPlay();
  // ---- pure tavla
  let seed = 3; const rng = { next: () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } };
  const wins = { p: 0, a: 0 }; let bad = 0, maxTurns = 0;
  for (let g = 0; g < 6; g++) {
    const s = createTavla(); let t = 0;
    while (!s.winner && t < 500) { roll(s, rng); aiTurn(s, rng, 0.8); t++; let np = s.bar.p + s.off.p, na = s.bar.a + s.off.a; for (const v of s.pts) { if (v > 0) np += v; else na -= v; } if (np !== 15 || na !== 15) bad++; }
    maxTurns = Math.max(maxTurns, t); if (s.winner) wins[s.winner]++;
  }
  check('tavla AI games end, 15 + 15 checkers always', bad === 0 && wins.p + wins.a === 6, { wins, bad, maxTurns });
  const s0 = createTavla(); s0.turn = 'p'; s0.dice = [6, 5]; s0.left = [6, 5];
  check('opening 6-5 has legal moves (24/13 run)', legalMoves(s0).some((m) => m.from === 23 && m.to === 17), legalMoves(s0).slice(0, 6));
  check('pip count 167 each at the start', pips(createTavla(), 'p') === 167 && pips(createTavla(), 'a') === 167, null);
  check('payouts', tavlaPayout(100, true, false) === 200 && tavlaPayout(100, true, true) === 300 && tavlaPayout(100, false, true) === 0, null);
  check('arm power grows with Kas', armPower(100) > armPower(0) * 2, [armPower(0), armPower(100)]);

  // ---- venues
  await run(1);
  R.n.sites = K.venues.list.map((v) => ({ id: v.id, x: Math.round(v.x), z: Math.round(v.z) }));
  check('two kahvehanes placed', K.venues.list.length === 2, R.n.sites);
  check('tavla badges', game.ui.blips.list.filter((b) => b.badge === 'tavla').length === 2, null);
  game.sky.setTime(3);
  const v = K.venues.list[0];
  p.teleport(v.x + v.door.nx * 3, 0, v.z + v.door.nz * 3, v.yaw + Math.PI); await run(0.5);
  p.teleport(v.x, 0, v.z, v.yaw + Math.PI); await run(1.5);
  check('closed at 03:00', !K.inside, null);
  game.sky.setTime(16);
  p.teleport(v.x + v.door.nx * 3, 0, v.z + v.door.nz * 3, v.yaw + Math.PI); await run(0.5);
  p.teleport(v.x, 0, v.z, v.yaw + Math.PI);
  await run(3, () => K.inside); await run(1);
  check('inside the kahvehane', K.inside, game.activities.interiors.kind);
  const A = game.activities.interiors.anchor;
  game.cameraRig.cinematic({ position: [A.x + 4.5, A.y + 2.6, A.z - 4.2], lookAt: [A.x - 1.5, A.y + 0.8, A.z + 1.2], fov: 62 });
  await run(0.8); await shot('kahve_interior'); game.cameraRig.endCinematic(0);
  const spot = game.activities.interiors.spec.spots.find((s) => s.id === 'tavla1');
  p.teleport(A.x + spot.x, A.y + 0.05, A.z + spot.z, 0); await run(0.6);
  check('tavla prompt', game.input.getPrompt('interact') === 'Oyna', game.input.getPrompt('interact'));
  // ---- tea
  p.addMoney(10000);
  const tea = game.activities.interiors.spec.spots.find((s) => s.id === 'ocak');
  p.teleport(A.x + tea.x, A.y + 0.05, A.z + tea.z, 0); await run(0.6);
  const mt = p.money;
  check('tea prompt', game.input.getPrompt('interact') === 'Çay', game.input.getPrompt('interact'));
  await __key('KeyF', 'down'); await run(0.1); await __key('KeyF', 'up'); await run(0.4);
  check('tea: 5 ₺', p.money === mt - 5, p.money - mt);

  // ---- tavla for money
  const m0 = p.money;
  check('tavla opens', await Promise.race([K.playTavla('tavla1', 250).then(() => true), (async () => { await run(1.5); return K.open; })()]), null);
  check('stake taken + board open', K.open && K.ui.kind === 'tavla' && p.money === m0 - 250, [K.open, m0 - p.money]);
  // let the opponent move if he starts, then roll + one manual move
  await run(6, () => K.ui.phase === 'roll');
  await shot('tavla_board');
  K.ui.roll(); await run(0.3);
  const mv = K.ui.phase === 'move' ? legalMoves(K.ui.game)[0] : null;
  if (mv) { check('manual move', K.ui.move(mv), mv); await run(0.4); }
  await shot('tavla_move');
  K.ui.auto(true);
  await run(400, () => !K.open);
  const r1 = out[out.length - 1];
  R.n.tavla = r1;
  check('tavla finished + settled', r1 && r1.game === 'tavla' && (r1.won ? p.money === m0 - 250 + r1.payout : p.money <= m0 - 250), [r1, p.money - m0]);
  await shot('tavla_done');
  check('controls back after the board closes (context foot)', game.input.context === 'foot' && !p.frozen, [game.input.context, p.frozen]);

  // ---- bilek güreşi: Yusuf with fast taps → won; Halil locked until Bekir
  const bspot = game.activities.interiors.spec.spots.find((s) => s.id === 'bilek');
  p.teleport(A.x + bspot.x, A.y + 0.05, A.z + bspot.z, 0); await run(0.4);
  const m1 = p.money;
  K.wrestle(0); await run(0.3);
  check('arm wrestling open', K.open && K.ui.kind === 'bilek' && p.money === m1 - 100, null);
  await run(1.6);
  for (let i = 0; i < 160 && K.open; i++) { K.ui.tap(); await run(0.1); if (i === 20) await shot('bilek'); }
  await run(3, () => !K.open);
  const r2 = out[out.length - 1];
  check('bilek won vs Çırak Yusuf (+200), next unlocked', r2 && r2.game === 'bilek' && r2.won && p.money === m1 + 100 && K.state.bilek === 1, [r2, p.money - m1, K.state.bilek]);
  const m2 = p.money;
  K.wrestle(2, 1500); await run(0.3);
  await run(1.6);
  for (let i = 0; i < 260 && K.open; i++) { if (i % 6 === 0) K.ui.tap(); await run(0.1); }
  await run(3, () => !K.open);
  const r3 = out[out.length - 1];
  check('bilek lost vs Demirci Halil (slow taps)', r3 && r3.game === 'bilek' && !r3.won && p.money === m2 - 1500, [r3, p.money - m2]);
  check('save', game.save.get('kahvehane').bilekW === 1 && game.save.get('kahvehane').bilekL === 1, game.save.get('kahvehane'));
} catch (err) { R.fails.push('EXC ' + (err && err.stack || err)); console.error(err); }
R.n.errors = game.errors.length;
if (game.errors.length) R.fails.push('game.errors: ' + JSON.stringify(game.errors.slice(0, 3).map((e) => String(e.error || e.message || e).slice(0, 300))));
window.__harnessResult = { fails: R.fails, n: R.n };
window.__harnessDone = true;
