# LODOS Körfezi

Özgün, açık dünya aksiyon oyunu: kurgusal bir İstanbul, Boğaz ve iki yaka. Hikâye modu, araç fiziği, trafik,
yayalar, polis takibi, silahlar, yüzme, tekne ve motosikletler, kumarhane, randevular ve daha fazlası.
Telefon (dokunmatik), klavye/fare ve oyun kumandası ile oynanır. Tarayıcıda (WebGL2) ve Android uygulaması
(WebView) olarak çalışır.

Oyunun tüm kodu `lodos/` klasöründedir. Derleme, çalıştırma ve test adımları için `lodos/README.md` dosyasına,
mimari için `lodos/ARCHITECTURE.md` dosyasına bakın.

```bash
cd lodos
npm install
node build.mjs
node tools/serve.mjs 8080      # http://localhost:8080
```
