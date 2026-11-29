// fightUI — HUD of a bout (gameplay/fights.js + fightEngine.js), in #hud-layer with the HUD tokens (ui/theme.js).
//   Top centre: two name plates with fight-HP (red) + stamina (amber) bars, knockdown pips, the round + clock between
//   them; a big referee count in the middle while someone is down ("KALK!" + mash hint for the player).
//   Player controls on top of the normal foot controls (FIRE = strike): BLOK (hold), KAÇ (tap: side step) and PES ET —
//   on touch they sit left of the action-button cluster and are reached through a high touch zone
//   (game.input.touch.addZone, the touch layer covers #hud-layer); keyboard X (hold) / Z / Backspace.
//   Spectator mode (NPC-vs-NPC bet): no BLOK / KAÇ, the third button reads "ATLA" (skip to the result).
// createFightUI(game) → { show(bout, { spectator, onBlock(on), onDodge(side), onQuit() }), hide(), update(dt), dispose(),
//   visible, buttons () → { block, dodge, quit } (DOM, tests) }
import { injectCSS } from '../ui/theme.js';

const CSS = `
#hud-layer .fx-top { position: absolute; left: 50%; top: calc(var(--edge-t) + .2em); transform: translateX(-50%); display: none; align-items: flex-start; gap: .7em;
  font-family: var(--font-display); pointer-events: none; text-shadow: var(--tshadow); width: min(54vw, 30em); }
#hud-layer .fx-top.on { display: flex; }
#hud-layer .fx-side { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: .18em; }
#hud-layer .fx-side.r { align-items: flex-end; }
#hud-layer .fx-name { font-weight: 700; font-size: .92em; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
#hud-layer .fx-name em { font-style: normal; color: var(--accent); margin: 0 .35em; }
#hud-layer .fx-bar { width: 100%; height: .62em; background: rgba(8,10,13,.72); box-shadow: inset 0 0 0 1px var(--line); border-radius: 2px; overflow: hidden; position: relative; }
#hud-layer .fx-bar b { position: absolute; top: 0; bottom: 0; left: 0; width: 100%; background: linear-gradient(180deg, #e2523f, #a8241c); transform-origin: 0 50%; transition: transform .12s linear; }
#hud-layer .fx-side.r .fx-bar b { transform-origin: 100% 50%; left: auto; right: 0; }
#hud-layer .fx-sta { width: 82%; height: .3em; background: rgba(8,10,13,.6); border-radius: 2px; overflow: hidden; position: relative; }
#hud-layer .fx-sta b { position: absolute; inset: 0; background: var(--accent); transform-origin: 0 50%; }
#hud-layer .fx-side.r .fx-sta b { transform-origin: 100% 50%; }
#hud-layer .fx-pips { font-size: .7em; letter-spacing: .25em; color: var(--muted); height: 1em; }
#hud-layer .fx-mid { flex: none; display: flex; flex-direction: column; align-items: center; min-width: 4.4em; }
#hud-layer .fx-mid i { font-style: normal; font-size: .7em; font-weight: 600; letter-spacing: .2em; color: var(--accent); text-transform: uppercase; }
#hud-layer .fx-mid b { font-size: 1.7em; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1; }
#hud-layer .fx-count { position: absolute; left: 50%; top: 32%; transform: translate(-50%, -50%); display: none; flex-direction: column; align-items: center;
  font-family: var(--font-display); pointer-events: none; text-shadow: 0 3px 18px rgba(0,0,0,.6); }
#hud-layer .fx-count.on { display: flex; }
#hud-layer .fx-count b { font-size: 6em; font-weight: 800; line-height: .9; color: var(--text); }
#hud-layer .fx-count span { font-size: 1.1em; font-weight: 700; letter-spacing: .16em; color: var(--accent); text-transform: uppercase; }
#hud-layer .fx-count i { font-style: normal; font-size: .8em; letter-spacing: .12em; color: var(--muted); text-transform: uppercase; margin-top: .3em; }
#hud-layer .fx-btn { position: absolute; display: none; align-items: center; justify-content: center; width: 4.2em; height: 4.2em; border-radius: 50%;
  background: var(--plate, rgba(8,10,13,.78)); box-shadow: 0 0 0 1.5px var(--line), 0 3px 10px rgba(0,0,0,.4); color: var(--text);
  font: 800 .8em/1 var(--font-display); letter-spacing: .08em; pointer-events: auto; cursor: pointer; touch-action: none; user-select: none; flex-direction: column; gap: .15em; }
#hud-layer .fx-btn small { font-size: .7em; font-weight: 600; color: var(--muted); letter-spacing: .1em; }
#hud-layer .fx-btn.on { display: flex; }
#hud-layer .fx-btn.hold, #hud-layer .fx-btn.tap { background: var(--accent); color: var(--accent-ink); }
#hud-layer .fx-btn.quit { width: auto; height: 2.3em; border-radius: var(--radius); padding: 0 .9em; font-size: .74em; letter-spacing: .14em; }
#ui-root:not(.is-touch) #hud-layer .fx-btn.blk, #ui-root:not(.is-touch) #hud-layer .fx-btn.dge { display: none; }
#hud-layer .fx-keys { position: absolute; left: 50%; bottom: calc(var(--edge-b) + 5.2em); transform: translateX(-50%); display: none; font: 600 .74em var(--font-display);
  letter-spacing: .14em; text-transform: uppercase; color: var(--muted); text-shadow: var(--tshadow); pointer-events: none; white-space: nowrap; }
#ui-root:not(.is-touch) #hud-layer .fx-keys.on { display: block; }
#hud-layer .fx-keys b { color: var(--text); background: rgba(8,10,13,.6); padding: .05em .4em; margin: 0 .2em; box-shadow: inset 0 0 0 1px var(--line); }
`;

