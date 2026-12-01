// "Mağaza" screen content (in-app purchases), rendered by game.store.renderPanel(body, { focus }) inside the
// ui/menus.js panel (same look as the other menu panels: lm-* tokens from ui/menuStyles.js + a few st-* rules here).
// Cards update in place on 'store:changed' so keyboard / gamepad focus survives price loads and purchase results.
// Every button carries data-nav (menu navigation). Returns a dispose function (menus calls it on teardown).
import { h, ICONS, sfx } from './uiDom.js';
import { injectCSS } from './theme.js';
import { formatTRY } from '../store/catalog.js';
import { REWARDED_MONEY } from '../store/ads.js';

const CSS = `
.st-note { margin: .2em 0 .9em; padding: .6em .8em; border-left: 3px solid var(--accent); background: rgba(226, 166, 64, 0.08); color: var(--text); font-size: .92em; line-height: 1.35; }
.st-note.warn { border-color: var(--coral); background: rgba(224, 70, 75, 0.1); }
.st-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: clamp(8px, 1.6vmin, 14px); }
.st-card { position: relative; display: flex; flex-direction: column; gap: .5em; min-height: 0; padding: .85em .9em .9em; border: 1px solid var(--line); border-radius: var(--radius);
  background: linear-gradient(180deg, rgba(236, 229, 216, 0.045), rgba(236, 229, 216, 0.01)); }
.st-card.owned { border-color: rgba(143, 208, 127, 0.45); }
.st-card-h { display: flex; align-items: center; gap: .6em; }
.st-card-h i { width: 1.5em; height: 1.5em; flex: none; color: var(--accent); }
.st-card-h b { font-family: var(--font-display); font-weight: 700; font-size: 1.18em; letter-spacing: .05em; line-height: 1.1; }
.st-tag { position: absolute; top: -.62em; right: .7em; padding: .15em .5em; background: var(--accent); color: var(--accent-ink); font: 700 .72em/1.2 var(--font-display); letter-spacing: .14em; text-transform: uppercase; border-radius: var(--radius); }
.st-desc { flex: 1 1 auto; margin: 0; color: var(--muted); font-size: .9em; line-height: 1.35; }
.st-foot { display: flex; align-items: center; justify-content: space-between; gap: .6em; flex-wrap: wrap; }
.st-price { font-family: var(--font-display); font-weight: 700; font-size: 1.25em; letter-spacing: .04em; }
.st-price.dim { color: var(--muted); font-weight: 600; font-size: 1em; }
.st-card .lm-btn { min-width: 8.5em; }
.st-card .lm-btn[disabled] { opacity: .45; cursor: default; }
.st-card.owned .st-price { color: var(--money); }
.st-actions { display: flex; flex-wrap: wrap; gap: .6em; margin-top: clamp(10px, 2vmin, 16px); }
.st-legal { margin: clamp(10px, 2vmin, 16px) 0 0; color: var(--muted); font-size: .8em; line-height: 1.4; }
`;

const CODE_TEXT = {
  1: null,   // cancelled by the player: no message
  2: 'Google Play şu an yanıt vermiyor. Biraz sonra tekrar dene.',
  3: 'Bu cihazda Google Play Faturalandırma kullanılamıyor.',
  4: 'Bu ürün şu an satışta değil.',
  6: 'Satın alma tamamlanamadı.',
  12: 'İnternet bağlantısı yok.',
  '-1': 'Google Play\'e bağlanılamadı. Biraz sonra tekrar dene.',
  signature: 'Satın alma doğrulanamadı.',
  busy: 'Önceki satın alma sürüyor.',
};

