/* Senaryo tanımları. Her senaryo:
   id, kategori, başlık, özet, süre, rüzgar, start çizgisi / şamandıralar,
   scripted tekneler (segment listesi), adımlar (zamanlı açıklama), tekne ekleme noktaları.
   Koordinat alanı: 1000 x 680.
*/
(function (global) {
  const S = [];
  /* Gri filo dizisi (kullanıcı 2026-11-22, gerçekçi kalabalık): bir ders teknesinin rotasını zamanda kaydırıp
     arkasına (k > 0) ya da önüne (k < 0) aynı yoldan giden tekneler üretir. İlk segment (orsa) k·gap sn uzar/kısalır,
     başlangıç noktası o kadar geriye/ileriye taşınır. Kurallara göre değil, ders teknesi gibi rotalı; listede tek satır. */
  const DEG = Math.PI / 180;
  // Gri filo: ders teknesinin rotasını yana/öne kaydırılmış başlangıçtan aynen giden kopyalar (offs: [{dx, dy}])
  function fleetCopies(base, offs, from) {
    return offs.map((o, i) => ({ id: String(from + i), name: 'Filo', crowd: true, color: '#b8c7d6', v0: base.v0,
      start: { ...base.start, x: base.start.x + o.dx, y: base.start.y + o.dy }, segs: base.segs.map(sg => ({ ...sg, note: undefined })) }));
  }
  function fleetTrain(base, ks, gap, speed, from) {
    return ks.map((k, i) => {
      const d = k * gap * speed, s0 = base.start;
      const last = base.segs.length - 1;   // öndekiler son ayakta o kadar uzun gider (sahnede durmasınlar)
      const segs = base.segs.map((sg, j) => ({ ...sg, note: undefined, dur: sg.dur + (j === 0 ? k * gap : 0) + (j === last ? Math.max(0, -k * gap) + 2 : 0) }));
      return { id: String(from + i), name: 'Filo', crowd: true, color: '#b8c7d6', v0: base.v0,
        start: { x: s0.x - Math.sin(s0.h * DEG) * d, y: s0.y + Math.cos(s0.h * DEG) * d, h: s0.h }, segs };
    });
  }

  // ---------- A1: Start çizgisi avantajı ----------
  S.push({
    id: 'a1-line-bias',
    category: 'Taktik', topic: 'Start',
    title: 'A1 · Start çizgisi avantajı (line bias)',
    summary: 'Start hattı rüzgara tam dik değilse bir uç rüzgara daha yakındır. O uçtan çıkan tekne, aynı hızla gitse bile önde başlar. Filo da bunu bildiği için avantajlı uca toplanır. Öbür uçtan çıkan tekne hem bu farkı kaybeder, hem de tramola atınca filonun kıçından dolaşmak zorunda kalır.',
    duration: 12,
    baseSpeed: 48,
    wind: 15,                                     // rüzgar KKD'den → hakem botu (sağ) ucu avantajlı
    line: { pin: { x: 300, y: 510 }, boat: { x: 700, y: 510 } },
    startAt: 0,
    rungs: { boat: 'B', from: 1.5 },
    boats: [
      { id: 'A', name: 'Pin ucu', color: '#e4572e',
        start: { x: 336, y: 524, h: 330 },
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 5, turn: 0 },
          { mode: 'heading', h: 100, dur: 4, turn: 1.5, note: 'Filonun kıçından geçiyor' },
          { mode: 'closehauled', tack: 'port', dur: 3, turn: 1.2 }
        ], v0: 48 },
      { id: 'B', name: 'Hakem botu ucu', role: 'dogru', color: '#1f77b4',
        start: { x: 644, y: 524, h: 330 },
        segs: [{ mode: 'closehauled', tack: 'starboard', dur: 12, turn: 0 }], v0: 48 }
    ],
    steps: [
      { t: 0, title: 'Aynı anda start', text: 'A, B ve gri filo aynı anda, aynı hızla start alıyor. Hepsi sancak kontrada orsa gidiyor. Sol üstteki rüzgar kadranına bak: rüzgar biraz sağdan, hakem botunun tarafından esiyor. Bu yüzden filonun çoğu hakem botu ucunda toplandı. Pin ucunda yalnız A var.' },
      { t: 1.5, title: 'Merdiven basamağı', text: 'Kesikli çizgi rüzgara dik duran bir merdiven basamağı gibi. Rüzgara karşı kimin önde olduğunu o gösterir. A\'nın üstündeki yazıya bak: A daha ilk saniyede B\'nin bir buçuk boy gerisinde. İkisi de aynı hızla gidiyor, farkı yalnız çıktıkları uç yaptı.' },
      { t: 5, title: 'A tramola atıyor', text: 'A tramola atıp iskele kontraya geçiyor. İskele kontradaki tekne, sancak kontradaki tekneye yol verir. Buna Kural 10 diyoruz. Önünde bütün filo var. Bu yüzden A burnunu düşürüp hepsinin kıçından geçmek zorunda.' },
      { t: 8.5, title: 'Pis rüzgarda', text: 'Filonun kıçından dolaşırken A yolunu uzatıyor, bir de onların pis rüzgarında kalıp yavaşlıyor. Merdivende her saniye biraz daha geriye düşüyor.' },
      { t: 10.5, title: 'Sonuç', text: 'A artık B\'nin üç boydan fazla gerisinde. Bunun yaklaşık iki boyu hattın avantajlı ucundan geldi. Kalanını A, filonun kıçından dolaşırken ve pis rüzgarda kaybetti. Starttan önce hangi ucun avantajlı olduğunu mutlaka ölç. Nasıl ölçüleceğini bir sonraki derste göreceksin.' }
    ],
    addBoat: { pin: { x: 400, y: 522 }, middle: { x: 500, y: 522 }, committee: { x: 620, y: 522 } },
    // Gerçekçi filo (2026-11-27): avantajlı hakem botu ucunda ön sıra ~48 px aralıkla + ikinci sıra; pin tarafı boş.
    // A iskeleye geçince burnunu düşürüp (100°) hepsinin kıçından geçer (K10), pis rüzgarda ~4 boy geride kalır.
    crowd: [[446, 525], [495, 522], [543, 526], [592, 523], [520, 578], [570, 574], [620, 580]]
      .map(([x, y]) => ({ pos: { x, y }, tack: 'starboard', v0: 48 }))
  });

  // ---------- A1b: Hat avantajını ölçme yöntemleri ----------
  S.push({
    id: 'a1b-measure',
    category: 'Taktik', topic: 'Start',
    title: 'A1b · Hat avantajını ölçmenin 3 yolu',
    summary: 'Starttan önce hangi ucun avantajlı olduğunu ölç. Birinci yol: start hattının ortasında rüzgara baş ver, omuz hizanın önünde kalan uç avantajlıdır. İkinci yol: hat boyunca iki uca da seyret, hangi uca giderken daha orsa gidiyorsan o uç avantajlıdır. Üçüncü yol: pusulayla hattın ve rüzgarın yönünü ölçüp karşılaştır.',
    duration: 24,
    baseSpeed: 48,
    wind: 15,
    line: { pin: { x: 300, y: 400 }, boat: { x: 700, y: 400 } },
    rungs: { boat: 'M', from: 1.5, to: 7.5 },
    readouts: [{ boat: 'M', from: 7.5, to: 19 }],
    boats: [
      { id: 'M', name: 'Ölçüm yapan', color: '#2a9d8f',
        start: { x: 500, y: 404, h: 15 }, v0: 2,
        segs: [
          { mode: 'hold', h: 15, dur: 7.5, speed: 0.02, turn: 0, note: 'Rüzgara karşı duruyor' },
          { mode: 'heading', h: 270, dur: 3.2, turn: 1.2, note: 'Pin\'e doğru' },
          { mode: 'heading', h: 90, dur: 6.3, turn: 1.4, note: 'Hakem botuna doğru' },
          { mode: 'hold', h: 15, dur: 7.0, speed: 0.02, turn: 1.2 }
        ] }
    ],
    steps: [
      { t: 0, title: 'Birinci yol: rüzgara baş ver', text: 'Start hattının tam ortasına gel ve burnunu rüzgara çevirip dur. Sol üstteki rüzgar kadranına bak: rüzgar biraz sağdan geliyor.' },
      { t: 1.5, title: 'Omuz hizana bak', text: 'Kesikli çizgi senin omuz hizan. Bu çizginin önünde kalan uç avantajlıdır. Burada hakem botu çizginin önünde, pin ise geride kaldı. Yani hakem botu ucu avantajlı.' },
      { t: 7.5, title: 'İkinci yol: iki uca seyret', text: 'Şimdi hat boyunca önce bir uca, sonra öbür uca doğru seyret. Her seferinde yelkeninin ne kadar açık olduğuna bak.' },
      { t: 9, title: 'Pin\'e doğru: yelken açık', text: 'Pin\'e giderken yelken iyice açık, çünkü bu yönde rüzgarı yandan, biraz da arkadan alıyorsun. Teknenin yanındaki yazıya bak: rüzgar açısı 105 derece.' },
      { t: 12.5, title: 'Hakem botuna doğru: yelken kapalı', text: 'Hakem botuna giderken yelken daha kapalı, daha orsa gidiyorsun. Rüzgar açısı 75 derece. Hangi uca giderken daha orsa gidiyorsan o uç avantajlıdır. İki açı arasındaki fark ne kadar büyükse avantaj da o kadar büyüktür.' },
      { t: 18, title: 'Üçüncü yol: pusula', text: 'Pusulayla hattın yönünü ölç ve ona dik yönü bul. Burada o yön 0 derece. Rüzgar ise 15 dereceden esiyor, yani hakem botu tarafına 15 derece dönmüş. Rüzgar hangi uca doğru dönmüşse o uç avantajlıdır. Bu start hattı sekiz boy uzunluğunda, burada 15 derece yaklaşık iki boy kazanç demek.' },
      { t: 21, title: 'Pratik', text: 'Üç yolu birlikte kullan. Rüzgar dönebilir, bu yüzden son üç dakikada yeniden ölç. Sonra hangi uçtan çıkacağına karar ver.' }
    ],
    addBoat: { pin: { x: 380, y: 520 }, middle: { x: 520, y: 560 }, committee: { x: 660, y: 520 } }
  });

  // ---------- A2: Zamanlama ve hızlanma ----------
  S.push({
    id: 'a2-timing',
    category: 'Taktik', topic: 'Start',
    title: 'A2 · Zamanlama: bekle, doğru anda doldur',
    summary: 'Optimist start hattının bir iki boy gerisinde rüzgara baş verip bekler. Ne zaman dolduracağın hattan ne kadar uzakta olduğuna bağlıdır: yakınsan geç, uzaksan erken doldurursun. Erken dolduran ya da hatta çok yakın bekleyen erken çıkar, geç dolduran start hattını yavaş geçer.',
    duration: 27,
    baseSpeed: 40,
    goBefore: 4.0,
    wind: 0,
    line: { pin: { x: 250, y: 420 }, boat: { x: 750, y: 420 } },
    startAt: 20,
    committeeLabel: 'upright',
    rungs: { boat: 'D', from: 20.5 },
    boats: [
      { id: 'D', name: 'Doğru zamanlama', role: 'dogru', color: '#2a9d8f',
        start: { x: 700, y: 600.0, h: 290 }, v0: 25,
        segs: [
          { mode: 'heading', h: 290, dur: 4, speed: 0.5, turn: 0 },
          { mode: 'hold', h: 340, dur: 12.0, speed: 0.03, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', dur: 11.0, turn: 0.8 }
        ] },
      { id: 'E', name: 'Erken', role: 'hata', color: '#e76f51',
        start: { x: 455, y: 482.0, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 16.0, speed: 0.03, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5.0, turn: 0.8 },
          { mode: 'hold', h: 0, dur: 1.5, speed: 0.05, turn: 0.8, note: 'Erken çıktı' },
          { mode: 'heading', h: 180, dur: 3.6, turn: 1.2, note: 'Geri dönüyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 3, turn: 1.2 }
        ] },
      { id: 'G', name: 'Geç dolduran', role: 'hata', color: '#c77dff',
        start: { x: 335, y: 495.0, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 18.0, speed: 0.03, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 9.0, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 0.6, ang: 75 },
    crowd: [
      { slot: 0.215, back: 20, drift: 0.3 }, { slot: 0.455, back: 22 }, { slot: 0.70, back: 18 }, { slot: 0.79, back: 24 },
      { slot: 0.17, row: 1, back: 20, drift: 0 },
      { slot: 0.89, back: 22 },
      { slot: 0.86, row: 1, wait: { x: 862, y: 495, h: 355, until: 11, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 20 saniye', text: 'Gri tekneler start hattının bir boy kadar gerisinde bekliyor. Burunları rüzgarda, yelkenleri boş. Aralarındaki boşluklar çok önemli, çünkü hızlanacağın yer orası. Yeşil D de yerine geliyor.' },
      { t: 4, title: 'Yerini al, rüzgara baş ver', text: 'D, start hattının bir boy kadar gerisinde durdu, yelkeni boş. Altındaki boşluğu koru. Biri altına sokulmaya çalışırsa burnunu biraz düşürüp boşluğu kapat.' },
      { t: 11, title: 'Ne zaman doldurmalı?', text: 'Doldurma anı, start hattından ne kadar uzakta olduğuna bağlı. Optimist durduğu yerden birkaç saniyede hızlanır ve bu sürede bir boydan fazla yol alır. Start hattına ne kadar yakınsan o kadar geç doldurursun.' },
      { t: 16.0, title: '4 saniye kala doldur', text: 'D yelkenini dolduruyor ve burnunu biraz düşürüp hızlanıyor. Turuncu E de neredeyse aynı anda dolduruyor, ama E start hattına biraz daha yakın bekliyordu.' },
      { t: 19, title: 'E\'nin burnu çizgiyi geçti', text: 'Start işaretinden önce E\'nin burnu start hattını geçti. Teknenin herhangi bir parçası çizginin önündeyse erken çıkmış olursun. Erken çıkan geri dönüp start hattının gerisinden yeniden çıkmak zorunda.' },
      { t: 20, title: 'Start', text: 'D start işaretinde tam start hattında ve hızlanmış. E geri dönmek zorunda kalıp çok zaman kaybedecek. Mor G ise start\'a 2 saniye kala doldurduğu için hâlâ yavaş ve geride.' },
      { t: 24, title: 'Sonuç', text: 'Start hattının bir iki boy gerisinde bekle, altında boşluk tut. Ne zaman dolduracağını hattan uzaklığına göre seç. Antrenmanda ölç: durduğun yerden doldurup bir boyu kaç saniyede alıyorsun? Bunu bir sonraki derste göreceksin.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 390, y: 640 }, committee: { x: 720, y: 580 } },
    expectEarly: ['E'],
    startSlots: { pin: [0.28], middle: [0.54], committee: [0.86] }
  });

  // ---------- Hızlanma mesafesi: bir boyu kaç saniyede alırsın? (kullanıcı 2026-12-17 start listesi 7) ----------
  // Süreler motordan ölçüldü (baş, durduğu yerden çizgiye): 1 boy 3,0 sn · 2 boy 4,8 sn · 3 boy 6,6 sn.
  S.push({
    id: 'st7-accel',
    category: 'Taktik', topic: 'Start',
    title: 'Hızlanma: bir boyu kaç saniyede alırsın?',
    summary: 'Durduğun yerden yelkeni doldurunca tekne hemen tam hıza çıkmaz. Start hattından ne kadar uzaktaysan o kadar erken doldurman gerekir. Orta rüzgarda bir Optimist bir boyu yaklaşık 3, iki boyu 5, üç boyu 7 saniyede alır. Yanındakine bakıp onunla aynı anda doldurma, kendi mesafeni bil.',
    duration: 23,
    baseSpeed: 40, tau: 1.0,
    wind: 0,
    line: { pin: { x: 200, y: 420 }, boat: { x: 870, y: 420 } },
    startAt: 18,
    committeeLabel: 'upright',
    rungs: { boat: 'A', from: 18.3 },
    boats: [
      { id: 'H', name: '3 boy geride, geç dolduran', role: 'hata',
        start: { x: 400, y: 610, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 15, speed: 0.03, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 8, turn: 0.8, note: 'Doldur: 3 sn kala' }
        ] },
      { id: 'A', name: '1 boy geride', role: 'dogru',
        start: { x: 530, y: 504, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 15, speed: 0.03, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 8, turn: 0.8, note: 'Doldur: 3 sn kala' }
        ] },
      { id: 'B', name: '2 boy geride', role: 'dogru',
        start: { x: 660, y: 556, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 13.05, speed: 0.03, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 0.8, note: 'Doldur: 5 sn kala' }
        ] },
      { id: 'C', name: '3 boy geride', role: 'dogru',
        start: { x: 790, y: 610, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 11.05, speed: 0.03, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 12, turn: 0.8, note: 'Doldur: 7 sn kala' }
        ] }
    ],
    steps: [
      { t: 0, title: 'Antrenman: hızlanmayı ölç', text: 'Dört tekne start hattının gerisinde rüzgara baş vermiş bekliyor. A bir boy, B iki boy, C üç boy geride. Kırmızı H de üç boy geride. Hepsi start işaretinde start hattında olmak istiyor.' },
      { t: 6, title: 'Tekne hemen hızlanmaz', text: 'Yelkeni doldurunca tekne önce yavaş yavaş hızlanır, tam hıza birkaç saniyede çıkar. Bu yüzden start hattından ne kadar uzaktaysan, o kadar erken doldurman gerekir.' },
      { t: 11, title: 'C: 7 saniye kala', text: 'Saate bak. C üç boy geride, bu yüzden yelkenini start\'a 7 saniye kala dolduruyor.' },
      { t: 13, title: 'B: 5 saniye kala', text: 'B iki boy geride, o da start\'a 5 saniye kala dolduruyor.' },
      { t: 15, title: 'A ve H: 3 saniye kala', text: 'A bir boy geride, ona 3 saniye yeter. H ise yanındaki A\'ya bakıp onunla aynı anda dolduruyor. Ama H üç boy geride.' },
      { t: 18, title: 'Start', text: 'A, B ve C start işaretinde start hattında. H ise iki boy kadar geride ve henüz tam hıza çıkmadı. Yanındakine bakıp doldurmak yerine kendi mesafeni bilmeliydi.' },
      { t: 20.5, title: 'Kendi tekneni ölç', text: 'Bu sayılar orta rüzgarda bir Optimist için yaklaşık değerler. Hafif havada daha uzun sürer. Antrenmanda bir şamandıranın yanında dur, yelkeni doldur ve bir, iki, üç boyu kaç saniyede aldığını say.' }
    ],
    addBoat: { pin: { x: 300, y: 600 }, middle: { x: 500, y: 620 }, committee: { x: 700, y: 610 } },
    startSlots: { pin: [0.15], middle: [0.5], committee: [0.85] }
  });

  // ---------- A3: Pin ucu avantajlı ----------
  S.push({
    id: 'a3-pin-favored',
    category: 'Taktik', topic: 'Start',
    title: 'Pin ucu avantajlı: layline\'ın üstünden pin\'e yetiş',
    summary: 'Rüzgar sola dönmüş ve pin ucu hakem botundan yaklaşık beş boy önde. Filonun çoğu pin tarafında. Yeşil P1 pin layline\'ının üstünde bekler ve start\'ta pin\'in hemen yanından çıkar. Turuncu P2 layline\'ın altında kalır, pin\'e yetişemez ve geri dolaşmak zorunda kalır. Mavi P3 pin\'den üç boy sağda, riskten uzak çıkar ve P1\'e göre yaklaşık bir boy geride kalır.',
    duration: 34,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17)
    goBefore: 4.0,
    wind: 335,
    line: { pin: { x: 420, y: 420 }, boat: { x: 920, y: 420 } },
    startAt: 22,
    rungs: { boat: 'P1', from: 22.5 },
    laylines: [{ x: 420, y: 420, tack: 'starboard', len: 400, from: 3, to: 23, label: 'Pin layline\'ı: altında kalan pin\'e yetişemez' }],
    boats: [
      { id: 'P1', name: 'Layline üstünde, pin\'de', role: 'dogru', color: '#2a9d8f',
        start: { x: 560, y: 472, h: 310 }, v0: 0,
        segs: [
          { mode: 'hold', h: 310, dur: 18.8, speed: 0.004, turn: 0.6, note: 'Layline\'ın üstünde bekliyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 16, turn: 0.8 }
        ] },
      { id: 'P2', name: 'Layline altında kalan', role: 'hata', color: '#e76f51',
        start: { x: 590, y: 528, h: 310 }, v0: 0,
        segs: [
          { mode: 'hold', h: 310, dur: 16, speed: 0.004, turn: 0.6, note: 'Layline\'ın altında kalmış' },
          { mode: 'closehauled', tack: 'starboard', dur: 4.5, turn: 0.8, note: 'Pin\'e yetişemiyor!' },
          { mode: 'heading', h: 330, dur: 2.0, speed: 0.4, turn: 1.0, note: 'Sıkıştı: pin\'in altında' },
          { mode: 'hold', h: 330, dur: 3.5, speed: 0.004, turn: 1.0, note: 'Filonun geçmesini bekliyor' },
          { mode: 'heading', h: 230, dur: 1.2, speed: 0.5, turn: 1.0, note: 'Kavança: geri dönüyor' },
          { mode: 'heading', h: 150, dur: 1.4, speed: 0.6, turn: 1.0 },
          { mode: 'heading', h: 95, dur: 1.6, speed: 0.7, turn: 1.0 },
          { mode: 'closehauled', tack: 'port', dur: 8, turn: 1.0, note: 'Herkesin arkasından start' }
        ] },
      { id: 'P3', name: 'Pin\'den üç boy sağda', role: 'dogru', color: '#1f77b4',
        start: { x: 700, y: 468, h: 310 }, v0: 0,
        segs: [
          { mode: 'hold', h: 310, dur: 18, speed: 0.004, turn: 0.6 },
          { mode: 'closehauled', tack: 'starboard', dur: 18, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 0.4, ang: 75 },
    crowd: [
      { slot: 0.185, back: 4 }, { slot: 0.47 }, { slot: 0.575, back: 6 }, { slot: 0.68 }, { slot: 0.86, back: 8 }
    ],
    steps: [
      { t: 0, title: 'Pin ucu avantajlı', text: 'Rüzgar sola dönmüş ve pin\'in tarafından geliyor. Pin ucu hakem botundan yaklaşık beş boy önde. Bu yüzden herkes pin\'e yakın başlamak istiyor. Start\'a 22 saniye var.' },
      { t: 3, title: 'Pin layline\'ı', text: 'Mavi kesikli çizgi pin\'in layline\'ı. Bu çizginin üstündeki tekne orsa giderek pin\'e yetişir. Altında kalan yetişemez. Yeşil P1 çizginin hemen üstünde, turuncu P2 ise altında.' },
      { t: 7, title: 'Beklerken kayma', text: 'Yelken boş beklerken tekne yavaş yavaş aşağı kayar. Pin\'e yakın bekliyorsan layline\'ı sık sık kontrol et. Kaydıysan erken düzelt, son saniyeye bırakma.' },
      { t: 11, title: 'P3 riski almıyor', text: 'Mavi P3 pin\'den üç boy sağda bekliyor. Orada kalabalık daha az ve layline derdi yok. Bunun bedeli küçük: P1\'e göre yaklaşık bir boy geride çıkacak.' },
      { t: 16, title: 'P2 doldurdu ama yetişemeyecek', text: 'P2 yelkenini erken dolduruyor ama layline\'ın altında olduğu için burnu pin\'in soluna düşüyor. Pin\'in dışından geçmek start sayılmaz.' },
      { t: 18, title: '4 saniye kala doldur', text: 'P1 yelkenini dolduruyor. Layline\'ın üstünde olduğu için pin\'i rahatça geçecek. P3 ve filo da aynı anda hızlanıyor.' },
      { t: 20.5, title: 'P2 sıkıştı', text: 'P2 pin\'i dönmek için orsalıyor ama hızı bitiyor. Pin\'e değerse bir tur ceza atar, bu Kural 31. Çıkış yolu yok, geri dolaşmak zorunda.' },
      { t: 22, title: 'START: P1 pin\'de', text: 'P1 start anında pin\'in hemen yanında ve tam hızda. Avantajlı uçta, temiz havada ve altında kimse yok. P3 bir boy kadar geride ama o da temiz çıktı.' },
      { t: 26.5, title: 'P2 herkesin arkasından', text: 'P2 filonun geçmesini bekledi. Şimdi kavança atıp geri dönüyor. İskele kontrada, herkesin arkasından start hattını geçecek. Yaklaşık 10 saniye kaybetti, pin\'e sıkışmanın bedeli bu.' },
      { t: 33, title: 'Özet', text: 'Pin avantajlıysa layline\'ın biraz üstünde bekle ve kaydıkça düzelt. Altına düştüysen erken vazgeç. Emin değilsen pin\'den iki üç boy sağda start al. Yaklaşık bir boy kaybedersin ama riskin olmaz.' }
    ],
    addBoat: { pin: { x: 400, y: 590 }, middle: { x: 560, y: 600 }, committee: { x: 660, y: 590 } },
    startSlots: { pin: [0.2], middle: [0.4], committee: [0.6] },
    expectOutside: ['P2']
  });

  // ---------- A4: Hakem botu ucu avantajlı ----------
  S.push({
    id: 'a4-committee-favored',
    category: 'Taktik', topic: 'Start',
    title: 'Hakem botu ucu avantajlıysa: layline, barging ve güvenli yer',
    summary: 'Hakem botu ucu avantajlıysa herkes oraya ister. Oraya ancak hakem botunun layline\'ından, rüzgaraltından gelerek girilir. Yukarıdan araya sokulmaya barging denir ve hak vermez. Rüzgaraltındaki tekne orsalayıp kapıyı kapatabilir. Mavi C ise kavgaya girmez, biraz aşağıda temiz havada çıkar.',
    duration: 18,
    baseSpeed: 40,
    tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 15,
    line: { pin: { x: 240, y: 400 }, boat: { x: 640, y: 400 } },
    startAt: 7.5,
    rungs: { boat: 'L', from: 9 },
    laylines: [{ x: 612, y: 400, tack: 'starboard', len: 330, from: 1, label: 'Hakem botu layline\'ı' }],
    boats: [
      { id: 'L', name: 'Rüzgaraltı · layline\'da', role: 'hak', color: '#2a9d8f',
        start: { x: 706, y: 612, h: 330 }, v0: 40,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 2.5, turn: 0 },
          { mode: 'hold', h: 355, dur: 1.95, speed: 0.15, turn: 0.8, note: 'Orsalıyor: yer yok!' },
          { mode: 'closehauled', tack: 'starboard', dur: 13.55, turn: 1.0 }
        ] },
      { id: 'W', name: 'Rüzgarüstü · barging', role: 'hata', color: '#e76f51',
        start: { x: 841, y: 545, h: 285 }, v0: 46,
        segs: [
          { mode: 'heading', h: 285, dur: 2.5, turn: 0, note: 'Barging' },
          { mode: 'heading', h: 240, dur: 2.2, turn: 1.0, note: 'Yol veriyor · K11' },
          { mode: 'closehauled', tack: 'starboard', dur: 13.3, turn: 1.2 }
        ] },
      { id: 'C', name: '4 boy aşağıda, güvenli', role: 'dogru', color: '#1f77b4',
        start: { x: 455, y: 462, h: 340 }, v0: 2,
        segs: [
          { mode: 'hold', h: 340, dur: 5.85, speed: 0.05, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 12.3, turn: 0.8 }
        ] }
    ],
    steps: [
      { t: 0, title: 'Hakem botu ucu avantajlı', text: 'Rüzgar hakem botu tarafından geliyor ve hakem botu ucu yaklaşık iki boy önde. Herkes hakem botunun hemen yanından çıkmak istiyor ama orada tek kişilik yer var.' },
      { t: 1, title: 'Layline ve güvenli yer', text: 'Mavi çizgi hakem botuna giden layline. Yeşil L tam bu çizgide aşağıdan geliyor, o yüzden o yer onun. Mavi C ise hakem botundan dört boy aşağıda, kavganın dışında ve temiz havada bekliyor.' },
      { t: 2.2, title: 'W araya sokulmaya çalışıyor', text: 'Turuncu W yukarıdan hızla gelip L ile hakem botunun arasına girmek istiyor. Buna barging denir. Aynı kontrada yan yana iki tekneden yukarıdaki yol verir, bu Kural 11. Hakem botunda içerideki tekneye yer verme kuralı start\'ta geçerli değil, yani W yer isteyemez.' },
      { t: 2.6, title: 'L kapıyı kapatıyor', text: 'L orsalıyor ve yer yok diye bağırıyor. W\'nin girecek yeri kalmıyor. W hakem botuna değerse bir tur ceza atar, bu Kural 31.' },
      { t: 3.9, title: 'W arkadan geçmek zorunda', text: 'W\'nin tek çaresi sert bordalayıp L\'nin arkasından geçmek. Bu yüzden daha aşağıdan ve geç start alacak, pis havada kalacak.' },
      { t: 7.5, title: 'START', text: 'L hakem botunun yanından, avantajlı uçtan ve tam hızda çıkıyor. C dört boy aşağıda ama temiz havada. W ise geride kaldı.' },
      { t: 10, title: 'Kim önde?', text: 'Merdivene bak. L önde, C biraz geride ama kavga etmeden temiz çıktı. En kötüsü W, hem geride hem de L\'nin pis havasında.' },
      { t: 14, title: 'Sonuç', text: 'Hakem botu ucunu istiyorsan layline\'a erken gel ve altındaki boşluğu koru. Ya da birkaç boy aşağıda güvenli bir yer seç. Yukarıdan araya sokulma, çünkü kapı kapanır ve değersen ceza senin olur.' }
    ],
    addBoat: { pin: { x: 300, y: 600 }, middle: { x: 420, y: 660 }, committee: { x: 760, y: 640 } },
    startSlots: { pin: [0.12], middle: [0.3], committee: [0.62] },
    crowdLife: { gap: 38 },
    // Gerçekçi filo (2026-11-27): hakem botu tarafında L'nin yanına iki tekne, pin tarafında 2+2; ikinci sıra hakem botu
    // tarafına konmaz (W'nin bordalayıp L'nin kıçından geçtiği yol).
    crowd: [
      { slot: 0.665, drift: 0 }, { slot: 0.785, back: 4, drift: 0 }, { slot: 0.31, back: 6 }, { slot: 0.18 },
      { slot: 0.25, row: 1 }, { slot: 0.12, row: 1, back: 6 }
    ]
  });

  // ---------- Start 27: start bayrakları (2026-12-17 gerçek zamanla yeniden) ----------
  S.push({
    id: 'a12-flags',
    category: 'Taktik', topic: 'Start',
    title: 'Start bayrakları: P, I, U, siyah',
    summary: 'Hazırlık bayrağı, erken çıkarsan ne olacağını söyler. P bayrağında geri dönüp hattı yeniden geçersin. I bayrağında hattın bir ucunun dışından dolaşıp dönersin. U bayrağında son dakikada hattı geçen tekne yarıştan çıkar. Siyah bayrakta da çıkar, start tekrarlansa bile o yarışa giremez. Turuncu F son dakikada burnunu hattın önüne çıkarır. Yeşil T yarım boy geride bekler ve temiz çıkar.',
    duration: 75,
    baseSpeed: 40, tau: 1.0,
    prepFlag: 'U',
    flagDownAt: 6,            // start'a 1 dakika kala bayrak iner
    wind: 0,
    line: { pin: { x: 250, y: 440 }, boat: { x: 750, y: 440 } },
    startAt: 66,
    committeeLabel: 'right',
    boats: [
      { id: 'F', name: 'Burnu hattı geçen', role: 'hata', color: '#e76f51',
        start: { x: 520, y: 498, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 18, speed: 0.004, turn: 0 },
          { mode: 'hold', h: 350, dur: 9, speed: 0.12, turn: 1.0, note: 'Start hattına fazla yaklaşıyor' },
          { mode: 'hold', h: 350, dur: 3, speed: 0.004, turn: 0, note: 'Burun hattın önünde!' },
          { mode: 'back', h: 350, dur: 5, speed: 0.12, note: 'Yelken ters: geri gidiyor' },
          { mode: 'hold', h: 345, dur: 29.2, speed: 0.004, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', dur: 10.8, turn: 0.8 }
        ] },
      { id: 'T', name: 'Yarım boy geride', role: 'dogru', color: '#2a9d8f',
        start: { x: 430, y: 509, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 63.3, speed: 0.004, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 11.7, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 0.3, ang: 75 },
    crowd: [{ slot: 0.08, back: 22 }, { slot: 0.18, back: 22 }, { slot: 0.66, back: 22 }, { slot: 0.76, back: 22 }, { slot: 0.86, back: 22 },
      { slot: 0.12, row: 1, back: 10 }, { slot: 0.72, row: 1, back: 10 }],
    steps: [
      { t: 0, title: 'Start\'a 66 saniye: U bayrağı', text: 'Hakem botunda hazırlık bayrağı olarak U bayrağı var. Bu bayrak, erken çıkarsan ne olacağını söyler. Sağ üstteki saat gerçek zamanı gösteriyor.' },
      { t: 6, title: '1 dakika: bayrak indi', text: 'Hazırlık bayrağı indi. U bayrağı kuralı şimdi başladı. Bundan sonra teknen start hattını geçerse yarıştan çıkarsın. Yani sadece son saniye değil, son dakikanın tamamı önemli.' },
      { t: 12, title: 'Dört bayrak', text: 'P bayrağında erken çıkarsan geri dönüp hattı yeniden geçersin, ceza yok. I bayrağında son dakikada hattı geçersen, hattın bir ucunun dışından dolaşıp dönersin. U bayrağında yarıştan çıkarsın. Siyah bayrakta da çıkarsın, start tekrarlansa bile o yarışa giremezsin.' },
      { t: 19, title: 'Turuncu start hattına yaklaşıyor', text: 'Turuncu F start hattına fazla yaklaşıyor. Rüzgar ve dalga tekneyi öne iter. Yarım boy birkaç saniyede gider.' },
      { t: 25.5, title: 'Burun hattın önünde', text: 'F\'nin burnu hattın önüne geçti. U bayrağında bu tekne yarıştan çıktı, hakem not aldı. Geri dönmek onu kurtarmaz. Sadece start tekrarlanırsa kurtulur.' },
      { t: 30, title: 'Geri gidiyor', text: 'F yelkenini ters basıp geri gidiyor. Geri giden tekne herkese yol verir, bu Kural 21. P bayrağı olsaydı bu hamle yeterdi. U ve siyah bayrakta artık çok geç.' },
      { t: 40, title: 'Yeşil: yarım boy geride', text: 'Yeşil T de hattın dibinde ama burnu hattın yarım boy gerisinde. Hattı görmek için pin ile hakem botunu bir hizaya getir. Emin değilsen yarım boy geride dur.' },
      { t: 63, title: '3 saniye kala doldur', text: 'T yelkenini dolduruyor. Yarım boy geride olduğu için 3 saniyede hattına varır.' },
      { t: 66, title: 'START', text: 'T temiz çıkıyor. F de çıkıyor ama yarıştan çıkarılmış sayılacak. Bayrağa bak, kuralı bil. U ve siyah bayrakta son dakika boyunca burnunu hattan uzak tut.' }
    ],
    addBoat: { pin: { x: 290, y: 560 }, middle: { x: 500, y: 560 }, committee: { x: 720, y: 560 } },
    startSlots: { pin: [0.4], middle: [0.5], committee: [0.9] },
    expectEarly: ['F']
  });

  // ---------- A9: start sonrası ilk 2 dakika — pis havadan tramolayla çık ----------
  S.push({
    id: 'a9-clear-air-tack',
    category: 'Taktik', topic: 'Start sonrası',
    title: 'Start sonrası pis havadasın: omzuna bak, tramolayla çık',
    summary: 'Start\'tan sonra ikinci sırada, öndeki teknenin hemen arkasında ve altında kaldıysan onun pis rüzgarındasın. Hızın düşer ve her saniye geri kalırsın. Yeşil X bunu hemen fark eder, omzunun üstünden bakar ve sağ taraf boşken tramola atar. İskele kontrada sancak teknelerin arkasından geçer, bu Kural 10. Sonra temiz havada hızlanır. Turuncu Y aynı yerde inatla devam eder ve gölgede kalır.',
    duration: 28.3,
    baseSpeed: 28, tau: 1.0,
    windKn: 6,
    wind: 0,
    line: { pin: { x: 320, y: 520 }, boat: { x: 920, y: 520 } },
    startAt: 5,
    goBefore: 4,
    committeeLabel: 'upright',
    shadowLen: 150,   // kalabalık filonun bozduğu hava ~3 boy uzanır (varsayılan koni 1,5 boy)
    rungs: { boat: 'X', from: 20 },
    boats: [
      { id: 'X', name: 'Tramola: temiz hava', role: 'dogru', color: '#2a9d8f',
        start: { x: 711, y: 644, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 1, speed: 0.015, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5.5, turn: 1.0, note: 'İkinci sırada: pis rüzgar' },
          { mode: 'closehauled', tack: 'port', dur: 10, turn: 1.2, note: 'Sağ boş: tramola, kıçlardan geç' },
          { mode: 'closehauled', tack: 'starboard', dur: 11.8, turn: 1.2, note: 'Temiz havada' }
        ] },
      { id: 'Y', name: 'Pis havada devam', role: 'hata', color: '#e76f51',
        start: { x: 549, y: 638, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 1, speed: 0.015, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 27.3, turn: 1.0, note: 'HATA: gölgede devam' }
        ] }
    ],
    crowdLife: { gap: 38 },
    crowd: [
      { slot: 0.07, back: 24 }, { slot: 0.16, back: 24 }, { slot: 0.25, back: 34 }, { slot: 0.34, back: 24 }, { slot: 0.43, back: 24 },
      { slot: 0.52, back: 30 }, { slot: 0.61, back: 24 }, { slot: 0.70, back: 24 }, { slot: 0.79, back: 24 }, { slot: 0.88, back: 24 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 5 saniye', text: 'Hafif rüzgar var. Filo yelkenlerini doldurup hızlanıyor. Yeşil X ve turuncu Y ikinci sırada. İkisi de öndeki teknenin hemen arkasında.' },
      { t: 5, title: 'START: ikinci sıradasın', text: 'Herkes sancak kontrada orsa çıkıyor. Öndeki yelkenler arkalarına bozuk hava bırakır, buna pis hava diyoruz. Koyu gölgeler bunu gösteriyor. X ile Y bu gölgenin içinde ve yavaşlıyor.' },
      { t: 6.5, title: 'X omzunun üstünden bakıyor', text: 'X hemen karar veriyor. Sağında, yukarıda tekne var mı? Sağ taraf boş, X tramola atıyor. İskele kontrada sancak teknelere yol verip arkalarından geçecek. Bu Kural 10.' },
      { t: 10, title: 'Tramola: arkalardan geç', text: 'X kimseyi rahatsız etmeden sağdaki teknelerin arkasından geçiyor. Filonun sağına çıkınca temiz havaya kavuşacak.' },
      { t: 16.5, title: 'X sancağa dönüyor', text: 'X filonun sağında, temiz havada yeniden sancağa döndü. Artık kimse onun havasını kesmiyor.' },
      { t: 20, title: 'Kim önde?', text: 'Kesikli çizgi merdiven basamağı gibi kimin önde olduğunu gösteriyor. X tam hızda gidiyor. Y ise hâlâ gölgede. X tramolada kaybettiğini geri aldı ve fark her saniye büyüyor.' },
      { t: 26, title: 'Özet', text: 'Start\'tan sonra ilk iş hızına bakmak. Yanındakilerden yavaşsan pis havadasın. Önce omzuna bak. Yer varsa tramola at ve arkalardan geç. Gölgede kalmak çok kaybettirir.' }
    ],
    addBoat: { pin: { x: 400, y: 600 }, middle: { x: 660, y: 600 }, committee: { x: 880, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.8] }
  });

  // ---------- A9b: tramola yolu kapalıysa bordala, hızlan; sıkıştırma ----------
  S.push({
    id: 'a9b-foot-out',
    category: 'Taktik', topic: 'Start sonrası',
    title: 'Tramola yolun kapalı: bordala, boşluğa çık',
    summary: 'Pis havadasın ama hemen sağında, yukarıda bir tekne var. Tramola atarsan ona çarparsın. Çıkış aşağıda: burnunu biraz düşür, yelkeni biraz kaçır, hızlan ve öndeki iki tekne arasındaki boşluğa kay. Boşlukta yeniden orsa git. Yeşil S bunu yapar. Turuncu H gölgeden orsalayarak çıkmaya çalışır. Tekne yavaşlar, gölgede daha uzun kalır ve geride kalır.',
    duration: 28,
    baseSpeed: 28, tau: 1.0,
    windKn: 6,
    wind: 0,
    line: { pin: { x: 280, y: 520 }, boat: { x: 880, y: 520 } },
    startAt: 5,
    goBefore: 4,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 16 },
    gaps: { from: 0, to: 5.5, items: [
      { a: 2, b: 3, label: 'Boşluk', color: '#34d399' },
      { a: 4, b: 5, label: 'Boşluk', color: '#34d399' }
    ] },
    boats: [
      { id: 'S', name: 'Bordala, boşluğa kay', role: 'dogru', color: '#2a9d8f',
        start: { x: 671, y: 644, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 1, speed: 0.015, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5, turn: 1.0, note: 'Pis hava, sağında tekne: tramola yok' },
          { mode: 'heading', h: 290, dur: 5, turn: 1.0, speed: 1.15, note: 'Bordala, hızlan: boşluğa' },
          { mode: 'closehauled', tack: 'starboard', dur: 17, turn: 1.4, note: 'Boşlukta, temiz havada' }
        ] },
      { id: 'H', name: 'Orsalayıp sıkıştırıyor', role: 'hata', color: '#e76f51',
        start: { x: 833, y: 644, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 1, speed: 0.015, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', angle: 36, dur: 12, turn: 1.0, note: 'HATA: orsalıyor, hız yok' },
          { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 1.0, note: 'Geride kaldı' }
        ] },
      // rüzgarüstündeki komşular (gri filo): tramola yolunu kapatırlar
      { id: '10', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 725, y: 652, h: 340 }, v0: 0,
        segs: [{ mode: 'hold', h: 340, dur: 1, speed: 0.015, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 27, turn: 1.0 }] },
      { id: '11', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 925, y: 660, h: 340 }, v0: 0,
        segs: [{ mode: 'hold', h: 340, dur: 1, speed: 0.015, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 27, turn: 1.0 }] }
    ],
    crowdLife: { gap: 38 },
    crowd: [
      { slot: 0.16, back: 24 }, { slot: 0.25, back: 24 }, { slot: 0.34, back: 24 },
      { slot: 0.52, back: 24 }, { slot: 0.61, back: 24 }, { slot: 0.79, back: 24 }, { slot: 0.88, back: 24 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 5 saniye', text: 'Hafif rüzgar var. Yeşil S ve turuncu H ikinci sırada, öndeki teknenin hemen arkasındalar. İkisinin de sağında, yukarısında bir tekne var. Ön sırada yeşil işaretli iki boşluk var.' },
      { t: 5, title: 'START: gölgedesin', text: 'Filo sancak kontrada çıkıyor. S ile H öndeki teknenin pis havasında kaldı ve yavaşlıyor. Pis hava öndeki teknenin iki üç boy arkasına kadar uzanır.' },
      { t: 6, title: 'Tramola yolu kapalı', text: 'Tramola atsalar sağdaki tekneye çarparlar. Tramola atan tekne herkese yol verir, bu Kural 13. O zaman çıkış yolu aşağıda, rüzgaraltında.' },
      { t: 7, title: 'S bordalıyor', text: 'S burnunu biraz düşürüp yelkenini biraz kaçırıyor. Hızlanıyor ve aşağıdaki boşluğa kayıyor. Soldaki tekneden uzak duruyor, çünkü yukarıdaki tekne S. Yukarıdaki tekne yol verir, bu Kural 11.' },
      { t: 10, title: 'S boşlukta orsaya döndü', text: 'S boşluğa yerleşti. Önü ve yukarısı açık. Şimdi temiz havada tam hızla gidiyor.' },
      { t: 12.5, title: 'H sıkıştırıyor', text: 'H gölgeden orsalayarak çıkmaya çalışıyor. Ama yelkeni boşalıyor ve tekne yavaşlıyor. Öndeki tekne de uzaklaştığı için gölgeden çıkamıyor.' },
      { t: 17, title: 'Kim önde?', text: 'Kesikli çizgi merdiven basamağı gibi kimin önde olduğunu gösteriyor. S filoyla aynı hızda gidiyor. H hem sıkıştırdığı hem de gölgede kaldığı için geride.' },
      { t: 24, title: 'Özet', text: 'Pis havadaysan ve tramola atamıyorsan aşağıya bak. Boşluk varsa bordala, hızlan ve boşlukta orsaya dön. Gölgeden orsalayarak çıkmaya çalışma. Sıkıştıran tekne yavaşlar ve gölgede kalır.' }
    ],
    addBoat: { pin: { x: 400, y: 640 }, middle: { x: 580, y: 650 }, committee: { x: 880, y: 650 } },
    startSlots: { pin: [0.1], middle: [0.4], committee: [0.67] }
  });

  // ---------- İA1: Pin'in dışında bekleyip apaz gel, grubun altına tramola ----------
  S.push({
    id: 'ia1-port-approach-pin',
    category: 'İleri Taktik', topic: 'Start · Pin',
    title: 'İA1 · Pin\'in dışında bekle, apaz gel, grubun en altına tramola',
    summary: 'Pin avantajlıysa pin grubu erken oluşur. Yeşil X kalabalığın dışında, pin\'in solunda bekler. Start\'a 26 saniye kala apaz gelir ve grubun en alttaki teknesinin altındaki boşluğa tramola atar. Tek şart: tramola attığın yer pin layline\'ının üstünde olmalı. Turuncu Z layline\'ın altında tramola atar ve pin\'e yetişemez. Mor Y çok geç gelir ve boşluk bulamaz.',
    duration: 50.6,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17)
    goBefore: 4.0,
    wind: 350,
    line: { pin: { x: 250, y: 440 }, boat: { x: 750, y: 440 } },
    startAt: 40,
    rungs: { boat: 'X', from: 41.5 },
    committeeLabel: 'upright',
    laylines: [{ x: 250, y: 440, tack: 'starboard', len: 330, from: 0, label: 'Pin layline\'ı: tramola bu çizginin üstünde' }],
    boats: [
      { id: 'X', name: 'Apaz gel, layline üstünde tramola', role: 'dogru', color: '#2a9d8f',
        start: { x: 205, y: 594, h: 15 }, v0: 2,
        segs: [
          { mode: 'hold', h: 15, dur: 14, speed: 0.05, turn: 0, note: 'Pin\'in solunda bekliyor' },
          { mode: 'heading', h: 92, dur: 5.2, turn: 1.0, note: 'Apaz: hattın altından grubun dibine' },
          { mode: 'hold', h: 325, dur: 16.8, speed: 0.03, turn: 1.3, note: 'Tramola: layline üstü, boşluk benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 14.9, turn: 0.8 }
        ] },
      { id: 'Z', name: 'Layline altında tramola', role: 'hata', color: '#e76f51',
        start: { x: 140, y: 648, h: 15 }, v0: 2,
        segs: [
          { mode: 'hold', h: 15, dur: 14.6, speed: 0.05, turn: 0 },
          { mode: 'heading', h: 92, dur: 4.6, turn: 1.0, note: 'Apaz ile geliyor' },
          { mode: 'hold', h: 325, dur: 18.3, speed: 0.05, turn: 1.3, note: 'HATA: layline\'ın altında tramola' },
          { mode: 'closehauled', tack: 'starboard', dur: 1.8, turn: 0.8, note: 'HATA: pin\'i kurtarmıyor!' },
          { mode: 'heading', h: 230, dur: 1.2, turn: 1.5, speed: 0.7, note: 'Kavança: herkesin arkasından' },
          { mode: 'heading', h: 140, dur: 1.6, turn: 1.5, speed: 0.8 },
          { mode: 'heading', h: 95, dur: 2.2, turn: 1.0 },
          { mode: 'closehauled', tack: 'port', dur: 10, turn: 1.2, note: 'İskele kontrada herkesin arkasından' }
        ] },
      { id: 'Y', name: 'Geç geldi, boşluk kapandı', role: 'hata', color: '#c77dff',
        start: { x: 80, y: 662, h: 15 }, v0: 2,
        segs: [
          { mode: 'hold', h: 15, dur: 30.5, speed: 0.05, turn: 0 },
          { mode: 'heading', h: 93, dur: 5.0, turn: 1.0, note: 'Geç: 10 saniye kala geliyor' },
          { mode: 'heading', h: 81, dur: 6.4, turn: 0.8, note: 'HATA: boşluk yok, herkesin altından' },
          { mode: 'closehauled', tack: 'starboard', dur: 12.1, turn: 1.2 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.6, ang: 75 },
    crowd: [
      { slot: 0.27, drift: 0.5 }, { slot: 0.378, back: 6 }, { slot: 0.485, back: -4 }, { slot: 0.597, back: 8 }, { slot: 0.70, back: 2 },
      { slot: 0.37, row: 1 }, { slot: 0.44, row: 1, back: 8 }, { slot: 0.565, row: 1 },
      // hakem botu ucu baştan boş: üç tekne botun sancağında / kıçında bekler, filo pin'e kaydıkça açılan boşluğa süzülür
      { slot: 0.865, wait: { x: 840, y: 478, h: 5, until: 30.4, speed: 0.45 } },
      { slot: 0.785, wait: { x: 812, y: 535, h: 350, until: 29.2, speed: 0.45 } },
      { slot: 0.74, row: 1, wait: { x: 885, y: 525, h: 0, until: 31.6, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 40 saniye: pin grubu', text: 'Pin ucu biraz avantajlı. Gri tekneler pin\'e yakın yerleri almış, iki sıra halinde bekliyor. Hakem botunun dibi boş, üç tekne botun yanında dışarıda bekliyor. Mavi kesikli çizgi pin\'in layline\'ı. Yeşil X kalabalığın dışında, pin\'in solunda bekliyor.' },
      { t: 4, title: 'Neden dışarıda bekliyor?', text: 'Kalabalığın içinde uzun süre yer tutmak zordur. Yelken boşken tekne kayar ve biri yukarıdan sokulup boşluğunu kapatır. Pin\'in solunda beklersen hattı, layline\'ı ve boşlukları yandan görürsün. Sonra hızlı ve kontrollü girersin.' },
      { t: 14, title: '26 saniye kala: apaz gel', text: 'X yelkenini doldurdu ve apaz giderek grubun altından yaklaşıyor. İskele kontrada olduğu için herkese yol verir, bu Kural 10. Bu yüzden teknelerin önünü kesmeden altlarından geçiyor.' },
      { t: 16.5, title: 'Karar anı', text: 'Şimdi kendine iki soru sor. En alttaki teknenin altında bir boy boşluk var mı? Tramola atacağın yer layline\'ın üstünde mi? İkisi de evetse gir. Biri bile hayırsa girme, çünkü pin\'e yetişemezsin.' },
      { t: 19, title: 'X tramola atıyor', text: 'X layline\'ın üstünde ve en alttaki teknenin altına tramola atıyor. Tramola atarken herkese yol verir, bu Kural 13. Sancak kontraya geçince hak ona geçer ama yukarıdaki tekneye kaçacak yer bırakmalı, bu Kural 15. Bu yüzden yarım boy açığa tramola atıyor.' },
      { t: 22, title: 'Z\'nin hatası: layline\'ın altında', text: 'Turuncu Z aynı hamleyi layline\'ın altında yaptı. Orsa gitse bile burnu pin\'in soluna düşecek. Boşluk bulsan bile layline\'ın altındaysan girmenin anlamı yok.' },
      { t: 26, title: 'X yerini tutuyor', text: 'X 20 saniye kala yerine yerleşti. Yelken boş, burun rüzgara yakın bekliyor ve kaydıkça küçük düzeltmeler yapıyor.' },
      { t: 31.5, title: 'Y\'nin hatası: geç geldi', text: 'Mor Y start\'a 10 saniye kala geliyor. Çok geç, X boşluğu almış ve grup sıkışmış. Y herkesin altından ve pis havada başlayacak.' },
      { t: 36, title: '4 saniye kala doldur', text: 'X layline\'ın üstünde ve boşluğu da var. Şimdi burnu biraz açıp yelkenini dolduruyor ve hızlanıyor. Öbür uçta filo pin\'e kaydıkça hakem botunun dibi açıldı ve dışarıda bekleyen üç tekne oraya girdi.' },
      { t: 40, title: 'START', text: 'X pin\'in yakınından, tam hızda ve temiz havada çıkıyor. Z pin\'e yetişemiyor. Y ise hâlâ herkesin altında.' },
      { t: 41.5, title: 'Z dışarıdan çıkamaz', text: 'Pin\'in dışından geçmek start sayılmaz. Z kavança atıp herkesin arkasından dolaşıyor ve start hattını iskele kontrada geçecek. Bu ona yaklaşık 9 saniye kaybettiriyor.' },
      { t: 48, title: 'Y ve Z çok geride', text: 'Y boşluk bulamadığı, Z de pin\'e yetişemediği için ikisi de en sonda ve pis havada. Geç gelmenin ve layline\'ın altında tramola atmanın bedeli bu.' },
      { t: 49.5, title: 'Özet', text: 'Dışarıda bekle, apaz gel, boşluğa ve layline\'a bak. Sonra en alttaki teknenin altına tramola at ve yerini koru. Erken gelirsen kayarsın, geç gelirsen yer kalmaz. Layline\'ın altında tramola atarsan pin\'e yetişemezsin.' }
    ],
    addBoat: { pin: { x: 290, y: 560 }, middle: { x: 500, y: 560 }, committee: { x: 720, y: 560 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA2: Hat yayı (line sag): pin tarafından bak, ortada yukarıdan çık ----------
  S.push({
    id: 'ia2-line-sag',
    category: 'İleri Taktik', topic: 'Start · Orta',
    title: 'İA2 · Hat yayı: pin tarafından hattı gör, ortada herkesten yukarı dur',
    summary: 'Uzun bir start hattında ortadaki tekneler hattı göremez, herkes yanındakine göre durur. Bu yüzden filo ortada hattan geride kalır. Buna hat yayı denir. Pin\'in dışından hakem botuna bakan tekne yayı görür. Vakti varsa filonun altından ortaya gelir, bir boşluğa komşularından daha yukarıda yerleşir ve iki boy önde çıkar.',
    duration: 32,
    baseSpeed: 40, tau: 1.0,
    clockScale: 3,
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 24,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 24.5 },
    sightline: { from: 0, to: 6, label: 'Pin ile hakem botunu hizala: hat burada' },
    sag: { from: 0, to: 21.5 },
    boats: [
      { id: 'S', name: 'Yayı gören, ortada yukarı', role: 'dogru', color: '#2a9d8f',
        start: { x: 88, y: 452, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 4, speed: 0.04, turn: 0 },
          { mode: 'heading', h: 160, dur: 3.2, turn: 0.8, note: 'Hattın altına iniyor' },
          { mode: 'heading', h: 90, dur: 6.2, turn: 1.0, note: 'Apaz: hattın altından ortaya' },
          { mode: 'heading', h: 35, dur: 2.3, turn: 1.0, speed: 1, note: 'Boşluğa gir, komşulardan yukarı' },
          { mode: 'hold', h: 340, dur: 6.8, speed: 0.04, turn: 1.0, note: 'Hattı biliyorum: 1 boy geride' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.5, turn: 0.8 }
        ] }
    ],
    // yay: uçlar hatta yakın, orta 2.5-3 boy geride
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.2, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.10, back: 0 }, { slot: 0.15, back: 12 }, { slot: 0.20, back: 30 }, { slot: 0.30, back: 118 }, { slot: 0.40, back: 140 },
      { slot: 0.50, back: 145 }, { slot: 0.60, back: 135 }, { slot: 0.69, back: 95 }, { slot: 0.76, back: 50 },
      // hakem botu ucu baştan boş: üç tekne dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 460, h: 0, until: 13.2, speed: 0.45 } },
      { slot: 0.83, back: 8, wait: { x: 858, y: 505, h: 345, until: 12.2, speed: 0.45 } },
      { slot: 0.80, row: 1, wait: { x: 912, y: 498, h: 355, until: 14.4, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 72 saniye: hattı gör', text: 'Yeşil S, pin\'in dışında, start hattının uzantısında duruyor ve hakem botuna bakıyor. Pin ile hakem botu bir hizaya gelince hattı görüyor. Uçtaki tekneler start hattına yakın, ortadakiler ise iki üç boy geride. Buna hat yayı diyoruz.' },
      { t: 2, title: 'Yay neden oluşur?', text: 'Uzun bir start hattında ortadaki tekne hattı göremez. Herkes yanındakine göre durur. Her tekne biraz geride kalınca orta geriye kayar. Bunu ancak uçtan bakan tekne fark eder.' },
      { t: 4, title: 'Vakit var: ortaya git', text: 'S önce aşağı iniyor, sonra yelkenini doldurup filonun altından ortaya gidiyor. S iskele kontrada, filo ise sancak kontrada. Bu yüzden S herkese yol vermeli, filoya yaklaşmadan alttan geçiyor.' },
      { t: 12, title: 'Ne zaman orada ol?', text: 'Hedefin, yayın en derin yerindeki bir boşluk. Saate bak: S oraya start\'a yaklaşık 25 saniye kala varıyor. Erken gelirsen rüzgaraltına kayarsın, geç gelirsen boşluk kapanır. Planını kalabalığın içinde değil, uzaktan yap.' },
      { t: 14, title: 'Boşluğa gir, yukarıda dur', text: 'S boşluğa giriyor ama komşuları gibi iki üç boy geride durmuyor. Start hattının bir boy kadar gerisinde duruyor. Komşularına göre önde görünüyor, ama hattın nerede olduğunu bildiği için doğru yerde.' },
      { t: 17.5, title: 'Yerini koru, tekrar bak', text: 'S rüzgara baş vermiş bekliyor, altında boşluğu var. Son 30 saniyede pin ile hakem botunu bir kez daha hizala. Burnunun start hattına ne kadar uzak olduğunu kontrol et.' },
      { t: 21.5, title: '8 saniye kala doldur', text: 'S yelkenini dolduruyor ve hızlanıyor. Komşular iki üç boy geriden hızlanacak, S ise yalnız bir boy geriden başlıyor. Bu yüzden start hattına önce S varacak.' },
      { t: 24, title: 'Start: iki boy önde', text: 'S start anında start hattına tam hızla varıyor. Ortadaki tekneler ise iki boy kadar geride. Merdiven çizgisi farkı gösteriyor. Üstelik S\'nin rüzgarüstünde kimse olmadığı için havası temiz.' },
      { t: 28, title: 'Yay yoksa?', text: 'Baktın ve yay yoksa, herkes start hattının dibindedir. O zaman önde durma, erken çıkarsın. Bir boşluğa herkesle aynı hizada dur ve zamanlamana odaklan.' }
    ],
    addBoat: { pin: { x: 290, y: 560 }, middle: { x: 500, y: 560 }, committee: { x: 720, y: 560 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA2b: yay yok ----------
  S.push({
    id: 'ia2b-no-sag',
    category: 'İleri Taktik', topic: 'Start · Orta',
    title: 'İA2b · Yay yok: hattı gör, boşluğa herkesle aynı hizada gir',
    summary: 'Bu kez filo start hattının dibine düzgün dizilmiş, yay yok. Pin\'in dışından bakan tekne bunu görür. Önde durmaya çalışmaz, çünkü önde duran erken çıkar. Ortaya gelir, bir teknenin hemen rüzgaraltına herkesle aynı hizada yerleşir. Avantaj altında bıraktığı boş sudan ve zamanlamadan gelir.',
    duration: 32,
    baseSpeed: 40, tau: 1.0,
    clockScale: 3,
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 24,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 24.5 },
    sightline: { from: 0, to: 6, label: 'Pin ile hakem botunu hizala: hat burada' },
    sag: { from: 0, to: 15.5, label: 'Yay yok: filo hattın dibinde (en fazla {d} boy)' },
    boats: [
      { id: 'S', name: 'Hattı gören, boşlukta aynı hizada', role: 'dogru', color: '#2a9d8f',
        start: { x: 88, y: 452, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 4, speed: 0.04, turn: 0 },
          { mode: 'heading', h: 160, dur: 3.2, turn: 0.8, note: 'Hattın altına iniyor' },
          { mode: 'heading', h: 90, dur: 7.5, turn: 1.0, note: 'Filonun iki boy altından' },
          { mode: 'heading', h: 35, dur: 1.6, turn: 1.0, speed: 1, note: '4\'ün rüzgaraltına sokul' },
          { mode: 'hold', h: 340, dur: 5.2, speed: 0.04, turn: 1.0, note: '4\'ün rüzgaraltında, aynı hiza' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.5, turn: 0.8 }
        ] }
    ],
    // yay yok: herkes hattın dibinde; S için 0.28-0.50 arasında boşluk. S, 4'ün (0.50) hemen rüzgaraltına
    // sokulur (merkezler ~44 px, aynı hiza) ve 4 ile paralel çıkar; 3 ile arasında rüzgaraltı boşluğu kalır.
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.2, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.12, back: 0 }, { slot: 0.20, back: 5 }, { slot: 0.28, back: 0 }, { slot: 0.535, back: 5 },
      { slot: 0.605, back: 0 }, { slot: 0.675, back: 5 }, { slot: 0.745, back: 0 },
      { slot: 0.57, row: 1 }, { slot: 0.71, row: 1, back: 6 },
      // hakem botu ucu baştan boş: üç tekne dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 460, h: 0, until: 13.2, speed: 0.45 } },
      { slot: 0.83, back: 8, wait: { x: 858, y: 505, h: 345, until: 12.2, speed: 0.45 } },
      { slot: 0.80, row: 1, wait: { x: 912, y: 498, h: 355, until: 14.4, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 72 saniye: hattı gör', text: 'S yine pin\'in dışında duruyor. Pin ile hakem botunu bir hizaya getirip start hattına bakıyor. Bu kez filo start hattının dibine düzgün dizilmiş. Yani yay yok.' },
      { t: 2.5, title: 'Yay yoksa plan değişir', text: 'Şimdi herkesten önde durmanın faydası yok, çünkü önde duran erken çıkar. Avantaj iki şeyden gelir: doğru boşluğa girmek ve altında boş su bırakmak.' },
      { t: 5, title: 'Filonun altından geç', text: 'S iskele kontrada, filo ise sancak kontrada. Bu yüzden S herkese yol verir. Filonun pis rüzgarına girmemek için iki boy kadar altından geçiyor.' },
      { t: 12, title: 'Hangi boşluk?', text: '3 ile 4 arasında geniş bir boşluk var. S boşluğun ortasına değil, 4\'ün hemen altına gidecek. Böylece altında 3\'e kadar boş su kalır, startta o sudan hızlanır.' },
      { t: 16.3, title: 'Tramolayı erken at', text: 'S tramola atıp sancak kontraya geçiyor ve 4\'ün rüzgaraltına giriyor. Tramola atan tekne herkese yol verir, buna Kural 13 diyoruz. Hakkı kendi tramolasıyla kazandığı için 4\'e kaçacak yer de bırakmalı. Bu da Kural 15.' },
      { t: 18, title: 'Aynı hizada bekle', text: 'Saate bak, start\'a 20 saniyeden az kaldı. S, 4 ile aynı hizada ve onun hemen rüzgaraltında bekliyor. Artık 4 rüzgarüstünde kaldı ve S\'ye yol vermek zorunda. Buna Kural 11 diyoruz.' },
      { t: 21.5, title: '8 saniye kala doldur', text: 'Herkes aynı çizgiden hızlanıyor, bu yüzden fark zamanlamada çıkar. S yelkenini dolduruyor. Altındaki boş su sayesinde biraz burnunu düşürüp rahatça hızlanabiliyor.' },
      { t: 24, title: 'Start: aynı hizada, temiz', text: 'S komşularıyla aynı anda start hattında. Önde değil, ama tam hızda ve havası temiz. Yay yoksa amaç öne geçmek değil, kötü bir start yapmamaktır.' },
      { t: 27, title: 'Özet', text: 'Filo start hattının dibindeyse önde durmaya çalışma. Erken git, bir teknenin hemen rüzgaraltına yanaş, altında boş su bırak ve zamanında doldur.' }
    ],
    addBoat: { pin: { x: 290, y: 560 }, middle: { x: 500, y: 560 }, committee: { x: 720, y: 560 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- Karadan kerteriz al (transit), kullanıcı 2026-12-17 start listesi 5 ----------
  S.push({
    id: 'st5-transit',
    category: 'Taktik', topic: 'Start',
    title: 'Karadan kerteriz al: hattı ortadan gör',
    summary: 'Hattın ortasında pin ile hakem botunu aynı anda göremezsin, ikisi iki yanında kalır. Bu yüzden start öncesi hakem botunun dışına git, pin ile hakem botunu bir hizaya getir ve pin\'in tam arkasında kıyıda bir işaret bul. Sonra ortada beklerken yalnız pin\'e bak: işaret pin\'in arkasındaysa start hattındasın, yanında görünüyorsa hattın gerisindesin.',
    duration: 27,
    baseSpeed: 40, tau: 1.0,
    clockScale: 3,
    wind: 0,
    line: { pin: { x: 300, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 20,
    committeeLabel: 'upright',
    shore: { x: 92, mark: { x: 60, y: 440 }, name: 'Fener' },
    transit: { boat: 'S', wins: [[0, 5.2], [15.4, 22]] },
    rungs: { boat: 'S', from: 20.5 },
    boats: [
      { id: 'S', name: 'Kerteriz alan', role: 'dogru', color: '#2a9d8f',
        start: { x: 880, y: 445, h: 350 }, v0: 2,
        segs: [
          { mode: 'hold', h: 350, dur: 5.2, speed: 0.005, turn: 0 },
          { mode: 'heading', h: 205, dur: 4.4, turn: 0.8, note: 'Aşağı in' },
          { mode: 'heading', h: 270, dur: 3.0, turn: 1.0, note: 'Filonun altından ortaya' },
          { mode: 'closehauled', tack: 'starboard', dur: 2.4, turn: 1.0 },
          { mode: 'hold', h: 345, dur: 2.7, speed: 0.04, turn: 1.0, note: 'Pin\'e bak, feneri bul' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.4, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },
    crowd: [
      { slot: 0.13, back: 45 }, { slot: 0.22, back: 50 }, { slot: 0.30, back: 55 }, { slot: 0.38, back: 55 },
      { slot: 0.62, back: 55 }, { slot: 0.70, back: 50 }, { slot: 0.78, back: 45 }, { slot: 0.86, back: 35 },
      { slot: 0.26, row: 1, back: 55 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 60 saniye: kerteriz al', text: 'S, hakem botunun dışında, start hattının uzantısında duruyor. Hakem botunun üstünden pin\'e bakıyor ve pin\'in tam arkasında, kıyıda bir fener görüyor. Hakem botu, pin ve fener şimdi aynı çizgide. Buna kerteriz almak diyoruz.' },
      { t: 2.6, title: 'Neden kıyıda bir işaret?', text: 'Hattın ortasındayken pin bir yanında, hakem botu öbür yanında kalır, ikisine birden bakamazsın. Ama pin ile fener aynı yönde. Ortadan yalnız pin\'e bakarak hattı bulabilirsin.' },
      { t: 5.6, title: 'Ortaya git', text: 'S aşağı inip filonun altından ortadaki boşluğa gidiyor. Filo hattı göremediği için start hattının bir boy kadar gerisinde bekliyor.' },
      { t: 15.4, title: 'Pin\'e bak: fener nerede?', text: 'S yerine geldi ve pin\'e bakıyor. Fener pin\'in solunda görünüyor. Bu, start hattının gerisinde olduğun anlamına gelir. Fener pin\'den ne kadar uzaksa, hattan o kadar geridesin.' },
      { t: 18.1, title: '6 saniye kala doldur', text: 'S yelkenini dolduruyor ve hızlanıyor. Hattı bildiği için tam zamanında doldurabiliyor. Fener yavaş yavaş pin\'in arkasına kayıyor.' },
      { t: 20, title: 'Start: fener pin\'in arkasında', text: 'Fener tam pin\'in arkasına geldi, S start hattında ve tam hızda. Filo ise hattı göremediği için bir boy kadar geride kaldı.' },
      { t: 23, title: 'Fener öbür yandaysa?', text: 'Fener pin\'in sağına geçerse hattı geçmişsin demektir, start\'tan önce olursa erken çıkarsın. Kıyıda kolay görünen bir şey seç: fener, kule ya da büyük bir bina. Pin ya da hakem botu yer değiştirirse kerterizi yeniden al.' }
    ],
    addBoat: { pin: { x: 380, y: 560 }, middle: { x: 560, y: 570 }, committee: { x: 720, y: 560 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA2c: yay yok, hangi boşluk? ----------
  S.push({
    id: 'ia2c-pick-gap',
    category: 'İleri Taktik', topic: 'Start · Orta',
    title: 'Dar mı, geniş mi? Boşluğu erken seç',
    summary: 'Filo start hattının dibinde ve sırada üç boşluk var. Pin yanında dar bir boşluk, ortada ve hakem botu tarafında iki geniş boşluk. Rüzgar biraz sağa dönmüş, hakem botu ucu biraz avantajlı. Yeşil S start hattına 30 saniye kala bakar. Vakti olduğu için uzaktaki avantajlı geniş boşluğa gider ve yukarıdaki komşusunun hemen altına girer. Turuncu D 15 saniye kala bakar, vakti yetmez ve kötü uçtaki dar boşluğa sıkışır.',
    duration: 36,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17)
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 30,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 30.5 },
    sightline: { from: 0, to: 5, label: 'Pin ile hakem botunu hizala: hat burada' },
    gaps: { from: 2, to: 27.5, items: [
      { a: 1, b: 2, label: 'Dar', color: '#f87171' },
      { a: 3, b: 4, label: 'Geniş · orta', color: '#fbbf24' },
      { a: 5, b: 6, label: 'Geniş · avantajlı', color: '#34d399' }
    ] },
    boats: [
      { id: 'S', name: 'Erken bakan, avantajlıya', role: 'dogru', color: '#2a9d8f',
        start: { x: 88, y: 452, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 4, speed: 0.04, turn: 0 },
          { mode: 'heading', h: 160, dur: 3.4, turn: 0.8, note: 'Hattın altına iniyor' },
          { mode: 'heading', h: 90, dur: 12.0, turn: 1.0, note: 'Apaz: filonun altından avantajlı boşluğa' },
          { mode: 'heading', h: 40, dur: 1.6, turn: 1.0, speed: 1, note: '7\'nin rüzgaraltına sokul' },
          { mode: 'hold', h: 345, dur: 6.65, speed: 0.04, turn: 1.0, note: '7\'nin altında, aynı hizada' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.6, turn: 0.8 }
        ] },
      { id: 'D', name: 'Geç bakan, dar boşlukta', role: 'hata', color: '#e76f51',
        start: { x: 78, y: 548, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 15, speed: 0.04, turn: 0, note: 'Hâlâ start hattına bakmadı' },
          { mode: 'heading', h: 110, dur: 2.5, turn: 0.8, note: '15 saniye kala: vakit az, en yakın boşluk' },
          { mode: 'heading', h: 80, dur: 3.5, turn: 1.0 },
          { mode: 'heading', h: 20, dur: 1.0, turn: 1.0, speed: 1, note: 'Dar boşluğa sıkıştı' },
          { mode: 'hold', h: 345, dur: 5.7, speed: 0.04, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', dur: 8.9, turn: 0.8, note: 'Dar boşluk: hata payı yok' }
        ] }
    ],
    // 7 tekne: 0.12-0.26 DAR (D buraya), 0.34-0.55 GENİŞ orta, 0.64-0.87 GENİŞ avantajlı (S 7'nin rüzgaraltına)
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.06, back: 18, drift: 0.2 }, { slot: 0.13, back: 20, drift: 0.5 }, { slot: 0.27, back: 30 }, { slot: 0.34, back: 24 },
      { slot: 0.55, back: 20 }, { slot: 0.64, back: 24 }, { slot: 0.87, back: 26, drift: 0.3 },
      // hakem botunun dibi baştan boş: iki tekne dışarıda bekler, son 15 sn'de süzülür (biri dipte, biri ikinci sırada)
      { slot: 0.92, wait: { x: 880, y: 462, h: 5, until: 18, speed: 0.45 } },
      { slot: 0.86, row: 1, wait: { x: 905, y: 505, h: 0, until: 19, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: start hattına bak', text: 'Yeşil S pin\'in dışında. Pin ile hakem botunu bir hizaya getirip start hattına bakıyor. Erken bakmak sana daha çok seçenek verir, çünkü uzaktaki bir boşluğa gitmeye hâlâ vaktin vardır.' },
      { t: 3, title: 'Üç boşluk, iki soru', text: 'Filo start hattının dibinde. Pin yanında dar bir boşluk, ortada ve hakem botu tarafında geniş boşluklar var. Rüzgar biraz sağa döndüğü için hakem botu ucu avantajlı. Kendine iki soru sor. Hangisine zamanında yetişirim? Hangisi daha avantajlı?' },
      { t: 6, title: 'Vakit var: avantajlıya git', text: 'S\'nin 24 saniye vakti var. Filonun altından apaz giderek hakem botu tarafındaki geniş boşluğa gidiyor. Filonun arkasında pis havada yavaşlayacağını bildiği için hemen yola çıkıyor. Dar boşluk en yakını ama kolayca kapanabilir.' },
      { t: 15, title: 'D 15 saniye kala bakıyor', text: 'Turuncu D start hattına ancak şimdi bakıyor. Avantajlı boşluğa gidecek vakti kalmamış. En yakındaki dar boşluğa sıkışıyor, komşularıyla arasında neredeyse hiç yer yok.' },
      { t: 21, title: 'Geniş boşlukta doğru yer', text: 'S boşluğun ortasına değil, yukarıdaki komşusu 7\'nin hemen altına ve onunla aynı hizaya giriyor. 7 yukarıda olduğu için S\'ye yol verir, bu Kural 11. S\'nin altında 6\'ya kadar boş su kalıyor. Start\'ta oraya doğru hızlanacak.' },
      { t: 30, title: 'START: avantajlı uçta, temiz', text: 'S avantajlı tarafta, temiz havada ve tam hızda çıkıyor. D ise dar boşlukta sıkışık ve kötü uçta. Start hattına erken bak. Vaktin varsa avantajlı geniş boşluğa git, yoksa yakındaki geniş boşluğu seç. Dar boşluk en son çaren olsun.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 500, y: 580 }, committee: { x: 720, y: 580 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA4: rüzgarüstü teknenin altına yanaş ----------
  S.push({
    id: 'ia4-leeward-of-windward',
    category: 'İleri Taktik', topic: 'Start · Yer tutma',
    title: 'Sıkıştıysan çık: boş yerde yukarıdaki teknenin altına yanaş',
    summary: 'Yeşil S pin tarafındaki kalabalıkta ikinci sırada sıkışmış. Önü kapalı, havası pis. Geri çekilip filonun altından daha boş bir yere gider ve bir teknenin hemen altına, ona yakın yanaşır. Altında boş su kalır, start\'ta oraya doldurup temiz çıkar. Turuncu H de kalabalıktan çıkar ama bir teknenin hemen üstüne yanaşır. Start\'ta alttaki L orsalar, H yol vermek zorunda kalır ve geride kalır.',
    duration: 36,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17)
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 27,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 27.5 },
    boats: [
      { id: 'S', name: 'Rüzgarüstündekinin altına', role: 'dogru', color: '#2a9d8f',
        start: { x: 377, y: 560, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 3, speed: 0.04, turn: 0, note: 'Sıkıştı: önü kapalı, hava kirli' },
          { mode: 'heading', h: 210, dur: 1.5, turn: 0.9, note: 'Geri çekil, kalabalıktan çık' },
          { mode: 'heading', h: 88, dur: 3.75, turn: 1.0, note: 'Filonun altından boş yere' },
          { mode: 'heading', h: 40, dur: 2.4, turn: 1.0, speed: 1, note: 'W\'nin rüzgaraltına yanaş' },
          { mode: 'hold', h: 340, dur: 14.35, speed: 0.04, turn: 1.0, note: 'W\'ye yakın, altı boş' },
          { mode: 'heading', h: 290, dur: 1.4, turn: 0.8, note: 'Boşluğa doldur, hızlan' },
          { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 0.8 }
        ] },
      { id: 'L', name: 'Rüzgaraltı · hızlı çıkan', role: 'hak', color: '#1f77b4',
        start: { x: 700, y: 505, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 25.2, speed: 0.04, turn: 0 },
          { mode: 'heading', h: 290, dur: 1.4, turn: 0.8, note: 'Altı boş: doldur, hızlan' },
          { mode: 'closehauled', tack: 'starboard', dur: 1.6, turn: 0.8 },
          { mode: 'heading', h: 330, dur: 1.2, turn: 0.8, note: 'K11: orsalar, H yol verir' },
          { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 0.8 }
        ] },
      { id: 'H', name: 'Rüzgaraltındakinin üstüne', role: 'hata', color: '#e76f51',
        start: { x: 431, y: 587, h: 340 }, v0: 0,
        segs: [
          { mode: 'hold', h: 340, dur: 2, speed: 0.04, turn: 0, note: 'Sıkıştı' },
          { mode: 'heading', h: 210, dur: 1.0, turn: 0.9, note: 'O da kalabalıktan çıkıyor' },
          { mode: 'heading', h: 90, dur: 5.5, turn: 1.0 },
          { mode: 'heading', h: 40, dur: 3.0, turn: 1.0, speed: 1, note: 'L\'nin rüzgarüstüne yanaştı' },
          { mode: 'hold', h: 345, dur: 13.55, speed: 0.04, turn: 1.0, note: 'L\'ye çok yakın, üstünde' },
          { mode: 'closehauled', tack: 'starboard', dur: 2.9, turn: 0.8, speed: 0.75, note: 'Altı dolu: düşüp hızlanamıyor' },
          { mode: 'heading', h: 355, dur: 1.6, speed: 0.6, turn: 1.0, note: 'L orsaladı: yol ver' },
          { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 0.8, speed: 0.85, note: 'Geride, L\'nin ters rüzgarında' }
        ] }
    ],
    // pin tarafında kalabalık (0.06-0.27); 0.36 ile W (0.56) arası boş: S W'nin hemen rüzgaraltına (~44 px)
    // yanaşır. Sağda L (scripted, 0.75) ve onun hemen rüzgarüstüne yanaşan H.
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.05, back: 26, drift: 0.2 }, { slot: 0.13, back: 22, drift: 0.5 }, { slot: 0.21, back: 24 }, { slot: 0.30, back: 22 }, { slot: 0.38, back: 22 }, { slot: 0.08, row: 1, back: 20 },
      { slot: 0.615, back: 30, drift: 0, id: 'W', name: 'Rüzgarüstü komşu' },
      // hakem botunun dibi baştan boş: iki tekne dışarıda bekler, son 10 sn'de süzülür
      { slot: 0.925, wait: { x: 880, y: 462, h: 0, until: 15.5, speed: 0.45 } },
      { slot: 0.84, row: 1, back: 30, wait: { x: 905, y: 508, h: 355, until: 16.5, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 27 saniye: S sıkışmış', text: 'Pin tarafı çok kalabalık ve S ikinci sırada kalmış. Önünde tekneler var, havası pis ve hızlanacak yeri yok. Burada beklerse start\'ta geride kalacak.' },
      { t: 3, title: 'Geri çekil, kalabalıktan çık', text: 'S aşağı dönüp kalabalığın arkasından çıkıyor. Sonra kavança atıp filonun altından apaz giderek start hattının ortasına gidiyor. Sıkıştığın yerde inat etme, vaktin varken daha boş bir yere geç.' },
      { t: 12, title: 'Yukarıdakinin altına yanaş', text: 'Ortada boşluk var. S yukarıdaki komşusu W\'nin hemen altına, yaklaşık bir boy yakınına yanaşıyor. W yukarıda olduğu için S\'ye yol verir, bu Kural 11. S\'nin altında kalan boş su start\'ta hızlanacağı yer olacak.' },
      { t: 15.5, title: 'Hata: aşağıdakinin üstüne yanaşmak', text: 'H de kalabalıktan çıktı ama yanlış tarafa, L\'nin hemen üstüne ve çok yakınına yanaştı. Şimdi hak L\'nin. L orsalarsa H yol vermek zorunda. H\'nin altında hiç boş su yok.' },
      { t: 25, title: '2 saniye kala doldur', text: 'S ve L altlarındaki boşluğa doğru biraz düşüp yelkenlerini dolduruyor. H\'nin düşecek yeri yok, çünkü hemen altında L var.' },
      { t: 27, title: 'START: altı boş olan kazanır', text: 'S temiz havada çıkıyor. Sağda L biraz orsalayınca H yol vermek için yavaşlıyor ve geride kalıyor. Hep yukarıdaki teknenin altına, ona yakın yanaş. Altındaki boşluk senindir.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- B1: Kural 10 ----------
  S.push({
    id: 'b1-rule10',
    category: 'Kurallar', topic: 'Temel hak kuralları',
    title: 'B1 · Kural 10: İskele kontra, sancak kontraya yol verir',
    summary: 'Zıt kontralardaki iki tekne kesişirken rüzgarı iskeleden alan (bumbası sancakta olan) tekne yol vermek zorundadır. Yol vermenin iki yolu vardır: arkasından geç (duck) ya da tramola at.',
    duration: 14,
    baseSpeed: 55,
    wind: 0,
    marks: [{ x: 500, y: 90, label: 'Orsa şamandırası', zone: false }],
    boats: [
      { id: 'S', name: 'Sancak kontra', role: 'hak', color: '#2a9d8f',
        start: { x: 760, y: 575, h: 315 }, v0: 55,
        segs: [{ mode: 'closehauled', tack: 'starboard', dur: 14, turn: 0 }] },
      { id: 'P', name: 'İskele kontra', role: 'yol', color: '#e76f51',
        start: { x: 240, y: 575, h: 45 }, v0: 55,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 3.6, turn: 0 },
          { mode: 'heading', h: 100, dur: 2.6, turn: 1.0 },           // bordala, arkasından geç
          { mode: 'closehauled', tack: 'port', dur: 7.6, turn: 1.2 }
        ] }
    ],
    steps: [
      { t: 0, title: 'İki tekne kesişiyor', text: 'Yeşil tekne rüzgarı sağ tarafından aldığı için bumbası solda, yani sancak kontrada. Turuncu ise rüzgarı sol tarafından alıyor, yani iskele kontrada; Kural 10 der ki iskele kontradaki tekne yol verir.' },
      { t: 3, title: 'Karar anı', text: 'Turuncu çarpışma yolunda olduğunu erken görmeli ve üç seçeneği var: bordalayıp yeşilin arkasından geçmek, yeşilin altına tramola atmak ya da erkenden tramola atıp uzaklaşmak.' },
      { t: 3.8, title: 'Bordalama', text: 'Turuncu bordalayıp yeşilin arkasından geçiyor. Gitmek istediğin taraf sağsa bu en ucuz yoldur, sadece bir iki boy kaybedersin.' },
      { t: 7, title: 'Tekrar orsaya dön', text: 'Yeşilin arkasından geçince hemen orsaya dön ama yeşilin kıçına çok yaklaşma, çünkü iki tekne de çarpışmamaya çalışmalı, buna Kural 14 diyoruz.' },
      { t: 10, title: 'Unutma', text: 'Sancak kontradaki tekne sancak diye bağırır ama bağırmasa da hak onundur. Sancak tekne de rotasını aniden değiştirip öbürünün kaçmasını engelleyemez, buna Kural 16 diyoruz.' }
    ],
    addBoat: { pin: { x: 130, y: 600 }, middle: { x: 430, y: 660 }, committee: { x: 880, y: 600 } }
  });

  // ---------- A10: pin çok avantajlı → pin'den çık, hemen tramola, hakem botundan çıkanların önünden geç (kullanıcı 2026-11-27) ----------
  S.push({
    id: 'a10-pin-tack-start',
    category: 'Taktik', topic: 'Start',
    title: 'Pin çok avantajlı: pin\'den çık, hemen tramola at',
    summary: 'Rüzgar sola dönmüş ve pin ucu çok avantajlı. Pin\'den çıkan tekne start\'tan hemen sonra tramola atar. İskele kontra onu şamandıraya daha doğru götürür. Herkesin önünde olduğu için hakem botu tarafından çıkanların önünden rahatça geçer. Hakem botu tarafından çıkan tekne aynı hızla gitse bile geride kalır.',
    duration: 16,
    baseSpeed: 40,
    wind: 330,                                    // pin çok avantajlı (hat yatay, rüzgar 30° sola dönmüş)
    line: { pin: { x: 220, y: 500 }, boat: { x: 780, y: 500 } },
    startAt: 0,
    rungs: { boat: 'D', from: 2 },
    boats: (() => {
      const D =
      { id: 'D', name: 'Pin\'den çık, hemen tramola', role: 'dogru', color: '#2a9d8f',
        start: { x: 272, y: 508, h: 285 }, v0: 40,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 1.0, turn: 0 },
          { mode: 'closehauled', tack: 'port', dur: 15, turn: 1.4, note: 'Hemen tramola: herkesin önünden' }
        ] };
      const Y =
      { id: 'Y', name: 'Hakem botu tarafından çıkan', role: 'hata', color: '#e76f51',
        start: { x: 735, y: 512, h: 285 }, v0: 40,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 5.0, turn: 0, note: 'Havam temiz ama geride kaldım' },
          { mode: 'closehauled', tack: 'port', dur: 11, turn: 1.4 }
        ] };
      const C = (id, x, t) => ({ id, name: 'Filo', color: '#b8c7d6', crowd: true, start: { x, y: 512, h: 285 }, v0: 40,
        segs: [{ mode: 'closehauled', tack: 'starboard', dur: t, turn: 0 }, { mode: 'closehauled', tack: 'port', dur: 16 - t, turn: 1.4 }] });
      // pin grubu: D ile birlikte hemen tramola atar; hakem botu grubu: sancakta gider, filonun arkasında tramola atar
      return [D, Y, C('1', 345, 3.1), C('2', 405, 3.8), C('3', 515, 5.0), C('4', 570, 5.0), C('5', 625, 5.0), C('6', 680, 5.0)];
    })(),
    steps: [
      { t: 0, title: 'Pin çok avantajlı', text: 'Rüzgar sola döndü ve pin ucu hakem botundan beş altı boy önde kaldı. Sancak kontrada orsa giden tekneler neredeyse start hattına paralel gidiyor. Yeşil D pin\'in hemen yanından, turuncu Y ise hakem botu tarafından çıkıyor.' },
      { t: 1.2, title: 'D hemen tramola atıyor', text: 'D start\'tan bir saniye sonra tramola atıyor. Rüzgar sola döndüğü için sancak kontra seni şamandıradan uzaklaştırıyor, bu açan rüzgar. İskele kontra ise şamandıraya daha doğru gidiyor, bu çeken rüzgar. Pin\'in yanındaki iki tekne de D ile birlikte tramola atıyor.' },
      { t: 4, title: 'Herkesin önünden geçiyor', text: 'İskele kontradaki tekne sancak kontradakine yol verir, bu Kural 10. Ama D o kadar önde ki sancak kontradakiler onun yoluna yetişemiyor. Kimse rotasını değiştirmek zorunda kalmıyor.' },
      { t: 7, title: 'Y geride kaldı', text: 'Y de temiz havada ve aynı hızla gitti ama merdivene bak: D\'nin çok gerisinde. Y şimdi tramola atıp D\'nin arkasından gidiyor.' },
      { t: 12, title: 'Özet', text: 'Rüzgar sola döndüyse pin avantajlıdır ve iskele kontra şamandıraya daha doğru gider. Pin\'den çık ve önünden geçebildiğin an tramola at. Geçemeyeceğin bir tekne varsa önce biraz daha sancakta git.' }
    ],
    addBoat: { pin: { x: 300, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 700, y: 600 } }
  });

  // ---------- A9c: pin'den çıktın, rüzgar çekti → tramola atma; ilk açışta at (kullanıcı 2026-11-27) ----------
  S.push({
    id: 'a9c-lift-hold',
    category: 'Taktik', topic: 'Start',
    title: 'Rüzgar çekiyorsa devam et, açınca tramola at',
    summary: 'Pin avantajlı diye pin\'den çıktın. Start\'tan sonra rüzgar çekti, yani seni şamandıraya yaklaştırıyor. O zaman tramola atma, devam et. Rüzgar açınca, yani seni şamandıradan uzaklaştırınca ilk fırsatta tramola at. Rüzgar çekerken tramola atan tekne şamandıradan uzaklaşır ve geride kalır.',
    duration: 34,
    baseSpeed: 18,
    wind: [
      { t: 0, from: 350 }, { t: 3, from: 350 }, { t: 7, from: 15 }, { t: 21, from: 15 }, { t: 24, from: 345 }, { t: 40, from: 345 }
    ],
    showWindTrace: true,
    line: { pin: { x: 440, y: 620 }, boat: { x: 800, y: 620 } },
    startAt: 0,
    rungs: { boat: 'D', from: 9 },
    marks: [{ x: 600, y: 60, label: 'Orsa şamandırası', zone: false }],
    boats: (() => {
      const D =
      { id: 'D', name: 'Çekerken devam, açınca tramola', role: 'dogru', color: '#2a9d8f',
        start: { x: 470, y: 636, h: 305 }, v0: 18,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 24, turn: 0, note: 'Rüzgar çekti: devam' },
          { mode: 'closehauled', tack: 'port', dur: 10, turn: 1.4, note: 'Rüzgar açtı: tramola' }
        ] };
      const H =
      { id: 'H', name: 'Rüzgar çekerken tramola atan', role: 'hata', color: '#e76f51',
        start: { x: 760, y: 636, h: 305 }, v0: 18,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 8.5, turn: 0 },
          { mode: 'closehauled', tack: 'port', dur: 15.5, turn: 1.4, note: 'HATA: şamandıradan uzaklaşıyor' },
          { mode: 'closehauled', tack: 'port', dur: 10, turn: 0, note: 'Geride kaldı' }
        ] };
      return [D, H, ...fleetCopies(D, [{ dx: 66, dy: 2 }, { dx: 128, dy: 8 }, { dx: 190, dy: 12 }], 1),
        ...fleetCopies(H, [{ dx: -64, dy: 2 }], 4)];
    })(),
    steps: [
      { t: 0, title: 'Pin\'den start', text: 'Pin biraz avantajlıydı ve yeşil D pin\'den çıktı. Gri filonun çoğu da onun yanında, sancak kontrada orsa gidiyor. Turuncu H ise hakem botu tarafından çıktı.' },
      { t: 5, title: 'Rüzgar sağa döndü: rüzgar çekti', text: 'Rüzgar sağa döndü ve sancak kontradaki D\'nin burnu şamandıraya doğru yükseldi. Rüzgar D\'yi şamandıraya yaklaştırıyor, buna rüzgar çekti diyoruz.' },
      { t: 9, title: 'Rüzgar çekerken tramola atma', text: 'D tramola atmıyor, çünkü rüzgar çekerken tramola atarsan şamandıradan uzaklaşan kontraya geçersin. H ise tramola attı ve şimdi iskele kontrada şamandıradan uzaklaşıyor.' },
      { t: 15, title: 'Kim şamandıraya gidiyor?', text: 'İki tekne de aynı hızla rüzgara karşı gidiyor. Ama D\'nin burnu şamandıraya doğru, H\'nin burnu ise şamandıradan uzağa bakıyor. Fark, rüzgar geri dönünce ortaya çıkacak.' },
      { t: 22, title: 'Rüzgar sola döndü: rüzgar açtı', text: 'Şimdi rüzgar sola döndü ve D\'nin burnu şamandıradan uzaklaşmaya başladı. Rüzgar açtı, işte tramola zamanı.' },
      { t: 24.5, title: 'İlk fırsatta tramola', text: 'D ve yanındaki filo hemen tramola atıyor. İskele kontrada rüzgar artık onları şamandıraya yaklaştırıyor, yani yine çeken kontradalar.' },
      { t: 28, title: 'Merdivene bak', text: 'Rüzgar geri dönünce fark ortaya çıktı. Kesikli çizgi D\'nin H\'den yaklaşık beş boy önde olduğunu gösteriyor.' },
      { t: 31, title: 'Özet', text: 'Rüzgar çekiyorsa tramola atma, devam et. Rüzgar açınca ilk fırsatta tramola at. Her zaman seni şamandıraya yaklaştıran kontrada kal.' }
    ],
    addBoat: { pin: { x: 480, y: 670 }, middle: { x: 620, y: 670 }, committee: { x: 760, y: 670 } }
  });

  // ---------- C1: Header'da tramola ----------
  S.push({
    id: 'c1-header-tack',
    category: 'Taktik', topic: 'Rüzgar ve orsa',
    title: 'C1 · Salınımlı rüzgar: rüzgar açınca tramola at',
    summary: 'Rüzgar birkaç dakikada bir sağa sola salınıyorsa, seni şamandıradan uzaklaştıran açan rüzgarda (header) tramola at, seni şamandıraya yaklaştıran çeken rüzgarda (lift) kal. Hiç tramola atmayan tekneye göre çok kazanırsın.',
    duration: 38,
    baseSpeed: 20,
    wind: [
      { t: 0, from: 0 }, { t: 6, from: 0 }, { t: 10, from: -15 }, { t: 18, from: -15 },
      { t: 22, from: 15 }, { t: 30, from: 15 }, { t: 34, from: 0 }, { t: 40, from: 0 }
    ],
    rungs: { boat: 'T', from: 12 },
    showWindTrace: true,
    // filo: bir kısmı yeşil gibi açan rüzgarda (header) tramola atar, bir kısmı turuncu gibi kontrada devam eder
    boats: (() => {
      const T =
      { id: 'T', name: 'Rüzgar açınca tramola atan', role: 'dogru', color: '#2a9d8f',
          start: { x: 680, y: 650, h: 315 }, v0: 20,
          segs: [
            { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 0 },
            { mode: 'closehauled', tack: 'port', dur: 12, turn: 1.5 },
            { mode: 'closehauled', tack: 'starboard', dur: 16, turn: 1.5 }
          ] };
      const K =
      { id: 'K', name: 'Kontrada devam eden', color: '#e76f51',
          start: { x: 560, y: 650, h: 315 }, v0: 20,
          segs: [{ mode: 'closehauled', tack: 'starboard', dur: 38, turn: 0 }] };
      return [T, K, ...fleetCopies(T, [{ dx: 75, dy: -30 }, { dx: 150, dy: 5 }], 1), ...fleetCopies(K, [{ dx: 45, dy: -65 }, { dx: 35, dy: 42 }, { dx: 105, dy: -110 }], 3)];
    })(),
    steps: [
      { t: 0, title: 'Rüzgar tam kuzeyden', text: 'İki tekne de sancak kontrada orsa gidiyor, gri filonun bazısı yeşil gibi, bazısı da turuncu gibi davranacak. Sağ üstteki ok rüzgarın geldiği yönü gösteriyor, sen de pusulada orsa rotanı aklında tut.' },
      { t: 7, title: 'Rüzgar sola döndü: rüzgar açtı', text: 'Rüzgar sola dönünce sancak kontradaki tekne daha aşağı gitmek zorunda kalır ve burnu şamandıradan uzaklaşır. Buna rüzgar açtı diyoruz, pusuladaki rakam da düşer.' },
      { t: 10, title: 'Yeşil tramola atıyor', text: 'Kural çok basit: rüzgar açınca tramola at. Yeşil iskele kontraya geçti ve şimdi rüzgar onu şamandıraya yaklaştırıyor, buna da rüzgar çekti diyoruz. Turuncu ise rüzgarın açtığı kontrada, şamandıradan uzaklaşarak devam ediyor.' },
      { t: 14, title: 'Merdiven basamağı', text: 'Kesikli çizgi kimin gerçekten önde olduğunu gösteriyor ve yeşil, turuncunun önüne geçti. Unutma, yukarı demek rüzgarın geldiği yön demektir, ekranın üstü değil.' },
      { t: 20, title: 'Rüzgar sağa döndü', text: 'Şimdi rüzgar sağa döndü. Bu kez iskele kontradaki yeşil için rüzgar açtı, sancak kontradaki turuncu için ise rüzgar çekti.' },
      { t: 22, title: 'Yeşil yine tramola atıyor', text: 'Rüzgar açınca yeşil yine tramola atıp rüzgarın çektiği kontraya geçiyor. İki tekne de şimdi aynı kontrada ve aradaki fark büyüyor.' },
      { t: 32, title: 'Sonuç', text: 'Yeşil hep rüzgarın çektiği kontrada kaldığı için şamandıraya daha kısa yoldan gitti. Ortalama rotanı bil, rotan ortalamanın altına düşerse tramola at, üstündeysen devam et; her küçük dalgalanmada değil, dönüş yerleşince tramola at.' }
    ],
    addBoat: { pin: { x: 440, y: 650 }, middle: { x: 620, y: 650 }, committee: { x: 760, y: 650 } }
  });

  // ---------- C3: layline — erken tramola, tam layline, fazla gitme (overstand) ----------
  S.push({
    id: 'c3-layline',
    category: 'Taktik', topic: 'Rüzgar ve orsa',
    title: 'C3 · Layline: tam zamanında tramola at, fazla gitme',
    summary: 'Layline, orsa şamandırasına tek kontrada gidebileceğin çizgidir. Üç tekne aynı hizadan iskele kontrada çıkıyor. Yeşil D tam layline\'da tramola atar ve şamandıraya dümdüz gider. Turuncu F layline\'ı geçer, fazla gider. Sonra apaza bırakıp boşuna yol yapar. Mor E çok erken tramola atar, iki tramola fazla yapar ve layline\'daki filonun arkasına sıkışır.',
    duration: 38,
    baseSpeed: 26,
    wind: 0,
    rungs: { boat: 'D', from: 6 },
    marks: [{ x: 430, y: 190, label: 'Orsa şamandırası', zone: true }],
    boats: (() => {
      const round = [
        { mode: 'goto', x: 408, y: 164, dur: 4, rate: 150 },
        { mode: 'heading', h: 195, dur: 20, turn: 1.2 }
      ];
      const D =
      { id: 'D', name: 'Tam layline\'da tramola', role: 'dogru', color: '#2a9d8f', noShadow: true,
        start: { x: 300, y: 670, h: 45 }, v0: 26,
        segs: [
          { mode: 'goto', x: 452, y: 170, dur: 40, rate: 90, note: 'Layline\'a gelince tramola' },
          ...round
        ] };
      const F =
      { id: 'F', name: 'Fazla gidiyor', role: 'hata', color: '#e76f51',
        start: { x: 390, y: 670, h: 45 }, v0: 26,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 16, turn: 0 },
          { mode: 'closehauled', tack: 'port', dur: 5, turn: 0, note: 'Layline\'ı geçti, devam ediyor' },
          { mode: 'goto', x: 452, y: 170, dur: 40, rate: 90, note: 'HATA: fazla gitti, apazla dönüyor' },
          ...round
        ] };
      const E =
      { id: 'E', name: 'Çok erken tramola', role: 'hata', color: '#8e6bbf',
        start: { x: 250, y: 670, h: 45 }, v0: 26,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 8, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 3, turn: 1.4, note: 'Erken tramola, şamandırayı tutmuyor' },
          { mode: 'closehauled', tack: 'port', dur: 11, turn: 1.4, note: 'Bir tramola daha' },
          { mode: 'goto', x: 452, y: 170, dur: 40, rate: 90, note: 'Üçüncü tramola' },
          ...round
        ] };
      // layline'da sıra: önde iki tekne daha (dönüşten sonra biraz farklı pupa rotasıyla, sıra üst üste binmesin)
      const ahead = fleetCopies(D, [{ dx: 110, dy: -300 }, { dx: 150, dy: -390 }], 3).map((b, i) => ({ ...b, segs: b.segs.map((sg, j) => j === b.segs.length - 1 ? { ...sg, h: 210 + i * 15 } : sg) }));
      return [D, F, E, ...fleetCopies(D, [{ dx: 60, dy: -100 }, { dx: 80, dy: -180 }], 1), ...ahead];
    })(),
    steps: [
      { t: 0, title: 'Üç tekne aynı hizada', text: 'Üç tekne de iskele kontrada orsa gidiyor ve kesikli çizgiye göre hepsi aynı basamakta. Bakalım şamandıraya kim önce varacak.' },
      { t: 9, title: 'E erken tramola atıyor', text: 'Mor E çok erken tramola attı, bu yüzden bu kontrada şamandırayı tutturamıyor ve hemen bir tramola daha atmak zorunda kaldı.' },
      { t: 17, title: 'Layline nedir?', text: 'Layline, şamandıraya tek kontrada gidebileceğin çizgidir. Yeşil D tam bu çizgiye gelince tramola atıyor, gri filo da aynı çizgide sıraya girdi.' },
      { t: 20, title: 'F fazla gidiyor', text: 'Turuncu F layline\'ı geçtiği hâlde hâlâ iskele kontrada gidiyor ve buna fazla gitmek diyoruz.' },
      { t: 23, title: 'E pis havada', text: 'E üçüncü tramolasını atıp layline\'a D\'nin hemen altından girdi ve D\'nin pis havasında kaldı. Fazla tramola onu hem yavaşlattı hem de sıranın arkasına itti.' },
      { t: 26, title: 'Boşa giden yol', text: 'F tramola attı ama şamandıranın çok üstünden geldiği için apaza bırakıp şamandıraya inmek zorunda kaldı. Yukarı gittiği bütün yol boşa gitti.' },
      { t: 30, title: 'Kim önde?', text: 'D şamandırayı ilk döndü. E fazla tramolalar yüzünden geride kaldı, boşa yol yapan F ise en arkada.' },
      { t: 35, title: 'Özet', text: 'Layline\'a gelmeden tramola atma, onu geçme de; şamandırayı yandan, omzunun biraz arkasında görünce tramola at. Kalabalıkta bir iki boy yukarıdan gir ki öndekilerin pis havası seni aşağı itmesin.' }
    ],
    addBoat: { pin: { x: 160, y: 670 }, middle: { x: 260, y: 670 }, committee: { x: 460, y: 670 } }
  });

  // ---------- C4: lee-bow — geçemeyeceğin sancak teknenin önüne, rüzgaraltına tramola ----------
  S.push({
    id: 'c4-lee-bow',
    category: 'Taktik', topic: 'Rüzgar ve orsa',
    title: 'C4 · Lee-bow: geçemiyorsan önüne, rüzgaraltına tramola at',
    summary: 'İskele kontradaki tekne sancak tekneyi geçemiyorsa iki yolu vardır: arkasından dolanmak ya da önüne, rüzgaraltına tramola atmak. Buna lee-bow denir. Yeşil D tramolayı bir boy önde ve yeterince uzakta atar. Yelkeninden kıvrılan rüzgar sancak teknenin yelkenini bozar, o yavaşlar ve tramola atıp gider. Turuncu Y tramolayı çok yakında atar. Sancak tekne kaçmak zorunda kalır, Y protesto edilir ve iki tur ceza döner.',
    duration: 22,
    baseSpeed: 20,
    wind: 0,
    boats: (() => {
      const D =
      { id: 'D', name: 'Doğru lee-bow', role: 'dogru', color: '#2a9d8f',
        start: { x: 220, y: 470, h: 45 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 4.6, turn: 0, note: 'Sancak tekneyi geçemiyorum' },
          { mode: 'closehauled', tack: 'starboard', dur: 21.4, turn: 1.4, note: 'Önüne, rüzgaraltına tramola' }
        ] };
      const S1 =
      { id: '1', name: 'Sancak tekne', color: '#b8c7d6', crowd: true,
        start: { x: 440, y: 490, h: 315 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 7.5, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 4.5, turn: 0, speed: 0.7, note: 'Ters rüzgar, yelkenim bozuldu' },
          { mode: 'closehauled', tack: 'port', dur: 13, turn: 1.4, note: 'Tramola atıp kaçıyor' }
        ] };
      const Y =
      { id: 'Y', name: 'Çok yakın tramola', role: 'hata', color: '#e76f51',
        start: { x: 660, y: 470, h: 45 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 6.2, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 2, turn: 1.4, note: 'HATA: burnunun dibine tramola' },
          { mode: 'closehauled', tack: 'starboard', dur: 1.5, turn: 0, note: 'Protesto! Kural 15' },
          { mode: 'heading', h: 250, dur: 1.4, turn: 0.8, speed: 0.8, note: 'İki tur ceza' },
          { mode: 'heading', h: 160, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: 70, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -20, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -110, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -200, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -290, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'closehauled', tack: 'starboard', dur: 8, turn: 1.0, note: 'Geride kaldı' }
        ] };
      const S2 =
      { id: '2', name: 'Sancak tekne', color: '#b8c7d6', crowd: true,
        start: { x: 880, y: 490, h: 315 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 7.0, turn: 0 },
          { mode: 'hold', h: 350, dur: 1.4, speed: 0.25, turn: 0.4, note: 'Kaçmak zorunda! Protesto!' },
          { mode: 'closehauled', tack: 'starboard', dur: 15, turn: 1.2 }
        ] };
      // arka plandaki filo (2026-11-27): orsa ayağında tek başına iki çift değil, etrafta seyreden tekneler
      const G = (id, x, y, tack) => ({ id, name: 'Filo', color: '#b8c7d6', crowd: true, start: { x, y, h: tack === 'port' ? 45 : 315 }, v0: 20,
        segs: [{ mode: 'closehauled', tack, dur: 22, turn: 0 }] });
      return [D, S1, Y, S2, G('3', 560, 640, 'starboard'), G('4', 1000, 560, 'starboard'), G('5', 250, 690, 'starboard'), G('6', 330, 660, 'starboard')];
    })(),
    steps: [
      { t: 0, title: 'İki ayrı karşılaşma', text: 'Solda yeşil D, sağda turuncu Y iskele kontrada gidiyor ve ikisinin de önüne sancak kontrada gri bir tekne çıkıyor. Yol hakkı sancak teknede.' },
      { t: 4, title: 'Geçebilir miyim?', text: 'D ve Y sancak teknenin önünden geçemiyor, bu yüzden iki yolları var: ya arkasından dolanacaklar ya da önüne, rüzgaraltına tramola atacaklar.' },
      { t: 4.6, title: 'D lee-bow yapıyor', text: 'D, sancak teknenin bir boy önünde ve rüzgaraltında tramola atıyor, buna lee-bow diyoruz. Gri teknenin rotasını değiştirmesi gerekmiyor.' },
      { t: 6.8, title: 'Y çok yakın', text: 'Y ise tramolayı sancak teknenin burnunun dibinde attı ve gri tekne çarpmamak için orsalamak zorunda kaldı. Tramola atıp yol hakkı kazanan tekne öbürüne kaçacak yer bırakmalıdır, buna Kural 15 diyoruz.' },
      { t: 8.5, title: 'Ters rüzgar', text: 'Solda, D\'nin yelkeninden kıvrılan rüzgar arkadaki gri teknenin yelkenine çarpıyor ve gri tekne yavaşlıyor.' },
      { t: 10, title: 'Y ceza dönüyor', text: 'Sağdaki gri tekne protesto diye seslendi, Y de iki tur ceza dönüp geride kalıyor.' },
      { t: 13, title: 'Lee-bow işe yaradı', text: 'Soldaki gri tekne yavaş kalmamak için tramola atıp gitti ve D tek başına, temiz havada devam ediyor.' },
      { t: 18, title: 'Özet', text: 'Lee-bow için tramolayı sancak teknenin önünde ve rüzgaraltında at, arada bir boy kadar boşluk bırak. Çok yakında atarsan ceza alırsın, çok geride atarsan da onun pis havasında kalırsın.' }
    ],
    addBoat: { pin: { x: 300, y: 640 }, middle: { x: 560, y: 640 }, committee: { x: 880, y: 640 } }
  });

  // ---------- C4b: kapama (cover) — öndeki, arkadakinin tam rüzgarüstünde kalır ----------
  S.push({
    id: 'c4b-tight-cover',
    category: 'Taktik', topic: 'Rüzgar ve orsa',
    title: 'C4b · Kapama: rakibin her tramolasına tramolayla cevap ver',
    summary: 'Öndeysen ve arkandaki tek rakibin seni geçmesin istiyorsan onun tam rüzgarüstünde kal. Yeşil Ö böyle yapar. Mor A pis havadan kaçmak için tramola atar, Ö de hemen tramola atıp yine onun rüzgarüstüne geçer. A her seferinde Ö\'nün pis havasında kalır ve yaklaşamaz.',
    duration: 26,
    baseSpeed: 20,
    wind: 0,
    shadowLen: 110,
    rungs: { boat: 'Ö', from: 2 },
    boats: (() => {
      const O =
      { id: 'Ö', name: 'Kapatan', role: 'dogru', color: '#2a9d8f',
        start: { x: 560, y: 470, h: 315 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 3.8, turn: 0, note: 'A\'nın rüzgarüstündeyim' },
          { mode: 'closehauled', tack: 'port', dur: 7.6, turn: 1.4, note: 'Tramolasına tramolayla cevap' },
          { mode: 'closehauled', tack: 'starboard', dur: 14, turn: 1.4, note: 'Yine tam rüzgarüstünde' }
        ] };
      const A =
      { id: 'A', name: 'Kaçmaya çalışan', color: '#8e6bbf',
        start: { x: 572, y: 545, h: 315 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 3, turn: 0, note: 'Pis havadayım' },
          { mode: 'closehauled', tack: 'port', dur: 7.2, turn: 1.4, note: 'Temiz havaya kaçıyorum' },
          { mode: 'closehauled', tack: 'starboard', dur: 7.8, turn: 1.4, note: 'Yine pis havada' },
          { mode: 'closehauled', tack: 'starboard', dur: 8, turn: 0, note: 'Çok geride kaldı' }
        ] };
      return [O, A, ...fleetCopies(O, [{ dx: 260, dy: -60 }, { dx: 330, dy: 80 }, { dx: 250, dy: 190 }], 1).map(b => ({ ...b, segs: [{ mode: 'closehauled', tack: 'starboard', dur: 26, turn: 0 }] }))];
    })(),
    steps: [
      { t: 0, title: 'Ö önde', text: 'Yeşil Ö önde, mor A ise hemen arkasında ve Ö\'nün tam rüzgaraltında. A, Ö\'nün pis havasında kaldığı için yavaş gidiyor.' },
      { t: 3, title: 'A kaçıyor', text: 'A temiz havaya çıkmak için tramola atıyor.' },
      { t: 3.8, title: 'Ö kapatıyor', text: 'Ö hemen tramola atıp yine A\'nın tam rüzgarüstüne geçiyor ve buna kapama diyoruz.' },
      { t: 8, title: 'A yine pis havada', text: 'Ö\'nün gölgesi yine A\'nın yelkenine düşüyor, yani A kaçamadı.' },
      { t: 10.2, title: 'İkinci deneme', text: 'A yeniden tramola atıyor, ama Ö de hemen ardından tramola atıp yine onun üstüne geçiyor.' },
      { t: 16, title: 'Fark büyüyor', text: 'Kesikli çizgiye bakarsan A\'nın her tramolada biraz daha geride kaldığını, Ö\'nün ise hep önde kaldığını görürsün.' },
      { t: 22, title: 'Özet', text: 'Öndeysen rakibinle şamandıra arasında kal. Rakibin yakındaysa tam rüzgarüstüne geç, buna sıkı kapama denir; çok öndeysen aynı kontrada kalman yeter, buna da gevşek kapama denir. Filonun geri kalanını da unutma.' }
    ],
    addBoat: { pin: { x: 300, y: 620 }, middle: { x: 640, y: 640 }, committee: { x: 840, y: 620 } }
  });

  // ---------- D3: pupada arkadan gölgeyle saldırı ----------
  S.push({
    id: 'd3-shadow-attack',
    category: 'Taktik', topic: 'Pupa',
    title: 'D3 · Pupada saldır: gölgeni öndeki teknenin yelkenine düşür',
    summary: 'Pupada rüzgar arkadan gelir. Arkadaki tekne öndekinin rüzgarını keser. Yeşil A, öndeki teknenin tam rüzgarüstüne geçer. Gölgesi öndekinin yelkenine düşer ve öndeki yavaşlar. A bir boydan fazla yaklaşır.',
    duration: 30,
    baseSpeed: 20,
    wind: 0,
    shadowLen: 110,   // pupada yelkenin gölgesi rüzgaraltına 3 boy kadar uzanır
    rungs: { boat: 'A', from: 4, down: true },
    marks: [{ x: 330, y: 640, label: 'Pupa şamandırası' }],
    boats: (() => {
      const O =
      { id: 'Ö', name: 'Öndeki: savunmuyor', role: 'hata', color: '#e76f51',
        start: { x: 640, y: 150, h: 210 }, v0: 20,
        segs: [{ mode: 'run', tack: 'starboard', dur: 30, turn: 0, note: '' }] };
      const A =
      { id: 'A', name: 'Gölgeyle saldırıyor', role: 'dogru', color: '#2a9d8f',
        start: { x: 690, y: 60, h: 210 }, v0: 20,
        segs: [
          { mode: 'run', tack: 'starboard', dur: 1, turn: 0 },
          { mode: 'heading', h: 245, dur: 4.6, turn: 0.8, note: 'Öndekinin rüzgarüstüne geç' },
          { mode: 'run', tack: 'starboard', angle: 156, dur: 24.4, turn: 0.8, note: 'Gölgem onun yelkeninde' }
        ] };
      return [A, O, ...fleetCopies(O, [{ dx: -150, dy: 10 }, { dx: -260, dy: -90 }, { dx: 140, dy: -150 }, { dx: -90, dy: -170 }], 1)];
    })(),
    steps: [
      { t: 0, title: 'Pupada rüzgar arkadan', text: 'Herkes pupada şamandıraya iniyor ve rüzgar arkadan esiyor. Her yelken rüzgaraltında bir gölge bırakır ve pupada bu gölge öne, aşağıya düşer.' },
      { t: 2, title: 'A hedefini seçiyor', text: 'Yeşil A öndeki turuncu Ö\'ye bakıyor ve onun tam rüzgarüstüne, yani arkasına geçmek için biraz daha pupaya dönüyor.' },
      { t: 6, title: 'Gölge yelkende', text: 'A tam rüzgarüstüne geçti ve gölgesi Ö\'nün yelkenine düşüyor. Ö\'nün rüzgarı azaldığı için yavaşlıyor, A ise temiz havada ve tam hızda.' },
      { t: 12, title: 'Fark kapanıyor', text: 'Kesikli çizgi kimin önde olduğunu gösteriyor. A her saniye biraz daha yaklaşıyor, Ö ise hiçbir şey yapmadan gölgede kalıyor.' },
      { t: 20, title: 'A yaklaştı', text: 'A bir boydan fazla yaklaştı ve Ö hâlâ gölgede. Arkadaki tekne öndekine çarpmamalı, buna Kural 12 diyoruz; şamandıraya kadar yan yana gelirlerse içte olan yer kazanır.' },
      { t: 26, title: 'Özet', text: 'Pupada arkadaysan bu senin silahın: öndekinin tam rüzgarüstüne geç ve gölgeni onun yelkenine düşür. Öndeysen de arkana bak, nasıl kaçacağını bir sonraki derste göreceksin.' }
    ],
    addBoat: { pin: { x: 560, y: 60 }, middle: { x: 660, y: 40 }, committee: { x: 800, y: 80 } },
    addBoatLabels: { pin: 'Önde', middle: 'Ortada', committee: 'Arkada' }
  });

  // ---------- D3b: pupada gölgeden kavançayla kaç ----------
  S.push({
    id: 'd3b-gybe-escape',
    category: 'Taktik', topic: 'Pupa',
    title: 'D3b · Pupada gölge üstündeyse: kavança at, temiz havaya kaç',
    summary: 'Pupada arkandaki tekne gölgesini senin yelkenine düşürürse yavaşlarsın. Çözüm kavança. Yeşil K kavança atar, gölgeden çıkar ve temiz havada tam hızla gider. Turuncu O aynı durumda devam eder, gölgede kalır ve geride kalır.',
    duration: 28,
    baseSpeed: 20,
    wind: 0,
    shadowLen: 140,   // pupada yelkenin gölgesi rüzgaraltına 3 boy kadar uzanır
    rungs: { boat: 'K', from: 8, down: true },
    marks: [{ x: 420, y: 660, label: 'Pupa şamandırası' }],
    boats: [
      { id: 'K', name: 'Kavançayla kaçıyor', role: 'dogru', color: '#2a9d8f',
        start: { x: 430, y: 175, h: 210 }, v0: 20,
        segs: [
          { mode: 'run', tack: 'starboard', dur: 4, turn: 0, note: 'Gölge üstümde' },
          { mode: 'run', tack: 'port', dur: 9, turn: 1.4, note: 'Kavança: gölgeden çık' },
          { mode: 'run', tack: 'starboard', dur: 15, turn: 1.4, note: 'Temiz havada' }
        ] },
      { id: 'O', name: 'Gölgede devam', role: 'hata', color: '#e76f51',
        start: { x: 760, y: 175, h: 210 }, v0: 20,
        segs: [{ mode: 'run', tack: 'starboard', dur: 28, turn: 0, note: 'HATA: gölgede devam' }] },
      // saldıranlar (gri filo): tam rüzgarüstünden gölgelerini düşürürler
      { id: '1', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 434, y: 66, h: 206 }, v0: 20,
        segs: [{ mode: 'run', tack: 'starboard', angle: 154, dur: 28, turn: 0 }] },
      { id: '2', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 764, y: 66, h: 206 }, v0: 20,
        segs: [{ mode: 'run', tack: 'starboard', angle: 154, dur: 18, turn: 0 }, { mode: 'heading', h: 235, dur: 4.5, turn: 1 },
          { mode: 'run', tack: 'starboard', dur: 5.5, turn: 1 }] },
      { id: '3', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 320, y: 10, h: 210 }, v0: 20,
        segs: [{ mode: 'run', tack: 'starboard', dur: 28, turn: 0 }] },
      { id: '4', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 920, y: 30, h: 210 }, v0: 20,
        segs: [{ mode: 'run', tack: 'starboard', dur: 28, turn: 0 }] }
    ],
    steps: [
      { t: 0, title: 'Arkanda biri var', text: 'Yeşil K ve turuncu O pupada iniyor ve ikisinin de tam arkasında, rüzgarüstünde bir tekne var. O teknelerin gölgesi K ile O\'nun yelkenine düştüğü için ikisi de yavaşlıyor.' },
      { t: 3, title: 'Arkana bak', text: 'Pupada sık sık arkana bak, çünkü arkadaki tekne seninle rüzgar arasına girdiyse rüzgarını kesiyor demektir.' },
      { t: 4.5, title: 'K kavança atıyor', text: 'K kavança atıp öbür kontraya geçiyor ve bir iki saniyede gölgeden çıkıyor. Kavançada bumba karşı tarafa geçer, o yüzden dikkatli ol.' },
      { t: 9, title: 'K temiz havada', text: 'K artık temiz havada ve tam hızda, O ise hâlâ gölgede ve arkadaki tekne ona yaklaşıyor.' },
      { t: 13.5, title: 'K tekrar kavança', text: 'K şamandıraya dönmek için yine kavança atıyor. Pupada kavança ucuzdur, çok az hız kaybettirir.' },
      { t: 20, title: 'Kim önde?', text: 'Kesikli çizgiye bakınca K\'nin O\'nun önüne geçtiğini görüyorsun, hiçbir şey yapmayan O ise geride kaldı.' },
      { t: 25, title: 'Özet', text: 'Pupada üstünde bir gölge varsa bekleme, kavança atıp temiz havaya kaç. Ama kavança atarken başka bir teknenin önünü kesme, çünkü iskele kontradaki tekne yol verir, buna Kural 10 diyoruz.' }
    ],
    addBoat: { pin: { x: 560, y: 60 }, middle: { x: 660, y: 40 }, committee: { x: 840, y: 80 } },
    addBoatLabels: { pin: 'Önde', middle: 'Ortada', committee: 'Arkada' }
  });

  // ---------- D4: pupa kapısı — kalabalık ucu değil, boş ucu seç ----------
  S.push({
    id: 'd4-gate-choice',
    category: 'Taktik', topic: 'Pupa',
    title: 'D4 · Pupa kapısı: kalabalık şamandırayı değil, boş olanı seç',
    summary: 'Pupa kapısında iki şamandıra vardır, istediğini dönersin. Filo hep aynı şamandıraya yığılırsa orada sıra olur. İçteki tekneler yer alır, dıştakiler bekler ve geniş döner. Yeşil D kavança atıp boş şamandırayı döner ve temiz havada orsaya çıkar. Turuncu Y kalabalığa gider, sıranın sonunda dışarıdan döner.',
    duration: 34,
    baseSpeed: 20,
    wind: 0,
    shadowLen: 110,
    rungs: { boat: 'D', from: 27 },
    marks: [{ x: 330, y: 480, label: 'Kapı · sol', zone: true }, { x: 600, y: 480, label: 'Kapı · sağ' }],
    boats: (() => {
      // sol şamandırayı sağa (saat yönünde) dönen sıra: doğudan gel, altından geç, batıdan orsaya çık
      const tight = { start: { x: 560, y: 80, h: 210 }, v0: 20, segs: [
        { mode: 'goto', x: 360, y: 460, dur: 40, rate: 60 },
        { mode: 'goto', x: 338, y: 508, dur: 6, rate: 120 },
        { mode: 'goto', x: 300, y: 492, dur: 6, rate: 120 },
        { mode: 'closehauled', tack: 'starboard', dur: 14, turn: 0.8 }
      ] };
      const Y =
      { id: 'Y', name: 'Kalabalığa gidiyor', role: 'hata', color: '#e76f51',
        start: { x: 560, y: 80, h: 210 }, v0: 20,
        segs: [
          { mode: 'goto', x: 432, y: 370, dur: 40, rate: 60 },
          { mode: 'goto', x: 394, y: 460, dur: 10, rate: 60, speed: 0.65, note: 'Sıra var, yavaşlıyor' },
          { mode: 'goto', x: 352, y: 530, dur: 6, rate: 120, note: 'Sıranın sonunda, dışarıdan' },
          { mode: 'goto', x: 300, y: 520, dur: 6, rate: 120, note: 'Geniş döndü' },
          { mode: 'closehauled', tack: 'starboard', dur: 14, turn: 0.8, note: 'HATA: sıranın arkasında' }
        ] };
      const D =
      { id: 'D', name: 'Boş şamandırayı seçti', role: 'dogru', color: '#2a9d8f',
        start: { x: 640, y: 70, h: 210 }, v0: 20,
        segs: [
          { mode: 'run', tack: 'starboard', dur: 3, turn: 0 },
          { mode: 'run', tack: 'port', dur: 5, turn: 1.4, note: 'Kavança: boş şamandıraya' },
          { mode: 'goto', x: 578, y: 465, dur: 30, rate: 60, note: 'Sağ şamandıra boş' },
          { mode: 'goto', x: 604, y: 508, dur: 6, rate: 120, note: 'Yakından dön' },
          { mode: 'goto', x: 640, y: 490, dur: 6, rate: 120 },
          { mode: 'closehauled', tack: 'port', dur: 14, turn: 0.8, note: 'Temiz havada orsa' }
        ] };
      return [D, Y, ...fleetTrain(tight, [-4, -3, -2, -1], 3.2, 20, 1).map(b => ({ ...b, noShadow: true }))];   // sıra bozulmasın
    })(),
    steps: [
      { t: 0, title: 'Kapıya iniyorsun', text: 'Pupa kapısında iki şamandıra var ve istediğini dönebilirsin, ama önündeki tekneler hep soldakine gidiyor.' },
      { t: 4, title: 'D kavança atıyor', text: 'Yeşil D soldaki şamandırada sıra oluşacağını görüyor ve kavança atıp sağdaki boş şamandıraya yöneliyor. Turuncu Y ise kalabalığın peşinden gidiyor.' },
      { t: 12, title: 'Soldaki şamandırada sıra', text: 'Soldaki şamandırada tekneler arka arkaya dönüyor. Bölgeye yan yana girersen içteki tekne yer alır, buna Kural 18 diyoruz, sonradan gelen de dışarıda kalır.' },
      { t: 22, title: 'D yakından dönüyor', text: 'D sağdaki şamandırayı tek başına ve yakından dönüyor, önü açık olduğu için temiz havada orsaya çıkıyor.' },
      { t: 25, title: 'Y dışarıdan dönüyor', text: 'Y sıranın sonunda beklerken yavaşladı ve içerisi dolu olduğu için geniş dönmek zorunda kaldı. Orsaya çıkınca da öndeki teknelerin arkasında kalıyor.' },
      { t: 30, title: 'Kim önde?', text: 'Kesikli çizgi kimin daha yukarıda olduğunu gösteriyor ve D önde, üstelik temiz havada ve kendi tarafında.' },
      { t: 32, title: 'Özet', text: 'Kapıya inerken iki şamandıraya da bak, kalabalık olanda sıra beklersin. Boş olanı seç ve yakından dön; hangi şamandıra rüzgara daha yakınsa o da avantajlıdır.' }
    ],
    addBoat: { pin: { x: 520, y: 40 }, middle: { x: 660, y: 30 }, committee: { x: 840, y: 60 } },
    addBoatLabels: { pin: 'Önde', middle: 'Ortada', committee: 'Arkada' }
  });

  // ---------- B8: Kural 18 ----------
  S.push({
    id: 'b8-rule18',
    category: 'Kurallar', topic: 'Şamandıra',
    title: 'B8 · Kural 18: Şamandıra yeri (zone ve bindirme)',
    summary: 'Şamandıranın 3 tekne boyu çevresi "zone"dur. İlk tekne zone\'a girdiği anda içte bindirmesi olan tekne "şamandıra yeri" (mark-room) kazanır; dıştaki tekne ona dönüş için yer vermek zorundadır.',
    duration: 17.5,
    baseSpeed: 40,
    wind: 0,
    marks: [{ x: 450, y: 250, label: 'Orsa şamandırası (iskelede bırak)', zone: true }],
    // Optimist kalabalığı: I'nın önünde ve arkasında aynı layline'dan gelen dizi, O'nun arkasında dıştan gelenler
    boats: (() => {
      const I =
      { id: 'I', name: 'İçteki · yer hakkı', role: 'hak', color: '#2a9d8f',
          start: { x: 830, y: 542, h: 315 }, v0: 40,
          segs: [
            { mode: 'closehauled', tack: 'starboard', dur: 9.3, turn: 0 },
            { mode: 'heading', h: 250, dur: 1.4, turn: 1.4 },
            { mode: 'run', tack: 'starboard', dur: 6.8, turn: 1.8 }
          ] };
      const O =
      { id: 'O', name: 'Dıştaki · yer verir', role: 'yol', color: '#e76f51',
          start: { x: 876, y: 502, h: 315 }, v0: 40,
          segs: [
            { mode: 'closehauled', tack: 'starboard', dur: 12.2, turn: 0 },
            { mode: 'heading', h: 250, dur: 1.6, turn: 1.4 },
            { mode: 'run', tack: 'starboard', dur: 3.7, turn: 1.8 }
          ] };
      return [I, O, ...fleetTrain(I, [-3.4, -1.8, 1.5, 3, 4.5], 1, 40, 1), ...fleetTrain(O, [1.5, 3], 1, 40, 6)];
    })(),
    steps: [
      { t: 0, title: 'İki tekne layline\'da', text: 'İki tekne de sancak kontrada yan yana şamandıraya geliyor ve yeşil, aşağıda ve şamandıraya daha yakın olduğu için içteki tekne. Kesikli daire üç tekne boyu büyüklüğünde, ona bölge diyoruz; gri filo da sıra halinde geliyor.' },
      { t: 7.6, title: 'Bölgeye giriş', text: 'İlk tekne bölgeye girdiği an bakılır: yan yanalar mı? Evet, yeşil içte, bu yüzden turuncu ona şamandırayı dönmesi için yer vermek zorunda, buna Kural 18 diyoruz. Sonra yan yanalık bozulsa bile bu hak devam eder.' },
      { t: 9.6, title: 'Dönüş', text: 'Yeşil şamandırayı yakından, turuncu ise dışarıdan ve daha geniş dönüyor. Turuncu yeşili sıkıştıramaz, sıkıştırırsa ceza alır.' },
      { t: 12.5, title: 'Şamandıradan sonra', text: 'Dönüş bitince Kural 18 de biter ve normal kurallar geçerli olur. Artık pupadayız ve kimin yukarıda, kimin aşağıda olduğuna bakıyoruz.' },
      { t: 14.5, title: 'Yeni kurallardan not', text: 'İlk tekne bölgeye girdiği an hak sahibi belli olur. Bölgenin içinde tramola atan ya da bölgeye arkadan giren tekne yer isteyemez, o yüzden içeriye burnunu sokma.' }
    ],
    addBoat: { pin: { x: 760, y: 612 }, middle: { x: 900, y: 612 }, committee: { x: 940, y: 482 } },
    addBoatLabels: { pin: 'Önde (iç)', middle: 'Arkada', committee: 'Dışta' }
  });

  /* ---------- Kurallar dersleri (kullanıcı 2026-11-29: "Kurallar grubunu doldur") ----------
     Kural 11, 12, 13, 15/16, ceza turu, erken çıkınca geri dönüş, bitiş hattı. Kurallar 2025-2028 (RRS):
     Bölüm 2 ihlali iki tur (K44.1), şamandıraya değme bir tur (K31), geri dönen ve ceza atan tekne yol verir (K22). */
  const GF = (id, x, y, tack, dur) => ({ id, name: 'Filo', color: '#b8c7d6', crowd: true, start: { x, y, h: tack === 'port' ? 45 : 315 }, v0: 30,
    segs: [{ mode: 'closehauled', tack, dur, turn: 0 }] });
  // ceza turu: rotadan başlayıp sağa (saat yönünde) 90°'lik dört dönüş = bir tam tur (bir tramola + bir kavança)
  const fullTurn = (h0, note) => [1, 2, 3, 4].map(k => ({ mode: 'heading', h: (h0 + 90 * k) % 360, dur: 0.95, turn: 0.95, note: k === 1 ? note : undefined }));

  // ---------- B2: Kural 11 ----------
  S.push({
    id: 'b2-rule11',
    category: 'Kurallar', topic: 'Yol hakkı',
    title: 'B2 · Kural 11: Rüzgarüstündeki tekne yol verir',
    summary: 'Aynı kontrada yan yana giden iki teknede rüzgarüstündeki tekne yol verir. Rüzgaraltındaki tekne orsa edebilir, ama yavaşça yapmalı ve öbürüne kaçacak yer bırakmalı.',
    duration: 16,
    baseSpeed: 30,
    wind: 0,
    boats: [
      { id: 'L', name: 'Rüzgaraltı', role: 'hak', color: '#2a9d8f',
        start: { x: 640, y: 600, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4, turn: 0 },
          { mode: 'heading', h: 340, dur: 3.5, turn: 1.6, note: 'Orsa ediyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.5, turn: 1.2 }
        ] },
      { id: 'W', name: 'Rüzgarüstü', role: 'yol', color: '#e76f51',
        start: { x: 678, y: 564, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4.3, turn: 0 },
          { mode: 'heading', h: 350, dur: 3.5, turn: 1.3, note: 'Yol veriyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.2, turn: 1.2 }
        ] },
      GF('1', 900, 470, 'starboard', 16), GF('2', 390, 650, 'starboard', 16)
    ],
    steps: [
      { t: 0, title: 'Aynı kontra, yan yana', text: 'İki tekne de sancak kontrada ve yan yana gidiyor. Yeşil L aşağıda, yani rüzgaraltında. Turuncu W yukarıda, yani rüzgarüstünde.' },
      { t: 2, title: 'Kim yol verir?', text: 'Aynı kontrada yan yana giden iki teknede rüzgarüstündeki tekne yol verir. Buna Kural 11 diyoruz. Yani W, L\'den uzak durmak zorunda.' },
      { t: 4, title: 'L orsa ediyor', text: 'L burnunu rüzgara doğru çeviriyor, buna orsa etmek diyoruz. L hak sahibi olduğu için bunu yapabilir.' },
      { t: 5, title: 'W de orsa ediyor', text: 'W hemen orsa edip L\'den uzak duruyor. Yapmasaydı çarpışırlardı ve ceza W\'ye yazılırdı.' },
      { t: 8, title: 'Yavaş orsa et', text: 'L de dikkatli olmalı. Rotasını değiştiren hak sahibi tekne öbürüne kaçacak yer bırakır, buna Kural 16 diyoruz. Bu yüzden L yavaşça orsa etti, birden dönmedi.' },
      { t: 12, title: 'Özet', text: 'Aynı kontrada yan yanaysanız yukarıdaki tekne yol verir. Rüzgaraltındaysan orsa edip rakibini yukarı itebilirsin. Rüzgarüstündeysen arayı açık tut.' }
    ],
    addBoat: { pin: { x: 520, y: 640 }, middle: { x: 760, y: 640 }, committee: { x: 880, y: 600 } },
    addBoatLabels: { pin: 'Aşağıda', middle: 'Arkada', committee: 'Yukarıda' }
  });

  // ---------- B3: Kural 12 ----------
  S.push({
    id: 'b3-rule12',
    category: 'Kurallar', topic: 'Yol hakkı',
    title: 'B3 · Kural 12: Arkadaki tekne yol verir',
    summary: 'Aynı kontrada biri öbürünün tam arkasındaysa arkadaki tekne yol verir. Arkadaki hızlıysa öndekinin kıçına binmez; yanından, tercihen rüzgaraltından temiz havaya geçer.',
    duration: 16,
    baseSpeed: 30,
    wind: 0,
    boats: [
      { id: 'F', name: 'Öndeki', role: 'hak', color: '#2a9d8f',
        start: { x: 640, y: 560, h: 315 }, v0: 30,
        segs: [{ mode: 'closehauled', tack: 'starboard', dur: 16, turn: 0 }] },
      { id: 'A', name: 'Arkadaki', role: 'yol', color: '#e76f51', noShadow: true,
        start: { x: 700, y: 620, h: 315 }, v0: 36,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 2.5, turn: 0, speed: 1.25 },
          { mode: 'heading', h: 296, dur: 4.5, turn: 1.0, speed: 1.25, note: 'Kıça binmez, yana kayar' },
          { mode: 'closehauled', tack: 'starboard', dur: 9, turn: 1.0, speed: 1.25 }
        ] },
      GF('1', 900, 440, 'starboard', 16), GF('2', 400, 660, 'starboard', 16)
    ],
    steps: [
      { t: 0, title: 'Biri arkada', text: 'İki tekne de sancak kontrada. Turuncu A, yeşil F\'nin tam arkasında ve sağanak aldığı için daha hızlı gidiyor.' },
      { t: 2, title: 'Kim yol verir?', text: 'Aynı kontrada arkadaki tekne öndekine yol verir. Buna Kural 12 diyoruz. A, F\'nin kıçına çarpamaz.' },
      { t: 3, title: 'A yana kayıyor', text: 'A burnunu biraz düşürüp F\'nin rüzgaraltına kayıyor. Hem yol vermiş oluyor, hem de F\'nin pis rüzgarından çıkıp temiz havaya geçiyor.' },
      { t: 8, title: 'Yan yana', text: 'A artık F\'nin yanında ve rüzgaraltında. Şimdi yan yanalar, o yüzden Kural 11 geçerli ve hak A\'ya geçti. Ama yeni hak kazanan tekne öbürüne kaçacak yer bırakır, buna Kural 15 diyoruz.' },
      { t: 12, title: 'Özet', text: 'Arkadaysan öndekinin kıçına binme. Yanından geç, tercihen rüzgaraltından. Öndeysen rotanda devam et, arkadaki sana yol verir.' }
    ],
    addBoat: { pin: { x: 520, y: 640 }, middle: { x: 760, y: 650 }, committee: { x: 880, y: 600 } },
    addBoatLabels: { pin: 'Aşağıda', middle: 'Arkada', committee: 'Yukarıda' }
  });

  // ---------- B4: Kural 13 ----------
  S.push({
    id: 'b4-rule13',
    category: 'Kurallar', topic: 'Yol hakkı',
    title: 'B4 · Kural 13: Tramola atan tekne yol verir',
    summary: 'Tramola atan tekne, rüzgara karşı geçtiği andan orsa rotasına oturana kadar herkese yol verir. Başka teknenin hemen önüne tramola atarsan o tekne kaçmak zorunda kalır ve ceza sana yazılır.',
    duration: 14,
    baseSpeed: 30,
    wind: 0,
    boats: [
      { id: 'H', name: 'Burnunun dibine', role: 'hata', color: '#e76f51',
        start: { x: 170, y: 600, h: 45 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 4.35, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 9.65, turn: 1.8, note: 'Çok yakın tramola' }
        ] },
      { id: 'S', name: 'Sancak kontra', role: 'hak', color: '#2a9d8f',
        start: { x: 430, y: 600, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 5.0, turn: 0 },
          { mode: 'heading', h: 350, dur: 2.8, turn: 0.8, note: 'Kaçmak zorunda kaldı' },
          { mode: 'closehauled', tack: 'starboard', dur: 6.2, turn: 1.2 }
        ] },
      { id: 'D', name: 'Erken ve geniş', role: 'dogru', color: '#c77dff',
        start: { x: 560, y: 600, h: 45 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 3.0, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 11, turn: 1.8, note: 'Geniş yerde tramola' }
        ] },
      { id: 'R', name: 'Sancak kontra', role: 'hak', color: '#1f77b4',
        start: { x: 860, y: 600, h: 315 }, v0: 30,
        segs: [{ mode: 'closehauled', tack: 'starboard', dur: 14, turn: 0 }] }
    ],
    steps: [
      { t: 0, title: 'İki iskele tekne', text: 'Turuncu H ve mor D iskele kontrada. İkisi de sancak kontradaki bir teknenin önüne tramola atacak. Bakalım hangisi doğru yapıyor.' },
      { t: 3, title: 'D erken tramola atıyor', text: 'D, mavi R\'ye daha çok uzakken tramola atıyor. Tramolası bittiğinde R\'nin önünde ve rüzgaraltında geniş bir yer var.' },
      { t: 4.4, title: 'H çok yakın', text: 'H ise yeşil S\'nin burnunun dibine tramola atıyor. Tramola atan tekne, orsa rotasına oturana kadar herkese yol verir. Buna Kural 13 diyoruz.' },
      { t: 6, title: 'S kaçmak zorunda', text: 'H tramola atarken yavaşladı ve S\'nin önünde kaldı. S çarpmamak için orsa edip kaçıyor. Bu yüzden H kuralı çiğnedi ve ceza turu atması gerekir.' },
      { t: 10, title: 'Özet', text: 'Bir teknenin önüne tramola atacaksan erken at ve en az iki boy yer bırak. Tramolanı bitirip hızlanana kadar o tekne sana yaklaşmamalı.' }
    ],
    addBoat: { pin: { x: 300, y: 640 }, middle: { x: 520, y: 650 }, committee: { x: 760, y: 640 } }
  });

  // ---------- B6: Kural 15 ve 16 ----------
  S.push({
    id: 'b6-rule15-16',
    category: 'Kurallar', topic: 'Yol hakkı',
    title: 'B6 · Kural 16: Hak sahibi de kaçacak yer bırakır',
    summary: 'Hak sahibi tekne rotasını değiştirirse öbür tekneye kaçacak yer bırakır. İskele tekne arkadan geçmeye çalışırken sancak tekne bordalayıp onun yolunu kesemez. Yeni hak kazanan tekne de öbürüne kaçacak zaman verir.',
    duration: 13,
    baseSpeed: 30,
    wind: 0,
    boats: [
      { id: 'S', name: 'Sancak · yolu kesiyor', role: 'hata', color: '#e76f51',
        start: { x: 680, y: 560, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4.4, turn: 0 },
          { mode: 'heading', h: 255, dur: 2.2, turn: 1.0, note: 'Bordalayıp yolunu kesiyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 6.4, turn: 1.4 }
        ] },
      { id: 'P', name: 'İskele · arkadan geçiyor', role: 'yol', color: '#2a9d8f',
        start: { x: 340, y: 560, h: 45 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 3.6, turn: 0 },
          { mode: 'heading', h: 100, dur: 1.4, turn: 1.0, note: 'Arkasından geçecek' },
          { mode: 'heading', h: 160, dur: 2.2, turn: 0.9, note: 'Kaçmak zorunda kaldı' },
          { mode: 'closehauled', tack: 'port', dur: 5.8, turn: 1.6 }
        ] },
      GF('1', 880, 640, 'starboard', 13), GF('2', 300, 690, 'starboard', 13)
    ],
    steps: [
      { t: 0, title: 'Kesişen iki tekne', text: 'Yeşil P iskele kontrada, turuncu S sancak kontrada. Kural 10 der ki iskele kontradaki P yol verir.' },
      { t: 3.6, title: 'P arkadan geçecek', text: 'P erken davranıp bordalıyor ve S\'nin arkasından geçmeye başlıyor. Doğru yapıyor.' },
      { t: 4.6, title: 'S yolunu kesiyor', text: 'Ama S de bordalayıp P\'nin gittiği yere dönüyor. P\'yi kaçırmamak, yarışta geride bırakmak istiyor.' },
      { t: 5.6, title: 'Kural 16', text: 'Hak sahibi tekne rotasını değiştirirse öbür tekneye kaçacak yer bırakır. Buna Kural 16 diyoruz. P zor kaçtı, bu yüzden kuralı çiğneyen S oldu.' },
      { t: 8.5, title: 'Kural 15', text: 'Bir de Kural 15 var. Tramola atıp ya da arkadan gelip yeni hak kazanan tekne, öbürüne kaçması için zaman verir. Yani hak senin olsa bile rakibini sıkıştırmak için birden dönemezsin.' },
      { t: 11, title: 'Özet', text: 'Hak sende olsa bile rotanı yavaş değiştir ve rakibine kaçacak yer bırak. Hak kazandığın an rakibin hemen kaçamayabilir, ona zaman ver.' }
    ],
    addBoat: { pin: { x: 300, y: 640 }, middle: { x: 520, y: 650 }, committee: { x: 760, y: 640 } }
  });

  // ---------- B11: Ceza turu ----------
  S.push({
    id: 'b11-penalty-turns',
    category: 'Kurallar', topic: 'Ceza ve geri dönüş',
    title: 'B11 · Ceza turu: bir tur mu, iki tur mu?',
    summary: 'Şamandıraya değen tekne bir tur ceza atar (Kural 31). Başka bir tekneye karşı yol hakkı kuralını çiğneyen tekne iki tur atar (Kural 44). Önce diğer teknelerden uzaklaş, hemen at; tur atarken herkese yol ver.',
    duration: 20,
    baseSpeed: 30,
    wind: 0,
    marks: [{ x: 330, y: 270, label: 'Şamandıra', zone: false, soft: true }],
    boats: [
      { id: 'T', name: 'Şamandıraya değdi', role: 'hata', color: '#e76f51',
        start: { x: 448, y: 369, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 7, turn: 0, note: 'Şamandıraya değdi' },
          { mode: 'heading', h: 225, dur: 2.2, turn: 1.6 },
          { mode: 'run', tack: 'starboard', dur: 1.2, turn: 0.6 },
          ...fullTurn(210, 'Bir tur ceza'),
          { mode: 'run', tack: 'starboard', dur: 5.8, turn: 0.4 }
        ] },
      { id: 'S', name: 'Sancak kontra', role: 'hak', color: '#2a9d8f',
        start: { x: 820, y: 620, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4.7, turn: 0 },
          { mode: 'heading', h: 350, dur: 1.9, turn: 0.6, note: 'Kaçmak zorunda kaldı' },
          { mode: 'closehauled', tack: 'starboard', dur: 13.4, turn: 1.0 }
        ] },
      { id: 'P', name: 'Geç kaldı', role: 'hata', color: '#c77dff',
        start: { x: 560, y: 620, h: 45 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 4.3, turn: 0 },
          { mode: 'heading', h: 115, dur: 1.8, turn: 0.7, note: 'Son anda kaçtı' },
          { mode: 'closehauled', tack: 'port', dur: 2.4, turn: 1.0 },
          ...fullTurn(45, 'İki tur ceza'), ...fullTurn(45),
          { mode: 'closehauled', tack: 'port', dur: 3.9, turn: 0.4 }
        ] }
    ],
    steps: [
      { t: 0, title: 'İki ayrı olay', text: 'Kuralı çiğneyen tekne ceza turu atarak yarışa devam edebilir. Solda turuncu T şamandırayı dönüyor. Sağda iskele kontradaki mor P, sancak kontradaki yeşil S\'ye doğru gidiyor.' },
      { t: 5.2, title: 'T şamandıraya değdi', text: 'T şamandıraya çok yakından geçti ve teknesiyle ona değdi. Şamandıraya değmek yasak, buna Kural 31 diyoruz.' },
      { t: 5.8, title: 'P geç kaldı', text: 'P yol vermesi gerekirken son ana kadar bekledi. S çarpmamak için orsa etmek zorunda kaldı ve protesto diye bağırdı. P, Kural 10\'u çiğnedi.' },
      { t: 8.7, title: 'İki tur', text: 'Başka bir tekneye karşı kural çiğneyen tekne iki tur atar. Buna Kural 44 diyoruz. P, S\'den uzaklaştı ve hemen arka arkaya iki tur atmaya başladı.' },
      { t: 10.5, title: 'Bir tur', text: 'Şamandıraya değen tekne ise bir tur atar. T şamandıradan biraz uzaklaşıp hemen tam bir tur atıyor. Bir turun içinde bir tramola ve bir kavança vardır.' },
      { t: 14.5, title: 'Tur atarken yol ver', text: 'Ceza turu atan tekne herkese yol verir. Yanında başka tekne varsa önce açık bir yere çık, sonra turunu at.' },
      { t: 17.5, title: 'Özet', text: 'Şamandıraya değersen bir tur, başka tekneye karşı kural çiğnersen iki tur. Bekleme: uzaklaş, hemen at, kimseye engel olma.' }
    ],
    addBoat: { pin: { x: 520, y: 650 }, middle: { x: 700, y: 650 }, committee: { x: 900, y: 640 } }
  });

  // ---------- Start 29: erken çıktın, geri dön (2026-12-17 yeniden) ----------
  S.push({
    id: 'a13-ocs-return',
    category: 'Kurallar', topic: 'Ceza ve geri dönüş',
    title: 'Erken çıktın: geri dön, yeniden start al',
    summary: 'Start işaretinde teknenin bir parçası start hattının önündeyse erken çıkmışsındır. Hakem botu X bayrağını çeker ve bir ses verir. Geri dönüp tamamen hattın gerisine geçersin, sonra yeniden start alırsın. Geri dönerken start alan herkese yol verirsin, bu Kural 21. Turuncu E yelkenini erken doldurur ve erken çıkar. Yeşil D doğru anda doldurur ve tam start\'ta hatta olur.',
    duration: 34,
    baseSpeed: 40, tau: 1.0,
    goBefore: 4.0,
    wind: 0,
    line: { pin: { x: 120, y: 440 }, boat: { x: 820, y: 440 } },
    startAt: 20,
    recall: { from: 20, to: 25 },
    committeeLabel: 'right',
    boats: [
      { id: 'E', name: 'Erken çıkan', role: 'hata', color: '#e76f51',
        start: { x: 500, y: 500, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 16, speed: 0.004, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5, turn: 0.8, note: 'Erken doldurdu' },
          { mode: 'heading', h: 200, dur: 4.5, turn: 2.0, speed: 0.8, note: 'Geri dönüyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.5, turn: 2.0, note: 'Yeniden start' }
        ] },
      { id: 'D', name: 'Zamanında', role: 'dogru', color: '#2a9d8f',
        start: { x: 580, y: 500, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 17, speed: 0.004, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 17, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 40 },
    leeway: { from: 0, rate: 0.3, ang: 75 },
    crowd: [{ slot: 0.70, back: 26 }, { slot: 0.77, back: 26 }, { slot: 0.84, back: 26 }, { slot: 0.91, back: 30 }, { slot: 0.74, row: 1, back: 10 }, { slot: 0.85, row: 1, back: 20 }],
    steps: [
      { t: 0, title: 'Start\'a 20 saniye', text: 'Filo start hattının gerisinde bekliyor. Hazırlık bayrağı P bayrağı. Erken çıkan geri dönüp hattı yeniden geçer. Turuncu E pin tarafında, yeşil D ortada.' },
      { t: 16, title: 'E erken doldurdu', text: 'E yelkenini 4 saniye kala doldurdu. Bu çok erken. D ise biraz daha bekliyor.' },
      { t: 17, title: 'D doğru anda', text: 'D yelkenini 3 saniye kala dolduruyor. Tam start\'ta start hattına varır.' },
      { t: 20, title: 'Start: X bayrağı', text: 'Start işaretinde E\'nin burnu start hattının önündeydi. Hakem botu X bayrağını çekti ve bir ses verdi. Bu bayrak, erken çıkan tekne var demek.' },
      { t: 21, title: 'E geri dönüyor', text: 'Erken çıktığını anlayan tekne hemen geri döner. Tamamen start hattının gerisine geçmesi gerekir. E pin tarafından dönüyor, çünkü orası boş.' },
      { t: 23, title: 'Herkese yol ver', text: 'Geri dönen tekne, start alan bütün teknelere yol verir. Bu Kural 21. Filonun içinden geri dönmeye çalışma, boş tarafa git.' },
      { t: 25, title: 'Tamamen geride', text: 'E artık tamamen start hattının gerisinde. Hakem botu da X bayrağını indirdi. Şimdi E yeniden start alabilir.' },
      { t: 29, title: 'Yeniden start', text: 'E start hattını yeniden geçti ve artık yarışta. Ama bu arada filo çok uzaklaştı.' },
      { t: 30.5, title: 'Özet', text: 'E birkaç saniye önce çıktı, ama sonunda herkesin gerisinde kaldı. Emin değilsen yarım boy geride bekle. Erken çıktıysan beklemeden hemen dön.' }
    ],
    addBoat: { pin: { x: 220, y: 560 }, middle: { x: 470, y: 560 }, committee: { x: 740, y: 560 } },
    startSlots: { pin: [0.35], middle: [0.5], committee: [0.9] },
    expectEarly: ['E']
  });

  // ---------- Start 30: genel geri çağırma (yeni ders, 2026-12-17) ----------
  {
    // erken çıkan filo teknesi: bekler, erken doldurur, start'tan sonra döner ve geri gelip bekler
    const FB = (id, x, y, fill, turnAt, back) => ({ id, name: 'Filo', color: '#b8c7d6', crowd: true, start: { x, y, h: 345 }, v0: 0,
      segs: [
        { mode: 'hold', h: 345, dur: fill, speed: 0.004, turn: 0 },
        { mode: 'closehauled', tack: 'starboard', dur: turnAt - fill, turn: 0.8 },
        { mode: 'heading', h: 180, dur: back, turn: 2.2, speed: 0.7 },
        { mode: 'hold', h: 345, dur: 40 - turnAt - back, speed: 0.004, turn: 2.0 }
      ] });
    S.push({
      id: 'st30-general-recall',
      category: 'Kurallar', topic: 'Start',
      title: 'Genel geri çağırma: herkes geri döner',
      summary: 'Start\'ta filonun çoğu erken çıkarsa hakem kimin erken çıktığını ayıramaz ve start\'ı tekrarlar. Buna genel geri çağırma denir. Hakem botu genel geri çağırma bayrağını çeker ve iki ses verir. Herkes geri döner ve yeni start\'a hazırlanır. Yeşil G sesleri duyar, hemen döner. Turuncu H dinlemez, devam eder ve uzaklaşır.',
      duration: 40,
      baseSpeed: 40, tau: 1.0,
      wind: 0,
      line: { pin: { x: 140, y: 440 }, boat: { x: 840, y: 440 } },
      startAt: 15,
      genelGeri: { from: 15.5, to: 34 },
      committeeLabel: 'right',
      expectEarly: ['H', '1', '2', '3', '4', '5', '6'],
      boats: [
        { id: 'G', name: 'Sesleri duyan', role: 'dogru', color: '#2a9d8f',
          start: { x: 600, y: 497, h: 345 }, v0: 0,
          segs: [
            { mode: 'hold', h: 345, dur: 12.4, speed: 0.004, turn: 0 },
            { mode: 'closehauled', tack: 'starboard', dur: 4.6, turn: 0.8 },
            { mode: 'heading', h: 180, dur: 4.5, turn: 2.2, speed: 0.7, note: 'İki ses: geri dönüyor' },
            { mode: 'hold', h: 345, dur: 18.5, speed: 0.004, turn: 2.0, note: 'Yeni start\'a hazır' }
          ] },
        { id: 'H', name: 'Dinlemeyen', role: 'hata', color: '#e76f51',
          start: { x: 440, y: 488, h: 345 }, v0: 0,
          segs: [
            { mode: 'hold', h: 345, dur: 10, speed: 0.004, turn: 0 },
            { mode: 'closehauled', tack: 'starboard', dur: 13, turn: 0.8, note: 'Dinlemiyor, devam ediyor' },
            { mode: 'heading', h: 180, dur: 9, turn: 2.2, speed: 0.5, note: 'Geç fark etti' },
            { mode: 'hold', h: 345, dur: 8, speed: 0.004, turn: 2.0 }
          ] },
        FB('1', 370, 486, 11.6, 17.0, 6.5),
        FB('2', 510, 487, 11.2, 16.6, 6.5),
        FB('3', 670, 486, 11.4, 17.2, 6.5),
        FB('4', 730, 488, 11.8, 17.6, 6.5),
        FB('5', 790, 486, 11.6, 18.0, 6.5),
        FB('6', 585, 540, 11.4, 17.8, 5.5),
        FB('7', 440, 545, 12.0, 18.0, 5.0)
      ],
      steps: [
        { t: 0, title: 'Start\'a 15 saniye', text: 'Filo start hattının dibinde ve herkes çok sabırsız. Yeşil G hattın yarım boy gerisinde bekliyor.' },
        { t: 11.2, title: 'Filo erken dolduruyor', text: 'Ortadaki tekneler 4 saniye kala yelkenlerini doldurdu. Bu çok erken. G biraz daha bekliyor.' },
        { t: 12.4, title: 'G doğru anda', text: 'G yelkenini 3 saniye kala dolduruyor. Tam start\'ta start hattına varır.' },
        { t: 15, title: 'START', text: 'Start işaretinde filonun çoğu hattın önündeydi. Hakem bu kadar teknenin numarasını tek tek göremez.' },
        { t: 15.5, title: 'Genel geri çağırma', text: 'Hakem botu genel geri çağırma bayrağını çekti ve iki ses verdi. Bu, start sayılmadı demek. Herkes geri döner, yeni start yapılacak.' },
        { t: 18, title: 'Herkes dönüyor', text: 'G iki sesi duydu ve hemen dönüyor. Filo da dönüyor. Dönerken çevrene bak, başka teknelere çarpma.' },
        { t: 23, title: 'H geç fark etti', text: 'Turuncu H sesleri duymadı ya da dinlemedi ve devam etti. Ancak şimdi fark ediyor. Start hattından çok uzaklaştı. Yeni start\'a yetişmekte zorlanır.' },
        { t: 28, title: 'Yeni start', text: 'Bayrak inince, bir dakika sonra yeni start için uyarı işareti gelir. Yeni start\'ta hazırlık bayrağı çoğu zaman U ya da siyah olur. O zaman son dakikada hattı geçen yarıştan çıkar.' },
        { t: 34, title: 'Özet', text: 'Start\'tan sonra hep hakem botunu dinle. Bir ses, erken çıkan var demek. İki ses ve üçgen bayrak, herkes geri demek. Yeni start\'ta daha temkinli ol.' }
      ],
      addBoat: { pin: { x: 260, y: 580 }, middle: { x: 490, y: 580 }, committee: { x: 740, y: 580 } },
      startSlots: { pin: [0.2], middle: [0.5], committee: [0.85] }
    });
  }

  // ---------- Start 34: hafif havada start (yeni ders, 2026-12-17) ----------
  S.push({
    id: 'st34-light-air',
    category: 'Taktik', topic: 'Start',
    title: 'Hafif havada start: erken doldur, hızını koru',
    summary: 'Hafif havada tekne çok yavaş hızlanır ve durursa yeniden hızlanması uzun sürer. Bu yüzden hattın biraz daha gerisinde, yavaş da olsa ilerleyerek bekle ve yelkeni daha erken doldur. Yeşil L bir buçuk boy geride hiç durmadan bekler, 9 saniye kala doldurur ve start\'ta tam hızla geçer. Turuncu D sert havadaki gibi hattın dibinde durur, 3 saniye kala doldurur ama hızlanamaz. Start\'ta L\'nin yarı hızında kalır.',
    duration: 42,
    baseSpeed: 22, tau: 4.0,
    windKn: 4,
    goBefore: 9,
    wind: 0,
    line: { pin: { x: 220, y: 440 }, boat: { x: 820, y: 440 } },
    startAt: 30,
    committeeLabel: 'upright',
    rungs: { boat: 'L', from: 33 },
    boats: [
      { id: 'L', name: 'Hızını koruyan', role: 'dogru', color: '#2a9d8f',
        start: { x: 470, y: 555, h: 345 }, v0: 2,
        segs: [
          { mode: 'hold', h: 345, dur: 21, speed: 0.03, turn: 0, note: 'Bir buçuk boy geride, yavaşça ilerliyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 21, turn: 1.2, note: 'Erken doldurdu' }
        ] },
      { id: 'D', name: 'Dibinde duran', role: 'hata', color: '#e76f51',
        start: { x: 640, y: 476, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 27, speed: 0.004, turn: 0, note: 'Hattın dibinde duruyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 15, turn: 1.2, note: 'Hızlanamıyor' }
        ] }
    ],
    crowdLife: { gap: 38 },
    crowd: [
      { slot: 0.08, back: 24 }, { slot: 0.17, back: 24 }, 
      { slot: 0.53, back: 24 }, { slot: 0.73, back: 24 }, { slot: 0.82, back: 24 }, { slot: 0.91, back: 24 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: hafif rüzgar', text: 'Rüzgar çok hafif, 4 knot. Hafif havada tekne çok yavaş hızlanır. Durursan yeniden hızlanman uzun sürer.' },
      { t: 6, title: 'L hiç durmuyor', text: 'Yeşil L hattın bir buçuk boy gerisinde. Yelkenini biraz doldurup yavaşça ilerliyor. Böylece tekne hiç durmuyor ve dümen tutuyor.' },
      { t: 12, title: 'D hattın dibinde durdu', text: 'Turuncu D sert havadaki gibi hattın dibinde durdu. Yelkeni boş, tekne neredeyse hiç kıpırdamıyor.' },
      { t: 21, title: '9 saniye kala doldur', text: 'L yelkenini dolduruyor. Hafif havada erken doldurmak gerekir, çünkü tekne hızlanmak için çok zaman ister.' },
      { t: 27, title: 'D 3 saniye kala dolduruyor', text: 'D yelkenini 3 saniye kala doldurdu. Sert havada bu yeterdi. Ama hafif havada tekne bu kadar sürede hızlanamaz.' },
      { t: 30, title: 'START', text: 'L start hattını tam hızla geçiyor. D start hattına bir saniye geç varıyor ve hızı L\'nin yarısı kadar.' },
      { t: 36, title: 'Kim önde?', text: 'Kesikli çizgi farkı gösteriyor. L hızını start\'ta aldığı için öne geçti. D hızlanana kadar L yarım boydan fazla açıldı.' },
      { t: 39, title: 'Özet', text: 'Hafif havada hattın biraz daha gerisinde bekle ve hiç durma. Yelkeni erken doldur. Hızın start\'tan daha önemli.' }
    ],
    addBoat: { pin: { x: 300, y: 580 }, middle: { x: 520, y: 580 }, committee: { x: 740, y: 580 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- Start 35: akıntıda start (yeni ders, 2026-12-17) ----------
  S.push({
    id: 'st35-current',
    category: 'Taktik', topic: 'Start',
    title: 'Akıntıda start: akıntı seni start hattına iter',
    summary: 'Akıntı bütün tekneleri aynı yöne taşır. Akıntı start hattına doğru akıyorsa, beklerken bile start hattına yaklaşırsın. O zaman hattın daha gerisinde bekle ve yelkeni daha geç doldur. Turuncu C her zamanki gibi yarım boy geride bekler, akıntı onu hattın önüne iter ve geri dönemez. Yeşil A üç boy geride bekler, akıntıyla start hattına yaklaşır, 3 saniye kala doldurur ve tam start\'ta start hattındadır.',
    duration: 40,
    baseSpeed: 40, tau: 1.0,
    windKn: 8,
    goBefore: 2,
    wind: 0,
    current: { to: 0, rate: 4, label: 'Akıntı', dy: -170 },
    line: { pin: { x: 220, y: 440 }, boat: { x: 820, y: 440 } },
    startAt: 30,
    recall: { from: 30, to: 37.5 },
    committeeLabel: 'right',
    expectEarly: ['C'],
    boats: [
      { id: 'A', name: 'Geride bekleyen', role: 'dogru', color: '#2a9d8f',
        start: { x: 590, y: 612, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 27.7, speed: 0.004, turn: 0, note: 'Üç boy geride, akıntı yaklaştırıyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 12.3, turn: 0.8 }
        ] },
      { id: 'C', name: 'Akıntıya kapılan', role: 'hata', color: '#e76f51',
        start: { x: 720, y: 500, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 10, speed: 0.004, turn: 0, note: 'Yarım boy geride' },
          { mode: 'back', h: 345, dur: 14, speed: 0.1, note: 'Geri gitmeye çalışıyor' },
          { mode: 'hold', h: 345, dur: 6, speed: 0.004, turn: 0, note: 'Hâlâ hattın önünde' },
          { mode: 'closehauled', tack: 'starboard', dur: 2, turn: 0.8 },
          { mode: 'heading', h: 180, dur: 8, turn: 2.2, speed: 0.7, note: 'Erken çıktı: geri dönüyor' }
        ] },
      { id: '1', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 300, y: 614, h: 345 }, v0: 0,
        segs: [{ mode: 'hold', h: 345, dur: 27.7, speed: 0.004, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 12.3, turn: 0.8 }] },
      { id: '2', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 360, y: 608, h: 345 }, v0: 0,
        segs: [{ mode: 'hold', h: 345, dur: 28.0, speed: 0.004, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 12.0, turn: 0.8 }] },
      { id: '3', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 420, y: 616, h: 345 }, v0: 0,
        segs: [{ mode: 'hold', h: 345, dur: 27.6, speed: 0.004, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 12.4, turn: 0.8 }] },
      { id: '4', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 480, y: 610, h: 345 }, v0: 0,
        segs: [{ mode: 'hold', h: 345, dur: 27.9, speed: 0.004, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 12.1, turn: 0.8 }] },
      { id: '5', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 660, y: 612, h: 345 }, v0: 0,
        segs: [{ mode: 'hold', h: 345, dur: 27.8, speed: 0.004, turn: 0 }, { mode: 'closehauled', tack: 'starboard', dur: 12.2, turn: 0.8 }] }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: akıntı var', text: 'Mavi oklar akıntıyı gösteriyor. Su, start hattına doğru akıyor ve bütün tekneleri start hattına doğru taşıyor. Yelkenin boşken bile ilerlersin.' },
      { t: 5, title: 'Akıntıyı nasıl anlarsın?', text: 'Start\'tan önce pin şamandırasına ya da hakem botunun zincirine bak. Su şamandıranın yanından akıyorsa akıntı vardır. Demirli tekne de akıntıya göre döner.' },
      { t: 10, title: 'C hattın önüne sürüklendi', text: 'Turuncu C her zamanki gibi yarım boy geride bekledi. Ama akıntı onu itti ve burnu hattın önüne geçti.' },
      { t: 13, title: 'Geri gitmek zor', text: 'C yelkenini ters basıp geri gitmeye çalışıyor. Ama akıntı onu yeniden itiyor. Geri giden tekne herkese yol verir, bu Kural 21.' },
      { t: 18, title: 'A geride ve rahat', text: 'Yeşil A üç boy geride bekledi. Akıntı onu da yaklaştırdı. Şimdi bir boy geride ve tam doğru yerde.' },
      { t: 27, title: '3 saniye kala doldur', text: 'A yelkenini dolduruyor. Akıntı da onu ittiği için 3 saniye yeter.' },
      { t: 30, title: 'START', text: 'A tam start\'ta start hattında. C start işaretinde hattın önündeydi, erken çıktı. Hakem botu X bayrağını çekti.' },
      { t: 32, title: 'C geri dönüyor', text: 'C geri dönüp hattın gerisine geçmek zorunda. Akıntıya karşı bu çok uzun sürer.' },
      { t: 37, title: 'Özet', text: 'Akıntı start hattına doğru akıyorsa daha geride bekle ve yelkeni daha geç doldur. Start\'tan önce akıntıya bak.' }
    ],
    addBoat: { pin: { x: 300, y: 620 }, middle: { x: 520, y: 620 }, committee: { x: 740, y: 620 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- E4: Bitiş hattı ----------
  S.push({
    id: 'e4-finish-line',
    category: 'Kurallar', topic: 'Bitiş',
    title: 'E4 · Bitiş hattı: yakın uca git',
    summary: 'Bitiş hattı da start hattı gibi rüzgara tam dik değildir. Rüzgaraltında kalan uç sana daha yakındır, oradan bitir. Son boyda rüzgara dönüp süzülerek geç; teknenin herhangi bir yeri hattı geçtiği an bitirmiş olursun.',
    duration: 15,
    baseSpeed: 30,
    wind: 0,
    line: { pin: { x: 260, y: 320 }, boat: { x: 740, y: 180 }, finish: true },
    rungs: { boat: 'D', from: 1, to: 6.4 },
    boats: [
      { id: 'D', name: 'Yakın uç', role: 'dogru', color: '#2a9d8f',
        start: { x: 520, y: 470, h: 315 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 6.4, turn: 0 },
          { mode: 'heading', h: 0, dur: 2.2, turn: 0.6, note: 'Rüzgara dön, süzül' },
          { mode: 'heading', h: 285, dur: 6.4, turn: 1.6, note: 'Bitirdi, uzaklaşıyor' }
        ] },
      { id: 'Y', name: 'Uzak uç', role: 'hata', color: '#e76f51',
        start: { x: 880, y: 470, h: 315 }, v0: 30,
        segs: [{ mode: 'closehauled', tack: 'starboard', dur: 15, turn: 0 }] },
      GF('1', 760, 570, 'starboard', 15)
    ],
    steps: [
      { t: 0, title: 'Bitişe geliyoruz', text: 'Son ayaktayız ve bitiş hattı önümüzde. Bir ucunda hakem botu, öbür ucunda bitiş şamandırası var. Yeşil D ile turuncu Y aynı hızla gidiyor ve merdivende aynı basamakta.' },
      { t: 2, title: 'Hangi uç yakın?', text: 'Bitiş hattı da rüzgara tam dik değil. Şamandıra ucu rüzgaraltında kalıyor, yani sana daha yakın. Starttaki avantajlı ucun tersi gibi düşün: bitişte rüzgaraltındaki uç kazandırır.' },
      { t: 4.5, title: 'D yakın uca gidiyor', text: 'D bitiş şamandırasına doğru gidiyor. Y ise uzaktaki hakem botu ucuna gidiyor.' },
      { t: 6.4, title: 'Rüzgara dön, süzül', text: 'D bitişe bir boy kala burnunu rüzgara çeviriyor ve süzülerek geçiyor. Böylece burnu bitiş hattına daha çabuk varıyor.' },
      { t: 7.8, title: 'D bitirdi', text: 'Teknenin herhangi bir yeri bitiş hattını geçtiği an yarışı bitirmiş olursun. D bitirdi, Y ise hâlâ yolda.' },
      { t: 11.8, title: 'Özet', text: 'Y, D ile aynı hızda gitti ama iki boy geride bitirdi. Bitişe gelirken iki uca da bak, yakın uca git. Bitirince hattan uzaklaş, arkadan gelenlere engel olma.' }
    ],
    addBoat: { pin: { x: 520, y: 640 }, middle: { x: 700, y: 650 }, committee: { x: 900, y: 640 } },
    addBoatLabels: { pin: 'Solda', middle: 'Ortada', committee: 'Sağda' }
  });

  // ---------- E1: geniş gir, dar çık ----------
  S.push({
    id: 'e1-wide-in-tight-out',
    category: 'Taktik', topic: 'Şamandıra',
    title: 'E1 · Pupa şamandırası: geniş gir, dar çık',
    summary: 'Pupa şamandırasını dönerken önce biraz dışarı açıl, sonra yumuşak bir yayla dön ve şamandırayı orsaya dönmüş hâlde, dibinden sıyırarak çık. Yeşil D böyle döner ve yukarıda çıkar. Turuncu Y şamandıraya dümdüz gelir, dibinde sert döner ve dışarı savrulur. Aşağıda kalır, arkasındaki tekne içeriden geçer.',
    duration: 34,
    baseSpeed: 20,
    wind: 0,
    rungs: { boat: 'D', from: 26 },
    marks: [{ x: 330, y: 450, label: 'Şamandıra · D', zone: true }, { x: 680, y: 450, label: 'Şamandıra · Y', zone: true }],
    boats: (() => {
      // şamandıra sancakta bırakılır (saat yönünde): doğudan gelinir, altından geçilir, batıdan orsaya çıkılır
      const wide = (mx, my) => [
        { mode: 'run', tack: 'starboard', dur: 11, turn: 0 },
        { mode: 'goto', x: mx + 85, y: my - 30, dur: 8, rate: 60, note: 'Önce dışarı açıl' },
        { mode: 'goto', x: mx + 45, y: my + 34, dur: 6, rate: 70, note: 'Yumuşak yay' },
        { mode: 'goto', x: mx - 4, y: my + 22, dur: 6, rate: 70, note: 'Dibinden sıyır, orsada çık' },
        { mode: 'goto', x: mx - 30, y: my - 4, dur: 4, rate: 60 },
        { mode: 'closehauled', tack: 'starboard', dur: 12, turn: 0.6 }
      ];
      const D =
      { id: 'D', name: 'Geniş gir, dar çık', role: 'dogru', color: '#2a9d8f',
        start: { x: 520, y: 120, h: 210 }, v0: 20, segs: wide(330, 450) };
      const Y =
      { id: 'Y', name: 'Dar gir, geniş çık', role: 'hata', color: '#e76f51',
        start: { x: 870, y: 120, h: 210 }, v0: 20,
        segs: [
          { mode: 'run', tack: 'starboard', dur: 12, turn: 0 },
          { mode: 'goto', x: 702, y: 430, dur: 10, rate: 60, note: 'Şamandıraya dümdüz' },
          { mode: 'goto', x: 684, y: 478, dur: 4, rate: 160, speed: 0.7, note: 'Dibinde sert dönüş' },
          { mode: 'goto', x: 636, y: 526, dur: 4, rate: 100, speed: 0.7, note: 'HATA: dışarı savruldu' },
          { mode: 'closehauled', tack: 'starboard', dur: 12, turn: 0.8, note: 'Aşağıda kaldı' }
        ] };
      // Y'nin arkasındaki gri tekne: geniş girip Y'nin içinden, rüzgarüstünden çıkar
      const G = { id: '1', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 930, y: 92, h: 210 }, v0: 20, segs: wide(680, 450).map(sg => ({ ...sg, note: undefined })) };
      const G2 = { id: '2', name: 'Filo', crowd: true, color: '#b8c7d6', start: { x: 470, y: 30, h: 210 }, v0: 20, segs: wide(330, 450).map(sg => ({ ...sg, note: undefined, dur: sg.dur })) };
      return [D, Y, G, G2];
    })(),
    steps: [
      { t: 0, title: 'İki ayrı şamandıra', text: 'Burada aynı dönüşü yan yana görüyorsun: solda yeşil D, sağda turuncu Y dönecek. İkisi de pupada iniyor ve şamandırayı sağında bırakacak.' },
      { t: 11, title: 'D dışarı açılıyor', text: 'D şamandıraya iki boy kala biraz dışarı açılıyor, böylece dönüşe geniş ve yumuşak bir yayla girecek.' },
      { t: 14, title: 'Y dümdüz geliyor', text: 'Y ise şamandıraya dümdüz gidiyor, bu yüzden dibine gelince sert dönmek zorunda kalacak.' },
      { t: 22, title: 'D dar çıkıyor', text: 'D dönüşün sonunda şamandıranın dibinden geçiyor ve çıkarken burnu zaten orsada olduğu için hızını kaybetmiyor.' },
      { t: 23.5, title: 'Y savruluyor', text: 'Y şamandıranın dibinde sert döndüğü için yavaşladı ve dışarı savruldu, şimdi şamandıradan uzakta ve aşağıda orsaya başlıyor.' },
      { t: 26, title: 'Arkadaki içeriden geçiyor', text: 'Y\'nin arkasındaki gri tekne geniş girip dar çıktı ve Y\'nin içinden, rüzgarüstünden geçti. Şimdi Y onun pis havasında kaldı.' },
      { t: 29, title: 'Kim yukarıda?', text: 'Kesikli çizgi kimin daha yukarıda olduğunu gösteriyor ve D daha yukarıda, çünkü geniş girip dar çıkan tekne orsaya önde başlar.' },
      { t: 31, title: 'Özet', text: 'Pupa şamandırasında geniş gir, dar çık: dönüşe şamandıradan biraz uzakta başla ve orsaya dönmüşken şamandırayı dibinden sıyır.' }
    ],
    addBoat: { pin: { x: 560, y: 60 }, middle: { x: 660, y: 40 }, committee: { x: 840, y: 60 } },
    addBoatLabels: { pin: 'Önde', middle: 'Ortada', committee: 'Arkada' }
  });

  // ---------- E2: orsa şamandırası kalabalığı — sancak layline sırası, bölgede tramola ----------
  S.push({
    id: 'e2-windward-queue',
    category: 'Taktik', topic: 'Şamandıra',
    title: 'E2 · Orsa şamandırası kalabalık: sancak layline\'a erken gir, bölgede tramola atma',
    summary: 'Kalabalık filoda orsa şamandırasına sancak kontrada, layline üzerinde sıra hâlinde gelinir. Yeşil D layline\'a bölgenin dışında, erkenden girer ve sıraya katılır. Turuncu P iskele kontrada gelir ve bölgenin içinde, sıradaki teknelerin hemen önüne tramola atar. Bölgede tramola atan şamandıra yeri isteyemez. P, D\'yi kaçmak zorunda bırakır, protesto edilir ve iki tur ceza döner.',
    duration: 30,
    baseSpeed: 20,
    wind: 0,
    marks: [{ x: 480, y: 260, label: 'Orsa şamandırası', zone: true }],
    boats: (() => {
      // sancak layline: şamandıra iskelede bırakılır; tekne şamandıranın 20 px sağından geçer, sonra apaza bırakır
      const lane = { start: { x: 791, y: 543, h: 315 }, v0: 20, segs: [
        { mode: 'closehauled', tack: 'starboard', dur: 20.6, turn: 0 },
        { mode: 'goto', x: 476, y: 228, dur: 4, rate: 140 },
        { mode: 'goto', x: 448, y: 250, dur: 4, rate: 140 },
        { mode: 'run', tack: 'starboard', dur: 10, turn: 1.0 }
      ] };
      const D =
      { id: 'D', name: 'Layline\'da sırada', role: 'dogru', color: '#2a9d8f',
        start: { x: 791, y: 543, h: 315 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 15.0, turn: 0, note: 'Bölgenin dışında layline\'a girdi' },
          { mode: 'closehauled', tack: 'starboard', angle: 30, speed: 0.45, dur: 1.6, turn: 0.4, note: 'P önüme tramola attı! Protesto!' },
          { mode: 'goto', x: 476, y: 228, dur: 10, rate: 140, note: 'Şamandıra yeri benim' },
          { mode: 'goto', x: 448, y: 250, dur: 4, rate: 140 },
          { mode: 'run', tack: 'starboard', dur: 10, turn: 1.0 }
        ] };
      const P =
      { id: 'P', name: 'Bölgede tramola', role: 'hata', color: '#e76f51',
        start: { x: 330, y: 538, h: 45 }, v0: 20,
        segs: [
          { mode: 'closehauled', tack: 'port', dur: 14.0, turn: 0, note: 'İskele kontrada, sıranın altına' },
          { mode: 'closehauled', tack: 'starboard', dur: 1.8, turn: 1.2, note: 'HATA: bölgede, D\'nin önüne tramola' },
          { mode: 'hold', h: 320, dur: 0.8, speed: 0.2, turn: 0.4, note: 'Protesto! Şamandıra yeri yok' },
          { mode: 'heading', h: 240, dur: 1.6, turn: 0.8, speed: 0.8, note: 'Sıradan çıkıyor' },
          { mode: 'heading', h: 225, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: 135, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: 45, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -45, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -135, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -225, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: -315, dur: 0.9, turn: 0.9, speed: 0.5, note: 'İki tur ceza' },
          { mode: 'heading', h: 150, dur: 3.5, turn: 1.2, note: 'Sıranın en sonuna' }
        ] };
      return [D, P, ...fleetTrain(lane, [-4, -3, -2, -1, 1.3, 2.3], 3, 20, 1)];
    })(),
    steps: [
      { t: 0, title: 'Herkes şamandıraya', text: 'Orsa şamandırası kalabalık ve tekneler sancak kontrada, layline üzerinde arka arkaya geliyor. Kesikli daire üç tekne boyu büyüklüğünde ve ona bölge diyoruz.' },
      { t: 3, title: 'D sırada', text: 'Yeşil D layline\'a bölgenin çok dışında, erkenden girip sıraya katıldı. Sancak kontrada olduğu için iskele teknelere karşı hakkı var.' },
      { t: 8, title: 'P iskele kontrada geliyor', text: 'Turuncu P iskele kontrada sıranın altından geliyor ve sıranın içinde bir boşluk arıyor.' },
      { t: 14.1, title: 'P bölgede tramola atıyor', text: 'P bölgenin içinde, D\'nin hemen önüne tramola atıyor. Bölgede tramola atan tekne şamandıra yeri isteyemez, sancağa geçince de D\'ye kaçacak yer bırakmalıydı, buna Kural 15 diyoruz.' },
      { t: 15.2, title: 'D kaçmak zorunda', text: 'D çarpmamak için orsalayıp yavaşlıyor ve protesto diye sesleniyor.' },
      { t: 17, title: 'P ceza turu atıyor', text: 'P sıranın dışına çıkıp iki tur ceza atıyor ve sonra sıranın en sonuna gitmek zorunda kalıyor.' },
      { t: 22, title: 'D şamandırayı dönüyor', text: 'D sırasıyla şamandırayı yakından dönüp pupaya bırakıyor.' },
      { t: 26, title: 'Özet', text: 'Kalabalık bir orsa şamandırasına sancak kontrada, layline\'dan gel ve layline\'a bölgenin dışında girip sıraya katıl. Bölgenin içinde birinin önüne tramola atma, çünkü ceza alır ve en sona düşersin.' }
    ],
    addBoat: { pin: { x: 760, y: 520 }, middle: { x: 860, y: 560 }, committee: { x: 300, y: 500 } },
    addBoatLabels: { pin: 'Layline\'da', middle: 'Arkada', committee: 'İskele kontra' }
  });

  // ---------- İA3: Hakem botu ucunda yer tut ----------
  S.push({
    id: 'ia3-committee-hold',
    category: 'İleri Taktik', topic: 'Start · Hakem botu',
    title: 'Hakem botu ucunda yer tut: bayrağın dibinde bekle, kapıyı kapalı tut',
    summary: 'Hakem botu ucu avantajlıysa oradaki tek yer erken gelenindir. Yeşil H start\'a 25 saniye kala layline\'dan, aşağıdan gelir. Hakem botunun turuncu bayrağının hemen yanında rüzgara baş verip bekler. Hakem botuna yakın durduğu için yukarısında kimseye yer kalmaz. Altında ise hızlanmak için boşluğu korur. Geç gelip araya sokulmak isteyen B yer bulamaz, buna barging denir. B arkadan dolaşıp H\'nin pis havasında çıkar.',
    duration: 38,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17)
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 30,
    rungs: { boat: 'H', from: 30.5 },
    committeeLabel: 'right',
    laylines: [{ x: 770, y: 452, tack: 'starboard', len: 260, from: 0, to: 9, label: 'Hakem botu layline\'ı' }],
    boats: [
      { id: 'H', name: 'Bayrağın dibinde yer tutan', role: 'dogru', color: '#2a9d8f',
        start: { x: 893, y: 660, h: 320 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4.9, turn: 0, note: 'Erken: layline\'dan, rüzgaraltından' },
          { mode: 'hold', h: 5, dur: 23.4, speed: 0.008, turn: 1.4, note: 'Bayrağın dibinde: yer benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.2, turn: 0.8 }
        ] },
      { id: 'B', name: 'Geç gelip sokulan (barging)', role: 'hata', color: '#e76f51',
        start: { x: 975, y: 470, h: 358 }, v0: 2,
        segs: [
          { mode: 'hold', h: 358, dur: 14, speed: 0.03, turn: 0 },
          { mode: 'heading', h: 250, dur: 3.7, turn: 1.0, note: 'Barging: H ile hakem botu arasına' },
          { mode: 'heading', h: 200, dur: 1.6, turn: 0.8, note: 'Yer yok! Bordala' },
          { mode: 'heading', h: 270, dur: 1.6, turn: 1.0, note: 'H\'nin kıçından dolaşıyor' },
          { mode: 'hold', h: 358, dur: 6.9, speed: 0.04, turn: 1.4, note: '2. sırada, H\'nin arkasında' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.5, turn: 0.8, note: 'H\'nin pis rüzgarında' }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.08, drift: 0.2 }, { slot: 0.14, back: 6, drift: 0.5 }, { slot: 0.20, back: -4 }, { slot: 0.275, back: 8 }, { slot: 0.35 }, { slot: 0.425, back: 6 }, { slot: 0.50, back: -4 }, { slot: 0.575, back: 8 }, { slot: 0.65 }, { slot: 0.72, back: 4 },
      { slot: 0.17, row: 1, back: 10 }, { slot: 0.39, row: 1, back: 6 }, { slot: 0.54, row: 1 }, { slot: 0.66, row: 1, back: 10 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: hakem botu ucu avantajlı', text: 'Rüzgar biraz sağa döndüğü için hakem botu ucu avantajlı ve herkes oradan çıkmak istiyor. Ama turuncu bayrağın yanında tek kişilik yer var. O yer, erken ve doğru yerden gelenin oluyor.' },
      { t: 1.5, title: 'Erken gel, aşağıdan gel', text: 'Yeşil H erkenden, layline\'dan, yani aşağıdan geliyor. Aynı kontrada yan yana iki tekneden alttakinin hakkı vardır, bu Kural 11. Yukarıdaki yol verir.' },
      { t: 5, title: 'Bayrağın dibinde dur', text: 'H turuncu bayrağın hemen yanında, rüzgara baş vermiş duruyor. Hakem botuyla arasına tekne sığmadığı için yukarıdaki kapı kapalı. Ama hakem botuna değmemeye de dikkat ediyor.' },
      { t: 9, title: 'Yerini tut, kayma', text: 'Yelken boşken tekne neredeyse duruyor. Burnunu rüzgarda tutmaya çalış. Burun düşerse yelken dolar ve start hattına gidersin. Çok geri kayarsan yukarıda boşluk açılır. Yer tutmak sürekli küçük düzeltmeler demektir.' },
      { t: 12, title: 'Altındaki boşluğu koru', text: 'H\'nin altında, en yakın tekneye kadar boş su var. Start\'ta oraya doğru hızlanacak. Biri buraya sokulursa H yavaş kalır. Altındaki boşluk da yukarıdaki kapı kadar önemlidir.' },
      { t: 14, title: 'B geç geliyor ve sokulmak istiyor', text: 'Turuncu B, 16 saniye kala yukarıdan hızla gelip H ile hakem botunun arasına girmek istiyor ama orada yer yok. B yukarıda olduğu için H\'ye yol verir, bu Kural 11. Hakem botuna değerse bir tur ceza atar, bu Kural 31.' },
      { t: 17, title: 'B arkadan dolaşıyor', text: 'B\'nin tek çaresi sert bordalayıp H\'nin arkasından geçmek. Hem hız hem yer kaybediyor ve ikinci sıraya düşüyor.' },
      { t: 28.2, title: '2 saniye kala doldur', text: 'H start hattına çok yakın, bu yüzden geç dolduruyor. Burnunu altındaki boşluğa doğru düşürüp hızlanıyor ve hakem botundan uzaklaşıyor.' },
      { t: 30, title: 'START: avantajlı uçta, temiz', text: 'H hakem botunun hemen yanından ve temiz havada çıkıyor. B ise hem geride hem de H\'nin pis havasında kaldı.' },
      { t: 34, title: 'Özet', text: 'Hakem botu ucunda erken ve aşağıdan gel, bayrağın dibinde dur ve yukarıda boşluk bırakma. Altındaki boşluğu koru. Geç kaldıysan yukarıdan sokulma, birkaç boy aşağıda temiz bir yer seç.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 500, y: 580 }, committee: { x: 720, y: 580 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.8] }
  });

  // ---------- İA5: hakem botu ucu kalabalık: erken gir, yerini tut ----------
  S.push({
    id: 'ia5-committee-crowd',
    category: 'İleri Taktik', topic: 'Start · Hakem botu',
    title: 'Hakem botu kalabalık: erken gir, yerini tut',
    summary: 'Hakem botu ucu avantajlı ve herkes oraya yığılıyor. Yeşil D erken gelir, kalabalığın içine girip turuncu bayrağın dibinde yerini alır ve start\'a kadar orada bekler. Turuncu Y ise kalabalığın dışında, açıkta bekler ve son anda girerim der. 16 saniye kala geldiğinde ön sıra dolmuştur. Giremez, D\'nin arkasında ikinci sırada kalır ve start\'ı D\'nin pis havasında alır.',
    duration: 35.8,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 30,
    rungs: { boat: 'D', from: 30.5 },
    committeeLabel: 'right',
    laylines: [{ x: 770, y: 452, tack: 'starboard', len: 260, from: 0, to: 8, label: 'Hakem botu layline\'ı' }],
    boats: [
      { id: 'D', name: 'Erken girip yer tutan', role: 'dogru', color: '#2a9d8f',
        start: { x: 893, y: 660, h: 320 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4.9, turn: 0, note: 'Erken: layline\'dan kalabalığa gir' },
          { mode: 'hold', h: 5, dur: 23.4, speed: 0.008, turn: 1.4, note: 'Bayrağın dibinde: yer benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.2, turn: 0.8 }
        ] },
      { id: 'Y', name: 'Dışarıda bekleyip giremeyen', role: 'hata', color: '#e76f51',
        start: { x: 950, y: 610, h: 0 }, v0: 0,
        segs: [
          { mode: 'hold', h: 0, dur: 14, speed: 0.03, turn: 0, note: 'Dışarıda: son anda girerim' },
          { mode: 'heading', h: 277, dur: 5.05, turn: 1.0, note: 'Geç: hakem botuna doğru' },
          { mode: 'hold', h: 359, dur: 8.35, speed: 0.015, turn: 1.4, note: 'Yer yok! D\'nin altında kaldı' },
          { mode: 'closehauled', tack: 'starboard', dur: 4, turn: 0.8, speed: 0.8 },
          { mode: 'closehauled', tack: 'starboard', dur: 6.6, turn: 0.8, speed: 0.9, note: 'Pis rüzgarda, 2. sırada' }
        ] }
    ],
    crowdLife: { gap: 36 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.14, drift: 0.3 }, { slot: 0.27, back: 6 }, { slot: 0.335, back: -4 }, { slot: 0.40, back: 8 }, { slot: 0.465 }, { slot: 0.53, back: 6 }, { slot: 0.595, back: -4 }, { slot: 0.66, back: 8 }, { slot: 0.725 }, { slot: 0.79, back: 4 },
      { slot: 0.43, row: 1 }, { slot: 0.56, row: 1, back: 8 }, { slot: 0.69, row: 1 },
      // Y gibi dışarıda bekleyen iki tekne daha: geç gelir, ön sıra dolu, ikinci-üçüncü sırada kalır
      { slot: 0.91, row: 1, back: 6, wait: { x: 905, y: 560, h: 0, until: 15, speed: 0.5 } },
      { slot: 0.82, row: 2, wait: { x: 990, y: 525, h: 355, until: 16, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: hakem botu kalabalık', text: 'Hakem botu ucu avantajlı ve filonun yarısı oraya toplanmış. En değerli yer turuncu bayrağın hemen yanı. Orada tek kişilik yer var, önce gelen alıyor.' },
      { t: 1.5, title: 'D erken geliyor', text: 'Yeşil D erkenden, layline\'dan, aşağıdan gelip kalabalığa giriyor. Aynı kontrada yan yana iki tekneden alttakinin hakkı vardır, bu Kural 11. Bekleyenler ona yer açıyor.' },
      { t: 5.5, title: 'Bayrağın dibinde yerini al', text: 'D bayrağın hemen yanında duruyor ve altında hızlanma yeri var. Bu yer artık onun. Start\'a kadar burnunu rüzgarda tutup orada bekleyecek.' },
      { t: 9, title: 'Y dışarıda bekliyor', text: 'Turuncu Y kalabalığa girmemiş, hakem botunun sağında açıkta bekliyor. Son anda araya girerim diye düşünüyor. Açıkta beklemek kolaydır ama yer tutmaz. Kalabalık uçta yer, erken girip orada durarak alınır.' },
      { t: 14, title: '16 saniye kala: Y geç geliyor', text: 'Y şimdi hakem botuna geliyor ama ön sıra dolu. Bayrağın dibinde D, altında filo var ve aralarda boşluk yok. Yukarıdan D ile hakem botunun arasına da giremez, çünkü yukarıdaki yol verir.' },
      { t: 20.5, title: 'Yer yok: Y arkada kaldı', text: 'Y giremedi ve D\'nin arkasında, ikinci sırada kaldı. Arkadaki tekne öndekine yol verir, bu Kural 12. Dışarıda bekleyen iki tekne daha aynı planla geldi, onlar da arkada kaldı.' },
      { t: 28.2, title: '2 saniye kala doldur', text: 'D start hattına çok yakın, bu yüzden geç dolduruyor. Burnunu altındaki boşluğa düşürüp hızlanıyor. Y ancak D gittikten sonra hareket edebiliyor, üstelik D\'nin pis havasında.' },
      { t: 30, title: 'START: erken giren önde', text: 'D avantajlı uçtan, hakem botunun hemen yanından ve temiz havada çıkıyor. Y ise ikinci sırada, pis havada ve her saniye biraz daha geride kalıyor.' },
      { t: 34, title: 'Özet', text: 'Hakem botu ucu kalabalıksa erken gel, layline\'dan aşağıdan gir ve bayrağın dibinde yerini al. Start\'a kadar orada kal. Son anda girmeyi planlarsan ön sıra dolar ve arkada kalırsın. Geç kaldıysan inat etme, aşağıda boş bir yer seç.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 500, y: 580 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.8] }
  });

  // ---------- İA6: kuvvetli rüzgar, hakem botu ucunda açılan boşluk ----------
  S.push({
    id: 'ia6-committee-gap',
    category: 'İleri Taktik', topic: 'Start · Hakem botu',
    title: 'Kuvvetli rüzgar: hakem botunda açılan boşluğa gir',
    summary: 'Rüzgar 18 knot. Hakem botunun yanı yine kalabalık ama orada durmak zordur. Yelkeni boş bekleyen tekneler aşağı kayar ve son saniyelerde botun dibinde boşluk açılır. Turuncu Y erkenden bayrağın dibine park eder, yerini tutamaz ve kayar. Yeşil D hakem botunun dışında, start hattı hizasında bekler. Boşluğun açılacağını bildiği için yavaşça botun kıçından dolaşıp oraya girer ve hakem botu ucundan, temiz havada çıkar.',
    duration: 40,
    baseSpeed: 40, tau: 0.8,   // gerçek zaman (2026-12-17); eski clockScale 4 + 18 knot ile aynı hareket
    windKn: 18,
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 32,
    rungs: { boat: 'D', from: 32.5 },
    committeeLabel: 'upright',
    leeway: { from: 18, ramp: 3, rate: 4 },   // kuvvetli rüzgar: bekleyen filo son 14 saniyede rüzgaraltına kayar (rules.simulate)
    laylines: [{ x: 770, y: 452, tack: 'starboard', len: 260, from: 0, to: 6, label: 'Hakem botu layline\'ı' }],
    boats: [
      { id: 'D', name: 'Dışarıda bekleyip boşluğa giren', role: 'dogru', color: '#2a9d8f',
        start: { x: 905, y: 455, h: 5 }, v0: 0,
        segs: [
          { mode: 'hold', h: 5, dur: 21.6, speed: 0.008, turn: 0, drift: 0.4, note: 'Hat hizasında, botun sancağında' },
          { mode: 'heading', h: 212, dur: 3.4, turn: 1.4, speed: 0.5, note: 'Boşluk açılacak: yavaşça botun kıçına' },
          { mode: 'heading', h: 285, dur: 2.7, turn: 1.0, speed: 0.55, note: 'Açılan boşluğa giriyor' },
          { mode: 'heading', h: 335, dur: 1.1, turn: 0.8, speed: 0.4, note: 'Açılan boşluğa giriyor' },
          { mode: 'hold', h: 325, dur: 2.45, speed: 0.01, turn: 0.8, note: 'Botun dibinde: yer benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.55, turn: 0.8 }
        ] },
      { id: 'Y', name: 'Erken park edip kayan', role: 'hata', color: '#e76f51',
        start: { x: 893, y: 660, h: 320 }, v0: 30,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 4.6, turn: 0, note: 'Erken: bayrağın dibine' },
          { mode: 'hold', h: 5, dur: 13.4, speed: 0.008, turn: 1.4, drift: 0.6, note: 'Bayrağın dibinde, zorlukla' },
          { mode: 'hold', h: 348, dur: 11.5, speed: 0.008, turn: 2.5, drift: 5.5, note: 'Tutamıyor: aşağı kayıyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.5, turn: 1.0 }
        ] }
    ],
    crowdLife: { gap: 36 },
    crowd: [
      { slot: 0.14, back: -12, drift: 0.4 }, { slot: 0.26, back: -6 }, { slot: 0.325, back: -14 }, { slot: 0.39, back: -4 }, { slot: 0.455, back: -12 }, { slot: 0.52, back: -6 }, { slot: 0.585, back: -14 }, { slot: 0.65, back: -4 }, { slot: 0.715, back: -12 },
      { slot: 0.42, row: 1, back: -12 }, { slot: 0.55, row: 1, back: -6 }, { slot: 0.75, row: 1, back: -12 },
      // D gibi dışarıda bekleyen iki tekne daha: biri açılan boşluğa D'den önce, alttan girer; geç kalan ikinci sırada
      { slot: 0.80, back: -12, wait: { x: 870, y: 575, h: 355, until: 21.5, speed: 0.55 } },
      { slot: 0.84, row: 1, back: 6, wait: { x: 965, y: 520, h: 0, until: 25, speed: 0.5 } }
    ],
    spots: [{ x: 772, y: 482, r: 27, from: 23.5, to: 30, label: 'Boşluk', dx: -48, dy: 4 }],
    steps: [
      { t: 0, title: 'Start\'a 32 saniye: sert rüzgar', text: 'Sol üstte gördüğün gibi rüzgar 18 knot, yani sert. Hakem botu ucu avantajlı ve filo oraya toplanıyor. Ama sert rüzgarda yelkeni boş bir Optimist yerinde duramaz.' },
      { t: 1.5, title: 'Y bayrağın dibine park ediyor', text: 'Turuncu Y erken gelip bayrağın hemen yanına yerleşiyor. Orta ve hafif havada bu doğru bir plan. Ama sert rüzgarda orada yarım dakika beklemek çok zor.' },
      { t: 6, title: 'D dışarıda bekliyor', text: 'Yeşil D kalabalığa girmiyor. Hakem botunun dışında, start hattıyla aynı hizada bekliyor. Buradan kalabalığı rahatça görüyor ve kimse onu sıkıştıramıyor.' },
      { t: 11, title: 'Sert rüzgarda durmak zor', text: 'Yelken boşken rüzgar teknenin gövdesini ve direğini iter, tekne yana ve geriye kayar. Y sık sık yelkenini doldurup burnunu rüzgara veriyor ama her seferinde biraz daha aşağı iniyor. Filo da aynı sorunu yaşıyor.' },
      { t: 18, title: '14 saniye kala: tekneler kayıyor', text: 'Bekleme uzadıkça kayma artıyor. Y ile yanındakiler aşağıya, pin tarafına kayıyor. Böylece hakem botunun dibi yavaş yavaş boşalıyor. Sert rüzgarda bu çok sık olur.' },
      { t: 21.6, title: 'D yavaşça geliyor', text: 'D boşluğun açılacağını bildiği için yola çıkıyor. Yelkenini yarım doldurup yavaşça hakem botunun arkasına geliyor. Hızlı gelirse erken varıp beklemek zorunda kalır. Yavaş gelirse boşluk açıldığında tam oradadır.' },
      { t: 24.5, title: 'Boşluk açıldı: D giriyor', text: 'Y ve filo aşağı kaydı. Sarı halkanın gösterdiği yerde bir tekne sığacak boşluk açıldı. D botun arkasından dolaşıp oraya giriyor. Boşluğu ilk gören ve hızı olan alır.' },
      { t: 28.5, title: 'Hızı var, yeri var', text: 'D boşluğa yavaş ama hareket halinde girdi, bu yüzden biraz hızı var. Bekleyen tekneler ise sıfırdan hızlanacak. Kayan Y start hattının gerisinde ve sıkışık durumda.' },
      { t: 31, title: 'Bir saniye kala doldur', text: 'D yelkenini doldurup orsaya dönüyor. Sert rüzgarda Optimist çabuk hızlanır ve D start hattına çok yakın. Y de dolduruyor ama hattın gerisinden başlıyor.' },
      { t: 32, title: 'START: hakem botu ucundan', text: 'D hakem botunun yanından, avantajlı uçtan ve temiz havada çıkıyor. Erken park eden Y ise kaydığı için geride kaldı. Merdivene bak.' },
      { t: 36, title: 'Özet', text: 'Sert rüzgarda bayrağın dibine erken park etme, çünkü orada duramaz ve kayarsın. Hakem botunun dışında, start hattı hizasında bekle. Açılacak boşluğu önceden gör, yavaşça gel ve oraya hareket halinde gir.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 500, y: 580 }, committee: { x: 720, y: 610 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.8] }
  });

  // ---------- İA14: hakem botu kapalı, açılan küçük boşluğa gir ve orada bekle ----------
  S.push({
    id: 'ia14-committee-slip-in',
    category: 'İleri Taktik', topic: 'Start · Hakem botu',
    title: 'Hakem botu kapalı: açılan boşluğa gir, orada bekle',
    summary: 'Hakem botu ucu kalabalık ve ön sıra kapalı. Yeşil D ikinci sırada, ön sıranın arkasında bekler ve gözünü boşluklarda tutar. Ön sıradaki gri K sıkışıp yerinden çıkınca küçük bir boşluk açılır; D hemen ve yavaşça oraya girer, start\'a kadar orada durup bekler. Turuncu Y de ikinci sırada ama fırsatı kaçırır. Start\'ı arkada, pis havada alır.',
    duration: 38,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 30,
    rungs: { boat: 'D', from: 30.5 },
    committeeLabel: 'right',
    boats: [
      { id: 'D', name: 'Arkadan boşluğa giren', role: 'dogru', color: '#2a9d8f',
        start: { x: 752, y: 548, h: 0 }, v0: 0,
        segs: [
          { mode: 'hold', h: 0, dur: 15.2, speed: 0.008, turn: 0, note: 'İkinci sırada: boşluk kolla' },
          { mode: 'goto', x: 712, y: 490, speed: 0.45, rate: 60, dur: 4, note: 'Boşluk açıldı: hemen gir' },
          { mode: 'hold', h: 3, dur: 8.6, speed: 0.008, turn: 1.2, note: 'Yer benim: bekle' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.4, turn: 0.8 }
        ] },
      { id: 'K', name: 'Sıkışıp çıkan', color: '#8d99ae',
        start: { x: 712, y: 482, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 12, speed: 0.008, turn: 0, drift: 0.6, note: 'Sıkıştı' },
          { mode: 'heading', h: 190, dur: 6.4, turn: 0.8, speed: 0.6, note: 'Çıkıyor' },
          { mode: 'heading', h: 268, dur: 2.5, turn: 1.0, speed: 0.95 },
          { mode: 'goto', x: 498, y: 488, speed: 0.75, rate: 70, dur: 6 },
          { mode: 'hold', h: 345, dur: 3.1, speed: 0.008, turn: 1.4, note: 'Yeni yerinde' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.4, turn: 0.8 }
        ] },
      { id: 'Y', name: 'Fırsatı kaçıran', role: 'hata', color: '#e76f51',
        start: { x: 615, y: 532, h: 350 }, v0: 0,
        segs: [
          { mode: 'hold', h: 350, dur: 28.4, speed: 0.008, turn: 0, note: '' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.6, turn: 0.8, speed: 0.85, note: 'Pis rüzgarda, arkada' }
        ] }
    ],
    crowdLife: { gap: 36 },
    leeway: { from: 0, rate: 1.0, ang: 75 },
    crowd: [
      { slot: 0.14, drift: 0.3 }, { slot: 0.21, back: 6 }, { slot: 0.275, back: -4 }, { slot: 0.34, back: 8 }, { slot: 0.405 },
      { slot: 0.595, back: -4 }, { slot: 0.66, back: 4, drift: 0 }, { slot: 0.73, drift: 0 }, { slot: 0.885, drift: 0 },
      { slot: 0.25, row: 1 }, { slot: 0.36, row: 1, back: 8 }, { slot: 0.95, row: 1, back: 20, drift: 0 }
    ],
    spots: [{ x: 712, y: 488, r: 27, from: 14.5, to: 19.5, label: 'Boşluk', dx: 0, dy: -64 }],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: hakem botu kapalı', text: 'Hakem botu ucu avantajlı ve herkes orada. Ön sıra dolu, tekneler yan yana sıkışmış ve aralarda hiç boşluk yok.' },
      { t: 2, title: 'D ikinci sırada bekliyor', text: 'Yeşil D geç kaldı ve ön sıraya giremedi. Ama pes etmiyor. Ön sıranın hemen arkasında, rüzgara baş vermiş bekliyor ve gözü teknelerin arasında.' },
      { t: 6, title: 'Y de arkada', text: 'Turuncu Y de ikinci sırada. O ise sadece bekliyor ve önündeki teknelere bakmıyor.' },
      { t: 9, title: 'K sıkıştı', text: 'Ön sıradaki gri K iki teknenin arasında sıkıştı. Yelkenini dolduramıyor, yavaş yavaş aşağı kayıyor. Bu yüzden yerinden çıkıp başka yer aramaya karar veriyor.' },
      { t: 14, title: 'Küçük bir boşluk açıldı', text: 'K çıkınca sarı halkanın olduğu yerde bir teknelik boşluk açıldı. Böyle bir boşluk birkaç saniye açık kalır. İlk gören ve hemen giden alır.' },
      { t: 15.2, title: 'D hemen giriyor', text: 'D hiç beklemeden yelkenini biraz dolduruyor ve yavaşça boşluğa giriyor. Hızlı girmiyor, çünkü öndeki tekneye ve start hattına çok yakın.' },
      { t: 19.6, title: 'Girdin mi, dur ve bekle', text: 'D boşluğa girince burnunu rüzgara verip duruyor. Start hattına erken gitmiyor. Şimdi ön sıradaki yer onun ve start\'a kadar orada bekleyecek.' },
      { t: 22, title: 'Y fırsatı kaçırdı', text: 'Y boşluğu fark etmedi. Hâlâ ön sıradaki teknelerin hemen arkasında bekliyor. Start\'ta onların pis havasında kalacak.' },
      { t: 28, title: '2 saniye kala doldur', text: 'D start hattına çok yakın, bu yüzden geç dolduruyor. Burnunu biraz düşürüp hızlanıyor.' },
      { t: 30, title: 'START: D ön sırada', text: 'D ön sıradan, temiz havada çıkıyor. Y ise ikinci sırada, pis havada ve yavaş.' },
      { t: 34, title: 'Özet', text: 'Arkada kaldıysan gözünü ön sıradaki boşluklarda tut. Küçük bir boşluk açılınca hemen ve yavaşça gir. Girdikten sonra burnunu rüzgara ver ve start\'a kadar orada bekle.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 620 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.8] }
  });

  // ---------- İA15: hakem botunda sıkıştın, kayıyorsun: hemen çık, boş yer bul ----------
  S.push({
    id: 'ia15-committee-escape',
    category: 'İleri Taktik', topic: 'Start · Hakem botu',
    title: 'Hakem botunda sıkıştın: hemen çık, boş yer bul',
    summary: 'Hakem botu ucu kalabalık. Yeşil K ve turuncu Y ön sırada iki teknenin arasında sıkışmış, yelkenlerini dolduramıyor ve yavaş yavaş rüzgaraltına kayıyorlar. K bunu erken fark eder, hemen yerinden çıkar, filonun arkasından dolaşıp ortadaki boş yere gider ve orada bekler. Y ise yerini bırakmak istemez, kaydıkça ön sıradan düşer ve start\'ı arkadan alır.',
    duration: 38,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 30,
    rungs: { boat: 'K', from: 30.5 },
    committeeLabel: 'right',
    boats: [
      { id: 'K', name: 'Sıkışınca hemen çıkan', role: 'dogru', color: '#2a9d8f',
        start: { x: 668, y: 482, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 7, speed: 0.008, turn: 0, drift: 1.0, note: 'Sıkıştı, kayıyor' },
          { mode: 'heading', h: 190, dur: 4.8, turn: 0.8, speed: 0.6, note: 'Hemen çık' },
          { mode: 'heading', h: 268, dur: 2.6, turn: 1.0, speed: 0.75, note: 'Filonun arkasından' },
          { mode: 'goto', x: 505, y: 490, speed: 0.6, rate: 70, dur: 6, note: 'Boş yere gir' },
          { mode: 'hold', h: 345, dur: 10.05, speed: 0.008, turn: 1.4, note: 'Yeni yer benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.55, turn: 0.8 }
        ] },
      { id: 'Y', name: 'Sıkışıp kalan', role: 'hata', color: '#e76f51',
        start: { x: 714, y: 482, h: 350 }, v0: 0,
        segs: [
          { mode: 'hold', h: 350, dur: 28.4, speed: 0.008, turn: 0, drift: 2.0, driftH: 188, note: 'Yerimi bırakmam' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.6, turn: 0.8, speed: 0.85, note: 'Arkada, geç kaldı' }
        ] }
    ],
    crowdLife: { gap: 36 },
    leeway: { from: 0, rate: 1.0, ang: 75 },
    crowd: [
      { slot: 0.14, drift: 0.3 }, { slot: 0.21, back: 6 }, { slot: 0.275, back: -4 }, { slot: 0.34, back: 8 }, { slot: 0.405 },
      { slot: 0.595, back: -4 }, { slot: 0.66, back: 4, drift: 0 }, { slot: 0.885, drift: 0 },
      { slot: 0.22, row: 1 }, { slot: 0.31, row: 1, back: 8 }, { slot: 0.95, row: 1, back: 20, drift: 0 }
    ],
    spots: [{ x: 505, y: 488, r: 27, from: 7, to: 19, label: 'Boş yer', dx: 0, dy: 46 }],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: hakem botu kalabalık', text: 'Hakem botu ucu avantajlı ve ön sıra tıklım tıklım. Yeşil K ile turuncu Y ön sırada, iki teknenin arasında sıkışmış.' },
      { t: 2.5, title: 'Sıkışınca kayarsın', text: 'Sıkışan tekne yelkenini dolduramaz, çünkü doldurursa yanındakine çarpar. Yelken boş kalınca tekne yavaş yavaş rüzgaraltına, aşağı kayar.' },
      { t: 5, title: 'K durumu fark ediyor', text: 'K her saniye biraz daha aşağı indiğini görüyor. Burada kalırsa start\'ta öndeki teknelerin pis havasında kalacak.' },
      { t: 7, title: 'Hemen çık', text: 'K beklemeden bordalıyor ve sıranın arkasına çıkıyor. Start\'a 23 saniye var. Erken karar verdiği için yeni yer aramaya zamanı var.' },
      { t: 10, title: 'Boş yeri bul', text: 'K filonun arkasından ortaya doğru gidiyor. Sarı halkanın olduğu yerde iki teknelik boş su var. Kalabalık uçtan biraz uzak ama temiz.' },
      { t: 14.5, title: 'Boş yere gir', text: 'K orsalayıp yavaşça boş yere giriyor. Rüzgarüstündeki teknenin altına yanaşıyor ve önünde hızlanma yeri bırakıyor.' },
      { t: 19, title: 'Dur ve bekle', text: 'K yeni yerinde burnunu rüzgara verip bekliyor. Bu yer artık onun.' },
      { t: 23, title: 'Y inat etti', text: 'Y yerini bırakmak istemedi. Kaydıkça ön sıradan düştü ve şimdi öndeki teknelerin arkasında kaldı.' },
      { t: 28.2, title: '2 saniye kala doldur', text: 'K start hattına yakın, bu yüzden geç dolduruyor ve önündeki boşluğa doğru hızlanıyor. Y ise ancak öndekiler gidince hareket edebiliyor.' },
      { t: 30, title: 'START: temiz havada', text: 'K ön sıradan, temiz havada ve hızla çıkıyor. Y ise bir buçuk boy geride ve yavaş.' },
      { t: 34, title: 'Özet', text: 'Sıkıştıysan ve kaymaya başladıysan inat etme. Hemen çık, filonun arkasından dolaş ve boş bir yer bul. Erken karar verirsen yeni yerine rahatça girer ve orada beklersin.' }
    ],
    addBoat: { pin: { x: 290, y: 580 }, middle: { x: 500, y: 620 }, committee: { x: 720, y: 620 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.8] }
  });

  // ---------- İA7: hatta yer tut, kayınca yüksel ----------
  S.push({
    id: 'ia7-hold-climb',
    category: 'İleri Taktik', topic: 'Start · Yer tutma',
    title: 'İA7 · Kaydıkça yüksel: iskota, ikili tramola, yerinde tramola',
    summary: 'Yelken boş beklerken rüzgar tekneyi geriye ve yana kaydırır. Yeşil S iki grubun arasında bekliyor ve soldaki gruba doğru kayıyor. Oysa S\'nin yeri sağdaki grubun en alttaki teknesi W\'nin hemen altı. S kaybettiği yeri dört yolla geri alır. İskotayı bir an çekip orsalar. İki tramola atıp hemen durur. Durduğu yerde tramola atar. Burnu açıp yelkeni doldurur ve orsalar. Hepsinde hareket kısa biter ve tekne öne fırlamaz. Turuncu H aynı hamleyi tam dolu yelkenle yapar ve start hattının önüne fırlar.',
    duration: 40,
    baseSpeed: 40,
    tau: 0.8,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    windKn: 12,
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 32,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 32.5 },
    leeway: { from: 0, ramp: 2, rate: 0.5 },
    boats: [
      { id: 'S', name: 'Kaydıkça yükselen', role: 'dogru', color: '#2a9d8f',
        start: { x: 565, y: 482, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 5.5, speed: 0.004, turn: 0, drift: 6, driftH: 235, note: 'Rüzgar ve akıntı aşağı kaydırıyor' },
          { mode: 'heading', h: 330, dur: 1.3, speed: 0.55, turn: 0.4, note: '1) İskotayı çek: bir an doldur' },
          { mode: 'hold', h: 355, dur: 5.2, speed: 0.004, turn: 0.7, drift: 6, driftH: 235, note: 'Orsala, dur: biraz yükseldi' },
          { mode: 'heading', h: 62, dur: 3.0, speed: 0.55, turn: 0.7, note: '2) Tramola: rüzgarüstüne, W\'ye doğru' },
          { mode: 'heading', h: 345, dur: 1.3, speed: 0.12, turn: 0.7, note: 'İkinci tramola, hemen dur' },
          { mode: 'hold', h: 345, dur: 3.3, speed: 0.004, turn: 0.4, drift: 3, note: 'W\'nin altında bekliyor' },
          { mode: 'heading', h: 25, dur: 1.4, speed: 0.12, turn: 0.9, note: '3) Durduğu yerde tramola' },
          { mode: 'hold', h: 345, dur: 3.6, speed: 0.004, turn: 1.1, drift: 3, note: 'Yerinde tramola: öne atılmadan' },
          { mode: 'heading', h: 330, dur: 1.0, speed: 0.6, turn: 0.4, note: '4) Burnu aç, doldur' },
          { mode: 'hold', h: 358, dur: 4.3, speed: 0.004, turn: 0.6, drift: 3, note: 'Orsala: hız tekneyi yukarı taşır' },
          { mode: 'closehauled', tack: 'starboard', dur: 10, turn: 0.8 }
        ] },
      { id: 'H', name: 'Fazla hızla, öne fırlayan', role: 'hata', color: '#e76f51',
        start: { x: 440, y: 480, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 10.5, speed: 0.004, turn: 0, drift: 3, note: 'O da kayıyor' },
          { mode: 'heading', h: 45, dur: 2.0, speed: 1, turn: 0.6, note: 'Tramola: yelken tam dolu' },
          { mode: 'heading', h: 340, dur: 1.6, speed: 0.9, turn: 0.6, note: 'Çok hızlı: kendini öne attı!' },
          { mode: 'hold', h: 350, dur: 2.0, speed: 0.01, turn: 0.6, note: 'Burnu start hattında: rüzgarüstü kapandı' },
          { mode: 'hold', h: 345, dur: 15.5, speed: 0.004, turn: 0.8, drift: 3, note: 'Geri kayıyor: yerini kaybetti' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.4, turn: 0.8 }
        ] }
    ],
    // iki grup: rüzgaraltı (pin tarafı) ve rüzgarüstü (hakem botu tarafı); aradaki boşlukta S ve H
    crowdLife: { gap: 38 },
    crowd: [
      { slot: 0.10, drift: 0.3 }, { slot: 0.175, back: 6 }, { slot: 0.25, back: -4 }, { slot: 0.18, row: 1 },
      { slot: 0.62, id: 'W', name: 'Rüzgarüstü grubun en alttakisi' }, { slot: 0.695, back: 6 }, { slot: 0.77 }, { slot: 0.72, row: 1 },
      // hakem botunun dibi baştan boş: tekneler dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 462, h: 0, until: 21, speed: 0.45 } }, { slot: 0.835, back: 6, wait: { x: 858, y: 512, h: 345, until: 20, speed: 0.45 } }, { slot: 0.80, row: 1, wait: { x: 912, y: 505, h: 355, until: 22, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 32 saniye: iki grubun arasında', text: 'Rüzgar 12 knot. Yeşil S iki grubun arasında bekliyor. Gitmek istediği yer sağdaki grubun en alttaki teknesi W\'nin hemen altı. Oradaki boşluk S\'nin hızlanma yolu olacak.' },
      { t: 2.5, title: 'Beklerken kayıyorsun', text: 'Yelken boşken rüzgar tekneyi geriye ve pin tarafına iter. S yavaş yavaş soldaki gruba yaklaşıyor ve start hattından uzaklaşıyor. Hiçbir şey yapmazsan yarım dakikada iki üç boy kaybedersin.' },
      { t: 5.5, title: 'Birinci yol: iskotayı bir an çek', text: 'En küçük düzeltme bu. Burnu biraz aç ve iskotayı bir an çek. Tekne biraz ileri gidince hemen orsala ve yelkeni boşalt. Böylece hızlanmadan yükselirsin. Çok çekersen tekne hızlanır ve start hattına fırlarsın.' },
      { t: 8, title: 'Ama yine kayıyor', text: 'Bu düzeltme seni yukarı taşır ama sağa taşımaz. S hâlâ soldaki gruba yakın. İstediği yer sağda, W\'nin altında. Sağa gitmek için tramola gerekir.' },
      { t: 12, title: 'İkinci yol: iki tramola ve dur', text: 'S tramola atıp W\'ye doğru gidiyor. Hemen ikinci tramolayı atıp sancak kontraya dönüyor ve yelkeni boşaltıp duruyor. Hem yükseldi hem de W\'ye yaklaştı. İskele kontradayken herkese yol verir, bu Kural 10. Bu yüzden S bu hamleyi kısa tutuyor.' },
      { t: 12.6, title: 'H: aynı hamle, fazla hız', text: 'Turuncu H de iki tramola atıyor ama yelkenini tam dolduruyor. Tekne hızlanıyor, duramıyor ve öne fırlıyor. Burnu start hattının önüne çıkıyor. Start\'a 20 saniye kala bu, erken start tehlikesi demek.' },
      { t: 15.5, title: 'W\'nin altında yer', text: 'S artık W\'nin hemen altında. Altında da soldaki gruba kadar boş su var. Ama rüzgar onu kaydırmaya devam ediyor. Yerini tutmak için sürekli küçük düzeltmeler yapmalı.' },
      { t: 20, title: 'Üçüncü yol: durduğun yerde tramola', text: 'Neredeyse duran bir tekne de tramola atabilir. Dümeni bas ve bumbayı ters iterek burnu rüzgardan geçir. Yelken öbür tarafa geçince yine dur. Dümeni ileri geri sallayıp tekneyi itmek yasak, bu Kural 42. Hareketi çabuk bitir ama tekneyi öne fırlatma.' },
      { t: 25.2, title: 'Dördüncü yol: aç, doldur, orsala', text: 'Burnu biraz aç ve yelkeni doldur. Tekne biraz hız alınca orsala ve burnu rüzgara ver. Hız tekneyi yukarı taşır ve S, W\'nin hizasında yeniden durur. Kaydıysan ya da sıkıştıysan en çabuk yükselme yolu budur.' },
      { t: 29.9, title: '2 saniye kala doldur', text: 'S, W\'nin hemen altında ve start hattına çok yakın. Bu yüzden 2 saniye kala doldurması yetiyor. Altındaki boşluğa biraz düşüp hızlanıyor.' },
      { t: 32, title: 'START', text: 'S, W ile yan yana ve temiz havada çıkıyor. H ise öne fırladıktan sonra yelken boş geri kaydı. Start\'ta komşularının gerisinde kaldı.' },
      { t: 36, title: 'Özet', text: 'Beklerken kayarsın ama dört çaren var. İskotayı bir an çek. İki tramola at ve dur. Durduğun yerde tramola at. Ya da burnu aç, doldur ve orsala. Her birinde hareket kısa bitsin ve tekne öne fırlamasın. Senin yerin yukarıdaki teknenin hemen altı.' }
    ],
    expectFaults: [],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA8: pin avantajlı, pin'de karmaşa ----------
  S.push({
    id: 'ia8-pin-chaos',
    category: 'İleri Taktik', topic: 'Start · Pin',
    title: 'Pin\'de karmaşa: layline\'ın üstünde kal, altında kalırsan çık',
    summary: 'Rüzgar sola dönmüş, pin çok avantajlı ve filonun yarısı pin\'e yığılıyor. Yeşil P erken gelir, pin layline\'ının üstünde ve pin\'in bir boy içinde yerini alır, start\'ta pin\'den çıkar. Turuncu L kalabalıkta aşağı itilir ve layline\'ın altında kalır. Start\'ta pin\'e yetişemez, tramola atıp herkese yol vermek zorunda kalır. Mor Y geç gelir, ön sıra dolmuştur ve ikinci sırada, pis havada çıkar.',
    duration: 38,
    baseSpeed: 40,
    tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 345,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 30,
    committeeLabel: 'upright',
    rungs: { boat: 'P', from: 30.5 },
    laylines: [{ x: 200, y: 440, tack: 'starboard', len: 330, from: 0, to: 31, label: 'Pin layline\'ı: bunun ALTINDA pin dönülmez' }],
    boats: [
      { id: 'P', name: 'Layline üstünde, pin\'den', role: 'dogru', color: '#2a9d8f',
        start: { x: 410, y: 572, h: 300 }, v0: 25,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 5.4, turn: 0, speed: 0.75, note: 'Erken: layline üstünden pin\'e' },
          { mode: 'hold', h: 335, dur: 23.35, speed: 0.006, turn: 1.2, note: 'Pin\'in bir boy içinde: yer benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.25, turn: 0.8 }
        ] },
      { id: 'L', name: 'Layline altında kalan', role: 'hata', color: '#e76f51',
        start: { x: 290, y: 540, h: 335 }, v0: 0,
        segs: [
          { mode: 'hold', h: 335, dur: 14, speed: 0.006, turn: 0, drift: 1, note: 'Kalabalıkta aşağı itildi' },
          { mode: 'hold', h: 335, dur: 12, speed: 0.006, turn: 0, drift: 1, note: 'Layline\'ın ALTINDA' },
          { mode: 'closehauled', tack: 'starboard', dur: 1.8, turn: 0.8, note: 'Pin\'i dönemiyor!' },
          { mode: 'heading', h: 40, dur: 1.3, turn: 0.8, speed: 0.6, note: 'Tramola: herkese yol ver (K13)' },
          { mode: 'heading', h: 105, dur: 3.6, turn: 1.0, speed: 0.8, note: 'İskele kontra: herkesin arkasından (K10)' },
          { mode: 'closehauled', tack: 'port', dur: 4.3, turn: 1.0 }
        ] },
      { id: 'Y', name: 'Geç gelen, ikinci sırada', role: 'hata', color: '#c77dff',
        start: { x: 700, y: 610, h: 270 }, v0: 10,
        segs: [
          { mode: 'hold', h: 270, dur: 13, speed: 0.05, turn: 0, note: 'Pin\'e son anda girerim' },
          { mode: 'heading', h: 290, dur: 6.5, turn: 1.0, speed: 0.75, note: 'Geç: pin\'e doğru' },
          { mode: 'hold', h: 335, dur: 9, speed: 0.01, turn: 1.0, note: 'Ön sıra dolu: ikinci sırada' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.5, turn: 0.8, note: 'Pis rüzgarda' }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.19, drift: 0.3 }, { slot: 0.28, back: 6 }, { slot: 0.37, back: -4 }, { slot: 0.46, back: 8 }, { slot: 0.55 }, { slot: 0.24, row: 1 }, { slot: 0.42, row: 1 },
      { slot: 0.68, back: 4 },
      // hakem botunun dibi baştan boş: tekneler dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 462, h: 0, until: 21, speed: 0.45 } }, { slot: 0.835, back: 6, wait: { x: 858, y: 512, h: 345, until: 20, speed: 0.45 } }, { slot: 0.80, row: 1, wait: { x: 912, y: 505, h: 355, until: 22, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: pin çok avantajlı', text: 'Rüzgar sola dönmüş ve pin ucu yaklaşık üç boy önde. Bu yüzden filonun yarısı pin\'e toplanıyor. Mavi kesikli çizgi pin\'in layline\'ı. Bu çizginin üstündeysen pin\'e yetişirsin.' },
      { t: 2, title: 'P erken ve layline\'ın üstünden geliyor', text: 'Yeşil P erkenden, sancak kontrada ve layline\'ın üstünden pin\'e geliyor. Aynı kontrada yan yana iki tekneden alttakinin hakkı vardır, bu Kural 11. O yüzden bekleyenler ona yer açıyor.' },
      { t: 6, title: 'Pin\'e yakın dur ama değme', text: 'P pin\'in bir boy içinde ve layline\'ın üstünde duruyor ama pin\'e hiç değmiyor. Değerse bir tur ceza atar, bu Kural 31.' },
      { t: 10, title: 'L kalabalıkta aşağı itildi', text: 'Turuncu L, P\'nin arkasında bekliyor. Önünde P, yukarısında filo var. Yer bulamadıkça kayıyor ve sonunda layline\'ın altında kaldı.' },
      { t: 13, title: 'Y geç geliyor', text: 'Mor Y son anda girerim diye dışarıda bekledi. Şimdi geliyor ama ön sıra çoktan doldu.' },
      { t: 16, title: 'Layline\'ın altındaysan', text: 'Layline\'ın altındaki tekne orsa gitse de pin\'e yetişemez, burnu pin\'in soluna düşer. Ya erken tramola atıp çıkmalı ya da herkesin arkasından dolaşmalı. Son anda orsalayıp pin\'i dönmeye çalışırsan pin\'e çarparsın.' },
      { t: 21, title: 'Y ikinci sırada', text: 'Y ön sıradakilerin hemen arkasında, pis havada kaldı ve hızlanacak yeri yok. Arkadaki tekne öndekine yol verir, bu Kural 12.' },
      { t: 26, title: 'L yetişemeyecek', text: 'L yelkenini doldurup pin\'e gidiyor ama layline\'ın altında olduğu için pin\'in soluna düşecek. Pin\'in dışından geçmek start sayılmaz.' },
      { t: 27.8, title: 'L tramola atıyor', text: 'L tramola atıyor. Tramola atarken herkese yol verir, bu Kural 13. İskele kontradayken de yol verir, bu Kural 10. Herkesin arkasından dolaşacak ve pis havada kalacak.' },
      { t: 28.6, title: 'Bir buçuk saniye kala doldur', text: 'P start hattına çok yakın, bu yüzden geç dolduruyor. Burnunu biraz düşürüp hızlanıyor. Layline\'ın üstünde olduğu için pin\'i rahatça geçecek.' },
      { t: 30, title: 'START: P pin\'den çıkıyor', text: 'P pin\'in yanından, avantajlı uçtan ve temiz havada çıkıyor. Y ikinci sırada ve pis havada. L ise herkesin arkasında.' },
      { t: 35, title: 'Özet', text: 'Pin avantajlıysa erken gel, layline\'ın üstünde kal ve pin\'e yakın dur ama ona değme. Layline\'ın altına düştüysen inat etme, erken çık. Geç gelirsen ön sıra dolmuş olur.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- Start 14: pin'e değdin, ceza turu (yeni ders, 2026-12-17) ----------
  S.push({
    id: 'st14-pin-touch',
    category: 'Taktik', topic: 'Start',
    title: 'Pin\'e değdin: hemen bir tur ceza at',
    summary: 'Start\'tan hemen önce yeşil T pin\'e çok yakın orsalıyor ve teknesinin burnu pin\'e değiyor. Start şamandırasına değmek yasak, bu Kural 31. T hemen filodan uzaklaşıyor ve bir tur ceza atıyor. Bir turda bir tramola ve bir kavança olur, bu Kural 44. Ceza atarken herkese yol verir, bu Kural 21. Sonra start hattını doğru yerden geçip yarışa devam ediyor. Cezayı atmasaydı protesto edilip diskalifiye olabilirdi.',
    duration: 36,
    baseSpeed: 40, tau: 1.0,
    goBefore: 4.0,
    wind: 0,
    line: { pin: { x: 300, y: 440 }, boat: { x: 820, y: 440 } },
    startAt: 20,
    committeeLabel: 'upright',
    rungs: { boat: 'T', from: 20.5 },
    boats: [
      { id: 'T', name: 'Pin\'e değdi, ceza turu attı', role: 'dogru', color: '#2a9d8f', noAvoid: true,   // pin'e değmesi gerekiyor: engelden kaçma kapalı
        start: { x: 324, y: 474, h: 330 }, v0: 0,
        segs: [
          { mode: 'hold', h: 330, dur: 15, speed: 0.004, turn: 0.6, note: 'Pin\'e çok yakın bekliyor' },
          { mode: 'heading', h: 330, dur: 2.1, speed: 0.3, turn: 0.6, note: 'Pin\'in içinde kalmak için orsalıyor' },
          { mode: 'heading', h: 215, dur: 1.4, speed: 0.6, turn: 0.8, note: 'Değdi! Filodan uzaklaşıyor' },
          { mode: 'heading', h: 160, dur: 1.4, speed: 0.6, turn: 1.0, note: 'Ceza turu: kavança' },
          { mode: 'heading', h: 95, dur: 3.0, speed: 0.7, turn: 1.0 },
          { mode: 'heading', h: 20, dur: 1.4, speed: 0.5, turn: 1.0, note: 'Ceza turu: tramola' },
          { mode: 'closehauled', tack: 'starboard', dur: 13, turn: 1.0, note: 'Ceza bitti: şimdi start' }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 0.4, ang: 75 },
    crowd: [
      { slot: 0.20 }, { slot: 0.31, back: 4 }, { slot: 0.42 }, { slot: 0.53, back: 6 }, { slot: 0.66 }, { slot: 0.80, back: 4 },
      { slot: 0.36, row: 1 }, { slot: 0.60, row: 1 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 20 saniye', text: 'Yeşil T pin\'in hemen yanında bekliyor. Pin\'den çıkmak istiyor ama pin\'e çok yakın. Gri filo da start hattının dibinde.' },
      { t: 15, title: 'Pin\'e fazla yakın', text: 'T pin\'in içinde kalmak için orsalıyor ama fazla yaklaştı. Burnu pin\'e değiyor. Start şamandırasına değmek yasak, bu Kural 31.' },
      { t: 17.4, title: 'Hemen filodan uzaklaş', text: 'Değdiğini fark eden tekne cezayı hemen atar. T önce burnu açıp filodan uzaklaşıyor. Ceza atan tekne herkese yol verir, bu Kural 21.' },
      { t: 18.8, title: 'Bir tur: kavança', text: 'Şamandıraya değmenin cezası bir tur. Bir turda bir kavança ve bir tramola olur, bu Kural 44. T önce kavança atıyor.' },
      { t: 23.8, title: 'Bir tur: tramola', text: 'Şimdi de tramola atıyor ve tur tamamlanıyor. Bu arada filo start aldı ve hattan uzaklaşıyor.' },
      { t: 26, title: 'Şimdi start', text: 'T cezasını bitirdi. Start hattını pin ile hakem botu arasından, doğru yönde geçmesi gerekiyor. Filonun arkasında ama yarışta.' },
      { t: 30, title: 'Cezayı atmasaydı', text: 'T cezayı atmasaydı başka bir tekne onu protesto edebilirdi. Protestoda haksız bulunursa diskalifiye olur, yani o yarıştan puan alamaz. Birkaç saniye kaybetmek her zaman daha iyidir.' },
      { t: 34, title: 'Özet', text: 'Pin\'e yakın dur ama değme. Değdiysen hemen filodan uzaklaş, bir kavança ve bir tramola at. Sonra start hattını doğru yerden geç.' }
    ],
    addBoat: { pin: { x: 400, y: 590 }, middle: { x: 560, y: 600 }, committee: { x: 700, y: 590 } },
    startSlots: { pin: [0.2], middle: [0.5], committee: [0.8] }
  });

  // ---------- İA9: bekleme teknikleri: orsala, yelkeni ters bas, geri git ----------
  S.push({
    id: 'ia9-brake-back',
    category: 'İleri Taktik', topic: 'Start · Yer tutma',
    title: 'İA9 · Fren yap: orsala, yelkeni ters bas, geri git',
    summary: 'Seçtiğin boşluğa hızla geldin ve start hattı çok yakın. Nasıl durursun? Yeşil B önce orsalayıp hızını keser. Yetmeyince bumbayı rüzgara doğru itip yelkeni ters basar ve tekneyi biraz geri götürür, sonra yelken boş bekler. Yelkeni ters basıp geri giden tekne herkese yol verir, bu Kural 21. Turuncu E yalnız orsalar, tekne kayıp start hattını geçer, geri dönmek için dolaşırken yerini kaybeder.',
    duration: 40,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman: orsalayınca ~1 boy kayar (2026-12-17)
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 32,
    committeeLabel: 'upright',
    rungs: { boat: 'B', from: 32.5 },
    expectEarly: ['E'],
    boats: [
      { id: 'B', name: 'Orsala, ters bas, geri git', role: 'dogru', color: '#2a9d8f',
        start: { x: 735, y: 665, h: 315 }, v0: 34,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 5.6, turn: 0, note: 'Boşluğa hızla geliyor' },
          { mode: 'hold', h: 0, dur: 2.0, speed: 0.004, turn: 0.6, note: '1) Orsala: hızını kes' },
          { mode: 'back', h: 0, dur: 1.9, speed: 0.35, turn: 0, note: '2) Yelkeni ters bas: geri git' },
          { mode: 'hold', h: 352, dur: 4.7, speed: 0.004, turn: 0.6, note: '3) Yelken boş, burun rüzgarda' },
          { mode: 'back', h: 352, dur: 0.8, speed: 0.15, turn: 0, note: 'Kısa ters basış: yerini koru' },
          { mode: 'hold', h: 345, dur: 14.15, speed: 0.004, turn: 0.6, note: 'Hat yarım boy önde, altı boş' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.65, turn: 0.8 }
        ] },
      { id: 'E', name: 'Fren yok: hattı geçen', role: 'hata', color: '#e76f51',
        start: { x: 569, y: 630, h: 315 }, v0: 34,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 5.8, turn: 0, note: 'O da hızla geliyor' },
          { mode: 'hold', h: 0, dur: 3.4, speed: 0.004, turn: 0.6, note: 'Yalnızca orsaladı: süzülüyor' },
          { mode: 'hold', h: 0, dur: 1.2, speed: 0.004, turn: 0, note: 'Hattın üstüne çıktı!' },
          { mode: 'heading', h: 250, dur: 1.4, turn: 0.8, speed: 0.6, note: 'Geri dönmek için dolaşıyor' },
          { mode: 'heading', h: 175, dur: 3.2, turn: 0.9, speed: 0.6, note: 'Geri dönmek için dolaşıyor' },
          { mode: 'heading', h: 60, dur: 1.0, turn: 1.0, speed: 0.6, note: 'Tramola, yeniden geliyor' },
          { mode: 'hold', h: 345, dur: 14.2, speed: 0.01, turn: 1.0, note: 'Yerini kaybetti: geride' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.8, turn: 0.8, note: 'Kirli havada' }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.06, drift: 0 }, { slot: 0.145, drift: 0.1 }, { slot: 0.21, back: -4 }, { slot: 0.39, back: 6 }, { slot: 0.465 }, { slot: 0.69, back: 6 }, { slot: 0.765, back: -4 },
      { slot: 0.10, row: 1, drift: 0.2 },
      // hakem botunun dibi baştan boş: tekneler dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 462, h: 0, until: 21, speed: 0.45 } }, { slot: 0.835, back: 6, wait: { x: 858, y: 512, h: 345, until: 20, speed: 0.45 } }, { slot: 0.80, row: 1, wait: { x: 912, y: 505, h: 355, until: 22, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 32 saniye: hızlı geliyorsun', text: 'Yeşil B ortadaki boşluğu seçmiş ve tam hızla geliyor. Ama start hattı çok yakın, bir şey yapmazsa hattın önüne çıkacak. Turuncu E de aynı durumda.' },
      { t: 5.6, title: 'Birinci adım: orsala', text: 'B burnunu rüzgara verince yelken boşalıyor ve tekne yavaşlıyor. Ama Optimist hemen durmaz, bir süre daha kayar. Bu yüzden yalnız orsalamak çoğu zaman yetmez.' },
      { t: 7.6, title: 'İkinci adım: yelkeni ters bas', text: 'B bumbayı rüzgara doğru itiyor. Yelken öbür taraftan dolup tekneyi geri itiyor. Geri giderken dümen de ters çalışır. B böylece yarım boy kadar geri gidiyor.' },
      { t: 8.5, title: 'Geri giden tekne yol verir', text: 'Yelkenini ters basıp geri giden tekne, öyle yapmayan herkese yol verir. Buna Kural 21 diyoruz. B geri gitmeden önce arkasına bakıyor, arkası boş. Arkanda biri varsa az git, çünkü ona çarparsan suç senin olur.' },
      { t: 9.4, title: 'E yalnız orsaladı', text: 'Turuncu E de orsaladı ama yelkeni ters basmadı. Tekne kaymaya devam etti ve burnu start hattının önüne çıktı. Start işaretinden önce geri dönüp hattın gerisine geçmek zorunda.' },
      { t: 10.4, title: 'Üçüncü adım: yelken boş bekle', text: 'B yelkeni boş, burnu rüzgarda bekliyor. Start hattı yarım boy önünde. Gerekirse yelkeni bir an ters basıp yerinde kalıyor. İskotayı biraz çekmek seni ileri götürür, ters basmak geri. İkisiyle tekneyi istediğin yerde tutabilirsin.' },
      { t: 12, title: 'E dolaşırken yerini kaybediyor', text: 'Hattın önüne çıkan tekne geri dönmek için dolaşmak zorunda. E yerine döndüğünde komşularının bir boy gerisinde kalıyor ve altında boşluk yok.' },
      { t: 29.3, title: '3 saniye kala doldur', text: 'B burnunu biraz düşürüp yelkenini dolduruyor. Start hattı yarım boy önde ve altı boş, bu yüzden tam zamanında hızlanıyor.' },
      { t: 32, title: 'Start', text: 'B kendi boşluğundan hızla ve temiz havada çıkıyor. E ise komşularının gerisinden, onların pis rüzgarında çıkıyor.' },
      { t: 36, title: 'Özet', text: 'Fren yapmak için önce orsala, sonra yelkeni ters bas ve yelken boş bekle. Yalnız orsalamak yetmez, tekne kayar ve hattın önüne çıkarsın. Geri giderken mutlaka arkana bak, çünkü geri giden tekne yol verir.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA10: boşluğunu savun ----------
  S.push({
    id: 'ia10-defend-gap',
    category: 'İleri Taktik', topic: 'Start · Yer tutma',
    title: 'Boşluğunu savun: altını kapat, kimse sokulmasın',
    summary: 'Yer tutmanın ikinci yarısı, hızlanma boşluğunu korumaktır. Yeşil S yukarıdaki komşusu W\'nin hemen altına yerleşmiş. Altında bir tekne sığacak boşluk var. Geç gelen G bu boşluğa sokulmak ister. S burnunu biraz düşürür, yelken boşken yana kayar ve boşluğu kapatır. G yer bulamaz, arkadan dolaşır. Turuncu H ise boşluğunun ortasında bekler. Geç gelen K onun altına sokulur ve H hızlanacak yeri olmadan kalır.',
    duration: 40,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 32,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 32.5 },
    boats: [
      { id: 'S', name: 'Boşluğunu savunan', role: 'dogru', color: '#2a9d8f',
        start: { x: 590, y: 480, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 17, speed: 0.004, turn: 0, note: 'W\'nin altında, rüzgaraltı boş' },
          { mode: 'hold', h: 325, dur: 3.2, speed: 0.004, turn: 0.8, drift: 7, driftH: 265, note: 'Burnu düşür, yanlamasına kay' },
          { mode: 'hold', h: 345, dur: 9.9, speed: 0.004, turn: 0.8, note: 'Boşluk benim: kimse sığmaz' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.9, turn: 0.8 }
        ] },
      { id: 'G', name: 'Sokulmak isteyen, yer bulamayan', role: 'hata', color: '#c77dff',
        start: { x: 650, y: 628, h: 315 }, v0: 0,
        segs: [
          { mode: 'hold', h: 330, dur: 14, speed: 0.02, turn: 0, note: 'Son anda sokulurum' },
          { mode: 'closehauled', tack: 'starboard', dur: 5.2, turn: 0.8, speed: 0.7, note: 'S\'nin rüzgaraltına sokulmak istiyor' },
          { mode: 'hold', h: 330, dur: 2.0, speed: 0.02, turn: 0.8, note: 'Yer yok!' },
          { mode: 'heading', h: 215, dur: 1.8, turn: 1.0, speed: 0.4, note: 'Arkadan dolaşıyor' },
          { mode: 'hold', h: 345, dur: 7.8, speed: 0.01, turn: 1.0, note: 'İkinci sırada' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.2, turn: 0.8, note: 'Pis havada' }
        ] },
      { id: 'H', name: 'Boşluğun ortasında bekleyen', role: 'hata', color: '#e76f51',
        start: { x: 422, y: 478, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 30.2, speed: 0.004, turn: 0, note: 'Boşluğun ortasında' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.8, turn: 0.8, speed: 0.85, note: 'Altı dolu: hızlanamıyor' }
        ] },
      { id: 'K', name: 'Geç gelip sokulan', color: '#8d99ae',
        start: { x: 485, y: 592, h: 315 }, v0: 0,
        segs: [
          { mode: 'hold', h: 330, dur: 14.5, speed: 0.02, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5.4, turn: 0.8, speed: 0.7, note: 'H\'nin rüzgaraltına sokuluyor' },
          { mode: 'hold', h: 345, dur: 10.45, speed: 0.004, turn: 0.9, note: 'H\'nin altında' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.65, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.05, back: 22, drift: 0 }, { slot: 0.12, back: 20, drift: 0.2 }, { slot: 0.185, back: 24, drift: 0.3 }, { slot: 0.43, back: 22, drift: 0 }, { slot: 0.495, back: 18 },
      { slot: 0.67, back: 24, drift: 0, id: 'W', name: 'S\'nin rüzgarüstü komşusu' }, { slot: 0.745, back: 24 },
      { slot: 0.14, row: 1, back: 10, drift: 0.2 },
      // hakem botunun dibi baştan boş: tekneler dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 462, h: 0, until: 21, speed: 0.45 } }, { slot: 0.835, back: 20, wait: { x: 858, y: 512, h: 345, until: 20, speed: 0.45 } }, { slot: 0.80, row: 1, wait: { x: 912, y: 505, h: 355, until: 22, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 32 saniye: yerini koru', text: 'Yeşil S erken gelip yukarıdaki komşusu W\'nin hemen altına yerleşti. Altında bir tekne sığacak boş su var, bu S\'nin hızlanma yolu. Turuncu H de yerini almış ama boşluğunun tam ortasında duruyor.' },
      { t: 6, title: 'Boşluğu herkes görüyor', text: 'Start yaklaştıkça geç kalan tekneler boşluk arar ve boş su gördükleri yere sokulur. Sokulan tekne aşağıda olduğu için hakkı olur. Boşluğu bir kez kaptırırsan geri alamazsın.' },
      { t: 14, title: 'G ve K geliyor', text: 'Geç kalan iki tekne geliyor. Mor G, S\'nin altındaki boşluğa, gri K de H\'nin altındaki boşluğa bakıyor. Arkadan gelen tekne yan yana gelene kadar öndekine yol verir, bu Kural 12.' },
      { t: 17, title: 'S boşluğu kapatıyor', text: 'S burnunu biraz düşürüyor ve yelkeni boş bırakıyor. Tekne yana doğru kayıyor. Hızlanmıyor, öne de gitmiyor, sadece boşluğu kapatıyor. Artık G\'ye yer kalmıyor.' },
      { t: 20.2, title: 'G yer bulamadı', text: 'G boşluğa geldiğinde yer yok. Zorlarsa birine çarpacak ve arkadan gelen olarak yol vermek onun işi. Bu yüzden bordalayıp arkadan dolaşıyor ve ikinci sırada kalacak.' },
      { t: 21, title: 'K, H\'nin altına girdi', text: 'H boşluğun ortasında durduğu için iki yanında da boş yer vardı ve K alttaki yere girdi. Şimdi H iki teknenin arasında sıkıştı. Start\'ta hızlanacak yeri kalmadı.' },
      { t: 30, title: '2 saniye kala doldur', text: 'S altındaki boşluğu korudu. Start hattına çok yakın, bu yüzden şimdi oraya düşüp yelkenini dolduruyor ve hızlanıyor.' },
      { t: 32, title: 'START', text: 'S temiz havada çıkıyor. H ise K\'nin üstünde ve yavaş. K hızlanınca H\'nin önü kapanıyor. G de ikinci sırada kaldı.' },
      { t: 36, title: 'Özet', text: 'Yerini aldıktan sonra altındaki boşluğa sahip çık. Biri bakıyorsa burnunu biraz düşür ve yelken boşken yana kayarak boşluğu daralt. Boşluğun ortasında beklersen yarısını kaptırırsın. Yukarıdaki komşuna yakın durursan üstteki boşluğu da kapatmış olursun.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA11: B planı: seçtiğin boşluk dolarsa ----------
  S.push({
    id: 'ia11-plan-b',
    category: 'İleri Taktik', topic: 'Start · Orta',
    title: 'B planı: seçtiğin boşluk dolarsa yoldaki ikinci boşluğa gir',
    summary: 'Yeşil S start\'a 32 saniye kala start hattına bakar. Hakem botu tarafındaki avantajlı geniş boşluğu seçer, bu A planı. Yoldaki orta boşluğu da aklına yazar, bu B planı. Filonun altından giderken gri F gelip A boşluğunu doldurur. S bunu görünce hemen B boşluğuna girer ve rahat çıkar. Turuncu D\'nin B planı yoktur. Dolan boşluğa gitmeye devam eder ve F\'nin arkasında, ikinci sırada kalır.',
    duration: 40,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 5,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 32,
    committeeLabel: 'upright',
    rungs: { boat: 'S', from: 32.5 },
    sightline: { from: 0, to: 5, label: 'Pin ile hakem botunu hizala: iki boşluk seç' },
    gaps: { from: 2, to: 29, items: [
      { a: 4, b: 5, label: 'B planı', color: '#fbbf24' },
      { a: 6, b: 7, label: 'A planı · avantajlı', color: '#34d399' }
    ] },
    boats: [
      { id: 'S', name: 'A planı + B planı', role: 'dogru', color: '#2a9d8f',
        start: { x: 88, y: 452, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 4, speed: 0.04, turn: 0, note: 'İki boşluk seçti: A ve B' },
          { mode: 'heading', h: 160, dur: 3.2, turn: 0.8, note: 'Hattın altına iniyor' },
          { mode: 'heading', h: 90, dur: 7.2, turn: 1.0, note: 'Apaz: A planına doğru' },
          { mode: 'heading', h: 40, dur: 2.0, turn: 0.8, speed: 1, note: 'A doldu! B planına gir' },
          { mode: 'hold', h: 350, dur: 13.5, speed: 0.004, turn: 1.0, note: 'B boşluğunda, komşunun altında' },
          { mode: 'closehauled', tack: 'starboard', dur: 10.1, turn: 0.8 }
        ] },
      { id: 'D', name: 'Yalnızca A planı', role: 'hata', color: '#e76f51',
        start: { x: 70, y: 600, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 6, speed: 0.04, turn: 0 },
          { mode: 'heading', h: 92, dur: 12.4, turn: 1.0, note: 'Apaz: yalnızca A planı' },
          { mode: 'heading', h: 40, dur: 1.4, turn: 0.8, speed: 0.7, note: 'A dolu! B planı yok' },
          { mode: 'hold', h: 350, dur: 10.8, speed: 0.01, turn: 1.0, note: 'F\'nin arkasında, ikinci sırada' },
          { mode: 'closehauled', tack: 'starboard', dur: 9.4, turn: 0.8, note: 'Pis havada' }
        ] },
      { id: 'F', name: 'A boşluğunu dolduran', color: '#8d99ae',
        start: { x: 735, y: 612, h: 320 }, v0: 0,
        segs: [
          { mode: 'hold', h: 330, dur: 9, speed: 0.02, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 5.0, turn: 0.8, speed: 0.8, note: 'A boşluğuna giriyor' },
          { mode: 'hold', h: 350, dur: 16.2, speed: 0.004, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', dur: 9.8, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.06, back: 20, drift: 0.2 }, { slot: 0.13, back: 24, drift: 0.5 }, { slot: 0.20, back: 20 }, { slot: 0.27, back: 26 }, { slot: 0.34, back: 22 },
      { slot: 0.52, back: 22, drift: 0 }, { slot: 0.59, back: 22, drift: 0 }, { slot: 0.80, back: 22 },
      // hakem botunun dibi baştan boş: tekne dışarıda bekler, açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 462, h: 5, until: 21, speed: 0.45 } },
      { slot: 0.15, row: 1, back: 6, drift: 0.3 }, { slot: 0.86, row: 1, wait: { x: 912, y: 505, h: 0, until: 22, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 32 saniye: iki boşluk seç', text: 'Hakem botu ucu biraz avantajlı. S start hattının uzantısından bakıp iki boşluk seçiyor. Yeşil olan avantajlı taraftaki geniş boşluk, bu A planı. Sarı olan yolda kalan orta boşluk, bu B planı.' },
      { t: 4, title: 'Filonun altından A planına', text: 'S start hattının altına inip apaz giderek A planına gidiyor. Yolda B boşluğunun altından geçeceği için gözü hem A\'da hem de B\'de.' },
      { t: 9, title: 'F geliyor', text: 'Gri F hakem botu tarafından A boşluğuna doğru geliyor. Oraya daha yakın olduğu için S\'den önce varacak.' },
      { t: 14.5, title: 'A doldu: B planı', text: 'S, F\'nin A boşluğuna girdiğini görüyor. Tam B\'nin altındayken hemen orsalayıp B\'ye giriyor ve yukarıdaki komşusunun altına yerleşiyor. Hızlı karar vermek çok önemli. Biraz daha gitseydi B\'yi de kaçırırdı.' },
      { t: 17.5, title: 'D\'nin B planı yok', text: 'Turuncu D de A planına gidiyordu ama yedek planı yok. A\'nın dolduğunu görse bile oraya gitmeye devam ediyor.' },
      { t: 22, title: 'D ikinci sırada', text: 'D, A boşluğuna vardığında F çoktan yerleşmiş ve girecek yer kalmamış. F\'nin hemen arkasında, ikinci sırada kalıyor. Arkadaki tekne öndekine yol verir, bu Kural 12.' },
      { t: 29.9, title: '2 saniye kala doldur', text: 'S start hattına çok yakın. Altındaki boş suya biraz düşüp yelkenini dolduruyor ve hızlanıyor.' },
      { t: 32, title: 'START', text: 'S start hattının ortasından, temiz havada çıkıyor. A ucu biraz avantajlıydı ama temiz bir start, ikinci sırada pis havada kalmaktan çok daha iyidir. D ise F\'nin pis havasında.' },
      { t: 36, title: 'Özet', text: 'Her zaman iki boşluk seç. En iyisi A, yolda kalanı B olsun. A dolarsa ya da rüzgar dönerse hemen B\'ye geç. Yedek planı olmayan tekne dolu boşluğa inatla gider ve arkada kalır.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- İA12: son saniyede iskele kontradan boşluğa tramola ----------
  S.push({
    id: 'ia12-late-port-tack',
    category: 'İleri Taktik', topic: 'Start · Orta',
    title: 'Son saniyelerde iskele kontradan tramola: boşluk yeterli mi?',
    summary: 'Son saniyelerde filonun altından iskele kontrada gelip bir boşluğa tramola atmak hızlı bir start olabilir. Ama boşluk tramolayı bitirip hızlanacak kadar geniş olmalı. Yeşil X geniş boşluğu seçer, tramolasını komşularından uzakta bitirir ve hızlanarak çıkar. Turuncu P dar boşluğa, bir sancak teknenin dibine tramola atar. Tramola atarken yol vermesi gerekir, bu Kural 13. Sancak kontraya geçince de öbür tekneye kaçacak yer bırakmalıdır, bu Kural 15. Sancak tekne kaçmak zorunda kalır, P protesto edilir ve iki tur ceza atar.',
    duration: 46,
    baseSpeed: 40, tau: 1.0,   // gerçek zaman (2026-12-17); eski clockScale 4 ile aynı hareket
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 32,
    committeeLabel: 'upright',
    rungs: { boat: 'X', from: 32.5 },
    gaps: { from: 14, to: 29.5, items: [
      { a: 3, b: 4, label: 'Geniş: tramola + hızlanma yeri', color: '#34d399' },
      { a: 6, b: 7, label: 'Dar', color: '#f87171' }
    ] },
    boats: [
      { id: 'X', name: 'Geniş boşluğa tramola', role: 'dogru', color: '#2a9d8f',
        start: { x: 100, y: 545, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 15.1, speed: 0.03, turn: 0, note: 'İskele kontrada, filonun altında' },
          { mode: 'heading', h: 92, dur: 8.6, turn: 1.0, speed: 0.8, note: '17 saniye kala: filonun altından' },
          { mode: 'heading', h: 40, dur: 2.2, turn: 0.8, speed: 0.8, note: 'Geniş boşluğa yöneliyor' },
          { mode: 'heading', h: 340, dur: 2.0, turn: 1.0, speed: 0.25, note: 'Tramola: komşulardan 1,5 boy uzakta' },
          { mode: 'hold', h: 345, dur: 2.4, speed: 0.01, turn: 0.6, note: 'Tramola bitti, yer benim' },
          { mode: 'closehauled', tack: 'starboard', dur: 21.7, turn: 0.8 }
        ] },
      { id: 'P', name: 'Dar boşluğa, dibine tramola', role: 'hata', color: '#e76f51',
        start: { x: 192, y: 606, h: 90 }, v0: 2,
        segs: [
          { mode: 'hold', h: 90, dur: 17, speed: 0.03, turn: 0 },
          { mode: 'heading', h: 90, dur: 8.2, turn: 1.0, speed: 0.85, note: '15 saniye kala: filonun altından' },
          { mode: 'heading', h: 50, dur: 3.3, turn: 0.8, speed: 0.85, note: 'Dar boşluğa' },
          { mode: 'heading', h: 330, dur: 1.4, turn: 0.8, speed: 0.5, note: 'HATA: sancak teknenin dibine tramola (K13, K15)' },
          { mode: 'hold', h: 335, dur: 1.6, turn: 0.6, speed: 0.04, note: 'Protesto!' },
          { mode: 'heading', h: 90, dur: 1.6, turn: 0.9, speed: 0.4, note: 'İki tur ceza: 1. tur' },
          { mode: 'heading', h: 180, dur: 1.6, turn: 0.9, speed: 0.4 },
          { mode: 'heading', h: 270, dur: 1.6, turn: 0.9, speed: 0.4 },
          { mode: 'heading', h: 360, dur: 1.6, turn: 0.9, speed: 0.4 },
          { mode: 'heading', h: 450, dur: 1.6, turn: 0.9, speed: 0.4, note: 'İki tur ceza: 2. tur' },
          { mode: 'heading', h: 540, dur: 1.6, turn: 0.9, speed: 0.4 },
          { mode: 'heading', h: 630, dur: 1.6, turn: 0.9, speed: 0.4 },
          { mode: 'heading', h: 720, dur: 1.6, turn: 0.9, speed: 0.4 },
          { mode: 'closehauled', tack: 'starboard', dur: 6.0, turn: 0.9, note: 'Herkesin arkasında' }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 1.0, ang: 75 },   // gerçekçi
    crowd: [
      { slot: 0.06, back: 22, drift: 0.2 }, { slot: 0.13, back: 24, drift: 0.5 }, { slot: 0.20, back: 20 }, { slot: 0.27, back: 24 }, { slot: 0.48, back: 22 }, { slot: 0.55, back: 24 }, { slot: 0.62, back: 30, drift: 0 },
      { slot: 0.725, back: 28, drift: 0 }, { slot: 0.785, back: 34 },
      // hakem botunun dibi baştan boş: tekneler dışarıda bekler, filo kaydıkça açılan boşluğa süzülür
      { slot: 0.905, wait: { x: 878, y: 462, h: 0, until: 21, speed: 0.45 } }, { slot: 0.86, row: 1, wait: { x: 912, y: 505, h: 355, until: 22, speed: 0.5 } }
    ],
    steps: [
      { t: 0, title: 'Start\'a 32 saniye: filo start hattında', text: 'Filo start hattının dibinde bekliyor ve iki boşluk var. Ortada yeşil renkli geniş bir boşluk, hakem botu tarafında kırmızı renkli dar bir boşluk. Yeşil X ve turuncu P kalabalığın dışında, iskele kontrada bekliyor.' },
      { t: 6, title: 'Neden iskele kontradan gelinir?', text: 'İskele kontrada filonun altından gelen tekne bütün boşlukları görüp en iyisini seçer. Sonra boşluğun altında tramola atıp hızlanır. Ama iskele kontradayken herkese yol verir, bu Kural 10. Tramola atarken de yol verir, bu Kural 13.' },
      { t: 15.1, title: '17 saniye kala: X geliyor', text: 'X filonun altından apaz giderek geniş boşluğa geliyor. Komşularıyla arasında iki boydan fazla boş su var.' },
      { t: 23.1, title: 'Boşluk yeterli mi?', text: 'Boşluk en az üç boy olmalı. Bir boy tramola için, bir boy yukarıdaki komşudan uzak durmak için, bir boy da altında hızlanmak için.' },
      { t: 25.2, title: 'P dar boşluğa gidiyor', text: 'Turuncu P daha geç geldi ve bir tekneden biraz daha geniş olan dar boşluğa yöneldi.' },
      { t: 25.9, title: 'X tramola atıyor', text: 'X boşluğun ortasında, komşularından uzakta tramola atıp sancak kontraya geçiyor. Kimse kaçmak zorunda kalmıyor. Bir an bekleyip sonra hızlanacak.' },
      { t: 28.5, title: 'P çok yakına tramola atıyor', text: 'P tramolayı yukarıdaki teknenin hemen altında atıyor. Oysa tramola atarken herkese yol vermeli ve sancak kontraya geçince öbür tekneye kaçacak yer bırakmalıydı. Yukarıdaki tekne birden P\'nin üstünde kaldı ve kaçacak yeri yok. Bu kural ihlali.' },
      { t: 29.9, title: 'Protesto ve iki tur ceza', text: 'Sancak tekne protesto diye bağırıyor. P hemen iki tur ceza atıyor. Her turda bir tramola ve bir kavança var, bu Kural 44. Ceza atarken herkese yol verir. Start\'ta herkesin arkasında kalacak.' },
      { t: 32, title: 'START', text: 'X geniş boşluktan hızla ve temiz havada çıkıyor. P ise hâlâ ceza turlarını atıyor.' },
      { t: 44, title: 'Özet', text: 'Son saniyelerde iskele kontradan gelip tramola atacaksan boşluk en az üç boy olsun. Tramolayı komşularından uzakta bitir. Kimseyi kaçmaya zorlama. Dar bir boşlukta birinin dibine atılan tramola ceza turuyla biter.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- Start 26: start öncesi kurallar (yeni ders, 2026-12-17) ----------
  S.push({
    id: 'st26-prestart-rules',
    category: 'Kurallar', topic: 'Start',
    title: 'Start öncesi kurallar: alttaki, yavaş orsa, yeni hak',
    summary: 'Start\'tan önce de yarış kuralları geçerlidir. Aynı kontrada yan yana iki tekneden yukarıdaki yol verir, bu Kural 11. Hakkı olan tekne rotasını değiştirirse öbürüne kaçacak yer bırakır, bu Kural 16. Arkadan gelip altında yan yana gelen tekne hakkı yeni kazanır ve ilk anda yer bırakır, bu Kural 15. Yeşil L yavaşça orsalar, turuncu W yol verir. Mor A arkadan gelip L\'nin altına girer ve L\'ye yer bırakır.',
    duration: 36,
    baseSpeed: 40, tau: 1.0,
    goBefore: 4.0,
    wind: 0,
    line: { pin: { x: 220, y: 440 }, boat: { x: 820, y: 440 } },
    startAt: 30,
    committeeLabel: 'upright',
    rungs: { boat: 'L', from: 30.5 },
    boats: [
      { id: 'L', name: 'Alttaki, hakkı olan', role: 'hak', color: '#2a9d8f',
        start: { x: 620, y: 492, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 6, speed: 0.004, turn: 0, note: 'W\'nin altında, yan yana' },
          { mode: 'heading', h: 8, dur: 3.5, speed: 0.12, turn: 3.0, note: 'Yavaşça orsalıyor: K16' },
          { mode: 'hold', h: 0, dur: 18.2, speed: 0.004, turn: 1.0, note: 'Burnu rüzgarda bekliyor' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.3, turn: 0.8 }
        ] },
      { id: 'W', name: 'Yukarıdaki, yol veren', role: 'hata', color: '#e76f51',
        start: { x: 666, y: 488, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 6.6, speed: 0.004, turn: 0 },
          { mode: 'heading', h: 15, dur: 3.2, speed: 0.12, turn: 2.0, note: 'Orsalayıp yol veriyor: K11' },
          { mode: 'hold', h: 5, dur: 18.05, speed: 0.004, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', dur: 8.3, turn: 0.8 }
        ] },
      { id: 'A', name: 'Arkadan gelip altına giren', role: 'dogru', color: '#c77dff',
        start: { x: 520, y: 610, h: 20 }, v0: 0,
        segs: [
          { mode: 'hold', h: 20, dur: 12, speed: 0.004, turn: 0, note: 'Arkada bekliyor' },
          { mode: 'goto', x: 574, y: 500, speed: 0.45, rate: 60, dur: 7, note: 'Arkadan gelip L\'nin altına giriyor' },
          { mode: 'hold', h: 350, dur: 8.6, speed: 0.004, turn: 1.0, note: 'Yeni hak: önce yer bırak, K15' },
          { mode: 'closehauled', tack: 'starboard', dur: 8.4, turn: 0.8 }
        ] }
    ],
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 0.4, ang: 75 },
    crowd: [
      { slot: 0.08, back: 22 }, { slot: 0.16, back: 20 }, { slot: 0.24, back: 22 }, { slot: 0.32, back: 20 },
      { slot: 0.86, back: 22 }, { slot: 0.94, back: 18 }
    ],
    steps: [
      { t: 0, title: 'Start\'a 30 saniye: kurallar geçerli', text: 'Start\'tan önce de yarış kuralları geçerlidir. Yeşil L ile turuncu W aynı kontrada ve yan yana. L altta, W yukarıda.' },
      { t: 3, title: 'Yukarıdaki yol verir', text: 'Aynı kontrada yan yana iki tekneden yukarıdaki yol verir, bu Kural 11. W, L\'den uzak durmak zorunda.' },
      { t: 6, title: 'L orsalıyor ama yavaşça', text: 'L burnunu rüzgara doğru çeviriyor. Hakkı olan tekne de rotasını değiştirirken öbürüne kaçacak yer bırakır, bu Kural 16. L yavaş döndüğü için W\'nin kaçacak vakti var.' },
      { t: 7.5, title: 'W yol veriyor', text: 'W de orsalayıp L\'den uzaklaşıyor. L hızlı dönseydi W kaçamazdı ve kural ihlali L\'nin olurdu.' },
      { t: 12, title: 'A arkadan geliyor', text: 'Mor A arkada bekliyordu. Şimdi yavaşça gelip L\'nin altına giriyor. Arkadan gelen tekne yan yana gelene kadar öndekine yol verir, bu Kural 12.' },
      { t: 17.5, title: 'Yeni hak: önce yer bırak', text: 'A, L\'nin altında yan yana geldi ve hak artık onun. Ama hakkı yeni kazanan tekne, öbürüne kaçacak yer bırakmalıdır, bu Kural 15. A orsalayıp L\'yi sıkıştırmıyor.' },
      { t: 21, title: 'Artık L yol verir', text: 'A altta olduğu için şimdi L yukarıdaki tekne. L de A\'dan uzak duruyor. Her tekne kendi altındakine yer bırakıyor.' },
      { t: 26, title: '4 saniye kala doldur', text: 'Üçü de yelkenini dolduruyor ve hızlanıyor. Yan yana hızlanırken de aynı kurallar geçerli.' },
      { t: 30, title: 'START', text: 'Üç tekne de temiz çıkıyor. Kimse kimseye çarpmadı ve protesto yok.' },
      { t: 33, title: 'Özet', text: 'Yan yana iki tekneden yukarıdaki yol verir. Hakkı olan tekne yavaş döner ve yer bırakır. Hakkı yeni kazanan tekne de ilk anda yer bırakır.' }
    ],
    addBoat: { pin: { x: 300, y: 600 }, middle: { x: 520, y: 620 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // ---------- Start 28: genel geri çağırmadan sonra siyah bayrak (2026-12-17 gerçek zamanla yeniden) ----------
  S.push({
    id: 'ia13-black-flag',
    category: 'İleri Taktik', topic: 'Start',
    title: 'Siyah bayrak: son dakikada start hattına değme',
    summary: 'İlk start\'ta filonun çoğu erken çıktı ve hakem start\'ı tekrarladı. Yeni start siyah bayrakla. Son dakikada hattı geçen tekne diskalifiye olur, start tekrarlansa da o yarışa giremez. Filo temkinli bekler ve ortada yay oluşur. Yeşil S pin ile hakem botunu bir hizaya getirir, yarım boy geride bekler ve tam hızla çıkar. Turuncu B son dakikada burnunu hattın önüne çıkarır ve diskalifiye olur. Mor C hattın önüne son dakikadan önce çıkar, geri çekilir ve ceza almaz.',
    duration: 86,
    baseSpeed: 40, tau: 1.0,
    prepFlag: 'Siyah',
    flagDownAt: 15,           // start'a 1 dakika kala bayrak iner
    wind: 0,
    line: { pin: { x: 200, y: 440 }, boat: { x: 800, y: 440 } },
    startAt: 75,
    committeeLabel: 'right',
    rungs: { boat: 'S', from: 75.5 },
    sightline: { from: 18, to: 27, label: 'Kerteriz: pin ile hakem botu bir hizada, hat burada' },
    sag: { from: 22, to: 72 },
    expectEarly: ['B'],
    boats: [
      { id: 'S', name: 'Yarım boy geride', role: 'dogru', color: '#2a9d8f',
        start: { x: 556, y: 497, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 72.4, speed: 0.001, turn: 0 },
          { mode: 'closehauled', tack: 'starboard', dur: 13.6, turn: 0.8 }
        ] },
      { id: 'B', name: 'Son dakikada hattı geçen', role: 'hata', color: '#e76f51',
        start: { x: 392, y: 494, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 26, speed: 0.004, turn: 0, note: 'Hattın dibinde' },
          { mode: 'hold', h: 350, dur: 6, speed: 0.15, turn: 1.0, note: 'Yavaş yavaş ilerliyor' },
          { mode: 'hold', h: 350, dur: 3, speed: 0.004, turn: 0, note: 'Burnu hattın önünde: diskalifiye' },
          { mode: 'back', h: 350, dur: 4, speed: 0.15, note: 'Geri gitmek kurtarmaz' },
          { mode: 'hold', h: 345, dur: 34.5, speed: 0.001, turn: 1.0 },
          { mode: 'closehauled', tack: 'starboard', dur: 4.5, turn: 0.8 },
          { mode: 'heading', h: 160, dur: 4, turn: 2.0, speed: 0.5, note: 'Yarıştan çıktı' },
          { mode: 'heading', h: 180, dur: 4, turn: 1.0, speed: 0.5, note: 'Yarıştan çıktı' }
        ] },
      { id: 'C', name: 'Son dakikadan önce önde', role: 'hak', color: '#c77dff',
        start: { x: 652, y: 486, h: 345 }, v0: 0,
        segs: [
          { mode: 'hold', h: 345, dur: 5, speed: 0.004, turn: 0 },
          { mode: 'hold', h: 350, dur: 5.5, speed: 0.15, turn: 1.0, note: 'İlerliyor' },
          { mode: 'hold', h: 350, dur: 1.0, speed: 0.004, turn: 0, note: 'Hattın önünde: henüz son dakika değil' },
          { mode: 'back', h: 350, dur: 3.5, speed: 0.2, note: 'Geri gidiyor: ceza yok' },
          { mode: 'hold', h: 345, dur: 58.1, speed: 0.001, turn: 1.0, note: 'Yarım boy geride' },
          { mode: 'closehauled', tack: 'starboard', dur: 12.9, turn: 0.8 }
        ] }
    ],
    // temkinli filo: uçlar hatta yakın, orta 1-1,5 boy geride (siyah bayrak yayı)
    crowdLife: { gap: 38 },
    leeway: { from: 0, rate: 0.3, ang: 75 },
    crowd: [
      { slot: 0.06, back: 22 }, { slot: 0.13, back: 28 }, { slot: 0.33, back: 50 },
      { slot: 0.37, back: 58 }, { slot: 0.60, back: 58 }, { slot: 0.73, back: 45 },
      { slot: 0.80, back: 36 }, { slot: 0.90, back: 24 }
    ],
    steps: [
      { t: 0, title: 'Az önce: start tekrarlandı', text: 'İlk start\'ta filonun çoğu hattın önündeydi. Hakem erken çıkanları tek tek ayıramadı ve start\'ı tekrarladı. Buna genel geri çağırma denir. Bu kez hazırlık bayrağı siyah.' },
      { t: 7, title: 'Siyah bayrak ne demek?', text: 'Son dakikada teknen hattın önüne geçerse diskalifiye olursun. Geri dönmek seni kurtarmaz. Start yine tekrarlanırsa ona da giremezsin.' },
      { t: 10.5, title: 'C hattın önünde ama', text: 'Mor C hattın önüne çıktı. Ama bayrak hâlâ yukarıda. Siyah bayrak kuralı son dakikada başlar. C geri gidiyor ve ceza almıyor.' },
      { t: 15, title: '1 dakika: bayrak indi', text: 'Hazırlık bayrağı indi ve uzun bir ses geldi. Siyah bayrak kuralı başladı. Artık start\'a kadar hattın önüne geçen diskalifiye olur.' },
      { t: 19, title: 'S hattı biliyor', text: 'Yeşil S pin ile hakem botunu bir hizaya getirdi. Böylece hattın yerini biliyor ve yarım boy geride bekliyor. Yarım boy, siyah bayrakta bile güvenlidir.' },
      { t: 25, title: 'Filo temkinli: yay oluşuyor', text: 'Siyah bayrakta herkes hattan uzak durur. Ortadaki tekneler uçları göremez ve daha da geride bekler. Ortada bir yay oluşur. Hattın yerini bilen için bu büyük bir fırsat.' },
      { t: 31, title: 'B\'nin burnu hattın önünde', text: 'Turuncu B yavaş yavaş ilerledi ve burnu hattın önüne geçti. Siyah bayrakta bu kadarı yeter. B geri gitse de diskalifiye. Ama B bunu bilmiyor ve beklemeye devam ediyor.' },
      { t: 72.4, title: '3 saniye kala doldur', text: 'S yelkenini dolduruyor. Yarım boy geride olduğu için 3 saniyede start hattına varır. Komşuları bir boy geriden başlıyor.' },
      { t: 75, title: 'START', text: 'S yayın ortasından, komşularından önde ve tam hızda çıkıyor. Komşuları hâlâ hızlanıyor.' },
      { t: 79, title: 'Numaralar hakem botunda', text: 'Start\'tan sonra hakem botu diskalifiye olan teknelerin numaralarını gösterir. B numarasını görüyor ve yarıştan çıkıyor.' },
      { t: 82, title: 'Özet', text: 'Start tekrarlanınca çoğu zaman U ya da siyah bayrak gelir. Siyah bayrakta son dakikada hattın önüne geçme. Herkes temkinliyken hattın yerini bilen kazanır.' }
    ],
    addBoat: { pin: { x: 290, y: 600 }, middle: { x: 500, y: 600 }, committee: { x: 720, y: 600 } },
    startSlots: { pin: [0.1], middle: [0.5], committee: [0.9] }
  });

  // =====================================================================
  // İLERİ TEKNİK: donanım ve tekne kullanımı. Sahnede üstten görünüş + "Yandan görünüş" paneli (js/rigview.js, scn.rig).
  // =====================================================================

  // Rüzgarüstü şamandıra: aynı rota iki senaryoda, rüzgar şiddeti ve palanga miktarı farklı
  const VANG_MARK = { x: 640, y: 130, label: 'Orsa şamandırası (iskelede bırak)', zone: true };
  const VANG_STEPS = ['İskotayı sonuna kadar al', 'Bumbayı bastır', 'Palangayı al', 'İskotayı kaçır, kafa aç'];
  // board: true → İT1 (orta-sert): önce salma biraz kaldırılır (adım şeridinde ilk adım), sonra aynı sıra
  const vangKeys = (up, set, board) => {
    const B = board ? 0.35 : 0, o = board ? 1 : 0;
    const k = [
      { t: 0, sheet: 0.85, vang: up, push: 0, board: 0, p: -1 },
      { t: 4, sheet: 0.85, vang: up, push: 0, board: B, hand: 'sheet', p: o },
      { t: 5.2, sheet: 1, vang: up, push: 0, board: B, hand: 'sheet', p: o },
      { t: 5.6, sheet: 1, vang: up, push: 0, board: B, hand: 'boom', p: o + 1 },
      { t: 6.4, sheet: 1, vang: up, push: 1, board: B, hand: 'boom', p: o + 1 },
      { t: 7, sheet: 1, vang: up, push: 1, board: B, hand: 'vang', p: o + 2 },
      { t: 8.8, sheet: 1, vang: set, push: 1, board: B, hand: 'vang', p: o + 2 },
      { t: 9.2, sheet: 1, vang: set, push: 1, board: B, p: o + 2 },
      { t: 9.8, sheet: 1, vang: set, push: 0, board: B, p: o + 2 },
      { t: 11, sheet: 1, vang: set, push: 0, board: B, hand: 'release', p: o + 3 },
      { t: 13.6, sheet: 0.1, vang: set, push: 0, board: B, hand: 'tiller', p: o + 3 },
      { t: 15, sheet: 0.1, vang: set, push: 0, board: B, p: o + 4 }
    ];
    if (board) k.splice(1, 0, { t: 2.8, sheet: 0.85, vang: up, push: 0, board: 0, hand: 'board', p: 0 }, { t: 3.6, sheet: 0.85, vang: up, push: 0, board: B, hand: 'board', p: 0 });
    return k;
  };
  const vangGhost = up => [
    { t: 0, sheet: 0.85, vang: up }, { t: 11, sheet: 1, vang: up }, { t: 13.6, sheet: 0.1, vang: up }
  ];
  // slip: salma kalkıkken rüzgaraltına kayma (px/sn). İT1'de A bunu hesaba katıp layline'ın biraz üstünden gelir.
  const vangBoatA = (name, slip) => ({ id: 'A', name, role: 'dogru', color: '#2a9d8f',
    start: slip ? { x: 913, y: 328, h: 315 } : { x: 894, y: 362, h: 315 }, v0: 28,
    segs: slip ? [
      { mode: 'closehauled', tack: 'starboard', dur: 2.8, turn: 0, note: 'Layline\'ın biraz üstünde' },
      { mode: 'closehauled', tack: 'starboard', dur: 1.2, turn: 0, slip: slip, note: 'Salma biraz kalktı' },
      { mode: 'closehauled', tack: 'starboard', dur: 5, turn: 0, slip: slip, note: 'Kayıyor · iskota · bumba · palanga' },
      { mode: 'closehauled', tack: 'starboard', dur: 2.2, turn: 0, slip: slip },
      { mode: 'heading', h: 250, dur: 1.4, turn: 1.2 },
      { mode: 'run', tack: 'starboard', angle: 178, dur: 9.4, turn: 1.6 }
    ] : [
      { mode: 'closehauled', tack: 'starboard', dur: 4, turn: 0 },
      { mode: 'closehauled', tack: 'starboard', dur: 5, turn: 0, note: 'İskota · bumba · palanga' },
      { mode: 'closehauled', tack: 'starboard', dur: 2.2, turn: 0 },
      { mode: 'heading', h: 250, dur: 1.4, turn: 1.2 },
      { mode: 'run', tack: 'starboard', angle: 178, dur: 9.4, turn: 1.6 }
    ] });

  // ---------- İT1: orta-sert havada palangayı al, sonra pupaya dön ----------
  S.push({
    id: 'it1-vang-strong',
    category: 'İleri Teknik', topic: 'Şamandıra · Palanga',
    title: 'İT1 · Pupaya dönmeden palangayı al (orta-sert hava)',
    summary: 'Optimist\'te orsada bumbayı aşağıda tutan iskotadır. Rüzgarüstü şamandırada iskotayı kaçırınca bumbayı tutan tek şey palanga (boom vang) kalır. Bu yüzden şamandıradan önce sırayla: (kuvvetli havada gerekiyorsa) salmayı biraz kaldır, iskotayı sonuna kadar al, bumbayı aşağı bastır, palangayı elle al, sonra iskotayı kaçırıp kafa aç. Orta-sert havada palanga belirgin sıkı olur. Salma kalkınca tekne rüzgaraltına kayar: layline\'ın biraz üstünden gelin ve işi hızlı yapın. Sol alttaki "Yandan görünüş" panelinde her adımı izleyin; kesikli kırmızı çizgi palangayı almayan B\'nin yelkenidir.',
    duration: 22,
    baseSpeed: 28,
    wind: 0,
    windKn: 14,
    marks: [VANG_MARK],
    laylines: [{ x: 652, y: 140, tack: 'starboard', len: 440, from: 0, to: 11.5, label: 'Layline', color: '#4cc9f0' }],
    rig: { kn: 14, label: 'ORTA-SERT', board: true, steps: ['Salmayı biraz kaldır', ...VANG_STEPS], mark: 0.9, keys: vangKeys(0.3, 0.9, true),
      ghost: { label: 'Kesikli kırmızı: palangayı almayan B', short: 'B', from: 11, keys: vangGhost(0.3) } },
    boats: [
      vangBoatA('Palangayı alan', 5),
      { id: 'B', name: 'Palangayı almayan', role: 'hata', color: '#e76f51',
        noShadow: true,                               // B'nin yavaşlaması palangadan; A'nın gölgesi karışmasın
        start: { x: 824, y: 292, h: 315 }, v0: 28,
        segs: [
          { mode: 'closehauled', tack: 'starboard', dur: 7.7, turn: 0 },
          { mode: 'heading', h: 250, dur: 1.4, turn: 1.2 },
          { mode: 'run', tack: 'starboard', angle: 170, dur: 1.2, turn: 1.4, speed: 0.9 },
          { mode: 'heading', h: 215, dur: 0.9, turn: 0.7, speed: 0.85, note: 'Bumba kalktı · tekne yuvarlanıyor' },
          { mode: 'heading', h: 190, dur: 0.9, turn: 0.7, speed: 0.85, note: 'Bumba kalktı · tekne yuvarlanıyor' },
          { mode: 'heading', h: 215, dur: 0.9, turn: 0.7, speed: 0.85, note: 'Bumba kalktı · tekne yuvarlanıyor' },
          { mode: 'heading', h: 190, dur: 0.9, turn: 0.7, speed: 0.85 },
          { mode: 'heading', h: 215, dur: 0.9, turn: 0.7, speed: 0.85, note: 'Bumba kalktı · tekne yuvarlanıyor' },
          { mode: 'heading', h: 190, dur: 0.9, turn: 0.7, speed: 0.85 },
          { mode: 'heading', h: 215, dur: 0.9, turn: 0.7, speed: 0.85 },
          { mode: 'heading', h: 190, dur: 0.9, turn: 0.7, speed: 0.85 },
          { mode: 'heading', h: 210, dur: 4.5, turn: 1.2, speed: 0.85 }
        ] }
    ],
    steps: [
      { t: 0, title: 'Layline\'ın biraz üstünde, orsa', text: 'Yeşil A 14 knot rüzgarda orsa gidiyor. Optimist\'te orsada bumbayı aşağıda tutan şey iskotadır ve palanga gevşektir, ama şamandırada iskotayı kaçırınca bumbayı tutacak tek şey palanga olacak. A layline\'ın biraz üstünden geliyor, çünkü birazdan salmayı kaldırınca biraz kayacak.' },
      { t: 2.8, title: 'Birinci adım: salmayı biraz kaldır', text: 'Sert havada iskotayı çekip palangaya uzanınca tekne yatmak ister, bunu önlemek için salmayı biraz kaldır. Tekne dik kalır ama salma kalkınca biraz aşağı kayar.' },
      { t: 4, title: 'İkinci adım: iskotayı sonuna kadar çek', text: 'İskotayı sonuna kadar çekince bumba en alçak yerine iner ve palanga halatı gevşer. Palanga yüklüyken elle çekilemez, bu yüzden bumbayı önce iskotayla indiriyoruz.' },
      { t: 5.6, title: 'Üçüncü adım: bumbayı aşağı bastır', text: 'İskota elindeyken bumbayı direğe yakın yerinden aşağı bastır, bumba biraz daha iner ve palangada boşluk açılır.' },
      { t: 7, title: 'Dördüncü adım: palangayı al', text: 'Açılan boşluğu elle alıp kurtağzına sıkıştır; sert havada palanga paneldeki sarı çizgiye kadar belirgin sıkı olmalı. Halata bir işaret koyarsan her seferinde aynı ayarı kolayca yaparsın.' },
      { t: 9.4, title: 'Kaymayı hesapla, hızlı yap', text: 'Salma kalkıkken A biraz kaydı ama kaymayı baştan hesaba katıp yukarıdan geldiği için şamandırayı tam tutturdu. İşi hızlı yap, çünkü salma ne kadar uzun kalkık kalırsa o kadar kayarsın; tekne yatmadan palangayı alabiliyorsan salmayı hiç kaldırma.' },
      { t: 11, title: 'Beşinci adım: iskotayı kaçır, kafa aç', text: 'Şamandırada iskotayı kaçır, ağırlığını dışarıda tutarak dümenle kafa aç ve pupaya dön. Bumba dışarı açılıyor ama palanga tuttuğu için yukarı kalkmıyor, paneldeki kırmızı gergin halat da bunu gösteriyor.' },
      { t: 14, title: 'Neden? Yelkenin tepesi', text: 'Bumba kalkmayınca yelkenin tepesi fazla açılmaz ve yelken gücünü korur, böylece tekne sağa sola yuvarlanmaz ve dümen hafif kalır. Paneldeki üstten görünüş, bumba ile yelken tepesi arasındaki açıyı gösteriyor.' },
      { t: 16.8, title: 'B palangayı almadı', text: 'B iskotayı kaçırınca bumbası kalktı, yelkenin tepesi açılıp güç kaybetti ve tekne sağa sola yuvarlanmaya başladı. Sporcu dümenle düzeltmeye uğraşırken yavaşlıyor, sert havada bu yuvarlanma devrilmeye kadar gidebilir.' },
      { t: 19.5, title: 'Fazlası da zarar', text: 'Çok sıkı palanga da iyi değildir, çünkü apazda sert bir rüzgarda bumbanın ucu suya değer ve tekne kendi kendine orsalar; öyle bir anda palangayı ya da iskotayı biraz kaçır. Doğru ayar kilona ve dalgaya göre değişir, antrenmanda deneyip halata işaret koy.' }
    ],
    addBoat: { pin: { x: 710, y: 560 }, middle: { x: 830, y: 620 }, committee: { x: 650, y: 620 } },
    addBoatLabels: { pin: 'Arkada', middle: 'Daha arkada', committee: 'Rüzgaraltında' }
  });

  // ---------- İT1b: hafif havada yalnız boşluğu al ----------
  S.push({
    id: 'it1b-vang-light',
    category: 'İleri Teknik', topic: 'Şamandıra · Palanga',
    title: 'İT1b · Hafif havada palanga: yalnız boşluğu al',
    summary: 'Hafif havada sıra aynı (iskotayı al, bumbayı bastır, palangayı al, iskotayı kaçır), ama palanga sıkılmaz: yalnızca boş kalmayacak kadar alınır. Bumba zıplamaz, yelken şeklini korur; yelkenin tepesi de hafif havada gerektiği gibi biraz açık kalır.',
    duration: 20,
    baseSpeed: 28,
    wind: 0,
    windKn: 6,
    marks: [VANG_MARK],
    rig: { kn: 6, label: 'HAFİF', steps: VANG_STEPS, mark: 0.55, keys: vangKeys(0.05, 0.55),
      ghost: { label: 'Kesikli kırmızı: palanga hiç alınmasaydı', short: 'palangasız', from: 11, keys: vangGhost(0.05) } },
    boats: [vangBoatA('Boşluğu alan')],
    steps: [
      { t: 0, title: 'Hafif hava, orsa', text: '6 knot rüzgarda orsa gidiyoruz ve palanga tamamen gevşek, bumbayı iskota tutuyor. Hafif havada da şamandıradan önce palangaya bakılır, ama amaç sıkmak değil, sadece boşluğu almaktır.' },
      { t: 4, title: 'Birinci adım: iskotayı çek', text: 'İskotayı sonuna kadar çek ve bumba en alçak yerine insin, bunu yaparken tekneyi yatırma ve ağırlığını ortada tut.' },
      { t: 5.6, title: 'İkinci adım: bumbayı bastır', text: 'Bumbayı hafifçe aşağı bastır, hafif havada çok güç gerekmez, amaç sadece palanga halatının boşluğunu görmek.' },
      { t: 7, title: 'Üçüncü adım: sadece boşluğu al', text: 'Palangayı boş kalmayacak kadar al, halat paneldeki sarı çizgi kadar gergin olsun ama sıkı olmasın, çünkü sıkarsan yelkenin arka kenarı kapanır.' },
      { t: 11, title: 'Dördüncü adım: iskotayı kaçır, kafa aç', text: 'İskotayı kaçırıp kafa açınca bumba biraz kalkıp palangaya yaslanıyor ve yelkenin tepesi biraz açılıyor. Hafif havada istenen tam da bu, yelken nefes alır.' },
      { t: 14, title: 'Neden boş bırakmıyoruz?', text: 'Palanga hiç alınmasaydı bumba çok kalkar, yelkenin tepesi fazla açılır ve güç kaybedilirdi. Dalgada da bumba aşağı yukarı oynar ve yelken şeklini kaybederdi.' },
      { t: 17, title: 'Neden sıkmıyoruz?', text: 'Hafif havada sıkı palanga yelkenin arka kenarını kapatır, yelken tepeden boğulur ve tekne yavaşlar. Hafif havada sadece boşluğu al, sert havada belirgin sık; sert havayı bir önceki derste gördün.' }
    ],
    addBoat: { pin: { x: 710, y: 560 }, middle: { x: 830, y: 620 }, committee: { x: 650, y: 620 } },
    addBoatLabels: { pin: 'Arkada', middle: 'Daha arkada', committee: 'Rüzgaraltında' }
  });

  /* ---------- KATALOG (kullanıcı 2026-11-23: önce "isim, numara, açıklama karma karışık", sonra "start, şamandıra, parkur diye
     grupla; start içinde pin, hakem botu…; taktik / ileri taktik yerine daha mantıklı") ----------
     Tek yer: grup (ana sayfa sekmesi) · alt grup (listede başlık) · kısa ad · listede görünen tek cümle (short).
     Kod OTOMATİK: grup harfi + gruptaki sıra (S Start, P Parkur, Ş Şamandıra, K Kurallar, T Teknik; kendi taktiklerin B1…).
     Zorluk: eski kategorisi "İleri …" olan senaryoda x.ileri = true → listede "İleri" rozeti; alt grupta temellerin arkasına yazılır.
     Kayıt kilidi (eski İleri Taktik) x.lock ile korunur. id'ler DEĞİŞMEZ: paylaşım bağlantıları (?izle=<id>, #<id>) ve kayıtlar id ile çalışır.
     Yeni senaryo: S.push({...}) + aşağıda doğru alt gruba bir satır. Satırı yoksa eski kategorisi/konusuna göre bir gruba, sona düşer. */
  const KATALOG = [
    // Start
    ['a1-line-bias', 'Start', 'Hattı oku', 'Start hattının avantajlı ucu', 'Hat rüzgara dik değilse bir uç öndedir; oradan çıkan önde başlar.'],
    ['a1b-measure', 'Start', 'Hattı oku', 'Avantajlı ucu bulmanın 3 yolu', 'Starttan önce ölç: rüzgara dön, hat boyunca seyret, pusulaya bak.'],
    ['ia2-line-sag', 'Start', 'Hattı oku', 'Hat yayı: ortada önde dur', 'Ortadaki filo hattan geride kalır; hattı gören biraz önde durur.'],
    ['ia2b-no-sag', 'Start', 'Hattı oku', 'Yay yok: herkesle aynı hizada dur', 'Filo hattın dibindeyse önde durma, erken çıkarsın.'],
    ['st5-transit', 'Start', 'Hattı oku', 'Karadan kerteriz al: hattı ortadan gör', 'Pin\'in arkasında kıyıda bir kerteriz bul; ortada yalnız pin\'e bakarak hattı gör.'],
    ['a3-pin-favored', 'Start', 'Pin ucu', 'Pin avantajlı: layline\'ın üstünden yetiş', 'Pin layline\'ının üstünde bekle, altına düşersen pin\'e yetişemezsin.'],
    ['a10-pin-tack-start', 'Start', 'Pin ucu', 'Pin çok avantajlı: hemen tramola at', 'Pin\'den çık, hemen tramola at, herkesin önünden geç.'],
    ['ia1-port-approach-pin', 'Start', 'Pin ucu', 'Dışarıda bekle, alttan tramola', 'Kavganın dışında bekle, apaz gel, grubun altına tramola at.'],
    ['ia8-pin-chaos', 'Start', 'Pin ucu', 'Pin kalabalık: layline\'ın üstünde kal', 'Pin layline\'ının üstünde yer tut; altında kalırsan pin\'i dönemezsin.'],
    ['st14-pin-touch', 'Start', 'Pin ucu', 'Pin\'e değdin: ceza turu', 'Pin\'e değersen hemen uzaklaş, bir kavança bir tramola at.'],
    ['a4-committee-favored', 'Start', 'Hakem botu ucu', 'Hakem botu avantajlı: alttan gel', 'Oraya rüzgaraltından gelerek girersin; üstten sokulmak hak vermez.'],
    ['ia3-committee-hold', 'Start', 'Hakem botu ucu', 'Hakem botunda yer tut', 'Erken gel, bayrağın dibinde bekle, altındaki boşluğu koru.'],
    ['ia5-committee-crowd', 'Start', 'Hakem botu ucu', 'Hakem botu kalabalık: erken gir', 'Son dakikada gelen yer bulamaz; erken gir, yerini tut.'],
    ['ia6-committee-gap', 'Start', 'Hakem botu ucu', 'Kuvvetli rüzgar: açılan boşluğa gir', 'Bekleyenler aşağı kayar; botun dibinde açılan boşluğa gir.'],
    ['ia14-committee-slip-in', 'Start', 'Hakem botu ucu', 'Kapalı sırada açılan boşluğa gir', 'Arkadaysan boşluğu kolla; açılınca hemen gir ve orada bekle.'],
    ['ia15-committee-escape', 'Start', 'Hakem botu ucu', 'Sıkıştın, kayıyorsun: hemen çık', 'Kaymaya başladıysan inat etme; arkadan dolaş, boş yer bul.'],
    ['ia2c-pick-gap', 'Start', 'Boşluk seçme', 'Boşluk seç: dar mı, geniş mi?', '2 dakika kala bak, geniş ve avantajlı boşluğu seç.'],
    ['ia11-plan-b', 'Start', 'Boşluk seçme', 'B planı: ikinci boşluğu aklında tut', 'Seçtiğin boşluk dolarsa yoldaki ikinci boşluğa gir.'],
    ['ia12-late-port-tack', 'Start', 'Boşluk seçme', 'Son saniyede tramola: boşluk yeter mi?', 'İskele kontradan geliyorsan yalnız geniş boşluğa tramola at.'],
    ['st26-prestart-rules', 'Start', 'Yer tutma ve zamanlama', 'Start öncesi kurallar', 'Yukarıdaki yol verir, hakkı olan yavaş döner, yeni hak yer bırakır.'],
    ['a2-timing', 'Start', 'Yer tutma ve zamanlama', 'Zamanlama: bekle, doğru anda doldur', 'Hattın gerisinde bekle; ne zaman dolduracağını hattan uzaklığına göre seç.'],
    ['st7-accel', 'Start', 'Yer tutma ve zamanlama', 'Hızlanma: bir boyu kaç saniyede alırsın?', 'Ne kadar gerideysen o kadar erken doldur; kendi tekneni ölç.'],
    ['ia4-leeward-of-windward', 'Start', 'Yer tutma ve zamanlama', 'Sıkıştıysan boş yere geç', 'Kalabalıktan çık, bir teknenin hemen rüzgaraltına yanaş.'],
    ['ia9-brake-back', 'Start', 'Yer tutma ve zamanlama', 'Fren yap, geri git', 'Orsala; yetmezse yelkeni ters bas ve kontrollü geri git.'],
    ['ia7-hold-climb', 'Start', 'Yer tutma ve zamanlama', 'Kaydıkça yüksel', 'Kaybettiğin yüksekliği kısa iskota ve tramola hamleleriyle geri al.'],
    ['ia10-defend-gap', 'Start', 'Yer tutma ve zamanlama', 'Boşluğunu savun', 'Rüzgaraltındaki boşluğu kapat, kimse araya girmesin.'],
    ['a12-flags', 'Start', 'Bayraklar', 'Start bayrakları: P, I, U, siyah', 'Hazırlık bayrağı, erken çıkarsan ne olacağını söyler.'],
    ['ia13-black-flag', 'Start', 'Bayraklar', 'Siyah bayrak: son dakikada start hattına değme', 'Son dakikada hattı geçen diskalifiye olur. Yarım boy geride bekle.'],
    ['st30-general-recall', 'Start', 'Bayraklar', 'Genel geri çağırma', 'Filonun çoğu erken çıkarsa start tekrarlanır. İki ses duyunca herkes geri döner.'],
    ['a9-clear-air-tack', 'Start', 'Start sonrası', 'Pis havadan tramolayla çık', 'Öndekinin pis rüzgarındaysan omzuna bak, yol boşsa tramola at.'],
    ['a9b-foot-out', 'Start', 'Start sonrası', 'Tramola yolu kapalı: bordala, hızlan', 'Burnu biraz düşür, hızlan, rüzgaraltındaki boşluğa kay.'],
    ['st34-light-air', 'Start', 'Yer tutma ve zamanlama', 'Hafif havada start', 'Hafif havada hiç durma, yelkeni erken doldur.'],
    ['st35-current', 'Start', 'Yer tutma ve zamanlama', 'Akıntıda start', 'Akıntı start hattına doğruysa daha geride bekle.'],
    ['a9c-lift-hold', 'Start', 'Start sonrası', 'Rüzgar çekiyorsa devam et', 'Rüzgar çekerken tramola atma. Rüzgar açınca ilk fırsatta at.'],
    // Parkur
    ['c1-header-tack', 'Parkur', 'Orsa ayağı', 'Rüzgar açınca tramola at', 'Rüzgar seni şamandıradan uzaklaştırırsa tramola at, çeken kontrada kal.'],
    ['c3-layline', 'Parkur', 'Orsa ayağı', 'Layline: tam zamanında tramola at', 'Şamandıraya tek kontrada gidebileceğin yerde tramola at; fazla gitme.'],
    ['c4-lee-bow', 'Parkur', 'Orsa ayağı', 'Geçemiyorsan önüne tramola at', 'Sancak tekneyi geçemiyorsan bir boy önüne, rüzgaraltına tramola at.'],
    ['c4b-tight-cover', 'Parkur', 'Orsa ayağı', 'Kapama: rakibinin üstünde kal', 'Arkandaki rakip her tramola attığında sen de at, onun rüzgarüstünde kal.'],
    ['d3-shadow-attack', 'Parkur', 'Pupa ayağı', 'Pupada gölgeyle saldır', 'Gölgeni öndeki teknenin yelkenine düşür, onu yavaşlat.'],
    ['d3b-gybe-escape', 'Parkur', 'Pupa ayağı', 'Gölgeden kavançayla kaç', 'Arkandaki seni gölgelerse kavança at, temiz havaya çık.'],
    // Şamandıra
    ['e2-windward-queue', 'Şamandıra', 'Orsa şamandırası', 'Orsa şamandırası: sıraya erken gir', 'Sancak layline\'ına bölgeden önce gir; bölgede tramola atma.'],
    ['e1-wide-in-tight-out', 'Şamandıra', 'Pupa şamandırası ve kapı', 'Pupa şamandırası: geniş gir, dar çık', 'Biraz dışarıdan gir, şamandırayı dibinden sıyırarak çık.'],
    ['d4-gate-choice', 'Şamandıra', 'Pupa şamandırası ve kapı', 'Pupa kapısı: boş şamandırayı seç', 'Herkes bir şamandıraya yığılırsa sen boş olanı dön.'],
    // Kurallar
    ['b1-rule10', 'Kurallar', 'Yol hakkı', 'Kural 10: iskele kontra yol verir', 'Kesişirken iskele kontradaki tekne yol verir: arkadan geç ya da tramola at.'],
    ['b2-rule11', 'Kurallar', 'Yol hakkı', 'Kural 11: rüzgarüstündeki yol verir', 'Aynı kontrada yan yanaysanız yukarıdaki tekne uzak durur.'],
    ['b3-rule12', 'Kurallar', 'Yol hakkı', 'Kural 12: arkadaki yol verir', 'Arkadaysan öndekinin kıçına binme; yanından, rüzgaraltından geç.'],
    ['b4-rule13', 'Kurallar', 'Yol hakkı', 'Kural 13: tramola atan yol verir', 'Bir teknenin önüne tramola atacaksan erken at, geniş yer bırak.'],
    ['b6-rule15-16', 'Kurallar', 'Yol hakkı', 'Kural 15 ve 16: hak sahibi de yer bırakır', 'Hak sende olsa bile rotanı birden değiştirip rakibinin yolunu kesemezsin.'],
    ['b8-rule18', 'Kurallar', 'Şamandıra', 'Kural 18: şamandıra yeri', 'Bölgeye girerken içte bindirmesi olan tekne dönüş yeri kazanır.'],
    ['b11-penalty-turns', 'Kurallar', 'Ceza ve geri dönüş', 'Ceza turu: bir tur mu, iki tur mu?', 'Şamandıraya değersen bir tur, tekneye karşı kural çiğnersen iki tur.'],
    ['a13-ocs-return', 'Kurallar', 'Ceza ve geri dönüş', 'Erken çıktın: geri dön', 'X bayrağı çekildiyse hemen dön, hattın gerisine geç, herkese yol ver.'],
    ['e4-finish-line', 'Kurallar', 'Bitiş', 'Bitiş hattı: yakın uca git', 'Rüzgaraltındaki uç daha yakındır; son boyda rüzgara dönüp süzül.'],
    // Teknik
    ['it1-vang-strong', 'Teknik', 'Palanga', 'Pupaya dönmeden palangayı al', 'Şamandıradan önce: iskotayı al, bumbayı bastır, palangayı al.'],
    ['it1b-vang-light', 'Teknik', 'Palanga', 'Hafif havada palanga', 'Hafif havada palangayı yalnız boşluğu alacak kadar çek.'],
  ];
  const GROUPS = { 'Start': 'S', 'Parkur': 'P', 'Şamandıra': 'Ş', 'Kurallar': 'K', 'Teknik': 'T' };
  const ORDER = Object.keys(GROUPS);
  const rank = new Map(KATALOG.map((k, i) => [k[0], i]));
  const guessGroup = x => /Kural/.test(x.category) ? 'Kurallar' : /Teknik/.test(x.category) ? 'Teknik'
    : /Start/.test(x.topic || '') ? 'Start' : /Şamandıra/.test(x.topic || '') ? 'Şamandıra' : 'Parkur';
  for (const x of S) {
    const k = KATALOG.find(r => r[0] === x.id);
    x.ileri = /^İleri/.test(x.category); x.lock = x.category === 'İleri Taktik';
    if (k) { x.category = k[1]; x.topic = k[2]; x.name = k[3]; x.short = k[4]; }
    else { x.category = guessGroup(x); x.name = String(x.title || '').replace(/^\S+\s*·\s*/, ''); }
  }
  const ord = S.map((s, i) => [s, i]);
  ord.sort((a, b) => ORDER.indexOf(a[0].category) - ORDER.indexOf(b[0].category)
    || (rank.has(a[0].id) ? rank.get(a[0].id) : 1e3 + a[1]) - (rank.has(b[0].id) ? rank.get(b[0].id) : 1e3 + b[1]));
  S.splice(0, S.length, ...ord.map(o => o[0]));
  /* ---------- YEDEK (kullanıcı 2026-12-17: "hepsini yedeğe çek, en baştan 2-3 tane bırak, yeni düzene göre tekrar yapalım;
     şu anda yanlış bilgiler var") ----------
     Yalnız YAYINDA listesindeki dersler görünür. Ötekilerin tanımı bu dosyada aynen durur (yedek), listede ve bağlantılarda yok.
     Bir dersi yeniden yazıp yayına almak: kontrol listesinden geçir (NOTLAR → Senaryo yenileme 2026-12-17), id'sini buraya ekle.
     Yedekleri görmek için (yalnız bakmak, eski haliyle): adres sonuna ?yedek=1. */
  const YAYINDA = new Set(['a1-line-bias', 'a1b-measure', 'ia2-line-sag', 'ia2b-no-sag', 'st5-transit', 'a2-timing', 'st7-accel', 'ia9-brake-back', 'ia7-hold-climb', 'a3-pin-favored', 'a10-pin-tack-start', 'ia1-port-approach-pin', 'ia8-pin-chaos', 'st14-pin-touch', 'a4-committee-favored', 'ia3-committee-hold', 'ia5-committee-crowd', 'ia6-committee-gap', 'ia14-committee-slip-in', 'ia15-committee-escape', 'ia2c-pick-gap', 'ia11-plan-b', 'ia10-defend-gap', 'ia4-leeward-of-windward', 'ia12-late-port-tack', 'st26-prestart-rules','a12-flags','ia13-black-flag','a13-ocs-return','st30-general-recall','a9-clear-air-tack','a9b-foot-out','a9c-lift-hold','st34-light-air','st35-current']);
  const yedekGoster = typeof location !== 'undefined' && /[?&]yedek=1/.test(location.search || '');
  global.SCENARIOS_YEDEK = S.filter(x => !YAYINDA.has(x.id));
  if (!yedekGoster) S.splice(0, S.length, ...S.filter(x => YAYINDA.has(x.id)));
  const nth = {};
  for (const x of S) { const L = GROUPS[x.category]; nth[L] = (nth[L] || 0) + 1; x.code = L + nth[L]; x.title = x.code + ' · ' + x.name; }

  /* ---------- YENİ EKLENENLER (kullanıcı 2026-11-28): ana sayfada en üstte "Yeni eklenenler" satırı ----------
     Yeni ders ya da özellik ekleyen sohbet buraya BİR satır ekler (en yeni üstte):
       { t: 'YYYY-AA-GG', id: '<senaryo id>' }                                   → senaryo kartı, her listede "Yeni" rozeti
       { t: 'YYYY-AA-GG', k: '<kısa anahtar>', ad: 'Başlık', metin: 'Tek cümle', git: 'taktik.html' }  → özellik kartı (git isteğe bağlı)
     Kişi "Tamam ✕"e basınca o an görünenler görülmüş sayılır (localStorage ps.yeni.v1, kişiye göre); izlenen senaryo da yeni değildir.
     YENI_GUN günden eski satırlar kendiliğinden yeni sayılmaz (silmeye gerek yok, istenirse temizlenir). */
  const YENILER = [
    { t: '2026-12-17', id: 'st35-current' },
    { t: '2026-12-17', id: 'st34-light-air' },
    { t: '2026-12-17', id: 'st30-general-recall' },
    { t: '2026-12-17', id: 'st26-prestart-rules' },
    { t: '2026-12-17', id: 'st14-pin-touch' },
    { t: '2026-12-17', id: 'st7-accel' },
    { t: '2026-12-17', id: 'st5-transit' },
    { t: '2026-12-17', k: 'canli-taktik', ad: 'Canlı yarış yeni görünümde', metin: 'Parkur Taktik oluştur’da kurulur: şamandıralar sırayla, rüzgar bölgeleri ve dönüşler yarışta da var.', git: 'sim.html?online' },
    { t: '2026-11-29', k: 'rehber', ad: 'Nasıl kullanılır?', metin: 'Hangi bölüm nerede? Ana sayfadaki kısayollardan ya da Ayarlar → Yardım’dan aç.', git: '#rehber' },
    { t: '2026-11-29', k: 'simdi-sen-dene', ad: 'Şimdi sen dene', metin: 'Senaryo bitince bir tekneyi sen sür: öbürleri senaryodaki gibi gider, sonunda yıldızını gör.' },
    { t: '2026-11-29', id: 'b2-rule11' },
    { t: '2026-11-29', id: 'b3-rule12' },
    { t: '2026-11-29', id: 'b4-rule13' },
    { t: '2026-11-29', id: 'b6-rule15-16' },
    { t: '2026-11-29', id: 'b11-penalty-turns' },
    { t: '2026-11-29', id: 'a13-ocs-return' },
    { t: '2026-11-29', id: 'e4-finish-line' },
    { t: '2026-11-29', k: 'sozluk', ad: 'Sözlük', metin: 'Ders metninde altı noktalı bir terime dokun: kısa açıklama ve çizim açılır.', git: '#sozluk' },
    { t: '2026-11-29', k: 'yaris-beta', ad: 'Yarışlar beta’da', metin: 'Antrenman yarışı ve Canlı yarış deneme sürümünde. Bir aksilik görürsen haber ver.', git: 'sim.html' },
    { t: '2026-11-28', k: 'taktik-kacis', ad: 'Taktik oluştur: tekneler yol veriyor', metin: 'Yol vermesi gereken tekne kendiliğinden kaçar, kuralı da yazar.', git: 'taktik.html' },
    { t: '2026-11-28', k: 'sonraki-senaryo', ad: 'Sıradaki senaryoya geç', metin: 'Senaryo açıkken başlığın yanındaki ‹ › ile öncekine ya da sonrakine geç.' },
    { t: '2026-11-27', id: 'a10-pin-tack-start' },
    { t: '2026-11-27', id: 'a9c-lift-hold' },
    { t: '2026-11-27', id: 'ia14-committee-slip-in' },
    { t: '2026-11-27', id: 'ia15-committee-escape' },
    { t: '2026-11-27', k: 'izlendi', ad: 'İzlediklerin işaretli', metin: 'İzlediğin senaryoda yeşil İzlendi rozeti var; izlemediklerin hep başta.' },
  ];
  global.SAIL_YENI = { list: YENILER.filter(y => !y.id || S.some(x => x.id === y.id)), days: 14 };   // 14 gün (kullanıcı 2026-12-17)
  global.SCENARIOS = S;
})(typeof window !== 'undefined' ? window : globalThis);
