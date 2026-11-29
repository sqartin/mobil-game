// kahvehane — tavla and bilek güreşi (arm wrestling) for money in two kahvehanes (system 'kahvehane', game.kahvehane;
// registered after 'streetRaces'): "Üsküdar Kahvehanesi" and "Beşiktaş Kıraathanesi", gameplay/venues.js walk-in places
// (lit sign, map badge 'tavla' from earnIcons.js), room kind 'kahvehane' (gameplay/fightRooms.js). Open 07:00–01:00.
// Inside (spec.spots):
//   tavla1 / tavla2  sit down opposite Emekli Hikmet (easy, 50–500 ₺) or Kumarbaz Necati (sharp, 250–2.500 ₺): pick
//                    the stake, one game of tavla (gameplay/tavla.js rules + AI, board in kahvehaneUI.js). Win = stake
//                    back ×2, mars (opponent bore off nothing) ×3; a mars loss costs one more stake. Giving up = lost.
//   bilek            arm wrestling ladder (BILEK): Çırak Yusuf → Hamal Bekir → Demirci Halil; tap as fast as you can,
//                    your push grows with Kas (fitness). Beat one to unlock the next. Win = stake ×2.
//   ocak             a glass of tea: 5 ₺, +5 health.
// Save 'kahvehane': { tavlaW, tavlaL, mars, bilekW, bilekL, bilek (next unlocked index), earned }.
// API: venues, state, ui (kahvehaneUI), TABLES, BILEK, open (bool: a panel is open), playTavla(tableId, stake) → bool,
//   wrestle(index, stake) → bool (skip the cards: tests), enter(id) → bool, reset()
// Events: 'kahve:result' { game 'tavla'|'bilek', id, stake, payout, won, mars }.
import { createVenues } from './venues.js';
import { registerEarnRooms, proudSign } from './fightRooms.js';
import { registerEarnIcons } from './earnIcons.js';
import { createKahvehaneUI } from './kahvehaneUI.js';
import { lira } from './eventKit.js';

const SLOT = 'kahvehane';
export const KAHVE_SITES = [
  { id: 'kahve_uskudar', name: 'Üsküdar Kahvehanesi', sub: 'Tavla · Bilek güreşi', label: 'Kahvehane · Üsküdar', target: { x: 270, z: -250 } },
  { id: 'kahve_besiktas', name: 'Beşiktaş Kıraathanesi', sub: 'Tavla · Bilek güreşi', label: 'Kahvehane · Beşiktaş', target: { x: -420, z: -40 } },
];
export const TABLES = Object.freeze({
  tavla1: { opp: 'Emekli Hikmet', skill: 0.55, stakes: [50, 100, 250, 500], line: 'Gel evladım, bir el atalım. Ama ağlamak yok.' },
  tavla2: { opp: 'Kumarbaz Necati', skill: 0.88, stakes: [250, 500, 1000, 2500], line: 'Zarlar benden yana bu akşam. Masa senin cebinden.' },
});
export const BILEK = Object.freeze([
  { id: 'yusuf', name: 'Çırak Yusuf', strength: 0.42, stake: 100, line: 'Abi yavaş, kolum daha dün çıktı.' },
  { id: 'bekir', name: 'Hamal Bekir', strength: 0.8, stake: 500, line: 'Bu kol kırk yıldır çuval taşır.' },
  { id: 'halil', name: 'Demirci Halil', strength: 1.05, stake: 1500, line: 'Örsü kaldıran eli kimse yatıramadı.' },
]);
const OPEN = [7, 1];
const real = (s) => !!s && s.isStub !== true;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const fresh = () => ({ tavlaW: 0, tavlaL: 0, mars: 0, bilekW: 0, bilekL: 0, bilek: 0, earned: 0 });
const openAt = (h) => h >= OPEN[0] || h < OPEN[1];
/** Deniz's arm: Kas 0 → 0.8, 100 → 2.0 (bilekUI push multiplier). */
export const armPower = (muscle) => 0.8 + Math.max(0, Math.min(100, num(muscle))) / 100 * 1.2;
/** Tavla payout back to the wallet (stake already taken): win ×2, mars win ×3; a mars loss costs one stake more. */
export function tavlaPayout(stake, won, mars) { return won ? stake * (mars ? 3 : 2) : 0; }

