# Arvoyo Sailing (eski adı Velora Sailing; depo: velora-sailing) – Çalışma Kuralları

Bu dosya her Claude Code oturumunda otomatik yüklenir. Proje birden çok sohbete bölünerek
yürütülür; sohbetler arasındaki ortak hafıza **`NOTLAR.md`** dosyasıdır.

## Oturum protokolü (zorunlu)
1. **Başlarken:** `NOTLAR.md` dosyasını oku. "Güncel durum", "Sıradaki işler" ve son 3 oturum
   günlüğü kaydını özetleyerek kullanıcıya 3-4 cümleyle "kaldığımız yer" bilgisi ver, sonra işe başla.
2. **Çalışırken:** Mimariyi, dosya düzenini veya senaryo formatını değiştiren bir karar verirsen
   `NOTLAR.md` → "Kararlar" bölümüne tarih ve gerekçeyle ekle. Başka bir sohbeti ilgilendiren
   bir şey öğrenirsen (kırılan bir şey, bekleyen soru, değişen format) "Sohbetler arası mesajlar"
   bölümüne yaz.
3. **Bitirirken:** `NOTLAR.md` dosyasında şunları güncelle ve commit'e dahil et:
   - "Güncel durum" (ne çalışıyor, ne yayında)
   - "Sıradaki işler" (biteni işaretle, yeni çıkanları ekle)
   - "Oturum günlüğü"na yeni kayıt: tarih, sohbetin konusu, yapılanlar, yarım kalanlar, sonraki sohbete not
4. **Senaryo bazlı sohbet:** kullanıcı "X kartını geliştir" derse `NOTLAR.md` → "Senaryo kartları" tablosundaki satırı oku, işi yap, satırı (durum / eksikler / fikirler) güncelle; bağlı senaryoları etkileyen bir değişiklikse "Sohbetler arası mesajlar"a yaz.
5. Kullanıcının karar vermesi gereken konuları "Açık sorular" bölümüne yaz; cevaplanınca "Kararlar"a taşı.

## Proje özeti
Genç yarış yelkencileri için etkileşimli taktik/kural animasyonları. Üstten görünüş, SVG, vanilla JS.
Canlı site: https://velora-sailing.netlify.app (main'e push → GitHub Actions → Netlify). Depo gizli; GitHub Pages kullanılmaz.

## Teknik kurallar
- Dil: arayüz ve açıklamalar **Türkçe**; yelken terimleri yerleşik Türkçe (sancak/iskele kontra, orsa,
  pupa, tramola, kavança, bordalamak, hakem botu). Start hattının şamandıra ucu **"pin"**dir ("orsa şamandırası" DEĞİL; orsa şamandırası = parkurun rüzgarüstü şamandırası). İngilizce karşılığı ilk geçişte
  parantezle verilir (ör. "kapatma (header)").
