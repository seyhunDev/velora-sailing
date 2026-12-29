/* Taktik oluştur: kullanıcının kendi sahnesi (taslak) → oynatılabilir senaryo.
   Taslak (doc): { id, title, text, wind, kn, marks:[{x,y,zone}], line:null|{pin:{x,y},boat:{x,y}},
                   boats:[{id, name, color, x, y, route:[{x,y}]}], updated }
   Rota noktaları motorda 'goto' segmentine çevrilir; rüzgara 45°'den yakın bir bacakta tek tramola noktası
   kendiliğinden eklenir (tekne orsada zikzak çizer). Rotası olmayan tekne yerinde bekler.
   Kayıt hesaba bağlı (js/user-data.js: cihazda '<ps.taktik.v1>@uid', bulutta sailUsers/{uid}/sailTactics); paylaşım bağlantısı taslağı adreste taşır (?t=...).
   Ana sayfa / oynatıcı: kayıtlı ve paylaşılan taktikler SCENARIOS'a 'Taktiklerim' kategorisiyle eklenir. */
(function (global) {
  const E = global.SailEngine;
  const KEY = 'ps.taktik.v1';
  const CAT = 'Taktiklerim';
  const BASE = 50;                       // taban hız (px/sn), senaryolarla aynı
  const COLORS = ['#e63946', '#2a9d8f', '#f4a261', '#4361ee', '#9b5de5', '#ffd166', '#06d6a0', '#ef476f', '#118ab2', '#fb8500', '#8338ec', '#adb5bd'];
  const LETTERS = 'ABCDEFGHJKLM';
  // Sınırlar (kullanıcı 2026-11-27): sporcular ve diğer kullanıcılar LIMITS; site sahibi (Seyhun) sınırsız, yalnız çizimin taşıyabildiği
  // üst sınır HARD (12 tekne harfi/rengi var). Kayıtlı taktik sayısı: kullanıcı başına 10 (ileride paketlere bağlanabilir);
  // bu sayı Firestore kuralında da zorlanır (sailUsers/{uid}.tac listesi en çok 10). Paylaşılan taslaklar HARD'a göre temizlenir
  // (sahibin 12 tekneli taktiği sporcuda da eksiksiz oynar), ekleme düğmeleri role göre LIMITS.
  const HARD = { boats: 12, marks: 8, pts: 30, notes: 30, gusts: 8, zones: 8, shifts: 8 };
  const LIMITS = { boats: 6, marks: 4, pts: 12, notes: 10, gusts: 3, zones: 4, shifts: 4, tactics: 10 };
  const isOwner = () => !!(global.SailAccess && global.SailAccess.role && global.SailAccess.role() === 'sahip');
  const lim = k => (isOwner() ? (k === 'tactics' ? Infinity : HARD[k]) : LIMITS[k]);
  const MAX_BOATS = HARD.boats, MAX_MARKS = HARD.marks, MAX_PTS = HARD.pts, MAX_NOTES = HARD.notes, MAX_GUSTS = HARD.gusts, MAX_ZONES = HARD.zones;
  const r1 = v => Math.round(v);
  // ---------- Bölgesel rüzgar (kullanıcı 2026-12-13) ----------
  // doc.zones: [{ sh: 'c' (daire: r) | 'r' (dikdörtgen: w, h), x, y (merkez), d (bölgedeki rüzgarın geldiği yön, mutlak °), kn? (yoksa genel hız) }]
  // Motorda scn.zones (k = hız çarpanı); tekne bölgeye girince yumuşak geçişle o rüzgarı kullanır (E.windHere).
  // ---------- Tekne sınıfı (kullanıcı 2026-12-16): taktiğin parçası, doc.cls ----------
  // Çizim, knot yazısı, bölge hız oranı ve temas gövdesi bu sınıfla. 1 boy = 50 px ve kural mesafeleri her sınıfta aynı.
  const CLASSES = ['optimist', 'ilca4', 'ilca6', 'ilca7'];
  const CLASS_NAMES = { optimist: 'Optimist', ilca4: 'ILCA 4', ilca6: 'ILCA 6', ilca7: 'ILCA 7' };
  const clsOf = d => (d && CLASSES.includes(d.cls) ? d.cls : 'optimist');
  // yeni taktiğin başlangıç sınıfı: Ayarlar › Tekne sınıfı (cihaz tercihi); ILCA → ILCA 6
  const prefCls = () => { try { return global.BoatDraw && global.BoatDraw.pref() === 'ilca' ? 'ilca6' : 'optimist'; } catch (e) { return 'optimist'; } };
  const zoneK = (kn, base, cls) => { cls = cls || 'optimist'; return kn ? Math.max(0.4, Math.min(1.8, E.upwindKn(cls, kn) / E.upwindKn(cls, base || 8))) : 1; };
  const zonesOf = d => (d.zones || []).map(z => ({ sh: z.sh, x: z.x, y: z.y, r: z.r, w: z.w, h: z.h, d: z.d, kn: z.kn, k: zoneK(z.kn, d.kn, clsOf(d)) }));
  // taslak üzerinde bir noktadaki rüzgar yönü (t = 0): rota çizerken seyir açısı buna oturur
  const windPt = (d, p) => !(d.zones && d.zones.length) ? d.wind : E.norm360(E.windHere({ wind: d.wind, zones: zonesOf(d) }, p.x, p.y, 0).from);
  function cleanZone(z) {
    const o = { sh: z.sh === 'r' ? 'r' : 'c', x: r1(+z.x || 0), y: r1(+z.y || 0) };
    if (o.sh === 'r') { o.w = Math.max(60, Math.min(1600, r1(+z.w || 240))); o.h = Math.max(60, Math.min(1600, r1(+z.h || 180))); }
    else o.r = Math.max(40, Math.min(800, r1(+z.r || 120)));
    o.d = r1(E.norm360(+z.d || 0));
    if (+z.kn) o.kn = Math.max(3, Math.min(25, r1(+z.kn)));
    return o;
  }
  // seyir seçenekleri: rüzgara göre açı (TWA). Rota noktası bu açıyla bir önceki noktaya oturur.
  const SAILS = { orsa: { a: 45, label: 'Orsa' }, apaz: { a: 90, label: 'Apaz' }, genis: { a: 135, label: 'Geniş apaz' }, pupa: { a: 180, label: 'Pupa' } };
  const ROLES = ['hak', 'yol', 'dogru', 'hata'];
  // m seyrindeki bacak: from'dan çıkan, rüzgara göre s yanında (−1 sancak, +1 iskele kontra) rota
  const sailHeading = (w, m, s) => E.norm360(w + (s < 0 ? -1 : 1) * SAILS[m].a);
  // dokunulan noktayı seyre oturt: iki kontradan dokunulan yöne yakın olanı seç, mesafe aynı kalır
  function snap(from, to, w, m) {
    if (typeof w === 'function') w = w(from);
    const d = Math.hypot(to.x - from.x, to.y - from.y), b = E.norm360(Math.atan2(to.x - from.x, -(to.y - from.y)) / E.DEG);
    let s = E.norm180(b - w) < 0 ? -1 : 1;
    if (m === 'pupa') s = 1;
    const f = E.fwd(sailHeading(w, m, s));
    return { x: from.x + f.x * d, y: from.y + f.y * d, m, s };
  }
  // rüzgar değişince seyirli noktaları yeniden oturt (mesafe ve kontra korunur, sonraki serbest noktalar yerinde kalır)
  // w: genel rüzgar ya da taslak (doc): taslak verilirse her bacak başladığı yerin (bölgesel) rüzgarına oturur
  function resnap(b, w) {
    let prev = { x: b.x, y: b.y };
    const wf = typeof w === 'object' && w ? (p => windPt(w, p)) : () => w;
    b.route = b.route.map(p => {
      if (!SAILS[p.m]) { prev = p; return p; }
      const d = Math.hypot(p.x - prev.x, p.y - prev.y), f = E.fwd(sailHeading(wf(prev), p.m, p.s));
      const q = { x: Math.round(prev.x + f.x * d), y: Math.round(prev.y + f.y * d), m: p.m, s: p.s, ...(p.st ? { st: p.st } : {}) };
      prev = q; return q;
    });
  }

  const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
  function blank() {
    return { id: uid(), title: '', text: '', cls: prefCls(), wind: 0, kn: 8, marks: [{ x: 500, y: 150, zone: true }], line: null, boats: [], notes: [], gusts: [], zones: [], shifts: [], ref: true, quiz: false, updated: 0 };
  }

  // ---------- Hazır başlangıç sahneleri ----------
  // R: başlangıçtan bacaklarla rota. bacak: ['orsa'|'apaz'|'genis'|'pupa', s(−1 sancak / +1 iskele), mesafe] ya da [x, y]
  function R(x, y, legs) {
    let cur = { x, y };
    return legs.map(l => {
      if (typeof l[0] === 'number') return (cur = { x: l[0], y: l[1] });
      const f = E.fwd(sailHeading(0, l[0], l[1]));
      return (cur = { x: Math.round(cur.x + f.x * l[2]), y: Math.round(cur.y + f.y * l[2]), m: l[0], s: l[1] });
    });
  }
  const B = (i, x, y, legs, role) => ({ id: LETTERS[i], name: LETTERS[i], color: COLORS[i], x, y, role: role || '', route: R(x, y, legs) });
  // Hazır sahneler (kullanıcı 2026-12-16: "yeni taktikte önce sorsun; hazırları daha düzgün hazırla"). Hepsi 1000×680 içinde, notlu;
  // node /tmp denetimi: tekne alan dışına çıkmaz, birbirine 30 px'den çok yaklaşmaz.
  const stopAt = (route, j, d, k) => { route[j] = { ...route[j], st: { d, k: k || 'ruzgar' } }; return route; };
  const TEMPLATES = [
    // Canlı yarış parkuru (kullanıcı 2026-12-17: canlı yarış taktik tasarımındaki parkur kurma mantığıyla): start hattı, 1 orsa şamandırası,
    // 2 rüzgaraltı şamandırası; finiş start hattı. ⋯ → "Bu parkurla canlı yarış" odayı bu parkurla açar.
    { id: 'parkur', label: 'Canlı yarış parkuru', desc: 'Start hattı, orsa ve rüzgaraltı şamandırası. Canlı yarışı bu parkurla açarsın.', make: () => ({
      title: 'Canlı yarış parkuru', text: 'Start, 1 numaralı orsa şamandırası, 2 numaralı rüzgaraltı şamandırası, sonra start hattından finiş. Şamandıralar iskeleden dönülür.',
      marks: [{ x: 500, y: 70, zone: false }, { x: 470, y: 420, zone: false }], line: { pin: { x: 260, y: 520 }, boat: { x: 740, y: 520 } },
      boats: [B(0, 380, 585, [['orsa', -1, 260]]), B(1, 560, 585, [['orsa', -1, 260]])] }) },
    { id: 'bos', label: 'Boş sahne', desc: 'Yalnız orsa şamandırası. Her şeyi sen kur.', make: () => ({}) },
    { id: 'start', label: 'Start', desc: 'Start hattının altında beş tekne. Hepsi sancak kontra orsada hattı geçer.', make: () => {
      const boats = [0, 1, 2, 3, 4].map(i => B(i, 400 + i * 90, 520 - (i % 2) * 18, [['orsa', -1, 300]]));
      return { title: 'Start', text: 'Beş tekne start hattının altında. Hepsi sancak kontra orsada hattı geçer. Hattın hangi ucu daha iyi?',
        marks: [{ x: 500, y: 90, zone: false }], line: { pin: { x: 250, y: 430 }, boat: { x: 800, y: 430 } }, boats,
        notes: [{ t: 0.5, text: 'Start! Tekneler sancak kontra orsada hattı geçiyor.' }, { t: 4, text: 'Rüzgar tam üstten esiyor: hattın iki ucu da eşit. Boş yer bulan öne çıkar.' }] };
    } },
    { id: 'kesisme', label: 'Sancak / iskele', desc: 'İki tekne orsada karşılaşır. Kim yol verir? (soru)', make: () => ({
      title: 'Sancak / iskele karşılaşması', quiz: true, text: 'A sancak kontrada, B iskele kontrada. İkisi orsada karşılaşıyor. Sence kim yol vermeli?',
      marks: [{ x: 500, y: 110, zone: true }],
      boats: [B(0, 720, 520, [['orsa', -1, 330]]), B(1, 250, 560, [['orsa', 1, 420]])] }) },
    { id: 'samandira', label: 'Şamandıra dönüşü', desc: 'İki tekne sancak layline üstünden orsa şamandırasını döner.', make: () => ({
      title: 'Orsa şamandırası dönüşü', text: 'A ve B sancak layline üstünde. Şamandırayı iskele tarafında bırakır, geniş girip dar çıkarlar, sonra apaza açılırlar.',
      marks: [{ x: 500, y: 200, zone: true }],
      boats: [B(0, 720, 372, [[548, 200], [505, 148], [450, 190], [400, 360]]), B(1, 860, 512, [[548, 200], [505, 148], [450, 190], [400, 360]])],
      notes: [{ t: 1, text: 'Şamandıraya geniş gir, dar çık: çıkışta şamandıraya yakın olursun.' }] }) },
    { id: 'kapatma', label: 'Açan ve çeken rüzgar', desc: 'Rüzgar 4. saniyede sola döner. A tramola atar, B devam eder.', make: () => ({
      title: 'Rüzgar açınca tramola', text: 'Rüzgar sola dönünce sancak kontradaki tekneler için rüzgar açar, şamandıradan uzaklaşırlar. A tramola atar, çeken rüzgarla şamandıraya yaklaşır. B devam eder, uzaklaşır.',
      shifts: [{ t: 4, d: -15 }], marks: [{ x: 500, y: 90, zone: false }],
      boats: [B(0, 300, 560, [['orsa', -1, 160], ['orsa', 1, 360]], 'dogru'), B(1, 860, 500, [['orsa', -1, 380]], 'hata')] }) },
    { id: 'saganak', label: 'Sert rüzgar bölgesi', desc: 'Sağda rüzgar daha sert. Oraya giden tekne hızlanır.', make: () => ({
      title: 'Sert rüzgara git', text: 'Sağda rüzgar daha sert esiyor. A oraya gider ve hızlanır. B sola gider, sert rüzgarı kaçırır.',
      zones: [{ sh: 'c', x: 730, y: 320, r: 130, d: 0, kn: 14 }], marks: [{ x: 500, y: 100, zone: false }],
      boats: [B(0, 560, 560, [['orsa', 1, 360]], 'dogru'), B(1, 440, 560, [['orsa', -1, 360]], 'hata')] }) },
    { id: 'bolge', label: 'Rüzgar yönü değişen yer', desc: 'Sol tarafta rüzgar 20° sola dönük. Oraya giren tekne çeken rüzgarı yakalar.', make: () => ({
      title: 'Soldaki rüzgarı yakala', text: 'Parkurun solunda rüzgar 20° sola dönük. İskele kontrada oraya giren A, çeken rüzgarla şamandıraya daha çok yaklaşır. B sağda kalır.',
      zones: [{ sh: 'r', x: 230, y: 330, w: 300, h: 420, d: 340 }], marks: [{ x: 500, y: 90, zone: false }],
      boats: [B(0, 470, 600, [['orsa', -1, 260], ['orsa', 1, 300]], 'dogru'), B(1, 580, 600, [['orsa', 1, 260], ['orsa', -1, 220]], 'hata')] }) }
  ];
  function fromTemplate(id) { const t = TEMPLATES.find(x => x.id === id) || TEMPLATES[0]; return Object.assign(blank(), t.make()); }

  // ---------- Kayıt ----------
  // Hesaba bağlı (js/user-data.js, kullanıcı 2026-11-27): her kullanıcı yalnız kendi taktiklerini görür; bulutta sailUsers/{uid}/sailTactics.
  // user-data.js yüklü değilse (node betikleri) eski cihaz anahtarı.
  const UD = () => global.SailUserData || null;
  const okDoc = d => d && d.id && Array.isArray(d.boats);
  function list() {
    if (UD()) return UD().list('tactics').filter(okDoc);
    try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(okDoc) : []; }
    catch (e) { return []; }
  }
  function get(id) { return list().find(d => d.id === id) || null; }
  // yeni bir taktik daha kaydedilebilir mi (sınır: lim('tactics'))
  const canAdd = id => isOwner() || list().some(d => d.id === id) || list().length < lim('tactics');
  function save(doc) {
    if (!canAdd(doc.id)) return 'limit';
    doc.updated = Date.now();
    if (UD()) {
      try { UD().put('tactics', clean(doc)); } catch (e) { return false; }
      if (doc.pub) pub.later(doc);                          // herkese açıksa kopyası da güncellenir (8 sn bekleyip, toplu)
      return true;
    }
    const a = list().filter(d => d.id !== doc.id);
    a.unshift(clean(doc));
    try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; }
  }
  function remove(id) {
    const was = get(id);
    if (was && was.pub) { pub.cancel(id); pub.unpublish(id).catch(() => {}); }  // silinen taktik herkese açık listeden de kalkar
    if (UD()) { UD().remove('tactics', id); return; }
    try { localStorage.setItem(KEY, JSON.stringify(list().filter(d => d.id !== id))); } catch (e) { /* yok */ }
  }

  // ---------- Noktada durma (kullanıcı 2026-11-29) ----------
  // rota noktası st: { d: süre (sn), k: 'auto' | 'ruzgar' (rüzgara dön) | 'apaz' (apazda yelkeni boşalt) }
  // Pupada (ve geniş apazda) yelken boşaltılamaz, rüzgarı tutmaya devam eder: Otomatik orada apaza orsalar.
  const STOP_KINDS = { auto: 'Otomatik', ruzgar: 'Rüzgara dön', apaz: 'Apazda' };
  const STOP_SECS = [1, 2, 3, 5];
  function cleanStop(st) {
    if (!st || !(+st.d > 0)) return {};
    return { st: { d: Math.max(0.5, Math.min(10, Math.round(+st.d * 2) / 2)), k: STOP_KINDS[st.k] ? st.k : 'auto' } };
  }
  // seyir açısına (|TWA|) göre gerçek durma biçimi: Otomatik orsada rüzgara döner, apazdan pupaya kadar apazda boşaltır
  const stopKind = (k, twa) => k === 'ruzgar' || k === 'apaz' ? k : (twa < 70 ? 'ruzgar' : 'apaz');

  // ---------- Zamanla rüzgar değişimi (kullanıcı 2026-12-15: birden çok) ----------
  // shifts: [{ t: başladığı saniye, d: bir öncekine göre dönüş ° (+ sağa) }], saniyeye göre sıralı, aralarında en az 3 sn (dönüş süresi).
  // Eski taktiklerdeki tek dönüş (shift: {t, d}) okunurken listeye çevrilir.
  const SHIFT_SECS = 3;
  function shiftsOf(d) {
    const src = Array.isArray(d.shifts) && d.shifts.length ? d.shifts : d.shift ? [d.shift] : [];
    const a = src.filter(x => x && +x.d).slice(0, HARD.shifts)
      .map(x => ({ t: Math.max(0, Math.min(120, Math.round(+x.t || 0))), d: Math.max(-40, Math.min(40, Math.round(+x.d))) })).sort((x, y) => x.t - y.t);
    for (let i = 1; i < a.length; i++) if (a[i].t < a[i - 1].t + SHIFT_SECS) a[i].t = a[i - 1].t + SHIFT_SECS;
    return a;
  }

  // yalnız bilinen alanlar, tam sayıya yuvarlanmış (paylaşım bağlantısı kısa kalsın)
  // kamera (kullanıcı 2026-12-17): oynatırken kamera KENDİ KENDİNE hareket etmez (izleme/otomatik yakınlaşma yok).
  // cam: [{ t: saniye, v: 'genel' }] (bütün sahne) ya da { t, v: 'yer', x, y, w, h } (düzenleyicide haritada görülen yer: merkez + boyut).
  // İlki t=0 (başlangıç görünümü); boş = bütün sahne. Taktikle kaydedilir, paylaşımda gider. İzleyen +/−, iki parmak ve sürükleyerek kendisi ayarlar.
  const CAM_VIEWS = { genel: 'Bütün sahne', yer: 'Haritadaki görünüm' };
  function camOf(d) {
    const a = (Array.isArray(d.cam) ? d.cam : []).filter(x => x && CAM_VIEWS[x.v] && (x.v !== 'yer' || [x.x, x.y, x.w, x.h].every(isFinite))).slice(0, 7)
      .map(x => ({ t: Math.max(0, Math.min(120, Math.round(+x.t || 0))), v: x.v,
        ...(x.v === 'yer' ? { x: r1(+x.x), y: r1(+x.y), w: Math.max(120, Math.min(4000, r1(+x.w))), h: Math.max(120, Math.min(4000, r1(+x.h))) } : {}) }))
      .sort((x, y) => x.t - y.t);
    if (a.length) a[0].t = 0;
    const out = a.filter((x, i) => !i || x.t > a[i - 1].t);
    return out.length === 1 && out[0].v === 'genel' ? [] : out;
  }
  function clean(d) {
    const pt = p => ({ x: r1(p.x), y: r1(p.y) });
    return {
      id: String(d.id || uid()).slice(0, 16), title: String(d.title || '').slice(0, 60), text: String(d.text || '').slice(0, 600),
      notes: (d.notes || []).filter(n => n && String(n.text || '').trim()).slice(0, MAX_NOTES)
        .map(n => ({ t: Math.max(0, Math.min(120, Math.round((+n.t || 0) * 2) / 2)), text: String(n.text).trim().slice(0, 200) })).sort((a, b) => a.t - b.t),
      ref: d.ref !== false, quiz: !!d.quiz, cls: clsOf(d),
      ai: /^[a-z0-9]{6,24}$/.test(d.ai || '') ? d.ai : undefined,   // yapay zekanın kurduğu taktiğin anahtarı (Arvoyo hak sayacı: düzeltmeler)
      src: /^[A-Z0-9]{6}$/.test(d.src || '') ? d.src : undefined, by: d.by ? String(d.by).slice(0, 40) : undefined,
      pub: d.pub ? true : undefined, showName: d.showName ? true : undefined,   // herkese açık / adım görünsün (yalnız sahibinin kaydında)
      shifts: shiftsOf(d), cam: camOf(d),
      gusts: (d.gusts || []).slice(0, MAX_GUSTS).map(g => ({ ...pt(g), r: Math.max(50, Math.min(180, r1(+g.r || 90))) })),
      zones: (d.zones || []).slice(0, MAX_ZONES).filter(z => z && isFinite(+z.x) && isFinite(+z.y)).map(cleanZone),
      wind: r1(E.norm360(+d.wind || 0)), kn: Math.max(4, Math.min(20, r1(+d.kn || 8))),
      marks: (d.marks || []).slice(0, MAX_MARKS).map(m => ({ ...pt(m), zone: m.zone !== false })),
      line: d.line && d.line.pin && d.line.boat ? { pin: pt(d.line.pin), boat: pt(d.line.boat), ...(d.line.pinBoat ? { pinBoat: true } : {}) } : null,
      boats: (d.boats || []).slice(0, MAX_BOATS).map((b, i) => ({
        id: String(b.id || LETTERS[i]).slice(0, 2), name: String(b.name || '').slice(0, 20), color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : COLORS[i % COLORS.length],
        ...pt(b), role: ROLES.includes(b.role) ? b.role : '', ...(b.ignore ? { ignore: true } : {}),
        route: (b.route || []).slice(0, MAX_PTS).map(p => ({ ...(SAILS[p.m] ? { ...pt(p), m: p.m, s: p.s < 0 ? -1 : 1 } : pt(p)), ...cleanStop(p.st) }))
      })),
      updated: d.updated || 0
    };
  }

  // ---------- Paylaşım: taslak adreste (base64url JSON) ----------
  // kopyalar herkese açık değildir: yayın kararı yalnız taktiği oluşturanın
  const publess = d => { delete d.pub; delete d.showName; return d; };
  function encode(doc) {
    const c = publess(clean(doc)); delete c.updated;
    const s = unescape(encodeURIComponent(JSON.stringify(c)));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(code) {
    try {
      const s = atob(String(code).replace(/-/g, '+').replace(/_/g, '/'));
      return publess(clean(JSON.parse(decodeURIComponent(escape(s)))));
    } catch (e) { return null; }
  }
  function shareUrl(doc) {
    const base = location.href.replace(/[^/]*([?#].*)?$/, '');
    return `${base}?t=${encode(doc)}`;
  }
  // yalnız izleme bağlantısı: index.html?izle=taktik&t=… (giriş istemez, düzenleyici açılmaz)
  function watchUrl(doc) {
    const base = location.href.replace(/[^/]*([?#].*)?$/, '');
    return `${base}?izle=taktik&t=${encode(doc)}`;
  }

  // ---------- Rota → segment ----------
  const bearing = (a, b) => E.norm360(Math.atan2(b.x - a.x, -(b.y - a.y)) / E.DEG);
  const tackOfH = (h, w) => E.norm180(h - w) < 0 ? 'starboard' : 'port';
  // A'dan h1 rotasıyla giden doğru ile B'ye h2 rotasıyla varan doğrunun kesişimi (tramola noktası)
  function cross(A, h1, B, h2) {
    const f = E.fwd(h1), g = E.fwd(h2);
    const den = f.x * g.y - f.y * g.x;
    if (Math.abs(den) < 1e-6) return null;
    const s = ((B.x - A.x) * g.y - (B.y - A.y) * g.x) / den;
    if (s <= 0) return null;
    return { x: A.x + f.x * s, y: A.y + f.y * s };
  }
  // rotanın gerçekten yelkenle gidilecek noktaları: orsada gidilemeyen bacaklara tramola noktası eklenir
  // w: genel rüzgar (sayı) ya da noktadaki rüzgarı veren işlev (bölgesel rüzgar): her bacak başladığı yerin rüzgarıyla
  function legs(b, w0) {
    const pts = [], tacks = [], wf = typeof w0 === 'function' ? w0 : () => w0;
    let cur = { x: b.x, y: b.y }, h = null, w = wf(cur);
    const w1 = w;
    for (const p of b.route) {
      w = wf(cur);
      if (Math.hypot(p.x - cur.x, p.y - cur.y) < 8) continue;
      // Orsa seçilerek çizilen bacak: tekne o kontrada ORSADA gider (rüzgar dönerse rotası da döner: çeken / açan rüzgar)
      if (p.m === 'orsa') {
        const tack = p.s < 0 ? 'starboard' : 'port';
        pts.push({ x: p.x, y: p.y, ch: tack, dist: Math.hypot(p.x - cur.x, p.y - cur.y), turn: h != null && tackOfH(h, w) !== tack ? 1.2 : 0.5, st: p.st });
        h = E.tackHeading(w, tack); cur = p; continue;
      }
      const brg = bearing(cur, p), off = E.norm180(brg - w);
      if (Math.abs(off) < E.CLOSE_HAULED) {
        // önceki kontrada kal; ilk bacaksa hedefin olduğu yana açılan kontra
        let tack = h != null ? tackOfH(h, w) : (off < 0 ? 'starboard' : 'port');
        const h1 = E.tackHeading(w, tack), h2 = E.tackHeading(w, tack === 'starboard' ? 'port' : 'starboard');
        const P = cross(cur, h1, p, h2);
        if (P && Math.hypot(P.x - cur.x, P.y - cur.y) > 10 && Math.hypot(P.x - p.x, P.y - p.y) > 10) {
          pts.push(P); tacks.push(P); cur = P; h = h2;
        } else h = h1;
      } else h = brg;
      pts.push(p); cur = p;
    }
    return { pts, tacks, w0: w1, h0: !pts.length ? null : pts[0].ch ? E.tackHeading(w1, pts[0].ch) : bearing(b, pts[0]) };
  }
  function startHeading(b, w, lg) {
    if (lg.h0 == null) return E.tackHeading(w, 'starboard');
    const off = E.norm180(lg.h0 - w);
    return Math.abs(off) < 42 ? w + (off < 0 ? -42 : 42) : lg.h0;
  }

  // rota noktaları → segmentler; durma noktasında 'stop' segmenti. Durduktan sonra tekne sıfırdan hızlanır:
  // orsa bacağının süresine ivme kaybı (≈ TAU) eklenir, goto daha yavaş döner (yavaş teknenin dümeni az tutar).
  function stopSegs(pts, b, w0) {
    const out = [], wf = typeof w0 === 'function' ? w0 : () => w0;
    let prev = { x: b.x, y: b.y }, after = false;
    pts.forEach((p, k) => {
      const w = wf(prev);
      const legH = p.ch ? E.tackHeading(w, p.ch) : bearing(prev, p);
      if (p.ch) out.push({ mode: 'closehauled', tack: p.ch, dur: Math.round((p.dist / BASE + (after ? E.RACE_TAU + 0.6 : 0)) * 100) / 100, turn: after ? 1.6 : p.turn });
      else out.push(after ? { mode: 'goto', x: p.x, y: p.y, rate: 55 } : { mode: 'goto', x: p.x, y: p.y });
      after = false;
      if (p.st) {
        const twa = Math.abs(E.norm180(legH - w)), kind = stopKind(p.st.k, twa), nx = pts[k + 1];
        // pupadan hangi yana orsalasın: sonraki bacağın olduğu yana (yoksa iskele kontra tarafı)
        const nH = nx ? (nx.ch ? E.tackHeading(w, nx.ch) : bearing(p, nx)) : legH, nOff = E.norm180(nH - w);
        out.push({ mode: 'stop', kind, hold: p.st.d, side: Math.abs(nOff) > 1 && Math.abs(nOff) < 179 ? Math.sign(nOff) : 1, slip: kind === 'apaz' ? 2.5 : 0,
          note: kind === 'ruzgar' ? 'Rüzgara döndü, duruyor' : 'Yelken boş, duruyor', hAfter: legH, from: twa > 120 && kind === 'apaz' ? 'pupa' : '' });
        after = true;
      }
      prev = p;
    });
    return out;
  }

  // taslak → senaryo (oynatıcı biçimi). opts.code: kartta görünen kod (B1 …)
  function compile(doc, opts) {
    opts = opts || {};
    // Yol verme (kullanıcı 2026-11-28): temas olacaksa yol vermesi gereken tekne kurala göre kendiliğinden kaçar
    // (avoid → rotaya görünmez ara nokta). "Kurala uymaz" (b.ignore) işaretli tekne kaçmaz: temas gösterilir.
    if (!opts.raw) {
      const src = clean(doc), r = avoid(src), scn = compile(r.d, { ...opts, raw: true });
      scn.doc = src; scn.avoids = r.done;
      // rol "Otomatik" (boş): karşılaştığı ilk teknede kurala göre Yol verir / Hak sahibi rozeti
      // kaçış yapıldıysa kural adımına ne yaptığını ekle (adımlar refEvents'ten kurulur)
      for (const a of r.done) {
        const ev = (scn.refEvents || []).find(e => e.give === a.boat && e.pair && e.pair.includes(a.from)); if (!ev) continue;
        const nm = id => { const b = scn.boats.find(x => x.id === id); return b ? b.name : id; };
        const add = a.rule === 11 || a.rule === 12 ? ` ${nm(a.boat)} açıldı ve hak sahibinden (${nm(a.from)}) uzak durdu.` : ` ${nm(a.boat)} bordaladı ve hak sahibinin (${nm(a.from)}) kıçından geçti.`;
        ev.text += add; const st = scn.steps.find(x => x.t === ev.t && x.title === ev.title); if (st) st.text = ev.text;
      }
      for (const ev of scn.refEvents || []) if (ev.give && ev.pair) for (const id of ev.pair) { const b = scn.boats.find(x => x.id === id); if (b && !b.role) b.role = id === ev.give ? 'yol' : 'hak'; }
      return scn;
    }
    const d = doc.raw ? doc : clean(doc), w = d.wind;
    // rüzgar değişimleri: her biri t saniyesinde başlar, 3 sn'de tamamlanır (motor anahtar kareler arasında yumuşak geçirir)
    let wind = w;
    if (d.shifts.length) { let acc = w; wind = [{ t: 0, from: w }]; for (const x of d.shifts) { wind.push({ t: x.t, from: acc }); acc += x.d; wind.push({ t: x.t + SHIFT_SECS, from: acc }); } }
    const scn = {
      id: opts.id || 'u-' + d.id, category: CAT, topic: opts.topic || 'Kendi taktiklerim',
      title: `${opts.code || 'B1'} · ${d.title || 'Adsız taktik'}`,
      summary: d.text || 'Kendi kurduğun taktik.', boatClass: d.cls,
      duration: 10, baseSpeed: BASE, wind, windKn: d.kn, gusts: d.gusts.map(g => ({ x: g.x, y: g.y, r: g.r })), zones: d.zones.length ? zonesOf(d) : undefined, narration: false, user: true, cam: (d.cam || []).length ? d.cam : undefined, doc: d,
      marks: d.marks.map((m, i) => ({ x: m.x, y: m.y, zone: m.zone, label: d.marks.length > 1 ? `Şamandıra ${i + 1}` : 'Şamandıra' })),
      boats: [], steps: [{ t: 0, title: d.title || 'Kendi taktiğin', text: d.text || 'Oynat ve teknelerin rotasını izle.' }]
    };
    if (d.line) scn.line = { pin: d.line.pin, boat: d.line.boat, pinBoat: !!d.line.pinBoat };
    const tackPts = [];
    scn.boats = d.boats.map((b, i) => {
      const wf = p => windPt(d, p), lg = legs(b, wf), h = startHeading(b, lg.w0, lg);
      tackPts.push(...lg.tacks.map(p => ({ ...p, color: b.color })));
      const segs = lg.pts.length ? stopSegs(lg.pts, b, wf) : [{ mode: 'hold', h, dur: 1, speed: 0 }];
      return { id: b.id || LETTERS[i], name: b.name || `Tekne ${b.id || LETTERS[i]}`, color: b.color, role: b.role || undefined, start: { x: b.x, y: b.y, h }, v0: lg.pts.length ? BASE * 0.9 : 0, segs, ignore: !!b.ignore };
    });
    // süre: en son varan tekne + 2 sn; erken varanlar son rotasıyla yavaşça devam eder
    let end = 0;
    const ends = scn.boats.map(b => {
      const tr = E.buildTrack(scn, b.start, b.segs, { v0: b.v0 });
      const last = tr[tr.length - 1];
      end = Math.max(end, last.t);
      return last;
    });
    scn.duration = Math.max(6, Math.min(120, Math.ceil(end + 2)));
    scn.boats.forEach((b, i) => {
      const last = ends[i], rest = scn.duration - last.t;
      if (rest <= 0) return;
      if (b.segs[0].mode === 'hold') b.segs[0].dur = scn.duration;
      else if (b.segs[b.segs.length - 1].mode === 'stop') b.segs.push({ mode: 'heading', h: b.segs[b.segs.length - 1].hAfter, dur: rest, speed: 0.35, turn: 1.5 });   // durduktan sonra son bacağın yönüyle yavaşça
      else b.segs.push({ mode: 'heading', h: last.h, dur: rest, speed: 0.35, turn: 0 });
    });
    scn.tackPts = tackPts;
    // oynatıcıdaki gibi yollar (pis rüzgar yavaşlaması dahil) → kural hakemi
    let tracks = null;
    try { tracks = global.SailRules ? SailRules.buildScene(scn, []).scripted : null; } catch (e) { tracks = null; }
    if (!tracks) tracks = scn.boats.map(b => E.buildTrack(scn, b.start, b.segs, { v0: b.v0 }));
    const evs = (d.ref || d.quiz) && global.SailRules ? referee(scn, tracks) : [];
    scn.refEvents = evs;
    // soru modu: her kural karşılaşmasından az önce durup "kim yol vermeli?" diye sorar (cevap adımı sonra görünür)
    if (d.quiz) {
      const nm = id => { const b = scn.boats.find(x => x.id === id); return b ? { id, name: b.name, color: b.color } : { id, name: id, color: '#888' }; };
      scn.quiz = evs.filter(e => e.give && e.pair).map(e => ({ t: Math.max(0.3, Math.round((e.t - 0.3) * 10) / 10), give: e.give, rule: e.rule, title: e.title, text: e.text, opts: e.pair.map(nm) }));
    }
    // adımlar: açıklama + zamanlı notlar + hakem; temas yerleri sahnede kırmızı halka
    const steps = [scn.steps[0]];
    for (const n of d.notes) if (n.t <= scn.duration) steps.push({ t: n.t, title: 'Not', text: n.text });
    for (const x of d.shifts) if (x.t <= scn.duration) {
      const a = Math.abs(x.d), right = x.d > 0;
      steps.push({ t: x.t, title: `Rüzgar ${a}° ${right ? 'sağa' : 'sola'} döndü`,
        text: `Rüzgar ${right ? 'sağa' : 'sola'} döndü. ${right ? 'Sancak' : 'İskele'} kontradaki tekneler için rüzgar çekti: daha yükseğe gidip hedefe yaklaşırlar. ${right ? 'İskele' : 'Sancak'} kontradakiler için rüzgar açtı: rotaları düşer, hedeften uzaklaşırlar. Rüzgar açınca tramola at.` });
    }
    // durmalar: her durmanın başladığı an bir adım (ne yaptığını çocuk diliyle anlatır)
    scn.boats.forEach((b, i) => {
      const tr = tracks[i]; let was = false, n = 0;
      const stops = b.segs.filter(s => s.mode === 'stop');
      for (const s of tr) {
        if (s.stop && !was) {
          const sg = stops[n++]; if (!sg) break;
          const sec = String(sg.hold).replace('.', ',');
          const txt = sg.kind === 'ruzgar'
            ? `${b.name} orsalayıp başını rüzgara çevirdi. Yelken boşaldı, pırpırlıyor; tekne yavaşlayıp duruyor. ${sec} sn sonra kafayı açar, iskotayı çeker ve hızlanır.`
            : sg.from === 'pupa'
              ? `${b.name} pupada duramaz, yelken boşalsa da rüzgarı tutar. Önce orsalayıp apaza döndü, sonra iskotayı tamamen boşalttı: tekne duruyor. ${sec} sn sonra iskotayı çeker ve hızlanır.`
              : `${b.name} kafayı biraz açıp apaza döndü ve iskotayı tamamen boşalttı. Yelken pırpırlıyor, tekne duruyor. ${sec} sn sonra iskotayı çeker ve hızlanır.`;
          steps.push({ t: Math.round(s.t * 10) / 10, title: `${b.name} duruyor`, text: txt });
        }
        was = !!s.stop;
      }
    });
    if (d.gusts.length && !d.notes.length) steps.push({ t: 0.5, title: 'Sağanak', text: 'Koyu su sağanak demek. Rüzgar orada daha sert, içine giren tekne hızlanır. Sağanak rüzgarla birlikte aşağı kayar.' });
    for (const ev of scn.refEvents) steps.push({ t: ev.t, title: ev.title, text: ev.text });
    // sağanağa giriş: her teknenin girdiği anlar (oynatıcıda "iskotayı çek" oku ve notu); ilk girişte adım + hız farkı
    scn.gustIn = {};
    if (d.gusts.length) {
      const knOf = v => (v || 0) / BASE * E.upwindKn(d.cls, d.kn);
      const fmt = v => knOf(v).toFixed(1).replace('.', ',');
      scn.boats.forEach((b, i) => {
        const tr = tracks[i], ins = []; let was = false;
        for (let t = 0; t <= scn.duration + 1e-6; t += 0.1) {
          const p = E.sampleTrack(tr, t), on = E.gustK(scn, p.x, p.y, t) > 1.03;
          if (on && !was) ins.push(Math.round(t * 10) / 10);
          was = on;
        }
        if (!ins.length) return;
        scn.gustIn[b.id] = ins;
        const t0 = ins[0], v0 = E.sampleTrack(tr, Math.max(0, t0 - 0.4)).v, v1 = E.sampleTrack(tr, Math.min(scn.duration, t0 + 2.2)).v;
        steps.push({ t: t0, title: `Sağanak: ${b.name}`, text: `${b.name} sağanağa girdi. Rüzgar sertleşti: iskotayı çek, yelkeni doldur, sırtını dışarı ver (hiking). Tekne hızlanıyor: ${fmt(v0)} → ${fmt(v1)} knot.` });
      });
    }
    // bölgesel rüzgar: her teknenin bir bölgeye ilk girdiği an kısa bir adım (rüzgar ne yana döndü, çekti mi açtı mı)
    if (scn.zones) {
      scn.boats.forEach((b, i) => {
        const tr = tracks[i]; let inZ = -1;
        for (let t = 0; t <= scn.duration + 1e-6; t += 0.2) {
          const p = E.sampleTrack(tr, t);
          let zi = -1; scn.zones.forEach((z, k) => { if (E.zoneWeight(z, p.x, p.y) > 0.5) zi = k; });
          if (zi >= 0 && zi !== inZ && t > 0.1) {
            const z = scn.zones[zi], g = E.windAt(scn.wind, t), dd = Math.round(E.norm180(z.d - g)), tk = E.norm180(p.h - g) < 0 ? -1 : 1;
            const turn = Math.abs(dd) < 3 ? 'Rüzgar aynı yönden esiyor.' : `Rüzgar ${Math.abs(dd)}° ${dd > 0 ? 'sağa' : 'sola'} döndü: ${Math.sign(dd) === -tk ? 'çeken rüzgar, daha yükseğe gider.' : 'açan rüzgar, rotası düşer.'}`;
            const sp = z.k > 1.03 ? ' Rüzgar daha sert, hızlanır.' : z.k < 0.97 ? ' Rüzgar daha hafif, yavaşlar.' : '';
            steps.push({ t: Math.round(t * 10) / 10, title: `${b.name}: farklı rüzgar`, text: `${b.name} farklı rüzgarın estiği yere girdi. ${turn}${sp}` });
          }
          inZ = zi;
        }
      });
    }
    steps.sort((a, b) => a.t - b.t);
    // aynı anda iki adım: sonrakini biraz kaydır (ikisi de görünsün)
    for (let i = 1; i < steps.length; i++) if (steps[i].t < steps[i - 1].t + 0.6) steps[i].t = Math.round((steps[i - 1].t + 0.6) * 10) / 10;
    if (steps.length > 1 && steps[1].t < 0.6) steps[1].t = 0.6;
    scn.steps = steps;
    scn.spots = scn.refEvents.filter(e => e.contact).map(e => ({ x: e.x, y: e.y, r: 30, from: e.t, to: Math.min(scn.duration, e.t + 2.5), color: '#f87171', label: 'Temas!' }));
    scn.tracks = tracks;
    return scn;
  }

  // ---------- Kural hakemi ----------
  // İki tekne yaklaşınca (≈2 boy ve yaklaşıyorlar) kim yol vermeli: rules.js classify (simülatörle aynı kurallar: 10/11/12/13).
  // Gövdeler değerse "Temas". Her karşılaşma bir kez yazılır; tekneler uzaklaşınca (≈3,5 boy) yeni karşılaşma sayılır.
  // temas gövdesi taktiğin sınıfından (ILCA dar: r 7,2; Optimist geniş: r 11)
  const HULLS = {};
  const hullFor = scn => { const c = (scn && scn.boatClass) || 'optimist'; return HULLS[c] || (HULLS[c] = E.hullOf ? E.hullOf(c) : { half: 14, r: 11 }); };
  function hullGap(a, b, HULL) {
    HULL = HULL || hullFor(null);
    // kapsüller: baş-kıç doğrusu üzerinde 5'er nokta (yeterince doğru, hızlı)
    const pts = p => { const f = E.fwd(p.h); return [-1, -0.5, 0, 0.5, 1].map(k => ({ x: p.x + f.x * HULL.half * k, y: p.y + f.y * HULL.half * k })); };
    let m = Infinity;
    for (const u of pts(a)) for (const v of pts(b)) m = Math.min(m, Math.hypot(u.x - v.x, u.y - v.y));
    return m - 2 * HULL.r;
  }
  const RULE_TXT = {
    10: (y, h) => [`Kural 10`, `${y} iskele kontrada, ${h} sancak kontrada. ${y} yol vermeli. Bu Kural 10.`],
    11: (y, h) => [`Kural 11`, `İkisi aynı kontrada ve yan yana. Rüzgarüstündeki ${y}, ${h} için yol vermeli. Bu Kural 11.`],
    12: (y, h) => [`Kural 12`, `İkisi aynı kontrada. Arkadaki ${y}, öndeki ${h} için yol vermeli. Bu Kural 12.`],
    13: (y, h) => [`Kural 13`, `${y} tramola atıyor. Tramola bitene kadar ${h} için yol vermeli. Bu Kural 13.`]
  };
  // ---------- Kendiliğinden yol verme ----------
  // İlk temasta yol vermesi gereken tekneye (kural hakemine göre) kurala uygun bir ara nokta eklenir ve yeniden hesaplanır:
  //   K10 / K13 (iskele kontra, tramola atan): hak sahibinin KIÇINDAN geçer (bordalar)
  //   K11 / K12 (rüzgarüstü, arkadaki): hak sahibinden YANA açılır
  // Temas kalmayana kadar en çok 6 kez; çözülemeyen ya da "kurala uymaz" tekneli temas olduğu gibi kalır.
  function minGap(scn, tracks, i, j) {
    let g = Infinity, at = 0; const H = hullFor(scn);
    for (let t = 0; t <= scn.duration + 1e-6; t += 0.1) {
      const a = E.sampleTrack(tracks[i], t), b = E.sampleTrack(tracks[j], t);
      if (Math.hypot(a.x - b.x, a.y - b.y) > 120) continue;
      const v = hullGap(a, b, H); if (v < g) { g = v; at = t; }
    }
    return { g, t: at };
  }
  const SAFE = 22, LEN = 50;                   // SAFE: geçerken gövdeler arası en az pay (≈ yarım boy; görünüşte de üst üste binmesin) · LEN: tekne boyu
  function avoid(src) {
    let d = { ...src, raw: true, boats: src.boats.map(b => ({ ...b, route: b.route.slice() })) };
    const done = [], skip = new Set();
    if (!global.SailRules || d.boats.length < 2) return { d, done };
    for (let it = 0; it < 6; it++) {
      const scn = compile(d, { raw: true }), tr = scn.tracks;
      const hit = referee(scn, tr).find(e => e.contact && e.cGive != null && !skip.has(e.ci + '-' + e.cj));
      if (!hit) break;
      const gi = hit.cGive, oi = gi === hit.ci ? hit.cj : hit.ci, key = hit.ci + '-' + hit.cj;
      if (d.boats[gi].ignore) { skip.add(key); continue; }
      const gap0 = minGap(scn, tr, gi, oi), tc = gap0.t;
      const G = E.sampleTrack(tr[gi], tc), S = E.sampleTrack(tr[oi], tc), fS = E.fwd(S.h);
      // ara noktanın gireceği bacak: temas anındaki konuma en yakın rota parçası
      const b = d.boats[gi], pts = [{ x: b.x, y: b.y }, ...b.route];
      let j = b.route.length, best = Infinity;
      for (let k = 1; k < pts.length; k++) {
        const A = pts[k - 1], B = pts[k], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
        const u = Math.max(0, Math.min(1, ((G.x - A.x) * (B.x - A.x) + (G.y - A.y) * (B.y - A.y)) / (L * L)));
        const dd = Math.hypot(A.x + (B.x - A.x) * u - G.x, A.y + (B.y - A.y) * u - G.y);
        if (dd < best) { best = dd; j = k - 1; }
      }
      if (best > 60) j = b.route.length;                // rota bitmiş, son yönüyle gidiyor
      const astern = hit.cRule === 10 || hit.cRule === 13 || hit.cRule == null;
      let side = { x: G.x - S.x - fS.x * ((G.x - S.x) * fS.x + (G.y - S.y) * fS.y), y: G.y - S.y - fS.y * ((G.x - S.x) * fS.x + (G.y - S.y) * fS.y) };
      const sl = Math.hypot(side.x, side.y); side = sl > 1 ? { x: side.x / sl, y: side.y / sl } : E.fwd(S.h + 90);
      const cands = [];
      for (const k of [1.4, 2, 2.8, 3.8, 5]) {
        if (astern) cands.push({ x: S.x - fS.x * k * LEN, y: S.y - fS.y * k * LEN }, { x: S.x - fS.x * k * LEN + side.x * LEN * .6, y: S.y - fS.y * k * LEN + side.y * LEN * .6 });
        else cands.push({ x: G.x + side.x * k * LEN * .8, y: G.y + side.y * k * LEN * .8 }, { x: G.x + side.x * k * LEN * .8 - fS.x * LEN, y: G.y + side.y * k * LEN * .8 - fS.y * LEN });
      }
      let ok = null;
      for (const P of cands) {
        const nd = { ...d, boats: d.boats.map((x, q) => q === gi ? { ...x, route: [...x.route.slice(0, j), { x: r1(P.x), y: r1(P.y) }, ...x.route.slice(j)] } : x) };
        const s2 = compile(nd, { raw: true });
        if (minGap(s2, s2.tracks, gi, oi).g > SAFE) { ok = nd; break; }
      }
      if (!ok) { skip.add(key); continue; }
      d = ok; done.push({ boat: d.boats[gi].id, from: d.boats[oi].id, rule: hit.cRule });
    }
    return { d, done };
  }

  function referee(scn, tracks) {
    const R = global.SailRules, out = [], boats = scn.boats, n = boats.length, HULL = hullFor(scn);
    if (!R || n < 2) return out;
    const name = i => boats[i].name || `Tekne ${boats[i].id}`;
    const lastTack = boats.map(() => -10), prevTack = boats.map(() => null);
    const open = {};                       // çift → { rule, give, contact }
    for (let t = 0; t <= scn.duration + 1e-6; t += 0.1) {
      const wAt = (x, y) => E.windHere(scn, x, y, t).from;   // bölgesel rüzgar: her teknenin kendi yerindeki rüzgar
      const st = tracks.map((tr, i) => {
        const p = E.sampleTrack(tr, t), tk = R.tackOf(p.h, wAt(p.x, p.y));
        if (prevTack[i] && tk !== prevTack[i] && t > 0.2) lastTack[i] = t;
        prevTack[i] = tk;
        return { x: p.x, y: p.y, h: p.h, v: p.v || 0, tack: tk, phase: 'race', lastTack: lastTack[i] };
      });
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = st[i], b = st[j], key = i + '-' + j, d = Math.hypot(a.x - b.x, a.y - b.y);
        if (open[key] && d > 175) delete open[key];
        if (d > 110 && !(open[key] && d < 175)) continue;
        if (!open[key]) {
          const c = R.closest(a, a.h, Math.max(a.v, 20), b, 3);
          if (c.d > 62 && (c.dmin > 40 || c.dmin > c.d - 4)) continue;    // yakından geçmeyecek / uzaklaşıyor (çok yakın paralel giden sayılır)
          const w = wAt((a.x + b.x) / 2, (a.y + b.y) / 2), ra = R.classify(a, b, w, t), rb = R.classify(b, a, w, t);
          const give = ra && !rb ? i : rb && !ra ? j : null, rule = give === i ? ra : give === j ? rb : null;
          open[key] = { rule, give, contact: false };
          if (give != null && RULE_TXT[rule]) {
            const [title, text] = RULE_TXT[rule](name(give), name(give === i ? j : i));
            out.push({ t: Math.round(t * 10) / 10, title, text, rule, give: boats[give].id, pair: [boats[i].id, boats[j].id], x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          }
        }
        const o = open[key];
        if (!o.contact && d < 2 * (HULL.half + HULL.r) && hullGap(a, b, HULL) <= 0) {
          o.contact = true;
          const y = o.give != null ? name(o.give) : null;
          out.push({ t: Math.round(t * 10) / 10, title: 'Temas!', text: y ? `${y} yol vermedi ve iki tekne birbirine değdi. ${y} rotasını değiştirmeli: bordalamalı ya da daha erken tramola atmalı.` : 'Tekneler birbirine değdi.', contact: true, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ci: i, cj: j, cGive: o.give, cRule: o.rule });
        }
      }
    }
    return out;
  }

  // önizleme için: her teknenin hesaplanan yolu (taslak ekranında ince çizgi)
  function preview(doc) {
    const scn = compile(doc);
    return { scn, tracks: scn.tracks };
  }

  // ---------- Oynatıcıya ekle: kayıtlılar + adresteki paylaşılan ----------
  function inject(S) {
    const mine = list();
    mine.slice().reverse().forEach((d, i) => S.push(compile(d, { code: `B${i + 1}` })));
    injectShared(S, mine);
    return S;
  }
  // hesap değişti ya da buluttan yeni taktik geldi: kayıtlı taktikleri (u-…) yenile, paylaşılan (s-…) kalır
  function reinject(S) {
    for (let i = S.length - 1; i >= 0; i--) if (S[i].category === CAT && String(S[i].id).startsWith('u-')) S.splice(i, 1);
    const mine = list(), at = S.findIndex(x => x.category === CAT);
    const add = mine.slice().reverse().map((d, i) => compile(d, { code: `B${i + 1}` }));
    if (at >= 0) S.splice(at, 0, ...add); else S.push(...add);
    return S;
  }
  function injectShared(S, mine) {
    let shared = null;
    try { const q = new URLSearchParams(location.search).get('t'); if (q) shared = decode(q); } catch (e) { /* yok */ }
    if (shared && !mine.some(d => d.id === shared.id)) {
      S.push(compile(shared, { id: 's-' + shared.id, code: 'P1', topic: 'Paylaşılan' }));
      if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#s-' + shared.id);
    } else if (shared && !location.hash) history.replaceState(null, '', location.pathname + location.search + '#u-' + shared.id);
    return S;
  }

  // ---------- Bulutta kodla paylaşım (antrenör → sporcu) ----------
  // Yarışlarla aynı koleksiyon ve kural (sailChallenges/{KOD}, kind: 'taktik'): yeni Firestore kuralı gerekmez.
  // Herkes kodla okur; yalnız antrenör (Velora ile giren sahip) oluşturur / siler. Yarış listelerinde kind 'taktik' gizlenir.
  const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from(global.crypto.getRandomValues(new Uint8Array(6)), b => ALPH[b % ALPH.length]).join('');
  let be = null;
  async function backend() {
    const D = global.SailTaskData; if (!D) throw new Error('veri-yok');
    if (!be) { be = D.makeBackend(); await be.init(); }
    return be;
  }
  const cloud = {
    async canShare() { try { const b = await backend(); return global.SailTaskData.isCoach(b); } catch (e) { return false; } },
    async share(doc) {
      const b = await backend(), D = global.SailTaskData;
      if (!D.isCoach(b)) throw Object.assign(new Error('antrenor'), { code: 'not-coach' });
      const d = clean(doc), a = D.acc() || {};
      let code = newCode();
      for (let i = 0; i < 4 && await b.getTask(code).catch(() => null); i++) code = newCode();
      await b.createTask(code, { v: 1, kind: 'taktik', code, name: d.title || 'Adsız taktik', owner: b.uid(), ownerName: String(a.name || '').slice(0, 40),
        state: 'open', tries: 0, due: 0, vis: 'me', boats: d.boats.length, setup: JSON.stringify({ ...d, src: undefined }) });
      return code;
    },
    async open(code) {
      code = String(code || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) throw Object.assign(new Error('kod'), { code: 'bad-code' });
      const b = await backend();
      const t = await b.getTask(code);
      if (!t) throw Object.assign(new Error('yok'), { code: 'not-found' });
      if (t.kind !== 'taktik') throw Object.assign(new Error('yaris'), { code: 'is-race' });
      const d = publess(clean(JSON.parse(t.setup)));
      const old = list().find(x => x.src === code);
      d.id = old ? old.id : uid(); d.src = code;
      if (!canAdd(d.id)) throw Object.assign(new Error('sınır'), { code: 'limit' });
      if (t.ownerName) d.by = String(t.ownerName).slice(0, 40);
      save(d);
      return d.id;
    },
    async mine() { const b = await backend(); return (await b.listMine(b.uid())).filter(t => t.kind === 'taktik').sort((x, y) => (y.at || 0) - (x.at || 0)); },
    async remove(code) { const b = await backend(); await b.deleteTask(code); },
    link(code) {
      const D = global.SailTaskData;
      return `${location.origin}${location.pathname.replace(/[^/]*$/, '')}taktik.html?kod=${code}${D && D.mode === 'yerel' ? '&net=yerel' : ''}`;
    }
  };

  // ---------- Herkese açık taktikler (kullanıcı 2026-11-28) ----------
  // Taktiği oluşturan karar verir: Herkese açık (doc.pub) ve Adım görünsün (doc.showName). Kopya Firestore sailPublic/{uid}_{id}
  // = { v, owner, tid, by (ad ya da null), t, title, data (JSON) }; giriş yapan herkes okur, yalnız sahibi yazar / kaldırır,
  // site sahibi kaldırabilir. Kural: tid sahibin duran taktiklerinde (tac) olmalı. Ana sayfada "Herkesin taktikleri".
  const PUBCAT = 'Herkesin taktikleri';
  // Az okuma / yazma (2026-12-17): otomatik kayıtta kopya her dokunuşta değil 8 sn sonra bir kez yazılır;
  // ana sayfadaki liste 10 dk cihazda saklanır (her açılışta 60 belge okunmaz), yayınlayınca / kaldırınca yenilenir.
  const PUB_WAIT = 8000, PUB_TTL = 10 * 60e3, PUB_CACHE = 'ps.pub.cache.v1';
  const pubTimers = {};
  const pubDrop = () => { try { localStorage.removeItem(PUB_CACHE); } catch (e) { /* yok */ } };
  const pub = {
    later(doc) {
      const id = doc.id; clearTimeout(pubTimers[id] && pubTimers[id].h);
      pubTimers[id] = { doc, h: setTimeout(() => { delete pubTimers[id]; pub.publish(doc).catch(() => {}); }, PUB_WAIT) };
    },
    cancel(id) { if (pubTimers[id]) { clearTimeout(pubTimers[id].h); delete pubTimers[id]; } },
    flushNow() { for (const id of Object.keys(pubTimers)) { const p = pubTimers[id]; pub.cancel(id); pub.publish(p.doc).catch(() => {}); } },
    ready: () => !!(UD() && UD().fire && UD().fire()),
    async publish(doc) {
      pub.cancel(doc.id);
      const F = UD() && UD().fire && UD().fire(); if (!F) throw Object.assign(new Error('giriş'), { code: 'no-cloud' });
      await UD().flush('tactics');                              // önce taktik ve tac listesi buluta (kural buna bakar)
      const a = (global.SailAccess && SailAccess.account()) || {};
      const d = publess(clean(doc)); delete d.updated; delete d.src;
      const by = doc.showName ? String(a.name || '').trim().slice(0, 40) || null : null;
      await F.fs.setDoc(F.fs.doc(F.db, 'sailPublic', F.u + '_' + d.id), { v: 1, owner: F.u, tid: d.id, by, t: Date.now(), title: d.title.slice(0, 60), data: JSON.stringify(d) });
      pubDrop();
    },
    async unpublish(id) {
      const F = UD() && UD().fire && UD().fire(); if (!F) return;
      await F.fs.deleteDoc(F.fs.doc(F.db, 'sailPublic', F.u + '_' + id));
      pubDrop();
    },
    // en yeni max taktik: [{ key, owner, by, t, doc }]
    async list(max = 60) {
      const F = UD() && UD().fire && UD().fire(); if (!F) return [];
      let rows = null;
      try { const c = JSON.parse(localStorage.getItem(PUB_CACHE) || 'null'); if (c && c.max === max && Date.now() - c.at < PUB_TTL && Array.isArray(c.rows)) rows = c.rows; } catch (e) { /* yok */ }
      if (!rows) {
        const q = await F.fs.getDocs(F.fs.query(F.fs.collection(F.db, 'sailPublic'), F.fs.orderBy('t', 'desc'), F.fs.limit(max)));
        rows = []; q.forEach(x => rows.push({ id: x.id, v: x.data() }));
        try { localStorage.setItem(PUB_CACHE, JSON.stringify({ at: Date.now(), max, rows })); } catch (e) { pubDrop(); }
      }
      const out = [];
      rows.forEach(({ id, v }) => { try { const d = publess(clean(JSON.parse(v.data))); out.push({ key: id, owner: v.owner, by: v.by || null, t: v.t, doc: d }); } catch (e) { /* bozuk */ } });
      return out;
    },
    // senaryo listesine: başkalarının açık taktikleri (kendininkiler zaten Taktiklerim'de)
    inject(S, items, me) {
      for (let i = S.length - 1; i >= 0; i--) if (S[i].category === PUBCAT) S.splice(i, 1);
      items.filter(x => x.owner !== me).forEach((x, i) => {
        const d = { ...x.doc, by: x.by || undefined };
        S.push(compile(d, { id: 'p-' + x.key, code: `H${i + 1}`, topic: x.by ? `Hazırlayan: ${x.by}` : 'Hazırlayan: gizli' }));
        const sc = S[S.length - 1]; sc.category = PUBCAT; sc.pub = true; if (!x.doc.text) sc.summary = x.by ? `${x.by} hazırladı ve herkese açtı.` : 'Bir Arvoyo Sailing kullanıcısı hazırladı ve herkese açtı.';
      });
      return S;
    },
  };

  // ---------- Yapay zekaya anlat (kullanıcı 2026-12-16) ----------
  // Velora sunucusu (sesliasistan /api/sailing-taktik, Gemini) anlatımdan plan döner. Rota adımı ya bacak { m, s, len }
  // (seyir + kontra + mesafe; burada o yerin rüzgarına göre noktaya çevrilir) ya da nokta { x, y (, m, s) }; stop → noktada durma.
  // base verilirse (mevcut taktiği değiştirme) id, sınıf ve yayın bilgisi korunur.
  const AI_URL = 'https://sesliasistan.netlify.app/api/sailing-taktik';
  function fromPlan(p, base) {
    const d = Object.assign(base ? { ...base } : blank(), {
      title: p.title || (base && base.title) || '', text: p.text || '', wind: +p.wind || 0, kn: +p.kn || 8, quiz: !!p.quiz,
      marks: p.marks || [], line: p.line || null, notes: p.notes || [], zones: p.zones || [], shifts: p.shifts || [], gusts: []
    });
    d.zones = d.zones.map(cleanZone);
    d.boats = (p.boats || []).slice(0, HARD.boats).map((b, i) => {
      let cur = { x: +b.x, y: +b.y };
      const route = (b.route || []).map(s => {
        let q;
        if (SAILS[s.m] && +s.len > 0) {
          const f = E.fwd(sailHeading(windPt(d, cur), s.m, s.s < 0 ? -1 : 1));
          q = { x: Math.round(cur.x + f.x * s.len), y: Math.round(cur.y + f.y * s.len), m: s.m, s: s.s < 0 ? -1 : 1 };
        } else if (isFinite(+s.x) && isFinite(+s.y)) q = SAILS[s.m] ? { x: +s.x, y: +s.y, m: s.m, s: s.s < 0 ? -1 : 1 } : { x: +s.x, y: +s.y };
        else return null;
        if (+s.stop > 0) q.st = { d: +s.stop, k: 'auto' };
        return (cur = q);
      }).filter(Boolean);
      return { id: ids[i], name: String(b.name || ids[i]).slice(0, 20), color: COLORS[i], x: b.x, y: b.y, role: b.role || '', ...(b.ignore ? { ignore: true } : {}), route };
    });
    const c = clean(d);
    if (base) { c.id = base.id; if (base.pub) c.pub = true; if (base.showName) c.showName = true; c.src = base.src; c.by = base.by; }
    return c;
  }
  // ---------- Hazır senaryodan taktik (kullanıcı 2026-12-17: "hazır senaryoyu taktik tarafına taşıyıp kendi taktiğim olarak düzenleyebileyim") ----------
  // Senaryonun teknelerinin gerçek yolları (track) sadeleştirilip rota noktasına çevrilir: orsadaki bacaklar 'orsa' seyri (rüzgar dönünce
  // rotası da döner), öbürleri serbest nokta; yolda duran tekneye durma noktası. Rüzgar anahtar kareleri → zamanlı dönüşler.
  // Hızlar farklı (senaryonun taban hızı ≠ 50): not ve dönüş zamanları ana teknenin yolda aldığı paya göre taktiğin zamanına taşınır.
  // opts.tracks: senaryo teknelerinin yolları (oynatıcıda hazır; yoksa burada kurulur) · opts.extras: kural motoruyla yüzen filo [{name, color, track}]
  function rdp(P, tol) {
    if (P.length < 3) return P.slice();
    const A = P[0], B = P[P.length - 1], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    let mi = 0, md = -1;
    for (let i = 1; i < P.length - 1; i++) {
      const d = L > 1 ? Math.abs((B.x - A.x) * (A.y - P[i].y) - (A.x - P[i].x) * (B.y - A.y)) / L : Math.hypot(P[i].x - A.x, P[i].y - A.y);
      if (d > md) { md = d; mi = i; }
    }
    if (md <= tol) return [A, B];
    return [...rdp(P.slice(0, mi + 1), tol).slice(0, -1), ...rdp(P.slice(mi), tol)];
  }
  let SLOW = 0.45, OVER = 1.5;
  function arcOf(tr) { let s = 0; return tr.map((p, i) => (i && (s += Math.hypot(p.x - tr[i - 1].x, p.y - tr[i - 1].y)), s)); }
  function fromScenario(scn, opts) {
    opts = opts || {};
    const base = scn.baseSpeed || BASE, wind = scn.wind, wAt = t => E.windAt(wind, t);
    const tracks = opts.tracks || scn.boats.map(b => E.buildTrack(scn, b.start, b.segs, { v0: b.v0 }));
    // tekne sırası: ders tekneleri, senaryonun gri filosu, kural motoruyla yüzen filo; sınır kadar
    const srcs = [];
    scn.boats.forEach((b, i) => { if (!b.crowd && tracks[i]) srcs.push({ b, tr: tracks[i] }); });
    scn.boats.forEach((b, i) => { if (b.crowd && tracks[i]) srcs.push({ b, tr: tracks[i] }); });
    for (const x of opts.extras || []) if (x.track && x.track.length) srcs.push({ b: { name: 'Filo', color: '#b8c7d6', crowd: true, ...x }, tr: x.track });
    const maxB = lim('boats'), maxP = lim('pts');
    // filodan yalnız başlangıçta öbürlerine 40 px'den yakın olmayanlar (sıkışık filo taktikte baştan temas sayılır)
    const use = [];
    for (const x of srcs) {
      if (use.length >= maxB) break;
      if (x.b.crowd && use.some(u => Math.hypot(u.tr[0].x - x.tr[0].x, u.tr[0].y - x.tr[0].y) < 40)) continue;
      use.push(x);
    }
    srcs.splice(0, srcs.length, ...use);
    // senaryodaki harfler korunur (notlar "D bayrağın yanında" der); harfsiz/yinelenen olana boştaki harf
    const ids = srcs.map(x => LETTERS.includes(x.b.id) && !x.b.crowd ? x.b.id : null);
    ids.forEach((v, i) => { if (v && ids.indexOf(v) !== i) ids[i] = null; });
    for (let i = 0; i < ids.length; i++) if (!ids[i]) ids[i] = [...LETTERS].find(L => !ids.includes(L));
    const boats = srcs.map(({ b, tr }, i) => {
      const P = tr.filter((p, k) => k === 0 || k === tr.length - 1 || Math.hypot(p.x - tr[k - 1].x, p.y - tr[k - 1].y) > 0.01);
      // durmalar: hız tabanın %20'sinin altında ≥ 0,8 sn (yolun başındaki bekleme hariç: taktikte tekneler zaten birlikte kalkar)
      const stops = []; let s0 = null, loss = 0;
      tr.forEach((p, k) => {
        const slow = (p.v || 0) < base * SLOW, dt = k ? p.t - tr[k - 1].t : 0;
        if (slow) { if (s0 == null) { s0 = p; loss = 0; } loss += dt * (1 - Math.max(0, p.v || 0) / base); }
        if ((!slow || k === tr.length - 1) && s0 != null) {
          // kaybedilen zaman (taban hızla gitseydi) taktiğin hızına göre; taktikteki durma kendisi de ≈ OVER sn kaybettirir
          const dd = loss * base / BASE - OVER;
          if (dd >= 0.5 && k < tr.length - 1) stops.push({ x: s0.x, y: s0.y, d: dd, first: s0.t < 0.6 });
          s0 = null;
        }
      });
      // başta bekleyen tekne (start öncesi): ilk durmayı başlangıçtan 12 px ileride bir noktaya koy (taktikte tekne oradan kalkar)
      const wait0 = stops[0] && stops[0].first ? stops.shift() : null;
      let pts = null;
      for (const tol of [6, 9, 13, 18, 25, 35, 50, 70]) { pts = rdp(P, tol); if (pts.length - 1 + stops.length <= maxP) break; }
      const st = pts[0], route = [];
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], q = pts[k];
        if (Math.hypot(q.x - a.x, q.y - a.y) < 10) continue;
        // bacağın ortasındaki andaki rüzgara göre: orsadaysa (±7°) orsa seyri
        const ia = tr.indexOf(a), iq = tr.indexOf(q), mid = tr[Math.round((ia + iq) / 2)] || q;
        const brg = bearing(a, q), off = E.norm180(brg - wAt(mid.t));
        // rüzgara orsadan dar giden serbest bacak (dönüş yayının ortası): taktikte araya tramola girerdi → orsa bacağı say
        route.push(Math.abs(Math.abs(off) - E.CLOSE_HAULED) < 7 || Math.abs(off) < E.CLOSE_HAULED ? { x: r1(q.x), y: r1(q.y), m: 'orsa', s: off < 0 ? -1 : 1 } : { x: r1(q.x), y: r1(q.y) });
      }
      // art arda aynı kontrada orsa bacakları (dönüş yayından kalan parçalar) tek bacak olur
      for (let k = route.length - 2; k >= 0; k--) {
        const p = route[k], n = route[k + 1];
        if (p.m === 'orsa' && n.m === 'orsa' && p.s === n.s) route.splice(k, 1);
      }
      // durmayı en yakın rota noktasına bağla (yoksa durduğu yere nokta ekle)
      for (const s of stops) {
        if (route.length >= maxP) break;
        let j = -1, bd = 40;
        route.forEach((p, k) => { const d = Math.hypot(p.x - s.x, p.y - s.y); if (d < bd) { bd = d; j = k; } });
        if (j < 0) {
          // durduğu yerin hangi bacakta olduğunu bul, araya nokta koy
          const all = [{ x: st.x, y: st.y }, ...route]; let bk = route.length, bb = Infinity;
          for (let k = 1; k < all.length; k++) {
            const A = all[k - 1], B = all[k], L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
            const u = Math.max(0, Math.min(1, ((s.x - A.x) * (B.x - A.x) + (s.y - A.y) * (B.y - A.y)) / (L * L)));
            const d = Math.hypot(A.x + (B.x - A.x) * u - s.x, A.y + (B.y - A.y) * u - s.y);
            if (d < bb) { bb = d; bk = k - 1; }
          }
          const nb = route[bk];
          route.splice(bk, 0, nb && nb.m ? { x: r1(s.x), y: r1(s.y), m: nb.m, s: nb.s } : { x: r1(s.x), y: r1(s.y) });
          j = bk;
        }
        route[j] = { ...route[j], st: { d: Math.max(1, Math.min(10, Math.round(s.d * 2) / 2)), k: 'auto' } };
      }
      if (wait0 && route.length && wait0.d >= 0.5) {
        const q = route[0], L = Math.hypot(q.x - st.x, q.y - st.y);
        if (L > 30) route.unshift({ x: r1(st.x + (q.x - st.x) * 12 / L), y: r1(st.y + (q.y - st.y) * 12 / L), ...(q.m ? { m: q.m, s: q.s } : {}), st: { d: Math.min(10, Math.round(wait0.d * 2) / 2), k: 'auto' } });
      }
      return { id: ids[i], name: String(b.name || ids[i]).slice(0, 20), color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : COLORS[i % COLORS.length],
        x: r1(st.x), y: r1(st.y), role: ROLES.includes(b.role) ? b.role : '', route: route.slice(0, maxP) };
    });
    // rüzgar: ilk yön genel; sonraki anahtar karelerdeki değişimler 5°'lik adımlarla zamanlı dönüş
    const w0 = E.norm360(wAt(0)), keys = Array.isArray(wind) ? wind : [], shifts = [];
    let acc = w0;
    for (let k = 1; k < keys.length; k++) {
      const to = E.norm360(keys[k].from), d = Math.round(E.norm180(to - acc) / 5) * 5;
      if (Math.abs(d) < 5) continue;
      shifts.push({ t: keys[k - 1].t, d: Math.max(-40, Math.min(40, d)) }); acc = E.norm360(acc + d);
    }
    const name = scn.name || String(scn.title || '').replace(/^\S+\s*·\s*/, '');
    const steps = (scn.steps || []).filter(s => s.t > 0.2).slice(0, lim('notes'));
    const d = Object.assign(blank(), {
      title: (name + ' (kopya)').slice(0, 60), text: String(scn.summary || '').slice(0, 600), wind: r1(w0), kn: scn.windKn || 8,
      cls: scn.boatClass || prefCls(),
      marks: (scn.marks || []).slice(0, lim('marks')).map(m => ({ x: m.x, y: m.y, zone: m.zone !== false })),
      line: scn.line && scn.line.pin && scn.line.boat ? { pin: scn.line.pin, boat: scn.line.boat, ...(scn.line.pinBoat ? { pinBoat: true } : {}) } : null,
      zones: (scn.zones || []).slice(0, lim('zones')), boats, ref: false,   // hakem kapalı: senaryonun kendi notları kuralı anlatıyor (düzenleyicide açılabilir)
      notes: steps.map(s => ({ t: s.t, text: (s.title ? s.title + ': ' : '') + s.text }))
    });
    // zamanları taşı: senaryodaki t anında ana teknenin yolda aldığı pay → taktikte aynı paya vardığı an
    const main = srcs.findIndex(x => x.b.role === 'dogru'), mi = main >= 0 && main < boats.length ? main : 0;
    let mapT = t => t * base / BASE;
    if (boats.length && srcs[mi]) {
      try {
        const sTr = srcs[mi].tr, sS = arcOf(sTr), c = compile({ ...d, shifts: [], notes: [] }, { raw: true }), tTr = c.tracks[mi], tS = arcOf(tTr);
        const sEnd = sS[sS.length - 1] || 1, tEnd = tS[tS.length - 1] || 1;
        if (sEnd > 20 && tEnd > 20) mapT = t => {
          const p = E.sampleTrack(sTr, t); let k = sTr.findIndex(q => q.t >= p.t); if (k < 0) k = sTr.length - 1;
          const f = Math.min(1, sS[k] / sEnd) * tEnd, j = tS.findIndex(s => s >= f);
          return j < 0 ? tTr[tTr.length - 1].t + Math.max(0, t - sTr[sTr.length - 1].t) : tTr[j].t;
        };
      } catch (e) { /* kaba ölçek */ }
    }
    d.notes = d.notes.map(n => ({ ...n, t: Math.round(mapT(n.t) * 2) / 2 }));
    // dönüşler arası en az 3 sn
    let lastT = -SHIFT_SECS;
    d.shifts = shifts.slice(0, lim('shifts')).map(x => { const t = Math.max(lastT + SHIFT_SECS, Math.round(mapT(x.t) * 2) / 2); lastT = t; return { t, d: x.d }; });
    return clean(d);
  }
  // Sesli kayıt → yazı (Velora /api/transcribe, kullanıcı 2026-12-17). Döner: metin; olmazsa Türkçe hata fırlatır.
  const STT_URL = 'https://sesliasistan.netlify.app/api/transcribe';
  async function veloraToken() {
    const VA = global.VeloraAuth; let tok = null;
    try { if (VA && VA.ready) await VA.ready(); tok = VA && VA.idToken ? await VA.idToken() : null; } catch (e) { tok = null; }
    if (!tok) throw new Error('Yapay zeka için Arvoyo hesabınla giriş yapmış olmalısın.');
    return tok;
  }
  async function aiTranscribe(blob) {
    const tok = await veloraToken();
    const fd = new FormData();
    fd.append('audio', blob, /mp4|m4a|aac/.test(blob.type) ? 'kayit.m4a' : 'kayit.webm');
    fd.append('terms', 'Optimist|ILCA|tramola|kavança|pin|hakem botu|layline|şamandıra|sancak|iskele');
    let res;
    try { res = await fetch(STT_URL, { method: 'POST', headers: { authorization: 'Bearer ' + tok }, body: fd }); }
    catch (e) { throw new Error('Bağlantı kurulamadı. İnternetini kontrol et.'); }
    let j = {}; try { j = await res.json(); } catch (e) { /* boş */ }
    if (!res.ok) throw new Error(j.error || 'Ses yazıya çevrilemedi, tekrar dene.');
    return String(j.text || '').trim();
  }
  // text: kullanıcının anlatımı; current: değiştirilecek taktik (yoksa yeni). Döner: { doc, say } ya da hata fırlatır (mesajı Türkçe).
  // ask: yalnız şimdiki istek (Arvoyo aynı isteği ikinci kez kurmaz, kayıtlı taktiği verir). Hak (2026-12-30): cevaptaki hak durumu
  // SailAccess'e yazılır; hak bitince hata { doldu: true } ile fırlatılır.
  async function aiBuild(text, current, ask) {
    const tok = await veloraToken();
    let res;
    try {
      res = await fetch(AI_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok },
        body: JSON.stringify({ text, ask: ask || text, kid: current && current.ai ? current.ai : undefined, current: current ? clean(current) : null, maxBoats: lim('boats') }) });
    } catch (e) { throw new Error('Bağlantı kurulamadı. İnternetini kontrol et.'); }
    let j = {}; try { j = await res.json(); } catch (e) { /* boş */ }
    const A = global.SailAccess;
    const hakYaz = h => { if (h && A && A.hakSet && A.hak()) A.hakSet({ ...A.hak(), taktik: h }); };
    hakYaz(j.hak);
    if (!res.ok) { const e = new Error(j.error || 'Yapay zeka cevap veremedi, tekrar dene.'); e.doldu = !!j.doldu; throw e; }
    const p = j.plan || {};
    if (!p.boats || !p.boats.length) return { doc: null, say: p.say || 'Anlatımdan bir sahne çıkaramadım. Biraz daha ayrıntı yazar mısın?' };
    const doc = fromPlan(p, current);
    if (j.kid) doc.ai = j.kid;
    return { doc, say: p.say || '', tekrar: !!j.tekrar };
  }

  const api = { _fs: (a, b) => { SLOW = a; OVER = b; }, fromScenario, CAM_VIEWS, camOf, CLASSES, CLASS_NAMES, clsOf, prefCls, watchUrl, shiftsOf, cloud, windPt, zonesOf, cleanZone, STOP_KINDS, STOP_SECS, stopKind, TEMPLATES, fromTemplate, fromPlan, aiBuild, aiTranscribe, AI_URL, isOwner, referee, SAILS, ROLES, snap, resnap, sailHeading, KEY, CAT, COLORS, LETTERS, blank, list, get, save, remove, clean, reinject, encode, decode, shareUrl, compile, preview, inject, legs, bearing, LIMITS, HARD, lim, canAdd };
  // ekleme düğmeleri bu değerlere bakar: role göre (sahip için HARD)
  for (const [k, f] of Object.entries({ MAX_BOATS: 'boats', MAX_MARKS: 'marks', MAX_PTS: 'pts', MAX_NOTES: 'notes', MAX_GUSTS: 'gusts', MAX_ZONES: 'zones', MAX_TACTICS: 'tactics' }))
    Object.defineProperty(api, k, { get: () => lim(f), enumerable: true });
  global.SailTaktik = api;
  api.pub = pub; api.PUBCAT = PUBCAT;
})(typeof window !== 'undefined' ? window : globalThis);
