// Interiors of the money side-activities (registered into world/interiorRooms.js ROOM_BUILDERS by registerEarnRooms()):
//   'fightclub'  Kazan Dairesi — the boiler-room basement under Demirhane Çay Ocağı (sanayi): bare concrete, pipes,
//                hanging bulbs, a rope ring on the floor (rope colliders: fighters are put in / taken out by fights.js),
//                the bookie's desk with a chalk board, barrels, chain-link wall, standing crowd (cheap merged
//                silhouettes + a few real cheering spectators).
//   'boxhall'    Haliç Spor Arenası — official boxing night: blue canvas ring, red / white / blue ropes, seat rows,
//                judges' table, banners, the organiser's desk by the door.
//   'kahvehane'  Kahvehane — wooden tables with tavla boards, the tea counter with a samovar, regulars, the arm
//                wrestling table (bilek güreşi).
// Same spec contract as world/leisureRooms.js (spots: [{ id, x, z, r, label, short, stand?, view? }], talk = null)
// plus `ring` { x, z, half } (fight rooms) and `tables` (kahvehane: [{ id, x, z, opp: { x, z, yaw } }]).
// ROOMS[kind] holds the same static numbers for gameplay code (ring centre, crowd camera, spots).
import { ROOM_BUILDERS } from '../world/interiorRooms.js';
import { SIGN } from '../world/buildingSigns.js';

const H = 3.6;
export const ROOMS = Object.freeze({
  fightclub: { W: 16, D: 14, ring: { x: 0.6, z: 1.3, half: 2.7 }, view: { position: [-5.4, 2.9, -3.6], lookAt: [0.6, 0.9, 1.3], fov: 56 } },
  boxhall: { W: 22, D: 18, ring: { x: 0, z: 2.2, half: 3.0 }, view: { position: [-6.4, 3.2, -4.2], lookAt: [0, 0.9, 2.2], fov: 56 } },
  kahvehane: { W: 14, D: 11 },
});
const OUT = {
  bookie: { top: 'jacket', bottom: 'pants', hat: 'flatcap', hatColor: 0x2a2620, glasses: false, topColor: 0x4a3a2a, accent: 0x1d1e22, bottomColor: 0x2a2620, shoeColor: 0x1a1410 },
  tough: { top: 'tank', bottom: 'pants', hat: null, glasses: false, topColor: 0x2b2d33, bottomColor: 0x39424e, shoeColor: 0x111113 },
  tough2: { top: 'bomber', bottom: 'pants', hat: 'beanie', hatColor: 0x1b1c20, glasses: false, topColor: 0x55633a, accent: 0x1d1e22, bottomColor: 0x22252b, shoeColor: 0x111113 },
  suit: { top: 'suit', bottom: 'pants', hat: null, glasses: false, topColor: 0x1d1e22, accent: 0xf4f1ea, bottomColor: 0x1b1c20, shoeColor: 0x111111 },
  fan: { top: 'tee', bottom: 'pants', hat: null, glasses: false, topColor: 0xd62828, bottomColor: 0x2a3442, shoeColor: 0xe8e6e0 },
  fan2: { top: 'long', bottom: 'pants', hat: null, glasses: false, topColor: 0x1e4fa8, bottomColor: 0x1d2026, shoeColor: 0x111113 },
  ocakci: { top: 'long', bottom: 'pants', hat: null, glasses: false, topColor: 0xf2efe6, accent: 0x6b4a2e, bottomColor: 0x2a2620, shoeColor: 0x1a1410 },
  amca: { top: 'jacket', bottom: 'pants', hat: 'flatcap', hatColor: 0x3a3328, glasses: true, topColor: 0x5d5448, accent: 0x2a2620, bottomColor: 0x3a3328, shoeColor: 0x1a1410 },
  amca2: { top: 'long', bottom: 'pants', hat: null, glasses: false, topColor: 0x7a6a52, bottomColor: 0x2a2620, shoeColor: 0x1a1410 },
};

