// Robbery interiors for world/interiors.js (registered into interiorRooms.ROOM_BUILDERS on import), read by
// gameplay/robbery.js through interiors.spec:
//   'bank'      bank branch: marble lobby (guard post, queue posts, ATMs, bench), teller counter behind a glass partition
//               (3 windows), back office corridor, manager's glass office, the steel vault wall with a round vault door
//               (the door itself is a robbery.js prop: it swings open), vault room with cash pallets on two tables and a
//               wall of deposit boxes.
//   'jeweller'  kuyumcu: 10 display cases (wall rows, centre island, back counter) — the glass tops and the jewel trays are
//               robbery.js props (instanced, smashed one by one), owner's counter at the back.
//   'bufe' | 'bakkal' | 'benzin'   small corner shops (shared builder, colour / stock variants): shelves, fridges, counter
//               with the till, cashier.
//   'fence'     the tefeci's back room: junk shelves, scrap, a counter with scales; spot 'fence' opens the deal picker.
// Spec contract = interiorRooms.js plus `spots` (fence) and `rob` (room-local metres, door at z = −D/2):
//   rob = { type 'bank'|'jeweller'|'shop'|'fence', tellers: [{ x, z }] (bank: staff standing behind the windows; shops:
//           the cashier), register { x, y, z } (shops), manager { x, z, yaw }, managerPath [{ x, z }] (office → keypad),
//           guard { x, z, yaw }, extras [{ x, z, yaw, pose, female, seed }] (extra customers robbery.js adds above potato),
//           vault { x, z (door centre on the wall line), y (hinge height centre), r, hinge: [x, z], drill { x, z },
//                   keypad { x, z }, stacks [{ x, y, z }], boxes [{ x, z }], inside { x0, x1, z0, z1 } },
//           cases [{ x, z, hx, hz, y (top of the base) }], owner { x, z, yaw }, logo { x, y, z, yaw, w, h },
//           swat { x, z } (where special forces come in), glass [{ x0, x1, y0, y1, z }] (transparent panes, one prop mesh) }
import { ROOM_BUILDERS } from './interiorRooms.js';
import { SIGN } from './buildingSigns.js';

const H = 3.6;
const OUT = {
  teller: { top: 'suit', bottom: 'pants', hat: null, glasses: false, topColor: 0x1d2a44, accent: 0xf2f2ee, bottomColor: 0x1d2a44, shoeColor: 0x1a1a1c },
  tellerF: { top: 'suit', bottom: 'skirt', hat: null, glasses: true, topColor: 0x2b3a4e, accent: 0xf2f2ee, bottomColor: 0x2b3a4e, shoeColor: 0x111111 },
  clerk: { top: 'long', bottom: 'pants', hat: null, glasses: false, topColor: 0xb3202a, bottomColor: 0x22252b, shoeColor: 0x111113 },
  cashierG: { top: 'long', bottom: 'pants', hat: 'beanie', hatColor: 0x2f9bd8, glasses: false, topColor: 0x2f9bd8, bottomColor: 0x22252b, shoeColor: 0x111113 },
  tefeci: { top: 'long', bottom: 'pants', hat: 'flatcap', hatColor: 0x3a3028, glasses: true, topColor: 0x5a4a3a, bottomColor: 0x2a2622, shoeColor: 0x1a1410 },
  cust1: { top: 'jacket', bottom: 'pants', hat: null, glasses: false, topColor: 0x55633a, accent: 0x1c1d21, bottomColor: 0x2b2f36, shoeColor: 0x2a1c12 },
  cust2: { top: 'dress', bottom: 'skirt', hat: null, glasses: true, topColor: 0x9a1b3a, bottomColor: 0x9a1b3a, shoeColor: 0x111111 },
};

