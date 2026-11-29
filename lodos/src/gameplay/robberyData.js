// robberyData — sites, balance and texts of gameplay/robbery.js (pure data, no state).
//   BANKS        4 branches (both sides of the Bosphorus): teller cash, vault stacks, deposit boxes, alarm time, stars
//   JEWELLERS    3 kuyumcu: display-case values, alarm time, chance that the owner keeps a shotgun under the counter
//   SHOPS        small hold-ups (büfe, bakkal, benzinlik market) + the existing 'food' (Boğaz Burger) interiors
//   FENCES       2 "tefeci" fences: jewels → cash at FENCE_RATE × the day's price swing, C4 for sale
//   TRUCK        armoured cash truck ("para nakil aracı") tuning
//   COOLDOWN     game days a robbed site stays closed;  STARS  wanted levels on leaving
// All names are invented (no real banks / brands). Coordinates are city targets; gameplay/venues.js picks the real
// building next to each one at runtime.

export const BANKS = Object.freeze([
  { id: 'bank_levent', name: 'Lodos Bank', sub: 'Levent Şubesi', area: 'Levent', side: 'avrupa', target: { x: -854, z: -640 }, color: 0x2f7dd1 },
  { id: 'bank_besiktas', name: 'Boğaziçi Katılım Bankası', sub: 'Beşiktaş Şubesi', area: 'Beşiktaş', side: 'avrupa', target: { x: -660, z: -300 }, color: 0x1f9e6e },
  { id: 'bank_uskudar', name: 'Anadolu Yıldız Bankası', sub: 'Üsküdar Şubesi', area: 'Üsküdar', side: 'anadolu', target: { x: 520, z: -210 }, color: 0xc23b3b },
  { id: 'bank_kadikoy', name: 'Marmara Tasarruf Bankası', sub: 'Kadıköy Şubesi', area: 'Kadıköy', side: 'anadolu', target: { x: 700, z: 470 }, color: 0x8a5cd6 },
]);

export const JEWELLERS = Object.freeze([
  { id: 'kuyumcu_carsi', name: 'Hazine Kuyumculuk', sub: 'Kuyumcular Çarşısı · Sultanahmet', area: 'Sultanahmet', target: { x: -412, z: 404 }, color: 0xe2b33c, armed: 0.65 },
  { id: 'kuyumcu_nisantasi', name: 'Pırlanta Sokağı', sub: 'Mücevherat · Şişli', area: 'Şişli', target: { x: -1001, z: -95 }, color: 0xd9c27a, armed: 0.45 },
  { id: 'kuyumcu_bagdat', name: 'Bağdat Mücevher Evi', sub: 'Kuyumcu · Caddebostan', area: 'Caddebostan', target: { x: 1040, z: 820 }, color: 0xf0c35a, armed: 0.5 },
]);

/** Small hold-ups. room = interiors room kind (world/robberyRooms.js). */
export const SHOPS = Object.freeze([
  { id: 'bufe_uskudar', room: 'bufe', name: 'Martı Büfe', sub: 'Büfe · Üsküdar', target: { x: 300, z: -140 }, color: 0xff8a3d, cash: [300, 750] },
  { id: 'bakkal_beyoglu', room: 'bakkal', name: 'Huzur Bakkaliyesi', sub: 'Bakkal · Beyoğlu', target: { x: -520, z: 110 }, color: 0x4fb35a, cash: [450, 1100] },
  { id: 'benzin_altunizade', room: 'benzin', name: 'Poyraz Petrol Market', sub: 'Benzinlik market · Altunizade', target: { x: 931, z: -109 }, color: 0x2f9bd8, cash: [800, 1800] },
  { id: 'bakkal_moda', room: 'bakkal', name: 'Moda Şarküteri', sub: 'Bakkal · Moda', target: { x: 820, z: 640 }, color: 0x4fb35a, cash: [450, 1100] },
]);
/** Existing interiors that can be held up too (activities' shop zones). */
export const HOLDUP_KINDS = Object.freeze({ food: { cash: [600, 1400], label: 'Burgerci' } });

