// fights — money fights (system 'fights', game.fights; registered after 'gym'):
//   Kazan Dairesi   underground fight club in the boiler room under "Demirhane Çay Ocağı" (sanayi), open 20:00–06:00.
//                   Ladder of 7 (fightData.LADDERS.club: street brawlers, a kickboxer, a boxer, two güreşçi),
//                   kuralsız, 2 × 90 s.
//   Haliç Boks Gecesi  official boxing night in Haliç Spor Arenası, open 18:00–02:00. Ladder of 5 boxers up to the
//                   "Boğaz Kemeri", boxing rules (no kicks / knees / elbows), 3 × 60 s, judges' points.
// Both are gameplay/venues.js walk-in places (lit sign, ring, map badge 'fight' from earnIcons.js) whose rooms are
// gameplay/fightRooms.js ('fightclub', 'boxhall'). Inside, the bookie / organiser spot opens the card (eventUI pick):
//   next ladder bout   entry fee → purse; then a side bet on yourself (fightData.BET_STEPS) at odds from the rating gap
//                      (fightData.playerRating: Kas, Dayanıklılık, fighting style, wins)
//   spectator bet      two ladder fighters fight each other (both AI); bet on one (odds by rating), watch from ringside
//                      (cinematic camera) or skip to the result ("ATLA")
//   standings          the ladder with your position
// The bout itself is gameplay/fightEngine.js (real combat.melee strikes, block / dodge, stamina, knockdowns, KO / TKO,
// rounds, referee, decision) with the HUD of fightUI.js. Winning pays purse + bet and moves you up the ladder; losing
// costs the fee + bet, you come round injured (fightData.INJURY: low health, a doctor's bill) — never wasted.
// Wanted level is suppressed during a bout; drawing a weapon / a threat in the room / dying cancels it.
// Save 'fights': { club, boks (next opponent index; = length → champion), wins, losses, earned, betsWon, betsLost }.
// API: venues, ladders (LADDERS), state, bout (fightEngine bout | null), active (bool), spectating (bool), ui (fightUI),
//   inside (room kind | null), offer(ladderId) → fightData.boutOffer, openMenu() (the card at the spot),
//   startBout(ladderId, bet) → bool (no cards: tests / dev menu), spectate(ladderId, pick 0|1, stake) → bool,
//   skip() (spectator: jump to the result), forfeit(), enter(id) → bool (teleport into the venue: tests), reset()
// Events: 'fights:result' { ladder, opponent, won, method, payout, bet, spectator }.
import { createVenues } from './venues.js';
import { registerEarnRooms, ROOMS, proudSign } from './fightRooms.js';
import { registerEarnIcons } from './earnIcons.js';
import { createBout } from './fightEngine.js';
import { createFightUI } from './fightUI.js';
import { LADDERS, BET_STEPS, SPECTATOR_BETS, INJURY, FIGHT_STYLES, boutOffer, fighterStats, playerRating, winChance, betOdds, settleBet, spectatorPair } from './fightData.js';
import { lira } from './eventKit.js';
import { INTERIOR_LAYER } from '../world/interiors.js';
import { setOutfit, resolveLook } from '../entities/characterModel.js';

const SLOT = 'fights';
export const FIGHT_SITES = [
  { id: 'kazan', ladder: 'club', room: 'fightclub', name: 'Demirhane Çay Ocağı', sub: 'Çay · Tost · Bodrum', label: 'Yeraltı dövüş · Sanayi', color: 0xb3261e, target: { x: -700, z: 110 }, open: [20, 6], blip: 'Dövüş kulübü · Kazan Dairesi' },
  { id: 'halic', ladder: 'boks', room: 'boxhall', name: 'Haliç Spor Arenası', sub: 'Boks Gecesi', label: 'Boks maçları · Haliç', color: 0x1e4fa8, target: { x: -430, z: -330 }, open: [18, 2], blip: 'Boks gecesi · Haliç Spor Arenası' },
];
const REF_OUT = { top: 'long', bottom: 'pants', hat: null, glasses: false, topColor: 0xf2f2ee, bottomColor: 0x15161a, shoeColor: 0x0d0d0f };
const real = (s) => !!s && s.isStub !== true;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const fresh = () => ({ club: 0, boks: 0, wins: 0, losses: 0, earned: 0, betsWon: 0, betsLost: 0 });
const openAt = (h, o) => (o[0] < o[1] ? h >= o[0] && h < o[1] : h >= o[0] || h < o[1]);
const hh = (h) => `${String(h).padStart(2, '0')}:00`;