export function createKahvehane(game) {
  let state = fresh(), venues = null, offs = [], promptKey = null, kui = null, seated = null, busy = false;
  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('kahvehane', 'hook', err); return undefined; } };
  const ui = () => (real(game.ui) ? game.ui : null);
  const eui = () => (real(game.jobs) && game.jobs.ui) || null;
  const I = () => (real(game.activities) ? game.activities.interiors : null);
  const P = () => game.player;
  const notify = (t, s) => { const u = ui(); if (u) safe(() => u.notify(t, { seconds: s || 3.5 })); };
  const persist = () => safe(() => game.save.set(SLOT, state));
  function load() {
    const d = safe(() => game.save.get(SLOT, null));
    state = fresh();
    if (d && typeof d === 'object') for (const k of Object.keys(state)) state[k] = Math.max(0, Math.round(num(d[k])));
    state.bilek = Math.min(state.bilek, BILEK.length);
  }
  const hour = () => (real(game.sky) ? num(game.sky.timeOfDay, 12) : 15);
  const rng = { next: () => (game.rng && typeof game.rng.next === 'function' ? game.rng.next() : Math.random()) };
  function inside() { const it = I(); return it && it.inside && it.kind === 'kahvehane' && it.spec && it.spec.spots ? it : null; }

  function setPrompt(text, short) {
    const key = text || null;
    if (key === promptKey) return;
    promptKey = key;
    const u = ui();
    if (u) safe(() => u.prompt(key ? 'interact' : null, key || undefined));
    safe(() => game.input.setPrompt('interact', key ? short || 'Oyna' : null));
  }
  function sit(spot) {
    const it = inside(), p = P();
    if (!it || !p) return;
    const a = it.anchor;
    p.frozen = true;
    safe(() => p.holsterWeapon && p.holsterWeapon());
    if (spot.stand) safe(() => p.teleport(a.x + spot.stand.x, a.y + 0.05, a.z + spot.stand.z, spot.stand.yaw));
    if (spot.view && real(game.cameraRig)) { const v = spot.view; safe(() => game.cameraRig.cinematic({ position: [a.x + v.position[0], a.y + v.position[1], a.z + v.position[2]], lookAt: [a.x + v.lookAt[0], a.y + v.lookAt[1], a.z + v.lookAt[2]], fov: v.fov || 50, blend: 0.5 })); }
    seated = spot.id;
  }
  function stand() {
    const p = P();
    if (seated && real(game.cameraRig)) safe(() => game.cameraRig.endCinematic(0.5));
    seated = null;
    if (p) p.frozen = false;
  }
  async function pick(o) { const eu = eui(); if (!eu) return null; return eu.pick(o); }

  // ------------------------------------------------------------------ tavla
  async function tavlaCard(spot) {
    const t = TABLES[spot.id], money = num(P() && P().money);
    sit(spot);
    busy = true;
    let id = null;
    try { id = await pick({ kicker: 'Tavla · kahvehane', title: t.opp, sub: `"${t.line}" Kazanırsan masadaki para iki katı döner, mars üç katı.`, items: t.stakes.map((s) => ({ id: 's' + s, name: `${lira(s)} masa`, desc: `Kazanırsan ${lira(s * 2)} · mars ${lira(s * 3)}`, meta: '', disabled: money < s })) }); } finally { busy = false; }
    if (!id) { stand(); return false; }
    return playTavla(spot.id, parseInt(id.slice(1), 10) || 0, true);
  }
  async function playTavla(tableId, stake, seatedAlready) {
    const t = TABLES[tableId], p = P();
    if (!t || !kui || kui.isOpen || !p || num(p.money) < stake) return false;
    if (!seatedAlready) { const it = inside(); const sp = it && it.spec.spots.find((s) => s.id === tableId); if (sp) sit(sp); }
    safe(() => p.addMoney(-stake));
    busy = true;
    let res = null;
    try { res = await kui.tavla({ title: `${t.opp} ile tavla`, stake, opp: t.opp.split(' ')[1] || t.opp, skill: t.skill, rng }); } finally { busy = false; }
    const won = res && res.winner === 'p', mars = !!(res && res.mars && res.winner);
    let payout = tavlaPayout(stake, won, mars);
    if (won) { state.tavlaW++; if (mars) state.mars++; } else state.tavlaL++;
    if (payout) safe(() => p.addMoney(payout));
    let extra = 0;
    if (!won && mars) { extra = Math.min(stake, Math.max(0, num(p.money))); if (extra) safe(() => p.addMoney(-extra)); }
    state.earned += payout - stake - extra;
    persist();
    game.events.emit('kahve:result', { game: 'tavla', id: tableId, stake, payout, won, mars });
    stand();
    notify(won ? `Tavlayı kazandın${mars ? ', üstelik mars!' : ''} +${lira(payout)}` : res && res.gaveUp ? `Oyunu bıraktın. ${lira(stake)} masada kaldı.` : `${t.opp} kazandı${mars ? ' — mars oldun, bir masa daha ödedin' : ''}. −${lira(stake + extra)}`, 4);
    return true;
  }

  // ------------------------------------------------------------------ bilek güreşi
  async function bilekCard(spot) {
    sit(spot);
    busy = true;
    const money = num(P() && P().money);
    let id = null;
    try {
      id = await pick({ kicker: 'Bilek güreşi', title: 'Kimle güreşeceksin?', sub: 'Kasın ne kadar güçlüyse kolun o kadar ağır. BAS tuşuna hızlı ve durmadan bas.', items: BILEK.map((b, i) => ({ id: 'b' + i, name: b.name, desc: i > state.bilek ? `Önce ${BILEK[i - 1].name}'i yen` : `"${b.line}"`, meta: `${lira(b.stake)} → ${lira(b.stake * 2)}`, disabled: i > state.bilek || money < b.stake })) });
    } finally { busy = false; }
    if (!id) { stand(); return false; }
    return wrestle(parseInt(id.slice(1), 10) || 0, null, true);
  }
  async function wrestle(i, stake, seatedAlready) {
    const b = BILEK[i], p = P();
    if (!b || !kui || kui.isOpen || !p) return false;
    const s = stake == null ? b.stake : stake;
    if (num(p.money) < s) return false;
    if (!seatedAlready) { const it = inside(); const sp = it && it.spec.spots.find((q) => q.id === 'bilek'); if (sp) sit(sp); }
    safe(() => p.addMoney(-s));
    const f = real(game.fitness) ? game.fitness : null;
    busy = true;
    let res = null;
    try { res = await kui.bilek({ title: `${b.name} ile bilek güreşi`, opp: b.name, stake: s, power: armPower(f && f.body ? f.body.muscle : 6), strength: b.strength }); } finally { busy = false; }
    const won = !!(res && res.won);
    const payout = won ? s * 2 : 0;
    if (payout) safe(() => p.addMoney(payout));
    if (won) { state.bilekW++; if (i >= state.bilek) state.bilek = Math.min(BILEK.length, i + 1); } else state.bilekL++;
    state.earned += payout - s;
    persist();
    game.events.emit('kahve:result', { game: 'bilek', id: b.id, stake: s, payout, won });
    if (won && f && typeof f.addBody === 'function') safe(() => f.addBody('muscle', 0.2, { gym: true }));
    stand();
    notify(won ? `${b.name}'in eli masada! +${lira(payout)}` : `${b.name} kolunu yatırdı. −${lira(s)}`, 3.5);
    return true;
  }
  function tea() {
    const p = P();
    if (!p || num(p.money) < 5) { notify('Bir çaya bile paran yok.'); return; }
    safe(() => p.addMoney(-5));
    safe(() => p.heal(5));
    safe(() => game.audio.play('pickup'));
    notify('Çay geldi, tavşan kanı. Afiyet olsun. (+5 can)', 3);
  }

  const sys = {
    name: 'kahvehane',
    TABLES, BILEK, sites: KAHVE_SITES,
    get state() { return state; },
    get venues() { return venues; },
    get ui() { return kui; },
    get open() { return !!(kui && kui.isOpen); },
    get inside() { return !!inside(); },
    playTavla: (id, stake) => playTavla(id, stake, false),
    wrestle: (i, stake) => wrestle(i, stake, false),
    enter(id) { const p = P(); if (!venues || !venues.byId(id) || !p) return false; if (p.inVehicle) safe(() => p.exitVehicle({ instant: true, silent: true })); return venues.enter(id); },
    reset() { state = fresh(); persist(); },
    init() {
      registerEarnRooms();
      registerEarnIcons();
      load();
      kui = safe(() => createKahvehaneUI(game)) || null;
      venues = createVenues(game, { interiors: I });
      for (const s of KAHVE_SITES) {
        const v = venues.add({ id: s.id, room: 'kahvehane', name: s.name, sub: s.sub, label: s.label, color: 0xc98a3a, signScale: 1.25, badge: 'tavla', blipLabel: `${s.name} · tavla, bilek güreşi`, target: s.target, radius: 300 });
        if (v) v.canEnter = () => { if (openAt(hour())) return true; notify(`${s.name} kapalı. 07:00'de açılır.`, 3); return false; };
      }
      const ev = game.events;
      offs = [
        ev.on('flow:continued', load),
        ev.on('flow:newGame', () => { state = fresh(); persist(); }),
        ev.on('interior:exit', () => { if (kui && kui.isOpen) kui.close(); setPrompt(null); }),
        ev.on('player:wasted', () => { if (kui && kui.isOpen) kui.close(); }),
        ev.on('interior:threat', () => { if (kui && kui.isOpen) kui.close(); }),
      ];
    },
    update(dt) {
      if (venues) { venues.update(dt); for (const v of venues.list) if (v.front) proudSign(v); }
      const it = inside(), p = P();
      if (!it || busy || (kui && kui.isOpen) || game.mode !== 'play' || !p || p.frozen || it.scared) { if (promptKey && !(kui && kui.isOpen)) setPrompt(null); return; }
      const a = it.anchor, pos = p.position;
      let near = null;
      for (const s of it.spec.spots) if (Math.hypot(pos.x - (a.x + s.x), pos.z - (a.z + s.z)) < s.r) { near = s; break; }
      setPrompt(near ? near.label : null, near && near.short);
      if (!near || safe(() => game.input.pressed('interact')) !== true) return;
      setPrompt(null);
      if (near.id === 'ocak') tea();
      else if (near.id === 'bilek') bilekCard(near);
      else if (TABLES[near.id]) tavlaCard(near);
    },
    frameUpdate(realDt) { if (kui) kui.update(realDt); },
    dispose() { for (const o of offs) safe(o); offs = []; if (kui) kui.dispose(); if (venues) venues.dispose(); setPrompt(null); },
  };
  return sys;
}