export const FENCES = Object.freeze([
  { id: 'tefeci_hasanpasa', name: 'Hurdacı Tefeci Cemal', sub: 'Tefeci · Hasanpaşa', target: { x: 950, z: 330 }, color: 0x9a7b4f },
  { id: 'tefeci_kasimpasa', name: 'Kasımpaşa Tefecisi', sub: 'Tefeci · Kasımpaşa', target: { x: -769, z: 29 }, color: 0x9a7b4f },
]);

export const BANK = Object.freeze({
  teller: [2600, 4400],          // ₺ per teller drawer
  tellerTime: 3.4,               // s of continued aiming until a teller has filled the bag
  vaultStack: [9000, 14500],     // ₺ per cash pallet (6 in the vault)
  stackTime: 1.1,                // s to sweep one pallet into the bag
  depositBox: [1500, 5200],      // ₺ per deposit box (3), or a jewel
  boxTime: 1.8,
  alarm: 75,                     // s from the hold-up start until the police have the branch surrounded
  swatEvery: 26,                 // s between special-forces pairs coming in after the alarm
  managerTime: 2.2,              // s of aiming at the manager until he gives in
  codeTime: 4,                   // s he needs at the keypad
  drill: 14,                     // s of in-band drilling to burn through the vault door
  c4Fuse: 5,                     // s
  guardFights: 0.75,             // chance that the guard fights back (else he surrenders)
});
export const JEWEL = Object.freeze({ caseValue: [1200, 2600], alarm: 42, grabTime: 0.6 });
export const SHOP = Object.freeze({ time: 3.0 });

export const FENCE_RATE = 0.62;                 // share of the nominal jewel value the fence pays (× daily swing 0.88..1.16)
export const C4_PRICE = 2500;

export const TRUCK = Object.freeze({
  every: [260, 420],             // s between trucks (only while the player is free: no mission, no wanted level)
  life: 260,                     // s a truck stays on the road
  health: 2600,
  openAt: 0.68,                  // rear doors burst open below this share of the health …
  rams: 4,                       // … or after this many hard rams (> 7 m/s) by the player's car
  bags: [4, 6], bag: [2400, 4200],
  speed: 11, flee: 22,
});

/** Game days a robbed site stays closed. */
export const COOLDOWN = Object.freeze({ bank: 3, jeweller: 2, shop: 1 });
/** Wanted levels on leaving with the loot: base, +1 when the alarm timer ran out / a guard or officer was killed. */
export const STARS = Object.freeze({ shop: 1, shopViolent: 2, jeweller: 2, bank: 3, vault: 4, truck: 3, max: 5 });

/** Loot weight: each vault pallet = 1, deposit box 0.3, teller drawer 0.25 … sprint speed × max(0.6, 1 − 0.065·w). */
export const CARRY = Object.freeze({ perUnit: 0.065, min: 0.6 });
/** Death / arrest: share of the cash dropped on the street as money pickups when wasted (the rest is lost). */
export const DROP_ON_DEATH = 0.4;

export const TXT = Object.freeze({
  kicker: { bank: 'BANKA SOYGUNU', jeweller: 'KUYUMCU SOYGUNU', shop: 'SOYGUN', truck: 'PARA NAKİL ARACI', escape: 'KAÇIŞ' },
  aimTeller: 'Veznedara silah doğrult',
  aimCashier: 'Kasiyere silah doğrult',
  filling: 'Kasayı boşaltıyor…',
  manager: 'Müdür kasayı açmaya razı — onu kasaya götür',
  managerCode: 'Müdür şifreyi giriyor…',
  drill: 'Termal matkap', drillHint: 'Basıncı yeşilde tut — E / dokun',
  alarmSilent: 'Sessiz alarm çalıştı! Polis yolda.',
  alarmLoud: 'Alarm çalıyor! Polis yolda.',
  cordon: 'Polis şubeyi kuşattı! Özel harekat içeri giriyor.',
  escape: 'Polisi at ve ganimeti sakla (sığınak, garaj, boyahane)',
  banked: 'Temize çıktın!',
  lostBusted: 'Ganimete el konuldu.',
  lostWasted: 'Ganimetin bir kısmı yere saçıldı.',
  closed: (n, d) => `${n} kapalı: soygun sonrası inceleme sürüyor (${d} gün).`,
});

/** Turkish money format: 12.400 ₺ */
export const lira = (n) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₺`;
/** Deterministic 0..1 hash (daily fence price swing). */
export const hash01 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
