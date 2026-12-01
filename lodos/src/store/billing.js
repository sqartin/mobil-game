// Billing back-ends behind one event interface (used only by src/store/store.js).
//   'play'  Android app: window.LodosBilling (android/src/com/lodos/korfezi/BillingBridge.java, Google Play Billing 8),
//           results arrive as window 'lodos:billing' CustomEvents whose detail is a JSON string
//   'mock'  tests / web preview with ?iap=mock (never chosen inside the Android app): simulates Play in the page,
//           owned items and unconsumed purchases persist in localStorage 'lodos.iapmock.v1' so restore can be tested
//   'none'  web build: nothing can be bought ("Yalnızca Play Store sürümünde")
//
// createBilling(onEvent) → backend { kind, connect(), queryProducts(ids), purchase(id), restore(), acknowledge(token),
//   consume(token), dispose(), mock? }
// Events (plain objects, same shapes as BillingBridge.java): ready {ok, code} · disconnected · products {items, missing}
//   · purchases {source, items:[{token, products, state:'purchased'|'pending', acknowledged, orderId, verified}]}
//   · purchaseError {productId?, code, message} · acknowledged / consumed {token, ok} · restored {ok}
// Play response codes used by the store: 1 USER_CANCELED, 2 SERVICE_UNAVAILABLE, 3 BILLING_UNAVAILABLE,
//   4 ITEM_UNAVAILABLE, 6 ERROR, 7 ITEM_ALREADY_OWNED, -1 SERVICE_DISCONNECTED, 12 NETWORK_ERROR.
import { PRODUCTS, formatTRY } from './catalog.js';

export const CODES = Object.freeze({ OK: 0, USER_CANCELED: 1, SERVICE_UNAVAILABLE: 2, BILLING_UNAVAILABLE: 3, ITEM_UNAVAILABLE: 4, ERROR: 6, ITEM_ALREADY_OWNED: 7, SERVICE_DISCONNECTED: -1, NETWORK_ERROR: 12 });

function urlParam(name) {
  try { return new URLSearchParams(window.location.search).get(name); } catch (e) { return null; }
}

export function billingKind() {
  if (typeof window === 'undefined') return 'none';
  const b = window.LodosBilling;
  if (b && typeof b.purchase === 'function') return 'play';
  if (urlParam('iap') === 'mock' || window.__LODOS_IAP_MOCK === true) return 'mock';
  return 'none';
}

export function createBilling(onEvent) {
  const kind = billingKind();
  if (kind === 'play') return playBackend(onEvent);
  if (kind === 'mock') return mockBackend(onEvent);
  return { kind: 'none', connect() {}, queryProducts() {}, purchase() {}, restore() {}, acknowledge() {}, consume() {}, dispose() {} };
}

// ------------------------------------------------------------------ Google Play (Android bridge)
function playBackend(onEvent) {
  const b = window.LodosBilling;
  const onMsg = (e) => {
    let d = e && e.detail;
    try { if (typeof d === 'string') d = JSON.parse(d); } catch (err) { return; }
    if (d && typeof d.type === 'string') onEvent(d);
  };
  window.addEventListener('lodos:billing', onMsg);
  const call = (fn, ...a) => { try { b[fn](...a); } catch (err) { console.warn('[store] bridge call failed', fn, err); } };
  return {
    kind: 'play',
    connect: () => call('connect'),
    queryProducts: (ids) => call('queryProducts', JSON.stringify(ids)),
    purchase: (id) => call('purchase', String(id)),
    restore: () => call('restore'),
    acknowledge: (t) => call('acknowledge', String(t)),
    consume: (t) => call('consume', String(t)),
    dispose: () => window.removeEventListener('lodos:billing', onMsg),
  };
}

// ------------------------------------------------------------------ mock (tests)
const MOCK_KEY = 'lodos.iapmock.v1';

