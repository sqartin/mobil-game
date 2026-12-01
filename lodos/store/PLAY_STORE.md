# LODOS — Play Store yayın rehberi ve kontrol listesi

Bu klasör (`lodos/store/`) Play Console'a girilecek her şeyi içerir: mağaza metinleri (`listing-tr.md`, `listing-en.md`),
gizlilik politikası (`privacy-policy.html`), görseller (`graphics/`), reklam entegrasyon planı (`ADS.md`).
Uygulama kimliği **`com.lodos.korfezi`** — Play'e ilk yüklemeden sonra bir daha değiştirilemez.

---

## 1. Derleme

Gradle / Android SDK gerekmez; araçlar ilk derlemede `~/.lodos-android-tools` içine iner (Google Maven, Maven Central
aynası, GitHub). Java 17+ (`java`, `javac`, `keytool`, `jarsigner`), `node`, `python3`, `zip`, `unzip`, `curl` yeterli.

| Komut | Çıktı | Ne için |
|---|---|---|
| `node android/build-apk.mjs --aab` | `release/LodosKorfezi-<sürüm>.aab` (+ `-release.apk`) | **Play Store'a yüklenen dosya** (yükleme anahtarıyla imzalı) |
| `node android/build-apk.mjs --release` | `release/LodosKorfezi-<sürüm>-release.apk` | yükleme anahtarıyla imzalı APK (dağıtım dışı test) |
| `node android/build-apk.mjs` | `release/LodosKorfezi-<sürüm>.apk` | yan yükleme (sideload), yerel hata ayıklama anahtarı |
| `node android/build-apk.mjs --dev` | `release/LodosKorfezi-<sürüm>-dev.apk` | dahili test: DEV menüsü satın almadan açık, `debuggable`, WebView uzaktan hata ayıklama açık. **Asla Play'e yüklenmez.** |

`--skip-web` mevcut `dist/`'i kullanır (aksi hâlde önce `node build.mjs` çalışır).

- **Sürüm:** `versionName` = `package.json` → `version`; `versionCode` = ana·1.000.000 + ara·1.000 + yama
  (2.18.0 → `2018000`, 2.18.1 → `2018001`). Her Play yüklemesinde sürümü artırın — aynı `versionCode` ikinci kez yüklenemez.
- **Hedef API:** `targetSdkVersion 36` (Android 16; Play 31 Ağustos 2026'dan beri yeni uygulama ve güncellemelerde
  istiyor), `minSdk 24` (Android 7.0), derleme API 34 (`compileSdk` — Play bunu şart koşmaz).
- **İzinler** (birleşik bildirim): `INTERNET`, `VIBRATE`, `com.android.vending.BILLING`, `ACCESS_NETWORK_STATE`
  (son ikisi Billing kütüphanesinden). Konum, kamera, depolama, rehber vb. yok.