// ------------------------------------------------------------------------------------------------ bank
function bank(R, k) {
  R.W = 20; R.D = 22;
  k.shell(R, 0x5b4a3a, 0xe9e3d6, 0xe8e2d4, 0xcfc6b2, 1.2, 0xb8902e);
  const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2;
  const rob = R.rob = { type: 'bank', tellers: [], extras: [], cases: [], glass: [] };
  rob.glass.push({ x0: -hw, x1: 6, y0: 1.1, y1: 2.7, z: 0.45 }, { x0: 5.1, x1: hw, y0: 0.9, y1: 2.6, z: 2.6 });   // transparent panes (robbery.js props)
  // floor medallion + lobby deco
  G.color(0xb8902e, 0.7).floor(-2.4, 2.4, -6.06, -5.94, 0.012, SIGN.white).floor(-0.06, 0.06, -8.4, -3.6, 0.012, SIGN.white);
  for (const [x, z] of [[-3, -2.2], [-1, -2.2], [1, -2.2], [3, -2.2]]) { B.color(0xb8902e).cyl(x, z, 0.05, 0, 0.95, 6).cyl(x, z, 0.12, 0, 0.04, 8); }
  B.color(0x8a1820).box(-3, 3, 0.86, 0.9, -2.23, -2.17);                           // queue rope
  // teller counter (x −10..6) with the glass partition; the gap x 6..10 is the staff passage
  B.color(0x3a2414); k.box(R, -hw, 6, 0, 1.05, 0, 0.9, false);
  R.boxes.push({ x: (-hw + 6) / 2, y: H / 2, z: 0.45, hx: (6 + hw) / 2, hy: H / 2, hz: 0.45 });      // counter + glass, up to the ceiling
  B.color(0xe8e2d4).box(-hw, 6.05, 1.05, 1.1, -0.1, 0.95);
  for (let x = -hw; x <= 6.01; x += 2) B.color(0x9aa3ab).box(x - 0.04, x + 0.04, 1.1, 2.7, 0.4, 0.5);   // glass mullions
  B.color(0x9aa3ab).box(-hw, 6, 2.7, 2.8, 0.38, 0.52);
  B.color(0x3a2414).box(-hw, 6, 2.8, H, 0.3, 0.6);                                   // bulkhead above the glass
  const windows = [-7, -3, 1];
  for (const x of windows) {
    G.color(0x2f7dd1, 1.2).box(x - 0.55, x + 0.55, 2.9, 3.2, 0.26, 0.3, SIGN.white);   // window number plate
    G.color(0xfff6d8, 1.4).box(x - 0.12, x + 0.12, 2.96, 3.14, 0.25, 0.26, SIGN.white);
    B.color(0x1d1e22).box(x - 0.3, x + 0.3, 1.1, 1.2, 0.95, 1.25);                 // terminal
    G.color(0x7fd3ff, 1.0).quad(x - 0.24, x + 0.24, 1.22, 1.5, 1.0, SIGN.white, -1);
    rob.tellers.push({ x, z: 1.7 });
  }
  R.staff.push({ role: 'staff', x: -7, z: 1.7, yaw: Math.PI, outfit: OUT.tellerF, female: true, seed: 5101 });
  R.staff.push({ role: 'staff', x: -3, z: 1.7, yaw: Math.PI, outfit: OUT.teller, seed: 5102 });
  R.staff.push({ role: 'staff', x: 1, z: 1.7, yaw: Math.PI, outfit: OUT.tellerF, female: true, seed: 5103 });
  // staff gate marker + "PERSONEL" stripe
  G.color(0xe0464b, 0.9).floor(6.2, 9.8, 0.3, 0.5, 0.012, SIGN.white);
  // manager's glass office (x 5..10, z 2.6..6.5), door in its west wall at z 3.4..4.6
  B.color(0x9aa3ab); k.box(R, 4.9, 5.1, 0, H, 2.6, 3.4); k.box(R, 4.9, 5.1, 0, H, 4.6, 6.5);
  k.box(R, 5, hw, 0, H, 2.5, 2.7, false); R.boxes.push({ x: 7.5, y: H / 2, z: 2.6, hx: 2.5, hy: H / 2, hz: 0.1 });
  B.color(0x5a3418); k.box(R, 7, 9.2, 0, 0.76, 4.2, 5.0);                          // desk
  B.color(0x1d1e22).box(7.6, 8.4, 0.76, 1.2, 4.7, 4.75);                           // monitor
  G.color(0x7fd3ff, 0.9).quad(7.66, 8.34, 0.82, 1.16, 4.69, SIGN.white, -1);
  B.color(0x1d1e22).box(7.7, 8.3, 0.42, 0.5, 5.4, 6.0).box(7.7, 8.3, 0.5, 1.15, 6.0, 6.08);   // chair
  B.color(0x3a4a5a).box(9.4, 9.95, 0, 1.9, 3.2, 4.6);                               // filing cabinet
  k.plant(R, 9.4, 6.0);
  rob.manager = { x: 8, z: 5.55, yaw: Math.PI };
  rob.managerPath = [{ x: 6.3, z: 5.6 }, { x: 6.0, z: 4.0 }, { x: 4.0, z: 4.0 }, { x: 2.0, z: 5.7 }];   // round the desk, out of the office door, to the keypad
  // vault wall (z 6.5..7.0) with the door gap x −1.3..1.3 (below 2.6 m), steel frame, keypad
  B.color(0x6b7178); k.box(R, -hw, -1.3, 0, H, 6.5, 7.0); k.box(R, 1.3, hw, 0, H, 6.5, 7.0); k.box(R, -1.3, 1.3, 2.6, H, 6.5, 7.0);
  B.color(0x3c4046).box(-1.55, -1.3, 0, 2.85, 6.42, 7.05).box(1.3, 1.55, 0, 2.85, 6.42, 7.05).box(-1.55, 1.55, 2.6, 2.85, 6.42, 7.05);
  B.color(0x1d1e22).box(1.75, 2.15, 1.15, 1.65, 6.44, 6.5);
  G.color(0xe0464b, 1.4).quad(1.82, 2.08, 1.48, 1.6, 6.435, SIGN.white, -1);
  G.color(0x22e07a, 0.9).quad(1.82, 2.08, 1.22, 1.42, 6.435, SIGN.white, -1);
  // vault room (x −6..6, z 7..11): side walls, deposit-box wall, cash tables
  B.color(0x6b7178); k.box(R, -6.3, -6, 0, H, 7, hd); k.box(R, 6, 6.3, 0, H, 7, hd);
  B.color(0x8f969e).floor(-6, 6, 7, hd, 0.006);
  for (let x = -5.6; x < 5.6; x += 0.56) for (let y = 0.35; y < 2.9; y += 0.42) B.color(((x * 7 + y * 3) | 0) % 2 ? 0xb8902e : 0x9c7a2a).box(x + 0.03, x + 0.53, y, y + 0.38, hd - 0.12, hd - 0.02);
  for (let x = -5.6; x < 5.6; x += 0.56) for (let y = 0.35; y < 2.9; y += 0.42) B.color(0x1d1e22).box(x + 0.24, x + 0.32, y + 0.16, y + 0.22, hd - 0.14, hd - 0.12);
  for (const sx of [-1, 1]) { B.color(0x4a4e55); k.box(R, sx * 5.6 - 0.9, sx * 5.6 + 0.9, 0, 0.8, 7.5, 10.6); }
  const stacks = [];
  for (const sx of [-1, 1]) for (const z of [8.0, 9.05, 10.1]) stacks.push({ x: sx * 5.6, y: 0.8, z });
  rob.vault = {
    x: 0, z: 6.75, y: 1.3, r: 1.22, hinge: [-1.3, 6.5], drill: { x: 0, z: 5.95 }, keypad: { x: 1.95, z: 5.95 },
    stacks, boxes: [{ x: -2.2, z: 10.3 }, { x: 0, z: 10.3 }, { x: 2.2, z: 10.3 }], inside: { x0: -6, x1: 6, z0: 7, z1: hd },
  };
  G.color(0xfff1d0, 1.3).ceil(-1.2, 1.2, 8.4, 9.6, H - 0.02, SIGN.white);
  // lobby: ATMs (west wall), bench (east wall), info desk, plants
  for (const z of [-7.2, -5.4]) {
    B.color(0x2a2d33); k.box(R, -hw, -hw + 0.55, 0, 1.9, z - 0.45, z + 0.45);
    G.color(0x7fd3ff, 1.0).quadX(-hw + 0.56, z - 0.28, z + 0.28, 1.15, 1.55, SIGN.white, 1);
    G.color(0x2f7dd1, 1.2).box(-hw + 0.1, -hw + 0.55, 1.9, 2.15, z - 0.45, z + 0.45, SIGN.white);
  }
  B.color(0x3a2414); k.box(R, hw - 0.9, hw - 0.3, 0, 0.45, -8.4, -3.6);
  B.color(0x8a1820).box(hw - 0.95, hw - 0.25, 0.45, 0.55, -8.4, -3.6).box(hw - 0.35, hw - 0.25, 0.55, 1.1, -8.4, -3.6);
  B.color(0x3a2414); k.box(R, 3.2, 5.6, 0, 1.0, -8.8, -8.0);
  B.color(0xe8e2d4).box(3.15, 5.65, 1.0, 1.05, -8.85, -7.95);
  k.plant(R, -hw + 0.7, -hd + 0.7); k.plant(R, hw - 0.7, -hd + 0.7); k.plant(R, -hw + 0.7, -1.0); k.plant(R, 5.6, -1.0);
  rob.guard = { x: -7.6, z: -8.6, yaw: 0.7 };
  rob.swat = { x: 0, z: -hd + 1.6 };
  rob.logo = { x: -2, y: 3.15, z: 0.29, yaw: Math.PI, w: 5.2, h: 0.62 };
  R.staff.push({ role: 'customer', x: -7, z: -0.9, yaw: 0, outfit: OUT.cust1, seed: 5121 });
  R.staff.push({ role: 'customer', x: -0.6, z: -2.9, yaw: 0.1, outfit: OUT.cust2, female: true, seed: 5122 });
  rob.extras.push({ x: -3, z: -0.9, yaw: 0, seed: 5123 }, { x: hw - 0.7, z: -6.2, yaw: -Math.PI / 2, pose: 'sit', female: true, seed: 5124 });
  R.lights.push({ x: -2, y: 3.0, z: -3.5, color: 0xfff1de, intensity: 0.7, distance: 22 });
  R.lights.push({ x: 0, y: 3.0, z: 9.0, color: 0xffe2b0, intensity: 0.8, distance: 9 });
}

