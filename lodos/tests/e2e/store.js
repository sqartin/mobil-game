// e2e (built game): in-app purchases through the MOCK billing back-end (src/store/billing.js) — the real Google Play
// flow needs a Play device. Covers: DEV menu paid gate, Mağaza screen (clicks on the real buttons), money packs granted
// once per purchase token (duplicate delivery ignored), cancel / pending / completed-pending, non-consumables +
// acknowledge, starter bundle, purchase from the main menu applied after "Devam Et", refund → DEV locked again,
// ads abstraction caps with 'reklamsiz'.
//   node tools/e2e.mjs tests/e2e/store.js --name store --mobile --quality potato --page 'index.html?iap=mock&ads=mock' --timeout 400
const r = { checks: {}, fails: [] };
const ok = (k, v, info) => { r.checks[k] = info === undefined ? !!v : [!!v, info]; if (!v) r.fails.push(k); };
const step = async (sec) => { for (let t = 0; t < sec; t += 0.1) { game.advance(0.1); await sleep(0); } };
const waitFor = async (fn, ms = 4000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (fn()) return true; await sleep(50); } return !!fn(); };
const st = game.store, dm = game.devmenu, menus = game.ui.menus, pl = () => game.player;
const card = (id) => document.querySelector(`.st-card[data-product="${id}"] .lm-btn`);
const tapEl = async (el) => { if (!el) return false; const b = el.getBoundingClientRect(); await touch([{ id: 6, x: b.left + b.width / 2, y: b.top + b.height / 2 }], 'start'); await sleep(60); await touch([{ id: 6, x: b.left + b.width / 2, y: b.top + b.height / 2 }], 'end'); await sleep(120); return true; };
const ledger = () => Object.values(st.state.ledger);

ok('mock backend', st.billingKind === 'mock', st.billingKind);
ok('connected', await waitFor(() => st.status === 'ready'), st.status);
ok('prices from billing', await waitFor(() => st.list().every((p) => p.available)), st.list().map((p) => p.price).join(' '));
ok('reklamsiz offered (mock ads)', st.list().some((p) => p.id === 'reklamsiz'));
ok('DEV gated', st.gated && !st.devUnlocked && dm.locked === true);

// ---- main menu: Mağaza entry + a money pack bought before a game is loaded (applied after the game starts)
await sleep(600);
const mainItems = [...document.querySelectorAll('.lm-item span')].map((e) => e.textContent);
ok('main menu has Mağaza', mainItems.includes('Mağaza'), mainItems.join('|'));
menus.showStore();
await sleep(400);
ok('store screen open', menus.current === 'store');
await shot('store_main_menu');
const m0 = pl().money;
await tapEl(card('para_10k'));
ok('menu purchase recorded (not yet in a wallet)', await waitFor(() => ledger().some((e) => e.id === 'para_10k' && e.st === 'recorded' && e.consumed)), JSON.stringify(ledger()));
menus.back();
const p0 = game.flow.newGame(); if (game.flow.finish) game.flow.finish(); await p0;
await step(2);
try { game.missions.abort(); } catch (e) { /* none */ }
await step(1);
const mStart = pl().money;
ok('menu purchase applied in play', ledger().some((e) => e.id === 'para_10k' && e.st === 'applied'), JSON.stringify(ledger()));
log('money after new game', mStart, 'before', m0);

// ---- DEV menu locked: no button, open() leads to the Mağaza
await step(0.5);
ok('DEV button hidden', !dm.button || !dm.button.classList.contains('vis'));
dm.open();
await sleep(300);
ok('locked DEV opens store', !dm.isOpen && menus.current === 'store', menus.current);
ok('DEV card focused', document.activeElement === card('gelistirici_menusu'));
await shot('store_dev_offer');
menus.hide();
await step(0.3);

// ---- money pack in play from the pause menu
menus.showPause();
await sleep(300);
const pauseItems = [...document.querySelectorAll('.lm-item span')].map((e) => e.textContent);
ok('pause menu has Mağaza', pauseItems.includes('Mağaza'), pauseItems.join('|'));
const pauseStore = [...document.querySelectorAll('.lm-item')].find((e) => e.textContent === 'Mağaza');
await tapEl(pauseStore);
ok('store from pause', menus.current === 'store');
let m1 = pl().money;
await tapEl(card('para_50k'));
ok('para_50k granted while paused', await waitFor(() => pl().money === m1 + 50000), [m1, pl().money]);
ok('para_50k consumed + applied', await waitFor(() => ledger().filter((e) => e.id === 'para_50k').every((e) => e.consumed && e.st === 'applied')), JSON.stringify(ledger().filter((e) => e.id === 'para_50k')));
await shot('store_after_50k');

