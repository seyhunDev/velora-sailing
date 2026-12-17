/* Yarış simülatörü – çekirdek (DOM yok; node'da da çalışır)
   Kullanıcının yerleştirdiği tekneler start hattında bekler, sinyalde hattı geçer,
   orsa şamandırasına kendi taktikleriyle gider (layline'da tramola), şamandırayı iskeleden
   (saat yönünün tersine) döner ve bitirir. Rüzgar ve sağanaklar canlı değiştirilebilir.
   Kurallar: SailRules.giveWay / chooseEscape (K10/11/12/13/14, senaryolarla ortak) her adımda, yarıştaki teknelere uygulanır.
*/
(function (global) {
  const E = global.SailEngine, R = global.SailRules;
  const DT = 0.05, HULL = 50;
  const WORLD = { w: 1000, h: 900 };
  // Parkur: start hattı boyu ve orsa şamandırasının hatta uzaklığı ayarlanabilir (setCourse).
  // Nesneler yerinde güncellenir; arayüz aynı nesneleri (S.LINE, S.MARK, S.WORLD) okur.
  // type: 'trapez' (kullanıcı 2026-11-14, Optimist varsayılanı: START-1-2-3S/3P-FİNİŞ, Velora rota kartı) | 'orsa' (eski: 1'i dönünce biter;
  // alanı olmayan eski kayıtlar böyle oynar, bkz. newRace)
  const COURSE_DEFAULT = { lineLen: 550, markDist: 950, flag: 'P', type: 'trapez' };   // 2026-11-14 (kullanıcı): hat 8→11 boy, şamandıra 13→19 boy (eski 400/650)   // flag: hazırlık bayrağı (P, I, Z, U, Siyah)
  const LINE = { pin: { x: 300, y: 740 }, boat: { x: 700, y: 740 } };
  const MARK = { x: 500, y: 90, label: 'Orsa şamandırası', no: '1' };
  // Trapez parkurun öbür işaretleri (yerinde güncellenir). Geometri Velora rota kartından (seyhunDev/sesliasistan
  // src/lib/courseCard.js geom0, trapez): L = orsa ayağı, start ortasından; 2: 0,45L rüzgarüstü, 1,05L sol; 3 kapısı:
  // 0,57L rüzgaraltı, 0,98L sol, yarı genişlik 0,11L; finiş: 0,39L rüzgarüstü, 0,86L sol, yarı boy 0,09L (hakem botu solda).
  const M2 = { x: 0, y: 0, label: '2 numaralı şamandıra', no: '2' };
  const G3S = { x: 0, y: 0, label: '3S kapı şamandırası', no: '3S' }, G3P = { x: 0, y: 0, label: '3P kapı şamandırası', no: '3P' };
  const FIN = { pin: { x: 0, y: 0 }, boat: { x: 0, y: 0 } };   // finiş hattı: pin = sol uç (finiş hakem botu), boat = sağ uç (şamandıra); start hattıyla aynı yönde
  const CRS = { type: 'orsa', legs: [], marks: [MARK] };
  const BASE = 55, TAU = 1.2, HOLD_V = BASE * 0.04;
  // Zaman ölçeği: 1 simülasyon saniyesi = CLOCK_SCALE gerçek saniye. Varsayılan parkurda (Optimist, 8 knot rüzgar)
  // start → orsa şamandırası ortalama ~15 dakika sürer; 1× oynatma gerçek zamandır (sim.js oynatırken CLOCK_SCALE'e böler).
  // Tekne sınıfı ve rüzgar hızı (setBoat) tekne hızını değiştirir: hız px/s olarak sabit kalır (orsada 55 px/s), değişen
  // zaman ölçeğidir. 2 kat hızlı tekne için 1 sim. saniyesi yarı kadar gerçek zamandır: ekranda (1×) iki kat hızlı gider,
  // aynı 5 dakikalık geri sayımda iki kat yol alır. Böylece kural/kaçış/şamandıra ayarları her sınıfta aynı çalışır.
  // Ekranda tekne hızı (vis): saat hep gerçek zamanda akar (1×); bu ayar teknelerin ekranda ne kadar hızlı gittiğini seçer.
  // Parkur çizimde sıkıştırılmış olduğundan (tekneler parkura göre ~10× büyük) gerçek ölçekte tekne yerinde duruyor gibi görünürdü.
  // Değer: Optimist 8 knot'ta 1 sim. sn = kaç saat sn. Rüzgar / sınıf hızı ekrandaki hızı değiştirir (SPD), saati değil.
  // 'eski': v1.95 ve öncesi kayıtlar (start → şamandıra ~15 dk, tekneler 1×'te neredeyse durur) birebir tekrar oynasın.
  const VIS = { yavas: 300 / 8.4 / 5, normal: 300 / 8.4 / 15, hizli: 300 / 8.4 / 40, eski: 300 / 8.4 };
  let CLOCK_REF = VIS.normal;
  let CLOCK_SCALE = CLOCK_REF, START_AT = 300 / CLOCK_SCALE;   // geri sayım varsayılan 5:00 (gerçek), BOAT.pre ile 2-5 dk
  const MAN_MARGIN = 440;         // manuel tekne parkur kenarını bu kadar aşabilir (deniz parkurla bitmez); ötesinde zorunlu tramola
  const MAN_Y = 260;              // elle sürmede parkurun üstüne / altına da bu kadar çıkılabilir
  // elle sürülen teknenin çıkamayacağı alan (ekranda soluk kesik çizgi)
  const bounds = () => ({ x0: -MAN_MARGIN + 20, x1: WORLD.w + MAN_MARGIN - 20, y0: -MAN_Y, y1: WORLD.h + MAN_Y });
  const TURN_RATE = 110;          // derece/sn
  let GUST_GAIN = 0.25;           // sağanakta hız artışı (setBoat: rüzgar +5 knot olunca sınıfın hızı ne kadar artıyor; en fazla eski sabit %25)
  let SPD = 1;                    // tekne hızı / Optimist 8 knot hızı (setBoat)
  // Deniz: akıntı ve dalga tekneleri rüzgaraltına kaydırır (px/s). Teknenin kendi sürüklenmesi (yalpalama, köre düşme) de eklenir.
  const SEA = { current: [0, 3, 6, 10], waveDrift: [0, 2, 4], waveLoss: [0, 0.05, 0.1], boatDrift: [0, 3, 6], boatLoss: [0, 0.05, 0.1] };
  const SEA_DEFAULT = { current: 0, waves: 0 };
  // Akıntıda orsa: yere göre gidilen açı (COG) rüzgardan 45°'den geniş → layline'lar açılır
  function layAngle(s, b) {
    const D = driftOf(s, b); if (D <= 0) return 45;
    const v = BASE * 0.9, a = 45 * E.DEG;
    return Math.atan2(v * Math.sin(a), Math.max(1, v * Math.cos(a) - D)) / E.DEG;
  }
  // akıntıya karşı burun tutma: yere göre `brg` yönünde gitmek için baş açısı
  function crabTo(brg, w, D, v) {
    if (D <= 0) return brg;
    return brg - Math.asin(clamp(D * Math.sin(E.norm180(w + 180 - brg) * E.DEG) / Math.max(v, 20), -0.9, 0.9)) / E.DEG;
  }
  // Kayma (px/sim-sn) vektör olarak: dalga ve yalpalama hep rüzgaraltına; akıntı `sea.from` yönünden gelir
  // (pusula, 0 = ekranın üstünden; yoksa rüzgarla aynı yönden = rüzgaraltına). Arkadan gelen akıntı tekneleri ileri
  // (şamandıraya doğru), karşıdan gelen aşağı, sağdan gelen sola taşır (kullanıcı 2026-11-13).
  // akıntı gerçek zamanda aynı hızdadır: hızlı teknede 1 sim. sn daha kısa → px/sim-sn olarak az
  function driftVec(s, b, w) {
    const sea = s.sea || SEA_DEFAULT, wf = w != null ? w : s.wind;
    const lw = E.fwd(wf + 180), kW = ((SEA.waveDrift[sea.waves] || 0) + (SEA.boatDrift[b.drift || 0] || 0)) / SPD;
    const kC = (SEA.current[sea.current] || 0) / SPD, cd = sea.from == null ? lw : E.fwd(sea.from + 180);
    let x = lw.x * kW + cd.x * kC, y = lw.y * kW + cd.y * kC;
    const m = Math.hypot(x, y); if (m > 13) { x *= 13 / m; y *= 13 / m; }   // en fazla 13: orsada yine de ilerler
    return { x, y };
  }
  // tekneyi rüzgaraltına iten kısım (otomatik teknelerin akıntı payı, layline): yönlü akıntının rüzgaraltı bileşeni
  function driftOf(s, b) {
    const v = driftVec(s, b), lw = E.fwd(s.wind + 180);
    return Math.max(0, v.x * lw.x + v.y * lw.y);
  }
  const SHADOW_LEN = E.SHADOW.len;   // rüzgar gölgesi (pis rüzgar): engine.SHADOW ile ortak (~1 boy kıçtan)
  const SHADOW_LOSS = E.SHADOW.loss; // gölgenin tam ortasında hız kaybı
  const KNOTS = 3.5 / BASE;       // px/s → knot (orsada 55 px/s ≈ 3.5 kn, Optimist 8 knot rüzgar); sınıf/rüzgar: × SPD
  // Yol verme mesafeleri (merkezler arası px; tekne boyu 50). Optimist'ler yakın geçer:
  // Yol verme mesafeleri: rules.js → SailRules.GW (senaryolarla ortak)
  const MIN_TACK_GAP = 3;         // iki tramola arası en az (sn)
  const OBSTACLES = E.obstaclesOf({ marks: [MARK], line: LINE });
  const LINE_OBS = E.obstaclesOf({ line: LINE });           // pin + hakem botu
  const MARK_OBS = [{ x: MARK.x, y: MARK.y, r: 14 }];
  const AVOID_OBS = [...LINE_OBS, MARK_OBS[0]];             // kaçınma listesi (sıra sabit: pin, hakem botu, şamandıra)
  let courseKey = '';
  const multi = () => CRS.type !== 'orsa';       // birden çok ayak + finiş (trapez, taktik parkuru)
  function setCourse(c) {
    if (c && c.type === 'taktik' && c.line && c.marks && c.marks.length) return setTaktik(c);
    MARK.no = '1'; MARK.label = 'Orsa şamandırası';
    const L = Math.round((c && c.lineLen) || COURSE_DEFAULT.lineLen), D = Math.round((c && c.markDist) || COURSE_DEFAULT.markDist);
    const type = c && c.type === 'trapez' ? 'trapez' : 'orsa';
    const key = L + 'x' + D + type; if (key === courseKey) return; courseKey = key;
    const tz = type === 'trapez';
    // trapez: 3S kapısı start ortasının 1,09L solunda → parkur ortası sağa kayar, alt kenar kapının altına iner
    const cx = tz ? Math.round(D * 1.09 + 230) : Math.max(1000, L + 520) / 2, ly = 90 + D;
    WORLD.w = tz ? cx + L / 2 + 260 : Math.max(1000, L + 520); WORLD.h = tz ? Math.round(ly + D * 0.57 + 170) : 90 + D + 160;
    LINE.pin.x = cx - L / 2; LINE.pin.y = ly; LINE.boat.x = cx + L / 2; LINE.boat.y = ly;
    MARK.x = cx; MARK.y = 90;
    const at = (up, left) => ({ x: Math.round(cx - left * D), y: Math.round(ly - up * D) });
    Object.assign(M2, at(0.45, 1.05));
    const g3 = at(-0.57, 0.98), gw = Math.round(D * 0.11), fc = at(0.39, 0.86), fw = Math.round(D * 0.09);
    Object.assign(G3S, { x: g3.x - gw, y: g3.y }); Object.assign(G3P, { x: g3.x + gw, y: g3.y });
    Object.assign(FIN.pin, { x: fc.x - fw, y: fc.y }); Object.assign(FIN.boat, { x: fc.x + fw, y: fc.y });
    // ayaklar: dir +1 = iskeleden (şamandıra solda, saat yönünün tersine), −1 = sancaktan
    CRS.type = type;
    CRS.legs = tz ? [{ k: 'mark', m: MARK, dir: 1, up: true }, { k: 'mark', m: M2, dir: 1, from: MARK }, { k: 'gate', ms: [G3S, G3P], from: M2 }, { k: 'fin', up: true }]
      : [{ k: 'mark', m: MARK, dir: 1, up: true, last: true }];
    CRS.marks = tz ? [MARK, M2, G3S, G3P] : [MARK];
    G3S.dir = -1; G3P.dir = 1; M2.dir = 1; MARK.dir = 1;
    const refill = (a, b) => { a.length = 0; a.push(...b); };
    const finObs = tz ? [{ x: FIN.boat.x, y: FIN.boat.y, r: 14, rDraw: 7, finEnd: -1 }, E.orientObstacle({ hull: true, flip: true, ax: FIN.pin.x, ay: FIN.pin.y, r: E.CB_HULL.r, w: null, finEnd: 1 }, 0)] : [];
    refill(OBSTACLES, [...E.obstaclesOf({ marks: CRS.marks, line: LINE }), ...finObs]);
    refill(LINE_OBS, E.obstaclesOf({ line: LINE }));
    refill(MARK_OBS, CRS.marks.map(m => ({ x: m.x, y: m.y, r: 14, isMark: true, mk: m })));
    refill(AVOID_OBS, [...LINE_OBS, ...MARK_OBS, ...finObs]);
  }
  // ---------- Taktik oluştur'da kurulan parkur (canlı yarış, kullanıcı 2026-12-17) ----------
  // "Canlı yarış, taktik tasarımdaki parkur oluşturma ve kurallar mantığıyla çalışsın": oda sahibi parkuru Taktik oluştur'da kurar
  // (start hattı, şamandıralar, rüzgar, bölgesel rüzgar, zamanlı dönüşler, sınıf). courseFromTaktik taktiği simülatör dünyasına
  // çevirir: rüzgar ekranın üstünden gelecek biçimde döndürülür (simülatörün yerleşimi, kamerası ve start kalabalığı buna göre),
  // k kat büyütülür (taktik sahneleri animasyon için kısa), kenarlara pay bırakılır.
  // Şamandıralar taktikteki sırayla 1, 2, 3 … ve hepsi iskeleden (saat yönünün tersine) dönülür; son şamandıradan sonra
  // finiş start hattıdır: son şamandıranın bulunduğu yandan öbür yana, uçların arasından geçilir.
  // Bölgeler course.zones (E.windHere: tekne bulunduğu yerin rüzgarıyla gider). Zamanlı dönüşler online.js'te (start'tan sonra).
  function courseFromTaktik(d, k) {
    k = clamp(+k || 1, 0.5, 3);
    const W0 = +d.wind || 0, c = Math.cos(-W0 * E.DEG), sn = Math.sin(-W0 * E.DEG), C = { x: 500, y: 340 };
    const rot = p => { const ux = (p.x - C.x) * k, uy = (p.y - C.y) * k; return { x: ux * c - uy * sn, y: ux * sn + uy * c }; };
    let pin = rot(d.line.pin), boat = rot(d.line.boat);
    if (pin.x > boat.x) { const t = pin; pin = boat; boat = t; }          // pin solda, hakem botu sağda (start tarafı altta kalsın)
    const marks = (d.marks || []).map(rot);
    const pts = [pin, boat, ...marks];
    const x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
    const PX = 260, TOP = 90, BOT = 200, w = Math.max(1000, Math.round(x1 - x0 + 2 * PX)), h = Math.round(y1 - y0 + TOP + BOT);
    const ox = (w - (x1 - x0)) / 2 - x0, oy = TOP - y0, mv = p => ({ x: Math.round(p.x + ox), y: Math.round(p.y + oy) });
    const base = +d.kn || 8, cls = E.BOAT_CLASSES[d.cls] ? d.cls : 'optimist';
    const zones = (d.zones || []).map(z => {
      const m = mv(rot(z)), o = { sh: z.sh === 'r' ? 'r' : 'c', x: m.x, y: m.y, d: Math.round(E.norm360((+z.d || 0) - W0)) };
      if (o.sh === 'r') { o.w = Math.round(z.w * k); o.h = Math.round(z.h * k); if (E.norm180(-W0)) o.a = Math.round(E.norm180(-W0)); } else o.r = Math.round(z.r * k);
      if (+z.kn) { o.kn = +z.kn; o.k = clamp(E.upwindKn(cls, +z.kn) / E.upwindKn(cls, base), 0.4, 1.8); } else o.k = 1;
      return o;
    });
    return { type: 'taktik', line: { pin: mv(pin), boat: mv(boat) }, marks: marks.map(mv), zones, W: { w, h }, lineLen: Math.round(Math.hypot(boat.x - pin.x, boat.y - pin.y)), markDist: Math.round(Math.max(...marks.map(m => Math.hypot(m.x - (pin.x + boat.x) / 2, m.y - (pin.y + boat.y) / 2)), 300)) };
  }
  function setTaktik(c) {
    const key = 'tk' + JSON.stringify([c.line, c.marks, c.W]); if (key === courseKey) return; courseKey = key;
    WORLD.w = c.W.w; WORLD.h = c.W.h;
    Object.assign(LINE.pin, c.line.pin); Object.assign(LINE.boat, c.line.boat);
    const n = c.marks.length;
    const ms = c.marks.map((p, i) => Object.assign(i === 0 ? MARK : {}, { x: p.x, y: p.y, no: String(i + 1), dir: 1, label: n > 1 ? `${i + 1} numaralı şamandıra` : 'Şamandıra' }));
    const mid = { x: (LINE.pin.x + LINE.boat.x) / 2, y: (LINE.pin.y + LINE.boat.y) / 2 };
    const upLeg = (a, b2) => Math.abs(E.norm180(bearing(a, b2))) < 60;     // rüzgar üstten (0°): bacak rüzgara karşı mı
    let prev = mid;
    CRS.type = 'taktik';
    CRS.legs = ms.map(m => { const lg = { k: 'mark', m, dir: 1, from: prev, up: upLeg(prev, m) }; prev = m; return lg; });
    CRS.legs.push({ k: 'fin', up: upLeg(prev, mid) });
    CRS.marks = ms;
    // finiş = start hattı; son şamandıranın olduğu yandan geçilir. step(): FIN'in +1 yanından −1 yanına geçen bitirir.
    const last = ms[n - 1], fromCourse = R.lineSide(LINE, last) === -1;
    Object.assign(FIN.pin, fromCourse ? LINE.boat : LINE.pin); Object.assign(FIN.boat, fromCourse ? LINE.pin : LINE.boat);
    const refill = (a, b2) => { a.length = 0; a.push(...b2); };
    refill(OBSTACLES, E.obstaclesOf({ marks: ms, line: LINE }));
    refill(LINE_OBS, E.obstaclesOf({ line: LINE }));
    refill(MARK_OBS, ms.map(m => ({ x: m.x, y: m.y, r: 14, isMark: true, mk: m })));
    refill(AVOID_OBS, [...LINE_OBS, ...MARK_OBS]);
  }
  // teknenin bulunduğu yerdeki rüzgar (taktik parkurunun bölgeleri): { from, k }
  const zonesOf = s => (s && s.course && s.course.type === 'taktik' && s.course.zones && s.course.zones.length ? s.course.zones : null);
  function windAtBoat(s, b) { const z = zonesOf(s); return z ? E.windHere({ wind: s.wind, zones: z }, b.x, b.y, 0) : { from: s.wind, k: 1 }; }
  setCourse(COURSE_DEFAULT);
  // hakem botu engeli (gövde biçimi) rüzgarla döner: çizimdeki gibi başı rüzgara
  function orientObs(w) { for (const o of OBSTACLES) if (o.hull) E.orientObstacle(o, w); for (const o of LINE_OBS) if (o.hull) E.orientObstacle(o, w); for (const o of AVOID_OBS) if (o.hull) E.orientObstacle(o, w); }

  const PERSONAS = {
    sol: 'Sol taraf', orta: 'Orta', sag: 'Sağ taraf', saganak: 'Sağanak avcısı', manuel: 'Senin kararın'
  };

  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Yardımcılar ----------
  // Şamandıranın iskeleden dönülmesi için geçiş noktası (şamandıranın rüzgarüstü-sağı)
  // Dönüş çemberi: tekne şamandıranın etrafında R_ROUND yarıçapla, şamandıra iskelesinde kalacak şekilde
  // (saat yönünün tersine) döner. Giriş noktası çemberin rüzgarüstü-sağında (rüzgara göre +60°).
  const R_ROUND = 38;
  function waypoint(w) {
    const f = E.fwd(w + 60);
    return { x: MARK.x + f.x * R_ROUND, y: MARK.y + f.y * R_ROUND };
  }
  // Teknenin şamandıra etrafındaki açısı (rüzgara göre): 0 = tam rüzgarüstü, +90 sağ, −90 sol, ±180 rüzgaraltı
  const markAngle = (b, w) => E.norm180(bearing(MARK, b) - w);
  function bearing(a, b) { return E.norm360(Math.atan2(b.x - a.x, -(b.y - a.y)) / E.DEG); }
  const lineSide = p => R.lineSide(LINE, p);     // +1: start tarafı (hattın altı)

  // ---------- Parkur ayakları (trapez) ----------
  // b.leg: teknenin gittiği ayak (0 = 1 numaralı şamandıra). Eski kayıtlarda alan yok → 0.
  const legOf = b => CRS.legs[Math.min(b.leg || 0, CRS.legs.length - 1)];
  const gateC = () => ({ x: (G3S.x + G3P.x) / 2, y: G3S.y });
  const finMid = () => ({ x: (FIN.pin.x + FIN.boat.x) / 2, y: FIN.pin.y });
  const markByNo = no => CRS.marks.find(m => m.no === no) || MARK;
  const legIn = lg => bearing(lg.from || { x: MARK.x, y: LINE.pin.y }, lg.k === 'gate' ? gateC() : lg.m);   // ayağın geliş yönü
  // dönüşe giriş noktası: şamandıranın dönüş tarafında, geliş yönüne dik (iskeleden dönülecekse şamandıra teknenin solunda)
  function entryOf(m, dir, inB) { const f = E.fwd(inB + 90 * dir); return { x: m.x + f.x * R_ROUND, y: m.y + f.y * R_ROUND }; }
  // kapı seçimi: sol taktikteki 3S'yi (sol), sağ taktikteki 3P'yi seçer; öbürleri yakın olanı. Kapıya ~6 boy kala kesinleşir.
  function gateMark(b) {
    if (b.gateMk) return b.gateMk === '3S' ? G3S : G3P;
    let m;
    if (b.persona === 'sol') m = G3S; else if (b.persona === 'sag') m = G3P;
    else { const dS = Math.hypot(b.x - G3S.x, b.y - G3S.y), dP = Math.hypot(b.x - G3P.x, b.y - G3P.y); m = Math.abs(dS - dP) < 20 ? ((parseInt(b.id, 10) || 0) % 2 ? G3S : G3P) : dS < dP ? G3S : G3P; }
    const c = gateC(); if (Math.hypot(b.x - c.x, b.y - c.y) < 300) b.gateMk = m.no;
    return m;
  }
  // teknenin şu ayakta yöneldiği nokta (orsa ayağında layline'lar buna göre)
  function aimOf(b, w) {
    const i = b.leg || 0, lg = legOf(b);
    if (i === 0 || !multi()) return waypoint(w);
    if (lg.k === 'mark') return entryOf(lg.m, lg.dir, legIn(lg));
    if (lg.k === 'gate') { const m = gateMark(b); return entryOf(m, m.dir, legIn(lg)); }
    const f = finMid(); return { x: f.x, y: f.y - 12 };
  }
  // dönüş bitince gidilecek rota: bir sonraki ayağın hedefi; orsaya çıkıyorsa dönüş yönündeki kontranın orsa rotası
  function exitHeading(b, m, w) {
    const nx = CRS.legs[(b.leg || 0) + 1]; if (!nx) return w + 180;
    const p = nx.k === 'mark' ? entryOf(nx.m, nx.dir, legIn(nx)) : nx.k === 'gate' ? gateC() : finMid();
    let out = bearing(m, p);
    if (Math.abs(E.norm180(out - w)) < 45) out = w + 45 * m.dir;
    return out;
  }
  // en yakın şamandıra / finiş ucu (ceza turu bunlardan uzakta atılır)
  function markNear(b) {
    let d = 1e9; for (const m of CRS.marks) d = Math.min(d, Math.hypot(b.x - m.x, b.y - m.y));
    if (multi()) for (const p of [FIN.pin, FIN.boat]) d = Math.min(d, Math.hypot(b.x - p.x, b.y - p.y));
    return d;
  }
  // Kaçınmada şamandıranın hangi yanda bırakılacağı: +1 solda (iskele), −1 sağda; 0 = serbest
  function keepSide(b, o) {
    const lg = legOf(b), i = b.leg || 0;
    if (o.mk) {
      if (o.mk === MARK && i === 0) return 1;
      if (lg.k === 'mark' && lg.m === o.mk) return lg.dir;
      if (lg.k === 'gate' && (o.mk === G3S || o.mk === G3P)) return o.mk.dir;
    }
    if (o.finEnd && lg.k === 'fin') return o.finEnd;
    return 0;
  }
  // K18 bölgesi (3 boy): teknenin şu ayaktaki şamandıranın bölgesine ilk girdiği an (rules.js classify kullanır)
  function zoneUpd(b, t) {
    if (b.phase === 'round') return;
    const lg = legOf(b);
    if (b.phase !== 'race' || !b.started || lg.k === 'fin') { b.zoneT = null; b.zoneLeg = null; return; }
    const ms = lg.k === 'gate' ? lg.ms : [lg.m]; let m = ms[0], d = 1e9;
    for (const x of ms) { const dd = Math.hypot(b.x - x.x, b.y - x.y); if (dd < d) { d = dd; m = x; } }
    if (d < 3 * HULL) { if (b.zoneLeg !== (b.leg || 0) || b.zoneT == null) { b.zoneLeg = b.leg || 0; b.zoneT = t; b.zoneUp = !!lg.up; b.zoneX = m.x; b.zoneY = m.y; } }
    else if (d > 4 * HULL) { b.zoneT = null; b.zoneLeg = null; }
  }
  function startRound(b, m, w, t) {
    b.phase = 'round'; b.roundAt = t;
    if (!multi()) return;
    const out = exitHeading(b, m, w), dir = m.dir || 1;
    let need = dir > 0 ? E.norm360(b.h - out) : E.norm360(out - b.h); if (need > 300) need = 0;
    b.rMk = m.no; b.rDir = dir; b.rTurn = 0; b.rNeed = need;
  }
  // dönüş tamam: bir sonraki ayağa
  function legDone(b, s, t, w) {
    const i = b.leg || 0, m = markByNo(b.rMk);
    b.leg = i + 1; b.phase = 'race'; b.tack = E.norm180(b.h - w) < 0 ? 'starboard' : 'port';
    if (b.manual) b.manual = false;   // manuel (tramolaları sen at) yalnız ilk orsada: sonrası otomatik; elle sürmeye dönünce yine manuel olur
    b.sideDone = false; b.gateMk = null; b.zoneT = null; b.zoneLeg = null; b.rMk = null; b.man = null; b.escH = null;
    const n = (s.roundN && s.roundN[i] || 0) + 1; s.roundN = { ...(s.roundN || {}), [i]: n };
    b.rnd = { no: m.no, n, t };
    // kullanıcı 2026-11-16: eskiden "1 döndü" yazıyordu (şamandıra no), herkes "birinci döndü" diye okuyordu
    note(b, s, `Şamandıra ${m.no}: ${n}. sırada`, 'good', 2);
    if (b.mine || n === 1) log(s, `${b.id} ${m.no} numaralı şamandırayı ${n}. sırada döndü`, b.mine ? 'good' : '');
  }
  // finiş hattını rüzgaraltından geçti
  function finishBoat(b, s, t) {
    if (b.hand) {                                             // elle sürülen: bitirince de dümen sende (kullanıcı 2026-11-16: hiçbir şey otomatik değil)
      if (b.penaltyAt != null) { note(b, s, 'Önce cezanı at: iki tur (720°), sonra finişi yeniden geç', 'bad', 3.5); log(s, `${b.id} finişi geçti ama cezası atılmadı: sayılmaz, önce iki tur`, 'bad', 'fpen' + b.id); return false; }
      b.phase = 'done'; b.finish = finishNo(b, s); b.finishT = t - s.startAt; b.doneAt = t;
      note(b, s, finNote(b), b.dsq ? 'bad' : 'good', 4);
      log(s, b.dsq ? `${b.id} ${multi() ? 'finişi geçti' : 'şamandırayı döndü'} ama ${b.dsq} (diskalifiye), sıraya girmez` : `${b.id} ${multi() ? 'finişi' : 'şamandırayı'} ${b.finish}. sırada ${multi() ? 'geçti' : 'döndü'}`, b.dsq ? '' : 'good');
      return true;
    }
    if (b.penaltyAt != null) {                                // cezası bekliyorsa önce cezasını atar, sonra bitirir
      b.phase = 'penalty'; b.penWait = true; b.penTurn = 0; b.penaltyAt = null; b.man = null; b.penFinish = true; b.hand = false;
      note(b, s, 'Önce cezasını atmalı', 'bad', 2.5); return;
    }
    b.phase = 'done'; b.finish = finishNo(b, s); b.finishT = t - s.startAt; b.doneAt = t; b.hand = false;
    note(b, s, finNote(b), b.dsq ? 'bad' : 'good', 3);
    log(s, b.dsq ? `${b.id} finişi geçti ama ${b.dsq} (diskalifiye), sıraya girmez` : `${b.id} finişi ${b.finish}. sırada geçti`, b.dsq ? '' : 'good');
  }

  // ---------- Tekne sınıfı, rüzgar hızı, hızlanma anı ----------
  // Orsa tekne hızı (knot), rüzgar hızına (knot) göre. Kaynak: sınıfların bilinen ortalama orsa hızları
  // (Optimist: hafif havada ~2.5, orta havada ~3.5-4, kuvvetlide fazla güçlenir, artmaz; ILCA: 10 knot üstünde ~5-5.5).
  // acc: hızlanma süresi sabiti (gerçek sn) – yelkeni doldurduktan sonra tam hıza ~3×acc sn'de çıkar.
  const CLASSES = E.BOAT_CLASSES;   // sınıf hız tablosu engine.js'te (senaryolarla ortak)
  const BOAT_DEFAULT = { cls: 'optimist', windKn: 8, accelAt: 30, pre: 300, vis: 'normal' };   // pre: start geri sayımı (gerçek sn)
  const PRE_SEC = [60, 120, 180, 240, 300];   // accelAt: start'a kaç gerçek sn kala yelken doldurulur
  const WIND_KN = [4, 6, 8, 10, 12, 15, 18];
  const ACCEL_AT = [60, 45, 30, 20, 15, 10];
  const upwindKn = E.upwindKn;
  let TAU_START = 4 / CLOCK_SCALE, CREEP_T = 240 / CLOCK_SCALE, ACCEL = [0], boatKey = '';
  const BOAT = { ...BOAT_DEFAULT };
  let HULLC = E.hullOf(BOAT_DEFAULT.cls);   // elle sürmede çarpışan gövde (çizilen gövdeyle aynı ölçü)
  function setBoat(c) {
    const cls = CLASSES[c && c.cls] ? c.cls : BOAT_DEFAULT.cls;
    const windKn = clamp(+(c && c.windKn) || BOAT_DEFAULT.windKn, 2, 30), accelAt = clamp(+(c && c.accelAt) || BOAT_DEFAULT.accelAt, 5, 120);
    const pre = clamp(+(c && c.pre) || BOAT_DEFAULT.pre, 60, 600);
    const vis = VIS[c && c.vis] ? c.vis : 'eski';   // alanı olmayan (eski) kayıt eski ölçekte
    const key = cls + '|' + windKn + '|' + accelAt + '|' + pre + '|' + vis; if (key === boatKey) return; boatKey = key;
    Object.assign(BOAT, { cls, windKn, accelAt, pre, vis }); CLOCK_REF = VIS[vis]; HULLC = E.hullOf(cls);
    SPD = upwindKn(cls, windKn) / 3.5; CLOCK_SCALE = CLOCK_REF / SPD; START_AT = pre / CLOCK_SCALE;
    CREEP_T = Math.min(240, pre - 20) / CLOCK_SCALE;     // hızlanmadan önceki son 4 dk: yelken yarı boş, hızlanma noktasına yavaşça sokulur
    GUST_GAIN = clamp(upwindKn(cls, windKn + 5) / upwindKn(cls, windKn) - 1, 0.06, 0.25);
    TAU_START = E.accelTau(cls, windKn, CLOCK_SCALE);   // sınıf tablosundan, senaryolarla aynı formül (hafif havada daha yavaş)
    // Hızlanma: beklerken (yelken boş) orsa hızına çıkarken T saniyede alınan yol (tablo)
    ACCEL = [0]; let v = HOLD_V, d = 0; const vt = E.speedFor(45, BASE);
    for (let i = 1; i <= 400; i++) { v += (vt - v) * Math.min(1, DT / TAU_START); d += v * DT; ACCEL.push(d); }
  }
  function timeToCover(d) { for (let i = 0; i < ACCEL.length; i++) if (ACCEL[i] >= d) return i * DT; return 20 + (d - ACCEL[ACCEL.length - 1]) / BASE; }
  const accelDist = T => ACCEL[Math.min(ACCEL.length - 1, Math.max(0, Math.round(T / DT)))];
  setBoat(BOAT_DEFAULT);

  // Teknenin rotası boyunca start hattına mesafe (hattın içinden geçmiyorsa en yakın uca)
  // Rota hattı uçların arasından kesiyorsa kesişme konumu (0 = pin, 1 = hakem botu), kesmiyorsa null
  function rayLineU(b, h) {
    const f = E.fwd(h), p = LINE.pin, q = LINE.boat, ex = q.x - p.x, ey = q.y - p.y, den = f.x * ey - f.y * ex;
    if (Math.abs(den) < 1e-6) return null;
    const t = ((p.x - b.x) * ey - (p.y - b.y) * ex) / den, u = ((p.x - b.x) * f.y - (p.y - b.y) * f.x) / den;
    return t >= 0 ? u : null;
  }
  // Start öncesi yaklaşma rotası: orsa rotası hattı uçların arasından kesiyorsa o; kesmiyorsa (ör. pin'in dışına
  // gidiyor) hattın uca yakın iç noktasına, orsadan dar değilse. Tutmuyorsa null (bekler, start'tan sonra döner).
  // teknenin kendi bekleme ritmi (kimliğinden, tohumlu: tekrar oynatma birebir aynı)
  function lifeOf(b) {
    let hsh = 7; for (const c of String(b.id)) hsh = (hsh * 31 + c.charCodeAt(0)) % 100003;
    const r = k => { const v = Math.sin(hsh * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    return { ph: r(1) * 6.283, per: 3 + r(2) * 3, amp: 3 + r(3) * 5, lw: 0.6 + r(4) * 0.5, lwMax: 45 + r(5) * 35 };
  }
  function approachHeading(b, w) {
    const h = E.tackHeading(w, b.tack), u = rayLineU(b, h);
    if (u != null && u >= 0.04 && u <= 0.96) return h;
    const k = u != null ? (u < 0.5 ? 0.08 : 0.92) : (b.tack === 'starboard' ? 0.08 : 0.92);
    const P = { x: LINE.pin.x + (LINE.boat.x - LINE.pin.x) * k, y: LINE.pin.y + (LINE.boat.y - LINE.pin.y) * k };
    const brg = bearing(b, P), rel = E.norm180(brg - w);
    if (b.tack === 'starboard' ? rel <= -42 : rel >= 42) return brg;
    return null;
  }
  function distToLine(b, h) {
    const f = E.fwd(h), p = LINE.pin, q = LINE.boat;
    const ex = q.x - p.x, ey = q.y - p.y;
    const den = f.x * ey - f.y * ex;
    if (Math.abs(den) > 1e-6) {
      const t = ((p.x - b.x) * ey - (p.y - b.y) * ex) / den;
      const u = ((p.x - b.x) * f.y - (p.y - b.y) * f.x) / den;
      if (t >= 0 && u >= 0 && u <= 1) return t;
    }
    return Math.min(Math.hypot(b.x - p.x, b.y - p.y), Math.hypot(b.x - q.x, b.y - q.y));
  }

  // Sağanak etkisi 0..1 (elips, rüzgar yönünde uzun; kenarda yumuşak)
  function gustAt(gusts, p, w) {
    let m = 0;
    const up = E.fwd(w), right = E.fwd(w + 90);
    for (const g of gusts) {
      const dx = p.x - g.x, dy = p.y - g.y;
      const a = (dx * right.x + dy * right.y) / g.rx, b = (dx * up.x + dy * up.y) / g.ry;
      const r = Math.hypot(a, b);
      if (r < 1) m = Math.max(m, r < 0.7 ? 1 : (1 - r) / 0.3);
    }
    return m;
  }

  // Rüzgar gölgesi: b, başka bir teknenin rüzgaraltındaki konide mi? {k: 0..1, by}
  function shadowAt(b, snap, w) {
    const casters = snap.filter(o => o.ref !== b && o.ref.phase !== 'wait' && o.ref.phase !== 'done').map(o => ({ x: o.x, y: o.y, v: o.v, ref: o.ref }));
    return E.shadowK({ x: b.x, y: b.y, ref: b }, casters, w, BASE);
  }
  const knots = v => v * KNOTS * SPD;

  // ---------- Kurulum ----------
  const COLORS = ['#c9d6e3', '#b8c7d6', '#aab9c9', '#d5dde6', '#bfcbd8', '#a3b3c4', '#cdd7e1', '#b0bfcf', '#dbe3ea', '#9fb0c3', '#c4d0dc', '#b4c3d2', '#d0d9e3', '#a8b8c8'];
  const MINE_COLOR = '#fb923c';
  const AUTO_PERSONAS = ['orta', 'sol', 'sag', 'saganak', 'orta', 'sol', 'orta', 'sag', 'saganak', 'sol', 'orta', 'sag', 'saganak', 'sol', 'orta', 'sag'];

  function makeBoat(i, pos, opts) {
    opts = opts || {};
    return {
      id: opts.id || String(i + 1), name: opts.name || `Tekne ${i + 1}`,
      color: opts.mine ? MINE_COLOR : COLORS[i % COLORS.length], mine: !!opts.mine,
      x: pos.x, y: pos.y, h: 0, v: HOLD_V, tack: opts.tack || 'starboard',
      persona: opts.persona || AUTO_PERSONAS[i % AUTO_PERSONAS.length], ignoresRules: !!opts.ignoresRules, speedK: opts.speedK || 1, drift: opts.drift || 0, manual: !!opts.manual, penalties: 0, penaltyAt: null,
      phase: 'wait', go: false, man: null, manUntil: -1, note: '', noteUntil: -1, noteKind: '',
      lastTack: -10, finish: null, finishT: null, inGust: 0, gone: false, doneAt: null, ocsOnce: false
    };
  }

  // Varsayılan kalabalık: hattın 1-1.5 boy dibinde ön sıra + arkada 2. sıra
  // ön sıradaki k. teknenin hat üstündeki yeri (0 = pin, 1 = hakem botu): ortası sık, uçlara doğru seyrek
  // live (simülatörün varsayılan filosu): hakem botu dibi baştan boş (kullanıcı 2026-11-23, gerçekçi Optimist startı),
  // ön sıra en fazla u≈0.75'e kadar. Testlerin ve eski yarışların filosu eski düzende kalır
  function frontU(k, n, live) { const t = n > 1 ? -1 + (2 * k) / (n - 1) : 0; return live ? 0.42 + 0.33 * Math.sign(t) * Math.pow(Math.abs(t), 1.2) : 0.48 + 0.42 * Math.sign(t) * Math.pow(Math.abs(t), 1.2); }
  function defaultFleet(n, live) {
    n = n || 12;
    const front = Math.min(n, Math.ceil(n * 0.7)), back = n - front;
    const boats = [];
    const P = LINE.pin, Q = LINE.boat;
    // ön sıra: ortası sık (kalabalık), uçlara doğru seyrek (kullanıcı 2026-11-14: hat uzadı, orta yine kalabalık kalsın)
    for (let k = 0; k < front; k++) {
      const u = frontU(k, front, live);
      boats.push({ x: P.x + (Q.x - P.x) * u + 58, y: P.y + 58 });   // sancak orsa rotası hattı u civarında keser
    }
    // 2. sıra; kalabalık filoda (en az 3 arka tekne, 12+ tekne) son ikisi hakem botunun sancağında, dışarıda bekler:
    // son dakikalarda filo pin'e kaydıkça boşalan botun dibine süzülürler
    const outN = live && back >= 3 ? 2 : 0;
    for (let k = 0; k < back - outN; k++) {
      const u = 0.18 + ((live ? 0.6 : 0.64) * k) / Math.max(1, back - outN - 1 || 1);
      boats.push({ x: P.x + (Q.x - P.x) * u + 70, y: P.y + 120 });
    }
    if (outN) boats.push({ x: Q.x + 70, y: Q.y + 28 }, { x: Q.x + 105, y: Q.y + 82 });
    const mineIdx = Math.floor(front / 2);
    return boats.map((p, i) => makeBoat(i, p, i === mineIdx ? { mine: true, id: 'SEN', name: 'Senin teknen', persona: 'orta' } : null))
      .map((b, i) => { if (!b.mine) { b.id = String(i < mineIdx ? i + 1 : i); b.name = `Tekne ${b.id}`; } return b; });
  }

  function newRace(fleet, opts) {
    opts = opts || {};
    const w = opts.wind != null ? opts.wind : 0;
    const boats = fleet.map(b => ({ ...b, leg: 0, gybeLeg: null, gateMk: null, zoneT: null, zoneLeg: null, rMk: null, prevFin: null, phase: 'wait', go: false, man: null, manUntil: -1, note: '', noteUntil: -1,
      lastTack: -10, finish: null, finishT: null, gone: false, doneAt: null, ocsOnce: false, sideDone: false, started: false, outside: false, penalties: 0, penaltyAt: null, penTurn: 0, penWait: false, penAway: null, penFinish: false, routeIdx: 0, routeFrom: null, v: b.drv && b.v != null ? b.v : HOLD_V }));
    for (const b of boats) if (!b.drv) b.h = w + (b.tack === 'starboard' ? -25 : 25);   // elle sürülmüş tekne yönünü korur
    // parkur türü yazılmamış kurulum (eski kayıt, v1.138 ve öncesi) orsada biter: tekrar oynatma birebir aynı kalsın
    const course = opts.course ? { ...COURSE_DEFAULT, type: 'orsa', ...opts.course } : { ...COURSE_DEFAULT }; setCourse(course);
    const sea = { ...SEA_DEFAULT, ...(opts.sea || {}) };
    const boat = { ...BOAT_DEFAULT, ...(opts.boat || {}) }; setBoat(boat);
    const plan = normPlan(opts.plan);
    // life: canlı bekleme (sallanma, yerinde kıpırdama; kullanıcı 2026-11-23). Kurulumda yazılıysa açılır: eski kayıtlar ve
    // antrenör yarışları birebir aynı oynar
    return { t: 0, wind: w, gusts: (opts.gusts || []).map(g => ({ ...g })), boats, events: [], finished: 0, pairLog: {}, startAt: START_AT, course, sea, boat, ...(opts.life ? { life: true } : {}),
      ...(plan.length ? { plan, planOff: 0, planN: 0 } : {}) };
  }

  // ---------- Yarış akışı (antrenörün görevi, kullanıcı 2026-11-14) ----------
  // Zamanlı olaylar; zaman = start'a göre GERÇEK saniye (eksi: start öncesi). Deterministik: tekrar oynatınca aynı yarış.
  //   { k: 'shift', at, deg (+ sağa / − sola), hold (sn; 0 = kalıcı), ramp (dönüş süresi sn) } → rüzgar döner, bekler, eski yönüne döner
  //   { k: 'gust', at, pos (−1 sol … 0 orta … 1 sağ), size: 'S'|'M'|'L', pass (şamandıradan hatta iniş, sn) }
  //     → sağanak şamandıranın arkasından doğar, rüzgarla aşağı iner, hattı geçince kaybolur (içindeki tekne hızlanır: GUST_GAIN)
  const GUST_SIZE = { S: 0.75, M: 1, L: 1.45 };
  function normPlan(p) {
    if (!Array.isArray(p)) return [];
    const n = (v, d, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : d));
    return p.filter(e => e && (e.k === 'shift' || e.k === 'gust')).map(e => e.k === 'shift'
      ? { k: 'shift', at: n(e.at, 0, -600, 3600), deg: n(e.deg, 10, -45, 45), hold: n(e.hold, 0, 0, 1800), ramp: n(e.ramp, 6, 1, 120) }
      : { k: 'gust', at: n(e.at, 0, -600, 3600), pos: n(e.pos, 0, -1, 1), size: GUST_SIZE[e.size] ? e.size : 'M', pass: n(e.pass, 90, 20, 600) })
      .sort((a, b) => a.at - b.at);
  }
  const shiftOff = (e, rt) => {
    if (rt < e.at) return 0;
    let u = Math.min(1, (rt - e.at) / e.ramp);
    if (e.hold > 0 && rt > e.at + e.ramp + e.hold) u = 1 - Math.min(1, (rt - e.at - e.ramp - e.hold) / e.ramp);
    return e.deg * u;
  };
  function runPlan(s) {
    const P = s.plan; if (!P) return;
    const rt = (s.t - s.startAt) * CLOCK_SCALE, prev = rt - DT * CLOCK_SCALE;
    let off = 0;
    for (const e of P) {
      if (e.k !== 'shift') continue;
      off += shiftOff(e, rt);
      if (prev < e.at && rt >= e.at) log(s, `Rüzgar ${Math.abs(e.deg)}° ${e.deg > 0 ? 'sağa' : 'sola'} dönüyor${e.hold ? ` (${e.hold} sn sürecek)` : ''}`, 'wind');
      const back = e.at + e.ramp + e.hold;
      if (e.hold > 0 && prev < back && rt >= back) log(s, 'Rüzgar eski yönüne dönüyor', 'wind');
    }
    if (off !== s.planOff) { s.wind = E.norm180(s.wind + off - s.planOff); s.planOff = off; }
    const gusts = P.filter(e => e.k === 'gust');
    while (s.planN < gusts.length && gusts[s.planN].at <= rt) {
      const e = gusts[s.planN++], f = GUST_SIZE[e.size], rx = GUST_BASE.rx * f, ry = GUST_BASE.ry * f;
      const up = E.fwd(s.wind), right = E.fwd(s.wind + 90), half = Math.abs(LINE.boat.x - LINE.pin.x) * 0.6;
      const ox = MARK.x + up.x * (ry + 30) + right.x * e.pos * half, oy = MARK.y + up.y * (ry + 30) + right.y * e.pos * half;
      const sp = (LINE.pin.y - MARK.y + 2 * ry) / (e.pass / CLOCK_SCALE);
      s.gusts.push({ x: ox, y: oy, rx, ry, vx: -up.x * sp, vy: -up.y * sp, flow: 1 });
      log(s, `${e.pos < -0.3 ? 'Sol' : e.pos > 0.3 ? 'Sağ' : 'Orta'} taraftan sağanak geliyor`, 'wind');
    }
    if (s.gusts.some(g => g.flow)) {
      for (const g of s.gusts) if (g.flow) { g.x += g.vx * DT; g.y += g.vy * DT; }
      const out = LINE.pin.y + 260;
      s.gusts = s.gusts.filter(g => !g.flow || g.y - g.ry < out);
    }
  }

  // ---------- Strateji: hangi kontrada olmak istiyor? ----------
  function wantedTack(b, s, w) {
    const wp = aimOf(b, w), up = E.fwd(w), right = E.fwd(w + 90);
    const rel = E.norm180(bearing(b, wp) - w);           // şamandıranın rüzgara göre kerterizi
    const along = dot({ x: wp.x - b.x, y: wp.y - b.y }, up);
    const lat = dot({ x: b.x - wp.x, y: b.y - wp.y }, right);   // + sağ taraf
    // layline: daha fazla gidersen şamandırayı aşarsın → dön
    const L = layAngle(s, b);
    if (b.tack === 'starboard' && rel >= L + 1) return 'port';
    if (b.tack === 'port' && rel <= -L - 1) return 'starboard';
    // layline'dayken (şamandırayı tutuyorsa) dönme
    if (b.tack === 'starboard' && rel <= -L + 5) return 'starboard';
    if (b.tack === 'port' && rel >= L - 5) return 'port';
    if (b.x < 70 && b.tack === 'starboard') return 'port';           // parkur kenarı
    if (b.x > WORLD.w - 70 && b.tack === 'port') return 'starboard';
    if (along < 110) return b.tack;
    if (b.tackHold != null && s.t < b.tackHold) return b.tack;   // senin tramolan: bir süre bu kontrada kalır, sonra taktiğine döner
    let p = b.persona;
    if (p === 'saganak') {
      const g = s.gusts.length ? nearestGust(s.gusts, b, w) : null;
      if (g && dot({ x: wp.x - g.x, y: wp.y - g.y }, up) < along - 20) {
        const glat = dot({ x: g.x - wp.x, y: g.y - wp.y }, right);
        const half = Math.max(30, g.rx * 0.5);
        if (lat < glat - half) return 'port';
        if (lat > glat + half) return 'starboard';
        return b.tack;
      }
      p = 'orta';
    }
    // sol/sağ: o tarafa (parkurun kenarına yakın) kadar git, sonra dön
    const EDGE = 330;
    if (p === 'sol') { if (lat < -EDGE) b.sideDone = true; if (!b.sideDone) return 'starboard'; p = 'orta'; }
    if (p === 'sag') { if (lat > EDGE) b.sideDone = true; if (!b.sideDone) return 'port'; p = 'orta'; }
    if (p === 'manuel') return b.tack;
    const C = Math.max(40, along * 0.32);                // orta: daralan koridor
    if (lat < -C) return 'port';
    if (lat > C) return 'starboard';
    return b.tack;
  }
  function nearestGust(gusts, b, w) {
    let best = null, bd = 1e9;
    for (const g of gusts) { const d = Math.hypot(g.x - b.x, g.y - b.y); if (d < bd) { bd = d; best = g; } }
    return best;
  }

  function note(b, s, text, kind, dur) { b.note = text; b.noteKind = kind || ''; b.noteUntil = s.t + (dur || 2.5); }
  function log(s, text, kind, key) {
    if (key) { if (s.pairLog[key] != null && s.t - s.pairLog[key] < 5) return; s.pairLog[key] = s.t; }
    s.events.push({ t: s.t, text, kind: kind || '' });
  }
  // Otomatik teknede Tramola düğmesi: tekne bu kadar sim. sn yeni kontrada kalır, sonra taktiğine döner.
  // (Eskiden taktik kalıcı olarak 'manuel'e dönüyordu; seçim kutusu sessizce değişiyordu.)
  const TACK_HOLD = 8;
  function doTack(b, s, why) {
    b.tack = b.tack === 'starboard' ? 'port' : 'starboard'; b.lastTack = s.t;
    if (why) note(b, s, why, '', 1.6);
  }

  // ---------- Komutlar (senin teknen) ----------
  function command(s, cmd, arg, id) {           // id verilmezse senin teknen
    const b = s.boats.find(x => (id ? x.id === id : x.mine)); if (!b) return;
    if (cmd === 'tack') {
      if (b.phase === 'race' && s.t - b.lastTack > 1) { doTack(b, s, 'Tramola!'); if (!b.manual) b.tackHold = s.t + TACK_HOLD; log(s, `${b.id}: tramola (senin kararın)`); }
      else if (b.phase === 'wait') { b.tack = b.tack === 'starboard' ? 'port' : 'starboard'; }
    } else if (cmd === 'rules') { b.ignoresRules = !!arg; log(s, `${b.id}: ${arg ? 'artık yol vermiyor (kural bilmeyen)' : 'kurallara uyuyor'}`);
    } else if (cmd === 'speed') { b.speedK = +arg || 1; log(s, `${b.id}: hız ${b.speedK === 1 ? 'normal' : (b.speedK > 1 ? '+' : '−') + Math.round(Math.abs(b.speedK - 1) * 100) + '%'}`);
    } else if (cmd === 'route') {
      b.route = arg && arg.length ? arg.map(p => ({ x: p.x, y: p.y })) : null; b.routeIdx = 0; b.routeFrom = { x: b.x, y: b.y };
      log(s, b.route ? `${b.id}: yeni rota çizildi` : `${b.id}: rota silindi`);
    } else if (cmd === 'manual') { b.manual = !!arg; if (arg) b.route = null; log(s, `${b.id}: ${arg ? 'manuel: tramolaları sen atıyorsun' : 'otomatik tramolaya döndü'}`);
    } else if (cmd === 'sheet') {
      b.sheetOff = clamp(+arg || 0, 0, SHEET_OFF_MAX);
      log(s, `${b.id}: ${b.sheetOff ? `iskota salındı, hız %${Math.round(trimEff(b.sheetOff) * 100)}` : 'iskota çekildi, tam hız'}`);
    } else if (cmd === 'drift') { b.drift = +arg || 0; log(s, `${b.id}: sürüklenme ${['yok', 'az', 'çok'][b.drift]}`);
    } else if (cmd === 'persona') { b.persona = arg; log(s, `${b.id}: taktik → ${PERSONAS[arg]}`); }
  }

  // ---------- Yol hakkı (RRS Bölüm 2) ----------
  // Yol hakkı çekirdeği senaryolarla ORTAK (rules.js): classify / giveWay / chooseEscape / ruleText.
  const tackOf = R.tackOf, closest = R.closest, classify = R.classify, giveWay = R.giveWay, ruleText = R.ruleText;
  // Kaçış seçici: simülatöre özgü olan yalnızca "kaçmak için tramola serbest mi" kararı ve şamandıra
  function chooseEscape(b, others, w, target, t, g) {
    // kaçmak için tramola: rota çizilmişse ya da sol/sağ taktiğinde o tarafa daha varmadıysa yok (yavaşla / bordala ile yol verir)
    const routing = b.started && b.route && b.routeIdx < b.route.length;
    const sideLock = (b.persona === 'sol' && !b.sideDone && b.tack === 'starboard') || (b.persona === 'sag' && !b.sideDone && b.tack === 'port');
    // kaçış tramolası alanın kenarına götürmesin (kenara 2 sn'de varacaksa yok)
    const nf = E.fwd(E.tackHeading(w, b.tack === 'starboard' ? 'port' : 'starboard')), nx = b.x + nf.x * Math.max(b.v, 40) * 2;
    const allowTack = b.phase === 'race' && !b.manual && t - b.lastTack > 1.5 && !routing && !sideLock && nx > 30 && nx < WORLD.w - 30;
    return R.chooseEscape(b, others, w, target, t, g, { allowTack, marks: CRS.marks, hull: true });
  }
  // Protesto: hak sahibi `by`, `b`'nin kural ihlali yüzünden rota değiştirmek zorunda kaldı ya da temas oldu → b iki tur ceza atar
  function protest(s, b, by, rule, why) {
    if (b.remote) return;                                    // online: uzak teknenin cezasını kendi cihazı verir (aynı temas orada da görülür)
    if (b.penaltyAt != null || b.phase === 'penalty' || b.phase === 'done') return;
    if (s.pairLog['p' + b.id + by.id] != null && s.t - s.pairLog['p' + b.id + by.id] < 10) return;
    s.pairLog['p' + b.id + by.id] = s.t;
    b.penaltyAt = s.t + 1; b.penaltyRule = rule; b.penalties = (b.penalties || 0) + 1;
    note(b, s, `Protesto! K${rule} · iki tur ceza`, 'bad', 3);
    note(by, s, `Protesto: ${b.id}`, 'bad', 2.5);
    s.events.push({ t: s.t, text: `Protesto: ${by.id} → ${b.id} · K${rule} ihlali${why ? ' (' + why + ')' : ''}. ${b.id} iki tur (720°) ceza atacak`, kind: 'protest' });
  }

  // ---------- Çizilen rota (senin teknen) ----------
  // Rota noktalarını sırayla izler. Nokta rüzgarın yasak bölgesindeyse (orsadan dar) zikzak atar:
  // çizginin iki yanında ROUTE_CORR px'lik bir koridorda kalır, koridorun kenarına gelince ya da
  // noktayı öbür kontrayla tutunca tramola atar. Rota bitince taktiğine göre şamandıraya gider.
  const ROUTE_CORR = 45;
  function routeNext(b) {
    const r = b.route;
    while (b.routeIdx < r.length) {
      const P = r[b.routeIdx], A = b.routeIdx > 0 ? r[b.routeIdx - 1] : (b.routeFrom || P);
      const d = Math.hypot(P.x - b.x, P.y - b.y);
      const seg = { x: P.x - A.x, y: P.y - A.y }, L = Math.hypot(seg.x, seg.y);
      const passed = L > 1 && dot({ x: P.x - b.x, y: P.y - b.y }, seg) / L < -5;   // noktayı çizgi yönünde geçti
      if (d < 32 || passed || lineSide(P) === 1) { b.routeIdx++; continue; }      // hattın dibindeki noktalar start'tan önce
      return { P, A };
    }
    return null;
  }
  function followRoute(b, s, w, t, others) {
    if (!b.routeFrom) b.routeFrom = { x: b.x, y: b.y };
    const nx = routeNext(b);
    if (!nx) { note(b, s, 'Rota bitti, şamandıraya', 'good', 2); log(s, `${b.id}: çizdiğin rota bitti, şamandıraya gidiyor`); return E.tackHeading(w, b.tack); }
    const { P, A } = nx, brg = bearing(b, P), r = E.norm180(brg - w), LA = layAngle(s, b);
    const clearFor = tk => { const nh = E.tackHeading(w, tk); let m = 1e9;
      for (const o of others) { const c = closest(b, nh, 30, o, 4, true); if (c.d < 220) m = Math.min(m, c.dmin); }
      return m > 24; };
    if (Math.abs(r) >= LA + 2) {                       // açık seyir: doğrudan noktaya
      const want = r > 0 ? 'port' : 'starboard';
      if (want !== b.tack) {
        // kontra değişecek (tramola ya da kavança): orsadaysa önce açık olmasını bekle
        if (Math.abs(r) > 100 || clearFor(want)) { b.tack = want; b.lastTack = t; }
        else return E.tackHeading(w, b.tack);
      }
      return brg;
    }
    // orsa: zikzak. Çizgiye göre yanal sapma (+ sağ)
    const seg = { x: P.x - A.x, y: P.y - A.y }, L = Math.hypot(seg.x, seg.y) || 1;
    const lat = dot({ x: b.x - A.x, y: b.y - A.y }, { x: -seg.y / L, y: seg.x / L });
    let want = b.tack;
    if (b.tack === 'starboard' && (lat < -ROUTE_CORR || r >= LA - 1)) want = 'port';
    if (b.tack === 'port' && (lat > ROUTE_CORR || r <= -LA + 1)) want = 'starboard';
    if (b.x < 60) want = 'port'; if (b.x > WORLD.w - 60) want = 'starboard';
    if (want !== b.tack && t - b.lastTack > 2.2) {
      // K13 bilinci: tramoladan sonra biriyle çakışacaksa açık olana kadar bekle (koridordan çok taşmadıkça)
      if (clearFor(want) || Math.abs(lat) > ROUTE_CORR * 3 || b.x < 40 || b.x > WORLD.w - 40) doTack(b, s, '');
    }
    if ((b.tack === 'starboard' && r <= -LA + 1) || (b.tack === 'port' && r >= LA - 1)) return brg;   // noktayı tutuyor
    return E.tackHeading(w, b.tack);
  }

  // ---------- İskota ve elle sürme (senin teknen) ----------
  // İdeal iskota = rüzgar açısına göre bumba açısı (engine.sailState: orsada ~10°, apazda ~35°, pupada ~85°).
  // Fazla salınmış yelken pırpırlar (40° fazlası: neredeyse durur), fazla çekik yelken boğulur (en çok %65 kayıp).
  const SHEET_MAX = 88, SHEET_OFF_MAX = 36;
  const OCS_SLOW = 0.6;   // erken çıkan (OCS / I bayrağı) teknenin hızı geri dönüp start edene kadar %60
  const idealSheet = abs => E.sailState(abs, 0).boom;
  const trimEff = d => (d >= 0 ? Math.max(0, 1 - d / 36) : Math.max(0.35, 1 + d / 45));   // tamamen boş yelken (36°) itmez: tekne süzülüp durur
  // Elle sürme: zaman durur, diğer tekneler yerinde kalır; yalnız `b` hareket eder (dt sim. saniyesi kadar).
  // inp: { rudder: −1 (sola) … +1 (sağa), autoTrim: iskota rüzgar açısına göre kendiliğinden ayarlanır }
  // b.sheet: bumba açısı (iskota), b.sheetOff: otomatik iskotada ideale göre salma payı, b.helm: Tramola/Kavança düğmesiyle dönüş.
  // Dönen: olaylar dizisi ('tack' | 'jibe' | 'contact:ID' | 'hit')
  // Dümen / Tramola-Kavança / Orsa: H sim. saniyesi kadar dönüş. Tekne hızlandıkça daha çabuk döner (dururken dümen az tutar).
  function steer(w, b, inp, H) {
    const rate = (30 + 55 * clamp(Math.abs(b.v) / BASE, 0, 1)) * H;
    // geri giderken dümen ters çalışır (su dümene arkadan gelir): sola basınca kıç sola, baş sağa döner
    if (inp.rudder) { const rev = b.v < -2 ? -1 : 1; b.h = E.norm360(b.h + rev * clamp(inp.rudder, -1, 1) * rate); b.helm = null; b.v *= 1 - 0.12 * H * Math.abs(inp.rudder); }
    else if (b.helm) { const st = Math.min(b.helm.left, rate); b.h = E.norm360(b.h + b.helm.dir * st); b.helm.left -= st; if (b.helm.left <= 0.01) b.helm = null; }
    else if (inp.hold === 'orsa') {                      // Orsa (VMG): bu kontrada orsa rotasına gir ve orada kal (rüzgar dönse de)
      const r0 = E.norm180(b.h - w), want = E.tackHeading(w, r0 < 0 ? 'starboard' : 'port');
      b.h = E.norm360(b.h + clamp(E.norm180(want - b.h), -Math.max(rate, 40 * H), Math.max(rate, 40 * H)));
    }
  }
  function drive(s, b, inp, dt) {
    if (s.course) setCourse(s.course);
    setBoat(s.boat || BOAT_DEFAULT);
    inp = inp || {};
    const wz = windAtBoat(s, b), w = wz.from, out = [];   // taktik parkurunda bölgesel rüzgar: teknenin yerindeki yön ve hız
    orientObs(s.wind);
    const others = s.boats.filter(o => o !== b && !o.gone && o.phase !== 'done');
    // elle sürülen tekne start öncesi de bekleyen teknelerin gölgesine girer (kullanıcı 2026-11-14: pis rüzgarda aynı hızla gidiyordu).
    // Yelkeni boş bekleyen tekne zayıf gölge yapar (shadowStrength), doldurmuş olan tam.
    const casters = others.map(o => ({ x: o.x, y: o.y, v: o.v, ref: o }));
    if (b.sheet == null) b.sheet = idealSheet(Math.abs(E.norm180(b.h - w)));
    const n = Math.max(1, Math.ceil(dt / DT - 1e-9)), H = dt / n;   // ekran karesi kadar (kesirli) adımlar
    for (let i = 0; i < n; i++) {
      const h0 = b.h;
      if (!inp.noTurn) steer(w, b, inp, H);   // canlı elle sürmede dümen her ekran karesinde ayrıca uygulanır (sim.js)
      const rel = E.norm180(b.h - w), abs = Math.abs(rel), tk = rel < 0 ? 'starboard' : 'port';
      if (tk !== b.tack) { out.push(abs < 90 ? 'tack' : 'jibe'); b.tack = tk; b.lastTack = s.t; }
      // iskota
      const ideal = idealSheet(abs);
      if (inp.autoTrim !== false) { const want = clamp(ideal + (b.sheetOff || 0), 0, SHEET_MAX); b.sheet += clamp(want - b.sheet, -150 * H, 150 * H); }
      b.sheet = clamp(b.sheet, 0, SHEET_MAX);
      const eff = abs < 30 ? 1 : trimEff(b.sheet - ideal);
      b.trim = eff;
      // rüzgar: sağanak, pis rüzgar, deniz (yarıştaki hız modeliyle aynı)
      b.inGust = gustAt(s.gusts, b, w);
      const sh = E.shadowK({ x: b.x, y: b.y, ref: b }, casters, w, BASE);
      b.shadow = sh.k; b.shadowBy = sh.by ? sh.by.id : null;
      const sea = s.sea || SEA_DEFAULT, upw = abs < 75 ? 1 : 0.4;
      // Yelkeni tersle (inp.back): bumba rüzgar tarafına itilir, yelken ters dolar: tekne frenler, durur, sonra geri gider
      // (en hızlı rüzgara baş verirken; geniş seyirde yelken ters dolmaz, yalnız frenler). Rüzgara dönük (abs < 30) ya da
      // yelken tamamen boşken itiş yok: tekne süzülüp yavaşça durur (eskiden 0,2-0,6 knot ile gitmeye devam ediyordu).
      b.back = !!inp.back;
      let vt, tau;
      if (b.back) { vt = -BASE * 0.2 * (abs < 100 ? 1 : 0.35); tau = TAU * 0.9; }
      else {
        vt = (abs < 30 ? 0 : E.speedFor(abs, BASE)) * eff * (1 + GUST_GAIN * b.inGust) * (1 - SHADOW_LOSS * b.shadow) * (b.speedK || 1) * wz.k *
          (1 - upw * ((SEA.waveLoss[sea.waves] || 0) + (SEA.boatLoss[b.drift || 0] || 0)));
        tau = vt > b.v ? TAU : TAU * 1.4;                                   // yelkeni boşaltınca tekne kısa süre süzülür
      }
      if (b.phase === 'ocs' && vt > 0) vt *= OCS_SLOW;                     // erken çıkan: geri dönüp yeniden start edene kadar yavaş (kullanıcı 2026-11-16)
      b.v += (vt - b.v) * Math.min(1, H / tau);
      if (vt === 0 && Math.abs(b.v) < 0.5) b.v = 0;                        // süzülme biter: tam durur
      const f = E.fwd(b.h), dv = driftVec(s, b, w), x0 = b.x, y0 = b.y;
      b.x += (f.x * b.v + dv.x) * H; b.y += (f.y * b.v + dv.y) * H;
      // şamandıra, pin, hakem botu ve duran teknelerin içine giremez: yaklaşan adım geri alınır, tekne durur
      // (eskiden dışarı itiliyordu: tekne öbürünün kenarı boyunca yan yan kayıyordu)
      // Gövde biçimiyle: teknenin baş-kıç doğrusu (±19 px, yarı genişlik ~6,5 px) şamandıranın/pin'in çizilen dairesine ya da
      // hakem botunun gövdesine değince durur (eskiden tekne merkezi 30-54 px'lik daireye giremiyordu: yanından geçerken
      // gövdeler arasında boşluk varken takılıyordu, kullanıcı 2026-11-14).
      // Gövde ölçüsü sınıfa göre (engine.hullOf: çizilen gövdenin kapsülü; Optimist geniş ve kısa uçlu, ILCA dar ve uzun).
      // Değince tekne engelin kenarına itilir ve sürtünerek yavaşlar: dönebilir, kenarı boyunca kayabilir. Eskiden adım
      // geri alınıyordu: şamandıranın dibinde dümen kırınca kıç (ya da baş) şamandıraya yaklaştığı için dönüş de
      // engelleniyordu, tekne şamandıraya takılıp kalıyordu (kullanıcı 2026-11-16).
      for (const o of OBSTACLES) {
        const g1 = E.hullObstacleGap(o, b.x, b.y, b.h, HULLC.half);
        if (g1 >= HULLC.r) continue;
        if (g1 < E.hullObstacleGap(o, x0, y0, h0, HULLC.half)) b.v *= 0.92;   // sürtünme
        obsOut(b, o, g1);
        if (!out.includes('hit')) out.push('hit');
      }
      // teknelerde gövde biçimi (uzun, dar): yan yana ya da kıç kıça yakın geçilebilir, gövdeler değince durur
      for (const o of others) {
        const g1 = hullGap(b, o);
        // zaten iç içeyse (öbür tekne senin üstüne geldiyse) engelleme: yoksa her yön gövdeyi 'yaklaştırır', tekne sonsuza dek takılır
        const g0 = hullGap({ x: x0, y: y0, h: h0 }, o);
        if (g1 < 2 * HULLC.r && g1 < g0 && g0 >= 2 * HULLC.r - 0.5) {
          // gövdeye kadar gel ve dur (adımın değdiği yerine): temas step()'te gövde aralığından görülür, kayıttan
          // tekrarda da aynı (kullanıcı 2026-11-16: arkadan çarpan ceza alır)
          const x1 = b.x, y1 = b.y, h1 = b.h; let lo = 0, hi = 1;
          for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (hullGap({ x: x0 + (x1 - x0) * m, y: y0 + (y1 - y0) * m, h: h0 + E.norm180(h1 - h0) * m }, o) >= 2 * HULLC.r) lo = m; else hi = m; }
          b.x = x0 + (x1 - x0) * lo; b.y = y0 + (y1 - y0) * lo; b.h = E.norm360(h0 + E.norm180(h1 - h0) * lo); b.v *= 0.3;
          b.touch = o.id;                                         // step() bu temasa kural uygular (öbür tekne bu arada uzaklaşsa da)
          if (!out.includes('contact:' + o.id)) out.push('contact:' + o.id);
        }
      }
      const Bd = bounds(), bx = clamp(b.x, Bd.x0, Bd.x1), by = clamp(b.y, Bd.y0, Bd.y1);
      if (bx !== b.x || by !== b.y) { b.x = bx; b.y = by; b.v *= 0.5; if (!out.includes('edge')) out.push('edge'); }
    }
    b.drv = true;
    return out;
  }
  // İki teknenin gövdeleri (baş-kıç doğrusu, ±HULLC.half px) arasındaki en kısa uzaklık; 2·HULLC.r altı = temas.
  // HULLC: sınıfın gövde kapsülü (setBoat): Optimist r 11 / ±14 (geniş kutu), ILCA r 7,2 / ±17,8. Eskiden her sınıfta ±19 / 6,5.
  function hullGap(a, c) {
    const A = E.fwd(a.h), C = E.fwd(c.h), L = HULLC.half;
    const p1 = { x: a.x - A.x * L, y: a.y - A.y * L }, d1 = { x: A.x * 2 * L, y: A.y * 2 * L };
    const p2 = { x: c.x - C.x * L, y: c.y - C.y * L }, d2 = { x: C.x * 2 * L, y: C.y * 2 * L };
    const r = { x: p1.x - p2.x, y: p1.y - p2.y }, aa = dot(d1, d1), ee = dot(d2, d2), f = dot(d2, r), cc = dot(d1, r), bb = dot(d1, d2), den = aa * ee - bb * bb;
    let sP = den > 1e-9 ? clamp((bb * f - cc * ee) / den, 0, 1) : 0, tP = (bb * sP + f) / ee;
    if (tP < 0) { tP = 0; sP = clamp(-cc / aa, 0, 1); } else if (tP > 1) { tP = 1; sP = clamp((bb - cc) / aa, 0, 1); }
    return Math.hypot(p1.x + d1.x * sP - p2.x - d2.x * tP, p1.y + d1.y * sP - p2.y - d2.y * tP);
  }
  // Gövdesi engele (şamandıra, pin, hakem botu) binen tekneyi engelin kenarına it (aralık HULLC.r + 0,5 olur)
  function obsOut(b, o, g) {
    const f = E.fwd(b.h);
    let best = null;
    for (const k of [-1, -0.5, 0, 0.5, 1]) {                    // gövde doğrusunda engele en yakın nokta (5 örnek + ince ayar)
      const px = b.x + f.x * HULLC.half * k, py = b.y + f.y * HULLC.half * k, c = E.obstacleNear(o, px, py), d = Math.hypot(px - c.x, py - c.y);
      if (!best || d < best.d) best = { d, px, py, c };
    }
    const c = best.c, k2 = clamp((c.x - b.x) * f.x + (c.y - b.y) * f.y, -HULLC.half, HULLC.half);
    let nx = b.x + f.x * k2 - c.x, ny = b.y + f.y * k2 - c.y, nl = Math.hypot(nx, ny);
    if (nl < 0.01) { nx = -f.y; ny = f.x; nl = 1; }
    const push = HULLC.r + 0.5 - g;
    b.x += nx / nl * push; b.y += ny / nl * push;
  }
  // hullGap gibi, ayrıca a'dan c'ye en yakın noktalar yönü (birim): {g, nx, ny}
  function hullPair(a, c) {
    const A = E.fwd(a.h), C = E.fwd(c.h), L = HULLC.half;
    const p1 = { x: a.x - A.x * L, y: a.y - A.y * L }, d1 = { x: A.x * 2 * L, y: A.y * 2 * L };
    const p2 = { x: c.x - C.x * L, y: c.y - C.y * L }, d2 = { x: C.x * 2 * L, y: C.y * 2 * L };
    const r = { x: p1.x - p2.x, y: p1.y - p2.y }, aa = dot(d1, d1), ee = dot(d2, d2), f = dot(d2, r), cc = dot(d1, r), bb = dot(d1, d2), den = aa * ee - bb * bb;
    let sP = den > 1e-9 ? clamp((bb * f - cc * ee) / den, 0, 1) : 0, tP = (bb * sP + f) / ee;
    if (tP < 0) { tP = 0; sP = clamp(-cc / aa, 0, 1); } else if (tP > 1) { tP = 1; sP = clamp((bb - cc) / aa, 0, 1); }
    let nx = p2.x + d2.x * tP - p1.x - d1.x * sP, ny = p2.y + d2.y * tP - p1.y - d1.y * sP;
    const g = Math.hypot(nx, ny);
    if (g > 0.01) return { g, nx: nx / g, ny: ny / g };
    // doğrular kesişiyor (derin binme): merkezden merkeze, o da yoksa a'nın rotasına dik
    nx = c.x - a.x; ny = c.y - a.y; const dl = Math.hypot(nx, ny);
    return dl > 0.01 ? { g: 0, nx: nx / dl, ny: ny / dl } : { g: 0, nx: -A.y, ny: A.x };
  }
  // Tramola / kavança düğmesi: rüzgarın içinden (tramola) ya da pupadan (kavança) öbür kontraya dön
  function helmTurn(b, w, kind) {
    const stb = E.norm180(b.h - w) < 0;
    const target = kind === 'tack' ? E.tackHeading(w, stb ? 'port' : 'starboard') : w + (stb ? 150 : -150);
    const dir = kind === 'tack' ? (stb ? 1 : -1) : (stb ? -1 : 1);
    b.helm = { dir, left: E.norm360((target - b.h) * dir), kind };
  }

  // ---------- Start işaretleri (5-4-1) ve hazırlık bayrağının kuralı (K26, K30) ----------
  // Geri sayım gerçek saniyeyle: 5:00 uyarı (sınıf bayrağı), 4:00 hazırlık (P/I/Z/U/Siyah), 1:00 hazırlık bayrağı iner,
  // 0:00 start (sınıf bayrağı iner). Son dakikada: I → hattın ya da uzantılarının üstüne geçen uçlardan dolaşır (K30.1);
  // Z → pin, hakem botu ve orsa şamandırası üçgenine giren %20 puan cezası (K30.2); U → aynı üçgen, diskalifiye UFD
  // (K30.3); Siyah → aynı üçgen, diskalifiye BFD (K30.4).
  const FLAG_RULE = { P: '', I: 'I', Z: 'tri', U: 'tri', Siyah: 'tri' };
  const flagOf = s => (s.course && FLAG_RULE[s.course.flag] != null ? s.course.flag : 'P');
  // Gerçek saniye cinsinden start'a kalan; 0..60 arası "son dakika"
  const remReal = (s, t) => (s.startAt - (t == null ? s.t : t)) * CLOCK_SCALE;
  function signalState(s, t) {
    const r = remReal(s, t), f = flagOf(s);
    return { rem: r, flag: f, classUp: r > 0, prepUp: r <= 240 && r > 60, lastMin: r <= 60 && r > 0, rule: FLAG_RULE[f] };
  }
  function signals(s, t) {
    const r0 = remReal(s, t), r1 = remReal(s, t + DT), f = flagOf(s), cls = (CLASSES[BOAT.cls] || {}).name || 'sınıf';
    const crossed = x => r0 > x + 1e-6 && r1 <= x + 1e-6;
    const at = x => { const e = s.events[s.events.length - 1]; if (e && e.kind === 'flag') e.t = +(s.startAt - x / CLOCK_SCALE).toFixed(4); };   // olay zamanı = işaretin tam anı
    const L = { P: 'P bayrağı: özel kural yok, erken çıkan hattın içine geri dönüp start eder',
      I: 'I bayrağı: son dakikada hattın ya da uzantılarının üstüne geçen, bir ucun uzantısından dolaşıp gelir (K30.1)',
      Z: 'Z bayrağı: son dakikada pin, hakem botu ve şamandıra üçgenine giren %20 puan cezası alır (K30.2)',
      U: 'U bayrağı: son dakikada pin, hakem botu ve şamandıra üçgenine giren diskalifiye olur, UFD (K30.3)',
      Siyah: 'Siyah bayrak: son dakikada üçgene giren diskalifiye olur, BFD; genel geri çağırmada yeniden start\'a da giremez (K30.4)' };
    if (t === 0) log(s, r0 >= 299 ? `Uyarı işareti (5:00): ${cls} sınıf bayrağı çekildi, 1 ses` : `Geri sayım ${fmt(s.startAt)}: ${cls} sınıf bayrağı yukarıda`, 'flag');
    if (t === 0 && r0 <= 240 && r0 > 60) log(s, `Hazırlık bayrağı yukarıda: ${L[f]}`, 'flag');
    if (crossed(240)) { log(s, `Hazırlık işareti (4:00): ${f === 'Siyah' ? 'siyah bayrak' : f + ' bayrağı'} çekildi, 1 ses. ${L[f]}`, 'flag'); at(240); }
    if (crossed(60)) { log(s, `Son dakika (1:00): ${f === 'Siyah' ? 'siyah bayrak' : f + ' bayrağı'} indi, 1 uzun ses${FLAG_RULE[f] ? ', yasaklı bölge geçerli' : ''}`, 'flag'); at(60); }
    if (crossed(0)) { log(s, `Start (0:00): sınıf bayrağı indi, 1 ses${FLAG_RULE[f] ? '. Yasaklı bölge kalktı' : ''}`, 'flag'); at(0); }
  }
  // Gövdenin noktaları (burun, orta, kıç): "gövdenin herhangi bir parçası" için
  // Teknenin dış hattı: gövde + bumba + yelken (K29.1 / K30: "gövdesinin, ekibinin ya da donanımının herhangi bir parçası").
  // Kullanıcı 2026-11-16: eskiden yalnız teknenin ortası sayılıyordu; burnu ya da yelkeni hattın üstündeki tekne erken sayılmıyordu.
  const bodyPts = (b, w) => E.boatOutline(BOAT.cls, b.x, b.y, b.h, w, { v: b.hand || b.drv ? null : b.v, base: BASE, sheet: b.hand ? b.sheet : null, back: !!b.back && !!b.hand });
  const startDist = p => { const n = lineN(); return (p.x - LINE.pin.x) * n.x + (p.y - LINE.pin.y) * n.y; };   // + start tarafı (px)
  const overLine = (b, w) => bodyPts(b, w).some(p => startDist(p) < 0);           // herhangi bir parçası yarış tarafında
  const clearOfLine = (b, w) => bodyPts(b, w).every(p => startDist(p) > 1);       // tamamı start tarafında (geri dönüş tamam)
  const lineN = () => { const p = LINE.pin, q = LINE.boat, L = Math.hypot(q.x - p.x, q.y - p.y); return { x: -(q.y - p.y) / L, y: (q.x - p.x) / L }; };   // start tarafı
  const courseSide = p => { const n = lineN(); return (p.x - LINE.pin.x) * n.x + (p.y - LINE.pin.y) * n.y < 0; };
  function inTriangle(p) {
    const A = LINE.pin, B = LINE.boat, C = MARK;
    const cr = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const d1 = cr(A, B, p), d2 = cr(B, C, p), d3 = cr(C, A, p);
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
  }
  // Son dakikada yasaklı bölgeye giren tekne (bir kez işaretlenir; I bayrağında dolaşınca yeniden girerse yine)
  function zoneCheck(s, b) {
    const f = flagOf(s), rule = FLAG_RULE[f];
    if (!rule || b.gone || b.phase === 'done') return;
    const pts = bodyPts(b, s.wind);
    if (rule === 'I') {
      if (b.iFlag || !pts.some(courseSide)) return;
      b.iFlag = true;
      note(b, s, 'I bayrağı · uçlardan dolaş', 'bad', 3.5);
      log(s, `${b.id} son dakikada hattın üstüne geçti (I bayrağı): start için bir ucun uzantısından dolaşıp geri gelmeli (K30.1)`, 'bad', 'ibay' + b.id);
    } else {
      if (b.zPen || b.dsq || !pts.some(inTriangle)) return;
      if (f === 'Z') {
        b.zPen = true; note(b, s, 'Z · %20 puan cezası', 'bad', 3.5);
        log(s, `${b.id} son dakikada üçgene girdi (Z bayrağı): %20 puan cezası (K30.2). Start'ta hattın üstündeyse yine geri dönmeli`, 'bad');
      } else {
        b.dsq = f === 'U' ? 'UFD' : 'BFD'; note(b, s, `${b.dsq} · ${f === 'U' ? 'U bayrağı' : 'siyah bayrak'} · diskalifiye`, 'bad', 6);
        log(s, `${b.id} son dakikada üçgene girdi (${f === 'U' ? 'U bayrağı' : 'siyah bayrak'}): ${b.dsq}, diskalifiye (K30.${f === 'U' ? 3 : 4}). Geri dönmesi bir şey değiştirmez, start'ta yarıştan çıkarılır`, 'bad');
      }
    }
  }
  // Start anında teknenin evresi (bekleyen tekne için)
  function startPhase(b, s) {
    if (b.dsq) {                                             // U / siyah bayrak: start işaretiyle yarıştan çıkarılır (kullanıcı 2026-11-16)
      b.phase = 'done'; b.finish = finishNo(b, s); b.finishT = null; b.doneAt = s.t; b.out = true;
      const why = b.dsq === 'BFD' ? 'siyah bayrak' : 'U bayrağı';
      note(b, s, `${b.dsq} · ${why} · yarıştan çıktı`, 'bad', 6);
      log(s, `${b.id} ${why} nedeniyle diskalifiye (${b.dsq}): start'ta yarıştan çıkarıldı (K30.${b.dsq === 'BFD' ? 4 : 3})`, 'bad');
      return;
    }
    if (b.iFlag) { b.phase = 'ocs'; b.go = true; note(b, s, 'I bayrağı · uçlardan dolaş', 'bad', 3.5); return; }
    b.phase = overLine(b, s.wind) ? 'ocs' : 'race'; if (b.phase === 'ocs') ocs(b, s);
  }
  // I bayrağında dolaşma rotası: hattın üstündeyken yakın ucun dışına, uzantıyı geçince rüzgaraltına
  function roundEndsTarget(b, w) {
    const u = R.lineParam(LINE, b), p = LINE.pin, q = LINE.boat, L = Math.hypot(q.x - p.x, q.y - p.y);
    const dx = (q.x - p.x) / L, dy = (q.y - p.y) / L, n = lineN(), pinEnd = u < 0.5;
    const e = pinEnd ? p : q, o = pinEnd ? -1 : 1, out = pinEnd ? u < -0.12 : u > 1.12;
    if (lineSide(b) === -1) {
      if (out) return w + 180;
      return bearing(b, { x: e.x + dx * o * 60 - n.x * 30, y: e.y + dy * o * 60 - n.y * 30 });
    }
    return bearing(b, { x: e.x + dx * o * 70 - n.x * 40, y: e.y + dy * o * 70 - n.y * 40 });   // içeride kaldıysa: önce uzantının üstüne çık
  }
  const finishNo = (b, s) => (b.dsq ? 900 + (s.dsqN = (s.dsqN || 0) + 1) : ++s.finished);
  const finNote = b => (b.dsq ? `Bitirdi · ${b.dsq}, sayılmaz` : `${b.finish}. bitirdi`);

  // ---------- Bir adım ----------
  function step(s) {
    if (s.course) setCourse(s.course);                      // parkur bu yarışınki (değişmediyse işlem yok)
    setBoat(s.boat || BOAT_DEFAULT);                         // tekne sınıfı / rüzgar hızı / hızlanma anı
    if (s.plan) runPlan(s);                                  // görevin yarış akışı: rüzgar dönüşleri, inen sağanaklar
    // b.remote: online yarışta başka cihazdan sürülen tekne (js/online.js). Konumu ve evresi ağdan gelir: burada hareket
    // ettirilmez, evresi değişmez; yalnız öbür teknelerin kaçınma, gölge ve temas hesabında yer alır.
    const all = s.boats.filter(b => !b.gone), w = s.wind, t = s.t, active = all.filter(b => !b.remote);
    orientObs(w);
    const racing = b => b.phase === 'race' || b.phase === 'ocs' || b.phase === 'round';
    // şamandırayı dönen tekne çember üstünde döner: başkaları onun yolunu düz değil, dönüşün kirişi boyunca tahmin eder
    const predH = b => b.phase === 'round' ? b.h - (b.rDir || 1) * Math.min(60, b.v / R_ROUND * 0.5 / E.DEG) : b.h;
    const snap = all.filter(b => b.phase !== 'done').map(b => ({ ref: b, x: b.x, y: b.y, h: predH(b), v: b.v }));
    const rulesOn = t >= s.startAt + 0.5;
    signals(s, t);

    for (const b of active) {
      const remain = s.startAt - t;
      b.inGust = gustAt(s.gusts, b, w);
      const sh = b.hand ? { k: b.shadow || 0, by: b.shadowBy ? { id: b.shadowBy } : null }   // elle sürülen: gölge drive()'da (bekleyenler dahil)
        : b.phase === 'race' || b.phase === 'round' || b.phase === 'ocs' ? shadowAt(b, snap, w) : { k: 0, by: null };   // pis rüzgar seyreden tekneyi hep yavaşlatır (OCS dönüşü dahil; start öncesi bekleme ve ceza turu hariç)
      if (b.mine && sh.k > 0.25 && !(b.shadow > 0.25) && t > s.startAt) log(s, `${b.id} pis rüzgarda kaldı (${sh.by.id} numaranın rüzgar gölgesi), yavaşladı`, 'bad', 'golge' + b.id);
      b.shadow = sh.k; b.shadowBy = sh.by ? sh.by.id : null;
      if (multi()) zoneUpd(b, t);
      if (b.hand) { handPhase(b, s, t, w, remain); continue; }   // elle sürülen tekne: dümen/iskota kullanıcıda (drive), yalnız evre geçişleri
      // start etmiş ama (ceza turu, kaçınma) hattın altına geri düşmüş otomatik tekne: hattı yeniden arar (yoksa hakem botunun dibinde dönüp duruyordu)
      if (b.phase === 'race' && b.started && !(b.leg > 0) && t > s.startAt + 1 && lineSide(b) === 1 && distToLine(b, w) > 12) b.started = false;
      let target = b.h, speedK = 1, holding = false, turnDir = 0, creepV = null;

      if (b.phase === 'wait') {
        // Hızlanma anı (kullanıcı seçer, ör. 30 sn kala): o ana kadar yelken boş bekler, son 4 dk.da hızlanma
        // noktasına (o sürede alınacak yol kadar geride) yavaşça sokulur; anı gelince yelkeni doldurup hızlanır.
        // Çok gerideki tekne (2. sıra) yetişmek için daha erken doldurmak zorunda kalır.
        // bu kontrada hattı tutmuyorsa (ör. hattın çok yanında / altında) ve öbür kontra tutuyorsa kontra değiştir:
        // gerçek zamanlı uzun geri sayımda yelkeni boş bekleyip start'ı kaçırmasın
        if (!b.go && !b.manual && approachHeading(b, w) == null) { const ot = b.tack === 'starboard' ? 'port' : 'starboard'; if (approachHeading({ ...b, tack: ot }, w) != null && t - b.lastTack > 3) { b.tack = ot; b.lastTack = t; } }
        const hA = approachHeading(b, w), tGo = Math.min(BOAT.accelAt / CLOCK_SCALE, timeToCover(160)), dr = driftOf(s, b);   // en çok ~3 boy geriden hızlanır (sıkıştırılmış parkurda tekneler alanın altına kaçmasın)
        const d0 = hA == null ? 0 : distToLine(b, hA), dGo = Math.max(4, accelDist(tGo) - dr * tGo);
        const outside = hA == null || (b.x < 60 && E.fwd(hA).x < 0) || (b.x > WORLD.w - 60 && E.fwd(hA).x > 0);
        if (!b.go && !outside) {
          const need = timeToCover(d0 + dr * timeToCover(d0) * 1.2) + 0.1;
          const late = remain <= need && d0 - dGo > BASE * 0.3 * Math.max(0, remain - tGo);   // sokularak yetişemez
          if (remain <= tGo || late) { b.go = true; if (b.mine && remain > 0) log(s, `${b.id} yelkeni doldurdu, hızlanıyor (start'a ${Math.round(remain * CLOCK_SCALE)} sn)`, '', 'hizlan' + b.id); }
        }
        if (outside) b.go = false;                       // hattı tutmuyor ya da kenara gidiyor: bekle
        if (b.go) target = hA;
        else if (!outside && remain - tGo <= CREEP_T) {
          target = hA;                                    // yelken yarı boş, hızlanma noktasına sokul; varınca rotada bekle
          creepV = clamp((d0 - dGo) / Math.max(0.15, remain - tGo), 0, BASE * 0.3) + dr;   // akıntıyı tam karşıla (uzun geri sayımda geriye kaymasın)
        } else { target = w + (b.tack === 'starboard' ? -25 : 25); holding = true; }
        if (s.life && holding) target += lifeOf(b).amp * Math.sin(t * CLOCK_SCALE * 6.283 / lifeOf(b).per + lifeOf(b).ph);   // yelken çırpar, burun oynar
        if (remain <= 0) startPhase(b, s);
      }
      if (b.phase === 'race') {
        const routing = !b.manual && b.started && b.route && b.routeIdx < b.route.length;
        const offwind = b.started && (b.leg || 0) > 0 && !legOf(b).up;   // apaz / pupa ayağı: tramola kararı yok, rota aşağıda
        let wt = routing || b.manual || offwind ? b.tack : wantedTack(b, s, w);   // manuel: tramolayı yalnız sen atarsın
        // start hattını henüz uçların arasından geçmediyse: önce hattın içine yönel
        let lineAim = null;
        if (!b.started) {
          const u0 = R.lineParam(LINE, b), u = clamp(u0, 0.12, 0.88);
          // gerçekten uçların dışında (pin'in solu / hakem botunun sağı): hattın içindeki bir noktaya yönel.
          // Manuelde uca yakın ama içerideyse düz devam eder (otomatikte pin'e sıkışmasın diye %11 pay)
          const edgeU = b.manual ? 0.02 : 0.11;
          if (u0 < edgeU || u0 > 1 - edgeU) {
            const P = { x: LINE.pin.x + (LINE.boat.x - LINE.pin.x) * u, y: LINE.pin.y + (LINE.boat.y - LINE.pin.y) * u - 30 };
            lineAim = { brg: bearing(b, P), rel: E.norm180(bearing(b, P) - w) };
            wt = lineAim.rel > 15 ? 'port' : lineAim.rel < -15 ? 'starboard' : b.tack;   // ölü bölgede gidip gelmesin
            if (b.manual) {                                 // manuel: kendisi dönmez, yalnız uyarır
              if (wt !== b.tack) { wt = b.tack; if (Math.abs(lineAim.rel) < 45 || (lineAim.rel > 0) !== (b.tack === 'port')) lineAim = null; if (t - (b.warnAt || -9) > 4) { b.warnAt = t; note(b, s, 'Hattın dışındasın: tramola at', 'bad', 3); } }
            }
          } else wt = b.tack;                              // uçların arasında: düz devam, hattı geç
        }
        const edge = b.manual ? b.x < -MAN_MARGIN + 40 || b.x > WORLD.w + MAN_MARGIN - 40 : b.x < 40 || b.x > WORLD.w - 40;
        if (b.manual) {                                    // yalnız parkurdan çıkmasın (ve bunu söyler)
          // tramolayı yalnız sen atarsın: parkurun yan kenarını geçebilir, ancak çok uzaklaşırsa (MAN_MARGIN) zorunlu döner
          const L = -MAN_MARGIN, Rr = WORLD.w + MAN_MARGIN;
          wt = (b.x < L + 25 && b.tack === 'starboard') ? 'port' : (b.x > Rr - 25 && b.tack === 'port') ? 'starboard' : b.tack;
          if (wt !== b.tack) { note(b, s, 'Çok uzaklaştın: zorunlu tramola', 'bad', 3); log(s, `${b.id}: parkurdan çok uzaklaştı, zorunlu tramola`); }
          else if ((b.x < 0 && b.tack === 'starboard') || (b.x > WORLD.w && b.tack === 'port')) { if (t - (b.warnAt || -9) > 6) { b.warnAt = t; note(b, s, 'Parkurun dışına çıkıyorsun: tramola?', '', 2.5); } }
        }
        // şamandıranın dibinde tramola yok (dönüşten hemen sonra tekne şamandıranın üstünden dönüyordu): önce uzaklaş
        const mkClose = b.started && markNear(b) < 70;
        if (wt !== b.tack && t - b.lastTack > MIN_TACK_GAP && (t > s.startAt + 3 || edge) && (!mkClose || edge)) {
          // K13 bilinci: tramoladan sonra biriyle çakışacaksa bekle
          const nh = E.tackHeading(w, wt), others = snap.filter(o => o.ref !== b);
          const relWp = E.norm180(bearing(b, aimOf(b, w)) - w);
          const LA = layAngle(s, b), must = (b.tack === 'starboard' && relWp >= LA + 1) || (b.tack === 'port' && relWp <= -LA - 1) || b.x < 70 || b.x > WORLD.w - 70;
          let m = 1e9;
          for (const o of others) { const c = closest(b, nh, 30, o, 4, true); if (c.d < 220) m = Math.min(m, c.dmin); }
          // eskiden 9 sn bekleyince her koşulda atıyordu: K13 cezalarının çoğu buradan geliyordu. Artık uzun beklemede de en az ~1.5 boy açıklık ister
          const waited = t - Math.max(b.lastTack, s.startAt);
          const need = b.started ? (must ? 28 : 34) : (must ? 22 : 26);   // start'a dönen / hattı arayan tekne eskisi gibi
          if (m > need || edge || (waited > 9 && (m > 24 || !b.started)) || waited > 25) doTack(b, s, '');
        }
        const wp = aimOf(b, w), dWp = Math.hypot(wp.x - b.x, wp.y - b.y);
        const brg = bearing(b, wp), rel = E.norm180(brg - w);
        target = E.tackHeading(w, b.tack);
        if (offwind && !routing) target = offwindTarget(b, w, t, dWp, brg, rel);
        // şamandırayı tutuyorsa doğrudan geçiş noktasına (orsa açısından dar değilse)
        if (lineAim) { if (Math.abs(lineAim.rel) >= 45) { target = lineAim.brg; b.tack = lineAim.rel > 0 ? 'port' : 'starboard'; } }
        else if (!b.started || (offwind && !routing)) { /* hattın içinde: orsa rotasında devam; apaz/pupa: yukarıda */ }
        else if ((b.tack === 'starboard' && rel <= -layAngle(s, b)) || (b.tack === 'port' && rel >= layAngle(s, b))) target = brg;
        else if (!lineAim && Math.abs(rel) >= 55 && (!b.manual || (rel > 0) === (b.tack === 'port'))) { target = brg; b.tack = rel > 0 ? 'port' : 'starboard'; }   // şamandıra rüzgarüstünde değil (aşmış): doğrudan git
        if (routing) target = followRoute(b, s, w, t, snap.filter(o => o.ref !== b));
        // dönüşe başla: giriş noktasına geldi ya da şamandıranın rüzgarüstü tarafında, çembere yakın.
        // Şamandıranın altından (rüzgaraltı yarısından) dönüşe başlanmaz.
        const dM = Math.hypot(b.x - MARK.x, b.y - MARK.y), phi = markAngle(b, w), lgR = legOf(b);
        if (!b.started || (b.route && b.routeIdx < b.route.length)) { /* henüz değil */ }
        else if ((b.leg || 0) === 0) {
          if (dWp < 20 || (phi > -10 && phi < 110 && dM < R_ROUND + 26) || (phi > -95 && phi < 95 && dM < 160 && dot({ x: b.x - MARK.x, y: b.y - MARK.y }, E.fwd(w)) > 30)) startRound(b, MARK, w, t);
        } else if (lgR.k !== 'fin') {
          // 2 ve kapı: giriş noktasına geldi, şamandıranın hizasına vardı ya da az geçti
          const m = lgR.k === 'gate' ? gateMark(b) : lgR.m, inB = legIn(lgR), fi = E.fwd(inB);
          const dMk = Math.hypot(b.x - m.x, b.y - m.y), al = dot({ x: b.x - m.x, y: b.y - m.y }, fi);
          if (dWp < 22 || (al > -15 && dMk < R_ROUND + 30) || (dMk < 160 && al > 30)) startRound(b, m, w, t);
        }
      }
      if (b.phase === 'round' && multi()) {
        // çember teğeti (iskeleden dönüşte şamandıra solda, sancaktan sağda) + yarıçap düzeltmesi
        const m = markByNo(b.rMk), dir = b.rDir || 1, dM = Math.hypot(b.x - m.x, b.y - m.y), th = bearing(m, b);
        target = th - dir * 90 - dir * clamp((dM - R_ROUND) * 1.4, -45, 45);
        // dönüş biter: rota çıkış yönüne geldi VE şamandıra artık burnun önünde değil (eskiden yalnız rota bakılıyordu:
        // tekne şamandıranın dibindeyken çıkış rotasına dönüp şamandıranın üstüne gidiyordu, kullanıcı 2026-11-16)
        const fb = E.fwd(b.h), al = (m.x - b.x) * fb.x + (m.y - b.y) * fb.y, lat = Math.abs((m.x - b.x) * fb.y - (m.y - b.y) * fb.x);
        if (((b.rTurn || 0) >= (b.rNeed || 0) - 12 && (al < -4 || lat > HULLC.r + 16)) || t - b.roundAt > 12) legDone(b, s, t, w);
      } else if (b.phase === 'round') {
        // çember teğeti (şamandıra solda) + yarıçap düzeltmesi
        const dM = Math.hypot(b.x - MARK.x, b.y - MARK.y), th = bearing(MARK, b);
        target = th - 90 - clamp((dM - R_ROUND) * 1.4, -45, 45);
        if ((markAngle(b, w) < -100 || t - b.roundAt > 8) && b.penaltyAt != null) {
          // cezası bekliyorsa bitirmiş sayılmaz: şamandıradan uzaklaşıp iki turu atar, sonra bitirir
          b.phase = 'penalty'; b.penWait = true; b.penTurn = 0; b.penaltyAt = null; b.man = null; b.penFinish = true;
          note(b, s, 'Önce cezasını atmalı', 'bad', 2.5);
        } else if (markAngle(b, w) < -100 || t - b.roundAt > 8) {
          b.phase = 'done'; b.finish = finishNo(b, s); b.finishT = t - s.startAt; b.doneAt = t;
          note(b, s, finNote(b), b.dsq ? 'bad' : 'good', 3);
          log(s, b.dsq ? `${b.id} şamandırayı döndü ama ${b.dsq} (diskalifiye), sıraya girmez` : `${b.id} şamandırayı ${b.finish}. sırada döndü`, b.dsq ? '' : 'good');
        }
      }
      if (b.phase === 'done') {
        target = w + 180 + 25; turnDir = 0;
        if (t - b.doneAt > 5) b.gone = true;
      }
      // ceza turu şamandıradan ve hattan uzakta atılır (K44.2: "diğer teknelerden ve şamandıradan uzaklaşıp")
      if (b.phase === 'race' && b.started && b.penaltyAt != null && t >= b.penaltyAt &&
          markNear(b) > 140 && ((b.leg || 0) > 0 || (lineSide(b) === -1 && distToLine(b, w) > 40))) {
        // K44.2: önce diğer teknelerden uzaklaş, sonra dön. Yön: teknenin gitmek istediği (avantajlı) taraf;
        // o taraf kalabalıksa öbür taraf. Hafif apaz (rüzgara ~100°) ile yana açılır.
        const pref = b.manual ? b.tack : wantedTack(b, s, w), others = snap.filter(o => o.ref !== b);
        const cand = ['starboard', 'port'].map(tk => {
          const h = w + (tk === 'starboard' ? -100 : 100); let m = 1e9;
          for (const o of others) { const c = closest(b, h, 40, o, 3, true); if (c.d < 260) m = Math.min(m, c.dmin); }
          const edgeBad = (tk === 'starboard' && b.x < 140) || (tk === 'port' && b.x > WORLD.w - 140);
          return { tk, h, score: Math.min(m, 120) + (tk === pref ? 45 : 0) - (edgeBad ? 200 : 0) };
        }).sort((a, c) => c.score - a.score)[0];
        b.phase = 'penalty'; b.penWait = true; b.penAway = { h: cand.h, t0: t }; b.penTurn = 0; b.penaltyAt = null; b.man = null;
        note(b, s, `Ceza için ${cand.tk === 'starboard' ? 'sola' : 'sağa'} açılıyor`, 'bad', 2.5);
        log(s, `${b.id} ceza turu için diğer teknelerden ${cand.tk === 'starboard' ? 'sola' : 'sağa'} uzaklaşıyor (K44.2)`, 'bad');
      }
      if (b.phase === 'penalty' && b.penWait && b.penAway) {
        target = b.penAway.h;
        let near = 1e9; for (const o of snap) if (o.ref !== b) near = Math.min(near, Math.hypot(o.x - b.x, o.y - b.y));
        const dt0 = t - b.penAway.t0, atEdge = b.x < 50 || b.x > WORLD.w - 50 || lineSide(b) !== -1 && distToLine(b, w) < 30;
        if ((near > 85 && dt0 > 1.2) || dt0 > 5 || atEdge) { b.penWait = false; b.penAway = null; b.penTurn = 0; log(s, `${b.id} iki tur ceza atıyor (K${b.penaltyRule})`, 'bad'); }
      } else if (b.phase === 'penalty' && b.penWait) {
        target = w + 180 + 25;                                              // şamandıradan uzaklaş
        if (markNear(b) > 110) { b.penWait = false; b.penTurn = 0; log(s, `${b.id} iki tur ceza atıyor (K${b.penaltyRule})`, 'bad'); }
      } else if (b.phase === 'penalty') {
        target = b.h - 170; turnDir = -1; speedK = 0.55;
        if (b.penTurn >= 720 && b.penFinish) {
          b.penFinish = false; b.phase = 'done'; b.finish = finishNo(b, s); b.finishT = t - s.startAt; b.doneAt = t;
          note(b, s, `Ceza tamam · ${finNote(b)}`, 'good', 3);
          log(s, `${b.id} cezasını tamamladı, ${b.dsq ? b.dsq + ' (sayılmaz)' : b.finish + '. sırada bitirdi'}`, 'good');
        } else if (b.penTurn >= 720) { b.phase = 'race'; note(b, s, 'Ceza tamam, yarışa dönüyor', 'good', 2); log(s, `${b.id} cezasını tamamladı`, 'good'); }
      }
      if (b.phase === 'ocs') speedK *= OCS_SLOW;                          // erken çıkan yavaş döner (elle sürülenle aynı)
      if (b.phase === 'ocs' && b.iFlag) target = roundEndsTarget(b, w);   // I bayrağı: uçların dışından dolaş
      else if (b.phase === 'ocs') {
        target = w + 180;
        if (lineSide(b) === 1 && clearOfLine(b, w)) { b.phase = 'race'; b.started = false; note(b, s, b.outside ? 'Geri döndü, şimdi hattın içinden' : 'Geri döndü, şimdi start', '', 2); }
      }

      // akıntı: hedef yöne yere göre gidebilmek için burnu akıntıya karşı tut (orsa açısından dar olmadan)
      if ((b.phase === 'race' || b.phase === 'round' || b.phase === 'ocs') && b.started !== undefined) {
        const D = driftOf(s, b);
        if (D > 0) {
          const r0 = E.norm180(target - w), h2 = crabTo(target, w, D, b.v), r2 = E.norm180(h2 - w);
          target = Math.abs(r0) < 44 ? target : (Math.abs(r2) < 44 ? w + Math.sign(r0) * 44 : h2);
        }
      }
      // kurallar: yol vermesi gereken tekne, temas riskini en iyi azaltan rotayı seçer
      if (rulesOn && (b.phase === 'race' || b.phase === 'ocs') && b.ignoresRules) b.man = null;   // kural bilmeyen: yol vermez, kaçmaz
      else if (rulesOn && (b.phase === 'race' || b.phase === 'ocs')) {
        const others = snap.filter(o => o.ref !== b);
        const g = giveWay(b, others, w, t, true);
        // hak sahibi temastan kaçmak zorunda kaldıysa ve karşıdaki yol vermiyorsa: protesto
        if (g && g.rule === 14) {
          const ob = g.O.ref, r2 = classify(ob, b, w, t);
          if (r2 && !classify(b, ob, w, t) && t - b.lastTack > 2.5 && (ob.ignoresRules || (g.dmin < 14 && g.tc < 1 && (r2 === 13 || t - ob.lastTack < 2.5)))) protest(s, ob, b, r2, 'hak sahibi rotasını değiştirmek zorunda kaldı');
        }
        if (g) {
          if (t >= (b.reEval || 0) || !b.man) {
            const ch = chooseEscape(b, others, w, target, t, g);
            b.reEval = t + 0.3;
            if (ch.kind === 'tack') { doTack(b, s, ''); b.man = 'tack'; b.escH = null; }
            else { b.man = ch.kind; b.escH = ch.off; b.escSpeed = ch.speed; }
            if (ch.kind !== 'hold') {
              const txt = ruleText(g.rule, ch.kind, g.mine);
              if (b.lastRuleWith !== g.O.ref.id || t - (b.lastRuleT || -9) > 4) {
                if (g.rule !== 14) log(s, `${b.id} yol verdi → ${g.O.ref.id} · ${txt}`, 'rule', b.id + '>' + g.O.ref.id);
              }
              b.lastRuleWith = g.O.ref.id; b.lastRuleT = t;
              note(b, s, (g.rule === 14 ? '' : 'Yol veriyor · ') + txt, 'rule', 2);
            }
          }
          b.manUntil = t + 0.8;
        } else if (b.man && t > b.manUntil) { b.man = null; b.escH = null; }
        if (b.man && b.man !== 'tack' && b.escH != null) { target = target + b.escH; speedK = b.escSpeed; }
      } else b.man = null;

      // engel kaçınma (pin, hakem botu, şamandıra): hedef rota engelin güvenlik çemberine çarpıyorsa çembere
      // teğet rota. Kaçış ve dönüş süreklidir: tekne engelin yanından tek, temiz bir yayla geçer (titreme yok).
      let avoiding = 0;                                     // kaçarken dönüş hızı (derece/sn)
      if (b.phase !== 'round' && turnDir >= 0) {
        const markOn = b.phase !== 'done' && !(b.phase === 'penalty' && b.penFinish && !b.penWait);
        const into = (hh, lim) => Math.abs(E.norm180(hh - w)) < lim;
        const st = E.steerAround(b.x, b.y, target, markOn ? AVOID_OBS : LINE_OBS, b.v, { maxTurn: o => o.isMark || o.finEnd ? 0 : 90,   // pin/hakem botunda en çok 90° sapma (eski davranışa yakın)

          ok: b.phase === 'wait' ? null : (hh, o) => o.isMark || o.finEnd || !into(hh, 35),   // rüzgarın içine kaçılmaz (şamandırada tramola kuralı var)
          side: (o, def, hL, hR) => {
            const ks = o.isMark || o.finEnd ? keepSide(b, o) : 0;
            if (ks) return ks;                                   // gidilen şamandıra dönüş yönünde kalsın (1: iskelede/solda), finişte uçların arasından
            let sd = def;
            // kaçış rüzgara doğru (yelken boşa) götürecekse öbür taraftan, bordalayarak dolaş
            if (b.phase !== 'wait' && (b.started ? into(sd > 0 ? hR : hL, 38) : true) && into(b.h + sd * 20, 38)) sd = -sd;
            // start etmemiş tekne pin'i hattın içinden (pin solunda kalacak şekilde) geçmeye çalışır
            if (o === LINE_OBS[0] && !b.started && Math.hypot(b.x - LINE.pin.x, b.y - LINE.pin.y) < 90 && !into(b.h + 20, 32)) sd = 1;
            return sd;
          }
        });
        if (st) {
          // şamandırayı tutamıyor (sağa kaçış rüzgarın içine sokuyor): rüzgarda kalmak yerine hemen tramola
          // finiş ucunu tutamıyor (hakem botunu sancakta, şamandırayı iskelede rüzgarın içine dönmeden geçemiyor): tramola
          const finStuck = st.o.finEnd && legOf(b).k === 'fin' && b.phase === 'race' && !b.manual && t - b.lastTack > 2 &&
            ((st.o.finEnd > 0 && b.tack === 'starboard' && into(b.h + 25, 40)) || (st.o.finEnd < 0 && b.tack === 'port' && into(b.h - 25, 40))) &&
            !snap.some(o => o.ref !== b && Math.hypot(o.x - b.x, o.y - b.y) < 60);   // yanında tekne varken tramola atmaz (K13)
          if (finStuck) doTack(b, s, 'Finişi tutmuyor, tramola');
          else if (st.o.mk === MARK && (b.leg || 0) === 0 && b.phase === 'race' && b.started && !b.manual && b.tack === 'starboard' && into(b.h + 25, 40) && t - b.lastTack > 2) doTack(b, s, 'Tutmuyor, tramola');
          else { target = st.h; avoiding = st.o.isMark ? 320 : 160; }
        }
      }
      // takılma kaçışı: rüzgarda kalıp art arda tramola atan (akıntı şamandıraya bastırıyor) tekne birkaç sn pupaya düşüp açılır
      if (b.escUntil > t && b.phase === 'race') target = w + 180;
      // dönüş
      let diff = E.norm180(target - b.h);
      if (turnDir < 0 && diff > 0) diff -= 360;          // yalnızca sola dön
      const rate = (b.phase === 'round' ? 130 : b.phase === 'penalty' ? 150 : avoiding || TURN_RATE) * DT;
      const dh = clamp(diff, -rate, rate); b.h = E.norm360(b.h + dh);
      if (b.phase === 'round' && b.rDir) b.rTurn = (b.rTurn || 0) - dh * b.rDir;   // dönüş yönünde dönülen açı
      if (b.phase === 'penalty' && !b.penWait) b.penTurn += Math.abs(dh);
      // rüzgarın içinde kaldı (şamandıranın altında, akıntı itiyor): tramola atıp çık
      if (b.phase === 'race' && b.started && !b.manual && Math.abs(E.norm180(b.h - w)) < 30 && b.v < 15 && t - b.lastTack > 4) {
        if (!b.stallAt) b.stallAt = t; else if (t - b.stallAt > 1.5) {
          doTack(b, s, 'Rüzgarda kaldı, tramola'); b.stallAt = 0;
          b.stallN = t - (b.stallT || -99) < 15 ? (b.stallN || 0) + 1 : 1; b.stallT = t;
          if (b.stallN >= 3) { b.escUntil = t + 3; b.stallN = 0; note(b, s, 'Takıldı: pupaya düşüp açılıyor', '', 2); }
        }
      } else b.stallAt = 0;
      // hız
      const twa = Math.abs(E.norm180(b.h - w));
      let vt = holding ? 0 : creepV != null ? creepV : E.speedFor(twa, BASE) * speedK;   // beklerken yerinde durmaya çalışır (akıntıya karşı az yelken)
      const tau = b.phase === 'wait' ? TAU_START : TAU;
      // sinyalden önce hatta varacaksa yavaşla (burnu hattın altında kalsın): şu anki hızdan tau ile vt'ye
      // yaklaşırken kalan sürede alınan yol hattaki mesafeyi aşmasın
      if (b.phase === 'wait' && b.go && remain > 0) {
        const k = 1 - Math.exp(-remain / tau), den = remain - tau * k;
        if (den > 0.01) vt = Math.min(vt, Math.max(0, (distToLine(b, b.h) - BOW - 2 - b.v * tau * k) / den + driftOf(s, b) * 0.9));   // burun (merkezden BOW px önde) hatta
      }
      // start öncesi (kurallar henüz yok): öndeki teknenin kıçına girme, arkasında kal (K12 bilinci)
      if (b.phase === 'wait' && !holding) {
        const f = E.fwd(b.h);
        for (const o of active) {
          if (o === b || o.gone) continue;
          const dx = o.x - b.x, dy = o.y - b.y, al = dx * f.x + dy * f.y, lat = Math.abs(dx * f.y - dy * f.x);
          if (al > 0 && al < 80 && lat < 26) vt = Math.min(vt, Math.max(driftOf(s, b) * 0.9, o.v * 0.9 + (al - 36) * 2));   // akıntıda yerinde kal
        }
      }
      if (b.phase === 'done') vt *= 0.8;
      if (!holding && creepV == null) {
        const sea = s.sea || SEA_DEFAULT, upw = twa < 75 ? 1 : 0.4;              // dalga ve yalpalama en çok orsada yavaşlatır
        vt *= (1 + GUST_GAIN * b.inGust) * (1 - SHADOW_LOSS * b.shadow) * (b.speedK || 1) * (1 - upw * ((SEA.waveLoss[sea.waves] || 0) + (SEA.boatLoss[b.drift || 0] || 0)));
        if (b.sheetOff && b.phase !== 'penalty') vt *= trimEff(b.sheetOff);   // senin teknen: iskota salınmış (yavaşlıyor)
      }   // teknenin kendi hızı (tekne/denizci farkı)
      b.v += (vt - b.v) * Math.min(1, DT / tau);
    }

    // hareket
    for (const b of active) {
      if (b.hand) continue;                                       // elle sürülen tekne drive() ile zaten ilerledi
      const f = E.fwd(b.h), k = b.phase === 'done' || b.phase === 'wait' ? 0 :   // start'tan önce akıntıyı tekne kendisi karşılar (uzun geri sayımda alan dışına sürüklenmesin)
        (b.phase === 'round' ? 0.3 : 1), dv = k ? driftVec(s, b, w) : { x: 0, y: 0 };   // dönüşte kısa süre: az kayar
      b.x += (f.x * b.v + dv.x * k) * DT; b.y += (f.y * b.v + dv.y * k) * DT;
      if (s.life && b.phase === 'wait' && !b.go && !b.manual) {   // beklerken yerinde kıpırdar: kısa kayma + toparlanma (ortalaması sıfır)
        const L = lifeOf(b), a = L.ph + s.t * CLOCK_SCALE * 6.283 / (L.per * 1.6), side = E.fwd(s.wind + 180 + (b.tack === 'starboard' ? 75 : -75));
        const m = 2.2 * Math.cos(a) / CLOCK_SCALE;       // px / sim sn (gerçek saniyede ~2 px)
        b.x += side.x * m * DT; b.y += side.y * m * DT;
        // yelken boş beklerken filo yavaşça rüzgaraltına ve pin'e kayar (geri sayım boyunca toplam ~1-1,6 boy):
        // hakem botu dibi giderek boşalır. Hattın dışındaki (hakem botunun yanında bekleyen) ve pin'e varmış tekne kaymaz
        const P = LINE.pin, Q = LINE.boat, lx = Q.x - P.x, ly = Q.y - P.y, ll = Math.hypot(lx, ly);
        const u = ((b.x - P.x) * lx + (b.y - P.y) * ly) / (ll * ll);
        if (u > 0.1 && u < 0.97 && (b.lwD || 0) < L.lwMax) {
          const lw = E.fwd(s.wind + 180), dx = -lx / ll + lw.x * 0.35, dy = -ly / ll + lw.y * 0.35, dl = Math.hypot(dx, dy);
          const v = L.lwMax / Math.max(10, s.startAt * 0.8) * (0.8 + L.lw * 0.3) * Math.min(1, (u - 0.1) / 0.08);   // geri sayımın ~%80inde toplam kaymaya varır
          b.x += dx / dl * v * DT; b.y += dy / dl * v * DT; b.lwD = (b.lwD || 0) + v * DT;
        }
      }
    }
    // temas: gövde biçimiyle (kapsül: baş-kıç doğrusu ±HULLC.half, yarıçap HULLC.r). Eskiden merkezler 26 px'e
    // itiliyordu: 50 px'lik teknelerde arkadaki teknenin başı öndekinin kıçının altına giriyordu (kullanıcı 2026-11-16).
    // Gövdeler değince (aralık < 2r) temas sayılır, sonra ayrılır. Net arkadaki tekne (K12) itmenin tamamını alır:
    // öndekini itemez, arkasında durur. Elle sürülen ve uzaktaki (online) tekne yerinden oynatılmaz.
    // bitirip parkurdan çıkan (done) tekne de kimsenin içinden geçmez: itmenin tamamını o alır, kural yok
    const live = all.filter(b => b.phase !== 'done' || !b.hand), TOUCH_AI = 2 * HULLC.r - 3, SOFT = 2 * HULLC.r + 6, reach = 2 * (HULLC.half + HULLC.r) + 2;
    const fixed = b => b.hand || b.remote;
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], c = live[j];
      if (Math.abs(c.x - a.x) > reach || Math.abs(c.y - a.y) > reach) continue;
      // elle sürülen tekne drive()'da gövdeye kadar gelip durur ve değdiğini işaretler (touch); onun çevresinde kişisel alan yok
      const hp = hullPair(a, c), fx = fixed(a) || fixed(c), touched = a.touch === c.id || c.touch === a.id;
      const TOUCH = fx ? 2 * HULLC.r + 0.5 : TOUCH_AI;
      if (!touched && hp.g >= (fx ? TOUCH : SOFT)) continue;
      const dn = (a.phase === 'done') + (c.phase === 'done'); if (dn === 2) continue;
      // ceza turunu atan tekne (K22.2 herkese yol verir) değerse yeni protesto yok: zaten cezasını atıyor; itmenin tamamını o alır
      const spin = x => x.phase === 'penalty' && !x.penWait;
      if (rulesOn && !dn && (hp.g < TOUCH || touched) && !spin(a) && !spin(c)) {
        const fresh = s.pairLog['temas' + a.id + c.id] == null || s.t - s.pairLog['temas' + a.id + c.id] >= 5;
        log(s, `Temas: ${a.id} – ${c.id}`, 'bad', 'temas' + a.id + c.id); note(a, s, 'Temas!', 'bad', 1.5); note(c, s, 'Temas!', 'bad', 1.5);
        if (fresh) {
          const ra = classify(a, c, w, t), rc = classify(c, a, w, t);
          if (ra) protest(s, a, c, ra, ra === 12 ? 'arkadan çarptı' : 'temas'); if (rc) protest(s, c, a, rc, rc === 12 ? 'arkadan çarptı' : 'temas');
          // hak sahibi de kaçınabilecekken kaçınmadıysa (kural bilmeyen tekne) o da ceza alır: K14
          // (arkadan çarpılan öndeki tekne kaçamaz: ona K14 yok)
          if (ra && ra !== 12 && c.ignoresRules) protest(s, c, a, 14, 'temastan kaçınmadı');
          if (rc && rc !== 12 && a.ignoresRules) protest(s, a, c, 14, 'temastan kaçınmadı');
        }
      }
      // gövdeler arasında birkaç px'lik kişisel alan: otomatik tekneler yavaşça açılır (değmeden yan yana gidebilir).
      // Binmişse (aralık < 2r) bir adımda ayrılır.
      if (fx && hp.g >= 2 * HULLC.r) continue;
      let wa = fixed(a) ? 0 : 1, wc = fixed(c) ? 0 : 1;
      if (wa && wc && dn) { if (a.phase === 'done') wc = 0; else wa = 0; }
      else if (wa && wc) { if (spin(a) !== spin(c)) { if (spin(a)) wc = 0; else wa = 0; } else if (R.clearAstern(a, c)) wc = 0; else if (R.clearAstern(c, a)) wa = 0; }
      if (!wa && !wc) continue;
      const push = hp.g < 2 * HULLC.r ? 2 * HULLC.r + 0.6 - hp.g : (SOFT - hp.g) * 0.5, ka = wa / (wa + wc), kc = wc / (wa + wc);
      a.x -= hp.nx * push * ka; a.y -= hp.ny * push * ka; c.x += hp.nx * push * kc; c.y += hp.ny * push * kc;
      if (hp.g < TOUCH) { if (wa && !wc) a.v = Math.min(a.v, Math.max(0, c.v * 0.9)); else if (wc && !wa) c.v = Math.min(c.v, Math.max(0, a.v * 0.9)); }
    }
    // ikinci geçiş: üç-dört teknenin sıkıştığı yerde bir itme öbür çifti yeniden bindirmiş olabilir (yalnız ayırma)
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], c = live[j];
      if (Math.abs(c.x - a.x) > reach || Math.abs(c.y - a.y) > reach) continue;
      if (a.phase === 'done' && c.phase === 'done') continue;
      const hp = hullPair(a, c); if (hp.g >= 2 * HULLC.r) continue;
      let wa = fixed(a) ? 0 : 1, wc = fixed(c) ? 0 : 1; if (wa && wc && (a.phase === 'done') !== (c.phase === 'done')) { if (a.phase === 'done') wc = 0; else wa = 0; } if (!wa && !wc) continue;
      const push = 2 * HULLC.r + 0.6 - hp.g, ka = wa / (wa + wc), kc = wc / (wa + wc);
      a.x -= hp.nx * push * ka; a.y -= hp.ny * push * ka; c.x += hp.nx * push * kc; c.y += hp.ny * push * kc;
    }
    for (const b of all) if (b.touch != null) b.touch = null;
    // şamandıra, pin, hakem botu, finiş uçları: otomatik tekne de gövdesiyle içlerine giremez (elle sürülen drive()'da itilir)
    for (const b of live) {
      if (fixed(b)) continue;
      for (const o of OBSTACLES) { const g = E.hullObstacleGap(o, b.x, b.y, b.h, HULLC.half); if (g < HULLC.r) obsOut(b, o, g); }
    }
    // start'tan önce hattı yalnız manuel (ya da elle sürülen) tekne geçebilir: diğerlerinin burnu hattın altında kalır
    if (t < s.startAt) for (const b of active) if (b.phase === 'wait' && !b.manual) keepBehindLine(b, w);
    // son dakika: hazırlık bayrağının yasaklı bölgesi (I: hattın/uzantılarının üstü; Z, U, Siyah: üçgen)
    const rem1 = remReal(s, t);
    if (rem1 <= 60 && rem1 > 0) for (const b of active) zoneCheck(s, b);
    // start hattı geçişleri (temas itmesi dahil, tüm hareketten sonra)
    for (const b of active) {
      const side = lineSide(b), was = b.prevSide == null ? side : b.prevSide;
      b.prevSide = side;
      if (b.iFlag && was === -1 && side === 1) {                // I bayrağı: bir ucun uzantısından aşağı geçti → dolaşma tamam
        const u = R.lineParam(LINE, b);
        if (u < 0 || u > 1) {
          b.iFlag = false; b.iDone = true;
          if (b.phase === 'ocs') { b.phase = t < s.startAt ? 'wait' : 'race'; b.started = false; b.outside = false; }
          note(b, s, 'Uçtan dolaştı · şimdi hattın içinden', 'good', 2.5);
          log(s, `${b.id} I bayrağı: ${u < 0 ? 'pin' : 'hakem botu'} ucunun uzantısından dolaştı, şimdi hattın içinden start edebilir`, 'good');
        }
      }
      if (!(was === 1 && side === -1)) continue;
      if (b.phase === 'wait' && t < s.startAt) { if (!b.dsq && !b.hand) ocs(b, s); continue; }   // elle sürülen: start'tan önce hattın üstü serbest, OCS start işaretinde bakılır
      if ((b.phase === 'race' || b.phase === 'wait' || b.phase === 'penalty') && !b.started) {
        if (b.dsq) { b.started = true; continue; }          // diskalifiye: start sayılmaz zaten, uçtan geçmesi fark etmez
        const u = R.lineParam(LINE, b);
        if (u >= -0.05 && u <= 1.05) b.started = true;    // gövde payı: merkez uca 20 px'e kadar dışarıda olabilir
        else {
          b.phase = 'ocs'; b.outside = true;
          note(b, s, 'Hattı uçların dışından geçti · start sayılmaz', 'bad', 3.5);
          log(s, `${b.id} start hattını uçların dışından geçti, geri dönüp hattın içinden geçmeli`, 'bad', 'dis' + b.id);
        }
      }
    }
    // finiş (trapez): son ayakta hattı uçların arasından rüzgaraltından rüzgarüstüne geçen bitirir
    if (multi()) for (const b of active) {
      if ((b.leg || 0) < CRS.legs.length - 1 || b.phase !== 'race') { b.prevFin = null; continue; }
      const sd = R.lineSide(FIN, b), was = b.prevFin == null ? sd : b.prevFin; b.prevFin = sd;
      if (was === 1 && sd === -1) { const u = R.lineParam(FIN, b); if (u >= -0.05 && u <= 1.05) finishBoat(b, s, t); }
    }
    s.t = +(t + DT).toFixed(4);
  }
  // Apaz / pupa ayağında rota: geniş açıda doğrudan; tam pupada (rüzgara 150°'den geniş) 160° ile kavançalı gider
  // (kutup: 120-165° tam hız, pupa %80 → 160° daha çabuk varır), öbür kontra hedefi tutunca kavança
  function offwindTarget(b, w, t, dA, brg, rel) {
    if (Math.abs(rel) < 50) return E.tackHeading(w, b.tack);                       // rüzgar çok döndü: orsa
    if (Math.abs(rel) < 150 || dA < 110) { b.tack = rel > 0 ? 'port' : 'starboard'; return brg; }
    // ayağın başında hedefe daha yakın giden kontrayla başla (kenara doğru uzun kavançasız gitmesin)
    if (b.gybeLeg !== (b.leg || 0)) { b.gybeLeg = b.leg || 0; b.tack = rel > 0 ? 'port' : 'starboard'; }
    const stb = b.tack === 'starboard';
    const edge = (b.x < 70 && E.fwd(w + (stb ? -160 : 160)).x < 0) || (b.x > WORLD.w - 70 && E.fwd(w + (stb ? -160 : 160)).x > 0);
    if (t - b.lastTack > 2 && (edge || (stb ? rel > 0 && rel <= 160 : rel < 0 && rel >= -160))) { b.tack = stb ? 'port' : 'starboard'; b.lastTack = t; }
    const fetch = b.tack === 'starboard' ? rel <= -150 && rel >= -160 : rel >= 150 && rel <= 160;
    return fetch ? brg : w + (b.tack === 'starboard' ? -160 : 160);
  }
  // Elle sürülen tekne (canlı elle sürme): hareketi drive() yapar; burada yalnız yarış evreleri ilerler.
  // Kullanıcı 2026-11-16: "otomatik hiçbir şey olmasın, her zaman kullanıcı kullanacak". Şamandırayı sen dönersin, ceza turunu
  // sen atarsın, finişi sen geçersin; burada yalnız fark edilir (dümen hiç elinden alınmaz).
  // Şamandıra dönüşü: şamandıradan geliş yönünde (ayağın ileri ucu) uzanan 12 boyluk ışını doğru yönde kesmek. Şamandıra iskelede
  // bırakılacaksa (dir +1) ışını sağından soluna, sancakta (−1) solundan sağına. Ters yönde kesmek (yanlış taraftan geçmek) −1 sayar:
  // geri dönüp doğru taraftan dolaşmak gerekir (ipin şamandıranın doğru yanından geçmesi, K28).
  const RAY = 12 * HULL;   // uzak dolaşan (layline'ı aşan) tekne de sayılsın
  function rayCross(b, m, inB) {
    const f = E.fwd(inB), r = E.fwd(inB + 90);
    const a0 = (b.hpx - m.x) * f.x + (b.hpy - m.y) * f.y, a1 = (b.x - m.x) * f.x + (b.y - m.y) * f.y;
    const s0 = (b.hpx - m.x) * r.x + (b.hpy - m.y) * r.y, s1 = (b.x - m.x) * r.x + (b.y - m.y) * r.y;
    if ((s0 > 0) === (s1 > 0) || s0 === s1) return 0;
    const k = s0 / (s0 - s1), al = a0 + (a1 - a0) * k;                     // kesişme noktası ışın üstünde mi (şamandıranın ötesinde, 12 boy içinde)
    if (al < 0 || al > RAY) return 0;
    return s0 > 0 ? 1 : -1;                                                 // +1: sağdan sola (iskeleden dönüş yönü)
  }
  function handRound(b, s, t, m) {
    const i = b.leg || 0, lg = legOf(b);
    if (lg.last) { finishBoat(b, s, t); return; }                           // yalnız orsa parkuru: şamandıra = bitiş
    b.leg = i + 1; b.rc = null; b.gateMk = lg.k === 'gate' ? m.no : null; b.zoneT = null; b.zoneLeg = null; b.sideDone = false;
    const n = (s.roundN && s.roundN[i] || 0) + 1; s.roundN = { ...(s.roundN || {}), [i]: n };
    b.rnd = { no: m.no, n, t };
    note(b, s, `Şamandıra ${m.no}: ${n}. sırada döndün`, 'good', 3);
    log(s, `${b.id} ${m.no} numaralı şamandırayı ${n}. sırada döndü`, b.mine ? 'good' : '');
  }
  function handPhase(b, s, t, w, remain) {
    if (b.phase === 'wait' && remain <= 0) startPhase(b, s);
    else if (b.phase === 'ocs' && !b.iFlag && lineSide(b) === 1 && clearOfLine(b, w)) { b.phase = 'race'; b.started = false; note(b, s, b.outside ? 'Geri döndü, şimdi hattın içinden' : 'Geri döndü, şimdi start', '', 2); }
    if (b.phase === 'round') { b.phase = 'race'; }                          // eski kayıt / otomatikten devralma: dönüş yarıda kaldıysa elle sürdür
    if (b.phase === 'penalty') { b.phase = 'race'; b.penaltyAt = b.penaltyAt != null ? b.penaltyAt : t; b.penFinish = false; }
    // ceza: iki tur (720°) aynı yöne, sen atarsın; yalnız sayılır (K44.2)
    if (b.penHand && b.penaltyAt == null) b.penHand = false;
    if (b.penaltyAt != null && t >= b.penaltyAt && b.phase !== 'done') {
      if (!b.penHand) {
        b.penHand = true; b.penAcc = 0; b.penH = b.h;
        note(b, s, 'Ceza: iki tur at (720°)', 'bad', 4);
        log(s, `${b.id} iki tur ceza atmalı (K${b.penaltyRule || ''}): dümenle aynı yöne iki tam tur`, 'bad');
      } else {
        const dh = E.norm180(b.h - b.penH); b.penH = b.h;
        const was = Math.floor(Math.abs(b.penAcc) / 360);
        b.penAcc += dh;
        const now = Math.floor(Math.abs(b.penAcc) / 360);
        if (Math.abs(b.penAcc) >= 710) {
          b.penaltyAt = null; b.penHand = false; b.penAcc = 0;
          note(b, s, 'Ceza tamam', 'good', 2.5); log(s, `${b.id} cezasını tamamladı (iki tur)`, 'good');
        } else if (now > was) note(b, s, '1. tur tamam · bir tur daha', 'bad', 2.5);
      }
    }
    // şamandıra dönüşü (sen dönersin; burada yalnız fark edilir)
    if (b.phase === 'race' && b.started && b.hpx != null && Math.abs(t - b.hpt - DT) < 1e-3) {   // bir önceki adım da elle (atlama yok)
      const lg = legOf(b);
      if (lg.k === 'mark' || lg.k === 'gate') {
        const inB = (b.leg || 0) === 0 ? bearing({ x: (LINE.pin.x + LINE.boat.x) / 2, y: (LINE.pin.y + LINE.boat.y) / 2 }, lg.m || MARK) : legIn(lg);
        for (const m of (lg.k === 'gate' ? lg.ms : [lg.m])) {
          const c = rayCross(b, m, inB); if (!c) continue;
          const rc = b.rc && b.rc.leg === (b.leg || 0) ? b.rc : (b.rc = { leg: b.leg || 0 });
          rc[m.no] = (rc[m.no] || 0) + c * (m.dir || 1);
          if (rc[m.no] >= 1) { handRound(b, s, t, m); break; }
          if (c * (m.dir || 1) < 0) {
            note(b, s, `Şamandıra ${m.no} yanlış taraftan: ${(m.dir || 1) > 0 ? 'iskelende (solunda)' : 'sancağında (sağında)'} kalmalı`, 'bad', 4);
            log(s, `${b.id} ${m.no} numaralı şamandırayı yanlış taraftan geçti: geri dönüp doğru taraftan dolaşmalı`, 'bad', 'yanlis' + b.id + m.no);
          }
        }
      }
    }
    b.hpx = b.x; b.hpy = b.y; b.hpt = t;
  }
  // Canlı elle sürme: önce senin teknen dümen/iskotayla bir adım (DT) ilerler, sonra yarışın geri kalanı bir adım.
  // Herkes aynı zamanda hareket eder (eskiden zaman donuyordu, teknen tek başına öne fırlıyordu).
  function handStep(s, b, inp, path) {
    const ev = drive(s, b, inp, DT);
    if (path) path.push(handRow(b));                            // kayıt için: sürüşten sonraki, adımdan önceki durum
    b.hand = true; step(s);
    return ev;
  }
  // Kayıttan tekrar: elle sürülen bölümde senin teknenin adım adım durumu (yol) uygulanır, diğerleri yeniden hesaplanır
  const HAND_KEYS = ['x', 'y', 'h', 'v', 'sheet'];
  const handRow = b => [...HAND_KEYS.map(k => +(+b[k] || 0).toFixed(2)), b.tack === 'port' ? 1 : 0, b.back ? 1 : 0, b.touch != null ? b.touch : 0];   // 8.: değdiği tekne (K12 vb. için)
  function runHand(s0, path) {
    const s = clone(s0), frames = [clone(s)], b = s.boats.find(o => o.mine);
    if (!b) return frames;
    b.manual = true;
    path.forEach((p, i) => {
      HAND_KEYS.forEach((k, j) => { b[k] = p[j]; });
      const tk = p[5] ? 'port' : 'starboard'; if (tk !== b.tack) { b.tack = tk; b.lastTack = s.t; }
      b.back = !!p[6]; b.touch = p[7] || null;
      b.drv = true; b.hand = true; step(s);
      if (Math.round(s.t / DT) % 2 === 0 || i === path.length - 1) frames.push(clone(s));
    });
    b.hand = false;
    return frames;
  }

  // Temas itmesi: üst üste binen tekneler ayrılır. Yan yana ise itme çoğunlukla teknenin kendi rotası boyunca
  // (geri tutulur) uygulanır, yana kayma yarıya iner: tekne yan yan (yengeç gibi) gitmesin.
  function nudge(b, px, py) {
    const f = E.fwd(b.h), al = px * f.x + py * f.y, lx = px - al * f.x, ly = py - al * f.y;
    b.x += al * f.x + lx * 0.5; b.y += al * f.y + ly * 0.5;   // yana yarısı (tamamen kaldırınca uçlarda kalabalık takılıyor: fuzz)
  }
  // Burnu (ve kıçı) hattın start tarafında tut: hat çizgisine dik uzaklık en az 2 px
  const BOW = 24;
  function keepBehindLine(b, w) {
    const p = LINE.pin, q = LINE.boat, lx = q.x - p.x, ly = q.y - p.y, L = Math.hypot(lx, ly), nx = -ly / L, ny = lx / L;   // n: start tarafı
    const sd = Math.min(...bodyPts(b, w).map(startDist));   // gövde, bumba ve yelkenin hiçbir yeri hattı geçmesin (K29.1)
    if (sd >= 2) return;
    if ((b.x - p.x) * nx + (b.y - p.y) * ny < -BOW) return;     // kurulumda hattın üstüne konmuş: OCS kalır
    b.x += nx * (2 - sd); b.y += ny * (2 - sd); b.v *= 0.5;
  }
  function ocs(b, s) {
    b.phase = 'ocs'; b.go = true;
    if (b.iFlag) return;                                     // I bayrağı: notu zoneCheck verdi, dolaşacak
    if (!b.ocsOnce) { b.ocsOnce = true; note(b, s, 'ERKEN · OCS – geri dön', 'bad', 3.5); log(s, `${b.id} erken çıktı (OCS), geri dönüyor`, 'bad'); }
  }

  // Sıralama anahtarı: bitirenler önce; yarışanlar şamandıraya kalan yol (rüzgar ekseninde)
  function standings(s) {
    const w = s.wind, wp = waypoint(w), up = E.fwd(w), right = E.fwd(w + 90);
    return s.boats.map(b => {
      let key, status;
      const zp = zPoints(s);
      if (b.finish && b.dsq) { key = 10000 + b.finish; status = `${b.dsq} · diskalifiye (bitirdi, sayılmaz)`; }
      else if (b.finish) { key = -1000 + b.finish; status = `${b.finish}. · ${fmt(b.finishT)}${b.penalties ? ' · ' + b.penalties + ' ceza' : ''}${b.zPen ? ` · Z: ${b.finish}+${zp} = ${b.finish + zp} puan` : ''}`; }
      else {
        const tz = multi(), i = tz ? Math.min(b.leg || 0, CRS.legs.length - 1) : 0, ap = tz ? aimOf(b, w) : wp;
        const along = Math.max(0, dot({ x: ap.x - b.x, y: ap.y - b.y }, up)), lat = Math.abs(dot({ x: b.x - ap.x, y: b.y - ap.y }, right));
        const cur = !tz || CRS.legs[i].up ? along + Math.max(0, lat - along) : Math.hypot(ap.x - b.x, ap.y - b.y);   // orsada rüzgar ekseninde
        key = cur + (tz ? restOf(i, w) : 0) + (b.phase === 'ocs' ? 400 : 0) + (b.dsq ? 10000 : 0);
        const to = tz ? (CRS.type === 'trapez' ? ['1', '2', 'kapı', 'finiş'][i] : CRS.legs[i].k === 'fin' ? 'finiş' : CRS.legs[i].m.no) + ' · ' : '';
        status = b.phase === 'wait' ? (s.t < s.startAt ? 'Bekliyor' : 'Yarışta') : b.phase === 'ocs' ? (b.iFlag ? 'I · uçlardan dolaşıyor' : 'OCS · geri dönüyor') : b.phase === 'round' ? (tz && b.rMk ? `${b.rMk} dönüyor` : 'Şamandırayı dönüyor') : b.phase === 'penalty' ? 'Ceza turu' : `${to}${(key % 10000 / HULL).toFixed(1)} boy kaldı`;
        if (b.dsq) status = `${b.dsq} · diskalifiye · ${status}`; else if (b.zPen) status += ' · Z %20 ceza';
      }
      return { b, key, status };
    }).sort((a, c) => a.key - c.key);
  }
  // trapez: i. ayaktan sonraki ayakların boyu (sıralamada kalan yol)
  function restOf(i, w) {
    const pts = CRS.type === 'taktik' ? [waypoint(w), ...CRS.legs.slice(1).map(lg => (lg.k === 'mark' ? entryOf(lg.m, lg.dir, legIn(lg)) : finMid()))]
      : [waypoint(w), entryOf(M2, 1, legIn(CRS.legs[1])), gateC(), finMid()];
    let d = 0; for (let j = i + 1; j < pts.length; j++) d += Math.hypot(pts[j].x - pts[j - 1].x, pts[j].y - pts[j - 1].y);
    return d;
  }
  const zPoints = s => Math.max(1, Math.round(0.2 * s.boats.length));   // Z: kayıtlı tekne sayısının %20'si (K44.3c)
  const fmt = t => `${Math.floor(t * CLOCK_SCALE / 60)}:${String(Math.floor(t * CLOCK_SCALE % 60)).padStart(2, '0')}`;

  // Durumun kopyası (geri sarma için)
  function clone(s) {
    return { ...s, sea: { ...(s.sea || SEA_DEFAULT) }, gusts: s.gusts.map(g => ({ ...g })), boats: s.boats.map(b => ({ ...b })), events: s.events.slice(), pairLog: { ...s.pairLog } };
  }

  // Yarışı bitene kadar ileri hesapla; her 0.1 s'de bir kare (durumun kopyası) döndürür
  const RACE_MAX = 300;   // start'tan sonra en çok bu kadar sim. sn hesaplanır (uzun parkur + güçlü akıntıda ~200)
  function runToEnd(s0, maxT) {
    const s = clone(s0), frames = [clone(s)];
    // sınır start'a göre: gerçek zamanlı 5 dk geri sayımda (ILCA, sert rüzgar) start ~200 sim. sn'ye düşer; eski sabit 200
    // sınırı yarışı start'ta / ortasında kesiyordu (ayar kombinasyonu testi buldu, 2026-11-13)
    maxT = maxT || (s.startAt || 0) + (s.course && (s.course.type === 'trapez' || s.course.type === 'taktik') ? RACE_MAX * 3 : RACE_MAX) * Math.max(1, ((s.course && s.course.markDist) || 950) / 1200);   // uzun parkur (40 boy) da sığsın   // trapez ~4 ayak
    while (s.t < maxT && !s.boats.every(b => b.finish || b.gone)) {
      step(s);
      if (Math.round(s.t / DT) % 2 === 0) frames.push(clone(s));
    }
    if (frames[frames.length - 1].t < s.t) frames.push(clone(s));
    return frames;
  }

  // ---------- Yarış sırasındaki işlemler ve kayıttan tekrar oynatma (arayüz ve node ortak) ----------
  // Her değişiklik yazılabilir bir "işlem" (op). Kayıtlı yarışı tekrar oynatırken aynı karede yeniden uygulanır;
  // hesap deterministik olduğu için yarış birebir aynı çıkar. (2026-11-13'e kadar sim.js'teydi.)
  const SEA_TXT = { current: ['yok', 'hafif', 'orta', 'güçlü'], waves: ['yok', 'küçük', 'büyük'] };
  // akıntının geldiği yön (pusula, 0 = ekranın üstü = şamandıra tarafı); null: rüzgarla aynı yönden
  const CURRENT_FROM = { 0: 'karşıdan', 45: 'sağ üstten', 90: 'sağdan', 135: 'sağ alttan', 180: 'arkadan', 225: 'sol alttan', 270: 'soldan', 315: 'sol üstten' };
  const currentFromTxt = v => (v == null ? 'rüzgarla aynı yönden (rüzgaraltına)' : (CURRENT_FROM[E.norm360(v)] || Math.round(E.norm360(v)) + '°\'den') + ' gelir');
  const GUST_BASE = { rx: 120, ry: 190 };
  const GUST_FX = {
    scale: (a, i, k) => { const g = a[i], f = Math.max(0.4, Math.min(2.5, (g.rx / GUST_BASE.rx) * k)); g.rx = GUST_BASE.rx * f; g.ry = GUST_BASE.ry * f; },
    reset: (a, i) => { a[i].rx = GUST_BASE.rx; a[i].ry = GUST_BASE.ry; },
    del: (a, i) => a.splice(i, 1)
  };
  const OPS = {
    wind: (r, o) => { r.wind = E.norm180(r.wind + o.d); r.events.push({ t: r.t, text: `Rüzgar ${o.d > 0 ? 'sağa' : 'sola'} döndü → ${Math.round(E.norm360(r.wind))}°`, kind: 'wind' }); },
    gustAdd: (r, o) => { r.gusts.push({ ...o.g }); r.events.push({ t: r.t, text: `${o.side === 'L' ? 'Sol' : 'Sağ'} tarafa sağanak geldi`, kind: 'wind' }); },
    gustClear: r => { r.gusts.length = 0; r.events.push({ t: r.t, text: 'Sağanak geçti', kind: 'wind' }); },
    gustMove: (r, o) => { if (r.gusts[o.i]) { Object.assign(r.gusts[o.i], o.pos); r.events.push({ t: r.t, text: 'Sağanak taşındı', kind: 'wind' }); } },
    gust: (r, o) => { if (r.gusts[o.i] && GUST_FX[o.fx]) { GUST_FX[o.fx](r.gusts, o.i, o.f); r.events.push({ t: r.t, text: o.text, kind: 'wind' }); } },
    sea: (r, o) => { r.sea = { ...(r.sea || SEA_DEFAULT), [o.key]: o.val }; r.events.push({ t: r.t, text: o.key === 'current' ? `Akıntı: ${SEA_TXT.current[o.val]}` : o.key === 'from' ? `Akıntı yönü: ${currentFromTxt(o.val)}` : `Dalga: ${SEA_TXT.waves[o.val]}`, kind: 'wind' }); },
    cmd: (r, o) => command(r, o.c, o.v, o.id)
  };
  const jcopy = o => JSON.parse(JSON.stringify(o));
  // elle sürülen bölümün kareleri + bitiş durumundan otomatik devam
  function spliceHand(frames, i, hf, end) {
    const rest = runToEnd(end), last = hf[hf.length - 1];
    return frames.slice(0, i).concat(hf, last && Math.abs(last.t - rest[0].t) < 1e-6 ? rest.slice(1) : rest);
  }
  // Kayıttaki kurulumu ve işlemleri sırayla uygula (tekrar oynatma). rec: { setup, ops }
  function replayRecord(rec) {
    if (rec.setup.boat) setBoat(rec.setup.boat);   // parkur türü yazılmamış eski kayıt orsada biter (newRace)
    let frames = runToEnd(newRace(jcopy(rec.setup.fleet), jcopy(rec.setup)));
    for (const op of rec.ops) {
      const i = Math.min(op.i, frames.length - 1);
      let base;
      if (op.k === 'hand') { frames = spliceHand(frames, i, runHand(frames[i], op.path || []), jcopy(op.end)); continue; }
      if (op.k === 'snap') base = jcopy(op.state);
      else if (OPS[op.k]) { base = clone(frames[i]); OPS[op.k](base, op); }
      else continue;
      frames = frames.slice(0, i).concat(runToEnd(base));
    }
    return frames;
  }

  global.SailSim = {
    OPS, GUST_FX, GUST_BASE, SEA_TXT, CURRENT_FROM, currentFromTxt, driftVec, replayRecord, spliceHand,
    runToEnd,
    courseFromTaktik, windAtBoat, DT, HULL, WORLD, LINE, MARK, M2, G3S, G3P, FIN, CRS, aimOf, legOf, BASE, CLASSES, BOAT_DEFAULT, WIND_KN, ACCEL_AT, PRE_SEC, VIS, setBoat, upwindKn, BOAT,
    get START_AT() { return START_AT; }, get CLOCK_SCALE() { return CLOCK_SCALE; }, MAN_MARGIN, bounds, PERSONAS, MINE_COLOR, OBSTACLES,
    hullGap, FLAG_RULE, normPlan, signalState, inTriangle, zPoints, SHADOW_LEN, SEA, SEA_DEFAULT, knots, drive, steer, helmTurn, idealSheet, trimEff, SHEET_MAX, SHEET_OFF_MAX, defaultFleet, frontU, handStep, runHand, handRow, setCourse, COURSE_DEFAULT, makeBoat, newRace, step, command, standings, clone, waypoint, gustAt, fmt, lineSide
  };
})(typeof window !== 'undefined' ? window : globalThis);
