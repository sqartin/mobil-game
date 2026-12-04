// robberyTruck — the armoured cash truck ("para nakil aracı") of gameplay/robbery.js (helper, not a system).
// Now and then (TRUCK.every s, only while the player is free: no mission, no wanted level, not inside a room, no hot
// loot) a dark-green armoured Kervan truck with a driver and a guard spawns on a road 120–220 m from the player and
// cruises the city (aiDrivers) for TRUCK.life s, shown on the map (badge 'cashvan'). Shooting / ramming it makes the
// driver flee and gives 2 stars; below TRUCK.openAt of its (raised) health or after TRUCK.rams hard rams by the player's
// car the rear doors burst open: the truck stops, the crew gets out and fights, and 4–6 cash bags (money pickups whose
// value goes into the robbery bag, not the wallet) fall out behind it. A wrecked truck spills its bags too.
//   createTruck(game, hooks) → { update(dt), spawn() → bool, despawn(), reset(), active (bool), vehicle, state
//     ('none'|'cruise'|'flee'|'open'), bags (left on the ground), nextIn (s), stats { spawned, opened, bags } }
//   hooks = { addLoot(amount, label), onAttack(), onOpen(), free() → bool (spawning allowed now), notify(text) }
import * as THREE from 'three';
import { TRUCK, lira } from './robberyData.js';
import { setOutfit } from '../entities/characterModel.js';
import { addBadgeBlip } from './placeIcons.js';

const real = (s) => !!s && s.isStub !== true;
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const GUARD = { top: 'uniform', bottom: 'pants', hat: 'policecap', hatColor: 0x2a3326, glasses: false, topColor: 0x3a4632, accent: 0xd9b24a, bottomColor: 0x262c22, shoeColor: 0x111111 };
const COLOR = 0x45523f;

