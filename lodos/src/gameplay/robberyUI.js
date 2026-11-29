// robberyUI — the robbery HUD card (gameplay/robbery.js). Lives in the HUD's top-centre stack (.lh-tc, under the
// objective / timer meters; falls back to #hud-layer) and uses the HUD tokens (ui/theme.js): dark plate, 2 px corners,
// brass accent, coral when the police are close. Pure display, pointer-events none (the touch controls are the normal
// AIM / FIRE / interact buttons and the eventUI action plate), so nothing here needs a touch zone.
//   set({ kicker, loot (₺ number | null), jewels (count | 0), timer (s | null), timerLabel, line, hot })   card content
//   meter(label | null, fraction 0..1, band [lo, hi]? , heat 0..1?)      progress bar (band + heat marker = drill minigame)
//   hide(), visible, dispose()
// Writes the DOM only when a value changed (no per-frame layout thrash).
import { injectCSS } from '../ui/theme.js';
import { lira } from './robberyData.js';

const CSS = `
.rb-card { display: none; flex-direction: column; align-items: center; gap: .18em; padding: .38em 1.05em .5em; min-width: 12.5em;
  background: var(--plate, rgba(8,10,13,.78)); box-shadow: inset 0 -2px 0 var(--accent); border-radius: var(--radius, 2px);
  font-family: var(--font-display); text-shadow: var(--tshadow); pointer-events: none; animation: rb-in .25s var(--ease) both; }
.rb-card.on { display: flex; }
.rb-card.hot { box-shadow: inset 0 -2px 0 var(--coral); }
.rb-card .rb-k { font-size: .74em; font-weight: 700; letter-spacing: .2em; color: var(--accent); text-transform: uppercase; }
.rb-card.hot .rb-k { color: var(--coral); }
.rb-card .rb-row { display: flex; gap: .9em; align-items: baseline; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rb-card .rb-row small { font-size: .72em; font-weight: 600; letter-spacing: .14em; color: var(--muted); text-transform: uppercase; }
.rb-card .rb-row b { font-size: 1.32em; font-weight: 800; color: var(--money, #8fd07f); line-height: 1.05; }
.rb-card .rb-row em { font-style: normal; font-size: 1.08em; font-weight: 700; color: var(--text); }
.rb-card .rb-row em.hot { color: var(--coral); animation: lh-pulse .5s ease-in-out infinite alternate; }
.rb-card .rb-row:empty, .rb-card .rb-t:empty, .rb-card .rb-l:empty { display: none; }
.rb-card .rb-l { font-family: var(--font-body, system-ui); font-size: .8em; font-weight: 500; color: var(--text); opacity: .9; text-align: center; max-width: 22em; }
.rb-card .rb-m { display: none; width: 13em; flex-direction: column; gap: .2em; margin-top: .15em; }
.rb-card .rb-m.on { display: flex; }
.rb-card .rb-m i { font-style: normal; font-size: .7em; font-weight: 700; letter-spacing: .14em; color: var(--accent); text-transform: uppercase; text-align: center; }
.rb-card .rb-bar { position: relative; height: .55em; background: rgba(236,229,216,.14); overflow: hidden; }
.rb-card .rb-bar > s { position: absolute; top: 0; bottom: 0; background: rgba(108,194,125,.38); text-decoration: none; }
.rb-card .rb-bar > b { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: var(--accent); transition: width .12s linear; }
.rb-card .rb-bar > u { position: absolute; top: -2px; bottom: -2px; width: 3px; margin-left: -1px; background: var(--coral); display: none; }
.rb-card .rb-bar.heat > u { display: block; }
.rb-card .rb-bar.heat > b { opacity: .55; }
@keyframes rb-in { 0% { opacity: 0; transform: translateY(-5px); } 100% { opacity: 1; transform: none; } }
`;

