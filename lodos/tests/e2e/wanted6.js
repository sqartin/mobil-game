// e2e (built game): 6-star wanted level — HUD shows 6 stars, police caps grow, cop kills at 5 stars push to 6,
// explosions alone stop at 5. node tools/e2e.mjs tests/e2e/wanted6.js --name wanted6 --mobile --quality potato --timeout 300
await sleep(1200);
const r = {};
const p = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p;
await sleep(3000);
if (game.missions && game.missions.active) game.missions.abort();
for (let i = 0; i < 40 && game.mode !== 'play'; i++) await sleep(250);
const W = game.wanted, P = game.police;
game.devmenu.cheats.setGod(true);
let wasted = 0; game.events.on('player:wasted', () => wasted++);
r.max = W.maxLevel;
assert(W.maxLevel === 6, 'max level is 6');
r.hudStars = document.querySelectorAll('.lh-wanted i').length;
assert(r.hudStars === 6, 'HUD has 6 star slots');
// explosions alone cap at 5
for (let i = 0; i < 12; i++) { W.crime('explosion', { position: game.player.position, always: true }); await sleep(1100); }
r.afterExplosions = W.level;
assert(W.level === 5, 'explosions stop at 5 stars');
const caps5 = { ...P.caps };
// cop kills push on to 6
for (let i = 0; i < 4 && W.level < 6; i++) { W.crime('copKill', { position: game.player.position, always: true }); await sleep(300); }
r.afterCopKills = W.level;
assert(W.level === 6, 'killing cops at 5 stars reaches 6');
await sleep(6000);
r.caps = { five: caps5.cars, six: P.caps.cars };
r.on = document.querySelectorAll('.lh-wanted i.on').length;
assert(r.on === 6, 'six stars lit');
assert(P.caps.cars >= caps5.cars, 'police car cap does not drop at 6');
r.units = P.units.length; r.heli = !!P.heli;
await shot('six_stars');
W.setLevel(0);
r.wasted = wasted;
r.errors = game.errors.map((e) => e.system + '.' + e.hook + ':' + e.message).slice(0, 8);
assert(r.errors.length === 0, 'no game errors');
return r;