export function createTruck(game, hooks = {}) {
  const stats = { spawned: 0, opened: 0, bags: 0 };
  const _pos = [0, 0, 0], _v = new THREE.Vector3();
  let v = null, shell = null, driver = null, crew = [], ai = null, blip = null, state = 'none', life = 0, dmg = 0, rams = 0, attacked = false;
  let nextIn = TRUCK.every[0] + Math.random() * (TRUCK.every[1] - TRUCK.every[0]);
  const bags = [];
  let offs = [];
  const safe = (fn) => { try { return fn(); } catch (err) { if (game._report) game._report('robbery', 'truck', err); return undefined; } };
  const rnd = () => (game.rng && typeof game.rng.next === 'function' ? game.rng.next() : Math.random());
  const P = () => game.player;
  const isPlayerSrc = (s) => { const p = P(); return !!p && !!s && (s === p || s === p.character || (p.vehicle && s === p.vehicle)); };

  function spawn() {
    const p = P(), w = game.world;
    if (v || !p || !p.position || !real(game.vehicles) || !real(w) || typeof w.findSpawn !== 'function') return false;
    const sp = safe(() => w.findSpawn(p.position, { kind: 'car', min: 120, max: 220 }));
    if (!sp) return false;
    const y = num(safe(() => w.heightAt(sp.x, sp.z))) + 0.35;
    _pos[0] = sp.x; _pos[1] = y; _pos[2] = sp.z;
    v = safe(() => game.vehicles.spawn('truck', { position: _pos, yaw: num(sp.yaw), color: COLOR, plate: '34 PN 0' + ((Math.random() * 900 + 100) | 0) })) || null;
    if (!v) return false;
    v.maxHealth = TRUCK.health; v.health = TRUCK.health; v.locked = true; v.cashTruck = true; v.armored = true;   // bulletproof glass (combatCabin.js)
    shell = safe(() => armourShell(v)) || null;
    crew = [];
    const npcs = game.npcs;
    for (let i = 0; i < 2 && real(npcs); i++) {
      const n = safe(() => npcs.spawn({ preset: 'civilian', seed: 6201 + i, name: i ? 'Nakil görevlisi' : 'Nakil şoförü', team: 'civilian', position: [sp.x + 3, y, sp.z + 3], weapon: 'pistol', accuracy: 0.45, health: 110, tag: 'robbery-truck' }));
      if (!n || !n.character) continue;
      safe(() => setOutfit(n.character, GUARD));
      safe(() => n.character.enterVehicle(v, i));
      if (n.inventory && typeof n.inventory.setHolstered === 'function') safe(() => n.inventory.setHolstered(true));
      crew.push(n);
      if (i === 0) driver = n;
    }
    ai = real(game.aiDrivers) ? safe(() => game.aiDrivers.attach(v)) || null : null;
    if (ai) safe(() => ai.cruise({ speed: TRUCK.speed }));
    const u = real(game.ui) ? game.ui : null;
    if (u && u.blips) blip = safe(() => addBadgeBlip(u.blips, { target: v, type: 'objective', badge: 'cashvan', label: 'Para nakil aracı', color: '#7fae5a', tag: 'robbery' })) || null;
    if (hooks.notify) hooks.notify('Para nakil aracı yolda! Arka kapıyı patlat, para çantalarını kap.');
    state = 'cruise'; life = TRUCK.life; dmg = 0; rams = 0; attacked = false;
    stats.spawned++;
    return true;
  }

  function clearBags() { for (const b of bags) safe(() => b.remove()); bags.length = 0; }
  function despawn() {
    if (blip) { safe(() => blip.remove()); blip = null; }
    if (v) {
      if (real(game.aiDrivers)) safe(() => game.aiDrivers.detach(v));
      for (const n of crew) { if (n.character && n.character.vehicle) safe(() => n.character.exitVehicle('left')); safe(() => n.remove()); }
      if (v.alive !== false || v.mode !== 'parked') safe(() => game.vehicles.despawn(v));
    }
    if (shell) { safe(() => { shell.parent && shell.parent.remove(shell); shell.geometry.dispose(); shell.material.map.dispose(); shell.material.dispose(); }); shell = null; }
    v = null; driver = null; crew = []; ai = null; state = 'none';
  }
  /** Dark-green armoured box with "PARA NAKİL" lettering over the Kervan's cargo body (one mesh, child of the car). */
  function armourShell(veh) {
    if (!veh.group || typeof document === 'undefined') return null;
    const g = veh.group, pos = g.position.clone(), q = g.quaternion.clone(), par = g.parent;
    if (par) par.remove(g);
    g.position.set(0, 0, 0); g.quaternion.identity(); g.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g);
    g.position.copy(pos); g.quaternion.copy(q); if (par) par.add(g); g.updateMatrixWorld(true);
    if (!Number.isFinite(box.min.x) || box.max.z - box.min.z < 3) return null;
    const len = (box.max.z - box.min.z) * 0.69, z0 = box.min.z - 0.02, y0 = 0.95, y1 = box.max.y + 0.04, hw = (box.max.x - box.min.x) / 2 + 0.03;
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#3f4c39'; c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#d9b24a'; c.fillRect(0, 196, 512, 14);
    c.strokeStyle = '#2c3528'; c.lineWidth = 4; for (let x = 32; x < 512; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 190); c.stroke(); }
    c.fillStyle = '#f2ead8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = "800 64px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    c.fillText('PARA NAKİL', 256, 92);
    c.font = "700 30px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.fillStyle = '#d9b24a'; c.fillText('₺ ZIRHLI ARAÇ · GÜVENLİK', 256, 150);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.BoxGeometry(hw * 2, y1 - y0, len);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
    m.position.set((box.max.x + box.min.x) / 2, (y0 + y1) / 2, z0 + len / 2);
    m.castShadow = true; m.name = 'cash-truck-shell';
    veh.group.add(m);
    return m;
  }

  function attack() {
    if (!v || state === 'open') return;
    if (!attacked) { attacked = true; if (hooks.onAttack) hooks.onAttack(); }
    if (state === 'cruise' && ai) { state = 'flee'; const p = P(); safe(() => ai.flee(p.inVehicle && p.vehicle ? p.vehicle : p.character || p, { speed: TRUCK.flee })); if (v.lights) v.lights.horn = true; }
  }
  function open() {
    if (!v || state === 'open') return;
    state = 'open';
    stats.opened++;
    if (ai) safe(() => ai.stop());
    if (v.controls) { v.controls.throttle = 0; v.controls.brake = 1; v.controls.handbrake = true; }
    const p = P();
    for (const n of crew) {
      if (!n || n.alive === false) continue;
      safe(() => { if (n.character.vehicle) n.character.exitVehicle(rnd() < 0.5 ? 'left' : 'right'); });
      if (n.inventory && typeof n.inventory.setHolstered === 'function') safe(() => n.inventory.setHolstered(false));
      if (p && p.character) safe(() => n.attack(p.character));
    }
    const k = TRUCK.bags[0] + Math.floor(rnd() * (TRUCK.bags[1] - TRUCK.bags[0] + 1));
    const fx = Math.sin(num(v.yaw)), fz = Math.cos(num(v.yaw)), back = num(v.def && v.def.length, 6.8) / 2 + 1.1;
    const pk = game.pickups;
    for (let i = 0; i < k && real(pk); i++) {
      const amount = Math.round((TRUCK.bag[0] + rnd() * (TRUCK.bag[1] - TRUCK.bag[0])) / 50) * 50;
      const side = (i - (k - 1) / 2) * 0.9;
      _v.set(v.position.x - fx * (back + (i % 2) * 0.8) + fz * side, 0, v.position.z - fz * (back + (i % 2) * 0.8) - fx * side);
      _v.y = num(safe(() => game.world.heightAt(_v.x, _v.z)));
      const bag = safe(() => pk.spawn('money', _v, { amount, ttl: 150, tag: 'robbery-bag', text: `Para çantası +${lira(amount)} (ganimet)`, onCollect: () => { stats.bags++; const j = bags.indexOf(bag); if (j >= 0) bags.splice(j, 1); if (hooks.addLoot) hooks.addLoot(amount, 'truck'); } }));
      // the pickup pays into the wallet: robbery keeps the value in the bag until the player escapes
      if (bag) { bag.amount = 0; bags.push(bag); }
    }
    if (blip) { safe(() => blip.remove()); blip = null; }
    safe(() => game.audio.play('metal_scrape', { position: v.position }));
    if (hooks.onOpen) hooks.onOpen();
    life = Math.max(life, 120);
  }

  function onDamaged(e) {
    if (!v || !e || e.vehicle !== v) return;
    const src = e.info && e.info.source;
    if (!isPlayerSrc(src)) return;
    dmg += num(e.amount);
    attack();
    if (state !== 'open' && v.health <= v.maxHealth * TRUCK.openAt) open();
  }
  function onCollision(e) {
    if (!v || !e || state === 'open') return;
    const p = P();
    if (!p || !p.vehicle) return;
    const hit = (e.vehicle === v && e.other === p.vehicle.body) || (e.vehicle === p.vehicle && e.otherEntity === v);
    if (!hit || num(e.speed) < 7) return;
    rams++;
    attack();
    if (rams >= TRUCK.rams) open();
  }
  function onDestroyed(e) { if (v && e && e.vehicle === v && state !== 'open') { open(); } }
  const ev = game.events;
  offs = [ev.on('vehicle:damaged', onDamaged), ev.on('vehicle:collision', onCollision), ev.on('vehicle:destroyed', onDestroyed)];

  function update(dt) {
    if (!v) {
      if (game.mode !== 'play') return;
      if (hooks.free && !hooks.free()) return;
      nextIn -= dt;
      if (nextIn <= 0) { nextIn = spawn() ? TRUCK.every[0] + rnd() * (TRUCK.every[1] - TRUCK.every[0]) : 20; }
      return;
    }
    life -= dt;
    const p = P();
    const far = p && p.position ? Math.hypot(p.position.x - v.position.x, p.position.z - v.position.z) : 0;
    if (state === 'open' && v.controls) { v.controls.throttle = 0; v.controls.brake = 1; }
    const done = state === 'open' && !bags.length;
    if ((life <= 0 && (far > 140 || done)) || far > 650 || (done && far > 90)) despawn();
  }

  return {
    update, spawn, despawn, open,
    reset() { clearBags(); despawn(); nextIn = TRUCK.every[0] + rnd() * (TRUCK.every[1] - TRUCK.every[0]); },
    get active() { return !!v; },
    get vehicle() { return v; },
    get state() { return state; },
    get bags() { return bags; },
    get crew() { return crew; },
    get nextIn() { return nextIn; },
    set nextIn(s) { nextIn = num(s, nextIn); },
    stats,
    dispose() { for (const off of offs) safe(off); offs = []; clearBags(); despawn(); },
  };
}
