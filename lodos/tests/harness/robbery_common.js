// Shared boot for the robbery harness entries (gameplay/robbery.js): the real gameplay systems (police, wanted, npcs,
// pickups, activities interiors, property / modShop escape routes) on the data-only test world (flat ground, the real
// layout / POIs / nav / buildings for the venue sites). Touch helpers drive the real on-screen controls (AIM / interact).
import * as THREE from 'three';
import { bootWith } from '../../src/debug/boot.js';
import { createInput } from '../../src/core/input.js';
import { createAudio } from '../../src/audio/audio.js';
import { createPhysics } from '../../src/physics/physics.js';
import { createWorldData } from '../../src/world/worldData.js';
import { createFx } from '../../src/fx/particles.js';
import { createMarkers } from '../../src/gameplay/markers.js';
import { createVehicles } from '../../src/entities/vehicles.js';
import { createCharacters } from '../../src/entities/characters.js';
import { createCombat } from '../../src/gameplay/combat.js';
import { createPickups } from '../../src/gameplay/pickups.js';
import { createPlayer } from '../../src/entities/player.js';
import { createAiDrivers } from '../../src/ai/aiDrivers.js';
import { createNpcs } from '../../src/ai/npcs.js';
import { createWanted } from '../../src/gameplay/wanted.js';
import { createPolice } from '../../src/ai/police.js';
import { createMissions } from '../../src/story/missions.js';
import { createActivities } from '../../src/gameplay/activities.js';
import { createRobbery } from '../../src/gameplay/robbery.js';
import { createCameraRig } from '../../src/core/camera.js';
import { createUI } from '../../src/ui/ui.js';
import { createFlow } from '../../src/gameplay/flow.js';

function createTestWorld(game) {
  const data = createWorldData();
  const spawn = { x: 0, z: 0, yaw: 0 };
  return {
    name: 'world', data, layout: data.layout, nav: data.nav, size: data.size, pois: data.layout.pois, seaLevel: -0.5,
    init() {
      game.physics.addGroundPlane(0);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: 0x6d6f6a, roughness: 0.95 }));
      g.rotation.x = -Math.PI / 2; g.receiveShadow = true;
      const grid = new THREE.GridHelper(6000, 600, 0x8a8c86, 0x7b7d77); grid.position.y = 0.01;
      game.scene.add(g, grid);
    },
    heightAt: () => 0, isWater: () => false, waterDepthAt: () => 0, surfaceAt: () => 'asphalt', isRoad: data.isRoad, districtAt: data.districtAt,
    poi: (name) => data.layout.poi(name) || null, getMinimapData: data.getMinimapData,
    ambientAt: () => ({ sea: 0, city: 0.5, park: 0 }),
    findSpawn(near, o = {}) {
      const ang = Math.random() * Math.PI * 2, d = ((o.min || 0) + (o.max || 60)) / 2;
      const r = data.nav.nearestRoad(near.x + Math.sin(ang) * d, near.z + Math.cos(ang) * d, 2000);
      if (!r) return null; spawn.x = r.x; spawn.z = r.z; spawn.yaw = r.yaw; return spawn;
    },
  };
}

