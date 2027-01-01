/* Taktik oluştur – yeni düzen (kullanıcı 2026-12-31, onaylı örnek: "yap").
   Ekranda üç şey: üstte kısa başlık + küçük rüzgar kartı, ortada deniz, altta TEK büyük düğme (yazısı sıradaki iş).
   Yanda + rozetli modeller (Tekne, Şamandıra, Start, Bölge) seçilince nesne hemen boş bir yere konur, sonra sürüklenir.
   Öteki bütün işler ⋯ menüsünde. Bir nesneye dokununca yalnız onun ayarları alttan açılır (taktik.js seçim paneli).
   Mantık taktik.js'te kalır; bu dosya SailTaktikUI köprüsüyle durumu okur ve aynı düğmeleri çağırır (hiçbir özellik silinmedi). */
(function () {
  const U = window.SailTaktikUI, T = window.SailTaktik, E = window.SailEngine;
  if (!U || !T || !E) return;
  const $ = id => document.getElementById(id);
  const body = document.body, stage = $('tkStage');
  const click = id => { const b = $(id); if (b && !b.disabled) b.click(); };
  const onceKey = 'ps.taktik.surukle';

  // ---------- yazı değişimi: eskisi söner, yenisi belirir ----------
  function swap(node, txt) {
    if (node.dataset.t === txt) return;
    node.dataset.t = txt;
    if (node._tm) clearTimeout(node._tm);
    node.classList.add('ty-fade');
    node._tm = setTimeout(() => { node.textContent = txt; node.classList.remove('ty-fade'); fitGo(); }, 140);
  }

  // ---------- başlık ekrana sığsın (30 px'ten 22 px'e kadar küçülür) ----------
  const title = $('tkTitle'), meas = document.createElement('canvas').getContext('2d');
  function fitTitle() {
    const w = title.clientWidth - 24; if (w <= 0) return;
    const max = parseFloat(getComputedStyle(body).getPropertyValue('--ty-t')) || 30, t = title.value || title.placeholder;
    let px = max;
    for (; px > 22; px--) { meas.font = `600 ${px}px Inter, system-ui, sans-serif`; if (meas.measureText(t).width <= w) break; }
    title.style.setProperty('font-size', px + 'px', 'important');
  }
  title.addEventListener('input', fitTitle);
  function fitGo() {
    const s = $('tyGoT'), b = $('tyGo'); s.style.fontSize = '';
    if (s.scrollWidth > b.clientWidth - 32) s.style.fontSize = Math.max(18, parseFloat(getComputedStyle(s).fontSize) * (b.clientWidth - 32) / s.scrollWidth) + 'px';
  }

  // ---------- yerleşim: başlığın ve yan sıranın boyu sahneye yazılır ----------
  function layout() {
    const top = document.querySelector('.tk-top').getBoundingClientRect();
    body.style.setProperty('--tyhead', Math.round(top.bottom) + 'px');
    const rail = $('tyRail').getBoundingClientRect(), side = getComputedStyle($('tyRail')).flexDirection === 'column';
    body.style.setProperty('--tyrail', side ? Math.round(rail.right + 6) + 'px' : '0px');
    fitTitle(); fitGo(); flowSize();
  }

  // ---------- + modeller ----------
  function placed() {
    let n = 0; try { n = +localStorage.getItem(onceKey) || 0; } catch (e) { /* yok */ }
    if (n < 2) { U.toast('Yerini değiştirmek için sürükle.', 2200); try { localStorage.setItem(onceKey, n + 1); } catch (e) { /* yok */ } }
  }
  $('tyRail').addEventListener('click', e => {
    const b = e.target.closest('[data-add]'); if (!b || sending || playing) return;
    const d = U.doc(), k = b.dataset.add;
    if (k === 'boat') {
      if (d.boats.length >= T.MAX_BOATS) { U.toast(`En çok ${T.MAX_BOATS} tekne olur.`); return; }
      click('tkAddBoat'); U.select(null); placed();
    } else if (k === 'mark') {
      if (d.marks.length >= T.MAX_MARKS) { U.toast(`En çok ${T.MAX_MARKS} şamandıra olur.`); return; }
      click('tkAddMark'); U.select(null); placed();
    } else if (k === 'line') {
      if (d.line) { U.select({ kind: 'pin' }); return; }     // zaten var: ayarları açılsın (kaldırma ayarların içinde)
      click('tkLine'); U.select(null); placed();
    } else if (k === 'zone') { if (U.addZone()) { U.select(null); placed(); } }
  });

  // ---------- rüzgar kartı: yön + hız; dokununca pencere ----------
  $('tyWind').onclick = () => {
    if (sending || playing) return;
    U.openDlg('Rüzgar', '<div id="tyWBox"></div>', bx => {
      const box = bx.querySelector('#tyWBox');
      const draw = () => {
        const d = U.doc(), sh = (d.shifts || []).length;
        box.innerHTML = `<div class="ty-wd">
            <button class="ty-wb" data-w="l" aria-label="Rüzgarı sola döndür"><svg><use href="#i-rot-l"/></svg></button>
            <div class="ty-wv"><svg viewBox="-20 -20 40 40" aria-hidden="true"><g transform="rotate(${d.wind})"><path d="M0,-15 L0,12 M-6,5 L0,13 L6,5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg><b>${Math.round(E.norm360(d.wind))}°</b></div>
            <button class="ty-wb" data-w="r" aria-label="Rüzgarı sağa döndür"><svg><use href="#i-rot-r"/></svg></button>
          </div>
          <div class="ty-wd">
            <button class="ty-wb" data-w="-" aria-label="Rüzgarı hafiflet">−</button>
            <div class="ty-wv"><b>${d.kn} kn</b></div>
            <button class="ty-wb" data-w="+" aria-label="Rüzgarı sertleştir">+</button>
          </div>
          <button class="tb ty-wsh" data-w="s"><svg><use href="#i-clock"/></svg><span>${sh ? sh + ' değişim' : 'Zamanla değişim'}</span></button>
          <div class="tk-dlg-a"><button class="tb primary" data-w="ok">Tamam</button></div>`;
      };
      box.onclick = e => {
        const a = e.target.closest('[data-w]'); if (!a) return;
        const w = a.dataset.w, d = U.doc();
        if (w === 'l') click('tkWindL');
        else if (w === 'r') click('tkWindR');
        else if (w === '-' || w === '+') { const v = Math.max(4, Math.min(20, d.kn + (w === '+' ? 1 : -1))); if (v === d.kn) return; d.kn = v; U.changed(); }
        else if (w === 's') { U.closeDlg(); click('tkShift'); return; }
        else if (w === 'ok') { U.closeDlg(); return; }
        draw();
      };
      draw();
    });
  };

  // ---------- ⋯ menüsü: bütün öteki işler ----------
  {
    const m = $('tkMenu');
    const item = (id, ic, txt, fn) => { const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.id = id; b.innerHTML = `<svg><use href="#${ic}"/></svg><span>${txt}</span>`; b.onclick = fn; return b; };
    const first = [
      item('tyMPlay', 'i-play', 'Oynat', () => play()),
      item('tyMFull', 'i-play', 'Tam oynatıcı (notlar, kamera)', () => { playEnd(); U.pvFull(); }),
      item('tyMShare', 'i-share', 'Paylaş', () => click('tkShare')),
      item('tyMRef', 'i-check', 'Kural hakemi', () => $('tkRef').click()),
      item('tyMShift', 'i-clock', 'Rüzgar değişimleri', () => click('tkShift')),
      item('tyMCls', 'i-boat', 'Tekne sınıfı', () => click('tkCls')),
      item('tyMCam', 'i-cam', 'Kamera', () => click('tkCam')),
      item('tyMFit', 'i-fit', 'Hepsini sığdır', () => click('tkZFit')),
    ];
    first.reverse().forEach(b => m.insertBefore(b, m.firstChild));
    m.appendChild(item('tyMClose', 'i-close', 'Kapat', () => document.querySelector('.tk-top .tk-close').click()));
  }
  $('tyUndo').onclick = () => { if (!playing) click('tkUndo'); };

  // ---------- tek iş düğmesi ----------
  let playedSig = null, sending = false;
  const sigNow = () => JSON.stringify(T.clean(U.doc()));
  // ---------- yerinde oynatma: kısa iz, ince ilerleme çubuğu, karşılaşmada ağır çekim, başlıkta tek cümle kural ----------
  let playing = false, endTm = 0, lastDur = 10;
  function play() {
    if (sending) return;
    playedSig = sigNow();
    if (!U.player.start()) return;
    playing = true; body.classList.add('ty-playing'); $('tyTitle2').classList.remove('hidden'); update();
  }
  function playEnd() { clearTimeout(endTm); if (!playing) return; playing = false; U.player.stop(); body.classList.remove('ty-playing'); $('tyTitle2').classList.add('hidden'); delete $('tyTitle2').dataset.t; update(); }
  const SPEEDS = [0.5, 1, 2];
  U.onPlay = st => {
    if (!playing) return;
    lastDur = st.dur || 10;
    swap($('tyTitle2'), st.txt || U.doc().title || 'Taktik');
    $('tyTitle2').classList.toggle('ty-rule', !!st.txt);
    const k = st.dur ? st.t / st.dur : 0;
    $('tyPFill').style.transform = `scaleX(${k.toFixed(4)})`;
    if (document.activeElement !== $('tyPR')) $('tyPR').value = Math.round(k * 1000);
    $('tyPPi').setAttribute('d', st.paused ? 'M8 5v14l11-7z' : 'M8 5h3v14H8zM13 5h3v14h-3z');
    $('tyPP').setAttribute('aria-label', st.paused ? 'Oynat' : 'Duraklat');
    $('tySp').textContent = (st.rate === 0.5 ? '½' : st.rate) + '×';
    clearTimeout(endTm); if (st.done) endTm = setTimeout(playEnd, 1400);   // bitince kısa bekleyip düzenleyiciye döner: düğme "Sporcuna yolla"
  };
  $('tyPP').onclick = () => U.player.toggle();
  $('tyPX').onclick = () => playEnd();
  $('tySp').onclick = () => { const r = parseFloat($('tySp').textContent.replace('½', '0.5')) || 1; U.player.speed(SPEEDS[(SPEEDS.indexOf(r) + 1) % SPEEDS.length]); };
  $('tyPR').addEventListener('input', e => { U.player.seek(+e.target.value / 1000 * lastDur); });
  function phase() {
    const d = U.doc(), s = U.sel(), n = d.boats.length;
    if (U.drawing()) { const b = d.boats[s.i]; if (!b || !b.route.length) return { txt: 'Yolu çiz', text: true }; }
    if (n < 2) return { txt: 'Tekne ekle', go: () => { if (U.drawing()) U.stopDraw(); $('tyRail').querySelector('[data-add=boat]').click(); } };
    const free = d.boats.findIndex(b => !b.route.length);
    if (free >= 0) return { txt: 'Rotayı çiz', go: () => U.draw(free) };
    if (playedSig && playedSig === sigNow()) return { txt: 'Sporcuna yolla', go: () => { if (U.drawing()) U.stopDraw(); sendOpen(); } };
    return { txt: 'Oynat', go: () => play() };
  }
  let cur = null;
  $('tyGo').onclick = () => { if (sending) return sendGo(); if (cur && cur.go) cur.go(); };
  function update() {
    const s = U.sel(), sheet = !!s && !U.drawing();
    body.classList.toggle('ty-sheet', sheet);
    body.classList.toggle('ty-drawing', U.drawing());
    $('tyUndo').classList.toggle('hidden', !U.canUndo() || sending || playing);
    // rüzgar kartı
    const d = U.doc();
    $('tyWindArrow').setAttribute('transform', `rotate(${d.wind})`);
    const shn = (d.shifts || []).length;
    $('tyWindT').textContent = `${d.kn} kn${shn ? ' · ' + shn + ' değişim' : ''}`;
    if (sending) { sendDraw(); return; }
    if (playing) return;
    cur = phase();
    swap($('tyGoT'), cur.txt);
    $('tyGo').classList.toggle('ty-text', !!cur.text);
    $('tyGo').setAttribute('aria-disabled', cur.text ? 'true' : 'false');
  }
  U.onRender = () => { update(); };
  window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.type === 'taktik-onizle' && e.data.event === 'close') setTimeout(update, 60); });

  // ---------- Sporcuna yolla → Kime gitsin? (bugün: kodla ya da bağlantıyla; sporcu listesi gelince burası değişir) ----------
  const WAYS = [
    { k: 'kod', ad: 'Kodla', ic: '<text x="0" y="6" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">ABC</text>' },
    { k: 'link', ad: 'Bağlantıyla', ic: '<path d="M-6,4 L4,-6 M-9,-1 l-3,3 a5 5 0 0 0 7,7 l3,-3 M9,1 l3,-3 a5 5 0 0 0 -7,-7 l-3,3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' },
  ];
  let way = null, sent = false, busy = false, code = null, codeSig = null;
  function sendOpen() { sending = true; way = null; sent = false; $('tyMsg').textContent = ''; body.classList.add('ty-sending'); $('tySend').classList.remove('hidden'); update(); }
  function sendClose() { sending = false; body.classList.remove('ty-sending'); $('tySend').classList.add('hidden'); $('tyTitle2').classList.add('hidden'); update(); }
  function sendDraw() {
    const t2 = $('tyTitle2'); t2.classList.remove('hidden');
    swap(t2, sent ? 'Gönderildi' : 'Kime gitsin?');
    $('tyWays').innerHTML = WAYS.map(w => `<button class="ty-way${way === w.k ? ' on' : ''}" data-way="${w.k}" aria-pressed="${way === w.k}"><span class="ty-wc"><svg viewBox="-20 -20 40 40" aria-hidden="true">${w.ic}</svg><i class="ty-tick">✓</i></span><b>${w.ad}</b></button>`).join('')
      + '<button class="ty-sx" id="tySx" aria-label="Vazgeç"><svg><use href="#i-close"/></svg></button>';
    const txt = busy ? 'Hazırlanıyor…' : sent ? 'Tamam' : way ? 'Gönder' : 'Birini seç';
    swap($('tyGoT'), txt);
    $('tyGo').classList.toggle('ty-text', !way && !sent);
    $('tyGo').setAttribute('aria-disabled', !way && !sent ? 'true' : 'false');
  }
  $('tySend').addEventListener('click', e => {
    if (e.target.closest('#tySx')) { sendClose(); return; }
    const w = e.target.closest('[data-way]'); if (!w || busy) return;
    way = way === w.dataset.way ? null : w.dataset.way; sent = false; $('tyMsg').textContent = ''; sendDraw();
  });
  async function shareOut(data) {
    if (navigator.share) { try { await navigator.share(data); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
    try { await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join(' ')); U.toast('Kopyalandı. Sporcuna yapıştırıp gönder.'); return true; } catch (e) { return null; }
  }
  async function sendGo() {
    if (busy) return;
    if (sent) { sendClose(); return; }
    if (!way) return;
    const d = U.doc(), ad = `${d.title || 'Taktik'} · Arvoyo Sailing`, msg = $('tyMsg');
    busy = true; sendDraw();
    try {
      if (way === 'link') {
        try { if (window.SailTrack) SailTrack.log('taktik_watch_link', {}); } catch (e) { /* yok */ }
        const url = T.watchUrl(d), ok = await shareOut({ title: ad, url });
        if (ok === null) msg.textContent = url;
        sent = !!ok;
      } else {
        const sg = sigNow();
        if (!code || codeSig !== sg) { code = await T.cloud.share(d); codeSig = sg; try { if (window.SailTrack) SailTrack.log('taktik_code', { code }); } catch (e) { /* yok */ } }
        msg.innerHTML = `<span class="ty-code">${code}</span>`;
        const ok = await shareOut({ title: ad, text: `Taktik kodu: ${code}`, url: T.cloud.link(code) });
        sent = !!ok;
      }
    } catch (e) {
      msg.textContent = e && e.code === 'not-coach' ? 'Kod için antrenör hesabıyla gir. Bağlantıyla gönderebilirsin.'
        : (window.SailTaskData && SailTaskData.isDenied(e)) ? 'Kod oluşturulamadı: izin yok.' : 'Gönderilemedi. İnternetini kontrol et.';
    }
    busy = false; sendDraw();
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sending) sendClose(); else if (e.key === 'Escape' && playing) playEnd(); });

  // ---------- akan rüzgar çizgileri (soluk; sayfa gizliyken ve oynatıcı açıkken durur) ----------
  const cv = $('tyFlow'), cx = cv.getContext('2d');
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fw = 0, fh = 0, dpr = 1, parts = [], raf = 0, lastT = 0;
  function flowSize() {
    const r = stage.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
    if (Math.round(r.width) === fw && Math.round(r.height) === fh) return;
    fw = Math.round(r.width); fh = Math.round(r.height);
    cv.width = fw * dpr; cv.height = fh * dpr;
    const n = Math.round(Math.min(46, Math.max(18, fw * fh / 26000)));
    parts = Array.from({ length: n }, () => ({ x: Math.random() * fw, y: Math.random() * fh, a: Math.random() }));
    frame(performance.now());
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.1, lastT ? (now - lastT) / 1000 : 0); lastT = now;
    const d = U.doc(), dir = E.fwd(d.wind + 180), sp = 18 + d.kn * 2.2, L = 34 + d.kn * 1.4;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, fw, fh);
    cx.lineWidth = 1.6; cx.lineCap = 'round';
    for (const p of parts) {
      p.x += dir.x * sp * dt; p.y += dir.y * sp * dt; p.a += dt * 0.25;
      if (p.x < -L || p.x > fw + L || p.y < -L || p.y > fh + L || p.a > 1) {   // rüzgarüstü kenardan yeniden gir
        p.a = 0;
        if (Math.abs(dir.x) > Math.abs(dir.y)) { p.x = dir.x > 0 ? -L / 2 + Math.random() * fw * .3 : fw + L / 2 - Math.random() * fw * .3; p.y = Math.random() * fh; }
        else { p.y = dir.y > 0 ? -L / 2 + Math.random() * fh * .3 : fh + L / 2 - Math.random() * fh * .3; p.x = Math.random() * fw; }
        p.x += (Math.random() - .5) * 40; p.y += (Math.random() - .5) * 40;
      }
      const al = Math.sin(Math.PI * Math.min(1, p.a)) * 0.16;
      const g = cx.createLinearGradient(p.x - dir.x * L, p.y - dir.y * L, p.x, p.y);
      g.addColorStop(0, 'rgba(210,232,255,0)'); g.addColorStop(1, `rgba(210,232,255,${al.toFixed(3)})`);
      cx.strokeStyle = g; cx.beginPath(); cx.moveTo(p.x - dir.x * L, p.y - dir.y * L); cx.lineTo(p.x, p.y); cx.stroke();
    }
    if (!still && !document.hidden && !U.pvOpen()) setTimeout(() => { if (!raf) raf = requestAnimationFrame(frame); }, 33);   // ~30 kare/sn yeter
    else lastT = 0;
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !raf) { lastT = 0; raf = requestAnimationFrame(frame); } });
  setInterval(() => { if (!raf && !lastT && !document.hidden && !U.pvOpen() && !still) raf = requestAnimationFrame(frame); }, 1500);   // oynatıcı kapanınca yeniden başlar

  addEventListener('resize', () => { layout(); });
  if (window.ResizeObserver) new ResizeObserver(layout).observe(document.querySelector('.tk-top'));
  layout(); update();
  setTimeout(layout, 300);
})();
