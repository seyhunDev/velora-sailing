// Uygulama kabuğu: siteyi web sayfası değil uygulama gibi davrandırır. Her sayfada ilk betik.
// - Sayfa yukarı/aşağı esnemez, kaymaz, iki parmakla büyümez (yalnız kendi kaydırma alanları kayar).
// - Telefonda yatay zorunlu yalnız <html data-yatay> olan sayfada (simülatör): dikey tutulunca "telefonu çevir" ekranı.
//   Ana sayfa ve diğer sayfalar telefonda dikey de açılır (kullanıcı 2026-11-22). iPad'de iki yön de serbest.
// - Ana ekrana eklenince (standalone) tarayıcı çubukları olmadan tam ekran açılır.
// Sınıflar (<html>): is-phone · is-tablet · is-touch · is-standalone · is-embedded · is-portrait / is-landscape
(function () {
  const H = document.documentElement;
  const mq = q => window.matchMedia(q).matches;
  const touch = mq('(pointer: coarse)') || navigator.maxTouchPoints > 1;
  // Telefon = dokunmatik ve ekranın kısa kenarı < 600 CSS px (iPad mini 744, en küçük tablet ~600).
  const short = Math.min(screen.width, screen.height);
  const phone = touch && short < 600;
  const tablet = touch && !phone;
  const standalone = mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)') || navigator.standalone === true;
  H.classList.toggle('is-touch', touch);
  H.classList.toggle('is-phone', phone);
  H.classList.toggle('is-tablet', tablet);
  // Velora uygulamasının içinde (sesliasistan /sailing sayfası, çerçeve): tarayıcı çubuğu yok, tam ekran sorulmaz,
  // üst çubukta "Velora'ya dön" düğmesi çıkar (fullscreen.js). Çerçeve dışında (doğrudan site) hiçbir şey değişmez.
  let embedded = false;
  try { embedded = window.self !== window.top; } catch (e) { embedded = true; }
  H.classList.toggle('is-embedded', embedded);
  // Velora çerçevesi ekranın tamamını kaplar (kullanıcı 2026-12-17: "üst ve alt kesiliyor, açık renk kalıyor; renk yukarıdan
  // aşağı insin"): çentik/ana ekran çubuğu paylarını Velora gönderir ({type:'velora-sailing', event:'insets', t,b,l,r}),
  // o şeritleri kendi zeminimiz doldurur. Sayfadan sayfaya geçişte sessionStorage'dan okunur. Eski Velora göndermez: pay 0 kalır.
  if (embedded) {
    const setIn = v => {
      if (!v) return;
      for (const [k, n] of [['t', '--sat'], ['b', '--sab'], ['l', '--sal'], ['r', '--sar']]) H.style.setProperty(n, Math.max(0, Math.min(80, +v[k] || 0)) + 'px');
    };
    try { setIn(JSON.parse(sessionStorage.getItem('velora.insets') || 'null')); } catch (e) { /* yok */ }
    addEventListener('message', e => {
      const d = e.data;
      if (e.source !== window.parent || !d || d.type !== 'velora-sailing' || d.event !== 'insets') return;
      const v = { t: d.t, b: d.b, l: d.l, r: d.r };
      setIn(v);
      try { sessionStorage.setItem('velora.insets', JSON.stringify(v)); } catch (x) { /* yok */ }
    });
  }
  // Paylaşılan tek senaryo bağlantısı (index.html?izle=ID): yalnız o senaryo + Kapat; giriş ekranı, ana sayfa,
  // önceki/sonraki ve diğer düğmeler yok (app.js, access.js, style.css → html.tek)
  // ?izle=onizle: Taktik oluştur'un içindeki ön izleme oynatıcısı (html.tek.onizle; ziyaret kaydı tutulmaz, track.js)
  try { const iz = new URLSearchParams(location.search).get('izle'); if (iz) H.classList.add('tek'); if (iz === 'onizle') H.classList.add('onizle'); } catch (e) { /* yok */ }
  H.classList.toggle('is-standalone', !!standalone || embedded);
  // Ziyaret kayıtları gibi uzun sayfalar kendi içinde kaysın diye kabuk istisnası: <body data-shell="page">
  const isPage = () => document.body && document.body.dataset.shell === 'page';

  // Yatay telefonda çentik / Dynamic Island hangi yanda? (iOS iki yana da aynı güvenli alan payını verir;
  // yalnız kamera tarafında tam pay, öbür yanda yuvarlak köşe kadar pay bırakırız → ekran soldan sağa dolar)
  function notchSide() {
    let a = typeof window.orientation === 'number' ? window.orientation : (screen.orientation ? screen.orientation.angle : 0);
    a = ((a % 360) + 360) % 360;
    H.classList.toggle('notch-l', a === 90);
    H.classList.toggle('notch-r', a === 270);
  }
  function orient() {
    const portrait = innerHeight > innerWidth;
    notchSide();
    H.classList.toggle('is-portrait', portrait);
    H.classList.toggle('is-landscape', !portrait);
    H.style.setProperty('--app-h', innerHeight + 'px');
  }
  orient();
  addEventListener('resize', orient);
  addEventListener('orientationchange', () => setTimeout(orient, 120));

  // Telefonda dikey (yalnız data-yatay sayfada): tam ekran uyarı (uygulama arkada çalışmaya devam eder, döndürünce kaldığı yerden)
  if (phone && H.hasAttribute("data-yatay")) {
    const build = () => {
      if (document.getElementById('rotateGate')) return;
      const d = document.createElement('div');
      d.id = 'rotateGate'; d.className = 'rotate-gate'; d.setAttribute('role', 'alert');
      // ✕ ve "Ana sayfaya dön": kullanıcı yan çevirmek istemeyebilir (2026-11-29); Velora çerçevesinde de Sailing ana sayfasına döner
      d.innerHTML = `<a class="rg-x" href="./" aria-label="Kapat, ana sayfaya dön" title="Ana sayfaya dön"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></a>
      <div class="rg-in">
        <svg class="rg-phone" viewBox="0 0 120 120" aria-hidden="true">
          <g class="rg-dev"><rect x="38" y="16" width="44" height="88" rx="9" fill="none" stroke="currentColor" stroke-width="5"/>
          <rect x="54" y="23" width="12" height="3" rx="1.5" fill="currentColor"/></g>
          <path class="rg-arrow" d="M96 40a40 40 0 0 1 4 34" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
          <path class="rg-arrow" d="m92 70 8 6 4-10" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <b>Telefonu yan çevir</b>
        <span>Simülatör telefonda yatay ekranda kullanılır. Parkur ve kumanda yan çevrilince tam sığar.</span>
        <a class="rg-home" href="./">Ana sayfaya dön</a>
      </div>`;
      document.body.appendChild(d);
    };
    document.body ? build() : document.addEventListener('DOMContentLoaded', build);
    // Android'de tam ekrandayken yönü kilitle (iOS desteklemez; sessizce geç)
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    });
  }

  // iOS Safari: iki parmakla sayfa büyütmesini kapat (sahnenin kendi yakınlaştırması pointer olaylarıyla çalışır)
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));

  // Sayfa esnemesini kapat: dokunuş kaydırılabilir bir alanın içinde başlamadıysa sayfa hiç kaymaz.
  // (overscroll-behavior: none CSS'te de var; eski iOS sürümleri için bu bekçi.)
  const canScroll = (el, dy, dx) => {
    for (; el && el !== document.body && el !== H; el = el.parentElement) {
      if (el.matches && el.matches('input, textarea, select, [contenteditable], [data-touch]')) return true;
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        if (dy === 0) return true;
        const top = el.scrollTop <= 0, bot = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        if ((dy > 0 && !top) || (dy < 0 && !bot)) return true;
      }
      if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
        if (dx === 0) return true;
        const l = el.scrollLeft <= 0, r = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
        if ((dx > 0 && !l) || (dx < 0 && !r)) return true;
      }
    }
    return false;
  };
  let sx = 0, sy = 0;
  document.addEventListener('touchstart', e => { if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (isPage() || !e.cancelable) return;
    if (e.touches.length > 1) { e.preventDefault(); return; }           // iki parmak: sayfa büyümesin
    const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    // Düğmeye dokunurken parmak birkaç piksel kayar: iOS Safari'de bu küçük kaymayı engellemek dokunuşun
    // "tıklama" olmasını da engeller (ör. oynat düğmesi çalışmaz). Küçük kaymaya dokunma, sayfa zaten sabit.
    if (ax < 12 && ay < 12) return;
    if (!canScroll(e.target, ay >= ax ? dy : 0, ax > ay ? dx : 0)) e.preventDefault();
  }, { passive: false });

  // Klavye kapanınca sayfayı yerine koy (kullanıcı 2026-12-07, Bildirim penceresi): iOS yazı alanına odaklanınca kabuğu
  // klavyenin üstüne kaydırır; kabuk kaymadığı için kapanınca geri gelmez, üst çubuk yukarıda "takılı" kalır, altta da
  // sayfanın zemini (farklı renk) görünür. Odak bir yazı alanından çıkınca ve klavye kapanınca kaydırma sıfırlanır.
  const unshift = () => {
    if (isPage()) return;
    const se = document.scrollingElement || H;
    if (window.scrollX || window.scrollY || se.scrollTop || se.scrollLeft || (document.body && document.body.scrollTop)) {
      window.scrollTo(0, 0); se.scrollTop = 0; se.scrollLeft = 0; if (document.body) document.body.scrollTop = 0;
    }
  };
  const isField = el => !!el && el.matches && el.matches('input, textarea, select, [contenteditable]');
  document.addEventListener('focusout', e => {
    if (!isField(e.target)) return;
    setTimeout(() => { if (!isField(document.activeElement)) unshift(); }, 80);
  });
  if (window.visualViewport) {
    let vh = visualViewport.height;
    visualViewport.addEventListener('resize', () => {
      const grew = visualViewport.height > vh + 80; vh = visualViewport.height;
      if (grew && !isField(document.activeElement)) setTimeout(unshift, 60);
    });
  }
  addEventListener('pageshow', () => setTimeout(unshift, 0));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(unshift, 0); });
  window.AppShell = Object.assign(window.AppShell || {}, { unshift });

  // Uzun basınca çıkan bağlam menüsü / görsel kaydet balonu sahnede ve düğmelerde çıkmasın
  document.addEventListener('contextmenu', e => {
    if (!touch || isPage()) return;
    if (!e.target.closest('input, textarea, [contenteditable]')) e.preventDefault();
  });


  // KÂĞIT tasarım (kullanıcı 2026-12-07): sahne çizimlerindeki koyu deniz renklerini kâğıda çevirir. Koyu kalan tek sayfa
  // simülatör (<html data-koyu>). SVG çizen el() yardımcıları (app.js, taktik.js, thumbs.js) her öğeyi SailPaper.fix'ten geçirir:
  // yeşil/mavi → #2f6f5e, kırmızı → #c2473f, sarı/mor → soluk #8a877e, turuncu (şamandıra) → koyu yazı rengi,
  // beyaz yazı/çizgi → koyu, koyu yarı saydam kutu → kâğıt, yazı çevresi (paint-order) → kâğıt.
  const SailPaper = (() => {
    const on = !H.hasAttribute('data-koyu') || H.classList.contains('canli');   // canlı yarış (sim.html, html.canli) kâğıt çizer
    const memo = new Map();
    const parse = v => {
      let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
      if (m) { let h = m[1]; if (h.length === 3) h = h.replace(/./g, c => c + c); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]; }
      m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(v);
      if (m) return [+m[1], +m[2], +m[3], m[4] == null ? 1 : +m[4]];
      if (v === 'white') return [255, 255, 255, 1];
      return null;
    };
    const rgba = (hex, a) => a >= 0.999 ? hex : `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${+a.toFixed(3)})`;
    function color(v, kind) {          // kind: 'text' | 'shape' | 'line' | 'halo'
      const key = v + '|' + kind;
      if (memo.has(key)) return memo.get(key);
      const c = parse(String(v).trim());
      let out = v;
      if (c) {
        const [r, g, b, a] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 510, s = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255) || 1);
        let h = 0;
        if (mx !== mn) { const d = mx - mn; h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
        if (kind === 'halo') out = '#f4f3ef';
        else if (s < 0.22 || l > 0.93 || l < 0.3) {
          if (l > 0.6) out = kind === 'text' ? (a > 0.8 ? '#26262a' : '#8a877e') : kind === 'line' ? (a > 0.5 ? '#26262a' : rgba('#26262a', a * 0.6)) : (a > 0.8 ? '#f4f3ef' : rgba('#26262a', a * 0.35));
          else if (l < 0.25) out = kind === 'shape' ? (a < 0.999 && a > 0.55 ? rgba('#f4f3ef', 0.94) : a < 0.999 ? rgba('#26262a', a * 0.28) : v) : kind === 'text' ? '#26262a' : rgba('#26262a', Math.max(a, 0.5));
          else out = rgba('#8a877e', a);
        } else if (h >= 75 && h < 265) out = rgba('#2f6f5e', a);
        else if (h < 14 || h >= 330) out = rgba('#c2473f', a);
        else if (h < 40) out = kind === 'shape' && a < 0.4 ? rgba('#26262a', a * 0.5) : rgba('#26262a', a);
        else out = rgba('#8a877e', a);
      }
      memo.set(key, out);
      return out;
    }
    function fix(tag, attrs) {
      if (!on || !attrs) return attrs;
      if (attrs['data-keep']) return attrs;   // gerçek renk (bayraklar, 18 knot turuncusu)
      const o = Object.assign({}, attrs);
      if (o.fill && o.fill !== 'none' && !/^url/.test(o.fill)) o.fill = color(o.fill, tag === 'text' ? 'text' : 'shape');
      if (o.stroke && o.stroke !== 'none' && !/^url/.test(o.stroke)) o.stroke = color(o.stroke, o['paint-order'] === 'stroke' && tag === 'text' ? 'halo' : 'line');
      if (o['stop-color']) o['stop-color'] = color(o['stop-color'], 'shape');
      return o;
    }
    return { on, color, fix };
  })();
  window.SailPaper = SailPaper;

  // Sahne ayarları (kullanıcı 2026-12-16): senaryo oynatıcı, taktik oynatma ve Taktik oluştur aynı ayarları paylaşır,
  // cihazda kalır. Başka sekmede/çerçevede değişince 'storage' olayıyla haber verilir (taktik.html ↔ ön izleme çerçevesi).
  window.SailShow = (() => {
    // gece: bütün sayfayı karartan katman (kullanıcı 2026-12-17 göz yorgunluğu), html.gece → kagit.css
    const KEY = 'ps.show.v1', DEF = { wind: true, rungs: true, labels: true, trails: false, shadows: true, startLay: false, gece: false };
    const get = () => { let o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* yok */ } return Object.assign({}, DEF, o && typeof o === 'object' ? o : {}); };
    const night = () => H.classList.toggle('gece', !!get().gece);
    const set = (k, v) => { if (!(k in DEF)) return; const o = get(); o[k] = !!v; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* yok */ } night(); };
    const watch = fn => addEventListener('storage', e => { if (e.key === KEY) fn(get()); });
    night(); addEventListener('storage', e => { if (e.key === KEY) night(); });
    return { get, set, watch, DEF };
  })();

  // AÇILIŞ EKRANI (kullanıcı 2026-11-27 animasyonlu loading; 2026-12-03 "Velora English'teki yeni yükleme ekranının aynısı"):
  // Velora English (sesliasistan ChunkStudy.EnLoad + WordView.prepareEn) ile aynı dil ve mantık, her sayfada tek ortak bileşen.
  // (2026-12-07 kâğıt: ince yeşil halka çizilir, içine V çizilir, altında Velora Sailing; dalga yeşile dolar.)
  // Eski: limon halka dönerek çizilir, V'li daire yerine oturur, altında VELORA SAILING; ses dalgası ilerleme çubuğudur: sayfanın
  // beklediği işler (sayfa yüklemesi + VeloraBoot.need / VeloraBoot.sound ile verilen sesler) gerçekten bittikçe soldan sağa
  // sarıya boyanır ve titreşir, altında yüzde. Hepsi bitince "Hazır", dalga kabarır, ekran açılır; VeloraBoot.done(fn) çalışır.
  // Önbellekteki sesler anında biter → dalga hemen dolar. İlk açılışta (oturumda bir kez) en az 1,3 sn (logo çizimi biter);
  // sonraki sayfa geçişlerinde 0,35 sn saydam bekler: sayfa o sürede hazırsa hiç görünmez. Ne olursa olsun 8 sn'de açılır.
  (function boot() {
    const doneFns = [];
    let finished = false;
    const finish = () => { if (finished) return; finished = true; doneFns.splice(0).forEach(f => { try { f(); } catch (e) { /* yok */ } }); };
    const api = { need: p => p, sound: u => Promise.resolve(u), progress: () => 1, hide: () => {}, signed: () => {}, login: false, done: f => { if (finished) f(); else doneFns.push(f); } };
    window.VeloraBoot = api;
    const tellParent = () => { try { window.parent.postMessage({ type: 'velora-sailing', event: 'boot' }, '*'); } catch (e) { /* yok */ } };
    if (H.classList.contains('no-boot')) { addEventListener('DOMContentLoaded', finish); if (embedded) addEventListener('DOMContentLoaded', tellParent); return; }
    let first = true;
    try { first = !sessionStorage.getItem('velora.boot'); sessionStorage.setItem('velora.boot', '1'); } catch (e) { /* gizli sekme */ }
    const t0 = performance.now(), MIN = first ? (embedded ? 700 : 1300) : 0, MAX = 8000;
    // ilerleme: beklenen işlerin kaçı bitti (Velora English prepareEn ile aynı: n / hepsi)
    // Bekleyen iş sürerken dalga durmaz: sıradaki işin payına doğru yavaşça ilerler (kullanıcı 2026-12-17: "sıfırda kalıyor")
    let all = 0, n = 0, forced = false, nAt = performance.now();
    const need = p => {
      all++;
      Promise.resolve(p).catch(() => {}).then(() => { n++; nAt = performance.now(); });
      return p;
    };
    // ses dosyasını gerçekten indirir (tarayıcı önbelleğine; daha önce indiyse anında biter). Sonuç: oynatılacak adres.
    const got = new Map();
    const sound = url => {
      if (!got.has(url)) got.set(url, fetch(url).then(r => r.ok ? r.blob() : null).then(b => b && b.size ? URL.createObjectURL(b) : url).catch(() => url));
      return need(got.get(url));
    };
    let loaded = document.readyState === 'complete';
    need(new Promise(ok => { if (loaded) ok(); else addEventListener('load', () => { loaded = true; ok(); }); }));
    // Velora'dan anahtarla gelince (#t=…) açılış ekranı adım adım ne yapıldığını gösterir; Velora /sailing sayfası ilk iki adımı
    // kendi kopyasında (SailingBoot) başlatır, burada aynı satırlarla devam edilir (kullanıcı 2026-12-17: "giriş yapılıyor gibi
    // yüklemede göstermeliyiz… ne yapıldığını güzelce gösterelim bir animasyon şeklinde")
    const login = /^#t=/.test(location.hash);
    // Velora'nın kopyası dalgayı en çok BASE'e kadar doldurur; çerçevede burası oradan devam eder
    const BASE = embedded && login ? 0.3 : 0;
    const progress = () => {
      if (forced) return 1;
      if (!all) return BASE;
      const creep = n < all ? 0.85 * (1 - Math.exp(-(performance.now() - nAt) / 1400)) : 0;
      return BASE + (1 - BASE) * Math.min(1, (n + creep) / all);
    };
    const css = document.createElement('style');
    css.textContent = `
html{background:#0b1424}
.vboot{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#0b1424 linear-gradient(180deg,#1c3463 0,#0d3552 45%,#0b1424 100%);color:#f4f6fb;
  font-family:Inter,system-ui,-apple-system,sans-serif;transition:opacity .28s ease-out}
.vboot.warm{animation:vbwarm .3s ease-out .8s both}
.vboot.out{opacity:0;pointer-events:none}
.vb-mark{display:flex;flex-direction:column;align-items:center;gap:20px;margin-top:-8vh;transition:transform .45s cubic-bezier(.4,0,.2,1)}
.vb-logo{width:64px;height:64px;overflow:visible}
.vb-ring{stroke-dasharray:189;stroke-dashoffset:189;animation:vbdraw 1s cubic-bezier(.6,0,.3,1) forwards}
.vb-disc{stroke-dasharray:60;stroke-dashoffset:60;animation:vbdraw .5s .75s cubic-bezier(.4,0,.2,1) forwards}
.vb-word{margin:0;font-size:1.6rem;font-weight:300;letter-spacing:.01em;line-height:1}
.vb-word em{font-style:normal}
.vb-wave{display:flex;align-items:center;gap:5px;height:34px}
.vb-wave i{display:block;width:2px;height:18%;border-radius:1px;background:rgba(255,255,255,.14);transition:background-color .2s}
.vb-pct{margin:0;min-height:1.2em;font:300 .8rem/1.2 Inter,system-ui,sans-serif;color:rgba(225,234,246,.6);font-variant-numeric:tabular-nums}
.vboot.adim .vb-wave,.vboot.adim .vb-pct{display:none}
.vboot.adim .vb-logo{width:88px;height:88px}
.vboot.adim .vb-ring{stroke:rgba(255,255,255,.16)}
.vb-arc{fill:none;stroke:#ff6b4a;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:189;stroke-dashoffset:189}
.vb-orb{fill:none;stroke:#ff6b4a;stroke-width:2.2;stroke-linecap:round;stroke-dasharray:10 179;opacity:.35;transform-origin:50px 52px;animation:vbspin 1.15s linear infinite;transition:opacity .3s}
.vboot.bitti .vb-orb{opacity:0}
.vb-say{margin:0;min-height:1.3em;font:300 .95rem/1.3 Inter,system-ui,sans-serif;color:rgba(225,234,246,.72);white-space:nowrap;transition:opacity .16s,transform .16s}
.vb-say.git{opacity:0;transform:translateY(-4px)}
.vb-say i{display:inline-block;width:1px;height:1em;margin-left:2px;vertical-align:-.15em;background:#ff6b4a;animation:vbcaret 1s steps(1) infinite}
@keyframes vbcaret{50%{opacity:0}}
@keyframes vbspin{to{transform:rotate(360deg)}}
.vb-up{opacity:0;animation:vbup .5s forwards}
.vboot.warm .vb-ring,.vboot.warm .vb-disc,.vboot.warm .vb-up{animation-duration:.01s;animation-delay:0s!important}
.vboot.devam .vb-ring,.vboot.devam .vb-disc,.vboot.devam .vb-up{animation:none;stroke-dashoffset:0;opacity:1}
@keyframes vbdraw{to{stroke-dashoffset:0}}
@keyframes vbpop{to{opacity:1;transform:scale(1)}}
@keyframes vbup{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes vbwarm{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.vb-ring,.vb-disc,.vb-up{animation-duration:.01s;animation-delay:0s!important}.vb-orb,.vb-say i{animation:none}}`;
    // Velora'dan girişte (kullanıcı 2026-12-17 ikinci tur: "yuvarlak bir şey etrafını dönerken, bir şey dolarken, yazarak gösteriyor"):
    // logonun halkası ilerleme olur (soluk iz + dolan yeşil yay + etrafında dönen kısa parıltı), altında ne yapıldığı harf harf yazılır.
    // Velora /sailing (sesliasistan sailing/page.jsx SailingBoot) ilk iki yazıyı aynı tasarımla gösterir, yayı %30'a kadar doldurur;
    // çerçevede burası "Velora Sailing açılıyor" yazısı ve %30'dan devam eder. Yazılar, ölçüler iki kopyada aynı kalmalı.
    const SAY = { open: 'Velora Sailing açılıyor', sign: 'Giriş yapılıyor' };
    const N = 28, SHAPE = Array.from({ length: N }, (_, i) => 0.35 + 0.65 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.7)));
    const d = document.createElement('div');
    // Velora uygulamasının içinde (/sailing çerçevesi) aynı açılış ekranını Velora zaten çizdi (logo, yazı, boş dalga):
    // burada çizim baştan oynamaz, ekran olduğu gibi devam eder; ilk boyamadan sonra Velora'ya "boot" denir, çerçeve o an görünür
    // (kullanıcı 2026-12-16: "önce uzun bir beyaz ekran… o geçişi iyi yapalım").
    const devam = embedded && first;
    d.className = 'vboot' + (devam ? ' devam' : first ? '' : ' warm') + (login ? ' adim' : '');
    d.setAttribute('role', 'status'); d.setAttribute('aria-label', 'Velora Sailing hazırlanıyor');
    d.innerHTML = `<div class="vb-mark">
      <svg class="vb-logo" viewBox="18 20 64 64" aria-hidden="true">
        <circle class="vb-ring" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" fill="none" stroke="#ff6b4a" stroke-width="1.6"/>
        ${login ? '<circle class="vb-arc" cx="50" cy="52" r="30" transform="rotate(-90 50 52)"/><circle class="vb-orb" cx="50" cy="52" r="30"/>' : ''}
        <path class="vb-disc" d="M38.5 40 L50 63 L61.5 40" fill="none" stroke="#f4f6fb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <p class="vb-word vb-up" lang="en" style="animation-delay:1s">Velora <em>Sailing</em></p>
      <div class="vb-wave vb-up" role="progressbar" aria-label="Sesler hazırlanıyor" aria-valuemin="0" aria-valuemax="100" style="animation-delay:1.2s">${'<i></i>'.repeat(N)}</div>
      <p class="vb-pct vb-up" style="animation-delay:1.3s">%0</p>
      ${login ? `<p class="vb-say vb-up" aria-live="polite" style="animation-delay:1.1s"><span>${devam ? SAY.open : ''}</span><i></i></p>` : ''}</div>`;
    (document.head || H).appendChild(css);
    H.appendChild(d);
    // gövde gelince açılış ekranını onun içine al (kendi başına <html> altında da çizilir; bu yalnız düzen için)
    document.addEventListener('DOMContentLoaded', () => { if (d.parentNode === H) document.body.appendChild(d); });
    const wave = d.querySelector('.vb-wave'), bars = wave.children, pct = d.querySelector('.vb-pct');
    const arc = d.querySelector('.vb-arc'), sayEl = d.querySelector('.vb-say'), sayTx = sayEl && sayEl.querySelector('span');
    // yazı: eskisi kısa bir solmayla gider, yenisi harf harf yazılır (sırayla; arka arkaya gelenler kuyruğa girer)
    let sayQ = Promise.resolve(), sayNow = sayTx ? sayTx.textContent : '';
    const say = t => {
      if (!sayEl) return Promise.resolve();
      sayQ = sayQ.then(() => new Promise(ok => {
        if (t === sayNow) { ok(); return; }
        sayNow = t;
        const type = () => {
          sayEl.classList.remove('git'); sayTx.textContent = '';
          let i = 0;
          const iv = setInterval(() => { sayTx.textContent = t.slice(0, ++i); if (i >= t.length) { clearInterval(iv); setTimeout(ok, 120); } }, 26);
        };
        if (sayTx.textContent) { sayEl.classList.add('git'); setTimeout(type, 170); } else type();
      }));
      return sayQ;
    };
    // giriş (access.js → VeloraBoot.signed) sayfa yüklemesinden önce bitebilir: yazılar yine sırayla gelir
    let pageIn = false, signedText = null, welcomed = null;
    const signed = t => {
      signedText = t || 'Giriş yapıldı';
      if (pageIn) welcomed = say(signedText);
    };
    if (login) {
      if (!devam) say(SAY.open);
      need(new Promise(ok => { if (loaded) ok(); else addEventListener('load', ok); })).then(() => {
        pageIn = true;
        if (!signedText) say(SAY.sign);
        else welcomed = say(signedText);
      });
    }
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let p = BASE, doneAt = 0, raf = 0, gone = false;
    const close = () => {
      if (gone) return; gone = true;
      d.classList.add('out'); finish();
      setTimeout(() => d.remove(), 320);
    };
    const tick = now => {
      if (gone && !d.isConnected) return;   // ekran kalktı: döngü biter
      // hepsi bitti ve logo çizimi bitti (ya da 8 sn doldu) → %100
      const ready = forced || (loaded && n >= all && now - t0 >= MIN) || now - t0 >= MAX;
      // sayfa geçişi: ekran daha görünmeden (0,35 sn) her şey hazırsa beklemeden açılır
      if (!first && ready && !doneAt && now - t0 < 800) { doneAt = now; close(); }
      const want = ready ? 1 : Math.min(progress(), 0.99);
      if (want > p) p += (want - p) * 0.12;
      if (want === 1 && p > 0.99) p = 1;
      const on = Math.round(p * N), s = now / 1000;
      for (let i = 0; i < N; i++) {
        const lit = i < on;
        let h = lit ? SHAPE[i] * (reduce ? 1 : 0.6 + 0.4 * Math.sin(s * 6 + i * 0.8)) : 0.18;
        if (doneAt) h = Math.min(1, SHAPE[i] * (1 + Math.max(0, 1 - (now - doneAt) / 400) * 0.8));
        bars[i].style.height = Math.max(14, h * 100) + '%';
        bars[i].style.backgroundColor = lit ? '#ff6b4a' : 'rgba(255,255,255,.14)';
      }
      pct.textContent = doneAt ? 'Hazır' : '%' + Math.round(p * 100);
      if (arc) arc.style.strokeDashoffset = String(189 * (1 - p));
      wave.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      if (!doneAt && p === 1) {
        doneAt = now;
        if (login) { d.classList.add('bitti'); Promise.race([welcomed || say(signedText || 'Hazır'), new Promise(ok => setTimeout(ok, 1500))]).then(() => setTimeout(close, 380)); }
        else setTimeout(close, 450);   // "Hazır" 0,45 sn görünür, dalga kabarır (Velora English)
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    if (embedded) requestAnimationFrame(() => setTimeout(tellParent, 0));
    // Çıkış ekranı (kullanıcı 2026-12-18: "çıkış yapınca önce kaydol / giriş ekranı çıkıyor, sonra Velora'ya gidiyor… önce kontrol edip
    // sonra göstersek, arada loading"): Velora'ya dönerken ya da sayfa değişirken ekranı açılışla aynı tasarımda örter (halka döner,
    // yazı harf harf), arkada değişen ana sayfa / giriş ekranı görünmez. Sayfa gidene kadar kalır.
    const leave = text => {
      const o = document.createElement('div');
      o.className = 'vboot adim devam';
      o.setAttribute('role', 'status');
      o.innerHTML = `<div class="vb-mark">
      <svg class="vb-logo" viewBox="18 20 64 64" aria-hidden="true">
        <circle class="vb-ring" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" fill="none" stroke="#ff6b4a" stroke-width="1.6"/>
        <circle class="vb-arc" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" style="stroke-dashoffset:0;opacity:.25"/><circle class="vb-orb" cx="50" cy="52" r="30" style="opacity:.9"/>
        <path class="vb-disc" d="M38.5 40 L50 63 L61.5 40" fill="none" stroke="#f4f6fb" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <p class="vb-word" lang="en">Velora <em>Sailing</em></p>
      <p class="vb-say"><span></span><i></i></p></div>`;
      o.style.animation = 'vbwarm .18s ease-out both';
      document.body.appendChild(o);
      const tx = o.querySelector('.vb-say span');
      let i = 0;
      const iv = setInterval(() => { tx.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(iv); }, 26);
      addEventListener('pageshow', e => { if (e.persisted) o.remove(); }, { once: true });
      return o;
    };
    Object.assign(api, { need, sound, progress, hide: () => { forced = true; }, signed, login, leave });
    // geri tuşuyla önbellekten dönülünce (bfcache) açılış ekranı kalmasın
    addEventListener('pageshow', e => { if (e.persisted) { d.remove(); finish(); } });
  })();
})();
