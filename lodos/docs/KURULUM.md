# Başka Bir Bilgisayara Kurulum

Oyunun tüm kaynak kodu, sesleri, modelleri ve dokuları bu GitHub deposunda. Yeni bir bilgisayarda
aşağıdaki adımlarla birebir aynı oyunu derleyebilirsin.

## Sadece oynamak istiyorsan
GitHub'da deponun **Releases** bölümünde iki dosya var:
- `LodosKorfezi-2.16.0.apk`: Android telefona doğrudan kurulur.
- `LodosKorfezi-web.zip`: Bilgisayarda tarayıcıda oynamak için hazır sürüm. Zip'i aç ve "Tarayıcıda çalıştırma"
  adımındaki sunucu komutunu açılan klasörde çalıştır. Bunun için yalnızca Node.js gerekir.

## Geliştirmeye devam etmek için

### 1. Gerekli programlar
| Program | Ne için | Nereden |
|---|---|---|
| Git | Depoyu indirmek ve kaydetmek | https://git-scm.com |
| Node.js 20 veya üstü (bu proje 24 ile geliştirildi) | Oyunu derlemek ve çalıştırmak | https://nodejs.org |
| JDK 17 (yalnızca APK yapmak için) | Android paketini derlemek | https://adoptium.net (Temurin 17) |

### 2. Depoyu indir
```
git clone --branch claude/gta6-mobile-game-z7o2eo https://github.com/sqartin/mobil-game.git
cd mobil-game/lodos
npm ci
```

### 3. Derle ve tarayıcıda çalıştır
```
node build.mjs
node tools/serve.mjs 8080
```
Sonra tarayıcıda http://localhost:8080 adresini aç. Dosyaya çift tıklayarak açma; mutlaka sunucu üzerinden aç.

### 4. Android APK yap
JDK 17 kurulu olmalı ve `java`, `javac`, `keytool` komutları çalışmalı. İlk çalıştırmada gerekli Android
araçları (yaklaşık 100 MB) internetten otomatik indirilir; Android Studio gerekmez.
```
node android/build-apk.mjs
```
APK dosyası `release/` klasörüne çıkar.

**İmza anahtarı hakkında:** APK'yı imzalayan anahtar (`android/signing/lodos-debug.p12`) güvenlik nedeniyle
GitHub'a yüklenmez. Yeni bilgisayar ilk APK'da kendine yeni bir anahtar üretir. Bu yüzden telefondaki eski
sürümün üzerine güncelleme yapılamaz: önce eski uygulamayı kaldırman gerekir (oyundaki kayıt silinir).
Bunu istemiyorsan eski bilgisayardaki `lodos/android/signing/` klasörünü USB ile yeni bilgisayarda aynı yere
kopyala.

### 5. Testler
```
node tests/layout.test.mjs      # harita kontrolleri
```
Görevlerin otomatik testi (`tests/e2e/qa_regression.js`) oyun tarayıcıda açıkken çalıştırılır; ayrıntılar
dosyanın başında yazıyor.

### 6. Değişiklikleri GitHub'a kaydet
```
git add lodos
git commit -m "Ne değiştiğini anlatan kısa bir mesaj"
git push
```

## GitHub'da olmayanlar (gerekmez)
- `node_modules/`: `npm ci` ile yeniden kurulur.
- `dist/`: `node build.mjs` ile yeniden üretilir.
- `release/`: APK çıktıları, Releases bölümünde duruyor.
- `.art-src/`, `assets/models-src/`, `assets/characters-src/`: ham kaynak dosyalar. Oyun bunların
  işlenmiş hâllerini kullanıyor ve o hâller depoda var.
- `android/signing/`: imza anahtarı (yukarıya bak).

Proje ve geliştirme geçmişi için: `docs/GELISTIRME_GECMISI.md`.