export function createRobberyUI(game) {
  let el = null, kEl, lootEl, tEl, lEl, mEl, mLab, bar, fill, band, heatEl;
  const cur = { on: false, kicker: '', loot: '', timer: '', hotT: false, line: '', hot: false, m: false, mLabel: '', f: -1, b0: -1, b1: -1, h: -2 };

  function mount() {
    if (el || typeof document === 'undefined') return !!el;
    const host = (game.uiRoot && game.uiRoot.querySelector('.lh-tc')) || (game.uiRoot && game.uiRoot.querySelector('#hud-layer'));
    if (!host) return false;
    injectCSS('lodos-robbery', CSS);
    el = document.createElement('div');
    el.className = 'rb-card';
    el.innerHTML = '<span class="rb-k"></span><div class="rb-row"><small>Ganimet</small><b></b><em></em></div><div class="rb-l"></div>'
      + '<div class="rb-m"><i></i><div class="rb-bar"><s></s><b></b><u></u></div></div>';
    kEl = el.querySelector('.rb-k'); lootEl = el.querySelector('.rb-row b'); tEl = el.querySelector('.rb-row em'); lEl = el.querySelector('.rb-l');
    mEl = el.querySelector('.rb-m'); mLab = mEl.querySelector('i'); bar = mEl.querySelector('.rb-bar'); band = bar.querySelector('s'); fill = bar.querySelector('b'); heatEl = bar.querySelector('u');
    host.appendChild(el);
    return true;
  }
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function set(o) {
    if (!mount()) return;
    if (!cur.on) { cur.on = true; el.classList.add('on'); }
    const kicker = o.kicker || '';
    if (kicker !== cur.kicker) { cur.kicker = kicker; kEl.textContent = kicker; }
    const jw = o.jewels > 0 ? ` · ${o.jewels} mücevher` : '';
    const loot = o.loot === null || o.loot === undefined ? (jw ? jw.slice(3) : '—') : lira(o.loot) + jw;
    if (loot !== cur.loot) { cur.loot = loot; lootEl.textContent = loot; }
    const timer = typeof o.timer === 'number' ? `${o.timerLabel || 'Polis'} ${mmss(o.timer)}` : (o.timerLabel || '');
    if (timer !== cur.timer) { cur.timer = timer; tEl.textContent = timer; }
    const th = typeof o.timer === 'number' && o.timer < 15;
    if (th !== cur.hotT) { cur.hotT = th; tEl.classList.toggle('hot', th); }
    const line = o.line || '';
    if (line !== cur.line) { cur.line = line; lEl.textContent = line; }
    const hot = !!o.hot;
    if (hot !== cur.hot) { cur.hot = hot; el.classList.toggle('hot', hot); }
  }
  function meter(label, f, bandR, heat) {
    if (!el) return;
    const on = label !== null && label !== undefined;
    if (on !== cur.m) { cur.m = on; mEl.classList.toggle('on', on); }
    if (!on) return;
    if (label !== cur.mLabel) { cur.mLabel = label; mLab.textContent = label; }
    const fr = Math.round(Math.max(0, Math.min(1, f || 0)) * 200) / 2;
    if (fr !== cur.f) { cur.f = fr; fill.style.width = fr + '%'; }
    const b0 = bandR ? Math.round(bandR[0] * 100) : 0, b1 = bandR ? Math.round(bandR[1] * 100) : 0;
    if (b0 !== cur.b0 || b1 !== cur.b1) { cur.b0 = b0; cur.b1 = b1; band.style.left = b0 + '%'; band.style.width = (b1 - b0) + '%'; }
    const h = typeof heat === 'number' ? Math.round(Math.max(0, Math.min(1, heat)) * 100) : -1;
    if (h !== cur.h) { cur.h = h; bar.classList.toggle('heat', h >= 0); if (h >= 0) heatEl.style.left = h + '%'; }
  }
  function hide() {
    if (!el || !cur.on) return;
    cur.on = false; el.classList.remove('on');
    meter(null);
  }
  return {
    set, meter, hide,
    get visible() { return cur.on; },
    get el() { return el; },
    dispose() { if (el) el.remove(); el = null; cur.on = false; },
  };
}
