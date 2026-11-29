// Gibberish "talking" for dialogue lines (no voice-over): a quick burble of buzzy syllables that follows the line's
// own vowels — "vızvız" speech in the spirit of The Sims / Animal Crossing. Every speaker has a fixed voice (pitch,
// timbre, speed), so you can tell who is talking without words. Built from WebAudio nodes scheduled ahead (a line is
// ~10-60 tiny notes), routed into the sfx bus (follows the SFX volume and the pause fade).
//
//   createBabble({ ctx(), dest(), running() }) → babble(who, text, maxSeconds) → handle | null
//     handle { duration, playing, pending: false, stop(fade) }   (same surface the dialogue uses for voice-over)

/** speaker → [base Hz, speed (syllables / s), wave, brightness 0..1] */
const VOICES = {
  'Yasin': [138, 13, 'sawtooth', 0.55],
  'Anne': [232, 11, 'triangle', 0.45],
  'Mert': [168, 15, 'sawtooth', 0.6],
  'Serhat': [112, 12, 'sawtooth', 0.7],
  'Burak': [190, 16, 'square', 0.6],
  'Genç': [200, 16, 'square', 0.6],
  'Volkan': [96, 10, 'sawtooth', 0.4],
  'Cemal Usta': [104, 10.5, 'sawtooth', 0.45],
  'Doktor': [255, 13, 'triangle', 0.5],
  'Nuri Amca': [92, 9.5, 'sawtooth', 0.4],
  'Polis Memuru': [126, 14, 'square', 0.55],
  'Kemal (mektup)': [108, 9.5, 'triangle', 0.35],
};
const FEMALE = /anne|doktor|kadın|teyze|abla/i;
/** rough vowel formants (Hz): the bandpass that gives each syllable its colour */
const FORMANT = { a: 1100, e: 1800, ı: 1400, i: 2300, o: 800, ö: 1500, u: 650, ü: 1700 };
const VOWELS = /[aeıioöuüâîû]/;

function voiceOf(who) {
  if (VOICES[who]) return VOICES[who];
  // unknown speakers: a stable voice from the name
  let h = 0; for (let i = 0; i < who.length; i++) h = (h * 31 + who.charCodeAt(i)) >>> 0;
  const f = FEMALE.test(who);
  return [(f ? 215 : 118) + (h % 40), 12 + (h % 4), 'sawtooth', 0.5];
}

export function createBabble(host) {
  return function babble(who, text, maxSeconds) {
    const ctx = host.ctx(), dest = host.dest();
    if (!ctx || !dest || !host.running() || !who || !text) return null;
    const [base, speed, wave, bright] = voiceOf(String(who));
    const t = String(text).toLocaleLowerCase('tr-TR');
    const shout = /!/.test(t), question = /\?\s*$/.test(t);
    // syllable plan: one note per vowel, pauses at punctuation / spaces
    const plan = [];
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (VOWELS.test(c)) plan.push({ v: c.normalize('NFD')[0] === 'â' ? 'a' : c });
      else if (/[.!?…]/.test(c)) plan.push({ pause: 0.22 });
      else if (/[,;:—-]/.test(c)) plan.push({ pause: 0.12 });
      else if (c === ' ' && plan.length && !plan[plan.length - 1].pause) plan.push({ pause: 0.03 });
    }
    while (plan.length && plan[plan.length - 1].pause) plan.pop();
    const notes = plan.filter((p) => !p.pause).length;
    if (!notes) return null;
    const step = 1 / speed;
    const limit = Math.max(0.4, Number.isFinite(maxSeconds) ? maxSeconds : 6);
    const t0 = ctx.currentTime + 0.03;
    const out = ctx.createGain();
    out.gain.value = shout ? 0.34 : 0.24;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200 + 2600 * bright; lp.Q.value = 0.4;
    lp.connect(out); out.connect(dest);
    const oscs = [];
    let at = t0, n = 0, end = t0;
    for (const p of plan) {
      if (p.pause) { at += p.pause; continue; }
      if (at - t0 > limit) break;
      n++;
      const len = step * (0.62 + Math.random() * 0.25);
      // pitch: speaker base, a little wobble, phrase falls toward the end; questions rise, shouts go up
      const k = n / notes;
      let f = base * (1 + (Math.random() - 0.5) * 0.18) * (1.06 - 0.12 * k);
      if (question && k > 0.8) f *= 1.22;
      if (shout) f *= 1.15;
      const o = ctx.createOscillator(); o.type = wave;
      o.frequency.setValueAtTime(f, at);
      o.frequency.linearRampToValueAtTime(f * (0.92 + Math.random() * 0.12), at + len);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = (FORMANT[p.v] || 1200) * (base > 180 ? 1.15 : 1); bp.Q.value = 3.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(1, at + 0.012);
      g.gain.setTargetAtTime(0, at + len * 0.55, len * 0.25);
      o.connect(bp); bp.connect(g); g.connect(lp);
      // a touch of the raw tone keeps it "buzzy" (vızvız) rather than whistly
      const dry = ctx.createGain(); dry.gain.value = 0.18; o.connect(dry); dry.connect(g);
      o.start(at); o.stop(at + len + 0.08);
      o.onended = () => { try { o.disconnect(); bp.disconnect(); g.disconnect(); dry.disconnect(); } catch (e) { /* gone */ } };
      oscs.push(o);
      at += step;
      end = at;
    }
    const duration = end - t0;
    const h = {
      duration, pending: false, playing: true,
      stop(fade = 0.06) {
        if (!h.playing) return;
        h.playing = false;
        const now = ctx.currentTime;
        try { out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(out.gain.value, now); out.gain.linearRampToValueAtTime(0, now + fade); } catch (e) { /* gone */ }
        setTimeout(() => { for (const o of oscs) { try { o.stop(); } catch (e) { /* done */ } } try { lp.disconnect(); out.disconnect(); } catch (e) { /* gone */ } }, (fade + 0.05) * 1000);
      },
    };
    setTimeout(() => { if (h.playing) { h.playing = false; try { lp.disconnect(); out.disconnect(); } catch (e) { /* gone */ } } }, (duration + 0.4) * 1000);
    return h;
  };
}
