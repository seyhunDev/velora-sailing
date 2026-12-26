# ⛵ Velora Sailing

Yarışa hazırlanan genç yelkenciler için **etkileşimli taktik ve kural animasyonları**.
Tekne, yelken (rüzgara göre bumba konumu), tramola/kavança, start çizgisi, şamandıra ve rüzgar
değişimleri basit ama doğru bir modelle canlandırılır; her senaryo zamanlı açıklama adımlarıyla gelir.

## Canlı görüntüleme (GitHub Pages)

Site: **https://velora-sailing.netlify.app**

Yayın otomatiktir: `main` dalına her push'ta GitHub Actions (`.github/workflows/deploy.yml`)
`scripts/build.mjs` ile `src/` klasörünü derleyip Pages'e yükler. Tek seferlik ayar:
**Settings → Pages → Source: "GitHub Actions"**.

### Önbellek sorunu neden yaşanmaz?
Derleme, her CSS/JS dosyasının adına içerik özetini ekler (`app.e629d783.js` gibi) ve `index.html`
içindeki bağlantıları günceller. İçerik değişince dosya adı da değişir; tarayıcı eski dosyayı
asla yeni HTML ile eşleştiremez. Sayfanın sağ altındaki sürüm damgası (commit + tarih) hangi
sürümün yüklendiğini gösterir.

### Yerelde çalıştırma
```bash
npm run dev        # http://localhost:8000  (src/ doğrudan, derleme gerekmez)
npm run build      # dist/ üretir
npm run preview    # http://localhost:8080  (dist/ ile aynı yayın hâli)
```

## Teknoloji kararı ve gereksinimler

| Gereksinim | Karar |
|---|---|
| Her cihazda (telefon, tablet, projeksiyon) kurulumsuz açılsın | **HTML + CSS + vanilla JavaScript**, derleme adımı yok |
| Tekne / yelken / rüzgar vektör olarak çizilsin, ölçeklenince bozulmasın | **SVG** (Canvas değil: her tekne bir DOM nesnesi, tıklanabilir, CSS ile stillenebilir) |
| Zamanda ileri-geri sarılabilsin, adımlara atlanabilsin | Senaryolar önceden **örneklenmiş rota** (track) üretir; her kare `t` ile örneklenir |
| Senaryo yazmak kolay olsun (kod değil, tanım) | `docs/js/scenarios.js` içinde segment tabanlı tanım: `closehauled / run / heading / hold` |
| Kalabalık start hatları | Senaryoda `crowd` ile tanımlanan filo, `rules.js` ile birlikte simüle edilir; hattın dibinde (burun ~0,1-0,5 boy altta) bekler, 1.6 animasyon sn kala doldurup sinyalde çıkar (senaryoda `goBefore`, `holdCreep` ile değişir) ve karşılaşmalarda simülatörle **aynı kural koduyla** (`SailRules.giveWay` / `chooseEscape`: RRS 10/11/12/13/14) kendiliğinden manevra yapar; uygulanan kural teknenin üstünde yazar. Hızlanma simülatördeki tekne sınıfı tablosundan (`boatClass`, `windKn`, `clockScale` → `engine.scenarioTau`). (Arayüzden tekne ekle/çıkar şimdilik kapalı; kod duruyor.) |
| Ücretsiz yayın | GitHub Pages |
| Python gerekli mi? | Hayır. Python yalnızca ileride veri (sporcu kayıtları, sonuçlar) tarafı için; animasyon tarafı tarayıcıda |

Neden React/Three.js/Unity değil? Hedef "basit, anlaşılır, hızlı üretilen" 2D üstten görünüş animasyonları.
Framework bağımlılığı yok; ileride gerekirse SVG katmanı olduğu gibi React'e taşınabilir.

## Kullanım

