// tavla — pure Turkish tavla (backgammon without the doubling cube) rules + a simple AI. No DOM, no game state.
//   Board: 24 points (0..23). Deniz ('p', white, sign +) moves 23 → 0 and bears off from his home 0..5; the opponent
//   ('a', black, sign −) moves 0 → 23 with home 18..23. bar / off counters per side.
//   createTavla() → state { pts: Int8Array(24), bar: { p, a }, off: { p, a }, turn 'p'|'a', dice [d1, d2], left [dice to
//                  play], winner null|'p'|'a', mars (bool: loser bore off nothing → stake ×2), moves (history count) }
//   roll(s, rng)         throws the dice for the side to move (doubles = four moves); returns the dice
//   legalMoves(s)        single moves possible now with s.left: [{ from (-1 = bar), to (-1 / 24 = off), die }] — only
//                        moves that belong to some maximal sequence (play both dice if you can, the larger if only one)
//   applyMove(s, mv)     moves one checker (hits a blot onto the bar), consumes the die; turn passes when no die left
//                        or no legal move; detects the winner
//   aiTurn(s, rng, skill 0..1)   plays the whole roll for the side to move (best sequence by evaluate(), noise by skill)
//   evaluate(s, side)    heuristic: pip lead, blots in reach, made points, prime, home board, borne off
//   pips(s, side), allHome(s, side), canPlay(s)
const N = 24;
const dirOf = (side) => (side === 'p' ? -1 : 1);
const sgn = (side) => (side === 'p' ? 1 : -1);
const other = (side) => (side === 'p' ? 'a' : 'p');

export function createTavla() {
  const pts = new Int8Array(N);
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5;
  pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5;
  return { pts, bar: { p: 0, a: 0 }, off: { p: 0, a: 0 }, turn: 'p', dice: [0, 0], left: [], winner: null, mars: false, moves: 0 };
}
export function clone(s) { return { pts: Int8Array.from(s.pts), bar: { ...s.bar }, off: { ...s.off }, turn: s.turn, dice: s.dice.slice(), left: s.left.slice(), winner: s.winner, mars: s.mars, moves: s.moves }; }

const own = (s, side, i) => (side === 'p' ? s.pts[i] > 0 : s.pts[i] < 0);
const count = (s, side, i) => (side === 'p' ? Math.max(0, s.pts[i]) : Math.max(0, -s.pts[i]));
const foes = (s, side, i) => count(s, other(side), i);
export function allHome(s, side) {
  if (s.bar[side] > 0) return false;
  for (let i = 0; i < N; i++) if (own(s, side, i) && (side === 'p' ? i > 5 : i < 18)) return false;
  return true;
}
export function pips(s, side) {
  let n = s.bar[side] * 25;
  for (let i = 0; i < N; i++) { const c = count(s, side, i); if (c) n += c * (side === 'p' ? i + 1 : N - i); }
  return n;
}

