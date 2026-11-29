// Recorded adaptive score: plays real songs (Kevin MacLeod, incompetech.com, CC BY 4.0 — assets/CREDITS.md) for the
// score cues instead of the generative kits. The songs are packed like the radio's (tools/radio-gen.mjs →
// assets/radio/<id>/<nn>.mp3 + index.json, ~20 s mp3 pieces with a small cross-fade overlap) and streamed one piece
// ahead, so only 1-2 BufferSources play at a time. Each cue has a small playlist that is shuffled and played back to
// back (short gap between songs). If the index or a song cannot be loaded (file:// page, missing asset) the deck
// falls back to the procedural score (a MusicStream / Kit created by audio.js) routed through the same output.
//
//   new ScoreDeck(ctx, dest, cue, { fallback(dest) → kit, fadeIn? })
//     Kit-compatible surface used by audio.js: id, start(t, fadeIn), schedule(until, now), fade(t, level, seconds),
//     dispose(), info(), sources
export const SCORE_TRACKS = {
  // title + opening: an Eastern, cinematic theme that sounds like the city (strings, darbuka-style percussion) — always
  // the first thing heard; the bazaar piece follows. ORDERED lists (see ORDERED) are never shuffled.
  menu: ['ibn_al_noor', 'mystery_bazaar', 'return_of_the_mummy'],
  calm: ['eastern_thought', 'on_my_way', 'late_night_radio', 'andreas_theme', 'spy_glass'],
  tension: ['enter_the_maze', 'crypto', 'industrial_cinematic'],
  chase: ['cut_and_run', 'exit_the_premises', 'movement_proposition'],
  finale: ['hiding_your_reality', 'five_armies'],
};

const ORDERED = { menu: true };      // cues whose playlist plays in the written order (the title theme opens the game)
const BASE = 'assets/radio/';
const GAIN = 1.7;          // recorded songs (-17 LUFS mono) vs. the procedural score's level on the music bus
const PREFETCH = 7;        // s: fetch + decode the next piece this long before it is due
const GAP = 1.2;           // s of silence between two songs of a playlist

