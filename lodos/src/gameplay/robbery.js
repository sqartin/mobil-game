// robbery — banks, jewellers, small hold-ups and the armoured cash truck (San Andreas / GTA style). Registered system
// 'robbery' (after the leisure / property / gym systems). Data + balance: robberyData.js; rooms: world/robberyRooms.js
// (registered into interiorRooms.ROOM_BUILDERS); HUD card: robberyUI.js; truck: robberyTruck.js.
//
// Places (gameplay/venues.js picks a real building near each target, lit sign + door ring; map badges 'bank', 'jewel',
// 'fence', 'cashvan' with labels — registered here into ui/minimapIcons PLACE / GLYPH_EXTRA):
//   4 banks (Levent, Beşiktaş | Üsküdar, Kadıköy), 3 kuyumcu, 4 corner shops (büfe / bakkal / benzinlik market), 2 fences;
//   the existing Boğaz Burger interiors ('food') can be held up too.
// Flow inside a robbable room (activities.interiors, any of them):
//   · drawing a gun starts the robbery: staff hands up, customers cower or run for the door, wanted.suppressed while
//     inside (the police answer when you come out — the room is 600 m above the street); the alarm timer runs
//     (bank: silent alarm, BANK.alarm s; kuyumcu: loud alarm; shops: short).
//   · aim at a teller / cashier (AIM held or touch toggle; firing also counts): the drawer meter fills (faster after a
//     shot in the air = panic), then the cash goes into the BAG ("Ganimet").
//   · bank extras: the guard fights back (75 %) or surrenders; aim at the manager in his glass office until he gives in
//     and escort him to the vault keypad (he walks ahead while you stay within 7 m) — or burn through the door with the
//     thermal drill (interact taps keep the pressure in the green band; overheating stalls it) — or a C4 charge (bought
//     from the fence, eventUI action plate; a rocket hit opens it too). Vault: 6 cash pallets (heavy: every pallet slows
//     the sprint), 3 deposit boxes. Once the timer runs out the police have the branch surrounded and special-forces
//     pairs come in through the door.
//   · kuyumcu: smash the display cases (shoot them, punch them or interact "Vitrini kır"), standing next to a broken case
//     grabs its jewels; the owner may have a shotgun.
//   · leaving the room with the robbery started: wanted level STARS[...] (+1 when the timer ran out / someone was killed),
//     police cordon (roadblock, cars, a swat van for vault jobs), holdMin so it cannot drop at once. The loot stays HOT.
// Escape: the bag is paid out ("banked") only when the wanted level drops to 0 (lose the police, or Pay'n'Spray), or by
//   hiding in an owned home / garage (property). Wasted: DROP_ON_DEATH of the cash is dropped on the street as money
//   pickups, the rest + jewels are lost; busted: everything is confiscated. Jewels become stash items after the escape;
//   the fence buys them at FENCE_RATE × a daily swing, and sells C4.
// Cooldown: a robbed site stays closed COOLDOWN[type] game days (own day counter from sky.timeOfDay wraps).
// News: headline() → a radio news line about the last robbery (audio/radio.js {haber}, for about a day, 3 reads).
// API: sites ([{ id, type, name, sub, venue }]), venue(id), room (live robbery state | null), bag { cash, jewels,
//      jewelValue, weight, hot, kind }, store { day, cool, jewels { count, value }, c4, stats }, sprintMul (0.6..1,
//      read by entities/playerFoot.js), truck (robberyTruck API), fencePrice() → ₺ per nominal ₺, headline(),
//      enter(id) → bool (walk-in, tests), bankLoot() (force the payout), reset(), dispose(); ui (robberyUI).
// Events: 'robbery:start' { type, site }, 'robbery:loot' { amount, kind, total }, 'robbery:alarm' { type, site },
//         'robbery:escape' { cash, jewels }, 'robbery:lost' { cash, reason }, 'robbery:vault' { how }, 'robbery:fence' { count, cash }.
import * as THREE from 'three';
import { createVenues } from './venues.js';
import { INTERIOR_LAYER } from '../world/interiors.js';
import '../world/robberyRooms.js';
import { Kit } from '../world/buildingSigns.js';
import { setOutfit } from '../entities/characterModel.js';
import { isLowEnd } from '../core/config.js';
import { SYSTEM_NAMES } from '../systemNames.js';
import { PLACE, GLYPH_EXTRA } from '../ui/minimapIcons.js';
import { createRobberyUI } from './robberyUI.js';
import { createEventUI } from './eventUI.js';
import { createTruck } from './robberyTruck.js';
import {
  BANKS, JEWELLERS, SHOPS, FENCES, HOLDUP_KINDS, BANK, JEWEL, SHOP, FENCE_RATE, C4_PRICE, COOLDOWN, STARS, CARRY,
  DROP_ON_DEATH, TXT, lira, hash01,
} from './robberyData.js';

const SLOT = 'robbery';
const real = (s) => !!s && s.isStub !== true;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ROB_ROOMS = { bank: 'bank', jeweller: 'jeweller', bufe: 'shop', bakkal: 'shop', benzin: 'shop', food: 'shop' };
const AIM_CONE = 0.3, AIM_RANGE = 16, PANIC = 8;
const OUT = {
  guard: { top: 'uniform', bottom: 'pants', hat: 'policecap', hatColor: 0x2a2d33, glasses: false, topColor: 0x3a3f47, accent: 0xd9b24a, bottomColor: 0x23262b, shoeColor: 0x111111 },
  manager: { top: 'suit', bottom: 'pants', hat: null, glasses: true, topColor: 0x22252b, accent: 0xe6e2d8, bottomColor: 0x22252b, shoeColor: 0x1a1a1c },
  owner: { top: 'long', bottom: 'pants', hat: null, glasses: true, topColor: 0x5a3d26, bottomColor: 0x22252b, shoeColor: 0x2a1a12 },
  cust: [{ top: 'tee', bottom: 'pants', topColor: 0x4ea8de, bottomColor: 0x2b2f36, shoeColor: 0xe9e6df, hat: null, glasses: false }, { top: 'long', bottom: 'skirt', topColor: 0xe0674f, bottomColor: 0x22252b, shoeColor: 0x111111, hat: null, glasses: true }],
};
const fresh = () => ({ day: 0, cool: {}, jewels: { count: 0, value: 0 }, c4: 0, stats: { banks: 0, vaults: 0, jewellers: 0, shops: 0, trucks: 0, banked: 0, lost: 0 }, news: null });

