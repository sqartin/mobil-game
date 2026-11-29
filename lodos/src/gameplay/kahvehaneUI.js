// kahvehaneUI — DOM panels of gameplay/kahvehane.js: the tavla board and the bilek güreşi (arm wrestling) meter.
// Own layer #earn-layer (z 28, like the casino panels: above the touch layer, below #menu-layer). Opening sets the
// input context 'menu'; Backspace / the × button / app:back closes (a running game counts as given up).
//   createKahvehaneUI(game) → {
//     tavla(o) → Promise<{ winner 'p'|'a'|null (gave up), mars }>   o = { title, sub, stake, opp, skill, rng, onTurn? }
//       board on a canvas: tap "Zar at", tap one of your checkers (gold ring = can move) then a green target (one
//       target → it moves at once); bar / bear-off tray work the same. The opponent's moves animate one by one.
//     bilek(o) → Promise<{ won: bool }>                             o = { title, sub, opp, power, strength (opponent) }
//       tap BAS! (or Space / alternate A, D) as fast as you can; the meter tips toward the stronger arm.
//     isOpen, kind ('tavla'|'bilek'|null), close(), update(realDt), dispose(),
//     game (the live tavla state while open), tap() (bilek push), auto(on) (tavla: Deniz's moves by the AI — tests) }
import { injectCSS } from '../ui/theme.js';
import { createTavla, roll, legalMoves, applyMove, passIfStuck, aiTurn, pips } from './tavla.js';

const lira = (n) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₺`;
const CSS = `
#earn-layer { position: absolute; inset: 0; z-index: 28; pointer-events: none; }
.ek-root { position: absolute; inset: 0; pointer-events: auto; display: flex; align-items: stretch; justify-content: center; touch-action: none;
  padding: calc(var(--safe-t) + 6px) calc(var(--safe-r) + 8px) calc(var(--safe-b) + 6px) calc(var(--safe-l) + 8px);
  background: radial-gradient(ellipse at 50% 30%, rgba(40, 24, 8, 0.5), rgba(6, 7, 10, 0.86)); font-family: var(--font-body); color: var(--text); animation: ek-in .22s var(--ease) both; }
