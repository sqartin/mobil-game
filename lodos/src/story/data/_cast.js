import * as THREE from 'three';
// Shared casting helpers for "Son Bir Şans" (İstanbul, 2026). Story flags used across missions (m.flag / m.addFlag):
//   mert      relationship with Mert (−2 … +3): warm choices raise it, cold ones lower it
//   serhat    how hard Yasin pushed Serhat (0 = calm, 1 = stood his ground, 2 = challenged him)
//   volkan    loyalty shown to Volkan (−2 … +2)
//   anneSoz   1 when Yasin promised his mother to stay out of dirty work
//   mertKorundu 1 when Yasin defended Mert against Volkan's men
//   final     'adalet' | 'bedel' | 'patron' once the story is over
export const YASIN = 'Yasin', ANNE = 'Anne', MERT = 'Mert', SERHAT = 'Serhat', BURAK = 'Burak', VOLKAN = 'Volkan',
  CEMAL = 'Cemal Usta', DOKTOR = 'Doktor', NURI = 'Nuri Amca', POLIS = 'Polis Memuru', GENC = 'Genç', ADAM = 'Serhat\'ın Adamı';

/** A standing spot beside a kerb POI: `right` metres toward the building, facing the street. */
export function stand(m, where, right = 4, forward = 0) {
  const p = m.offset(where, right, forward);
  p.yaw += Math.PI / 2;
  return p;
}
/** Two people facing each other: a's spot and b's spot `gap` metres apart along the kerb. */
export function facing(m, where, right = 4, forward = 0, gap = 1.6) {
  const a = m.offset(where, right, forward - gap / 2), b = m.offset(where, right, forward + gap / 2);
  a.yaw = Math.atan2(b.x - a.x, b.z - a.z); b.yaw = a.yaw + Math.PI;
  return [a, b];
}

const ally = (preset, name, hp = 300) => (m, at, o = {}) => m.spawnNpc({ preset, name, team: 'ally', at, health: hp, ...o });
export const anne = ally('anne', ANNE, 400);
export const mert = ally('mert', MERT, 300);
export const cemal = ally('cemal', CEMAL, 300);
export const doktor = ally('doktor', DOKTOR, 300);
export const volkan = (m, at, o = {}) => m.spawnNpc({ preset: 'volkan', name: VOLKAN, team: 'ally', at, health: 400, ...o });
export const serhat = (m, at, o = {}) => m.spawnNpc({ preset: 'serhat', name: SERHAT, team: 'civilian', at, health: 400, ...o });
export const burak = (m, at, o = {}) => m.spawnNpc({ preset: 'kardes', name: BURAK, team: 'civilian', at, health: 70, ...o });
/** Street youths of Bölüm 1 (bare-fisted, black tracksuits, weak: a punch or two each). */
export const genc = (m, at, i = 0, o = {}) => m.spawnNpc({ preset: 'mahalle', team: 'gang', at, health: 32, behavior: 'idle', seed: 300 + i, ...o });
/** The mahalle look: kazıma (sides razor-shaved, tall black top), three-day stubble — styled once their avatar is on. */
export const YOUTH_STYLE = Object.freeze({ hair: 'kazima', beard: 'kirli', color: 'siyah', tattoos: {} });
export function styleYouths(m, list) {
  const styler = m.game.salon && m.game.salon.styler;
  if (!styler || typeof styler.apply !== 'function') return;
  for (const n of list) if (n.character) { try { styler.apply(n.character, YOUTH_STYLE); } catch (e) { /* optional */ } }
  m.onCleanup(() => { for (const n of list) if (n.character && styler.release) { try { styler.release(n.character); } catch (e) { /* gone */ } } });
}
/** Serhat's crew (black tracksuits). Unarmed unless o.weapon. */
export const adam = (m, at, i = 0, o = {}) => m.spawnNpc({ preset: 'gang_a', team: 'gang', at, health: 90, accuracy: 0.3, behavior: 'idle', seed: 400 + i, ...o });
/** Volkan's men (leather jackets). */
export const koruma = (m, at, i = 0, o = {}) => m.spawnNpc({ preset: 'gang_b', team: 'gang', at, health: 100, accuracy: 0.35, behavior: 'idle', seed: 500 + i, ...o });
export const polis = (m, at, i = 0, o = {}) => m.spawnNpc({ preset: 'cop', name: POLIS, team: 'civilian', at, health: 200, behavior: 'idle', seed: 600 + i, ...o });

