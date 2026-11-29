// Story presentation helpers for "Son Bir Şans" (installed on the mission context next to cutscene.js):
//   m.card({ kicker?, title, sub?, seconds?=4.5, black?=true, music? })   full-screen title card on black (opening
//       credits, chapter cards, endings, credits). Fades in from black and back out; skippable with 'skip'.
//   m.chapter(n, name, sub?)       "BÖLÜM n" card + chapter name (black, letter-spaced, slow fade)
//   m.choice(prompt, options, { pick? }) → index   the player decides (click / tap, keys 1-4). Player control and the
//       (tests: game.missions.debug.pilot.pick = n makes the autopilot choose option n everywhere)
//       HUD are off while the choice is open. Test pilot: picks o.pick (default 0) at once.
//   m.flag(key, d) / m.setFlag(key, v) / m.addFlag(key, n)   story state (relationships, decisions) carried between
//       missions; committed by missions.js when the mission passes (a failed / retried mission leaves no trace).
import { injectCSS } from '../ui/theme.js';

const CSS = `
.sbs-card { position: fixed; inset: 0; z-index: 60; display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: #000; opacity: 0; transition: opacity 1.1s ease; pointer-events: none; text-align: center; color: var(--text); overflow: hidden; }
.sbs-card.clear { background: radial-gradient(ellipse at center, rgba(0,0,0,.35) 0%, rgba(0,0,0,.75) 70%); }
.sbs-card.on { opacity: 1; }
.sbs-card .k { font-family: var(--font-display); font-size: clamp(13px, 1.7vw, 20px); letter-spacing: .55em; text-transform: uppercase;
  color: var(--accent); margin-bottom: 1.2em; opacity: 0; transform: translateY(8px); transition: opacity 1.2s var(--ease) .4s, transform 1.2s var(--ease) .4s; }
.sbs-card .t { font-family: var(--font-display); font-weight: 700; font-size: clamp(40px, 8vw, 112px); letter-spacing: .14em; line-height: 1;
  text-transform: uppercase; opacity: 0; transform: scale(1.04); transition: opacity 1.2s var(--ease) .8s, transform 6s ease-out .8s; text-shadow: 0 2px 30px rgba(0,0,0,.6); }
.sbs-card .s { font-family: var(--font-body); font-size: clamp(14px, 1.6vw, 21px); letter-spacing: .12em; margin-top: 1.4em; color: var(--muted);
  opacity: 0; transition: opacity 1.2s var(--ease) 1.4s; max-width: 70vw; white-space: pre-line; line-height: 1.6; }
.sbs-card.on .k, .sbs-card.on .t, .sbs-card.on .s { opacity: 1; transform: none; }
.sbs-card .rule { width: 0; height: 1px; background: var(--accent); margin: 1.1em auto 0; transition: width 1.8s var(--ease) 1s; }
.sbs-card.on .rule { width: min(320px, 40vw); }
/* chapter art (assets/art/*.jpg: polished in-game shots): slow push-in + drift, a light sweep and letterbox bars */
.sbs-card .bg { position: absolute; inset: 0; background-size: cover; background-position: center; z-index: -2; opacity: 0;
  transform: scale(1.14) translate(1.5%, 0); transition: opacity 1.6s ease, transform 12s cubic-bezier(.2,.6,.3,1); filter: saturate(1.05) contrast(1.05); }
.sbs-card.on .bg { opacity: 1; transform: scale(1.02) translate(-1%, -.5%); }
.sbs-card .shade { position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: radial-gradient(ellipse at 50% 50%, rgba(0,0,0,.25) 0%, rgba(0,0,0,.62) 70%, rgba(0,0,0,.9) 100%); }
.sbs-card .sweep { position: absolute; inset: -30%; z-index: -1; pointer-events: none; mix-blend-mode: screen; opacity: 0;
  background: linear-gradient(110deg, transparent 38%, rgba(255,210,150,.14) 50%, transparent 62%); }
.sbs-card.on .sweep { animation: sbs-sweep 5.5s ease-in-out 1s both; }
.sbs-card .bars::before, .sbs-card .bars::after { content: ''; position: absolute; left: 0; right: 0; height: 0; background: #000; z-index: 0;
  transition: height 1.2s cubic-bezier(.2,.7,.2,1) .2s; }
.sbs-card .bars::before { top: 0; } .sbs-card .bars::after { bottom: 0; }
.sbs-card.on .bars::before, .sbs-card.on .bars::after { height: 11vh; }
.sbs-card.art { background: #000; isolation: isolate; }
.sbs-card.art .t { letter-spacing: .08em; font-size: clamp(30px, 5.6vw, 88px); max-width: 88vw; line-height: 1.05;
  text-shadow: 0 4px 40px rgba(0,0,0,.85), 0 0 2px rgba(0,0,0,.9); }
@keyframes sbs-sweep { 0% { transform: translateX(-55%); opacity: 0; } 25% { opacity: 1; } 75% { opacity: 1; } 100% { transform: translateX(55%); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sbs-card .bg, .sbs-card.on .bg { transition: opacity 1s; transform: none; } .sbs-card.on .sweep { animation: none; } }
.sbs-choice { position: fixed; left: 0; right: 0; bottom: 14vh; z-index: 61; display: flex; flex-direction: column; align-items: center; gap: 10px;
  pointer-events: auto; opacity: 0; transform: translateY(10px); transition: opacity .35s ease, transform .35s ease; }
.sbs-choice.on { opacity: 1; transform: none; }
.sbs-choice .q { font-family: var(--font-display); font-weight: 600; text-transform: uppercase; font-size: clamp(16px, 2vw, 24px); letter-spacing: .14em; color: var(--text);
  text-shadow: 0 2px 12px rgba(0,0,0,.8); margin-bottom: 6px; text-align: center; padding: 0 20px; }
/* same language as the menus: solid panel, hairline rule, sharp corners, one brass accent — no glass, no rounding */
.sbs-choice button { font-family: var(--font-body); font-size: clamp(15px, 1.6vw, 19px); color: var(--text); background: var(--panel);
  border: 1px solid var(--line); border-left: 2px solid var(--accent); border-radius: var(--radius); padding: 12px 22px; min-height: 48px;
  min-width: min(560px, 86vw); text-align: left; cursor: pointer; transition: background-color .12s ease, border-color .12s ease; }
.sbs-choice button:hover, .sbs-choice button:focus { background: var(--panel-solid); border-color: var(--accent); outline: none; }
.sbs-choice button:active { background: var(--accent); color: var(--accent-ink); }
.sbs-choice button:active b { color: var(--accent-ink); }
.sbs-choice button b { color: var(--accent); margin-right: 12px; font-family: var(--font-display); }
`;

