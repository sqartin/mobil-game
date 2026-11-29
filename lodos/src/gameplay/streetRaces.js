// streetRaces — racing for money (system 'streetRaces', game.streetRaces; registered after 'stadium').
//   Sokak yarışı   three illegal night meets (21:00–05:00): Otoban Gece Sprinti, Sanayi Turu, Liman Gece Turu. Drive up
//                  to the meet (purple chequered ₺ flag badge 'streetrace', earnIcons.js) in a car, stop, press the event
//                  key → wager card: 500 … 20.000 ₺ (every racer puts in the same stake, the winner takes the pot =
//                  stake × racers), or "Pembe kâğıt" (your car against the rival's tuned car, 1 v 1). Rivals drive tuned
//                  cars (modShop.apply: engine stages, wings, rims, neon) through raceRunner (aiDrivers.race on roads).
//                  Police: a race may be spotted (STREET_DEFS.heat) — when you speed past the patrol it gives you 1–2
//                  stars mid-race (no wanted suppression in street races). Pink slip won → the rival's car is yours:
//                  parked in a free garage slot of an owned home (property.storeVehicle) or next to you; lost → the
//                  rival drives off with yours.
//   Race bets      offerBet(kind 'race'|'stadium', id, startFn) — races.js / stadium.js call it (when present) before a
//                  start: "bet on yourself" card (none / 500 / 1.000 / 2.500 / 5.000 ₺ at odds that shrink with your wins)
//                  settled on 'race:finished' (1st) / 'stadium:finished' (win), lost on a failed / aborted run.
//   Spectator bets "Seyirci bahsi" plate beside the stadium gate: four AI drivers race 3 laps of an oval on the pitch
//                  (eventKit.TrackDriver), you bet on one (odds by skill), watch from the stands (cinematic camera) or
//                  skip to the finish.
// Save 'streetRaces': { wins, losses, earned, slipsWon, slipsLost, betsWon, betsLost, raceWins: { kind: n } }.
// API: list (meets: { id, title, start {x,z}, open }), active, current, pending (open self-bet | null), offerBet,
//   start(id, { stake?, slip? }) → bool (no card: tests), spectate(pick, stake) → bool, skipSpectator(), isNight(),
//   state, debug { lose (bool: the next street race counts as lost), wager(kind, id, stake) (place a self-bet without
//   the card) }
// Events: 'street:result' { id, won, stake, pot, slip, car }, 'bet:settled' { kind, id, stake, payout, won }.
import { runRace } from './raceRunner.js';
import { createPath, createFlags, TrackDriver, lanePoint, fmtTime, lira, groundY } from './eventKit.js';
import { registerEarnIcons } from './earnIcons.js';
import { isLowEnd } from '../core/config.js';

const SLOT = 'streetRaces';
const START_R = 10, OPEN = [21, 5];
export const WAGERS = Object.freeze([500, 1000, 2500, 5000, 10000, 20000]);
export const SELF_BETS = Object.freeze([500, 1000, 2500, 5000]);
const NEON = { blue: 0x2f7bff, red: 0xff2d3a, green: 0x2dff6a, purple: 0xb43dff };
export const STREET_DEFS = [
  { id: 'otoban', title: 'Otoban Gece Sprinti', loop: false, laps: 1, route: [[960, -447], [-1030, -447]], heat: 0.55,
    rivals: [
      { name: 'Gece Kuşu Selim', type: 'super', color: 0x0f1012, skill: 0.74, mods: { engine: 3, spoiler: 'wing', wheel: 'turbin', neon: NEON.blue, exhaust: 'twin', nitro: 3 } },
      { name: 'Turbo Ayla', type: 'sport', color: 0xff4fa3, skill: 0.7, mods: { engine: 2, spoiler: 'lip', wheel: 'yildiz', neon: NEON.purple } },
      { name: 'Hızır Cemal', type: 'muscle', color: 0xd62828, skill: 0.66, mods: { engine: 3, scoop: 'blower', wheel: 'derin', exhaust: 'big' } },
    ] },
  { id: 'sanayi', title: 'Sanayi Turu', loop: true, laps: 2, route: [[-669, 40], [-404, 546], [-760, 594]], heat: 0.35,
    rivals: [
      { name: 'Kaynakçı Tayfun', type: 'muscle', color: 0x3a3f45, skill: 0.66, mods: { engine: 2, scoop: 'scoop', wheel: 'alti', neon: NEON.red } },
      { name: 'Drift Kerim', type: 'sport', color: 0xf4b400, skill: 0.68, mods: { engine: 2, spoiler: 'wing', wheel: 'cok', skirt: 'side' } },
      { name: 'Çırak Onur', type: 'hatch', color: 0x7cd13a, skill: 0.6, mods: { engine: 1, spoiler: 'lip', neon: NEON.green } },
    ] },
  { id: 'liman', title: 'Liman Gece Turu', loop: true, laps: 2, route: [[470, 382], [826, 600], [437, 615]], heat: 0.4,
    rivals: [
      { name: 'Kaptan Rıza Jr.', type: 'akbaba_rs', color: 0x1e4fa8, skill: 0.72, mods: { engine: 2, spoiler: 'wing', wheel: 'turbin', neon: NEON.blue } },
      { name: 'Vinççi Hande', type: 'sport', color: 0xff6a13, skill: 0.68, mods: { engine: 2, wheel: 'yildiz', exhaust: 'twin' } },
      { name: 'Konteyner Ali', type: 'muscle', color: 0x2e8b57, skill: 0.64, mods: { engine: 1, scoop: 'scoop', wheel: 'derin' } },
    ] },
];
const BET_BASE = { car: 2.4, bike: 2.6, boat: 2.2, sekiz: 2.3, derbi: 2.7, motokros: 1.8 };
const SPEC_DRIVERS = [
  { name: 'Kemal "Viraj"', type: 'muscle', color: 0xa8201c, skill: 0.74 },
  { name: 'Asena', type: 'sport', color: 0x1f6fd0, skill: 0.7 },
  { name: 'Tolga Yıldız', type: 'sedan', color: 0xe9b40c, skill: 0.64 },
  { name: 'Berk Usta', type: 'hatch', color: 0x2a8a4a, skill: 0.58 },
];
const real = (s) => !!s && s.isStub !== true;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fresh = () => ({ wins: 0, losses: 0, earned: 0, slipsWon: 0, slipsLost: 0, betsWon: 0, betsLost: 0, raceWins: {} });
const openAt = (h) => h >= OPEN[0] || h < OPEN[1];
/** Self-bet odds: base per event kind, −0.15 per win already on that event (floor 1.3). */
export const selfOdds = (kind, wins) => Math.max(1.3, Math.round(((BET_BASE[kind] || 2.2) - 0.15 * num(wins)) * 20) / 20);
/** Spectator odds from the drivers' skills (softmax-ish share, 10 % margin). */
export function specOdds(drivers) {
  const w = drivers.map((d) => Math.exp((num(d.skill, 0.6) - 0.6) * 14)), s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => clamp(Math.round((0.9 / (x / s)) * 20) / 20, 1.2, 12));
}

