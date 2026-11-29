// fightEngine — one 1v1 bout in a ring (gameplay/fights.js: fight club ladder, boxing night, NPC-vs-NPC bets).
// Uses the real melee of gameplay/combat.js: every strike is combat.melee(character) (fighting-style combos and strike
// animations of fitness.js / characterStrikes.js); the bout only adds its own layer on top:
//   - fight HP + stamina per fighter (bars), separate from the character's health: combat damage is converted on
//     'character:damaged' (×DMG_K; blocked ×0.15, inside a dodge ×0) and the character's health is given back, so
//     nobody ever dies in the ring (the player is never wasted);
//   - combat.modifiers is wrapped for the bout: a strike costs stamina, a tired fighter hits softer and slower, boxing
//     rules turn kicks / knees / elbows into hooks and jabs, a downed fighter's swings do nothing;
//   - block (guard pose overlay, costs stamina, breaks when empty), dodge (side step with i-frames), the güreşçi's
//     takedown (çelme), knockdowns (ragdoll, referee's 10-count, the player mashes "fire" to get up), KO / TKO after
//     MAX_DOWNS, rounds with a rest in the corners, points decision (clean hits, heavy hits, knockdowns).
//   - AI (both corners may be AI: spectator bouts): keeps its style's range, circles, combos, backs off when tired,
//     reacts to an incoming strike with a block / dodge by skill.
// createBout(game, opts) → bout
//   opts { ring { x, y, z, half }, rounds, roundTime, rest, boxing, referee (Character|null), fighters: [F, F] }
//   F = { char (Character), name, style (fightData.FIGHT_STYLES id), stats (fightData.fighterStats), player (bool) }
// bout: f [state, state] (hp, hpMax, sta, staMax, block, down, downs, points, landed, thrown, count, name),
//   state 'intro'|'fight'|'down'|'rest'|'over', round, clock (s left), result (null until over: { winner 0|1|-1,
//   method 'KO'|'TKO'|'Karar'|'Pes'|'Berabere', round, points [a, b], downs [a, b], landed [a, b] }),
//   start(), update(dt), fixed(h), setBlock(i, on), dodge(i, side?), forfeit(i), finish(winner, method) (tests),
//   mash(i) (get-up press), dispose()
// Events: 'fight:hit' { bout, attacker, defender, damage, blocked }, 'fight:down' { bout, fighter, downs },
//         'fight:round' { bout, round }, 'fight:over' { bout, result }.
import { FIGHT_STYLES, MAX_DOWNS, DMG_K } from './fightData.js';
import { STRIKE, STRIKE_INFO } from '../entities/characterStrikes.js';
import { BONE as B } from '../entities/characterModel.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const real = (s) => !!s && s.isStub !== true;
const COUNT_STEP = 0.8, DODGE_T = 0.38, DODGE_CD = 1.0, BLOCK_K = 0.15, INTRO_T = 2.2;
const BOX_SWAP = { [STRIKE.KICK]: STRIKE.HOOK, [STRIKE.FRONT]: STRIKE.JAB_R, [STRIKE.KNEE]: STRIKE.UPPER, [STRIKE.ELBOW]: STRIKE.HOOK };

