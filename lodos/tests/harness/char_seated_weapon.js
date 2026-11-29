// Weapons are stowed while seated (no barrel poking out through the doors / roof) and come back on exit — the player
// (rifle drawn) in a sedan and a small hatch, an armed cop driver and gang passenger (realistic skins). Also close-up
// screenshots of realistic-skin corpses lying on the street.
//   node tools/harness.mjs tests/harness/char_seated_weapon.js --seconds 900 --mobile --quality medium
import * as THREE from 'three';
import { bootQA } from './qa_common.js';

const Q = await bootQA();
const { game, R, check, run, putFoot, closeMenus, shot } = Q;
const { player, characters: C, vehicles, npcs } = game;
const Z = -436;
const deckY = (x, z) => game.world.heightAt(x, z);
const held = (c) => { const out = []; for (const h of [c.model.rightHand, c.model.leftHand]) for (const o of h.children) if (o.userData && o.userData.weapon) out.push(o); return out; };
const shown = (c) => held(c).filter((o) => o.visible).length;
const view = (x, z, dx, dy, dz) => game.cameraRig.cinematic({ position: new THREE.Vector3(x + dx, deckY(x, z) + dy, z + dz), lookAt: new THREE.Vector3(x, deckY(x, z) + 0.9, z), blend: 0 });
try {
  game.setMode('play'); closeMenus();
  for (const s of ['peds', 'traffic', 'police']) if (game[s] && game[s].setEnabled) game[s].setEnabled(false);
  if (game.wanted) game.wanted.suppressed = true;
  if (game.sky && game.sky.setTime) { game.sky.setTime(13); game.sky.setTimePaused && game.sky.setTimePaused(true); }
  const pc = player.character;
  R.notes.cases = {};
  let X = -60;
  for (const type of ['sedan', 'hatch']) {
    putFoot(X, Z - 4, 0); player.setControl(true);
    player.inventory.give('rifle', 300); player.inventory.select('rifle'); player.drawWeapon();
    await run(1.2);
    const before = shown(pc);
    const v = vehicles.spawn(type, { position: [X, deckY(X, Z) + 0.5, Z], yaw: Math.PI / 2 });
    await run(0.8);
    // walk up and get in (animated entry) with the rifle drawn
    const mid = []; player.enterVehicle(v);
    for (let t = 0; t < 6 && !player.inVehicle; t += 0.1) { await run(0.1); if (pc.vehicle) mid.push(shown(pc)); }
    await run(0.6);
    const seated = { held: held(pc).length, shown: shown(pc), inVeh: player.inVehicle, shownWhileSitting: Math.max(0, ...mid) };
    view(X, Z, 3.6, 2.1, -0.9); await run(0.1); await shot(`seated_player_${type}`);
    view(X, Z, 0.2, 4.5, -0.8); await run(0.1); await shot(`seated_player_${type}_top`);
    player.exitVehicle({ instant: true }); await run(0.4);
    player.drawWeapon(); await run(1.2);
    const after = shown(pc);
    R.notes.cases[type] = { before, seated, after };
    check(`player weapon hidden in ${type}`, seated.inVeh && seated.shown === 0 && seated.shownWhileSitting === 0, R.notes.cases[type]);
    check(`player weapon back after ${type}`, after > 0, R.notes.cases[type]);
    game.cameraRig.endCinematic(0);
    vehicles.despawn(v);
    X += 30;
  }
  // NPCs: armed cop driver + gang passenger
  {
    const v = vehicles.spawn('police', { position: [X, deckY(X, Z) + 0.5, Z], yaw: Math.PI / 2 });
    await run(0.6);
    const cop = npcs.spawn({ preset: 'cop', team: 'police', weapon: 'pistol', position: [X, deckY(X, Z), Z - 3], behavior: 'idle', tag: 'sw' });
    const gang = npcs.spawn({ preset: 'gang_a', team: 'gang', weapon: 'smg', position: [X + 1, deckY(X, Z), Z - 3], behavior: 'idle', tag: 'sw' });
    await run(1.5);
    const armed = [shown(cop.character), shown(gang.character)];
    cop.character.enterVehicle(v, 0); gang.character.enterVehicle(v, 1);
    await run(0.6);
    const seated = [shown(cop.character), shown(gang.character)];
    view(X, Z, 3.6, 2.1, -0.9); await run(0.1); await shot('seated_npcs_police_car');
    cop.character.exitVehicle('left'); gang.character.exitVehicle('right'); await run(0.8);
    const after = [shown(cop.character), shown(gang.character)];
    R.notes.npcs = { armed, seated, after, skins: [!!cop.character.skin, !!gang.character.skin] };
    check('npc weapons hidden while seated', seated[0] === 0 && seated[1] === 0, R.notes.npcs);
    check('npc weapons back after exit', after[0] === armed[0] && after[1] === armed[1], R.notes.npcs);
    game.cameraRig.endCinematic(0);
    npcs.clear('sw'); vehicles.despawn(v);
    X += 30;
  }
  // realistic-skin corpses close up
  {
    putFoot(X - 12, Z, 0);
    const bodies = [];
    const presets = ['civilian', 'cop', 'gang_b', 'tourist'];
    for (let i = 0; i < 4; i++) bodies.push(C.create({ preset: presets[i], seed: 40 + i, kind: 'ped', position: [X + (i % 2) * 2.2, deckY(X, Z), Z - 1.5 + Math.floor(i / 2) * 2.6], yaw: i * 1.3 }));
    await run(1);
    bodies[0].takeDamage(500, { type: 'bullet', direction: new THREE.Vector3(0, 0, 1) });
    bodies[1].kill();
    bodies[2].takeDamage(500, { type: 'melee', direction: new THREE.Vector3(1, 0, 0) });
    bodies[3].setPose('talk'); await run(0.5); bodies[3].takeDamage(500, { type: 'bullet', direction: new THREE.Vector3(-1, 0, 0) });
    await run(3);
    R.notes.corpseSkins = bodies.map((b) => ({ skin: !!(b.skin && b.skin.near), st: b.state }));
    view(X + 1.1, Z, -4.2, 2.6, -3.2); await run(0.1); await shot('corpses_skins_close');
    view(X + 1.1, Z, 3.5, 1.4, 3.5); await run(0.1); await shot('corpses_skins_low');
  }
  Q.finish();
} catch (e) {
  R.fails.push('exception ' + (e && e.stack || e));
  Q.finish();
}