/** Close shot on a speaker, seen from the player's side. */
// Conversation shots carry `speak` (the npc in the scene): cutscene.js then cuts to whoever says each line.
export const talkShot = (npc, lines, o = {}) => ({ at: npc.character || npc, toward: 'player', from: [1.3, 1.6, 2.8], lookUp: 1.5, fov: 40, lines, speak: npc, kind: 'talk', talkFrom: o.from, talkLookUp: o.lookUp, yasinLookUp: o.lookUp && o.lookUp < 1.3 ? 1.3 : undefined, ...o });
/** Over-the-shoulder reverse: the camera behind the npc, looking at Yasin. */
export const yasinShot = (npc, lines, o = {}) => ({ at: npc.character || npc, look: 'player', toward: 'player', from: [0.6, 1.65, -1.1], lookUp: 1.55, fov: 38, lines, speak: npc, kind: 'yasin', yasinFrom: o.from, yasinLookUp: o.lookUp, yasinFov: o.fov, ...o });
/** Two-shot from the side. */
export const sideShot = (npc, lines, o = {}) => ({ at: npc.character || npc, toward: 'player', from: [3.6, 1.55, 1.2], lookUp: 1.45, fov: 42, lines, speak: npc, kind: 'side', ...o });
/** Wide establishing shot of a place. */
export const wideShot = (at, lines, o = {}) => ({ at, from: [7, 5, -14], lookUp: 1.2, fov: 50, move: [0, 0.15, 0.6], lines, ...o });
/** A held, silent beat (lets a moment land). */
export const beat = (at, seconds = 2.5, o = {}) => ({ at, toward: 'player', from: [1.1, 1.55, 2.4], lookUp: 1.5, fov: 34, seconds, move: [0, 0, -0.05], ...o });

/** Get an npc into a seat: let the AI walk for a moment, then seat it for sure. */
export async function board(m, npc, vehicle, seat) {
  if (!npc.character) return;
  npc.enterVehicle(vehicle, seat);
  let t = 6;
  await m.until((dt) => { t -= dt; return t <= 0 || npc.character.vehicle === vehicle; }, { solve: () => { t = 0; } });
  if (npc.character.vehicle !== vehicle && npc.alive) npc.character.enterVehicle(vehicle, seat);
}

/**
 * Something to sit on outdoors: a seated pose on bare pavement reads as a squat in mid-air. Builds a small set under
 * the (already placed) npc — 'tea': a low stool, a round café table at the npc's side with two tea glasses and a second
 * stool across; 'bench': a park bench (the npc at its left end) — and seats the npc. Removed with the mission.
 */
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const _seatMats = {};
function seatMat(k, color, rough = 0.8, metal = 0) {
  return _seatMats[k] || (_seatMats[k] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
}
export function seatOut(m, npc, kind = 'tea') {
  const c = npc && npc.character, scene = m.game.scene;
  if (!c || !scene) { pose(npc, 'sit'); return null; }
  const g = new THREE.Group(), y = c.position.y, yaw = c.yaw;
  g.position.set(c.position.x, y, c.position.z); g.rotation.y = yaw;
  const wood = seatMat('wood', 0x5d3f27), iron = seatMat('iron', 0x22252a, 0.55, 0.6), glass = seatMat('tea', 0x8a2a0c, 0.15, 0.1);
  const box = (w, h, d, x, yy, z, mat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, yy, z); b.castShadow = true; b.receiveShadow = true; g.add(b); return b; };
  const stool = (x, z) => { box(0.38, 0.05, 0.38, x, 0.44, z, wood); for (const [a, b] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) box(0.035, 0.42, 0.035, x + a, 0.21, z + b, iron); };
  if (kind === 'bench') {
    const L = 1.6, cx = 0.45;                                       // the npc sits at the left end
    box(L, 0.05, 0.42, cx, 0.45, -0.06, wood);
    box(L, 0.36, 0.04, cx, 0.72, -0.28, wood);
    for (const sx of [-0.7, 0.7]) { box(0.05, 0.45, 0.05, cx + sx, 0.22, 0.1, iron); box(0.05, 0.9, 0.05, cx + sx, 0.45, -0.26, iron); }
  } else {
    stool(0, -0.05);
    // café table at the npc's right hand, two glasses of tea; a second stool on the far side
    const tx = 0.62, tz = 0.32;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.035, 20), wood); top.position.set(tx, 0.56, tz); g.add(top);
    box(0.05, 0.54, 0.05, tx, 0.27, tz, iron);
    for (const [gx, gz] of [[-0.08, 0.05], [0.1, -0.06]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.085, 10), glass); t.position.set(tx + gx, 0.62, tz + gz); g.add(t); }
    stool(tx + 0.55, tz + 0.15);
  }
  // live on the same render layer as the npc (interiors render on their own layer)
  c.group.traverse((o) => { if (o.layers && o.layers.mask !== 1) g.traverse((q) => { q.layers.mask = o.layers.mask; }); });
  scene.add(g);
  pose(npc, 'sit');
  m.onCleanup(() => { scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); });
  return g;
}