/** Cheap standing spectator (legs, torso, arms up / down, head) in the merged body mesh. */
function silhouette(B, x, z, yaw, col, up, skin) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const at = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
  B.color(0x22252b).box(x - 0.17, x + 0.17, 0, 0.86, z - 0.1, z + 0.1);
  B.color(col).box(x - 0.21, x + 0.21, 0.86, 1.46, z - 0.13, z + 0.13);
  B.color(skin).box(x - 0.1, x + 0.1, 1.5, 1.74, z - 0.1, z + 0.1);
  for (const sd of [-1, 1]) {
    const [ax, az] = at(sd * 0.27, 0);
    if (up) B.color(col).box(ax - 0.05, ax + 0.05, 1.35, 1.95, az - 0.05, az + 0.05);
    else B.color(col).box(ax - 0.05, ax + 0.05, 0.9, 1.42, az - 0.05, az + 0.05);
  }
}
const SKINS = [0xd9a273, 0xc98f62, 0xe0ac7e, 0xb07a4d, 0xe6b68c];
const SHIRTS = [0x2b2d33, 0x7a4a3a, 0x3d5a80, 0x55633a, 0x8a1a2b, 0x5d5448, 0xd6c9a8, 0x1d2026, 0x9fc5d8, 0xc8553d];

function ringBox(R, k, r, mat, edge, ropes, posts, apron) {
  const B = R.body, G = R.glow, h = r.half;
  B.color(apron).box(r.x - h - 0.25, r.x + h + 0.25, 0, 0.05, r.z - h - 0.25, r.z + h + 0.25);
  B.color(mat).box(r.x - h, r.x + h, 0.05, 0.08, r.z - h, r.z + h);
  B.color(edge).box(r.x - h, r.x + h, 0.08, 0.085, r.z - h, r.z - h + 0.12).box(r.x - h, r.x + h, 0.08, 0.085, r.z + h - 0.12, r.z + h);
  B.color(edge).box(r.x - h, r.x - h + 0.12, 0.08, 0.085, r.z - h, r.z + h).box(r.x + h - 0.12, r.x + h, 0.08, 0.085, r.z - h, r.z + h);
  const pc = [[-1, -1, posts[0]], [1, 1, posts[0]], [1, -1, posts[1]], [-1, 1, posts[1]]];
  for (const [sx, sz, col] of pc) { const px = r.x + sx * h, pz = r.z + sz * h; B.color(col).cyl(px, pz, 0.08, 0, 1.45, 8); B.color(0xf2f2ee).box(px - 0.1, px + 0.1, 1.38, 1.5, pz - 0.1, pz + 0.1); }
  [0.5, 0.86, 1.22].forEach((y, i) => {
    B.color(ropes[i % ropes.length]);
    B.box(r.x - h, r.x + h, y - 0.022, y + 0.022, r.z + h - 0.022, r.z + h + 0.022).box(r.x - h, r.x + h, y - 0.022, y + 0.022, r.z - h - 0.022, r.z - h + 0.022);
    B.box(r.x + h - 0.022, r.x + h + 0.022, y - 0.022, y + 0.022, r.z - h, r.z + h).box(r.x - h - 0.022, r.x - h + 0.022, y - 0.022, y + 0.022, r.z - h, r.z + h);
  });
  // rope colliders: four thin walls (the fighters are teleported in / out)
  const t = 0.08, yy = 0.75;
  R.boxes.push({ x: r.x, y: yy, z: r.z + h, hx: h + t, hy: yy, hz: t }, { x: r.x, y: yy, z: r.z - h, hx: h + t, hy: yy, hz: t });
  R.boxes.push({ x: r.x + h, y: yy, z: r.z, hx: t, hy: yy, hz: h + t }, { x: r.x - h, y: yy, z: r.z, hx: t, hy: yy, hz: h + t });
  R.ring = { x: r.x, z: r.z, half: h };
  G.color(0xfff1d0, 1.35).ceil(r.x - 1.4, r.x + 1.4, r.z - 1.4, r.z + 1.4, H - 0.03, SIGN.white);
}
function crowdRing(R, r, n, rad, seed) {
  // silhouettes standing around the ropes (not on the door side −z beyond the bookie spot)
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.25;
    const ca = Math.cos(a), sa = Math.sin(a);
    const m = 1 / Math.max(Math.abs(ca), Math.abs(sa));          // square ring → square crowd line
    const d = r.half + rad + rnd() * 0.5;
    const x = r.x + ca * m * d, z = r.z + sa * m * d;
    if (z < r.z - r.half - 0.3 && Math.abs(x - r.x) < 1.4) continue;  // keep the aisle to the door clear
    silhouette(R.body, x, z, Math.atan2(r.x - x, r.z - z), SHIRTS[i % SHIRTS.length], rnd() < 0.45, SKINS[i % SKINS.length]);
  }
}

