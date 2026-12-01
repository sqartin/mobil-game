// Play Store listing captures from the BUILT game (real renderer, real HUD). Copy the results to store/graphics/:
//   phone screenshots (1920×1080, landscape like the game):
//     node tools/e2e.mjs tests/e2e/store_shots.js --name store_shots --mobile --width 1920 --height 1080 --quality medium --timeout 3000
//   feature graphic (1024×500): same scenario, --name store_feature --width 1024 --height 500 (window.innerWidth 1024 → feature mode)
// The feature graphic hides the HUD and lays the game logo over a golden-hour view of the Bosphorus.
// Headless software GL can need > 30 s per 1080p frame (playwright's screenshot timeout): use --quality medium on a slow
// machine, or a local copy of tools/e2e.mjs whose page.screenshot() passes { timeout: 0 }.
const feature = window.innerWidth === 1024 && window.innerHeight === 500;
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
const settle = async (sec = 2.5) => { await step(sec); await sleep(1200); };
const pl = game.player, dm = game.devmenu, sky = game.sky, rig = game.cameraRig, w = game.world;
const poi = (n) => w.poi(n);
const put = async (n, dx = 0, dz = 0, yaw) => { const p = poi(n); pl.teleport(p.x + dx, undefined, p.z + dz, yaw === undefined ? p.yaw : yaw); await step(1.5); return p; };
const cam = (pos, at, fov = 58) => rig.cinematic({ position: pos, lookAt: at, fov, blend: 0 });
// no notifications and no DEV button / "HİLE AÇIK" tag (the police-off toggle used for calm shots is a cheat)
const clean = () => { try { document.querySelectorAll('.hud-note, .hn-item, #hud-notify > *').forEach((e) => e.remove()); document.querySelectorAll('#dev-btn, #dev-tag').forEach((e) => { e.style.display = 'none'; }); } catch (e) { /* optional */ } };
const out = { shots: [] };
const snap = async (label) => { clean(); await shot(label); out.shots.push(label); };

await sleep(1500);
// (the title screen is too dark for the listing: no title shot)
const p0 = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p0;
await step(2);
if (game.missions.active) game.missions.abort();
if (game.ui.menus.isOpen) game.ui.menus.hide();
if (!feature) dm.cheats.setPoliceOff(true);
// 1080p in headless software GL is very slow: shade the 3D view at 60 % (as the adaptive resolution does on phones) — the
// HUD and menus stay at full resolution
if (!feature && window.innerWidth >= 1600) game.setRenderScale(0.6);
pl.addMoney(48250);

if (feature) {
  // no HUD / DEV tag / mission beacons on the feature graphic: only the city and the logo
  const uiRoot = document.getElementById('ui-root'); if (uiRoot) uiRoot.style.visibility = 'hidden';
  try { game.markers.clear('mission-start'); } catch (e) { /* optional */ }
  sky.setTime(18.9); sky.setWeather('clear', 0);
  const k = await put('viewpoint_kiz_kulesi');
  const fx = Math.sin(k.yaw || 0), fz = Math.cos(k.yaw || 0);
  cam([k.x + fx * 30, 14, k.z + fz * 30], [k.x - fx * 160 + fz * 25, 9, k.z - fz * 160 - fx * 25], 50);   // the Bosphorus bridge lies behind the viewpoint
  await settle(3);
  const o = document.createElement('div');
  // logo top-right over the evening sky (Kız Kulesi stands on the left, the bridge and the mosque below the text)
  o.style.cssText = 'position:fixed;inset:0;z-index:999;pointer-events:none;display:flex;flex-direction:column;align-items:flex-end;justify-content:flex-start;padding:46px 60px 0 0;'
    + 'background:radial-gradient(ellipse 52% 46% at 82% 22%,rgba(7,8,11,.55) 0%,rgba(7,8,11,.25) 60%,rgba(7,8,11,0) 100%);color:#ece5d8;font-family:"Barlow Condensed",sans-serif;text-shadow:0 2px 14px rgba(0,0,0,.45);';
  o.innerHTML = '<div style="font-weight:800;font-size:112px;letter-spacing:.06em;line-height:.9">LODOS</div>'
    + '<div style="margin-top:14px;font-weight:600;font-size:30px;letter-spacing:.22em;color:#e2a640">AÇIK DÜNYA · İSTANBUL</div>';
  document.body.appendChild(o);
  await sleep(400);
  await snap('feature_graphic');
  return out;
}

