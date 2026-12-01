// Cutscenes and dialogue for mission scripts. installCutscenes(m, io) adds to the mission context:
//   Voice-over: every line whose { who, text } has a bundled recording (assets/voice, game.audio.voice) is spoken by
//   ui.subtitle itself; dialogue / cutscene preload their lines' recordings up front (game.audio.voices.preload).
//   m.dialogue(lines, { cast?, inCar? })  (player in a stopped own car steps out first unless inCar)
//   m.dialogue(lines, { cast? })   lines [{ who, text, seconds? }] → ui.subtitle one by one; the speaker (looked up by name
//                                  in m.cast / opts.cast) turns to the player and gestures; music is ducked; skippable per line.
//   m.say(who, text)               one line, not awaited (banter while driving)
//   m.phone(lines)                 ring + dialogue
//   m.cutscene(shots)              letterbox, HUD hidden, player control off, cameraRig.cinematic per shot.
//       shot { at: poi|point|entity, from: [right, up, forward] (m, relative to at's heading), look?: poi|point|entity (= at),
//              toward?: 'player'|poi|point|entity (measure `from` along the direction at → toward instead of at's heading),
//              lookUp?=1.3, fov?=45, seconds?, lines?, blend?=0, move?: [right, up, forward] m/s dolly, track?: bool, run?: fn }
//       A shot lasts until its lines are done and `seconds` have passed. 'skip' tap: next line / next shot; holding
//       'skip' for 0.6 s skips the whole cutscene.
//   m.intro(shots)                 m.cutscene that is skipped when the mission is being retried
//   m.fade(alpha, seconds)
import { injectCSS } from '../ui/theme.js';
import { GROUPS } from '../core/config.js';

// Subtitles sit in the HUD's bottom stack; during a cutscene they are lifted clear of the lower letterbox bar.
const CUTSCENE_CSS = '#ui-root.story-cutscene .lh-subs { position: fixed; left: 0; right: 0; bottom: calc(12vh + 12px); }';
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

const STAGED = new Set(['reach', 'give', 'offer', 'bow', 'hug', 'shove', 'head_down', 'tremble', 'laugh', 'hold']);

