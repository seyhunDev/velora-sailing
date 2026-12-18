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
  const maps = {};                                    // parkur çizimleri (kod → svg), bir kez çizilir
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

  // ---------- Parçalar ----------
  function mapOf(t) {
    if (maps[t.code] == null) maps[t.code] = (window.SailRaceForm && SailRaceForm.mapOf(taskSetup(t))) || '';
    return maps[t.code];
  }
  function status(t) {
    const runs = H.runs[t.code] || [];
    if (closed(t)) return ['kapali', 'Kapandı'];
    if (!runs.length) return ['bekliyor', 'Sporcu bekleniyor'];
    return ['acik', 'Açık'];
  }
  const pill = t => { const [k, txt] = status(t); return `<span class="hv-pill ${k}">${txt}</span>`; };
  function meta(t) {
    const su = taskSetup(t) || {}, b = su.boat || {};
    const cls = D.clsName ? D.clsName(b.cls || t.cls) : '';
    return [cls, `${(su.fleet || []).length || t.boats || '?'} tekne`, `${b.windKn || t.windKn || 8} kn`].filter(Boolean).join(' · ');
  }
  function codeForm(big) {
    return `<form class="hv-codef${big ? ' big' : ''}" data-codeform>
        <input class="hv-codein" name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${big ? 'ABC123' : 'Kod'}" aria-label="Yarış kodu">
        <button class="hv-btn primary" type="submit">${big ? 'Yarışı aç' : 'Aç'}</button>
      </form>
      <p class="hv-err" ${H.codeErr ? '' : 'hidden'}>${esc(H.codeErr)}</p>`;
  }
  function card(t) {
    const runs = H.runs[t.code] || [], rows = board(runs), best = rows.find(r => r.done);
    return `<a class="hv-card" href="#${esc(t.code)}">
      <div class="hv-card-map">${mapOf(t)}${pill(t)}</div>
      <div class="hv-card-b">
        <div class="hv-card-t"><b>${esc(t.name || 'Yarış')}</b><span class="hv-code-s">${esc(t.code)}</span></div>
        <small class="hv-card-m">${esc(meta(t))} · ${esc(dateTxt(t.at))}${t.ownerName && !own(t) ? ' · ' + esc(t.ownerName) : ''}</small>
        <div class="hv-card-s">
          <span><svg><use href="#i-users"/></svg><b>${rows.length}</b> sporcu</span>
          <span><svg><use href="#i-flag"/></svg><b>${runs.length}</b> deneme</span>
          ${best ? `<span class="lead"><svg><use href="#i-cup"/></svg><b>${esc(best.best.name)}</b> ${clock(best.best.time)}</span>` : ''}
        </div>
      </div>
    </a>`;
  }

  // Henüz yarış yok: iki yol yan yana, hangisinin ne olduğu açık (sporcu → kodla katıl, antrenör → yarış kur)
  function introView() {
    const steps = [
      ['i-flag', 'Yarışı kur', 'Parkur, rüzgar, sağanak ve rüzgar dönüşlerini seç.'],
      ['i-share', 'Kodu gönder', 'Sporcuların 6 harfli kodla aynı yarışa girer.'],
      ['i-cup', 'Sonuçları gör', 'Sıralama, süreler ve tekrarlar burada toplanır.']];
    return `<div class="hv-hello"><h2>Henüz yarışın yok</h2>
        <p class="hv-lead">Burada herkes aynı parkurda, aynı rüzgarda yarışır. Sonra sıralamaya ve tekrarlara birlikte bakılır.</p></div>
      <div class="hv-two">
        <section class="hv-path join">
          <span class="hv-tag">Sporcuysan</span>
          <h3>Yarışa katıl</h3>
          <div class="hv-path-art" aria-hidden="true">${codeArt()}</div>
          <p>Antrenörünün gönderdiği 6 harfli kodu yaz, yarışı aç ve başla.</p>
          <small class="hv-path-foot">Antrenörün bağlantı gönderdiyse ona dokunman yeter: yarış kendiliğinden açılır.</small>
          <div class="hv-path-act">${codeForm(true)}</div>
        </section>
        <section class="hv-path make">
          <span class="hv-tag">Antrenörsen</span>
          <h3>Yarış kur</h3>
          <div class="hv-path-art" aria-hidden="true">${introArt()}</div>
          <ol class="hv-steps3">${steps.map(([i, h, p], n) => `<li><span class="hv-sn">${n + 1}</span><div><b>${h}</b><small>${p}</small></div></li>`).join('')}</ol>
          <div class="hv-path-act"><button class="hv-btn primary big" data-act="new"><svg><use href="#i-plus"/></svg>Yarış oluştur</button></div>
        </section>
      </div>`;
  }
  // süs: kod kutucukları + bayrak
  function codeArt() {
    const ch = 'K7M2QX'.split('');
    return `<svg viewBox="0 0 320 150"><rect width="320" height="150" rx="18" fill="rgba(8,20,36,.35)"/>
      ${ch.map((c, i) => `<g transform="translate(${34 + i * 43} 48)"><rect width="36" height="48" rx="9" fill="rgba(255,255,255,${i < 4 ? '.14' : '.06'})" stroke="rgba(255,255,255,.18)"/>
        <text x="18" y="33" text-anchor="middle" font-size="24" font-weight="600" fill="${i < 4 ? '#fff' : 'rgba(255,255,255,.25)'}" font-family="Inter, system-ui, sans-serif">${c}</text></g>`).join('')}
      <rect x="207" y="58" width="2" height="28" rx="1" fill="#ff8a6a"><animate attributeName="opacity" values="1;0;1" dur="1.1s" repeatCount="indefinite"/></rect>
      <text x="160" y="128" text-anchor="middle" font-size="12" fill="rgba(225,234,246,.55)" font-family="Inter, system-ui, sans-serif">yarış kodu</text>
    </svg>`;
  }
  // süs: start hattı, orsa şamandırası, tramolalı iki rota
  function introArt() {
    return `<svg viewBox="0 0 320 220"><defs><linearGradient id="hvSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4e7a"/><stop offset="1" stop-color="#123456"/></linearGradient></defs>
      <rect width="320" height="220" rx="18" fill="url(#hvSea)"/>
      <g stroke="rgba(255,255,255,.12)" stroke-width="1.5" fill="none">${[40, 90, 140, 190].map(y => `<path d="M20 ${y}q12-6 24 0t24 0M200 ${y + 14}q12-6 24 0t24 0"/>`).join('')}</g>
      <line x1="90" y1="178" x2="230" y2="178" stroke="#fff" stroke-width="2" stroke-dasharray="7 5"/>
      <circle cx="90" cy="178" r="5" fill="#fbbf24"/><rect x="226" y="168" width="8" height="20" rx="3" fill="#cbd5e1"/>
      <circle cx="160" cy="40" r="7" fill="#ff6b4a" stroke="#fff" stroke-width="1.6"/>
      <path d="M130 176 L92 120 L150 62 L158 46" fill="none" stroke="#ffb38a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 0"/>
      <path d="M190 176 L232 116 L172 58 L164 46" fill="none" stroke="#7dd3fc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>
      <g fill="#fff"><path d="M130 176l-4-10 8 0z"/><path d="M190 176l-4-10 8 0z"/></g>
      <g transform="translate(286 34)"><circle r="18" fill="rgba(2,21,38,.6)" stroke="rgba(125,211,252,.5)"/><path d="M0 -10V9M-6 3l6 7 6-7" fill="none" stroke="#7dd3fc" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>
    </svg>`;
  }
  // Yarışlar var: kendi kurduklarım, sonra kodla katıldıklarım
  function listView() {
    const mine = H.tasks.filter(own), other = H.tasks.filter(t => !own(t));
    const join = `<div class="hv-sec-join"><span>Yarış kodun mu var?</span>${codeForm(false)}</div>`;
    const sec = (title, list, j) => `<div class="hv-sec-h"><h2>${title} <small>${list.length}</small></h2>${j || ''}</div><div class="hv-grid">${list.map(card).join('')}</div>`;
    return (mine.length ? sec('Kurduğum yarışlar', mine, join) : '') + (other.length ? sec('Katıldığım yarışlar', other, mine.length ? '' : join) : '');
  }
  // Sporcu (yarış kuramaz): kod kutusu önde
  function athleteView() {
    const login = window.SailAccess && SailAccess.role() === 'sahip' && D.mode === 'firebase'
      ? '<p class="hv-small">Kendi yarışlarını görmek için hesap menüsünden <b>Velora hesabıyla gir</b>.</p>' : '';
    return `<section class="hv-athlete">
        <svg class="hv-big-ic"><use href="#i-flag"/></svg>
        <h2>Yarış koduyla katıl</h2>
        <p class="hv-lead">Antrenörünün gönderdiği 6 harfli kodu yaz. Yarışı, sıralamayı ve tekrarları görürsün.</p>
        ${codeForm(true)}${login}
      </section>
      ${H.tasks.length ? `<div class="hv-sec-h"><h2>Katıldığım yarışlar <small>${H.tasks.length}</small></h2></div><div class="hv-grid">${H.tasks.map(card).join('')}</div>` : ''}`;
  }

  // Yarış ayrıntısı
  function detailView(t) {
    const su = taskSetup(t) || {}, runs = H.runs[t.code] || [], rows = board(runs), mine = own(t), pick = H.pick[t.code] || [];
    const link = D.taskLink(t.code);
    const vis = { all: 'Tekrarları herkes görür', after: 'Tekrarları gönderen görür', coach: 'Tekrarları yalnız antrenör görür' }[t.vis] || '';
    const back = 'Yarışlar';
    const head = `<a class="hv-crumb" href="#" data-act="list"><svg><use href="#i-back"/></svg>${back}</a>
      <div class="hv-dh">
        <div class="hv-dh-t">${pill(t)}<h2>${esc(t.name || 'Yarış')}</h2>
          <small>${esc(meta(t))} · ${esc(dateTxt(t.at))}${t.ownerName && !mine ? ' · Antrenör: ' + esc(t.ownerName) : ''}${t.due ? ' · son gün ' + esc(dateTxt(t.due)) : ''}</small></div>
      </div>`;
    const codeBox = mine ? `<div class="hv-share">
        <div class="hv-share-c"><small>Yarış kodu</small><b>${esc(t.code)}</b></div>
        <p>Sporcularına kodu ya da bağlantıyı gönder.</p>
        <div class="hv-share-a">
          <button class="hv-btn primary" data-copy="${esc(link)}"><svg><use href="#i-copy"/></svg><span>Bağlantıyı kopyala</span></button>
          ${navigator.share ? `<button class="hv-btn" data-share="${esc(t.code)}"><svg><use href="#i-share"/></svg><span>Paylaş</span></button>` : ''}
        </div></div>`
      : `<div class="hv-share">
        <div class="hv-share-c"><small>Yarış kodu</small><b>${esc(t.code)}</b></div>
        <p>${closed(t) ? 'Bu yarış kapandı; sıralamaya ve tekrarlara bakabilirsin.' : `${D.triesOf(t)} deneme hakkın var. Bitirince sonucunu antrenörüne gönder.`}</p>
        <div class="hv-share-a">${closed(t) ? '' : `<a class="hv-btn primary" href="${esc(link)}"><svg><use href="#i-play"/></svg><span>Yarışa başla</span></a>`}</div></div>`;
    const info = `<div class="hv-info">
        <div class="hv-map">${mapOf(t)}</div>
        <div class="hv-chips">${setupChips(su)}<span class="rc">${D.triesOf(t)} deneme hakkı</span>${vis ? `<span class="rc">${vis}</span>` : ''}</div>
        ${t.note ? `<p class="hv-tnote">${esc(t.note)}</p>` : ''}
        ${mine ? `<div class="hv-tools">
          <a class="hv-btn" href="${esc(D.taskLink(t.code, '&sporcu=1'))}" title="Sporcunun gördüğü kartı ve yarışı aç (sana hak sınırı yok)"><svg><use href="#i-play"/></svg><span>Kendin dene</span></a>
          <a class="hv-btn" href="${esc(link)}" title="Yarışı simülatörde aç"><svg><use href="#i-eye"/></svg><span>Simülatörde aç</span></a>
          <button class="hv-btn danger" data-deltask="${esc(t.code)}" title="Yarışı ve gönderilen bütün denemeleri sil"><svg><use href="#i-trash"/></svg><span>Yarışı sil</span></button>
        </div>` : ''}
      </div>`;
    const cmp = runs.length > 1 ? (pick.length >= 2
      ? `<a class="hv-btn primary sm" href="${esc(D.taskLink(t.code, '&kars=' + pick.map(encodeURIComponent).join(',')))}">Karşılaştır (${pick.length})</a>`
      : `<span class="hv-hint">Karşılaştırmak için 2-4 deneme seç</span>`) : '';
    const board_ = `<section class="hv-board">
        <div class="hv-board-h"><h3>Sıralama <small>${rows.length} sporcu · ${runs.length} deneme</small></h3>
          <div class="hv-board-a">${cmp}<button class="hv-btn sm ghost" data-reload="${esc(t.code)}" title="Yeni gönderilenleri getir"><svg><use href="#i-refresh"/></svg><span>Yenile</span></button></div></div>
        ${rows.length ? boardTable(t, rows, pick, mine, runs.length > 1) : `<div class="hv-empty">
          <svg><use href="#i-users"/></svg><b>Henüz kimse yarışmadı</b>
          <small>${mine ? `Sporcular kodu (<b>${esc(t.code)}</b>) girip yarışı bitirince burada sıralanır.` : 'İlk sen yarış: bitirince sonucun burada görünür.'}</small></div>`}
      </section>`;
    return `${head}<div class="hv-detail"><div class="hv-dl">${codeBox}${info}</div><div class="hv-dr">${board_}</div></div>`;
  }
  function boardTable(t, rows, pick, mine, canPick) {
    const row = (r, i, rs) => `<tr class="${i == null ? 'sub' : ''}">
        ${canPick ? `<td class="c-sel"><input type="checkbox" data-pick="${esc(t.code)}|${esc(r.id)}"${pick.includes(r.id) ? ' checked' : ''} aria-label="Karşılaştırmaya ekle"></td>` : ''}
        <td class="c-no">${i == null ? '' : `<span class="hv-rank r${i + 1}">${i + 1}</span>`}</td>
        <td class="c-name">${i == null ? `<small>${r.n}. deneme</small>` : `<b>${esc(r.name)}</b>${rs && rs.length > 1 ? `<small>${rs.length} deneme</small>` : ''}`}</td>
        <td class="c-time"><b>${clock(r.time)}</b><small>${esc(resTxt(r))}</small></td>
        <td class="c-st">${r.startDist != null ? `${r.startDist < 0 ? 'erken ' : ''}${Math.abs(r.startDist).toFixed(1)} boy<small>${(+r.startKn || 0).toFixed(1)} kn</small>` : '–'}</td>
        <td class="c-n">${r.pen || 0}${r.ocs ? ' · OCS' : ''}</td><td class="c-n">${r.tacks ?? '–'}</td>
        <td class="c-act"><a class="hv-btn sm" href="${esc(D.taskLink(t.code, '&izle=' + encodeURIComponent(r.id)))}"><svg><use href="#i-eye"/></svg><span>İzle</span></a>${mine ? `<button class="hv-btn sm ghost icon-only" data-delrun="${esc(t.code)}|${esc(r.id)}" title="Bu denemeyi sil" aria-label="Bu denemeyi sil"><svg><use href="#i-trash"/></svg></button>` : ''}</td></tr>`;
    return `<div class="hv-tbl-wrap"><table class="hv-tbl">
      <thead><tr>${canPick ? '<th title="Karşılaştır"></th>' : ''}<th>#</th><th>Sporcu</th><th>Süre · sıra</th><th>Start</th><th>Ceza</th><th>Tramola</th><th></th></tr></thead>
      <tbody>${rows.map((x, i) => row(x.best, i, x.runs) + x.runs.filter(r => r !== x.best).map(r => row(r, null)).join('')).join('')}</tbody></table></div>`;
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
    document.title = 'Velora Sailing · ' + (t ? t.name || 'Yarış' : 'Yarışlar');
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
    if (cp) { const s = cp.querySelector('span') || cp; try { await navigator.clipboard.writeText(cp.dataset.copy); s.textContent = 'Kopyalandı'; setTimeout(() => { s.textContent = 'Bağlantıyı kopyala'; }, 2000); } catch (x) { prompt('Kopyala:', cp.dataset.copy); } return; }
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
