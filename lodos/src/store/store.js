// In-app purchases — system 'store' (game.store). Products: src/store/catalog.js. Billing back-end: src/store/billing.js
// ('play' inside the Android app through BillingBridge.java, 'mock' with ?iap=mock for tests, 'none' on the web).
// UI: the "Mağaza" screen (ui/menus.js → ui/storeUI.js). Ads: src/store/ads.js (provider 'none' in the shipped app).
//
// API
//   billingKind 'play'|'mock'|'none' · status 'offline'|'connecting'|'ready'|'unavailable' · busy (a purchase in flight)
//   list() → [{ ...catalog product, price, available, owned, pending }]   (only products that can be offered)
//   owns(id) → bool                 non-consumable entitlement ('gelistirici_menusu', 'reklamsiz')
//   gated → bool                    the DEV menu needs 'gelistirici_menusu' (Play / mock builds without the dev unlock)
//   devUnlocked → bool              !gated || owns('gelistirici_menusu')   (ui/devmenu.js checks this)
//   purchase(id) → Promise<{ ok, code?, pending?, restored? }>      restore() → Promise<bool>
//   grantFree(source, grant)        e.g. rewarded ads (no purchase token)
//   offerDev()                      opens the Mağaza on the DEV menu card (locked DEV button / F1)
//   renderPanel(body, opts) → dispose   (Mağaza screen content)
//   state, persist(), ads, mock (mock back-end controls, tests only)
// Events: 'store:changed' { reason }, 'store:owned' { id, owned }, 'store:granted' { id, token, money },
//   'store:error' { id, code }.
//
// Entitlements: non-consumables are kept in save key 'store' (survives "Yeni Oyun") and refreshed from Play on every
// start (restore); a non-consumable missing from a successful Play query is revoked (refund). Unacknowledged ones are
// acknowledged (Play refunds them after 3 days otherwise).
// Consumables, grant exactly once per purchase token: the token is written to the ledger first (state 'recorded'),
// then consumed at Play; the grant goes into the CURRENT save's wallet as soon as the player is in play ('wallet') and
// the entry becomes 'applied' on the next successful save (flow:saved, forced right away). A crash before that save, a
// "Yeni Oyun" or "Devam Et" before it puts the entry back to 'recorded' so it is applied again. A token that is already
// in the ledger is never granted twice, however often Play reports it.
//
// DEV unlock for internal builds: build.mjs --dev / --dev-unlock (__DEV_UNLOCK__), or ?dev=1 outside the Play app.
import { PRODUCTS, productById, PRODUCT_IDS } from './catalog.js';
import { createBilling, CODES } from './billing.js';
import { createAds } from './ads.js';
import { renderStorePanel } from '../ui/storeUI.js';

/* global __DEV_UNLOCK__ */
const DEV_UNLOCK_BUILD = typeof __DEV_UNLOCK__ !== 'undefined' && __DEV_UNLOCK__ === true;
const SLOT = 'store';
const LEDGER_KEEP = 300;
const real = (s) => !!s && s.isStub !== true;

function urlParam(name) {
  try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
}

