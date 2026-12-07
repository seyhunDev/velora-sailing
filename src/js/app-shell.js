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

  // AÇILIŞ EKRANI (kullanıcı 2026-11-27 animasyonlu loading; 2026-12-03 "Velora English'teki yeni yükleme ekranının aynısı"):
  // Velora English (sesliasistan ChunkStudy.EnLoad + WordView.prepareEn) ile aynı dil ve mantık, her sayfada tek ortak bileşen.
  // Limon halka dönerek çizilir, V'li daire yerine oturur, altında VELORA SAILING; ses dalgası ilerleme çubuğudur: sayfanın
  // beklediği işler (sayfa yüklemesi + VeloraBoot.need / VeloraBoot.sound ile verilen sesler) gerçekten bittikçe soldan sağa
  // sarıya boyanır ve titreşir, altında yüzde. Hepsi bitince "Hazır", dalga kabarır, ekran açılır; VeloraBoot.done(fn) çalışır.
  // Önbellekteki sesler anında biter → dalga hemen dolar. İlk açılışta (oturumda bir kez) en az 1,3 sn (logo çizimi biter);
  // sonraki sayfa geçişlerinde 0,35 sn saydam bekler: sayfa o sürede hazırsa hiç görünmez. Ne olursa olsun 8 sn'de açılır.
  (function boot() {
    const doneFns = [];
    let finished = false;
    const finish = () => { if (finished) return; finished = true; doneFns.splice(0).forEach(f => { try { f(); } catch (e) { /* yok */ } }); };
    const api = { need: p => p, sound: u => Promise.resolve(u), progress: () => 1, hide: () => {}, done: f => { if (finished) f(); else doneFns.push(f); } };
    window.VeloraBoot = api;
    if (H.classList.contains('no-boot')) { addEventListener('DOMContentLoaded', finish); return; }
    let first = true;
    try { first = !sessionStorage.getItem('velora.boot'); sessionStorage.setItem('velora.boot', '1'); } catch (e) { /* gizli sekme */ }
    const t0 = performance.now(), MIN = first ? 1300 : 0, MAX = 8000;
    // ilerleme: beklenen işlerin kaçı bitti (Velora English prepareEn ile aynı: n / hepsi)
    let all = 0, n = 0, forced = false;
    const need = p => {
      all++;
      Promise.resolve(p).catch(() => {}).then(() => { n++; });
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
    const progress = () => forced ? 1 : all ? n / all : 0;
    const css = document.createElement('style');
    css.textContent = `
html{background:#0b0b0c}
.vboot{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#0b0b0c;color:#f4f4f5;
  font-family:"Barlow Condensed","Inter",system-ui,-apple-system,sans-serif;transition:opacity .45s cubic-bezier(.4,0,.2,1)}
.vboot.warm{animation:vbwarm .3s ease-out .35s both}
.vboot.out{opacity:0;pointer-events:none}
.vb-mark{display:flex;flex-direction:column;align-items:center;gap:18px;margin-top:-8vh;transition:transform .45s cubic-bezier(.4,0,.2,1)}
.vboot.out .vb-mark{transform:scale(1.06)}
.vb-logo{width:92px;height:98px;overflow:visible}
.vb-ring{stroke-dasharray:189;stroke-dashoffset:189;animation:vbdraw 1s cubic-bezier(.6,0,.3,1) forwards}
.vb-disc{opacity:0;transform-origin:50px 52px;transform-box:view-box;transform:scale(.6);animation:vbpop .5s .75s cubic-bezier(.3,1.6,.5,1) forwards}
.vb-word{margin:0;font-size:1.75rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;line-height:1}
.vb-word em{font-style:normal;color:#d4ff3a}
.vb-wave{display:flex;align-items:center;gap:3px;height:34px}
.vb-wave i{display:block;width:4px;height:18%;border-radius:3px;background:rgba(255,255,255,.16);transition:background-color .2s}
.vb-pct{margin:0;min-height:1.2em;font:700 .75rem/1.2 Inter,system-ui,sans-serif;letter-spacing:.16em;color:#a1a1aa;font-variant-numeric:tabular-nums}
.vb-up{opacity:0;animation:vbup .5s forwards}
.vboot.warm .vb-ring,.vboot.warm .vb-disc,.vboot.warm .vb-up{animation-duration:.01s;animation-delay:0s}
@keyframes vbdraw{to{stroke-dashoffset:0}}
@keyframes vbpop{to{opacity:1;transform:scale(1)}}
@keyframes vbup{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes vbwarm{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.vb-ring,.vb-disc,.vb-up{animation-duration:.01s;animation-delay:0s!important}}`;
    const N = 28, SHAPE = Array.from({ length: N }, (_, i) => 0.35 + 0.65 * Math.abs(Math.sin(i * 1.9) * Math.cos(i * 0.7)));
    const d = document.createElement('div');
    d.className = 'vboot' + (first ? '' : ' warm');
    d.setAttribute('role', 'status'); d.setAttribute('aria-label', 'Velora Sailing hazırlanıyor');
    d.innerHTML = `<div class="vb-mark">
      <svg class="vb-logo" viewBox="18 18 64 68" aria-hidden="true"><defs><mask id="vbCut" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        <rect width="100" height="100" fill="#fff"/><path d="M26 19 L35.6 19 C 42 35, 46 47.8, 50 55.8 L59.6 19 L74 19 L56.4 67 L43.6 67 Z" fill="#000"/></mask></defs>
        <circle class="vb-ring" cx="50" cy="52" r="30" transform="rotate(-90 50 52)" fill="none" stroke="#d4ff3a" stroke-width="2.4"/>
        <g class="vb-disc"><circle cx="50" cy="52" r="30" fill="#d4ff3a" mask="url(#vbCut)"/></g></svg>
      <p class="vb-word vb-up" lang="en" style="animation-delay:1s">Velora <em>Sailing</em></p>
      <div class="vb-wave vb-up" role="progressbar" aria-label="Sesler hazırlanıyor" aria-valuemin="0" aria-valuemax="100" style="animation-delay:1.2s">${'<i></i>'.repeat(N)}</div>
      <p class="vb-pct vb-up" style="animation-delay:1.3s">0%</p></div>`;
    (document.head || H).appendChild(css);
    H.appendChild(d);
    // gövde gelince açılış ekranını onun içine al (kendi başına <html> altında da çizilir; bu yalnız düzen için)
    document.addEventListener('DOMContentLoaded', () => { if (d.parentNode === H) document.body.appendChild(d); });
    const wave = d.querySelector('.vb-wave'), bars = wave.children, pct = d.querySelector('.vb-pct');
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let p = 0, doneAt = 0, raf = 0, gone = false;
    const close = () => {
      if (gone) return; gone = true;
      d.classList.add('out'); finish();
      setTimeout(() => d.remove(), 500);
    };
    const tick = now => {
      if (gone && !d.isConnected) return;   // ekran kalktı: döngü biter
      // hepsi bitti ve logo çizimi bitti (ya da 8 sn doldu) → %100
      const ready = forced || (loaded && n >= all && now - t0 >= MIN) || now - t0 >= MAX;
      // sayfa geçişi: ekran daha görünmeden (0,35 sn) her şey hazırsa beklemeden açılır
      if (!first && ready && !doneAt && now - t0 < 350) { doneAt = now; close(); }
      const want = ready ? 1 : Math.min(progress(), 0.99);
      if (want > p) p += (want - p) * 0.12;
      if (want === 1 && p > 0.99) p = 1;
      const on = Math.round(p * N), s = now / 1000;
      for (let i = 0; i < N; i++) {
        const lit = i < on;
        let h = lit ? SHAPE[i] * (reduce ? 1 : 0.6 + 0.4 * Math.sin(s * 6 + i * 0.8)) : 0.18;
        if (doneAt) h = Math.min(1, SHAPE[i] * (1 + Math.max(0, 1 - (now - doneAt) / 400) * 0.8));
        bars[i].style.height = Math.max(14, h * 100) + '%';
        bars[i].style.backgroundColor = lit ? '#ffe14d' : 'rgba(255,255,255,.16)';
      }
      pct.textContent = doneAt ? 'Hazır' : Math.round(p * 100) + '%';
      wave.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      if (!doneAt && p === 1) {
        doneAt = now;
        setTimeout(close, 450);   // "Hazır" 0,45 sn görünür, dalga kabarır (Velora English)
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    Object.assign(api, { need, sound, progress, hide: () => { forced = true; } });
    // geri tuşuyla önbellekten dönülünce (bfcache) açılış ekranı kalmasın
    addEventListener('pageshow', e => { if (e.persisted) { d.remove(); finish(); } });
  })();
})();