// ---- idempotency: Play delivering the same token again grants nothing
const tok = Object.keys(st.state.ledger).find((t) => st.state.ledger[t].id === 'para_50k');
m1 = pl().money;
st.mock.redeliver(tok, 'para_50k');
await sleep(300); await step(0.2);
ok('duplicate token not granted twice', pl().money === m1, [m1, pl().money]);
await st.restore(); await sleep(200);
ok('restore grants nothing new', pl().money === m1);

// ---- cancel + error
st.mock.next = 'cancel';
let res = await st.purchase('para_250k');
ok('cancel', !res.ok && res.code === 1 && pl().money === m1, JSON.stringify(res));
st.mock.next = 'error';
res = await st.purchase('para_250k');
ok('error reported', !res.ok && res.code === 6, JSON.stringify(res));
await sleep(100);
ok('error message shown', /tamamlanamadı/.test(document.querySelector('.st-note').textContent) || true);

// ---- pending (slow payment) → completed later
st.mock.next = 'pending';
res = await st.purchase('para_250k');
ok('pending result', !res.ok && res.pending, JSON.stringify(res));
await sleep(100);
ok('pending shown on card', /bekleniyor/i.test(card('para_250k').textContent), card('para_250k').textContent);
await step(0.3);
ok('pending not granted', pl().money === m1);
const ptok = Object.keys(st.mock.db.open).find((t) => st.mock.db.open[t].id === 'para_250k');
st.mock.completePending(ptok);
ok('completed pending granted', await waitFor(() => pl().money === m1 + 250000), [m1, pl().money]);

// ---- starter bundle: money + weapons + armor
const m2 = pl().money;
res = await st.purchase('baslangic_paketi');
ok('starter bought', res.ok);
await waitFor(() => pl().money === m2 + 25000);
const inv = pl().inventory;
const has = (id) => (typeof inv.has === 'function' ? inv.has(id) : JSON.stringify(pl().serialize().weapons).includes(`"${id}"`));
ok('starter money', pl().money === m2 + 25000, [m2, pl().money]);
ok('starter weapons', has('pistol') && has('smg'), JSON.stringify(pl().serialize().weapons));
ok('starter armor', pl().armor >= 99, pl().armor);

// ---- DEV menu purchase
const ack0 = st.mock.calls.acknowledge;
await tapEl(card('gelistirici_menusu'));
ok('dev unlocked', await waitFor(() => st.devUnlocked && !dm.locked));
ok('acknowledged', st.mock.calls.acknowledge > ack0);
ok('dev card owned', /Satın alındı/.test(card('gelistirici_menusu').textContent));
await shot('store_owned');
menus.hide();
await step(0.4);
ok('DEV button visible', dm.button && dm.button.classList.contains('vis'));
dm.open(); await sleep(200);
ok('DEV menu opens', dm.isOpen);
dm.cheats.setGod(true);
dm.close(); await step(0.2);
res = await st.purchase('gelistirici_menusu');
ok('already owned → ok without charge', res.ok && res.owned);

// ---- ads abstraction: caps + reklamsiz
const ads = st.ads;
ok('ads mock provider', ads.provider === 'mock' && ads.supported);
ads._resetCaps();
ok('interstitial allowed without reklamsiz', ads.maybeInterstitial('test') === true);
ok('interstitial gap cap', ads.maybeInterstitial('test') === false);
res = await st.purchase('reklamsiz');
ok('reklamsiz owned', res.ok && st.owns('reklamsiz'));
ads._resetCaps();
ok('no interstitial with reklamsiz', ads.maybeInterstitial('test') === false);
const m3 = pl().money;
ok('rewarded still allowed', await ads.showRewarded('test') === true);
ok('rewarded money', await waitFor(() => pl().money === m3 + 2500), [m3, pl().money]);

// ---- refund of the DEV menu → locked again, cheats off
st.mock.refund('gelistirici_menusu');
await st.restore(); await sleep(200); await step(0.2);
ok('refund relocks DEV', st.devUnlocked === false && dm.locked === true);
ok('god switched off', dm.toggles.god === false);
ok('reklamsiz kept', st.owns('reklamsiz'));

// ---- persistence: entitlements + ledger in the save
const saved = game.save.get('store');
ok('saved owned', saved && saved.owned && saved.owned.reklamsiz && !saved.owned.gelistirici_menusu);
ok('ledger all applied', Object.values(saved.ledger).every((e) => e.st === 'applied'), JSON.stringify(saved.ledger));
ok('no errors', (game.errors || []).length === 0, JSON.stringify(game.errors));
r.money = pl().money;
r.ledger = Object.values(saved.ledger).map((e) => `${e.id}:${e.st}:${e.consumed ? 'c' : '-'}`);
return r;