.ek-panel { position: relative; flex: 1 1 auto; max-width: 980px; display: flex; flex-direction: column; min-height: 0; background: linear-gradient(180deg, #17120d, #0d0b09);
  border: 1px solid rgba(201, 138, 58, 0.35); border-top: 2px solid #c98a3a; border-radius: var(--radius); box-shadow: var(--shadow); }
.ek-head { flex: none; display: flex; align-items: center; gap: 10px; padding: 6px 10px; border-bottom: 1px solid var(--line); }
.ek-title { flex: 1 1 auto; min-width: 0; }
.ek-kick { font-family: var(--font-display); font-weight: 600; font-size: 11px; letter-spacing: .3em; text-transform: uppercase; color: #c98a3a; }
.ek-name { font-family: var(--font-display); font-weight: 700; font-size: clamp(18px, 4.4vmin, 28px); line-height: .95; letter-spacing: .05em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ek-wallet { text-align: right; font-family: var(--font-display); font-weight: 700; font-size: clamp(15px, 3.6vmin, 22px); color: var(--money); font-variant-numeric: tabular-nums; line-height: 1; }
.ek-wallet small { display: block; font-family: var(--font-body); font-weight: 500; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-bottom: 2px; }
.ek-x { appearance: none; width: 44px; height: 44px; flex: none; border: 1px solid rgba(236, 229, 216, 0.3); background: rgba(236, 229, 216, 0.06); color: var(--text); font: 700 22px var(--font-display); border-radius: var(--radius); cursor: pointer; }
.ek-body { flex: 1 1 auto; min-height: 0; display: flex; gap: 10px; padding: 8px 10px; }
.ek-board { flex: 1 1 auto; min-width: 0; position: relative; }
.ek-board canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
.ek-side { flex: 0 0 clamp(130px, 24vw, 210px); display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.ek-msg { font-family: var(--font-display); font-weight: 600; font-size: clamp(13px, 3vmin, 16px); letter-spacing: .04em; line-height: 1.25; min-height: 3.6em; color: var(--text); }
.ek-msg b { color: #e2a640; }
.ek-dice { display: flex; gap: 8px; min-height: 46px; }
.ek-die { width: 42px; height: 42px; border-radius: 7px; background: #f4efe2; color: #17120d; font: 800 24px var(--font-display); display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(0,0,0,.5); }
.ek-die.used { opacity: .3; }
.ek-die.ai { background: #2a1a10; color: #f4efe2; box-shadow: inset 0 0 0 1px #c98a3a; }
.ek-btn { appearance: none; min-height: 46px; border: 0; border-radius: var(--radius); background: #c98a3a; color: #17120d; font: 800 16px var(--font-display); letter-spacing: .12em; text-transform: uppercase; cursor: pointer; touch-action: manipulation; }
.ek-btn.sec { background: rgba(236,229,216,.08); color: var(--text); box-shadow: inset 0 0 0 1px var(--line); font-size: 13px; min-height: 38px; }
.ek-btn:disabled { opacity: .35; }
.ek-stat { font-size: 11px; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); line-height: 1.5; }
.ek-arm { flex: 1 1 auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; }
.ek-meter { position: relative; width: min(90%, 640px); height: 34px; border-radius: 17px; background: linear-gradient(90deg, #8a1a14 0%, #3a2414 48%, #3a2414 52%, #2e8b57 100%); box-shadow: inset 0 0 0 2px rgba(236,229,216,.25); }
.ek-meter i { position: absolute; top: -8px; width: 16px; height: 50px; margin-left: -8px; border-radius: 6px; background: #f4efe2; box-shadow: 0 0 12px rgba(255,220,160,.8); left: 50%; }
.ek-meter span { position: absolute; top: 42px; font: 700 12px var(--font-display); letter-spacing: .14em; text-transform: uppercase; color: var(--muted); }
.ek-push { width: min(46vmin, 220px); height: min(46vmin, 220px); border-radius: 50%; border: 0; background: radial-gradient(circle at 50% 40%, #e2a640, #9a6a20); color: #17120d; font: 800 clamp(26px, 7vmin, 40px) var(--font-display); letter-spacing: .1em; cursor: pointer; touch-action: none; box-shadow: 0 6px 24px rgba(0,0,0,.5); }
.ek-push.tap { transform: scale(.94); }
.ek-time { font: 700 20px var(--font-display); font-variant-numeric: tabular-nums; }
@keyframes ek-in { from { opacity: 0; } to { opacity: 1; } }
@media (max-height: 430px) { .ek-die { width: 34px; height: 34px; font-size: 20px; } .ek-btn { min-height: 40px; font-size: 14px; } .ek-push { width: 38vmin; height: 38vmin; } }
`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function createKahvehaneUI(game) {
  let layer = null, root = null, kind = null, done = null, prevCtx = null;
  let T = null, tv = null, ab = null;          // tavla run / bilek run
  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('kahvehane', 'ui', err); return undefined; } };
  const sfx = (n) => safe(() => game.audio.play(n));
  const money = () => Math.round(Number(game.player && game.player.money) || 0);

  function shell(kick, title) {
    injectCSS('lodos-kahvehane', CSS);
    const ui = game.uiRoot || document.getElementById('ui-root') || document.body;
    layer = ui.querySelector('#earn-layer');
    if (!layer) { layer = el('div'); layer.id = 'earn-layer'; ui.appendChild(layer); }
    root = el('div', 'ek-root');
    const panel = el('div', 'ek-panel'), head = el('div', 'ek-head'), tt = el('div', 'ek-title');
    tt.append(el('div', 'ek-kick', kick), el('div', 'ek-name', title));
    const wal = el('div', 'ek-wallet'); wal.innerHTML = `<small>Cüzdan</small><span>${lira(money())}</span>`;
    const x = el('button', 'ek-x', '×'); x.setAttribute('aria-label', 'Kapat');
    x.addEventListener('click', () => close());
    head.append(tt, wal, x);
    const body = el('div', 'ek-body');
    panel.append(head, body); root.appendChild(panel); layer.appendChild(root);
    const input = game.input;
    prevCtx = input && typeof input.context === 'string' && input.context !== 'menu' ? input.context : null;
    safe(() => input.setContext('menu'));
    sfx('ui_confirm');
    return { body, wallet: wal.querySelector('span') };
  }
  function finish(res) {
    const d = done; done = null;
    if (root) { const r = root; root = null; r.remove(); }
    T = null; tv = null; ab = null; kind = null;
    const input = game.input;
    const menus = game.ui && game.ui.menus && game.ui.menus.isOpen === true;
    if (!menus && game.mode === 'play') safe(() => input.setContext(prevCtx || 'foot'));
    prevCtx = null;
    if (d) d(res);
  }
  function close() {
    if (!root) return;
    sfx('ui_back');
    if (kind === 'tavla') finish({ winner: tv && tv.s.winner ? tv.s.winner : null, mars: !!(tv && tv.s.mars), gaveUp: !(tv && tv.s.winner) });
    else finish({ won: !!(ab && ab.won === true), gaveUp: !(ab && ab.result) });
  }

  // ------------------------------------------------------------------ tavla
  function tavla(o) {
    if (root) return Promise.resolve({ winner: null });
    kind = 'tavla';
    const { body, wallet } = shell(`Tavla · masa ${lira(o.stake)}`, o.title || 'Tavla');
    const board = el('div', 'ek-board'), cv = el('canvas'), side = el('div', 'ek-side');
    board.appendChild(cv);
    const msg = el('div', 'ek-msg'), dice = el('div', 'ek-dice'), rollB = el('button', 'ek-btn', 'Zar at'), stat = el('div', 'ek-stat');
    const quit = el('button', 'ek-btn sec', 'Pes et');
    side.append(msg, dice, rollB, stat, quit);
    body.append(board, side);
    const s = createTavla();
    // who starts: one die each
    const rng = o.rng || { next: Math.random };
    s.turn = rng.next() < 0.5 ? 'p' : 'a';
    tv = { s, o, sel: null, aiT: 0, aiQ: [], auto: false, phase: s.turn === 'p' ? 'roll' : 'ai-roll', cv, msg, dice, rollB, stat, wallet, dirty: true };
    setMsg(s.turn === 'p' ? `Sen başlıyorsun. <b>Zar at.</b>` : `${o.opp} başlıyor.`);
    rollB.addEventListener('click', () => doRoll());
    quit.addEventListener('click', () => close());
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(e); });
    return new Promise((r) => { done = r; });
  }
  const setMsg = (h) => { if (tv) tv.msg.innerHTML = h; };
  function doRoll() {
    if (!tv || tv.phase !== 'roll') return;
    roll(tv.s, tv.o.rng);
    sfx('ui_click');
    tv.sel = null; tv.dirty = true;
    if (passIfStuck(tv.s)) { setMsg(`${tv.s.dice[0]}–${tv.s.dice[1]}: oynayacak taş yok. Sıra ${tv.o.opp}'de.`); tv.phase = 'ai-roll'; tv.aiT = 1.1; return; }
    tv.phase = 'move';
    setMsg(`<b>${tv.s.dice[0]}–${tv.s.dice[1]}</b>${tv.s.dice[0] === tv.s.dice[1] ? ' (çift!)' : ''}. Altın halkalı taşlardan birine dokun.`);
  }
  function playerMove(mv) {
    const s = tv.s;
    applyMove(s, mv);
    sfx('ui_click');
    tv.sel = null; tv.dirty = true;
    if (s.winner) return over();
    if (s.turn !== 'p') { tv.phase = 'ai-roll'; tv.aiT = 0.8; setMsg(`Sıra ${tv.o.opp}'de.`); }
  }
  function over() {
    const s = tv.s, w = s.winner === 'p';
    tv.phase = 'over'; tv.dirty = true;
    setMsg(w ? `<b>Kazandın${s.mars ? ' — MARS!' : ''}</b>` : `${tv.o.opp} kazandı${s.mars ? ' — mars oldun' : ''}.`);
    sfx(w ? 'mission_passed' : 'mission_failed');
    tv.rollB.textContent = 'Kalk'; tv.rollB.disabled = false;
    tv.rollB.onclick = () => finish({ winner: s.winner, mars: s.mars });
    tv.endT = 3.5;
  }
  // board geometry (CSS px of the canvas)
  function geom() {
    const r = tv.cv.getBoundingClientRect(), W = r.width, H = r.height;
    const tray = Math.max(24, W * 0.07), bar = Math.max(18, W * 0.05), pad = 6;
    const pw = (W - tray - bar - pad * 2) / 12;
    return { r, W, H, tray, bar, pad, pw, ph: H * 0.42 };
  }
  function pointRect(i, g) {
    // bottom row: 0 (right) … 11 (left); top row: 12 (left) … 23 (right); bar between columns 5 and 6 (from the right)
    const bottom = i < 12, k = bottom ? 11 - i : i - 12;       // column from the left
    const x = g.pad + k * g.pw + (k >= 6 ? g.bar : 0);
    return { x, y: bottom ? g.H - g.pad - g.ph : g.pad, w: g.pw, h: g.ph, bottom };
  }
  function onTap(e) {
    if (!tv || tv.phase !== 'move') return;
    const g = geom(), x = e.clientX - g.r.left, y = e.clientY - g.r.top;
    let hit = null;
    if (x > g.W - g.tray - g.pad) hit = 'off';
    else if (x > g.pad + 6 * g.pw && x < g.pad + 6 * g.pw + g.bar) hit = 'bar';
    else for (let i = 0; i < 24; i++) { const q = pointRect(i, g); if (x >= q.x && x < q.x + q.w && (q.bottom ? y > g.H / 2 : y < g.H / 2)) { hit = i; break; } }
    if (hit === null) return;
    const legal = legalMoves(tv.s);
    if (tv.sel !== null) {
      const to = hit === 'off' ? -1 : hit;
      const mv = legal.find((m) => m.from === tv.sel && (m.to === to || (to === -1 && m.to < 0)));
      if (mv) { playerMove(mv); return; }
    }
    const from = hit === 'bar' ? -1 : hit;
    const mine = legal.filter((m) => m.from === from);
    if (!mine.length) { tv.sel = null; tv.dirty = true; return; }
    const targets = [...new Set(mine.map((m) => m.to))];
    if (targets.length === 1) { playerMove(mine.sort((a, b) => b.die - a.die)[0]); return; }
    tv.sel = from; tv.dirty = true;
    setMsg('Yeşil işaretli hedefe dokun.');
  }
  function tavlaTick(dt) {
    const s = tv.s;
    if (tv.phase === 'over') { tv.endT -= dt; if (tv.endT <= 0) finish({ winner: s.winner, mars: s.mars }); draw(); return; }
    if (tv.phase === 'roll' && tv.auto) doRoll();
    if (tv.phase === 'move' && tv.auto) {
      aiTurn(s, tv.o.rng, 0.8);
      tv.dirty = true;
      if (s.winner) { over(); return; }
      tv.phase = 'ai-roll'; tv.aiT = 0.3;
    }
    if (tv.phase === 'ai-roll') {
      tv.aiT -= dt;
      if (tv.aiT <= 0) {
        s.turn = 'a';
        roll(s, tv.o.rng); tv.dirty = true;
        // play on a copy to learn the sequence, then animate it on the real state
        const before = s.pts.slice(), bb = { ...s.bar }, bo = { ...s.off };
        const played = aiTurn(s, tv.o.rng, tv.o.skill);
        const after = { pts: s.pts.slice(), bar: { ...s.bar }, off: { ...s.off }, winner: s.winner, mars: s.mars, turn: s.turn };
        s.pts.set(before); s.bar = bb; s.off = bo; s.winner = null; s.turn = 'a';
        tv.aiQ = played.slice(); tv.after = after;
        tv.phase = 'ai-move'; tv.aiT = 0.5;
        setMsg(played.length ? `${tv.o.opp}: <b>${s.dice[0]}–${s.dice[1]}</b>` : `${tv.o.opp}: ${s.dice[0]}–${s.dice[1]}, oynayamadı.`);
      }
    } else if (tv.phase === 'ai-move') {
      tv.aiT -= dt;
      if (tv.aiT <= 0) {
        tv.aiT = 0.45;
        const mv = tv.aiQ.shift();
        if (mv) {
          // replay the move on the real board (the AI already validated it)
          const sg = -1;
          if (mv.from === -1) s.bar.a--; else s.pts[mv.from] -= sg;
          if (mv.to >= 24 || mv.to < 0) s.off.a++;
          else { if (s.pts[mv.to] === 1) { s.pts[mv.to] = 0; s.bar.p++; } s.pts[mv.to] += sg; }
          sfx('ui_click'); tv.dirty = true;
        } else {
          const a = tv.after;
          s.pts.set(a.pts); s.bar = a.bar; s.off = a.off; s.winner = a.winner; s.mars = a.mars; s.left = []; s.turn = 'p';
          tv.dirty = true;
          if (s.winner) { over(); return; }
          tv.phase = 'roll';
          setMsg('Sıra sende. <b>Zar at.</b>');
        }
      }
    }
    tv.rollB.disabled = tv.phase !== 'roll';
    draw();
  }
  function draw() {
    if (!tv || !tv.dirty) return;
    tv.dirty = false;
    const cv = tv.cv, g = geom(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (g.W < 10 || g.H < 10) { tv.dirty = true; return; }
    if (cv.width !== Math.round(g.W * dpr)) { cv.width = Math.round(g.W * dpr); cv.height = Math.round(g.H * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#5a3418'; c.fillRect(0, 0, g.W, g.H);
    c.fillStyle = '#d8c08a'; c.fillRect(g.pad, g.pad, 6 * g.pw, g.H - 2 * g.pad); c.fillRect(g.pad + 6 * g.pw + g.bar, g.pad, 6 * g.pw, g.H - 2 * g.pad);
    c.fillStyle = '#3a2414'; c.fillRect(g.W - g.tray - g.pad + 3, g.pad, g.tray - 3, g.H - 2 * g.pad);
    const s = tv.s, legal = tv.phase === 'move' ? legalMoves(s) : [];
    const froms = new Set(legal.map((m) => m.from)), tos = new Set(tv.sel !== null ? legal.filter((m) => m.from === tv.sel).map((m) => (m.to < 0 ? -1 : m.to)) : []);
    const cr = Math.min(g.pw * 0.46, g.ph / 5.6);
    for (let i = 0; i < 24; i++) {
      const q = pointRect(i, g);
      c.fillStyle = i % 2 ? '#8a1a14' : '#1d1e22';
      c.beginPath();
      if (q.bottom) { c.moveTo(q.x + 1, q.y + q.h); c.lineTo(q.x + q.w - 1, q.y + q.h); c.lineTo(q.x + q.w / 2, q.y); }
      else { c.moveTo(q.x + 1, q.y); c.lineTo(q.x + q.w - 1, q.y); c.lineTo(q.x + q.w / 2, q.y + q.h); }
      c.fill();
      if (tos.has(i)) { c.fillStyle = 'rgba(70, 220, 120, .55)'; c.fill(); }
      const n = Math.abs(s.pts[i]), white = s.pts[i] > 0;
      for (let k = 0; k < Math.min(n, 5); k++) {
        const cy = q.bottom ? q.y + q.h - cr - k * cr * 2 : q.y + cr + k * cr * 2;
        checker(c, q.x + q.w / 2, cy, cr, white);
      }
      if (n > 5) { c.fillStyle = white ? '#17120d' : '#f4efe2'; c.font = `700 ${cr}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; const cy = q.bottom ? q.y + q.h - cr - 4 * cr * 2 : q.y + cr + 4 * cr * 2; c.fillText(String(n), q.x + q.w / 2, cy); }
      if (froms.has(i) && (tv.sel === null || tv.sel === i)) ring(c, q.x + q.w / 2, q.bottom ? q.y + q.h - cr - Math.max(0, Math.min(n, 5) - 1) * cr * 2 : q.y + cr + Math.max(0, Math.min(n, 5) - 1) * cr * 2, cr, tv.sel === i);
    }
    // bar
    const bx = g.pad + 6 * g.pw + g.bar / 2;
    for (let k = 0; k < s.bar.p; k++) checker(c, bx, g.H / 2 + cr * 1.2 + k * cr * 1.4, cr * 0.85, true);
    for (let k = 0; k < s.bar.a; k++) checker(c, bx, g.H / 2 - cr * 1.2 - k * cr * 1.4, cr * 0.85, false);
    if (froms.has(-1)) ring(c, bx, g.H / 2 + cr * 1.2, cr * 0.85, tv.sel === -1);
    // borne off: stacks in the tray
    const tx = g.W - g.tray / 2 - g.pad + 1.5;
    for (let k = 0; k < s.off.p; k++) { c.fillStyle = '#f4efe2'; c.fillRect(tx - g.tray * 0.36, g.H - g.pad - 4 - k * 5, g.tray * 0.72, 4); }
    for (let k = 0; k < s.off.a; k++) { c.fillStyle = '#2a1a10'; c.fillRect(tx - g.tray * 0.36, g.pad + k * 5, g.tray * 0.72, 4); c.strokeStyle = '#c98a3a'; c.lineWidth = 0.5; c.strokeRect(tx - g.tray * 0.36, g.pad + k * 5, g.tray * 0.72, 4); }
    if (tos.has(-1) || legal.some((m) => m.from === tv.sel && (m.to < 0 || m.to >= 24))) { c.fillStyle = 'rgba(70, 220, 120, .45)'; c.fillRect(g.W - g.tray - g.pad + 3, g.H / 2, g.tray - 3, g.H / 2 - g.pad); }
    // dice + stats
    tv.dice.innerHTML = '';
    if (s.dice[0]) for (const d of s.dice) { const e = el('div', `ek-die${s.turn === 'a' || tv.phase.startsWith('ai') ? ' ai' : ''}`, String(d)); tv.dice.appendChild(e); }
    tv.stat.textContent = `Sen ${pips(s, 'p')} · ${tv.o.opp} ${pips(s, 'a')} adım · topladın ${s.off.p}/15`;
    tv.wallet.textContent = lira(money());
  }
  function checker(c, x, y, r, white) {
    c.beginPath(); c.arc(x, y, r * 0.94, 0, Math.PI * 2);
    c.fillStyle = white ? '#f4efe2' : '#2a1a10'; c.fill();
    c.lineWidth = Math.max(1, r * 0.12); c.strokeStyle = white ? '#b8a47a' : '#c98a3a'; c.stroke();
  }
  function ring(c, x, y, r, sel) { c.beginPath(); c.arc(x, y, r * 1.05, 0, Math.PI * 2); c.lineWidth = sel ? 4 : 2.5; c.strokeStyle = sel ? '#46dc78' : '#e2a640'; c.stroke(); }

  // ------------------------------------------------------------------ bilek güreşi
  function bilek(o) {
    if (root) return Promise.resolve({ won: false });
    kind = 'bilek';
    const { body, wallet } = shell(`Bilek güreşi · ${lira(o.stake)}`, o.title || 'Bilek güreşi');
    const box = el('div', 'ek-arm');
    const meter = el('div', 'ek-meter'), knob = el('i');
    const l = el('span', '', o.opp); l.style.left = '0';
    const r = el('span', '', 'Deniz'); r.style.right = '0';
    meter.append(knob, l, r);
    const time = el('div', 'ek-time', '0:20'), msg = el('div', 'ek-msg', 'Hazır… Hakem eli bıraktığında <b>BAS!</b> tuşuna art arda bas.'), push = el('button', 'ek-push', 'BAS!');
    msg.style.textAlign = 'center';
    box.append(time, meter, push, msg);
    body.appendChild(box);
    ab = { o, x: 0, rate: 0, taps: 0, t: -1.5, left: 20, surgeT: 2 + Math.random() * 2, surge: 0, knob, time, msg, push, wallet, result: null, won: null, endT: 0, lastSide: '' };
    const tapNow = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } tap(); push.classList.add('tap'); setTimeout(() => push.classList.remove('tap'), 90); };
    push.addEventListener('pointerdown', tapNow);
    return new Promise((res) => { done = res; });
  }
  function tap(side) {
    if (!ab || ab.result) return false;
    if (side && side === ab.lastSide) return false;          // A / D must alternate
    ab.lastSide = side || '';
    if (ab.t < 0) return false;
    ab.taps++;
    return true;
  }
  function bilekTick(dt) {
    const a = ab;
    if (a.result) { a.endT -= dt; if (a.endT <= 0) finish({ won: a.won }); return; }
    a.t += dt;
    if (a.t < 0) { a.time.textContent = a.t < -0.7 ? 'Hazır…' : 'Başla!'; return; }
    // tap rate (EMA) → Deniz's push; the opponent pushes steadily with surges
    a.rate += (a.taps / Math.max(dt, 1e-3) - a.rate) * Math.min(1, dt * 4);
    a.taps = 0;
    a.surgeT -= dt;
    if (a.surgeT <= 0) { a.surge = 0.6; a.surgeT = 2.2 + Math.random() * 2.2; }
    a.surge = Math.max(0, a.surge - dt);
    const pushP = a.rate * 0.14 * a.o.power, pushO = a.o.strength * 0.6 * (a.surge > 0 ? 1.7 : 1) * (1 + Math.max(0, a.t - 12) * 0.03);
    a.x = Math.max(-1, Math.min(1, a.x + (pushP - pushO) * dt));
    a.left = Math.max(0, 20 - a.t);
    a.time.textContent = `0:${String(Math.ceil(a.left)).padStart(2, '0')}`;
    a.knob.style.left = `${50 + a.x * 50}%`;
    if (a.surge > 0) a.msg.innerHTML = `${a.o.opp} yükleniyor! <b>Daha hızlı!</b>`;
    else a.msg.innerHTML = a.x > 0.3 ? '<b>Bastır!</b> Az kaldı.' : a.x < -0.3 ? 'Elin yatıyor! <b>BAS!</b>' : 'Kollar kilitlendi…';
    let won = null;
    if (a.x >= 1) won = true; else if (a.x <= -1) won = false; else if (a.left <= 0) won = a.x > 0;
    if (won !== null) {
      a.result = true; a.won = won; a.endT = 2.2;
      a.msg.innerHTML = won ? '<b>Kazandın!</b> Rakibin eli masada.' : `${a.o.opp} kazandı.`;
      sfx(won ? 'mission_passed' : 'mission_failed');
    }
  }

  const onKey = (e) => {
    if (!root) return;
    if (e.code === 'Backspace') { e.preventDefault(); close(); return; }
    if (kind === 'bilek' && !e.repeat) {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); tap(); }
      else if (e.code === 'KeyA' || e.code === 'ArrowLeft') tap('L');
      else if (e.code === 'KeyD' || e.code === 'ArrowRight') tap('R');
    }
    if (kind === 'tavla' && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); if (tv && tv.phase === 'roll') doRoll(); else if (tv && tv.phase === 'over') finish({ winner: tv.s.winner, mars: tv.s.mars }); }
  };
  window.addEventListener('keydown', onKey, true);
  const offBack = game.events.on('app:back', () => { if (root) close(); });

  return {
    tavla, bilek, close, tap,
    get isOpen() { return !!root; },
    get kind() { return kind; },
    get game() { return tv ? tv.s : null; },
    get phase() { return tv ? tv.phase : ab ? (ab.result ? 'over' : 'pull') : null; },
    get arm() { return ab; },
    auto(on) { if (tv) tv.auto = !!on; },
    roll: () => doRoll(),
    move: (mv) => { if (tv && tv.phase === 'move') { const ok = legalMoves(tv.s).find((m) => m.from === mv.from && m.to === mv.to); if (ok) { playerMove(ok); return true; } } return false; },
    update(realDt) {
      if (!root) return;
      const dt = Math.min(0.1, realDt);
      if (kind === 'tavla' && tv) safe(() => tavlaTick(dt));
      else if (kind === 'bilek' && ab) safe(() => bilekTick(dt));
      const input = game.input;
      // (the tick may just have closed the panel: only a panel still open keeps the 'menu' context)
      if (root && input && input.context !== 'menu' && typeof input.setContext === 'function') safe(() => input.setContext('menu'));
    },
    dispose() { if (root) finish({ winner: null, won: false }); window.removeEventListener('keydown', onKey, true); safe(offBack); if (layer) layer.remove(); layer = null; },
  };
}