export async function bootRobbery() {
  try { localStorage.clear(); } catch (e) { /* none */ }
  const factories = {
    input: createInput, audio: createAudio, physics: createPhysics, world: createTestWorld, fx: createFx, markers: createMarkers,
    vehicles: createVehicles, characters: createCharacters, combat: createCombat, pickups: createPickups, player: createPlayer,
    aiDrivers: createAiDrivers, npcs: createNpcs, wanted: createWanted, police: createPolice, missions: createMissions, activities: createActivities,
    robbery: createRobbery, cameraRig: createCameraRig, ui: createUI, flow: createFlow,
  };
  const game = await bootWith(factories, { start: false });
  const boot = document.getElementById('boot-screen'); if (boot) boot.hidden = true;
  const mc = new MessageChannel();
  const yieldNow = () => new Promise((r) => { mc.port1.onmessage = r; mc.port2.postMessage(0); });
  async function run(sec, until) {
    for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await yieldNow(); if (until && until()) return true; }
    return until ? !!until() : true;
  }
  const shot = async (label) => { for (let i = 0; i < 3; i++) { game.tick(0, true); await new Promise((r) => setTimeout(r, 40)); } await __shot(label); };
  const R = { fails: [], n: {} };
  const check = (name, ok, info) => { if (!ok) { R.fails.push(name + ' → ' + JSON.stringify(info === undefined ? null : info)); console.error('[FAIL] ' + name, JSON.stringify(info === undefined ? null : info)); } else console.log('[ok] ' + name, info === undefined ? '' : JSON.stringify(info)); };
  const it = () => game.activities.interiors;
  const pl = game.player;
  /** Tap a touch control by id (fire, aim, interact …) — real touch events on the #touch-layer. */
  async function tap(id, hold = 0.12) {
    const r = game.input.touch && game.input.touch.rect(id);
    if (!r || !r.visible) return false;
    await __touch([{ id: 7, x: r.cx, y: r.cy }], 'start'); await run(hold); await __touch([{ id: 7, x: r.cx, y: r.cy }], 'end'); await run(0.1);
    return true;
  }
  async function tapEl(el) {
    if (!el) return false;
    const b = el.getBoundingClientRect();
    await __touch([{ id: 8, x: b.left + b.width / 2, y: b.top + b.height / 2 }], 'start'); await run(0.12); await __touch([{ id: 8, x: b.left + b.width / 2, y: b.top + b.height / 2 }], 'end'); await run(0.1);
    return true;
  }
  /** Point the camera (and so the aim ray) at a character's chest. */
  async function aimAt(ch) {
    const rig = game.cameraRig, o = new THREE.Vector3(), d = new THREE.Vector3();
    for (let k = 0; k < 4; k++) {
      rig.aimRay(o, d);
      const tx = ch.position.x - o.x, ty = ch.position.y + 1.25 - o.y, tz = ch.position.z - o.z;
      const want = Math.atan2(tx, tz), cur = Math.atan2(d.x, d.z);
      let dy = want - cur; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      rig.yaw = rig.yaw + dy;
      const we = Math.atan2(ty, Math.hypot(tx, tz)), ce = Math.asin(Math.max(-1, Math.min(1, d.y)));
      rig.pitch = rig.pitch + (we - ce) * (k ? 1 : 0.8) * (rig._pitchSign || 1);
      await run(0.1);
    }
    rig.aimRay(o, d);
    const t = new THREE.Vector3(ch.position.x - o.x, ch.position.y + 1.25 - o.y, ch.position.z - o.z).normalize();
    return Math.acos(Math.max(-1, Math.min(1, t.dot(d))));
  }
  /** Walk into a venue's door ring and wait for the interior. */
  async function enterVenue(v) {
    if (it().phase !== 'street') return false;
    pl.teleport(v.x + v.door.nx * 3, v.door.y, v.z + v.door.nz * 3, v.yaw + Math.PI); await run(0.4);
    pl.teleport(v.x, v.door.y, v.z, v.yaw + Math.PI);
    await run(3, () => it().inside);
    await run(0.8);
    return it().inside;
  }
  async function leaveRoom() {
    const ex = it().spec.exit, a = it().anchor;
    pl.teleport(a.x + ex.x, a.y + 0.05, a.z + ex.z + 1.6, Math.PI); await run(0.4);
    pl.teleport(a.x + ex.x, a.y + 0.05, a.z + ex.z, Math.PI);
    await run(3, () => it().phase === 'street');
    await run(0.6);
    return it().phase === 'street';
  }
  const local = (lx, lz, yaw = 0) => { const a = it().anchor; pl.teleport(a.x + lx, a.y + 0.05, a.z + lz, yaw); };
  const cam = (p, t, fov = 62) => { const a = it().anchor; game.cameraRig.cinematic({ position: [a.x + p[0], a.y + p[1], a.z + p[2]], lookAt: [a.x + t[0], a.y + t[1], a.z + t[2]], fov, blend: 0 }); };
  const escape = async () => { const w = game.wanted; w.holdMin(0); w.clear(); await run(0.4); };
  const perf = async (label) => { const s = []; for (let i = 0; i < 3; i++) { game.tick(0, true); await new Promise((r) => setTimeout(r, 30)); s.push(game.renderer.info.render.calls); } R.n['draws_' + label] = Math.max(...s); };
  return { game, run, shot, R, check, yieldNow, tap, tapEl, aimAt, enterVenue, leaveRoom, local, cam, escape, perf, it, pl, THREE };
}