export function createFights(game) {
  let state = fresh(), venues = null, offs = [], promptKey = null, fui = null;
  let room = null;            // { kind, site, anchor, ref, extra: Character[] }
  let cur = null;             // { bout, kind 'player'|'spectator', ladder, opp, offer, bet, odds, pick, stake, chars: [], fee, startHp, endT }
  let menuOpen = false, layT = 0;
  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('fights', 'hook', err); return undefined; } };
  const ui = () => (real(game.ui) ? game.ui : null);
  const eui = () => (real(game.jobs) && game.jobs.ui) || null;
  const I = () => (real(game.activities) ? game.activities.interiors : null);
  const fit = () => (real(game.fitness) ? game.fitness : null);
  const P = () => game.player;
  const notify = (t, s) => { const u = ui(); if (u) safe(() => u.notify(t, { seconds: s || 3.5 })); };
  const persist = () => safe(() => game.save.set(SLOT, state));
  function load() {
    const d = safe(() => game.save.get(SLOT, null));
    state = fresh();
    if (d && typeof d === 'object') for (const k of Object.keys(state)) state[k] = Math.max(0, Math.round(num(d[k])));
    state.club = Math.min(state.club, LADDERS.club.opponents.length); state.boks = Math.min(state.boks, LADDERS.boks.opponents.length);
  }
  const hour = () => (real(game.sky) ? num(game.sky.timeOfDay, 12) : 21);
  const setLayer = (o) => o && o.traverse((c) => c.layers.set(INTERIOR_LAYER));

  function setPrompt(text, short) {
    const key = text || null;
    if (key === promptKey) return;
    promptKey = key;
    const u = ui();
    if (u) safe(() => u.prompt(key ? 'interact' : null, key || undefined));
    safe(() => game.input.setPrompt('interact', key ? short || 'Konuş' : null));
  }

  // ------------------------------------------------------------------ characters
  function femaleSeed(seed) { for (let s = seed, i = 0; i < 60; i++, s += 7) if (safe(() => resolveLook('civilian', s).sex) === 'f') return s; return seed; }
  function spawnChar(seed, x, y, z, yaw, name, outfit, female) {
    const chars = game.characters;
    if (!real(chars) || typeof chars.create !== 'function') return null;
    const ch = safe(() => chars.create({ preset: 'civilian', seed: female ? femaleSeed(seed) : seed, position: [x, y, z], yaw, kind: 'npc', team: 'civilian', name }));
    if (!ch) return null;
    if (outfit) safe(() => setOutfit(ch, outfit));
    safe(() => ch.face(yaw));
    setLayer(ch.group);
    return ch;
  }
  function removeChar(ch) { if (ch) safe(() => game.characters.remove(ch)); }

  // ------------------------------------------------------------------ room dressing
  function W(lx, lz) { const a = room.anchor; return [a.x + lx, a.y + 0.06, a.z + lz]; }
  function dress(e) {
    const it = I();
    const site = FIGHT_SITES.find((s) => s.room === e.kind);
    if (!it || !site || !it.anchor) return;
    room = { kind: e.kind, site, anchor: { x: it.anchor.x, y: it.anchor.y, z: it.anchor.z }, ref: null, sign: null };
    const r = ROOMS[e.kind].ring;
    room.ref = spawnChar(9600 + (e.kind === 'boxhall' ? 1 : 0), ...W(r.x + r.half * 0.7, r.z - r.half * 0.7), -Math.PI / 4, 'Hakem', REF_OUT, false);
    if (room.ref) { room.ref.invulnerable = true; }
  }
  function undress() {
    if (cur) endFight(true);
    if (!room) return;
    removeChar(room.ref);
    room = null;
    setPrompt(null);
  }
  const ringW = () => { const r = ROOMS[room.kind].ring, a = room.anchor; return { x: a.x + r.x, y: a.y, z: a.z + r.z, half: r.half }; };

  // ------------------------------------------------------------------ cards
  function ladderOf(kind) { const s = FIGHT_SITES.find((q) => q.room === kind); return s ? s.ladder : 'club'; }
  function offer(ladderId) {
    const L = LADDERS[ladderId], idx = state[ladderId];
    const champ = idx >= L.opponents.length;
    const o = boutOffer(ladderId, champ ? L.opponents.length - 1 - Math.floor(Math.random() * 2) : idx, fit(), state.wins);
    if (o && champ) { o.defence = true; o.purse = Math.round(L.opponents[L.opponents.length - 1].purse * 0.5); o.fee = Math.round(o.fee * 0.5); }
    return o;
  }
  async function pick(o) {
    const eu = eui();
    if (!eu) return null;
    const p = P();
    if (p) p.frozen = true;
    menuOpen = true;
    try { return await eu.pick(o); } finally { menuOpen = false; if (p && !cur) p.frozen = false; }
  }
  async function openMenu() {
    if (!room || cur || menuOpen) return false;
    setPrompt(null);
    const lid = ladderOf(room.kind), L = LADDERS[lid], o = offer(lid);
    const money = num(P() && P().money);
    const [sa, sb] = spectatorPair(lid, game.rng);
    const items = [];
    if (o) items.push({ id: 'fight', name: `${o.defence ? 'Unvan savunması' : 'Sıradaki maç'}: ${o.opp.name}`, desc: `${FIGHT_STYLES[o.opp.style].name} · güç ${o.opp.rating} (sen ${o.rating}) · kazanma şansın %${Math.round(o.chance * 100)}`, meta: `Giriş ${lira(o.fee)} · Ödül ${lira(o.purse)}`, disabled: money < o.fee });
    items.push({ id: 'spec', name: `Seyirci bahsi: ${sa.nick} – ${sb.nick}`, desc: `${sa.name} (${FIGHT_STYLES[sa.style].name}) ile ${sb.name} (${FIGHT_STYLES[sb.style].name}) dövüşüyor. Birine yatır.`, meta: `${lira(SPECTATOR_BETS[0])}–${lira(SPECTATOR_BETS[SPECTATOR_BETS.length - 1])}` });
    items.push({ id: 'ladder', name: 'Sıralama', desc: state[lid] >= L.opponents.length ? 'Şampiyonsun. Unvanını savunabilirsin.' : `${L.opponents.length} rakipten ${state[lid]} tanesini yendin.`, meta: `${state.wins} G · ${state.losses} M` });
    const id = await pick({ kicker: L.venue, title: L.name, sub: `${L.rules}. Kaybedersen giriş ve bahis gider, hırpalanırsın.`, items });
    if (id === 'fight' && o) return betMenu(o);
    if (id === 'spec') return specMenu(lid, sa, sb);
    if (id === 'ladder') { await standings(lid); return openMenu(); }
    return false;
  }
  async function standings(lid) {
    const L = LADDERS[lid], idx = state[lid];
    const items = L.opponents.map((op, i) => ({ id: op.id, name: `${i + 1}. ${op.name}`, desc: `${FIGHT_STYLES[op.style].name} · güç ${op.rating}`, meta: i < idx ? 'Yenildi' : i === idx ? 'Sıradaki' : lira(op.purse), disabled: true }));
    await pick({ kicker: 'Sıralama', title: L.name, sub: 'Basamakları sırayla çık. Son rakip şampiyon.', items });
  }
  async function betMenu(o) {
    const money = num(P() && P().money);
    const items = BET_STEPS.map((b) => ({ id: 'b' + b, name: b ? `Kendine ${lira(b)}` : 'Bahis yok', desc: b ? `Kazanırsan ${lira(settleBet(b, o.odds, true))} geri alırsın (oran ×${o.odds.toFixed(2)})` : 'Sadece giriş ücreti ve ödül', meta: b ? `×${o.odds.toFixed(2)}` : '', disabled: money < o.fee + b }));
    const id = await pick({ kicker: `${o.opp.name} · "${o.opp.line}"`, title: 'Yan bahis', sub: `Giriş ${lira(o.fee)}. Ödül ${lira(o.purse)}. Kazanma şansın %${Math.round(o.chance * 100)}.`, items });
    if (!id) return false;
    return beginPlayer(o, parseInt(id.slice(1), 10) || 0);
  }
  async function specMenu(lid, a, b) {
    const pa = winChance(a.rating, b.rating), oa = betOdds(pa), ob = betOdds(1 - pa);
    const side = await pick({ kicker: 'Seyirci bahsi', title: `${a.nick} – ${b.nick}`, sub: 'Kime yatırıyorsun?', items: [
      { id: 'a', name: a.name, desc: `${FIGHT_STYLES[a.style].name} · güç ${a.rating}`, meta: `×${oa.toFixed(2)}` },
      { id: 'b', name: b.name, desc: `${FIGHT_STYLES[b.style].name} · güç ${b.rating}`, meta: `×${ob.toFixed(2)}` },
    ] });
    if (!side) return false;
    const odds = side === 'a' ? oa : ob, money = num(P() && P().money);
    const st = await pick({ kicker: 'Seyirci bahsi', title: 'Ne kadar?', sub: `${side === 'a' ? a.name : b.name} kazanırsa ×${odds.toFixed(2)}.`, items: SPECTATOR_BETS.map((s) => ({ id: 's' + s, name: lira(s), desc: `Kazanırsan ${lira(settleBet(s, odds, true))}`, meta: '', disabled: money < s })) });
    if (!st) return false;
    return beginSpectator(lid, [a, b], side === 'a' ? 0 : 1, parseInt(st.slice(1), 10) || 0);
  }

  // ------------------------------------------------------------------ bouts
  function prepPlayer() {
    const p = P();
    safe(() => p.inventory && p.inventory.select('fist'));
    safe(() => p.holsterWeapon && p.holsterWeapon());
  }
  function oppChar(op, x, y, z, yaw) {
    const ch = spawnChar(op.seed, x, y, z, yaw, op.name, op.outfit, !!op.female);
    if (ch) ch.invulnerable = false;
    return ch;
  }
  function beginPlayer(o, bet) {
    const p = P();
    if (!room || cur || !p || !p.character) return false;
    if (num(p.money) < o.fee + bet) { notify('Paran yetmiyor.'); return false; }
    safe(() => p.addMoney(-(o.fee + bet)));
    prepPlayer();
    const rw = ringW();
    const opp = oppChar(o.opp, rw.x + 1, rw.y + 0.06, rw.z + 1, Math.PI);
    if (!opp) { safe(() => p.addMoney(o.fee + bet)); return false; }
    const L = o.ladder;
    const w = game.wanted;
    cur = { kind: 'player', ladder: L.id, opp: o.opp, offer: o, bet, odds: o.odds, fee: o.fee, chars: [opp], prevSup: real(w) ? !!w.suppressed : false, startHp: num(p.health, 100), endT: -1 };
    if (real(w)) w.suppressed = true;
    p.frozen = false;
    const bout = createBout(game, {
      ring: rw, rounds: L.rounds, roundTime: L.roundTime, rest: L.rest, boxing: L.boxing, referee: room.ref,
      fighters: [
        { char: p.character, name: 'Deniz', style: fitStyle(), stats: fighterStats(o.rating, true, fit()), player: true },
        { char: opp, name: o.opp.name, style: o.opp.style, stats: fighterStats(o.opp.rating, false) },
      ],
    });
    cur.bout = bout;
    bout.start();
    safe(() => game.cameraRig.snap(true));
    if (fui) fui.show(bout, { onBlock: (on) => bout.setBlock(0, on), onDodge: (s) => bout.dodge(0, s), onQuit: () => bout.forfeit(0) });
    const u = ui(); if (u) safe(() => u.subtitle(o.opp.name, o.opp.line, 2.6));
    setPrompt(null);
    return true;
  }
  function fitStyle() { const f = fit(); const s = f && f.style; return s === 'boks' ? 'boks' : s === 'kickboks' ? 'kickboks' : 'sokak'; }
  function beginSpectator(lid, pair, side, stake) {
    const p = P();
    if (!room || cur || !p) return false;
    if (num(p.money) < stake) { notify('Paran yetmiyor.'); return false; }
    safe(() => p.addMoney(-stake));
    const rw = ringW(), L = LADDERS[lid];
    const a = oppChar(pair[0], rw.x - 1, rw.y + 0.06, rw.z - 1, 0), b = oppChar(pair[1], rw.x + 1, rw.y + 0.06, rw.z + 1, Math.PI);
    if (!a || !b) { removeChar(a); removeChar(b); safe(() => p.addMoney(stake)); return false; }
    const pa = winChance(pair[0].rating, pair[1].rating);
    cur = { kind: 'spectator', ladder: lid, pair, pick: side, stake, odds: betOdds(side === 0 ? pa : 1 - pa), chars: [a, b], endT: -1 };
    // stand by the ropes, camera from the crowd
    const v = ROOMS[room.kind].view, an = room.anchor;
    p.frozen = true;
    { const cx = an.x + v.position[0], cz = an.z + v.position[2], dx = rw.x - cx, dz = rw.z - cz, l = Math.hypot(dx, dz) || 1;
      safe(() => p.teleport(cx - dx / l * 1.2, an.y + 0.05, cz - dz / l * 1.2, Math.atan2(dx, dz))); }      // behind the camera
    safe(() => game.cameraRig.cinematic({ position: [an.x + v.position[0], an.y + v.position[1], an.z + v.position[2]], lookAt: [an.x + v.lookAt[0], an.y + v.lookAt[1], an.z + v.lookAt[2]], fov: v.fov, blend: 0.6 }));
    const bout = createBout(game, {
      ring: rw, rounds: L.rounds, roundTime: Math.min(45, L.roundTime), rest: 4, boxing: L.boxing, referee: room.ref,
      fighters: pair.map((op, i) => ({ char: i ? b : a, name: op.name, style: op.style, stats: fighterStats(op.rating, false) })),
    });
    cur.bout = bout;
    bout.start();
    if (fui) fui.show(bout, { spectator: true, onQuit: () => skip() });
    setPrompt(null);
    return true;
  }
  function skip() {
    if (!cur || cur.kind !== 'spectator' || cur.bout.result) return false;
    const [a, b] = cur.pair, pa = winChance(a.rating, b.rating);
    // the rest of the bout by the numbers: current HP share + the rating edge
    const f = cur.bout.f, share = (f[0].hp / f[0].hpMax) / Math.max(0.01, f[0].hp / f[0].hpMax + f[1].hp / f[1].hpMax);
    const p = 0.5 * pa + 0.5 * share;
    cur.bout.finish(Math.random() < p ? 0 : 1, 'Karar');
    return true;
  }

  function settle() {
    const c = cur, r = c.bout.result, p = P();
    let payout = 0, won = false, rows = [], lines = [], title = '', placeText = '', big = '';
    const ladder = LADDERS[c.ladder];
    if (c.kind === 'player') {
      won = r.winner === 0;
      const draw = r.winner < 0;
      const betBack = settleBet(c.bet, c.odds, won, draw);
      if (won) {
        payout = c.offer.purse + betBack;
        state.wins++;
        if (!c.offer.defence) state[c.ladder] = Math.min(ladder.opponents.length, state[c.ladder] + 1);
        if (c.bet) state.betsWon++;
      } else if (draw) payout = c.fee + betBack;
      else { state.losses++; if (c.bet) state.betsLost++; }
      if (payout > 0) safe(() => p.addMoney(payout));
      state.earned += Math.max(0, payout - c.fee - c.bet);
      title = `Deniz – ${c.opp.name}`;
      big = won ? 'KAZANDIN' : draw ? 'BERABERE' : 'KAYBETTİN';
      placeText = r.method;
      rows = [{ pos: won ? 1 : 2, name: 'Deniz', you: true, time: `${r.points[0]} puan` }, { pos: won ? 2 : 1, name: c.opp.name, time: `${r.points[1]} puan` }];
      if (!won) rows.reverse();
      lines = [['Yöntem', r.method], ['Raunt', String(r.round)], ['İsabet', `${r.landed[0]} / ${r.thrown[0]}`], ['Yere düşme', `${r.downs[1]} – ${r.downs[0]}`]];
      if (c.bet) lines.push(['Yan bahis', won ? `+${lira(betBack)}` : draw ? 'iade' : `−${lira(c.bet)}`]);
      if (won && state[c.ladder] >= ladder.opponents.length && !c.offer.defence) lines.push(['Unvan', c.ladder === 'boks' ? 'Boğaz Kemeri senin!' : 'Kazan Dairesi\'nin kralı']);
    } else {
      won = r.winner === c.pick;
      payout = settleBet(c.stake, c.odds, won, r.winner < 0);
      if (payout > 0) safe(() => p.addMoney(payout));
      if (won) state.betsWon++; else if (r.winner >= 0) state.betsLost++;
      state.earned += Math.max(0, payout - c.stake);
      const [a, b] = c.pair, w = r.winner;
      title = `${a.nick} – ${b.nick}`;
      big = won ? 'BAHİS TUTTU' : r.winner < 0 ? 'BERABERE' : 'BAHİS YATTI';
      placeText = r.method;
      rows = [0, 1].map((i) => ({ pos: w === i ? 1 : 2, name: c.pair[i].name + (c.pick === i ? ' (bahsin)' : ''), you: c.pick === i, time: `${r.points[i]} puan` }));
      if (w === 1) rows.reverse();
      lines = [['Yöntem', r.method], ['Raunt', String(r.round)], ['Bahis', lira(c.stake)], ['Oran', `×${c.odds.toFixed(2)}`]];
    }
    persist();
    game.events.emit('fights:result', { ladder: c.ladder, opponent: c.opp ? c.opp.id : null, won, method: r.method, payout, bet: c.kind === 'player' ? c.bet : c.stake, spectator: c.kind === 'spectator' });
    const eu = eui();
    if (eu) safe(() => eu.results({ kicker: ladder.name, title, bigText: big, lost: !won, placeText, rows, lines, prize: payout > 0 ? lira(payout) : '' }, 8));
    return { won, payout };
  }
  function endFight(silent) {
    const c = cur;
    if (!c) return;
    cur = null;
    if (c.bout) safe(() => c.bout.dispose());
    if (fui) fui.hide();
    const p = P(), w = game.wanted;
    if (c.kind === 'player' && real(w)) w.suppressed = c.prevSup;
    for (const ch of c.chars) removeChar(ch);
    if (real(game.cameraRig)) safe(() => game.cameraRig.endCinematic(0.4));
    if (p) p.frozen = false;
    if (!p || !room) return;
    // back out of the ring, next to the bookie / organiser
    const ch = p.character, spot = (I() && I().spec && I().spec.spots || []).find((s) => s.id === 'bookie' || s.id === 'masa');
    if (c.kind === 'player' && ch && p.alive !== false) {
      if (ch.alive && ch.state === 'ragdoll') safe(() => ch.revive(num(ch.health, 50)));
      const a = room.anchor;
      if (spot) safe(() => p.teleport(a.x + spot.x, a.y + 0.05, a.z + spot.z + 0.8, 0));
      const lost = c.bout && c.bout.result && c.bout.result.winner !== 0;
      if (lost && !silent) {
        safe(() => { ch.health = Math.min(num(ch.maxHealth, 100), INJURY.health); });
        const bill = Math.min(INJURY.bill, Math.max(0, num(p.money)));
        if (bill > 0) safe(() => p.addMoney(-bill));
        notify(`Kendine geldin. Kulüp doktoru dikiş attı: ${lira(bill)}. Canın az, dikkat et.`, 4.5);
      } else if (!lost && !silent) safe(() => p.heal(25));
      safe(() => game.cameraRig.snap(true));
    }
  }

  // ------------------------------------------------------------------ per frame
  function insideTick(dt) {
    const it = I(), p = P();
    if (!room || !it || !it.inside || !p) return;
    layT -= dt;
    if (layT <= 0) { layT = 0.5; if (room.ref) setLayer(room.ref.group); if (cur) for (const c of cur.chars) setLayer(c.group); }
    if (cur) {
      if (fui) fui.update(dt);
      if (cur.kind === 'player') {
        const me = cur.bout.f[0];
        if (me.down && safe(() => game.input.pressed('fire')) === true) cur.bout.mash(0);
        if (p.weaponDrawn === true) cur.bout.forfeit(0);
      }
      cur.bout.update(dt);
      if (cur.bout.done) { safe(settle); endFight(false); }
      return;
    }
    if (menuOpen || game.mode !== 'play' || p.frozen || it.scared || !it.spec || !it.spec.spots) { setPrompt(null); return; }
    const a = it.anchor, pos = p.position;
    let near = null;
    for (const s of it.spec.spots) if (Math.hypot(pos.x - (a.x + s.x), pos.z - (a.z + s.z)) < s.r) { near = s; break; }
    setPrompt(near ? near.label : null, near && near.short);
    if (near && safe(() => game.input.pressed('interact')) === true) { setPrompt(null); openMenu(); }
  }

  const sys = {
    name: 'fights',
    ladders: LADDERS, sites: FIGHT_SITES,
    get state() { return state; },
    get venues() { return venues; },
    get bout() { return cur ? cur.bout : null; },
    get active() { return !!cur; },
    get spectating() { return !!(cur && cur.kind === 'spectator'); },
    get inside() { return room ? room.kind : null; },
    get referee() { return room ? room.ref : null; },
    get ui() { return fui; },
    get menuOpen() { return menuOpen; },
    offer, openMenu, skip,
    playerRating: () => playerRating(fit(), state.wins),
    startBout(lid, bet = 0) { if (!room || ladderOf(room.kind) !== lid) return false; const o = offer(lid); return !!o && beginPlayer(o, bet); },
    spectate(lid, side = 0, stake = 100) { if (!room || ladderOf(room.kind) !== lid) return false; const pr = spectatorPair(lid, game.rng); return beginSpectator(lid, pr, side, stake); },
    forfeit() { if (cur && cur.kind === 'player') cur.bout.forfeit(0); },
    enter(id) {
      const v = venues && venues.byId(id), p = P();
      if (!v || !p) return false;
      if (p.inVehicle) safe(() => p.exitVehicle({ instant: true, silent: true }));
      return venues.enter(id);
    },
    isOpen(id) { const s = FIGHT_SITES.find((q) => q.id === id); return !!s && openAt(hour(), s.open); },
    reset() { state = fresh(); persist(); },

    init() {
      registerEarnRooms();
      registerEarnIcons();
      load();
      fui = safe(() => createFightUI(game)) || null;
      venues = createVenues(game, { interiors: I });
      for (const s of FIGHT_SITES) {
        const v = venues.add({ id: s.id, room: s.room, name: s.name, sub: s.sub, label: s.label, color: s.color, signScale: 1.3, badge: 'fight', blipLabel: s.blip, target: s.target, radius: 320 });
        if (v) v.canEnter = () => { if (openAt(hour(), s.open)) return true; notify(`${s.name} şu an kapalı. Açılış ${hh(s.open[0])}, kapanış ${hh(s.open[1])}.`, 3.5); return false; };
      }
      const ev = game.events;
      offs = [
        ev.on('flow:continued', load),
        ev.on('flow:newGame', () => { state = fresh(); persist(); }),
        ev.on('interior:enter', (e) => { if (e && (e.kind === 'fightclub' || e.kind === 'boxhall')) safe(() => dress(e)); }),
        ev.on('interior:exit', (e) => { if (e && (e.kind === 'fightclub' || e.kind === 'boxhall')) safe(undress); }),
        ev.on('interior:threat', () => { if (cur && cur.kind === 'player') cur.bout.forfeit(0); }),
        ev.on('player:wasted', () => { if (cur) endFight(true); }),
      ];
    },
    fixedUpdate(h) { if (cur && cur.bout) cur.bout.fixed(h); },
    update(dt) {
      if (venues) { venues.update(dt); for (const v of venues.list) if (v.front) proudSign(v); }
      if (room) {
        const it = I();
        if (!it || (!it.inside && it.phase === 'street')) { undress(); return; }
        insideTick(dt);
      }
    },
    dispose() {
      for (const o of offs) safe(o); offs = [];
      safe(undress);
      if (fui) fui.dispose();
      if (venues) venues.dispose();
      setPrompt(null);
    },
  };
  return sys;
}