export function createBout(game, opts) {
  const ring = opts.ring, rounds = Math.max(1, opts.rounds | 0 || 1), roundTime = num(opts.roundTime, 60), restT = num(opts.rest, 6);
  const boxing = !!opts.boxing, ref = opts.referee || null;
  const rng = () => (game.rng && typeof game.rng.next === 'function' ? game.rng.next() : Math.random());
  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('fights', 'bout', err); return undefined; } };
  const now = () => num(game.time && game.time.elapsed);
  const f = opts.fighters.map((d, i) => {
    const st = d.stats;
    const style = FIGHT_STYLES[d.style] || FIGHT_STYLES.sokak;
    return {
      i, char: d.char, name: d.name, player: !!d.player, style, styleId: d.style, power: num(st.power, 1), skill: num(st.skill, 0.5),
      hp: st.hp, hpMax: st.hp, sta: st.sta, staMax: st.sta, regen: st.regen,
      block: false, blockT: 0, wantBlock: false, broken: 0, dodgeT: 0, dodgeCd: 0, dodgeX: 0, dodgeZ: 0,
      down: false, downs: 0, count: 0, countT: 0, riseAt: 11, mash: 0, need: 0, getupT: 0, ko: false,
      points: 0, landed: 0, thrown: 0, heavy: 0,
      attackT: 1 + i * 0.4, comboLeft: 0, comboT: 0, thinkT: 0, side: i ? 1 : -1, sideT: 1.5, incoming: 0, throwT: 3, throwWind: -1,
      overlay: null, prevOverlay: null,
    };
  });
  const bout = { f, state: 'intro', round: 1, clock: roundTime, result: null, time: 0, ring, boxing };
  let introT = INTRO_T, restLeft = 0, overT = 0, downOf = null, ended = false, offs = [], prevMods = null, mods = null;

  const opp = (x) => f[1 - x.i];
  const of = (ch) => (ch && f[0].char === ch ? f[0] : ch && f[1].char === ch ? f[1] : null);
  const emit = (n, e) => safe(() => game.events.emit(n, e));
  const sound = (n, v) => safe(() => game.audio.play(n, v !== undefined ? { volume: v } : undefined));
  const banner = (t, s) => { const u = real(game.ui) ? game.ui : null; if (u) safe(() => u.banner({ kind: 'info', title: t, subtitle: s, seconds: 1.4 })); };

  // ------------------------------------------------------------------ guard pose (anim overlay)
  function guardOverlay(x) {
    let w = 0;
    return (an, T, dt, hy) => {
      const prev = x.prevOverlay ? x.prevOverlay(an, T, dt, hy) : hy;
      const want = (x.block && !x.down) ? 1 : x.down ? 0 : 0.35;
      w += (want - w) * Math.min(1, dt * 14);
      if (w < 0.02 || an.punching) return prev;
      const k = x.block ? 1 : w;
      an._blend(B.UAL, -1.25, -0.35, -0.2, w * k); an._blend(B.LAL, -2.25, 0, 0, w * k);
      an._blend(B.UAR, -1.25, 0.35, 0.2, w * k); an._blend(B.LAR, -2.25, 0, 0, w * k);
      an._blend(B.HEAD, 0.25 * (x.block ? 1 : 0), 0, 0, w);
      return prev;
    };
  }

  // ------------------------------------------------------------------ combat hooks
  const ownOut = { damage: 1, knock: 1, strike: 0, rate: 1, delay: 1, reach: 0 };
  function meleeMods(owner) {
    const base = prevMods && typeof prevMods.melee === 'function' ? prevMods.melee(owner) : null;
    const x = of(owner);
    if (!x) return base;
    let out = base;
    if (!out) { out = ownOut; out.damage = 1; out.knock = 1; out.strike = 0; out.rate = 1; out.delay = 1; out.reach = 0; }
    if (x.down || x.getupT > 0 || bout.state !== 'fight') { out.damage = 0; out.knock = 0; return out; }
    if (boxing && BOX_SWAP[out.strike] !== undefined) { out.strike = BOX_SWAP[out.strike]; out.reach = 0; out.damage = (out.damage || 1) * 0.85; }
    const info = STRIKE_INFO[out.strike] || STRIKE_INFO[0];
    const cost = 5 + info.dur * 12;
    const fr = clamp(x.sta / x.staMax, 0, 1);
    x.sta = Math.max(0, x.sta - cost);
    out.damage = num(out.damage, 1) * (0.45 + 0.55 * clamp(fr * 1.5, 0, 1));
    out.rate = num(out.rate, 1) * (1 + (1 - fr) * 0.7);
    x.thrown++;
    if (x.block) { x.block = false; x.blockT = 0; }
    const o = opp(x);
    o.incoming = now() + 0.16 * num(out.delay, 1);
    if (!o.player) react(o);
    return out;
  }
  function weaponMods(owner, id) { return prevMods && typeof prevMods.weapon === 'function' ? prevMods.weapon(owner, id) : null; }

  function onDamaged(e) {
    const x = e && of(e.character);
    if (!x) return;
    const ch = x.char, amount = num(e.amount);
    // give the health back: the bout has its own bars, nobody dies in the ring
    ch.health = Math.min(num(ch.maxHealth, 100), num(ch.health) + amount);
    const src = e.info && e.info.source, a = of(src);
    if (!a || a === x || bout.state !== 'fight' || x.down || x.getupT > 0) return;
    let fd = amount * DMG_K;
    const blocked = x.block && x.broken <= 0;
    if (x.dodgeT > 0) fd = 0;
    else if (blocked) {
      fd *= BLOCK_K;
      x.sta -= 4 + amount * 0.25;
      if (x.sta <= 0) { x.sta = 0; x.broken = 1.2; x.block = false; if (x.player) note('Gardın kırıldı!'); }
    }
    if (fd <= 0) return;
    x.hp = Math.max(0, x.hp - fd);
    x.sta = Math.max(0, x.sta - fd * 0.3);
    if (!blocked) { a.landed++; a.points += fd >= 12 ? 2 : 1; if (fd >= 12) a.heavy++; }
    emit('fight:hit', { bout, attacker: a.i, defender: x.i, damage: fd, blocked });
    if (x.hp <= 0) knockdown(x, a, true);
    else if (!blocked && fd >= 13 && x.hp < x.hpMax * 0.45 && rng() < 0.2) knockdown(x, a, false);
  }

  function note(text) { const u = real(game.ui) ? game.ui : null; if (u) safe(() => u.notify(text, { seconds: 1.6 })); }

  // ------------------------------------------------------------------ knockdowns
  function knockdown(x, a, heavy) {
    if (x.down || bout.state !== 'fight') return;
    x.down = true; x.downs++; x.count = 0; x.countT = COUNT_STEP * 1.4; x.mash = 0; x.block = false; x.comboLeft = 0;
    a.points += 5;
    const ch = x.char;
    const dx = ch.position.x - a.char.position.x, dz = ch.position.z - a.char.position.z, l = Math.hypot(dx, dz) || 1;
    _imp.x = dx / l * 120; _imp.y = 60; _imp.z = dz / l * 120;
    safe(() => ch.move(0, 0, 0));
    safe(() => ch.ragdoll(_imp, 40));
    bout.state = 'down'; downOf = x;
    if (x.downs >= MAX_DOWNS) { x.riseAt = 99; x.ko = true; }
    else if (x.player) { x.need = 4 + 3 * (x.downs - 1) + (heavy ? 3 : 0); x.riseAt = 99; }
    else {
      const stay = heavy && rng() < 0.12 + 0.28 * (x.downs - 1) + (1 - x.skill) * 0.25;
      x.riseAt = stay ? 99 : 3 + Math.floor(rng() * 4) + (heavy ? 2 : 0);
    }
    sound('crash_small', 0.8);
    emit('fight:down', { bout, fighter: x.i, downs: x.downs });
    if (ref) safe(() => ref.setPose('talk'));
  }
  const _imp = { x: 0, y: 0, z: 0 };
  function rise(x) {
    x.down = false; x.getupT = 1.5;
    x.hp = Math.max(x.hp, x.hpMax * (0.42 - 0.08 * x.downs));
    x.sta = Math.max(x.sta, x.staMax * 0.45);
    safe(() => x.char.revive(Math.max(1, num(x.char.health, 100))));
    if (ref) safe(() => ref.setPose(null));
    bout.state = 'fight'; downOf = null;
    banner('DEVAM!', `${x.name} ayağa kalktı`);
  }
  function countTick(dt) {
    const x = downOf;
    if (!x) { bout.state = 'fight'; return; }
    if (x.ko && x.downs >= MAX_DOWNS) { x.countT -= dt; if (x.countT <= -1.2) finish(1 - x.i, 'TKO'); return; }
    x.countT -= dt;
    if (x.player && x.mash >= x.need && x.count >= 2) { rise(x); return; }
    if (x.countT > 0) return;
    x.countT = COUNT_STEP;
    x.count++;
    sound('countdown_beep', 0.7);
    if (x.count >= 10) { finish(1 - x.i, 'KO'); return; }
    if (!x.player && x.count >= x.riseAt) rise(x);
  }

  // ------------------------------------------------------------------ AI
  function react(x) {
    if (x.down || x.getupT > 0 || x.comboLeft > 0) return;
    const st = x.style;
    if (rng() < x.skill * st.block * 0.75 && x.sta > 6) { x.blockT = 0.5 + rng() * 0.3; return; }
    if (x.dodgeCd <= 0 && rng() < x.skill * st.dodge * 0.45 && x.sta > 12) dodge(x.i, rng() < 0.5 ? -1 : 1);
  }
  function aiTick(x, dt) {
    const o = opp(x), ch = x.char;
    if (x.down || x.getupT > 0) { safe(() => ch.move(0, 0, 0)); return; }
    const dx = o.char.position.x - ch.position.x, dz = o.char.position.z - ch.position.z, d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d;
    safe(() => ch.face(Math.atan2(dx, dz)));
    if (bout.state !== 'fight') { aiMoveTo(x, corner(x.i, 0.55), 1.6); x.block = false; return; }
    const st = x.style, fr = x.sta / x.staMax;
    x.blockT -= dt; x.attackT -= dt; x.thinkT -= dt; x.sideT -= dt; x.throwT -= dt;
    x.block = x.blockT > 0 && x.broken <= 0 && x.comboLeft === 0;
    if (x.sideT <= 0) { x.sideT = 1.2 + rng() * 2; if (rng() < 0.6) x.side = -x.side; }
    // takedown wind-up (güreşçi)
    if (x.throwWind >= 0) {
      x.throwWind -= dt;
      safe(() => ch.move(nx, nz, 1.8));
      if (x.throwWind < 0) {
        if (d < 1.45 && o.dodgeT <= 0 && !o.down) takedown(x, o);
        x.throwT = 4 + rng() * 4;
      }
      return;
    }
    // combo in progress
    if (x.comboLeft > 0) {
      x.comboT -= dt;
      if (x.comboT <= 0) {
        if (d < st.range + 0.5) { safe(() => game.combat.melee(ch)); x.comboLeft--; x.comboT = 0.34 + rng() * 0.18; }
        else x.comboLeft = 0;
      }
    }
    // decide
    if (x.thinkT <= 0) {
      x.thinkT = 0.12 + rng() * 0.14;
      if (x.comboLeft === 0 && x.attackT <= 0 && d < st.range + 0.4 && x.sta > 14 && !o.down) {
        if (st.throw > 0 && x.throwT <= 0 && d < 1.2 && rng() < st.throw * (0.5 + x.skill)) { x.throwWind = 0.38; safe(() => ch.punch(STRIKE.KNEE)); return; }
        x.comboLeft = 1 + Math.floor(rng() * Math.min(st.combo, 1 + x.skill * 3.2));   // beginners throw singles
        x.comboT = 0;
        x.attackT = (1.9 - st.aggro * 0.7 - x.skill * 0.45) * (fr < 0.35 ? 1.8 : 1) + rng() * 0.8;
      }
    }
    // footwork
    if (x.dodgeT > 0) return;
    const range = st.range;
    if (fr < 0.25 && x.comboLeft === 0) { safe(() => ch.move(-nx - nz * x.side * 0.6, -nz + nx * x.side * 0.6, 2.0)); if (rng() < dt * 2) x.blockT = 0.6; }
    else if (d > range + 0.3) safe(() => ch.move(nx, nz, d > 2.6 ? 3.4 : 2.2 + st.aggro));
    else if (d < range - 0.35) safe(() => ch.move(-nx, -nz, 1.4));
    else safe(() => ch.move(-nz * x.side, nx * x.side, x.comboLeft > 0 ? 0.4 : 1.0));
    keepIn(x);
  }
  function takedown(x, o) {
    const ch = o.char;
    const dx = ch.position.x - x.char.position.x, dz = ch.position.z - x.char.position.z, l = Math.hypot(dx, dz) || 1;
    _imp.x = dx / l * 90; _imp.y = 70; _imp.z = dz / l * 90;
    const fd = 9;
    o.hp = Math.max(1, o.hp - fd); o.sta = Math.max(0, o.sta - 15);
    x.points += 2; x.landed++;
    safe(() => ch.ragdoll(_imp, 1.1));
    o.getupT = 2.1;
    sound('crash_small', 0.6);
    if (o.player) { const u = real(game.ui) ? game.ui : null; if (u) safe(() => u.subtitle(x.name, 'Çelme!', 1.4)); }
    emit('fight:hit', { bout, attacker: x.i, defender: o.i, damage: fd, blocked: false, takedown: true });
  }
  function corner(i, k) { const s = i ? 1 : -1, h = ring.half * k; return { x: ring.x + s * h, z: ring.z + s * h }; }
  function aiMoveTo(x, p, speed) {
    const ch = x.char, dx = p.x - ch.position.x, dz = p.z - ch.position.z, d = Math.hypot(dx, dz);
    safe(() => (d > 0.3 ? ch.move(dx / d, dz / d, speed) : ch.move(0, 0, 0)));
  }
  function keepIn(x) {
    const ch = x.char, lx = ch.position.x - ring.x, lz = ch.position.z - ring.z, h = ring.half - 0.45;
    if (Math.abs(lx) > h || Math.abs(lz) > h) safe(() => ch.move(-Math.sign(lx) * (Math.abs(lx) > h ? 1 : 0), -Math.sign(lz) * (Math.abs(lz) > h ? 1 : 0), 2.4));
  }

  // ------------------------------------------------------------------ player side
  function dodge(i, side) {
    const x = f[i];
    if (!x || x.down || x.getupT > 0 || x.dodgeCd > 0 || bout.state !== 'fight' || x.sta < 8) return false;
    const o = opp(x), ch = x.char;
    const dx = o.char.position.x - ch.position.x, dz = o.char.position.z - ch.position.z, l = Math.hypot(dx, dz) || 1;
    const s = side || (rng() < 0.5 ? -1 : 1);
    x.dodgeX = (-dz / l * s - dx / l * 0.45) * 6.2; x.dodgeZ = (dx / l * s - dz / l * 0.45) * 6.2;
    x.dodgeT = DODGE_T; x.dodgeCd = DODGE_CD; x.sta -= 10; x.block = false; x.blockT = 0;
    if (!x.player) safe(() => ch.move(x.dodgeX, x.dodgeZ, 6.2));
    return true;
  }
  function fixed(h) {
    for (const x of f) {
      if (x.dodgeT <= 0 || x.down) continue;
      const b = x.char.body;
      if (b && x.player) { b.velocity.x = x.dodgeX; b.velocity.z = x.dodgeZ; b.wakeUp && b.wakeUp(); }
    }
  }

  // ------------------------------------------------------------------ flow
  function setCorners(k) {
    for (const x of f) {
      const c = corner(x.i, k), o = corner(1 - x.i, k);
      safe(() => x.char.teleport(c.x, ring.y + 0.05, c.z, Math.atan2(o.x - c.x, o.z - c.z)));
      safe(() => x.char.move(0, 0, 0));
    }
    if (ref) safe(() => ref.teleport(ring.x + ring.half * 0.7, ring.y + 0.05, ring.z - ring.half * 0.7, -Math.PI / 4));
  }
  function start() {
    prevMods = real(game.combat) ? game.combat.modifiers : null;
    mods = { melee: meleeMods, weapon: weaponMods };
    if (real(game.combat)) game.combat.modifiers = mods;
    offs.push(game.events.on('character:damaged', onDamaged));
    for (const x of f) {
      const ch = x.char;
      if (!x.player) { ch.maxHealth = 5000; ch.health = 5000; ch.invulnerable = false; ch.fightStyle = x.style.fit; ch.fightPower = x.power; }
      const an = ch.anim;
      if (an) { x.prevOverlay = an.overlay || null; x.overlay = guardOverlay(x); an.overlay = x.overlay; }
    }
    setCorners(0.62);
    bout.state = 'intro'; introT = INTRO_T;
    banner(`RAUNT 1`, boxing ? 'Boks kuralları' : 'Kuralsız');
  }
  function finish(winner, method) {
    if (bout.result) return bout.result;
    bout.state = 'over'; overT = 0;
    bout.result = { winner, method, round: bout.round, time: Math.round(roundTime - bout.clock), points: [f[0].points, f[1].points], downs: [f[0].downs, f[1].downs], landed: [f[0].landed, f[1].landed], thrown: [f[0].thrown, f[1].thrown] };
    for (const x of f) { x.block = false; x.comboLeft = 0; safe(() => x.char.move(0, 0, 0)); }
    const w = f[winner];
    if (w && !w.player && !w.down) safe(() => w.char.setPose('cheer'));
    if (ref) safe(() => ref.setPose(null));
    sound(method === 'KO' || method === 'TKO' ? 'mission_passed' : 'objective', 0.7);
    emit('fight:over', { bout, result: bout.result });
    return bout.result;
  }
  function decision() {
    const [a, b] = f;
    const diff = a.points - b.points, hpd = a.hp / a.hpMax - b.hp / b.hpMax;
    if (Math.abs(diff) >= 2) return finish(diff > 0 ? 0 : 1, 'Karar');
    if (Math.abs(hpd) > 0.08) return finish(hpd > 0 ? 0 : 1, 'Karar');
    return finish(-1, 'Berabere');
  }
  function update(dt) {
    if (ended) return;
    bout.time += dt;
    for (const x of f) {
      x.dodgeT = Math.max(0, x.dodgeT - dt); x.dodgeCd = Math.max(0, x.dodgeCd - dt); x.broken = Math.max(0, x.broken - dt);
      if (x.getupT > 0) x.getupT = Math.max(0, x.getupT - dt);
      if (!x.down) x.sta = Math.min(x.staMax, x.sta + x.regen * dt * (x.block ? 0.35 : 1) * (bout.state === 'rest' ? 3 : 1));
      if (x.player) {
        x.block = x.wantBlock && x.broken <= 0 && !x.down && x.getupT <= 0 && bout.state === 'fight' && x.sta > 0;
        if (x.block) x.sta = Math.max(0, x.sta - dt * 2);
        // soft lock-on: Deniz always squares up to the opponent
        if (!x.down && bout.state !== 'over') { const o = opp(x), ch = x.char; safe(() => ch.face(Math.atan2(o.char.position.x - ch.position.x, o.char.position.z - ch.position.z))); }
      }
    }
    if (bout.state === 'intro') { introT -= dt; for (const x of f) if (!x.player) aiTick(x, dt); if (introT <= 0) { bout.state = 'fight'; banner('BAŞLA!'); sound('countdown_go', 0.8); } return; }
    if (bout.state === 'over') { overT += dt; for (const x of f) if (!x.player && !x.down) safe(() => x.char.move(0, 0, 0)); if (overT > 3.2 && !ended) ended = true; return; }
    if (bout.state === 'rest') {
      restLeft -= dt;
      if (restLeft <= 0) { bout.round++; bout.clock = roundTime; bout.state = 'fight'; banner(`RAUNT ${bout.round}`, bout.round === rounds ? 'Son raunt!' : ''); sound('countdown_go', 0.8); emit('fight:round', { bout, round: bout.round }); }
      return;
    }
    if (bout.state === 'down') { countTick(dt); for (const x of f) if (!x.player && !x.down) aiMoveTo(x, corner(x.i, 0.7), 2.2); refereeTick(); return; }
    // fight
    bout.clock -= dt;
    for (const x of f) if (!x.player) aiTick(x, dt);
    refereeTick();
    if (bout.clock <= 0) {
      if (bout.round >= rounds) { decision(); return; }
      bout.state = 'rest'; restLeft = restT;
      for (const x of f) { x.hp = Math.min(x.hpMax, x.hp + x.hpMax * 0.08); x.comboLeft = 0; x.block = false; }
      setCorners(0.62);
      banner('GONG', `${bout.round}. raunt bitti`);
      sound('countdown_beep', 0.9);
    }
  }
  function refereeTick() {
    if (!ref) return;
    const a = f[0].char.position, b = f[1].char.position;
    let tx, tz;
    if (downOf) { const p = downOf.char.position; tx = p.x + 1.1; tz = p.z + 0.4; }
    else {
      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      tx = mx - dz / l * 1.9; tz = mz + dx / l * 1.9;
    }
    const h = ring.half - 0.5;
    tx = clamp(tx, ring.x - h, ring.x + h); tz = clamp(tz, ring.z - h, ring.z + h);
    const dx = tx - ref.position.x, dz = tz - ref.position.z, d = Math.hypot(dx, dz);
    safe(() => (d > 0.4 ? ref.move(dx / d, dz / d, d > 1.5 ? 2.6 : 1.2) : ref.move(0, 0, 0)));
    const m = downOf ? downOf.char.position : { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    safe(() => ref.face(Math.atan2(m.x - ref.position.x, m.z - ref.position.z)));
  }
  function dispose() {
    for (const o of offs) safe(o); offs = [];
    if (real(game.combat) && game.combat.modifiers === mods) game.combat.modifiers = prevMods;
    for (const x of f) {
      const ch = x.char, an = ch && ch.anim;
      if (an && an.overlay === x.overlay) an.overlay = x.prevOverlay;
      safe(() => ch.face(null)); safe(() => ch.move(0, 0, 0));
    }
    ended = true;
  }

  Object.assign(bout, {
    start, update, fixed, dispose, finish,
    setBlock(i, on) { if (f[i]) f[i].wantBlock = !!on; },
    dodge,
    mash(i) { const x = f[i]; if (x && x.down) { x.mash++; return true; } return false; },
    forfeit(i) { if (!bout.result) finish(1 - i, 'Pes'); },
  });
  Object.defineProperty(bout, 'done', { get: () => ended });
  return bout;
}
