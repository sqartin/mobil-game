// e2e (built game): police helicopter searchlight at night — the beam must read as light on the ground/player,
// not as a flat fog disc the player's feet sink into. node tools/e2e.mjs tests/e2e/heli_light.js --name heli_light --mobile --quality potato --timeout 300
await sleep(1200);
const r = {};
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(3000);
if (game.missions && game.missions.active) game.missions.abort();
for (let i = 0; i < 40 && game.mode !== 'play'; i++) await sleep(250);
for (const k of ['peds', 'traffic']) if (game[k] && game[k].setEnabled) game[k].setEnabled(false);
game.sky.setTime(23); if (game.sky.setTimePaused) game.sky.setTimePaused(true);
const pl = game.player;
game.player.health = 1e9; if (game.cheats && game.cheats.setGod) game.cheats.setGod(true);
{ const x = pl.position.x + 70, z = pl.position.z + 10; pl.teleport(x, game.world.heightAt(x, z) + 0.05, z, 0); game.cameraRig.snap(true); await sleep(800); }
if (game.markers && game.markers.list) r.markersNear = game.markers.list.filter((m) => m.position && Math.hypot(m.position.x - pl.position.x, m.position.z - pl.position.z) < 12).length;
game.wanted.setLevel(5); if (game.wanted.lock) game.wanted.lock(true);
for (let i = 0; i < 160 && !(game.police.heli && game.police.heli.heli.state === 'fly' && Math.hypot(game.police.heli.heli.position.x - pl.position.x, game.police.heli.heli.position.z - pl.position.z) < 50); i++) await sleep(250);
r.heli = !!game.police.heli;
await sleep(2500);
game.cameraRig.snap(true);
await shot('beam_back');
game.cameraRig.yaw += 1.6; await sleep(800); await shot('beam_side');
if (game.cameraRig.pitch !== undefined) { game.cameraRig.pitch = -0.15; } await sleep(800); await shot('beam_low');
r.errors = game.errors.map((e) => e.system + '.' + e.hook + ':' + e.message).slice(0, 8);
return r;