/** Cards / choices sit above the HUD (z 60): hide them while a menu (pause, map …) is open so it is never covered. */
function underMenus(el, game) {
  const apply = (open) => { el.style.visibility = open ? 'hidden' : ''; };
  if (game && game.ui && game.ui.menus && game.ui.menus.isOpen) apply(true);
  const off = game ? game.events.on('ui:menu', (e) => apply(!!(e && e.open))) : null;
  return () => { if (typeof off === 'function') off(); };
}

/** Gamepad answers for m.choice: D-pad / left stick up-down moves the highlight, A (or Cross) picks. */
function padPicker(n, wrap, blocked) {
  let sel = 0, prev = { up: true, down: true, a: true };      // start "held" so the button that opened the choice is ignored
  const buttons = () => wrap.querySelectorAll('button');
  const focus = () => { const b = buttons()[sel]; if (b) try { b.focus({ preventScroll: true }); } catch (e) { /* optional */ } };
  let focused = false;
  return () => {
    let gp = null;
    try { const all = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : []; for (const g of all || []) if (g && g.connected) { gp = g; break; } } catch (e) { return -1; }
    if (!gp) return -1;
    if (!focused) { focused = true; focus(); }
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ay = gp.axes && gp.axes.length > 1 ? gp.axes[1] : 0;
    const cur = { up: btn(12) || ay < -0.6, down: btn(13) || ay > 0.6, a: btn(0) };
    let out = -1;
    if (!blocked()) {
      if (cur.up && !prev.up) { sel = (sel + n - 1) % n; focus(); }
      if (cur.down && !prev.down) { sel = (sel + 1) % n; focus(); }
      if (cur.a && !prev.a) out = sel;
    }
    prev = cur;
    return out;
  };
}

