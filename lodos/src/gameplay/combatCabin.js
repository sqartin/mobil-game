// combatCabin — bullets vs. the people inside vehicles (used by combat.js fire()).
//
//   createCabin(game) → {
//     trace(owner, origin, dir, limit, hitVehicle) → result | null
//         One bullet ray (unit dir) against the vehicles near it, up to `limit` m (the physics hit distance, plus a
//         little slack when the physics ray hit a vehicle — `hitVehicle`). Only vehicles with somebody inside, or the
//         one the physics ray hit, are looked at (bounding-sphere reject first, no allocation).
//         Closed vehicles (cars, vans, trucks, buses): the ray is taken into the vehicle's model space (the drawn,
//         interpolated pose, so it agrees with the drawn occupants) and run against the hull boxes of vehicleHandling
//         (lower body, floor pan, cabin / glasshouse, cargo box). Entering the CABIN box through a side / front / back
//         face is a window ('glass'); through its top the roof
//         ('panel', or 'open' for an open-top car); any other box a body panel ('panel'). Armoured vehicles
//         (vehicle.armored: tank, swat van, the cash truck) → 'armor'. Behind the entry point the seated occupants are
//         tested (head sphere, chest and hip spheres; traffic placeholder drivers from the seat anchor).
//         Open vehicles (two-wheelers, bicycles, boats, jet ski): only the riders' spheres count ('open').
//         result (shared object, copy what you keep): { vehicle, kind 'glass'|'panel'|'armor'|'open', t (entry
//         distance), point, normal (world), side (bool: a side face), lx, ly, lz (model-space entry), axis / sign (entry
//         face), occ (entity|null), head (bool), tOcc, occPoint }
//     shatter(vehicle, result) → bool       break the pane the result entered through (+ glass burst + sound once);
//                                           cars whose glass is painted into their texture get a crazed bullet hole
//                                           (model.glassHole) instead
//     exposed(entity) → bool                a seated character that can be shot through the glass (not armoured /
//                                           hidden); every non-seated one is exposed
//     isArmored(vehicle) → bool
//     TUNING                                 damage / chance knobs (see CABIN)
//   }
//
// Performance: one pass over vehicles.list per bullet with an early sphere reject; occupant bone queries (head(),
// chest()) only for vehicles the ray really enters. Module-level temporaries only.
import * as THREE from 'three';

export const CABIN = {
  glassMul: 0.9,          // damage share that reaches an occupant through a window
  panelChance: 0.12,      // a round through a door / body panel that goes on into the cabin
  panelMul: 0.5,          // … and its damage share
  playerMul: 0.4,         // the player hit inside his own car (NPC fire; no head shots): modest, driving must stay possible
  glassVehicleMul: 0.12,  // vehicle damage share of a round that went through a window (× combat vehicleMul)
  headR: 0.15, chestR: 0.24, hipR: 0.22,
  reach: 3.6,             // m behind the entry point searched for occupants
  lag: 1.4,               // m of slack past the physics hit on a vehicle (drawn pose vs. physics pose)
};

const _q = new THREE.Quaternion();
const _ol = new THREE.Vector3(), _dl = new THREE.Vector3(), _w = new THREE.Vector3(), _w2 = new THREE.Vector3();
const _n = new THREE.Vector3();
const descs = new Map();          // def id → hull description | null
const SPHERE_PAD = 0.9;

function describe(v) {
  const def = v.def;
  if (!def) return null;
  let d = descs.get(def.id);
  if (d !== undefined) return d;
  d = null;
  if (v.isBike || v.isBoat || def.kind === 'bike' || def.kind === 'boat') d = { open: true, boxes: null, n: 0, glass: -1, glassZMin: -Infinity, openTop: true };
  else if (def.body !== 'tank' && !v.isAircraft) {
    const H = v.handling, sh = H && H.shapes;
    if (Array.isArray(sh) && sh.length >= 3) {
      const comY = H.comY || 0, comZ = H.comZ || 0;
      const boxes = new Float64Array(sh.length * 6);
      for (let i = 0; i < sh.length; i++) {
        const s = sh[i], o = i * 6;
        boxes[o] = s.offset[0] - s.half[0]; boxes[o + 1] = s.offset[1] + comY - s.half[1]; boxes[o + 2] = s.offset[2] + comZ - s.half[2];
        boxes[o + 3] = s.offset[0] + s.half[0]; boxes[o + 4] = s.offset[1] + comY + s.half[1]; boxes[o + 5] = s.offset[2] + comZ + s.half[2];
      }
      const glass = 2;                                   // the cabin / glasshouse box (trucks: the cab; box 3 = cargo)
      const glassZMin = -Infinity;                       // all cabin sides are glazed on the current models
      const hr = v._headroom;
      d = { open: false, boxes, n: sh.length, glass, glassZMin, openTop: !!(hr && hr[0] >= 2) };
    }
  }
  descs.set(def.id, d);
  return d;
}