export function createFightUI(game) {
  const layer = typeof document !== 'undefined' ? (document.getElementById('hud-layer') || game.uiRoot) : null;
  if (!layer) return null;
  injectCSS('lodos-fights', CSS);
  const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; layer.appendChild(e); return e; };
  const side = (r) => `<div class="fx-side${r ? ' r' : ''}"><div class="fx-name"></div><div class="fx-bar"><b></b></div><div class="fx-sta"><b></b></div><div class="fx-pips"></div></div>`;
  const top = el('fx-top', side(false) + '<div class="fx-mid"><i></i><b></b></div>' + side(true));
  const sides = [...top.querySelectorAll('.fx-side')].map((s) => ({ name: s.querySelector('.fx-name'), hp: s.querySelector('.fx-bar b'), sta: s.querySelector('.fx-sta b'), pips: s.querySelector('.fx-pips') }));
  const midI = top.querySelector('.fx-mid i'), midB = top.querySelector('.fx-mid b');
  const count = el('fx-count', '<b></b><span></span><i></i>');
  const cB = count.querySelector('b'), cS = count.querySelector('span'), cI = count.querySelector('i');
  const blk = el('fx-btn blk', 'BLOK<small>basılı tut</small>');
  const dge = el('fx-btn dge', 'KAÇ<small>yana</small>');
  const quit = el('fx-btn quit', 'PES ET');
  const keys = el('fx-keys', '<b>Ateş</b> vur · <b>X</b> blok (basılı) · <b>Z</b> kaç · <b>Geri</b> pes');
  const cache = {};
  const set = (e, k, v) => { if (cache[k] !== v) { cache[k] = v; e.textContent = v; } };
  const tf = (e, k, v) => { v = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100; if (cache[k] !== v) { cache[k] = v; e.style.transform = `scaleX(${v})`; } };
  let bout = null, o = null, layT = 0, offZone = null, blockId = -1, keyBlock = false;

  // ---- input
  const inRect = (e, cx, cy, pad) => { const b = e.getBoundingClientRect(); return b.width > 0 && cx >= b.left - pad && cx <= b.right + pad && cy >= b.top - pad && cy <= b.bottom + pad; };
  const on = (e) => e.classList.contains('on') && getComputedStyle(e).display !== 'none';
  const tap = (e) => { e.classList.add('tap'); setTimeout(() => e.classList.remove('tap'), 140); };
  const zone = {
    high: true,
    hit(cx, cy) { if (!bout) return false; return (on(blk) && inRect(blk, cx, cy, 8)) || (on(dge) && inRect(dge, cx, cy, 8)) || (on(quit) && inRect(quit, cx, cy, 6)); },
    down(id, cx, cy) {
      if (!bout || !o) return;
      if (on(blk) && inRect(blk, cx, cy, 8)) { blockId = id; blk.classList.add('hold'); call('onBlock', true); return; }
      if (on(dge) && inRect(dge, cx, cy, 8)) { tap(dge); call('onDodge', 0); return; }
      if (on(quit) && inRect(quit, cx, cy, 6)) { tap(quit); call('onQuit'); }
    },
    move() {},
    up(id) { if (id === blockId) { blockId = -1; blk.classList.remove('hold'); call('onBlock', keyBlock); } },
  };
  function ensureZone() {
    if (offZone) return;
    const t = game.input && game.input.touch;
    if (t && typeof t.addZone === 'function') { try { offZone = t.addZone(zone) || null; } catch (e) { offZone = null; } }
  }
  const call = (k, a) => { const fn = o && o[k]; if (typeof fn === 'function') { try { fn(a); } catch (err) { if (game._report) game._report('fights', 'ui', err); } } };
  const mouse = (e, fn) => e.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'touch') return; ev.preventDefault(); ev.stopPropagation(); fn(); });
  mouse(blk, () => call('onBlock', true));
  mouse(dge, () => call('onDodge', 0));
  mouse(quit, () => call('onQuit'));
  window.addEventListener('pointerup', () => { if (blk.classList.contains('hold') && blockId < 0) { blk.classList.remove('hold'); call('onBlock', keyBlock); } });
  function onKey(e) {
    if (!bout || e.repeat) return;
    const down = e.type === 'keydown';
    if (e.code === 'KeyX') { keyBlock = down; blk.classList.toggle('hold', down); call('onBlock', down); }
    else if (down && e.code === 'KeyZ') { const mx = game.input ? Math.sign(game.input.moveX || 0) : 0; call('onDodge', mx); }
    else if (down && e.code === 'Backspace') { e.preventDefault(); call('onQuit'); }
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  function layout() {
    const t = game.input && game.input.touch, L = t && t.layout;
    const c = L && L.cluster;
    const vw = layer.clientWidth || window.innerWidth, vh = layer.clientHeight || window.innerHeight;
    let x = vw - 330, y = vh - 120;
    if (c && c.w > 0) { x = c.x - 150; y = c.y + c.h - 76; }
    blk.style.left = `${Math.max(8, x)}px`; blk.style.top = `${Math.max(60, y)}px`;
    dge.style.left = `${Math.max(8, x + 72)}px`; dge.style.top = `${Math.max(60, y - 62)}px`;
    // under the bars, top centre (clear of the action buttons and the view)
    const tb = top.getBoundingClientRect(), lb = layer.getBoundingClientRect();
    quit.style.left = `${Math.round(vw * 0.5 - (quit.offsetWidth || 70) / 2)}px`;
    quit.style.top = `${Math.round((tb.height > 0 ? tb.bottom - lb.top : 60) + 4)}px`;
  }

  function show(b, opts = {}) {
    bout = b; o = opts;
    ensureZone();
    top.classList.add('on');
    const sp = !!opts.spectator;
    blk.classList.toggle('on', !sp); dge.classList.toggle('on', !sp); keys.classList.toggle('on', !sp);
    quit.classList.add('on'); quit.textContent = sp ? 'ATLA' : 'PES ET';
    for (const k of Object.keys(cache)) delete cache[k];
    layT = 0;
    update(0);
  }
  function hide() {
    bout = null; o = null; blockId = -1; keyBlock = false;
    for (const e of [top, count, blk, dge, quit, keys]) e.classList.remove('on', 'hold');
  }
  function update(dt) {
    if (!bout) return;
    ensureZone();
    layT -= dt;
    if (layT <= 0) { layT = 0.5; layout(); }
    for (let i = 0; i < 2; i++) {
      const x = bout.f[i], s = sides[i];
      set(s.name, 'n' + i, x.name);
      tf(s.hp, 'h' + i, x.hp / x.hpMax);
      tf(s.sta, 's' + i, x.sta / x.staMax);
      set(s.pips, 'p' + i, x.downs ? '●'.repeat(x.downs) : '');
    }
    const st = bout.state;
    set(midI, 'mi', st === 'rest' ? 'Ara' : `Raunt ${bout.round}`);
    const c = Math.max(0, Math.ceil(bout.clock));
    set(midB, 'mb', `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`);
    const down = st === 'down' ? bout.f.find((x) => x.down) : null;
    count.classList.toggle('on', !!down);
    if (down) {
      set(cB, 'cb', String(Math.max(1, down.count)));
      set(cS, 'cs', down.player ? 'KALK!' : `${down.name} yerde`);
      const touch = game.input && game.input.scheme === 'touch';
      set(cI, 'ci', down.player ? (touch ? 'Kalkmak için VUR tuşuna art arda bas' : 'Kalkmak için ateşe art arda bas') + `  ${Math.min(down.mash, down.need)}/${down.need}` : '');
    }
  }
  return {
    show, hide, update,
    get visible() { return !!bout; },
    buttons: () => ({ block: blk, dodge: dge, quit }),
    dispose() {
      hide();
      window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true);
      if (typeof offZone === 'function') { try { offZone(); } catch (e) { /* gone */ } }
      for (const e of [top, count, blk, dge, quit, keys]) e.remove();
    },
  };
}