export function installStoryUI(m, io) {
  const { waiter, quiet, sys, hud, pilot, safe } = io;
  const game = m.game;
  const flags = io.flags;          // working copy, committed on pass
  const els = [];
  const style = () => injectCSS('sbs-story', CSS);
  const root = () => game.uiRoot || document.body;
  m.onCleanup(() => { for (const e of els.splice(0)) safe(() => e.remove()); });

  m.flag = (k, d = 0) => (flags[k] === undefined ? d : flags[k]);
  m.setFlag = (k, v) => { flags[k] = v; };
  m.addFlag = (k, n = 1) => { flags[k] = (typeof flags[k] === 'number' ? flags[k] : 0) + n; return flags[k]; };

  m.card = (o = {}) => quiet((async () => {
    style();
    const el = document.createElement('div');
    el.className = 'sbs-card' + (o.black === false ? ' clear' : '') + (o.bg ? ' art' : '');
    if (o.bg) {
      // background art: only shown once the image has loaded (a missing file simply leaves the black card)
      const bg = document.createElement('div'); bg.className = 'bg';
      const img = new Image();
      img.onload = () => { bg.style.backgroundImage = `url("${o.bg}")`; };
      img.src = o.bg;
      const shade = document.createElement('div'); shade.className = 'shade';
      const sweep = document.createElement('div'); sweep.className = 'sweep';
      const bars = document.createElement('div'); bars.className = 'bars';
      el.append(bg, shade, sweep, bars);
    }
    const k = document.createElement('div'); k.className = 'k'; k.textContent = o.kicker || '';
    const t = document.createElement('div'); t.className = 't'; t.textContent = o.title || '';
    const r = document.createElement('div'); r.className = 'rule';
    const s = document.createElement('div'); s.className = 's'; s.textContent = o.sub || '';
    el.append(k, t, r, s);
    if (!o.kicker) k.style.display = 'none';
    if (!o.sub) s.style.display = 'none';
    root().appendChild(el); els.push(el);
    if (o.music !== undefined) m.music(o.music);
    const input = sys('input');
    const hudWas = true;
    hud().setVisible(false);
    const offMenu = underMenus(el, game);
    // the screen is black: nobody steers (a car driven into a mission start would keep rolling blind)
    const tookControl = m.player.canControl !== false && game.mode === 'play';
    if (tookControl) safe(() => m.player.setControl(false));
    try {
      await m.frame();
      el.classList.add('on');
      let t0 = 0; const dur = pilot.fast ? 0 : (o.seconds || 4.5) + 1.2;
      await waiter((dt) => { t0 += dt; if (input && t0 > 1.5 && input.pressed('skip') === true) return true; return t0 >= dur; }, () => { t0 = 1e9; }, 'cutscene');
      el.style.opacity = '0';   // fade out from the final state (removing .on would play every entrance transition backwards)
      if (!pilot.fast) await m.wait(1.1);
    } finally {
      offMenu();
      safe(() => el.remove());
      const i = els.indexOf(el); if (i >= 0) els.splice(i, 1);
      if (tookControl && game.mode === 'play') safe(() => m.player.setControl(true));
      if (hudWas && !o.keepHudHidden) hud().setVisible(true);
    }
  })());

  /** Chapter card over its art (assets/art/chN.jpg); `art` overrides the image name. */
  m.chapter = (n, name, sub, art) => m.card({ kicker: 'Bölüm ' + n, title: name, sub, seconds: 4.8, bg: `assets/art/${art || 'ch' + n}.jpg` });

  m.choice = (prompt, options, o = {}) => quiet((async () => {
    style();
    const input = sys('input');
    const wrap = document.createElement('div');
    wrap.className = 'sbs-choice';
    const q = document.createElement('div'); q.className = 'q'; q.textContent = prompt || '';
    wrap.appendChild(q);
    let picked = -1;
    const blocked = () => game.paused === true || !!(game.ui && game.ui.menus && game.ui.menus.isOpen);   // pause menu on top
    const pick = (i) => { if (!blocked()) picked = i; };
    options.forEach((txt, i) => {
      const b = document.createElement('button');
      const n = document.createElement('b'); n.textContent = String(i + 1);
      b.append(n, document.createTextNode(txt));
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); pick(i); });
      b.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); pick(i); });
      wrap.appendChild(b);
    });
    const onKey = (e) => { const d = parseInt(e.key, 10); if (d >= 1 && d <= options.length && !blocked()) { picked = d - 1; e.preventDefault(); } };
    window.addEventListener('keydown', onKey, true);
    root().appendChild(wrap); els.push(wrap);
    safe(() => m.player.setControl(false));
    safe(() => { if (document.pointerLockElement) document.exitPointerLock(); });
    if (input) safe(() => input.setEnabled(false));
    safe(() => game.audio.duck(0.3, 0.3));
    // hold a close, letterboxed shot of Yasin while he decides (HUD off)
    const cam = sys('cameraRig'), ui = sys('ui');
    const p = m.player.position, ch = m.player.character;
    const yaw = ch && typeof ch.yaw === 'number' ? ch.yaw : (typeof m.player.yaw === 'number' ? m.player.yaw : 0);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    const gy = m.groundY(p.x, p.z);
    const shot = { position: [p.x + fx * 2.4 + rx * 1.1, gy + 1.62, p.z + fz * 2.4 + rz * 1.1], lookAt: [p.x - rx * 0.4, gy + 1.45, p.z - rz * 0.4], fov: 38, blend: 0.5 };
    if (cam && !m.player.inVehicle) safe(() => cam.cinematic(shot));
    hud().setVisible(false);
    if (ui) safe(() => ui.letterbox(true));
    const offMenu = underMenus(wrap, game);
    const pad = padPicker(options.length, wrap, blocked);
    try {
      await m.frame();
      wrap.classList.add('on');
      await waiter(() => { if (picked < 0) { const g = pad(); if (g >= 0) picked = g; } return picked >= 0; }, () => { const want = typeof pilot.pick === 'number' ? pilot.pick : (o.pick || 0); picked = Math.max(0, Math.min(options.length - 1, want)); }, 'goal');
      safe(() => game.audio.play('ui_confirm'));
      wrap.classList.remove('on');
      return picked;
    } finally {
      offMenu();
      window.removeEventListener('keydown', onKey, true);
      safe(() => wrap.remove());
      const i = els.indexOf(wrap); if (i >= 0) els.splice(i, 1);
      if (input) safe(() => input.setEnabled(true));
      if (game.mode !== 'cutscene') safe(() => m.player.setControl(true));
      safe(() => game.audio.duck(0, 0.4));
      if (cam && !m.player.inVehicle) safe(() => cam.endCinematic(0.5));
      if (ui) safe(() => ui.letterbox(false));
      hud().setVisible(true);
    }
  })());
}
