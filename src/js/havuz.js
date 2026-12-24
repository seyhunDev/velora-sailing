/* Yarışlar sayfası (havuz.html). Kullanıcı 2026-12-18: "tasarım çok kötü, daha kullanışlı olsun; hiç yarış yokken ve yarış
   varken farklı görünsün, kullanıcı neyin ne olduğunu anlasın; içeriği yeniden yap".
   Görünümler (#hvView):
   - Antrenör, yarış yok   → tanıtım: 3 adımda nasıl çalışır + "İlk yarışını oluştur" + kodla açma
   - Antrenör, yarış var   → "Yarışlarım" kartları (parkur çizimi, durum, sporcu/deneme, lider) + kodla açma
   - Sporcu (antrenör değil) → büyük kod kutusu; açtığı yarışlar kart olarak altında
   - Yarış ayrıntısı (#KOD) → kod + paylaş, parkur, ayarlar, sıralama (İzle, 2-4 deneme Karşılaştır), sil
   Yarış oluştur formu (js/yaris-kur.js) açıkken öteki görünümler gizlenir.
   Veri: js/gorev-data.js (SailTaskData). İzleme simülatörde: sim.html?gorev=KOD&izle=ID · &kars=ID1,ID2 */
(function () {
  const D = window.SailTaskData;
  const { esc, clock, dateTxt, setupChips, resTxt, taskSetup, closed, board, isDenied } = D;
  const $ = id => document.getElementById(id);
  const H = { denied: false, be: null, tasks: [], runs: {}, pick: {}, loading: true, err: '', codeErr: '' };
  let arm = { key: '', at: 0 };                       // silme: iki dokunuş (3 sn içinde)
  const SEEN = 'ps.hv.joined';                        // kodla açılan (başkasının) yarışlar: sonra "Katıldığın yarışlar"da çıkar
  const joined = () => (D.store.get(SEEN, []) || []).filter(D.CODE_OK);
  const remember = code => D.store.set(SEEN, [code, ...joined().filter(c => c !== code)].slice(0, 12));

  async function backend() {
    if (H.be) return H.be;
    const b = D.makeBackend();
    try { await b.init(); H.be = b; return b; } catch (e) { return null; }
  }
  const coach = () => D.isCoach(H.be);
  const own = t => !!(H.be && t.owner === H.be.uid());
  const cur = () => { const c = decodeURIComponent(location.hash.slice(1)).toUpperCase(); return D.CODE_OK(c) ? c : ''; };
  const go = code => { if (code) location.hash = code; else history.pushState(null, '', location.pathname + location.search); render(); window.scrollTo(0, 0); };
  const params = new URLSearchParams(location.search);
  let wantNew = params.has('yeni');

  function openNew() {
    if (!window.SailRaceForm) return;
    if (cur()) history.replaceState(null, '', location.pathname + location.search);
    SailRaceForm.open($('hvNew'), H.be,
      t => { H.denied = false; H.tasks = [t, ...H.tasks.filter(x => x.code !== t.code)]; H.runs[t.code] = []; H.err = ''; },
      () => { H.denied = true; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
      () => render());
    render(); window.scrollTo(0, 0);
  }
  $('hvNewBtn').addEventListener('click', openNew);

  async function load() {
    H.loading = true; render();
    const be = await backend();
    if (!be) { H.loading = false; H.err = 'Bağlantı kurulamadı. İnternetini kontrol et.'; render(); return; }
    if (coach()) {
      try { H.tasks = (await be.listMine(be.uid())).filter(t => t.kind !== 'taktik').sort((a, b) => (b.at || 0) - (a.at || 0)); }
      catch (e) { H.tasks = []; H.denied = isDenied(e); H.err = H.denied ? '' : 'Yarışlar okunamadı. İnternetini kontrol et.'; }
      await Promise.all(H.tasks.map(t => loadRuns(t.code)));
    }
    for (const code of joined()) if (!H.tasks.some(t => t.code === code)) await openCode(code, true, true);
    const c = cur();
    if (c && !H.tasks.some(t => t.code === c)) await openCode(c, true);
    H.loading = false; render();
    if (wantNew && coach()) { wantNew = false; openNew(); params.delete('yeni'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '')); }
  }
  async function loadRuns(code) {
    try { H.runs[code] = await H.be.listRuns(code); }
    catch (e) { try { H.runs[code] = H.be.uid() ? await H.be.listRuns(code, H.be.uid()) : []; } catch (x) { H.runs[code] = []; } }
  }
  async function openCode(code0, quiet, old) {
    const code = (code0 || '').trim().toUpperCase();
    const fail = m => { H.codeErr = m; if (!quiet) render(); return false; };
    if (!D.CODE_OK(code)) return fail('Kod 6 harf ya da rakam olmalı.');
    H.codeErr = '';
    const be = await backend(); if (!be) return fail('Bağlantı kurulamadı.');
    let t = null; try { t = await be.getTask(code); } catch (e) { t = null; }
    if (t && t.kind === 'taktik') return fail(`${code} bir taktik kodu: Taktik oluştur → Taktiklerim → Kodla aç.`);
    if (!t) { if (old) D.store.set(SEEN, joined().filter(c => c !== code)); return fail(`${code} kodlu yarış bulunamadı. Harfleri kontrol et.`); }
    if (!own(t)) remember(code);
    if (D.mode === 'firebase' && !be.uid()) await be.anon().catch(() => {});
    await loadRuns(code);
    H.tasks = old ? [...H.tasks, t] : [t, ...H.tasks.filter(x => x.code !== code)];
    if (!quiet) go(code);
    return true;
  }

  // ---------- Parçalar (kullanıcı 2026-12-18 v2: "banal, eski moda" → ana sayfanın DENİZ dili: büyük başlık + canlı parkur,
  // renkli geçişli kutular, soluk büyük simgeler, az yazı, yana kayan satırlar) ----------
  const S = window.SailSim;
  let artN = 0;
  // Parkur çizimi: kurulumdan start hattı, şamandıralar, finiş; rota üstünde tramola atan tekneler dolaşır (SMIL)
  function courseArt(su, anim = true) {
    su = su || {};
    const course = su.course || { type: 'trapez', lineLen: 550, markDist: 1500 };
    let L, marks, fin;
    try { S.setCourse(course); L = S.LINE; marks = (S.CRS.marks || [S.MARK]).slice(); fin = course.type === 'trapez' ? S.FIN : null; }
    catch (e) { return ''; }
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const pts = [L.pin, L.boat, ...marks, ...(fin ? [fin.pin, fin.boat] : [])];
    let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
    const span = Math.max(x1 - x0, y1 - y0), pad = span * 0.14;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    // 16:10 çerçeveye ortala
    let w = x1 - x0, h = y1 - y0;
    if (w / h < 1.6) { const nw = h * 1.6; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / 1.6; y0 -= (nh - h) / 2; h = nh; }
    const k = w / 400, r = v => +(v * k).toFixed(1);
    const s0 = mid(L.pin, L.boat), m1 = marks[0];
    const gate = marks.filter(m => /^3/.test(m.no));
    const zig = (a, b, n) => {                         // orsa ayağı: tramolalı zikzak
      const out = [], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, amp = len * 0.12;
      for (let i = 1; i < n; i++) { const t = i / n, s = i % 2 ? 1 : -1; out.push({ x: a.x + dx * t + nx * amp * s, y: a.y + dy * t + ny * amp * s }); }
      return [...out, b];
    };
    let route = [s0, ...zig(s0, m1, 5)];
    if (course.type === 'trapez' && marks[1]) {
      const g = gate.length ? mid(gate[0], gate[gate.length - 1]) : marks[2] || marks[1];
      route = route.concat([marks[1], g, fin ? mid(fin.pin, fin.boat) : s0]);
    } else route = route.concat([s0]);
    const d = 'M' + route.map(p => `${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join(' L');
    const id = 'hvr' + (++artN);
    const wv = Array.from({ length: 5 }, (_, i) => { const y = y0 + h * (0.15 + i * 0.18), x = x0 + w * (i % 2 ? 0.62 : 0.1);
      return `<path d="M${x} ${y} q${r(10)} ${r(-5)} ${r(20)} 0 t${r(20)} 0" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="${r(1.4)}" stroke-linecap="round"/>`; }).join('');
    const boatP = `M${r(9)} 0 L${r(-7)} ${r(-4.5)} L${r(-5)} 0 L${r(-7)} ${r(4.5)} Z`;
    const boats = anim ? [['#ff8a6a', 0], ['#ffffff', 1.6], ['#9fd8ff', 3.2]].map(([c, o]) =>
      `<path d="${boatP}" fill="${c}"><animateMotion dur="16s" begin="-${o}s" repeatCount="indefinite" rotate="auto"><mpath href="#${id}"/></animateMotion></path>`).join('') : '';
    const lbl = m => /^3[SP]$/.test(m.no) ? (m === gate[gate.length - 1] ? '3' : '') : m.no;
    const mk = marks.map(m => `<circle cx="${m.x}" cy="${m.y}" r="${r(5.5)}" fill="#ff8a6a" stroke="#fff" stroke-width="${r(1.4)}"/>
      <text x="${m.x + r(10)}" y="${m.y + r(4)}" font-size="${r(11)}" fill="rgba(255,255,255,.8)" font-weight="600">${esc(lbl(m))}</text>`).join('');
    const fl = fin ? `<line x1="${fin.pin.x}" y1="${fin.pin.y}" x2="${fin.boat.x}" y2="${fin.boat.y}" stroke="#86efac" stroke-width="${r(2)}" stroke-dasharray="${r(5)} ${r(4)}"/>` : '';
    const wd = su.wind || 0, ax = x0 + w - r(26), ay = y0 + r(26);
    return `<svg class="hv-art-svg" viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      ${wv}
      <path id="${id}" d="${d}" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="${r(1.6)}" stroke-dasharray="${r(4)} ${r(5)}" stroke-linejoin="round"/>
      <line x1="${L.pin.x}" y1="${L.pin.y}" x2="${L.boat.x}" y2="${L.boat.y}" stroke="#fff" stroke-width="${r(2)}" stroke-dasharray="${r(5)} ${r(4)}"/>
      <circle cx="${L.pin.x}" cy="${L.pin.y}" r="${r(4.5)}" fill="#fbbf24"/><rect x="${L.boat.x - r(4)}" y="${L.boat.y - r(8)}" width="${r(8)}" height="${r(16)}" rx="${r(3)}" fill="#dbe4f5"/>
      ${fl}${mk}${boats}
      <g transform="translate(${ax} ${ay}) rotate(${wd}) scale(${k})"><circle r="15" fill="rgba(5,15,30,.45)"/><path d="M0 -8V8M-5 3l5 5 5-5" fill="none" stroke="#9fd8ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>
    </svg>`;
  }
  function status(t) {
    const runs = H.runs[t.code] || [];
    if (closed(t)) return ['kapali', 'Kapandı'];
    if (!runs.length) return ['bekliyor', 'Sporcu bekleniyor'];
    return ['acik', 'Yarış sürüyor'];
  }
  const pill = t => { const [k, txt] = status(t); return `<span class="hv-pill ${k}">${txt}</span>`; };
  function meta(t) {
    const su = taskSetup(t) || {}, b = su.boat || {};
    const cls = D.clsName ? D.clsName(b.cls || t.cls) : '';
    return [cls, `${(su.fleet || []).length || t.boats || '?'} tekne`, `${b.windKn || t.windKn || 8} kn`].filter(Boolean).join(' · ');
  }
  const ICON = n => `<svg><use href="#${n}"/></svg>`;
  function codeForm(big) {
    return `<form class="hv-codef${big ? ' big' : ''}" data-codeform>
        <input class="hv-codein" name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="KOD" aria-label="Yarış kodu">
        <button class="hv-btn primary" type="submit" aria-label="Yarışı aç">${big ? 'Katıl' : ICON('i-arrow')}</button>
      </form>
      <p class="hv-err" ${H.codeErr ? '' : 'hidden'}>${esc(H.codeErr)}</p>`;
  }
  // satırdaki kart: büyük canlı parkur + ad (ana sayfa ders satırları gibi kutusuz)
  function card(t) {
    const runs = H.runs[t.code] || [], rows = board(runs), best = rows.find(r => r.done);
    return `<a class="hv-card" href="#${esc(t.code)}">
      <div class="hv-thumb">${courseArt(taskSetup(t))}${pill(t)}</div>
      <b>${esc(t.name || 'Yarış')}</b>
      <small>${best ? `<span class="hv-lead">${ICON('i-cup')}${esc(best.best.name)} ${clock(best.best.time)}</span> · ` : ''}${rows.length} sporcu · <span class="hv-code-s">${esc(t.code)}</span></small>
    </a>`;
  }
  const row = (title, list) => list.length ? `<section class="hv-row"><h2>${title}</h2><div class="hv-track">${list.map(card).join('')}</div></section>` : '';
  // renkli kutu (ana sayfadaki kutular gibi: koyudan açığa, soluk büyük simge)
  const tile = (cls, ic, name, sub, extra = '', tag = 'div', attrs = '') =>
    `<${tag} class="hv-tile ${cls}" ${attrs}><svg class="hv-tile-ic"><use href="#${ic}"/></svg><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}${extra}</${tag}>`;
  const joinTile = () => tile('t-join', 'i-flag', 'Kodla katıl', '', codeForm(false));

  // Henüz yarış yok
  function introView() {
    return `<section class="hv-hero">
        <div class="hv-hero-t">
          <h1>Kendi yarışını kur</h1>
          <p>Herkes aynı rüzgarda yarışır, sen kimin nerede kazandığını görürsün.</p>
          <div class="hv-hero-a"><button class="hv-btn primary big" data-act="new">${ICON('i-plus')}Yarış oluştur</button></div>
        </div>
        <div class="hv-hero-art">${courseArt({ course: { type: 'trapez', lineLen: 550, markDist: 1500 }, wind: 0 })}</div>
      </section>
      <section class="hv-tiles">
        ${joinTile()}
        ${tile('t-kur', 'i-flag', 'Kur', 'Parkur, rüzgar, sağanak')}
        ${tile('t-gonder', 'i-share', 'Gönder', '6 harfli kod')}
        ${tile('t-izle', 'i-cup', 'Karşılaştır', 'Sıralama ve tekrar')}
      </section>`;
  }
  // Yarışlar var: en yeni yarış önde, sonra satırlar
  function listView() {
    const mine = H.tasks.filter(own), other = H.tasks.filter(t => !own(t)), top = mine[0] || other[0];
    const runs = H.runs[top.code] || [], rows = board(runs), best = rows.find(r => r.done);
    return `<section class="hv-hero">
        <div class="hv-hero-t">
          <span class="hv-kick">${own(top) ? 'Son kurduğun yarış' : 'Son katıldığın yarış'}</span>
          <h1>${esc(top.name || 'Yarış')}</h1>
          <div class="hv-hero-p">${pill(top)}<span>${esc(meta(top))}</span></div>
          <div class="hv-stats">
            <div><b>${rows.length}</b><small>sporcu</small></div>
            <div><b>${runs.length}</b><small>deneme</small></div>
            <div><b>${best ? clock(best.best.time) : '–'}</b><small>${best ? esc(best.best.name) : 'lider yok'}</small></div>
          </div>
          <div class="hv-hero-a">
            <a class="hv-btn primary big" href="#${esc(top.code)}">Aç${ICON('i-arrow')}</a>
            ${own(top) ? `<button class="hv-btn glass big hv-codebtn" data-copy="${esc(D.taskLink(top.code))}" title="Bağlantıyı kopyala">${ICON('i-copy')}<span>${esc(top.code)}</span></button>` : ''}
          </div>
        </div>
        <a class="hv-hero-art" href="#${esc(top.code)}" aria-label="${esc(top.name || 'Yarış')}">${courseArt(taskSetup(top))}</a>
      </section>
      ${row('Kurduğum yarışlar', mine)}
      ${row('Katıldığım yarışlar', other)}
      <section class="hv-tiles two">
        ${joinTile()}
        ${coach() ? tile('t-yeni', 'i-plus', 'Yeni yarış', 'Parkur, rüzgar, sağanak', '', 'button', 'data-act="new"') : ''}
      </section>`;
  }
  // Sporcu (yarış kuramaz)
  function athleteView() {
    const login = window.SailAccess && SailAccess.role() === 'sahip' && D.mode === 'firebase'
      ? '<p class="hv-small">Kendi yarışlarını görmek için hesap menüsünden <b>Arvoyo hesabıyla gir</b>.</p>' : '';
    return `<section class="hv-hero">
        <div class="hv-hero-t">
          <h1>Yarışa katıl</h1>
          <p>Antrenörünün gönderdiği kodu yaz.</p>
          ${codeForm(true)}${login}
        </div>
        <div class="hv-hero-art">${courseArt({ course: { type: 'trapez', lineLen: 550, markDist: 1500 }, wind: 0 })}</div>
      </section>
      ${row('Katıldığım yarışlar', H.tasks)}`;
  }

  // Yarış ayrıntısı
  function detailView(t) {
    const su = taskSetup(t) || {}, runs = H.runs[t.code] || [], rows = board(runs), mine = own(t), pick = H.pick[t.code] || [];
    const link = D.taskLink(t.code);
    const vis = { all: 'Tekrarları herkes görür', after: 'Tekrarları gönderen görür', coach: 'Tekrarları yalnız antrenör görür' }[t.vis] || '';
    const acts = mine
      ? `<button class="hv-btn primary big" data-copy="${esc(link)}">${ICON('i-copy')}<span>Bağlantıyı kopyala</span></button>
         ${navigator.share ? `<button class="hv-btn glass big" data-share="${esc(t.code)}">${ICON('i-share')}<span>Paylaş</span></button>` : ''}`
      : closed(t) ? '' : `<a class="hv-btn primary big" href="${esc(link)}">${ICON('i-play')}<span>Yarışa başla</span></a>`;
    const hero = `<section class="hv-hero det">
        <div class="hv-hero-t">
          <a class="hv-crumb" href="#" data-act="list">${ICON('i-back')}Yarışlar</a>
          <h1>${esc(t.name || 'Yarış')}</h1>
          <div class="hv-hero-p">${pill(t)}<span>${esc(meta(t))} · ${esc(dateTxt(t.at))}${t.ownerName && !mine ? ' · ' + esc(t.ownerName) : ''}</span></div>
          <div class="hv-bigcode"><small>Yarış kodu</small><b>${esc(t.code)}</b></div>
          <div class="hv-hero-a">${acts}</div>
        </div>
        <div class="hv-hero-art">${courseArt(su)}</div>
      </section>`;
    // podyum: ilk üç
    const pod = rows.slice(0, 3).map((x, i) => `<div class="hv-pod p${i + 1}">
        <span class="hv-pod-n">${i + 1}</span><b>${esc(x.best.name)}</b>
        <strong>${x.done ? clock(x.best.time) : '–'}</strong><small>${esc(resTxt(x.best))}${x.runs.length > 1 ? ` · ${x.runs.length} deneme` : ''}</small>
        <a class="hv-btn glass sm" href="${esc(D.taskLink(t.code, '&izle=' + encodeURIComponent(x.best.id)))}">${ICON('i-play')}<span>İzle</span></a></div>`).join('');
    const cmp = runs.length > 1 ? (pick.length >= 2
      ? `<a class="hv-btn primary sm" href="${esc(D.taskLink(t.code, '&kars=' + pick.map(encodeURIComponent).join(',')))}">Karşılaştır (${pick.length})</a>`
      : `<span class="hv-hint">2-4 deneme seç, karşılaştır</span>`) : '';
    const results = rows.length ? `<section class="hv-sec">
        <div class="hv-sec-h"><h2>Sıralama</h2><div class="hv-sec-a">${cmp}<button class="hv-btn ghost sm" data-reload="${esc(t.code)}" title="Yeni gönderilenleri getir">${ICON('i-refresh')}<span>Yenile</span></button></div></div>
        <div class="hv-podium n${Math.min(3, rows.length)}">${pod}</div>
        ${boardList(t, rows, pick, mine, runs.length > 1)}
      </section>`
      : `<section class="hv-wait-tile">
          <svg class="hv-tile-ic"><use href="#i-users"/></svg>
          <b>Henüz kimse yarışmadı</b>
          <small>${mine ? 'Sporcular yarışı bitirince sıralama burada çıkar.' : 'İlk sen yarış.'}</small>
          <button class="hv-btn ghost sm" data-reload="${esc(t.code)}">${ICON('i-refresh')}<span>Yenile</span></button>
        </section>`;
    const info = `<section class="hv-sec">
        <div class="hv-sec-h"><h2>Yarış</h2></div>
        <div class="hv-chips">${setupChips(su)}<span class="rc">${D.triesOf(t)} deneme hakkı</span>${vis ? `<span class="rc">${vis}</span>` : ''}${t.due ? `<span class="rc">son gün ${esc(dateTxt(t.due))}</span>` : ''}</div>
        ${t.note ? `<p class="hv-tnote">${esc(t.note)}</p>` : ''}
        ${mine ? `<div class="hv-tools">
          <a class="hv-btn glass" href="${esc(D.taskLink(t.code, '&sporcu=1'))}" title="Sporcunun gördüğü kartı ve yarışı aç (sana hak sınırı yok)">${ICON('i-play')}<span>Kendin dene</span></a>
          <a class="hv-btn glass" href="${esc(link)}">${ICON('i-eye')}<span>Simülatörde aç</span></a>
          <button class="hv-btn ghost danger" data-deltask="${esc(t.code)}" title="Yarışı ve gönderilen bütün denemeleri sil">${ICON('i-trash')}<span>Yarışı sil</span></button>
        </div>` : ''}
      </section>`;
    return hero + results + info;
  }
  // bütün denemeler: tablo yerine satırlar
  function boardList(t, rows, pick, mine, canPick) {
    const line = (r, i, rs) => `<div class="hv-li${i == null ? ' sub' : ''}">
        ${canPick ? `<label class="hv-li-sel"><input type="checkbox" data-pick="${esc(t.code)}|${esc(r.id)}"${pick.includes(r.id) ? ' checked' : ''} aria-label="Karşılaştırmaya ekle"></label>` : ''}
        <span class="hv-li-n">${i == null ? '' : i + 1}</span>
        <span class="hv-li-name">${i == null ? `${r.n}. deneme` : `<b>${esc(r.name)}</b>`}</span>
        <span class="hv-li-time"><b>${clock(r.time)}</b><small>${esc(resTxt(r))}</small></span>
        <span class="hv-li-x"><small>Start</small>${r.startDist != null ? `${r.startDist < 0 ? 'erken ' : ''}${Math.abs(r.startDist).toFixed(1)} boy` : '–'}</span>
        <span class="hv-li-x"><small>Ceza</small>${r.pen || 0}${r.ocs ? ' · OCS' : ''}</span>
        <span class="hv-li-x"><small>Tramola</small>${r.tacks ?? '–'}</span>
        <span class="hv-li-a"><a class="hv-btn glass sm" href="${esc(D.taskLink(t.code, '&izle=' + encodeURIComponent(r.id)))}">${ICON('i-play')}<span>İzle</span></a>${mine ? `<button class="hv-btn ghost sm icon-only" data-delrun="${esc(t.code)}|${esc(r.id)}" title="Bu denemeyi sil" aria-label="Bu denemeyi sil">${ICON('i-trash')}</button>` : ''}</span>
      </div>`;
    return `<div class="hv-list">${rows.map((x, i) => line(x.best, i) + x.runs.filter(r => r !== x.best).map(r => line(r, null)).join('')).join('')}</div>`;
  }

  // Firestore kuralı yayında değil / eski: site sahibine kurulum kartı, diğerlerine kısa not
  function setupCard() {
    if (!(window.SailAccess && SailAccess.role() === 'sahip')) return '<b>Yarışlar şu an açılamıyor.</b> Site sahibinin Firebase kurallarını güncellemesi gerekiyor; biraz sonra tekrar dene.';
    return `<b>Yarışlar için Firestore kuralı gerekli.</b>
      <ol class="hv-steps">
        <li>Kurallar Velora deposunda: <code>firestore.rules</code> (Velora Sailing bölümü). Orada: <code>pbcopy &lt; firestore.rules</code></li>
        <li><a href="https://console.firebase.google.com/project/${D.PROJECT}/firestore/rules" target="_blank" rel="noopener">Firebase konsolunda Firestore → Kurallar</a>: hepsini seç, yapıştır, <b>Yayınla</b>. 1 dakika bekle, bu sayfayı yenile.</li>
      </ol>
      <div class="hv-rules-h"><span>Velora Sailing bölümü (kontrol için)</span><button class="tb" id="hvCopyRules">Kopyala</button></div>
      <pre class="hv-rules" id="hvRules">${esc(D.rulesText())}</pre>`;
  }
  function render() {
    const note = $('hvNote'), view = $('hvView'), c = coach();
    const formOpen = !!(window.SailRaceForm && SailRaceForm.isOpen && SailRaceForm.isOpen());
    $('hvNewBtn').classList.toggle('hidden', !c || formOpen);
    document.body.classList.toggle('hv-form-open', formOpen);
    if (H.denied && c) { note.className = 'hv-note hv-setup'; note.innerHTML = setupCard(); }
    else if (H.err) { note.className = 'hv-note'; note.innerHTML = esc(H.err); }
    else note.className = 'hv-note hidden';
    if (formOpen) { view.innerHTML = ''; return; }
    const code = cur(), t = code && H.tasks.find(x => x.code === code);
    if (H.loading) view.innerHTML = '<div class="hv-wait"><span></span>Yarışlar yükleniyor…</div>';
    else if (t) view.innerHTML = detailView(t);
    else if (!c) view.innerHTML = athleteView();
    else if (!H.tasks.length) view.innerHTML = H.denied ? '' : introView();
    else view.innerHTML = listView();
    document.title = 'Arvoyo Sailing · ' + (t ? t.name || 'Yarış' : 'Yarışlar');
  }

  // ---------- Olaylar ----------
  const view = $('hvView');
  view.addEventListener('submit', async e => {
    const f = e.target.closest('[data-codeform]'); if (!f) return;
    e.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    const ok = await openCode(f.code.value);
    if (!ok) b.disabled = false;
  });
  view.addEventListener('input', e => { if (e.target.classList.contains('hv-codein')) e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  view.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (a) { e.preventDefault(); if (a.dataset.act === 'new') openNew(); else if (a.dataset.act === 'list') go(''); return; }
    const cp = e.target.closest('[data-copy]');
    if (cp) { const s = cp.querySelector('span') || cp, was = s.textContent; try { await navigator.clipboard.writeText(cp.dataset.copy); s.textContent = 'Kopyalandı'; setTimeout(() => { s.textContent = was; }, 2000); } catch (x) { prompt('Kopyala:', cp.dataset.copy); } return; }
    const sh = e.target.closest('[data-share]');
    if (sh) { const t = H.tasks.find(x => x.code === sh.dataset.share); if (t) navigator.share({ title: t.name, text: `Yarış: ${t.name} · kod ${t.code}`, url: D.taskLink(t.code) }).catch(() => {}); return; }
    const rl = e.target.closest('[data-reload]'); if (rl) { rl.disabled = true; await loadRuns(rl.dataset.reload); render(); return; }
    const dt = e.target.closest('[data-deltask]'), dr = e.target.closest('[data-delrun]'), el = dt || dr;
    if (!el) return;
    const key = dt ? 'T' + dt.dataset.deltask : 'R' + dr.dataset.delrun;
    const lbl = el.querySelector('span');
    if (arm.key !== key || Date.now() - arm.at > 3000) {
      arm = { key, at: Date.now() }; el.classList.add('armed');
      if (lbl) lbl.textContent = 'Emin misin? Tekrar dokun'; else el.title = 'Emin misin? Tekrar dokun';
      setTimeout(() => { if (arm.key === key) { arm = { key: '', at: 0 }; render(); } }, 3000);
      return;
    }
    arm = { key: '', at: 0 }; el.disabled = true; if (lbl) lbl.textContent = 'Siliniyor…';
    try {
      if (dt) { const code = dt.dataset.deltask; await H.be.deleteTask(code); H.tasks = H.tasks.filter(t => t.code !== code); delete H.runs[code]; delete H.pick[code]; go(''); return; }
      const [code, id] = dr.dataset.delrun.split('|'); await H.be.deleteRun(code, id); H.runs[code] = (H.runs[code] || []).filter(r => r.id !== id); H.pick[code] = (H.pick[code] || []).filter(x => x !== id);
    } catch (x) { H.err = isDenied(x) ? 'Silinemedi: yetki yok (Firestore kuralı güncel mi?).' : 'Silinemedi. İnternetini kontrol et.'; }
    render();
  });
  view.addEventListener('change', e => {
    const v = e.target.dataset.pick; if (!v) return;
    const [code, id] = v.split('|'), a = H.pick[code] || (H.pick[code] = []), i = a.indexOf(id);
    if (e.target.checked && i < 0) { if (a.length >= 4) { e.target.checked = false; return; } a.push(id); }
    if (!e.target.checked && i >= 0) a.splice(i, 1);
    render();
  });
  $('hvNote').addEventListener('click', async e => {
    if (e.target.id !== 'hvCopyRules') return;
    const t = $('hvRules').textContent;
    try { await navigator.clipboard.writeText(t); e.target.textContent = 'Kopyalandı'; } catch (x) { prompt('Kopyala:', t); }
  });
  window.addEventListener('hashchange', async () => {
    const c = cur();
    if (c && !H.tasks.some(t => t.code === c)) await openCode(c, true);
    render(); window.scrollTo(0, 0);
  });
  document.addEventListener('sail-access', () => { H.be = null; load(); });
  load();
  // ana sayfadaki Canlı yarış penceresinden: havuz.html?kod=K7M2QX → o yarışı aç
  const kod0 = (params.get('kod') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (kod0) { params.delete('kod'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '') + '#' + kod0); }
})();