- Üst çubuk: senaryo seçimi (kare küçük resimler, her biri animasyonun kısa ön izlemesini döngüde oynatır), **Bilgi** kartı aç/kapat, **Katmanlar** (rüzgar çizgileri, merdiven basamağı, isimler, izler, yakın görünüm, tam ekran). Velora logosu ve adı sahnenin sol alt köşesinde.
- Alt çubuk: oynat/duraklat, başa al, hız, zaman çubuğu.
- Bilgi kartı animasyonla birlikte adım adım ilerler. Üst satırdaki ‹ › ile kendiniz gezerseniz kart durur ve **Bu ana git** belirir; ona (ya da oynat / zaman çubuğu / başa al) basınca animasyon o ana gider, kart yeniden izler.
- Klavye: Boşluk oynat/duraklat, ← → adımlar arasında gezinme, `i` bilgi kartı.

### Yarış simülatörü (`sim.html`)

Üst çubuktaki **Simülatör** bağlantısıyla açılır. Hazır animasyonlardan bağımsızdır:

- **Kurulum:** tekneleri sürükleyip start hattının dibine yerleştir; turuncu tekne senin teknen. Bir tekneye dokunup kontrasını (sancak/iskele), taktiğini (sol / orta / sağ / sağanak avcısı) değiştir ya da onu "benim teknem" yap. Filo 2-16 tekne.
- **Rüzgar:** ◀ ▶ ile 5° döndür (yarış sırasında da). Hat avantajı (pin / hakem botu) ve layline'lar anında güncellenir; bütün tekneler rotasını uydurur.
- **Sağanak (gust):** sol ya da sağ tarafa ekle, sürükleyerek taşı. İçindeki tekneler %25 hızlı; "sağanak avcısı" tekneler oraya yönelir. Sağanağa dokununca üstte çubuk açılır: büyüt / küçült / sıfırla / sil.
- **Deniz:** akıntı (hafif/orta/güçlü) ve dalga (küçük/büyük) tekneleri rüzgaraltına kaydırır; tekne başına "Kayma" (az/çok) yalpalayan sporcuyu gösterir.
- **Parkur:** **Trapez** (varsayılan, Optimist; Velora rota kartıyla aynı oranlar): start → 1 (orsa) → 2 (apaz) → 3S/3P kapısı (pupa, birini seç) → finiş (orsa; finiş hakem botu solda). **Yalnız orsa:** 1'i dönünce biter (eski kayıtlar böyle oynar). Start hattı uzunluğu ve orsa şamandırası uzaklığı (L; trapezin bütün ölçüleri buna göre) ayarlanır; "Varsayılan" ile geri dönülür. Şamandıra dönüşü otomatik, sonra dümen yine sende; şamandıranın 3 boy bölgesinde K18 (önce giren / içteki yer alır).
- **Start:** 5 dakikalık geri sayım (1× gerçek zaman: start → orsa şamandırası ~15 dk; 5× / 15× / 40× hızlı izleme); tekneler hattın dibinde bekler, zamanı gelince doldurup hattı geçer. Erken geçen OCS olur ve geri döner. Sonra herkes orsa şamandırasına gider (layline'da tramola) ve şamandırayı iskeleden döner; sıra dönüş sırasıdır.
- **Kurallar:** hak sahibi rotasında kalır, yol veren sakince tramola atar ya da arkadan geçer (Optimist mesafesi: ~34 px merkezden merkeze). K10, K11, K12, K13, K14, K18 (şamandırada yer ver), K22 (OCS dönen tekne yol verir). Yol veren teknenin üstünde not çıkar, olay listesine yazılır; temaslar kırmızı.
- **Senin teknen:** otomatik gider; **Tramola** düğmesi (klavye `T`) ya da taktik seçimiyle müdahale edersin.
- **Elle sür** (alt çubuk, klavye `D`): zaman durur, diğer tekneler yerinde kalır; dümen ve iskota sende. Sahnenin altındaki panelde **◀ Sola / Sağa ▶** basılı tutulur (`←` `→` ya da `A` `D`), **Sal / Çek** iskota (`↓` `↑`), **Tramola** (`T`), **Kavança** (`K`, pupadan), **Oto iskota** (`O`: iskota rüzgar açısına göre kendiliğinden; kapalıyken kafa açarken salmazsan yelken boğulur, fazla salarsan pırpırlar ve yavaşlarsın). Rüzgarın içinden geçince tramola, pupadan geçince kavança olur. Kurulumda teknen start'tan önce istediğin yere götürülür; yarışta duraklatılan andan sürülür. **Otomatik ▶** (`Enter` / boşluk): yarış kaldığı yerden hesaplanır, teknen start'ı alır ve şamandırayı dönene kadar orsaya gider, tramolalar yine senin (Manuel açık kalır). Yarışta panel incelir: **Sal / Çek** (`↓` `↑`) ile hızını düşürür / artırırsın.
- **Önceden hesaplama:** start'ta yarış sonuna kadar hesaplanır; zaman çubuğuyla ileri-geri sarılır, panelde tahmini sıra görünür. Rüzgar, sağanak ya da komut değişince yarış o andan itibaren yeniden hesaplanır.
- **Rota çiz:** alt çubuktaki **Rota** düğmesine bas; sahnenin üstünde rota çubuğu açılır (Geri al, Temizle, Vazgeç, yeşil Tamam). Taslak Tamam'a kadar uygulanmaz. **Açılı** (varsayılan): her sürükleme düz bir bacak, orsadan darsa rüzgara 45°'ye oturur, sonraki bacak tramola noktasından başlar; "Bitti" ile bitir. **Serbest**: parmakla istediğin gibi çiz; teknen çizgiyi izler, rüzgara karşı kısımlarda zikzak atar, rota bitince şamandıraya gider. Yarışta yeni rota çizilebilir (o andan yeniden hesaplanır), × siler.
- **Tekne hızı:** bir tekneye dokunup Hız satırından −10% … +10% seç; kendi teknen için alt çubuktaki Hız seçimi yarışta da çalışır.
- **Protesto ve ceza:** yol vermesi gereken tekne vermezse ve hak sahibi temastan kaçmak zorunda kalırsa (ya da temas olursa) protesto edilir; iki tur (720°) ceza atar, cezasını atmadan bitiremez. Bir tekneyi (kurulumda "Davranış") ya da kendi tekneni (alt çubukta "Yol vermez") kural bilmeyen tekne yapabilirsin.
- **Hız ve pis rüzgar:** teknelerin altında knot; sağanakta yeşil ↑, başka teknenin rüzgar gölgesinde kırmızı ↓ (en fazla %30 yavaş). "Pis rüzgar" düğmesi gölge konilerini gösterir.

## Dosya yapısı

```
src/
  index.html          arayüz iskeleti
  css/style.css
  js/engine.js        rüzgar, kontra, yelken açısı, hız modeli, rota üretici (buildTrack)
  js/rules.js         kural motoru: eklenen tekneler K10/K11/K12/K14'e göre manevra yapar
  js/scenarios.js     senaryo tanımları (A1, A2, B1, B8, C1 ...)
  js/app.js           çizim (SVG), zaman döngüsü, kontroller, bilgi kartı, tekne ekleme
  js/rigview.js       İleri Teknik: Optimist yandan görünüş paneli (iskota, bumba, palanga; scn.rig)
  sim.html            yarış simülatörü sayfası (css/sim.css)
  js/sim-core.js      simülatör çekirdeği (DOM yok): canlı adım, taktik, yol hakları, sıralama
  js/sim.js           simülatör arayüzü: sürükle-bırak, rüzgar/sağanak, geri sarma, panel
  js/online.js        online yarış: şifreli oda, ortak saat, uzak tekneler (Firebase Realtime Database; ?net=yerel ile sahte)
  js/track.js         ziyaret/olay kaydı (şimdilik bu tarayıcıda; SailTrack.setSink ile Firebase'e bağlanır)
  js/access.js        giriş ara ekranı, roller (sahip = yalnız Seyhun / kayıtlı / misafir), kilitli özellikler (FEATURES), KVKK bildirimi
  js/user-data.js     hesaba bağlı veri (taktikler, yarış kayıtları): cihaz önbelleği + Firestore sailUsers/{uid}
  firebase/           Firestore kuralları (Sailing bölümü; yayında Velora deposu firestore.rules)
  ziyaret.html        ziyaret kayıtları + Hesaplar (yalnız sahip; js/visits.js, css/visits.css)
scripts/check-sim.mjs simülatör denetimi (npm run check içinde)
scripts/build.mjs     derleme: hash'li dosya adları + sürüm damgası → dist/
.github/workflows/    main'e push → otomatik yayın
KONULAR.md            müfredat / konu listesi ve durumları
```

## Yeni senaryo eklemek

`src/js/scenarios.js` içine bir nesne ekleyin:

```js
S.push({
  id: 'b2-rule11', category: 'Kurallar', topic: 'Temel hak kuralları', title: 'B2 · Kural 11 ...', summary: '...',
  duration: 15, baseSpeed: 50,
  wind: 0,                                    // ya da [{t:0,from:0},{t:10,from:-15}] (salınım)
  line: { pin:{x:250,y:420}, boat:{x:750,y:420} },   // isteğe bağlı start çizgisi
  marks: [{ x:480, y:170, label:'...', zone:true }],  // isteğe bağlı şamandıra (+zone)
  boats: [{ id:'L', name:'Rüzgaraltı', role:'hak', color:'#2a9d8f', start:{x:600,y:600,h:315}, v0:50,
            segs:[{mode:'closehauled',tack:'starboard',dur:6},{mode:'heading',h:300,dur:4,turn:1}] }],
  // name: kısa (≤ 25 harf), uzun açıklama adımlarda. role: 'hak' (hak sahibi) | 'yol' (yol verir)
  //        | 'dogru' (doğru örnek) | 'hata' (hatalı) — sahnede etiket rengi + simge, kartta rozet olur.
  steps: [{ t:0, title:'...', text:'...' }],
  addBoat: { pin:{x:..,y:..}, middle:{..}, committee:{..} }
});
```

Kuvvetli rüzgar: `windKn` (göstergede şiddet, ≥15 "kuvvetli"), `leeway: {from, ramp, rate}` (start öncesi bekleyen filo rüzgaraltına kayar), `hold` segmentinde `drift` / `driftH` (senaryo teknesi beklerken kayar). `spots: [{x, y, r, from, to, label}]` sahnede kesikli halka.

Yandan görünüş paneli (İleri Teknik dersleri, `js/rigview.js`): `rig: { kn, label, steps: ['…'], mark, keys: [{ t, sheet, vang, push, hand, p }], ghost: { label, short, from, keys } }`.
`sheet` iskota 0 (kaçık) … 1 (sonuna kadar alınmış), `vang` palanga 0 (boş) … 1 (çok sıkı), `push` bumbayı bastırma 0…1, `hand` elin yeri (`sheet` / `release` / `boom` / `vang` / `tiller`), `board` salma 0 (aşağıda) … 1 (kalkık; `rig.board: true` panelde Salma satırını açar), `p` adım şeridinde vurgulanan adım (0'dan; −1 hiçbiri). Sayılar anahtar kareler arasında doğrusal geçer. `mark` palanga çubuğundaki sarı hedef çizgisi, `ghost` aynı anahtar karelerle kesikli kırmızı karşılaştırma yelkeni (`from` sn'den sonra, yalnız belirgin farkta). Model şematiktir (açılar ölçüm değil).

Kurallar dersleri (2026-11-29): `marks[].soft: true` şamandıra engel sayılmaz (tekne kaçmaz, ceza dersinde değer); `line.finish: true` hattı bitiş hattı olarak çizer (Bitiş şamandırası, BİTİŞ HATTI yazısı, start saati yok: `startAt` verme); `recall: {from, to}` hakem botunda X bayrağı (bireysel geri çağırma).

Sağanak: `gusts: [{x, y, r}]` (içindeki tekne `GUST.k` kat hızlı, sağanak rüzgaraltına `GUST.drift` px/sn kayar; `engine.js`).

Segment modları: `goto` (`x, y` noktasına git; Taktik oluştur rotaları, bkz. `js/taktik-core.js`), `closehauled` (rüzgara 45°, kontrayı takip eder; rüzgar dönerse rota da döner),
`run` (pupa 150°), `heading` (sabit pusula), `hold` (orsalayıp bekleme, yelken boş), `back` (yelken ters basılı, tekne rotasını koruyup `speed` × taban hızla geri gider; K22.3).
`turn` dönüş süresi (s), `speed` hız çarpanı, `slip` (her modda: salma kalkık, tekne rüzgaraltına px/sn kayar), `v0` başlangıç hızı.

İsteğe bağlı görsel katmanlar (hepsi `from`/`to` sn aralığında görünür): `sightline` (pin'den hakem botuna transit),
`sag` (filonun burunlarından geçen hat yayı eğrisi; `label` içinde `{d}` = en derin nokta, boy),
`gaps: {from, to, items: [{a, b, label, color}]}` (filodaki iki tekne arasındaki boşluğu hattın hemen üstünde köşeli parantezle işaretler; `a`/`b` = `crowd` sırası, 0'dan; uçlar teknelerin o anki konumundan),
`ladder` (`{from, to}`: start hattının iki ucu arasında rüzgara dik, bir tekne boyu aralıklı basamaklar; rüzgarla döner, geride kalan ucun farkını yazar, ders 1), `pusula` (`{from, to}`: hattın ortasında dik yön, rüzgar yönü ve aradaki fark, ders 2), `genis` (`[[from, to]]`: telefonda bu aralıkta bütün start hattı görünür), `boyCizgi` (`{from, to, n}`: start hattının 1..n tekne boyu gerisine paralel çizgiler, ders 22), `hold` parçasında `twa` (rüzgara göre bekleme açısı, rüzgarla döner; -28 = sancak kontrada yelken boşta), `shadows` (pis rüzgar artık **her senaryoda otomatik**: her teknenin kıçından ~1 boy uzanan koni çizilir, içine giren tekne gerçekten yavaşlar ve senaryo teknesinde "Pis rüzgar · hız −%" rozeti çıkar. Ayar `engine.js` → `SHADOW`. `shadows: false` senaryoda kapatır, `shadows: {from, to}` yalnızca çizimi o aralığa sınırlar; `boats[].noShadow: true` o teknenin yavaşlamasını kapatır. `rungs.down: true` pupada merdiven rozetini ters çevirir (önde olan rüzgaraltındadır). `shadowLen` (px, varsayılan 72 ≈ 1,5 boy) senaryoda koninin boyunu uzatır: kalabalık ön sıranın arkasındaki bozuk hava (A9'da 150). Katmanlar menüsünde "Pis rüzgar (gölge)" anahtarı).

## Yol haritası

Konu listesi ve öncelikler için `KONULAR.md`. Sıradaki: Kural 11 (rüzgaraltı/rüzgarüstü), layline ve overstand,
geniş gir – dar çık, kalıcı rüzgar dönüşü, barging.

Teknik sıradakiler: rüzgar gölgesi (dirty air) görselleştirme, layline overlay, senaryo durumunu URL'de paylaşma,
mobil kontroller, Türkçe/İngilizce dil seçeneği.

## Kaynaklar

- [World Sailing RRS 2025-2028 – Dave Perry özet](https://www.ussailing.org/wp-content/uploads/2024/12/Quick-Overview-of-Changes-to-2025-Rules-Dave-Perry-3Dec2024.pdf)
- [US Sailing – Around the Race Course (kurallar şemalı)](https://www.ussailing.org/wp-content/uploads/2025/03/Around-the-Race-Course-ver.2025.03.24.pdf)
- [Scuttlebutt – Rule 18 (2025-2028)](https://www.sailingscuttlebutt.com/2024/11/07/rule-18-learn-the-2025-2028-racing-rules)
- [RYA Youth Sailing Scheme – Start Racing](https://www.rya.org.uk/training/courses/Youth-Sailing-Scheme-Start-Racing-YSSRACE)
- [Llandegfedd – Intermediate Racing Programme](https://llandegfedd.org.uk/docs/Intermediate-Racing-Programme.pdf) · [Advanced](https://llandegfedd.org.uk/docs/Advanced-Racing-Programme.pdf)
- [SailZing – Skills kit (start çizgisi egzersizleri)](https://sailzing.com/wp-content/uploads/2021/05/Skills-kit-sample-X.pdf)
- [HKSSA – Optimist Skipper kursu içeriği](https://sites.google.com/view/hkssa2020/2020-summer-program/optimist-sailing-courses-details)