export function createStreetRaces(game) {
  let state = fresh(), offs = [], flags = null, blips = [], placed = false, current = null, near = null, shownKey = '', pending = null, spec = null;
  let lose = false, heatNow = false, specShown = '';
  const list = STREET_DEFS.map((d) => ({ id: d.id, title: d.title, start: null, course: null }));
  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('streetRaces', 'hook', err); return undefined; } };
  const U = () => (real(game.ui) ? game.ui : null);
  const eui = () => (real(game.jobs) && game.jobs.ui) || null;
  const notify = (t, s) => { const u = U(); if (u) safe(() => u.notify(t, { seconds: s || 3.5 })); };
  const persist = () => safe(() => game.save.set(SLOT, state));
  function load() {
    const d = safe(() => game.save.get(SLOT, null));
    state = fresh();
    if (d && typeof d === 'object') {
      for (const k of Object.keys(state)) if (k !== 'raceWins') state[k] = Math.max(0, Math.round(num(d[k])));
      if (d.raceWins && typeof d.raceWins === 'object') for (const k of Object.keys(d.raceWins)) state.raceWins[k] = Math.max(0, Math.round(num(d.raceWins[k])));
    }
  }
  const hour = () => (real(game.sky) ? num(game.sky.timeOfDay, 12) : 22);
  const isNight = () => openAt(hour());
  const P = () => game.player;

  // ------------------------------------------------------------------ courses
  function course(d) {
    const nav = game.world && game.world.nav;
    if (!nav || !nav.findPath) return null;
    const line = [];
    const legs = d.loop ? d.route.length : d.route.length - 1;
    for (let i = 0; i < legs; i++) {
      const a = d.route[i], b = d.route[(i + 1) % d.route.length];
      let leg = null;
      try { leg = nav.findPath({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }); } catch (e) { leg = null; }
      if (!leg || leg.length < 2) leg = [{ x: a[0], z: a[1] }, { x: b[0], z: b[1] }];
      for (const p of leg) { const q = line[line.length - 1]; if (!q || Math.hypot(q.x - p.x, q.z - p.z) > 2) line.push({ x: p.x, z: p.z }); }
    }
    if (line.length < 2) return null;
    if (d.loop) { const q = line[line.length - 1]; if (Math.hypot(q.x - line[0].x, q.z - line[0].z) < 6) line.pop(); }
    const path = createPath(line, { loop: d.loop, step: 4 });
    const cps = [], P0 = { x: 0, z: 0, yaw: 0 }, L = path.length, n = Math.max(3, Math.round(L / 130));
    for (let i = 1; i <= n; i++) {
      path.pointAt(d.loop ? (i / n) * L - (i === n ? 0.01 : 0) : (i / n) * L, P0);
      const r = lanePoint(game, P0.x, P0.z, 20);
      cps.push({ x: P0.x, z: P0.z, r: Math.max(8, Math.min(12, num(r && r.width, 10) * 0.6)), yaw: P0.yaw });
    }
    if (d.loop) { const f = cps[cps.length - 1]; f.x = path.x[0]; f.z = path.z[0]; }
    path.pointAt(0, P0);
    const start = { x: P0.x, z: P0.z, yaw: P0.yaw };
    const r0 = lanePoint(game, start.x, start.z, 20), w = num(r0 && r0.width, 9);
    const fx = Math.sin(start.yaw), fz = Math.cos(start.yaw), rx = -fz, rz = fx;
    const cols = w >= 11 ? [Math.max(1.8, w * 0.16), Math.max(4.4, w * 0.36)] : [Math.max(1.6, w * 0.2)];
    const grid = [];
    for (let k = 0; k < 4; k++) { const col = cols[k % cols.length], row = Math.floor(k / cols.length); grid.push({ x: start.x + rx * col - fx * (6 + row * 8), z: start.z + rz * col - fz * (6 + row * 8), yaw: start.yaw }); }
    const flag = { x: start.x + rx * (w / 2 + 1.5), z: start.z + rz * (w / 2 + 1.5), yaw: start.yaw };
    return { checkpoints: cps, grid, path, loop: d.loop, laps: d.laps, start, flag, trigger: { x: grid[0].x, z: grid[0].z }, length: L };
  }
  function place() {
    if (placed || !real(game.world) || !game.world.nav) return;
    placed = true;
    registerEarnIcons();
    if (!flags) flags = safe(() => createFlags(game, 4)) || null;
    const u = U();
    for (const r of list) {
      const d = STREET_DEFS.find((q) => q.id === r.id);
      const c = safe(() => course(d));
      if (!c) continue;
      r.course = c; r.start = c.trigger;
      if (flags) flags.add(c.flag.x, c.flag.z, c.flag.yaw + Math.PI / 2);
      if (u && u.blips) { const b = u.blips.add({ target: { x: c.trigger.x, z: c.trigger.z }, type: 'mission', badge: 'streetrace', label: `Sokak yarışı: ${r.title} (21:00–05:00)`, tag: 'street-race' }); if (b) { b.badge = 'streetrace'; blips.push(b); } }
    }
  }

  // ------------------------------------------------------------------ cards
  const ownCar = (v) => !!v && v.alive !== false && !v.isBoat && !v.isBike && !(v.def && (v.def.kind === 'bike' || v.def.kind === 'boat' || v.def.aircraft)) && v.type !== 'tank' && v.type !== 'otobus' && !v.def?.livery;
  async function pick(o) {
    const eu = eui(); if (!eu) return null;
    const p = P(); if (p) p.frozen = true;
    try { return await eu.pick(o); } finally { if (p) p.frozen = false; }
  }
  async function wagerCard(r) {
    const d = STREET_DEFS.find((q) => q.id === r.id), p = P(), money = num(p && p.money), n = d.rivals.length + 1;
    const slipCar = p && p.vehicle && ownCar(p.vehicle) ? p.vehicle : null;
    const items = WAGERS.map((s) => ({ id: 'w' + s, name: `${lira(s)} koy`, desc: `${n} yarışçı aynı parayı koyar, kazanan ${lira(s * n)} alır`, meta: `Pot ${lira(s * n)}`, disabled: money < s }));
    const sr = d.rivals[0];
    items.push({ id: 'slip', name: `Pembe kâğıt: ${sr.name}`, desc: slipCar ? `Senin ${slipCar.def ? slipCar.def.name : 'araban'} ↔ onun modifiyeli ${vehName(sr.type)}. Kazanan iki arabayı da alır.` : 'Kendi (sivil) arabanla gelmen lazım.', meta: '1 v 1', disabled: !slipCar });
    const id = await pick({ kicker: 'Sokak yarışı · gece', title: r.title, sub: `${d.loop ? d.laps + ' tur' : 'Düz sprint'} · ${(r.course.length / 1000).toFixed(1)} km. Polis görürse peşine düşer.`, items });
    if (!id) return false;
    if (id === 'slip') return start(r.id, { slip: true });
    return start(r.id, { stake: parseInt(id.slice(1), 10) || 0 });
  }
  const vehName = (type) => { const V = game.vehicles; const def = real(V) && V.defs ? V.defs[type] : null; return def && def.name ? def.name : type; };

  // ------------------------------------------------------------------ the race
  function start(id, o = {}) {
    const d = STREET_DEFS.find((q) => q.id === id), r = list.find((q) => q.id === id);
    if (!d || !r || !r.course || current || !real(game.missions) || game.missions.active) return false;
    const p = P();
    if (!p) return false;
    if (real(game.jobs) && game.jobs.active) game.jobs.stop('Yarışa girdin');
    const c = r.course, slip = !!o.slip, stake = slip ? 0 : Math.max(0, Math.round(num(o.stake)));
    lastSlip = slip ? { id: 'street_' + id, car: p.vehicle } : null;          // walking away from a pink slip = the car is gone
    const ok = game.missions.launch({
      id: 'street_' + id, title: d.title, reward: 0, start: null,
      async run(m) {
        current = id;
        m.onCleanup(() => { current = null; });
        const pl = game.player;
        let car = pl.vehicle;
        if (slip && !ownCar(car)) m.fail('Pembe kâğıt için kendi arabanla gelmelisin.');
        if (!slip && num(pl.money) < stake) m.fail('Ortaya koyacak paran yok.');
        if (!car || car.isBoat || car.isBike) {
          car = m.spawnVehicle('sport', c.grid[0], { yaw: c.grid[0].yaw, color: 0xd9d9d4, mode: 'physics' });
          m.seatPlayer(car);
        }
        if (stake) pl.addMoney(-stake);
        m.density(0.35, 0.6);
        await m.fade(1, 0.35);
        const g0 = c.grid[0];
        const tr = m.sys('traffic'); if (tr) { try { tr.clearArea({ x: c.start.x, y: 0, z: c.start.z }, 70, 25); } catch (e) { /* optional */ } }
        car.teleport(g0.x, groundY(game, g0.x, g0.z) + 0.5, g0.z, g0.yaw);
        const cam = m.sys('cameraRig'); if (cam && cam.snap) { try { cam.snap(true); } catch (e) { /* optional */ } }
        const defs = slip ? [d.rivals[0]] : d.rivals.slice(0, isLowEnd(game.quality || {}) ? 3 : 3);
        const rivals = defs.map((q, i) => ({ type: q.type, color: q.color, skill: q.skill, name: q.name, preset: i % 2 ? 'gang_b' : 'gang_a' }));
        // tuned rival cars: runRace spawns them through m.spawnVehicle — wrap it to fit the parts
        const mm = Object.create(m);
        let k = 0;
        const rivalCars = [];
        mm.spawnVehicle = (type, where, oo) => {
          const v = m.spawnVehicle(type, where, oo);
          const q = defs[k++];
          if (q && q.mods && real(game.modShop) && typeof game.modShop.apply === 'function') safe(() => game.modShop.apply(v, { ...q.mods, color: q.color }));
          rivalCars.push(v);
          return v;
        };
        await m.wait(0.3);
        m.fade(0, 0.6);
        // police: a patrol may spot the race; speeding past it gives stars mid-race
        const heat = heatNow || Math.random() < d.heat;
        let heatT = heatNow ? 0.5 : 14 + Math.random() * 20, spotted = false;
        heatNow = false;
        m.every((dt) => {
          if (!heat || spotted) return;
          heatT -= dt;
          if (heatT > 0) return;
          const sp = Math.abs(num(car.speed));
          if (sp < 22) { heatT = 2; return; }
          spotted = true;
          const w = m.sys('wanted');
          if (w) { try { w.setLevel(Math.max(num(w.level), sp > 38 ? 2 : 1)); } catch (e) { /* optional */ } }
          const u = m.sys('ui'); if (u) u.notify('Polis yarışı fark etti! Peşindeler.', { seconds: 3 });
          try { game.audio.play('siren_chirp'); } catch (e) { /* optional */ }
        });
        const res = await runRace(mm, { title: d.title, kind: 'car', checkpoints: c.checkpoints, loop: c.loop, laps: c.laps, grid: c.grid, vehicle: car, rivals, ai: 'nav', path: c.path, maxTime: 420, objective: 'Işıklar sönünce bas!' }, { rings: real(game.races) ? game.races.rings : null, ui: eui() });
        if (lose) { lose = false; res.place = Math.max(2, res.place); }
        const won = res.finished && res.place === 1;
        const n = rivals.length + 1, pot = stake * n;
        let carWon = null;
        if (won) {
          state.wins++; state.raceWins[id] = num(state.raceWins[id]) + 1;
          state.earned += pot - stake;
          if (slip) { state.slipsWon++; const rv = rivalCars[0]; if (rv) carWon = { type: rv.type, color: typeof rv.color === 'number' ? rv.color : defs[0].color, mods: { ...(defs[0].mods || {}), color: defs[0].color }, name: vehName(rv.type) }; }
        } else { state.losses++; if (slip) state.slipsLost++; }
        persist();
        game.events.emit('street:result', { id, won, stake, pot, slip, car: carWon ? carWon.type : null });
        const lines = [['Süre', res.finished ? fmtTime(res.time) : '—'], [slip ? 'Pembe kâğıt' : 'Ortadaki para', slip ? (won ? `${carWon ? carWon.name : 'Araba'} senin` : 'Araban gitti') : lira(pot)]];
        if (spotted) lines.push(['Polis', 'Peşinde!']);
        const eu = eui();
        if (eu) {
          eu.results({ kicker: 'Sokak yarışı', title: d.title, place: res.place, placeText: res.placeText, rows: res.results, lines, prize: won && pot ? lira(pot) : '' }, 8);
          await m.until(() => !eu.resultsOpen, { solve: () => (eu.pilotClose ? eu.pilotClose() : eu.closeResults()) });
        }
        if (won) {
          lastSlip = null;
          if (carWon) pendingCar = carWon;
          m.def.reward = pot;
          return;
        }
        if (slip) slipLost = car;
        m.fail(slip ? `${defs[0].name} arabanı aldı.` : res.finished ? `${res.placeText.charAt(0) + res.placeText.slice(1).toLocaleLowerCase('tr')} oldun. Paran gitti.` : 'Yarışı bitiremedin. Paran gitti.');
      },
    });
    return !!ok;
  }
  let pendingCar = null, slipLost = null;
  function deliverCar(rec) {
    const V = game.vehicles, p = P();
    if (!real(V) || !p) return;
    // a free garage slot of an owned home first
    const pr = real(game.property) ? game.property : null;
    if (pr && Array.isArray(pr.list)) {
      for (const h of pr.list) {
        if (!h.owned || !Array.isArray(h.garages)) continue;
        const g = h.garages.find((q) => !q.rec && !q.vehicle);
        if (!g) continue;
        const v = safe(() => V.spawn(rec.type, { position: [g.x, num(g.y) + 0.05, g.z], yaw: g.yaw, color: rec.color, mode: 'parked' }));
        if (!v) break;
        if (real(game.modShop)) safe(() => game.modShop.apply(v, rec.mods));
        if (safe(() => pr.storeVehicle(v))) { notify(`Kazandığın ${rec.name} ${h.name} garajına çekildi.`, 4.5); return; }
        safe(() => V.despawn(v));
        break;
      }
    }
    const pos = p.position, sp = safe(() => game.world.findSpawn(pos, { kind: 'car', min: 6, max: 40 })) || { x: pos.x + 6, z: pos.z, yaw: 0 };
    const v = safe(() => V.spawn(rec.type, { position: [sp.x, groundY(game, sp.x, sp.z) + 0.6, sp.z], yaw: sp.yaw, color: rec.color, mode: 'parked' }));
    if (!v) return;
    if (real(game.modShop)) safe(() => game.modShop.apply(v, rec.mods));
    if (real(game.traffic) && game.traffic.release) safe(() => game.traffic.release(v));
    const u = U();
    if (u && u.blips) { const b = safe(() => u.blips.add({ target: v, type: 'vehicle', label: `Kazandığın araba: ${rec.name}`, tag: 'street-car' })); if (b) setTimeout(() => safe(() => b.remove()), 90000); }
    notify(`Kazandığın ${rec.name} hemen yanında. Garajın olsaydı oraya çekerdik.`, 4.5);
  }
  function loseCar(v) {
    const p = P();
    if (!v || !p) return;
    if (p.vehicle === v) safe(() => p.exitVehicle({ instant: true, silent: true }));
    const slot = v._propertySlot;
    if (slot) { slot.vehicle = null; slot.rec = null; v._propertySlot = null; }
    safe(() => game.vehicles.despawn(v));
    notify('Rakip anahtarı aldı, arabanla gazladı gitti.', 4);
  }

  // ------------------------------------------------------------------ self-bets on races / stadium events
  async function offerBet(kind, id, startFn) {
    const p = P(), money = num(p && p.money);
    if (money < SELF_BETS[0]) return wager(kind, id, 0, 1, startFn);          // nothing to bet with: start straight away
    let evKind = kind === 'stadium' ? id : 'car';
    if (kind === 'race') { const r = real(game.races) ? game.races.list.find((q) => q.id === id) : null; evKind = r ? r.kind : 'car'; }
    const wins = kind === 'race' ? num(real(game.races) && (game.races.list.find((q) => q.id === id) || {}).wins) : num(real(game.stadium) && game.stadium.records && game.stadium.records[id] && game.stadium.records[id].wins);
    const odds = selfOdds(evKind, wins);
    const what = kind === 'stadium' && id === 'motokros' ? 'madalya alırsan' : kind === 'stadium' && id === 'derbi' ? 'ayakta kalırsan' : 'birinci olursan';
    const items = [{ id: 'b0', name: 'Bahissiz katıl', desc: 'Sadece ödül için', meta: '' }, ...SELF_BETS.map((s) => ({ id: 'b' + s, name: `Kendine ${lira(s)}`, desc: `${what} ${lira(Math.round(s * odds))} alırsın`, meta: `×${odds.toFixed(2)}`, disabled: money < s }))];
    const sel = await pick({ kicker: 'Bahis', title: 'Kendine oyna', sub: `Bahisçi oranı ×${odds.toFixed(2)}. Kaybedersen bahis gider.`, items });
    if (!sel) return false;
    const stake = parseInt(sel.slice(1), 10) || 0;
    return wager(kind, id, stake, odds, startFn);
  }
  function wager(kind, id, stake, odds, startFn) {
    const p = P();
    if (stake > 0 && (!p || num(p.money) < stake)) { notify('Paran yetmiyor.'); return false; }
    if (stake > 0) safe(() => p.addMoney(-stake));
    pending = stake > 0 ? { kind, id, stake, odds: num(odds, selfOdds(kind === 'stadium' ? id : 'car', 0)) } : null;
    const ok = typeof startFn === 'function' ? !!safe(startFn) : true;
    if (!ok && pending) { safe(() => p.addMoney(stake)); pending = null; }
    return ok;
  }
  function settle(won) {
    const b = pending; pending = null;
    if (!b) return;
    const payout = won ? Math.round(b.stake * b.odds) : 0;
    if (payout) safe(() => P().addMoney(payout));
    if (won) state.betsWon++; else state.betsLost++;
    state.earned += payout - b.stake;
    persist();
    notify(won ? `Bahis tuttu! +${lira(payout)}` : `Bahsi kaybettin (−${lira(b.stake)}).`, 3.5);
    game.events.emit('bet:settled', { kind: b.kind, id: b.id, stake: b.stake, payout, won });
  }

  // ------------------------------------------------------------------ spectator race (stadium)
  function stadiumSite() { const s = real(game.stadium) ? game.stadium.site : null; return s && num(s.a) > 0 ? s : null; }
  function SW(s, u, v) { const c = Math.cos(s.yaw), sn = Math.sin(s.yaw); return { x: s.x + u * c + v * sn, z: s.z - u * sn + v * c }; }
  async function specCard() {
    const p = P(), money = num(p && p.money), odds = specOdds(SPEC_DRIVERS);
    const sel = await pick({ kicker: 'Seyirci bahsi · Kadıköy Stadyumu', title: 'Oval Kupası', sub: 'Dört pilot, üç tur. Kime yatırıyorsun?', items: SPEC_DRIVERS.map((d, i) => ({ id: 'd' + i, name: d.name, desc: `${vehName(d.type)} · beceri %${Math.round(d.skill * 100)}`, meta: `×${odds[i].toFixed(2)}` })) });
    if (!sel) return false;
    const i = parseInt(sel.slice(1), 10) || 0;
    const st = await pick({ kicker: 'Seyirci bahsi', title: 'Ne kadar?', sub: `${SPEC_DRIVERS[i].name} kazanırsa ×${odds[i].toFixed(2)}.`, items: SELF_BETS.map((s) => ({ id: 's' + s, name: lira(s), desc: `Kazanırsan ${lira(Math.round(s * odds[i]))}`, meta: '', disabled: money < s })) });
    if (!st) return false;
    return spectate(i, parseInt(st.slice(1), 10) || 0);
  }
  function spectate(pickI, stake) {
    const s = stadiumSite(), p = P();
    if (!s || !p || current || spec || !real(game.missions) || game.missions.active || (real(game.stadium) && game.stadium.active)) return false;
    if (num(p.money) < stake) { notify('Paran yetmiyor.'); return false; }
    const odds = specOdds(SPEC_DRIVERS);
    const ok = game.missions.launch({
      id: 'stadium_bet', title: 'Oval Kupası', reward: 0, start: null,
      async run(m) {
        current = 'stadium_bet';
        m.onCleanup(() => { current = null; spec = null; const eu = eui(); if (eu) eu.release('street-spec'); });
        p.addMoney(-stake);
        m.wanted.suppress(true);
        await m.fade(1, 0.4);
        if (p.inVehicle) p.exitVehicle({ instant: true, silent: true });
        m.freeze(true);
        const a = s.a * 0.78, b = s.b * 0.72, pts = [];
        for (let i = 0; i < 36; i++) { const t = (i / 36) * Math.PI * 2; pts.push(SW(s, Math.cos(t) * a, Math.sin(t) * b)); }
        const path = createPath(pts, { loop: true, step: 3 });
        const cars = [], grid = [];
        for (let i = 0; i < SPEC_DRIVERS.length; i++) {
          const P0 = { x: 0, z: 0, yaw: 0 };
          path.pointAt(path.length - 6 - Math.floor(i / 2) * 8, P0);
          const side = i % 2 ? 2.2 : -2.2;
          const x = P0.x - Math.cos(P0.yaw) * side, z = P0.z + Math.sin(P0.yaw) * side;
          const dd = SPEC_DRIVERS[i];
          const v = m.spawnVehicle(dd.type, { x, z, yaw: P0.yaw }, { yaw: P0.yaw, color: dd.color, mode: 'physics' });
          v.teleport(x, num(s.y) + 0.5, z, P0.yaw);
          const n = m.spawnNpc({ preset: i % 2 ? 'gang_b' : 'civilian', team: 'civilian', at: { x: x + 2.5, z, yaw: P0.yaw } });
          if (n && n.character) { try { n.character.enterVehicle(v, 0); } catch (e) { /* stand-in */ } }
          v.engineOn = true;
          grid.push(v);
          cars.push({ v, d: dd, i, drv: null, lap: -1, last: -1, prog: 0, done: false, time: 0 });          // grid behind the line: lap 0 starts on crossing it
        }
        for (const c of cars) c.drv = new TrackDriver(c.v, path, { skill: c.d.skill, laneOffset: ((c.i % 3) - 1) * 1.4, others: grid });
        const cam = m.sys('cameraRig');
        const camAt = SW(s, -s.a * 0.2, -(s.B - 4)), look = SW(s, 0, 0);
        if (cam) { try { cam.cinematic({ position: [camAt.x, num(s.y) + 16, camAt.z], lookAt: [look.x, num(s.y), look.z], fov: 62, blend: 0 }); } catch (e) { /* optional */ } }
        m.onCleanup(() => { const c2 = game.cameraRig; if (c2 && c2.endCinematic) { try { c2.endCinematic(0.4); } catch (e) { /* optional */ } } });
        await m.wait(0.3);
        m.fade(0, 0.6);
        for (let k = 3; k >= 1; k--) { const u = m.sys('ui'); if (u) u.banner({ kind: 'info', title: String(k), seconds: 0.8 }); try { game.audio.play('countdown_beep'); } catch (e) { /* optional */ } await m.wait(1); }
        { const u = m.sys('ui'); if (u) u.banner({ kind: 'info', title: 'BAŞLA!', seconds: 1 }); }
        for (const c of cars) c.drv.start();
        const LAPS = 3, total = path.length * LAPS;
        let time = 0, hudT = 0, finished = false, skipped = false;
        const order = [];
        spec = { cars, skip: () => { skipped = true; } };
        const eu = eui();
        if (eu) eu.claim('street-spec', { text: 'Sonucu gör', sub: `Bahsin: ${SPEC_DRIVERS[pickI].name} · ${lira(stake)}`, icon: 'flag', prio: 6, onPress: () => { skipped = true; } });
        const off = m.every((dt) => {
          time += dt;
          for (const c of cars) {
            if (c.done) continue;
            c.drv.update(dt);
            const idx = path.nearest(c.v.position.x, c.v.position.z, c.last);
            const sNow = path.cum ? path.cum[idx] : idx * 3;
            const prev = c.last >= 0 && path.cum ? path.cum[c.last] : 0;
            if (prev - sNow > path.length * 0.5) c.lap++;
            c.last = idx;
            c.prog = c.lap * path.length + sNow;
            if (c.prog >= total) { c.done = true; c.time = time; order.push(c); c.drv.stop(); }
          }
          hudT -= dt;
          if (hudT <= 0 && eu) {
            hudT = 0.25;
            const mine = cars[pickI];
            let place = 1; for (const c of cars) if (c !== mine && (c.done ? 1e9 - c.time : c.prog) > (mine.done ? 1e9 - mine.time : mine.prog)) place++;
            eu.race({ label: `Bahsin: ${mine.d.name}`, place, total: cars.length, lap: Math.max(1, Math.min(LAPS, mine.lap + 1)), laps: LAPS, timeText: fmtTime(time), bestText: '' });
          }
          if (order.length >= 1 && (order.length === cars.length || time > 240)) finished = true;
          if (skipped && !finished) {
            // the rest by the numbers: current progress + skill
            const rest = cars.filter((c) => !c.done).map((c) => ({ c, score: c.prog / Math.max(1, total) + c.d.skill * 0.6 + Math.random() * 0.35 }));
            rest.sort((x, y) => y.score - x.score);
            for (const q of rest) { q.c.done = true; q.c.time = time + 1; order.push(q.c); }
            finished = true;
          }
        });
        await m.until(() => finished, { solve: () => { skipped = true; } });
        off();
        if (eu) { eu.race(null); eu.release('street-spec'); }
        for (const c of cars) if (c.drv) c.drv.stop();
        for (const c of cars) if (!order.includes(c)) order.push(c);
        const win = order[0], won = win.i === pickI, payout = won ? Math.round(stake * odds[pickI]) : 0;
        if (payout) p.addMoney(payout);
        if (won) state.betsWon++; else state.betsLost++;
        state.earned += payout - stake;
        persist();
        game.events.emit('bet:settled', { kind: 'spectator', id: 'oval', stake, payout, won, winner: win.i });
        if (eu) {
          eu.results({ kicker: 'Seyirci bahsi', title: 'Oval Kupası', bigText: won ? 'BAHİS TUTTU' : 'BAHİS YATTI', lost: !won, placeText: `${win.d.name} kazandı`, rows: order.map((c, i) => ({ pos: i + 1, name: c.d.name + (c.i === pickI ? ' (bahsin)' : ''), you: c.i === pickI, time: i === 0 ? fmtTime(c.time) : '+' + fmtTime(Math.max(0, c.time - order[0].time)) })), lines: [['Bahis', lira(stake)], ['Oran', `×${odds[pickI].toFixed(2)}`]], prize: payout ? lira(payout) : '' }, 8);
          await m.until(() => !eu.resultsOpen, { solve: () => (eu.pilotClose ? eu.pilotClose() : eu.closeResults()) });
        }
        await m.fade(1, 0.4);
        m.freeze(false);
        const e = game.stadium && game.stadium.entrance;
        if (e) p.teleport(e.x, groundY(game, e.x, e.z), e.z, e.yaw);
        m.fade(0, 0.5);
      },
    });
    return !!ok;
  }

  // ------------------------------------------------------------------ hooks
  function init() {
    load();
    registerEarnIcons();
    const ev = game.events;
    offs = [
      ev.on('flow:newGame', () => { state = fresh(); persist(); pending = null; }),
      ev.on('flow:continued', load),
      ev.on('race:finished', (e) => { if (pending && pending.kind === 'race' && e && e.id === pending.id) settle(e.place === 1); }),
      ev.on('stadium:finished', (e) => { if (pending && pending.kind === 'stadium' && e && e.id === pending.id) settle(!!e.win); }),
      ev.on('mission:failed', (e) => { if (pending && e && (e.id === 'race_' + pending.id || e.id === 'stadium_' + pending.id)) settle(false); }),
      ev.on('mission:aborted', (e) => {
        if (pending && e && (e.id === 'race_' + pending.id || e.id === 'stadium_' + pending.id)) settle(false);
        if (e && typeof e.id === 'string' && e.id.startsWith('street_') && lastSlip && lastSlip.id === e.id) { slipLost = lastSlip.car; }
      }),
      ev.on('mission:started', (e) => { if (e && lastSlip && e.id !== lastSlip.id) lastSlip = null; }),
    ];
  }
  let lastSlip = null, tick = 0;
  function update(dt) {
    if (!placed) { tick -= dt; if (tick <= 0) { tick = 2; safe(place); } }
    if (!current) {
      if (pendingCar) { const c = pendingCar; pendingCar = null; safe(() => deliverCar(c)); }
      if (slipLost) { const v = slipLost; slipLost = null; lastSlip = null; safe(() => loseCar(v)); }
    }
    const p = P(), eu = eui();
    if (!eu || !p || !p.position) return;
    // street meets
    near = null;
    const busy = (real(game.missions) && game.missions.active) || (real(game.stadium) && game.stadium.active) || (real(game.races) && game.races.active);
    if (!current && game.mode === 'play' && p.alive !== false && p.inVehicle) {
      for (const r of list) if (r.start && Math.hypot(p.position.x - r.start.x, p.position.z - r.start.z) < START_R && Math.abs(num(p.vehicle && p.vehicle.speed)) < 5) { near = r; break; }
    }
    const night = isNight();
    const key = near ? `${near.id}|${busy}|${night}` : '';
    if (key !== shownKey) {
      shownKey = key;
      if (near) {
        const r = near;
        eu.claim('street', { text: 'Sokak yarışı', sub: busy ? `${r.title} · önce görevi bitir` : night ? `${r.title} · ${lira(WAGERS[0])}–${lira(WAGERS[WAGERS.length - 1])} · pembe kâğıt` : `${r.title} · gece 21:00'de`, icon: 'flag', prio: 5, onPress: () => {
          if (real(game.missions) && game.missions.active) { notify('Görev sürerken yarışa katılamazsın.'); return; }
          if (!isNight()) { notify('Burada yarışlar gece olur. 21:00 ile 05:00 arası gel.'); return; }
          if (real(game.wanted) && num(game.wanted.level) > 0) { notify('Peşinde polis varken kimse yarışmaz. Önce polisi atlat.'); return; }
          wagerCard(r);
        } });
      } else eu.release('street');
    }
    if (flags) flags.setVisible(!current);
    // spectator bets beside the stadium gate
    const e = real(game.stadium) ? game.stadium.entrance : null;
    let sk = '';
    if (e && !current && !busy && game.mode === 'play' && !p.inVehicle) {
      const sx = e.x + Math.cos(e.yaw) * 4.5, sz = e.z - Math.sin(e.yaw) * 4.5;
      if (Math.hypot(p.position.x - sx, p.position.z - sz) < 2.6) sk = 'spec';
    }
    if (sk !== specShown) {
      specShown = sk;
      if (sk) eu.claim('street-bet', { text: 'Seyirci bahsi', sub: 'Oval Kupası · 4 pilot · bahis 500 ₺\'den', icon: 'ticket', prio: 5, onPress: () => specCard() });
      else eu.release('street-bet');
    }
  }

  return {
    name: 'streetRaces',
    init, update,
    list, DEFS: STREET_DEFS, WAGERS,
    get state() { return state; },
    get active() { return !!current; },
    get current() { return current; },
    get pending() { return pending; },
    get spectator() { return spec; },
    isNight, offerBet, start, spectate, specCard, wagerCard: (id) => { const r = list.find((q) => q.id === id); return r ? wagerCard(r) : false; },
    skipSpectator() { if (spec) { spec.skip(); return true; } return false; },
    specPoint() { const e = real(game.stadium) ? game.stadium.entrance : null; return e ? { x: e.x + Math.cos(e.yaw) * 4.5, z: e.z - Math.sin(e.yaw) * 4.5 } : null; },
    debug: {
      set lose(v) { lose = !!v; }, get lose() { return lose; },
      set heat(v) { heatNow = !!v; }, get heat() { return heatNow; },
      wager(kind, id, stake, startFn) { const evKind = kind === 'stadium' ? id : ((real(game.races) && (game.races.list.find((q) => q.id === id) || {}).kind) || 'car'); return wager(kind, id, stake, selfOdds(evKind, 0), startFn); },
    },
    reset() { state = fresh(); persist(); },
    dispose() { for (const o of offs) safe(o); offs = []; for (const b of blips) safe(() => b.remove()); blips.length = 0; if (flags) flags.dispose(); const eu = eui(); if (eu) { eu.release('street'); eu.release('street-bet'); } },
  };
}