- **Bildirim ayarları:** `debuggable` yalnızca `--dev`'de; WebView uzaktan hata ayıklama yalnızca debuggable derlemede;
  `usesCleartextTraffic=false`; `allowBackup=true` (oyun kaydı Android'in otomatik yedeğiyle kullanıcının Google
  hesabına yedeklenir — kayıt cihazda kalır, geliştiriciye gitmez; satın alımlar zaten Play'den geri yüklenir).
- **Billing:** `com.android.billingclient:billing:8.3.0` (+ bağımlılıkları, `android/lib/maven.mjs`). Play, 31 Ağustos
  2026'dan itibaren Billing Library 8 veya üstünü istiyor; sonraki zorunlu yükseltme duyurusunda `LIBS` sabitini
  (`android/build-apk.mjs`) güncelleyin.
- Derleme sonunda AAB `bundletool validate` ile doğrulanır, imza `jarsigner -verify` ile kontrol edilir; izinler,
  `debuggable` durumu, `versionCode` ve hedef API konsola yazılır.

## 2. Yükleme anahtarı (upload key) — repoya ASLA girmez

İlk `--release` / `--aab` derlemesi anahtarı kendisi üretir:

- Anahtar deposu: `~/.lodos-keys/lodos-upload.p12` (PKCS12, RSA 4096, 30 yıl, takma ad `upload`)
- Parola: `~/.lodos-keys/lodos-upload.p12.pass` (rastgele, `chmod 600`)
- Başka yer / parola: `LODOS_UPLOAD_KEYSTORE`, `LODOS_UPLOAD_KEYSTORE_PASS`, `LODOS_UPLOAD_KEY_ALIAS` ortam değişkenleri.
- Parola komut satırına hiç yazılmaz (keytool / jarsigner / apksig'e ortam değişkeniyle gider).

**Yedekleyin:** iki dosyayı (`.p12` + `.pass`) parola yöneticisine veya şifreli bir yedeğe koyun; repo, bulut senkron
klasörü ya da e-posta değil. Derleme sonunda yazılan **SHA-256 parmak izi**, Play Console'daki "Yükleme anahtarı
sertifikası" ile aynı olmalıdır.

**Play Uygulama İmzalama (Play App Signing):** yeni uygulamalarda zorunlu ve otomatiktir. Google, kullanıcılara giden
APK'ları kendi sakladığı *uygulama imzalama anahtarıyla* imzalar; sizin anahtarınız yalnızca *yükleme* anahtarıdır.
Yükleme anahtarı kaybolursa Play Console → Kurulum → Uygulama bütünlüğü → "Yükleme anahtarını sıfırlama isteği" ile yeni
anahtar tanımlanır (birkaç gün sürer). Uygulama imzalama anahtarını Google'ın üretmesini seçin.

> Not: Play'den yüklenen uygulama Google'ın anahtarıyla imzalı olduğundan, aynı cihaza yan yüklenen
> `-release.apk` / debug APK onun üzerine güncelleme olarak kurulamaz (önce kaldırmak gerekir).

## 3. Play Console adımları (sırayla)

1. **Geliştirici hesabı** (tek seferlik ücret). Kişisel hesaplarda yeni uygulamalar için kapalı test şartı vardır:
   üretime çıkmadan önce **en az 12 test kullanıcısı, kesintisiz 14 gün** kapalı testte olmalıdır.
2. **Uygulama oluştur:** ad `LODOS: İstanbul Açık Dünya`, varsayılan dil Türkçe, tür **Oyun**, kategori **Aksiyon**,
   **Ücretsiz** (uygulama içi satın almalı).
3. **Uygulama içeriği** (Politika → Uygulama içeriği):
   - Gizlilik politikası URL'si → §6
   - Reklamlar → **Hayır, uygulamada reklam yok** (`ADS.md`; reklam eklenince güncellenir)
   - Uygulama erişimi → "Tüm işlevler özel erişim olmadan kullanılabilir" (hesap / giriş yok). İsteğe bağlı not:
     "Geliştirici Menüsü uygulama içi üründür; inceleme için lisans test hesabı kullanılabilir."
   - İçerik derecelendirmesi → §5
   - Hedef kitle → **18 yaş ve üzeri** (yalnızca). Çocuklara yönelik değil; "Aileler İçin Tasarlandı" programına girilmez.
   - Veri güvenliği → §4
   - Haber uygulaması: Hayır · Devlet uygulaması: Hayır · Finansal özellikler: Yok · Sağlık: Yok
4. **Mağaza girişi** → `listing-tr.md` (+ İngilizce çeviri `listing-en.md`), görseller `graphics/` (§7).
5. **Para kazanma → Ürünler → Uygulama içi ürünler** → §8 (önce bir AAB yüklenmiş olmalı; BILLING izni ancak o zaman tanınır).
6. **Lisans testçileri:** Ayarlar → Lisans testi → test Gmail hesaplarını ekleyin. Bu hesaplar gerçek ödeme yapmadan
   "Test kartı, her zaman onaylanır / reddedilir / yavaş ödeme" ile satın alır.
7. **Test → Dahili test:** `--aab` çıktısını yükleyin, testçi listesi oluşturun, katılım bağlantısını telefonda açın,
   Play'den kurun. **Gerçek satın alma akışı yalnızca Play'den kurulmuş (aynı paket adı + Play imzası) uygulamada çalışır.**
8. **Kapalı test** (12+ testçi, 14 gün) → **Üretim** başvurusu.

### Dahili testte kontrol edilecekler
- Mağaza ekranında fiyatlar Play'den geliyor mu (örn. `₺19,99`)? "Satışta değil" görünüyorsa ürün kimliği yanlış ya da
  ürün **Etkin** değil.
- `para_10k` al → cüzdana +10.000 ₺ eklenir, Play tekrar satın almaya izin verir (tüketildi).
- `gelistirici_menusu` al → sağ üstte DEV düğmesi çıkar, F1 / duraklat menüsünden açılır.
- Uygulamayı kaldır / yeniden kur → "Satın alımları geri yükle" (otomatik de yapılır) → DEV menüsü geri gelir.
- "Yavaş ödeme" test kartı → kart "Ödeme bekleniyor" gösterir, onaylanınca ürün kendiliğinden eklenir.
- Play Console'dan iade et (Sipariş yönetimi → İade + hakkı kaldır) → bir sonraki açılışta DEV menüsü kilitlenir.
- Uçak modunda aç → mağaza "Google Play'e bağlanılıyor…" der, oyun normal çalışır, sahip olunanlar kalır.

## 4. Veri güvenliği formu (Data safety) — önerilen yanıtlar

| Soru | Yanıt |
|---|---|
| Uygulama gerekli kullanıcı verilerini topluyor veya paylaşıyor mu? | **Geliştirici tarafında hayır.** Oyunun sunucusu yok; kayıt yalnızca cihazda (WebView yerel depolama). |
| Satın alma işlemleri | Ödemeyi **Google Play** işler; kart / hesap bilgisi uygulamaya hiç gelmez. |
| SDK'lar | Google Play Billing Library (+ Google Play hizmetleri, datatransport). Formu doldurmadan önce **Google Play SDK Dizini**'nde "Play Billing Library" kaydına bakın: SDK'nın kendisi için beyan gerektirdiği bir veri türü (ör. "Uygulama bilgileri ve performans → Tanılama") listeleniyorsa onu "toplanır, paylaşılmaz, amaç: uygulama işlevselliği / analiz" olarak işaretleyin. |
| Aktarımda şifreleme | Evet (Google Play bağlantıları HTTPS). |
| Veri silme talebi | Hesap yok; veriler cihazda — uygulamayı kaldırmak veya "Verileri temizle" tümünü siler. |
| Reklam kimliği | Kullanılmıyor (reklam SDK'sı yok). AdMob eklenirse: "Cihaz veya diğer kimlikler → Reklam kimliği", paylaşılır (Google), amaç reklam — ve `AD_ID` izni. |

## 5. İçerik derecelendirmesi (IARC anketi) — rehber

Dürüst yanıtlayın; beklenen sonuç **PEGI 18 / USK 18 / ESRB M (Mature 17+) / IARC 18+** düzeyindedir:

- **Şiddet:** gerçekçi ateşli silahlar, insan karakterlere karşı şiddet, yaralanma / ölüm, patlamalar → Evet.
- **Suç:** soygun (banka, kuyumcu, para nakil aracı), araç çalma, polis kovalamacası → Evet (suç teşvik ediliyor mu
  sorusu: oyun içi hikâye bağlamında).
- **Simüle kumar:** kumarhane (slot / rulet / blackjack), kahvehanede bahisli tavla, yarış ve dövüş bahisleri — hepsi
  **yalnızca oyun parasıyla**, gerçek para ya da ödül kazanılamaz → "Simüle kumar: Evet", "gerçek parayla kumar: Hayır".
  Dikkat: oyun parası uygulama içi satın almayla da edinilebildiği için ankette "dijital ürün satın alma" ve "satın
  alınan para birimiyle bahis" sorularına **Evet** yanıtı gerekir; bu derecelendirmeyi yükseltir.
- **Dil:** küfür / argo varsa (diyaloglar) işaretleyin. **Uyuşturucu / alkol / tütün:** içerik varsa işaretleyin.
- **Kullanıcı etkileşimi:** Hayır (çok oyunculu, sohbet, kullanıcı içeriği yok). **Konum paylaşımı:** Hayır.
- **Uygulama içi satın almalar:** Evet.

## 6. Gizlilik politikası

`privacy-policy.html` (Türkçe + İngilizce) herkese açık bir adreste yayımlanmalı (GitHub Pages, Google Sites vb.).
İletişim e-postasını (`privacy@ORNEK-ALAN-ADI`) ve tarihi kendinizinkiyle değiştirin. Play Console → Uygulama içeriği
→ Gizlilik politikası alanına URL'yi girin. Reklam SDK'sı eklenirse politika güncellenmelidir.

## 7. Görseller (`store/graphics/`)

| Dosya | Boyut | Play alanı |
|---|---|---|
| `icon-512.png` | 512×512, 32 bit PNG | Uygulama simgesi (`android/icon-512.png` ile aynı) |
| `feature-graphic-1024x500.png` | 1024×500, 24 bit PNG (alfa yok) | Öne çıkan grafik |
| `phone-0X_*.jpg` | 1920×1080 (16:9, yatay), JPEG | Telefon ekran görüntüleri (en az 2, en fazla 8; Play 4+ öneriyor) |

Ekran görüntüleri derlenmiş oyundan alınır (gerçek görüntü, gerçek HUD):
`node tools/e2e.mjs tests/e2e/store_shots.js --name store_shots --mobile --width 1920 --height 1080 --quality medium --timeout 3000`
ve öne çıkan grafik `--name store_feature --width 1024 --height 500`; sonuçlar `.harness/e2e/<ad>/` altında.
7 ve 10 inç tablet görüntüleri isteğe bağlıdır (aynı komut 2560×1600 ile).

## 8. Uygulama içi ürünler (Play Console → Para kazanma → Uygulama içi ürünler)

Ürün kimlikleri `src/store/catalog.js` ile **birebir aynı** olmalı. Fiyatlar konsolda belirlenir (aşağıdakiler öneri,
KDV dahil TRY); diğer ülkeler için "fiyatları otomatik dönüştür". Her ürünü oluşturduktan sonra **Etkinleştir**.

| Ürün kimliği | Ad (mağazada) | Açıklama | Tür (oyun içi) | Önerilen fiyat |
|---|---|---|---|---|
| `gelistirici_menusu` | Geliştirici Menüsü | DEV menüsü kalıcı olarak açılır: ölümsüzlük, sınırsız mermi, araç/uçak çağırma, saat ve hava, ışınlanma, görev atlama. | kalıcı (tüketilmez) | 129,99 ₺ |
| `baslangic_paketi` | Başlangıç Paketi | 25.000 ₺ oyun parası, Tabanca ve Hafif Makineli, tam zırh. | tüketilir | 39,99 ₺ |
| `para_10k` | 10.000 ₺ Oyun Parası | Cüzdanına 10.000 ₺ oyun parası eklenir. | tüketilir | 19,99 ₺ |
| `para_50k` | 50.000 ₺ Oyun Parası | Cüzdanına 50.000 ₺ oyun parası eklenir. | tüketilir | 69,99 ₺ |
| `para_250k` | 250.000 ₺ Oyun Parası | Cüzdanına 250.000 ₺ oyun parası eklenir. | tüketilir | 249,99 ₺ |
| `reklamsiz` | Reklamsız | Geçiş reklamlarını kalıcı olarak kaldırır. | kalıcı | 79,99 ₺ — **reklam eklenene kadar oluşturmayın / etkinleştirmeyin** |

Play'de tüm tek seferlik ürünler aynı türdür; "tüketilir / kalıcı" ayrımını uygulama yapar (tüketilir ürünler kayda
işlendikten sonra `consume` edilir, kalıcılar `acknowledge` edilir — 3 gün içinde onaylanmayan satın alma Play tarafından
iade edilir; bu otomatik yapılır).

`reklamsiz` neden şimdilik satılmıyor: uygulamada reklam yok (`ADS.md`). Olmayan bir şeyi kaldırmayı satmak yanıltıcı
olur ve Play politikasına aykırıdır; mağaza ekranı bu ürünü ancak bir reklam sağlayıcısı etkinken gösterir.

**İsteğe bağlı imza denetimi:** Play Console → Para kazanma kurulumu → Lisanslama'daki base64 ortak anahtarı
`LODOS_PLAY_LICENSE_KEY` ortam değişkeniyle verirseniz (`LODOS_PLAY_LICENSE_KEY=MIIB... node android/build-apk.mjs --aab`)
her satın almanın imzası cihazda doğrulanır; doğrulanamayan satın alma verilmez. Sunucu olmadığı için daha güçlü
(sunucu tarafı, Play Developer API) doğrulama yoktur — bilinen sınırlama.

## 9. Oyun içi davranış (özet)

- **Mağaza:** ana menü ve duraklatma menüsünde "Mağaza". Fiyatlar Play'den; web sürümünde "Yalnızca Play Store
  sürümünde" notu ve örnek fiyatlar (satın alma kapalı). "Satın alımları geri yükle" düğmesi; açılışta otomatik geri yükleme.
- **Oyun parası** satın alındığı anda açık olan kaydın cüzdanına eklenir ve oyun hemen kaydedilir. Ana menüdeyken
  alınırsa oyun başlayınca eklenir. Her satın alma jetonu yalnızca bir kez verilir (tekrar bildirim, yeniden açılış,
  çökme sonrası dahil). "Yeni Oyun" mevcut kaydın parasını — satın alınmış olanlar dahil — sıfırlar.
- **DEV menüsü** Play sürümünde `gelistirici_menusu` olmadan gizlidir (F1 / "Geliştirici" mağazayı açar). İade edilirse
  kilitlenir ve açık hileler kapanır. Web sürümünde ve testlerde açıktır; Android dahili test derlemesi `--dev` ile açılır.
- **Reklam:** yok (sağlayıcı `none`). Ayrıntı ve AdMob ekleme planı: `ADS.md`.

## 10. Yayın öncesi son kontrol

- [ ] `package.json` sürümü artırıldı (versionCode buradan türetilir)
- [ ] `node android/build-apk.mjs --aab` hatasız; konsolda `not debuggable`, `targetSdk 36`, izin listesi doğru
- [ ] Yükleme anahtarı + parola yedeklendi; SHA-256 parmak izi Play Console ile aynı
- [ ] Uygulama içi ürünler oluşturuldu ve **Etkin** (`reklamsiz` hariç)
- [ ] Lisans testçileri eklendi; dahili testte §3'teki kontroller yapıldı
- [ ] Gizlilik politikası yayında, URL girildi; veri güvenliği, içerik derecelendirmesi, hedef kitle (18+) dolduruldu
- [ ] Mağaza metinleri ve görseller yüklendi (simge, öne çıkan grafik, 4–8 ekran görüntüsü)
- [ ] Kapalı test: 12+ testçi, 14 gün (kişisel hesap)
- [ ] Sürüm notları (Türkçe + İngilizce)