// ------------------------------------------------------------------------------------------------ jeweller
function jeweller(R, k) {
  R.W = 12; R.D = 10;
  k.shell(R, 0x2a1d14, 0xf2ead8, 0x1d1e22, 0x2a2b30, 1.0, 0xd9a93a);
  const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2;
  const rob = R.rob = { type: 'jeweller', tellers: [], extras: [], cases: [] };
  const caseAt = (x, z, hx, hz) => {
    B.color(0x15161a); k.box(R, x - hx, x + hx, 0, 0.85, z - hz, z + hz);
    B.color(0x6b1622).box(x - hx + 0.04, x + hx - 0.04, 0.85, 0.86, z - hz + 0.04, z + hz - 0.04);
    G.color(0xd9a93a, 1.1).box(x - hx, x + hx, 0.8, 0.84, z - hz - 0.01, z - hz + 0.01, SIGN.white);
    R.boxes.push({ x, y: 1.08, z, hx, hy: 0.23, hz });           // the glass top blocks too (until smashed it is in the way)
    rob.cases.push({ x, z, hx, hz, y: 0.86 });
  };
  for (const z of [-2.6, -0.4, 1.8]) { caseAt(-hw + 0.7, z, 0.35, 0.85); caseAt(hw - 0.7, z, 0.35, 0.85); }
  caseAt(-1.1, -0.9, 0.75, 0.38); caseAt(1.1, -0.9, 0.75, 0.38);
  caseAt(-1.8, 2.9, 1.3, 0.32); caseAt(1.8, 2.9, 1.3, 0.32);
  // back wall: mirrored panels, gold trim, safe
  for (const x of [-3.6, 0, 3.6]) { B.color(0x2a1d14).quad(x - 1.4, x + 1.4, 1.0, 3.0, hd - 0.03, null, -1); G.color(0xffffff, 0.75).quad(x - 1.25, x + 1.25, 1.12, 2.88, hd - 0.05, SIGN.mirror, -1); }
  G.color(0xffcf6a, 1.4).box(-hw, hw, 3.1, 3.18, hd - 0.1, hd - 0.02, SIGN.white);
  B.color(0x3c4046); k.box(R, hw - 1.6, hw - 0.4, 0, 1.3, hd - 0.9, hd - 0.1);
  B.color(0xb8902e).cyl(hw - 1.0, hd - 0.92, 0.16, 0.6, 0.64, 10);
  for (const [x, z] of [[-hw + 0.6, -hd + 0.6], [hw - 0.6, -hd + 0.6]]) k.plant(R, x, z);
  rob.owner = { x: 0, z: 4.1, yaw: Math.PI };
  rob.logo = { x: 0, y: 3.35, z: hd - 0.06, yaw: Math.PI, w: 4.2, h: 0.5 };
  R.staff.push({ role: 'customer', x: -2.6, z: -2.2, yaw: -0.6, outfit: OUT.cust2, female: true, seed: 5221 });
  rob.extras.push({ x: 2.4, z: 1.6, yaw: 0.3, seed: 5222 });
  R.lights.push({ x: 0, y: 3.0, z: 0.5, color: 0xfff4dc, intensity: 0.95, distance: 15 });
}

