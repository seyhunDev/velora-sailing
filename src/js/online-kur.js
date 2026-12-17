/* Canlı yarış: yarışı görsel kurma (kullanıcı 2026-12-17: "parkuru ben oluşturacağım, bir yerden seçmeyeceğim; normal bir
   yarış gibi hazır gelsin, ben değiştireyim; rüzgarsa rüzgar, parkursa parkur görsel olarak gösterilsin").
   Oda açma formu = solda canlı parkur önizlemesi (şamandıralar ve start hattının uçları parmakla sürüklenir), sağda
   bölümler: Parkur · Rüzgar · Start · Deniz · Oda. Her bölüm önizlemede kendi katmanını öne çıkarır.
   Parkur taktik biçiminde tutulur (cfg.kur: start hattı + sıralı şamandıralar, rüzgar üstten = 0°) ve odada
   sim-core courseFromTaktik ile kurulur: şamandıralar sırayla iskeleden dönülür, finiş start hattıdır.
   online.js kullanır: NetKur.formHtml / sync / mount / toTk / roomPreview. */
(function () {
  const W = 1000, H = 680, BOY = 50;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const R = Math.PI / 180;
  const LINE0 = { pin: { x: 380, y: 600 }, boat: { x: 620, y: 600 } };
  // hazır parkurlar (rüzgar üstten): ilk açılışta Orsa-pupa seçili gelir
  const PRESETS = [
    { id: 'orsapupa', name: 'Orsa-pupa', sub: '1 orsa, 2 rüzgaraltı, finiş', marks: [{ x: 500, y: 70 }, { x: 500, y: 500 }] },
    { id: 'ucgen', name: 'Üçgen', sub: 'orsa, geniş apaz, apaz', marks: [{ x: 500, y: 70 }, { x: 800, y: 290 }, { x: 500, y: 500 }] },
    { id: 'trapez', name: 'Trapez', sub: 'orsa, apaz, pupa', marks: [{ x: 560, y: 70 }, { x: 250, y: 150 }, { x: 250, y: 500 }] },
    { id: 'orsa', name: 'Kısa orsa', sub: 'start, 1 orsa, dönüş', marks: [{ x: 500, y: 180 }] }
  ];
  const presetDoc = id => { const p = PRESETS.find(x => x.id === id) || PRESETS[0]; return { tip: p.id, line: JSON.parse(JSON.stringify(LINE0)), marks: p.marks.map(m => ({ ...m })) }; };
  const kurOf = c => (c.kur && c.kur.line && c.kur.marks && c.kur.marks.length ? c.kur : (c.kur = presetDoc(c.kurTip)));
  const FLAGS = {
    P: 'Klasik start: hattı erken geçen geri dönüp yeniden start eder.',
    I: 'Son dakikada hattı erken geçen, uçlardan birinin dışından dolaşıp döner.',
    Z: 'Son dakikada üçgende yakalanan %20 ceza alır.',
    U: 'Son dakikada üçgende yakalanan diskalifiye olur (dönüş yok).',
    Siyah: 'Son dakikada üçgende yakalanan diskalifiye, yeniden startta da yarışamaz.'
  };
  const biasTxt = b => (!b ? 'Hatta dik' : `${b < 0 ? 'Pin' : 'Hakem botu'} ${Math.abs(b)}°`);
  const biasSub = b => (!b ? 'iki uç eşit' : `${b < 0 ? 'pin' : 'hakem botu'} ucu avantajlı`);

  // taktik biçimine (sim-core courseFromTaktik): rüzgar = hatta göre açı, sağanak = sert rüzgar bölgesi
  function toTk(c) {
    const k = kurOf(c);
    const zones = [];
    const mid = { y: (k.line.pin.y + Math.min(...k.marks.map(m => m.y))) / 2 };
    const gz = x => ({ sh: 'c', x, y: Math.round(mid.y), r: 150, d: c.bias || 0, kn: Math.min(30, (c.windKn || 8) + 5) });
    if (c.gust === 'sol' || c.gust === 'iki') zones.push(gz(230));
    if (c.gust === 'sag' || c.gust === 'iki') zones.push(gz(770));
    return { title: 'Canlı yarış parkuru', wind: c.bias || 0, kn: c.windKn || 8, cls: c.cls || 'optimist',
      line: { pin: { ...k.line.pin }, boat: { ...k.line.boat } }, marks: k.marks.map(m => ({ x: Math.round(m.x), y: Math.round(m.y) })), zones };
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function lens(c) {
    const k = kurOf(c), s = c.tkK || 1.5, mid = { x: (k.line.pin.x + k.line.boat.x) / 2, y: (k.line.pin.y + k.line.boat.y) / 2 };
    return { line: Math.round(dist(k.line.pin, k.line.boat) * s / BOY), up: Math.round(dist(mid, k.marks[0]) * s / BOY) };
  }

  // ---------- Önizleme (SVG) ----------
  // focus: parkur | ruzgar | start | deniz | oda → o bölümün katmanı öne çıkar
  function flagSvg(f, x, y, s) {
    const g = (inner) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0v-56" stroke="#26262a" stroke-width="3"/><g transform="translate(0 -56)">${inner}<rect width="44" height="30" fill="none" stroke="#26262a" stroke-width="1.5"/></g></g>`;
    if (f === 'P') return g('<rect width="44" height="30" fill="#1d4ed8"/><rect x="13" y="8" width="18" height="14" fill="#fff"/>');
    if (f === 'I') return g('<rect width="44" height="30" fill="#facc15"/><circle cx="22" cy="15" r="8" fill="#111"/>');
    if (f === 'Z') return g('<path d="M0 0h44L22 15Z" fill="#facc15"/><path d="M44 0v30L22 15Z" fill="#1d4ed8"/><path d="M0 30h44L22 15Z" fill="#dc2626"/><path d="M0 0v30l22-15Z" fill="#111"/>');
    if (f === 'U') return g('<rect width="44" height="30" fill="#fff"/><rect width="22" height="15" fill="#dc2626"/><rect x="22" y="15" width="22" height="15" fill="#dc2626"/>');
    return g('<rect width="44" height="30" fill="#111"/>');
  }
  function boatShape(x, y, h, col, sc) {
    return `<g transform="translate(${x} ${y}) rotate(${h}) scale(${sc || 1})"><path d="M0 -22C9 -12 10 8 7 20H-7C-10 8 -9 -12 0 -22Z" fill="#fff" stroke="${col}" stroke-width="2.5"/><path d="M0 -10V14" stroke="${col}" stroke-width="2.5" stroke-linecap="round"/></g>`;
  }
  function previewSvg(c, o) {
    o = o || {};
    const k = kurOf(c), f = o.focus || 'parkur', b = c.bias || 0, mid = { x: (k.line.pin.x + k.line.boat.x) / 2, y: (k.line.pin.y + k.line.boat.y) / 2 };
    const dim = x => (o.thumb || f === 'all' ? '' : f === x ? ' kp-on' : ' kp-dim');
    const pts = [mid, ...k.marks, mid];
    // rüzgar okları (ızgara, rüzgarın geldiği yöne dönük); kalınlık hızla
    const sw = 2 + Math.min(4, ((c.windKn || 8) - 4) / 3.5);
    let arrows = '';
    for (let y = o.thumb ? 40 : -320; y < (o.thumb ? H : H + 320); y += 120) for (let x = o.thumb ? 60 : -500; x < (o.thumb ? W : W + 500); x += 140) {
      const xx = x + ((y / 120) % 2) * 70;
      arrows += `<g transform="translate(${xx} ${y}) rotate(${b})"><path d="M0 -26V22M-8 12 0 24 8 12" fill="none" stroke-width="${sw.toFixed(1)}"/></g>`;
    }
    const shift = c.shiftDir ? c.shiftDir * c.shiftDeg : 0;
    let zones = '';
    if (!o.thumb) for (const z of toTk(c).zones) zones += `<g class="kp-gust${dim('deniz')}"><circle cx="${z.x}" cy="${z.y}" r="${z.r}"/><text x="${z.x}" y="${z.y + 10}">+5 kn</text></g>`;
    let cur = '';
    if (!o.thumb && c.cur) for (const [x, y] of [[90, 130], [910, 130], [90, 560], [910, 560]]) cur += `<g transform="translate(${x} ${y}) rotate(${b})"><path d="M-14 -10 0 4 14 -10M-14 6 0 20 14 6" fill="none"/></g>`;
    const route = `<path class="kp-route" d="M${pts.map(p => `${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join('L')}"/>`;
    const legArrows = pts.slice(0, -1).map((p, i) => { const q = pts[i + 1], a = Math.atan2(q.y - p.y, q.x - p.x) / R + 90; return `<g transform="translate(${((p.x + q.x) / 2).toFixed(0)} ${((p.y + q.y) / 2).toFixed(0)}) rotate(${a.toFixed(0)})"><path class="kp-legarr" d="M-10 8 0 -6 10 8"/></g>`; }).join('');
    const marks = k.marks.map((m, i) => `<g class="kp-mark" data-h="m${i}" transform="translate(${m.x.toFixed(0)} ${m.y.toFixed(0)})">
        ${o.edit ? '<circle class="kp-hit" r="46"/>' : ''}<path class="kp-round" d="M26 -10A28 28 0 1 0 22 18"/><path class="kp-round-h" d="M14 12 22 18 26 8"/>
        <circle class="kp-buoy" r="15"/><text class="kp-no" y="7">${i + 1}</text></g>`).join('');
    const lineEl = `<g class="kp-line${dim('start')}"><path class="kp-lnx" d="M${k.line.pin.x} ${k.line.pin.y}L${k.line.boat.x} ${k.line.boat.y}"/>
        <g data-h="pin" transform="translate(${k.line.pin.x} ${k.line.pin.y})">${o.edit ? '<circle class="kp-hit" r="46"/>' : ''}<circle class="kp-pin" r="11"/>${o.thumb ? '' : '<text class="kp-lbl" y="44">Pin</text>'}</g>
        <g data-h="boat" transform="translate(${k.line.boat.x} ${k.line.boat.y})">${o.edit ? '<circle class="kp-hit" r="46"/>' : ''}<path class="kp-cb" d="M-16 -24h32v40l-16 16-16-16Z"/>${o.thumb ? '' : '<text class="kp-lbl" y="58">Hakem botu</text>'}</g>
        ${o.thumb ? '' : flagSvg(c.flag || 'P', k.line.boat.x + 22, k.line.boat.y - 20, 0.9)}
        ${o.thumb ? '' : `<g class="kp-clock" transform="translate(${k.line.boat.x + 96} ${k.line.boat.y - 46})"><rect x="-44" y="-22" width="88" height="40" rx="20"/><text y="8">${Math.floor((c.pre || 180) / 60)}:00</text></g>`}</g>`;
    const ghost = !o.thumb && (shift || c.osc) ? `<g class="kp-ghost${dim('ruzgar')}" transform="translate(500 330)"><g class="kp-swing" style="--a:${b}deg;--b:${b + (shift || c.osc)}deg${c.osc && !shift ? `;--c:${b - c.osc}deg` : ''}"><path d="M0 -120V80M-22 50 0 86 22 50"/></g></g>` : '';
    const boat = o.thumb ? '' : `<g class="kp-runner${dim('parkur')}">${boatShape(0, 0, 0, '#2f6f5e', 0.9)}</g>`;
    const len = o.thumb ? '' : (() => { const L = lens(c); return `<g class="kp-len${dim('parkur')}"><text x="${(mid.x + k.marks[0].x) / 2 + 26}" y="${(mid.y + k.marks[0].y) / 2}">${L.up} boy</text></g>`; })();
    return `<svg class="kp-svg${o.thumb ? ' kp-thumb' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" data-f="${f}">
      ${o.thumb ? `<rect class="kp-sea" width="${W}" height="${H}" rx="40"/>` : `<rect class="kp-sea" x="-600" y="-400" width="${W + 1200}" height="${H + 800}"/>`}
      <g class="kp-wind${dim('ruzgar')}"><g class="kp-drift" style="--dx:${(-Math.sin(b * R) * 120).toFixed(1)}px;--dy:${(Math.cos(b * R) * 120).toFixed(1)}px">${arrows}</g></g>
      ${zones}<g class="kp-cur${dim('deniz')}">${cur}</g>${ghost}
      <g class="kp-course${dim('parkur')}">${route}${legArrows}${len}</g>
      ${lineEl}<g class="kp-marks${dim('parkur')}">${marks}</g>${boat}
    </svg>`;
  }

  // ---------- Bölümler ----------
  const ICON = {
    parkur: '<path d="M5 19 12 5l7 14M12 5v14"/><circle cx="12" cy="5" r="2"/>',
    ruzgar: '<path d="M3 8h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 18h7"/>',
    start: '<path d="M6 21V4m0 1h10l-2 3.5L16 12H6"/>',
    deniz: '<path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M12 3l3 6H9Z"/>',
    oda: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .6 3.2 2.5 3.6 5.5"/>'
  };
  const TABS = [['parkur', 'Parkur'], ['ruzgar', 'Rüzgar'], ['start', 'Start'], ['deniz', 'Deniz'], ['oda', 'Oda']];
  const seg = (k, opts) => `<div class="seg kp-seg" data-k="${k}">${opts.map(([v, t]) => `<button data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
  const row = (k, lbl, inner, dep) => `<div class="kp-row" data-row="${k}"${dep ? ` data-dep="${dep}"` : ''}><span class="kp-rl">${lbl}</span>${inner}</div>`;
  function panelHtml(c, h) {
    const P = PRESETS.map(p => `<button class="kp-pre" data-pre="${p.id}"><span class="kp-pre-i">${previewSvg({ ...c, kur: presetDoc(p.id), kurTip: p.id }, { thumb: true })}</span><b>${p.name}</b><small>${p.sub}</small></button>`).join('');
    const flags = Object.keys(FLAGS).map(f => `<button class="kp-flag" data-v="${f}"><svg viewBox="-6 -64 58 70" aria-hidden="true">${flagSvg(f, 0, 0, 1)}</svg><b>${f === 'Siyah' ? 'Siyah' : f}</b></button>`).join('');
    return `<div class="kp-tabs" role="tablist">${TABS.map(([id, t]) => `<button role="tab" data-ktab="${id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg><span>${t}</span></button>`).join('')}</div>
      <div class="kp-pane" data-pane="parkur">
        <div class="kp-pres">${P}</div>
        <p class="kp-hint">Şamandıraları ve start hattının uçlarını önizlemede <b>parmağınla sürükle</b>. Sırayla dönülür, hepsi iskeleden; son şamandıradan sonra finiş start hattıdır.</p>
        <div class="kp-btns"><button class="tb" data-kact="addMark">+ Şamandıra</button><button class="tb" data-kact="delMark">Son şamandırayı sil</button><button class="tb" data-kact="resetCourse">Baştan</button></div>
        ${row('tkK', 'Parkur boyu', seg('tkK', [[1, 'Kısa'], [1.5, 'Orta'], [2, 'Uzun'], [3, 'Çok uzun']]))}
        <p class="kp-len-txt" id="kpLen"></p>
      </div>
      <div class="kp-pane" data-pane="ruzgar">
        <div class="kp-dialrow">
          <button class="kp-rot" data-kact="biasL" aria-label="Rüzgarı sola çevir"><svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>
          <div class="kp-dial" id="kpDial"></div>
          <button class="kp-rot" data-kact="biasR" aria-label="Rüzgarı sağa çevir"><svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg></button>
          <div class="kp-dialtxt"><b id="kpBias"></b><small id="kpBiasSub"></small></div>
        </div>
        ${row('windKn', 'Rüzgar hızı', seg('windKn', [4, 6, 8, 10, 12, 15, 18].map(v => [v, v + ' kn'])))}
        ${row('shiftDir', 'Rüzgar dönüşü', seg('shiftDir', [[0, 'Yok'], [-1, '↺ Sola'], [1, 'Sağa ↻']]))}
        ${row('shiftDeg', 'Ne kadar', seg('shiftDeg', [[5, '5°'], [10, '10°'], [15, '15°'], [20, '20°'], [30, '30°']]), 'shift')}
        ${row('shiftAt', 'Ne zaman', seg('shiftAt', [[0, 'Start\'ta'], [1, '1 dk'], [2, '2 dk'], [3, '3 dk'], [5, '5 dk']]), 'shift')}
        ${row('shiftRamp', 'Nasıl', seg('shiftRamp', [[40, 'Birden'], [180, 'Yavaş yavaş']]), 'shift')}
        ${row('osc', 'Sağa sola salınım', seg('osc', [[0, 'Yok'], [5, '±5°'], [10, '±10°']]))}
        ${row('oscPer', 'Ne sıklıkla', seg('oscPer', [[1, '1 dk'], [2, '2 dk'], [4, '4 dk']]), 'osc')}
      </div>
      <div class="kp-pane" data-pane="start">
        ${row('pre', 'Geri sayım', seg('pre', [[60, '1 dk'], [120, '2 dk'], [180, '3 dk'], [300, '5 dk']]))}
        <div class="kp-row kp-row-col"><span class="kp-rl">Hazırlık bayrağı</span><div class="seg kp-flags" data-k="flag">${flags}</div><p class="kp-hint" id="kpFlag"></p></div>
      </div>
      <div class="kp-pane" data-pane="deniz">
        ${row('gust', 'Sağanak (sert rüzgar)', seg('gust', [['yok', 'Yok'], ['sol', 'Solda'], ['sag', 'Sağda'], ['iki', 'İki yanda']]))}
        ${row('cur', 'Akıntı', seg('cur', [[0, 'Yok'], [1, 'Hafif'], [2, 'Orta'], [3, 'Güçlü']]))}
        <p class="kp-hint">Sağanakta rüzgar 5 knot daha serttir. Akıntı rüzgarla aynı yönden gelir, tekneleri rüzgaraltına taşır.</p>
      </div>
      <div class="kp-pane" data-pane="oda">
        <div class="kp-grid2">
          <label><span>Oda adı</span><input id="nfName" class="name-in dlg-in" maxlength="30" value="${esc(c.name)}"></label>
          <label><span>Adın (teknende görünür)</span><input id="netName" class="name-in dlg-in" maxlength="18" autocomplete="off" value="${esc(h.nm)}"></label>
          <label><span>Oda kodu</span><input id="nfCode" class="name-in dlg-in net-code" maxlength="6" value="${esc(c.code)}"></label>
          <label><span>Şifre</span><input id="nfPass" class="name-in dlg-in" maxlength="30" value="${esc(c.pass)}" placeholder="en az 3 harf"></label>
        </div>
        ${row('max', 'Katılımcı sınırı', seg('max', [2, 4, 6, 8, 10, 12, 16].map(v => [v, String(v)])))}
        ${row('cls', 'Tekne sınıfı', seg('cls', h.classes))}
        <p class="kp-hint">Sporculara oda kodunu ve şifreyi söyle ya da açtıktan sonra bağlantıyı gönder.</p>
      </div>`;
  }
  function formHtml(c, h) {
    kurOf(c);
    return `<div class="kp">
      <div class="kp-stage" id="kpStage">${previewSvg(c, { edit: true, focus: h.tab })}<div class="kp-tag" id="kpTag"></div></div>
      <div class="kp-side" id="kpSide">${panelHtml(c, h)}</div>
    </div>`;
  }
  const TAGS = {
    parkur: c => `${PRESETS.find(p => p.id === kurOf(c).tip) ? PRESETS.find(p => p.id === kurOf(c).tip).name : 'Kendi parkurun'} · ${kurOf(c).marks.length} şamandıra`,
    ruzgar: c => `${c.windKn} kn · ${biasTxt(c.bias || 0)}${c.shiftDir ? ` · ${c.shiftAt ? c.shiftAt + '. dk' : 'start\'ta'} ${c.shiftDeg}° ${c.shiftDir > 0 ? 'sağa' : 'sola'}` : ''}${c.osc ? ` · ±${c.osc}° salınım` : ''}`,
    start: c => `${Math.floor(c.pre / 60)} dk geri sayım · ${c.flag === 'Siyah' ? 'siyah' : c.flag} bayrağı`,
    deniz: c => `${c.gust === 'yok' ? 'sağanak yok' : 'sağanak ' + ({ sol: 'solda', sag: 'sağda', iki: 'iki yanda' })[c.gust]} · ${['akıntı yok', 'hafif akıntı', 'orta akıntı', 'güçlü akıntı'][c.cur || 0]}`,
    oda: c => `${c.max} kişiye kadar · ${c.cls === 'optimist' ? 'Optimist' : String(c.cls).toUpperCase()}`
  };
  // değişince: düğmelerin seçili hali, gizli satırlar, önizleme, etiket
  function sync(root, c, tab) {
    if (!root) return;
    root.querySelectorAll('.kp-seg[data-k], .kp-flags[data-k]').forEach(sg => { const k = sg.dataset.k; [...sg.children].forEach(b => b.classList.toggle('on', b.dataset.v === String(c[k]))); });
    root.querySelectorAll('[data-dep]').forEach(r => r.classList.toggle('hidden', r.dataset.dep === 'shift' ? !c.shiftDir : !c.osc));
    root.querySelectorAll('[data-ktab]').forEach(b => b.classList.toggle('on', b.dataset.ktab === tab));
    root.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('hidden', p.dataset.pane !== tab));
    root.querySelectorAll('[data-pre]').forEach(b => b.classList.toggle('on', b.dataset.pre === kurOf(c).tip));
    const st = root.querySelector('#kpStage');
    if (st) { const old = st.querySelector('svg.kp-svg'); const t = document.createElement('div'); t.innerHTML = previewSvg(c, { edit: true, focus: tab }); old.replaceWith(t.firstElementChild); runner(st, c); }
    const set = (id, v) => { const e = root.querySelector('#' + id); if (e) e.innerHTML = v; };
    set('kpTag', esc(TAGS[tab](c)));
    set('kpBias', esc(biasTxt(c.bias || 0))); set('kpBiasSub', esc(biasSub(c.bias || 0)));
    set('kpDial', `<svg viewBox="-60 -60 120 120"><circle r="54" class="kp-dial-c"/><path d="M-30 30H30" class="kp-dial-line"/><circle cx="-30" cy="30" r="4" class="kp-dial-pin"/><rect x="26" y="25" width="9" height="10" class="kp-dial-cb"/><g transform="rotate(${c.bias || 0})"><path d="M0 -50V14M-9 2 0 16 9 2" class="kp-dial-arr"/></g></svg>`);
    set('kpFlag', `<b>${c.flag === 'Siyah' ? 'Siyah bayrak' : c.flag + ' bayrağı'}:</b> ${esc(FLAGS[c.flag] || '')}`);
    const L = lens(c); set('kpLen', `Orsa ayağı yaklaşık <b>${L.up} boy</b>, start hattı <b>${L.line} boy</b> (tekne boyu).`);
  }
  // önizlemede rotayı dolaşan tekne
  function runner(st, c) {
    const g = st.querySelector('.kp-runner'), path = st.querySelector('.kp-route'); if (!g || !path) return;
    if (st._raf) cancelAnimationFrame(st._raf);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { g.style.display = 'none'; return; }
    const L = path.getTotalLength(), T0 = performance.now(), dur = Math.max(6000, L * 9);
    const step = now => {
      if (!st.isConnected) return;
      const u = ((now - T0) % dur) / dur, p = path.getPointAtLength(u * L), q = path.getPointAtLength(Math.min(L, u * L + 4));
      const h = Math.atan2(q.y - p.y, q.x - p.x) / R + 90;
      g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${h.toFixed(0)})`);
      st._raf = requestAnimationFrame(step);
    };
    st._raf = requestAnimationFrame(step);
  }
  // sürükleme ve bölüm düğmeleri (online.js'in ortak .seg işleyicisi data-k düğmelerini zaten yazar)
  function mount(root, getC, save, setTab) {
    const st = root.querySelector('#kpStage'); if (!st) return;
    let drag = null;
    const toSvg = (e) => { const svg = st.querySelector('svg.kp-svg'), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
    st.addEventListener('pointerdown', e => {
      const h = e.target.closest('[data-h]'); if (!h) return;
      e.preventDefault(); drag = h.dataset.h; st.setPointerCapture(e.pointerId); st.classList.add('dragging'); setTab('parkur', true);
    });
    st.addEventListener('pointermove', e => {
      if (!drag) return;
      const c = getC(), k = kurOf(c), p = toSvg(e), x = clamp(p.x, 30, W - 30), y = clamp(p.y, 30, H - 30);
      if (drag === 'pin' || drag === 'boat') k.line[drag] = { x, y };
      else k.marks[+drag.slice(1)] = { x, y };
      k.tip = 'kendi';
      const svg = st.querySelector('svg.kp-svg'), t = document.createElement('div');
      t.innerHTML = previewSvg(c, { edit: true, focus: 'parkur' }); svg.replaceWith(t.firstElementChild);
      const tag = root.querySelector('#kpTag'); if (tag) tag.textContent = TAGS.parkur(c);
    });
    const end = () => { if (!drag) return; drag = null; st.classList.remove('dragging'); save(); };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    root.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      const c = getC();
      if (t.dataset.ktab) { setTab(t.dataset.ktab); return; }
      if (t.dataset.pre) { c.kur = presetDoc(t.dataset.pre); c.kurTip = t.dataset.pre; save(); return; }
      const a = t.dataset.kact; if (!a) return;
      const k = kurOf(c);
      if (a === 'biasL' || a === 'biasR') { c.bias = clamp((c.bias || 0) + (a === 'biasL' ? -5 : 5), -20, 20); save(); }
      else if (a === 'addMark' && k.marks.length < 6) { const l = k.marks[k.marks.length - 1]; k.marks.push({ x: clamp(l.x + (l.x < 500 ? 180 : -180), 60, 940), y: clamp(l.y - 60, 60, 520) }); k.tip = 'kendi'; save(); }
      else if (a === 'delMark' && k.marks.length > 1) { k.marks.pop(); k.tip = 'kendi'; save(); }
      else if (a === 'resetCourse') { c.kur = presetDoc(c.kurTip || 'orsapupa'); save(); }
    });
    runner(st, getC());
  }
  // Taktik oluştur → "Bu parkurla canlı yarış": taktiğin hattı ve şamandıraları rüzgar üstte olacak biçimde çevrilip sahaya sığdırılır
  function fromTaktik(d) {
    if (!d || !d.line || !d.marks || !d.marks.length) return null;
    const w = -(+d.wind || 0) * R, cs = Math.cos(w), sn = Math.sin(w);
    const rot = p => ({ x: (p.x - 500) * cs - (p.y - 340) * sn, y: (p.x - 500) * sn + (p.y - 340) * cs });
    let pin = rot(d.line.pin), boat = rot(d.line.boat); if (pin.x > boat.x) { const t = pin; pin = boat; boat = t; }
    const ms = d.marks.slice(0, 6).map(rot), all = [pin, boat, ...ms];
    const x0 = Math.min(...all.map(p => p.x)), x1 = Math.max(...all.map(p => p.x)), y0 = Math.min(...all.map(p => p.y)), y1 = Math.max(...all.map(p => p.y));
    const sc = Math.min(1, 860 / Math.max(1, x1 - x0), 560 / Math.max(1, y1 - y0));
    const mv = p => ({ x: Math.round(500 + (p.x - (x0 + x1) / 2) * sc), y: Math.round(340 + (p.y - (y0 + y1) / 2) * sc) });
    return { kur: { tip: 'kendi', line: { pin: mv(pin), boat: mv(boat) }, marks: ms.map(mv) }, kn: +d.kn || 8, cls: d.cls || 'optimist', k: sc };
  }
  // bekleme odasında: kurulan parkurun küçük resmi (sürüklenmez)
  const roomPreview = c => (c && c.src === 'kur' ? `<div class="kp-room">${previewSvg(c, { focus: 'all' })}</div>` : '');
  window.NetKur = { fromTaktik, PRESETS, presetDoc, toTk, formHtml, sync, mount, roomPreview, lens, biasTxt, kurOf };
})();