/** All single moves with die d for `side` (ignores the maximal-sequence rule). */
function movesWith(s, side, d) {
  const out = [], dir = dirOf(side);
  if (s.bar[side] > 0) {
    const to = side === 'p' ? N - d : d - 1;
    if (foes(s, side, to) < 2) out.push({ from: -1, to, die: d });
    return out;
  }
  const home = allHome(s, side);
  for (let i = 0; i < N; i++) {
    if (!own(s, side, i)) continue;
    const to = i + dir * d;
    if (to >= 0 && to < N) { if (foes(s, side, to) < 2) out.push({ from: i, to, die: d }); continue; }
    if (!home) continue;
    // bearing off: exact, or a higher die when no checker stands farther from home
    const exact = side === 'p' ? i - d === -1 : i + d === N;
    let farthest = true;
    if (!exact) { for (let j = side === 'p' ? i + 1 : i - 1; side === 'p' ? j <= 5 : j >= 18; j += side === 'p' ? 1 : -1) if (own(s, side, j)) { farthest = false; break; } }
    if (exact || farthest) out.push({ from: i, to: side === 'p' ? -1 : N, die: d });
  }
  return out;
}
function doMove(s, side, mv) {
  const sg = sgn(side);
  if (mv.from === -1) s.bar[side]--; else s.pts[mv.from] -= sg;
  if (mv.to < 0 || mv.to >= N) s.off[side]++;
  else {
    if (foes(s, side, mv.to) === 1) { s.pts[mv.to] = 0; s.bar[other(side)]++; }
    s.pts[mv.to] += sg;
  }
  const k = s.left.indexOf(mv.die); if (k >= 0) s.left.splice(k, 1);
}
/** Every maximal sequence of moves for the remaining dice: [{ seq: [mv…], s: endState }]. */
function sequences(s, side) {
  const res = [], seen = new Set();
  let best = 0;
  const rec = (st, seq) => {
    const dice = [...new Set(st.left)];
    let any = false;
    if (st.off[side] < 15) for (const d of dice) for (const mv of movesWith(st, side, d)) {
      any = true;
      const n = clone(st); doMove(n, side, mv);
      // transpositions (same position, same dice left) only once — but keep the first move distinct for legalMoves
      const key = `${seq.length ? seq[0].from + '>' + seq[0].to + '>' + seq[0].die : mv.from + '>' + mv.to + '>' + mv.die}|${n.pts.join(',')}|${n.bar.p},${n.bar.a},${n.off.p},${n.off.a}|${n.left.join('')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rec(n, seq.concat([mv]));
    }
    if (!any) { if (seq.length > best) { best = seq.length; res.length = 0; } if (seq.length === best) res.push({ seq, s: st }); }
  };
  rec(clone(s), []);
  // only one die playable: it must be the larger one when that is possible
  if (best === 1 && s.left.length === 2 && s.left[0] !== s.left[1]) {
    const hi = Math.max(s.left[0], s.left[1]);
    if (res.some((r) => r.seq[0].die === hi)) return res.filter((r) => r.seq[0].die === hi);
  }
  return res;
}
export function legalMoves(s) {
  if (s.winner || !s.left.length) return [];
  const seqs = sequences(s, s.turn), seen = new Set(), out = [];
  for (const r of seqs) { const mv = r.seq[0]; if (!mv) continue; const k = `${mv.from}>${mv.to}>${mv.die}`; if (!seen.has(k)) { seen.add(k); out.push(mv); } }
  return out;
}
export const canPlay = (s) => legalMoves(s).length > 0;

export function roll(s, rng) {
  const r = () => 1 + Math.floor((rng && typeof rng.next === 'function' ? rng.next() : Math.random()) * 6) % 6;
  const a = r(), b = r();
  s.dice = [a, b];
  s.left = a === b ? [a, a, a, a] : [a, b];
  return s.dice;
}
function endTurn(s) { s.left = []; s.turn = other(s.turn); }
function checkWin(s, side) {
  if (s.off[side] >= 15) { s.winner = side; s.mars = s.off[other(side)] === 0; s.left = []; return true; }
  return false;
}
export function applyMove(s, mv) {
  if (s.winner) return false;
  const legal = legalMoves(s).find((q) => q.from === mv.from && q.to === mv.to && q.die === mv.die)
    || legalMoves(s).find((q) => q.from === mv.from && q.to === mv.to);
  if (!legal) return false;
  const side = s.turn;
  doMove(s, side, legal);
  s.moves++;
  if (checkWin(s, side)) return true;
  if (!s.left.length || !canPlay(s)) endTurn(s);
  return true;
}
/** No legal move after a roll: the turn passes. Returns true when it passed. */
export function passIfStuck(s) { if (!s.winner && s.left.length && !canPlay(s)) { endTurn(s); return true; } return false; }

export function evaluate(s, side) {
  const o = other(side);
  let v = (pips(s, o) - pips(s, side)) * 1.0;
  v += (s.off[side] - s.off[o]) * 6;
  v += (s.bar[o] - s.bar[side]) * 9;
  let prime = 0, run = 0;
  for (let i = 0; i < N; i++) {
    const c = count(s, side, i);
    if (c >= 2) { v += 2.2; run++; prime = Math.max(prime, run); if (side === 'p' ? i <= 5 : i >= 18) v += 2.5; }
    else run = 0;
    if (c === 1) {
      // a blot: how many enemy checkers could hit it (direct shots within 6, plus the bar)
      let shots = s.bar[o] > 0 ? 2 : 0;
      for (let k = 1; k <= 6; k++) { const j = side === 'p' ? i + k : i - k; if (j >= 0 && j < N && count(s, o, j) > 0) shots++; }
      const exposure = side === 'p' ? 24 - i : i + 1;          // how far the enemy has already come
      v -= shots * (1.2 + exposure * 0.06);
    }
  }
  v += prime * prime * 0.6;
  return v;
}

/** Plays the whole current roll for the side to move. skill 0 = noisy beginner … 1 = best of the heuristic. */
export function aiTurn(s, rng, skill = 0.7) {
  if (s.winner || !s.left.length) return [];
  const side = s.turn;
  const r = () => (rng && typeof rng.next === 'function' ? rng.next() : Math.random());
  const seqs = sequences(s, side);
  if (!seqs.length || !seqs[0].seq.length) { endTurn(s); return []; }
  let best = null, bv = -Infinity;
  if (r() < (1 - skill) * 0.6) best = seqs[Math.floor(r() * seqs.length) % seqs.length];      // a careless move
  else for (const q of seqs) {
    const v = evaluate(q.s, side) + (r() - 0.5) * (1 - skill) * 18;
    if (v > bv) { bv = v; best = q; }
  }
  const played = [];
  for (const mv of best.seq) { if (s.winner || s.turn !== side) break; if (applyMove(s, mv)) played.push(mv); }
  if (!s.winner && s.turn === side) endTurn(s);
  return played;
}
