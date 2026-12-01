# LODOS — Son Bir Şans: Proje ve Geliştirme Geçmişi

Bu belge oyunun ne olduğunu, nasıl çalıştığını ve Claude ile yapılan geliştirme sohbetinde (Kasım 2026)
neler değiştirildiğini anlatır. Sohbetin kendisi değil, özetidir.

---

## 1. Oyun nedir?

**LODOS — Son Bir Şans**, İstanbul'da geçen özgün bir açık dünya aksiyon oyunudur. Tarayıcıda (WebGL2) ve
Android uygulaması (APK) olarak çalışır; dokunmatik ekran, klavye/fare ve oyun kumandası ile oynanır.

- **Hikâye:** Yasin adında genç bir adamın, annesinin ameliyatı, çocukluk arkadaşı Mert ve babası Kemal'in
  17 yıl önceki kaybolmasının gizemi etrafında dönen hikâyesi. 8 bölüm, 15 görev, seçimler ve 3 farklı final:
  - **Yeni Bir Hayat** — defteri polise teslim eder.
  - **Bedel** — iki çeteyi de durdurur, hapse girer; annesinden mektup gelir.
  - **İstanbul'un Yeni Patronu** — Volkan'ın teklifini kabul eder.
- **Dünya:** Üsküdar, Haydarpaşa, Moda, Fenerbahçe, Levent gibi bölgeler; 10.000'den fazla bina, trafik,
  yayalar, polis takibi, havaalanı, askerî üs, deniz ve tekneler.
- **Etkinlikler:** Sokak yarışları, stadyum, kumarhane, berber/dövme, spor salonu, flört, mülk satın alma,
  modifiye dükkânı, paraşüt, jetpack, bisikletler, uçak ve jet.
- **Atmosfer:** Gece/gündüz döngüsü, değişken hava (sık yağmur, kış havası), lacivert deniz, radyo, müzik.

## 2. Teknik yapı

| Parça | Açıklama |
|---|---|
| Motor | three.js (görüntü) + cannon-es (fizik), saf JavaScript ES modülleri |
| Derleme | `node build.mjs` → `dist/` (esbuild) |
| Yerel sunucu | `node tools/serve.mjs 8080` → http://localhost:8080 |
| Android | `node android/build-apk.mjs` → `release/LodosKorfezi-<sürüm>.apk` (JDK 17 gerekir, Android SDK gerekmez) |
| Testler | `node tests/layout.test.mjs` (harita), `tests/e2e/qa_regression.js` (15 görevi otomatik oynar) |

Klasörler (`src/`):

- `core/` — oyun döngüsü, kamera, girdi, ayarlar (`config.js`)
- `world/` — harita, binalar, gökyüzü, hava, iç mekânlar
- `entities/` — karakterler, animasyon, araçlar ve araç fiziği, uçaklar
- `ai/` — trafik, yayalar, polis, askerler
- `gameplay/` — görev dışı etkinlikler, silahlar, paraşüt, yarışlar
- `story/` — görev sistemi, ara sahne motoru (`cutscene.js`) ve 15 görev senaryosu (`story/data/s01…s15`)
- `audio/` — motor sesi sentezi, efektler, müzik, radyo
- `ui/` — menüler, HUD, dokunmatik kontroller, harita

Ayrıntılı mimari: `ARCHITECTURE.md`.

---

## 3. Geliştirme sohbetinde yapılanlar (kronolojik özet)

### 3.1 Kalite kontrol ve hata avı
- Oyunun tamamı için hata raporu çıkarıldı ve bulunan hataların hepsi düzeltildi.
- Görev başarısızlık durumları, hava durumunun geri yüklenmesi, bonus para iadesi, araç kaybı gibi kenar
  durumları onarıldı.
- 15 görevi otomatik oynayan bir regresyon testi yazıldı (`tests/e2e/qa_regression.js`).

### 3.2 Ara sahneler ve kamera
- Oynanmayan anlatım satırları, kamera açıları ve yüzük sahnesi düzeltildi.
- Kamera artık duvar, araç veya karakterlerin içine girmiyor (iki aşamalı çarpışma kontrolü).
- İç mekânlarda kameranın yere bakması giderildi.
- Konuşmalarda karakterler birbirine dönüyor; Yasin konuştuğu kişinin yanına geliyor.
- Ara sahne başında kadrajdaki trafik/yayalar temizleniyor, görev işaretleri gizleniyor.