let indexPromise = null;
function loadIndex() {
  if (!indexPromise) {
    indexPromise = (typeof fetch === 'function'
      ? fetch(BASE + 'index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))
      : Promise.resolve(null)
    ).then((j) => (j && j.tracks ? j : null), () => null);
  }
  return indexPromise;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

export class ScoreDeck {
  constructor(ctx, dest, id, opts = {}) {
    this.ctx = ctx; this.id = id;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    this.mix = ctx.createGain(); this.mix.gain.value = GAIN; this.mix.connect(this.out);
    this.makeFallback = opts.fallback || null;
    this.fallbackKit = null;
    this.disposed = false; this.started = false;
    this.index = null;
    this.playlist = ORDERED[id] ? (SCORE_TRACKS[id] || []).slice() : shuffle((SCORE_TRACKS[id] || []).slice());
    this.pi = -1;            // playlist position of the current song
    this.song = null;        // { track, n, t0, next, loading, end }
    this.srcs = [];
    this.title = null;
  }
  get sources() { return this.fallbackKit ? (this.fallbackKit.sources || 0) : this.srcs.length; }
  info() {
    if (this.fallbackKit) return { id: this.id, fallback: true, ...(this.fallbackKit.info ? this.fallbackKit.info() : {}) };
    return { id: this.id, recorded: true, track: this.song ? this.song.track : null, title: this.title };
  }

  start(t, fadeIn = 0.6) {
    if (this.started) return;
    this.started = true;
    const g = this.out.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(1, now + Math.max(0.05, fadeIn));
    if (!this.playlist.length) { this._fallback(fadeIn); return; }
    loadIndex().then((idx) => {
      if (this.disposed) return;
      const ok = idx && this.playlist.every((tr) => idx.tracks[tr]);
      if (!ok) { this._fallback(fadeIn); return; }
      this.index = idx;
      this._nextSong(this.ctx.currentTime + 0.05);
    });
  }
  fade(t, level, seconds) {
    const g = this.out.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.setTargetAtTime(level, t, Math.max(0.01, seconds / 3));
  }
  schedule(until, now) {
    if (this.disposed || !this.started) return;
    if (this.fallbackKit) { this.fallbackKit.schedule(until, now); return; }
    const s = this.song;
    if (!s || s.loading || s.t0 < 0) return;
    now = now === undefined ? this.ctx.currentTime : now;
    const C = this.index.chunk;
    if (s.next < s.n) {
      if (s.t0 + s.next * C - now < PREFETCH) this._load(s, s.next);
    } else if (s.end - now < PREFETCH) {
      this._nextSong(s.end + GAP);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const src of this.srcs) { src.onended = null; try { src.stop(); src.disconnect(); } catch (err) { /* gone */ } }
    this.srcs.length = 0;
    if (this.fallbackKit) { try { this.fallbackKit.dispose(); } catch (err) { /* gone */ } }
    try { this.mix.disconnect(); this.out.disconnect(); } catch (err) { /* gone */ }
  }

  // ---- internals
  _fallback(fadeIn) {
    if (this.fallbackKit || this.disposed || !this.makeFallback) return;
    try { this.fallbackKit = this.makeFallback(this.out, fadeIn); } catch (err) { this.fallbackKit = null; }
  }
  _nextSong(startAt) {
    this.pi = (this.pi + 1) % this.playlist.length;
    if (this.pi === 0 && this.song && !ORDERED[this.id]) shuffle(this.playlist);
    const track = this.playlist[this.pi], info = this.index.tracks[track];
    this.title = info.title;
    this.song = { track, n: info.chunks, dur: info.duration, t0: -1, plannedT0: startAt, next: 0, loading: false, end: Infinity, failed: false };
    this._load(this.song, 0);
  }
  _load(s, i) {
    s.loading = true;
    const url = BASE + s.track + '/' + String(i).padStart(2, '0') + '.mp3';
    fetch(url)
      .then((r) => { if (!r.ok) throw new Error('score chunk ' + r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => {
        try { const p = this.ctx.decodeAudioData(ab, res, rej); if (p && typeof p.then === 'function') p.then(res, rej); } catch (err) { rej(err); }
      }))
      .then((buf) => {
        s.loading = false;
        if (this.disposed || s !== this.song) return;
        if (i === 0) {
          s.t0 = Math.max(s.plannedT0, this.ctx.currentTime + 0.05);
          s.end = s.t0 + s.dur;
        }
        this._play(s, i, buf);
        s.next = i + 1;
      }, () => {
        s.loading = false;
        if (this.disposed || s !== this.song) return;
        // a song that cannot start → procedural score; a missing later piece → move on to the next song
        if (i === 0 && !this.srcs.length) this._fallback(1.2);
        else {
          // a piece of a later song is missing: skip on. A song that never started still needs a clock, or schedule()
          // (which waits for t0) would never move to the next song and the score would stay silent for good
          if (s.t0 < 0) s.t0 = Math.max(0, s.plannedT0);
          s.next = s.n; s.end = Math.min(s.end, this.ctx.currentTime);
        }
      });
  }
  _play(s, i, buf) {
    const ctx = this.ctx, now = ctx.currentTime, C = this.index.chunk, OV = this.index.overlap;
    const a = i === 0 ? 0 : i * C - OV;
    let when = s.t0 + a, offs = 0;
    if (when < now + 0.01) { offs = now + 0.01 - when; when = now + 0.01; }
    if (offs >= buf.duration - 0.02) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.connect(g); g.connect(this.mix);
    const startT = s.t0 + a;
    if (offs > 0) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(1, when + 0.03); }
    else if (i > 0) { g.gain.setValueAtTime(0, startT); g.gain.linearRampToValueAtTime(1, startT + OV); }
    if (i < s.n - 1) {
      const e = s.t0 + (i + 1) * C;
      if (e - OV > when + 0.03) { g.gain.setValueAtTime(1, e - OV); g.gain.linearRampToValueAtTime(0, e); }
    }
    src.onended = () => {
      try { src.disconnect(); g.disconnect(); } catch (err) { /* gone */ }
      const k = this.srcs.indexOf(src); if (k >= 0) { this.srcs[k] = this.srcs[this.srcs.length - 1]; this.srcs.pop(); }
    };
    src.start(when, offs);
    this.srcs.push(src);
  }
}