// ------------------------------------------------------------------------------------------------ corner shops
const SHOP_LOOK = {
  bufe: { wall: 0xd86a2a, top: 0xf6e6cc, floor: [0xd8d2c4, 0xb9b1a0], stripe: 0xff8a3d, accent: 0xff8a3d, fridge: true, outfit: OUT.clerk },
  bakkal: { wall: 0x3e7a44, top: 0xf2efe6, floor: [0xd9c9a8, 0xbca988], stripe: 0x4fb35a, accent: 0x4fb35a, fridge: true, outfit: OUT.clerk },
  benzin: { wall: 0x1f5f8b, top: 0xeef2f5, floor: [0xe6e8ea, 0xc9ced3], stripe: 0x2f9bd8, accent: 0x2f9bd8, fridge: true, cans: true, outfit: OUT.cashierG },
};
function corner(kind) {
  return (R, k) => {
    const L = SHOP_LOOK[kind];
    R.W = 10; R.D = 8;
    k.shell(R, L.wall, L.top, L.floor[0], L.floor[1], 0.8, L.stripe);
    const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2;
    const rob = R.rob = { type: 'shop', tellers: [{ x: 3.1, z: 3.0 }], extras: [], cases: [] };
    const goods = [0xc0202a, 0xf2efe6, 0x1f5fb8, 0xe0a526, 0x2f8a3a, 0xff7a29, 0x7a2d6b];
    for (const z of [-1.2, 1.0]) {
      B.color(0xc9ced3); k.box(R, -3.7, -1.8, 0, 1.55, z - 0.3, z + 0.3);
      for (let s = 0; s < 3; s++) for (let i = 0; i < 7; i++) {
        const x = -3.62 + i * 0.25, y = 0.3 + s * 0.45;
        B.color(goods[(i * 3 + s * 5 + (z > 0 ? 1 : 0)) % goods.length]).box(x, x + 0.22, y, y + 0.28, z - 0.34, z - 0.3).box(x, x + 0.22, y, y + 0.28, z + 0.3, z + 0.34);
      }
    }
    if (L.fridge) for (let i = 0; i < 3; i++) {
      const z = -2.8 + i * 1.1;
      B.color(0x2a2d33); k.box(R, -hw, -hw + 0.75, 0, 2.1, z - 0.52, z + 0.52);
      G.color(0xcfeeff, 0.95).quadX(-hw + 0.76, z - 0.46, z + 0.46, 0.15, 1.95, SIGN.white, 1);
      for (let s = 0; s < 4; s++) B.color(goods[(i + s) % goods.length]).box(-hw + 0.78, -hw + 0.8, 0.35 + s * 0.45, 0.6 + s * 0.45, z - 0.4, z + 0.4);
    }
    if (L.cans) for (let i = 0; i < 6; i++) B.color(i % 2 ? 0xe0a526 : 0x2f8a3a).cyl(-hw + 1.2 + i * 0.35, -hd + 0.5, 0.12, 0, 0.42, 8);
    // counter + till + cigarettes / lottery rack behind
    B.color(0x5a3d26); k.box(R, 1.8, 4.4, 0, 1.0, 1.6, 2.3);
    B.color(L.top).box(1.75, 4.45, 1.0, 1.05, 1.55, 2.35);
    B.color(0x1d1e22).box(2.7, 3.3, 1.05, 1.28, 1.75, 2.15);
    G.color(0x7cff6a, 1.1).quad(2.78, 3.22, 1.15, 1.26, 1.74, SIGN.white, -1);
    for (let i = 0; i < 10; i++) G.color(goods[i % goods.length], 0.9).box(1.9 + i * 0.25, 2.1 + i * 0.25, 1.6, 2.2, hd - 0.12, hd - 0.04, SIGN.white);
    G.color(L.accent, 1.3).box(1.6, 4.6, 2.35, 2.5, hd - 0.1, hd - 0.02, SIGN.white);
    rob.register = { x: 3.0, y: 1.28, z: 1.95 };
    R.staff.push({ role: 'staff', x: 3.1, z: 3.0, yaw: Math.PI, outfit: L.outfit, seed: kind === 'bufe' ? 5301 : kind === 'bakkal' ? 5302 : 5303 });
    R.staff.push({ role: 'customer', x: -3.0, z: -0.1, yaw: -Math.PI / 2, outfit: OUT.cust1, seed: 5311 + kind.length });
    rob.logo = { x: 3.1, y: 2.9, z: hd - 0.05, yaw: Math.PI, w: 3.0, h: 0.42 };
    R.lights.push({ x: 0, y: 3.0, z: 0, color: 0xfff1de, intensity: 0.85, distance: 13 });
  };
}