/**
 * Evidence on the ground at `at` ({ x, z, yaw }): 'contraband' — cardboard parts boxes, one torn open, and a row of
 * brown-taped packages pulled out from under them. Removed with the mission.
 */
export function groundProps(m, at, kind = 'contraband') {
  const scene = m.game.scene;
  if (!scene || !at) return null;
  const g = new THREE.Group(), y = m.groundY(at.x, at.z);
  g.position.set(at.x, y, at.z); g.rotation.y = num(at.yaw);
  const card = seatMat('card', 0xa47a4a, 0.95), tape = seatMat('tape', 0x6b4a22, 0.45), wrap = seatMat('wrap', 0xcfc6b2, 0.35);
  const box = (w, h, d, x, yy, z, mat, ry = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, yy, z); b.rotation.y = ry; b.castShadow = true; b.receiveShadow = true; g.add(b); return b; };
  if (kind === 'contraband') {
    box(0.6, 0.4, 0.45, -0.5, 0.2, 0, card, 0.1); box(0.6, 0.4, 0.45, -0.45, 0.6, 0.05, card, -0.15);
    box(0.55, 0.32, 0.42, 0.25, 0.16, -0.35, card, 0.4);
    for (let i = 0; i < 6; i++) {           // taped bricks lined up on the tarmac
      const p = box(0.26, 0.08, 0.18, 0.15 + (i % 3) * 0.3, 0.04, 0.25 + Math.floor(i / 3) * 0.24, i % 2 ? tape : wrap, (i % 3 - 1) * 0.08);
      void p;
    }
  }
  scene.add(g);
  m.onCleanup(() => { scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); });
  return g;
}

/**
 * Kemal's abandoned house on the Hisar slope, built as a set around `at` (a POI: `right` toward the building side):
 * a one-room stone shell 6 × 13 m (right 3 … 9, forward −4.5 … 8.5), a doorway in the street wall with the door
 * hanging off one hinge, half the roof fallen in, rotten floorboards, old newspapers, a cold stove, a chest of drawers.
 * Walls get colliders. Removed with the mission.
 */