// ------------------------------------------------------------------------------------------------ fight club
function fightclub(R, k) {
  const D = ROOMS.fightclub;
  R.W = D.W; R.D = D.D;
  k.shell(R, 0x2e2c29, 0x4a4640, 0x3a3835, 0x312f2c, 1.2, 0x7a1a14);
  const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2, r = D.ring;
  B.color(0x232220).ceil(-hw, hw, -hd, hd, H - 0.01);
  // pipes + ducts along the ceiling, boiler in the NE corner
  for (const z of [-4.5, 3.8]) B.color(0x6b5a45).box(-hw, hw, H - 0.42, H - 0.26, z - 0.08, z + 0.08);
  B.color(0x5a5e66).box(-hw, hw, H - 0.7, H - 0.5, hd - 0.9, hd - 0.5);
  B.color(0x3a3d42); k.box(R, hw - 2.4, hw - 0.4, 0, 2.6, hd - 2.6, hd - 0.6);
  B.color(0x8a2a1a).cyl(hw - 1.4, hd - 1.6, 0.55, 2.6, 3.0, 12);
  G.color(0xff7a29, 1.6).quad(hw - 2.0, hw - 1.0, 0.5, 0.9, hd - 2.62, SIGN.white, -1);   // fire door glow
  ringBox(R, k, r, 0xb9b2a4, 0x7a1a14, [0x8a1a14, 0xd8d2c4, 0x8a1a14], [0x8a1a14, 0x2a2b2e], 0x2a2826);
  G.color(0x5a1010, 0.55).floor(r.x - 0.6, r.x + 0.2, r.z + 0.3, r.z + 0.7, 0.09, SIGN.white);   // stains on the canvas
  // hanging bulbs over the ring
  for (const [x, z] of [[r.x - 1.6, r.z - 1.6], [r.x + 1.6, r.z - 1.6], [r.x - 1.6, r.z + 1.6], [r.x + 1.6, r.z + 1.6]]) {
    B.color(0x1a1a1a).box(x - 0.01, x + 0.01, 2.7, H, z - 0.01, z + 0.01);
    G.color(0xffd9a0, 1.8).box(x - 0.07, x + 0.07, 2.56, 2.72, z - 0.07, z + 0.07, SIGN.white);
  }
  // bookie desk + chalk board (west wall)
  const bx = -hw + 1.0, bz = -1.6;
  B.color(0x5a3a22); k.box(R, bx - 0.45, bx + 0.45, 0, 0.95, bz - 1.1, bz + 1.1);
  B.color(0x3a2414).box(bx - 0.5, bx + 0.5, 0.95, 1.0, bz - 1.15, bz + 1.15);
  B.color(0x6b4a2e).box(-hw + 0.02, -hw + 0.08, 1.2, 2.7, bz - 1.4, bz + 1.4);
  G.color(0x1f3a2a, 1).quadX(-hw + 0.09, bz - 1.3, bz + 1.3, 1.28, 2.62, SIGN.white, 1);
  G.color(0xe9e6d8, 0.9);
  for (let i = 0; i < 6; i++) G.quadX(-hw + 0.1, bz - 1.1, bz + 0.3 + (i % 3) * 0.25, 2.4 - i * 0.18, 2.44 - i * 0.18, SIGN.white, 1);
  B.color(0xd9a93a).box(bx - 0.1, bx + 0.1, 1.0, 1.08, bz - 0.4, bz - 0.2);            // cash box
  R.staff.push({ role: 'staff', x: bx - 0.15, z: bz + 0.3, yaw: Math.PI / 2, outfit: OUT.bookie, seed: 9301, pose: 'talk' });
  R.spots.push({ id: 'bookie', x: bx + 1.25, z: bz, r: 1.3, label: 'Bahisçi Sami: dövüş ve bahis', short: 'Konuş' });
  // chain-link wall (east), barrels, benches
  B.color(0x8e959c);
  for (let z = -hd + 1; z < hd - 3; z += 0.35) B.box(hw - 0.12, hw - 0.1, 0.1, 2.4, z - 0.01, z + 0.01);
  for (let y = 0.3; y < 2.4; y += 0.35) B.box(hw - 0.12, hw - 0.1, y - 0.01, y + 0.01, -hd + 1, hd - 3);
  for (const [x, z, col] of [[-hw + 0.6, hd - 0.7, 0x2f6f8f], [-hw + 1.3, hd - 0.6, 0x7a2a1a], [hw - 0.6, -hd + 0.8, 0x3a5a2a]]) { B.color(col); k.box(R, x - 0.32, x + 0.32, 0, 0.92, z - 0.32, z + 0.32, true); B.color(0x1a1a1a).cyl(x, z, 0.33, 0.9, 0.93, 10); }
  crowdRing(R, r, 22, 0.7, 4711);
  const cheer = [[r.x - r.half - 0.7, r.z + 1.0], [r.x + r.half + 0.8, r.z - 0.6], [r.x + 0.8, r.z + r.half + 0.75], [r.x - 1.6, r.z + r.half + 0.8], [r.x + r.half + 0.75, r.z + 1.9], [r.x - r.half - 0.8, r.z - 1.2]];
  cheer.forEach(([x, z], i) => R.staff.push({ role: 'customer', x, z, yaw: Math.atan2(r.x - x, r.z - z), outfit: i % 2 ? OUT.tough : OUT.tough2, seed: 9310 + i, pose: 'cheer', female: i === 4 }));
  R.lights.push({ x: r.x, y: 2.8, z: r.z, color: 0xffcf8a, intensity: 1.15, distance: 13 });
}