// ?shots=02,05 renders only those (each 1080p shot takes minutes in software GL)
const only = new URLSearchParams(location.search).get('shots');
const want = (id) => !only || only.split(',').includes(id);
const leave = async () => { if (pl.inVehicle && pl.exitVehicle) { pl.exitVehicle({ instant: true }); await step(0.5); } rig.endCinematic && rig.endCinematic(0); };
const behind = (v, back, up, ahead) => { const y = v.yaw || 0, fx = Math.sin(y), fz = Math.cos(y), p = v.position;
  cam([p.x - fx * back, p.y + up, p.z - fz * back], [p.x + fx * ahead, p.y + 1, p.z + fz * ahead], 60); };

// 02 driving: sports car on the expressway, chase camera
if (want('02')) {
  sky.setTime(10.5); sky.setWeather('clear', 0);
  await put('expressway_start');
  const car = dm.cheats.spawnVehicle('yildirim'); await step(1);
  if (car) pl.enterVehicle(car, { instant: true });
  await key('KeyW', 'down'); await step(4); await key('KeyW', 'up');
  await settle(1.5);
  await snap('02_drive');
  await leave();
}

// 03 Kız Kulesi and the Bosphorus bridge at sunset (same view as the feature graphic, with the HUD)
if (want('03')) {
  sky.setTime(18.9); sky.setWeather('clear', 0);
  const k = await put('viewpoint_kiz_kulesi');
  const fx = Math.sin(k.yaw || 0), fz = Math.cos(k.yaw || 0);
  cam([k.x + fx * 30, 14, k.z + fz * 30], [k.x - fx * 160 + fz * 25, 9, k.z - fz * 160 - fx * 25], 56);
  await settle(2.5);
  await snap('03_sunset');
  await leave();
}

// 04 night street, on foot with a weapon
if (want('04')) {
  sky.setTime(22.2); sky.setWeather('clear', 0);
  await put('clock_square');
  pl.inventory.give('pistol', 60);
  await settle(2.5);
  await snap('04_night_square');
}

// 05 rain on the expressway in a muscle car
if (want('05')) {
  sky.setTime(14); sky.setWeather('rain', 0);
  await put('expressway_end');
  const car2 = dm.cheats.spawnVehicle('muscle'); await step(1);
  if (car2) pl.enterVehicle(car2, { instant: true });
  await key('KeyW', 'down'); await step(4); await key('KeyW', 'up');
  await settle(1.5);
  await snap('05_rain');
  await leave();
  sky.setWeather('clear', 0);
}

// 06 speedboat on open water
if (want('06')) {
  sky.setWeather('clear', 0); sky.setTime(12);
  await put('marina_workshop');
  const boat = dm.cheats.spawnVehicle('lodos23'); await step(3);
  await key('KeyW', 'down'); await step(6); await key('KeyW', 'up');
  if (boat) behind(boat, 13, 5, 30);
  await settle(1);
  await snap('06_boat');
  await leave();
}

// 07 aircraft over the city
if (want('07')) {
  sky.setWeather('clear', 0); sky.setTime(11);
  dm.cheats.spawnAircraft('marti', 'air'); await step(3);
  await settle(1.5);
  await snap('07_flight');
}

out.errors = (game.errors || []).map((e) => `${e.system}.${e.hook}: ${e.message}`);
return out;