export function installCutscenes(m, io) {
  const { waiter, guard, quiet, sys, hud, pilot, safe } = io;
  const game = m.game;
  const _pos = [0, 0, 0], _look = [0, 0, 0];

  function speaker(name, cast) {
    const n = (cast && cast[name]) || m.cast[name];
    const ch = n && (n.character || (n.kind ? n : null));
    return ch && ch.alive !== false && !ch.vehicle ? ch : null;
  }

  const preload = (lines) => safe(() => { const v = game.audio && game.audio.voices; if (v && v.preload && lines) v.preload(lines); });

  m.dialogue = (lines, o = {}) => quiet((async () => {
    const ui = sys('ui');
    preload(lines);
    if (!o.inCar && m.stepOut) await m.stepOut();   // talk on foot (own car, stopped); o.inCar keeps the player seated
    try {
      for (const l of lines) {
        if (o.cancel && o.cancel()) break;        // cutscene skipped: the rest of this shot's lines are dropped too
        if (l.do) safe(() => l.do());             // staged action for this line (move / pose people, see _cast.js act)
        if (o.onLine) safe(() => o.onLine(l));
        const ch = speaker(l.who, o.cast);
        const seated = ch && (ch._pose === 'sit' || ch._pose === 'lean' || ch._pose === 'phone' || ch._pose === 'cower');   // keep their pose, don't turn
        const held = ch && ch._pose && ch._pose !== 'talk' ? ch._pose : null;    // any scripted pose (point, hands_up …) survives the line
        if (ch) safe(() => {
          // turn to Yasin only when he is actually in the conversation (close by): in a scene somewhere else, or one
          // between two npcs, the scripted facing stays (Serhat used to give Burak his back to face a Yasin 1 km away)
          const p = m.player.position, near = Math.hypot(p.x - ch.position.x, p.z - ch.position.z) < 6;
          if (!seated && near) ch.face(Math.atan2(p.x - ch.position.x, p.z - ch.position.z));
          ch.setPose(seated ? held : 'talk');
        });
        safe(() => game.audio.duck(0.45, 0.25));
        // head keeps time with the words (characterAnim "speaking"); Yasin's own lines too (he is not in m.cast)
        const talker = ch || (l.who === 'Yasin' ? m.player.character : null);
        if (talker) talker._speaking = true;
        try {
          if (ui) { const p = ui.subtitle(l.who || null, l.text, l.seconds); if (pilot.fast && ui.dialogue) ui.dialogue.clear(); await guard(p); }
          else await m.wait(1);
        } finally {
          if (talker) talker._speaking = false;
          if (ch && ch.alive !== false && !ch.vehicle) safe(() => { ch.setPose(held); });
        }
      }
    } finally {
      safe(() => game.audio.duck(0, 0.4));
      if (io.isEnded() && ui && ui.dialogue) safe(() => ui.dialogue.clear());
    }
  })());

  m.say = (who, text, seconds) => { m.dialogue([{ who, text, seconds }]); };

  m.phone = (lines) => quiet((async () => {
    preload(lines);
    safe(() => game.audio.play('phone_ring'));
    await m.wait(1.4);
    await m.dialogue(lines);
  })());

  m.fade = (alpha, seconds) => {
    const ui = sys('ui');
    io.setFade(alpha);
    if (!ui) return m.frame();
    return guard(ui.fade(alpha, pilot.fast ? 0 : num(seconds, 0.5)));
  };

  function aim(shot, t) {
    const a = m.point(shot.at), f = shot.from || [0, 2, -6], mv = shot.move;
    const r = f[0] + (mv ? mv[0] * t : 0), u = f[1] + (mv ? mv[1] * t : 0), w = f[2] + (mv ? mv[2] * t : 0);
    let yaw = a.yaw;
    if (shot.toward) { const q = m.point(shot.toward === 'player' ? m.player : shot.toward); if (Math.hypot(q.x - a.x, q.z - a.z) > 0.5) yaw = Math.atan2(q.x - a.x, q.z - a.z); }
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const x = a.x - c * r + s * w, z = a.z + s * r + c * w;
    // an entity's own height counts as the floor (interiors are built high above the street)
    const ent = shot.at && shot.at.position ? shot.at.position.y : (typeof shot.at === 'object' && shot.at && Number.isFinite(shot.at.y) ? shot.at.y : -Infinity);
    _pos[0] = x; _pos[1] = Math.max(m.groundY(x, z), m.groundY(a.x, a.z), ent) + u; _pos[2] = z;
    const lk = shot.look === 'player' ? m.player : shot.look;
    const l = m.point(lk === undefined ? shot.at : lk);
    // a plain point keeps its own height (rooms are built 600 m above the street: the ground there is the street)
    const src = lk === undefined ? shot.at : lk;
    const ly = src && src.position ? src.position.y
      : src && typeof src === 'object' && Number.isFinite(src.y) ? src.y
      : Math.max(m.groundY(l.x, l.z), Number.isFinite(l.y) ? l.y : -Infinity);
    _look[0] = l.x; _look[1] = ly + num(shot.lookUp, 1.3); _look[2] = l.z;
    if (shot.clip !== false) {
      // the shot's own subject (a van, a person) is not an obstacle: the ray starts inside it
      // (Yasin in a car: the car is the subject's shell, not an obstacle either)
      const at = shot.at, veh = at && (at.vehicle || (at.character && at.character.vehicle));
      const subj = veh && veh.body ? veh.body : at && (at.body || (at.character && at.character.body));
      _clipRay.ignoreBody = subj || null;
      unclip();
      _clipRay.ignoreBody = null;
    }
  }
  /** A shot whose camera ends up inside a wall, a car or somebody's body (a black frame) is pulled in along the line to
   *  its subject until the view is clear. Hits within 0.7 m of the subject are the subject itself and do not count. */
  const _cf = { x: 0, y: 0, z: 0 }, _ct = { x: 0, y: 0, z: 0 };
  const _clipRay = { mask: GROUPS.VEHICLE | GROUPS.CHARACTER, ignoreBody: null }, _wallRay = { mask: GROUPS.STATIC };
  function unclip() {
    const phys = sys('physics');
    if (!phys || typeof phys.raycast !== 'function') return;
    const dx = _pos[0] - _look[0], dy = _pos[1] - _look[1], dz = _pos[2] - _look[2], d = Math.hypot(dx, dy, dz);
    if (d < 1) return;
    const ux = dx / d, uy = dy / d, uz = dz / d;
    _ct.x = _pos[0] + ux * 0.25; _ct.y = _pos[1] + uy * 0.25; _ct.z = _pos[2] + uz * 0.25;
    let best = Infinity;
    // walls / furniture: from right off the subject (a bed against the wall, a small room)
    _cf.x = _look[0] + ux * 0.35; _cf.y = _look[1] + uy * 0.35; _cf.z = _look[2] + uz * 0.35;
    let hit = phys.raycast(_cf, _ct, _wallRay);
    if (hit && hit.distance >= 0) best = 0.35 + hit.distance;
    // people / cars: from 1.2 m out (whoever stands at the subject's side is part of the shot)
    _cf.x = _look[0] + ux * 1.2; _cf.y = _look[1] + uy * 1.2; _cf.z = _look[2] + uz * 1.2;
    hit = phys.raycast(_cf, _ct, _clipRay);
    if (hit && hit.distance >= 0) best = Math.min(best, 1.2 + hit.distance);
    if (best === Infinity) return;
    const keep = Math.max(0.8, best - 0.45);                      // metres from the subject, clear of the blocker
    _pos[0] = _look[0] + ux * keep; _pos[1] = _look[1] + uy * keep; _pos[2] = _look[2] + uz * keep;
  }

  /**
   * Conversation shots (talkShot / yasinShot / sideShot carry `speak`: the npc Yasin talks to): every line cuts to its
   * speaker — Yasin over the npc's shoulder, the npc (or another cast member by name) facing the camera; narration
   * lines keep the current framing.
   */
  function framing(shot, l) {
    const npc = shot.speak, who = l && l.who;
    if (!npc || !who || shot.kind === 'side') return null;     // a side two-shot already shows both
    const c = npc.character || npc;
    if (who === 'Yasin') return { ...shot, at: c, look: 'player', toward: 'player', from: shot.yasinFrom || [0.6, 1.65, -1.1], lookUp: shot.yasinLookUp || 1.55, fov: shot.yasinFov || 38, move: null };
    const other = m.cast[who] && m.cast[who].character;
    const target = other && other !== c ? other : c;
    if (target === c && shot.kind === 'talk') return shot;
    return { ...shot, at: target, look: undefined, toward: 'player', from: target === c && shot.talkFrom ? shot.talkFrom : [1.3, 1.6, 2.8], lookUp: target === c && shot.talkLookUp ? shot.talkLookUp : 1.5, fov: 40, move: null };
  }

  m.cutscene = (shots, o = {}) => quiet((async () => {
    if (!shots || !shots.length) return;
    if (!o.inCar && m.stepOut) await m.stepOut();
    const ui = sys('ui'), cam = sys('cameraRig'), input = sys('input');
    const cs = { skip: false, hold: 0 };
    for (const shot of shots) if (shot && shot.lines) preload(shot.lines);
    const wasPlay = game.mode === 'play';
    // stage clear: parked / passing traffic around every shot's subject goes (the cut to the first shot hides it), so
    // no camera ends up inside a van and nobody is framed behind a taxi
    const tr = sys('traffic');
    if (tr && typeof tr.clearArea === 'function') {
      let total = 0; for (const sh of shots) total += sh ? num(sh.seconds, 4) + (sh.lines ? sh.lines.length * 3 : 0) : 0;
      for (const sh of shots) {
        const a = sh && (sh.at && sh.at.character ? sh.at.character : sh.at);
        const p = a && (a.position || a);
        if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) safe(() => tr.clearArea({ x: p.x, z: p.z }, 16, total + 6));
      }
    }
    // ... and passers-by standing inside a close conversation shot (wide shots keep the street's life)
    const pd = sys('peds');
    if (pd && typeof pd.clearArea === 'function') {
      for (const sh of shots) {
        const c = sh && sh.speak && sh.speak.character;
        if (c && c.position) { safe(() => pd.clearArea({ x: c.position.x, z: c.position.z }, 7)); break; }
      }
    }
    // conversation staging: Yasin walked / drove up and stopped wherever; a talk with somebody 3-20 m away is played
    // at talking distance (1.7 m, face to face) — not shouted across a road (o.stay: keep everybody where they are)
    if (!o.stay && !m.player.inVehicle) {
      const first = shots.find((sh) => sh && sh.speak && sh.speak.character);
      const c = first && first.speak.character, pc = m.player.character;
      if (c && pc && c.alive !== false && !c.vehicle && (!c._pose || c._pose === 'sit' || c._pose === 'lean' || c._pose === 'talk')) {
        const p = m.player.position, dx = p.x - c.position.x, dz = p.z - c.position.z, d = Math.hypot(dx, dz);
        if (d > 0.3 && d < 20 && Math.abs(p.y - c.position.y) < 3) {
          const ux = dx / d, uz = dz / d;
          // too far: brought to 1.7 m; already close: only turned to face the speaker (never a back to the person)
          const k = d > 2.6 ? 1.7 : d, x = c.position.x + ux * k, z = c.position.z + uz * k;
          safe(() => { m.player.teleport(x, d > 2.6 ? c.position.y : p.y, z, Math.atan2(-ux, -uz)); c.face(Math.atan2(ux, uz)); });
        }
      }
    }
    if (wasPlay) game.setMode('cutscene');
    safe(() => m.player.setControl(false));
    if (ui) safe(() => { injectCSS('lodos-story', CUTSCENE_CSS); game.uiRoot.classList.add('story-cutscene'); ui.letterbox(true); });
    hud().setVisible(false);
    if (input) safe(() => { input.setContext('cutscene'); input.setPrompt('skip', 'Geç'); });
    try {
      for (const shot of shots) {
        if (cs.skip) break;
        if (shot.run) shot.run();
        let t = 0, view = shot;
        aim(view, 0);
        if (cam) safe(() => cam.cinematic({ position: _pos, lookAt: _look, fov: view.fov || 45, blend: num(shot.blend, 0) }));
        let linesDone = true;
        const onLine = shot.speak ? (l) => { const v = framing(shot, l); if (v && v !== view) { view = v; t = 0; aim(view, 0); if (cam) safe(() => cam.cinematic({ position: _pos, lookAt: _look, fov: view.fov || 45, blend: 0 })); } } : null;
        if (shot.lines && shot.lines.length) { linesDone = false; m.dialogue(shot.lines, { ...o, ...(onLine ? { onLine } : null), cancel: () => cs.skip }).then(() => { linesDone = true; }, () => { linesDone = true; }); }
        const seconds = num(shot.seconds, shot.lines ? 0.3 : 3);
        const live = () => !!(view.move || view.track);
        await waiter((dt) => {
          t += dt;
          if (live() && cam) { aim(view, t); cam.cinematic({ position: _pos, lookAt: _look, fov: view.fov || 45, blend: 0 }); }
          if (input) {
            if (input.down('skip') === true) { cs.hold += dt; if (cs.hold > 0.6) cs.skip = true; } else cs.hold = 0;
            if (linesDone && t > 0.3 && input.pressed('skip') === true) return true;
          }
          if (cs.skip) return true;
          return linesDone && (t >= seconds || pilot.fast);
        }, () => { cs.skip = true; }, 'cutscene');
      }
      // o.fadeOut (s): end on black instead of cutting back to the gameplay camera — for a scene that goes straight
      // into a card (chapter title) or a cut to another place; whoever comes next fades back in
      if (o.fadeOut > 0) await m.fade(1, cs.skip ? 0.25 : o.fadeOut);
    } finally {
      if (ui && ui.dialogue && (cs.skip || io.isEnded())) safe(() => ui.dialogue.clear());
      if (cam) safe(() => cam.endCinematic(o.blendOut === undefined ? 0.6 : o.blendOut));
      if (ui) safe(() => { ui.letterbox(false); game.uiRoot.classList.remove('story-cutscene'); });
      hud().setVisible(true);
      // a staged action pose on Yasin (reach, hug, bow …: _cast.js act) never outlives the scene — a skip jumps past
      // the shot or line that would have cleared it
      safe(() => { const pc = m.player.character; if (pc && STAGED.has(pc._pose)) pc.setPose(null); });
      if (input) safe(() => { input.setPrompt('skip', null); input.setContext(m.player.inVehicle ? 'vehicle' : 'foot'); });
      safe(() => m.player.setControl(true));
      if (wasPlay && game.mode === 'cutscene') game.setMode('play');
    }
  })());

  m.intro = (shots, o) => (m.isRetry ? Promise.resolve() : m.cutscene(shots, o));
}
