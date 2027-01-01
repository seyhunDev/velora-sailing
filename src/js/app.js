/* Arayüz: tam ekran sahne, senaryo seçimi, zaman çizelgesi, bilgi kartı, tekne ekleme/çıkarma */
(function () {
  const E = SailEngine;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, parent) => {
    if (window.SailPaper) attrs = SailPaper.fix(tag, attrs);   // kâğıt tasarım renkleri (app-shell.js)
    const n = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    // sahne yazıları yakın görünümde --ls ile büyür (style.css: tekne ve gösterge katmanında --ls = 1)
    if (tag === 'text' && attrs['font-size']) n.style.fontSize = `calc(${attrs['font-size']}px * var(--ls, 1))`;
    if (parent) parent.appendChild(n);
    return n;
  };
  const HULL = 50;                 // tekne boyu (px)
  const COURSE = { w: 1000, h: 680 };   // senaryo koordinat alanı
  const EXTRA_COLORS = ['#ffd166', '#c77dff', '#90be6d', '#f9844a', '#48cae4', '#f94144', '#b5e48c'];
  // senaryo grupları (scenarios.js KATALOG): ana sayfa sekmeleri ve kod renkleri
  const CAT_COLORS = { 'Start': 'var(--c-taktik)', 'Parkur': 'var(--c-teknik)', 'Şamandıra': 'var(--c-ileri)', 'Kurallar': 'var(--c-kural)', 'Teknik': 'var(--c-ileri-teknik)', 'Taktiklerim': 'var(--c-mine)' };
  // tekne rolleri: sahnede etiket kenarı + simge, kartta rozet
  const PAPER = !!(window.SailPaper && SailPaper.on);   // kâğıt tasarım (2026-12-07): tek renk yeşil, hata kırmızı
  const ROLES = {
    hak:   { label: 'Hak sahibi', glyph: '✓', color: PAPER ? '#2f6f5e' : '#34d399' },
    yol:   { label: 'Yol verir',  glyph: '!', color: PAPER ? '#26262a' : '#fbbf24' },
    dogru: { label: 'Doğru',      glyph: '✓', color: PAPER ? '#2f6f5e' : '#34d399' },
    hata:  { label: 'Hata',       glyph: '✕', color: PAPER ? '#c2473f' : '#f87171' }
  };
  // kâğıtta ders teknelerinin rengi rolünden gelir: doğru / hak sahibi yeşil, hata kırmızı, yol veren koyu;
  // rolsüz tekneler sırayla yeşil, koyu, soluk (iki rolsüz tekne aynı renk olmasın)
  const PAPER_FREE = ['#2f6f5e', '#26262a', '#8a877e', '#5b7f74', '#6b675e'];
  function paperColors(boats) {
    if (!PAPER) return boats;
    const used = new Set(boats.map(b => ROLES[b.role] && ROLES[b.role].color).filter(Boolean));
    let k = 0;
    return boats.map(b => {
      if (ROLES[b.role]) return Object.assign(b, { color: ROLES[b.role].color });
      if (b.crowd) return b;                                             // filo hep soluk kalır, konu teknesiyle karışmaz
      let c = PAPER_FREE[k % PAPER_FREE.length];
      while (used.has(c) && k < PAPER_FREE.length - 1) c = PAPER_FREE[++k];
      k++; used.add(c);
      return Object.assign(b, { color: c });
    });
  }
  const splitTitle = t => { const m = t.match(/^(\S+?\d+[a-z]?)\s*·\s*(.*)$/); return m ? [m[1], m[2]] : ['', t]; };
  // SVG içi kutuların genişliği metne göre: tahmini değil ölçülmüş genişlik (taşma olmasın)
  const measureCtx = document.createElement('canvas').getContext('2d');
  const FONT = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  const textW = (str, size, weight = 400, spacing = 0) => {
    measureCtx.font = `${weight} ${size}px ${FONT}`;
    return measureCtx.measureText(str).width + spacing * str.length;
  };
  const fmtClock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CROWD_COLORS = ['#c9d6e3', '#b8c7d6', '#aab9c9', '#d5dde6', '#bfcbd8', '#a3b3c4', '#cdd7e1', '#b0bfcf', '#dbe3ea', '#9fb0c3'];

  const state = {
    scn: null, boats: [], extras: [], t: 0, playing: false, speed: 1, lastTs: 0,
    show: window.SailShow ? SailShow.get() : { wind: true, rungs: true, labels: true, trails: false, shadows: true, startLay: false },   // cihazda kalır (app-shell.js SailShow)
    vb: { x: 0, y: 0, w: COURSE.w, h: COURSE.h },      // ekranı dolduran görünüm alanı
    follow: true, stepIdx: 0, infoOpen: true, zoom: null, rungNotes: [], ls: 1
  };
  let dene = null;                  // Şimdi sen dene: elle sürülen teknenin durumu (bkz. deneStart)
  let narrIdx = -1;                 // sesli anlatımda şu an okunan adım (-1: yok)

  const phoneMq = window.matchMedia('(max-width: 640px), (max-height: 460px)');

  // ---------- Görünüm alanı: sahne oranına göre su alanını genişlet ----------
  function fitViewBox() {
    const svg = $('course');
    const W = svg.clientWidth || 1, H = svg.clientHeight || 1;
    // ders açıkken (2026-12-26): dersin sahnesi (konu tekneleri + start hattı) kartın AÇIK bıraktığı alana sığar; eskiden parkurun sağ
    // tarafı (hakem botu, bazen konu teknesi) bilgi kartının altında kalıyordu. Görünüm sabittir, kamera izlemez.
    if (state.scn && !state.scn.user && camStage) {
      const a = camArea();
      const B = camStage, p = 44, k = Math.max(0.42, Math.min(CAM.maxScale, a.w / (B.x1 - B.x0 + 2 * p), a.h / (B.y1 - B.y0 + p + CAM.padTop)));
      const cx = (B.x0 + B.x1) / 2, bh = (B.y1 - B.y0 + p + CAM.padTop) * k;
      const top = a.y + Math.min(Math.max(0, a.h - bh), Math.max((a.h - bh) / 2, 116 - a.y));   // yer varsa sahne sol üstteki rüzgar kadranının altından başlar
      state.vb = { x: cx - (a.x + a.w / 2) / k, y: B.y0 - CAM.padTop - top / k, w: W / k, h: H / k };
      svg.setAttribute('viewBox', `${state.vb.x.toFixed(1)} ${state.vb.y.toFixed(1)} ${state.vb.w.toFixed(1)} ${state.vb.h.toFixed(1)}`);
      return;
    }
    const aspect = W / H, ca = COURSE.w / COURSE.h;
    let w = COURSE.w, h = COURSE.h;
    if (aspect > ca) w = COURSE.h * aspect; else h = COURSE.w / aspect;
    // dikey ekranda fazla yükseklik: tablette parkur aşağıda (üst boşluk bilgi kartına), telefonda yukarıda (kart altta)
    const topShare = (typeof phoneMq !== 'undefined' && phoneMq.matches) ? 0.22 : 0.68;
    // geniş ekranda bilgi kartı sağda: yatay fazlalığı sağa ver ki parkur kartın altında kalmasın
    let x = -(w - COURSE.w) / 2;
    const card = $('infoCard');
    if (!phoneMq.matches && state.infoOpen && card && aspect > ca && !matchMedia('(max-width: 1100px) and (orientation: portrait)').matches) {
      const upp = w / W, need = (card.offsetWidth + 28) * upp;      // kartın kapladığı genişlik (SVG birimi)
      const extra = w - COURSE.w, right = Math.min(extra, need);
      x = -(extra - right) / 2;
    }
    state.vb = { x, y: -(h - COURSE.h) * topShare, w, h };
    svg.setAttribute('viewBox', `${state.vb.x} ${state.vb.y} ${w} ${h}`);
  }

  // ---------- Yakın görünüm (odak kamerası) ----------
  // Telefonda parkurun tamamı sığdırılınca tekneler çok küçük kalıyor. Bunun yerine olayın geçtiği
  // kutu (teknelerin rotaları + start hattı) bilgi kartının üstünde kalan alana sığdırılır.
  // Senaryonun tamamı yeterince büyük sığıyorsa görünüm sabit; sığmıyorsa kamera teknelerin
  // o anki çevresini (t-2 … t+4 sn) yumuşakça izler. İzlerken yakınlık SABİT (minScale: tekne ≈ 38 px),
  // yalnız kaydırma yapılır: zoom oynayıp göz yormasın.
  const CAM = { dt: 0.5, floor: 0.5, minScale: 0.85, maxScale: 1.3, pad: 64, padTop: 70, minBox: 340, back: 2, ahead: 4 };
  let camCur = null, camFull = null, camStage = null, camWins = [];
  // Taktiklerim (kendi taktiğin, ön izleme dahil): kamera KENDİLİĞİNDEN hareket etmez; görünüm taktiğin kamera ayarından (scn.cam) gelir.
  // elle kamera (camMan: +/−, tekerlek, iki parmak, sürükle) taktiğin kamera anahtarının yerine geçer (kullanıcı 2026-12-17)
  let camMan = null, camKeyI = -2;
  const follow = () => !!(state.scn && state.scn.user);
  function camOn() { if (dene) return true; if (state.zoom == null && follow()) return true; return state.zoom == null ? phoneMq.matches : state.zoom; }
  function boxOf(t0, t1, full) {
    const scn = state.scn, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const add = (x, y) => { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; };
    // izleme penceresinde yalnız dersin tekneleri (filo görünümün dışında kalabilir); tam kutuda herkes.
    // Yazı boyları bilinmediğinden tekne yazıları için kenarlarda CAM.pad payı bırakılır.
    for (const bt of full === true ? [...state.boats, ...state.extras] : state.boats.filter(b => !b.crowd)) for (let t = t0; t <= t1 + 1e-6; t += 0.5) { const q = E.sampleTrack(bt.track, t); add(q.x, q.y); }
    // sabit nesneler (pin, hakem botu + yazısı, şamandıra + yazısı): tam kutuda hepsi; izlemede yalnız teknelere
    // yakın olanlar (ders o uçta geçiyorsa uç görünsün). Hazırlık bayrağı gösterilen senaryoda hat hep görünür.
    const fixed = [];
    if (scn.line) {
      const { pin, boat: cb } = scn.line;
      fixed.push([{ x: pin.x, y: pin.y }, { x: pin.x, y: pin.y + 28 }], [{ x: cb.x - 20, y: cb.y - 50 }, { x: cb.x + (scn.committeeLabel === 'upright' ? 92 : 70), y: cb.y + 64 }]);
      if (scn.prepFlag) fixed.push([{ x: cb.x + 70 + textW(`Hazırlık bayrağı: ${scn.prepFlag}`, 14), y: cb.y - 46 }]);
      if (scn.recall) fixed.push([{ x: cb.x + 70 + textW('X bayrağı: erken çıkan var', 14), y: cb.y - 46 }]);
      if (scn.genelGeri) fixed.push([{ x: cb.x + 76 + textW('Genel geri çağırma', 14), y: cb.y - 46 }]);
    }
    for (const m of scn.marks || []) fixed.push([{ x: m.x, y: m.y - 28 }, { x: m.x + 16 + textW(m.label || '', 12) , y: m.y + 6 }]);
    const near = 170, b0 = { ...b };
    for (const f of fixed) {
      const keep = full || ((scn.prepFlag || scn.recall || scn.genelGeri) && scn.line) || f.some(p => p.x > b0.x0 - near && p.x < b0.x1 + near && p.y > b0.y0 - near && p.y < b0.y1 + near);
      if (keep) f.forEach(p => add(p.x, p.y));
    }
    // karadan kerteriz dersinde fener ve pin hep görünür (telefonda yakın görünüm dahil)
    if (scn.shore && scn.shore.mark && scn.line) { const m = scn.shore.mark; add(m.x - 24, m.y - 34); add(m.x + 24, m.y + 30); add(scn.line.pin.x, scn.line.pin.y); }
    return b;
  }
  // görünür alan (SVG öğesinin pikselleri): bilgi kartının ve sol üst göstergenin kapladığı yer çıkarılır
  function camArea() {
    const svg = $('course'), W = svg.clientWidth || 1, H = svg.clientHeight || 1;
    const a = { x: 0, y: 0, w: W, h: H };
    const card = $('infoCard');
    if (state.scn && !state.scn.user) a.h -= 28;                      // derste alttaki logo satırı boş kalsın (tekne etiketi üstüne binmesin)
    if (state.infoOpen && card) {
      const sr = svg.getBoundingClientRect(), cr = card.getBoundingClientRect();
      // kartın yanındaki en geniş boş alan: solunda, altında ya da üstünde (iPad dikeyde kart sağ üstte geniş durur → altındaki alan;
      // kullanıcı 2026-12-15: "taktik yukarıda, kartın altında kalıyor, aşağısı boş")
      if (cr.width && cr.height) {
        const left = Math.max(0, cr.left - sr.left - 6), below = Math.max(0, sr.bottom - cr.bottom - 6), above = Math.max(0, cr.top - sr.top - 6);
        const opts = [[left * H, () => { a.w = Math.max(160, left); }], [W * below, () => { a.y = H - below; a.h = Math.max(120, below - (H - a.h)); }], [W * above, () => { a.h = Math.max(120, above); }]];
        const best = opts.reduce((m, o) => (o[0] > m[0] ? o : m));
        if (best[0] > 0) best[1]();
      }
    }
    if (H > W && a.y < 80) { const cut = 80 - a.y; a.y = 80; a.h = Math.max(100, a.h - cut); }                       // dikey ekran: pusula/sayaç için üstte pay
    if (follow()) {                                                                // soldaki dikey yakınlaştırma düğmeleri (telefonda köşede yatay: alan kesilmez)
      const zr = $('zoomCtl').getBoundingClientRect(), sr = svg.getBoundingClientRect();
      if (zr.width && zr.height > zr.width) { const cut = zr.right - sr.left + 6; a.x += cut; a.w = Math.max(120, a.w - cut); }
    }
    return a;
  }
  // ölçü anlatılırken (merdiven, pusula, scn.genis: [[from, to], …]) yakın görünüm de bütün start hattını ve ölçü çizimini içine alır
  const genisAt = t => { const c = state.scn, on = r => r && t >= (r.from || 0) && (r.to == null || t <= r.to); return !!(c && c.line && (on(c.ladder) || on(c.pusula) || (c.genis || []).some(g => t >= g[0] && t <= g[1]))); };
  function genisBox(b) {
    const c = state.scn, { pin, boat } = c.line, o = { ...b }, add = (x, y) => { o.x0 = Math.min(o.x0, x); o.x1 = Math.max(o.x1, x); o.y0 = Math.min(o.y0, y); o.y1 = Math.max(o.y1, y); };
    add(pin.x, pin.y); add(boat.x + (c.committeeLabel === 'upright' ? 90 : 30), boat.y + 50);
    if (c.pusula) add((pin.x + boat.x) / 2, (pin.y + boat.y) / 2 - 150);
    if (c.ladder) { const w = E.windAt(c.wind, state.t), up = E.fwd(w), d = (pin.x - boat.x) * up.x + (pin.y - boat.y) * up.y, lo = d < 0 ? pin : boat; add(lo.x + up.x * Math.abs(d), lo.y + up.y * Math.abs(d)); }
    return o;
  }
  function camTarget(box, a, kFix) {
    const bw = Math.max(CAM.minBox, box.x1 - box.x0 + 2 * CAM.pad), bh = Math.max(CAM.minBox * 0.6, box.y1 - box.y0 + CAM.pad + CAM.padTop);
    const k = kFix || Math.min(CAM.maxScale, a.w / bw, a.h / bh);
    const cx = (box.x0 + box.x1) / 2, cy = (box.y0 - CAM.padTop + box.y1 + CAM.pad) / 2;
    return { k, cx, cy };
  }
  function camKey() {
    const c = state.scn && state.scn.cam; let i = -1;
    if (c) c.forEach((x, j) => { if (x.t <= state.t + 0.01) i = j; });
    return i;
  }
  function camBase(a, i) {
    const x = i >= 0 && state.scn.cam[i];
    if (x && x.v === 'yer') return { k: Math.max(0.12, Math.min(4, a.w / x.w, a.h / x.h)), cx: x.x, cy: x.y };
    const F = camTarget(camFull, a);
    return { k: Math.min(F.k, a.w / COURSE.w, a.h / COURSE.h), cx: F.cx, cy: F.cy };
  }
  function camView(snap, dt) {
    const svg = $('course'), W = svg.clientWidth || 1, H = svg.clientHeight || 1, a = camArea();
    let tg = camTarget(camFull, a);
    if (follow()) {
      // kendi taktiğin (kullanıcı 2026-12-17: "zoom otomatik olmasın, ben ayarlayayım"): kamera kendiliğinden İZLEMEZ.
      // Görünüm = taktiğin kamera anahtarı (bütün sahne ya da kaydedilen yer); izleyen +/−, tekerlek, iki parmak, sürükleme ile değiştirir.
      // Yeni bir kamera anahtarına geçilince (yazarın zamanladığı görünüm) elle ayar bırakılır.
      const ki = camKey();
      if (ki !== camKeyI) { camKeyI = ki; camMan = null; }
      tg = camMan ? { ...camMan } : camBase(a, ki);
    } else if (!dene && genisAt(state.t)) {
      tg = camTarget(genisBox(boxOf(state.t, state.t)), a);
    } else if (tg.k < CAM.minScale && camWins.length) {
      // yakınlık: ±3 sn içindeki pencerelerin hepsini sığdıracak kadar (yavaş değişir), en az tüm senaryo kadar;
      // merkez dersin teknelerinin o anki çevresi; senaryo kutusunun dışına boşuna taşmasın
      const i0 = Math.max(0, Math.floor((state.t - 3) / CAM.dt)), i1 = Math.min(camWins.length - 1, Math.ceil((state.t + 3) / CAM.dt));
      let k = CAM.maxScale;
      for (let i = i0; i <= i1; i++) k = Math.min(k, camTarget(camWins[i], a).k);
      k = Math.max(tg.k, k, CAM.floor);                     // alt sınır: tekne en az ~25 px (kenardaki nesne taşabilir)
      const win = camTarget(boxOf(Math.max(0, state.t - CAM.back), Math.min(state.scn.duration, state.t + CAM.ahead)), a, k);
      const hw = a.w / 2 / k, hh = a.h / 2 / k, F = camFull;
      const clampC = (c, lo, hi, half) => hi - lo <= 2 * half ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, c));
      tg = { k, cx: clampC(win.cx, F.x0 - CAM.pad, F.x1 + CAM.pad, hw), cy: clampC(win.cy, F.y0 - CAM.padTop, F.y1 + CAM.pad, hh) };
    }
    if (dene) {                                                 // Şimdi sen dene: kamera senin teknende (yakınlık aynı)
      // teknenin gittiği yön daha çok görünsün (ileriye bakış); kamera yumuşak kaydığı için tramolada sarsılmaz
      const b = dene.b, f = E.fwd(b.h), look = Math.min(a.w, a.h) / 2 / tg.k * 0.35;
      tg = { k: tg.k, cx: b.x + f.x * look, cy: b.y + f.y * look };
    }
    if (snap || !camCur) camCur = { ...tg };
    else { const f = 1 - Math.exp(-(dt || 0.016) * (follow() ? 1.8 : 2.5)); for (const key of ['k', 'cx', 'cy']) camCur[key] += (tg[key] - camCur[key]) * f; }
    const { k, cx, cy } = camCur, w = W / k, h = H / k;
    state.vb = { x: cx - (a.x + a.w / 2) / k, y: cy - (a.y + a.h / 2) / k, w, h };
    svg.setAttribute('viewBox', `${state.vb.x.toFixed(1)} ${state.vb.y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
  }
  // elle kamera (kendi taktiğin): +/−, tekerlek (imlecin altındaki nokta yerinde kalır), iki parmak (sıkıştır + kaydır), tek parmak / fare sürükle = kaydır.
  // Sığdır = taktiğin kendi görünümüne dön. Seçilen görünüm, yazarın sonraki kamera anahtarına kadar kalır.
  function camScreen(cl) {
    const a = camArea(), r = $('course').getBoundingClientRect(), acx = a.x + a.w / 2, acy = a.y + a.h / 2;
    return { dx: (cl ? cl.clientX - r.left : acx) - acx, dy: (cl ? cl.clientY - r.top : acy) - acy };
  }
  function manZoom(f, cl) {
    const c = camMan || camCur; if (!c) return;
    const m = camScreen(cl), px = c.cx + m.dx / c.k, py = c.cy + m.dy / c.k, k = Math.max(0.12, Math.min(4, c.k * f));
    camMan = { k, cx: px - m.dx / k, cy: py - m.dy / k }; render({ snap: true });
  }
  function manPan(dx, dy) {
    const c = camMan || camCur; if (!c) return;
    camMan = { k: c.k, cx: c.cx - dx / c.k, cy: c.cy - dy / c.k }; render({ snap: true });
  }
  $('zIn').onclick = () => manZoom(1.35);
  $('zOut').onclick = () => manZoom(1 / 1.35);
  $('zFit').onclick = () => { camMan = null; render({ snap: !state.playing }); };
  $('course').addEventListener('wheel', e => {
    if (!follow() || dene) return;
    e.preventDefault(); manZoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.004)), e);
  }, { passive: false });
  { const tp = new Map(); let last = null, moved = false;
    const st = $('course');
    const mid = () => { const v = [...tp.values()], n = v.length || 1; return { clientX: v.reduce((s, p) => s + p.x, 0) / n, clientY: v.reduce((s, p) => s + p.y, 0) / n, d: v.length > 1 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) || 1 : 0 }; };
    st.addEventListener('pointerdown', e => {
      if (!follow() || dene || e.button > 0 || tp.size >= 2) return;
      tp.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = mid(); if (tp.size === 1) moved = false;
      try { st.setPointerCapture(e.pointerId); } catch (er) { /* yok */ }
    });
    st.addEventListener('pointermove', e => {
      if (!tp.has(e.pointerId)) return;
      tp.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const m = mid();
      if (!moved && Math.hypot(m.clientX - last.clientX, m.clientY - last.clientY) < 5 && !(m.d && last.d && Math.abs(m.d - last.d) > 5)) return;
      moved = true;
      if (m.d && last.d) manZoom(m.d / last.d, m);
      manPan(m.clientX - last.clientX, m.clientY - last.clientY);
      last = m;
    });
    const up = e => { if (!tp.delete(e.pointerId)) return; last = tp.size ? mid() : null; };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  }
  function updateView(snap, dt) { if (state.scn && camOn()) camView(snap, dt); else fitViewBox(); }

  // ---------- Senaryo yükleme ----------
  function loadScenario(scn) {
    // açılan ders Yeni eklenenler'den çıkar (kullanıcı 2026-12-17: "bir kez bakınca bir daha yeni diye görünmesin")
    if (scn && !scn.user && scn.id && location.hash.slice(1) === scn.id) try { yeniDone([{ id: scn.id }]); } catch (e) { /* yok */ }
    if (dene) deneExit(); deneOffer(false);
    const wasUser = document.body.classList.contains('scn-user');
    state.scn = scn; state.t = 0; state.playing = false; state.stepIdx = 0; camMan = null; camKeyI = -2;
    document.body.classList.toggle('scn-user', !!scn.user);
    if (wasUser && !scn.user && !state.infoOpen) setInfoOpen(true);   // taktikten derse geçince bilgi kartı geri
    state.watchNew = true;                                          // izleme sayacı yeniden (watchTick)
    quizReset(); quizHide();
    state.boats = paperColors(scn.boats.map(b => ({ ...b })));
    // kalabalık filo: senaryoda tanımlı, kural motoruyla birlikte simüle edilen tekneler
    state.extras = (scn.crowd || []).map((c, i) => {
      const b = { id: c.id || String(i + 1), name: c.name || `Filo ${i + 1}`, color: c.color || CROWD_COLORS[i % CROWD_COLORS.length], tack: c.tack || 'starboard', extra: true, crowd: true };
      if (c.slot != null && scn.line) { const { pin, boat: cb } = scn.line; b.slot = { x: pin.x + (cb.x - pin.x) * c.slot, y: pin.y + (cb.y - pin.y) * c.slot }; b.row = c.row || 0; b.back = c.back || 0; }
      else b.pos = c.pos;
      b.v0 = c.v0; b.wait = c.wait; b.drift = c.drift;
      return b;
    });
    simulateExtras();
    camFull = boxOf(0, scn.duration, true); camCur = null;
    camStage = boxOf(0, scn.duration, 'ders');                         // dersin tekneleri + start hattı (filo kenardan taşabilir)
    camWins = [];
    for (let t = 0; t <= scn.duration + 1e-6; t += CAM.dt) camWins.push(boxOf(Math.max(0, t - CAM.back), Math.min(scn.duration, t + CAM.ahead)));
    if (!camOn()) fitViewBox();                                       // sahne yeni dersin kutusuna göre
    $('scrub').max = scn.duration;
    glText($('scnSummary'), scn.summary);
    const [code, ttl] = splitTitle(scn.title);
    $('curCode').textContent = code; $('curTitle').textContent = ttl;
    $('btnScenarios').title = `${scn.category}${scn.topic ? ' · ' + scn.topic : ''} · senaryo seç`;
    $('btnScenarios').style.setProperty('--cat', CAT_COLORS[scn.category] || 'var(--accent)');
    document.title = `${scn.title} · Arvoyo Sailing`;
    // kendi taktiğin: Düzenle → Taktik oluştur (paylaşılan: kendi kopyan olarak açılır)
    const ed = $('btnEdit');
    if (ed) {
      ed.classList.toggle('hidden', !scn.user || !!TEK_ID);
      if (scn.user && window.SailTaktik) ed.href = /^[sp]-/.test(scn.id) ? 'taktik.html?t=' + SailTaktik.encode(scn.doc) : 'taktik.html?id=' + encodeURIComponent(scn.doc.id);
    }
    $('btnShare').classList.toggle('hidden', !!scn.user);          // kendi taktiğin Taktik oluştur'dan paylaşılır
    document.querySelectorAll('.card').forEach(c => c.classList.toggle('active', c.dataset.id === scn.id));
    updateScnNav();
    setFollow(true);
    buildLegend(); buildTimeline(); buildSideOptions(); drawCourse(); updatePlayButton();
    if (window.SailRigView) { SailRigView.show(scn.rig); document.body.classList.toggle('has-rig', !!scn.rig); }
    narrStop(); updateNarrButton();
    // kendi taktiğin: bilgi kartı yok, adımlar sahnede kısa yazı (kullanıcı 2026-12-16 "bilgi ekranı gereksiz")
    capHide(); if (scn.user && state.infoOpen) setInfoOpen(false);
    showStep(0, false); render();
    if (window.SailTrack) SailTrack.log('scenario', { id: scn.id, title: scn.title, category: scn.category });
    // "İzlemeye devam et": kaldığı saniyeden başlar
    if (resumeNext && resumeNext.id === scn.id && resumeNext.t > 0.5 && resumeNext.t < scn.duration - 1) { state.t = resumeNext.t; quizRewind(); render(); }
    resumeNext = null;
    try { if (document.body.classList.contains('dl-on')) dlBuild(); } catch (e) { /* liste henüz kurulmadı */ }
  }
  let resumeNext = null;
  // Tekne listesi: renkli kimlik + kısa ad + rol rozeti; filo tek satırda özetlenir
  function buildLegend() {
    const c = $('legend'); c.innerHTML = '';
    const used = new Set();
    for (const b of state.boats) {
      if (b.crowd) continue;                                // senaryonun gri filo tekneleri tek satırda
      const r = ROLES[b.role]; if (r) used.add(b.role);
      const row = document.createElement('div'); row.className = 'boat-row'; row.title = b.name + (r ? ' · ' + r.label : '');
      row.innerHTML = `<span class="boat-id" style="--c:${b.color}">${esc(b.id)}</span><span class="boat-name">${esc(b.name)}</span>` +
        (r ? `<span class="role" style="--r:${PAPER && b.role === 'yol' ? '#b9c3d3' : r.color}"><i>${r.glyph}</i>${r.label}</span>` : '');
      c.appendChild(row);
    }
    const crowd = state.extras.filter(b => b.crowd).length, fleet = state.boats.filter(b => b.crowd).length;
    if (crowd || fleet) {
      const n = crowd + fleet, row = document.createElement('div'); row.className = 'boat-row crowd-row';
      row.innerHTML = `<span class="boat-id">1–${n}</span><span class="boat-name">Filo · ${n} tekne${crowd ? ', kurallara göre' : ''}</span>`;
      c.appendChild(row);
    }
    const key = $('roleKey');
    key.innerHTML = state.show.labels ? '<span><b class="k s">S</b> sancak kontra</span><span><b class="k i">İ</b> iskele kontra</span><span>etiket kenarı = rol</span>' : '';
  }
  // Zaman çizelgesi: her adım için tıklanabilir işaret; kartta adım çubuğu
  function buildTimeline() {
    const scn = state.scn, ticks = $('ticks'), bar = $('stepBar');
    ticks.innerHTML = ''; bar.innerHTML = '';
    scn.steps.forEach((st, i) => {
      const t = document.createElement('button'); t.style.left = (st.t / scn.duration * 100) + '%'; t.title = `${i + 1}. ${st.title}`;
      t.onclick = () => { quizHide(); state.t = st.t; quizRewind(); state.playing = false; narrStop(); updatePlayButton(); setFollow(true); render(); };
      ticks.appendChild(t);
      const b = document.createElement('button'); b.title = `${i + 1}. ${st.title}`; b.setAttribute('aria-label', `Adım ${i + 1}`);
      b.onclick = () => browse(i);
      bar.appendChild(b);
    });
  }
  function buildSideOptions() {
    const sel = $('selSide'); sel.innerHTML = '';
    const lab = state.scn.addBoatLabels || (state.scn.line
      ? { pin: 'Pin ucu', middle: 'Orta', committee: 'Hakem botu ucu' }
      : { pin: 'Sol', middle: 'Orta', committee: 'Sağ' });
    for (const k of Object.keys(state.scn.addBoat || {})) {
      const o = document.createElement('option'); o.value = k; o.textContent = lab[k] || k; sel.appendChild(o);
    }
  }

  // ---------- Bilgi kartı ----------
  // Sözlük (js/glossary.js): terimlere dokununca kısa açıklama + çizim
  function glText(el, text) { if (window.SailGloss && SailGloss.mark) SailGloss.mark(el, text); else el.textContent = text; }
  function stepAt(t) { let i = 0; state.scn.steps.forEach((s, k) => { if (t >= s.t - 1e-6) i = k; }); return i; }
  function showStep(i, flash) {
    const steps = state.scn.steps; i = Math.max(0, Math.min(steps.length - 1, i));
    const changed = i !== state.stepIdx; state.stepIdx = i;
    const s = steps[i];
    $('stepIdx').textContent = `Adım ${i + 1} / ${steps.length}`;
    [...$('stepBar').children].forEach((b, k) => { b.classList.toggle('cur', k === i); b.classList.toggle('done', k < i); });
    $('stepTitle').textContent = s.title; glText($('stepText'), s.text);
    $('btnPrev').disabled = i === 0; $('btnNext').disabled = i === steps.length - 1;
    if (flash && changed) { const c = $('infoCard'); c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }
    if (state.scn.user && flash && changed && i > 0) capShow(s);
  }
  // Taktik notu sahnede: üstte ortada ince yazı, okuma süresi kadar (en az 4, en çok 9 sn) kalır, sonra söner
  let capTimer = 0;
  function capShow(s) {
    const c = $('scnCap'); if (!c) return;
    $('scnCapT').textContent = s.title && s.title !== 'Not' ? s.title : ''; $('scnCapX').textContent = s.text || '';
    c.classList.remove('hidden', 'out'); clearTimeout(capTimer);
    capTimer = setTimeout(() => { c.classList.add('out'); capTimer = setTimeout(() => c.classList.add('hidden'), 500); }, Math.max(4000, Math.min(9000, (s.text || '').length * 60)));
  }
  function capHide() { clearTimeout(capTimer); const c = $('scnCap'); if (c) c.classList.add('hidden'); }
  function setInfoOpen(open) {
    if (open && state.scn && state.scn.user) open = false;            // taktikte bilgi kartı yok (kullanıcı 2026-12-16)
    state.infoOpen = open; $('infoCard').classList.toggle('hidden', !open); $('btnInfo').classList.toggle('on', open);
    // kart açılıp kapanınca (ve telefonda daraltılınca) görünür alan değişir
    requestAnimationFrame(() => {
      // telefonda marka (sol alt) çekmecenin hemen üstünde dursun
      $('infoCard').parentNode.style.setProperty('--sheet', (phoneMq.matches && state.infoOpen ? $('infoCard').offsetHeight : 0) + 'px');
      camCur = null; updateView(true); if (state.scn) render();
    });
  }

  // ---------- Ek tekneler: kural motoruyla birlikte simüle edilir ----------
  function simulateExtras() {
    const scn = state.scn;
    // senaryo tekneleri + filo + ek tekneler birlikte; pis rüzgar yavaşlaması dahil (SailRules.buildScene)
    const sc = SailRules.buildScene(scn, state.extras.map(b => ({ pos: b.pos, slot: b.slot, row: b.row, back: b.back, tack: b.tack, v0: b.v0, wait: b.wait, drift: b.drift })));
    state.boats.forEach((b, i) => b.track = sc.scripted[i]);
    state.extras.forEach((b, i) => b.track = sc.extras[i]);
  }
  function addBoat() {
    const scn = state.scn; if (!scn.addBoat) return;
    const side = $('selSide').value, tack = $('selTack').value;
    const n = state.extras.length;
    const boat = { id: 'X' + (n + 1), name: `Tekne ${n + 1} (${tack === 'starboard' ? 'sancak' : 'iskele'})`,
      color: EXTRA_COLORS[n % EXTRA_COLORS.length], tack, extra: true };
    if (scn.line && scn.startAt > 0) {
      // start senaryosu: hat üstünde bir geçiş noktası (slot) seç; tekne geride bekleyip oradan geçer
      const { pin, boat: cb } = scn.line;
      const slots = (scn.startSlots || { pin: [0.12, 0.26], middle: [0.5, 0.62], committee: [0.9, 0.78] })[side] || [0.5];
      const k = state.extras.filter(b => b.side === side).length;      // bu uçta kaçıncı tekne
      const u = slots[k % slots.length];
      boat.side = side;
      boat.slot = { x: pin.x + (cb.x - pin.x) * u, y: pin.y + (cb.y - pin.y) * u };
      boat.row = Math.floor(k / slots.length);        // slotlar dolunca 2. sıra: daha geride bekler
    } else {
      const pos = scn.addBoat[side];
      boat.pos = { x: pos.x + (n % 3 - 1) * 26, y: pos.y + Math.floor(n / 3) * 44 };
    }
    state.extras.push(boat);
    simulateExtras(); buildLegend(); render();
  }
  function removeBoat() { state.extras.pop(); simulateExtras(); buildLegend(); render(); }

  // ---------- Sabit parkur ----------
  let cbNode = null, pinNode = null;                                   // hakem botu: rüzgarla döner (demirde başı rüzgarda)
  function drawCourse() {
    const g = $('courseLayer'); g.innerHTML = ''; cbNode = null; pinNode = null;
    const scn = state.scn;
    if (scn.line) {
      const { pin, boat } = scn.line;
      el('line', { x1: pin.x, y1: pin.y, x2: boat.x, y2: boat.y, stroke: '#ffd166', 'stroke-width': 2, 'stroke-dasharray': '10 8', opacity: .9 }, g);
      if (scn.line.pinBoat) {
        pinNode = E.drawCommitteeBoat(el, g);
        pinNode.setAttribute('transform', E.pinBoatTransform(scn.line, E.windAt(scn.wind, state.t)));
        el('text', { x: pin.x, y: pin.y + 60, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 12, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.45)', 'stroke-width': 3 }, g).textContent = 'Pin teknesi';
      } else {
        el('circle', { cx: pin.x, cy: pin.y, r: 7, fill: '#ff8c42', stroke: '#fff', 'stroke-width': 1.5 }, g);
        el('text', { x: pin.x, y: pin.y + 24, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 12 }, g).textContent = scn.line.finish ? 'Bitiş şamandırası' : 'Pin';
      }
      cbNode = E.drawCommitteeBoat(el, g);
      cbNode.setAttribute('transform', E.committeeBoatTransform(boat.x, boat.y, E.windAt(scn.wind, state.t)));
      // committeeLabel: 'right' → yazı hakem botunun sağına (sol tarafta bekleyen tekneyle çakışmasın)
      // 'upright' → sağ üstte (botun sağında, hat hizasında bekleyen tekne varsa)
      const cbRight = scn.committeeLabel === 'right' || scn.committeeLabel === 'upright', cbUp = scn.committeeLabel === 'upright';
      el('text', { x: boat.x + (cbRight ? 30 : 14), y: boat.y + (cbUp ? -26 : cbRight ? 52 : 60), 'text-anchor': cbRight ? 'start' : 'middle', fill: '#ffd166', 'font-size': 12, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.45)', 'stroke-width': 3 }, g).textContent = 'Hakem botu';
      if (scn.line.finish) {           // bitiş hattı (kullanıcı 2026-11-29, Kurallar dersleri): hattın ortasında yazı
        const mx = (pin.x + boat.x) / 2, my = (pin.y + boat.y) / 2, a = Math.atan2(boat.y - pin.y, boat.x - pin.x) * 180 / Math.PI;
        el('text', { x: mx, y: my - 10, transform: `rotate(${a.toFixed(1)} ${mx} ${my})`, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 13, 'font-weight': 700, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.45)', 'stroke-width': 3 }, g).textContent = 'BİTİŞ HATTI';
      }
    }
    for (const m of scn.marks || []) {
      if (m.zone) {
        el('circle', { cx: m.x, cy: m.y, r: 3 * HULL, fill: 'rgba(255,209,102,0.06)', stroke: '#ffd166', 'stroke-width': 1.5, 'stroke-dasharray': '6 6' }, g);
        el('text', { x: m.x, y: m.y - 3 * HULL - 8, 'text-anchor': 'middle', fill: '#ffd166', 'font-size': 12 }, g).textContent = 'Bölge (3 tekne boyu)';
      }
      el('circle', { cx: m.x, cy: m.y, r: 8, fill: '#ff8c42', stroke: '#fff', 'stroke-width': 1.5 }, g);
      el('line', { x1: m.x, y1: m.y - 8, x2: m.x, y2: m.y - 26, stroke: '#fff', 'stroke-width': 1.5 }, g);
      el('path', { d: `M${m.x},${m.y - 26} l 12,4 l -12,4 z`, fill: '#ff8c42' }, g);
      el('text', { x: m.x + 16, y: m.y + 4, fill: '#ffd166', 'font-size': 12 }, g).textContent = m.label || '';
    }
  }

  // ---------- Her karede çizim ----------
  // tekne sınıfı: kendi taktiğinde taktiğin sınıfı (doc.cls → scn.boatClass), hazır derslerde Ayarlar › Tekne sınıfı (kullanıcı 2026-12-16)
  const clsNow = () => (state.scn && state.scn.user && state.scn.boatClass) || BoatDraw.pref();
  function drawBoat(parent, b, s, w) {
    if (state.scn.zones) w = E.windHere(state.scn, s.x, s.y, state.t).from;   // bölgesel rüzgar (Taktik oluştur): yelken teknenin yerindeki rüzgarla
    const sail = E.sailState(s.h, w);
    const g = el('g', { transform: `translate(${s.x.toFixed(1)},${s.y.toFixed(1)}) rotate(${s.h.toFixed(1)})` }, parent);
    const seed = E.seedOf(b.id);
    // sağanağa giriş (Taktik oluştur, scn.gustIn): 2,5 sn boyunca iskota çekilir (bumba biraz içeri) + ok + not
    const gin = state.scn.gustIn && state.scn.gustIn[b.id], gt = gin ? gin.filter(x => x <= state.t + 1e-6).pop() : null;
    const sheetIn = gt != null && state.t - gt < 2.5 && !sail.luffing && !s.back ? Math.min(1, (state.t - gt) / 0.6) : 0;
    const pose = E.sailPose(s.h, w, { v: s.v, base: state.scn.baseSpeed || 55, t: state.t, seed, back: !!s.back, ...(sheetIn ? { sheet: Math.max(1, sail.boom - Math.min(7, sail.boom * 0.5) * sheetIn) } : {}) });
    const drawn = BoatDraw.draw(g, clsNow(), { color: b.color, pose, t: state.t, seed, heading: s.h, speed: (s.v || 0) / (state.scn.baseSpeed || 55) });   // sınıfa göre gövde ve donanım
    if (sheetIn && drawn && drawn.tip) {
      // iskota: bumba ucundan kokpite sarı kesikli çizgi, akan çizgi = çekiliyor
      const tp = drawn.tip, cy = 12;
      const ln = el('line', { x1: tp.x.toFixed(1), y1: tp.y.toFixed(1), x2: 0, y2: cy, stroke: '#fbbf24', 'stroke-width': 2.2, 'stroke-dasharray': '4 3', 'stroke-linecap': 'round' }, g);
      ln.setAttribute('stroke-dashoffset', (-(state.t * 28) % 7).toFixed(1));
      el('circle', { cx: 0, cy, r: 2.6, fill: '#fbbf24' }, g);
      frameNotes.push({ x: s.x, y: s.y, text: 'Sağanak! İskotayı çek', color: '#fbbf24' });
    }
    if (state.show.labels) drawLabel(parent, b, s, sail);
    const dimmed = state.dim && state.dim(b);
    if (s.note && !dimmed) frameNotes.push({ x: s.x, y: s.y, text: s.note, color: b.color });
    const shk = state.shadowed && state.shadowed.get(b.id);
    if (shk && !dimmed && E.SHADOW.loss * shk >= 0.08) frameNotes.push({ x: s.x, y: s.y, kind: 'shadow', text: `Pis rüzgar · hız −${Math.round(E.SHADOW.loss * shk * 100)}%` });   // yanından geçerken %8 altı kayıp yazılmaz
  }

  // Tekne notları: kutulu rozet, tekne üstünde. Üst üste binerse yukarı (sonra aşağı) kaydırılır, ince çizgiyle tekneye bağlanır.
  let frameNotes = [];
  function drawNotes(parent) {
    const ls = state.ls, placed = [], H = 22 * ls, pad = 10 * ls, fs = 12 * ls;
    const boats = [...state.boats, ...state.extras].map(b => E.sampleTrack(b.track, state.t));
    // engeller: tekne gövdeleri, tekne etiketleri, hakem botu (+ yazısı), pin, şamandıralar
    const obst = [];
    for (const p of boats) { obst.push({ x: p.x - 16, y: p.y - 26, w: 32, h: 52 }); if (state.show.labels) { const lw = (state.scn.user || state.scn.speedLabels ? 104 : 56) * ls; obst.push({ x: p.x - lw / 2, y: p.y + 26, w: lw, h: 20 * ls }); } }
    const scn = state.scn;
    if (scn.line) { const { pin, boat: cb } = scn.line; obst.push({ x: cb.x - 40, y: cb.y - 54, w: 80, h: 122 }, { x: pin.x - 16, y: pin.y - 10, w: 32, h: 40 }); }
    for (const m of scn.marks || []) obst.push({ x: m.x - 12, y: m.y - 28, w: 24, h: 38 });
    obst.push(hudBox());
    const ov = (r, q, m) => r.x < q.x + q.w + m && q.x < r.x + r.w + m && r.y < q.y + q.h + m && q.y < r.y + r.h + m;
    const hit = (r) => placed.some(q => ov(r, q, 4)) || obst.some(q => ov(r, q, 0));
    // önce teknesi üstte olanlar yerleşsin (yukarı kaydırma tutarlı olsun)
    for (const n of [...frameNotes].sort((a, b) => a.y - b.y)) {
      const fault = /^HATA/.test(n.text), col = n.kind === 'shadow' ? (PAPER ? '#f87171' : '#c4b5fd') : n.kind === 'rung' ? n.color : fault ? '#f87171' : '#fbbf24';
      const w = Math.ceil(textW(n.text, fs, 700)) + pad * 2;
      const offs = [-50, -74, -98, -122, 52, 76, 100].map(o => o < 0 ? -28 - (-o - 28) * ls : 28 + (o - 28) * ls);
      // teknenin notu başka bir teknenin üstünden atlamasın (o teknenin notu sanılır); yukarı ve aşağı kapalıysa yanına yazılır
      const own = boats.find(p => Math.hypot(p.x - n.x, p.y - n.y) < 1);
      const jumps = o => own && boats.some(p => p !== own && Math.abs(p.x - n.x) < 30 && (o < 0 ? p.y < n.y && p.y > n.y + o - 10 : p.y > n.y && p.y < n.y + o + H + 10));
      let r = null, off = offs[0], side = 0;
      for (const o of offs) { const c = { x: n.x - w / 2, y: n.y + o, w, h: H }; if (!hit(c) && !jumps(o)) { r = c; off = o; break; } }
      if (!r && own) for (const k of [1, -1]) { const c = { x: k > 0 ? n.x + 34 : n.x - 34 - w, y: n.y - H / 2, w, h: H }; if (!hit(c)) { r = c; side = k; break; } }
      if (!r) {                                                // boş yer yoksa en az örten yeri seç (etiketleri örtmesin)
        const area = (a, q) => Math.max(0, Math.min(a.x + a.w, q.x + q.w) - Math.max(a.x, q.x)) * Math.max(0, Math.min(a.y + a.h, q.y + q.h) - Math.max(a.y, q.y));
        let best = Infinity;
        for (const o of offs) { const c = { x: n.x - w / 2, y: n.y + o, w, h: H }, sc = [...placed, ...obst].reduce((t, q) => t + area(c, q), jumps(o) ? 1e4 : 0); if (sc < best) { best = sc; r = c; off = o; } }
      }
      placed.push(r);
      const g = el('g', {}, parent);
      if (side) el('line', { x1: n.x + side * 16, y1: n.y, x2: n.x + side * 34, y2: n.y, stroke: col, 'stroke-width': 1, opacity: .6 }, g);
      else if (off !== offs[0]) {                              // kaydırıldıysa tekneye ince bağlantı
        const ey = off < 0 ? r.y + H : r.y;
        el('line', { x1: n.x, y1: n.y + (off < 0 ? -22 : 22), x2: n.x, y2: ey, stroke: col, 'stroke-width': 1, opacity: .6 }, g);
      }
      el('rect', { x: r.x, y: r.y, width: w, height: H, rx: H / 2, fill: 'rgba(7,18,30,.86)', stroke: col, 'stroke-width': 1.2 }, g);
      el('text', { x: r.x + w / 2, y: r.y + H / 2 + 4.2 * ls, 'text-anchor': 'middle', fill: col, 'font-size': fs.toFixed(1), 'font-weight': 700 }, g).textContent = n.text;
    }
  }

  // Etiket: tekne altında küçük rozet. [rol simgesi] KİMLİK | S/İ (kontra). Kenar rengi rolü gösterir.
  function drawLabel(parent, b, s, sail) {
    const ls = state.ls, x = s.x, y = s.y + 26 + 10 * ls;
    if (b.crowd) {
      el('text', { x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': 'middle', fill: 'rgba(255,255,255,.75)', 'font-size': (10 * ls).toFixed(1),
        'paint-order': 'stroke', stroke: 'rgba(0,0,0,.55)', 'stroke-width': 3 }, parent).textContent = b.id;
      return;
    }
    const r = ROLES[b.role], tack = sail.tack === 'starboard' ? 'S' : 'İ';
    // hız (Taktik oluştur ya da speedLabels): knot, sağanaktayken sarı ve oklu
    // (kullanıcı 2026-12-17 daha az yazı) kendi taktiğinde hız yalnız sağanakta / sert bölgede görünür
    const scn = state.scn, inG = (scn.user || scn.speedLabels) && E.gustK(scn, s.x, s.y, state.t) > 1.03, spd = scn.user ? inG : scn.speedLabels;
    const kn = spd ? (s.v || 0) / (scn.baseSpeed || 55) * E.upwindKn(scn.boatClass || 'optimist', scn.windKn || 8) : 0;
    const inGust = spd && inG;
    const spT = spd ? `${inGust ? '▲ ' : ''}${kn.toFixed(1).replace('.', ',')} kn` : '', spW = spd ? Math.ceil(textW(spT, 10.5, 700)) + 10 : 0;
    const idW = Math.ceil(textW(b.id, 12, 700)), gW = r ? 15 : 0, w = 8 + gW + idW + 5 + 14 + 3 + (spd ? spW + 3 : 0), h = 20;
    const g = el('g', { transform: `translate(${(x - w * ls / 2).toFixed(1)},${(y - h * ls / 2).toFixed(1)}) scale(${ls.toFixed(3)})` }, parent);
    el('rect', { width: w, height: h, rx: 9, fill: 'rgba(7,18,30,.82)', stroke: r ? r.color : 'rgba(255,255,255,.35)', 'stroke-width': r ? 1.5 : 1 }, g);
    let cx = 8;
    if (r) {
      el('circle', { cx: cx + 5.5, cy: h / 2, r: 6, fill: r.color }, g);
      el('text', { x: cx + 5.5, y: h / 2 + 3.5, 'text-anchor': 'middle', fill: '#071522', 'font-size': 9, 'font-weight': 800 }, g).textContent = r.glyph;
      cx += gW;
    }
    el('text', { x: cx, y: h / 2 + 4, fill: '#fff', 'font-size': 12, 'font-weight': 700 }, g).textContent = b.id;
    cx += idW + 5;                                          // kontra: küçük renkli kutu (sancak yeşil, iskele kırmızı — seyir feneri gibi)
    el('rect', { x: cx, y: 3, width: 14, height: h - 6, rx: 4, fill: tack === 'S' ? '#22c55e' : '#ef4444' }, g);
    el('text', { x: cx + 7, y: h / 2 + 3.5, 'text-anchor': 'middle', fill: '#fff', 'font-size': 10, 'font-weight': 800, 'data-keep': 1 }, g).textContent = tack;
    if (spd) {
      cx += 17;
      el('rect', { x: cx, y: 3, width: spW, height: h - 6, rx: 4, fill: inGust ? '#fbbf24' : 'rgba(255,255,255,.16)' }, g);
      el('text', { x: cx + spW / 2, y: h / 2 + 3.5, 'text-anchor': 'middle', fill: inGust ? '#3b2300' : '#fff', 'font-size': 10.5, 'font-weight': 700 }, g).textContent = spT;
    }
    el('title', {}, g).textContent = `${b.id} · ${b.name} · ${sail.tack === 'starboard' ? 'sancak' : 'iskele'} kontra` + (r ? ` · ${r.label}` : '');
  }

  // Su (kullanıcı 2026-12-16, Taktik oluştur ile aynı): çok soluk ince dalga çizgileri rüzgaraltına yavaşça kayar (4 px/sn).
  // Izgara rüzgar yönüne göre, 2·WROW kayınca kendisiyle çakışır. Yalnız kâğıt tasarımda; "hareketi azalt" açıkken durağan.
  const LIVE_RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
  function drawSea(g, w) {
    const vb = state.vb, d = E.fwd(w + 180), px = E.fwd(w + 90), WLAT = 120, WROW = 90, f = v => v.toFixed(1);
    const R = Math.hypot(vb.w, vb.h) / 2 + 2 * WROW + 60, cx0 = vb.x + vb.w / 2, cy0 = vb.y + vb.h / 2;
    const ox = Math.round((cx0 - 500) / (WLAT * 2)) * WLAT * 2, oy = Math.round((cy0 - 340) / (WROW * 2)) * WROW * 2;
    const sh = LIVE_RM.matches ? 0 : (state.t * 4) % (2 * WROW), mg = 40;
    let dd = '';
    for (let j = 0; j * WROW < 2 * R; j++) for (let i = 0; i * WLAT < 2 * R; i++) {
      const lat = -R + i * WLAT + (j % 2) * WLAT / 2 + ((i * 37 + (j % 2) * 11) % 5 - 2) * 6, along = -R + j * WROW + sh;
      const cx = 500 + ox + px.x * lat + d.x * along, cy = 340 + oy + px.y * lat + d.y * along;
      if (cx < vb.x - mg || cx > vb.x + vb.w + mg || cy < vb.y - mg || cy > vb.y + vb.h + mg) continue;
      dd += E.waveCrest(cx, cy, px, d);
    }
    // kendi taktiğin mavi denizde (beyaz dalga tepeleri), hazır dersler kâğıtta (soluk koyu çizgi)
    const blue = !!state.scn.user;
    if (blue) return;   // (kullanıcı 2026-12-17) kendi taktiğinde dalga yok: rüzgar okları sabit, tekne ilerleyişi net görünsün
    if (dd) el('path', { d: dd, fill: 'none', stroke: blue ? '#ffffff' : '#26262a', 'stroke-opacity': blue ? 0.75 : 0.07, 'stroke-width': (blue ? 1.5 : 1.1) * (state.ls || 1), 'stroke-linecap': 'round', 'data-keep': 1, 'pointer-events': 'none' }, g);
  }
  function drawWind(w) {
    const g = $('windLayer'); g.innerHTML = '';
    if (PAPER) drawSea(g, w);
    if (!state.show.wind) return;
    const vb = state.vb;
    const d = E.fwd(w + 180), px = E.fwd(w + 90);
    const cx0 = vb.x + vb.w / 2, cy0 = vb.y + vb.h / 2;
    if (state.scn.user) {
      // Kendi taktiğin (kullanıcı 2026-12-17: "yana kayma gibi görünüyor"): oklar suya sabit (kamera takip etse de yerinde durur,
      // akmaz), tekne ilerleyişi okların yanından geçerek görünür. Bölgelerin içinde genel ok yok (orada bölgenin kendi okları).
      const sp = 170, step = 220, len = 30, hd = 7, mg = 60, zs = state.scn.zones || [];
      const Rr = Math.hypot(vb.w, vb.h) / 2 + 2 * step;
      const ox = Math.round((cx0 - 500) / (sp * 2)) * sp * 2, oy = Math.round((cy0 - 340) / (step * 2)) * step * 2;
      let du = '';
      for (let i = 0; i * sp < 2 * Rr; i++) for (let j = 0; j * step < 2 * Rr; j++) {
        const lat = -Rr + i * sp + (j % 2) * 85, along = -Rr + j * step;
        const cx = 500 + ox + px.x * lat + d.x * along, cy = 340 + oy + px.y * lat + d.y * along;
        if (cx < vb.x - mg || cx > vb.x + vb.w + mg || cy < vb.y - mg || cy > vb.y + vb.h + mg) continue;
        if (zs.some(z => E.zoneDepth(z, cx, cy) > -18)) continue;
        const tx = cx + d.x * len / 2, ty = cy + d.y * len / 2;
        du += `M${(cx - d.x * len / 2).toFixed(1)} ${(cy - d.y * len / 2).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}` +
          `M${(tx - d.x * hd + px.x * hd * .8).toFixed(1)} ${(ty - d.y * hd + px.y * hd * .8).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx - d.x * hd - px.x * hd * .8).toFixed(1)} ${(ty - d.y * hd - px.y * hd * .8).toFixed(1)}`;
      }
      el('path', { d: du, fill: 'none', stroke: 'rgba(29,62,99,.2)', 'stroke-width': 1.6 * (state.ls || 1), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' }, g);
      return;
    }
    const R = Math.hypot(vb.w, vb.h) / 2 + 100;         // alanı kaplayacak yarıçap
    // kısa, soluk rüzgar okları (kullanıcı 2026-11-28; sağanaklar ileride koyu gösterilecek), rüzgarla akar
    const spacing = 110, n = Math.ceil(2 * R / spacing), len = 26, hd = 6, rows = 3, sw = 1.6 * (state.ls || 1);
    let dd = '';
    for (let i = 0; i < n; i++) for (let r = 0; r < rows; r++) {
      const lateral = -R + i * spacing + 40 + (r % 2) * spacing / 2;
      const along = ((state.t * 45 + i * 137 + r * 2 * R / rows) % (2 * R)) - R;
      const cx = cx0 + px.x * lateral + d.x * along, cy = cy0 + px.y * lateral + d.y * along;
      const tx = cx + d.x * len / 2, ty = cy + d.y * len / 2;
      dd += `M${(cx - d.x * len / 2).toFixed(1)} ${(cy - d.y * len / 2).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}` +
        `M${(tx - d.x * hd + px.x * hd * .8).toFixed(1)} ${(ty - d.y * hd + px.y * hd * .8).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx - d.x * hd - px.x * hd * .8).toFixed(1)} ${(ty - d.y * hd - px.y * hd * .8).toFixed(1)}`;
    }
    el('path', { d: dd, fill: 'none', stroke: 'rgba(255,255,255,0.09)', 'stroke-width': sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  }

  function drawOverlays(w) {
    const g = $('overlayLayer'); g.innerHTML = '';
    const scn = state.scn; state.rungNotes = [];
    // rüzgar bölgeleri (Taktik oluştur, 2026-12-13): içinde rüzgar başka yönden (ve hızda) eser
    for (const z of scn.zones || []) E.drawZone(el, el('g', { 'pointer-events': 'none' }, g), z, { ui: state.ls || 1, flow: true, off: LIVE_RM.matches || scn.user ? 0 : state.t * 12, ...(scn.user ? { bg: 'rgba(255,255,255,.4)' } : {}), label: `${Math.round(E.norm360(z.d))}°${z.kn ? ` · ${z.kn} kn` : ''}`, ...(scn.user ? { base: { d: E.windAt(scn.wind, 0), kn: scn.windKn } } : {}) });
    // sağanak alanları (Taktik oluştur): rüzgarla rüzgaraltına kayar, içindeki tekne hızlanır
    for (const gu of scn.gusts || []) {
      if ((gu.from != null && state.t < gu.from) || (gu.to != null && state.t > gu.to)) continue;
      E.drawGust(el, g, E.gustAt(scn, gu, state.t), w, state.t);
    }
    // ayarlardaki anahtar: pin ve hakem botu layline'ları (rüzgara göre her karede)
    if (state.show.startLay && scn.line) E.drawStartLaylines(el, g, scn.line, w);
    if (state.show.rungs && scn.rungs && state.t >= scn.rungs.from && (scn.rungs.to == null || state.t <= scn.rungs.to)) {
      const b = state.boats.find(x => x.id === scn.rungs.boat);
      const s = E.sampleTrack(b.track, state.t);
      const p = E.fwd(w + 90);
      el('line', { x1: s.x - p.x * 1500, y1: s.y - p.y * 1500, x2: s.x + p.x * 1500, y2: s.y + p.y * 1500,
        stroke: b.color, 'stroke-width': 1.5, 'stroke-dasharray': '8 6', opacity: .8 }, g);
      for (const o of state.boats) {
        if (o === b || o.crowd) continue;      // gri filoya rozet yok (kalabalık)
        const so = E.sampleTrack(o.track, state.t);
        const up = E.fwd(w);
        const gain = ((so.x - s.x) * up.x + (so.y - s.y) * up.y) / HULL * (scn.rungs.down ? -1 : 1);   // pupada önde olan rüzgaraltındadır
        // kutulu rozet olarak not sistemine (drawNotes) gider: tekne etiketi, pin ve diğer notlarla çakışmaz
        if (Math.abs(gain) > 0.3) state.rungNotes.push({ x: so.x, y: so.y, kind: 'rung', color: o.color, text: `${Math.abs(gain).toFixed(1).replace('.', ',')} boy ${gain > 0 ? 'önde' : 'geride'}` });
      }
    }
    // avantajlı uç merdiveni (2026-12-26, ders 1): scn.ladder { from, to }. Rüzgara dik, bir tekne boyu aralıklı basamaklar rüzgarla
    // birlikte döner; geride kalan uçtan öndeki ucun basamağına ölçü çizgisi + fark (tekne boyu)
    if (state.show.rungs && scn.ladder && scn.line && state.t >= (scn.ladder.from || 0) && (scn.ladder.to == null || state.t <= scn.ladder.to)) {
      const up = E.fwd(w), ac = E.fwd(w + 90), dot = (p, d) => p.x * d.x + p.y * d.y, pt = (a, u) => ({ x: ac.x * a + up.x * u, y: ac.y * a + up.y * u });
      const { pin, boat } = scn.line, hi = dot(pin, up) > dot(boat, up) ? pin : boat, lo = hi === pin ? boat : pin;
      const uH = dot(hi, up), uL = dot(lo, up), n = Math.round((uH - uL) / HULL), col = '#2f6f5e';
      const a0 = Math.min(dot(pin, ac), dot(boat, ac)) - 30, a1 = Math.max(dot(pin, ac), dot(boat, ac)) + 30;
      for (let i = -2; i <= n + 2; i++) {
        const p0 = pt(a0, uH - i * HULL), p1 = pt(a1, uH - i * HULL);
        el('line', { x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, stroke: col, 'stroke-width': i === 0 ? 2.2 : 1.3, 'stroke-dasharray': '8 6', opacity: i === 0 ? .9 : i < 0 || i > n ? .22 : .5, 'data-keep': 1 }, g);
      }
      if (uH - uL > 0.3 * HULL) {
        const top = pt(dot(lo, ac), uH), tk = p => el('line', { x1: p.x - ac.x * 8, y1: p.y - ac.y * 8, x2: p.x + ac.x * 8, y2: p.y + ac.y * 8, stroke: '#d1453b', 'stroke-width': 3, 'data-keep': 1 }, g);
        el('line', { x1: lo.x, y1: lo.y, x2: top.x, y2: top.y, stroke: '#d1453b', 'stroke-width': 3, 'data-keep': 1 }, g); tk(lo); tk(top);
        state.rungNotes.push({ x: (lo.x + top.x) / 2 + (lo.x < hi.x ? 62 : -62), y: (lo.y + top.y) / 2 + 20, kind: 'rung', color: '#d1453b', text: `${lo === pin ? 'Pin' : 'Hakem botu'} ${((uH - uL) / HULL).toFixed(1).replace('.', ',')} boy geride` });
      } else state.rungNotes.push({ x: (pin.x + boat.x) / 2, y: (pin.y + boat.y) / 2, kind: 'rung', color: col, text: 'İki uç aynı basamakta' });
    }
    // layline'lar: şamandıradan/uçtan geriye, orsa rotası boyunca
    for (const L of scn.laylines || []) {
      if (state.t < (L.from || 0) || (L.to != null && state.t > L.to)) continue;
      const hd = E.tackHeading(w, L.tack), f = E.fwd(hd), len = L.len || 500;
      el('line', { x1: L.x, y1: L.y, x2: L.x - f.x * len, y2: L.y - f.y * len, stroke: L.color || '#4cc9f0', 'stroke-width': 1.5, 'stroke-dasharray': '4 6', opacity: .8 }, g);
if (L.label) state.rungNotes.push({ x: L.x - f.x * len * (L.at || 0.9), y: L.y - f.y * len * (L.at || 0.9), kind: 'rung', color: '#2f6f5e', text: L.label });
    }
    // transit / nişan hattı: pin'den hakem botuna bakış
    if (scn.sightline && scn.line && state.t >= (scn.sightline.from || 0) && (scn.sightline.to == null || state.t <= scn.sightline.to)) {
      const { pin, boat } = scn.line; const dx = boat.x - pin.x, dy = boat.y - pin.y, L = Math.hypot(dx, dy);
      const ux = dx / L, uy = dy / L;
      el('line', { x1: pin.x - ux * 120, y1: pin.y - uy * 120, x2: boat.x + ux * 160, y2: boat.y + uy * 160, stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '2 6', opacity: .9 }, g);
      el('circle', { cx: pin.x - ux * 120, cy: pin.y - uy * 120, r: 6, fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g);
state.rungNotes.push({ x: (pin.x + boat.x) / 2, y: (pin.y + boat.y) / 2 + (scn.gaps ? -30 : 14), kind: 'rung', color: '#26262a', text: scn.sightline.label || 'Pin ile hakem botu üst üste: hat burada' });
    }
    /* kıyı + karadan kerteriz (kullanıcı 2026-12-17, start dersi "Karadan kerteriz al"): scn.shore = { x, mark: {x, y}, name }
       sahnenin solunda kara şeridi ve fener; scn.transit = { boat, wins: [[t0, t1], …] } bu aralıklarda teknenin gözünden
       pin'e doğru bakış çizgisi kıyıya kadar uzar, fenerin pin'in neresinde göründüğü yazılır (arkasında / solunda / sağında). */
    if (scn.shore) {
      const sh = scn.shore, X = sh.x, H = 2000, wv = [];
      for (let y = -H; y <= H; y += 40) wv.push(`${X + (Math.round(y / 40) % 2 ? 6 : -4)},${y}`);
      el('path', { d: `M-2000,${-H} L${wv.join(' L')} L-2000,${H} Z`, fill: '#e8dcc0', stroke: '#c9b88f', 'stroke-width': 2, 'data-keep': 1 }, g);
      el('path', { d: `M-2000,${-H} L${X - 34},${-H} L${X - 34},${H} L-2000,${H} Z`, fill: '#b9c99a', 'data-keep': 1 }, g);
      if (sh.mark) {
        const m = sh.mark, lg = el('g', { transform: `translate(${m.x},${m.y})` }, g);
        el('path', { d: 'M-7,10 L-4,-22 L4,-22 L7,10 Z', fill: '#fff', stroke: '#3a3a3a', 'stroke-width': 1.5, 'data-keep': 1 }, lg);
        el('path', { d: 'M-5.4,-2 L5.4,-2 L5.9,4 L-5.9,4 Z M-4.4,-16 L4.4,-16 L4.8,-10 L-4.8,-10 Z', fill: '#d1453b', 'data-keep': 1 }, lg);
        el('path', { d: 'M-6,-22 L0,-30 L6,-22 Z', fill: '#3a3a3a', 'data-keep': 1 }, lg);
        el('circle', { cx: 0, cy: 10, r: 2.5, fill: '#3a3a3a', 'data-keep': 1 }, lg);
        if (sh.name) el('text', { x: 0, y: 26, 'text-anchor': 'middle', fill: '#3a3a3a', 'font-size': 12, 'font-weight': 600, 'data-keep': 1 }, lg).textContent = sh.name;
      }
    }
    const tr = scn.transit;
    if (tr && scn.shore && scn.shore.mark && scn.line && (tr.wins || [[0, null]]).some(([a, b]) => state.t >= a && (b == null || state.t <= b))) {
      const bo = state.boats.find(x => x.id === tr.boat);
      if (bo) {
        const c0 = E.sampleTrack(bo.track, state.t), f0 = E.fwd(c0.h || 0), s = { x: c0.x + f0.x * HULL * 0.4, y: c0.y + f0.y * HULL * 0.4 };   // sporcunun gözü: baş tarafı
        const pin = scn.line.pin, m = scn.shore.mark;
        const vx = pin.x - s.x, vy = pin.y - s.y, k = (m.x - s.x) / (vx || 1e-6);
        const hit = { x: m.x, y: s.y + vy * k };
        el('line', { x1: s.x, y1: s.y, x2: hit.x, y2: hit.y, stroke: '#26262a', 'stroke-width': 1.6, 'stroke-dasharray': '3 5', opacity: .85, 'data-keep': 1 }, g);
        const off = hit.y - m.y, cross = vx * (m.y - s.y) - vy * (m.x - s.x);
        const ok = Math.abs(off) < 5;
        if (!ok) el('line', { x1: m.x + 16, y1: m.y, x2: m.x + 16, y2: hit.y, stroke: '#d1453b', 'stroke-width': 2.5, 'data-keep': 1 }, g);
        const txt = ok ? 'Fener pin\'in tam arkasında: start hattındasın'
          : cross > 0 ? 'Fener pin\'in sağında görünüyor' : 'Fener pin\'in solunda görünüyor';
        state.rungNotes.push({ x: pin.x - 40, y: pin.y - 34, kind: 'rung', color: ok ? '#2f6f5e' : '#26262a', text: txt });
      }
    }
    const inWin = o => o && state.t >= (o.from || 0) && (o.to == null || state.t <= o.to);
    const crowdNow = () => state.extras.filter(b => b.crowd).map(b => E.sampleTrack(b.track, state.t));
    // boşluk işaretleri: iki filo teknesi ({a,b}: crowd sırası, 0'dan) arasındaki boşluk, hattın hemen
    // üstünde köşeli parantez + etiket; uçlar teknelerin o anki konumunun hatta izdüşümü
    if (scn.gaps && scn.line && inWin(scn.gaps)) {
      const { pin, boat } = scn.line; const dx = boat.x - pin.x, dy = boat.y - pin.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
      const nx = uy, ny = -ux;                               // hattın rüzgarüstü normali (pin→hakem botu, ekranda yukarı)
      const cr = crowdNow(), off = 16, tick = 6, pad = 18;   // pad: tekne genişliği kadar içeri
      const onLine = (p, sh) => { const u = (p.x - pin.x) * ux + (p.y - pin.y) * uy + sh; return { x: pin.x + ux * u + nx * off, y: pin.y + uy * u + ny * off }; };
      for (const it of scn.gaps.items || []) {
        if (!cr[it.a] || !cr[it.b]) continue;
        const col = { '#f87171': '#d1453b', '#fbbf24': '#d98a00', '#34d399': '#2f6f5e' }[it.color || '#fbbf24'] || it.color, a = onLine(cr[it.a], pad), b = onLine(cr[it.b], -pad);
        el('path', { d: `M${a.x - nx * tick},${a.y - ny * tick} L${a.x},${a.y} L${b.x},${b.y} L${b.x - nx * tick},${b.y - ny * tick}`, fill: 'none', stroke: col, 'stroke-width': 2.4, 'data-keep': 1 }, g);
        if (it.label) el('text', { x: (a.x + b.x) / 2 + nx * 8, y: (a.y + b.y) / 2 + ny * 8, 'text-anchor': 'middle', fill: col, 'font-size': 13, 'font-weight': 700, 'paint-order': 'stroke', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 3.5, 'data-keep': 1 }, g).textContent = it.label;
      }
    }
    // boy çizgileri: start hattının 1, 2, 3 … tekne boyu gerisinde ona paralel ince çizgiler (mesafe ölçüsü)
    if (scn.boyCizgi && scn.line && inWin(scn.boyCizgi)) {
      const { pin, boat } = scn.line, L = Math.hypot(boat.x - pin.x, boat.y - pin.y), nx = -(boat.y - pin.y) / L, ny = (boat.x - pin.x) / L;
      for (let i = 1; i <= (scn.boyCizgi.n || 3); i++) {
        const dx = nx * HULL * i, dy = ny * HULL * i;
        el('line', { x1: pin.x + dx, y1: pin.y + dy, x2: boat.x + dx, y2: boat.y + dy, stroke: '#2f6f5e', 'stroke-width': 1.5, 'stroke-dasharray': '3 6', opacity: .8, 'data-keep': 1 }, g);
        el('text', { x: pin.x + dx + 4, y: pin.y + dy - 5, fill: '#2f6f5e', 'font-size': 13, 'font-weight': 700, 'paint-order': 'stroke', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 3, 'data-keep': 1 }, g).textContent = `${i} boy`;
      }
    }
    // yer işareti (spots): sahnede bir noktayı kesikli halkayla gösterir (ör. hakem botu dibinde açılan boşluk);
    // aralığın ilk ve son saniyesinde yumuşakça belirir / kaybolur
    for (const sp of scn.spots || []) {
      if (!inWin(sp)) continue;
      const fade = Math.max(0, Math.min(1, (state.t - (sp.from || 0)) / 1, sp.to == null ? 1 : (sp.to - state.t) / 1));
      const col = sp.color || '#e09600', r = sp.r || 26;   // metinler 'sarı halka' der: kâğıtta da sarı kalır (data-keep)
      const sg = el('g', { opacity: fade.toFixed(2) }, g);
      el('circle', { cx: sp.x, cy: sp.y, r, fill: 'rgba(255,205,40,.42)', stroke: col, 'stroke-width': 2.4, 'stroke-dasharray': '6 5', 'data-keep': 1 }, sg);
      if (sp.label) el('text', { x: sp.x + (sp.dx || 0), y: sp.y + (sp.dy != null ? sp.dy : r + 15), 'text-anchor': 'middle', fill: '#8a5300', 'font-size': 13, 'font-weight': 700, 'paint-order': 'stroke', stroke: 'rgba(255,255,255,.85)', 'stroke-width': 3.5, 'data-keep': 1 }, sg).textContent = sp.label;
    }
    // hat yayı (line sag): filonun burunlarından geçen eğri, hat ile arası taralı
    if (scn.sag && scn.line && inWin(scn.sag)) {
      const { pin, boat } = scn.line; const lx0 = boat.x - pin.x, ly0 = boat.y - pin.y, L = Math.hypot(lx0, ly0), ux = lx0 / L, uy = ly0 / L;
      const bows = crowdNow().map(s => { const f = E.fwd(s.h); return { x: s.x + f.x * 25, y: s.y + f.y * 25 }; })
        .map(p => ({ ...p, u: (p.x - pin.x) * ux + (p.y - pin.y) * uy })).filter(p => p.u > 0 && p.u < L).sort((a, b) => a.u - b.u);
      const pts = [{ x: pin.x, y: pin.y }, ...bows, { x: boat.x, y: boat.y }];
      let d = `M${pts[0].x},${pts[0].y}`;
      for (let i = 0; i < pts.length - 1; i++) {        // Catmull-Rom → kübik Bezier
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
        d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
      }
      el('path', { d: d + ' Z', fill: 'rgba(255,140,66,.10)', stroke: 'none' }, g);
      el('path', { d, fill: 'none', stroke: '#ff8c42', 'stroke-width': 2, 'stroke-dasharray': '7 5', opacity: .9 }, g);
      let deep = null;
      for (const p of bows) { const dep = (p.x - pin.x) * -uy + (p.y - pin.y) * ux; if (!deep || dep > deep.dep) deep = { ...p, dep }; }
      if (deep && deep.dep > 8) {
        // en geride kalan burundan hatta ölçü çizgisi + kutulu yazı (not sistemi yerleştirir, teknelerin üstüne binmez)
        const nx = uy, ny = -ux, top = { x: deep.x + nx * deep.dep, y: deep.y + ny * deep.dep }, n = (deep.dep / HULL).toFixed(1).replace('.', ',');
        if (deep.dep > HULL) for (const q of [[deep, top], [{ x: top.x - ux * 8, y: top.y - uy * 8 }, { x: top.x + ux * 8, y: top.y + uy * 8 }], [{ x: deep.x - ux * 8, y: deep.y - uy * 8 }, { x: deep.x + ux * 8, y: deep.y + uy * 8 }]])
          el('line', { x1: q[0].x, y1: q[0].y, x2: q[1].x, y2: q[1].y, stroke: '#d1453b', 'stroke-width': 2.6, 'data-keep': 1 }, g);
        state.rungNotes.push({ x: top.x, y: top.y + 14, kind: 'rung', color: '#d1453b', text: (scn.sag.label || 'Orta {d} boy geride').replace('{d}', n) });
      }
    }
    // rüzgar gölgesi (pis rüzgar): HER teknenin rüzgaraltında ~1 boyluk koni (engine.SHADOW).
    // Yavaşlama rotalarda hesaplı (SailRules.buildScene); burada yalnızca çizim ve senaryo teknesine not.
    state.shadowed = new Map();
    if (scn.shadows !== false) {
      const base = scn.baseSpeed || 55;
      const all = [...state.boats, ...state.extras].map(b => ({ ...E.sampleTrack(b.track, state.t), ref: b }));
      all.forEach(c => c.str = E.shadowStrength(c.v, base));
      if (state.show.shadows && inWin(scn.shadows === true || !scn.shadows ? {} : scn.shadows)) {
        for (const c of all) el('polygon', { points: E.shadowPolygon(c, w, scn.shadowLen), fill: `rgba(2,10,20,${(0.16 * c.str).toFixed(2)})`,
          stroke: `rgba(248,113,113,${(0.22 * c.str).toFixed(2)})`, 'stroke-dasharray': '3 4' }, g);
      }
      for (const p of all) {
        if (p.ref.crowd || p.ref.extra || (p.v || 0) < base * 0.25) continue;          // yalnızca seyreden senaryo teknelerine not
        const sh = E.shadowK(p, all, w, base, scn.shadowLen);
        if (sh.k > 0.15) state.shadowed.set(p.ref.id, sh.k);
      }
    }
    // okumalar: teknenin rüzgar açısı
    for (const R of scn.readouts || []) {
      if (state.t < (R.from || 0) || (R.to != null && state.t > R.to)) continue;
      const b = state.boats.find(x => x.id === R.boat); if (!b) continue;
      const s = E.sampleTrack(b.track, state.t), st = E.sailState(s.h, w);
      // rüzgar yönü + gidiş yönü çizgileri, aradaki açı ve kutulu değeri (yazı artık not sistemiyle yerleşir, hakem botunun üstüne binmez)
      const R1 = 92, wv = E.fwd(w), hv = E.fwd(s.h), ink = '#26262a', d0 = E.norm180(s.h - w), ar = 46, p0 = E.fwd(w), p1 = E.fwd(s.h);
      el('line', { x1: s.x, y1: s.y, x2: s.x + wv.x * R1, y2: s.y + wv.y * R1, stroke: '#2f6f5e', 'stroke-width': 2, 'stroke-dasharray': '6 5', 'data-keep': 1 }, g);
      el('line', { x1: s.x + hv.x * 26, y1: s.y + hv.y * 26, x2: s.x + hv.x * R1, y2: s.y + hv.y * R1, stroke: ink, 'stroke-width': 1.6, 'stroke-dasharray': '6 5', 'data-keep': 1 }, g);
      el('path', { d: `M${s.x + p0.x * ar},${s.y + p0.y * ar} A${ar},${ar} 0 0 ${d0 > 0 ? 1 : 0} ${s.x + p1.x * ar},${s.y + p1.y * ar}`, fill: 'none', stroke: '#d1453b', 'stroke-width': 2.6, 'data-keep': 1 }, g);
      state.rungNotes.push({ x: s.x + wv.x * R1, y: s.y + wv.y * R1 + 14, kind: 'rung', color: '#d1453b', text: `Rüzgar açısı ${Math.round(st.abs)}°` });
    }
    // pusula ölçümü (ders 2): scn.pusula {from, to}. Hattın ortasından hatta dik yön + rüzgarın geldiği yön, aradaki açı
    if (scn.pusula && scn.line && state.t >= (scn.pusula.from || 0) && (scn.pusula.to == null || state.t <= scn.pusula.to)) {
      const { pin, boat } = scn.line, cx = (pin.x + boat.x) / 2, cy = (pin.y + boat.y) / 2, L = 190, ar = 120;
      const brg = E.norm360(Math.atan2(boat.x - pin.x, pin.y - boat.y) * 180 / Math.PI), dik = E.norm360(brg - 90), a = E.fwd(dik), b = E.fwd(w), d0 = E.norm180(w - dik);
      const ray = (v, c, dash) => el('line', { x1: cx, y1: cy, x2: cx + v.x * L, y2: cy + v.y * L, stroke: c, 'stroke-width': 2.4, ...(dash ? { 'stroke-dasharray': '7 5' } : {}), 'data-keep': 1 }, g);
      ray(a, '#26262a', true); ray(b, '#2f6f5e');
      el('path', { d: `M${cx + 14 * E.fwd(brg).x},${cy + 14 * E.fwd(brg).y} l${14 * a.x},${14 * a.y} l${-14 * E.fwd(brg).x},${-14 * E.fwd(brg).y}`, fill: 'none', stroke: '#26262a', 'stroke-width': 1.6, 'data-keep': 1 }, g);
      el('path', { d: `M${cx + a.x * ar},${cy + a.y * ar} A${ar},${ar} 0 0 ${d0 > 0 ? 1 : 0} ${cx + b.x * ar},${cy + b.y * ar}`, fill: 'none', stroke: '#d1453b', 'stroke-width': 3, 'data-keep': 1 }, g);
      const sd = d0 < 0 ? -1 : 1, nt = (v, dx, c, text) => state.rungNotes.push({ x: cx + v.x * L + dx, y: cy + v.y * L + 40, kind: 'rung', color: c, text });
      nt(b, sd * 62, '#2f6f5e', `Rüzgar ${Math.round(E.norm360(w))}°`); nt(a, -sd * 62, '#26262a', `Dik yön ${Math.round(dik)}°`);
      const m = E.fwd(dik + d0 / 2); state.rungNotes.push({ x: cx + m.x * 60 + sd * 60, y: cy + m.y * 60 + 30, kind: 'rung', color: '#d1453b', text: `Fark ${Math.round(Math.abs(d0))}°` });
    }
    if (state.show.trails) {
      for (const b of [...state.boats, ...state.extras]) {
        let d = '';
        for (let t = 0; t <= state.t; t += 0.25) { const s = E.sampleTrack(b.track, t); d += (d ? ' L' : 'M') + s.x.toFixed(1) + ',' + s.y.toFixed(1); }
        if (d) el('path', { d, fill: 'none', stroke: b.color, 'stroke-width': 1.5, opacity: .45 }, g);
      }
    }
  }

  // sol üst gösterge ölçeği (SVG birimi / gösterge birimi); notlar göstergenin altına girmesin diye kutusu da burada
  function hudScale() {
    const upp = state.vb.w / ($('course').clientWidth || state.vb.w);
    const ph = camOn() && phoneMq.matches;                  // telefonda gösterge biraz küçük (sahneye yer kalsın)
    return Math.max(ph ? 0.55 : 0.8, Math.min(follow() ? 6 : 1.6, upp * (ph ? 0.68 : 0.95)));   // izleyen kamera çok uzaklaşabilir: gösterge küçülmesin
  }
  // gösterge kartının ölçüleri (gösterge birimiyle): saat yoksa yalnız pusula (100), varsa saat sütunu eklenir
  function hudLayout() {
    const scn = state.scn;
    if (!(scn.startAt != null && scn.startAt > 0)) return { W: 100, clock: null };
    const cs = scn.clockScale || 1, rem = (scn.startAt - state.t) * cs;
    const fmt = r => scn.clockScale ? fmtClock(r) : `${r.toFixed(1)} sn`;
    const on = rem > 0, col = on ? (rem <= 5 * cs ? '#f87171' : '#fbbf24') : '#34d399';
    const big = on ? fmt(rem) : state.scn.genelGeri && state.t >= state.scn.genelGeri.from ? 'Start tekrar' : 'Start verildi', small = on ? "START'A" : 'YARIŞ';
    const fs = on ? 30 : 20;
    const minBig = textW(fmt(scn.startAt * cs), 30, 800);         // geri sayarken kart daralıp genişlemesin
    const kn = scn.windKn ? textW(`${scn.windKn} KN${scn.windKn >= 15 ? ' · KUVVETLİ' : ''}`, 10, 700, .6) : 0;   // rüzgar şiddeti satırı
    const W = Math.ceil(100 + 16 + Math.max(textW(big, fs, 800), minBig, textW(small, 10, 700, 1) + 14, kn) + 18);
    return { W, clock: { big, small, col, fs } };
  }
  function hudBox() {
    const k = hudScale();
    return { x: state.vb.x, y: state.vb.y, w: (12 + hudLayout().W + 6) * k, h: (12 + 100 + 6) * k };
  }
  function drawHud(w) {
    const g = $('hudLayer'); g.innerHTML = '';
    const scn = state.scn, vb = state.vb;
    // sol üst gösterge (pusula + sayaç): ekranda hep aynı boyda görünsün diye ölçeklenir
    const svg = $('course'), upp = vb.w / (svg.clientWidth || vb.w);       // ekran pikseli başına SVG birimi
    const k = hudScale();
    const hg = el('g', { transform: `translate(${vb.x.toFixed(1)},${vb.y.toFixed(1)}) scale(${k.toFixed(3)})`, style: '--ls: 1' }, g);
    // tek gösterge kartı (simülatörle aynı dil): solda pusula, start senaryosunda sağda saat
    const L = hudLayout(), X = 12, Y = 12, H = 100;
    el('rect', { x: X, y: Y, width: L.W, height: H, rx: 16, fill: PAPER ? 'rgba(244,243,239,.85)' : 'rgba(9,20,33,0.86)', stroke: PAPER ? 'none' : 'rgba(148,178,208,.22)', 'stroke-width': 1 }, hg);   // kâğıtta kutu çizgisi yok
    const cx = X + 50, cy = Y + 44, r = 32;
    el('circle', { cx, cy, r, fill: 'rgba(255,255,255,.03)', stroke: 'rgba(255,255,255,.16)', 'stroke-width': 1 }, hg);
    for (let a = 0; a < 360; a += 30) {                           // pusula çentikleri
      const f = E.fwd(a), r1 = a % 90 ? r - 4 : r - 7;
      el('line', { x1: cx + f.x * r1, y1: cy + f.y * r1, x2: cx + f.x * (r - 1), y2: cy + f.y * (r - 1), stroke: a === 0 ? '#7dd3fc' : 'rgba(255,255,255,.32)', 'stroke-width': a % 90 ? 1 : 1.6 }, hg);
    }
    const d = E.fwd(w + 180);
    el('line', { x1: cx - d.x * 21, y1: cy - d.y * 21, x2: cx + d.x * 14, y2: cy + d.y * 14, stroke: '#7dd3fc', 'stroke-width': 3.2, 'stroke-linecap': 'round', 'marker-end': 'url(#arrowHead)' }, hg);
    el('text', { x: cx, y: Y + H - 10, 'text-anchor': 'middle', fill: 'rgba(255,255,255,.62)', 'font-size': PAPER ? 11 : 10, 'font-weight': PAPER ? 400 : 700, 'letter-spacing': PAPER ? 0 : .6 }, hg).textContent = PAPER ? `Rüzgâr ${Math.round(E.norm360(w))}°` : `RÜZGAR ${Math.round(E.norm360(w))}°`;
    if (L.clock) {
      const { big, small, col } = L.clock, RX = X + 100;
      el('line', { x1: RX, y1: Y + 14, x2: RX, y2: Y + H - 14, stroke: 'rgba(148,178,208,.18)' }, hg);
      el('circle', { cx: RX + 20, cy: Y + 33, r: 3.5, fill: col }, hg);
      el('text', { x: RX + 30, y: Y + 37, fill: 'rgba(255,255,255,.62)', 'font-size': PAPER ? 11 : 10, 'font-weight': PAPER ? 400 : 700, 'letter-spacing': PAPER ? 0 : 1 }, hg).textContent = PAPER ? small.charAt(0) + small.slice(1).toLocaleLowerCase('tr') : small;
      el('text', { x: RX + 16, y: Y + 72, fill: col, 'font-size': L.clock.fs, 'font-weight': PAPER ? 300 : 800, 'font-variant-numeric': 'tabular-nums', 'letter-spacing': -.5 }, hg).textContent = big;
      // rüzgar şiddeti (senaryoda windKn varsa): saatin altında; 15 knot ve üstü "kuvvetli" diye vurgulanır
      if (scn.windKn) {
        const strong = scn.windKn >= 15;
        if (PAPER) el('text', { x: RX + 16, y: Y + H - 10, fill: scn.windKn > 18 ? '#d9822b' : '#8a877e', 'data-keep': 1, 'font-size': 11 }, hg).textContent = `${scn.windKn} knot${strong ? ' · kuvvetli' : ''}`;   // kâğıt: turuncu yalnız 18 knot üstü
        else el('text', { x: RX + 16, y: Y + H - 10, fill: strong ? '#fbbf24' : 'rgba(255,255,255,.62)', 'font-size': 10, 'font-weight': 700, 'letter-spacing': .6 }, hg).textContent = `${scn.windKn} KN${strong ? ' · KUVVETLİ' : ''}`;
      }
      // X bayrağı (bireysel geri çağırma): scn.recall = {from, to}; start sonrası erken çıkan varken hakem botunda
      if (scn.recall && scn.line && state.t >= scn.recall.from && state.t < scn.recall.to) {
        const bx = scn.line.boat.x + 34, by = scn.line.boat.y - 40;
        el('line', { x1: bx, y1: by + 46, x2: bx, y2: by - 6, stroke: '#fff', 'stroke-width': 2 }, g);
        el('rect', { x: bx, y: by - 6, width: 30, height: 20, fill: '#fff', stroke: '#1f4fa0', 'stroke-width': 1, 'data-keep': 1 }, g);   // bayrak gerçek renginde (kâğıtta da)
        el('path', { d: `M${bx + 3},${by - 3} L${bx + 27},${by + 11} M${bx + 27},${by - 3} L${bx + 3},${by + 11}`, stroke: '#1f4fa0', 'stroke-width': 4, 'data-keep': 1 }, g);
        el('text', { x: bx + 36, y: by + 8, fill: '#ffd166', 'font-size': 11, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.6)', 'stroke-width': 3 }, g).textContent = 'X bayrağı: erken çıkan var';
      }
      // akıntı oku (scn.current {to, rate, label}): hattın altında birkaç ok, akıntının yönünü gösterir
      if (scn.current && scn.line) {
        const { pin, boat: cb } = scn.line, cy = Math.max(pin.y, cb.y) + (scn.current.dy || 150), f = E.fwd(scn.current.to);
        for (let k = 0; k < 4; k++) {
          const cx = pin.x + (cb.x - pin.x) * (0.12 + k * 0.25), L = 26;
          const x2 = cx + f.x * L, y2 = cy + f.y * L, l = E.fwd(scn.current.to + 150), r = E.fwd(scn.current.to - 150);
          el('path', { d: `M${cx - f.x * L},${cy - f.y * L} L${x2},${y2} M${x2},${y2} L${x2 + l.x * 9},${y2 + l.y * 9} M${x2},${y2} L${x2 + r.x * 9},${y2 + r.y * 9}`, stroke: '#1f6fb2', 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round', 'data-keep': 1 }, g);
        }
        el('text', { x: pin.x + (cb.x - pin.x) * 0.12 + 34, y: cy + 5, fill: '#1f6fb2', 'font-size': 12, 'font-weight': 600, 'data-keep': 1 }, g).textContent = scn.current.label || 'Akıntı';
      }
      // genel geri çağırma bayrağı (üçgen flama, mavi kenar sarı iç; iki ses): scn.genelGeri = {from, to}
      if (scn.genelGeri && scn.line && state.t >= scn.genelGeri.from && state.t < scn.genelGeri.to) {
        const bx = scn.line.boat.x + 34, by = scn.line.boat.y - 40;
        el('line', { x1: bx, y1: by + 46, x2: bx, y2: by - 6, stroke: '#fff', 'stroke-width': 2 }, g);
        el('path', { d: `M${bx},${by - 6} L${bx + 36},${by + 4} L${bx},${by + 14} Z`, fill: '#1f4fa0', 'data-keep': 1 }, g);
        el('path', { d: `M${bx + 4},${by - 1} L${bx + 22},${by + 4} L${bx + 4},${by + 9} Z`, fill: '#ffd166', 'data-keep': 1 }, g);
        el('text', { x: bx + 42, y: by + 8, fill: '#ffd166', 'font-size': 11, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.6)', 'stroke-width': 3 }, g).textContent = 'Genel geri çağırma';
      }
      // hazırlık bayrağı: son 1 dakikada indirilir
      if (scn.prepFlag && scn.line) {
        const up = state.t < (scn.flagDownAt != null ? scn.flagDownAt : scn.startAt);
        const bx = scn.line.boat.x + 34, by = scn.line.boat.y - 40;
        el('line', { x1: bx, y1: by + 46, x2: bx, y2: by - 6, stroke: '#fff', 'stroke-width': 2 }, g);
        if (up) {
          // bayraklar gerçek deseniyle: P mavi içinde beyaz kare, I sarı içinde siyah daire, U kırmızı beyaz dört kare, siyah
          const fr = (x, y, w, h, fill) => el('rect', { x: bx + x, y: by - 6 + y, width: w, height: h, fill, 'data-keep': 1 }, g);
          const F = scn.prepFlag;
          fr(0, 0, 30, 20, { P: '#1f4fa0', I: '#ffd100', U: '#ffffff', Z: '#ffd100', Siyah: '#111111' }[F] || '#ffd100');
          if (F === 'P') fr(9, 5, 12, 10, '#ffffff');
          if (F === 'U') { fr(0, 0, 15, 10, '#d5202e'); fr(15, 10, 15, 10, '#d5202e'); }
          if (F === 'I') el('circle', { cx: bx + 15, cy: by + 4, r: 5.5, fill: '#111111', 'data-keep': 1 }, g);
          el('rect', { x: bx, y: by - 6, width: 30, height: 20, fill: 'none', stroke: '#26262a', 'stroke-width': 1, 'data-keep': 1 }, g);
        }
        el('text', { x: bx + 36, y: by + 8, fill: '#ffd166', 'font-size': 11, 'paint-order': 'stroke', stroke: 'rgba(0,0,0,.6)', 'stroke-width': 3 }, g).textContent = up ? `Hazırlık bayrağı: ${scn.prepFlag}` : state.t < scn.startAt ? 'Bayrak indi: son 1 dk' : '';
      }
    }
  }

  function render(opts = {}) {
    const scn = state.scn; if (!scn) return;
    if (camOn()) camView(!state.playing || opts.snap, opts.dt);
    // yakın görünümde sahne küçük ölçekle sığdıysa tekne etiketleri ve notlar biraz büyür (okunabilsin)
    const upp = state.vb.w / ($('course').clientWidth || state.vb.w);
    state.ls = Math.max(1, Math.min(follow() ? 1.7 : 1.45, upp * (follow() ? 0.75 : 0.9)));   // daha küçük yazı (kullanıcı 2026-12-17)
    $('course').style.setProperty('--ls', state.ls.toFixed(3));
    const w = E.windAt(scn.wind, state.t);
    if (cbNode) cbNode.setAttribute('transform', E.committeeBoatTransform(scn.line.boat.x, scn.line.boat.y, w));
    if (pinNode) pinNode.setAttribute('transform', E.pinBoatTransform(scn.line, w));
    drawWind(w); drawOverlays(w);
    const bl = $('boatLayer'); bl.innerHTML = '';
    frameNotes = [...state.rungNotes];
    if (dene) deneDrawGhost(bl, w);
    // adımın konusu (step.focus: tekne kimlikleri): öbür tekneler soluk çizilir, notları gösterilmez
    const fx = !scn.user && scn.steps && scn.steps.length ? scn.steps[stepAt(state.t)].focus : null;
    state.dim = fx ? (b => !fx.includes(b.id)) : null;
    for (const b of [...state.boats, ...state.extras]) drawBoat(state.dim && state.dim(b) ? el('g', { opacity: 0.32 }, bl) : bl, b, E.sampleTrack(b.track, state.t), w);
    drawNotes(el('g', {}, bl));
    drawHud(w);
    if (scn.rig && window.SailRigView) SailRigView.draw(state.t);
    const sc = $('scrub'); sc.value = state.t; sc.style.setProperty('--p', (state.t / scn.duration * 100) + '%');
    $('timeLabel').innerHTML = `${fmtClock(state.t)}<span class="tot"> / ${fmtClock(scn.duration)}</span>`;
    [...$('ticks').children].forEach((b, k) => b.classList.toggle('done', scn.steps[k].t <= state.t + 1e-6));
    if (state.follow) showStep(stepAt(state.t), true);
  }

  // ---------- Zaman döngüsü ----------
  // Döngü hiçbir hatada durmaz (tek bir çizim hatası zinciri koparıp sayfayı donuk bırakmasın); hata konsola yazılır.
  let tickErr = 0;
  // iPad / telefon (dokunmatik): en çok 30 kare/sn (kullanıcı 2026-12-17: pil, ısınma, akıcılık; göz farkı görmez)
  const FPS_CAP = window.matchMedia && matchMedia('(pointer: coarse)').matches ? 1000 / 30 - 2 : 0;
  function tick(ts) {
    if (FPS_CAP && ts - state.lastTs < FPS_CAP) { requestAnimationFrame(tick); return; }
    try {
      if (dene) deneTick(Math.min(0.1, (ts - state.lastTs) / 1000));
      else if (state.playing) {
        const dt = Math.min(0.1, (ts - state.lastTs) / 1000);
        state.t = narrHold(state.t + dt * state.speed, dt * state.speed);
        quizCheck();
        if (state.t >= state.scn.duration) { state.t = state.scn.duration; state.playing = false; updatePlayButton(); deneOffer(true); }
        watchTick();
        render({ dt });
        narrSync();
      }
    } catch (e) {
      if (Date.now() - tickErr > 15000) { tickErr = Date.now(); console.error('[senaryo] kare hatası', e);
        if (window.SailTrack) try { SailTrack.log('error', { where: 'app.tick', msg: String(e && e.message || e).slice(0, 120) }); } catch (e2) { /* yok */ } }
    }
    state.lastTs = ts; requestAnimationFrame(tick);
  }
  // ---------- Soru modu (Taktik oluştur: scn.quiz) ----------
  // Oynarken her kural karşılaşmasından hemen önce durur, "kim yol vermeli?" diye sorar; cevaptan sonra sürer.
  // Zaman çubuğuyla geri gidilince soru yeniden sorulur.
  const quiz = { el: null, score: 0, asked: 0 };
  function quizReset() { const q = state.scn && state.scn.quiz; if (q) q.forEach(x => { x.done = false; }); quiz.score = 0; quiz.asked = 0; }
  function quizHide() { if (quiz.el) quiz.el.classList.add('hidden'); }
  function quizRewind() {
    const qs = state.scn && state.scn.quiz; if (!qs) return;
    qs.forEach(x => { if (x.done && state.t < x.t - 0.05) { x.done = false; if (x.ok != null) { quiz.asked--; if (x.ok) quiz.score--; x.ok = null; } } });
    if (state.t <= 0.05) { quiz.score = 0; quiz.asked = 0; }
  }
  function quizCheck() {
    const qs = state.scn && state.scn.quiz; if (!qs || !qs.length) return;
    const q = qs.find(x => !x.done && state.t >= x.t);
    if (!q) return;
    q.done = true; state.t = q.t; state.playing = false; updatePlayButton();
    if (narrActive()) SailNarr.pause();
    quizShow(q);
  }
  function quizShow(q) {
    if (!quiz.el) {
      quiz.el = document.createElement('div'); quiz.el.className = 'quiz-card hidden'; quiz.el.setAttribute('role', 'dialog');
      document.querySelector('main.stage').appendChild(quiz.el);
    }
    const el = quiz.el;
    el.innerHTML = `<div class="quiz-h">Soru</div><b class="quiz-q">Tekneler karşılaşıyor. Kim yol vermeli?</b>
      <div class="quiz-opts">${q.opts.map(o => `<button data-id="${o.id}"><i style="background:${o.color}"></i>${o.name.replace(/[<>&"]/g, '')}</button>`).join('')}</div>`;
    el.classList.remove('hidden');
    el.onclick = e => {
      const btn = e.target.closest('[data-id]');
      if (btn && q.ok == null) {
        q.ok = btn.dataset.id === q.give; quiz.asked++; if (q.ok) quiz.score++;
        const n = state.scn.quiz.length;
        el.innerHTML = `<div class="quiz-h ${q.ok ? 'ok' : 'no'}">${q.ok ? 'Doğru!' : 'Yanlış'}</div>
          <p class="quiz-t">${q.text}</p>
          <div class="quiz-f"><small>${quiz.score} / ${quiz.asked} doğru${n > 1 ? ` · ${n} soru` : ''}</small><button class="quiz-go" data-go="1">Devam</button></div>`;
        return;
      }
      if (e.target.closest('[data-go]')) { quizHide(); if (!state.playing) togglePlay(); }
    };
  }

  // ---------- Şimdi sen dene (kullanıcı 2026-11-29) ----------
  // Senaryo bitince çocuk aynı durumu bir teknesiyle elle sürer: dümen (sol/sağ), Orsa, Tramola/Kavança, yelkeni
  // boşalt/doldur. Öbür tekneler (ve filo) senaryodaki rotalarında gider. Sürülen teknenin rotası anlık örnek
  // dizisine (b.track) yazılır: çizim, izler, pis rüzgar ve kamera aynı yoldan onu görür. Senaryodaki yol soluk
  // "hayalet" olarak kalır. Temas (tekne, şamandıra, hakem botu) ve erken start sayılır, sonunda yıldızlı özet.
  const DENE = { dt: 0.05, rate: 75, tack: 110, hold: 80, count: 3 };
  const denePick = () => {
    const ord = { dogru: 0, hak: 1, undefined: 2, yol: 3, hata: 4 };
    return state.boats.filter(b => !b.crowd && !b.extra).sort((a, b) => (ord[a.role] ?? 2) - (ord[b.role] ?? 2)).slice(0, 4);
  };
  function deneOffer(show) {
    let c = $('deneOffer');
    if (!show || !state.scn || PREV || dene) { if (c) c.classList.add('hidden'); return; }
    const boats = denePick(); if (!boats.length) return;
    if (!c) { c = document.createElement('div'); c.id = 'deneOffer'; c.className = 'quiz-card dene-card'; c.setAttribute('role', 'dialog'); document.querySelector('main.stage').appendChild(c); }
    c.innerHTML = `<button class="dene-x" data-x="1" aria-label="Kapat"><svg><use href="#i-close"/></svg></button>
      <div class="quiz-h">Şimdi sen dene</div>
      <b class="quiz-q">${boats.length > 1 ? 'Hangi tekneyi sen süreceksin?' : 'Bu tekneyi sen sür!'}</b>
      <p class="dene-t">Öbür tekneler senaryodaki gibi gider. Temas etme, erken çıkma.</p>
      <div class="quiz-opts">${boats.map(b => `<button data-id="${esc(b.id)}"><i style="background:${b.color}"></i>${esc(b.id)}${ROLES[b.role] ? `<small>${ROLES[b.role].label}</small>` : ''}</button>`).join('')}</div>
      <div class="quiz-f"><small class="dene-kb">Klavye: ← → dümen, T tramola</small><button class="dene-again" data-w="1">Tekrar izle</button></div>`;
    c.onclick = e => {
      const b = e.target.closest('[data-id]');
      if (b) { deneStart(b.dataset.id); return; }
      if (e.target.closest('[data-w]')) { deneOffer(false); state.t = 0; quizReset(); narrStop(); togglePlay(); return; }
      if (e.target.closest('[data-x]')) deneOffer(false);
    };
    c.classList.remove('hidden');
  }
  function deneStart(id) {
    const scn = state.scn, me = state.boats.find(b => b.id === id); if (!me) return;
    deneOffer(false); quizHide(); narrStop();
    if (dene) deneRestore();
    state.playing = false; updatePlayButton();
    const s0 = { ...E.sampleTrack(me.track, 0) }, w0 = E.windAt(scn.wind, 0);
    s0.v = me.track[1] && me.track[1].v != null ? me.track[1].v : 0;     // ilk örnekte hız yok
    dene = { me, orig: me.track, id, b: { x: s0.x, y: s0.y, h: s0.h, v: s0.v || 0, lastTack: -10 }, tack: E.sailState(s0.h, w0).tack,
      rud: 0, keys: { l: 0, r: 0 }, helm: null, hold: false, eased: false, acc: 0, count: DENE.count, paused: false,
      hits: [], cool: new Map(), note: '', noteT: 0, ocs: false, startGap: null, done: false, infoWas: state.infoOpen,
      hull: E.hullOf(clsNow()), obs: E.obstaclesOf(scn) };
    // senaryoda tekne başta bekliyorsa (start öncesi) yelken boş başlar: doldurma anını çocuk seçer
    if ((s0.v || 0) < 0.25 * (scn.baseSpeed || 55)) { dene.eased = true; dene.note = 'Yelken boş · gitmek için DOLDUR'; dene.noteT = 0; }
    me.track = [{ t: 0, x: s0.x, y: s0.y, h: s0.h, v: dene.b.v, note: dene.note }];
    state.t = 0; quizReset();
    document.body.classList.add('dene-on');
    setInfoOpen(false);
    deneUi(); camCur = null; render({ snap: true });
    if (window.SailTrack) SailTrack.log('try', { id: scn.id, boat: id });
  }
  function deneRestore() { if (dene) dene.me.track = dene.orig; }
  function deneExit(keepT) {
    if (!dene) return;
    const was = dene.infoWas; deneRestore(); dene = null;
    document.body.classList.remove('dene-on');
    ['denePad', 'deneHud', 'deneEnd', 'deneCount'].forEach(i => { const n = $(i); if (n) n.classList.add('hidden'); });
    if (!keepT) state.t = 0;
    state.playing = false; updatePlayButton(); setFollow(true);
    setInfoOpen(was); camCur = null; render({ snap: true });
  }
  // Fizik: senaryo motoruyla aynı hız modeli (speedFor × sağanak × pis rüzgar, ivme sabiti scenarioTau)
  function deneStep(dt) {
    const d = dene, scn = state.scn, b = d.b, base = scn.baseSpeed || 55, TAU = E.scenarioTau(scn);
    const wz = E.windHere(scn, b.x, b.y, state.t), w = wz.from, rate = DENE.rate * (0.5 + 0.5 * Math.min(1, Math.abs(b.v) / base));
    const rud = (d.keys.r ? 1 : 0) - (d.keys.l ? 1 : 0) || d.rud;
    if (rud) { b.h = E.norm360(b.h + rud * rate * dt); d.helm = null; d.hold = false; }
    else if (d.helm) { const st = Math.min(d.helm.left, DENE.tack * dt); b.h = E.norm360(b.h + d.helm.dir * st); d.helm.left -= st; if (d.helm.left <= 0.01) d.helm = null; }
    else if (d.hold) { const r0 = E.norm180(b.h - w), want = E.tackHeading(w, r0 < 0 ? 'starboard' : 'port'), m = DENE.hold * dt; b.h = E.norm360(b.h + Math.max(-m, Math.min(m, E.norm180(want - b.h)))); }
    const rel = E.norm180(b.h - w), abs = Math.abs(rel), tk = rel < 0 ? 'starboard' : 'port';
    if (tk !== d.tack) { d.tack = tk; b.lastTack = state.t; }
    // öbür tekneler şu an nerede (pis rüzgar ve temas için)
    const others = [...state.boats, ...state.extras].filter(o => o !== d.me).map(o => ({ ...E.sampleTrack(o.track, state.t), ref: o }));
    const sh = state.show.shadows ? E.shadowK({ x: b.x, y: b.y, ref: d.me }, others.map(o => ({ x: o.x, y: o.y, v: o.v, ref: o.ref })), w, base) : { k: 0 };
    let vt = d.eased ? base * 0.06 : E.speedFor(abs, base) * E.gustK(scn, b.x, b.y, state.t) * wz.k * (1 - E.SHADOW.loss * sh.k);
    b.v += (vt - b.v) * Math.min(1, dt / (vt < b.v ? Math.min(TAU, 1.1) : TAU));
    const f = E.fwd(b.h); b.x += f.x * b.v * dt; b.y += f.y * b.v * dt;
    b.x = Math.max(-400, Math.min(COURSE.w + 400, b.x)); b.y = Math.max(-400, Math.min(COURSE.h + 400, b.y));
    // temas: şamandıra / pin / hakem botu
    const half = d.hull.half, r = d.hull.r;
    d.obs.forEach((o, i) => {
      if (o.hull) E.orientObstacle(o, w);
      const gap = E.hullObstacleGap(o, b.x, b.y, b.h, half) - r;
      if (gap >= 0) return;
      const c = o.hull ? E.obstacleNear(o, b.x, b.y) : o, dx = b.x - c.x, dy = b.y - c.y, dl = Math.hypot(dx, dy) || 1;
      b.x += dx / dl * -gap; b.y += dy / dl * -gap; b.v *= 0.4;
      const what = o.hull ? 'Hakem botuna değdin!' : scn.line && i === (scn.marks || []).length ? 'Pin\'e değdin!' : 'Şamandıraya değdin!';
      deneHit('o' + i, what, o.hull ? 'Hakem botuna temas' : 'Şamandıraya temas (ceza turu, K31)');
    });
    // temas: öbür tekneler (gövde = baş-kıç doğrusu ± r)
    const ax = b.x - f.x * half, ay = b.y - f.y * half, bx = b.x + f.x * half, by = b.y + f.y * half;
    for (const o of others) {
      if (Math.abs(o.x - b.x) > 70 || Math.abs(o.y - b.y) > 70) continue;
      const g = E.fwd(o.h), dist = segDist(ax, ay, bx, by, o.x - g.x * half, o.y - g.y * half, o.x + g.x * half, o.y + g.y * half);
      if (dist >= 2 * r) continue;
      const dx = b.x - o.x, dy = b.y - o.y, dl = Math.hypot(dx, dy) || 1, push = 2 * r - dist;
      b.x += dx / dl * push; b.y += dy / dl * push; b.v = Math.min(b.v, base * 0.35);
      const rule = SailRules.classify({ ...b, tack: d.tack }, { ...o, lastTack: -10 }, w, state.t);
      const rn = { 10: 'K10: iskele kontra yol verir', 11: 'K11: rüzgarüstü yol verir', 12: 'K12: arkadan gelen yol verir', 13: 'K13: tramola atan yol verir' }[rule];
      deneHit('b' + o.ref.id, rule ? `Temas! ${rn}` : 'Temas! Hak sendeydi ama temastan kaçın (K14)', rule ? `${o.ref.id} teknesiyle, ${rn}` : `${o.ref.id} teknesiyle, hak sendeydi (K14)`);
    }
    // start anı: burun hattın üstündeyse erken start (OCS)
    if (scn.line && scn.startAt > 0 && state.t < scn.startAt && state.t + dt >= scn.startAt) {
      const bow = { x: b.x + f.x * 25, y: b.y + f.y * 25 }, u = SailRules.lineParam(scn.line, bow);
      d.ocs = SailRules.lineSide(scn.line, bow) < 0 && u > -0.05 && u < 1.05;
      d.startGap = lineGap(scn.line, bow); d.startV = b.v / base;
      deneNote(d.ocs ? 'Erken çıktın! (OCS)' : d.startGap < 25 ? 'Harika start!' : 'Start! Doldur, hızlan');
    }
    state.t += dt;
    if (d.note && state.t - d.noteT > 2.5) d.note = '';
    d.me.track.push({ t: state.t, x: b.x, y: b.y, h: b.h, v: b.v, note: d.note });
  }
  function segDist(ax, ay, bx, by, cx, cy, dx, dy) {
    const pd = (px, py, x1, y1, x2, y2) => { const vx = x2 - x1, vy = y2 - y1, L = vx * vx + vy * vy || 1, k = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / L)); return Math.hypot(px - x1 - vx * k, py - y1 - vy * k); };
    return Math.min(pd(ax, ay, cx, cy, dx, dy), pd(bx, by, cx, cy, dx, dy), pd(cx, cy, ax, ay, bx, by), pd(dx, dy, ax, ay, bx, by));
  }
  // burnun hatta uzaklığı (px, + = start tarafında)
  function lineGap(line, p) {
    const lx = line.boat.x - line.pin.x, ly = line.boat.y - line.pin.y, L = Math.hypot(lx, ly) || 1;
    return (lx * (p.y - line.pin.y) - ly * (p.x - line.pin.x)) / L;
  }
  // senaryodaki yol: kesikli çizgi + soluk hayalet tekne; senin teknenin çevresinde halka
  function deneDrawGhost(parent, w) {
    const d = dene, g = el('g', { class: 'dene-ghost', 'pointer-events': 'none' }, parent);
    let p = '';
    for (const q of d.orig) if (!p || Math.round(q.t / DENE.dt) % 4 === 0) p += (p ? ' L' : 'M') + q.x.toFixed(1) + ',' + q.y.toFixed(1);
    el('path', { d: p, fill: 'none', stroke: d.me.color, 'stroke-width': 2, 'stroke-dasharray': '5 6', opacity: 0.45 }, g);
    const s = E.sampleTrack(d.orig, state.t), gb = el('g', { opacity: 0.32, transform: `translate(${s.x.toFixed(1)},${s.y.toFixed(1)}) rotate(${s.h.toFixed(1)})` }, g);
    BoatDraw.draw(gb, clsNow(), { color: d.me.color, pose: E.sailPose(s.h, w, { v: s.v, base: state.scn.baseSpeed || 55, t: state.t, seed: 1 }), t: state.t, seed: 1, heading: s.h, speed: 0.5 });
    const b = d.b;
    el('circle', { cx: b.x.toFixed(1), cy: b.y.toFixed(1), r: 34, fill: 'none', stroke: '#d4ff3a', 'stroke-width': 2.5, opacity: 0.85, class: 'dene-ring' }, g);
  }
  function deneNote(t) { dene.note = t; dene.noteT = state.t; }
  function deneHit(key, note, why) {
    const d = dene, last = d.cool.get(key);
    d.cool.set(key, state.t);
    if (last != null && state.t - last < 1.5) return;           // aynı temas sürüyor
    d.hits.push(why); deneNote(note);
    if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { /* yok */ }
  }
  function deneTick(dt) {
    const d = dene;
    if (d.done || d.paused) return;
    if (d.count > 0) { d.count -= dt; deneHudSync(); return; }
    d.acc += dt * state.speed;
    while (d.acc >= DENE.dt - 1e-9 && state.t < state.scn.duration) { d.acc -= DENE.dt; deneStep(DENE.dt); }
    if (state.t >= state.scn.duration) { state.t = state.scn.duration; d.done = true; deneEnd(); }
    deneHudSync();
    render({ dt });
  }
  // ---- arayüz: üstte durum, altta dümen düğmeleri, sonda özet ----
  function deneUi() {
    const stage = document.querySelector('main.stage');
    let hud = $('deneHud'), pad = $('denePad');
    if (!hud) {
      hud = document.createElement('div'); hud.id = 'deneHud'; hud.className = 'dene-hud';
      hud.innerHTML = `<span class="dh-me"><i></i><b></b></span><span class="dh-t"></span><span class="dh-hit"></span>
        <button class="dh-b" id="dhPause" title="Duraklat (boşluk)"><svg><use href="#i-pause"/></svg></button>
        <button class="dh-b" id="dhStop" title="Bitir (Esc)"><svg><use href="#i-close"/></svg><span>Bitir</span></button>`;
      stage.appendChild(hud);
      const cnt = document.createElement('div'); cnt.id = 'deneCount'; cnt.className = 'dh-count'; stage.appendChild(cnt);
      $('dhPause').onclick = () => deneTogglePause();
      $('dhStop').onclick = () => deneExit(false);
      pad = document.createElement('div'); pad.id = 'denePad'; pad.className = 'dene-pad'; pad.setAttribute('role', 'toolbar'); pad.setAttribute('aria-label', 'Dümen');
      pad.innerHTML = `<div class="dp-grp"><button class="dp-rud" data-r="-1" title="Sola dön (←, basılı tut)"><span>◀</span><b>SOL</b></button><button class="dp-rud" data-r="1" title="Sağa dön (→, basılı tut)"><span>▶</span><b>SAĞ</b></button></div>
        <div class="dp-grp"><button class="dp-b dp-orsa" id="dpOrsa" title="Orsa: tekne orsa rotasına girer ve orada kalır (O)"><b>ORSA</b></button>
        <button class="dp-b dp-tack" id="dpTack" title="Tramola / kavança (T)"><b>TRAMOLA</b></button>
        <button class="dp-b dp-sail" id="dpSail" title="Yelkeni boşalt / doldur (Y)"><b>BOŞALT</b></button></div>`;
      stage.appendChild(pad);
      pad.querySelectorAll('[data-r]').forEach(btn => {
        const on = e => { e.preventDefault(); if (!dene) return; dene.rud = +btn.dataset.r; btn.classList.add('held'); try { btn.setPointerCapture(e.pointerId); } catch (x) { /* yok */ } };
        const off = () => { if (dene && dene.rud === +btn.dataset.r) dene.rud = 0; btn.classList.remove('held'); };
        btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('lostpointercapture', off);
        btn.addEventListener('contextmenu', e => e.preventDefault());
      });
      $('dpOrsa').onclick = () => { if (dene) { dene.hold = !dene.hold; dene.helm = null; deneHudSync(); } };
      $('dpTack').onclick = () => deneTurn();
      $('dpSail').onclick = () => {
        if (!dene) return;
        dene.eased = !dene.eased;
        // DOLDUR: burun rüzgardaysa yelken dolmaz; tekne kendiliğinden orsa rotasına kafa açar (Orsa)
        if (!dene.eased && Math.abs(E.norm180(dene.b.h - E.windHere(state.scn, dene.b.x, dene.b.y, state.t).from)) < 40) { dene.hold = true; dene.helm = null; }
        deneHudSync();
      };
    }
    const me = dene.me;
    hud.querySelector('.dh-me i').style.background = me.color; hud.querySelector('.dh-me b').textContent = `Sen: ${me.id}`;
    hud.classList.remove('hidden'); pad.classList.remove('hidden');
    const end = $('deneEnd'); if (end) end.classList.add('hidden');
    deneHudSync();
  }
  function deneTurn() {
    const d = dene; if (!d || d.done) return;
    const w = E.windHere(state.scn, d.b.x, d.b.y, state.t).from, rel = E.norm180(d.b.h - w), stb = rel < 0;
    if (Math.abs(rel) >= 100) { const target = w + (stb ? 150 : -150), dir = stb ? -1 : 1; d.helm = { dir, left: E.norm360((target - d.b.h) * dir) }; }
    else { const target = E.tackHeading(w, stb ? 'port' : 'starboard'), dir = stb ? 1 : -1; d.helm = { dir, left: E.norm360((target - d.b.h) * dir) }; }
    d.hold = false;
  }
  function deneTogglePause() { if (!dene || dene.done) return; dene.paused = !dene.paused; dene.acc = 0; deneHudSync(); }
  function deneHudSync() {
    const d = dene; if (!d) return;
    const hud = $('deneHud'), scn = state.scn;
    hud.querySelector('.dh-t').textContent = `${fmtClock(state.t)} / ${fmtClock(scn.duration)}`;
    const n = d.hits.length + (d.ocs ? 1 : 0);
    hud.querySelector('.dh-hit').textContent = n ? `${n} hata` : 'Hata yok';
    hud.querySelector('.dh-hit').classList.toggle('bad', !!n);
    const cn = $('deneCount');
    cn.textContent = d.count > 0 ? String(Math.ceil(d.count)) : d.paused ? 'Durdu' : '';
    cn.classList.toggle('on', d.count > 0 || d.paused);
    $('dhPause').querySelector('use').setAttribute('href', d.paused ? '#i-play' : '#i-pause');
    const w = E.windHere(scn, d.b.x, d.b.y, state.t).from, abs = Math.abs(E.norm180(d.b.h - w));
    const tb = $('dpTack'); tb.classList.toggle('jibe', abs >= 100); tb.querySelector('b').textContent = abs >= 100 ? 'KAVANÇA' : 'TRAMOLA';
    $('dpOrsa').classList.toggle('on', d.hold);
    const sl = $('dpSail'); sl.classList.toggle('on', d.eased); sl.querySelector('b').textContent = d.eased ? 'DOLDUR' : 'BOŞALT';
  }
  function deneEnd() {
    const d = dene, scn = state.scn, me = d.me, base = scn.baseSpeed || 55;
    const lines = [];
    let stars = 3;
    if (d.hits.length) { stars--; lines.push(`<li class="bad">${d.hits.length} temas · ilki ${esc(d.hits[0])}</li>`); }
    else lines.push('<li class="ok">Temas yok</li>');
    if (scn.line && scn.startAt > 0 && d.startGap != null) {
      const g0 = E.sampleTrack(d.orig, scn.startAt), f0 = E.fwd(g0.h), gGap = lineGap(scn.line, { x: g0.x + f0.x * 25, y: g0.y + f0.y * 25 });
      if (d.ocs) { stars--; lines.push('<li class="bad">Erken çıktın (OCS): geri dönüp yeniden start etmen gerekirdi</li>'); }
      else lines.push(`<li class="${d.startGap < 40 ? 'ok' : 'mid'}">Start anında hatta ${(d.startGap / HULL).toFixed(1).replace('.', ',')} boy uzaktaydın (senaryodaki tekne ${(Math.max(0, gGap) / HULL).toFixed(1).replace('.', ',')}), hız %${Math.round(Math.max(0, d.startV) * 100)}</li>`);
    }
    // ilerleme: senaryodaki yola göre rüzgar yönünde (orsada rüzgarüstü, pupada rüzgaraltı) ne kadar önde
    const w = E.windAt(scn.wind, scn.duration), fw = E.fwd(w), o0 = E.sampleTrack(d.orig, 0), o1 = E.sampleTrack(d.orig, scn.duration), m1 = me.track[me.track.length - 1];
    const go = (o1.x - o0.x) * fw.x + (o1.y - o0.y) * fw.y, sgn = go < 0 ? -1 : 1;
    if (Math.abs(go) > HULL) {
      const diff = ((m1.x - o1.x) * fw.x + (m1.y - o1.y) * fw.y) * sgn / HULL, t = Math.abs(diff).toFixed(1).replace('.', ',');
      if (diff < -1) stars--;
      lines.push(`<li class="${diff >= -0.3 ? 'ok' : diff >= -1 ? 'mid' : 'bad'}">${Math.abs(diff) < 0.3 ? 'Senaryodaki tekneyle aynı yere vardın' : diff > 0 ? `Senaryodaki tekneden ${t} boy ileridesin` : `Senaryodaki tekneden ${t} boy geridesin`}</li>`);
    }
    stars = Math.max(0, stars);
    let c = $('deneEnd');
    if (!c) { c = document.createElement('div'); c.id = 'deneEnd'; c.className = 'quiz-card dene-card dene-end'; c.setAttribute('role', 'dialog'); document.querySelector('main.stage').appendChild(c); }
    const head = stars === 3 ? 'Süper!' : stars === 2 ? 'Çok iyi!' : stars === 1 ? 'Fena değil' : 'Bir daha dene';
    c.innerHTML = `<div class="dene-stars" aria-label="${stars} yıldız">${[0, 1, 2].map(i => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('')}</div>
      <b class="quiz-q">${head}</b><ul class="dene-res">${lines.join('')}</ul>
      <div class="dene-acts"><button class="dene-again" data-k="izle">Senaryoyu izle</button><button class="quiz-go" data-k="yine">Yeniden dene</button></div>`;
    c.onclick = e => {
      const k = e.target.closest('[data-k]'); if (!k) return;
      const id = d.id;
      if (k.dataset.k === 'yine') deneStart(id);
      else { deneExit(false); togglePlay(); }
    };
    $('denePad').classList.add('hidden');
    c.classList.remove('hidden');
    if (window.SailTrack) SailTrack.log('try_end', { id: scn.id, boat: d.id, stars });
  }
  // klavye: ← → dümen (basılı), T tramola, O orsa, Y yelken, boşluk duraklat, Esc bitir
  const DENE_KEY = { ArrowLeft: 'l', ArrowRight: 'r', KeyA: 'l', KeyD: 'r' };
  function deneKey(e, down) {
    if (!dene) return false;
    if (DENE_KEY[e.code]) { dene.keys[DENE_KEY[e.code]] = down ? 1 : 0; e.preventDefault(); return true; }
    if (!down) return true;
    if (e.code === 'KeyT') deneTurn();
    else if (e.code === 'KeyO') $('dpOrsa').click();
    else if (e.code === 'KeyY') $('dpSail').click();
    else if (e.code === 'Space') { e.preventDefault(); deneTogglePause(); }
    else if (e.key === 'Escape') deneExit(false);
    return true;
  }
  document.addEventListener('keyup', e => deneKey(e, false));

  function updatePlayButton() {
    const b = $('btnPlay'); b.querySelector('use').setAttribute('href', state.playing ? '#i-pause' : '#i-play');
    b.setAttribute('aria-label', state.playing ? 'Duraklat' : 'Oynat');
  }
  function togglePlay() {
    if (dene) { deneTogglePause(); return; }
    deneOffer(false);
    if (state.t >= state.scn.duration) { state.t = 0; narrStop(); quizReset(); }
    state.playing = !state.playing; if (state.playing) { setFollow(true); quizHide(); } updatePlayButton(); okuPill(false);
    // ses dokunuşun içinde başlasın (iOS): duraklatılmış anlatım kaldığı yerden, yoksa bu adımın anlatımı
    if (narrActive()) {
      SailNarr.unlock();
      if (!state.playing) SailNarr.pause();
      else if (SailNarr.paused() && narrIdx === stepAt(state.t)) SailNarr.resume();
      else { narrIdx = -1; narrSync(); }
    }
  }

  // ---------- Sesli anlatım (js/narration.js; tüm senaryolarda, kapatmak için senaryoda narration: false) ----------
  // Oynarken her adımın başlığı + metni okunur. Anlatım bitmeden sonraki adıma gelinirse animasyon
  // o adımın hemen önünde bekler; anlatım bitince sürer. Zaman çubuğu / başa al / adım işareti anlatımı keser.
  function narrActive() { return !!(window.SailNarr && state.scn && state.scn.narration !== false && SailNarr.on); }
  function narrStop() { narrIdx = -1; oku.i = -1; okuPill(false); if (window.SailNarr) SailNarr.stop(); }
  function narrSync() {
    if (!narrActive() || !state.playing) return;
    const i = stepAt(state.t);
    if (i === narrIdx) return;
    narrIdx = i; const s = state.scn.steps[i];
    SailNarr.speak(SailNarr.speechText(s.title, s.text));
  }
  // Ses kapalıyken: bir adımın yazısı okunacak kadar (1 sn + ~18 harf/sn; 2× hızda yarısı) ekranda kalmadan sonraki adıma geçilmez
  const oku = { i: -1, t: 0 };
  function okuHold(t, dt) {
    const scn = state.scn; if (!scn || scn.user || !scn.steps || !scn.steps.length) return t;
    const i = stepAt(state.t), s = scn.steps[i], next = scn.steps[i + 1];
    if (i !== oku.i) { oku.i = i; oku.t = 0; }
    oku.t += dt;
    const bekle = !!next && t > next.t - 0.02 && oku.t < 1 + ((s.title || '').length + (s.text || '').length) / 18;
    okuPill(bekle);
    return bekle ? Math.max(state.t, next.t - 0.02) : t;
  }
  // beklerken sahnede küçük düğme: donmuş gibi görünmesin, okuyan hemen geçebilsin
  let okuEl = null;
  function okuPill(on) {
    if (!okuEl) {
      if (!on) return;
      okuEl = document.createElement('button'); okuEl.type = 'button'; okuEl.id = 'okuPill'; okuEl.className = 'oku-pill'; okuEl.textContent = 'Okudum, devam';
      okuEl.onclick = e => { e.stopPropagation(); oku.t = 1e6; okuPill(false); };
      $('course').parentNode.appendChild(okuEl);
    }
    okuEl.hidden = !on;
    if (on) { const a = camArea(); okuEl.style.left = (a.x + a.w / 2) + 'px'; okuEl.style.top = (a.y + a.h - 16) + 'px'; }
  }
  function narrHold(t, dt) {
    if (!window.SailNarr) return okuHold(t, dt);
    if (!narrActive() || narrIdx < 0 || !SailNarr.busy()) return t;
    const next = state.scn.steps[narrIdx + 1];
    return next && t > next.t - 0.02 ? Math.max(state.t, next.t - 0.02) : t;
  }
  function updateNarrButton() {
    const has = !!(window.SailNarr && state.scn && state.scn.narration !== false), b = $('btnNarr');
    b.classList.toggle('hidden', !has); $('narrSettings').hidden = !has;
    const on = has && SailNarr.on;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    b.querySelector('use').setAttribute('href', on ? '#i-voice' : '#i-voice-off');   // kapalıyken üstü çizili hoparlör
    b.title = on ? 'Sesli anlatım açık (kapatmak için dokun)' : 'Sesli anlatım kapalı (açmak için dokun)';
    if (window.fitBottomLater) fitBottomLater();
  }
  // Kısa bildirim: anlatım açıldı / kapandı (2 sn)
  let narrToastEl = null, narrToastT = 0;
  function narrToast(msg) {
    if (!narrToastEl) { narrToastEl = document.createElement('div'); narrToastEl.className = 'acc-toast narr-toast'; document.body.appendChild(narrToastEl); }
    narrToastEl.textContent = msg; narrToastEl.classList.remove('out');
    clearTimeout(narrToastT); narrToastT = setTimeout(() => narrToastEl.classList.add('out'), 1800);
  }
  function setSpeed(v) {
    state.speed = v; [...$('speedSeg').children].forEach(x => x.classList.toggle('on', +x.dataset.v === v));
  }
  if (window.SailNarr) {
    SailNarr.onBusy(b => $('btnNarr').classList.toggle('speaking', b));
    $('btnNarr').onclick = () => {
      SailNarr.setOn(!SailNarr.on); updateNarrButton();
      narrToast(SailNarr.on ? 'Sesli anlatım açık' : 'Sesli anlatım kapalı');
      if (SailNarr.on) { SailNarr.unlock(); setSpeed(1); narrIdx = -1; narrSync(); } else narrIdx = -1;
    };
    const sel = $('selVoice');
    for (const v of SailNarr.VOICES) { const o = document.createElement('option'); o.value = v.id; o.textContent = v.label; sel.appendChild(o); }
    sel.value = SailNarr.voice;
    sel.hidden = SailNarr.VOICES.length < 2;   // tek ses: seçici yok, yalnız Dinle
    const note = () => SailNarr.fileVoices().then(fv => {
      $('narrNote').textContent = fv.includes(SailNarr.voice)
        ? 'Google doğal sesi (Chirp 3 HD).'
        : 'Google sesi henüz hazır değil: şimdilik cihazın kendi Türkçe sesi okuyor.';
    });
    note();
    const tryVoice = () => { SailNarr.unlock(); narrIdx = -1; SailNarr.speak(SailNarr.SAMPLE); };
    sel.onchange = () => { SailNarr.setVoice(sel.value); note(); tryVoice(); };
    $('btnVoiceTry').onclick = tryVoice;
  }

  // ---------- Olaylar ----------
  $('btnPlay').onclick = togglePlay;
  $('btnReset').onclick = () => { deneOffer(false); quizHide(); quizReset(); state.t = 0; state.playing = false; narrStop(); updatePlayButton(); setFollow(true); render(); };
  // hız: masaüstünde üç düğme; telefonda yalnız seçili görünür, dokununca sıradakine geçer
  $('speedSeg').onclick = e => {
    const btn = e.target.closest('button'); if (!btn) return;
    const all = [...$('speedSeg').children];
    const next = phoneMq.matches && !btn.closest('.bb-more') && btn.classList.contains('on') ? all[(all.indexOf(btn) + 1) % all.length] : btn;
    all.forEach(x => x.classList.toggle('on', x === next)); state.speed = +next.dataset.v;
  };
  // ---------- Alt çubuk sığmazsa (kullanıcı 2026-11-27, dar telefonda düğmeler ekran dışına çıkıyordu) ----------
  // Oynat, zaman çubuğu ve süre her zaman kalır; Başa al, Sesli anlatım ve Hız "⋯" (Daha fazla) menüsüne geçer.
  // Telefonda hep; başka cihazda önce hepsi yerine konur, ölçülür; satır taşıyorsa ya da zaman çubuğu çok daralıyorsa toplanır.
  const BB_MORE = [['btnReset', 'Başa al'], ...(window.SailNarr ? [['btnNarr', 'Sesli anlatım']] : []), ['speedSeg', 'Hız']];
  const bbMarks = BB_MORE.map(([id]) => { const m = document.createComment(id); $(id).before(m); return m; });
  const bbBtn = document.createElement('button');
  bbBtn.id = 'btnMore'; bbBtn.className = 'tool more-btn hidden'; bbBtn.type = 'button';
  bbBtn.title = 'Daha fazla'; bbBtn.setAttribute('aria-label', 'Daha fazla'); bbBtn.setAttribute('aria-haspopup', 'menu');
  bbBtn.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="19" cy="12" r="2" fill="currentColor"/></svg>';
  $('timeLabel').after(bbBtn);
  const bbPop = document.createElement('div');
  bbPop.id = 'bbMore'; bbPop.className = 'bb-more hidden'; bbPop.setAttribute('role', 'menu');
  document.body.appendChild(bbPop);
  let bbW = 0;
  function bbOpen(open) {
    bbPop.classList.toggle('hidden', !open); bbBtn.classList.toggle('on', open);
    if (!open) return;
    const r = bbBtn.getBoundingClientRect();
    bbPop.style.right = Math.max(24, innerWidth - r.right) + 'px';   // telefonun yuvarlak köşesine binmesin
    bbPop.style.bottom = (innerHeight - r.top + 8) + 'px';
  }
  function fitBottom() {
    const row = document.querySelector('.main-row'); if (!row) return;
    bbOpen(false);
    BB_MORE.forEach(([id], i) => bbMarks[i].after($(id)));         // önce hepsi yerinde
    bbPop.innerHTML = ''; bbBtn.classList.add('hidden');
    const tl = row.querySelector('.timeline').getBoundingClientRect().width;
    const phone = document.documentElement.classList.contains('is-phone');   // telefonda hep sade: oynat + başa al + zaman çubuğu + ⋯
    if (!phone && row.scrollWidth <= row.clientWidth + 1 && tl >= 150) return;
    bbBtn.classList.remove('hidden');
    const move = ([id, lbl]) => {
      const r = document.createElement('div'); r.className = 'bb-row';
      r.innerHTML = `<span class="bb-lbl">${lbl}</span>`; r.appendChild($(id)); bbPop.appendChild(r);
    };
    BB_MORE.slice(1).forEach(move);
    // Başa al dışarıda kalır (sık kullanılıyor, kullanıcı 2026-12-25); zaman çubuğuna yer kalmazsa o da menüye
    const tl2 = row.querySelector('.timeline').getBoundingClientRect().width;
    if (row.scrollWidth > row.clientWidth + 1 || tl2 < 140) { move(BB_MORE[0]); bbPop.prepend(bbPop.lastChild); }
  }
  bbBtn.onclick = e => { e.stopPropagation(); bbOpen(bbPop.classList.contains('hidden')); };
  bbPop.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('#btnReset')) bbOpen(false); });
  document.addEventListener('click', () => { if (!bbPop.classList.contains('hidden')) bbOpen(false); });
  new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w !== bbW) { bbW = w; fitBottom(); } }).observe(document.querySelector('.bottombar'));
  addEventListener('orientationchange', () => setTimeout(fitBottom, 300));
  window.fitBottomLater = () => requestAnimationFrame(fitBottom);
  $('scrub').oninput = e => { deneOffer(false); quizHide(); state.t = +e.target.value; quizRewind(); narrStop(); setFollow(true); render(); };
  $('btnAdd').onclick = addBoat; $('btnRemove').onclick = removeBoat;
  // Sahne ayarları: senaryo, taktik oynatma ve Taktik oluştur ortak; değişiklik cihaza yazılır (SailShow)
  const SHOW_CHK = { wind: 'chkWind', startLay: 'chkStartLay', rungs: 'chkRungs', labels: 'chkLabels', shadows: 'chkShadows', trails: 'chkTrails', gece: 'chkGece' };
  const syncShow = () => { for (const k in SHOW_CHK) $(SHOW_CHK[k]).checked = !!state.show[k]; $('chkGece2').checked = !!state.show.gece; };
  $('chkGece2').onchange = e => { state.show.gece = e.target.checked; if (window.SailShow) SailShow.set('gece', e.target.checked); syncShow(); };
  for (const k in SHOW_CHK) $(SHOW_CHK[k]).onchange = e => {
    state.show[k] = e.target.checked; if (window.SailShow) SailShow.set(k, e.target.checked);
    if (k === 'labels') buildLegend();
    if (k === 'gece') syncShow();
    render();
  };
  syncShow();
  if (window.SailShow) SailShow.watch(o => { state.show = o; syncShow(); if (state.scn) { buildLegend(); render(); } });   // Taktik oluştur'da değişince ön izleme de değişsin
  $('chkZoom').onchange = e => { state.zoom = e.target.checked; camCur = null; updateView(true); render({ snap: true }); };
  // tam ekran: js/fullscreen.js (üst çubuk düğmesi, ilk giriş sorusu)
  $('btnInfo').onclick = () => { if (!(state.scn && state.scn.user)) setInfoOpen(!state.infoOpen); };
  $('btnDene').onclick = () => { if (dene) return; state.playing = false; narrStop(); updatePlayButton(); deneOffer(true); };
  $('btnInfoClose').onclick = () => setInfoOpen(false);
  // Kart normalde animasyonu izler. Önceki/Sonraki ile gezince izleme durur ve "Bu ana git" belirir;
  // ona basınca (ya da oynat / zaman çubuğu / başa al) animasyon o ana gider, kart yeniden izler.
  function setFollow(on) {
    state.follow = on; $('btnGoto').classList.toggle('hidden', on);
    if (on && state.scn) showStep(stepAt(state.t), false);
  }
  function browse(i) {
    if (!state.scn) return;
    state.follow = false; showStep(i, false);
    $('btnGoto').classList.toggle('hidden', stepAt(state.t) === state.stepIdx);
  }
  $('btnPrev').onclick = () => browse(state.stepIdx - 1);
  $('btnNext').onclick = () => browse(state.stepIdx + 1);
  $('btnGoto').onclick = () => { quizHide(); state.t = state.scn.steps[state.stepIdx].t; quizRewind(); state.playing = false; narrStop(); updatePlayButton(); setFollow(true); render(); };
  document.addEventListener('keydown', e => {
    if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) && !homeOn && deneKey(e, true)) return;
    if (e.key === 'Escape') { openPicker(false); openSettings(false); if (window.SailAccess && SailAccess.closeMenu) SailAccess.closeMenu(); return; }
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (homeOn) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.shiftKey && e.code === 'ArrowRight') goScn(1);
    else if (e.shiftKey && e.code === 'ArrowLeft') goScn(-1);
    else if (e.code === 'ArrowRight') browse(state.stepIdx + 1);
    else if (e.code === 'ArrowLeft') browse(state.stepIdx - 1);
    else if ((e.key === 'i' || e.key === 'ı') && !(state.scn && state.scn.user)) setInfoOpen(!state.infoOpen);
  });
  document.addEventListener('click', e => {
    if (phoneMq.matches && !e.target.closest('#addMenu') && !e.target.closest('#btnAddMenu')) $('addMenu').classList.add('hidden');
  });
  window.addEventListener('resize', () => setInfoOpen(state.infoOpen));   // görünüm + marka konumu yeniden

  // ---------- Senaryo seçici (kategori sekmeleri + kartlar) ----------
  let seenScn = false;               // kullanıcı bu oturumda bir senaryo açtı mı (ana sayfada "Açık" rozeti için)
  // Taktiklerim (Taktik oluştur ile kurulan, bu cihazda kayıtlı ya da paylaşılan): yalnız varsa sekme olur
  const CATS = ['Start', 'Parkur', 'Şamandıra', 'Kurallar', 'Teknik'];
  if (window.SailTaktik && SCENARIOS.some(x => x.category === SailTaktik.CAT)) CATS.push(SailTaktik.CAT);
  let pickerCat = 'Start';
  let query = '';
  function openPicker(open) {
    $('picker').classList.toggle('hidden', !open);
    if (!open && window.SailThumbs) SailThumbs.reset();
    if (open) {
      pickerCat = state.scn ? state.scn.category : pickerCat; query = ''; $('pickerSearch').value = ''; buildPicker();
      if (!phoneMq.matches) setTimeout(() => $('pickerSearch').focus(), 50);
      const a = $('pickerList').querySelector('.card.active'); if (a) a.scrollIntoView({ block: 'nearest' });
    }
  }
  // erişim: misafire kapalı kategoriler (js/access.js → FEATURES)
  // Paylaşılan tek senaryo (?izle=ID): yalnız o senaryo açılır, kilit uygulanmaz (paylaşan izin vermiş sayılır)
  const TEK_ID = document.documentElement.classList.contains('tek') ? new URLSearchParams(location.search).get('izle') : null;
  // Taktik oluştur ön izlemesi (?izle=onizle): taktik.html bu sayfayı gizli çerçevede önceden yükler, taktiği mesajla verir
  const PREV = TEK_ID === 'onizle';
  let TEK = TEK_ID && !PREV ? (SCENARIOS.find(x => x.id === TEK_ID && !x.user) || null) : null;
  // Taktik izleme bağlantısı (?izle=taktik&t=…, kullanıcı 2026-12-15): taktik bağlantının içinde; üye olmayan da girişsiz yalnız onu izler
  if (TEK_ID === 'taktik' && window.SailTaktik) {
    try { const d = SailTaktik.decode(new URLSearchParams(location.search).get('t') || ''); if (d && d.boats.length) TEK = SailTaktik.compile(d, { id: 'izle-taktik', code: 'Taktik', topic: 'Paylaşılan taktik' }); } catch (e) { TEK = null; }
  }
  // Kilit: giriş gerektiren (x.lock) ya da pakete bağlı (Başlangıç'ta yalnız birkaç senaryo açık, 2026-12-30; SailAccess.scnPaket).
  // Kullanıcının kendi taktiklerinden derlenen sahneler (x.user) ve paylaşılan tek senaryo bağlantısı kilitlenmez.
  const paketScn = x => !!x && !x.user && !(TEK && x === TEK) && !!window.SailAccess && !!SailAccess.scnPaket && SailAccess.scnPaket(x.id);
  const lockedScn = x => !!x && !(TEK && x === TEK) && ((x.lock && window.SailAccess && !SailAccess.can('scn.ileri')) || paketScn(x));
  const scnKilit = x => (paketScn(x) ? SailAccess.scnPaketGate() : SailAccess.guard('scn.ileri'));
  const kilitAd = x => (paketScn(x) ? 'Paket' : 'Kaydol');
  const norm = t => t.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function scenarioCard(x) {
    const [code, ttl] = splitTitle(x.title);
    const c = document.createElement('button'); c.className = 'card'; c.dataset.id = x.id;
    c.style.setProperty('--cat', CAT_COLORS[x.category] || 'var(--accent)');
    // açılışta arkada yüklü senaryo "Açık" görünmesin (seenScn)
    const active = seenScn && state.scn && state.scn.id === x.id; c.classList.toggle('active', active);
    const locked = lockedScn(x); c.classList.toggle('locked', locked);
    // kare küçük resim (döngüde oynayan ön izleme) + altında kod ve başlık; özet yalnız ipucunda
    c.title = x.summary;
    const th = window.SailThumbs ? SailThumbs.make(x) : document.createElement('div');
    th.classList.add('thumb');
    th.insertAdjacentHTML('beforeend', `<span class="code-badge">${esc(code)}</span>` +
      (active ? '<span class="now">Açık</span>' : '') + (locked ? `<span class="lock">${kilitAd(x)}</span>` : !active && isYeni(x) ? '<span class="now yeni">Yeni</span>' : '') + seenBadge(x, 'seen-tag') + progBar(x));
    c.appendChild(th); c.classList.toggle('seen', !x.user && isSeen(x.id));
    c.insertAdjacentHTML('beforeend', `<div class="ttl">${esc(ttl)}</div>`);
    c.onclick = () => {
      if (lockedScn(x)) { scnKilit(x); return; }
      goHash(x.id); openPicker(false);
    };
    addDel(c, x);
    return c;
  }
  // Ana sayfa listesi: satır = küçük durağan ön izleme (üstüne gelince oynar) · kod + ad · tek satır özet · durum · ›
  const firstSentence = t => { const m = String(t || '').match(/^.*?[.!?](\s|$)/); return (m ? m[0] : String(t || '')).trim(); };
  function scenarioRow(x) {
    const [code, ttl] = splitTitle(x.title);
    const r = document.createElement('button'); r.className = 'scn-row'; r.dataset.id = x.id; r.type = 'button';
    r.style.setProperty('--cat', CAT_COLORS[x.category] || 'var(--accent)');
    const active = seenScn && state.scn && state.scn.id === x.id, locked = lockedScn(x);
    r.classList.toggle('active', active); r.classList.toggle('locked', locked);
    const th = window.SailThumbs ? SailThumbs.make(x, { still: true }) : document.createElement('div');
    th.classList.add('thumb', 'row-thumb'); th.insertAdjacentHTML('beforeend', progBar(x)); r.appendChild(th); r.classList.toggle('seen', !x.user && isSeen(x.id));
    const mins = Math.floor(x.duration / 60), secs = Math.round(x.duration % 60);
    r.insertAdjacentHTML('beforeend', `<span class="row-t"><b><span class="row-code">${esc(code)}</span>${esc(ttl)}${x.ileri ? '<span class="row-lvl">İleri</span>' : ''}</b>
      <small>${esc(x.short || firstSentence(x.summary))}</small></span>
      <span class="row-r">${seenBadge(x, 'row-tag seen')}${isYeni(x) ? '<span class="row-tag yeni">Yeni</span>' : ''}${locked ? `<span class="row-tag lock">${kilitAd(x)}</span>` : active ? '<span class="row-tag">Açık</span>' : `<span class="row-dur">${mins}:${String(secs).padStart(2, '0')}</span>`}</span>
      <svg class="row-chev"><use href="#i-next"/></svg>`);
    r.onclick = () => {
      if (lockedScn(x)) { scnKilit(x); return; }
      goHash(x.id); openPicker(false);
    };
    addDel(r, x);
    return r;
  }
  // Kategori sekmeleri + konu konu kart ızgarası (seçici) ya da satır listesi (ana sayfa, rows: true).
  function buildList(tabs, list, cat, q0, onTab, rows) {
    tabs.innerHTML = '';
    for (const c of CATS) {
      const n = SCENARIOS.filter(x => x.category === c).length;
      const b = document.createElement('button'); b.setAttribute('role', 'tab'); b.style.setProperty('--cat', CAT_COLORS[c]);
      b.innerHTML = `${c}<span class="count">${n}</span>`;
      const on = !q0 && c === cat;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', on); b.classList.toggle('empty', !n);
      b.onclick = () => onTab(c); tabs.appendChild(b);
    }
    list.innerHTML = '';
    const q = norm(q0.trim());
    const items = q ? SCENARIOS.filter(x => norm([x.title, x.short || '', x.summary, x.topic || '', x.category].join(' ')).includes(q))
                    : SCENARIOS.filter(x => x.category === cat);
    if (!items.length) {
      const d = document.createElement('div'); d.className = 'picker-empty';
      d.textContent = q ? `"${q0}" için sonuç yok.` : 'Bu bölümün animasyonları hazırlanıyor.';
      list.appendChild(d); return;
    }
    const groups = [];
    for (const x of items) { const k = q ? x.category : (x.topic || 'Genel'); if (!groups.includes(k)) groups.push(k); }
    // Taktiklerim: ilk kart "Yeni taktik" (Taktik oluştur sayfası)
    const mine = !q && window.SailTaktik && cat === SailTaktik.CAT;
    for (const gname of groups) {
      const inGroup = seenLast(items.filter(i => (q ? i.category : (i.topic || 'Genel')) === gname));
      if (rows) {
        const h = document.createElement('div'); h.className = 'ls-head';
        h.innerHTML = `${esc(gname)}<span>${inGroup.length}</span>`; list.appendChild(h);
        const box = document.createElement('div'); box.className = 'row-list'; list.appendChild(box);
        if (mine && gname === groups[0]) {
          const a = document.createElement('a'); a.className = 'scn-row new-row'; a.href = 'taktik.html';
          a.innerHTML = '<span class="thumb row-thumb"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></span><span class="row-t"><b>Yeni taktik</b><small>Tekneleri koy, rotayı çiz, oynat</small></span><svg class="row-chev"><use href="#i-next"/></svg>';
          box.appendChild(a);
        }
        for (const x of inGroup) box.appendChild(scenarioRow(x));
        continue;
      }
      const h = document.createElement('div'); h.className = 'picker-topic'; h.textContent = gname; list.appendChild(h);
      const grid = document.createElement('div'); grid.className = 'picker-grid'; list.appendChild(grid);
      if (mine && gname === groups[0]) {
        const a = document.createElement('a'); a.className = 'card new-card'; a.href = 'taktik.html'; a.style.setProperty('--cat', CAT_COLORS[cat]);
        a.innerHTML = '<div class="thumb"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></div><div class="ttl">Yeni taktik</div>';
        grid.appendChild(a);
      }
      for (const x of inGroup) grid.appendChild(scenarioCard(x));
    }
  }
  function buildPicker() {
    if (window.SailThumbs) SailThumbs.reset();
    buildList($('pickerTabs'), $('pickerList'), pickerCat, query, c => { pickerCat = c; query = ''; $('pickerSearch').value = ''; buildPicker(); });
  }

  // ---------- Ana sayfa (açılış): adreste senaryo yoksa görünür ----------
  // v10 vitrin (kullanıcı 2026-11-24 "Netflix gibi, abartısız"): öne çıkan senaryo (canlı oynar, 8 sn'de bir değişir) ·
  // üç iş · "Kaldığın yerden" + konu konu yatay kayan satırlar. Arama ya da "Tümü" → liste görünümü (buildList, satırlar)
  // İzlenenler: senaryo %80'ine kadar OYNATILINCA (zaman çubuğunu sürüklemek sayılmaz) "İzlendi" (kullanıcı 2026-11-27).
  // Kayıt kullanıcıya göre (aynı cihazda iki sporcu ayrı), bu cihazda: localStorage 'ps.watch.v1' = { kişi: { id: {p: 0..1, at: ms} } }.
  // Listelerde izlenmeyenler başta, izlenenler sonda. Eski 'ps.recent.v1' (ana sayfadan açılanlar) bir kez izlendi sayılır.
  const WATCH = 'ps.watch.v1', RECENT = 'ps.recent.v1', SEEN_P = 0.8;
  const watchWho = () => { const a = window.SailAccess && SailAccess.account && SailAccess.account(); return (a && a.uid) || 'cihaz'; };
  function watchAll() {
    let all = null;
    try { all = JSON.parse(localStorage.getItem(WATCH)); } catch (e) { /* yok */ }
    if (!all || typeof all !== 'object') {
      all = {};
      try {
        const old = JSON.parse(localStorage.getItem(RECENT)) || [], me = {}, now = Date.now();
        old.forEach((id, i) => { me[id] = { p: 1, at: now - i * 1000 }; });
        if (old.length) all[watchWho()] = me;
        localStorage.setItem(WATCH, JSON.stringify(all)); localStorage.removeItem(RECENT);
      } catch (e) { /* yok */ }
    }
    return all;
  }
  const watchMine = () => { const m = watchAll()[watchWho()]; return m && typeof m === 'object' ? m : {}; };
  const watchP = id => { const w = watchMine()[id]; return w ? +w.p || 0 : 0; };
  const isSeen = id => watchP(id) >= SEEN_P;
  function watchSave(id, p, t) {
    try { const all = watchAll(), me = all[watchWho()] || (all[watchWho()] = {}), w = { p: Math.min(1, Math.max(p, (me[id] && me[id].p) || 0)), at: Date.now() }; if (t != null) w.t = Math.round(t * 10) / 10; me[id] = w; localStorage.setItem(WATCH, JSON.stringify(all)); } catch (e) { /* yok */ }
  }
  // izlenenler, en son izlenen başta
  const recentIds = () => { const me = watchMine(); return Object.keys(me).filter(id => me[id].p >= SEEN_P && SCENARIOS.some(x => x.id === id)).sort((a, b) => me[b].at - me[a].at); };
  const clearRecent = () => { try { const all = watchAll(); delete all[watchWho()]; localStorage.setItem(WATCH, JSON.stringify(all)); } catch (e) { /* yok */ } };
  // izlenmeyenler başa, izlenenler sona (yarım izlenen izlenmemiş sayılır); kendi içinde sıra korunur
  const seenLast = xs => { const me = watchMine(), sn = x => (me[x.id] && me[x.id].p >= SEEN_P) ? 1 : 0; return xs.map((x, i) => [x, i]).sort((a, b) => sn(a[0]) - sn(b[0]) || a[1] - b[1]).map(a => a[0]); };
  // kartın altındaki ilerleme çizgisi + İzlendi rozeti
  const progBar = x => { const p = x.user ? 0 : watchP(x.id); return p > 0.02 ? `<span class="w-bar${p >= SEEN_P ? ' full' : ''}"><i style="width:${Math.round(Math.min(1, p) * 100)}%"></i></span>` : ''; };
  // oynatırken: bu açılışta oynatılan süre (sahne saniyesi). %80'i ya da (en az %30'u oynatılıp) sona varılması = izlendi
  let watchRun = { id: null, played: 0, lastT: 0, saved: 0 };
  function watchTick() {
    const scn = state.scn; if (!scn || scn.user || !scn.duration) return;
    if (state.watchNew || watchRun.id !== scn.id) state.watchNew = false, watchRun = { id: scn.id, played: 0, lastT: state.t, saved: watchP(scn.id) };
    const d = state.t - watchRun.lastT; watchRun.lastT = state.t;
    if (d > 0 && d < 1) watchRun.played += d;                       // sürükleme / geri sarma sayılmaz
    let p = watchRun.played / scn.duration;
    if (state.t >= scn.duration && p >= 0.3) p = 1;
    if (p >= watchRun.saved + 0.05 || (p >= SEEN_P && watchRun.saved < SEEN_P) || (p >= 1 && watchRun.saved < 1)) { watchSave(scn.id, p, state.t); watchRun.saved = Math.max(watchRun.saved, p); }
  }
  const seenBadge = (x, cls) => !x.user && isSeen(x.id) ? `<span class="${cls}"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>İzlendi</span>` : '';
  // Yeni eklenenler (kullanıcı 2026-11-28): scenarios.js YENILER. "Tamam ✕" → o an görünenler görüldü; tek karta dokunmak /
  // dersi açmak da o kartı görüldü yapar (2026-12-17) (kişiye göre, bu cihazda
  // localStorage 'ps.yeni.v1' = { kişi: { anahtar: ms } }). İzlenen senaryo da yeni değildir; YENI_GUN'den eski satır yeni sayılmaz.
  const YENI = 'ps.yeni.v1';
  const yeniKey = y => y.id || 'f:' + y.k;
  function yeniAll() { try { const a = JSON.parse(localStorage.getItem(YENI)); return a && typeof a === 'object' ? a : {}; } catch (e) { return {}; } }
  const yeniMine = () => { const m = yeniAll()[watchWho()]; return m && typeof m === 'object' ? m : {}; };
  function yeniList() {
    const Y = window.SAIL_YENI; if (!Y || !Y.list) return [];
    const me = yeniMine(), old = Date.now() - (Y.days || 30) * 864e5;
    return Y.list.filter(y => !me[yeniKey(y)] && !(Date.parse(y.t) < old) && !(y.id && isSeen(y.id)));
  }
  const isYeni = x => !x.user && yeniList().some(y => y.id === x.id);
  function yeniDone(items) {
    try { const all = yeniAll(), me = all[watchWho()] || (all[watchWho()] = {}), now = Date.now(); items.forEach(y => { me[yeniKey(y)] = now; }); localStorage.setItem(YENI, JSON.stringify(all)); } catch (e) { /* yok */ }
  }
  // özellik kartı: ikon + ad + tek cümle; git varsa oraya gider
  function yeniCard(y) {
    const c = document.createElement(y.git ? 'a' : 'div'); c.className = 'nx-card nx-feat'; if (y.git) c.href = y.git;
    c.addEventListener('click', () => yeniDone([y]));   // dokununca görüldü
    c.innerHTML = `<span class="nx-thumb"><span class="nx-yb">Yeni</span><svg viewBox="0 0 24 24"><path d="M12 3.5l2.3 5.2 5.7.5-4.3 3.8 1.3 5.5L12 15.6l-5 2.9 1.3-5.5L4 9.2l5.7-.5z" fill="currentColor"/></svg><span class="nx-ft">${esc(y.metin)}</span></span><b>${esc(y.ad)}</b><small>${y.git ? 'Dene' : 'Yeni özellik'}</small>`;
    return c;
  }
  // Hava şartı (ileride senaryo verisine girilecek): x.hava = 'hafif' | 'orta' | 'sert' (birkaç tane olabilir: dizi), x.maxKn = en çok rüzgar (knot).
  // Hiçbir senaryoda veri yoksa süzgeç çipleri görünmez.
  const HAVA = [['hafif', 'Hafif'], ['orta', 'Orta'], ['sert', 'Sert']];
  const havaOf = x => [].concat(x.hava || []);
  const havaTxt = x => { const h = havaOf(x).map(k => (HAVA.find(a => a[0] === k) || [k, k])[1]).join(' / '); return x.maxKn ? `${h ? h + ' · ' : ''}≤${x.maxKn} kn` : h; };
  let homeHava = '';
  const havaOk = x => !homeHava || havaOf(x).includes(homeHava);
  let homeCat = 'Start', homeQuery = '', homeAll = null, homeOn = null, fromHome = false;
  let heroIdx = 0, heroTimer = 0, heroPaused = false;
  const openScn = x => { if (lockedScn(x)) { scnKilit(x); return; } goHash(x.id); openPicker(false); };
  const durTxt = x => `${Math.floor(x.duration / 60)}:${String(Math.round(x.duration % 60)).padStart(2, '0')}`;
  // öneriler: izlenmemiş, açık senaryolar; her gruptan sırayla (grup içinde katalog sırası), izlenenler en sonda
  function suggestions(n) {
    const seen = new Set(recentIds());
    const per = CATS.filter(c => !(window.SailTaktik && c === SailTaktik.CAT))
      .map(c => SCENARIOS.filter(x => x.category === c && !x.user && !lockedScn(x) && !seen.has(x.id) && havaOk(x)));
    // yarım bırakılanlar önce (kaldığın yerden)
    const out = SCENARIOS.filter(x => !x.user && !lockedScn(x) && !seen.has(x.id) && havaOk(x) && watchP(x.id) > 0.02).slice(0, n);
    for (const a of per) for (let k = a.length - 1; k >= 0; k--) if (out.includes(a[k])) a.splice(k, 1);
    for (let i = 0; out.length < n && per.some(a => a[i]); i++) for (const a of per) if (a[i] && out.length < n) out.push(a[i]);
    return out;
  }
  // öne çıkan: önce yeni eklenen (açık) senaryolar, sonra öneriler
  const heroList = () => {
    const s = suggestions(6), y = SCENARIOS.filter(x => isYeni(x) && !lockedScn(x) && havaOk(x));
    const out = [...y, ...s.filter(x => !y.includes(x))].slice(0, 6);
    return out.length ? out : SCENARIOS.filter(x => !x.user && !lockedScn(x)).slice(0, 6);
  };
  function heroSlide(x, n, i) {
    const [code, ttl] = splitTitle(x.title);
    const s = document.createElement('div'); s.className = 'nx-slide';
    const art = window.SailThumbs ? SailThumbs.make(x, { meet: true }) : document.createElement('div');
    art.classList.add('nx-art'); s.appendChild(art);
    s.insertAdjacentHTML('beforeend', `<div class="nx-shade"></div><div class="nx-info">
      <span class="nx-kick">${esc(x.category)}${x.topic ? ' · ' + esc(x.topic) : ''}</span>
      <h2 class="nx-title">${esc(ttl)}</h2>
      <p class="nx-sum">${esc(x.short || firstSentence(x.summary))}</p>
      <div class="nx-btns"><button class="nx-play" type="button"><svg><use href="#i-play"/></svg>İzle</button><span class="nx-dur">${durTxt(x)}</span></div></div>
      <div class="nx-dots">${Array.from({ length: n }, (_, k) => `<button type="button" aria-label="${k + 1}. öne çıkan" class="${k === i ? 'on' : ''}" data-k="${k}"></button>`).join('')}</div>`);
    s.querySelector('.nx-play').onclick = () => openScn(x);
    art.onclick = () => openScn(x);
    s.querySelector('.nx-dots').onclick = e => { const b = e.target.closest('button'); if (b) showHero(+b.dataset.k); };
    return s;
  }
  // öne çıkan başlık en fazla 2 satır (kullanıcı 2026-12-08): sığmazsa yazı küçülür (en az 20 px); yine sığmazsa 2. satır … ile biter.
  // Alan yüksekliği içeriğe göre; slayt değişince sayfa zıplamasın diye görülen en uzun slayt kadar kalır (pencere boyu değişince sıfırlanır)
  function fitTitle(s) {
    const t = s.querySelector('.nx-title'); if (!t) return;
    t.style.fontSize = '';
    let f = parseFloat(getComputedStyle(t).fontSize);
    while (t.scrollHeight > t.clientHeight + 1 && f > 20) { f -= 1; t.style.setProperty('font-size', f + 'px', 'important'); }
  }
  function heroHold(box, s) { const h = s.offsetHeight; if (h > (parseFloat(box.style.minHeight) || 0)) box.style.minHeight = h + 'px'; }
  addEventListener('resize', () => { const box = $('nxHero'), s = box && box.querySelector('.nx-slide:not(.out)'); if (!s) return; box.style.minHeight = ''; fitTitle(s); heroHold(box, s); });
  function showHero(i) {
    const box = $('nxHero'), list = heroList(); if (!list.length) return;
    heroIdx = (i + list.length) % list.length;
    const old = box.querySelector('.nx-slide:not(.out)');
    const s = heroSlide(list[heroIdx], list.length, heroIdx); box.appendChild(s);
    fitTitle(s); heroHold(box, s);
    // ilk slayt doğrudan görünür (kullanıcı 2026-12-17: "parlıyor, geliyor gibi… direkt gösterilmeli"); geçiş yalnız slayt değişince
    if (!old) { s.classList.add('in', 'now'); requestAnimationFrame(() => requestAnimationFrame(() => s.classList.remove('now'))); }
    else requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('in')));
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 700); }
    clearTimeout(heroTimer);
    heroTimer = setTimeout(function tick() {
      if (!homeOn || homeAll) return;
      if (heroPaused || document.hidden) { heroTimer = setTimeout(tick, 2000); return; }
      showHero(heroIdx + 1);
    }, 9000);
  }
  // senaryo kartı (satırlarda): 16:10 ön izleme (üstüne gelince oynar) + kod rozeti, altında ad ve konu
  function nxCard(x) {
    const [code, ttl] = splitTitle(x.title), locked = lockedScn(x);
    const c = document.createElement('button'); c.type = 'button'; c.className = 'nx-card'; c.classList.toggle('locked', locked);
    const th = window.SailThumbs ? SailThumbs.make(x, { still: true }) : document.createElement('div');
    th.classList.add('nx-thumb');
    th.insertAdjacentHTML('beforeend', `<span class="nx-badge">${esc(code)}</span>${seenBadge(x, 'nx-seen')}${isYeni(x) ? '<span class="nx-yb">Yeni</span>' : ''}${x.ileri ? '<span class="nx-lvl">İleri</span>' : ''}${locked ? `<span class="nx-lock">${kilitAd(x)}</span>` : `<span class="nx-time">${durTxt(x)}</span>`}<span class="nx-hov"><svg><use href="#i-play"/></svg></span>${progBar(x)}`);
    c.appendChild(th); c.classList.toggle('seen', !x.user && isSeen(x.id));
    c.insertAdjacentHTML('beforeend', `<b>${esc(ttl)}</b><small>${esc(x.topic || x.category)}${havaTxt(x) ? ' · ' + esc(havaTxt(x)) : ''}</small>`);
    c.title = x.short || firstSentence(x.summary);
    c.onclick = () => openScn(x);
    addDel(c, x);
    return c;
  }
  function nxRow(title, items, allCat, extra, tool) {
    const sec = document.createElement('section'); sec.className = 'nx-row';
    sec.innerHTML = `<div class="nx-rh"><h3>${esc(title)}</h3><span class="nx-n">${items.length}</span>${allCat ? '<button class="nx-more" type="button">Tümü<svg><use href="#i-next"/></svg></button>' : ''}${tool ? `<button class="nx-more" type="button" data-tool>${esc(tool[0])}</button>` : ''}</div>
      <div class="nx-track-wrap"><button class="nx-arr l" type="button" aria-label="Geri kaydır"><svg><use href="#i-prev"/></svg></button><div class="nx-track"></div><button class="nx-arr r" type="button" aria-label="İleri kaydır"><svg><use href="#i-next"/></svg></button></div>`;
    const tr = sec.querySelector('.nx-track');
    if (extra) tr.appendChild(extra);
    for (const x of items) tr.appendChild(nxCard(x));
    const arrows = () => { sec.classList.toggle('at-start', tr.scrollLeft < 8); sec.classList.toggle('at-end', tr.scrollLeft + tr.clientWidth > tr.scrollWidth - 8); };
    tr.addEventListener('scroll', arrows, { passive: true }); setTimeout(arrows, 0);
    sec.querySelector('.nx-arr.l').onclick = () => tr.scrollBy({ left: -tr.clientWidth * 0.85, behavior: 'smooth' });
    sec.querySelector('.nx-arr.r').onclick = () => tr.scrollBy({ left: tr.clientWidth * 0.85, behavior: 'smooth' });
    if (tool) sec.querySelector('[data-tool]').onclick = tool[1];
    if (allCat) sec.querySelector('.nx-more').onclick = () => { homeAll = allCat; homeQuery = ''; if ($('homeSearch')) $('homeSearch').value = ''; buildHome(); $('homePage').scrollTop = 0; };
    return sec;
  }
  // Taktik oluştur kartının ön izlemesi: gerçek motorla hesaplanan bir taktik (kullanıcı 2026-11-24 "uydurma animasyon olmasın").
  // Kendi taktiği varsa en yenisi, yoksa kurucunun "Şamandıra dönüşü" hazır sahnesi; teknelerin yolu kesik çizgiyle görünür
  function makeArt() {
    const box = $('nxMakeArt'); if (!box || !window.SailTaktik || !window.SailThumbs) return;
    box.innerHTML = '';
    let scn = null;
    try {
      const mine = SCENARIOS.filter(x => x.category === SailTaktik.CAT && x.boats && x.boats.length >= 2);
      // 2026-12-17: kutuda her zaman örnek sahne oynar (kullanıcı: "yanında örnek bir senaryo animasyonlu dursun")
      scn = SailTaktik.compile(SailTaktik.fromTemplate('samandira'), { id: 'ornek-samandira' }) || mine[0];
    } catch (e) { return; }
    const th = SailThumbs.make(scn, { meet: true, trails: true }); th.classList.add('nx-make-thumb'); box.appendChild(th);
  }
  // ---------- Parkur + ders listesi (kullanıcı 2026-12-19: "halka ve play tuşuyla göstermeyelim, sağda liste olsun; sağdan seçince sol taraf
  // senaryo alanı olsun, sürekli sayfa değiştirmeyelim"; "istediğimde listeyi kapatıp animasyon tam ekran olsun, tekrar açabileyim").
  // Ana sayfada solda parkur haritası (bölgeler yalnız yazı: dokununca listede o bölüm), sağda #dlist. Ders açılınca liste yerinde kalır,
  // sol taraf sahne olur; listeden başka derse dokunmak sayfayı değiştirmeden o dersi açar.
  // Yerleşim: iPad yatay ve bilgisayar = sağda sütun · iPad dikey = altta · telefon = yandan açılan çekmece (kapalı başlar).
  // Aç/kapa: ders çubuğunda "Dersler" düğmesi, listenin ✕'i, ana sayfada alt çubuktaki Dersler. Açık/kapalı localStorage 'ps.dl.v1'.
  const DL = 'ps.dl.v1';
  let dlZone = '', dlLastScn = '';
  function rotaStreak() {
    const me = watchMine(), days = new Set(Object.values(me).map(w => w && w.at ? new Date(w.at).toDateString() : ''));
    const d = new Date(); if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
    let n = 0; while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const tp = x => (x.topic || x.category || '').toLocaleLowerCase('tr');
  const PK_ZONES = [
    { k: 'start', ad: 'Start', f: x => x.category === 'Start', x: 580, y: 650, a: 'middle' },
    { k: 'orsa', ad: 'Orsa seyri', f: x => (x.category === 'Parkur' || x.category === 'Teknik') && !/pupa|apaz|finiş|kapı/.test(tp(x)), x: 450, y: 395, a: 'end' },
    { k: 'samandira', ad: 'Orsa şamandırası', f: x => x.category === 'Şamandıra' && !/kapı/.test(tp(x)), x: 560, y: 75, a: 'end' },
    { k: 'pupa', ad: 'Pupa ve apaz', f: x => /pupa|apaz/.test(tp(x)), x: 672, y: 290, a: 'start' },
    { k: 'kapi', ad: 'Kapı', f: x => /kapı/.test(tp(x)), x: 702, y: 472, a: 'start' },
    { k: 'finis', ad: 'Finiş', f: x => /finiş/.test(tp(x)), x: 385, y: 156, a: 'end' },
    { k: 'kural', ad: 'Kurallar', f: x => x.category === 'Kurallar', x: 330, y: 520, a: 'end' },
  ];
  const zoneOf = x => x && !x.user ? (PK_ZONES.find(z => z.f(x)) || {}).k || '' : (x && x.user ? 'mine' : '');
  const dlMine = () => window.SailTaktik ? SCENARIOS.filter(x => x.category === SailTaktik.CAT) : [];
  const dlPhone = () => phoneMq.matches;
  const dlMode = () => dlPhone() ? 'drawer' : innerWidth > innerHeight * 1.05 ? 'side' : 'bottom';
  // ana sayfada liste kapalı başlar, bir bölüme dokununca açılır, haritada boş yere dokununca kapanır (kullanıcı 2026-12-19);
  // ders sayfasında kayıtlı tercih geçerli (telefonda hep kapalı başlar)
  const dlPref = () => { if (dlPhone()) return false; try { return localStorage.getItem(DL) !== '0'; } catch (e) { return true; } };
  function dlOpen() { if (dlPhone() || homeOn) return document.body.classList.contains('dl-on'); return dlPref(); }
  function dlSet(on) {
    if (!dlPhone() && !homeOn) try { localStorage.setItem(DL, on ? '1' : '0'); } catch (e) { /* yok */ }
    document.body.classList.toggle('dl-on', !!on);
    dlLayout(); tabMark(); if (on) dlBuild();
    setTimeout(() => dispatchEvent(new Event('resize')), 30);   // sahne yeni genişliğe sığsın
  }
  function dlLayout() {
    const b = document.body, m = dlMode();
    b.classList.toggle('dl-side', m === 'side'); b.classList.toggle('dl-bottom', m === 'bottom'); b.classList.toggle('dl-drawer', m === 'drawer');
    const bar = homeOn ? document.querySelector('.home-top') : document.querySelector('.scn-top');
    document.documentElement.style.setProperty('--dltop', Math.round(bar ? bar.getBoundingClientRect().bottom : 60) + 'px');
    const t = $('btnDl'); if (t) t.setAttribute('aria-pressed', b.classList.contains('dl-on'));
  }
  const DL_IC = {
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  };
  function dlBuild() {
    const box = $('dlist'); if (!box) return;
    const all = SCENARIOS.filter(x => !x.user), mine = dlMine();
    const playing = !homeOn && state.scn ? state.scn : null;
    const curX = all.find(x => !isSeen(x.id) && !lockedScn(x)) || null;
    const scnId = playing ? playing.id : '';
    if (scnId && scnId !== dlLastScn) dlZone = zoneOf(playing);     // ders değişince listede onun bölümü
    dlLastScn = scnId;
    const zones = PK_ZONES.map(z => ({ ...z, xs: all.filter(z.f) }));
    if (mine.length) zones.push({ k: 'mine', ad: 'Taktiklerim', xs: mine });
    if (!zones.some(z => z.k === dlZone && z.xs.length)) dlZone = zoneOf(curX) || (zones.find(z => z.xs.length) || {}).k || 'start';
    const z = zones.find(q => q.k === dlZone) || zones[0];
    const chips = zones.filter(q => q.xs.length).map(q => `<button type="button" class="dl-z${q.k === dlZone ? ' on' : ''}" data-z="${q.k}">${esc(q.ad)}<em>${q.xs.length}</em></button>`).join('')
      + zones.filter(q => !q.xs.length).map(q => `<span class="dl-z off" title="Yakında">${esc(q.ad)}</span>`).join('');
    let rows = '', last = null;
    for (const x of z.xs) {
      const t = x.user ? '' : (x.topic || x.category);
      if (t && t !== last) { const g = z.xs.filter(q => (q.topic || q.category) === t); rows += `<div class="dl-h"><span>${esc(t)}</span><em>${g.filter(q => isSeen(q.id)).length}/${g.length}</em></div>`; last = t; }
      const seen = !x.user && isSeen(x.id), lock = lockedScn(x), on = x.id === scnId, nx = !playing && x === curX;
      const ic = on ? '<i class="eq"><b></b><b></b><b></b></i>' : seen ? `<i class="ok">${DL_IC.ok}</i>` : lock ? `<i class="lk">${DL_IC.lock}</i>` : `<i>${x.user ? '•' : all.indexOf(x) + 1}</i>`;
      rows += `<button type="button" class="dl-r${on ? ' on' : ''}${seen ? ' seen' : ''}${nx ? ' dl-next' : ''}" data-id="${esc(x.id)}">${ic}<span>${esc(splitTitle(x.title)[1])}</span>${nx ? '<em class="dl-nx">Sıradaki</em>' : `<em>${durTxt(x)}</em>`}</button>`;
    }
    const keep = box.querySelector('.dl-list'), y = keep ? keep.scrollTop : 0;
    box.innerHTML = `<div class="dl-head"><b>Dersler</b><button type="button" class="dl-x" title="Listeyi kapat" aria-label="Listeyi kapat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="dl-zones">${chips}</div><div class="dl-list">${rows || '<p class="dl-empty">Bu bölümde henüz ders yok.</p>'}</div>`;
    const list = box.querySelector('.dl-list'); list.scrollTop = y;
    const sel = list.querySelector('.dl-r.on') || list.querySelector('.dl-r.dl-next');
    if (sel && (sel.offsetTop < list.scrollTop || sel.offsetTop + sel.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = sel.offsetTop - list.clientHeight / 3;
    box.querySelector('.dl-x').onclick = () => dlSet(false);
    box.querySelectorAll('.dl-z[data-z]').forEach(b => b.onclick = () => { dlZone = b.dataset.z; dlBuild(); if (homeOn) buildRota(); });
    box.querySelectorAll('.dl-r').forEach(b => b.onclick = () => {
      const x = SCENARIOS.find(q => q.id === b.dataset.id); if (!x) return;
      if (dlPhone()) document.body.classList.remove('dl-on');
      if (homeOn) openScn(x); else if (lockedScn(x)) scnKilit(x); else goHash(x.id);
    });
  }
  // ana sayfa = CANLI SAHNE (kullanıcı 2026-12-19 "sen olsan nasıl ana sayfa yapardın" örneğini seçti, "Bunu yap"):
  // üstte yarım kalan / sıradaki ders gerçek hızda oynar + tek büyük Devam et; sağ altta küçük parkurda dersin yeri;
  // altında bölümler (ilerleme çubuklu, dokununca liste) ve o bölümün sıradaki dersleri (oynayan küçük resimler).
  const SH_MINI = { start: [62, 104], orsa: [50, 62], samandira: [62, 14], pupa: [80, 52], kapi: [77, 88], finis: [44, 22], kural: [24, 70] };
  const shMini = k => {
    const q = SH_MINI[k] || SH_MINI.start;
    return `<svg viewBox="0 0 120 120" class="sh-mini" aria-hidden="true"><path d="M60,100 L40,78 L66,52 L44,30 L60,14" class="sh-ml"/><path d="M68,14 C78,40 80,62 76,84" class="sh-ml dim"/>
      <line x1="30" y1="104" x2="90" y2="104" stroke="#fff" stroke-width="2" stroke-dasharray="5 4"/><circle cx="30" cy="104" r="4.5" fill="#ff8a3d"/><rect x="86" y="99" width="12" height="9" rx="3" fill="#fff"/>
      <circle cx="62" cy="12" r="5" fill="#ffd02e"/><circle cx="70" cy="88" r="3.5" fill="#ffd02e"/><circle cx="84" cy="88" r="3.5" fill="#ffd02e"/>
      <circle cx="${q[0]}" cy="${q[1]}" r="9" class="sh-mp"/><circle cx="${q[0]}" cy="${q[1]}" r="4.5" fill="#ff6b4a"/></svg>`;
  };
  const shIc = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    again: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  };
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  // Taktik oluştur seçimi (kullanıcı 2026-12-25: "bir şeyi seçerek devam et veya boş aç; X'e basıyorum, kullanıcı anlamıyor"):
  // üç açık yol: Boş sahne · Hazır sahneden başla · Taktiklerim (kayıtlı, kaldığın yerden). Vazgeç ayrı ve yazılı.
  function tacPick(tab) {
    const T = window.SailTaktik; if (!T) { location.href = 'taktik.html'; return; }
    let d = $('tacPick');
    if (!d) { d = document.createElement('dialog'); d.id = 'tacPick'; d.className = 'tp-dlg'; document.body.appendChild(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
    const mine = dlMine();
    const tpls = (T.TEMPLATES || []).filter(t => t.id !== 'bos' && t.id !== 'parkur');
    const mode = tab === 'mine' && mine.length ? 'mine' : tab === 'tpl' ? 'tpl' : '';
    const back = `<button type="button" class="tp-back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Geri</button>`;
    let body;
    if (mode === 'tpl') body = `${back}<h3>Hazır sahneden başla</h3><p class="tp-p">Birini seç, açılınca istediğin gibi değiştir.</p>
      <div class="tp-grid">${tpls.map(t => `<a class="tp-t" href="taktik.html?sablon=${encodeURIComponent(t.id)}"><b>${esc(t.label)}</b><small>${esc(t.desc)}</small></a>`).join('')}</div>`;
    else if (mode === 'mine') body = `${back}<h3>Taktiklerim</h3><p class="tp-p">Kaldığın yerden devam etmek için birine dokun.</p>
      <div class="tp-list">${mine.map(x => `<a class="tp-r" href="taktik.html?id=${encodeURIComponent(x.doc.id)}"><b>${esc(splitTitle(x.title || 'Adsız taktik')[1] || x.title)}</b><small>${(x.doc.boats || []).length} tekne</small><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></a>`).join('')}</div>`;
    else body = `<h3>Taktik oluştur</h3><p class="tp-p">Nasıl başlamak istersin?</p>
      <div class="tp-opts">
        <a class="tp-o main" href="taktik.html?sablon=bos"><span class="tp-oi"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><span><b>Boş sahne aç</b><small>Boş bir denizde başla, tekneleri ve şamandıraları sen koy.</small></span></a>
        <button type="button" class="tp-o" data-m="tpl"><span class="tp-oi"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg></span><span><b>Hazır sahneden başla</b><small>Start, sancak/iskele, şamandıra dönüşü gibi bir örneği seç.</small></span></button>
        ${mine.length ? `<button type="button" class="tp-o" data-m="mine"><span class="tp-oi"><svg viewBox="0 0 24 24"><path d="M5 4h14v16l-7-4-7 4z"/></svg></span><span><b>Taktiklerimden devam et</b><small>${mine.length} kayıtlı taktiğin var.</small></span></button>` : ''}
      </div>`;
    d.innerHTML = `<div class="tp-in">${body}<button type="button" class="tp-x">Vazgeç</button></div>`;
    d.querySelector('.tp-x').onclick = () => d.close();
    const bk = d.querySelector('.tp-back'); if (bk) bk.onclick = () => tacPick();
    d.querySelectorAll('[data-m]').forEach(b => b.onclick = () => tacPick(b.dataset.m));
    if (!d.open) d.showModal();
  }
  function buildRota() {
    const box = $('nxRota'); if (!box || !homeOn) return;
    dlLayout();
    const all = SCENARIOS.filter(x => !x.user), me = watchMine(), ok = x => x && !lockedScn(x);
    const zones = PK_ZONES.map(z => ({ ...z, xs: all.filter(z.f) }));
    const half = all.filter(x => me[x.id] && me[x.id].p > 0.03 && me[x.id].p < SEEN_P && ok(x)).sort((a, b) => me[b.id].at - me[a.id].at)[0] || null;
    const nextX = all.find(x => !isSeen(x.id) && ok(x) && x !== half) || null;
    const lastX = all.find(x => x.id === recentIds()[0]) || null;
    const hero = half || nextX || lastX || all[0];
    if (!hero) { box.innerHTML = ''; return; }
    const kind = hero === half ? 'half' : hero === nextX ? 'next' : 'last';
    const hz0 = zoneOf(hero) || 'start', hz = dyZone && zones.some(z => z.k === dyZone && z.xs.length) ? dyZone : hz0, zObj = zones.find(z => z.k === hz) || zones[0];
    const ht = me[hero.id] && me[hero.id].t ? Math.min(hero.duration, me[hero.id].t) : 0;
    const pct = kind === 'half' ? Math.round((ht ? ht / hero.duration : watchP(hero.id)) * 100) : 0;
    const hzObj = zones.find(z => z.k === hz0) || zObj, where = [hzObj.ad, hero.topic && hero.topic !== hzObj.ad ? hero.topic : ''].filter(Boolean).join(' › ');
    const kick = kind === 'half' ? 'İzlemeye devam et' : kind === 'next' ? (Object.keys(me).length ? 'Sıradaki ders' : 'İlk dersin') : 'Son izlediğin';
    const streak = rotaStreak();
    // bölümler: izlenen / toplam
    const mine = dlMine();
    const chips = [...zones.filter(z => z.xs.length), ...zones.filter(z => !z.xs.length)].map(z => {
      const n = z.xs.length, sn = z.xs.filter(x => isSeen(x.id)).length;
      return n ? `<button type="button" class="sh-z${z.k === hz ? ' on' : ''}" data-z="${z.k}"><b>${esc(z.ad)}</b><small>${n} ders${sn ? ` · ${sn} izlendi` : ''}</small><span class="sh-zb"><i style="width:${Math.max(3, Math.round(sn / n * 100))}%"></i></span><svg class="sh-zc" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>`
        : `<button type="button" class="sh-z off" disabled><b>${esc(z.ad)}</b><small>yakında</small></button>`;
    }).join('');
    // sıradaki dersler: kahramanın bölümünden, izlenmeyenler önce
    const pool = zObj.xs.filter(x => x !== hero && ok(x));
    const nexts = seenLast(pool).slice(0, dlPhone() ? 4 : 8);
    const cards = nexts.map(x => `<button type="button" class="sh-c${isSeen(x.id) ? ' seen' : ''}" data-id="${esc(x.id)}"><span class="sh-th"><span class="sh-d">${durTxt(x)}</span>${isSeen(x.id) ? `<span class="sh-ok">${DL_IC.ok}</span>` : ''}</span><span class="sh-ct"><em>${all.indexOf(x) + 1}</em><b>${esc(splitTitle(x.title)[1])}</b></span></button>`).join('');
    // ---- DERS YOLU (kullanıcı 2026-12-26: "daha profesyonel ve kullanıcı dostu, başka ve farklı"; "sade güzel ama bir şeyler eksik" → "yap").
    // iPad/bilgisayar: solda menü; üstte koyu kartta canlı sahne + sıradaki ders, yanında Taktik oluştur (örnek taktik oynar, 3 seçenek);
    // altında günün ipucu ve ilerleme (seri, rozetler); en altta bölümler: açık konu ders kartlarıyla, diğerleri ilerleme çubuklu satır.
    const phone = dlPhone();
    const D = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">';
    const I = {
      home: D + '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
      book: D + '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/></svg>',
      route: D + '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.8"/></svg>',
      help: D + '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/></svg>',
      gear: '<svg><use href="#i-gear"/></svg>',
      play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
      plus: D + '<path d="M12 5v14M5 12h14"/></svg>', grid: D + '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
      folder: D + '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
      chev: D + '<path d="M9 5l7 7-7 7"/></svg>', lock: D + '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
      flag: D + '<path d="M5 21V4M5 4h12l-3 4 3 4H5"/></svg>', clock: D + '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
      bulb: D + '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg>',
      star: D + '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg>',
      fire: D + '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-5 1-8.5z"/></svg>',
      wind: D + '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/></svg>', again: shIc.again,
    };
    const seenN = all.filter(x => isSeen(x.id)).length;
    const hTopic = hero.topic || zObj.ad;
    const tops = []; zObj.xs.forEach(x => { const t = x.topic || zObj.ad; let g = tops.find(q => q.t === t); if (!g) tops.push(g = { t, xs: [] }); g.xs.push(x); });
    if (dyOpen !== '' && !tops.some(g => g.t === dyOpen)) dyOpen = tops.some(g => g.t === hTopic) ? hTopic : (tops[0] || {}).t || '';
    if (dyOpen === null) dyOpen = hTopic;
    // günün ipucu: her gün sıradaki bir dersin kısa özeti (dokununca o ders açılır)
    const day = Math.floor(Date.now() / 864e5), tipPool = all.filter(x => ok(x) && (x.short || x.summary) && x !== hero);
    const tipX = tipPool.length ? tipPool[day % tipPool.length] : null;
    const tipTx = tipX ? (tipX.short || firstSentence(tipX.summary)) : '';
    // rozetler: izlemeye ve taktiğe göre
    const topDone = zones.some(z => { const g = {}; z.xs.forEach(x => (g[x.topic || z.ad] = g[x.topic || z.ad] || []).push(x)); return Object.values(g).some(a => a.length && a.every(x => isSeen(x.id))); });
    const badges = [['star', 'İlk ders', seenN >= 1], ['flag', 'Bir konuyu bitirdin', topDone], ['fire', '3 gün üst üste', streak >= 3], ['route', 'İlk taktiğin', mine.length > 0], ['star', '10 ders', seenN >= 10]];
    const zTabs = zones.filter(z => z.xs.length);
    const soon = zones.filter(z => !z.xs.length);
    const lessonCard = (x, nx) => `<button type="button" class="dy-ls${isSeen(x.id) ? ' seen' : ''}${lockedScn(x) ? ' locked' : ''}" data-id="${esc(x.id)}"><span class="dy-th"><em>${all.indexOf(x) + 1}</em>${lockedScn(x) ? `<span class="dy-nx dy-lk">${I.lock}${kilitAd(x)}</span>` : nx ? '<span class="dy-nx">Sıradaki</span>' : isSeen(x.id) ? `<span class="dy-ok">${DL_IC.ok}</span>` : ''}</span><b>${esc(splitTitle(x.title)[1])}</b><small>${durTxt(x)}</small></button>`;
    const mods = tops.map((g, k) => {
      const n = g.xs.length, sn = g.xs.filter(x => isSeen(x.id)).length, open = g.t === dyOpen;
      const nxt = g.xs.find(x => !isSeen(x.id) && ok(x));
      return `<div class="dy-mod${open ? ' open' : ''}"><button type="button" class="dy-mh" data-t="${esc(g.t)}"><span class="dy-n0">${sn === n ? DL_IC.ok : k + 1}</span><span class="dy-m2"><b>${esc(g.t)}</b><span class="dy-bar"><i style="width:${Math.max(3, Math.round(sn / n * 100))}%"></i></span></span><span class="dy-cnt">${sn}/${n} ders</span><span class="dy-ch">${I.chev}</span></button>`
        + (open ? `<div class="dy-lessons">${g.xs.map(x => lessonCard(x, x === nxt)).join('')}</div>` : '') + '</div>';
    }).join('') + soon.map(z => `<div class="dy-mod soon"><div class="dy-mh"><span class="dy-n0">${I.lock}</span><span class="dy-m2"><b>${esc(z.ad)}</b></span><span class="dy-cnt">Yakında</span></div></div>`).join('');
    const hr = new Date().getHours(), hi = hr < 6 ? 'İyi geceler' : hr < 12 ? 'Günaydın' : hr < 18 ? 'İyi günler' : 'İyi akşamlar';
    const nm = (window.SailAccess && SailAccess.account && (SailAccess.account() || {}).name) || '';
    const navs = [['home', 'Ana sayfa', 'home'], ['book', 'Dersler', 'dl', all.length], ['route', 'Taktiklerim', 'mine', mine.length || ''], ['help', 'Nasıl kullanılır?', 'rehber'], ['gear', 'Ayarlar', 'set']];
    box.className = 'rota dy' + (phone ? ' phone' : '');
    box.style.height = '';
    box.innerHTML = `${phone ? `<nav class="dy-chips">${navs.map(([i, t, k]) => `<button type="button" data-nav="${k}"${k === 'home' ? ' class="on"' : ''}>${esc(t)}</button>`).join('')}</nav>`
        : `<aside class="dy-side">${navs.map(([i, t, k, c]) => `<button type="button" class="dy-nav${k === 'home' ? ' on' : ''}" data-nav="${k}">${I[i]}<span>${esc(t)}</span>${c ? `<em>${c}</em>` : ''}</button>`).join('')}</aside>`}
      <div class="dy-main">
        <div class="dy-top">
          <section class="dy-hero"><div class="dy-tx">
              <span class="dy-hi">${esc(hi)}${nm ? ' ' + esc(nm.split(' ')[0]) : ''}</span>
              <span class="dy-kick">${esc(kick)}</span>
              <h1>${esc(splitTitle(hero.title)[1])}</h1>
              <div class="dy-chipsx"><span>${I.flag}${esc(where || zObj.ad)}</span><span>${I.clock}${kind === 'half' && ht ? mmss(ht) + ' / ' : ''}${durTxt(hero)}</span></div>
              <span class="dy-pbar"><i style="width:${kind === 'half' ? pct : Math.max(3, Math.round(seenN / Math.max(1, all.length) * 100))}%"></i></span>
              <div class="dy-bt"><button type="button" class="dy-go">${I.play}<span>${kind === 'half' ? 'Devam et' : kind === 'last' ? 'Tekrar izle' : 'İzlemeye başla'}</span></button>
                ${kind === 'half' ? `<button type="button" class="dy-gh dy-again">${I.again}<span>Baştan</span></button>` : ''}
                <button type="button" class="dy-gh dy-all"><span>Tüm dersler</span></button></div>
            </div>
            <div class="dy-scene"><span class="dy-live"><i></i>Canlı</span>${hero.windFrom != null ? `<span class="dy-wind">${I.wind}Rüzgar ${Math.round(((hero.windFrom % 360) + 360) % 360)}°</span>` : ''}</div>
          </section>
          <section class="dy-card dy-tac"><div class="dy-pv"><span>Örnek taktik</span></div><div class="dy-tb"><h3>Taktik oluştur</h3><p>Tekneleri yerleştir, rotayı çiz, oynat.</p>
            <a class="dy-opt main" href="taktik.html?sablon=bos"><span class="dy-oi">${I.plus}</span><span><b>Boş sahne aç</b><small>Sıfırdan başla</small></span><span class="dy-ch">${I.chev}</span></a>
            <button type="button" class="dy-opt" data-tp="tpl"><span class="dy-oi">${I.grid}</span><span><b>Hazır sahneden başla</b><small>Start, şamandıra, kesişme</small></span><span class="dy-ch">${I.chev}</span></button>
            <button type="button" class="dy-opt" data-tp="mine"><span class="dy-oi">${I.folder}</span><span><b>Taktiklerim</b><small>${mine.length ? mine.length + ' kayıtlı taktik' : 'Henüz kayıtlı taktik yok'}</small></span><span class="dy-ch">${I.chev}</span></button>
          </div></section>
        </div>
        <div class="dy-row">
          ${tipX ? `<button type="button" class="dy-card dy-tip" data-id="${esc(tipX.id)}"><span class="dy-tim"></span><span class="dy-tt"><span class="dy-k">${I.bulb}Günün ipucu</span><b>${esc(splitTitle(tipX.title)[1])}</b><small>${esc(tipTx)}</small></span></button>` : ''}
          <section class="dy-card dy-prog"><span class="dy-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50"/><circle class="v" cx="60" cy="60" r="50" stroke-dasharray="${Math.max(4, seenN / Math.max(1, all.length) * 314)} 314" transform="rotate(-90 60 60)"/></svg><b>${seenN}/${all.length}</b></span>
            <span class="dy-pg"><b>İlerlemen</b><small>${seenN ? `${seenN} ders izlendi` : 'Henüz ders izlemedin'}${streak >= 2 ? ` · ${streak} gündür seri` : ''}</small>
            <span class="dy-bd">${badges.map(([i, t, on]) => `<span class="dy-b${on ? ' on' : ''}" title="${esc(t)}">${I[i]}</span>`).join('')}</span></span></section>
        </div>
        <div class="dy-sh"><h2>Dersler</h2>${zTabs.map(z => `<button type="button" class="dy-tab${z.k === hz ? ' on' : ''}" data-z="${z.k}">${esc(z.ad)} <em>${z.xs.length}</em></button>`).join('')}</div>
        <section class="dy-card dy-mods">${mods}</section>
      </div>`;
    if (window.SailThumbs) {
      const sc = box.querySelector('.dy-scene');
      sc.prepend(SailThumbs.make(hero, { aspect: 'auto', real: true, pad: phone ? 40 : 60, sy: -0.12 }));
      const pv = box.querySelector('.dy-pv');
      try { const ex = window.SailTaktik && SailTaktik.compile(SailTaktik.fromTemplate('start'), { id: 'ornek-start' }); if (ex) pv.prepend(SailThumbs.make(ex, { aspect: 'auto', meet: true, trails: true, pad: 40 })); } catch (e) { }
      if (tipX) box.querySelector('.dy-tim').appendChild(SailThumbs.make(tipX, { aspect: 'auto', still: true, pad: 60 }));
      box.querySelectorAll('.dy-ls').forEach(c => { const x = all.find(q => q.id === c.dataset.id); if (x) c.querySelector('.dy-th').prepend(SailThumbs.make(x, { aspect: 'auto', pad: 60 })); });
    }
    const play = (x, t) => { if (t) resumeNext = { id: x.id, t }; openScn(x); };
    box.querySelector('.dy-go').onclick = () => play(hero, kind === 'half' ? ht : 0);
    const ag = box.querySelector('.dy-again'); if (ag) ag.onclick = () => play(hero, 0);
    box.querySelector('.dy-all').onclick = () => { dlZone = hz; dlSet(true); };
    box.querySelectorAll('.dy-ls, .dy-tip').forEach(c => c.onclick = () => { const x = all.find(q => q.id === c.dataset.id); if (x) openScn(x); });
    box.querySelectorAll('.dy-opt[data-tp]').forEach(b => b.onclick = () => tacPick(b.dataset.tp));
    box.querySelector('.dy-pv').onclick = () => tacPick();
    box.querySelectorAll('.dy-mh[data-t]').forEach(b => b.onclick = () => { dyOpen = dyOpen === b.dataset.t ? '' : b.dataset.t; buildRota(); });
    box.querySelectorAll('.dy-tab').forEach(b => b.onclick = () => { dyZone = b.dataset.z; dyOpen = null; buildRota(); });
    box.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
      const k = b.dataset.nav;
      if (k === 'dl') { dlZone = hz; dlSet(true); }
      else if (k === 'mine') tacPick(mine.length ? 'mine' : '');
      else if (k === 'rehber') openRehber(true);
      else if (k === 'set') { const s = $('btnSettings'); if (s) s.click(); }
      else scrollTo({ top: 0, behavior: 'smooth' });
    });
    if (document.body.classList.contains('dl-on')) dlBuild();
  }
  let dyOpen = null, dyZone = '';
  let rotaRz = 0;
  addEventListener('resize', () => { clearTimeout(rotaRz); rotaRz = setTimeout(() => { dlLayout(); if (homeOn && !homeAll && !homeQuery.trim()) buildRota(); else if (document.body.classList.contains('dl-on')) dlBuild(); }, 150); });
  dlLayout();
  // ana sayfa: liste açıkken haritaya / boş yere dokunmak listeyi kapatır (bölge etiketleri, liste ve Dersler düğmesi hariç)
  document.addEventListener('click', e => {
    const b = document.body;
    if (!homeOn || !b.classList.contains('dl-on')) return;
    if (e.target.closest('#dlist, .pk-zone, .sh-z, .sh-where, .sh-all, .kg-tabbar, .home-top, dialog, .acc-menu')) return;
    dlSet(false);
  }, true);
  if ($('btnDl')) $('btnDl').onclick = () => dlSet(!document.body.classList.contains('dl-on'));
  // Ana sayfa açılışta arka arkaya birkaç kez yenilenmek istenir (giriş onayı, buluttan taktikler, herkesin taktikleri, hesap).
  // Her seferinde bütün satırlar silinip baştan çiziliyor, giriş animasyonu yeniden oynuyordu (kullanıcı 2026-12-17: "Senin için
  // kısmı bir yenileniyor, gidiyor geliyor, düzensizlik var"). Artık içerik değişmediyse dokunulmaz; değiştiyse sessizce yenilenir.
  let homeSig = '', homeBuilt = false;
  const homeSigOf = () => JSON.stringify([
    SCENARIOS.map(x => [x.id, x.title, x.category, lockedScn(x) ? 1 : 0, isSeen(x.id) ? 1 : 0, Math.round(watchP(x.id) * 10)]),
    CATS, yeniList().map(y => y.id || y.t || y.title || ''), recentIds(), homeHava, window.BoatDraw ? BoatDraw.pref() : ''
  ]);
  function buildHome() {
    const listMode = !!(homeAll || homeQuery.trim());
    const calm = !listMode && homeBuilt && !$('nxMain').classList.contains('hidden') && $('nxRows').children.length > 0;
    if (calm) {
      if (homeSigOf() === homeSig) return;               // aynı içerik: hiçbir şey yeniden çizilmez
      $('nxRows').classList.add('nx-sakin');             // değişti: satırlar giriş animasyonu olmadan yerine gelir
    } else $('nxRows').classList.remove('nx-sakin');
    if (window.SailThumbs) { if (calm) setTimeout(() => SailThumbs.prune(), 0); else SailThumbs.reset(); }
    $('nxMain').classList.toggle('hidden', listMode); $('nxAll').classList.toggle('hidden', !listMode);
    if (listMode) {
      clearTimeout(heroTimer);
      $('nxAllTitle').textContent = homeQuery.trim() ? 'Arama sonuçları' : homeAll;
      buildList($('homeTabs'), $('homeList'), homeAll || homeCat, homeQuery, c => { homeAll = c; buildHome(); }, true);
      tabMark();
      return;
    }
    // 2026-12-18: ana sayfa = Rota haritası (öne çıkan, kutular ve satırlar gizli; liste görünümü aynı)
    if ($('nxRota')) { clearTimeout(heroTimer); buildRota(); homeSig = homeSigOf(); homeBuilt = true; tabMark(); return; }
    // sessiz yenilemede öne çıkan ve Taktik kutusu yerinde kalır
    if (!calm) { $('nxHero').innerHTML = ''; showHero(heroIdx); makeArt(); }
    const rows = $('nxRows'); const keepX = [...rows.querySelectorAll('.nx-track')].map(t => t.scrollLeft); rows.innerHTML = '';
    // Yeni eklenenler: en üstte; Tamam ✕ → görüldü, satır kalkar, sonra her şey eski düzeninde (izlenmeyenler başta)
    const yeni = yeniList();
    if (yeni.length) {
      const scs = yeni.filter(y => y.id).map(y => SCENARIOS.find(x => x.id === y.id)).filter(x => x && havaOk(x));
      const sec = nxRow('Yeni eklenenler', scs, null, null, ['Tamam', () => { yeniDone(yeni); sec.classList.add('gone'); setTimeout(buildHome, 260); }]);
      sec.classList.add('nx-yeni');
      const tr = sec.querySelector('.nx-track');
      yeni.filter(y => !y.id).forEach(y => tr.appendChild(yeniCard(y)));
      sec.querySelector('.nx-n').textContent = tr.children.length;
      const ok = sec.querySelector('[data-tool]'); ok.classList.add('nx-ok'); ok.setAttribute('aria-label', 'Tamam, gördüm');
      ok.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>');
      rows.appendChild(sec);
    }
    // Taktiklerim: kullanıcı taktik oluşturduysa satırların en üstünde, Taktik oluştur kartının hemen altında (kullanıcı 2026-11-24)
    if (window.SailTaktik) {
      const mine = SCENARIOS.filter(x => x.category === SailTaktik.CAT);
      const add = document.createElement('a'); add.className = 'nx-card nx-new'; add.href = 'taktik.html';
      add.innerHTML = '<span class="nx-thumb"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><b>Yeni taktik</b><small>Tekne koy, rota çiz</small>';
      if (mine.length) rows.appendChild(nxRow(SailTaktik.CAT, mine, SailTaktik.CAT, add));
      const pubs = SCENARIOS.filter(x => x.category === SailTaktik.PUBCAT);   // başkalarının herkese açtığı taktikler
      if (pubs.length) rows.appendChild(nxRow(SailTaktik.PUBCAT, pubs, SailTaktik.PUBCAT));
    }
    // hava süzgeci: yalnız en az bir senaryoda hava verisi varsa
    const hasHava = SCENARIOS.some(x => havaOf(x).length);
    if (hasHava) {
      const f = document.createElement('div'); f.className = 'nx-filter'; f.setAttribute('role', 'tablist'); f.setAttribute('aria-label', 'Hava');
      f.innerHTML = [['', 'Her hava'], ...HAVA].map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === homeHava}">${t}</button>`).join('');
      f.onclick = e => { const b = e.target.closest('button'); if (!b) return; homeHava = b.dataset.k; buildHome(); };
      rows.appendChild(f);
    } else homeHava = '';
    const sug = suggestions(12);
    if (sug.length) rows.appendChild(nxRow('Senin için', sug, null));
    // konu satırları: izlenenler sona
    const groups = CATS.filter(c => !(window.SailTaktik && (c === SailTaktik.CAT || c === SailTaktik.PUBCAT)));
    for (const c of groups) {
      const xs = SCENARIOS.filter(x => x.category === c && havaOk(x));
      if (xs.length) rows.appendChild(nxRow(c, seenLast(xs), c));
    }
    const rec = recentIds().map(id => SCENARIOS.find(x => x.id === id)).filter(x => x && !x.user);
    if (rec.length) rows.appendChild(nxRow('İzlenenler', rec, null, null, ['Sıfırla', () => { clearRecent(); buildHome(); }]));
    rows.querySelectorAll('.nx-row').forEach((r, i) => r.style.setProperty('--d', `${Math.min(i, 6) * 60}ms`));
    rows.querySelectorAll('.nx-track').forEach((t, i) => { if (keepX[i]) t.scrollLeft = keepX[i]; });   // yana kaydırma yerinde kalsın
    homeSig = homeSigOf(); homeBuilt = true;
    tabMark();
  }
  $('nxHero').addEventListener('pointerenter', () => { heroPaused = true; });
  $('nxHero').addEventListener('pointerleave', () => { heroPaused = false; });
  $('nxBack').onclick = () => { homeAll = null; homeQuery = ''; if ($('homeSearch')) $('homeSearch').value = ''; buildHome(); };
  // Kokpitteki "Taktik oluştur" düğmesinde kayıtlı taktik sayısı
  function mineSub() {
    const n = window.SailTaktik ? SCENARIOS.filter(x => x.category === SailTaktik.CAT).length : 0;
    const max = window.SailTaktik ? SailTaktik.MAX_TACTICS : Infinity;   // sahip dışında en çok 10 (kullanıcı 2026-11-27)
    if ($('mineSub')) $('mineSub').textContent = 'Tekneleri yerleştir, rotalarını çiz ve oynat.';
    if ($('mineN')) $('mineN').textContent = n ? String(n) : '';
  }
  // Taktiklerim düğmesi (kullanıcı 2026-12-16: "oluşturduğum taktikleri görebileceğim sayfa"): ana sayfanın liste görünümünde
  // yalnız kendi taktikleri; hiç yoksa liste boş kalmasın diye Taktik oluştur sayfasında Taktiklerim penceresi açılır
  if ($('btnMine')) $('btnMine').onclick = () => {
    const n = window.SailTaktik ? SCENARIOS.filter(x => x.category === SailTaktik.CAT).length : 0;
    if (!n) { location.href = 'taktik.html?liste=1'; return; }
    homeAll = SailTaktik.CAT; homeQuery = ''; if ($('homeSearch')) $('homeSearch').value = ''; buildHome(); const pg = $('homePage'); if (pg) pg.scrollTop = 0; scrollTo(0, 0);
  };
  function setHome(on) {
    if (on === homeOn) return;
    if (on) { if (dene) deneExit(); deneOffer(false); }
    homeOn = on;
    document.body.classList.toggle('home-on', on);
    if (!TEK_ID) document.body.classList.toggle('dl-on', on ? false : dlPref());
    dlLayout(); tabMark(); if (document.body.classList.contains('dl-on')) setTimeout(() => { dlLayout(); dlBuild(); }, 0);
    // sağdaki düğme grubu (Bildir, Bilgi, Ayarlar, Tam ekran, Hesap) görünen çubuğa
    const g = $('toolGroup'), bar = on ? document.querySelector('.home-top') : document.querySelector('.scn-top');
    if (g.parentElement !== bar) bar.appendChild(g);
    if (TEK_ID && !on) bar.appendChild($('btnTekClose'));          // paylaşılan bağlantıda Kapat en sağda
    if (window.SailAccess && SailAccess.closeMenu) SailAccess.closeMenu();
    if (on) {
      state.playing = false; narrStop(); updatePlayButton(); openPicker(false);
      if (state.scn) homeCat = state.scn.category;
      homeBuilt = false; buildHome(); mineSub();
    } else { seenScn = true; clearTimeout(heroTimer); if (window.SailThumbs) SailThumbs.reset(); }
    document.title = on ? 'Arvoyo Sailing' : `${state.scn ? state.scn.title + ' · ' : ''}Arvoyo Sailing`;
  }
  $('homeSearch')?.addEventListener('input', e => { homeQuery = e.target.value; e.target.parentElement.classList.toggle('has-q', !!homeQuery); if (!homeQuery.trim()) homeAll = null; buildHome(); });
  // Ana sayfaya dön: senaryoya ana sayfadan gelindiyse tarayıcı geri (geçmiş temiz kalır), değilse adresi temizle
  $('btnHome').onclick = () => {
    if (fromHome) { history.back(); return; }
    history.replaceState(null, '', location.pathname + location.search); setHome(true);
  };

  // ---------- Ayarlar (genel): görünüm anahtarları + sürüm ----------
  $('settingsBody').appendChild($('viewSettings')); $('viewSettings').hidden = false;
  $('btnGloss').addEventListener('click', () => { openSettings(false); if (window.SailGloss) SailGloss.open(); });
  $('btnRehber').addEventListener('click', () => { openSettings(false); openRehber(true); });

  // ---------- Kısayollar + "Nasıl kullanılır?" rehberi (kullanıcı 2026-11-29: "nereden nasıl ulaşıyoruz, kolay olsun") ----------
  // Ana sayfada "Uygulamada neler var?" listesindeki satırlar (#nxQuick); rehber her bölümün nerede olduğunu çocuk diliyle anlatır,
  // satıra dokunmak oraya götürür. Adres: index.html#rehber. Yeni bölüm eklenirse REHBER'e bir satır.
  function quickGo(q) {
    if (q === 'dersler') { if (!homeOn) { history.replaceState(null, '', location.pathname + location.search); setHome(true); } homeAll = CATS.find(c => !(window.SailTaktik && (c === SailTaktik.CAT || c === SailTaktik.PUBCAT))) || CATS[0]; homeQuery = ''; buildHome(); scrollTo(0, 0); const pg = $('homePage'); if (pg) pg.scrollTop = 0; }
    else if (q === 'sozluk') { if (window.SailGloss) SailGloss.open(); }
    else if (q === 'rehber') openRehber(true);
    else if (q === 'canli') $('btnLive').click();
    else if (q === 'ayarlar') openSettings(true);
    else if (q === 'hesap') { const a = $('btnAccount'); if (a) setTimeout(() => a.click(), 0); }
    else location.href = q;
  }
  $('nxQuick').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (!b || b.tagName === 'A') return; e.preventDefault(); quickGo(b.dataset.q); });
  // Alt çubuk (kâğıt tasarım 2026-12-07): Ana sayfa · Tüm dersler · Taktik · Yarış · Sözlük (yalnız simgeler; asistan yok, kullanıcı 2026-12-07).
  function tabMark() {
    const tb = $('kgTabbar'); if (!tb) return;
    const list = !!(homeAll || homeQuery.trim());
    tb.querySelectorAll('.kg-tb').forEach(b => b.classList.toggle('on', b.dataset.t === 'dersler' ? (list || document.body.classList.contains('dl-on')) : b.dataset.t === 'home' && !list));
  }
  if ($('kgTabbar')) $('kgTabbar').addEventListener('click', e => {
    const b = e.target.closest('[data-t]');
    if (b) {
      e.preventDefault();
      if (b.dataset.t === 'dersler') { dlSet(!document.body.classList.contains('dl-on')); return; }
      if (b.dataset.t === 'taktik') { tacPick(); return; }
      if (b.dataset.t === 'home') { homeAll = ''; homeQuery = ''; if ($('homeSearch')) $('homeSearch').value = ''; buildHome(); const pg = $('homePage'); if (pg) pg.scrollTop = 0; }
      else quickGo(b.dataset.t);
      tabMark();
    }
  });
  // Şimdilik gizli bölümler (kullanıcı 2026-12-26: "yarışı kaldır, geliştirdikten sonra ekleyeceğiz; sözlüğü de kaldır").
  // Kod duruyor; geri açmak için false yap (index.html alt çubuk ve #btnGloss da buna bakar).
  const GIZLI = { yaris: true, sozluk: true };
  const REHBER_TUM = [
    ['Öğren', [
      ['i-play', 'Dersleri izle', 'Parkurda bir bölüme dokun, dersler listelenir; birine dokun, oynar. Yarım kalanı ana sayfada "İzlemeye devam et" ile kaldığın yerden aç.', 'dersler'],
      ['i-boat', 'Şimdi sen dene', 'Ders bitince çıkan kartta bir tekne seç ve kendin sür. Ders açıkken ⚙ Ayarlar → Şimdi sen dene.'],
      ['i-book', 'Sözlük', 'Yazıda altı noktalı bir kelimeye dokun: kısa açıklama ve çizim. Hepsi Sözlük’te.', 'sozluk'],
      ['i-next', 'Sonraki ders', 'Ders açıkken başlığın iki yanındaki ‹ › ile öncekine ya da sonrakine geç.'],
    ]],
    ['Kur', [
      ['i-pen', 'Taktik oluştur', 'Tekneleri koy, rotayı çiz, Kaydet ve izle. Kaydettiklerin ana sayfada Taktiklerim düğmesinde.', 'taktik.html'],
    ]],
    ['Yarış', [
      ['i-boat', 'Canlı yarış', 'Arkadaşlarınla açık bir odaya katıl.', 'canli'],
      ['i-cup', 'Antrenör yarışları', 'Antrenör yarışı kurar ve kodu verir. Sporcu kodu yazar, yarışır, sıralamayı görür.', 'havuz.html'],
    ]],
    ['Ayarlar ve hesap', [
      ['i-gear', 'Ayarlar', 'Sağ üstteki ⚙: tekne sınıfı (Optimist / ILCA), sahnede neler görünsün.', 'ayarlar'],
      ['i-info', 'Hesap', 'Sağ üstteki harf: gizlilik, çıkış.', 'hesap'],
    ]],
  ];
  const REHBER = REHBER_TUM.filter(([h]) => !(GIZLI.yaris && h === 'Yarış'))
    .map(([h, rows]) => [h, rows.filter(r => !(GIZLI.sozluk && r[3] === 'sozluk'))]);
  let rehberDlg = null;
  function openRehber(open) {
    if (!rehberDlg) {
      rehberDlg = document.createElement('div'); rehberDlg.className = 'set-dlg rh-dlg hidden';
      rehberDlg.setAttribute('role', 'dialog'); rehberDlg.setAttribute('aria-modal', 'true'); rehberDlg.setAttribute('aria-label', 'Nasıl kullanılır?');
      rehberDlg.innerHTML = `<div class="set-panel acik"><div class="set-head"><h2>Nasıl kullanılır?</h2><button class="btn-round" data-x title="Kapat (Esc)" aria-label="Kapat"><svg><use href="#i-close"/></svg></button></div>
        <div class="set-body rh-body">${REHBER.map(([h, rows]) => `<div class="pop-title">${h}</div><div class="rh-list">${rows.map(([ic, t, m, go]) =>
          `<${go ? 'button type="button"' : 'div'} class="rh-row${go ? ' go' : ''}"${go ? ` data-q="${go}"` : ''}><span class="rh-ic"><svg><use href="#${ic}"/></svg></span><span class="rh-tx"><b>${t}</b><small>${m}</small></span>${go ? '<svg class="rh-chev"><use href="#i-next"/></svg>' : ''}</${go ? 'button' : 'div'}>`).join('')}</div>`).join('')}</div></div>`;
      document.body.appendChild(rehberDlg);
      rehberDlg.addEventListener('click', e => {
        if (e.target === rehberDlg || e.target.closest('[data-x]')) { openRehber(false); return; }
        const r = e.target.closest('.rh-row[data-q]'); if (!r) return;
        openRehber(false); quickGo(r.dataset.q);
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !rehberDlg.classList.contains('hidden')) openRehber(false); });
    }
    rehberDlg.classList.toggle('hidden', !open);
    if (open) rehberDlg.querySelector('.rh-body').scrollTop = 0;
    if (!open && location.hash === '#rehber') history.replaceState(null, '', location.pathname + location.search);
  }
  const rehberHash = () => { if (location.hash === '#rehber' && !TEK_ID) openRehber(true); };
  addEventListener('hashchange', rehberHash); setTimeout(rehberHash, 0);
  // Tekne sınıfı: hazır derslerde ve ana sayfa küçük resimlerinde geçerli (BoatDraw.pref). Taktiklerde taktiğin kendi sınıfı (doc.cls).
  function syncCls() {
    for (const b of $('clsSeg').children) b.setAttribute('aria-checked', String(b.dataset.c === BoatDraw.pref()));
  }
  $('clsSeg').onclick = e => {
    const b = e.target.closest('button'); if (!b || b.dataset.c === BoatDraw.pref()) return;
    BoatDraw.setPref(b.dataset.c); syncCls();
    if (state.scn) render();
    if (homeOn) buildHome(); else if (!$('picker').classList.contains('hidden')) buildPicker();
  };
  syncCls();
  // Senaryo çubuğu sade (kullanıcı 2026-11-27): üstte yalnız Geri · senaryo adı · Ayarlar.
  // (önceki/sonraki senaryo 2026-11-28'den beri yine başlığın yanında) Bilgi, Paylaş, Düzenle, Tam ekran, Velora'ya dön, Bildir, Hesap Ayarlar penceresinin başında
  // düğme olarak durur; her biri çubuktaki (gizli) asıl düğmeye basar, böylece davranış tek yerde kalır.
  const SCN_ACTS = [
    ['btnDene', () => 'Şimdi sen dene'],
    ['btnInfo', () => state.infoOpen ? 'Bilgi kartını kapat' : 'Bilgi kartı'],
    ['btnShare', () => 'Paylaş'],
    ['btnEdit', () => 'Düzenle'],
    ['btnFull', b => b.classList.contains('fs-exit') ? 'Tam ekrandan çık' : 'Tam ekran'],
    ['btnReport', () => 'Bildir'],
    ['btnAccount', () => 'Hesap'],
    // '=sozluk' (Sözlük) satırı şimdilik yok: Sözlük gizli (kullanıcı 2026-12-26), geri gelince ['=sozluk', () => 'Sözlük', 'i-book'] eklenir.
    ['=rehber', () => 'Nasıl kullanılır?', 'i-help'],
    ['=sil', () => 'Taktiği sil', 'i-trash'],       // yalnız kendi taktiğinde (kullanıcı 2026-12-17)
    ['=kopya', () => 'Taktik olarak düzenle', 'i-pen'],   // yalnız hazır derste: kopyası Taktik oluştur'da açılır (kullanıcı 2026-12-17)
  ];
  // Hazır senaryoyu taktiğe kopyala (kullanıcı 2026-12-17: "istediğim senaryoyu taktik tarafına taşıyıp kendi taktiğim olarak düzenleyebileyim").
  // Oynatıcıdaki yollar (filo dahil) SailTaktik.fromScenario ile rotaya çevrilir, taktik.html?t=… kopya olarak açar;
  // kişi bir şey değiştirince kendiliğinden Taktiklerim'e kaydedilir (taktik.js touched).
  function copyToTactic() {
    const scn = state.scn; if (!scn || scn.user || !window.SailTaktik) return;
    if (dene) deneExit();
    let d = null;
    try {
      d = SailTaktik.fromScenario(scn, {
        tracks: state.boats.map(b => b.track),
        extras: state.extras.filter(b => b.track).map(b => ({ track: b.track, name: 'Filo', color: '#b8c7d6' }))
      });
    } catch (e) { d = null; }
    if (!d) return;
    try { if (window.SailTrack) SailTrack.log('taktik_kopya', { id: scn.id }); } catch (e) { /* yok */ }
    location.href = 'taktik.html?kopya=1&t=' + SailTaktik.encode(d);
  }
  // kendi taktiğini sil (Taktiklerim): kartta ve Ayarlar'da iki dokunuşla; sonra listeler yenilenir
  const ownTactic = x => !!(x && window.SailTaktik && x.category === SailTaktik.CAT && x.doc && SailTaktik.get && SailTaktik.get(x.doc.id));
  // Silme onayı ortada pencere (kullanıcı 2026-12-17: "ortada model olarak göster"): Vazgeç / Sil
  function confirmDel(x, done) {
    let d = $('delDlg');
    if (!d) {
      d = document.createElement('div'); d.id = 'delDlg'; d.className = 'set-dlg del-dlg hidden'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
      d.innerHTML = `<div class="set-panel acik"><div class="set-head"><h2>Taktiği sil</h2><button class="btn-round" data-a="no" title="Kapat" aria-label="Kapat"><svg><use href="#i-close"/></svg></button></div>
        <div class="set-body"><p class="del-p"></p><div class="del-a"><button class="tb" data-a="no">Vazgeç</button><button class="tb del-ok" data-a="yes"><svg><use href="#i-trash"/></svg>Sil</button></div></div></div>`;
      document.body.appendChild(d);
    }
    d.querySelector('.del-p').innerHTML = `<b>${esc(splitTitle(x.title)[1] || x.title || 'Adsız taktik')}</b> Taktiklerim’den kalıcı olarak silinsin mi? Bu geri alınamaz.`;
    d.onclick = e => {
      const a = e.target.closest('[data-a]'); if (!a && e.target !== d) return;
      d.classList.add('hidden');
      if (a && a.dataset.a === 'yes') { deleteTactic(x); if (done) done(); }
    };
    d.classList.remove('hidden');
  }
  // kendi taktiğinin kartına / satırına ⋯ düğmesi (kullanıcı 2026-12-17: "sil düğmesi boşta duruyor, ayarlar düğmesinden açılsın"):
  // dokununca küçük menü: Düzenle · Sil (onay sorar)
  function addDel(c, x) {
    if (!ownTactic(x)) return;
    const del = document.createElement('span'); del.className = 'nx-del nx-dots'; del.setAttribute('role', 'button'); del.tabIndex = 0;
    del.title = 'Taktik ayarları'; del.setAttribute('aria-label', 'Taktik ayarları'); del.setAttribute('aria-haspopup', 'menu');
    del.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>';
    const go = e => { e.stopPropagation(); e.preventDefault(); tacMenu(del, x); };
    del.addEventListener('click', go); del.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); });
    c.appendChild(del); c.classList.add('nx-own');
  }
  function tacMenu(btn, x) {
    let m = document.getElementById('tacMenu');
    if (!m) {
      m = document.createElement('div'); m.id = 'tacMenu'; m.className = 'tac-menu hidden'; m.setAttribute('role', 'menu');
      m.innerHTML = '<a role="menuitem" data-a="edit"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>Düzenle</a>'
        + '<button type="button" role="menuitem" data-a="del"><svg><use href="#i-trash"/></svg>Sil</button>';
      document.body.appendChild(m);
      const close = () => m.classList.add('hidden');
      document.addEventListener('click', e => { if (!m.contains(e.target)) close(); }, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      addEventListener('scroll', close, true); addEventListener('resize', close);
    }
    m._x = x;
    m.querySelector('[data-a="edit"]').href = 'taktik.html?id=' + encodeURIComponent(x.doc.id);
    m.querySelector('[data-a="del"]').onclick = e => { e.stopPropagation(); m.classList.add('hidden'); confirmDel(m._x); };
    m.classList.remove('hidden');
    const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    m.style.top = (r.bottom + h + 8 > innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px';
  }
  function deleteTactic(x) {
    SailTaktik.remove(x.doc.id);
    try { if (window.SailTrack) SailTrack.log('taktik_sil', { yer: homeOn ? 'liste' : 'oynatici' }); } catch (e) { /* yok */ }
    document.dispatchEvent(new CustomEvent('sail-userdata', { detail: { kind: 'tactics' } }));
  }
  function buildScnActs() {
    // ana sayfada da Ayarlar'ın başında Bildir (yalnız sahip; 2026-12-07 üst çubuktan buraya taşındı)
    const owner = document.documentElement.dataset.role === 'sahip';
    const box = $('scnActs'), on = !TEK_ID && (!homeOn || owner);
    box.hidden = !on; box.innerHTML = '';
    if (!on) return;
    const grid = document.createElement('div'); grid.className = 'scn-acts-grid';
    for (const [id, lbl, ico] of (homeOn ? SCN_ACTS.filter(a => a[0] === 'btnReport') : SCN_ACTS)) {
      if (id === '=sil') {
        if (!ownTactic(state.scn)) continue;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'scn-act scn-act-del';
        b.innerHTML = `<svg><use href="#${ico}"/></svg><span>${lbl()}</span>`;
        b.onclick = e => {
          e.stopPropagation();
          const x = state.scn; openSettings(false);
          confirmDel(x, () => { if (!homeOn) { history.replaceState(null, '', location.pathname + location.search); setHome(true); } });
        };
        grid.appendChild(b); continue;
      }
      if (id === '=kopya' && (!state.scn || state.scn.user || !window.SailTaktik)) continue;
      if (id === '=kopya') {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'scn-act';
        b.innerHTML = `<svg><use href="#${ico}"/></svg><span>${lbl()}</span>`;
        b.onclick = e => { e.stopPropagation(); openSettings(false); copyToTactic(); };
        grid.appendChild(b); continue;
      }
      if (id[0] === '=') {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'scn-act';
        b.innerHTML = `<svg><use href="#${ico}"/></svg><span>${lbl()}</span>`;
        b.onclick = e => { e.stopPropagation(); openSettings(false); setTimeout(() => quickGo(id.slice(1)), 0); };
        grid.appendChild(b); continue;
      }
      const o = $(id);
      if (!o || o.hidden || o.classList.contains('hidden') || o.style.display === 'none') continue;
      if (id === 'btnReport' && document.documentElement.dataset.role !== 'sahip') continue;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'scn-act'; b.disabled = !!o.disabled;
      if (id === 'btnInfo' && state.infoOpen) b.classList.add('on');
      const ic = o.querySelector('svg');
      const ini = id === 'btnAccount' ? o.querySelector('#accLbl')?.textContent : '';
      if (ini) b.innerHTML = `<span class="scn-act-ini" data-role="${o.dataset.role || ''}">${ini}</span>`;
      if (ic && !b.innerHTML) b.appendChild(ic.cloneNode(true));
      b.insertAdjacentHTML('beforeend', `<span>${lbl(o)}</span>`);
      b.onclick = e => { e.stopPropagation(); openSettings(false); setTimeout(() => o.click(), 0); };
      grid.appendChild(b);
    }
    box.appendChild(grid);
  }
  function openSettings(open) {
    if (open) {
      buildScnActs();
      // ana sayfa = genel ayarlar; senaryo = yalnız o sahnenin ayarları (kullanıcı 2026-12-16)
      const gen = !!homeOn;
      $('setGen').hidden = !gen; $('setScn').hidden = gen;
      $('setTitle').textContent = gen ? 'Genel ayarlar' : 'Senaryo ayarları';
      exitRow(); $('setExit').hidden = $('setExit').hidden || !gen;
    }
    $('settingsDlg').classList.toggle('hidden', !open);
    if (open && window.SailAccess && SailAccess.closeMenu) SailAccess.closeMenu();
  }
  $('btnSettings').onclick = e => { e.stopPropagation(); openSettings(true); };
  // ana sayfada ayrı ⚙ düğmesi ve geri düğmesi yok (kullanıcı 2026-12-16): Genel ayarlar hesap menüsünden açılır, çıkış Ayarlar'ın içinde
  if (window.SailAccess) SailAccess.settings = () => homeOn ? () => openSettings(true) : null;
  function exitRow() {
    const r = $('setExit'); if (!r) return;
    const emb = document.documentElement.classList.contains('is-embedded');
    const signed = window.SailAccess && SailAccess.role() !== 'misafir';
    r.hidden = !emb && !signed;
    // çıkış hep aynı yoldan (SailAccess.logout): Velora'dan gelindiyse Velora'ya, yoksa giriş ekranına döner (kullanıcı 2026-12-17)
    const back = window.SailAccess && SailAccess.fromVelora && SailAccess.fromVelora();
    $('btnExit').querySelector('span').textContent = 'Çıkış yap';
    $('btnExit').querySelector('small').textContent = back ? "Arvoyo'ya dönersin" : 'Giriş ekranına dönersin';
  }
  $('btnExit').onclick = () => {
    openSettings(false);
    if (window.SailAccess && SailAccess.logout) SailAccess.logout();
    else if (document.documentElement.classList.contains('is-embedded')) {
      try { window.parent.postMessage({ type: 'velora-sailing', event: 'close' }, '*'); } catch (err) { /* yok */ }
    }
  };
  $('btnSettingsClose').onclick = () => openSettings(false);
  $('settingsDlg').addEventListener('click', e => { if (e.target === $('settingsDlg')) openSettings(false); });

  // ---------- Önceki / sonraki senaryo: seçicideki sıra (kategori sekmesi → konu başlığı → kart) ----------
  // kilitli (misafire kapalı) senaryolar atlanır; ilk ve son senaryoda ilgili ok pasif
  function scnOrder() {
    const out = [];
    for (const c of CATS) {
      const items = SCENARIOS.filter(x => x.category === c), groups = [];
      for (const x of items) { const k = x.topic || 'Genel'; if (!groups.includes(k)) groups.push(k); }
      for (const g of groups) out.push(...items.filter(x => (x.topic || 'Genel') === g));
    }
    return out.filter(x => !lockedScn(x));
  }
  function scnNeighbor(dir) {
    const order = scnOrder(), i = order.indexOf(state.scn);
    return i < 0 ? null : order[i + dir] || null;
  }
  function updateScnNav() {
    for (const [id, dir, lbl] of [['btnScnPrev', -1, 'Önceki ders'], ['btnScnNext', 1, 'Sonraki ders']]) {
      const n = state.scn && scnNeighbor(dir), b = $(id);
      b.disabled = !n; b.title = n ? `${lbl}: ${n.title}${n.category !== state.scn.category ? ' (' + n.category + ')' : ''}` : lbl;
    }
  }
  function goScn(dir) { if (TEK_ID) return; const n = scnNeighbor(dir); if (n) goHash(n.id); }
  // Senaryo açıkken başka senaryoya geçiş geçmişe yeni kayıt eklemez (kullanıcı 2026-11-28): Geri tek dokunuşla ana sayfaya döner
  function goHash(id) {
    if (homeOn || TEK_ID) { location.hash = id; return; }
    history.replaceState(null, '', '#' + id); window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  $('btnScnPrev').onclick = () => goScn(-1);
  $('btnScnNext').onclick = () => goScn(1);
  $('pickerSearch').addEventListener('input', e => { query = e.target.value; buildPicker(); });
  $('btnScenarios').onclick = () => { if (!TEK_ID) openPicker(true); };
  $('btnPickerClose').onclick = () => openPicker(false);
  $('picker').addEventListener('click', e => { if (e.target === $('picker')) openPicker(false); });

  // ---------- Tekne ekle denetimlerinin yeri: telefonda popover, geniş ekranda alt çubuk ----------
  function placeAddControls() {
    const menu = $('addMenu'), row = $('addRow');
    const nodes = ['selSide', 'selTack', 'btnAdd', 'btnRemove'].map($);
    if (phoneMq.matches) {
      const rows = menu.querySelectorAll('.row'); if (!rows.length) return;
      rows[0].append(nodes[0], nodes[1]); rows[1].append(nodes[2], nodes[3]);
    } else {
      if (!row.querySelector('.lbl')) { const l = document.createElement('span'); l.className = 'lbl'; l.textContent = 'Tekne ekle'; row.appendChild(l); }
      row.append(...nodes); menu.classList.add('hidden');
    }
  }
  phoneMq.addEventListener('change', placeAddControls);
  placeAddControls();
  // Tekne ekle/çıkar şimdilik kapalı (karar: NOTLAR.md); kalabalık senaryo tanımından gelir
  ['addRow', 'addMenu', 'btnAddMenu'].forEach(id => $(id).style.display = 'none');
  $('btnAddMenu').onclick = () => $('addMenu').classList.toggle('hidden');
  // telefonda alttan çekmece: tutamağa ya da başlığa dokun → daralt/genişlet; aşağı/yukarı kaydır → aynısı
  function setCollapsed(c) { $('infoCard').classList.toggle('collapsed', c); setInfoOpen(state.infoOpen); }
  $('btnCollapse').onclick = () => setCollapsed(!$('infoCard').classList.contains('collapsed'));
  $('infoCard').addEventListener('click', e => { if (phoneMq.matches && e.target.closest('.step-meta, .step-title')) setCollapsed(!$('infoCard').classList.contains('collapsed')); });
  let swipeY = null;
  $('infoHead').addEventListener('touchstart', e => { swipeY = e.touches[0].clientY; }, { passive: true });
  $('infoHead').addEventListener('touchend', e => {
    if (swipeY == null || !phoneMq.matches) return;
    const dy = e.changedTouches[0].clientY - swipeY; swipeY = null;
    if (dy > 30) setCollapsed(true); else if (dy < -30) setCollapsed(false);
  }, { passive: true });
  $('chkZoom').checked = camOn();
  phoneMq.addEventListener('change', () => { if (state.zoom == null) $('chkZoom').checked = camOn(); });

  if (window.SailRigView) SailRigView.mount($('rigPanel'));
  const fromHash = () => {
    if (TEK) return TEK;
    const s = SCENARIOS.find(s => s.id === location.hash.slice(1)) || SCENARIOS[0];
    if (lockedScn(s)) { scnKilit(s); return state.scn || SCENARIOS.find(x => !lockedScn(x)); }
    return s;
  };
  const hasScn = () => SCENARIOS.some(s => s.id === location.hash.slice(1));
  window.addEventListener('hashchange', () => {
    if (TEK_ID) { history.replaceState(null, '', location.pathname + location.search); return; }   // başka senaryoya geçilmez
    if (!hasScn()) { fromHome = false; setHome(true); return; }
    if (homeOn && lockedScn(SCENARIOS.find(s => s.id === location.hash.slice(1)))) {
      scnKilit(SCENARIOS.find(s => s.id === location.hash.slice(1))); history.replaceState(null, '', location.pathname + location.search); return;
    }
    const s = fromHash(); if (s !== state.scn) loadScenario(s);
    if (homeOn) { fromHome = true; setHome(false); }
  });
  // giriş/kayıt sonrası (ve paket hakları gelince) kilitler değişir: seçici açıksa yenile, adresteki kilitli senaryoyu aç
  const kilitYenile = () => {
    if (!$('picker').classList.contains('hidden')) buildPicker();
    if (homeOn) buildHome();
    updateScnNav();
    const s = SCENARIOS.find(s => s.id === location.hash.slice(1));
    if (s && s !== state.scn && !lockedScn(s)) loadScenario(s);
  };
  document.addEventListener('sail-access', kilitYenile);
  document.addEventListener('sail-hak', kilitYenile);
  // Taktiklerim hesaba bağlı (js/user-data.js): hesap değişince ya da buluttan yeni taktik gelince listeler yenilenir
  document.addEventListener('sail-userdata', e => {
    if (e.detail.kind !== 'tactics' || !window.SailTaktik || TEK_ID) return;
    SailTaktik.reinject(SCENARIOS);
    const has = SCENARIOS.some(x => x.category === SailTaktik.CAT), i = CATS.indexOf(SailTaktik.CAT);
    if (has && i < 0) CATS.push(SailTaktik.CAT); else if (!has && i >= 0) CATS.splice(i, 1);
    if (state.scn && state.scn.user && !SCENARIOS.includes(state.scn)) {
      const s = SCENARIOS.find(x => x.id === state.scn.id);
      if (s) loadScenario(s); else if (!homeOn) { history.replaceState(null, '', location.pathname + location.search); setHome(true); }
    }
    if (!$('picker').classList.contains('hidden')) buildPicker();
    if (homeOn) { buildHome(); mineSub(); }
  });
  // Herkesin taktikleri (kullanıcı 2026-11-28): giriş yapınca buluttan yüklenir, ana sayfada Taktiklerim'in altında satır
  let pubLoading = false;
  async function loadPublic() {
    const T = window.SailTaktik;
    if (!T || !T.pub || TEK_ID || pubLoading || !T.pub.ready()) return;
    pubLoading = true;
    try {
      const items = await T.pub.list(60);
      T.pub.inject(SCENARIOS, items, window.SailUserData && SailUserData.uid());
      const has = SCENARIOS.some(x => x.category === T.PUBCAT), i = CATS.indexOf(T.PUBCAT);
      if (has && i < 0) CATS.push(T.PUBCAT); else if (!has && i >= 0) CATS.splice(i, 1);
      const want = location.hash.slice(1);
      if (want.startsWith('p-') && (!state.scn || state.scn.id !== want)) { const sc = SCENARIOS.find(x => x.id === want); if (sc) { loadScenario(sc); if (homeOn) { fromHome = true; setHome(false); } } }
      if (!$('picker').classList.contains('hidden')) buildPicker();
      if (homeOn) buildHome();
    } catch (e) { /* kural yayında değil ya da bağlantı yok: satır görünmez */ }
    pubLoading = false;
  }
  document.addEventListener('sail-access', () => setTimeout(loadPublic, 1500));
  document.addEventListener('velora-ready', () => { if (window.VeloraAuth.onUser) VeloraAuth.onUser(() => setTimeout(loadPublic, 800)); });
  const ds = document.body.dataset;
  $('versionLabel').textContent = ds.version ? `Sürüm ${ds.ver || ds.version} · ${ds.version} · ${ds.built}` : 'Geliştirme sürümü';
  // Bildirim gönder (report.js): hangi senaryo, hangi an
  if (window.SailReport) SailReport.source('senaryo', () => ({
    ozet: `senaryo ${state.scn ? state.scn.id : '-'} · ${state.t.toFixed(1)} / ${state.scn ? state.scn.duration : '-'} sn · ${state.playing ? 'oynuyor' : 'duruyor'} · hız ${state.speed}×`,
    id: state.scn && state.scn.id, t: state.t, playing: state.playing, speed: state.speed, follow: state.follow, stepIdx: state.stepIdx,
    infoOpen: state.infoOpen, show: { ...state.show }, extras: state.extras.length, zoom: state.zoom
  }));
  // ---------- Paylaş: bu senaryonun tek ekran bağlantısı (açan yalnız bu senaryoyu görür, giriş gerekmez) ----------
  const shareUrl = scn => new URL('./?izle=' + encodeURIComponent(scn.id), location.href).href;
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'acc-toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.classList.add('out'), 2400); setTimeout(() => t.remove(), 2900);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* eski yol */ }
    const a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;left:0;top:0';
    document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* yok */ } a.remove(); return ok;
  }
  $('btnShare').onclick = async () => {
    const scn = state.scn; if (!scn || scn.user) return;
    const url = shareUrl(scn), title = `${scn.title} · Arvoyo Sailing`;
    if (window.SailTrack) try { SailTrack.log('scenario_share', { id: scn.id }); } catch (e) { /* yok */ }
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    toast(await copyText(url) ? 'Bağlantı kopyalandı. Açan kişi yalnız bu senaryoyu görür.' : url);
  };
  // Kapat: Velora içinde Velora'ya döner; tarayıcıda sekmeyi kapatmayı dener, olmazsa "kapandı" ekranı (geri yolu yok)
  $('btnTekClose').onclick = () => {
    state.playing = false; narrStop(); updatePlayButton();
    if (PREV) { try { window.parent.postMessage({ type: 'taktik-onizle', event: 'close' }, location.origin); } catch (e) { /* yok */ } return; }
    if (document.documentElement.classList.contains('is-embedded')) {
      try { window.parent.postMessage({ type: 'velora-sailing', event: 'close' }, '*'); } catch (e) { /* yok */ }
      return;
    }
    try { window.close(); } catch (e) { /* yok */ }
    setTimeout(() => {
      if (document.getElementById('tekDone')) return;
      const d = document.createElement('div'); d.id = 'tekDone'; d.className = 'tek-done';
      d.innerHTML = `<div class="tek-done-card"><svg class="tek-done-logo"><use href="#i-logo"/></svg>
        <h2>Senaryo kapandı</h2><p>Bu sekmeyi kapatabilirsin.</p>
        <button class="tb primary" id="tekAgain">Tekrar izle</button></div>`;
      document.body.appendChild(d);
      d.querySelector('#tekAgain').onclick = () => { d.remove(); state.t = 0; state.stepIdx = 0; showStep(0, false); render(); };
    }, 250);
  };
  if (PREV) {
    // taktik.html → { type: 'taktik-onizle', doc } : taktiği derle, baştan oynat · { event: 'stop' } : durdur
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      const m = e.data || {}; if (m.type !== 'taktik-onizle') return;
      if (m.event === 'stop') { state.playing = false; narrStop(); quizHide(); updatePlayButton(); return; }
      if (!m.doc || !window.SailTaktik) return;
      try { TEK = SailTaktik.compile(m.doc, { id: 'onizle', code: 'Ön izleme' }); } catch (err) { return; }
      setInfoOpen(true); loadScenario(TEK);
      if (!state.playing) togglePlay();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') $('btnTekClose').click(); });
  }
  if (TEK_ID) {
    document.body.classList.add('tek-on');
    if (window.SailTrack) try { SailTrack.log('scenario_link', { id: TEK_ID, ok: !!TEK }); } catch (e) { /* yok */ }
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (!TEK && !PREV) {                                          // yanlış / eski bağlantı: yalnız bilgi + Kapat
      document.body.classList.add('tek-bad');
      const d = document.createElement('div'); d.className = 'tek-done';
      d.innerHTML = '<div class="tek-done-card"><svg class="tek-done-logo"><use href="#i-logo"/></svg><h2>Senaryo bulunamadı</h2><p>Bağlantı eski ya da eksik olabilir. Gönderen kişiden yeni bağlantı iste.</p></div>';
      document.body.appendChild(d);
    }
  }

  fitViewBox(); loadScenario(fromHash()); setInfoOpen(true);
  setHome(TEK_ID ? false : !hasScn());
  // Bağlantıyla doğrudan açılan senaryo (kullanıcı 2026-12-03, Velora English yüklemesi gibi): açılış ekranı bu senaryonun
  // seslerini indirir (dalga dolar); ekran açılınca tarayıcı izin veriyorsa ders hemen oynar ve ilk adım okunur.
  if (!PREV && (TEK || hasScn()) && state.scn && state.scn.id === (TEK ? TEK.id : location.hash.slice(1)) && narrActive()) {
    const scn = state.scn;
    SailNarr.preload(scn.steps.map(s => SailNarr.speechText(s.title, s.text)));
    VeloraBoot.done(() => SailNarr.canAutoplay().then(ok => {
      // giriş ekranı açıksa oynamaz (ders arkada konuşmasın)
      if (ok && state.scn === scn && !state.playing && !homeOn && state.t === 0 && !document.documentElement.classList.contains('gate-open')) togglePlay();
    }));
  }
  requestAnimationFrame(ts => { state.lastTs = ts; requestAnimationFrame(tick); });
  if (PREV) try { window.parent.postMessage({ type: 'taktik-onizle', event: 'ready' }, location.origin); } catch (e) { /* yok */ }
})();
