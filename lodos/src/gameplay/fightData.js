// Tables + pure rules of gameplay/fights.js (underground fight club + official boxing night). No state, no DOM.
//
//   LADDERS        { club, boks } → { id, name, venue, rules, rounds, roundTime, rest, opponents: [Opponent] }
//                  Opponent = { id, name, nick, style ('boks'|'kickboks'|'sokak'|'gures'), rating 0..100, fee, purse,
//                               outfit, seed, line (pre-fight taunt) }
//   FIGHT_STYLES   { boks, kickboks, sokak, gures } → AI personality { name, fit (fitnessData STYLES id), range, combo,
//                  block, dodge, aggro, throw (takedown chance) }
//   playerRating(fitness, wins) → 0..100       from Kas / Dayanıklılık, the learned fighting style and ladder wins
//   winChance(a, b) → 0..1                     logistic on the rating gap (10 points ≈ ×2.7 odds)
//   betOdds(p) → decimal odds (stake × odds is returned on a win; house margin ≈ 10 %), 1.10 … 8.00
//   fighterStats(rating, isPlayer, fit) → { hp, sta, regen, power, skill }       bout numbers (fightEngine)
//   BET_STEPS      side-bet amounts offered on the card; SPECTATOR_BETS for NPC-vs-NPC bouts
//   settleBet(stake, odds, won, draw) → payout (₺ back to the wallet: stake × odds on a win, stake on a draw, 0 on a loss)
//   INJURY         { health, bill } — after a lost bout Deniz wakes up hurt (never wasted) and pays the doctor
//   spectatorPair(ladder, rng, exclude?) → [Opponent, Opponent]
export const FIGHT_STYLES = Object.freeze({
  boks: { name: 'Boksör', fit: 'boks', range: 1.15, combo: 4, block: 0.85, dodge: 0.55, aggro: 0.6, throw: 0 },
  kickboks: { name: 'Kick boksçu', fit: 'kickboks', range: 1.45, combo: 3, block: 0.6, dodge: 0.7, aggro: 0.55, throw: 0 },
  sokak: { name: 'Sokak dövüşçüsü', fit: 'sokak', range: 1.0, combo: 3, block: 0.35, dodge: 0.25, aggro: 0.9, throw: 0.05 },
  gures: { name: 'Güreşçi', fit: 'sokak', range: 0.95, combo: 2, block: 0.55, dodge: 0.2, aggro: 0.7, throw: 0.32 },
});

const OUT = (top, topColor, bottomColor, extra = {}) => ({ top, bottom: 'shorts', hat: null, glasses: false, topColor, bottomColor, shoeColor: 0x1a1a1c, ...extra });

export const LADDERS = Object.freeze({
  club: {
    id: 'club', name: 'Kazan Dairesi', venue: 'Demirhane Çay Ocağı', rules: 'Kuralsız · 2 × 90 sn · KO ya da hakem kararı',
    rounds: 2, roundTime: 90, rest: 6, boxing: false,
    opponents: [
      { id: 'celal', name: 'Kasap Celal', nick: 'Kasap', style: 'sokak', rating: 18, fee: 100, purse: 600, seed: 9101, outfit: OUT('tank', 0xe8e2d2, 0x5d5448), line: 'Bu ilk dövüşünse, son dövüşün de olabilir.' },
      { id: 'rifat', name: 'Lastikçi Rıfat', nick: 'Lastikçi', style: 'gures', rating: 28, fee: 200, purse: 1200, seed: 9102, outfit: OUT('tank', 0x2b2d33, 0x7a4a3a), line: 'Yere indirdim mi kalkamazsın.' },
      { id: 'asena', name: 'Asena "Sivrisinek"', nick: 'Sivrisinek', style: 'kickboks', rating: 37, fee: 400, purse: 2200, seed: 9103, female: true, outfit: OUT('tank', 0xb5446e, 0x1d2026), line: 'Beni göremezsin bile.' },
      { id: 'murat', name: 'Haliçli Murat', nick: 'Haliçli', style: 'boks', rating: 46, fee: 700, purse: 3500, seed: 9104, outfit: OUT('tee', 0x2f6f8f, 0x1d2026), line: 'Eldiven yok, mazeret de yok.' },
      { id: 'ziya', name: 'Pehlivan Ziya', nick: 'Pehlivan', style: 'gures', rating: 56, fee: 1000, purse: 5000, seed: 9105, outfit: OUT('tank', 0x3b2a1a, 0x3b2a1a), line: 'Kırkpınar\'da sırtım yere gelmedi.' },
      { id: 'kenan', name: 'Demir Yumruk Kenan', nick: 'Demir Yumruk', style: 'sokak', rating: 65, fee: 1500, purse: 7500, seed: 9106, outfit: OUT('tank', 0x141518, 0x8a1a2b), line: 'Burası benim bodrumum.' },
      { id: 'oktay', name: 'Kara Şimşek Oktay', nick: 'Kara Şimşek', style: 'kickboks', rating: 76, fee: 2500, purse: 12000, seed: 9107, outfit: OUT('tank', 0x0f1012, 0xf4b400), line: 'Kral bir tane. O da benim.' },
    ],
  },
  boks: {
    id: 'boks', name: 'Haliç Boks Gecesi', venue: 'Haliç Spor Arenası', rules: 'Boks kuralları · 3 × 60 sn · tekme yok',
    rounds: 3, roundTime: 60, rest: 8, boxing: true,
    opponents: [
      { id: 'emre', name: 'Emre "Çaylak" Doğan', nick: 'Çaylak', style: 'boks', rating: 24, fee: 150, purse: 1000, seed: 9201, outfit: OUT('tank', 0xf2efe6, 0x1e4fa8), line: 'Hocam beni çok övdü, görelim.' },
      { id: 'tuncay', name: 'Tuncay Sert', nick: 'Sert', style: 'boks', rating: 37, fee: 300, purse: 2000, seed: 9202, outfit: OUT('tank', 0xd62828, 0x0f1012), line: 'Soyadım boşuna değil.' },
      { id: 'bora', name: 'Bora Kılıç', nick: 'Kılıç', style: 'boks', rating: 50, fee: 600, purse: 3500, seed: 9203, outfit: OUT('tank', 0x2e8b57, 0xf2f2ee), line: 'Sol direktim seni yorar.' },
      { id: 'volkan', name: 'Volkan "Balyoz" Er', nick: 'Balyoz', style: 'boks', rating: 63, fee: 1000, purse: 6000, seed: 9204, outfit: OUT('tank', 0x3a3f45, 0xff6a13), line: 'Bir vururum, iki kalkamazsın.' },
      { id: 'kerem', name: 'Şampiyon Kerem Yıldırım', nick: 'Şampiyon', style: 'boks', rating: 78, fee: 1500, purse: 15000, seed: 9205, outfit: OUT('tank', 0xb8862e, 0x8b1a2b), line: 'Boğaz Kemeri on yıldır bende.' },
    ],
  },
});
export const LADDER_IDS = Object.freeze(Object.keys(LADDERS));