// ------------------------------------------------------------------------------------------------ boxing hall
function boxhall(R, k) {
  const D = ROOMS.boxhall;
  R.W = D.W; R.D = D.D;
  k.shell(R, 0x1b2a4a, 0xe8e4da, 0x8a6a46, 0x7d5f3e, 1.0, 0xd62828);
  const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2, r = D.ring;
  ringBox(R, k, r, 0x1e4fa8, 0xf2f2ee, [0xd62828, 0xf2f2ee, 0x1e4fa8], [0xd62828, 0x1e4fa8], 0x14284a);
  // banners on the walls (red / white stripes) + a lit scoreboard over the north wall
  for (const x of [-7, -3.5, 3.5, 7]) { G.color(0xd62828, 1).quad(x - 0.7, x + 0.7, 1.6, 3.3, hd - 0.03, SIGN.white, -1); G.color(0xf2f2ee, 1).quad(x - 0.7, x + 0.7, 2.2, 2.5, hd - 0.04, SIGN.white, -1); }
  B.color(0x15161a).box(-2.2, 2.2, 2.3, 3.3, hd - 0.3, hd - 0.05);
  G.color(0xffd23f, 1.4).quad(-2.0, -0.2, 2.45, 3.15, hd - 0.31, SIGN.white, -1);
  G.color(0x29d3ff, 1.4).quad(0.2, 2.0, 2.45, 3.15, hd - 0.31, SIGN.white, -1);
  // seat rows east + west facing the ring, more at the north end
  for (let i = 0; i < 3; i++) { k.seatRow(R, r.x - r.half - 2.0 - i * 1.1, -3.2, 9, 1, 0xb8202a, 0x2a2a2c); k.seatRow(R, r.x + r.half + 2.0 + i * 1.1, -3.2, 9, -1, 0x1e4fa8, 0x2a2a2c); }
  // seated crowd silhouettes (cheap) on the rows
  for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j += 2) {
    const zz = -3.2 + j * 0.62, sx = [r.x - r.half - 2.0 - i * 1.1, r.x + r.half + 2.0 + i * 1.1];
    sx.forEach((x, s) => { if ((i + j + s) % 3 === 0) return; const col = SHIRTS[(i * 5 + j + s * 3) % SHIRTS.length]; B.color(col).box(x - 0.2, x + 0.2, 0.5, 1.12, zz - 0.13, zz + 0.13); B.color(SKINS[(i + j) % SKINS.length]).box(x - 0.1, x + 0.1, 1.14, 1.38, zz - 0.1, zz + 0.1); });
  }
  // judges' table south of the ring
  B.color(0xf2f2ee); k.box(R, r.x - 2.2, r.x + 2.2, 0, 0.78, r.z - r.half - 2.0, r.z - r.half - 1.4);
  G.color(0xd62828, 1).quad(r.x - 2.1, r.x + 2.1, 0.2, 0.6, r.z - r.half - 2.01, SIGN.white, -1);
  for (const dx of [-1.4, 0, 1.4]) R.staff.push({ role: 'customer', x: r.x + dx, z: r.z - r.half - 2.45, yaw: 0, outfit: OUT.suit, seed: 9401 + dx * 10, pose: 'sit' });
  // organiser's desk by the door (east of the entrance)
  const ox = 5.2, oz = -hd + 2.2;
  B.color(0x2a2b2e); k.box(R, ox - 0.9, ox + 0.9, 0, 0.95, oz - 0.35, oz + 0.35);
  G.color(0xd62828, 1).quad(ox - 0.8, ox + 0.8, 0.3, 0.8, oz - 0.36, SIGN.white, -1);
  R.staff.push({ role: 'staff', x: ox, z: oz + 0.85, yaw: Math.PI, outfit: OUT.suit, seed: 9402 });
  R.spots.push({ id: 'masa', x: ox, z: oz - 1.0, r: 1.3, label: 'Organizatör: maç kaydı ve bahis', short: 'Konuş' });
  const cheer = [[r.x - r.half - 1.2, r.z + 2.4], [r.x + r.half + 1.2, r.z - 1.0], [r.x - 1.5, r.z + r.half + 1.3], [r.x + 1.7, r.z + r.half + 1.3], [r.x + r.half + 1.2, r.z + 2.6]];
  cheer.forEach(([x, z], i) => R.staff.push({ role: 'customer', x, z, yaw: Math.atan2(r.x - x, r.z - z), outfit: i % 2 ? OUT.fan : OUT.fan2, seed: 9410 + i, pose: 'cheer', female: i === 2 }));
  R.lights.push({ x: r.x, y: 3.0, z: r.z, color: 0xffffff, intensity: 1.2, distance: 16 });
}