### 3.3 "Yapay zekâ kokan" detayların temizlenmesi
- Dört grupta görsel ve metin cilası yapıldı; "LODOS" logosu korunup altına "Son Bir Şans" sloganı eklendi.
- Ekranda olmayanı anlatan cümleler ve senaryo yönergesi gibi duran yazılar ("Kamera yükselir",
  "Ekran kararır", "Telefon kapanır") kaldırıldı.

### 3.4 Müzik, atmosfer, grafik
- Açılış müziği yenilendi.
- Kış atmosferi: daha karanlık gökyüzü, lacivert deniz, sık yağmur, iç mekânda yağmur yok.
- Gece lambaları ve ev içi ışıkları yumuşatıldı; saç/sakal dokuları doğallaştırıldı.
- Grafik yükseltme seçenekleri (DLSS/FSR/XeSS) incelendi.

### 3.5 Android
- APK derleme ortamı kuruldu (JDK 17 + Maven araçları) ve her güncellemeden sonra APK yeniden üretildi.
- Geliştirici (DEV) menüsü yeniden açıldı.

### 3.6 Eleştirmen gözüyle baştan sona oynanış
Tüm görevler ve 3 final sahne sahne incelendi:
- Yeni animasyonlar: uzanma, verme, eğilme, sarılma, itme, baş eğme, titreme, gülme, eşya tutma;
  konuşurken baş hareketi.
- Oturan karakterler yerine sabitleniyor, çay bahçesi taburesi/masası ve bank gerçek nesne olarak sahnede.
- Bölüm bazlı yeniden kurgular (mutfak, Moda, kaçak mal, yıkık ev, hastane bankı, vedalaşma, finaller).
- Görev arabasının başka arabanın üstünde doğup Yasin'i çatıya fırlatması engellendi.

### 3.7 Oynanış hataları (oyuncu geri bildirimi)
- **Motor:** eller gidonu tutuyor; hızla direğe çarpınca sürücü motordan düşüyor.
- **Ölüm:** vurulan karakter her durumda yere düşüyor.
- **Sıkışma:** araba altına/içine sıkışan oyuncu otomatik olarak dışarı çıkarılıyor.
- **Uçak/jet:** yerdeyken binememe hatası giderildi (binme tuşu aynı karede "in" olarak da okunuyordu).
- **Paraşüt:** joystick yönleri düzeltildi, iniş sonrası rüzgâr sesi kesiliyor.
- **Çarpışma:** arabalar birbirinin üstüne/altına girmiyor, hafif çarpmada iç içe geçmiyor; çarpma sesi
  şiddete göre katmanlı (tık, metal ezilmesi, cam) yeniden yazıldı.
- **Yarışlar:** katılma yazısı artık bayrağın yanında da çıkıyor; görev sürerken iki basışla yarış başlıyor.
- **Ev çevresi:** Yasin'in evinin etrafına 78 apartman/dükkân binası eklendi.
- **Mobil "Geç" butonu:** ara sahnelerde sağ üste, görünür yere taşındı.

### 3.8 Sürüş hissi
- Frenler sertleştirildi: 100 km/s'ten ~29 metrede duruş (önce 35–50 m).
- Tüm araçlarda kayma azaltıldı (daha fazla yanal tutuş, daha güçlü savrulma önleyici).
- Araba motor sesleri kalınlaştırıldı (daha pes, daha dolgun egzoz tınısı).

---

## 4. Bilinen küçük eksikler
- Polis ceketinde İngilizce "POLICE" yazısı.
- Bölüm 11'deki bir çekimde ağaç gövdesi kadraja giriyor.
- İç mekânlar gündüz biraz parlak.
- Düşük grafik ayarında açılıştaki havadan şehir çekimi sisli görünüyor.

## 5. Test durumu
Son derlemede 15 görevin tamamı otomatik testte geçti, çalışma zamanı hatası yok.
