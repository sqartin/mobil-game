// Impact audio levels with the REAL audio system: every crash layer (crash_tap / small / medium / big, glass,
// metal_scrape) and the 'scrape' loop, played next to the listener; peak + RMS of the hit and of its tail (0.35-0.9 s:
// reverb / delay flutter). Run once per audio tier and compare:
//   node tools/harness.mjs tests/harness/vehx_audio.js --seconds 120 --shots 0                     (high tier)
//   node tools/harness.mjs tests/harness/vehx_audio.js --seconds 120 --shots 0 --quality potato    (low tier)
import { bootWith } from '../../src/debug/boot.js';
import { createAudio } from '../../src/audio/audio.js';
import { createFlatWorld as createWorld } from './flatWorld.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const game = await bootWith({ audio: createAudio, world: createWorld }, { start: false });
const audio = game.audio;
const R = { tier: audio.tier, fails: [], shots: {} };
audio.unlock();
await Promise.race([audio.ready, sleep(60000)]);
R.bank = audio.stats().bank;
game.setSetting?.('musicVolume', 0);
const pos = { x: 2, y: 1, z: 2 };
async function measure(ms) {
  let peak = 0, sum = 0, n = 0;
  const end = performance.now() + ms;
  while (performance.now() < end) { game.tick(1 / 60, false); const m = audio.meter(); if (m.peak > peak) peak = m.peak; sum += m.rms * m.rms; n++; await sleep(16); }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(4) };
}
const base = await measure(600);             // ambience floor
R.floor = base;
for (const name of ['crash_tap', 'crash_small', 'crash_medium', 'crash_big', 'glass', 'metal_scrape']) {
  await sleep(900);
  const h = audio.play(name, { position: pos, volume: 1 });
  const hit = await measure(330), tail = await measure(560);
  R.shots[name] = { started: !!h, hit, tail };
  if (!h) R.fails.push(name + ' did not start');
  if (hit.peak > 0.995) R.fails.push(name + ' clips');
}
// machine-gun guard: 10 calls in 100 ms → only the first plays (gap)
let played = 0;
for (let i = 0; i < 10; i++) { if (audio.play('crash_small', { position: pos })) played++; await sleep(10); }
R.burst = played;
if (played > 2) R.fails.push('crash_small burst not rate limited: ' + played);
// scrape loop
await sleep(900);
const lp = audio.loop('scrape', { position: pos, volume: 0.8, pitch: 1 });
R.scrape = await measure(1500);
lp.setPitch(1.5); R.scrapeFast = await measure(800);
lp.stop(0.1);
R.after = await measure(600);
if (!(R.scrape.rms > base.rms * 1.3)) R.fails.push('scrape loop inaudible');
R.errors = game.errors.map((e) => String(e.message || e));
window.__harnessResult = R;
window.__harnessDone = true;