// ------------------------------------------------------------------------------------------------ map badges
let iconsDone = false;
function registerIcons() {
  if (iconsDone || !PLACE || !GLYPH_EXTRA) return;
  iconsDone = true;
  PLACE.bank = { color: '#2f6fb8', label: 'Banka', prio: 62 };
  PLACE.jewel = { color: '#c9a227', label: 'Kuyumcu', prio: 61 };
  PLACE.fence = { color: '#8a6a3e', label: 'Tefeci', prio: 60 };
  PLACE.cashvan = { color: '#5f8a3e', label: 'Para nakil aracı', prio: 90 };
  GLYPH_EXTRA.bank = (c) => {
    c.beginPath(); c.moveTo(0, -0.66); c.lineTo(0.66, -0.3); c.lineTo(-0.66, -0.3); c.closePath(); c.fill();
    for (const x of [-0.46, -0.15, 0.15, 0.46]) c.fillRect(x - 0.08, -0.22, 0.16, 0.62);
    c.fillRect(-0.68, 0.44, 1.36, 0.16);
  };
  GLYPH_EXTRA.jewel = (c) => {
    c.beginPath(); c.moveTo(-0.62, -0.18); c.lineTo(-0.34, -0.52); c.lineTo(0.34, -0.52); c.lineTo(0.62, -0.18); c.lineTo(0, 0.62); c.closePath(); c.fill();
  };
  GLYPH_EXTRA.fence = (c, bg) => {
    c.beginPath(); c.arc(0, 0, 0.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = bg; c.beginPath(); c.moveTo(-0.34, -0.1); c.lineTo(0.0, -0.42); c.lineTo(0.34, -0.1); c.lineTo(0.0, 0.42); c.closePath(); c.fill();
  };
  GLYPH_EXTRA.cashvan = (c, bg) => {
    c.fillRect(-0.7, -0.36, 0.98, 0.62); c.beginPath(); c.moveTo(0.3, -0.18); c.lineTo(0.56, -0.18); c.lineTo(0.72, 0.04); c.lineTo(0.72, 0.26); c.lineTo(0.3, 0.26); c.closePath(); c.fill();
    c.beginPath(); c.arc(-0.42, 0.34, 0.15, 0, Math.PI * 2); c.moveTo(0.58, 0.34); c.arc(0.44, 0.34, 0.15, 0, Math.PI * 2); c.fill();
    c.fillStyle = bg; c.font = "800 0.5px 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('₺', -0.2, -0.04);
  };
}

// ------------------------------------------------------------------------------------------------ props (geometry)
function logoTexture(name, sub, color) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 64;
  const c = cv.getContext('2d');
  const hex = '#' + (color >>> 0).toString(16).padStart(6, '0');
  c.fillStyle = '#0f1116'; c.fillRect(0, 0, 512, 64);
  c.fillStyle = hex; c.fillRect(0, 58, 512, 6);
  c.fillStyle = '#f4efe2'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const text = name.toLocaleUpperCase('tr-TR') + (sub ? '  ·  ' + sub.toLocaleUpperCase('tr-TR') : '');
  let size = 36;
  c.font = `800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
  const tw = c.measureText(text).width;
  if (tw > 480) { size = Math.max(16, Math.floor(size * 480 / tw)); c.font = `800 ${size}px 'Barlow Condensed', 'Arial Narrow', sans-serif`; }
  c.fillText(text, 256, 31);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let geoCache = null;
function propGeometry() {
  if (geoCache) return geoCache;
  const door = new Kit();
  // round vault door in the X–Y plane (built along Y then turned): steel disc, rim, wheel handle, bolts
  door.color(0x8f969e).cyl(0, 0, 1.22, -0.22, 0.22, 24);
  door.color(0x5d636a).cyl(0, 0, 1.0, 0.22, 0.27, 20);
  door.color(0xc0c4ca).cyl(0, 0, 0.14, 0.27, 0.48, 10);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; const s = Math.sin(a), co = Math.cos(a); door.color(0xd9dde2).box(-0.6 * Math.abs(co) - 0.05, 0.6 * Math.abs(co) + 0.05, 0.4, 0.46, -0.6 * Math.abs(s) - 0.05, 0.6 * Math.abs(s) + 0.05); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; door.color(0x3c4046).cyl(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0.05, 0.22, 0.3, 6); }
  const cash = new Kit();
  // one cash pallet: bundles of banknotes in a 3 × 4 × 3 stack on a wooden pallet (footprint 1.5 × 0.95 m)
  cash.color(0x6b4428).box(-0.75, 0.75, 0, 0.12, -0.48, 0.48);
  for (let y = 0; y < 3; y++) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -0.66 + i * 0.34, z = -0.36 + j * 0.3, yy = 0.12 + y * 0.17;
    cash.color((i + j + y) % 3 ? 0x7aa05a : 0xc9b27a).box(x, x + 0.3, yy, yy + 0.16, z, z + 0.26);
    cash.color(0xe8e2d0).box(x + 0.12, x + 0.18, yy - 0.002, yy + 0.162, z - 0.002, z + 0.262);
  }
  const tray = new Kit();
  // jewel tray, unit footprint (scaled per case): velvet pads with gold chains, rings and gems
  tray.color(0x15161a).box(-0.5, 0.5, 0, 0.02, -0.5, 0.5);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    const x = -0.4 + i * 0.16, z = -0.33 + j * 0.33;
    tray.color((i + j) % 3 === 0 ? 0xe8f4ff : (i + j) % 3 === 1 ? 0xffcf4a : 0xd9a93a).box(x - 0.04, x + 0.04, 0.02, 0.07 + ((i * j) % 2) * 0.03, z - 0.06, z + 0.06);
  }
  const tool = new Kit();
  tool.color(0xd86a2a).box(-0.22, 0.22, -0.22, 0.22, 0, 0.5).color(0x2a2d33).box(-0.08, 0.08, -0.08, 0.08, 0.5, 0.95);
  const c4 = new Kit();
  c4.color(0xd9d2b8).box(-0.16, 0.16, -0.1, 0.1, 0, 0.12).color(0xe0464b).box(-0.04, 0.04, 0.1, 0.14, 0.04, 0.12);
  geoCache = { door: door.build(), cash: cash.build(), tray: tray.build(), tool: tool.build(), c4: c4.build(), glass: new THREE.BoxGeometry(1, 1, 1) };
  return geoCache;
}

export function createRobbery(game) {
  const lowEnd = isLowEnd(game.quality);
  let store = fresh(), venues = null, ui = null, evUI = null, truck = null, offs = [], room = null, fenceOpen = false;
  const bag = { cash: 0, jewels: 0, jewelValue: 0, weight: 0, hot: false, kind: '', site: null };
  const sites = [];
  const mats = {
    body: new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }),
    glass: new THREE.MeshLambertMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.28, depthWrite: false, fog: false }),
  };
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  let promptKey = null, lastDoor = null, lastTod = -1, prevSuppressed = null, alarmLoop = null, layerT = 0, shotT = 99, claimOn = false;
  const want = { text: null, short: null, fn: null, prio: -1 };

  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('robbery', 'robbery', err); return undefined; } };
  const U = () => (real(game.ui) ? game.ui : null);
  const I = () => (real(game.activities) ? game.activities.interiors : null);
  const P = () => game.player;
  const rnd = () => (game.rng && typeof game.rng.next === 'function' ? game.rng.next() : Math.random());
  const range = (r) => Math.round((r[0] + rnd() * (r[1] - r[0])) / 50) * 50;
  const notify = (t, s = 4) => { const u = U(); if (u) safe(() => u.notify(t, { seconds: s })); };
  const sound = (n, o) => safe(() => game.audio.play(n, o));
  const persist = () => safe(() => game.save.set(SLOT, store));
  const isPlayer = (e) => { const p = P(); return !!p && !!e && (e === p || e === p.character); };
  function load() {
    const d = safe(() => game.save.get(SLOT, null));
    store = fresh();
    if (d && typeof d === 'object') {
      store.day = Math.max(0, Math.round(num(d.day)));
      if (d.cool && typeof d.cool === 'object') for (const k in d.cool) store.cool[k] = num(d.cool[k]);
      if (d.jewels) { store.jewels.count = Math.max(0, num(d.jewels.count) | 0); store.jewels.value = Math.max(0, num(d.jewels.value)); }
      store.c4 = Math.max(0, num(d.c4) | 0);
      if (d.stats) for (const k in store.stats) store.stats[k] = num(d.stats[k]);
      if (d.news && typeof d.news.text === 'string') store.news = { text: d.news.text, day: num(d.news.day), reads: num(d.news.reads) };
    }
  }
  function emptyBag() { bag.cash = 0; bag.jewels = 0; bag.jewelValue = 0; bag.weight = 0; bag.hot = false; bag.kind = ''; bag.site = null; }
  function addLoot(amount, kind, weight = 0, jewel = false) {
    if (jewel) { bag.jewels++; bag.jewelValue += amount; } else bag.cash += amount;
    bag.weight += weight;
    if (!bag.kind) bag.kind = kind;
    game.events.emit('robbery:loot', { amount, kind, total: bag.cash });
  }

  // ------------------------------------------------------------------ prompts
  function setPrompt(text, short) {
    const key = text || null;
    if (key === promptKey) return;
    promptKey = key;
    const u = U();
    if (u) safe(() => u.prompt(key ? 'interact' : null, key || undefined));
    safe(() => game.input.setPrompt('interact', key ? short || 'Al' : null));
  }
  function offer(prio, text, short, fn) { if (prio > want.prio) { want.prio = prio; want.text = text; want.short = short; want.fn = fn; } }
  function claimC4(on) {
    const e = eventUI();
    if (!e || on === claimOn) return;
    claimOn = on;
    if (on) safe(() => e.claim('robbery', { text: 'C4 yerleştir', sub: `Kasa kapısı · ${store.c4} adet`, icon: 'stop', prio: 6, onPress: () => placeC4() }));
    else safe(() => e.release('robbery'));
  }
  function eventUI() {
    if (evUI) return evUI;
    const j = game.jobs;
    if (real(j) && j.ui) return j.ui;
    evUI = safe(() => createEventUI(game)) || null;
    return evUI;
  }

  // ------------------------------------------------------------------ day / cooldown
  function closedFor(id) { return Math.max(0, num(store.cool[id]) - store.day); }
  function canEnter(v) {
    const d = closedFor(v.id);
    if (d > 0) { notify(TXT.closed(v.name, d)); return false; }
    return true;
  }

  // ------------------------------------------------------------------ sites
  function avoidPoints() {
    const out = [];
    const push = (o, r = 34) => { if (!o) return; const d = o.door || o; if (Number.isFinite(d.x) && Number.isFinite(d.z)) out.push({ x: d.x, z: d.z, r }); };
    // every other module's venues (casino, salon, dating, fights, kahvehane …): any system with .venue / .venues.list
    for (const name of SYSTEM_NAMES) safe(() => {
      const s = game[name];
      if (!real(s) || name === 'robbery') return;
      if (s.venue) push(s.venue);
      if (s.venues && Array.isArray(s.venues.list)) for (const v of s.venues.list) push(v);
    });
    safe(() => { const g = game.gym; if (real(g) && Array.isArray(g.sites)) for (const s of g.sites) push(s); });
    safe(() => { const pr = game.property; if (real(pr) && Array.isArray(pr.list)) for (const p of pr.list) push(p); });
    safe(() => { const m = game.modShop; if (real(m) && m.sites) for (const k of Object.keys(m.sites)) if (Array.isArray(m.sites[k])) for (const s of m.sites[k]) push(s, 28); });
    return out;
  }
  function addSites() {
    venues = createVenues(game, { interiors: I });
    const avoid = avoidPoints();
    const add = (s, type, room, color, badge, label) => {
      const v = venues.add({ id: s.id, room, name: s.name, sub: s.sub, label: s.sub, color, badge, blipLabel: label, target: s.target, avoid, canEnter, site: s, robType: type, signScale: type === 'bank' ? 1.5 : type === 'jeweller' ? 1.3 : 1.1 });
      sites.push({ id: s.id, type, name: s.name, sub: s.sub, venue: v, def: s });
    };
    for (const b of BANKS) add(b, 'bank', 'bank', b.color, 'bank', `Banka · ${b.name} ${b.sub}`);
    for (const j of JEWELLERS) add(j, 'jeweller', 'jeweller', j.color, 'jewel', `Kuyumcu · ${j.name}`);
    for (const s of SHOPS) add(s, 'shop', s.room, s.color, 'shop', s.name);
    for (const f of FENCES) add(f, 'fence', 'fence', f.color, 'fence', `Tefeci · ${f.name}`);
  }

  // ------------------------------------------------------------------ room setup / teardown
  function W(lx, ly, lz, out) { return out.set(room.a.x + lx, room.a.y + ly, room.a.z + lz); }
  function layer(o) { if (o) o.traverse((c) => c.layers.set(INTERIOR_LAYER)); }
  function mkChar(o, outfit) {
    const ch = safe(() => game.characters.create({ preset: 'civilian', seed: o.seed || 5000, position: [room.a.x + o.x, room.a.y, room.a.z + o.z], yaw: num(o.yaw), kind: 'ped', team: 'civilian', name: o.name || 'Müşteri' }));
    if (!ch) return null;
    if (outfit) safe(() => setOutfit(ch, outfit));
    safe(() => ch.face(num(o.yaw)));
    if (o.pose) safe(() => ch.setPose(o.pose));
    layer(ch.group);
    room.chars.push(ch);
    return ch;
  }
  function mkNpc(o) {
    if (!real(game.npcs)) return null;
    const n = safe(() => game.npcs.spawn({ preset: o.preset || 'civilian', seed: o.seed, name: o.name, team: o.team || 'civilian', position: [room.a.x + o.x, room.a.y, room.a.z + o.z], yaw: num(o.yaw), weapon: o.weapon, accuracy: num(o.accuracy, 0.45), health: o.health || 100, behavior: o.behavior || 'idle', tag: 'robbery', cover: o.cover }));
    if (!n || !n.character) return null;
    if (o.outfit) safe(() => setOutfit(n.character, o.outfit));
    safe(() => n.character.face(num(o.yaw)));
    layer(n.character.group);
    room.npcs.push(n);
    return n;
  }
  function inst(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; room.group.add(m); return m; }
  function setInst(mesh, i, x, y, z, sx, sy, sz, yaw = 0) {
    _p.set(x, y, z); _q.setFromAxisAngle(_s.set(0, 1, 0), yaw); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m); mesh.instanceMatrix.needsUpdate = true;
  }

  function setup(zone, kind) {
    const it = I();
    if (!it || !it.spec) return;
    const spec = it.spec, a = it.anchor, type = ROB_ROOMS[kind];
    const venueSite = zone.venue && zone.venue.site;
    const site = venueSite ? { id: venueSite.id, name: venueSite.name, sub: venueSite.sub, def: venueSite, area: venueSite.area }
      : { id: zone.id || kind, name: zone.poiLabel || (HOLDUP_KINDS[kind] && HOLDUP_KINDS[kind].label) || 'Dükkân', sub: '', def: { cash: HOLDUP_KINDS[kind] && HOLDUP_KINDS[kind].cash } };
    const rob = spec.rob || { type: 'shop', tellers: [], extras: [], cases: [] };
    room = {
      type, kind, zone, site, spec, rob, a: { x: a.x, y: a.y, z: a.z }, door: zone.door || null,
      group: new THREE.Group(), chars: [], npcs: [], bodies: [], started: false, alarmT: 0, alarmMax: 0, alarmOn: false, cordon: false,
      shots: 0, kills: 0, panic: 0, tellers: [], cases: [], vault: null, manager: null, guard: null, owner: null, swatT: 0, closed: closedFor(site.id) > 0,
      startT: 0, line: '', meter: null, grab: null, fleeing: [],
    };
    room.group.position.set(a.x, a.y, a.z);
    game.scene.add(room.group);
    if (real(game.wanted)) { prevSuppressed = !!game.wanted.suppressed; game.wanted.suppressed = true; }
    // tellers / cashier = the room's staff standing at rob.tellers (food: interiors' cashier)
    const people = it.people || [];
    const cash = type === 'bank' ? BANK.teller : (site.def && site.def.cash) || [400, 900];
    const spots = rob.tellers.length ? rob.tellers : (it.staff ? [{ x: it.staff.position.x - a.x, z: it.staff.position.z - a.z }] : []);
    for (const t of spots) {
      let best = null, bd = 1.5;
      for (const ch of people) { if (ch.interiorRole !== 'staff') continue; const d = Math.hypot(ch.position.x - a.x - t.x, ch.position.z - a.z - t.z); if (d < bd) { bd = d; best = ch; } }
      if (best) room.tellers.push({ ch: best, cash: room.closed ? 0 : range(cash), meter: 0, done: room.closed });
    }
    for (const ch of people) if (ch.interiorRole === 'customer') room.fleeing.push({ ch, flee: room.fleeing.length === 0 && type !== 'shop', gone: false });
    if (!lowEnd) for (const e of rob.extras || []) { const ch = mkChar(e, OUT.cust[(e.seed || 0) % 2]); if (ch) room.fleeing.push({ ch, flee: !e.pose, gone: false }); }
    // logo plate
    if (rob.logo && typeof document !== 'undefined') {
      const lg = rob.logo, def = site.def || {};
      const tex = logoTexture(def.name || site.name, type === 'bank' ? def.sub : '', def.color || 0xe2a640);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(lg.w, lg.h), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
      m.position.set(lg.x, lg.y, lg.z); m.rotation.y = lg.yaw; m.name = 'logo';
      room.group.add(m);
    }
    if (rob.glass && rob.glass.length) {
      const k = new Kit();
      for (const g of rob.glass) k.quad(g.x0, g.x1, g.y0, g.y1, g.z, null, -1).quad(g.x0, g.x1, g.y0, g.y1, g.z, null, 1);
      const gm = new THREE.Mesh(k.build(), mats.glass); gm.name = 'glass'; gm.renderOrder = 2;
      room.group.add(gm);
    }
    const G = propGeometry();
    if (type === 'bank') setupBank(G);
    else if (type === 'jeweller') setupJeweller(G);
    layer(room.group);
    room.layerT = 0;
  }

  function setupBank(G) {
    const rob = room.rob, v = rob.vault;
    // vault door: pivot at the hinge, disc centred in the gap
    const pivot = new THREE.Group();
    pivot.position.set(v.hinge[0], v.y, v.z);
    const door = new THREE.Mesh(G.door, mats.body);
    door.rotation.x = Math.PI / 2; door.position.set(-v.hinge[0] + v.x, 0, 0);
    pivot.add(door);
    room.group.add(pivot);
    const tool = new THREE.Mesh(G.tool, mats.body); tool.position.set(v.drill.x + 0.35, 0, v.drill.z + 0.25); tool.rotation.x = -0.25; tool.visible = false; room.group.add(tool);
    const c4 = new THREE.Mesh(G.c4, mats.body); c4.position.set(v.x + 0.2, 0.9, v.z - 0.3); c4.rotation.x = Math.PI / 2; c4.visible = false; room.group.add(c4);
    const stacks = inst(G.cash, mats.body, v.stacks.length);
    v.stacks.forEach((s, i) => setInst(stacks, i, s.x, s.y, s.z, 1, 1, 1, Math.PI / 2));
    const phys = game.physics;
    const col = real(phys) ? safe(() => phys.addStaticBox({ position: [room.a.x + v.x, room.a.y + 1.3, room.a.z + v.z], halfExtents: [1.35, 1.3, 0.28] })) : null;
    room.vault = {
      state: room.closed ? 'empty' : 'closed', pivot, tool, c4, stacks, collider: col, angle: 0, openT: 0, how: '',
      heat: 0, progress: 0, stall: 0, noiseT: 0, fuse: 0, codeT: 0,
      stackLeft: v.stacks.map(() => !room.closed), stackValue: v.stacks.map(() => range(BANK.vaultStack)),
      boxLeft: v.boxes.map(() => !room.closed), boxValue: v.boxes.map(() => (rnd() < 0.3 ? -range(JEWEL.caseValue) : range(BANK.depositBox))),
    };
    // manager + guard
    const man = mkChar({ x: rob.manager.x, z: rob.manager.z, yaw: rob.manager.yaw, seed: 5131, name: 'Şube müdürü' }, OUT.manager);
    room.manager = man ? { ch: man, state: 'office', meter: 0, wp: 0 } : null;
    const gd = mkNpc({ x: rob.guard.x, z: rob.guard.z, yaw: rob.guard.yaw, seed: 5141, name: 'Güvenlik', weapon: 'pistol', accuracy: 0.42, health: 120, outfit: OUT.guard, behavior: 'idle' });
    if (gd && gd.inventory && gd.inventory.setHolstered) safe(() => gd.inventory.setHolstered(true));
    room.guard = gd ? { npc: gd, fights: rnd() < BANK.guardFights, reacted: false } : null;
  }
  function setupJeweller(G) {
    const rob = room.rob;
    const glass = inst(G.glass, mats.glass, rob.cases.length);
    const trays = inst(G.tray, mats.body, rob.cases.length);
    rob.cases.forEach((c, i) => {
      setInst(glass, i, c.x, c.y + 0.23, c.z, c.hx * 2, 0.44, c.hz * 2);
      setInst(trays, i, c.x, c.y, c.z, c.hx * 2 - 0.1, 1, c.hz * 2 - 0.1);
      room.cases.push({ ...c, broken: false, taken: room.closed, value: range(JEWEL.caseValue), grabT: 0 });
    });
    glass.renderOrder = 2;
    room.glass = glass; room.trays = trays;
    if (room.closed) rob.cases.forEach((c, i) => setInst(trays, i, c.x, -5, c.z, 0.001, 0.001, 0.001));
    const def = room.site.def || {};
    const armed = !room.closed && rnd() < num(def.armed, 0.5);
    const ow = mkNpc({ x: rob.owner.x, z: rob.owner.z, yaw: rob.owner.yaw, seed: 5231, name: 'Kuyumcu', weapon: armed ? 'shotgun' : undefined, accuracy: 0.4, health: 100, outfit: OUT.owner });
    if (ow && ow.inventory && ow.inventory.setHolstered) safe(() => ow.inventory.setHolstered(true));
    room.owner = ow ? { npc: ow, armed, reacted: false } : null;
  }

  function teardown(viaDoor) {
    const r = room;
    if (!r) return;
    room = null; lastDoor = r.door;
    setPrompt(null); claimC4(false);
    if (alarmLoop) { safe(() => alarmLoop.stop(0.3)); alarmLoop = null; }
    if (ui) { ui.meter(null); }
    if (real(game.wanted) && prevSuppressed !== null) { game.wanted.suppressed = prevSuppressed; prevSuppressed = null; }
    for (const n of r.npcs) safe(() => n.remove());
    for (const ch of r.chars) safe(() => game.characters.remove(ch));
    if (r.vault && r.vault.collider) safe(() => game.physics.removeBody(r.vault.collider));
    game.scene.remove(r.group);
    r.group.traverse((o) => { if (o.isMesh && o.name === 'glass') o.geometry.dispose(); if (o.isMesh && o.name === 'logo') { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    const p = P();
    if (viaDoor && r.started && p && p.alive !== false) leaveWithLoot(r);
  }

  // ------------------------------------------------------------------ robbery start / alarm
  function start(reason) {
    const r = room;
    if (!r || r.started) return;
    r.started = true; r.startT = 0;
    r.alarmMax = r.type === 'bank' ? BANK.alarm : r.type === 'jeweller' ? JEWEL.alarm : 50;
    r.alarmT = r.alarmMax;
    const it = I();
    if (it && !it.scared) safe(() => it.scare(false));
    for (const t of r.tellers) safe(() => t.ch.setPose(t.done ? 'cower' : 'hands_up'));
    for (const f of r.fleeing) { if (f.flee) safe(() => f.ch.setPose(null)); else safe(() => f.ch.setPose('cower')); }
    if (r.manager) safe(() => r.manager.ch.setPose('hands_up'));
    if (r.owner && !r.owner.armed) safe(() => r.owner.npc.setBehavior('cower'));
    if (r.type === 'jeweller' && !r.closed) { alarmLoop = safe(() => game.audio.loop('alarm', { volume: 0.45 })) || null; r.alarmOn = true; notify(TXT.alarmLoud, 3); }
    game.events.emit('robbery:start', { type: r.type, site: r.site.id, reason });
  }
  function onSilentAlarm() {
    const r = room;
    if (!r || r.alarmOn) return;
    r.alarmOn = true;
    notify(TXT.alarmSilent, 3);
    game.events.emit('robbery:alarm', { type: r.type, site: r.site.id });
  }

  // ------------------------------------------------------------------ per-frame room logic
  function aimAt(ch, maxAng = AIM_CONE) {
    if (!ch || ch.alive === false) return false;
    const cr = game.cameraRig;
    if (!real(cr) || typeof cr.aimRay !== 'function') return false;
    cr.aimRay(_o, _d);
    _c.set(ch.position.x - _o.x, ch.position.y + 1.25 - _o.y, ch.position.z - _o.z);
    const d = _c.length();
    if (d > AIM_RANGE || d < 0.3) return false;
    return Math.acos(Math.max(-1, Math.min(1, _c.dot(_d) / d))) < maxAng + 0.25 / d;
  }
  function threatening() {
    const p = P(), inp = game.input;
    return !!p && p.weaponDrawn === true && (p.aiming || shotT < 1.2 || !!safe(() => inp.down('fire')));
  }
  function distL(lx, lz) { const p = P().position; return Math.hypot(p.x - room.a.x - lx, p.z - room.a.z - lz); }
  function moveTo(ch, lx, lz, speed) {
    const dx = room.a.x + lx - ch.position.x, dz = room.a.z + lz - ch.position.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { safe(() => ch.move(0, 0, 0)); return true; }
    safe(() => ch.move(dx / d, dz / d, Math.min(speed, d * 3)));
    return false;
  }

  function roomUpdate(dt) {
    const r = room, p = P();
    if (!p || p.alive === false) return;
    r.layerT -= dt;
    if (r.layerT <= 0) { r.layerT = 0.5; for (const ch of r.chars) layer(ch.group); for (const n of r.npcs) if (n.character) layer(n.character.group); }
    if (!r.started && p.weaponDrawn === true && !r.closed) start('weapon');
    if (r.panic > 0) r.panic -= dt;
    want.prio = -1; want.text = null; want.fn = null;
    r.meter = null; r.line = '';
    if (r.started) {
      r.startT += dt;
      if (r.type !== 'jeweller' && !r.alarmOn && r.startT > 5) onSilentAlarm();
      if (r.alarmOn || r.type !== 'jeweller') {
        r.alarmT -= dt;
        if (r.alarmT <= 0 && !r.cordon) { r.cordon = true; r.alarmT = 0; notify(r.type === 'bank' ? TXT.cordon : 'Polis kapıda! Hemen çık.', 4); sound('siren_chirp'); r.swatT = 4; }
      }
      if (r.cordon && r.type === 'bank') updateSwat(dt);
      fleeUpdate(dt);
    }
    // tellers / cashier
    const th = threatening();
    let aimed = null;
    for (const t of r.tellers) {
      if (t.done) continue;
      if (th && !aimed && aimAt(t.ch)) aimed = t;
    }
    if (aimed) {
      if (!r.started) start('aim');
      aimed.meter += dt / ((r.type === 'bank' ? BANK.tellerTime : SHOP.time) / (r.panic > 0 ? 1.6 : 1));
      if (aimed.meter >= 1) {
        aimed.done = true;
        addLoot(aimed.cash, r.type === 'bank' ? 'teller' : 'register', 0.25);
        sound('money');
        notify(`${r.type === 'bank' ? 'Veznedar' : 'Kasiyer'} kasayı boşalttı: +${lira(aimed.cash)}`, 3);
        safe(() => aimed.ch.setPose('cower'));
      } else r.meter = { label: TXT.filling, f: aimed.meter };
    }
    for (const t of r.tellers) if (t !== aimed && !t.done && t.meter > 0) t.meter = Math.max(0, t.meter - dt * 0.15);
    if (r.type === 'bank') bankUpdate(dt, th);
    else if (r.type === 'jeweller') jewelUpdate(dt);
    // hints
    if (!r.line) {
      const left = r.tellers.filter((t) => !t.done).length;
      if (r.closed) r.line = 'Kasa boş — burası yakın zamanda soyuldu.';
      else if (!r.started) r.line = r.type === 'jeweller' ? 'Silah çek ya da vitrini kır.' : r.type === 'bank' ? 'Silahını çek: soygun başlasın.' : 'Silahını çek ve kasiyere doğrult.';
      else if (left > 0 && r.type !== 'jeweller') r.line = r.type === 'bank' ? `${TXT.aimTeller} (${left} vezne kaldı)` : TXT.aimCashier;
      else r.line = r.cordon ? 'Polis dışarıda: çıkınca çatışma var!' : 'Ganimeti aldın — çıkışa koş!';
    }
    // prompt
    setPrompt(want.text, want.short);
    if (want.fn && safe(() => game.input.pressed('interact')) === true) safe(want.fn);
  }

  function fleeUpdate(dt) {
    const ex = room.spec.exit;
    for (const f of room.fleeing) {
      if (!f.flee || f.gone || !f.ch.alive) continue;
      if (moveTo(f.ch, ex.x, ex.z + 0.2, 5.2)) { f.gone = true; safe(() => f.ch.move(0, 0, 0)); safe(() => f.ch.setVisible(false)); safe(() => f.ch.setPhysics(false)); }
    }
  }
  function updateSwat(dt) {
    const r = room;
    r.swatT -= dt;
    if (r.swatT > 0) return;
    r.swatT = BANK.swatEvery;
    const cap = lowEnd ? 2 : 4;
    const alive = r.npcs.filter((n) => n.swat && n.alive !== false).length;
    const k = Math.min(lowEnd ? 1 : 2, cap - alive);
    const p = P();
    for (let i = 0; i < k; i++) {
      const n = mkNpc({ preset: 'swat', team: 'police', x: r.rob.swat.x + (i ? 0.9 : -0.9), z: r.rob.swat.z, yaw: 0, seed: 5150 + i, name: 'Özel Harekat', weapon: rnd() < 0.5 ? 'smg' : 'rifle', accuracy: 0.42, health: 140 });
      if (!n) continue;
      n.swat = true;
      if (n.character && typeof n.character.armor === 'number') n.character.armor = 50;
      if (p && p.character) safe(() => n.attack(p.character));
    }
    if (k > 0) notify('Özel harekat içeride!', 2.5);
  }

  function bankUpdate(dt, th) {
    const r = room, v = r.vault, rob = r.rob, vd = rob.vault, p = P();
    if (!v) return;
    // guard reaction
    if (r.started && r.guard && !r.guard.reacted && r.startT > 1.0) {
      r.guard.reacted = true;
      const n = r.guard.npc;
      if (n.alive !== false) {
        if (r.guard.fights) { if (n.inventory && n.inventory.setHolstered) safe(() => n.inventory.setHolstered(false)); safe(() => n.attack(p.character)); notify('Güvenlik görevlisi silahına sarıldı!', 2.5); }
        else { safe(() => n.setBehavior('cower')); notify('Güvenlik görevlisi teslim oldu.', 2.5); }
      }
    }
    // manager
    const m = r.manager;
    if (m && m.ch.alive !== false && v.state === 'closed') {
      if (m.state === 'office' || m.state === 'scared') {
        if (th && aimAt(m.ch)) {
          if (!r.started) start('manager');
          m.meter += dt / BANK.managerTime;
          r.meter = { label: 'Müdürü ikna et…', f: m.meter };
          if (m.meter >= 1) { m.state = 'escort'; m.wp = 0; safe(() => m.ch.setPose(null)); notify(TXT.manager, 4); }
        } else if (r.started && m.state === 'office') { m.state = 'scared'; }
      } else if (m.state === 'escort') {
        const near = Math.hypot(p.position.x - m.ch.position.x, p.position.z - m.ch.position.z) < 7;
        const w = rob.managerPath[m.wp];
        if (!near) { safe(() => m.ch.move(0, 0, 0)); r.line = 'Müdür seni bekliyor — yanından ayrılma.'; }
        else if (moveTo(m.ch, w.x, w.z, 1.9)) { m.wp++; if (m.wp >= rob.managerPath.length) { m.state = 'code'; v.state = 'code'; v.codeT = 0; safe(() => m.ch.face(0)); sound('countdown_beep'); } }
        if (near) r.line = 'Müdür kasa kapısına yürüyor…';
      }
    }
    if (v.state === 'code') {
      v.codeT += dt;
      r.meter = { label: TXT.managerCode, f: v.codeT / BANK.codeTime };
      if (m && m.ch.alive === false) { v.state = 'closed'; notify('Müdür öldü — kapıyı başka yoldan aç.'); }
      else if (v.codeT >= BANK.codeTime) { openVault('manager'); if (m) { m.state = 'done'; safe(() => m.ch.setPose('cower')); } }
    }
    // drill / C4 at the door
    const atDoor = distL(vd.drill.x, vd.drill.z) < 1.8;
    if (v.state === 'closed') {
      if (atDoor) offer(5, 'Termal matkabı kur', 'Matkap', () => { v.state = 'drill'; v.heat = 0.45; if (!r.started) start('drill'); r.alarmT = Math.max(0, r.alarmT - 10); sound('metal_scrape'); });
      claimC4(atDoor && store.c4 > 0);
    } else claimC4(false);
    if (v.state === 'drill') {
      v.tool.visible = true;
      const here = distL(vd.drill.x, vd.drill.z) < 2.6;
      if (v.stall > 0) { v.stall -= dt; v.heat = Math.max(0.3, v.heat - dt * 0.4); }
      else if (here) {
        v.heat = Math.max(0, v.heat - dt * 0.22);
        if (v.heat >= 0.35 && v.heat <= 0.8) v.progress += dt / BANK.drill;
        if (v.heat > 0.97) { v.stall = 2.5; notify('Matkap ısındı! Biraz bekle.', 2); sound('gun_empty'); }
        v.noiseT -= dt;
        if (v.noiseT <= 0) { v.noiseT = 0.55; sound('metal_scrape', { volume: 0.5 }); }
      }
      offer(6, 'Basınç ver', 'Bas', () => { v.heat = Math.min(1.05, v.heat + 0.17); });
      r.meter = { label: v.stall > 0 ? 'Matkap soğuyor…' : `${TXT.drill} · ${Math.round(v.progress * 100)}%`, f: v.progress, band: [0.35, 0.8], heat: v.heat };
      r.line = here ? TXT.drillHint : 'Matkabın başına dön.';
      if (v.progress >= 1) { v.tool.visible = false; openVault('drill'); }
    }
    if (v.state === 'c4') {
      v.fuse -= dt;
      r.line = `C4 patlıyor: ${Math.ceil(v.fuse)} — uzaklaş!`;
      if (Math.ceil(v.fuse) !== Math.ceil(v.fuse + dt)) sound('countdown_beep');
      if (v.fuse <= 0) {
        v.c4.visible = false;
        const pos = W(vd.x, 1.0, vd.z - 0.35, new THREE.Vector3());
        if (real(game.combat)) safe(() => game.combat.explode(pos, { radius: 3.6, damage: 90, source: p.character }));
        sound('explosion'); safe(() => game.cameraRig.shake(0.8, 0.7));
        r.alarmT = Math.max(0, r.alarmT - 15);
        openVault('c4');
      }
    }
    // door swing
    if (v.state === 'open' && v.angle > -1.75) { v.angle = Math.max(-1.75, v.angle - dt * (v.how === 'c4' ? 3.5 : 0.75)); v.pivot.rotation.y = v.angle; }
    // vault contents
    if (v.state === 'open' || v.state === 'empty') {
      vd.stacks.forEach((s, i) => {
        if (!v.stackLeft[i] || distL(s.x, s.z) > 1.55) return;
        offer(4, `Parayı torbaya doldur (${lira(v.stackValue[i])})`, 'Doldur', () => { r.grab = { kind: 'stack', i, t: 0 }; });
      });
      vd.boxes.forEach((b, i) => {
        if (!v.boxLeft[i] || distL(b.x, b.z) > 1.3) return;
        offer(3, 'Kiralık kasayı kır', 'Kır', () => { r.grab = { kind: 'box', i, t: 0 }; });
      });
    }
    if (r.grab) {
      const g = r.grab, s = g.kind === 'stack' ? vd.stacks[g.i] : vd.boxes[g.i];
      if (distL(s.x, s.z) > 2.0) r.grab = null;
      else {
        g.t += dt;
        const T = g.kind === 'stack' ? BANK.stackTime : BANK.boxTime;
        r.meter = { label: g.kind === 'stack' ? 'Para torbaya…' : 'Kasa kırılıyor…', f: g.t / T };
        if (g.t >= T) {
          if (g.kind === 'stack') {
            v.stackLeft[g.i] = false; setInst(v.stacks, g.i, s.x, -5, s.z, 0.001, 0.001, 0.001);
            addLoot(v.stackValue[g.i], 'vault', 1); sound('money');
          } else {
            v.boxLeft[g.i] = false;
            const val = v.boxValue[g.i];
            if (val < 0) { addLoot(-val, 'box', 0.1, true); notify(`Kiralık kasadan mücevher çıktı (${lira(-val)} değerinde)`, 3); } else { addLoot(val, 'box', 0.3); notify(`Kiralık kasa: +${lira(val)}`, 2.5); }
            sound('metal_scrape');
          }
          r.grab = null;
        }
      }
    }
    if (v.state === 'open' && !r.line && v.stackLeft.some(Boolean)) r.line = 'Kasa açık: paraları topla (ağır torba = yavaş koşu).';
    else if (v.state === 'closed' && r.started && !r.line && r.tellers.every((t) => t.done)) r.line = 'Kasa: müdürü getir, matkap kur ya da C4 yerleştir.';
  }
  function openVault(how) {
    const v = room && room.vault;
    if (!v || v.state === 'open') return;
    v.state = 'open'; v.how = how;
    if (v.collider) { safe(() => game.physics.removeBody(v.collider)); v.collider = null; }
    room.vaultOpened = true;
    sound(how === 'c4' ? 'metal_scrape' : 'door_open');
    notify('Kasa dairesi açıldı!', 3);
    game.events.emit('robbery:vault', { how });
  }
  function placeC4() {
    const r = room, v = r && r.vault;
    if (!v || v.state !== 'closed' || store.c4 <= 0) return false;
    store.c4--; persist();
    v.state = 'c4'; v.fuse = BANK.c4Fuse; v.c4.visible = true;
    if (!r.started) start('c4');
    claimC4(false);
    sound('countdown_beep');
    return true;
  }

  function jewelUpdate(dt) {
    const r = room, p = P(), ch = p.character;
    let near = null, nd = 1.45;
    for (const c of r.cases) {
      const dx = Math.max(Math.abs(p.position.x - r.a.x - c.x) - c.hx, 0), dz = Math.max(Math.abs(p.position.z - r.a.z - c.z) - c.hz, 0), d = Math.hypot(dx, dz);
      c.d = d;
      if (d < nd && !c.taken) { nd = d; near = c; }
    }
    if (near && !near.broken) {
      if (ch && ch.punching) smash(near);
      else offer(4, 'Vitrini kır', 'Kır', () => { safe(() => ch.punch()); r.grab = { kind: 'smash', c: near, t: 0 }; });
    }
    if (r.grab && r.grab.kind === 'smash') { r.grab.t += dt; if (r.grab.t > 0.3) { smash(r.grab.c); r.grab = null; } }
    for (const c of r.cases) {
      if (!c.broken || c.taken) continue;
      if (c.d < 1.6) {
        c.grabT += dt;
        r.meter = { label: 'Mücevherleri topluyorsun…', f: c.grabT / JEWEL.grabTime };
        if (c.grabT >= JEWEL.grabTime) {
          c.taken = true;
          const i = r.cases.indexOf(c);
          setInst(r.trays, i, c.x, -5, c.z, 0.001, 0.001, 0.001);
          addLoot(c.value, 'jewel', 0.1, true); sound('pickup');
        }
      }
    }
    // owner
    const o = r.owner;
    if (r.started && o && !o.reacted && r.startT > 1.2) {
      o.reacted = true;
      if (o.armed && o.npc.alive !== false) { if (o.npc.inventory && o.npc.inventory.setHolstered) safe(() => o.npc.inventory.setHolstered(false)); safe(() => o.npc.attack(p.character)); notify('Kuyumcu tezgâhın altından pompalıyı çekti!', 3); }
    }
    const left = r.cases.filter((c) => !c.taken).length;
    if (r.started && !r.line) r.line = left ? `Vitrinleri kır, mücevherleri kap (${left} vitrin)` : 'Vitrinler boş — kaç!';
  }
  function smash(c) {
    if (!c || c.broken) return;
    c.broken = true;
    const i = room.cases.indexOf(c);
    setInst(room.glass, i, c.x, -5, c.z, 0.001, 0.001, 0.001);
    sound('glass', { position: W(c.x, 1.0, c.z, _p) });
    if (!room.started) start('smash');
  }

  // ------------------------------------------------------------------ events from combat
  function onShot(e) {
    if (!room || !e || !isPlayer(e.owner)) return;
    shotT = 0;
    room.shots++;
    room.panic = PANIC;
    if (!room.started && !room.closed) start('shot');
    if (room.type === 'jeweller' && real(game.cameraRig)) {
      game.cameraRig.aimRay(_o, _d);
      let best = null, bt = 30;
      for (const c of room.cases) {
        if (c.broken) continue;
        const t = rayBox(_o, _d, room.a.x + c.x - c.hx, room.a.y + c.y, room.a.z + c.z - c.hz, room.a.x + c.x + c.hx, room.a.y + c.y + 0.46, room.a.z + c.z + c.hz);
        if (t >= 0 && t < bt) { bt = t; best = c; }
      }
      if (best) smash(best);
    }
  }
  function rayBox(o, d, x0, y0, z0, x1, y1, z1) {
    let tmin = 0, tmax = 1e9;
    for (const [oo, dd, a, b] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) {
      if (Math.abs(dd) < 1e-6) { if (oo < a || oo > b) return -1; continue; }
      let t0 = (a - oo) / dd, t1 = (b - oo) / dd;
      if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
      tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
      if (tmin > tmax) return -1;
    }
    return tmin;
  }
  function onKill(e) {
    if (!room || !e || !isPlayer(e.owner)) return;
    room.kills++;
  }
  function onExplosion(e) {
    const r = room;
    if (!r || !r.vault || r.vault.state === 'open' || r.vault.state === 'c4' || !e || !e.position) return;
    const vd = r.rob.vault;
    if (Math.hypot(e.position.x - r.a.x - vd.x, e.position.z - r.a.z - vd.z) < 3 && Math.abs(e.position.y - r.a.y - 1.2) < 3) { if (!r.started) start('rocket'); openVault('c4'); }
  }

  // ------------------------------------------------------------------ leaving / escape / banking
  function leaveWithLoot(r) {
    const w = game.wanted, pol = game.police;
    const violent = r.kills > 0 || r.shots > 0;
    let stars = r.type === 'bank' ? (r.vaultOpened ? STARS.vault : STARS.bank) : r.type === 'jeweller' ? STARS.jeweller : (violent ? STARS.shopViolent : STARS.shop);
    if (r.cordon) stars++;
    if (r.kills > 0 && r.type !== 'shop') stars++;
    stars = Math.min(STARS.max, stars);
    if (real(w)) {
      safe(() => w.setLevel(Math.max(num(w.level), stars)));
      if (violent || r.type !== 'shop') safe(() => w.markViolent());
      safe(() => w.holdMin(stars, r.type === 'shop' ? 8 : 25));
    }
    if (real(pol) && typeof pol.force === 'function') {
      if (r.type !== 'shop') safe(() => pol.force('roadblock'));
      const cars = r.type === 'bank' ? 2 : 1;
      for (let i = 0; i < cars; i++) safe(() => pol.force('car'));
      if (r.vaultOpened || (r.type === 'bank' && r.cordon)) safe(() => pol.force('swat'));
    }
    bag.hot = bag.cash > 0 || bag.jewels > 0 || bag.hot;
    bag.site = r.site.id;
    store.cool[r.site.id] = store.day + (COOLDOWN[r.type] || 1);
    const st = store.stats;
    if (r.type === 'bank') { st.banks++; if (r.vaultOpened) st.vaults++; } else if (r.type === 'jeweller') st.jewellers++; else st.shops++;
    if (r.type !== 'shop') headlineFor(r.type, r.site, bag.cash + bag.jewelValue);
    persist();
    const u = U();
    if (u && r.type !== 'shop') safe(() => u.banner({ kind: 'info', title: TXT.kicker[r.type], subtitle: TXT.escape, seconds: 3.2 }));
    else notify(TXT.escape, 4);
    sound('wanted_up');
  }
  function headlineFor(type, site, total) {
    const name = site.def && site.def.name ? `${site.def.name}${site.def.sub ? ' ' + site.def.sub : ''}` : site.name;
    const amt = lira(Math.round(total / 1000) * 1000 || total);
    const t = type === 'bank' ? `Son dakika: ${name} silahlı soyguncular tarafından soyuldu! Çalınan paranın ${amt} civarında olduğu tahmin ediliyor. Emniyet şüpheliyi arıyor.`
      : type === 'jeweller' ? `Kuyumcu soygunu: ${site.def ? site.def.name : site.name}${site.def && site.def.area ? ' (' + site.def.area + ')' : ''} dükkânında vitrinler kırıldı, mücevherler çalındı. Esnaf tedirgin.`
      : `Para nakil aracı yolda soyuldu! Görevliler ${amt} değerinde çantanın götürüldüğünü söyledi.`;
    store.news = { text: t, day: store.day, reads: 0 };
  }
  function bankLoot(how) {
    if (!bag.hot && bag.cash <= 0 && bag.jewels <= 0) return false;
    const p = P(), cash = bag.cash, jw = bag.jewels;
    if (cash > 0 && p) safe(() => p.addMoney(cash));
    if (jw > 0) { store.jewels.count += jw; store.jewels.value += bag.jewelValue; }
    store.stats.banked += cash;
    persist();
    game.events.emit('robbery:escape', { cash, jewels: jw, how });
    const u = U();
    const sub = jw > 0 ? `${jw} mücevher zulada — tefeciye sat` : 'Ganimet cebinde';
    if (u && (cash > 0 || jw > 0)) safe(() => u.banner({ kind: 'info', title: TXT.banked, subtitle: sub, reward: cash > 0 ? cash : undefined, seconds: 3.5 }));
    sound('mission_passed');
    emptyBag();
    return true;
  }
  function loseLoot(reason) {
    if (bag.cash <= 0 && bag.jewels <= 0) { emptyBag(); return; }
    const cash = bag.cash;
    let dropped = 0;
    if (reason === 'wasted' && cash > 0 && real(game.pickups)) {
      const p = P(), d = (room && room.door) || lastDoor;
      const x = d ? d.x + d.nx * 2.5 : p.position.x, z = d ? d.z + d.nz * 2.5 : p.position.z;
      const y = d ? d.y : (p.position.y < 300 ? p.position.y : 0);
      dropped = Math.round(cash * DROP_ON_DEATH / 50) * 50;
      const k = dropped > 6000 ? 3 : dropped > 1500 ? 2 : 1;
      for (let i = 0; i < k; i++) safe(() => game.pickups.spawn('money', { x: x + (i - 1) * 0.9, y, z: z + (i % 2) * 0.7 }, { amount: Math.round(dropped / k), ttl: 300, tag: 'robbery-drop' }));
    }
    store.stats.lost += cash - dropped;
    persist();
    game.events.emit('robbery:lost', { cash, reason });
    notify(reason === 'busted' ? TXT.lostBusted : TXT.lostWasted, 4);
    emptyBag();
  }

  // ------------------------------------------------------------------ fence
  function fencePrice() { return FENCE_RATE * (0.88 + 0.28 * hash01(store.day + 3)); }
  function fenceDeal() {
    const e = eventUI(), p = P();
    if (!e || fenceOpen || typeof e.pick !== 'function') return;
    fenceOpen = true;
    const pay = Math.round(store.jewels.value * fencePrice() / 10) * 10;
    const items = [
      { id: 'sell', name: 'Mücevherleri sat', desc: store.jewels.count ? `${store.jewels.count} parça · bugünkü fiyat %${Math.round(fencePrice() * 100)}` : 'Satacak mücevherin yok', meta: store.jewels.count ? lira(pay) : '', disabled: !store.jewels.count },
      { id: 'c4', name: 'C4 kalıbı', desc: `Kasa kapısı için · elinde ${store.c4}`, meta: lira(C4_PRICE), disabled: num(p && p.money) < C4_PRICE },
    ];
    if (bag.jewels > 0) items.push({ id: 'hot', name: 'Sıcak mal', desc: 'Önce polisten kurtul, sonra gel', meta: '', disabled: true });
    if (p) p.frozen = true;
    Promise.resolve(safe(() => e.pick({ title: 'Tefeci', sub: 'Mal getir, nakit götür. Soru sorulmaz.', items }))).then((id) => {
      fenceOpen = false;
      if (p) p.frozen = false;
      if (id === 'sell' && store.jewels.count > 0) {
        const n = store.jewels.count;
        safe(() => p.addMoney(pay));
        store.jewels.count = 0; store.jewels.value = 0; persist();
        sound('money'); notify(`Tefeci ${n} mücevheri aldı: +${lira(pay)}`, 4);
        game.events.emit('robbery:fence', { count: n, cash: pay });
      } else if (id === 'c4' && num(p.money) >= C4_PRICE) {
        safe(() => p.addMoney(-C4_PRICE)); store.c4++; persist();
        sound('pickup'); notify(`C4 kalıbı alındı (${store.c4} adet). Kasa kapısının önünde kullan.`, 4);
      }
    }).catch(() => { fenceOpen = false; if (p) p.frozen = false; });
  }
  function fenceUpdate() {
    const it = I(), p = P();
    const s = it && it.spec && it.spec.spots && it.spec.spots[0];
    if (!s || !p || fenceOpen) { setPrompt(null); return; }
    const a = it.anchor, near = Math.hypot(p.position.x - a.x - s.x, p.position.z - a.z - s.z) < s.r;
    setPrompt(near ? s.label : null, s.short);
    if (near && safe(() => game.input.pressed('interact')) === true) fenceDeal();
  }

  // ------------------------------------------------------------------ day counter
  function tickDay() {
    const sky = game.sky;
    const tod = real(sky) && typeof sky.timeOfDay === 'number' ? sky.timeOfDay : (num(game.time && game.time.elapsed) / 60) % 24;
    if (lastTod >= 0 && tod + 0.5 < lastTod) { store.day++; persist(); }
    lastTod = tod;
  }

  // ------------------------------------------------------------------ system hooks
  function init() {
    load();
    registerIcons();
    ui = createRobberyUI(game);
    addSites();
    truck = createTruck(game, {
      notify: (t) => notify(t, 5),
      free: () => { const w = game.wanted, it = I(); return !room && !bag.hot && !(real(game.missions) && game.missions.active) && !(real(w) && w.level > 0) && !(it && it.phase !== 'street'); },
      addLoot: (amount) => { addLoot(amount, 'truck', 0.5); bag.hot = true; sound('money'); const w = game.wanted; if (real(w) && w.level < STARS.truck) safe(() => { w.setLevel(STARS.truck); w.markViolent(); w.holdMin(STARS.truck, 20); }); },
      onAttack: () => { const w = game.wanted; if (real(w)) safe(() => { w.setLevel(Math.max(2, num(w.level))); w.markViolent(); }); },
      onOpen: () => { store.stats.trucks++; headlineFor('truck', { name: 'Para nakil aracı' }, 15000); persist(); notify('Arka kapılar açıldı! Para çantalarını topla.', 4); },
    });
    const ev = game.events;
    offs = [
      ev.on('interior:enter', (e) => { if (e && ROB_ROOMS[e.kind]) safe(() => setup(e.zone, e.kind)); }),
      ev.on('interior:exit', (e) => { const via = !!(e && e.zone && room && e.zone === room.zone); safe(() => teardown(via)); setPrompt(null); }),
      ev.on('combat:shot', onShot), ev.on('combat:kill', onKill), ev.on('combat:explosion', onExplosion),
      ev.on('wanted:changed', (e) => { if (e && e.level === 0 && e.prev > 0 && bag.hot && !room) bankLoot('wanted'); }),
      ev.on('mod:respray', (e) => { if (e && e.cleared && bag.hot) bankLoot('respray'); }),
      ev.on('property:enter', () => { if (bag.hot) { if (real(game.wanted)) safe(() => game.wanted.clear()); bankLoot('safehouse'); } }),
      ev.on('property:stored', () => { if (bag.hot) { if (real(game.wanted)) safe(() => game.wanted.clear()); bankLoot('garage'); } }),
      ev.on('player:wasted', () => { safe(() => loseLoot('wasted')); }),
      ev.on('player:busted', () => { safe(() => loseLoot('busted')); }),
      ev.on('flow:continued', () => { load(); emptyBag(); }),
      ev.on('flow:newGame', () => { store = fresh(); persist(); emptyBag(); if (truck) truck.reset(); }),
      ev.on('flow:menu', () => { emptyBag(); if (truck) truck.reset(); }),
      ev.on('mission:started', () => { if (truck && truck.active && truck.state === 'cruise') truck.despawn(); }),
    ];
  }

  function update(dt) {
    if (venues) venues.update(dt);
    tickDay();
    shotT += dt;
    if (truck) safe(() => truck.update(dt));
    const it = I();
    if (room && (!it || it.phase === 'street')) { safe(() => teardown(false)); }
    if (room && it && it.inside && game.mode === 'play') safe(() => roomUpdate(dt));
    else if (it && it.inside && it.kind === 'fence' && game.mode === 'play') fenceUpdate();
    else if (promptKey) setPrompt(null);
    if (!room) claimC4(false);
    hud();
  }
  function hud() {
    if (!ui) return;
    const r = room, w = game.wanted;
    if (r && (r.started || bag.cash > 0 || bag.jewels > 0)) {
      ui.set({ kicker: TXT.kicker[r.type], loot: bag.cash, jewels: bag.jewels, timer: r.started && (r.alarmOn || r.type !== 'jeweller') && !r.cordon ? r.alarmT : null, timerLabel: r.cordon ? 'POLİS KAPIDA' : 'Polis', line: r.line, hot: r.cordon || (r.alarmOn && r.alarmT < 15) });
      const m = r.meter;
      ui.meter(m ? m.label : null, m ? m.f : 0, m && m.band, m && m.heat);
    } else if (r && r.line && !r.closed && r.kind !== 'food') {
      ui.set({ kicker: TXT.kicker[r.type], loot: null, timer: null, timerLabel: '', line: r.line, hot: false });
      ui.meter(null);
    } else if (bag.hot && (bag.cash > 0 || bag.jewels > 0)) {
      const lvl = real(w) ? num(w.level) : 0;
      const line = lvl > 0 ? (w.state === 'search' ? 'Polis seni arıyor — saklan.' : TXT.escape) : TXT.escape;
      ui.set({ kicker: TXT.kicker.escape, loot: bag.cash, jewels: bag.jewels, timer: null, timerLabel: lvl > 0 ? '★'.repeat(lvl) : '', line, hot: lvl >= 3 });
      ui.meter(null);
    } else if (truck && truck.state === 'open' && truck.bags.length) {
      ui.set({ kicker: TXT.kicker.truck, loot: bag.cash, jewels: 0, timer: null, timerLabel: `${truck.bags.length} çanta`, line: 'Para çantalarını topla!', hot: true });
      ui.meter(null);
    } else ui.hide();
  }

  return {
    name: 'robbery',
    init, update,
    get sites() { return sites; },
    venue: (id) => (venues ? venues.byId(id) : null),
    get venues() { return venues; },
    get room() { return room; },
    bag, get store() { return store; },
    get sprintMul() { return bag.weight > 0 ? Math.max(CARRY.min, 1 - CARRY.perUnit * bag.weight) : 1; },
    get truck() { return truck; },
    get ui() { return ui; },
    fencePrice, bankLoot, placeC4, start: (why) => start(why || 'script'),
    enter(id) { return !!(venues && venues.enter(id)); },
    headline() {
      const n = store.news;
      if (!n || store.day - n.day > 1 || n.reads >= 3) return null;
      n.reads++; persist();
      return n.text;
    },
    reset() { store = fresh(); persist(); emptyBag(); },
    dispose() {
      for (const off of offs) safe(off); offs = [];
      safe(() => teardown(false));
      if (truck) truck.dispose();
      if (venues) venues.dispose();
      if (ui) ui.dispose();
      if (evUI) safe(() => evUI.dispose());
      setPrompt(null);
    },
  };
}