export function ruinHouse(m, at) {
  const scene = m.game.scene, phys = m.game.physics, q = m.point(at);
  if (!scene) return null;
  const y0 = m.groundY(q.x, q.z), yaw = q.yaw;
  const g = new THREE.Group(); g.position.set(q.x, y0, q.z); g.rotation.y = yaw;
  const stone = seatMat('ruinStone', 0x6f6a60, 0.95), plaster = seatMat('ruinPlaster', 0x8c8474, 0.95), boards = seatMat('ruinBoards', 0x4a3a2a, 0.9),
    paper = seatMat('ruinPaper', 0xb9b09a, 0.95), iron = seatMat('iron', 0x22252a, 0.55, 0.6), wood = seatMat('wood', 0x5d3f27);
  const bodies = [];
  // local x = −right, local z = forward (the group turns with the POI yaw)
  const box = (right, h, fwd, w, d, y, mat, solid = false, ry = 0, rx = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(-right, y, fwd); b.rotation.set(rx, ry, 0); b.castShadow = true; b.receiveShadow = true; g.add(b);
    if (solid && phys && typeof phys.addStaticBox === 'function') {
      const wp = m.offset(q, right, fwd);
      bodies.push(phys.addStaticBox({ halfExtents: [w / 2, h / 2, d / 2], position: [wp.x, y0 + y, wp.z], yaw: yaw + ry }));
    }
    return b;
  };
  const R0 = 3, R1 = 9, F0 = -4.5, F1 = 8.5, H = 2.9, T = 0.25, rc = (R0 + R1) / 2, fc = (F0 + F1) / 2;
  // walls: street wall (right = R0) with a doorway at forward 0 … 1.3; back wall, two end walls
  box(R0, H, (F0 + 0) / 2, T, 0 - F0, H / 2, stone, true);
  box(R0, H, (1.3 + F1) / 2, T, F1 - 1.3, H / 2, stone, true);
  box(R0, H - 2.15, 0.65, T, 1.3, 2.15 + (H - 2.15) / 2, stone);        // lintel
  box(R1, H, fc, T, F1 - F0, H / 2, plaster, true);
  box(rc, H, F0, R1 - R0, T, H / 2, plaster, true);
  box(rc, H, F1, R1 - R0, T, H / 2, stone, true);
  // the door, hanging off its top hinge, swung in
  box(R0 + 0.55, 2.0, 0.15, 0.06, 0.9, 1.05, wood, false, 1.1, 0.12);
  // floor (rotten boards, a gap), half a roof, a fallen beam
  box(rc, 0.06, fc - 2, R1 - R0 - 0.2, F1 - F0 - 4.5, 0.03, boards);
  box(rc, 0.06, F1 - 1.2, R1 - R0 - 0.2, 2.1, 0.03, boards);
  box(rc, 0.18, F0 + 3, R1 - R0 + 0.4, 6.5, H + 0.09, boards);
  box(rc + 0.5, 0.2, 3.3, 0.2, 5.5, 1.0, wood, false, 0.15, 0.32);
  // newspapers on the floor, a cold stove with its pipe, a chest of drawers (the documents), a hook for the photo
  for (let i = 0; i < 9; i++) box(R0 + 0.8 + ((i * 1.37) % 4.6), 0.01, F0 + 1.2 + ((i * 2.31) % 11), 0.42, 0.58, 0.07, paper, false, i * 0.7);
  box(7.5, 0.8, 3.0, 0.6, 0.55, 0.4, iron, true); box(7.5, 1.9, 3.2, 0.12, 0.12, 1.75, iron);
  box(5.5, 0.95, -3.6, 1.1, 0.5, 0.48, wood, true); box(5.5, 0.04, -3.32, 0.9, 0.02, 0.62, iron);
  // moonlight / city glow falling in through the hole in the roof (the room was pitch black at night)
  const moon = new THREE.PointLight(0xa9bfdc, 9, 13, 1.2); moon.position.set(-rc, H + 0.6, F1 - 3.2); g.add(moon);
  scene.add(g);
  m.onCleanup(() => { scene.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); for (const b of bodies) { try { phys.removeBody(b); } catch (e) { /* gone */ } } });
  return g;
}

/** Pose an npc (talk / sit / lean / phone / cower …) and turn it. */
export function pose(npc, name, yaw) {
  const c = npc && npc.character;
  if (!c) return;
  try { if (yaw !== undefined) c.face(yaw); c.setPose(name || null); } catch (e) { /* optional */ }
}

/** Character of an npc handle, or Yasin's for 'player'. */
const charOf = (m, who) => (who === 'player' ? m.player.character : who && who.character) || null;

/**
 * Stage a narrated action: pose `who` ('player' or an npc) — reach, give, offer, bow, hug, shove, head_down, tremble,
 * laugh, phone, talk … — or clear it with null. Use it from a line's `do` hook so the body moves when the line is read.
 */
export function act(m, who, name) {
  const c = charOf(m, who);
  if (!c) return;
  try { c.setPose(name || null); } catch (e) { /* optional */ }
}

/**
 * Walk-free staging: put `who` `gap` metres in front of `target` (along the line between them, or along the target's
 * facing), both turned to each other. Used for close contact moments (a hand kiss, a hug, a shove, handing a photo).
 */
