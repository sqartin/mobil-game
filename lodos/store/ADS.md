# Reklamlar — durum ve AdMob ekleme planı

## Durum: uygulamada reklam YOK

Google Mobile Ads (AdMob, `com.google.android.gms:play-services-ads`) bu derleme düzenine (Gradle'sız) temiz biçimde
eklenemedi ve **eklenmedi**:

- `play-services-ads` 24.x/25.x bağımlılık ağacı Kotlin standart kütüphanesi, kotlinx-coroutines, AndroidX WorkManager,
  Room, Startup, WebKit, Guava `listenablefuture` vb. içeriyor; bunların bir kısmı yalnızca Maven Central'da (bu ortamda
  hız sınırına takıldı), çoğu kendi `ContentProvider` / `Service` / `Receiver` bildirimleri, ProGuard kuralları ve
  kaynak birleştirmesi istiyor. `android/lib/manifest.mjs` küçük bir birleştirici; AGP'nin bildirim birleştiricisinin
  yaptığı her şeyi (tools:node kuralları, sağlayıcı yetkileri, `${applicationId}` dışındaki yer tutucular) taklit
  etmek kırılgan olurdu.
- Sahte / yer tutucu reklam göstermek Play politikasına ve kullanıcıya karşı dürüst olmaz.

Bu yüzden oyunda bir **reklam soyutlaması** var (`src/store/ads.js`, `game.store.ads`), sağlayıcısı **`none`**:
hiçbir şey gösterilmez, ve **`reklamsiz` ürünü mağazada gösterilmez** (`catalog.js` → `needsAds`). Play Console'da
`reklamsiz` ürününü reklam gelene kadar oluşturmayın/etkinleştirmeyin; "Uygulama içeriği → Reklamlar" sorusuna **Hayır**.

## Oyun tarafı hazır

`src/store/ads.js` şunları zaten yapıyor (sağlayıcı geldiğinde değişiklik gerekmez):

- Yerleşimler yalnızca oyun akışı dışında: `respawn` (öldün / tutuklandın ekranı, ekran zaten kararmışken) ve `mission`
  (görev sonucu afişinden ~4,5 sn sonra). Oynanış sırasında, menü açıkken asla.
- Sıklık sınırları: oturumun ilk 8 dakikasında yok, iki geçiş reklamı arası en az 5 dakika, oturum başına en çok 6.
- `reklamsiz` sahibiyse geçiş reklamı hiç yok. Ödüllü reklam ("Reklam izle: +2.500 ₺", Mağaza ekranında) tamamen
  isteğe bağlı, günde en çok 5, `reklamsiz`'dan etkilenmez.
- Testler `?iap=mock&ads=mock` ile sahte sağlayıcıyı kullanır (hiçbir şey çizmez; sınırları ve hak kontrolünü test eder).

## AdMob'u eklemek (önerilen yol)

1. **Gradle'a geçiş (önerilir):** AdMob'un resmî entegrasyonu Android Gradle Plugin ile yapılır. `android/` için küçük bir
   Gradle projesi (aynı `MainActivity.java`, `BillingBridge.java`, `res/`, `assets/www` = `dist/`) oluşturun; bağımlılıklar:
   `com.android.billingclient:billing:8.3.0`, `com.google.android.gms:play-services-ads:<güncel>`,
   `com.google.android.ump:user-messaging-platform:<güncel>`. `build-apk.mjs`'deki versionCode / imzalama kuralları aynen
   taşınabilir (`signingConfigs` ile `~/.lodos-keys`).
2. **Bildirim:** `<meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY"/>`
   — geliştirme sırasında Google'ın **test** uygulama kimliği `ca-app-pub-3940256099942544~3347511713`. `AD_ID` izni
   (Android 13+ reklam kimliği) AdMob ile gelir.
3. **Yerel köprü** `AdsBridge.java` → `web.addJavascriptInterface(ads, "LodosAds")`:
   - `isReady(kind)`, `showInterstitial(placement)`, `showRewarded(placement)` (`@JavascriptInterface`, UI iş parçacığına aktarın)
   - sonuçlar: `window.dispatchEvent(new CustomEvent('lodos:ads', {detail: '{"type":"closed|rewarded|failed","kind":"interstitial|rewarded","placement":"..."}'}))`
   - reklamları önceden yükleyin (`InterstitialAd.load`, `RewardedAd.load`), gösterildikten sonra yenisini yükleyin.
   - Google **test reklam birimleri**: geçiş `ca-app-pub-3940256099942544/1033173712`, ödüllü
     `ca-app-pub-3940256099942544/5224354917`. Gerçek kimlikleri yalnızca yayın derlemesinde kullanın; kendi reklamınıza
     asla tıklamayın.
   - `src/store/ads.js` `window.LodosAds`'ı görünce sağlayıcıyı otomatik `android` yapar.
4. **Rıza (UMP / GDPR, AB-AEA-BK kullanıcıları):** ilk açılışta `UserMessagingPlatform` ile
   `ConsentInformation.requestConsentInfoUpdate` → gerekiyorsa `ConsentForm.loadAndShowConsentFormIfRequired`; reklam
   isteği ancak `canRequestAds()` true iken. AdMob konsolunda GDPR mesajı oluşturun. Ayarlar'a "Gizlilik seçenekleri"
   girişi (`showPrivacyOptionsForm`) ekleyin. Hedef kitle 18+ olduğu için çocuklara yönelik reklam ayarı
   (`tagForChildDirectedTreatment`) gerekmez; yine de `setMaxAdContentRating(MAX_AD_CONTENT_RATING_MA)` uygundur.
5. **Play Console güncellemeleri:** Reklamlar → Evet; veri güvenliği → "Cihaz veya diğer kimlikler" (reklam kimliği,
   Google ile paylaşılır, amaç reklam/analiz), konum (yaklaşık, IP'den) ve "Uygulama etkileşimleri" AdMob'un SDK Dizini
   beyanına göre; gizlilik politikasına AdMob bölümü; `app-ads.txt` dosyasını geliştirici web sitesine koyun.
6. Ancak bundan sonra `reklamsiz` ürününü Play Console'da etkinleştirin.