// ------------------------------------------------------------------------------------------------ kahvehane
export const KAHVE = Object.freeze({
  tables: Object.freeze([
    { id: 'tavla1', x: -3.6, z: -0.8, opp: { x: -3.6, z: -0.05, yaw: Math.PI }, stand: { x: -3.6, z: -1.55, yaw: 0 } },
    { id: 'tavla2', x: -3.6, z: 2.6, opp: { x: -3.6, z: 3.35, yaw: Math.PI }, stand: { x: -3.6, z: 1.85, yaw: 0 } },
    { id: 'bilek', x: 3.4, z: 1.2, opp: { x: 3.4, z: 1.95, yaw: Math.PI }, stand: { x: 3.4, z: 0.45, yaw: 0 } },
  ]),
});
function tavlaBoard(R, x, z, y) {
  const B = R.body, G = R.glow;
  B.color(0x5a3418).box(x - 0.36, x + 0.36, y, y + 0.04, z - 0.24, z + 0.24);
  B.color(0xd8c08a).box(x - 0.33, x + 0.33, y + 0.04, y + 0.045, z - 0.21, z + 0.21);
  B.color(0x5a3418).box(x - 0.01, x + 0.01, y + 0.04, y + 0.06, z - 0.22, z + 0.22);
  for (let i = 0; i < 12; i++) {
    const px = x - 0.31 + i * 0.054 + (i >= 6 ? 0.02 : 0);
    G.color(i % 2 ? 0x8a1a14 : 0x1d1e22, 0.9).floor(px, px + 0.03, z - 0.2, z - 0.07, y + 0.047, SIGN.white);
    G.color(i % 2 ? 0x1d1e22 : 0x8a1a14, 0.9).floor(px, px + 0.03, z + 0.07, z + 0.2, y + 0.047, SIGN.white);
  }
  for (let i = 0; i < 5; i++) { B.color(0xf2efe6).cyl(x - 0.3 + i * 0.011, z - 0.17, 0.022, y + 0.05, y + 0.06, 8); B.color(0x2a160c).cyl(x + 0.3 - i * 0.011, z + 0.17, 0.022, y + 0.05, y + 0.06, 8); }
}
function kahvehane(R, k) {
  const D = ROOMS.kahvehane;
  R.W = D.W; R.D = D.D;
  k.shell(R, 0x6b4a2e, 0xe9dcc0, 0x8a6a46, 0x7a5c3c, 0.9, 0x2e6b3a);
  const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2;
  // tea counter + samovar (north wall)
  B.color(0x5a3a22); k.box(R, -1.8, 1.8, 0, 1.0, hd - 1.2, hd - 0.6);
  B.color(0xe9dcc0).box(-1.85, 1.85, 1.0, 1.05, hd - 1.25, hd - 0.55);
  B.color(0xc9ccd1).cyl(-0.9, hd - 0.9, 0.18, 1.05, 1.6, 12); B.color(0xb8902e).cyl(-0.9, hd - 0.9, 0.12, 1.6, 1.72, 10);
  for (let i = 0; i < 6; i++) G.color(0xc0202a, 1.1).cyl(0.2 + i * 0.22, hd - 0.85, 0.03, 1.05, 1.13, 6);
  B.color(0x5a3a22).box(-1.6, 1.6, 1.8, 1.84, hd - 0.3, hd - 0.05);
  R.staff.push({ role: 'staff', x: 0.3, z: hd - 0.25 - 0.1, yaw: Math.PI, outfit: OUT.ocakci, seed: 9501 });
  R.spots.push({ id: 'ocak', x: 0.4, z: hd - 1.95, r: 1.2, label: 'Ocakçı: çay söyle (5 ₺)', short: 'Çay' });
  // pictures, TV, flag-red stripe
  G.color(0xe9e0c8, 0.95).quadX(-hw + 0.02, -2.2, -0.6, 1.6, 2.6, SIGN.poster_moda, 1);
  G.color(0xe9e0c8, 0.95).quadX(-hw + 0.02, 1.0, 2.6, 1.6, 2.6, SIGN.poster_saglik, 1);
  B.color(0x15161a).box(hw - 0.12, hw - 0.02, 2.0, 2.9, -1.2, 0.4); G.color(0x5ab0ff, 0.8).quadX(hw - 0.13, -1.12, 0.32, 2.08, 2.82, SIGN.white, -1);
  // game tables: tavla ×2 (west), arm wrestling (east), and two more with regulars
  const table = (x, z, top = 0.76) => { B.color(0x6b4a2e); k.box(R, x - 0.45, x + 0.45, 0, top, z - 0.45, z + 0.45, true); B.color(0x3a2414).box(x - 0.48, x + 0.48, top, top + 0.03, z - 0.48, z + 0.48); };
  const stools = (x, z) => { for (const dz of [-0.78, 0.78]) { B.color(0x3a2414).cyl(x, z + dz, 0.04, 0, 0.44, 6); B.color(0x8a2a1a).cyl(x, z + dz, 0.2, 0.42, 0.48, 10); } };
  for (const t of KAHVE.tables) {
    if (t.id === 'bilek') {
      table(t.x, t.z, 0.9);
      B.color(0x8a1a14).cyl(t.x - 0.15, t.z, 0.08, 0.93, 0.96, 10).cyl(t.x + 0.15, t.z, 0.08, 0.93, 0.96, 10);     // elbow pads
      B.color(0xc9ccd1).cyl(t.x - 0.36, t.z, 0.02, 0.93, 1.12, 6).cyl(t.x + 0.36, t.z, 0.02, 0.93, 1.12, 6);        // grip pegs
    } else { table(t.x, t.z); tavlaBoard(R, t.x, t.z, 0.79); }
    stools(t.x, t.z);
  }
  R.spots.push({ id: 'tavla1', x: -3.6, z: -1.55, r: 0.95, label: 'Tavla: Emekli Hikmet (masa 50–500 ₺)', short: 'Oyna', stand: { x: -3.6, z: -1.6, yaw: 0 }, view: { position: [-3.6, 1.9, -2.1], lookAt: [-3.6, 0.8, -0.65], fov: 52 } });
  R.spots.push({ id: 'tavla2', x: -3.6, z: 1.85, r: 0.95, label: 'Tavla: Kumarbaz Necati (masa 250–2.500 ₺)', short: 'Oyna', stand: { x: -3.6, z: 1.8, yaw: 0 }, view: { position: [-3.6, 1.9, 1.3], lookAt: [-3.6, 0.8, 2.75], fov: 52 } });
  R.spots.push({ id: 'bilek', x: 3.4, z: 0.45, r: 0.95, label: 'Bilek güreşi: Hamal Bekir', short: 'Güreş', stand: { x: 3.4, z: 0.4, yaw: 0 }, view: { position: [4.6, 1.7, 0.2], lookAt: [3.4, 1.0, 1.3], fov: 50 } });
  // opponents seated at their tables (interiors spawns them as customers)
  R.staff.push({ role: 'customer', x: -3.6, z: -0.02, yaw: Math.PI, outfit: OUT.amca, seed: 9511, pose: 'sit' });
  R.staff.push({ role: 'customer', x: -3.6, z: 3.38, yaw: Math.PI, outfit: OUT.tough2, seed: 9512, pose: 'sit' });
  R.staff.push({ role: 'customer', x: 3.4, z: 1.98, yaw: Math.PI, outfit: OUT.tough, seed: 9513, pose: 'sit' });
  // regulars at a side table
  table(0.4, -1.6); stools(0.4, -1.6); tavlaBoard(R, 0.4, -1.6, 0.79);
  R.staff.push({ role: 'customer', x: 0.4, z: -2.36, yaw: 0, outfit: OUT.amca2, seed: 9514, pose: 'sit' });
  R.staff.push({ role: 'customer', x: 0.4, z: -0.84, yaw: Math.PI, outfit: OUT.amca, seed: 9515, pose: 'sit' });
  R.lights.push({ x: 0, y: H - 0.4, z: 0.5, color: 0xffe2b0, intensity: 1.05, distance: 15 });
}

const KINDS = { fightclub, boxhall, kahvehane };
let registered = false;
export function registerEarnRooms() {
  if (registered) return;
  registered = true;
  for (const [kind, fn] of Object.entries(KINDS)) ROOM_BUILDERS[kind] = (R, k) => { R.spots = []; fn(R, k); R.talk = null; };
}

/** venues.js builds the facade sign 0.16 m proud of the wall: arcade / balcony buildings hide it. Bring it forward over
 *  the canopy edge (call after venues.update; the front is rebuilt when the player comes back within ~260 m). */
export function proudSign(venue) {
  const f = venue && venue.front;
  if (!f || f.userData.signProud) return;
  f.userData.signProud = true;
  const s = f.getObjectByName('sign');
  if (s) { s.position.z = 1.32; s.position.y -= 0.12; }
}