export function approach(m, who, target, gap = 0.75) {
  const a = charOf(m, who), b = charOf(m, target);
  if (!a || !b) return;
  let dx = a.position.x - b.position.x, dz = a.position.z - b.position.z;
  let d = Math.hypot(dx, dz);
  if (d < 0.05) { dx = Math.sin(b.yaw); dz = Math.cos(b.yaw); d = 1; }
  dx /= d; dz /= d;
  const x = b.position.x + dx * gap, z = b.position.z + dz * gap;
  const yawA = Math.atan2(-dx, -dz), yawB = Math.atan2(dx, dz);
  try {
    // (the player is only turned through teleport: a face() lock on him would outlive the cutscene)
    if (target === 'player') m.player.teleport(b.position.x, b.position.y, b.position.z, yawB); else b.face(yawB);
  } catch (e) { /* optional */ }
  stepTo(m, who, x, z, yawA);
}

/**
 * Walk `who` ('player' or an npc) the last steps to (x, z) and turn to `yaw` — people step up to each other instead of
 * popping there. From further than ~3 m the start is moved in first (the shot's cut hides it); after 3 s, or when
 * something is in the way, the spot is taken directly, so the staging always ends where the script wants it.
 */
export function stepTo(m, who, x, z, yaw = 0) {
  const c = charOf(m, who);
  if (!c) return;
  const isPlayer = who === 'player';
  const place = (px, pz, y) => { try { if (isPlayer) m.player.teleport(px, y, pz, yaw); else c.teleport(px, y, pz, yaw); } catch (e) { /* gone */ } };
  if (c._stepOff) { try { c._stepOff(); } catch (e) { /* gone */ } c._stepOff = null; }
  let dx = x - c.position.x, dz = z - c.position.z, d = Math.hypot(dx, dz);
  const y = c.position.y;
  if (typeof c.move !== 'function' || d < 0.15) { place(x, z, y); if (!isPlayer) { try { c.face(yaw); } catch (e) { /* optional */ } } return; }
  if (d > 3.2) place(x - dx / d * 3, z - dz / d * 3, y);
  let t = 0, last = Infinity, stuck = 0;
  const done = (snap) => {
    off(); c._stepOff = null;
    try { c.move(0, 0, 0); } catch (e) { /* gone */ }
    if (snap) place(x, z, c.position.y);
    if (!isPlayer) { try { c.face(yaw); } catch (e) { /* optional */ } }
    else { try { m.player.teleport(c.position.x, c.position.y, c.position.z, yaw); } catch (e) { /* gone */ } }
  };
  const off = m.every((dt) => {
    t += dt;
    dx = x - c.position.x; dz = z - c.position.z; d = Math.hypot(dx, dz);
    if (d < 0.14) { done(false); return; }
    stuck = d > last - 0.004 ? stuck + dt : 0; last = d;
    if (t > 3 || stuck > 0.5 || c.alive === false) { done(true); return; }
    try { c.face(null); c.move(dx / d, dz / d, d < 0.5 ? 0.9 : 1.5); } catch (e) { done(true); }
  });
  c._stepOff = off;
  m.onCleanup(() => { if (c._stepOff === off) { c._stepOff = null; try { c.move(0, 0, 0); } catch (e) { /* gone */ } } });
}

/**
 * Fist fight: the given npcs attack; one that drops to `down` health stops (cowers, invulnerable) and counts as beaten.
 * Returns a promise that resolves when all are beaten.
 */
export function brawl(m, list, down = 22, o = {}) {
  const beaten = new Set();
  if (o.weak) {
    // weak fighters: their punches do a third of the damage and come slower (combat.modifiers.melee hook)
    const combat = m.game.combat, weak = new Set(list.map((n) => n.character).filter(Boolean));
    const WEAK = { damage: 0.3, rate: 1.7, knock: 0.6 };
    if (combat) {
      const mods = combat.modifiers || (combat.modifiers = {});
      const orig = mods.melee;
      mods.melee = function (owner) { return weak.has(owner) ? WEAK : (typeof orig === 'function' ? orig.call(this, owner) : null); };
      m.onCleanup(() => { if (orig) mods.melee = orig; else delete mods.melee; });
    }
  }
  const g = m.hostiles(list);
  g.attack();
  m.every(() => {
    for (const n of list) {
      const c = n.character;
      if (!c || beaten.has(n)) continue;
      if (!n.alive || c.health <= down) { beaten.add(n); if (n.alive) { c.invulnerable = true; try { n.setBehavior('cower'); } catch (e) { /* optional */ } } }
    }
  });
  return m.until(() => beaten.size >= list.length, { solve: () => { for (const n of list) if (n.character) n.character.health = down - 1; } });
}