export function renderStorePanel(game, store, body, opts) {
  injectCSS('lodos-store', CSS);
  const note = h('div', 'st-note');
  const grid = h('div', 'st-grid');
  const actions = h('div', 'st-actions');
  const legal = h('p', 'st-legal', 'Ödemeler Google Play üzerinden alınır. Oyun parası yalnızca oyunun içinde geçerlidir, gerçek parayla değiştirilemez '
    + 've satın alındığı anda açık olan oyun kaydının cüzdanına eklenir. Geliştirici Menüsü ve Reklamsız kalıcıdır; uygulamayı yeniden yüklersen '
    + '"Satın alımları geri yükle" ile geri gelir.');
  body.append(note, grid, actions, legal);

  let message = null, messageWarn = false;
  const cards = new Map();   // id → { el, price, btn, label }
  let idsKey = '';

  const restoreBtn = button('Satın alımları geri yükle', 'save', async () => {
    restoreBtn.disabled = true;
    const ok = await store.restore();
    restoreBtn.disabled = false;
    setMessage(ok ? 'Satın alımların Google Play ile eşitlendi.' : 'Geri yükleme şu an yapılamadı.', !ok);
  });
  const adBtn = button(`Reklam izle: +${REWARDED_MONEY.toLocaleString('tr-TR')} ₺`, 'play', async () => {
    adBtn.disabled = true;
    const ok = await store.ads.showRewarded('store');
    setMessage(ok ? `+${REWARDED_MONEY.toLocaleString('tr-TR')} ₺ oyun parası eklendi.` : 'Reklam şu an gösterilemiyor.', !ok);
    sync();
  });
  actions.append(restoreBtn, adBtn);

  function button(label, icon, onClick, cls) {
    const b = h('button', 'lm-btn' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.setAttribute('data-nav', '');
    if (icon && ICONS[icon]) b.innerHTML = `<i>${ICONS[icon]}</i>`;
    const span = h('span', null, label);
    b.appendChild(span);
    b.addEventListener('click', () => { if (!b.disabled) { sfx(game, 'ui_click'); onClick(); } });
    b._label = span;
    return b;
  }

  function setMessage(text, warn) { message = text; messageWarn = !!warn; sync(); }

  async function buy(p) {
    setMessage(null);
    const r = await store.purchase(p.id);
    if (r.ok) setMessage(p.type === 'nonconsumable' ? `${p.title} artık senin.` : `${p.title}: satın alındı.`);
    else if (r.pending) setMessage('Ödeme bekleniyor. Onaylandığında ürün otomatik eklenir.');
    else if (r.code !== 1) setMessage(CODE_TEXT[r.code] || 'Satın alma tamamlanamadı.', true);
    else sync();
  }

  function build(list) {
    grid.textContent = '';
    cards.clear();
    for (const p of list) {
      const el = h('div', 'st-card');
      el.setAttribute('data-product', p.id);
      if (p.tag) el.appendChild(h('span', 'st-tag', p.tag));
      const head = h('div', 'st-card-h');
      head.innerHTML = `<i>${ICONS[p.icon] || ICONS.star}</i>`;
      head.appendChild(h('b', null, p.title));
      const desc = h('p', 'st-desc', p.desc);
      const foot = h('div', 'st-foot');
      const price = h('span', 'st-price');
      const btn = button('Satın al', null, () => buy(p), 'primary');
      if (opts.focus === p.id) btn.setAttribute('data-autofocus', '');
      foot.append(price, btn);
      el.append(head, desc, foot);
      grid.appendChild(el);
      cards.set(p.id, { el, price, btn });
    }
  }

  function sync() {
    const list = store.list();
    const key = list.map((p) => p.id).join(',');
    if (key !== idsKey) { idsKey = key; build(list); }
    const kind = store.billingKind, status = store.status;
    let n = null, warn = false;
    if (kind === 'none') n = 'Satın alma yalnızca Google Play Store sürümünde yapılabilir. Fiyatlar örnektir.';
    else if (status === 'connecting' || status === 'offline') n = 'Google Play\'e bağlanılıyor…';
    else if (status === 'unavailable') { n = CODE_TEXT[3]; warn = true; }
    if (message) { n = message; warn = messageWarn; }
    note.textContent = n || '';
    note.style.display = n ? '' : 'none';
    note.classList.toggle('warn', warn);
    for (const p of list) {
      const c = cards.get(p.id);
      if (!c) continue;
      c.el.classList.toggle('owned', p.owned);
      c.price.classList.toggle('dim', !p.price || p.owned);
      c.price.textContent = p.owned ? 'Sahipsin' : p.price ? p.price : kind === 'none' ? `~${formatTRY(p.suggestedTRY)}` : status === 'ready' ? 'Satışta değil' : '…';
      const label = p.owned ? 'Satın alındı' : p.pending ? 'Ödeme bekleniyor' : store.busy ? 'Bekle…' : 'Satın al';
      if (c.btn._label.textContent !== label) c.btn._label.textContent = label;
      c.btn.disabled = p.owned || p.pending || !p.available || store.busy;
      c.btn.classList.toggle('primary', !c.btn.disabled);
    }
    restoreBtn.style.display = kind === 'none' ? 'none' : '';
    restoreBtn.disabled = status !== 'ready';
    const ads = store.ads;
    adBtn.style.display = ads && ads.supported ? '' : 'none';
    adBtn.disabled = !(ads && ads.canRewarded);
  }

  sync();
  const off = game.events.on('store:changed', sync);
  return () => { off(); };
}