// ------------------------------------------------------------------------------------------------ fence
function fence(R, k) {
  R.W = 9; R.D = 8;
  k.shell(R, 0x4a3a2a, 0x8a7a62, 0x5a4a3a, 0x4a3a2c, 1.0, 0x9a7b4f);
  const { body: B, glow: G } = R, hw = R.W / 2, hd = R.D / 2;
  R.rob = { type: 'fence', tellers: [], extras: [], cases: [] };
  B.color(0x3a2414); k.box(R, -2.6, 2.6, 0, 1.0, 1.4, 2.0);
  B.color(0x6b5a44).box(-2.65, 2.65, 1.0, 1.05, 1.35, 2.05);
  B.color(0xb8902e).cyl(-1.6, 1.7, 0.18, 1.05, 1.08, 10).cyl(-1.6, 1.7, 0.03, 1.08, 1.5, 6).box(-1.95, -1.25, 1.48, 1.52, 1.68, 1.72);
  for (const x of [-hw + 0.4, hw - 0.4]) {
    B.color(0x5a4a3a); k.box(R, x - 0.35, x + 0.35, 0, 2.6, -2.8, 2.8);
    for (let i = 0; i < 18; i++) B.color([0x9aa3ab, 0xb87333, 0x2a2d33, 0x6b1622, 0xe0a526][i % 5]).box(x - 0.3, x + 0.3, 0.3 + (i % 4) * 0.6, 0.55 + (i % 4) * 0.6, -2.6 + (i / 4 | 0) * 1.2, -2.2 + (i / 4 | 0) * 1.2);
  }
  for (let i = 0; i < 5; i++) B.color(0x2a2a2c).cyl(-2.4 + i * 0.5, -hd + 1.2, 0.3, 0, 0.18, 10);       // old tyres
  G.color(0xffd9a0, 1.2).box(-0.5, 0.5, 3.0, 3.06, -0.5, 0.5, SIGN.white);
  R.spots = [{ id: 'fence', x: 0, z: 0.6, r: 1.3, label: 'Tefeciyle pazarlık et', short: 'Pazarlık' }];
  R.staff.push({ role: 'staff', x: 0, z: 2.8, yaw: Math.PI, outfit: OUT.tefeci, seed: 5401 });
  R.lights.push({ x: 0, y: 2.9, z: 0.5, color: 0xffc98a, intensity: 0.85, distance: 11 });
}

const ROOMS = { bank, jeweller, bufe: corner('bufe'), bakkal: corner('bakkal'), benzin: corner('benzin'), fence };
for (const [kind, fn] of Object.entries(ROOMS)) {
  ROOM_BUILDERS[kind] = (R, k) => { R.spots = []; fn(R, k); R.talk = null; };
}
export const ROBBERY_ROOMS = Object.keys(ROOMS);