/**
 * A scene somewhere else ("Aynı saatlerde…"): fade out, park Yasin unseen near the place (so the area streams in), run
 * fn (cutscenes), then bring him back where he was.
 */
export async function remote(m, where, fn, o = {}) {
  const p = m.player, back = { x: p.position.x, z: p.position.z, yaw: p.yaw || 0 };
  const car = p.vehicle || null;
  await m.fade(1, 0.6);
  m.freeze(true);
  const spot = m.offset(where, o.right === undefined ? -6 : o.right, o.forward === undefined ? -40 : o.forward);
  if (car) p.exitVehicle({ instant: true, silent: true });
  m.putPlayer(spot);
  const ch = p.character; if (ch) ch.setVisible(false);
  await m.wait(1.6);
  m.fade(0, 0.8);
  const restore = () => {        // synchronous, so an abort (fades reject at once) can never leave Yasin hidden / parked
    if (ch) ch.setVisible(true);
    m.putPlayer(back);
    if (car && car.alive !== false) m.seatPlayer(car);
    m.freeze(false);
  };
  try { await fn(); } finally {
    try { await m.fade(1, 0.6); } catch (e) { restore(); throw e; }
    restore();
    await m.wait(0.8);
    m.fade(0, 0.8);
  }
}

/**
 * Enemy cars rammed by (or ramming) the player's car take extra damage. A beaten car catches fire, its driver gives
 * up and onOut(vehicle) fires.
 */
export function ramBonus(m, targets, perMs = 30, onOut) {
  const out = new Set();
  m.on('vehicle:collision', (e) => {
    if (!e || !e.vehicle || !e.otherEntity) return;
    const a = e.vehicle, b = e.otherEntity, pv = m.player.vehicle;
    if (!pv || !(e.speed > 4)) return;
    const hit = a === pv ? b : b === pv ? a : null;
    if (hit && targets.includes(hit) && hit.alive) hit.takeDamage(e.speed * perMs, { type: 'vehicle', source: m.player.character });
  });
  m.every(() => {
    for (const v of targets) {
      if (out.has(v) || (v.alive && !v.onFire)) continue;
      out.add(v);
      if (v.alive) { const d = m.driver(v); if (d) d.stop(); v.controls.throttle = 0; v.controls.handbrake = true; }
      if (onOut) onOut(v);
    }
  });
  return out;
}

/** Shake off pursuers: resolves once every car in `cars` is `far` metres away (or out of the race). */
export function shakeOff(m, cars, far = 190, label = 'Takipçiler') {
  return m.until(() => {
    let near = 0, best = Infinity;
    for (const v of cars) { if (!v.alive || v.onFire) continue; const d = m.dist(m.player.position, v); if (d < far) near++; if (d < best) best = d; }
    m.counter(label, near ? `${near} araç · ${Math.round(best)} m` : null);
    return near === 0;
  }, { solve: () => { for (const v of cars) if (v.alive) { const d = m.driver(v); if (d) d.stop(); v.teleport(v.position.x + 400, m.groundY(v.position.x + 400, v.position.z) + 0.6, v.position.z, 0); } } })
    .then(() => m.counter(label, null));
}

const hudOn = (m, on) => { try { m.game.ui.hud.setVisible(on); } catch (e) { /* optional */ } };

export const touch = (m) => m.game.input && m.game.input.scheme === 'touch';

/**
 * Yasin's flat (the 'home_yasin' interior of world/interiorHomes.js, opened through the property system's interiors at
 * the safehouse door). Fades in, puts Yasin inside and returns helpers in room-local metres (kitchen table ≈ (3.4, −2.2)):
 *   home.place(npc, x, z, yaw)   move a mission npc into the room (kept on the interior render layer)
 *   home.player(x, z, yaw)       put Yasin somewhere in the room
 *   home.leave()                 walk out through the door (fade) → back on the street in front of the building
 * Returns null when there is no interior system (the scene then plays in front of the door).
 */