export const BET_STEPS = Object.freeze([0, 250, 1000, 2500, 5000]);
export const SPECTATOR_BETS = Object.freeze([100, 500, 1500, 5000]);
export const INJURY = Object.freeze({ health: 22, bill: 150 });
export const MAX_DOWNS = 3;
export const DMG_K = 0.5;             // fight-HP lost per point of combat damage

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const STYLE_BONUS = { temel: 0, boks: 8, kickboks: 10, sokak: 10 };

/** 0..100: muscle and stamina count most, a learned style and ladder wins add a little. */
export function playerRating(fit, wins = 0) {
  const b = fit && fit.body ? fit.body : { muscle: 6, stamina: 15 };
  const style = fit && typeof fit.style === 'string' ? fit.style : 'temel';
  return clamp(12 + num(b.muscle) * 0.36 + num(b.stamina) * 0.24 + (STYLE_BONUS[style] || 0) + Math.min(10, num(wins) * 1.5), 0, 100);
}
export const winChance = (a, b) => 1 / (1 + Math.exp(-(num(a) - num(b)) / 10));
export const betOdds = (p) => clamp(Math.round((0.9 / clamp(num(p, 0.5), 0.01, 0.99)) * 20) / 20, 1.1, 8);
export function settleBet(stake, odds, won, draw) {
  stake = Math.max(0, Math.round(num(stake)));
  if (!stake) return 0;
  if (draw) return stake;
  return won ? Math.round(stake * num(odds, 1)) : 0;
}

/** Bout numbers. Player: Dayanıklılık → stamina pool / regen / chin; damage comes from combat.modifiers (Kas). */
export function fighterStats(rating, isPlayer, fit) {
  if (isPlayer) {
    const b = fit && fit.body ? fit.body : { muscle: 6, stamina: 15, fat: 12 };
    const st = num(b.stamina), fat = num(b.fat);
    return { hp: 100 + st * 0.25 + num(b.muscle) * 0.15, sta: 70 + st * 0.6, regen: 10 + st * 0.12 - fat * 0.04, power: 1, skill: 0.5 };
  }
  const r = clamp(num(rating), 0, 100);
  return { hp: 78 + r * 0.55, sta: 70 + r * 0.6, regen: 9 + r * 0.1, power: 0.45 + r * 0.009, skill: 0.18 + r * 0.0072 };
}

/** Two different opponents of a ladder for an NPC-vs-NPC bout (rng = { next() }). */
export function spectatorPair(ladder, rng, exclude) {
  const L = LADDERS[ladder] || LADDERS.club;
  const pool = L.opponents.filter((o) => !exclude || o.id !== exclude);
  const r = () => (rng && typeof rng.next === 'function' ? rng.next() : Math.random());
  const i = Math.floor(r() * pool.length) % pool.length;
  let j = Math.floor(r() * (pool.length - 1)) % Math.max(1, pool.length - 1);
  if (j >= i) j++;
  return [pool[i], pool[Math.min(j, pool.length - 1)]];
}

/** Ladder entry → the card numbers for the player's next bout. */
export function boutOffer(ladderId, idx, fit, wins) {
  const L = LADDERS[ladderId];
  const o = L && L.opponents[idx];
  if (!o) return null;
  const pr = playerRating(fit, wins), p = winChance(pr, o.rating);
  return { ladder: L, opp: o, index: idx, rating: Math.round(pr), chance: p, odds: betOdds(p), fee: o.fee, purse: o.purse };
}