export function createStore(game) {
  const state = { v: 1, owned: {}, ledger: {}, ads: null, freeSeq: 0 };
  const prices = new Map();            // id → { price, micros, currency }
  const missing = new Set();           // ids Play does not know (not created / not active in Play Console)
  const pendingIds = new Set();        // products with a pending (slow payment) purchase
  let status = 'offline', inflight = null, restoreWaiters = [], applying = [], backend = null, ads = null;
  let toApply = false;                 // some ledger entry is 'recorded' (checked per frame without walking the ledger)
  const offs = [];

  const notify = (text, icon) => { try { game.ui.notify(text, { icon: icon || 'money', seconds: 5 }); } catch (e) { /* ui optional */ } };
  const changed = (reason) => game.events.emit('store:changed', { reason });

  function persist() {
    const keys = Object.keys(state.ledger);
    if (keys.length > LEDGER_KEEP) {
      keys.sort((a, b) => (state.ledger[a].at || 0) - (state.ledger[b].at || 0));
      for (const k of keys.slice(0, keys.length - LEDGER_KEEP)) if (state.ledger[k].st === 'applied' && state.ledger[k].consumed) delete state.ledger[k];
    }
    try { game.save.set(SLOT, state); } catch (e) { /* storage optional */ }
  }

  function load() {
    const d = game.save && typeof game.save.get === 'function' ? game.save.get(SLOT, null) : null;
    if (!d || typeof d !== 'object') return;
    if (d.owned && typeof d.owned === 'object') for (const id in d.owned) if (productById(id) && productById(id).type === 'nonconsumable') state.owned[id] = d.owned[id];
    if (d.ledger && typeof d.ledger === 'object') {
      for (const t in d.ledger) {
        const e = d.ledger[t];
        if (!e || typeof e !== 'object') continue;
        // 'wallet' never survives a reload: if its save had happened it would be 'applied'
        state.ledger[t] = { id: String(e.id), st: e.st === 'applied' ? 'applied' : 'recorded', consumed: !!e.consumed, at: +e.at || 0, grant: e.grant || null };
        if (state.ledger[t].st === 'recorded') toApply = true;
      }
    }
    if (d.ads && typeof d.ads === 'object') state.ads = d.ads;
    state.freeSeq = +d.freeSeq || 0;
  }

  const owns = (id) => !!state.owned[id];
  const devOverride = () => DEV_UNLOCK_BUILD || (backend && backend.kind !== 'play' && urlParam('dev') === '1');
  const gated = () => !!backend && backend.kind !== 'none' && !devOverride();

  function setOwned(id, token, on) {
    const had = owns(id);
    if (on) state.owned[id] = { token, at: Date.now() }; else delete state.owned[id];
    if (had !== on) { persist(); game.events.emit('store:owned', { id, owned: on }); changed('owned'); }
  }

  // ------------------------------------------------------------------ billing events
  function onPurchases(ev) {
    const items = Array.isArray(ev.items) ? ev.items : [];
    const seenOwned = new Set();
    let touched = false;
    for (const it of items) {
      if (!it || typeof it.token !== 'string') continue;
      const ids = Array.isArray(it.products) ? it.products : [];
      for (const id of ids) {
        const p = productById(id);
        if (!p) { console.warn('[store] unknown product in purchase', id); continue; }
        if (it.state === 'pending') { pendingIds.add(id); touched = true; if (p.type === 'nonconsumable') seenOwned.add(id); continue; }
        if (it.state !== 'purchased') continue;
        pendingIds.delete(id);
        if (it.verified === false) { console.warn('[store] purchase signature check failed', id); game.events.emit('store:error', { id, code: 'signature' }); continue; }
        touched = true;
        if (p.type === 'nonconsumable') {
          seenOwned.add(id);
          const fresh = !owns(id);
          setOwned(id, it.token, true);
          if (!it.acknowledged) backend.acknowledge(it.token);
          if (fresh && ev.source === 'update') notify(p.unlock === 'devMenu' ? 'Geliştirici menüsü açıldı (DEV düğmesi / F1).' : `${p.title} etkin.`, p.unlock === 'devMenu' ? 'code' : 'check');
        } else {
          let e = state.ledger[it.token];
          if (!e) {
            e = state.ledger[it.token] = { id, st: 'recorded', consumed: false, at: Date.now(), grant: p.grant || null };
            toApply = true;
            persist();                                  // recorded BEFORE consuming: the grant cannot be lost or doubled
            game.events.emit('store:granted', { id, token: it.token, money: (p.grant && p.grant.money) || 0, recorded: true });
          }
          if (!e.consumed) backend.consume(it.token);
        }
        if (inflight && inflight.id === id) settle({ ok: true });
      }
    }
    if (ev.source === 'query') {
      // a successful Play query is the source of truth for non-consumables (refunds / revocations)
      for (const id of Object.keys(state.owned)) if (!seenOwned.has(id)) { setOwned(id, null, false); touched = true; }
      for (const id of [...pendingIds]) if (!items.some((it) => it && it.state === 'pending' && (it.products || []).includes(id))) pendingIds.delete(id);
    }
    if (inflight && items.some((it) => it && it.state === 'pending' && (it.products || []).includes(inflight.id))) settle({ ok: false, pending: true });
    if (touched) changed('purchases');
  }

  function settle(result) {
    if (!inflight) return;
    const r = inflight; inflight = null;
    clearTimeout(r.timer);
    r.resolve(result);
    changed('settled');
  }

  function onEvent(ev) {
    switch (ev.type) {
      case 'ready':
        status = ev.ok ? 'ready' : 'unavailable';
        if (ev.ok) { backend.queryProducts(PRODUCT_IDS.slice()); backend.restore(); }
        changed('status');
        break;
      case 'disconnected':
        if (status === 'ready') status = 'connecting';
        changed('status');
        break;
      case 'products':
        if (Array.isArray(ev.items)) for (const it of ev.items) if (it && it.id) { prices.set(it.id, { price: it.price || null, micros: it.micros, currency: it.currency }); missing.delete(it.id); }
        if (Array.isArray(ev.missing)) for (const id of ev.missing) missing.add(id);
        changed('products');
        break;
      case 'purchases': onPurchases(ev); break;
      case 'purchaseError': {
        const id = ev.productId || (inflight && inflight.id) || null;
        if (ev.code === CODES.ITEM_ALREADY_OWNED) { api.restore().then(() => settle({ ok: owns(id), restored: true })); break; }
        if (ev.code !== CODES.USER_CANCELED) game.events.emit('store:error', { id, code: ev.code });
        if (inflight && (!ev.productId || ev.productId === inflight.id)) settle({ ok: false, code: ev.code });
        break;
      }
      case 'consumed':
        if (ev.ok && state.ledger[ev.token]) { state.ledger[ev.token].consumed = true; persist(); }
        break;
      case 'restored': {
        const w = restoreWaiters; restoreWaiters = [];
        for (const f of w) f(!!ev.ok);
        break;
      }
      default: break;
    }
  }

  // ------------------------------------------------------------------ wallet grants
  function canApply() {
    const p = game.player, f = game.flow;
    return game.mode === 'play' && real(p) && p.alive !== false && p.wasted !== true && p.busted !== true && typeof p.addMoney === 'function'
      && !(real(f) && f.busy === true);
  }

  function applyGrant(g) {
    const p = game.player;
    let money = 0;
    if (g && g.money > 0) { p.addMoney(g.money); money = g.money; }
    if (g && Array.isArray(g.weapons) && p.inventory && typeof p.inventory.give === 'function') {
      for (const w of g.weapons) { try { p.inventory.give(w[0], w[1]); } catch (e) { /* unknown weapon */ } }
    }
    if (g && g.armor > 0 && typeof p.addArmor === 'function') { try { p.addArmor(g.armor); } catch (e) { /* optional */ } }
    return money;
  }

  function applyPending() {
    toApply = false;
    let total = 0, n = 0;
    for (const t in state.ledger) {
      const e = state.ledger[t];
      if (e.st !== 'recorded') continue;
      const p = productById(e.id);
      total += applyGrant(e.grant || (p && p.grant));
      e.st = 'wallet';
      applying.push(t);
      n++;
    }
    if (!n) return;
    persist();
    notify(total > 0 ? `Satın alma: +${total.toLocaleString('tr-TR')} ₺ oyun parası cüzdanında.` : 'Satın alma eklendi.');
    // save right away so the grant is part of the save; 'applied' is set when the save has happened
    try { if (real(game.flow)) game.flow.saveGame(); } catch (e) { /* autosave will catch it */ }
    changed('granted');
  }

  function onSaved() {
    if (!applying.length) return;
    for (const t of applying) if (state.ledger[t] && state.ledger[t].st === 'wallet') state.ledger[t].st = 'applied';
    applying = [];
    persist();
  }

  function onWalletReset() {
    // the wallet the grant went into was replaced before it was saved: grant again
    if (!applying.length) return;
    for (const t of applying) if (state.ledger[t] && state.ledger[t].st === 'wallet') { state.ledger[t].st = 'recorded'; toApply = true; }
    applying = [];
    persist();
  }

  // ------------------------------------------------------------------ API
  const api = {
    name: 'store',
    state,
    persist,
    get billingKind() { return backend ? backend.kind : 'none'; },
    get status() { return status; },
    get busy() { return !!inflight; },
    get gated() { return gated(); },
    get devUnlocked() { return !gated() || owns('gelistirici_menusu'); },
    get ads() { return ads; },
    get mock() { return backend && backend.mock ? backend.mock : null; },
    owns,

    list() {
      const out = [];
      for (const p of PRODUCTS) {
        if (p.needsAds && !(ads && ads.supported) && !owns(p.id)) continue;
        const pr = prices.get(p.id);
        out.push({
          ...p,
          price: pr ? pr.price : null,
          available: status === 'ready' && !!pr && !missing.has(p.id),
          owned: p.type === 'nonconsumable' && owns(p.id),
          pending: pendingIds.has(p.id),
        });
      }
      return out;
    },

    purchase(id) {
      const p = productById(id);
      if (!p || !backend || backend.kind === 'none') return Promise.resolve({ ok: false, code: CODES.BILLING_UNAVAILABLE });
      if (status !== 'ready') { backend.connect(); return Promise.resolve({ ok: false, code: CODES.SERVICE_DISCONNECTED }); }
      if (p.type === 'nonconsumable' && owns(id)) return Promise.resolve({ ok: true, owned: true });
      if (inflight) return Promise.resolve({ ok: false, code: 'busy' });
      return new Promise((resolve) => {
        // Play always answers; the timer only frees the UI if the purchase sheet was killed with the app
        inflight = { id, resolve, timer: setTimeout(() => settle({ ok: false, code: 'timeout' }), 10 * 60 * 1000) };
        changed('busy');
        backend.purchase(id);
      });
    },

    restore() {
      if (!backend || backend.kind === 'none') return Promise.resolve(false);
      if (status !== 'ready') { backend.connect(); return Promise.resolve(false); }
      return new Promise((resolve) => { restoreWaiters.push(resolve); backend.restore(); });
    },

    grantFree(source, grant) {
      const token = `free-${source}-${++state.freeSeq}`;
      state.ledger[token] = { id: String(source), st: 'recorded', consumed: true, at: Date.now(), grant };
      toApply = true;
      persist();
    },

    offerDev() {
      const m = game.ui && game.ui.menus;
      if (m && typeof m.showStore === 'function') m.showStore({ focus: 'gelistirici_menusu' });
      else notify('Geliştirici menüsü Mağaza\'dan açılır.', 'lock');
    },

    renderPanel(body, opts) { return renderStorePanel(game, api, body, opts || {}); },

    init() {
      load();
      backend = createBilling(onEvent);
      ads = createAds(game, api);
      ads.init();
      if (backend.kind !== 'none') { status = 'connecting'; backend.connect(); }
      offs.push(game.events.on('flow:saved', onSaved));
      offs.push(game.events.on('flow:newGame', onWalletReset));
      offs.push(game.events.on('flow:continued', onWalletReset));
      // Android: re-check purchases when the app returns (a pending payment may have completed meanwhile)
      offs.push(game.events.on('app:visibility', (e) => { if (e && e.hidden === false && status === 'ready') backend.restore(); }));
    },

    frameUpdate() {
      // runs while paused too (purchases from the pause menu land at once)
      if (toApply && !applying.length && canApply()) applyPending();
    },

    dispose() {
      for (const off of offs) off();
      offs.length = 0;
      if (ads) ads.dispose();
      if (backend) backend.dispose();
      if (inflight) settle({ ok: false, code: 'disposed' });
    },
  };
  return api;
}
