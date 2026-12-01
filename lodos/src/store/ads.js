// Ad abstraction (game.store.ads). The shipped app has NO ad SDK: the provider is 'none' and every call is a no-op,
// so nothing is shown and the 'reklamsiz' product is not offered (catalog needsAds). Plugging in Google Mobile Ads
// (AdMob) means adding a native bridge — see store/ADS.md — that exposes window.LodosAds and answers with window
// 'lodos:ads' CustomEvents; this module then picks it up as provider 'android' without further game changes.
//
// Placements (never during gameplay): 'respawn' (wasted / busted screen, already faded), 'mission' (after a mission
// result banner). Interstitials: not in the first 8 min of a session, ≥ 5 min apart, ≤ 6 per session, never while a
// menu is open, never with 'reklamsiz' owned. Rewarded (opt-in only, "+2.500 ₺ oyun parası"): ≤ 5 per game day of
// real time, unaffected by 'reklamsiz' (the player chooses to watch).
//
// API: provider ('none'|'android'|'mock'), supported (bool), canRewarded (bool), maybeInterstitial(placement) → bool,
//      showRewarded(placement) → Promise<bool rewarded>, stats { interstitials, rewarded, last }, dispose()
// Native bridge contract (window.LodosAds): isReady(kind) → bool, showInterstitial(placement), showRewarded(placement);
//   events detail JSON {type:'closed'|'rewarded'|'failed', kind, placement}.
// 'mock' (?iap=mock&ads=mock, tests only) shows nothing and resolves at once; it exists to test caps / entitlement.

const FIRST_AFTER = 8 * 60, GAP = 5 * 60, MAX_SESSION = 6, REWARDED_MAX_DAY = 5;
export const REWARDED_MONEY = 2500;

function urlParam(name) {
  try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
}

export function createAds(game, store) {
  const native = typeof window !== 'undefined' ? window.LodosAds : null;
  const provider = native && typeof native.showInterstitial === 'function' ? 'android'
    : store.billingKind === 'mock' && urlParam('ads') === 'mock' ? 'mock' : 'none';
  const stats = { interstitials: 0, rewarded: 0, last: null };
  let lastShownAt = -1e9, startAt = 0, pendingReward = null;
  const offs = [];
  const now = () => game.time.realElapsed;
  const menuOpen = () => { const m = game.ui && game.ui.menus; return !!(m && m.isOpen); };

  const onNative = (e) => {
    let d = e && e.detail;
    try { if (typeof d === 'string') d = JSON.parse(d); } catch (err) { return; }
    if (!d || d.kind !== 'rewarded' || !pendingReward) return;
    if (d.type === 'rewarded') { const r = pendingReward; pendingReward = null; r(true); }
    else if (d.type === 'closed' || d.type === 'failed') { const r = pendingReward; pendingReward = null; r(false); }
  };
  if (provider === 'android') window.addEventListener('lodos:ads', onNative);

  function rewardedToday() {
    const day = new Date().toISOString().slice(0, 10);   // real-world day (ads are a real-world budget, not game time)
    const s = store.state.ads || (store.state.ads = { day, rewarded: 0 });
    if (s.day !== day) { s.day = day; s.rewarded = 0; }
    return s;
  }

  const api = {
    provider,
    get supported() { return provider !== 'none'; },
    get canRewarded() { return provider !== 'none' && rewardedToday().rewarded < REWARDED_MAX_DAY && !pendingReward; },
    stats,
    maybeInterstitial(placement) {
      if (provider === 'none' || store.owns('reklamsiz')) return false;
      const t = now();
      if (t - startAt < FIRST_AFTER || t - lastShownAt < GAP || stats.interstitials >= MAX_SESSION || menuOpen()) return false;
      if (provider === 'android') { try { if (native.isReady && !native.isReady('interstitial')) return false; native.showInterstitial(String(placement)); } catch (e) { return false; } }
      lastShownAt = t; stats.interstitials++; stats.last = placement;
      game.events.emit('ads:interstitial', { placement });
      return true;
    },
    showRewarded(placement) {
      if (!api.canRewarded) return Promise.resolve(false);
      const grant = (ok) => {
        if (ok) {
          rewardedToday().rewarded++; stats.rewarded++; store.persist();
          store.grantFree('reklam_odulu', { money: REWARDED_MONEY });
        }
        return ok;
      };
      if (provider === 'mock') return Promise.resolve(grant(true));
      return new Promise((resolve) => {
        pendingReward = (ok) => resolve(grant(ok));
        try { native.showRewarded(String(placement)); } catch (e) { pendingReward = null; resolve(false); }
      });
    },
    /** Test hook: pretend the session has been running long enough for an interstitial. */
    _resetCaps() { startAt = now() - FIRST_AFTER; lastShownAt = -1e9; stats.interstitials = 0; },
    init() {
      startAt = now();
      if (provider === 'none') return;
      offs.push(game.events.on('flow:respawned', () => api.maybeInterstitial('respawn')));
      offs.push(game.events.on('mission:passed', () => setTimeout(() => api.maybeInterstitial('mission'), 4500)));
    },
    dispose() {
      for (const off of offs) off();
      offs.length = 0;
      if (provider === 'android') window.removeEventListener('lodos:ads', onNative);
    },
  };
  return api;
}