export function createCabin(game) {
  const res = {
    vehicle: null, kind: '', t: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), side: false, lx: 0, ly: 0, lz: 0, axis: 0, sign: 1,
    occ: null, head: false, tOcc: 0, occPoint: new THREE.Vector3(),
  };
  // ray in world space for the sphere tests (set per trace)
  let ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 1;
  function sphere(cx, cy, cz, r) {
    const lx = cx - ox, ly = cy - oy, lz = cz - oz;
    const tc = lx * dx + ly * dy + lz * dz;
    if (tc <= 0) return Infinity;
    const d2 = lx * lx + ly * ly + lz * lz - tc * tc;
    if (d2 > r * r) return Infinity;
    return tc - Math.sqrt(r * r - d2);
  }

  const isArmored = (v) => !!v && (v.armored === true || (v.def && v.def.body === 'tank'));

  // occupant search result (written by occupants())
  let oT = Infinity, oE = null, oHead = false;
  /** Nearest occupant sphere of v along the world ray in (tFrom, tTo). */
  function occupants(v, owner, tFrom, tTo) {
    oT = Infinity; oE = null; oHead = false;
    if (v.hideOccupants) return;
    const seats = v._seats || v.occupants;
    if (!seats) return;
    const C = CABIN;
    for (let i = 0; i < seats.length; i++) {
      const e = seats[i];
      if (!e || e === owner || e.alive === false || typeof e.takeDamage !== 'function') continue;
      let th, tb;
      if (typeof e.head === 'function' && !e.isTrafficDriver && e.model) {
        e.head(_w); th = sphere(_w.x, _w.y, _w.z, C.headR);
        e.chest(_w); tb = sphere(_w.x, _w.y, _w.z, C.chestR);
        if (typeof v.seatPosition === 'function') { v.seatPosition(i, _w2); tb = Math.min(tb, sphere(_w2.x, _w2.y + 0.16, _w2.z, C.hipR)); }
      } else if (typeof v.seatPosition === 'function') {
        // placeholder driver (traffic): no body — the seat anchor and the usual seated proportions
        v.seatPosition(i, _w2);
        th = sphere(_w2.x, _w2.y + 0.72, _w2.z, C.headR);
        tb = Math.min(sphere(_w2.x, _w2.y + 0.42, _w2.z, C.chestR), sphere(_w2.x, _w2.y + 0.16, _w2.z, C.hipR));
      } else continue;
      const head = th <= tb;
      const t = head ? th : tb;
      if (t > tFrom && t < tTo && t < oT) { oT = t; oE = e; oHead = head; }
    }
  }

  /** Slab test of the model-space ray (_ol, _dl) against the hull boxes → entry t, box index, axis (0 x, 1 y, 2 z), sign. */
  let hT = Infinity, hBox = -1, hAxis = 0, hSign = 1;
  function hull(desc) {
    hT = Infinity; hBox = -1;
    const B = desc.boxes;
    for (let b = 0; b < desc.n; b++) {
      const o = b * 6;
      let tmin = -Infinity, tmax = Infinity, axis = 0, sign = 1;
      for (let a = 0; a < 3; a++) {
        const oa = a === 0 ? _ol.x : a === 1 ? _ol.y : _ol.z, da = a === 0 ? _dl.x : a === 1 ? _dl.y : _dl.z;
        const lo = B[o + a], hi = B[o + 3 + a];
        if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) { tmin = Infinity; break; } continue; }
        let t1 = (lo - oa) / da, t2 = (hi - oa) / da, s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = a; sign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { tmin = Infinity; break; }
      }
      if (tmin === Infinity || tmax < 0 || tmin < 0) continue;     // missed, behind, or starting inside the box
      if (tmin < hT) { hT = tmin; hBox = b; hAxis = axis; hSign = sign; }
    }
  }

  function trace(owner, o, d, limit, hitVehicle) {
    const V = game.vehicles, list = V && !V.isStub ? V.list : null;
    if (!Array.isArray(list) || !(limit > 0)) return null;
    ox = o.x; oy = o.y; oz = o.z; dx = d.x; dy = d.y; dz = d.z;
    const ownVeh = owner && owner.vehicle;
    let best = Infinity, found = false;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!v || v === ownVeh || !v.group || !v.position) continue;
      const occ = v.occupants, has = !!occ && occ.length > 0;
      if (v !== hitVehicle && (!has || v.alive === false)) continue;
      const desc = describe(v);
      if (!desc) continue;
      const cap = v === hitVehicle ? limit + CABIN.lag : limit;
      // bounding sphere around the hull (+ riders' heads)
      const R = (v.def.length || 4.5) * 0.5 + SPHERE_PAD;
      const px = v.position.x - ox, py = v.position.y + 1 - oy, pz = v.position.z - oz;
      const t0 = px * dx + py * dy + pz * dz;
      const q2 = px * px + py * py + pz * pz - t0 * t0;
      if (q2 > R * R || t0 + R < 0) continue;
      const tIn = t0 - Math.sqrt(R * R - q2);
      if (tIn > Math.min(cap, best)) continue;

      if (desc.open) {
        if (!has) continue;
        occupants(v, owner, 0.05, Math.min(cap, best));
        if (!oE) continue;
        best = oT; found = true;
        res.vehicle = v; res.kind = 'open'; res.t = oT; res.side = false; res.lx = 0; res.lz = 0;
        res.point.set(ox + dx * oT, oy + dy * oT, oz + dz * oT); res.normal.set(-dx, -dy, -dz);
        res.occ = oE; res.head = oHead; res.tOcc = oT; res.occPoint.copy(res.point);
        continue;
      }
      // closed: into the drawn model space
      const g = v.group;
      _q.copy(g.quaternion).invert();
      _ol.set(ox - g.position.x, oy - g.position.y, oz - g.position.z).applyQuaternion(_q);
      _dl.set(dx, dy, dz).applyQuaternion(_q);
      hull(desc);
      if (hBox < 0 || hT > Math.min(cap, best)) continue;
      const ly = _ol.y + _dl.y * hT, lx = _ol.x + _dl.x * hT, lz = _ol.z + _dl.z * hT;
      let kind = 'panel';
      if (isArmored(v)) kind = 'armor';
      else if (hBox === desc.glass) {
        if (hAxis === 1) kind = hSign > 0 && desc.openTop ? 'open' : 'panel';      // roof (or an open top)
        else if (lz >= desc.glassZMin) kind = 'glass';
      }
      best = hT; found = true;
      res.vehicle = v; res.kind = kind; res.t = hT; res.side = hAxis === 0; res.lx = lx; res.ly = ly; res.lz = lz; res.axis = hAxis; res.sign = hSign;
      res.point.set(ox + dx * hT, oy + dy * hT, oz + dz * hT);
      _n.set(hAxis === 0 ? hSign : 0, hAxis === 1 ? hSign : 0, hAxis === 2 ? hSign : 0).applyQuaternion(g.quaternion);
      res.normal.copy(_n);
      res.occ = null; res.head = false; res.tOcc = 0;
      if (kind !== 'armor' && has) {
        occupants(v, owner, hT - 0.05, hT + CABIN.reach);
        if (oE) { res.occ = oE; res.head = oHead; res.tOcc = oT; res.occPoint.set(ox + dx * oT, oy + dy * oT, oz + dz * oT); }
      }
    }
    return found ? res : null;
  }

  const fxo = { position: new THREE.Vector3(), normal: new THREE.Vector3(), velocity: new THREE.Vector3(), scale: 1, count: 14 };
  const sndo = { position: new THREE.Vector3(), volume: 0.9, pitch: 1 };
  /** Break the pane `r` entered through: once per pane (glass burst + sound), the pane stays out. */
  function shatter(v, r) {
    const m = v && v.model;
    const pane = m && typeof m.breakGlass === 'function' ? m.breakGlass(r.lx, r.lz, r.side) : -1;
    // glass painted into the car's texture (no separate pane to drop): a crazed bullet hole on it instead
    if (m && m.hasGlassMesh === false && typeof m.glassHole === 'function') {
      m.glassHole(r.lx, r.ly, r.lz, r.axis === 0 ? r.sign : 0, r.axis === 1 ? r.sign : 0, r.axis === 2 ? r.sign : 0);
    }
    const fx = game.fx;
    if (fx && !fx.isStub) {
      fxo.position.copy(r.point); fxo.normal.copy(r.normal);
      fxo.velocity.set(v.velocity ? v.velocity.x : 0, 0, v.velocity ? v.velocity.z : 0);
      fxo.scale = pane >= 0 ? 1 : 0.5; fxo.count = pane >= 0 ? 16 : 4;
      fx.emit('glass', fxo);
    }
    if (pane >= 0) {
      const a = game.audio;
      if (a && !a.isStub) { sndo.position.copy(r.point); sndo.pitch = 0.95 + game.rng.next() * 0.15; a.play('glass', sndo); }
    }
    return pane >= 0;
  }

  /** Can this entity be shot / aimed at where it sits? */
  function exposed(e) {
    const v = e && e.vehicle;
    if (!v) return true;
    if (v.hideOccupants || isArmored(v)) return false;
    return !!describe(v);
  }

  return { trace, shatter, exposed, isArmored, TUNING: CABIN };
}