export async function enterHome(m) {
  const ints = m.game.property && m.game.property.interiors;
  if (!ints || typeof ints.enter !== 'function') return null;
  const home = m.poi('safehouse'), s = Math.sin(home.yaw), c = Math.cos(home.yaw);
  const d = m.offset(home, 3, 0);
  const zone = { kind: 'home', id: 'yasin_evi', shop: 'home_yasin', x: d.x, z: d.z, yaw: home.yaw, poiLabel: 'Yasin\'in Evi', armed: true,
    door: { x: d.x, y: m.groundY(d.x, d.z), z: d.z, nx: c, nz: -s, yaw: Math.atan2(c, -s) } };
  if (m.player.inVehicle) m.player.exitVehicle({ instant: true, silent: true });
  if (!ints.inside) {
    hudOn(m, false);        // no HUD / radar flash through the door fade (the next cutscene brings it back)
    if (ints.phase === 'street') ints.enter(zone);
    let t = 6;
    await m.until((dt) => { t -= dt; return ints.inside === true || t <= 0; });
    if (!ints.inside) return null;
  }
  const A = ints.anchor;
  const kept = [];
  const onLayer = (npc) => { const g = npc && npc.character && npc.character.group; if (g) g.traverse((o) => o.layers.enable(6)); };
  const offLayers = m.every(() => { if (ints.inside) for (const n of kept) onLayer(n); });
  m.onCleanup(() => {
    if (ints.phase !== 'street') {
      try { ints.reset(); } catch (e) { /* gone */ }
      try { m.player.teleport(d.x + c * 2.3, m.groundY(d.x + c * 2.3, d.z - s * 2.3), d.z - s * 2.3, Math.atan2(c, -s)); } catch (e) { /* gone */ }
      try { m.game.cameraRig.snap(true); } catch (e) { /* optional */ }
    }
  });
  return {
    anchor: A,
    at: (x, z, yaw = 0) => ({ x: A.x + x, y: A.y, z: A.z + z, yaw }),
    place(npc, x, z, yaw = 0) {
      const ch = npc && npc.character;
      if (!ch) return;
      ch.teleport(A.x + x, A.y + 0.02, A.z + z, yaw);
      try { ch.face(yaw); } catch (e) { /* optional */ }
      kept.push(npc); onLayer(npc);
    },
    player(x, z, yaw = 0) { m.player.teleport(A.x + x, A.y + 0.05, A.z + z, yaw); try { m.game.cameraRig.snap(true); } catch (e) { /* optional */ } },
    /** Yasin walks the last steps to a spot in the room (stepTo) instead of appearing there. */
    walk(x, z, yaw = 0) { stepTo(m, 'player', A.x + x, A.z + z, yaw); },
    /**
     * Small story props on a surface of the room (room-local x, z; y = surface height): 'papers' (folded hospital
     * papers), 'basket' (bread basket), 'envelope'. Returns the object (remove it with .removeFromParent()).
     */
    prop(kind, x, z, y = 0.8, yaw = 0) {
      const g = new THREE.Group();
      const mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
      if (kind === 'papers') {
        for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.004, 0.15), mat(i === 2 ? 0xeef2f6 : 0xf4f1e8, 0.9)); p.position.set(i * 0.02, 0.003 + i * 0.004, i * 0.014); p.rotation.y = (i - 1) * 0.16; g.add(p); }
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.002, 0.02), mat(0x1d5fa8, 0.6)); stripe.position.set(-0.06, 0.017, -0.05); g.add(stripe);   // hospital letterhead
      } else if (kind === 'basket') {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.07, 16), mat(0x8a5a2b)); b.position.y = 0.035; g.add(b);
        const bread = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), mat(0xc8954f)); bread.scale.set(1, 0.45, 0.7); bread.position.y = 0.075; g.add(bread);
      } else if (kind === 'envelope') {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.006, 0.11), mat(0xd9c49a)); e.position.y = 0.003; g.add(e);
      }
      g.position.set(A.x + x, A.y + y, A.z + z); g.rotation.y = yaw;
      g.traverse((o) => { o.layers.set(6); o.castShadow = false; o.receiveShadow = true; });
      m.game.scene.add(g);
      m.onCleanup(() => { g.removeFromParent(); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
      return g;
    },
    async leave() {
      offLayers();
      for (const n of kept) if (n.alive) n.remove();
      hudOn(m, false);
      if (ints.inside) ints.exit();
      let t = 6;
      await m.until((dt) => { t -= dt; return ints.phase === 'street' || t <= 0; });
      if (m.game.mode === 'play') hudOn(m, true);
    },
  };
}