function mockBackend(onEvent) {
  let db = { owned: {}, open: {}, seq: 0 };   // owned: id → token (non-consumables); open: token → purchase (unconsumed / pending)
  try { const raw = window.localStorage.getItem(MOCK_KEY); if (raw) db = { ...db, ...JSON.parse(raw) }; } catch (e) { /* in memory */ }
  const persist = () => { try { window.localStorage.setItem(MOCK_KEY, JSON.stringify(db)); } catch (e) { /* in memory */ } };
  const later = (ev) => setTimeout(() => onEvent(ev), 20);
  const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
  const control = {
    next: 'ok',          // outcome of the next purchase(): 'ok' | 'cancel' | 'pending' | 'error'
    unavailable: false,  // connect() reports BILLING_UNAVAILABLE
    calls: { acknowledge: 0, consume: 0, purchase: 0 },
    /** Complete a pending purchase (Play would deliver it through onPurchasesUpdated). */
    completePending(token) {
      const p = db.open[token];
      if (!p || p.state !== 'pending') return false;
      p.state = 'purchased'; persist();
      later({ type: 'purchases', source: 'update', items: [item(p)] });
      return true;
    },
    /** Play re-reporting a purchase it already delivered (duplicate onPurchasesUpdated / app restart before consume). */
    redeliver(token, id) { later({ type: 'purchases', source: 'update', items: [item({ token, id, state: 'purchased', ack: true })] }); },
    /** A refund / revoked non-consumable: it disappears from the next restore(). */
    refund(id) { const t = db.owned[id]; if (!t) return false; delete db.owned[id]; delete db.open[t]; persist(); return true; },
    reset() { db = { owned: {}, open: {}, seq: 0 }; persist(); },
    get db() { return db; },
  };
  const item = (p) => ({ token: p.token, products: [p.id], state: p.state, acknowledged: !!p.ack, orderId: 'GPA.MOCK-' + p.token.slice(-4), quantity: 1, verified: null });
  const owned = () => Object.values(db.open).filter((p) => p.state === 'purchased' || p.state === 'pending');
  return {
    kind: 'mock',
    mock: control,
    connect() { later(control.unavailable ? { type: 'ready', ok: false, code: CODES.BILLING_UNAVAILABLE } : { type: 'ready', ok: true, code: CODES.OK }); },
    queryProducts(ids) {
      const items = [], missing = [];
      for (const id of ids) {
        const p = byId.get(id);
        if (p) items.push({ id, title: p.title, description: p.desc, price: formatTRY(p.suggestedTRY), micros: Math.round(p.suggestedTRY * 1e6), currency: 'TRY' });
        else missing.push(id);
      }
      later({ type: 'products', ok: true, code: CODES.OK, items, missing });
    },
    purchase(id) {
      control.calls.purchase++;
      const p = byId.get(id);
      const outcome = control.next; control.next = 'ok';
      if (!p) { later({ type: 'purchaseError', productId: id, code: CODES.ITEM_UNAVAILABLE }); return; }
      if (p.type === 'nonconsumable' && db.owned[id]) { later({ type: 'purchaseError', productId: id, code: CODES.ITEM_ALREADY_OWNED }); return; }
      if (outcome === 'cancel') { later({ type: 'purchaseError', productId: id, code: CODES.USER_CANCELED }); return; }
      if (outcome === 'error') { later({ type: 'purchaseError', productId: id, code: CODES.ERROR }); return; }
      const token = `mock-${id}-${++db.seq}-${Date.now().toString(36)}`;
      const rec = { token, id, state: outcome === 'pending' ? 'pending' : 'purchased', ack: false };
      db.open[token] = rec;
      if (p.type === 'nonconsumable') db.owned[id] = token;
      persist();
      later({ type: 'purchases', source: 'update', items: [item(rec)] });
    },
    restore() { const items = owned().map(item); later({ type: 'purchases', source: 'query', items }); later({ type: 'restored', ok: true, code: CODES.OK }); },
    acknowledge(token) { control.calls.acknowledge++; const p = db.open[token]; if (p) { p.ack = true; persist(); } later({ type: 'acknowledged', token, ok: !!p, code: p ? 0 : CODES.ERROR }); },
    consume(token) {
      control.calls.consume++;
      const p = db.open[token];
      const ok = !!p && p.state === 'purchased' && byId.get(p.id) && byId.get(p.id).type === 'consumable';
      if (ok) { delete db.open[token]; persist(); }
      later({ type: 'consumed', token, ok, code: ok ? 0 : CODES.ERROR });
    },
    dispose() {},
  };
}
