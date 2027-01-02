/* Taktik oluştur (taktik.html): sahneye tekne, şamandıra, start hattı koy; rüzgarı döndür;
   tekneyi seçip suya dokunarak rotasını çiz; Oynat → senaryo oynatıcısında (index.html#u-…) kurallar ve pis rüzgarla oynar.
   Taslak her değişiklikte bu cihaza kaydedilir (en az bir tekne varsa). Biçim ve derleme: js/taktik-core.js */
(function () {
  const E = SailEngine, T = SailTaktik, NS = 'http://www.w3.org/2000/svg';
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, parent) => {
    if (window.SailPaper) attrs = SailPaper.fix(tag, attrs);   // kâğıt tasarım renkleri (app-shell.js)
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const W = 1000, H = 680, PAD = 24;
  // Çizim alanı parkurun (1000×680) dışına taşabilir: uzaklaştırınca uzun rota çizilir (kullanıcı 2026-11-28)
  const WORLD = { x0: -1000, x1: 2000, y0: -2000, y1: 1400 };
  const clampX = x => Math.max(WORLD.x0 + PAD, Math.min(WORLD.x1 - PAD, x)), clampY = y => Math.max(WORLD.y0 + PAD, Math.min(WORLD.y1 - PAD, y));
  const svg = $('tkSvg');

  // ---------- Taslak ----------
  const qs = new URLSearchParams(location.search);
  let doc = null, fresh = false;
  if (qs.get('id')) doc = T.get(qs.get('id'));
  if (!doc && qs.get('t')) { doc = T.decode(qs.get('t')); if (doc) { doc.id = T.blank().id; fresh = true; } }   // paylaşılan: kendi kopyan
  if (!doc && qs.get('sablon')) { doc = T.fromTemplate(qs.get('sablon')); fresh = true; }   // canlı yarış formundan: "yeni parkur kur"
  if (!doc) { doc = T.blank(); fresh = true; }
  // Kaydetmek yalnız Kaydet ile (kullanıcı 2026-11-28: "Ön izleme taktiği kaydetmesin"). Kaydedilmemiş hâl kaybolmasın diye
  // cihazda hesaba göre taslak olarak durur; sayfa yeniden açılınca (aynı taktik ya da boş sayfa) kaldığı yerden sürer.
  const DRAFT = 'ps.taktik.taslak@' + ((((window.SailAccess && SailAccess.account()) || {}).uid) || 'misafir');
  const sig = d => JSON.stringify({ ...T.clean(d), updated: 0 });
  {
    let dr = null; try { dr = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { /* yok */ }
    const same = dr && dr.id && (qs.get('id') ? dr.id === qs.get('id') : !qs.get('t') && !qs.get('kod') && !qs.get('sablon'));
    if (same && Array.isArray(dr.boats)) { doc = { ...T.blank(), ...dr }; fresh = !T.get(doc.id); }
  }
  doc.shifts = T.shiftsOf(doc); delete doc.shift;   // eski tek dönüş → liste
  doc.cls = T.clsOf(doc);                            // tekne sınıfı taktiğin parçası; eski taktikler Optimist
  let savedSig = (() => { const sv = T.get(doc.id); return sv ? sig(sv) : null; })();   // son kaydedilen hâl
  const dirty = () => !!doc.boats.length && sig(doc) !== savedSig;
  if (qs.get('id') || qs.get('t')) history.replaceState(null, '', location.pathname + (doc && !fresh ? '?id=' + doc.id : ''));
  let sel = null;          // { kind: 'boat'|'mark'|'pin'|'cb'|'zone', i }
  // + Bölge: sonraki sürükleme haritada bölge çizer (şekil son seçilen: daire / dikdörtgen)
  const ZSH_KEY = 'ps.taktik.zsh';
  let zoneMode = false, zShape = (() => { try { return localStorage.getItem(ZSH_KEY) === 'r' ? 'r' : 'c'; } catch (e) { return 'c'; } })();
  // rota çizerken seyir: '' serbest (dokunduğun yer), orsa / apaz / genis / pupa (rüzgara göre açıya oturur)
  // Seyir (kullanıcı 2026-12-17): varsayılan 'oto' = çizginin yönüne göre orsa / apaz / geniş apaz / pupa kendiliğinden seçilir
  const SAIL_KEY = 'ps.taktik.sail2';
  let sail = (() => { try { const v = localStorage.getItem(SAIL_KEY); return v === '' || v === 'oto' || T.SAILS[v] ? v : 'oto'; } catch (e) { return 'oto'; } })();
  // çizilen bacağın rüzgara açısına göre seyir: < 68° orsa (rüzgara daha yakın gidilemez), < 112° apaz, < 158° geniş apaz, üstü pupa
  function autoSail(f, p, w) { const twa = Math.abs(E.norm180(T.bearing(f, p) - w)); return twa < 68 ? 'orsa' : twa < 112 ? 'apaz' : twa < 158 ? 'genis' : 'pupa'; }
  function snapSail(f, p) { const w = T.windPt(doc, f); return T.snap(f, p, w, sail === 'oto' ? autoSail(f, p, w) : sail); }
  const undo = [];         // geri al: önceki hâller (JSON)
  let last = JSON.stringify(doc);
  // Teknenin kendi rota geçmişi (kullanıcı 2026-12-15: "tekneye döndüğümde kendi rotasını adım adım geri alabilmeliyim"):
  // tekne kimliğine göre rotanın önceki hâlleri; başka işler araya girse de o teknenin rotası ayrı geri alınır. Yalnız bu oturumda.
  const rhist = {}, rlast = {};
  const rsig = b => JSON.stringify(b.route);
  function routeTrack(record) {
    for (const b of doc.boats) {
      const k = b.id, now = rsig(b);
      if (record && rlast[k] !== undefined && rlast[k] !== now) { (rhist[k] = rhist[k] || []).push(rlast[k]); if (rhist[k].length > 60) rhist[k].shift(); }
      rlast[k] = now;
    }
  }
  routeTrack(false);
  let prev = null;         // önizleme (hesaplanan yollar)

  // ---------- Kayıt: kendiliğinden (kullanıcı 2026-12-17: "otomatik kaydetme yapsak, genelde öyle kullanılıyor") ----------
  // Her değişiklikten ~1 sn sonra Taktiklerim'e yazılır. Hazır sahne / paylaşılan taktik yalnız açılınca kaydedilmez:
  // kişi bir şey değiştirince (touched) kaydedilir. Sınır dolduysa cihazdaki taslakta kalır ve bir kez uyarılır.
  let saveTimer = 0, touched = !fresh;
  function changed(opts) {
    const now = JSON.stringify(doc);
    if (now !== last && !(opts && opts.noUndo)) { undo.push(last); if (undo.length > 60) undo.shift(); }
    if (now !== last) touched = true;
    last = now;
    routeTrack(!(opts && opts.noUndo));
    prev = null; render();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(keepDraft, opts && opts.now ? 0 : 900);
    saveState();
  }
  function keepDraft() {
    clearTimeout(saveTimer);
    if (touched && dirty() && T.canAdd(doc.id)) { persist(); return; }
    if (touched && dirty() && !T.canAdd(doc.id)) limitNote();
    try { if (dirty()) localStorage.setItem(DRAFT, JSON.stringify(T.clean(doc))); else localStorage.removeItem(DRAFT); } catch (e) { /* yok */ }
  }
  function saveState(msg) {
    $('tkAiB').classList.toggle('hidden', !aiOn());
    const d = dirty();
    $('tkSave').classList.toggle('dirty', d);
    $('tkSave').title = d ? 'Kaydet (kaydedilmemiş değişiklik var)' : savedSig ? 'Kaydedildi' : "Kaydet (Taktiklerim'e)";
    $('tkSaveL').textContent = !d && savedSig ? 'Kaydedildi' : 'Kaydet';
    $('tkSaved').textContent = msg || (!doc.boats.length || !d ? '' : savedSig ? 'Kaydedilmemiş değişiklik' : 'Kaydedilmedi');
  }
  // Kaydet: cihaza hemen yazılır (eşzamanlı), buluta gönderme user-data.js'de arka planda sürer
  function persist() {
    if (!doc.boats.length) return false;
    const r = T.save(doc), ok = r === true;
    if (r === 'limit') { saveState(`Kaydedilmedi: en çok ${T.MAX_TACTICS} taktik`); limitNote(); return false; }
    if (ok) { savedSig = sig(doc); fresh = false; keepDraft(); }
    saveState(ok ? 'Kaydedildi' : 'Kaydedilemedi');
    if (ok && !location.search.includes(doc.id)) history.replaceState(null, '', location.pathname + '?id=' + doc.id);
    return ok;
  }
  // kaydedilmemiş değişiklik varken başka yere geçmeden önce sor: Kaydet / Kaydetme / Vazgeç
  function guard(next) {
    if (dirty() && touched && T.canAdd(doc.id)) persist();
    if (!dirty() || !touched) { next(); return; }
    openDlg('Kaydedilsin mi?', `<p class="tk-p">Bu taktikte kaydetmediğin değişiklikler var. Kaydedelim mi?</p>
      <div class="tk-dlg-a tk-dlg-a2"><button class="tb" data-g="no">Kaydetme</button><button class="tb primary" data-g="yes">Kaydet</button></div>`, b => {
      b.onclick = e => {
        const g = e.target.closest('[data-g]'); if (!g) return;
        if (g.dataset.g === 'yes' && !persist()) { closeDlg(); return; }
        if (g.dataset.g === 'no') { savedSig = sig(doc); try { localStorage.removeItem(DRAFT); } catch (err) { /* yok */ } }
        closeDlg(); next();
      };
    });
  }

  // Taktik sınırı (kullanıcı 2026-11-27: sahip dışında en çok 10 kayıtlı taktik)
  let limitShown = false;
  function limitNote() {
    if (limitShown) return; limitShown = true;
    toast(`En çok ${T.MAX_TACTICS} taktik kaydedebilirsin. Yenisi için Taktiklerim'den birini sil.`);
  }
  if (fresh && !T.canAdd(doc.id)) setTimeout(limitNote, 600);

  // ---------- Ölçek: telefonda dokunma noktaları büyür ----------
  let ui = 1;
  function measure() {
    const r = svg.getBoundingClientRect();
    const k = Math.min(r.width / view.w, r.height / view.h) || 1;   // 1 SVG birimi kaç ekran pikseli
    ui = Math.max(1, Math.min(2.4, 0.75 / k));
  }
  function toSvg(e) {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(svg.getScreenCTM().inverse());
    return { x: q.x, y: q.y };
  }

  // ---------- Yakınlaştır / uzaklaştır / kaydır (kullanıcı 2026-11-28) ----------
  // Görünüm = SVG viewBox (oranı hep 1000:680). Tekerlek ya da iki parmak: parmakların altındaki nokta yerinde kalır.
  // Boş suda sürükle = kaydır (dokunma yine rota noktası koyar). +/− ve Sığdır düğmeleri sahnenin sağ altında.
  const FIT = { x: 0, y: 0, w: W, h: H }, ZMIN = 260, ZMAX = 3000;
  let view = { ...FIT };
  function applyView() { svg.setAttribute('viewBox', `${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.w.toFixed(1)} ${view.h.toFixed(1)}`); render(); placeSel(); }
  // P (sahne noktası) ekranda m (piksel) konumunda dursun, genişlik w olsun
  function viewAt(P, m, w) {
    w = Math.max(ZMIN, Math.min(ZMAX, w)); const h = w * H / W;
    const r = svg.getBoundingClientRect(), s = Math.min(r.width / w, r.height / h) || 1;
    let cx = P.x - (m.clientX - r.left - r.width / 2) / s, cy = P.y - (m.clientY - r.top - r.height / 2) / s;
    cx = Math.max(WORLD.x0, Math.min(WORLD.x1, cx)); cy = Math.max(WORLD.y0, Math.min(WORLD.y1, cy));
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }
  function zoomBy(f) {
    const r = svg.getBoundingClientRect(), m = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    view = viewAt(toSvg(m), m, view.w * f); applyView();
  }
  // Sığdır: parkur + bütün tekneler, rotalar, şamandıralar
  function fitAll(noRender) {
    const b = { x0: 0, y0: 0, x1: W, y1: H }, add = p => { b.x0 = Math.min(b.x0, p.x - 50); b.x1 = Math.max(b.x1, p.x + 50); b.y0 = Math.min(b.y0, p.y - 60); b.y1 = Math.max(b.y1, p.y + 50); };
    doc.boats.forEach(bt => { add(bt); bt.route.forEach(add); }); doc.marks.forEach(add); (doc.gusts || []).forEach(add);
    (doc.zones || []).forEach(z => { const rx = z.sh === 'r' ? z.w / 2 : z.r, ry = z.sh === 'r' ? z.h / 2 : z.r; add({ x: z.x - rx, y: z.y - ry }); add({ x: z.x + rx, y: z.y + ry }); });
    if (doc.line) { add(doc.line.pin); add(doc.line.boat); }
    if (prev && prev.tracks) for (const tr of Object.values(prev.tracks)) if (Array.isArray(tr)) for (let i = 0; i < tr.length; i += 10) add(tr[i]);
    if (b.x0 >= -60 && b.y0 >= -80 && b.x1 <= W + 60 && b.y1 <= H + 60) { view = { ...FIT }; if (!noRender) applyView(); else svg.setAttribute('viewBox', `0 0 ${W} ${H}`); return; }   // hepsi parkurda
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;                    // pay: üstte rüzgar kartı, altta araç çubuğu
    b.x0 -= bw * .06; b.x1 += bw * .06; b.y0 -= bh * .08; b.y1 += bh * .16;
    let w = Math.max(b.x1 - b.x0, (b.y1 - b.y0) * W / H); w = Math.min(ZMAX, w);
    view = { x: (b.x0 + b.x1) / 2 - w / 2, y: (b.y0 + b.y1) / 2 - w * H / W / 2, w, h: w * H / W };
    if (!noRender) applyView(); else svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  }

  // Sahne ayarları (ps.show.v1, app-shell.js SailShow): senaryolar ve taktik oynatmayla ortak (kullanıcı 2026-12-16)
  const showOpt = () => window.SailShow ? SailShow.get() : { wind: true, startLay: false };
  if (window.SailShow) SailShow.watch(() => render());
  // ---------- Canlı sahne (kullanıcı 2026-12-16): kâğıt renkleri kalır, hareket eklenir ----------
  // Hafif döngü: sahne yeniden kurulmaz; yalnız su / rüzgar oklarının sarmalayıcı transform'u ve her teknede salınım (transform),
  // yelken (tek path) ve bumba ucu güncellenir. render() katmanları kurarken başvuruları live'a yazar.
  // 30 kare/sn; sekme gizliyken ve "hareketi azalt" açıkken durur. Sürükleme / iki parmakta tekneler bekler (yalnız su kayar).
  const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  const LIVE = { wind: 0, water: 0, zone: 0, fps: 30 };   // (kullanıcı 2026-12-17) oklar suya sabit: akınca tekneler yana kayıyor gibi görünüyordu      // px/sn
  const live = { boats: [], wind: null, water: null, zones: [], raf: 0, last: 0, t: 0 };
  // kayan katman: rüzgaraltına (d) doğru, per'de bir başa döner (ızgara kendisiyle çakışır)
  function liveMove(o) {
    if (!o || !o.g) return;
    const s = RM.matches ? 0 : (live.t * o.sp) % o.per;
    o.g.setAttribute('transform', s ? `translate(${(o.d.x * s).toFixed(1)},${(o.d.y * s).toFixed(1)})` : '');
  }
  function liveFrame(ts) {
    live.raf = 0;
    if (RM.matches || document.hidden) return;
    live.raf = requestAnimationFrame(liveFrame);
    if (ts - live.last < 1000 / LIVE.fps - 2) return;
    live.last = ts; const t = live.t = ts / 1000;
    liveMove(live.water); liveMove(live.wind); live.zones.forEach(liveMove);
    if (drag || pinch) return;
    for (const b of live.boats) {
      if (!b.sw.isConnected) continue;
      b.sw.setAttribute('transform', `rotate(${Math.sin(t * 0.75 + b.seed * 13).toFixed(2)})`);          // gövde ±1°
      // yelken karnı ve firar yakası (bumba ucu) hafifçe oynar
      const p = { ...b.pose, belly: b.pose.belly * b.L / 27 * (1 + 0.12 * Math.sin(t * 1.3 + b.seed * 11)), beta: b.pose.beta + 1.6 * Math.sin(t * 0.9 + b.seed * 7) };
      const sh = E.sailShape(p, t, b.seed, b.L, b.my);
      b.sail.setAttribute('d', sh.d);
      if (b.boom) { b.boom.setAttribute('x2', sh.tip.x.toFixed(1)); b.boom.setAttribute('y2', sh.tip.y.toFixed(1)); }
    }
  }
  // Sakin sahne (kullanıcı 2026-12-17: akıcılık + göz yorgunluğu): düzenleyicide sürekli hareket yok, döngü başlamaz.
  const CALM = true;
  function liveStart() { if (!CALM && !live.raf && !RM.matches && !document.hidden) live.raf = requestAnimationFrame(liveFrame); }
  function liveStop() { if (live.raf) cancelAnimationFrame(live.raf); live.raf = 0; }
  document.addEventListener('visibilitychange', () => { if (document.hidden) liveStop(); else liveStart(); });
  const rmChange = () => { liveStop(); live.t = 0; if (!RM.matches) liveStart(); render(); };
  if (RM.addEventListener) RM.addEventListener('change', rmChange); else if (RM.addListener) RM.addListener(rmChange);
  // ---------- Çizim ----------
  function drawWind() {
    const g = $('tkWind'); g.innerHTML = '';
    const w = doc.wind, d = E.fwd(w + 180), px = E.fwd(w + 90);
    // kısa, soluk rüzgar okları (kullanıcı 2026-11-28; sağanaklar ileride koyu gösterilecek); görünen alanı kaplar
    // görünen alan: SVG'nin ekrandaki kutusu (dikey ekranda viewBox'tan uzun; oklar her yeri doldursun)
    let vis = { x: view.x, y: view.y, w: view.w, h: view.h };
    try { const r = svg.getBoundingClientRect(); if (r.width && r.height) { const a = toSvg({ clientX: r.left, clientY: r.top }), b = toSvg({ clientX: r.right, clientY: r.bottom }); vis = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; } } catch (e) { /* yok */ }
    const zs = doc.zones || [];
    const sp = 170, step = 220, len = 30, hd = 7, cx0 = vis.x + vis.w / 2, cy0 = vis.y + vis.h / 2;
    // canlı sahne: ok ızgarası rüzgar yönünde 2·step (300) kayınca kendisiyle çakışır → kenarlar bir periyot geniş çizilir
    const R = Math.hypot(vis.w, vis.h) / 2 + 150 + 2 * step, mg = 60 + 2 * step;
    drawSea(vis, w);
    let dd = '';
    for (let i = 0; i * sp < 2 * R; i++) for (let j = 0; j * step < 2 * R; j++) {
      const lat = -R + i * sp + (j % 2) * 85, along = -R + j * step;
      // ızgara dünyaya bağlı kalsın (kaydırınca oklar kaymasın): merkez, aralığın katına yuvarlanır
      const ox = Math.round((cx0 - 500) / (sp * 2)) * sp * 2, oy = Math.round((cy0 - 340) / (step * 2)) * step * 2;
      const cx = 500 + ox + px.x * lat + d.x * along, cy = 340 + oy + px.y * lat + d.y * along;
      if (cx < vis.x - mg || cx > vis.x + vis.w + mg || cy < vis.y - mg || cy > vis.y + vis.h + mg) continue;
      const tx = cx + d.x * len / 2, ty = cy + d.y * len / 2;
      dd += `M${(cx - d.x * len / 2).toFixed(1)} ${(cy - d.y * len / 2).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}` +
        `M${(tx - d.x * hd + px.x * hd * .8).toFixed(1)} ${(ty - d.y * hd + px.y * hd * .8).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx - d.x * hd - px.x * hd * .8).toFixed(1)} ${(ty - d.y * hd - px.y * hd * .8).toFixed(1)}`;
    }
    // bölgelerin içinde genel oklar çizilmez (orada bölgenin kendi okları var): maske sabit, oklar altında kayar
    let wrap = g;
    if (zs.length) {
      const m = el('mask', { id: 'tkWindMask', maskUnits: 'userSpaceOnUse', x: vis.x - mg, y: vis.y - mg, width: vis.w + 2 * mg, height: vis.h + 2 * mg }, g);
      el('rect', { x: vis.x - mg, y: vis.y - mg, width: vis.w + 2 * mg, height: vis.h + 2 * mg, fill: '#fff' }, m);
      zs.forEach(z => z.sh === 'r' ? el('rect', { x: z.x - z.w / 2 - 14, y: z.y - z.h / 2 - 14, width: z.w + 28, height: z.h + 28, rx: 20, fill: '#000' }, m) : el('circle', { cx: z.x, cy: z.y, r: z.r + 14, fill: '#000' }, m));
      wrap = el('g', { mask: 'url(#tkWindMask)' }, g);
    }
    const fg = el('g', {}, wrap); live.wind = { g: fg, d, per: 2 * step, sp: LIVE.wind };
    if (showOpt().wind) el('path', { d: dd, fill: 'none', stroke: 'rgba(29,62,99,.2)', 'stroke-width': 1.6 * ui, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, fg);
    liveMove(live.wind);
    $('tkWindArrow').setAttribute('transform', `rotate(${w})`);
    $('tkWindDeg').textContent = `${Math.round(E.norm360(w))}°`;
    const sh = doc.shifts || [];
    $('tkShiftL').textContent = sh.length === 1 ? `${sh[0].t}. sn ${sh[0].d > 0 ? '↻' : '↺'}${Math.abs(sh[0].d)}°` : sh.length ? `${sh.length} değişim` : 'Zamanla';
    $('tkShift').classList.toggle('on', !!sh.length);
  }
  // Su (kullanıcı 2026-12-16 "canlı sahne"): yumuşak mavi deniz (taktik.css / kagit.css) üstünde rüzgaraltına yavaş kayan beyaz dalga tepeleri.
  // Izgara rüzgar yönüne göre; 2·WROW kayınca kendisiyle çakışır (kesintisiz döngü). Tek path, yalnız sarmalayıcının transform'u değişir.
  const WLAT = 120, WROW = 90;
  function drawSea(vis, w) {
    const g = $('tkSea'); g.innerHTML = '';
    const d = E.fwd(w + 180), px = E.fwd(w + 90), cx0 = vis.x + vis.w / 2, cy0 = vis.y + vis.h / 2, mg = 40 + 2 * WROW;
    const R = Math.hypot(vis.w, vis.h) / 2 + mg;
    const ox = Math.round((cx0 - 500) / (WLAT * 2)) * WLAT * 2, oy = Math.round((cy0 - 340) / (WROW * 2)) * WROW * 2;
    const f = v => v.toFixed(1);
    let dd = '';
    for (let j = 0; j * WROW < 2 * R; j++) for (let i = 0; i * WLAT < 2 * R; i++) {
      const lat = -R + i * WLAT + (j % 2) * WLAT / 2 + ((i * 37 + (j % 2) * 11) % 5 - 2) * 6, along = -R + j * WROW;
      const cx = 500 + ox + px.x * lat + d.x * along, cy = 340 + oy + px.y * lat + d.y * along;
      if (cx < vis.x - mg || cx > vis.x + vis.w + mg || cy < vis.y - mg || cy > vis.y + vis.h + mg) continue;
      dd += E.waveCrest(cx, cy, px, d);
    }
    const fg = el('g', {}, g); live.water = { g: fg, d, per: 2 * WROW, sp: LIVE.water };
    // mavi deniz (kullanıcı 2026-12-16): dalga tepeleri beyaz, göz yormayan
    // (kullanıcı 2026-12-17) beyaz dalga tepeleri kalktı: rüzgar okları ve bölgeler net okunsun
    void dd;
    liveMove(live.water);
  }
  // ---------- Bölgesel rüzgar (kullanıcı 2026-12-13) ----------
  // Bölge: daire ya da dikdörtgen; içinde kendi yönünde koyu oklar, üstünde yön (ve varsa hız). Seçiliyken köşe/kenar tutamağı boyutlar.
  const ZC = '#2f6f5e';
  const zoneLbl = z => `${Math.round(E.norm360(z.d))}°${z.kn ? ` · ${z.kn} kn` : ''}`;
  function drawZones(g) {
    (doc.zones || []).forEach((z, i) => {
      const on = sel && sel.kind === 'zone' && sel.i === i;
      const gg = el('g', { 'data-k': 'zone', 'data-i': i, class: on ? 'tk-drag' : '' }, g);
      const zg = E.drawZone(el, gg, z, { on, ui, label: zoneLbl(z), flow: true, bg: 'rgba(255,255,255,.4)', base: { d: doc.wind, kn: doc.kn } });
      if (zg.zflow) { const o = { g: zg.zflow.g, d: zg.zflow.d, per: zg.zflow.per, sp: LIVE.zone }; live.zones.push(o); liveMove(o); }
      if (on) {   // boyut tutamağı: dairede sağ kenar, dikdörtgende sağ alt köşe
        const hx = z.sh === 'r' ? z.x + z.w / 2 : z.x + z.r, hy = z.sh === 'r' ? z.y + z.h / 2 : z.y;
        const hg = el('g', { 'data-k': 'zh', 'data-i': i, class: 'tk-drag' }, g);
        el('circle', { cx: hx, cy: hy, r: 22 * ui, fill: 'transparent' }, hg);
        el('circle', { cx: hx, cy: hy, r: 8 * Math.min(ui, 1.6), fill: '#fff', stroke: ZC, 'stroke-width': 2.5, 'data-keep': 1 }, hg);
      }
    });
  }
  function drawCourse() {
    const g = $('tkCourse'); g.innerHTML = ''; live.zones = [];
    drawZones(g);
    (doc.gusts || []).forEach((gu, i) => {
      const on = sel && sel.kind === 'gust' && sel.i === i;
      const gg = el('g', { 'data-k': 'gust', 'data-i': i, class: 'tk-drag' + (on ? ' on' : '') }, g);
      el('circle', { cx: gu.x, cy: gu.y, r: gu.r, fill: 'transparent' }, gg);
      E.drawGust(el, gg, { x: gu.x, y: gu.y, r: gu.r }, doc.wind, 0);
      if (on) el('circle', { cx: gu.x, cy: gu.y, r: gu.r + 4, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '5 4' }, gg);
      // rüzgaraltına kayma yönü
      const d = E.fwd(doc.wind + 180), a = { x: gu.x + d.x * (gu.r + 6), y: gu.y + d.y * (gu.r + 6) }, b = { x: a.x + d.x * 34, y: a.y + d.y * 34 };
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: 'rgba(191,219,254,.6)', 'stroke-width': 2, 'stroke-dasharray': '4 4', 'pointer-events': 'none' }, gg);
    });
    if (doc.line) {
      const { pin, boat } = doc.line;
      // pin ve hakem botu layline'ı (sahne ayarı, senaryolarla ortak): kurarken de görünsün
      if (showOpt().startLay) E.drawStartLaylines(el, el('g', { 'pointer-events': 'none' }, g), doc.line, doc.wind, { scale: ui });
      el('line', { x1: pin.x, y1: pin.y, x2: boat.x, y2: boat.y, stroke: '#ffd166', 'stroke-width': 2, 'stroke-dasharray': '10 8', opacity: .9 }, g);
      const pn = el('g', { 'data-k': 'pin', class: 'tk-drag' + (sel && sel.kind === 'pin' ? ' on' : '') }, g);
      if (doc.line.pinBoat) {
        const c = E.pinBoatCenter(doc.line, doc.wind);
        el('circle', { cx: c.x, cy: c.y, r: 30 * ui, fill: 'transparent' }, pn);
        E.drawCommitteeBoat(el, pn).setAttribute('transform', E.pinBoatTransform(doc.line, doc.wind));
        el('text', { x: pin.x, y: pin.y + 60, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 12, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.45)', 'stroke-width': 3 }, pn).textContent = 'Pin teknesi';
      } else {
        el('circle', { cx: pin.x, cy: pin.y, r: 22 * ui, fill: 'transparent' }, pn);
        el('circle', { cx: pin.x, cy: pin.y, r: 7, fill: '#ff8c42', stroke: '#fff', 'stroke-width': 1.5 }, pn);
        el('text', { x: pin.x, y: pin.y + 24, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 12 }, pn).textContent = 'Pin';
      }
      const cg = el('g', { 'data-k': 'cb', class: 'tk-drag' + (sel && sel.kind === 'cb' ? ' on' : '') }, g);
      el('circle', { cx: boat.x, cy: boat.y, r: 28 * ui, fill: 'transparent' }, cg);
      const cb = E.drawCommitteeBoat(el, cg);
      cb.setAttribute('transform', E.committeeBoatTransform(boat.x, boat.y, doc.wind));
      el('text', { x: boat.x + 14, y: boat.y + 60, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 12, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.45)', 'stroke-width': 3 }, cg).textContent = 'Hakem botu';
    }
    doc.marks.forEach((m, i) => {
      const mg = el('g', { 'data-k': 'mark', 'data-i': i, class: 'tk-drag' + (sel && sel.kind === 'mark' && sel.i === i ? ' on' : '') }, g);
      if (m.zone) el('circle', { cx: m.x, cy: m.y, r: 150, fill: 'rgba(255,209,102,0.05)', stroke: '#ffd166', 'stroke-width': 1.5, 'stroke-dasharray': '6 6', 'pointer-events': 'none' }, mg);
      el('circle', { cx: m.x, cy: m.y, r: 24 * ui, fill: 'transparent' }, mg);
      // canlı sahne: şamandıradan yavaş yayılan ince halka (CSS, hareketi azalt açıkken yok)
      el('circle', { cx: m.x, cy: m.y, r: 12, fill: 'none', stroke: '#26262a', 'stroke-opacity': 0.35, 'stroke-width': 1, class: 'tk-ring', 'data-keep': 1, 'pointer-events': 'none', style: `animation-delay:${-(i * 1.3).toFixed(1)}s` }, mg);
      if (sel && sel.kind === 'mark' && sel.i === i) el('circle', { cx: m.x, cy: m.y, r: 16, fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '4 3', class: 'tk-pulse' }, mg);
      el('circle', { cx: m.x, cy: m.y, r: 8, fill: '#ff8c42', stroke: '#fff', 'stroke-width': 1.5 }, mg);
      el('line', { x1: m.x, y1: m.y - 8, x2: m.x, y2: m.y - 26, stroke: '#fff', 'stroke-width': 1.5 }, mg);
      el('path', { d: `M${m.x},${m.y - 26} l 12,4 l -12,4 z`, fill: '#ff8c42' }, mg);
    });
  }
  // seçili tekne: tekne kartı ya da onun bir rota noktası seçiliyken
  const selBoat = i => !!sel && (sel.kind === 'boat' || sel.kind === 'pt') && sel.i === i;
  // Rota çizme kipi (kullanıcı 2026-12-17: "nereye tıklasam rota oluyor, çıkamıyorum"): yalnız bu kip açıkken suya dokunmak
  // nokta koyar / parmakla çizmek rota çizer. Kip: şeritteki "Rota çiz", rotaya dokunmak ya da rotası olmayan yeni tekne.
  // Kip kapalıyken suya dokunmak seçimi kapatır.
  let drawBoat = -1;
  const drawing = () => !!sel && sel.kind === 'boat' && sel.i === drawBoat;
  function drawRoutes() {
    const g = $('tkRoutes'); g.innerHTML = '';
    const h = $('tkHandles'); h.innerHTML = '';
    if (!prev) prev = T.preview(doc);
    doc.boats.forEach((b, i) => {
      const on = selBoat(i);
      const tr = prev.tracks[i], pts = [];
      // hesaplanan yol (zikzaklar dahil): teknenin gerçekten gideceği yer
      for (let k = 0; k < tr.length; k += 4) pts.push(`${tr[k].x.toFixed(0)},${tr[k].y.toFixed(0)}`);
      if (b.route.length) el('polyline', { points: pts.join(' '), fill: 'none', stroke: b.color, 'stroke-width': on ? 3 : 2, opacity: on ? .95 : .6, 'stroke-linejoin': 'round' }, g);
      // her 2 sn bir küçük iz noktası (hız hissi)
      if (b.route.length) for (let t = 2; t < prev.scn.duration; t += 2) { const p = E.sampleTrack(tr, t); el('circle', { cx: p.x, cy: p.y, r: 2.6, fill: b.color, opacity: on ? .9 : .5 }, g); }
      // çizilen noktalar
      if (on) {
        const line = [b, ...b.route].map(p => `${p.x},${p.y}`).join(' ');
        el('polyline', { points: line, fill: 'none', stroke: '#fff', 'stroke-width': 1.5, 'stroke-dasharray': '5 6', opacity: .55 }, g);
      }
      // seçili teknede seyirli bacakların adı (Orsa, Apaz …) bacağın ortasında
      if (on) b.route.forEach((p, k) => {
        if (!T.SAILS[p.m]) return;
        const a = k ? b.route[k - 1] : b, mx = a.x + (p.x - a.x) * .3, my = a.y + (p.y - a.y) * .3, lbl = T.SAILS[p.m].label, w = lbl.length * 6.6 + 12;
        el('rect', { x: mx - w / 2, y: my - 9, width: w, height: 18, rx: 9, fill: 'rgba(255,255,255,.92)', 'pointer-events': 'none' }, g);
        el('text', { x: mx, y: my + 4, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: '#0b1a33' }, g).textContent = lbl;
      });
      // rotaya dokun → tekne seçilir ve rota çizme kipi açılır (geniş, görünmez dokunma alanı)
      if (b.route.length) el('polyline', { points: [b, ...b.route].map(p => `${p.x},${p.y}`).join(' '), fill: 'none', stroke: 'transparent', 'stroke-width': 26 * Math.min(ui, 1.6), 'stroke-linejoin': 'round', 'data-k': 'route', 'data-i': i, 'pointer-events': 'stroke' }, g);
      // bacak ortası tutamağı: çekince oraya yeni nokta girer (bacağı bükmek)
      if (on) b.route.forEach((p, k) => {
        const a = k ? b.route[k - 1] : b; if (Math.hypot(p.x - a.x, p.y - a.y) < 50 * Math.min(ui, 1.6)) return;
        const mg = el('g', { 'data-k': 'mid', 'data-i': i, 'data-j': k, class: 'tk-drag' }, h);
        el('circle', { cx: (a.x + p.x) / 2, cy: (a.y + p.y) / 2, r: 16 * ui, fill: 'transparent' }, mg);
        el('circle', { cx: (a.x + p.x) / 2, cy: (a.y + p.y) / 2, r: 5 * Math.min(ui, 1.6), fill: '#fff', stroke: b.color, 'stroke-width': 2, opacity: .9 }, mg);
      });
      b.route.forEach((p, k) => {
        const pg = el('g', { 'data-k': 'pt', 'data-i': i, 'data-j': k, class: 'tk-drag' }, h);
        el('circle', { cx: p.x, cy: p.y, r: 18 * ui, fill: 'transparent' }, pg);
        if (sel && sel.kind === 'pt' && sel.i === i && sel.j === k) el('circle', { cx: p.x, cy: p.y, r: 15 * Math.min(ui, 1.6), fill: 'none', stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '4 3' }, pg);
        // durma noktası: ‖ 2 sn rozeti
        if (p.st) {
          const z = Math.min(ui, 1.6), tx = `${String(p.st.d).replace('.', ',')} sn`, w = (tx.length * 6.4 + 22) * z, x0 = p.x - w / 2, y0 = p.y - 30 * z;
          const sg = el('g', { opacity: on ? 1 : .8 }, pg);             // rozete dokunmak da noktayı açar
          el('rect', { x: x0, y: y0, width: w, height: 17 * z, rx: 8.5 * z, fill: on ? '#fff' : 'rgba(2,21,38,.78)', stroke: b.color, 'stroke-width': 1.5 }, sg);
          el('rect', { x: x0 + 7 * z, y: y0 + 4.5 * z, width: 2.4 * z, height: 8 * z, fill: on ? '#0b1a33' : '#fff' }, sg);
          el('rect', { x: x0 + 11.2 * z, y: y0 + 4.5 * z, width: 2.4 * z, height: 8 * z, fill: on ? '#0b1a33' : '#fff' }, sg);
          el('text', { x: x0 + 17 * z, y: y0 + 12.5 * z, 'font-size': 10.5 * z, 'font-weight': 800, fill: on ? '#0b1a33' : '#fff' }, sg).textContent = tx;
        }
        el('circle', { cx: p.x, cy: p.y, r: (on ? 9 : 6) * Math.min(ui, 1.6), fill: on ? '#fff' : b.color, stroke: on ? b.color : '#fff', 'stroke-width': on ? 3 : 1.5 }, pg);
        if (on) el('text', { x: p.x, y: p.y + 4 * Math.min(ui, 1.6), 'text-anchor': 'middle', 'font-size': 10 * Math.min(ui, 1.6), 'font-weight': 800, fill: '#0b1a33', 'pointer-events': 'none' }, pg).textContent = k + 1;
      });
    });
    // kural hakemi: karşılaşma yerinde kural rozeti, temasta kırmızı halka
    for (const ev of prev.scn.refEvents || []) {
      if (ev.contact) {
        el('circle', { cx: ev.x, cy: ev.y, r: 22, fill: 'rgba(248,113,113,.18)', stroke: '#f87171', 'stroke-width': 2.5 }, g);
        el('text', { x: ev.x, y: ev.y + 5, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 900, fill: '#fecaca' }, g).textContent = '!';
      } else {
        const lbl = 'K' + ev.rule;
        el('rect', { x: ev.x - 16, y: ev.y - 10, width: 32, height: 20, rx: 6, fill: '#fbbf24', opacity: .95 }, g);
        el('text', { x: ev.x, y: ev.y + 4.5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: '#1d1d1f' }, g).textContent = lbl;
      }
    }
    // kendiliğinden eklenen tramola noktaları
    for (const p of prev.scn.tackPts) {
      el('circle', { cx: p.x, cy: p.y, r: 11, fill: 'rgba(2,21,38,.55)', stroke: p.color, 'stroke-width': 1.5 }, g);
      el('text', { x: p.x, y: p.y + 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 800, fill: '#fff' }, g).textContent = 'T';
    }
  }
  function drawBoats() {
    const g = $('tkBoats'); g.innerHTML = ''; live.boats = [];
    doc.boats.forEach((b, i) => {
      const on = selBoat(i);
      const sb = prev.scn.boats[i], h = sb.start.h;
      const bg = el('g', { 'data-k': 'boat', 'data-i': i, class: 'tk-drag' + (on ? ' on' : '') }, g);
      el('circle', { cx: b.x, cy: b.y, r: 32 * ui, fill: 'transparent' }, bg);
      // seçili tekne belirgin (kullanıcı 2027-01-02): teknenin renginde yumuşak hale + kalın düz beyaz halka + köşe işaretleri; ötekiler soluklaşır.
      // oynatmadaki yeşil (yol hakkı) / kırmızı (temas) halkalarla karışmasın diye beyaz ve düz.
      const anyOn = sel && sel.kind === 'boat';
      if (anyOn && !on) bg.setAttribute('opacity', '.55');
      if (on) {
        el('circle', { cx: b.x, cy: b.y, r: 44, fill: b.color, opacity: .22, 'pointer-events': 'none' }, bg);
        el('circle', { cx: b.x, cy: b.y, r: 38, fill: 'rgba(255,255,255,.06)', stroke: '#fff', 'stroke-width': 3.5, 'pointer-events': 'none' }, bg);
        el('circle', { cx: b.x, cy: b.y, r: 42.5, fill: 'none', stroke: b.color, 'stroke-width': 3, 'pointer-events': 'none' }, bg);
      }
      const tg = el('g', { transform: `translate(${b.x},${b.y}) rotate(${h.toFixed(1)})` }, bg), sw = el('g', {}, tg);
      const seed = E.seedOf(b.id), pose = E.sailPose(h, T.windPt(doc, b), { v: sb.v0, base: 50, t: 0, seed });
      // taktiğin tekne sınıfı (doc.cls); Ayarlar'daki cihaz tercihi yalnız hazır dersler için
      const r = BoatDraw.draw(sw, doc.cls, { color: b.color, pose, t: 0, seed, heading: h, speed: sb.v0 / 50 });
      if (r && r.sail) live.boats.push({ sw, sail: r.sail, boom: r.boom, pose, L: r.L, my: r.my, seed });
      const lbl = b.name || b.id, lw = Math.max(22, lbl.length * 7.4 + 12);
      el('rect', { x: b.x - lw / 2, y: b.y + 30, width: lw, height: 19, rx: 9.5, fill: 'rgba(2,21,38,.78)', stroke: b.color, 'stroke-width': 1.5 }, bg);
      el('text', { x: b.x, y: b.y + 43.5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#fff' }, bg).textContent = lbl;
    });
  }
  // pencereyi küçült (orta kısım kapanır); yeni bir şey seçilince kendiliğinden açılır
  let folded = false, lastSk = '';
  try { folded = localStorage.getItem('ps.taktik.fold') === '1'; } catch (e) { /* yok */ }
  function setFold(f) {
    folded = f; $('tkSide').classList.toggle('folded', f);
    $('tkFold').setAttribute('aria-expanded', !f); $('tkFold').title = f ? 'Pencereyi aç' : 'Pencereyi küçült';
    try { localStorage.setItem('ps.taktik.fold', f ? '1' : '0'); } catch (e) { /* yok */ }
  }
  $('tkFold').onclick = () => setFold(!folded);
  // alt çubuğun yüksekliği (dar ekranda iki sıra olur) → harita onun üstünde biter
  // harita panelin üst kenarında biter (kullanıcı 2026-12-29: alt panel sahnenin önüne gelmesin); panel yüksekliği CSS'te sabit
  const barH = () => { const st = $('tkStage').getBoundingClientRect(), sd = $('tkSide').getBoundingClientRect(); document.body.style.setProperty('--tkbar', Math.max(0, Math.round(st.bottom - sd.top + 6)) + 'px'); };
  addEventListener('resize', () => { barH(); });
  if (window.ResizeObserver) new ResizeObserver(() => { barH(); render(); }).observe($('tkSide')); else barH();
  barH();
  setFold(folded);
  function render() {
    measure();
    const sk = zoneMode ? 'zm' : sel ? `${sel.kind}:${sel.i}:${sel.j}` : '';
    if (sk && sk !== lastSk && folded) setFold(false);
    lastSk = sk;
    if (!prev) prev = T.preview(doc);
    drawWind(); drawCourse(); drawRoutes(); drawBoats(); drawSel(); drawHint();
    $('tkClsL').textContent = T.CLASS_NAMES[doc.cls] || 'Optimist';
    const cam = T.camOf(doc);
    $('tkCam').classList.toggle('on', !!cam.length);
    $('tkCls').classList.toggle('on', !!sel && sel.kind === 'cls'); $('tkCls').setAttribute('aria-pressed', !!sel && sel.kind === 'cls');
    $('tkLine').setAttribute('aria-pressed', !!doc.line); $('tkLine').classList.toggle('on', !!doc.line);
    $('tkAddBoat').disabled = doc.boats.length >= T.MAX_BOATS;
    $('tkAddMark').disabled = doc.marks.length >= T.MAX_MARKS;
    $('tkAddGust').disabled = (doc.gusts || []).length >= T.MAX_GUSTS;
    $('tkAddBoat').title = doc.boats.length >= T.MAX_BOATS ? `En çok ${T.MAX_BOATS} tekne` : '';
    $('tkAddMark').title = doc.marks.length >= T.MAX_MARKS ? `En çok ${T.MAX_MARKS} şamandıra` : '';
    $('tkAddGust').title = (doc.gusts || []).length >= T.MAX_GUSTS ? `En çok ${T.MAX_GUSTS} sağanak` : '';
    const zn = (doc.zones || []).length;
    $('tkAddZone').disabled = zn >= T.MAX_ZONES && !zoneMode;
    $('tkAddZone').title = zn >= T.MAX_ZONES ? `En çok ${T.MAX_ZONES} bölge` : 'Farklı rüzgarın olduğu bölge çiz';
    $('tkAddZone').classList.toggle('on', zoneMode); $('tkAddZone').setAttribute('aria-pressed', zoneMode);
    svg.classList.toggle('zdraw', zoneMode);
    drawZoneList();
    $('tkUndo').disabled = !undo.length;
    drawRef();
    $('tkPrev').disabled = !doc.boats.some(b => b.route.length);
    $('tkSave').disabled = !doc.boats.length;
    if (document.activeElement !== $('tkTitle')) $('tkTitle').value = doc.title;
    if (window.SailTaktikUI && SailTaktikUI.onRender) try { SailTaktikUI.onRender(); } catch (e) { /* yeni düzen (taktik-yeni.js) */ }
  }

  // ---------- Seçili nesne kartı ----------
  // Seçim düğmesi (kullanıcı 2026-12-17: "renkler sürekli açık durmasın, seçili olan görünsün, dokununca açılsın; rol ve diğerleri de öyle"):
  // şeritte yalnız seçili değer görünür; dokununca seçenekler şeridin üstünde küçük bir pencerede açılır (gövdeye eklenir, kaydırma kutusu kesmesin).
  let openPick = null, pickSig = '';
  const pickOpts = {};
  const pop = document.createElement('div'); pop.className = 'tk-pop hidden'; pop.id = 'tkPop'; pop.setAttribute('role', 'menu'); document.body.appendChild(pop);
  const CHEV = '<svg class="tk-pick-c" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // key: seçim adı, label: kısa başlık, val: görünen değer, opts: [[öznitelik, değer, yazı, açıklama?, seçili]]
  function pick(key, label, val, opts, attr) {
    pickOpts[key] = { label, html: opts.map(([a, v, l, d, on]) => `<button class="tk-opt${on ? ' on' : ''}" ${a}="${v}" role="menuitemradio" aria-checked="${!!on}"><span><b>${l}</b>${d ? `<small>${d}</small>` : ''}</span><svg class="tk-opt-k"><use href="#i-check"/></svg></button>`).join('') };
    return `<button class="tk-pick${openPick === key ? ' on' : ''}" data-pk="${key}" aria-haspopup="menu" aria-expanded="${openPick === key}"${attr || ''}><span class="tk-pick-l">${label}</span><b>${val}</b>${CHEV}</button>`;
  }
  function colorPick(b) {
    pickOpts.col = { label: 'Renk', cols: true, html: T.COLORS.map(col => `<button class="tk-col${col === b.color ? ' on' : ''}" data-col="${col}" style="background:${col}" aria-label="Renk"></button>`).join('') };
    return `<button class="tk-pick tk-pick-dot${openPick === 'col' ? ' on' : ''}" data-pk="col" title="Rengi değiştir" aria-label="Rengi değiştir" aria-expanded="${openPick === 'col'}"><span class="tk-dot" style="background:${b.color}"></span>${CHEV}</button>`;
  }
  function placePop() {
    const btn = openPick && $('tkSel').querySelector(`[data-pk="${openPick}"]`), o = openPick && pickOpts[openPick];
    if (!btn || !o) { pop.classList.add('hidden'); pop.innerHTML = ''; return; }
    pop.innerHTML = `<div class="tk-pop-t">${o.label}</div><div class="${o.cols ? 'tk-pop-cols' : 'tk-pop-list'}">${o.html}</div>`;
    pop.classList.remove('hidden');
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
    pop.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + 'px';
    if (r.top - h - 8 >= 8 || r.top > vh / 2) { pop.style.top = ''; pop.style.bottom = (vh - r.top + 8) + 'px'; }
    else { pop.style.bottom = ''; pop.style.top = (r.bottom + 8) + 'px'; }
  }
  function closePick() { if (openPick) { openPick = null; drawSel(); } }
  document.addEventListener('pointerdown', e => { if (openPick && !pop.contains(e.target) && !e.target.closest('[data-pk]')) closePick(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openPick) closePick(); });
  addEventListener('resize', closePick);
  // Ayar şeridi düzeni (kullanıcı 2026-12-16: "solda bilgi, sağda düğmeler; kapatma hepsinde aynı yerde, sağ üstte"):
  // kart yazıldıktan sonra öğeler iki sütuna taşınır: başlık + açıklama solda, seçimler ve düğmeler sağa yaslı; ✕ hep sağ üst köşede.
  function layoutSel() {
    const c = $('tkSel'); if (c.classList.contains('hidden') || c.querySelector(':scope > .tk-sel-info, :scope > .ty-sh')) return;   // .ty-sh: yeni düzenin ortak kartı (taktik-yeni.js)
    const info = document.createElement('div'), ctl = document.createElement('div');
    info.className = 'tk-sel-info'; ctl.className = 'tk-sel-ctl';
    const x = c.querySelector('[data-a="close"], [data-a="zcancel"]');
    for (const n of [...c.children]) {
      if (n.classList.contains('tk-lbl')) { const g = document.createElement('div'); g.className = 'tk-grp'; const nx = n.nextElementSibling; g.appendChild(n); if (nx) g.appendChild(nx); ctl.appendChild(g); }
      else if (n.classList.contains('tk-sel-h') || n.classList.contains('tk-sel-p')) info.appendChild(n);
      else if (n.parentNode === c) ctl.appendChild(n);
    }
    c.append(info, ctl);
    if (x) { x.className = 'tk-sel-x'; x.title = 'Kapat'; x.setAttribute('aria-label', 'Kapat'); c.appendChild(x); }
  }
  function drawSel() { selCard(); layoutSel(); placePop(); }
  function selCard() {
    const c = $('tkSel');
    // tekne adı yazılırken kart yeniden kurulmasın: yoksa her harfte odak (ve iPad'de klavye) kaybolur (kullanıcı 2026-12-15)
    if (!zoneMode && sel && sel.kind === 'boat' && document.activeElement && document.activeElement.id === 'tkBoatName' && c.dataset.bi === String(sel.i)) return;
    c.dataset.bi = sel && sel.kind === 'boat' ? String(sel.i) : '';
    const sig = zoneMode ? 'z' : sel ? [sel.kind, sel.i, sel.j].join(':') : '';
    if (sig !== pickSig) { pickSig = sig; openPick = null; }
    if (zoneMode) {
      c.classList.remove('hidden');
      c.innerHTML = `<div class="tk-sel-h"><span class="tk-zi ${(zoneMode ? zShape : (doc.zones[sel.i] || {}).sh) || 'c'}"></span><b class="tk-sel-t">Yeni bölge</b>
          <button class="tk-ic sm" data-a="zcancel" title="Vazgeç" aria-label="Vazgeç"><svg><use href="#i-close"/></svg></button></div>
        ${pick('zsh', 'Şekil', zShape === 'r' ? 'Dikdörtgen' : 'Daire', [['c', 'Daire'], ['r', 'Dikdörtgen']].map(([k, l]) => ['data-zsh', k, l, '', zShape === k]))}
        <p class="tk-sel-p">Haritada sürükleyerek çiz.</p>`;
      return;
    }
    if (!sel || !['boat', 'mark', 'gust', 'pin', 'pt', 'zone', 'cls'].includes(sel.kind)) { c.classList.add('hidden'); c.innerHTML = ''; return; }
    c.classList.remove('hidden'); c.dataset.kind = sel.kind;
    if (sel.kind === 'cls') {   // tekne sınıfı (kullanıcı 2026-12-16): taktiğin parçası, bütün teknelere
      const ilca = doc.cls !== 'optimist';
      c.innerHTML = `<div class="tk-sel-h"><b class="tk-sel-t">Tekne sınıfı</b>
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        ${pick('cls', 'Sınıf', T.CLASS_NAMES[doc.cls], T.CLASSES.map(k => ['data-cls', k, T.CLASS_NAMES[k], '', doc.cls === k]))}
        <p class="tk-sel-p">Bu taktikteki bütün tekneler <b>${T.CLASS_NAMES[doc.cls]}</b>. Hız yazısı (knot) bu sınıfa göre. Mesafeler aynı kalır: 1 tekne boyu, şamandıra çevresi 3 boy.</p>`;
      return;
    }
    if (sel.kind === 'zone') {
      // Bölge ayar paneli (kullanıcı 2026-12-18: "daha büyük düğmeler, rüzgar yönü ve şiddeti bir çubukla, daha profesyonel"):
      // solda pusula (oku parmakla çevir), yanında yön çubuğu (genel rüzgara göre ±90°) ve hız çubuğu + Hafif / Genel / Sert.
      const z = (doc.zones || [])[sel.i]; if (!z) { sel = null; return drawSel(); }
      c.innerHTML = `<div class="tk-sel-h"><span class="tk-zi ${z.sh || 'c'}"></span><b class="tk-sel-t">Bölge ${sel.i + 1}</b>
          ${pick('zsh', 'Şekil', z.sh === 'r' ? 'Dikdörtgen' : 'Daire', [['c', 'Daire'], ['r', 'Dikdörtgen']].map(([k, l]) => ['data-zsh', k, l, '', z.sh === k]))}
          <button class="tb danger" data-a="del" title="Bölgeyi sil" aria-label="Bölgeyi sil"><svg><use href="#i-trash"/></svg><span>Sil</span></button>
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        <div class="tk-zp">
          <div class="tk-zp-dir">
            <svg class="tk-dial" viewBox="-60 -60 120 120" role="slider" aria-label="Bölgedeki rüzgarın yönü" tabindex="0"></svg>
            <div class="tk-zp-col">
              <div class="tk-zp-h"><span>Rüzgar yönü</span><b data-zv="d"></b></div>
              <div class="tk-zp-row">
                <button class="tk-zb" data-zd="-5" title="5° sola" aria-label="5° sola"><svg><use href="#i-rot-l"/></svg></button>
                <input type="range" class="tk-rng" data-zr="d" min="-90" max="90" step="5" aria-label="Genel rüzgara göre yön farkı">
                <button class="tk-zb" data-zd="5" title="5° sağa" aria-label="5° sağa"><svg><use href="#i-rot-r"/></svg></button>
              </div>
              <div class="tk-zp-sc"><span>90° sola</span><button data-zd="g">Genel</button><span>90° sağa</span></div>
            </div>
          </div>
          <div class="tk-zp-kn">
            <div class="tk-zp-h"><span>Rüzgar hızı</span><b data-zv="kn"></b></div>
            <div class="tk-zp-row">
              <button class="tk-zb" data-zkn="-1" title="Azalt" aria-label="Azalt"><svg><use href="#i-minus"/></svg></button>
              <input type="range" class="tk-rng" data-zr="kn" min="3" max="25" step="1" aria-label="Bölgedeki rüzgar hızı (knot)">
              <button class="tk-zb" data-zkn="1" title="Artır" aria-label="Artır"><svg><use href="#i-plus"/></svg></button>
            </div>
            <div class="tk-zp-q"><button data-zkn="h">Hafif</button><button data-zkn="g">Genel</button><button data-zkn="s">Sert</button></div>
          </div>
        </div>`;
      zoneUi(c, z);
      return;
    }
    if (sel.kind === 'pt') {
      const b = doc.boats[sel.i], p = b && b.route[sel.j]; if (!p) { sel = b ? { kind: 'boat', i: sel.i } : null; return drawSel(); }
      const a = sel.j ? b.route[sel.j - 1] : b, wa = T.windPt(doc, a), twa = Math.abs(E.norm180((T.SAILS[p.m] ? T.sailHeading(wa, p.m, p.s) : T.bearing(a, p)) - wa));
      const st = p.st, real = st ? T.stopKind(st.k, twa) : null, downwind = twa > 120;
      const how = !st ? 'Tekne burada durmadan geçer. Durması için süre seç.'
        : real === 'ruzgar' ? `Orsalayıp başını rüzgara çevirir: yelken boşalır, tekne durur.${downwind ? ' Pupadan rüzgara dönmek uzun sürer.' : ''}`
        : downwind ? '<b>Pupada durulmaz:</b> yelken boşalsa da rüzgarı tutar. Tekne önce apaza orsalar, sonra iskotayı boşaltır.'
        : twa < 70 ? 'Kafayı biraz açıp apaza döner, iskotayı tamamen boşaltır: yelken pırpırlar, tekne durur.'
        : 'Apazda iskotayı tamamen boşaltır: yelken pırpırlar, tekne durur.';
      c.innerHTML = `<div class="tk-sel-h"><span class="tk-dot" style="background:${b.color}"></span><b class="tk-sel-t">${esc(b.name || 'Tekne ' + b.id)} · ${sel.j + 1}. nokta</b>
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        ${pick('stopd', 'Burada dur', st ? st.d + ' sn' : 'Durmaz', [[0, 'Durmaz'], ...T.STOP_SECS.map(v => [v, v + ' sn'])].map(([v, l]) => ['data-stopd', v, l, '', (st ? st.d : 0) === v]))}
        ${st ? pick('stopk', 'Nasıl', T.STOP_KINDS[st.k] || T.STOP_KINDS.auto, Object.entries(T.STOP_KINDS).map(([k, l]) => ['data-stopk', k, l, '', st.k === k])) : ''}
        <p class="tk-sel-p">${how}${st ? ' Sonra 3-4 sn’de yeniden hızlanır.' : ''}</p>
        <div class="tk-sel-a">
          <button class="tb" data-a="boat">‹ Tekne</button>
          <button class="tb danger" data-a="delpt" title="Noktayı sil" aria-label="Noktayı sil"><svg><use href="#i-trash"/></svg><span>Noktayı sil</span></button>
        </div>`;
    } else if (sel.kind === 'boat') {
      const b = doc.boats[sel.i]; if (!b) { sel = null; return drawSel(); }
      const n = b.route.length;
      const SAILN = [['oto', 'Otomatik', 'Çizdiğin yöne göre orsa, apaz, geniş apaz ya da pupa'], ['', 'Serbest', 'Çizdiğin yoldan gider'], ...Object.entries(T.SAILS).map(([k, v]) => [k, v.label, { orsa: 'Rüzgara olabildiğince yakın', apaz: 'Rüzgar yandan', genis: 'Rüzgar arka yandan', pupa: 'Rüzgar tam arkadan' }[k] || ''])];
      const ROLES = [['', 'Otomatik', 'Kurala göre belirlenir'], ['hak', 'Hak sahibi', 'Öteki tekne yol verir'], ['yol', 'Yol verir', 'Bu tekne kaçar']];
      const IGN = [['', 'Kurala uyar', 'Gerekirse arkadan geçer ya da açılır'], ['1', 'Yol vermez', 'Rotasından çıkmaz: temas gösterilir']];
      c.innerHTML = `<div class="tk-sel-h">${colorPick(b)}
          <input class="tk-name" id="tkBoatName" maxlength="20" value="${esc(b.name || '')}" placeholder="Tekne ${esc(b.id)}" aria-label="Teknenin adı">
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        ${pick('sail', 'Seyir', (SAILN.find(o => o[0] === sail) || SAILN[0])[1], SAILN.map(([k, l, d]) => ['data-sail', k, l, d, k === sail]))}
        ${pick('role', 'Rolü', (ROLES.find(o => o[0] === (b.role || '')) || ROLES[0])[1], ROLES.map(([k, l, d]) => ['data-role', k, l, d, (b.role || '') === k]))}
        ${pick('ign', 'Karşılaşınca', IGN[b.ignore ? 1 : 0][1], IGN.map(([k, l, d]) => ['data-ign', k, l, d, !!b.ignore === !!k]))}
        <div class="tk-sel-a">
          <button class="tb tk-drawb${drawing() ? ' on' : ''}" data-a="draw" title="${drawing() ? 'Rota çizmeyi bitir' : 'Suya dokunarak ya da parmağınla rota çiz'}" aria-pressed="${drawing()}"><svg><use href="#${drawing() ? 'i-check' : 'i-route'}"/></svg><span>${drawing() ? 'Bitti' : 'Rota çiz'}</span></button>
          <button class="tb" data-a="rundo" ${(rhist[b.id] || []).length || n ? '' : 'disabled'} title="Bu teknenin rotasındaki son değişikliği geri al"><svg><use href="#i-undo"/></svg><span>Rotayı geri al</span></button>
          <button class="tb" data-a="clear" ${n ? '' : 'disabled'} title="Rotayı sil"><svg><use href="#i-route-x"/></svg><span>Rotayı sil</span></button>
          <button class="tb danger" data-a="del" title="Tekneyi sil"><svg><use href="#i-trash"/></svg><span>Tekne</span></button>
        </div>`;
      $('tkBoatName').oninput = e => { b.name = e.target.value; changed(); };
    } else if (sel.kind === 'gust') {
      const gu = (doc.gusts || [])[sel.i]; if (!gu) { sel = null; return drawSel(); }
      c.innerHTML = `<div class="tk-sel-h"><span class="tk-dot" style="background:#1e3a5f"></span><b class="tk-sel-t">Sağanak</b>
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        <p class="tk-sel-p">Rüzgar burada daha sert. İçine giren tekne hızlanır. Sağanak rüzgarla birlikte yavaşça aşağı kayar.</p>
        ${(() => { const GR = [[70, 'Küçük'], [100, 'Orta'], [140, 'Büyük']], cur = GR.find(([r]) => Math.abs(gu.r - r) < 15); return pick('gr', 'Büyüklük', cur ? cur[1] : 'Özel', GR.map(([r, l]) => ['data-gr', r, l, '', cur && cur[0] === r])); })()}
        <div class="tk-sel-a"><button class="tb danger" data-a="del" title="Sağanağı sil" aria-label="Sağanağı sil"><svg><use href="#i-trash"/></svg><span>Sağanağı sil</span></button></div>`;
    } else if (sel.kind === 'pin') {
      if (!doc.line) { sel = null; return drawSel(); }
      c.innerHTML = `<div class="tk-sel-h"><span class="tk-dot" style="background:#ff8c42"></span><b class="tk-sel-t">Start hattının pin ucu</b>
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        ${pick('pinb', 'Pin ucu', doc.line.pinBoat ? 'Tekne' : 'Şamandıra', [['', 'Şamandıra'], ['1', 'Tekne']].map(([k, l]) => ['data-pinb', k, l, '', !!doc.line.pinBoat === !!k]))}
        <p class="tk-sel-p">Büyük yarışlarda pin ucunda şamandıra yerine bir tekne (pin teknesi) durabilir. Sürükleyerek yerini değiştir.</p>`;
    } else {
      const m = doc.marks[sel.i]; if (!m) { sel = null; return drawSel(); }
      c.innerHTML = `<div class="tk-sel-h"><span class="tk-dot" style="background:#ff8c42"></span><b class="tk-sel-t">Şamandıra</b>
          <button class="tk-ic sm" data-a="close" title="Bitti" aria-label="Bitti"><svg><use href="#i-close"/></svg></button></div>
        <label class="tk-sw"><input type="checkbox" id="tkZone" ${m.zone ? 'checked' : ''}><span>Bölge çemberi (3 tekne boyu)</span></label>
        <div class="tk-sel-a"><button class="tb danger" data-a="del" title="Şamandırayı sil" aria-label="Şamandırayı sil"><svg><use href="#i-trash"/></svg><span>Şamandırayı sil</span></button></div>`;
      $('tkZone').onchange = e => { m.zone = e.target.checked; changed(); };
    }
    placeSel();
  }
  // (2026-12-13) kart artık sağdaki / alttaki tek panelin içinde: yüzen kart ve sürükleme kalktı
  function placeSel() { /* panel içinde: yer hesaplamak gerekmez */ }
  // ---------- Bölge paneli: çubuklar ve pusula (kart yeniden kurulmadan, sürüklerken canlı) ----------
  const ZQ = 4;   // Hafif / Sert: genelden 4 kn
  function zoneUi(c, z) {
    const df = () => Math.round(E.norm180(z.d - doc.wind));
    const put = () => {
      const d = df(), kn = z.kn || doc.kn, dk = kn - doc.kn;
      c.querySelector('[data-zv="d"]').innerHTML = `${Math.round(E.norm360(z.d))}° <small>${d ? `${Math.abs(d)}° ${d > 0 ? 'sağa' : 'sola'}` : 'genelle aynı'}</small>`;
      c.querySelector('[data-zv="kn"]').innerHTML = `${kn} kn <small>${dk ? `genelden ${Math.abs(dk)} kn ${dk > 0 ? 'sert' : 'hafif'}` : 'genelle aynı'}</small>`;
      const rd = c.querySelector('[data-zr="d"]'), rk = c.querySelector('[data-zr="kn"]');
      rd.value = Math.max(-90, Math.min(90, d)); rk.value = kn;
      rd.style.setProperty('--p', ((+rd.value + 90) / 180 * 100) + '%');
      rk.style.setProperty('--p', ((+rk.value - 3) / 22 * 100) + '%');
      c.querySelectorAll('[data-zkn="h"],[data-zkn="g"],[data-zkn="s"]').forEach(q => q.classList.toggle('on', q.dataset.zkn === (dk < 0 ? 'h' : dk > 0 ? 's' : 'g')));
      c.querySelector('[data-zd="g"]').classList.toggle('on', !d);
      dial(c.querySelector('.tk-dial'), z.d, doc.wind);
    };
    let raf = 0;
    const live = () => {   // harita: yalnız çizim (geri al ve kayıt bırakınca)
      put(); if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; prev = T.preview(doc); drawWind(); drawCourse(); drawRoutes(); drawBoats(); drawZoneList(); });
    };
    c.querySelectorAll('.tk-rng').forEach(r => {
      r.oninput = () => {
        if (r.dataset.zr === 'd') z.d = E.norm360(doc.wind + +r.value);
        else { const v = +r.value; if (v === doc.kn) delete z.kn; else z.kn = v; }
        live();
      };
      r.onchange = () => changed();
    });
    const sv = c.querySelector('.tk-dial');
    const ang = e => { const b = sv.getBoundingClientRect(); return Math.atan2(e.clientX - (b.left + b.width / 2), -(e.clientY - (b.top + b.height / 2))) * 180 / Math.PI; };
    sv.onpointerdown = e => {
      e.preventDefault(); sv.setPointerCapture(e.pointerId); sv.classList.add('on');
      const set = ev => { z.d = E.norm360(Math.round((ang(ev) + 180) / 5) * 5); live(); };   // ok rüzgarın gittiği yönü gösterir: rüzgar tersinden gelir
      set(e);
      sv.onpointermove = set;
      sv.onpointerup = sv.onpointercancel = () => { sv.onpointermove = sv.onpointerup = sv.onpointercancel = null; sv.classList.remove('on'); changed(); };
    };
    sv.onkeydown = e => { const k = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (k) { e.preventDefault(); z.d = E.norm360(z.d + k); changed(); } };
    put();
  }
  // pusula: genel rüzgar soluk, bölge rüzgarı kalın ok; ok rüzgarın estiği yöne bakar (haritadaki oklar gibi)
  function dial(sv, d, w) {
    const P = (a, r) => { const t = (a - 180) * Math.PI / 180; return [Math.sin(t) * r, -Math.cos(t) * r]; };
    const arrow = (a, r, cls) => { const [x1, y1] = P(a + 180, r), [x2, y2] = P(a, r), [hx, hy] = P(a, r - 12), t = (a - 180 + 90) * Math.PI / 180, ox = Math.sin(t) * 8, oy = -Math.cos(t) * 8;
      return `<g class="${cls}"><line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}"/><path d="M${x2.toFixed(1)} ${y2.toFixed(1)} L${(hx + ox).toFixed(1)} ${(hy + oy).toFixed(1)} L${(hx - ox).toFixed(1)} ${(hy - oy).toFixed(1)}Z"/></g>`; };
    let t = '';
    for (let a = 0; a < 360; a += 15) { const [x1, y1] = P(a + 180, a % 90 ? 50 : 46), [x2, y2] = P(a + 180, 54); t += `<line class="tk-dt${a % 90 ? '' : ' big'}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; }
    const [kx, ky] = P(d, 36);
    sv.innerHTML = `<circle class="tk-dr" r="56"/>${t}${Math.round(E.norm180(d - w)) ? arrow(w, 30, 'tk-dg') : ''}${arrow(d, 36, 'tk-da')}<circle class="tk-dk" cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="9"/>`;
    sv.setAttribute('aria-valuenow', Math.round(E.norm360(d)));
  }
  function selClick(e) {
    // yalnız kartın içindeki öğeler (sayfa kökünde data-role gibi öznitelikler var: html[data-role="sahip"])
    const box = e.currentTarget, near = q => { const n = e.target.closest(q); return n && box.contains(n) ? n : null; };
    const pk = near('[data-pk]');
    if (pk) { openPick = openPick === pk.dataset.pk ? null : pk.dataset.pk; drawSel(); return; }
    if (box === pop) { if (!near('button')) return; openPick = null; }   // seçenek seçilince pencere kapanır
    const cb = near('[data-cls]');
    if (cb) {
      const v = cb.dataset.cls === 'ilca' ? (doc.cls !== 'optimist' ? doc.cls : 'ilca6') : cb.dataset.cls;
      if (T.CLASSES.includes(v) && v !== doc.cls) { doc.cls = v; changed(); }
      return;
    }
    const sb = near('[data-sail]');
    if (sb) { sail = sb.dataset.sail; try { localStorage.setItem(SAIL_KEY, sail); } catch (er) { /* yok */ } drawSel(); render(); return; }
    const pb = near('[data-pinb]');
    if (pb && doc.line) { if (pb.dataset.pinb) doc.line.pinBoat = true; else delete doc.line.pinBoat; changed(); return; }
    const gr = near('[data-gr]');
    if (gr && sel && sel.kind === 'gust') { doc.gusts[sel.i].r = +gr.dataset.gr; changed(); return; }
    const zs = near('[data-zsh]');
    if (zs) {
      zShape = zs.dataset.zsh; try { localStorage.setItem(ZSH_KEY, zShape); } catch (er) { /* yok */ }
      const z = sel && sel.kind === 'zone' && doc.zones[sel.i];
      if (z && z.sh !== zShape) {   // şekil değişir, kapladığı alan aşağı yukarı aynı kalır
        if (zShape === 'r') { z.w = z.h = Math.round(z.r * 1.8); delete z.r; } else { z.r = Math.round(Math.max(z.w, z.h) / 2); delete z.w; delete z.h; }
        z.sh = zShape; changed();
      } else drawSel();
      return;
    }
    const zd = near('[data-zd]');
    if (zd && sel && sel.kind === 'zone') { const z = doc.zones[sel.i]; z.d = zd.dataset.zd === 'g' ? doc.wind : E.norm360(z.d + +zd.dataset.zd); changed(); return; }
    const zk = near('[data-zkn]');
    if (zk && sel && sel.kind === 'zone') {
      const z = doc.zones[sel.i];
      if (zk.dataset.zkn === 'g') delete z.kn;
      else if (zk.dataset.zkn === 'h' || zk.dataset.zkn === 's') { const v = Math.max(3, Math.min(25, doc.kn + (zk.dataset.zkn === 's' ? ZQ : -ZQ))); if (v === doc.kn) delete z.kn; else z.kn = v; }
      else { const v = Math.max(3, Math.min(25, (z.kn || doc.kn) + +zk.dataset.zkn)); if (v === doc.kn) delete z.kn; else z.kn = v; }
      changed(); return;
    }
    const ig = near('[data-ign]');
    if (ig && sel && sel.kind === 'boat') { if (ig.dataset.ign) doc.boats[sel.i].ignore = true; else delete doc.boats[sel.i].ignore; changed(); return; }
    const rb = near('[data-role]');
    if (rb && sel && sel.kind === 'boat') { doc.boats[sel.i].role = rb.dataset.role; changed(); return; }
    const col = near('[data-col]');
    if (col && sel && sel.kind === 'boat') { doc.boats[sel.i].color = col.dataset.col; changed(); return; }
    const sd = near('[data-stopd]'), sk = near('[data-stopk]');
    if ((sd || sk) && sel && sel.kind === 'pt') {
      const p = doc.boats[sel.i].route[sel.j];
      if (sd) { const v = +sd.dataset.stopd; if (v) p.st = { d: v, k: p.st ? p.st.k : 'auto' }; else delete p.st; }
      else if (p.st) p.st.k = sk.dataset.stopk;
      changed(); return;
    }
    const a = near('[data-a]'); if (!a) return;
    if (a.dataset.a === 'zcancel') { zoneMode = false; render(); return; }
    if (!sel) return;
    const act = a.dataset.a;
    if (act === 'close') { sel = null; render(); return; }
    if (sel.kind === 'pt') {
      if (act === 'boat') { sel = { kind: 'boat', i: sel.i }; render(); return; }
      if (act === 'delpt') { doc.boats[sel.i].route.splice(sel.j, 1); sel = { kind: 'boat', i: sel.i }; }
      changed(); return;
    }
    if (sel.kind === 'boat') {
      const b = doc.boats[sel.i];
      if (act === 'draw') { drawBoat = drawing() ? -1 : sel.i; render(); return; }
      if (act === 'rundo') {
        const h = rhist[b.id] || [];
        if (h.length) { b.route = JSON.parse(h.pop()); rlast[b.id] = rsig(b); }   // geçmişe yeniden yazılmasın
        else if (b.route.length) { b.route.pop(); rlast[b.id] = rsig(b); }
        else return;
      }
      else if (act === 'undo') b.route.pop();
      else if (act === 'clear') b.route = [];
      else if (act === 'del') { doc.boats.splice(sel.i, 1); sel = null; drawBoat = -1; }
    } else if (act === 'del' && sel.kind === 'gust') { doc.gusts.splice(sel.i, 1); sel = null; }
    else if (act === 'del' && sel.kind === 'zone') { doc.zones.splice(sel.i, 1); sel = null; }
    else if (act === 'del') { doc.marks.splice(sel.i, 1); sel = null; }
    changed();
  }
  $('tkSel').addEventListener('click', selClick);
  pop.addEventListener('click', selClick);

  // bölge listesi: dokun → seç ve düzenle (tekne seçiliyken gizli, panel sade kalsın)
  function drawZoneList() {
    const box = $('tkZones'), zs = doc.zones || [];
    const show = zs.length > 1 && !zoneMode && !!sel && sel.kind === 'zone';   // bölgeler arasında geçiş: yalnız bir bölge seçiliyken
    box.classList.toggle('hidden', !show);
    if (!show) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="tk-zl-h">Rüzgar bölgeleri</div>' + zs.map((z, i) => `<button class="tk-zr${sel && sel.kind === 'zone' && sel.i === i ? ' on' : ''}" data-zi="${i}"><i class="${z.sh}"></i>Bölge ${i + 1}<small>${zoneLbl(z)}</small></button>`).join('');
  }
  $('tkZones').addEventListener('click', e => {
    const r = e.target.closest('[data-zi]'); if (!r || !e.currentTarget.contains(r)) return;
    const i = +r.dataset.zi, z = doc.zones[i]; if (!z) return;
    sel = { kind: 'zone', i }; zoneMode = false;
    // görünmüyorsa bölgeyi ekrana getir
    if (z.x < view.x || z.x > view.x + view.w || z.y < view.y || z.y > view.y + view.h) { view = { ...view, x: z.x - view.w / 2, y: z.y - view.h / 2 }; applyView(); }
    else render();
  });
  $('tkAddZone').onclick = () => {
    if (zoneMode) { zoneMode = false; render(); return; }
    if ((doc.zones || []).length >= T.MAX_ZONES) return;
    zoneMode = true; sel = null; render();
  };

  // hakem özeti: kaç karşılaşma, kaç temas; dokununca liste
  function drawRef() {
    const b = $('tkRef'), ev = (prev && prev.scn.refEvents) || [];
    const meet = ev.filter(e => !e.contact).length, hit = ev.filter(e => e.contact).length;
    const show = doc.ref !== false && doc.boats.filter(x => x.route.length).length >= 2;
    b.classList.toggle('hidden', !show);
    if (!show) return;
    b.classList.toggle('bad', hit > 0); b.classList.toggle('good', !hit && meet > 0);
    b.innerHTML = hit ? `<b>!</b><span class="tk-rl">${hit} temas</span><span class="tk-rs">${hit} temas</span>`
      : meet ? `<b>✓</b><span class="tk-rl">Temas yok · ${meet} kural</span><span class="tk-rs">${meet} kural</span>`
      : '<b>–</b><span class="tk-rl">Karşılaşma yok</span><span class="tk-rs">Yok</span>';
    b.title = 'Kural hakemi: ' + (hit ? hit + ' temas' : meet ? 'temas yok, ' + meet + ' kural karşılaşması' : 'karşılaşma yok');
  }
  $('tkRef').onclick = () => {
    const ev = (prev && prev.scn.refEvents) || [];
    openDlg('Kural hakemi', ev.length ? `<div class="tk-rows">${ev.map(e => `<div class="tk-row"><span class="tk-ev ${e.contact ? 'bad' : ''}">${e.contact ? '!' : 'K' + e.rule}</span>
        <span class="tk-row-t"><b>${esc(e.title)} · ${e.t.toFixed(1)} sn</b><small class="wrap">${esc(e.text)}</small></span></div>`).join('')}</div>
        <p class="tk-p small">Hakem, tekneler yaklaşınca kimin yol vermesi gerektiğini yazar. Oynatırken bu yazılar bilgi kartında çıkar.</p>`
      : '<p class="tk-p">Tekneler birbirine yaklaşmıyor. Rotaları kesiştir, hakem kimin yol vermesi gerektiğini söylesin.</p>');
  };

  function drawHint() {
    const h = $('tkHint');
    let t = '';
    if (zoneMode) t = '';
    else if (!doc.boats.length) t = '<b>1.</b> <b>Tekne</b> ekle. <b>2.</b> Tekneye dokun. <b>3.</b> Suya dokunarak rotasını çiz.';
    else if (!doc.boats.some(b => b.route.length)) t = sel && sel.kind === 'boat' ? 'Suya dokun: teknenin gideceği noktayı koy.' : 'Bir tekneye dokun, sonra Rota çiz ile rotasını çiz.';
    h.innerHTML = t; h.classList.toggle('hidden', !t);
  }

  // ---------- Ekleme ----------
  function freeSpot(y0) {
    for (let k = 0; k < 40; k++) {
      const x = 500 + ((k % 2 ? 1 : -1) * Math.ceil(k / 2)) * 90, y = y0 - Math.floor(k / 9) * 80;
      if (x < 60 || x > 940) continue;
      const near = doc.boats.some(b => Math.hypot(b.x - x, b.y - y) < 70) || doc.marks.some(m => Math.hypot(m.x - x, m.y - y) < 70);
      if (!near) return { x, y };
    }
    return { x: 500, y: y0 };
  }
  $('tkAddBoat').onclick = () => {
    if (doc.boats.length >= T.MAX_BOATS) return;
    const used = doc.boats.map(b => b.id), id = [...T.LETTERS].find(l => !used.includes(l));
    const usedCol = doc.boats.map(b => b.color), color = T.COLORS.find(c => !usedCol.includes(c)) || T.COLORS[0];
    const p = freeSpot(doc.line ? Math.min(540, Math.max(doc.line.pin.y, doc.line.boat.y) + 60) : 520);
    doc.boats.push({ id, name: '', color, x: p.x, y: p.y, route: [] });
    sel = { kind: 'boat', i: doc.boats.length - 1 }; drawBoat = sel.i;
    changed();
  };
  $('tkAddGust').onclick = () => {
    doc.gusts = doc.gusts || [];
    if (doc.gusts.length >= T.MAX_GUSTS) return;
    // rüzgarüstünde, sahnenin bir yanında
    const x = doc.gusts.length % 2 ? 260 : 740, y = 300;
    doc.gusts.push({ x, y, r: 100 });
    sel = { kind: 'gust', i: doc.gusts.length - 1 };
    changed();
  };
  $('tkAddMark').onclick = () => {
    if (doc.marks.length >= T.MAX_MARKS) return;
    const p = freeSpot(doc.marks.length ? 300 : 150);
    doc.marks.push({ x: p.x, y: p.y, zone: true });
    sel = { kind: 'mark', i: doc.marks.length - 1 };
    changed();
  };
  $('tkLine').onclick = () => {
    if (doc.line) doc.line = null;
    else {
      // rüzgara dik, sahnenin altında
      // tekneler varsa en öndekinin biraz rüzgarüstüne
      const r = E.fwd(doc.wind + 90), top = doc.boats.length ? Math.min(...doc.boats.map(b => b.y)) - 60 : 460, c = { x: 500, y: Math.max(200, top) };
      doc.line = { pin: { x: clampX(c.x - r.x * 190), y: clampY(c.y - r.y * 190) }, boat: { x: clampX(c.x + r.x * 190), y: clampY(c.y + r.y * 190) } };
    }
    if (sel && (sel.kind === 'pin' || sel.kind === 'cb')) sel = null;
    if (doc.line) sel = { kind: 'pin' };     // pin ucu seçeneği (şamandıra / tekne) hemen görünsün
    changed();
  };
  function setDoc(d) { d.cls = T.clsOf(d); doc = d; touched = false; sel = null; undo.length = 0; for (const k in rhist) delete rhist[k]; for (const k in rlast) delete rlast[k]; routeTrack(false); last = JSON.stringify(doc); const sv = T.get(d.id); savedSig = sv ? sig(sv) : null; prev = null; fitAll(true); }
  $('tkCls').onclick = () => { zoneMode = false; sel = sel && sel.kind === 'cls' ? null : { kind: 'cls' }; render(); };
  $('tkUndo').onclick = () => {
    if (!undo.length) return;
    const d = JSON.parse(undo.pop()); last = JSON.stringify(d);
    doc = d; if (sel && (((sel.kind === 'boat' || sel.kind === 'pt') && !doc.boats[sel.i]) || (sel.kind === 'mark' && !doc.marks[sel.i]) || (sel.kind === 'gust' && !(doc.gusts || [])[sel.i]) || (sel.kind === 'zone' && !(doc.zones || [])[sel.i]))) sel = null;
    changed({ noUndo: true });
  };
  // Yeni taktik: önce nasıl başlanacağını sor (kullanıcı 2026-12-16: "yeni taktik oluşturacaksam önce onu sorması gerekiyor her zaman").
  // Sayfa yeni taktik için açılınca (id/t/kod/liste yoksa) bu pencere kendiliğinden çıkar; taslak varsa ilk kart "Kaldığın yerden devam".
  const tplThumb = d => {
    const z = (d.zones || []).map(q => q.sh === 'r' ? `<rect x="${q.x - q.w / 2}" y="${q.y - q.h / 2}" width="${q.w}" height="${q.h}" rx="18" class="z"/>` : `<circle cx="${q.x}" cy="${q.y}" r="${q.r}" class="z"/>`).join('');
    const m = (d.marks || []).map(q => `${q.zone ? `<circle cx="${q.x}" cy="${q.y}" r="150" class="mz"/>` : ''}<circle cx="${q.x}" cy="${q.y}" r="16" class="m"/>`).join('');
    const l = d.line ? `<line x1="${d.line.pin.x}" y1="${d.line.pin.y}" x2="${d.line.boat.x}" y2="${d.line.boat.y}" class="l"/><circle cx="${d.line.pin.x}" cy="${d.line.pin.y}" r="12" class="m"/><rect x="${d.line.boat.x - 6}" y="${d.line.boat.y - 18}" width="34" height="36" rx="6" class="m"/>` : '';
    const bt = (d.boats || []).map(b => `<polyline points="${[b, ...b.route].map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ')}" stroke="${b.color}" class="r"/><circle cx="${b.x}" cy="${b.y}" r="20" fill="${b.color}"/>`).join('');
    const sh = (d.shifts || []).length ? '<g class="w"><path d="M930 40 v60 M915 82 l15 18 15-18"/><path d="M880 70 a50 50 0 0 1 30 -32" /></g>' : '<g class="w"><path d="M930 40 v60 M915 82 l15 18 15-18"/></g>';
    return `<svg viewBox="0 0 1000 680" aria-hidden="true">${z}${m}${l}${bt}${sh}</svg>`;
  };
  function newDlg(startup) {
    const draft = startup && doc.boats.length ? doc : null;
    openDlg('Yeni taktik', `<p class="tk-p">Nasıl başlayalım? Hazır bir sahne seç ya da boş başla. Sonra her şeyi değiştirebilirsin.</p>
      <div class="tk-tpl">${draft ? `<button class="tk-tpl-b tk-tpl-cont" data-tpl="_devam">${tplThumb(draft)}<b>Kaldığın yerden devam</b><small>${esc(draft.title || 'Adsız taktik')} · ${draft.boats.length} tekne</small></button>` : ''}
        ${aiOn() ? `<button class="tk-tpl-b tk-tpl-ai" data-tpl="_yz"><span class="tk-ai-art"><svg><use href="#i-spark"/></svg></span><b>Yapay zekaya anlat</b><small>Durumu yaz, sahneyi o kursun. Sonra istediğin gibi değiştir.</small></button>` : ''}
        ${T.TEMPLATES.map(t => `<button class="tk-tpl-b" data-tpl="${t.id}">${tplThumb(T.fromTemplate(t.id))}<b>${esc(t.label)}</b><small>${esc(t.desc)}</small></button>`).join('')}</div>`, b => {
      b.onclick = e => {
        const tb = e.target.closest('[data-tpl]'); if (!tb) return;
        const tpl = tb.dataset.tpl;
        if (tpl === '_devam') { closeDlg(); return; }
        if (tpl === '_yz') { if (hakBitti()) { closeDlg(); paketAc(); return; } guard(() => { setDoc(T.fromTemplate('bos')); history.replaceState(null, '', location.pathname); changed({ now: true }); aiOpen(true); }); return; }
        guard(() => { setDoc(T.fromTemplate(tpl)); history.replaceState(null, '', location.pathname); closeDlg(); changed({ now: true }); });
      };
    });
  }
  $('tkNew').onclick = () => newDlg(false);

  // ---------- Yapay zekaya anlat (kullanıcı 2026-12-16: "bir şey anlatacağım, onunla ilgili taktik oluşturacak") ----------
  // Velora'nın yapay zekası (sesliasistan /api/sailing-taktik) anlatımdan sahne kurar; mevcut taktik varsa onu değiştirebilir.
  // Kimler kullanır (2026-12-30 paket hakları): site sahibi ve Arvoyo'nun hak verdiği herkes (antrenör, kulüp; Başlangıç'ta 1 hak).
  // Sporcu tarafında (hak.taktik null) görünmez. Sayaç ve sınır Arvoyo sunucusunda (sesliasistan /api/sailing-taktik).
  function HAK() { return window.SailAccess && SailAccess.hak ? SailAccess.hak() : null; }
  function aiOn() { return T.isOwner() || !!(HAK() && HAK().taktik); }
  // kalan hak yazısı ("Kalan hak: 1", "Bu ay 12 hak kaldı"); sınırsızda boş
  function hakYazi() {
    const t = HAK() && HAK().taktik;
    if (!t || t.kalan == null) return '';
    if (!t.kalan) return 'Taktik hakkın kalmadı';
    return t.paketli ? `${t.kalan} taktik hakkın var` : `${t.kalan} taktik hakkın var · Başlangıç`;
  }
  function hakBitti() { const t = HAK() && HAK().taktik; return !T.isOwner() && !!t && t.kalan === 0; }
  const paketAc = () => window.SailAccess && SailAccess.paketGate && SailAccess.paketGate('Taktik hakkın bitti', 'Başlangıç paketinde 1 taktik hakkı var. Arvoyo\'da paket alınca yılda 100 taktik kurabilirsin.');
  const AI_EX = [
    'Start hattında pin avantajlı. Üç tekne pine gider, biri hakem botundan çıkar ve geride kalır.',
    'İki tekne orsada karşılaşıyor: A sancak kontra, B iskele kontra. B, A\'nın kıçından bordalayarak geçer.',
    'Rüzgar 10. saniyede 15° sağa döner. Sağdaki tekne tramola atıp kazanır, soldaki devam edip kaybeder.',
    'Orsa şamandırasına üç tekne yaklaşıyor. İçerideki tekne Kural 18 ile yer ister, dışarıdakiler yer verir.'
  ];
  // Sohbet kutusu (kullanıcı 2026-12-17: "aynı taktiği birkaç defa soru sorarak geliştirebilmeliyim"): harita açık kalır,
  // her mesaj o anki taktiği değiştirir (tekne yoksa yeni kurar). Son istekler bağlam olarak birlikte gider. Her adım Geri al ile döner.
  const AI_FIX = [
    'Teknelerin arasını biraz aç.',
    'Start hattını biraz uzat ve rüzgara dik yap.',
    'Kaybeden teknenin neden kaybettiğini anlatan bir not ekle.',
    'Bir tekne daha ekle, o da yanlış yapsın.'
  ];
  const ai = { msgs: [], busy: false, id: null, rec: null };
  const aiP = $('tkAiP'), aiList = $('tkAiList'), aiTa = $('tkAiTa'), aiGo = $('tkAiGo');
  function aiDraw() {
    const last = ai.msgs.length - 1;
    aiList.innerHTML = ai.msgs.length ? ai.msgs.map((m, i) => m.who === 'sen'
        ? `<div class="tk-ai-m sen">${esc(m.text)}</div>`
        : `<div class="tk-ai-m yz${m.err ? ' err' : ''}"><span class="tk-ai-av"><svg><use href="#i-spark"/></svg></span><div><p>${esc(m.text)}</p>${m.undo && i === last ? '<button class="tk-ai-undo" data-u="1"><svg><use href="#i-undo"/></svg>Geri al</button>' : ''}</div></div>`).join('')
      : `<div class="tk-ai-empty"><span class="tk-ai-big"><svg><use href="#i-spark"/></svg></span><b>${doc.boats.length ? 'Bu taktikte ne değişsin?' : 'Hangi durumu kuralım?'}</b>
         <p>${doc.boats.length ? 'Yaz ya da mikrofona söyle. Her mesajında sahneyi düzeltirim; beğenmezsen Geri al.' : 'Tekneleri, rüzgarı, startı ya da şamandırayı, kimin doğru kimin yanlış yaptığını anlat. Sonra mesaj mesaj düzeltiriz.'}</p>
         <div class="tk-ai-ex">${(doc.boats.length ? AI_FIX : AI_EX).map((t, i) => `<button class="tk-ai-chip" data-ex="${i}">${esc(t.split('.')[0])}</button>`).join('')}</div></div>`;
    if (ai.busy) aiList.insertAdjacentHTML('beforeend', `<div class="tk-ai-m yz wait"><span class="tk-ai-av"><svg><use href="#i-spark"/></svg></span><div><p>${ai.busy === 'ses' ? 'Sesini yazıya çeviriyorum' : 'Sahneyi kuruyorum'}<span class="tk-ai-dots"><i></i><i></i><i></i></span></p></div></div>`);
    aiList.scrollTop = aiList.scrollHeight;
    aiTa.disabled = !!ai.busy;
    aiTa.placeholder = aiP.classList.contains('mini') ? 'Değişiklik iste…' : doc.boats.length ? 'Ne değişsin? Ör. B daha geç tramola atsın' : 'Durumu anlat…';
    const hy = hakYazi();
    $('tkAiSub').textContent = (doc.boats.length ? `${doc.title || 'Adsız taktik'} · ${doc.boats.length} tekne` : 'Taktiği birlikte kuralım') + (hy ? ` · ${hy}` : '');
    aiComp();
  }
  // yazı kutusu: içeriğe göre büyür (en çok 6 satır); gönder düğmesi yazı varken yeşil
  function aiComp() {
    aiTa.style.height = 'auto'; aiTa.style.height = Math.min(aiTa.scrollHeight, 150) + 'px';
    const rec = !!ai.rec;
    $('tkAiComp').classList.toggle('rec', rec);
    aiGo.disabled = !!ai.busy || (!rec && aiTa.value.trim().length < 2);
  }
  // İnce şerit (kullanıcı 2026-12-17: "sahne kurulunca kutu bütün sahneyi kapatıyor"): sahne kurulunca kutu
  // haritanın altında ince bir şerite iner: son cevap + Geri al + "Değişiklik iste" kutusu. Kutuya dokununca yeniden büyür.
  function aiMini(on) {
    aiP.classList.toggle('mini', on);
    document.body.classList.toggle('tk-ai-on', !on); document.body.classList.toggle('tk-ai-mini', on);
    aiDraw(); fitAll();
  }
  function aiOpen(fresh) {
    if (fresh || ai.id !== doc.id) { ai.msgs = []; ai.id = doc.id; }
    menuOpen(false); closeDlg(); sel = null; render();
    aiP.classList.remove('hidden'); aiMini(false);
    setTimeout(() => aiTa.focus(), 50);
  }
  function aiClose() { if (ai.rec) $('tkAiCancel').click(); aiP.classList.add('hidden'); aiP.classList.remove('mini'); document.body.classList.remove('tk-ai-on', 'tk-ai-mini'); fitAll(); }
  function aiGrow() { if (!aiP.classList.contains('mini')) return; sel = null; render(); aiMini(false); setTimeout(() => aiTa.focus(), 50); }
  aiTa.addEventListener('focus', aiGrow);
  $('tkAiGrow').onclick = aiGrow;
  aiList.onclick = e => {
    const c = e.target.closest('[data-ex]'); if (c) { aiTa.value = (doc.boats.length ? AI_FIX : AI_EX)[+c.dataset.ex]; aiComp(); aiTa.focus(); return; }
    if (e.target.closest('[data-u]')) { $('tkUndo').click(); const m = ai.msgs[ai.msgs.length - 1]; if (m) { m.undo = false; m.text += ' (geri alındı)'; } aiDraw(); }
  };
  async function aiSend() {
    const text = aiTa.value.trim();
    if (ai.busy) return;
    if (text.length < 4) { aiTa.focus(); return; }
    const editIt = doc.boats.length > 0;
    const before = ai.msgs.filter(m => m.who === 'sen' && !m.err).slice(-4).map(m => '- ' + m.text);
    const req = (before.length ? `Daha önce istediklerim (taktiğe uygulandı):\n${before.join('\n')}\n\nŞİMDİKİ İSTEĞİM: ` : '') + text;
    ai.msgs.push({ who: 'sen', text }); aiTa.value = ''; ai.busy = true; aiDraw();
    if (window.SailTrack) SailTrack.log('taktik_ai', { edit: editIt, n: text.length, turn: ai.msgs.length });
    let r = null, err = '', doldu = false;
    try { r = await T.aiBuild(req.slice(-1500), editIt ? doc : null, text); } catch (e) { err = e.message || 'Olmadı, tekrar dene.'; doldu = !!e.doldu; }
    ai.busy = false;
    if (err || !r.doc) { ai.msgs.push({ who: 'yz', text: err || r.say, err: true }); aiDraw(); if (doldu) paketAc(); return; }
    if (editIt) { r.doc.updated = doc.updated; doc = r.doc; sel = null; changed({ now: true }); fitAll(); }
    else { setDoc(r.doc); touched = true; history.replaceState(null, '', location.pathname); changed({ now: true }); }
    ai.id = doc.id;
    ai.msgs.forEach(m => { m.undo = false; });
    ai.msgs.push({ who: 'yz', text: r.say || 'Tamam, sahneyi güncelledim.', undo: true });
    if (ai.msgs.length > 40) ai.msgs.splice(0, ai.msgs.length - 40);
    aiTa.blur(); aiMini(true);   // kurulan sahne hemen net görünsün
  }
  aiGo.onclick = () => (ai.rec ? recStop(true) : aiSend());
  aiTa.addEventListener('input', aiComp);
  aiTa.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); aiSend(); } });
  // ---- Sesli kayıt (kullanıcı 2026-12-17): mikrofon → kayıt (dalga + süre) → ✓ ile bitir, yazıya çevrilip kutuya gelir; ↑ ile hemen gönderilir ----
  const wave = $('tkAiWave'); wave.innerHTML = '<i></i>'.repeat(28);
  const bars = [...wave.children];
  async function recStart() {
    if (ai.busy || ai.rec) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) { ai.msgs.push({ who: 'yz', text: 'Bu cihazda ses kaydı açılamıyor. Yazarak anlatabilirsin.', err: true }); aiDraw(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { ai.msgs.push({ who: 'yz', text: 'Mikrofona izin verilmedi. Ayarlardan izin verip tekrar dene ya da yazarak anlat.', err: true }); aiDraw(); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    let ctx = null, an = null, buf = null;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); an = ctx.createAnalyser(); an.fftSize = 256; ctx.createMediaStreamSource(stream).connect(an); buf = new Uint8Array(an.fftSize); } catch (e) { an = null; }
    const rec = ai.rec = { mr, stream, chunks, ctx, t0: Date.now(), raf: 0, hist: [] };
    const tick = () => {
      if (ai.rec !== rec) return;
      const s = Math.floor((Date.now() - rec.t0) / 1000);
      $('tkAiTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      let v = 0.15;
      if (an) { an.getByteTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x - 128)); v = Math.min(1, 0.08 + m / 60); }
      rec.hist.push(v); if (rec.hist.length > bars.length) rec.hist.shift();
      bars.forEach((b, i) => { const h = rec.hist[rec.hist.length - bars.length + i]; b.style.transform = `scaleY(${h == null ? 0.1 : h})`; });
      if (s >= 90) { recStop(false); return; }       // en çok 90 sn
      rec.raf = requestAnimationFrame(tick);
    };
    mr.start(250); tick(); aiComp();
    if (window.SailTrack) SailTrack.log('taktik_ai_ses', {});
  }
  function recEnd() {
    const rec = ai.rec; if (!rec) return null;
    cancelAnimationFrame(rec.raf); ai.rec = null;
    rec.stream.getTracks().forEach(t => t.stop()); if (rec.ctx) rec.ctx.close().catch(() => {});
    return rec;
  }
  // send: yazıya çevrilince hemen gönder (↑); değilse yazı kutuya gelir, düzeltip gönderirsin (✓)
  function recStop(send) {
    const rec = ai.rec; if (!rec) return;
    rec.mr.onstop = async () => {
      recEnd();
      const blob = new Blob(rec.chunks, { type: rec.mr.mimeType || 'audio/webm' });
      if (Date.now() - rec.t0 < 700 || blob.size < 1500) { aiDraw(); return; }
      ai.busy = 'ses'; aiDraw();
      let text = '', err = '';
      try { text = await T.aiTranscribe(blob); } catch (e) { err = e.message; }
      ai.busy = false;
      if (err || !text) { ai.msgs.push({ who: 'yz', text: err || 'Sesini anlayamadım, tekrar dener misin?', err: true }); aiDraw(); return; }
      aiTa.value = (aiTa.value.trim() ? aiTa.value.trim() + ' ' : '') + text; aiDraw();
      if (send) aiSend(); else aiTa.focus();
    };
    try { rec.mr.stop(); } catch (e) { recEnd(); aiDraw(); }
    aiComp();
  }
  $('tkAiMic').onclick = recStart;
  $('tkAiStop').onclick = () => recStop(false);
  $('tkAiCancel').onclick = () => { const rec = ai.rec; if (!rec) return; rec.mr.onstop = null; try { rec.mr.stop(); } catch (e) { /* yok */ } recEnd(); aiComp(); };
  $('tkAiX').onclick = aiClose;
  $('tkAi').onclick = () => aiOpen(false);
  // Arvoyo'dan hak durumu gelince yapay zeka düğmesi ve kalan hak yazısı yenilenir
  document.addEventListener('sail-hak', () => { saveState(); if (!aiP.classList.contains('hidden')) aiDraw(); });
  $('tkAiB').onclick = () => (aiP.classList.contains('hidden') ? aiOpen(false) : aiP.classList.contains('mini') ? aiGrow() : aiClose());

  const rotWind = d => { doc.wind = E.norm360(doc.wind + d); (doc.zones || []).forEach(z => { z.d = E.norm360(z.d + d); }); doc.boats.forEach(b => T.resnap(b, doc)); changed(); };
  $('tkWindL').onclick = () => rotWind(-10);
  // Zamanla rüzgar değişimi (kullanıcı 2026-12-15: "şu sürede rüzgar şu tarafa dönsün", birden çok kez):
  // her satır "X. saniyede N° sağa/sola döner" (bir öncekine göre); dönüş 3 sn sürer. Yere bağlı rüzgar için haritada Bölge çizilir.
  $('tkShift').onclick = () => {
    let list = (doc.shifts || []).map(x => ({ ...x }));
    const dur = (prev && prev.scn.duration) || 10, max = T.lim('shifts');
    const dirTxt = d => d === 0 ? 'dönmez' : `${Math.abs(d)}° ${d > 0 ? 'sağa' : 'sola'}`;
    openDlg('Rüzgar değişimleri', '<div id="tkShBox"></div>', b => {
      const box = b.querySelector('#tkShBox');
      const draw = () => {
        let acc = doc.wind;
        box.innerHTML = `<p class="tk-p">Oynatırken rüzgar hangi saniyede, hangi yana dönsün? Her dönüş bir öncekinden sonra gelir ve 3 saniyede tamamlanır. Sağa dönüş sancak kontra için çeken, iskele kontra için açan rüzgardır.</p>
          <div class="tk-shl">${list.length ? list.map((x, i) => { acc += x.d; return `<div class="tk-shr" data-i="${i}">
              <span class="tk-sec"><input type="number" data-f="t" min="0" max="120" step="1" value="${x.t}" aria-label="Saniye"><span>. sn</span></span>
              <span class="tk-step"><button class="tk-ic" data-a="l" title="Sola" aria-label="Sola"><svg><use href="#i-rot-l"/></svg></button><b>${dirTxt(x.d)}</b><button class="tk-ic" data-a="r" title="Sağa" aria-label="Sağa"><svg><use href="#i-rot-r"/></svg></button></span>
              <small class="tk-muted">→ ${Math.round(E.norm360(acc))}°</small>
              <button class="tk-ic sm" data-a="x" title="Sil" aria-label="Sil"><svg><use href="#i-trash"/></svg></button></div>`; }).join('')
            : '<p class="tk-p small tk-shnone">Rüzgar şimdilik hiç dönmüyor.</p>'}</div>
          <button class="tb" id="tkShAdd" ${list.length >= max ? 'disabled' : ''}><svg><use href="#i-plus"/></svg>Değişim ekle</button>
          <p class="tk-p small">Taktik şu an ${dur} sn sürüyor; bundan sonraki değişimler görünmez. Tekneler bir yere gelince farklı rüzgarla karşılaşsın istersen pencerede <b>Bölge</b>'ye dokunup haritada bölge çiz.</p>
          <div class="tk-dlg-a"><button class="tb primary" id="tkShOk">Tamam</button></div>`;
      };
      const fix = () => { list.sort((a, c) => a.t - c.t); for (let i = 1; i < list.length; i++) if (list[i].t < list[i - 1].t + 3) list[i].t = list[i - 1].t + 3; };
      box.addEventListener('change', e => { const r = e.target.closest('[data-i]'); if (!r || e.target.dataset.f !== 't') return; list[+r.dataset.i].t = Math.max(0, Math.min(120, Math.round(+e.target.value || 0))); fix(); draw(); });
      box.addEventListener('click', e => {
        if (e.target.closest('#tkShOk')) { doc.shifts = list.filter(x => x.d); closeDlg(); changed(); return; }
        if (e.target.closest('#tkShAdd')) { if (list.length >= max) return; const lt = list.length ? list[list.length - 1].t + 5 : Math.min(5, Math.max(2, Math.round(dur / 3))); list.push({ t: lt, d: 10 }); draw(); return; }
        const a = e.target.closest('[data-a]'), r = e.target.closest('[data-i]'); if (!a || !r) return;
        const x = list[+r.dataset.i];
        if (a.dataset.a === 'x') list.splice(+r.dataset.i, 1);
        else x.d = Math.max(-40, Math.min(40, x.d + (a.dataset.a === 'r' ? 5 : -5)));
        draw();
      });
      draw();
    });
  };
  $('tkWindR').onclick = () => rotWind(10);

  // Kamera (kullanıcı 2026-12-17: "zoom otomatik olmasın, ben ayarlayayım; paylaşınca benim ayarımla gitsin"):
  // oynatırken kamera kendiliğinden hareket etmez. Başlangıç = Bütün sahne ya da haritada şu an görünen yer;
  // "X. sn'de şu görünüme geç" satırları. Taktikle kaydedilir, paylaşım bağlantısında da gider.
  function seenBox() {                                    // haritada görünen yer (üst çubuk ve alt çubuk hariç), sahne birimiyle
    const r = svg.getBoundingClientRect(), s = Math.min(r.width / view.w, r.height / view.h) || 1;
    const bar = $('tkSide') && $('tkSide').getBoundingClientRect();
    const top = r.top + 64, bot = bar && bar.height && bar.top > top + 100 ? Math.min(r.bottom, bar.top) : r.bottom;
    const ccx = r.left + r.width / 2, ccy = r.top + r.height / 2, vx = view.x + view.w / 2, vy = view.y + view.h / 2;
    const y0 = vy + (top - ccy) / s, y1 = vy + (bot - ccy) / s, w = r.width / s - 40 / s;
    return { x: Math.round(vx), y: Math.round((y0 + y1) / 2), w: Math.round(w), h: Math.round(y1 - y0) };
  }
  $('tkCam').onclick = () => {
    const cur = T.camOf(doc);
    let list = cur.length ? cur.map(x => ({ ...x })) : [{ t: 0, v: 'genel' }];
    const dur = (prev && prev.scn.duration) || 10, max = 6;
    const seg = (x, i) => `<div class="tk-seg tk-camseg" data-i="${i}"><button data-v="genel" class="${x.v === 'genel' ? 'on' : ''}">Bütün sahne</button><button data-v="yer" class="${x.v === 'yer' ? 'on' : ''}">${x.v === 'yer' ? 'Kaydedilen yer ✓' : 'Haritadaki görünüm'}</button></div>`;
    openDlg('Kamera', '<div id="tkCamBox"></div>', b => {
      const box = b.querySelector('#tkCamBox');
      const draw = () => {
        box.innerHTML = `<p class="tk-p">Oynatırken kamera kendi kendine yaklaşıp uzaklaşmaz; burada seçtiğin görünümde durur. Bir yere yakın göstermek için pencereyi kapat, haritayı o yere yaklaştır, sonra burada <b>Haritadaki görünüm</b>'e dokun. Paylaştığın kişi de aynı görünümle izler.</p>
          <div class="tk-shl">${list.map((x, i) => `<div class="tk-shr tk-camr" data-i="${i}">
              ${i ? `<span class="tk-sec"><input type="number" data-f="t" min="1" max="120" step="1" value="${x.t}" aria-label="Saniye"><span>. sn</span></span>` : '<b class="tk-cam0b">Başlangıç</b>'}
              ${seg(x, i)}
              ${i ? '<button class="tk-ic sm" data-a="x" title="Sil" aria-label="Sil"><svg><use href="#i-trash"/></svg></button>' : ''}</div>`).join('')}</div>
          <button class="tb" id="tkCamAdd" ${list.length >= max ? 'disabled' : ''}><svg><use href="#i-plus"/></svg>Görünüm değişimi ekle</button>
          <p class="tk-p small">Taktik şu an ${dur} sn sürüyor. İzlerken herkes + / − , iki parmak ve sürükleyerek kendisi de yaklaşıp kaydırabilir.</p>
          <div class="tk-dlg-a"><button class="tb primary" id="tkCamOk">Tamam</button></div>`;
      };
      const fix = () => { const f = list.shift(); list.sort((a, c) => a.t - c.t); for (let i = 0; i < list.length; i++) list[i].t = Math.max(i ? list[i - 1].t + 1 : 1, list[i].t); list.unshift(f); };
      box.addEventListener('change', e => { const r = e.target.closest('[data-i]'); if (!r || e.target.dataset.f !== 't') return; list[+r.dataset.i].t = Math.max(1, Math.min(120, Math.round(+e.target.value || 1))); fix(); draw(); });
      box.addEventListener('click', e => {
        if (e.target.closest('#tkCamOk')) { const c = T.camOf({ cam: list }); if (JSON.stringify(c) !== JSON.stringify(T.camOf(doc))) { doc.cam = c; changed(); } closeDlg(); return; }
        if (e.target.closest('#tkCamAdd')) {
          if (list.length >= max) return;
          const last = list[list.length - 1];
          list.push({ t: Math.min(120, Math.max(1, last.t + Math.max(2, Math.round(dur / 3)))), ...(last.v === 'genel' ? { v: 'yer', ...seenBox() } : { v: 'genel' }) }); draw(); return;
        }
        const sb = e.target.closest('.tk-camseg button');
        if (sb) { const i = +sb.parentNode.dataset.i; list[i] = { t: list[i].t, v: sb.dataset.v, ...(sb.dataset.v === 'yer' ? seenBox() : {}) }; draw(); return; }
        const a = e.target.closest('[data-a="x"]'), r = e.target.closest('.tk-shr[data-i]');
        if (a && r) { list.splice(+r.dataset.i, 1); draw(); }
      });
      draw();
    });
  };

  // ---------- Sürükle / dokun ----------
  let drag = null, pinch = null;
  const touches = new Map();          // iki parmak: yakınlaştır + kaydır
  const mid = () => { const a = [...touches.values()]; return { clientX: (a[0].clientX + a[1].clientX) / 2, clientY: (a[0].clientY + a[1].clientY) / 2, d: Math.hypot(a[0].clientX - a[1].clientX, a[0].clientY - a[1].clientY) || 1 }; };
  svg.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    touches.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    if (touches.size === 2) {                                   // ikinci parmak: sürüklemeyi bırak, sıkıştırmaya geç
      if (drag && drag.moved && drag.o) changed();
      drag = null;
      const m = mid(); pinch = { P: toSvg(m), d0: m.d, w0: view.w };
      try { svg.setPointerCapture(e.pointerId); } catch (er) { /* yok */ }
      e.preventDefault(); return;
    }
    if (touches.size > 2) return;
    // bir yazı kutusu (taktik adı, tekne adı) açıkken haritaya ilk dokunuş yalnız onu kapatır: rota noktası eklenmez
    const ae = document.activeElement;
    if (touches.size < 2 && ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.type !== 'checkbox') { ae.blur(); drag = null; e.preventDefault(); return; }
    const g = zoneMode ? null : e.target.closest('[data-k]'), p = toSvg(e);
    drag = { g, k: zoneMode ? 'zdraw' : g ? g.dataset.k : 'water', i: g ? +g.dataset.i : -1, j: g ? +g.dataset.j : -1, x0: e.clientX, y0: e.clientY, p0: p, moved: false, id: e.pointerId };
    if (drag.k === 'boat') drag.o = { x: doc.boats[drag.i].x, y: doc.boats[drag.i].y };
    else if (drag.k === 'mark') drag.o = { ...doc.marks[drag.i] };
    else if (drag.k === 'gust') drag.o = { ...doc.gusts[drag.i] };
    else if (drag.k === 'zone') { if (sel && sel.kind === 'zone' && sel.i === drag.i) drag.o = { ...doc.zones[drag.i] }; }   // yalnız seçili bölge taşınır, yoksa sürükleme haritayı kaydırır
    else if (drag.k === 'zh') drag.o = { ...doc.zones[drag.i] };
    else if (drag.k === 'pt') drag.o = { ...doc.boats[drag.i].route[drag.j] };
    else if (drag.k === 'mid') drag.o = { x: p.x, y: p.y };
    // tekne seçiliyken boş suda (ya da seçili olmayan bölgede) sürüklemek rota çizer; harita iki parmakla kayar
    if (drawing() && (drag.k === 'water' || drag.k === 'gust' || (drag.k === 'zone' && !drag.o))) { drag.k = 'draw'; drag.path = [p]; }
    else if (drag.k === 'pin') drag.o = { ...doc.line.pin };
    else if (drag.k === 'cb') drag.o = { ...doc.line.boat };
    try { svg.setPointerCapture(e.pointerId); } catch (er) { /* yok */ }
    e.preventDefault();
  });
  svg.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    if (pinch && touches.size >= 2) { const m = mid(); view = viewAt(pinch.P, m, pinch.w0 * pinch.d0 / m.d); applyView(); return; }
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    drag.moved = true;
    if (drag.k === 'zdraw') {           // + Bölge: sürükleyerek çiz (daire: merkez + yarıçap, dikdörtgen: iki köşe)
      const p = toSvg(e), a = drag.p0;
      const z = zShape === 'r'
        ? { sh: 'r', x: Math.round((a.x + p.x) / 2), y: Math.round((a.y + p.y) / 2), w: Math.max(60, Math.round(Math.abs(p.x - a.x))), h: Math.max(60, Math.round(Math.abs(p.y - a.y))) }
        : { sh: 'c', x: Math.round(a.x), y: Math.round(a.y), r: Math.max(40, Math.round(Math.hypot(p.x - a.x, p.y - a.y))) };
      z.d = E.norm360(doc.wind + 15);
      doc.zones = doc.zones || [];
      if (drag.zi == null) { drag.zi = doc.zones.length; doc.zones.push(z); } else doc.zones[drag.zi] = z;
      sel = { kind: 'zone', i: drag.zi };
      prev = null; render(); return;
    }
    if (drag.k === 'draw') {               // parmakla rota: iz ekranda kesik çizgi, bırakınca noktalara çevrilir
      const p = toSvg(e), l = drag.path[drag.path.length - 1];
      if (Math.hypot(p.x - l.x, p.y - l.y) > 4 * ui) drag.path.push(p);
      let pl = $('tkInk'); if (!pl) { pl = el('polyline', { id: 'tkInk', fill: 'none', stroke: doc.boats[sel.i].color, 'stroke-width': 3 * Math.min(ui, 1.6), 'stroke-dasharray': '6 5', 'stroke-linecap': 'round', 'data-keep': 1 }, $('tkHandles')); }
      const from = doc.boats[sel.i].route.length ? doc.boats[sel.i].route[doc.boats[sel.i].route.length - 1] : doc.boats[sel.i];
      pl.setAttribute('points', [from, ...drag.path].map(q => `${q.x.toFixed(0)},${q.y.toFixed(0)}`).join(' '));
      return;
    }
    if (drag.k === 'mid') {                // bacak ortasından çek: oraya nokta girer, sonra nokta gibi sürüklenir
      const b = doc.boats[drag.i];
      if (b.route.length >= T.MAX_PTS) { drag = null; toast(`Bir teknede en çok ${T.MAX_PTS} nokta olur.`); return; }
      const a = drag.j ? b.route[drag.j - 1] : b, q = b.route[drag.j];
      b.route.splice(drag.j, 0, { x: Math.round((a.x + q.x) / 2), y: Math.round((a.y + q.y) / 2) });
      drag.k = 'pt'; drag.o = { ...b.route[drag.j] }; drag.p0 = toSvg(e);
      sel = { kind: 'boat', i: drag.i };
    }
    if (drag.k === 'water' || (drag.k === 'zone' && !drag.o)) { view = viewAt(drag.p0, e, view.w); applyView(); return; }   // boş suda sürükle: kaydır
    if (!drag.o) return;
    if (drag.k === 'zh') {                 // bölge boyu: tutamak
      const p = toSvg(e), z = doc.zones[drag.i];
      if (z.sh === 'r') { z.w = Math.max(60, Math.round(2 * Math.abs(p.x - z.x))); z.h = Math.max(60, Math.round(2 * Math.abs(p.y - z.y))); }
      else z.r = Math.max(40, Math.round(Math.hypot(p.x - z.x, p.y - z.y)));
      prev = null; render(); return;
    }
    const p = toSvg(e), x = clampX(drag.o.x + p.x - drag.p0.x), y = clampY(drag.o.y + p.y - drag.p0.y);
    if (drag.k === 'boat') { const b = doc.boats[drag.i]; b.x = x; b.y = y; T.resnap(b, doc); if (!sel || sel.i !== drag.i || sel.kind !== 'boat') sel = { kind: 'boat', i: drag.i }; }
    else if (drag.k === 'mark') { doc.marks[drag.i].x = x; doc.marks[drag.i].y = y; }
    else if (drag.k === 'gust') { doc.gusts[drag.i].x = x; doc.gusts[drag.i].y = y; }
    else if (drag.k === 'zone') { doc.zones[drag.i].x = Math.round(x); doc.zones[drag.i].y = Math.round(y); }
    else if (drag.k === 'pt') { const b = doc.boats[drag.i], q = b.route[drag.j]; q.x = x; q.y = y; delete q.m; delete q.s; T.resnap(b, doc); }
    else if (drag.k === 'pin') doc.line.pin = { x, y };
    else if (drag.k === 'cb') doc.line.boat = { x, y };
    prev = null; render();
  });
  const endDrag = e => {
    touches.delete(e.pointerId);
    if (pinch) { if (touches.size < 2) pinch = null; return; }
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.k === 'zdraw') {
      // dokunup bırakınca hazır boyda bölge; sürüklendiyse çizilen bölge. Sonra çizim kipi kapanır (Geri al bölgeyi kaldırır)
      if (!d.moved || d.zi == null) {
        doc.zones = doc.zones || [];
        const z = zShape === 'r' ? { sh: 'r', x: Math.round(d.p0.x), y: Math.round(d.p0.y), w: 260, h: 180 } : { sh: 'c', x: Math.round(d.p0.x), y: Math.round(d.p0.y), r: 120 };
        z.d = E.norm360(doc.wind + 15);
        doc.zones.push(z); sel = { kind: 'zone', i: doc.zones.length - 1 };
      }
      zoneMode = false; changed(); return;
    }
    // yeni düzen (kullanıcı 2027-01-02: "rota açık kalıyor, nereye dokunursam rota oraya değişiyor"): parmakla çizilen yol bitince çizim kapanır
    if (d.k === 'draw') { if (d.moved) { const yeni = document.body.classList.contains('tk-yeni'); if (yeni) drawBoat = -1; drawRoute(d.path); if (yeni) toast('Rota çizildi. Uzatmak için Devam.'); return; } }
    if (d.k === 'mid' && !d.moved) { const b = doc.boats[d.i]; if (b.route.length < T.MAX_PTS) { const a = d.j ? b.route[d.j - 1] : b, q = b.route[d.j]; b.route.splice(d.j, 0, { x: Math.round((a.x + q.x) / 2), y: Math.round((a.y + q.y) / 2) }); T.resnap(b, doc); sel = { kind: 'boat', i: d.i }; changed(); } return; }
    if (d.moved) { if (d.o) changed(); return; }
    if (d.k === 'draw') d.k = 'water';
    // dokunma
    // nokta kartı açıkken suya / sağanağa dokunmak tekne kartına döner (yanlışlıkla nokta eklenmesin)
    if (sel && sel.kind === 'pt' && (d.k === 'water' || d.k === 'gust' || d.k === 'zone')) { sel = { kind: 'boat', i: sel.i }; render(); return; }
    if (d.k === 'zone' || d.k === 'zh') { if (drawing()) return addPoint(d.p0); sel = { kind: 'zone', i: d.i }; render(); return; }   // çizim kipinde bölgeye dokunmak rota noktası koyar
    if (d.k === 'route') { sel = { kind: 'boat', i: d.i }; drawBoat = document.body.classList.contains('tk-yeni') ? -1 : d.i; render(); return; }   // yeni düzende rotaya dokunmak yalnız seçer, çizime geçirmez
    if (d.k === 'boat') { sel = sel && sel.kind === 'boat' && sel.i === d.i ? null : { kind: 'boat', i: d.i }; drawBoat = sel && !doc.boats[d.i].route.length && !document.body.classList.contains('tk-yeni') ? d.i : -1; }   // yeni düzende seçmek çizime geçirmez: Rota çiz hızlı işlemde
    else if (d.k === 'mark') sel = { kind: 'mark', i: d.i };
    else if (d.k === 'gust') { if (drawing()) return addPoint(d.p0); sel = { kind: 'gust', i: d.i }; }
    else if (d.k === 'pt') sel = selBoat(d.i) ? (sel.kind === 'pt' && sel.j === d.j ? { kind: 'boat', i: d.i } : { kind: 'pt', i: d.i, j: d.j }) : { kind: 'boat', i: d.i };   // seçili teknenin noktası: durma kartı
    else if (d.k === 'pin') sel = sel && sel.kind === 'pin' ? null : { kind: 'pin' };
    else if (d.k === 'cb') sel = null;
    else if (drawing()) return addPoint(d.p0);
    else sel = null;
    render();
  };
  // Parmakla çizilen iz → rota noktaları: iz sadeleştirilir (Ramer-Douglas-Peucker), seyir seçiliyse her nokta o açıya oturur
  function simplify(pts, tol) {
    if (pts.length < 3) return pts;
    let mx = 0, at = 0; const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    for (let k = 1; k < pts.length - 1; k++) { const d = Math.abs((b.x - a.x) * (a.y - pts[k].y) - (a.x - pts[k].x) * (b.y - a.y)) / L; if (d > mx) { mx = d; at = k; } }
    return mx > tol ? [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)] : [a, b];
  }
  function drawRoute(path) {
    const b = doc.boats[sel.i], ink = $('tkInk'); if (ink) ink.remove();
    if (!b || path.length < 2) { render(); return; }
    const from = b.route.length ? b.route[b.route.length - 1] : b;
    let pts = simplify([from, ...path], 22 * Math.max(1, ui)).slice(1).filter((q, k, arr) => { const pr = k ? arr[k - 1] : from; return Math.hypot(q.x - pr.x, q.y - pr.y) > 30; });
    if (!pts.length) pts = [path[path.length - 1]];
    const room = T.MAX_PTS - b.route.length;
    if (room <= 0) { toast(`Bir teknede en çok ${T.MAX_PTS} nokta olur.`); render(); return; }
    if (pts.length > room) { toast(`Bir teknede en çok ${T.MAX_PTS} nokta olur.`); pts = pts.slice(0, room); }
    for (const p of pts) {
      const f = b.route.length ? b.route[b.route.length - 1] : b;
      let q = { x: p.x, y: p.y };
      if (sail) q = snapSail(f, p);
      b.route.push({ x: Math.round(clampX(q.x)), y: Math.round(clampY(q.y)), ...(q.m ? { m: q.m, s: q.s } : {}) });
    }
    changed();
  }
  function addPoint(p) {
    const b = doc.boats[sel.i];
    if (b.route.length >= T.MAX_PTS) { toast(`Bir teknede en çok ${T.MAX_PTS} nokta olur.`); return; }
    const from = b.route.length ? b.route[b.route.length - 1] : b;
    let q = { x: p.x, y: p.y };
    if (sail) q = snapSail(from, p);
    q.x = Math.round(clampX(q.x)); q.y = Math.round(clampY(q.y));
    b.route.push(q);
    changed();
  }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; if (drag && e.pointerId === drag.id) { drag = null; render(); } });
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const f = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.004));   // ctrl = dokunmatik yüzeyde iki parmak
    view = viewAt(toSvg(e), e, view.w * f); applyView();
  }, { passive: false });
  $('tkZIn').onclick = () => zoomBy(1 / 1.35);
  $('tkZOut').onclick = () => zoomBy(1.35);
  $('tkZFit').onclick = () => fitAll();

  // ---------- Üst çubuk ----------
  $('tkTitle').addEventListener('input', e => { doc.title = e.target.value; changed(); });
  $('tkTitle').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  // ---------- Ön izleme (kullanıcı 2026-11-28) ----------
  // Eskiden Oynat ana sayfaya geçiyordu: sayfa sıfırdan yüklenirken (bütün senaryolar + taktikler) beyaz ekran kalıyordu.
  // Şimdi oynatıcı (index.html?izle=onizle, app.js) bu sayfanın içinde gizli bir çerçevede önceden yüklenir; Ön izleme
  // ekrandaki taktiği ona mesajla verir ve katmanı gösterir. Sayfa değişmez, kayıt beklenmez.
  const pv = { el: $('tkPv'), fr: null, ready: false, want: null, open: false };
  function pvLoad() {
    if (pv.fr) return;
    const f = document.createElement('iframe');
    f.title = 'Ön izleme'; f.setAttribute('allow', 'autoplay');
    const net = qs.get('net');
    f.src = './?izle=onizle' + (net ? '&net=' + encodeURIComponent(net) : '');
    pv.el.appendChild(f); pv.fr = f;
  }
  function pvSend() {
    if (!pv.want || !pv.ready) return;
    try { pv.fr.contentWindow.postMessage({ type: 'taktik-onizle', doc: pv.want }, location.origin); } catch (e) { /* yok */ }
    pv.want = null; pv.el.classList.remove('wait');
    try { pv.fr.focus(); } catch (e) { /* yok */ }
  }
  function pvClose() {
    if (!pv.open) return;
    pv.open = false; pv.want = null;
    pv.el.classList.remove('on', 'wait'); pv.el.setAttribute('aria-hidden', 'true');
    try { pv.fr.contentWindow.postMessage({ type: 'taktik-onizle', event: 'stop' }, location.origin); } catch (e) { /* yok */ }
  }
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !pv.fr || e.source !== pv.fr.contentWindow) return;
    const m = e.data || {}; if (m.type !== 'taktik-onizle') return;
    if (m.event === 'ready') { pv.ready = true; pvSend(); }
    else if (m.event === 'close') pvClose();
  });
  function preview(d, how) {
    if (!d || !d.boats.some(b => b.route.length)) { toast('Önce bir tekneye rota çiz.'); return; }
    pvLoad();
    pv.want = T.clean(d); pv.open = true;
    pv.el.classList.add('on'); pv.el.setAttribute('aria-hidden', 'false');
    pv.el.classList.toggle('wait', !pv.ready);
    pvSend();
    try { if (window.SailTrack) SailTrack.log('taktik_onizle', { id: d.id, how }); } catch (e) { /* yok */ }
  }
  // oynatıcı sayfa çizildikten sonra arka planda yüklensin (düzenleyicinin açılışını yavaşlatmasın)
  (window.requestIdleCallback || (f => setTimeout(f, 300)))(pvLoad, { timeout: 1500 });

  $('tkPrev').onclick = () => preview(doc, 'onizle');                         // kaydetmez
  $('tkSave').onclick = () => {
    if (!doc.boats.length) { toast('Önce bir tekne ekle.'); return; }
    if (persist()) toast('Kaydedildi. Taktiklerim’de.');
  };
  // ⋯ menüsü: Notlar, Taktiklerim, Paylaş (seçince kapanır; dışarı dokununca ya da Esc ile kapanır)
  const menu = $('tkMenu'), menuBtn = $('tkMoreBtn');
  const menuOpen = o => {
    if (o) { $('tkAi').classList.toggle('hidden', !aiOn() || !aiP.classList.contains('hidden')); $('tkLive').classList.toggle('hidden', !(T.isOwner() && localStorage.getItem('ps.sim.acik') === '1'));   /* simülatör kapalı (2026-12-30) */ const r = menuBtn.getBoundingClientRect(); menu.style.top = `${r.bottom + 6}px`; menu.style.right = `${Math.max(8, innerWidth - r.right)}px`; }
    menu.classList.toggle('hidden', !o); menuBtn.setAttribute('aria-expanded', o); };
  menuBtn.onclick = e => { e.stopPropagation(); menuOpen(menu.classList.contains('hidden')); };
  menu.addEventListener('click', () => menuOpen(false));
  document.addEventListener('pointerdown', e => { if (!menu.classList.contains('hidden') && !e.target.closest('.tk-more')) menuOpen(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menuOpen(false); });
  // Ana sayfa: kaydedilmemiş değişiklik varsa önce sor
  document.querySelector('.tk-top .back-btn').addEventListener('click', e => {
    if (!dirty()) return;
    e.preventDefault(); const href = e.currentTarget.href;
    guard(() => { location.href = href; });
  });
  async function shareLink(watch) {
    const url = watch === true ? T.watchUrl(doc) : T.shareUrl(doc), title = doc.title || 'Taktik';
    if (navigator.share) { try { await navigator.share({ title: `${title} · Arvoyo Sailing`, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); toast('Bağlantı kopyalandı. Sporcuna gönder.'); closeDlg(); }
    catch (e) { openDlg('Paylaş', `<p class="tk-p">Bu bağlantıyı kopyala ve gönder:</p><textarea class="tk-ta" readonly rows="4">${esc(url)}</textarea>`, b => { const ta = b.querySelector('textarea'); ta.focus(); ta.select(); }); }
  }
  function showCode(code) {
    const url = T.cloud.link(code);
    openDlg('Kod hazır', `<div class="tk-code">${code}</div>
      <p class="tk-p">Sporcun <b>Taktik oluştur → Taktiklerim → Kodla aç</b> ile bu kodu yazar ya da bağlantıyı açar. Taktik onun cihazına kopyalanır, oynatır.</p>
      <div class="tk-dlg-a tk-dlg-a2"><button class="tb" id="tkCodeCopy">Bağlantıyı kopyala</button><button class="tb primary" id="tkCodeSend">Gönder</button></div>`, b => {
      b.querySelector('#tkCodeCopy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Bağlantı kopyalandı.'); } catch (e) { toast(url); } };
      b.querySelector('#tkCodeSend').onclick = async () => {
        if (navigator.share) { try { await navigator.share({ title: `${doc.title || 'Taktik'} · Arvoyo Sailing`, text: `Taktik kodu: ${code}`, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        try { await navigator.clipboard.writeText(`Taktik kodu: ${code} ${url}`); toast('Kod ve bağlantı kopyalandı.'); } catch (e) { toast(url); }
      };
    });
  }
  $('tkShare').onclick = () => {
    if (!doc.boats.length) { toast('Önce bir tekne ekle.'); return; }
    openDlg('Paylaş', `<div class="tk-share">
        <button class="tk-share-b" id="tkShWatch"><b>İzleme bağlantısı</b><small>Açan kişi yalnız bu taktiği izler, değiştiremez. Üye olması ya da giriş yapması gerekmez.</small></button>
        <button class="tk-share-b" id="tkShCode"><b>Kodla paylaş</b><small>6 harfli kod oluştur. Sporcuların kodu yazarak açar. Antrenör hesabıyla (Arvoyo girişi).</small></button>
        <button class="tk-share-b" id="tkShLink"><b>Düzenleme bağlantısı</b><small>Açan kişi taktiğin bir kopyasını kendi Taktik oluştur'unda açar ve değiştirebilir. Arvoyo girişi ister.</small></button>
      </div>
      <div class="tk-pub${T.pub && T.pub.ready() ? '' : ' hidden'}">
        <label class="tk-sw tk-sw2"><input type="checkbox" id="tkPubOn" ${doc.pub ? 'checked' : ''}><span><b>Herkese açık</b>: Arvoyo Sailing'e giren herkes ana sayfada <b>Herkesin taktikleri</b>'nde görür ve oynatır. Kapatınca listeden kalkar.</span></label>
        <label class="tk-sw tk-sw2"><input type="checkbox" id="tkPubName" ${doc.showName ? 'checked' : ''} ${doc.pub ? '' : 'disabled'}><span><b>Adım görünsün</b>: kartta "Hazırlayan: ${esc(((window.SailAccess && SailAccess.account()) || {}).name || 'adın')}" yazar. Kapalıysa "Hazırlayan: gizli".</span></label>
        <p class="tk-p small" id="tkPubMsg"></p>
      </div><p class="tk-p small" id="tkShErr"></p>`, b => {
      b.querySelector('#tkShLink').onclick = () => shareLink(false);
      b.querySelector('#tkShWatch').onclick = () => { try { if (window.SailTrack) SailTrack.log('taktik_watch_link', {}); } catch (e) { /* yok */ } shareLink(true); };
      // Herkese açık (kullanıcı 2026-11-28): karar taktiği oluşturanın; değişince taktik kaydedilir, açık kopya güncellenir / kalkar
      const on = b.querySelector('#tkPubOn'), nm = b.querySelector('#tkPubName'), msg = b.querySelector('#tkPubMsg');
      if (on) {
        const apply = async () => {
          const was = !!doc.pub;
          doc.pub = on.checked || undefined; doc.showName = (on.checked && nm.checked) || undefined;
          nm.disabled = !on.checked;
          if (!persist()) { msg.textContent = 'Taktik kaydedilemediği için herkese açılamadı.'; on.checked = was; doc.pub = was || undefined; return; }
          msg.textContent = on.checked ? 'Herkese açılıyor…' : 'Listeden kaldırılıyor…';
          try {
            if (on.checked) await T.pub.publish(doc); else if (was) await T.pub.unpublish(doc.id);
            msg.textContent = on.checked ? (doc.showName ? 'Herkese açık, adınla.' : 'Herkese açık, adın gizli.') : 'Artık yalnız sende.';
            try { if (window.SailTrack) SailTrack.log('taktik_pub', { on: !!on.checked, name: !!doc.showName }); } catch (e) { /* yok */ }
          } catch (e) { msg.textContent = (window.SailTaskData && SailTaskData.isDenied(e)) ? 'Herkese açılamadı: Firestore kuralı izin vermedi.' : 'Herkese açılamadı. İnternetini kontrol et.'; }
        };
        on.onchange = apply; nm.onchange = apply;
      }
      const btn = b.querySelector('#tkShCode');
      btn.onclick = async () => {
        if (btn.disabled) return;
        btn.disabled = true; btn.querySelector('small').textContent = 'Kod oluşturuluyor…';
        try { const code = await T.cloud.share(doc); try { if (window.SailTrack) SailTrack.log('taktik_code', { code }); } catch (e) { /* yok */ } showCode(code); }
        catch (e) {
          btn.disabled = false; btn.querySelector('small').textContent = '6 harfli kod oluştur. Sporcuların kodu yazarak açar.';
          b.querySelector('#tkShErr').textContent = e && e.code === 'not-coach' ? 'Kod oluşturmak için antrenör hesabıyla (Arvoyo ile) gir. Bağlantı gönder herkes için çalışır.'
            : (window.SailTaskData && SailTaskData.isDenied(e)) ? 'Kod oluşturulamadı: Firestore kuralı izin vermedi (Yarışlar sayfasındaki kural kartı).' : 'Kod oluşturulamadı. İnternetini kontrol et.';
        }
      };
    });
  };
  // ⋯ → Ayarlar: bu bölümü ilgilendiren sahne ayarları. Senaryolarla ortak; Oynat (ön izleme çerçevesi) de aynısını okur.
  // Canlı yarış (kullanıcı 2026-12-17): odayı bu taktiğin parkuruyla aç (start hattı, şamandıralar, rüzgar, bölgeler, zamanlı dönüşler, sınıf).
  // Oda açma yetkisi canlı yarış penceresinde de denetlenir; burada yalnız site sahibine görünür.
  $('tkLive').onclick = () => {
    if (!doc.line) { toast('Önce Ekle → Start ile start hattını koy.'); return; }
    if (!doc.marks.length) { toast('Önce en az bir şamandıra koy.'); return; }
    const net = qs.get('net') ? '&net=' + encodeURIComponent(qs.get('net')) : '';
    guard(() => { location.href = `sim.html?online&tk=${T.encode(doc)}${net}`; });
  };
  $('tkSet').onclick = () => {
    const o = showOpt();
    const sw = (k, ad, alt) => `<label class="switch row-sw tk-sw"><span class="sw-lbl">${ad}${alt ? `<small>${alt}</small>` : ''}</span><input type="checkbox" data-k="${k}"${o[k] ? ' checked' : ''}><span class="track"><span class="knob"></span></span></label>`;
    openDlg('Ayarlar', `<div class="tk-set">
      <div class="pop-title">Ekran</div>
      ${sw('gece', 'Gece görünümü', 'Ekranı karartır, gözü yormaz')}
      <div class="pop-title">Kurarken ve oynatırken</div>
      ${sw('wind', 'Rüzgar çizgileri')}
      ${sw('startLay', "Pin ve hakem botu layline'ı", 'Start hattı ekliyse')}
      <div class="pop-title">Oynatırken</div>
      ${sw('labels', 'Tekne etiketleri')}
      ${sw('shadows', 'Pis rüzgar (gölge)')}
      ${sw('trails', 'Tekne izleri')}
      <p class="tk-p small">Bu ayarlar senaryolarla ortaktır: birinde değiştirince ötekinde de değişir. Tekne sınıfı (Optimist / ILCA) genel ayardır: ana sayfa → Ayarlar.</p>
    </div>`, b => {
      b.onchange = e => { const k = e.target.dataset.k; if (!k) return; SailShow.set(k, e.target.checked); render(); try { if (window.SailTrack) SailTrack.log('taktik_ayar', { k, v: e.target.checked }); } catch (er) { /* yok */ } };
    });
  };
  $('tkNote').onclick = () => {
    const dur = (prev && prev.scn.duration) || 10;
    let notes = (doc.notes || []).map(n => ({ ...n }));
    const rows = () => notes.map((n, i) => `<div class="tk-note" data-i="${i}">
        <label class="tk-sec"><input type="number" min="0" max="${dur}" step="0.5" value="${n.t}" data-f="t" aria-label="Saniye"><span>sn</span></label>
        <input class="tk-in" maxlength="200" value="${esc(n.text)}" data-f="text" placeholder="Bu anda ne oluyor?">
        <button class="tb danger" data-del="${i}" title="Sil" aria-label="Notu sil"><svg><use href="#i-trash"/></svg></button></div>`).join('');
    openDlg('Notlar', `<p class="tk-p">Bu taktik ne anlatıyor? Oynatırken bilgi kartında görünür.</p>
      <textarea class="tk-ta" id="tkNoteTa" maxlength="600" rows="3" placeholder="Örnek: Sancak kontradaki A hak sahibidir. B kıçından geçer.">${esc(doc.text || '')}</textarea>
      <div class="tk-lbl tk-lbl2">Zamanlı notlar <small>Taktik ${dur} sn sürüyor</small></div>
      <div id="tkNotes" class="tk-notes">${rows()}</div>
      <button class="tb" id="tkNoteAdd"${notes.length >= T.MAX_NOTES ? ' disabled' : ''}><svg><use href="#i-plus"/></svg>Not ekle</button>
      <label class="tk-sw tk-sw2"><input type="checkbox" id="tkRefOn" ${doc.ref !== false ? 'checked' : ''}><span><b>Kural hakemi</b>: tekneler yaklaşınca kimin yol vermesi gerektiğini yazar, temas olursa gösterir.</span></label>
      <label class="tk-sw tk-sw2"><input type="checkbox" id="tkQuizOn" ${doc.quiz ? 'checked' : ''}><span><b>Soru modu</b>: oynatırken tekneler karşılaşınca durur ve "Kim yol vermeli?" diye sorar.</span></label>
      <div class="tk-dlg-a"><button class="tb primary" id="tkNoteOk">Tamam</button></div>`, b => {
      const list = b.querySelector('#tkNotes');
      const sync = () => list.querySelectorAll('.tk-note').forEach(r => { const n = notes[+r.dataset.i]; n.t = +r.querySelector('[data-f=t]').value || 0; n.text = r.querySelector('[data-f=text]').value; });
      b.querySelector('#tkNoteAdd').onclick = () => {
        sync(); const lastT = notes.length ? notes[notes.length - 1].t : 0;
        notes.push({ t: Math.min(dur, Math.round(lastT + Math.max(1, dur / 5))), text: '' }); list.innerHTML = rows();
        list.querySelector('.tk-note:last-child [data-f=text]').focus();
        b.querySelector('#tkNoteAdd').disabled = notes.length >= T.MAX_NOTES;
      };
      list.onclick = e => { const d = e.target.closest('[data-del]'); if (!d) return; sync(); notes.splice(+d.dataset.del, 1); list.innerHTML = rows(); b.querySelector('#tkNoteAdd').disabled = false; };
      b.querySelector('#tkNoteOk').onclick = () => {
        sync();
        doc.text = b.querySelector('#tkNoteTa').value.trim();
        doc.notes = notes.filter(n => n.text.trim()).map(n => ({ t: Math.max(0, n.t), text: n.text.trim() })).sort((x, y) => x.t - y.t);
        doc.ref = b.querySelector('#tkRefOn').checked;
        doc.quiz = b.querySelector('#tkQuizOn').checked;
        closeDlg(); changed();
      };
    });
  };
  // Taktiği sil (kullanıcı 2026-12-17: "taktiğe girince oradan silebilmeliyim"): onay penceresi, sonra yeni taktik seçimi
  $('tkDelT').onclick = () => {
    menuOpen(false);
    const saved = !!T.get(doc.id);
    openDlg('Taktiği sil', `<p class="tk-p"><b>${esc(doc.title || 'Adsız taktik')}</b> ${saved ? 'Taktiklerim’den kalıcı olarak silinsin mi? Bu geri alınamaz.' : 'henüz kaydedilmedi. Sahne temizlensin mi?'}</p>
      <div class="tk-del-a"><button class="tb" data-a="no">Vazgeç</button><button class="tb danger tk-del-ok" data-a="yes"><svg><use href="#i-trash"/></svg>Sil</button></div>`, b => {
      b.onclick = e => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        if (a.dataset.a === 'no') { closeDlg(); return; }
        clearTimeout(saveTimer); if (saved) T.remove(doc.id);
        if (window.SailTrack) SailTrack.log('taktik_sil', { yer: 'duzenle' });
        setDoc(T.blank()); history.replaceState(null, '', location.pathname); closeDlg();
        toast(saved ? 'Taktik silindi.' : 'Sahne temizlendi.'); setTimeout(() => newDlg(false), 0);
      };
    });
  };
  $('tkMine').onclick = () => {
    const all = T.list();
    const rows = all.length ? all.map(d => `<div class="tk-row${d.id === doc.id ? ' cur' : ''}" data-id="${esc(d.id)}">
        <span class="tk-row-dots">${d.boats.slice(0, 6).map(b => `<i style="background:${b.color}"></i>`).join('')}</span>
        <span class="tk-row-t"><b>${esc(d.title || 'Adsız taktik')}</b><small>${d.boats.length} tekne · ${new Date(d.updated || Date.now()).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}${d.id === doc.id ? ' · açık' : ''}</small></span>
        <button class="tb" data-a="open">Aç</button><button class="tb" data-a="play" title="İzle" aria-label="İzle"><svg><use href="#i-play"/></svg></button>
        <button class="tb danger" data-a="del" title="Sil" aria-label="Sil"><svg><use href="#i-trash"/></svg></button></div>`).join('')
      : '<p class="tk-p">Henüz kayıtlı taktiğin yok. <b>Kaydet</b> düğmesiyle kaydettiğin taktikler burada görünür.</p>';
    openDlg('Taktiklerim', `<form class="tk-kod" id="tkKodF"><input class="tk-in" id="tkKodIn" maxlength="6" placeholder="Kod (ör. K7M2QP)" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Taktik kodu"><button class="tb primary">Kodla aç</button></form>
      <p class="tk-p small tk-kod-err" id="tkKodErr"></p>
      <div class="tk-rows">${rows}</div><p class="tk-p small">Taktiklerin bu cihazda saklanır. Ana sayfada <b>Taktiklerim</b> sekmesinde de görünür.</p>
      <div id="tkCloud"></div>`, b => {
      b.querySelector('#tkKodF').onsubmit = e => { e.preventDefault(); openCode(b.querySelector('#tkKodIn').value, b.querySelector('#tkKodErr')); };
      cloudList(b.querySelector('#tkCloud'));
      b.onclick = e => {
        const a = e.target.closest('[data-a]'), row = e.target.closest('[data-id]'); if (!a || !row) return;
        const id = row.dataset.id;
        if (a.dataset.a === 'open') { const d = T.get(id); if (d) guard(() => { setDoc(d); history.replaceState(null, '', location.pathname + '?id=' + id); closeDlg(); changed({ noUndo: true }); }); }
        else if (a.dataset.a === 'play') { const d = T.get(id); if (d) { closeDlg(); preview(d, 'liste'); } }
        else if (a.dataset.a === 'del') {
          const d = T.get(id), wasCur = id === doc.id;   // onay ortada pencerede (kullanıcı 2026-12-17)
          openDlg('Taktiği sil', `<p class="tk-p"><b>${esc((d && d.title) || 'Adsız taktik')}</b> Taktiklerim’den kalıcı olarak silinsin mi? Bu geri alınamaz.</p>
            <div class="tk-del-a"><button class="tb" data-a="no">Vazgeç</button><button class="tb danger tk-del-ok" data-a="yes"><svg><use href="#i-trash"/></svg>Sil</button></div>`, bb => {
            bb.onclick = ev => {
              const q = ev.target.closest('[data-a]'); if (!q) return;
              if (q.dataset.a === 'yes') { clearTimeout(saveTimer); T.remove(id); if (wasCur) { setDoc(T.blank()); history.replaceState(null, '', location.pathname); } toast('Taktik silindi.'); }
              $('tkMine').onclick();
            };
          });
        }
      };
    });
  };
  // ana sayfadaki Taktiklerim düğmesi (henüz taktik yoksa) ?liste=1 ile gelir: liste penceresi açık başlar
  if (qs.get('liste')) { history.replaceState(null, '', location.pathname); setTimeout(() => $('tkMine').onclick(), 0); }
  else if (!qs.get('id') && !qs.get('t') && !qs.get('kod') && !qs.get('izle') && !qs.get('sablon')) setTimeout(() => newDlg(true), 0);   // yeni taktik: önce başlangıcı sor

  // ---------- Kodla açma (bulut) ----------
  const CODE_ERR = { 'bad-code': 'Kod 6 harf ya da rakam olmalı.', 'not-found': 'Bu kodla bir taktik yok.', 'is-race': 'Bu bir yarış kodu. Ana sayfada Yarışlar’dan aç.', limit: 'Taktik sınırına ulaştın. Yenisini açmak için Taktiklerim’den birini sil.' };
  async function openCode(code, errEl) {
    const say = t => { if (errEl) errEl.textContent = t; else toast(t); };
    say('Taktik açılıyor…');
    try { const id = await T.cloud.open(code); try { if (window.SailTrack) SailTrack.log('taktik_kod_ac', { code: String(code).toUpperCase() }); } catch (e) { /* yok */ } location.replace('./#u-' + id); }
    catch (e) { say(CODE_ERR[e && e.code] || 'Taktik açılamadı. İnternetini kontrol et.'); }
  }
  async function cloudList(box) {
    if (!(await T.cloud.canShare())) return;
    let items = [];
    try { items = await T.cloud.mine(); } catch (e) { return; }
    if (!items.length || !box.isConnected) return;
    box.innerHTML = `<div class="tk-lbl tk-lbl2">Kodla paylaştıklarım</div><div class="tk-rows">${items.map(t => `<div class="tk-row" data-code="${esc(t.code)}">
        <span class="tk-code-s">${esc(t.code)}</span><span class="tk-row-t"><b>${esc(t.name || 'Adsız taktik')}</b><small>${t.boats || 0} tekne${t.at ? ' · ' + new Date(t.at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : ''}</small></span>
        <button class="tb" data-c="copy">Bağlantı</button><button class="tb danger" data-c="del" title="Kodu sil" aria-label="Kodu sil"><svg><use href="#i-trash"/></svg></button></div>`).join('')}</div>
      <p class="tk-p small">Kodu silersen sporcular artık açamaz. Daha önce açanların kopyası kalır.</p>`;
    box.onclick = async e => {
      const a = e.target.closest('[data-c]'), row = e.target.closest('[data-code]'); if (!a || !row) return;
      e.stopPropagation();
      const code = row.dataset.code;
      if (a.dataset.c === 'copy') { try { await navigator.clipboard.writeText(T.cloud.link(code)); toast('Bağlantı kopyalandı.'); } catch (err) { toast(T.cloud.link(code)); } return; }
      if (a.dataset.sure !== '1') { a.dataset.sure = '1'; a.textContent = 'Silinsin mi?'; return; }
      try { await T.cloud.remove(code); row.remove(); toast('Kod silindi.'); } catch (err) { toast('Silinemedi.'); }
    };
  }
  if (qs.get('kod')) { const k = qs.get('kod'); history.replaceState(null, '', location.pathname + (qs.get('net') ? '?net=' + qs.get('net') : '')); setTimeout(() => openCode(k), 0); }

  // ---------- Pencere + bildirim ----------
  function openDlg(title, html, init) {
    $('tkDlgTitle').textContent = title; const b = $('tkDlgBody'); b.onclick = null; b.innerHTML = html;
    $('tkDlg').classList.remove('hidden'); if (init) init(b);
  }
  function closeDlg() { $('tkDlg').classList.add('hidden'); }
  $('tkDlgClose').onclick = closeDlg;
  $('tkDlg').addEventListener('click', e => { if (e.target === $('tkDlg')) closeDlg(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && zoneMode) { zoneMode = false; render(); return; }
    if (e.key === 'Escape') { if (pv.open) pvClose(); else if (!$('tkDlg').classList.contains('hidden')) closeDlg(); else if (sel) { sel = null; render(); } }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      if (sel.kind === 'boat') { const b = doc.boats[sel.i]; if (b.route.length) b.route.pop(); else { doc.boats.splice(sel.i, 1); sel = null; } }
      else if (sel.kind === 'pt') { doc.boats[sel.i].route.splice(sel.j, 1); sel = { kind: 'boat', i: sel.i }; }
      else if (sel.kind === 'mark') { doc.marks.splice(sel.i, 1); sel = null; }
      else if (sel.kind === 'zone') { doc.zones.splice(sel.i, 1); sel = null; }
      changed(); e.preventDefault();
    }
  });
  let toastTimer = 0;
  function toast(msg, ms) {
    const t = $('tkToast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms || 2600);
  }

  window.addEventListener('resize', () => { render(); placeSel(); });
  // uygulamadan çıkarken / sekme gizlenirken bekleyen kayıt hemen yazılsın
  // çıkarken: taslak cihaza, bekleyen bulut yazımları (taktik + herkese açık kopya) hemen
  const leave = () => { keepDraft(); if (window.SailUserData) SailUserData.flushNow(); if (T.pub && T.pub.flushNow) T.pub.flushNow(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
  window.addEventListener('pagehide', leave);
  if (window.SailReport) SailReport.source('taktik', () => ({ ozet: `taktik ${doc.id} · ${doc.boats.length} tekne · rüzgar ${doc.wind}°`, doc: T.clean(doc) }));
  if (window.SailTrack) SailTrack.log('taktik', { id: doc.id });
  // ---------- Yerinde oynatma (kullanıcı 2026-12-31 örneği, "yap"): düzenleyicinin denizinde, aynı görünümde ----------
  // Yollar ve kural hakemi T.preview'den (oynatıcıyla aynı: pis rüzgar, yol verme). Karşılaşmada zaman yavaşlar,
  // yol hakkı olan teknenin çevresinde halka, başlıkta tek cümle kural. Kural yalnız hakem kesin karar verdiyse yazılır.
  const PLAY_TXT = { 10: 'Sancak kontra geçer', 11: 'Rüzgaraltı tekne geçer', 12: 'Öndeki tekne geçer', 13: 'Tramola atan yol verir' };
  const pl = { on: false, t: 0, rate: 1, paused: false, raf: 0, last: 0, g: null, boats: [], evs: [], dur: 10, frame: 0, done: false };
  function playEvents(scn, tracks) {
    const at = (i, t) => E.sampleTrack(tracks[i], t), idx = id => scn.boats.findIndex(b => b.id === id);
    return (scn.refEvents || []).map(ev => {
      const i = ev.contact ? ev.ci : idx(ev.pair ? ev.pair[0] : ''), j = ev.contact ? ev.cj : idx(ev.pair ? ev.pair[1] : '');
      if (i == null || j == null || i < 0 || j < 0) return null;
      let end = ev.t + 3.5;                                  // karşılaşma, tekneler açılınca biter
      for (let t = ev.t + 0.8; t < ev.t + 3.5; t += 0.1) { const a = at(i, t), b = at(j, t); if (Math.hypot(a.x - b.x, a.y - b.y) > 100) { end = t; break; } }
      const give = ev.contact ? null : idx(ev.give), hak = give == null ? null : give === i ? j : i;
      return { t0: Math.max(0, ev.t - 0.7), t1: Math.min(scn.duration, end), txt: ev.contact ? 'Temas!' : PLAY_TXT[ev.rule] || null, hak, give, contact: !!ev.contact, i, j };
    }).filter(e => e && (e.txt || e.contact));
  }
  function playBuild() {
    if (!prev) prev = T.preview(doc);
    const scn = prev.scn, tracks = prev.tracks || [];
    pl.dur = scn.duration; pl.evs = playEvents(scn, tracks);
    const g = pl.g = el('g', { id: 'tkPlay', 'pointer-events': 'none' }, svg); g.innerHTML = '';
    const tg = el('g', {}, g), rg = el('g', {}, g), bgp = el('g', {}, g);
    pl.boats = scn.boats.map((sb, i) => {
      const tr = tracks[i]; if (!tr || !tr.length) return null;
      const trail = el('polyline', { fill: 'none', stroke: sb.color, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: .85 }, tg);
      const ring = el('circle', { r: 40, fill: 'none', stroke: '#d4ff3a', 'stroke-width': 3.5, opacity: 0 }, rg);
      const bg = el('g', {}, bgp), sw = el('g', {}, bg), seed = E.seedOf(sb.id);
      const p0 = tr[0], w0 = E.windHere(scn, p0.x, p0.y, 0).from;
      const r = BoatDraw.draw(sw, doc.cls, { color: sb.color, pose: E.sailPose(p0.h, w0, { v: p0.v, base: 50, t: 0, seed }), t: 0, seed, heading: p0.h, speed: (p0.v || 0) / 50 });
      const lbl = sb.name && sb.name !== `Tekne ${sb.id}` ? sb.name : sb.id, lw = Math.max(22, lbl.length * 7.4 + 12);
      const tagg = el('g', {}, bgp);
      el('rect', { x: -lw / 2, y: 30, width: lw, height: 19, rx: 9.5, fill: 'rgba(2,21,38,.78)', stroke: sb.color, 'stroke-width': 1.5 }, tagg);
      el('text', { x: 0, y: 43.5, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#fff' }, tagg).textContent = lbl;
      return { tr, trail, ring, bg, tagg, sail: r && r.sail, boom: r && r.boom, L: r && r.L, my: r && r.my, seed };
    });
    playDraw();
  }
  function playState(t) { return pl.evs.find(e => t >= e.t0 && t <= e.t1) || null; }
  function playDraw() {
    if (!prev || !pl.boats) { if (pl.on) player.stop(); return; }   // oynarken son tekne silindi: oynatıcı kapanır
    const t = pl.t, scn = prev.scn, ev = playState(t);
    pl.boats.forEach((b, i) => {
      if (!b) return;
      const p = E.sampleTrack(b.tr, t), w = E.windHere(scn, p.x, p.y, t).from;
      b.bg.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) rotate(${p.h.toFixed(1)})`);
      b.tagg.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      if (b.sail) {
        const pose = E.sailPose(p.h, w, { v: p.v, base: 50, t, seed: b.seed, back: p.back });
        const sh = E.sailShape(pose, t, b.seed, b.L, b.my);
        b.sail.setAttribute('d', sh.d);
        if (b.boom) { b.boom.setAttribute('x2', sh.tip.x.toFixed(1)); b.boom.setAttribute('y2', sh.tip.y.toFixed(1)); }
      }
      let pts = '';                                          // kısa iz: son 1,6 sn
      for (let k = Math.max(0, t - 1.6); k <= t; k += 0.1) { const q = E.sampleTrack(b.tr, k); pts += `${q.x.toFixed(1)},${q.y.toFixed(1)} `; }
      b.trail.setAttribute('points', pts + `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      const on = ev && (ev.contact ? (i === ev.i || i === ev.j) : i === ev.hak);
      b.ring.setAttribute('cx', p.x.toFixed(1)); b.ring.setAttribute('cy', p.y.toFixed(1));
      b.ring.setAttribute('stroke', ev && ev.contact ? '#f87171' : '#d4ff3a');
      b.ring.setAttribute('opacity', on ? .95 : 0);
    });
    if (window.SailTaktikUI && SailTaktikUI.onPlay) try { SailTaktikUI.onPlay({ t, dur: pl.dur, txt: ev ? ev.txt : null, paused: pl.paused, rate: pl.rate, done: pl.done, slow: !!ev }); } catch (e) { /* yok */ }
  }
  function playTick(ts) {
    pl.raf = 0;
    if (!pl.on || pl.paused || document.hidden) { pl.last = 0; return; }
    const dt = pl.last ? Math.min(0.1, (ts - pl.last) / 1000) : 0; pl.last = ts;
    const slow = playState(pl.t) ? 0.35 : 1;                 // karşılaşmada ağır çekim
    pl.t = Math.min(pl.dur, pl.t + dt * pl.rate * slow);
    if (pl.t >= pl.dur) { pl.done = true; pl.paused = true; }
    playDraw();
    if (!pl.paused) pl.raf = requestAnimationFrame(playTick);
  }
  function playGo() { if (!pl.raf && pl.on && !pl.paused) { pl.last = 0; pl.raf = requestAnimationFrame(playTick); } }
  const player = {
    start() {
      if (!doc.boats.some(b => b.route.length)) { toast('Önce bir tekneye rota çiz.'); return false; }
      if (pl.on) player.stop();
      sel = null; drawBoat = -1; zoneMode = false; render();
      pl.on = true; pl.t = 0; pl.paused = false; pl.done = false;
      svg.classList.add('tk-playing'); playBuild(); playGo();
      try { if (window.SailTrack) SailTrack.log('taktik_onizle', { id: doc.id, how: 'yerinde' }); } catch (e) { /* yok */ }
      return true;
    },
    stop() { pl.on = false; if (pl.raf) cancelAnimationFrame(pl.raf); pl.raf = 0; if (pl.g) pl.g.remove(); pl.g = null; svg.classList.remove('tk-playing'); render(); },
    toggle() { if (!pl.on) return; if (pl.done) { pl.t = 0; pl.done = false; } pl.paused = !pl.paused; playDraw(); playGo(); },
    seek(t) { if (!pl.on) return; pl.t = Math.max(0, Math.min(pl.dur, t)); pl.done = pl.t >= pl.dur; playDraw(); },
    speed(r) { pl.rate = r; playDraw(); },
    on: () => pl.on,
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) playGo(); });

  // Yeni düzen (kullanıcı 2026-12-31 "yap"): taktik-yeni.js bu köprüyle durumu okur, aynı işleri çağırır
  window.SailTaktikUI = {
    doc: () => doc, sel: () => sel, drawing, canUndo: () => undo.length > 0, pvOpen: () => pv.open,
    select(s) { zoneMode = false; sel = s; drawBoat = -1; render(); },
    draw(i) { zoneMode = false; sel = { kind: 'boat', i }; drawBoat = i; render(); },
    stopDraw() { drawBoat = -1; sel = null; render(); },
    addZone() {                                              // + Bölge: hemen hazır boyda bölge koyar (sürükleyerek çizme yerine)
      doc.zones = doc.zones || [];
      if (doc.zones.length >= T.MAX_ZONES) { toast(`En çok ${T.MAX_ZONES} bölge olur.`); return false; }
      const c = [[730, 320], [270, 320], [500, 260], [730, 520], [270, 520]].find(([x, y]) => !doc.zones.some(z => Math.hypot(z.x - x, z.y - y) < 120)) || [500, 340];
      doc.zones.push({ sh: zShape === 'r' ? 'r' : 'c', x: c[0], y: c[1], ...(zShape === 'r' ? { w: 260, h: 180 } : { r: 120 }), d: E.norm360(doc.wind + 15) });
      zoneMode = false; sel = { kind: 'zone', i: doc.zones.length - 1 }; drawBoat = -1; changed(); return true;
    },
    // tekne hızlı işlemleri (kullanıcı 2027-01-01: "tekneyi seçince işlemleri çok hızlıca yapabilmeliyim, tekneyi kapatmamalı")
    routeUndo(i) {
      const b = doc.boats[i]; if (!b) return;
      const h = rhist[b.id] || [];
      if (h.length) { b.route = JSON.parse(h.pop()); rlast[b.id] = rsig(b); }
      else if (b.route.length) { b.route.pop(); rlast[b.id] = rsig(b); }
      else return;
      changed();
    },
    stopEnd(i, k) {                                          // rotanın son noktasında dur (k: auto | ruzgar); aynısı varsa kaldırır
      const b = doc.boats[i]; if (!b || !b.route.length) return null;
      const p = b.route[b.route.length - 1], on = p.st && p.st.k === k;
      if (on) delete p.st; else p.st = { d: 3, k };
      changed(); return !on;
    },
    stopOf(i) { const b = doc.boats[i], p = b && b.route[b.route.length - 1]; return p && p.st ? p.st.k : null; },
    delBoat(i) { if (!doc.boats[i]) return; doc.boats.splice(i, 1); sel = null; drawBoat = -1; changed(); },
    changed, render, toast, fit: () => fitAll(), shareLink, esc, openDlg, closeDlg, player, pvFull: () => preview(doc, 'onizle'),
  };
  render();
  // hazır senaryodan kopya (app.js copyToTactic): bir şey değiştirince Taktiklerim'e kendi taktiği olarak girer
  if (qs.get('kopya') && fresh) setTimeout(() => toast('Senaryonun kopyası açıldı. Bir şey değiştirdiğinde Taktiklerim’e kendi taktiğin olarak kaydedilir.', 6500), 500);
  saveState();
  fitAll();
  liveStart();
})();
