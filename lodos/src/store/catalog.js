// In-app products (Google Play one-time products). The ids must match the products created in Play Console
// (Monetise → Products → In-app products); store/PLAY_STORE.md lists them with suggested prices.
//   type 'nonconsumable'  bought once, owned for ever (acknowledged, restored on reinstall / other devices)
//   type 'consumable'     can be bought again; consumed after the grant is recorded (grant once per purchase token)
//   grant                 what a consumable adds to the CURRENT save: { money, weapons: [[id, ammo]], armor }
//   unlock                what a non-consumable switches on: 'noAds' | 'devMenu'
//   needsAds              only offered while an ad provider is active (src/store/ads.js) — nothing to remove otherwise
//   suggestedTRY          suggested Play Console price (TRY, VAT incl.); shown only as a fallback outside Play
// Player-facing text is Turkish. In-game money is "oyun parası" to keep it apart from real prices.
export const PRODUCTS = Object.freeze([
  {
    id: 'gelistirici_menusu', type: 'nonconsumable', unlock: 'devMenu', icon: 'code',
    title: 'Geliştirici Menüsü',
    desc: 'DEV menüsü kalıcı olarak açılır: ölümsüzlük, sınırsız mermi, araç ve uçak çağırma, saat ve hava, ışınlanma, görev atlama.',
    suggestedTRY: 129.99,
  },
  {
    id: 'reklamsiz', type: 'nonconsumable', unlock: 'noAds', icon: 'shield', needsAds: true,
    title: 'Reklamsız',
    desc: 'Görev aralarındaki ve yeniden doğuştaki geçiş reklamları kalıcı olarak kalkar.',
    suggestedTRY: 79.99,
  },
  {
    id: 'baslangic_paketi', type: 'consumable', icon: 'star',
    title: 'Başlangıç Paketi',
    desc: '25.000 ₺ oyun parası, Tabanca ve Hafif Makineli (bol mermiyle), tam zırh.',
    grant: { money: 25000, weapons: [['pistol', 120], ['smg', 240]], armor: 100 },
    suggestedTRY: 39.99,
  },
  {
    id: 'para_10k', type: 'consumable', icon: 'money',
    title: '10.000 ₺ Oyun Parası',
    desc: 'Cüzdanına 10.000 ₺ oyun parası eklenir.',
    grant: { money: 10000 },
    suggestedTRY: 19.99,
  },
  {
    id: 'para_50k', type: 'consumable', icon: 'money',
    title: '50.000 ₺ Oyun Parası',
    desc: 'Cüzdanına 50.000 ₺ oyun parası eklenir.',
    grant: { money: 50000 },
    suggestedTRY: 69.99,
  },
  {
    id: 'para_250k', type: 'consumable', icon: 'money', tag: 'En avantajlı',
    title: '250.000 ₺ Oyun Parası',
    desc: 'Cüzdanına 250.000 ₺ oyun parası eklenir.',
    grant: { money: 250000 },
    suggestedTRY: 249.99,
  },
]);

export const PRODUCT_IDS = Object.freeze(PRODUCTS.map((p) => p.id));
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));
export const productById = (id) => BY_ID.get(id) || null;

const TRY = typeof Intl !== 'undefined' ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }) : null;
/** "₺19,99" — the way Play formats TRY prices for Turkish users. */
export const formatTRY = (v) => (TRY ? TRY.format(v) : `${v.toFixed(2).replace('.', ',')} TL`);