- Yığın: HTML + CSS + vanilla JS, derleme adımı yalnızca `scripts/build.mjs` (hash'li dosya adları).
  Framework eklenmez (karar: NOTLAR.md → Kararlar). Bağımlılık eklemeden önce kullanıcıya sor.
- Kaynak `src/`, çıktı `dist/` (git'e girmez). `docs/` klasörü kullanılmaz.
- Koordinat alanı 1000×680, pusula: 0° ekranın üstü. Rüzgar `windFrom` = geldiği yön.
  TWA < 0 → sancak kontra. Tekne boyu 50 px, zone = 3 tekne boyu.
- Kategoriler sabit: **Kurallar / Taktik / Teknik** (`category`), alt konu `topic` (ör. Start, Rüzgar ve orsa, Şamandıra).
- Senaryo eklemek: `src/js/scenarios.js` içine `S.push({...})`. Format README'de. Yeni senaryo
  eklenince `KONULAR.md` tablosunda durum ✅ yapılır ve rota `node`'da simüle edilip ekran dışına
  çıkmadığı / teknelerin çakışmadığı kontrol edilir (bkz. NOTLAR.md → "Senaryo kontrol listesi").
- Her senaryo değişikliğinden sonra `npm run check` (sıfır uyarı) ve Playwright ekran görüntüsü (masaüstü 1400×800).
- Kullanıcının isteği farklı bir çalışma alanına giriyorsa (motor / senaryo içeriği / arayüz / yayın altyapısı) bunu söyle ve büyükse yeni sohbet öner; küçükse yap ve NOTLAR'a yaz.
- Commit mesajları Türkçe, kısa başlık + madde listesi. Doğrudan `main`'e push edilir.
- **Sürüm numarası (zorunlu):** her sayfada hesap menüsünün altında ve ⚙ Ayarlar penceresinde `Sürüm v1.N` yazar (köşe etiketi 2026-12-16'da kalktı); N = `main`'deki commit sayısı, `scripts/build.mjs` otomatik hesaplar (elle artırma yok, çakışma olmaz). `main`'e her gönderimden sonra `git fetch origin main && git rev-list --count origin/main` ile yeni numarayı bul ve kullanıcıya cevabında "Sürüm v1.N" diye söyle; kullanıcı sitenin güncellenip güncellenmediğini bu numaradan anlar. (Yayın birkaç dakika sürer.)
- Eski depo `seyhunDev/python_deneme` kullanılmaz. Depo 2026-11-13’te `professional-sailing` → `velora-sailing` oldu; dosya biçimlerindeki `app:'professional-sailing'` kimliği eski kayıtlar uyumlu kalsın diye değişmez.

## Dosya haritası
- `src/index.html` arayüz · `src/css/style.css` · `src/css/kagit.css` kâğıt tasarım (her sayfada en son; simülatör `data-koyu` ile koyu kalır) · `src/js/engine.js` motor (+ `BOAT_MODELS` tekne ölçüleri) · `src/js/boat-draw.js` sınıfa göre tekne çizimi · `src/js/rules.js` kural motoru (ek tekneler) · `src/js/scenarios.js` senaryolar · `src/js/app.js` arayüz mantığı · `src/js/thumbs.js` seçici küçük resimleri · `src/js/glossary.js` sözlük (terime dokun → açıklama + çizim) · `src/img/arvoyo-icon.svg` logo (Arvoyo, 2026-12-24)
- `src/ayar.html` yelken ayarı: `src/js/opti-ioda.js` IODA ölçülü 3D Optimist · `src/js/trim-model.js` ayar → yelken şekli ve sonuç · `src/js/trim-page.js` sayfa · `src/css/trim.css` (eski kılavuz sayfası `ayar-kilavuz.html` + `ayar.js`/`ayar3d.js`)
- `src/js/app-shell.js` uygulama kabuğu (kaymaz, büyümez, telefonda yatay zorunlu; her sayfada ilk betik) · `src/manifest.webmanifest` ana ekrana ekleme
- `src/js/track.js` ziyaret/olay kaydı · `src/js/access.js` giriş ekranı, roller (sahip yalnız Seyhun), kilitler (her sayfada uygulama betiğinden önce) · `src/js/user-data.js` hesaba bağlı veri (taktik, yarış kaydı; Firestore `sailUsers/{uid}`) · `firebase/firestore-sailing.rules` Sailing Firestore kuralları (yayında Velora `firestore.rules`) · `src/js/velora-auth.js` Velora hesabıyla giriş (Firebase, modül) · `src/ziyaret.html` ziyaret kayıtları (sahip)
- `src/js/report.js` Bildir düğmesi (sahip): not + işlemler + durum → GitHub konusu "Bildirim: …" · `scripts/report.mjs` bildirimi çözer, yarışı yeniden kurar, hata avcısı · `tests/bildirimler/` bildirim testleri · `npm run smoke` tarayıcı + rastgele tıklama testi (Playwright varsa)
- `src/js/online.js` online yarış (şifreli oda, Firebase Realtime Database; `?net=yerel` ile sahte veritabanı) · `src/css/online.css`
- `src/js/gorev.js` antrenör yarışları ("Yarışlar"; kodda görev/task): antrenör yarışı → sporcular yarışır, gönderir → sıralama, İzle (Firestore `sailChallenges`; `?net=yerel` sahte) · `src/js/gorev-data.js` ortak veri · `src/havuz.html` + `src/js/havuz.js` Yarışlar sayfası (ana sayfadan; antrenör burada oluşturur: `src/js/yaris-kur.js`) · `src/css/gorev.css` · yarış akışı (zamanlı rüzgar dönüşü / inen sağanak) `sim-core` → `runPlan`
- `scripts/build.mjs` derleme · `.github/workflows/deploy.yml` yayın
- `KONULAR.md` müfredat ve durumları · `NOTLAR.md` sohbetler arası hafıza · `README.md` kullanım ve geliştirme
