// Giriş ara ekranı, roller ve erişim (SailAccess).
//
// Bu katman tarayıcıda çalışır ve yalnız arayüzü yönlendirir (kilitler, menü). Kimin hangi veriyi okuyup yazabileceğini
// Firebase Auth + Firestore kuralları belirler (Velora: firestore.rules → Velora Sailing bölümü).
//
// Roller: 'sahip' (site sahibi / admin) · 'kayitli' (Velora hesabıyla giren herkes) · 'misafir'. Hesap localStorage 'ps.account.v1'.
// Sahip YALNIZ Seyhun'un Velora hesabıdır (kullanıcı 2026-11-27): uid OWNER_UID ya da e-posta OWNER_MAIL. Velora'daki işletme
// sahipliği, anahtarla giriş (eski ?sahip=) ya da cihazda saklı eski rol sahip yapmaz. Veriye erişimi asıl Firestore kuralları
// belirler (sailUsers/{uid}, sailChallenges: herkes yalnız kendi verisi; sahip hepsini okur).
(function () {
  const ACC = 'ps.account.v1';
  const OWNER_UID = 'wIfcw0kHBVVu2DVMiyg1fcSA85F3', OWNER_MAIL = 'seyhunyildiz@gmail.com';
  const isOwnerAcc = a => !!a && a.via === 'velora' && (a.uid === OWNER_UID || String(a.email || '').trim().toLowerCase() === OWNER_MAIL);
  // rol cihazdan değil hesaptan gelir: Velora hesabı → sahip / kayıtlı, Velora'sız eski hesap → misafir (yeniden giriş ekranı)
  const fixRole = a => { if (!a) return a; const r = a.via === 'velora' ? (isOwnerAcc(a) ? 'sahip' : 'kayitli') : 'misafir'; return r === a.role ? a : { ...a, role: r }; };
  const ROLE_NAMES = { sahip: 'Sahip', kayitli: 'Kayıtlı', misafir: 'Misafir' };

  // Hangi rol neye erişir. Değiştirmek için yalnız bu tabloyu düzenle.
  const FEATURES = {
    'scn.ileri':   { roles: ['sahip', 'kayitli'], name: 'İleri Taktik animasyonları' },
    'sim.drive':   { roles: ['sahip', 'kayitli'], name: 'Simülatörde tekneyi elle sürme' },
    'sim.records': { roles: ['sahip', 'kayitli'], name: 'Yarışı kaydetme ve kayıtlı yarışlar' },
    'visits':      { roles: ['sahip'],            name: 'Ziyaret kayıtları' },
  };

  // Giriş: Velora hesabı (seyhunDev/sesliasistan). Kaydol / şifremi unuttum Velora'nın sayfasında yapılır, Velora işi bitince
  // kişiyi /api/sailing-giris anahtarıyla buradaki aynı adrese geri gönderir (Velora: src/lib/sailingReturn.js, 2026-11-24).
  const VELORA = 'https://sesliasistan.netlify.app';
  // Misafir seçeneği (2026-11-24: "kayıtlı değilse önce Velora'ya kaydolsun"). Tek senaryo bağlantısı (?izle) yine girişsiz.
  const GUEST = false;

  const T = window.SailTrack || { log() {}, setWho() {}, consent: () => null, setConsent() {}, context: () => ({}), newSession: false };
  const get = () => { try { return JSON.parse(localStorage.getItem(ACC)) || null; } catch (e) { return null; } };
  const put = a => { try { a ? localStorage.setItem(ACC, JSON.stringify(a)) : localStorage.removeItem(ACC); } catch (e) { /* yok */ } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rid = () => (crypto.randomUUID ? crypto.randomUUID() : 'u' + Math.random().toString(36).slice(2) + Date.now().toString(36));

  let acc = get();
  { const f = fixRole(acc); if (f !== acc) { acc = f; put(acc); } }
  let veloraWait = false;
  const role = () => (acc && acc.role) || 'misafir';
  const signedIn = () => !!acc && (GUEST || acc.role !== 'misafir');
  // Çıkış: bu sitedeki hesap + Velora (Firebase) oturumu kapanır. Sonraki "Velora'ya kaydol / gir" Velora'ya &cikis=1 ile gider,
  // Velora da tarayıcıdaki oturumunu kapatır; yoksa Velora eski hesabı tanıyıp kişiyi o hesapla geri gönderirdi (kullanıcı 2026-11-24).
  //
  // Çıkıştan sonra nereye (kullanıcı 2026-12-17: "Velora'dan geldiysem Velora'ya geri dönmeliyim; normal oradan giriş yaptıysam
  // Velora Sailing giriş ekranına"):
  // - Velora uygulamasının içinde (çerçeve): Velora'ya dön mesajı ({type:'velora-sailing', event:'close'}); Velora oturumu açık kalır.
  // - Velora'dan anahtarla bu sekmede açıldıysa (ps.fromVelora, oturum boyunca): Velora'nın ana sayfasına gidilir.
  // - Doğrudan girildiyse: Sailing ana sayfası yeniden açılır, giriş ekranı gelir (alt sayfada kalınmaz).
  const OUT = 'ps.loggedOut', FROM = 'ps.fromVelora', WENT = 'ps.wentVelora';
  const ss = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { /* yok */ } } };
  const embedded = () => document.documentElement.classList.contains('is-embedded');
  const fromVelora = () => embedded() || ss.get(FROM) === '1';
  function logout() {
    const back = fromVelora();
    const home = /\/(index\.html)?$/.test(location.pathname) && !location.search;
    // önce ekran örtülür: arkada hesap düşerken ana sayfa / giriş ekranı bir an görünmesin (kullanıcı 2026-12-18)
    const cover = (back || !home) && window.VeloraBoot && VeloraBoot.leave ? VeloraBoot.leave(back ? "Arvoyo'ya dönülüyor" : 'Çıkış yapılıyor') : null;
    T.log('logout', { to: embedded() ? 'velora-app' : back ? 'velora' : 'giris' });
    // Firebase oturumu her durumda kapanır; modül o an yoksa ya da çıkış tamamlanmadan sayfa değişirse sonraki açılışta kapanır
    try { localStorage.setItem('ps.fbSignOut', '1'); } catch (e) { /* yok */ }
    const off = window.VeloraAuth ? Promise.resolve(window.VeloraAuth.signOut()).then(() => { try { localStorage.removeItem('ps.fbSignOut'); } catch (e) { /* yok */ } }) : Promise.resolve();
    // Velora'ya dönerken Velora'nın oturumu kapanmasın (&cikis=1 yalnız Sailing'in kendi giriş ekranından Velora'ya gidince)
    if (!back) try { localStorage.setItem(OUT, '1'); } catch (e) { /* yok */ }
    setAccount(null, 'çıkış');
    ss.set(FROM, null);
    const wait = p => Promise.race([p, new Promise(ok => setTimeout(ok, 1500))]);
    if (embedded()) {
      try { window.parent.postMessage({ type: 'velora-sailing', event: 'close' }, '*'); } catch (e) { /* yok */ }
      // Velora 4 sn'de çerçeveyi kapatmadıysa (eski sürüm, bağlantı) örtü kalkar, giriş ekranı açılır
      setTimeout(() => { if (cover) cover.remove(); openGate('home'); }, 4000);
      return;
    }
    if (back) { wait(off).then(() => location.assign(VELORA + '/')); return; }
    if (home) openGate('home');
    else wait(off).then(() => location.assign('./'));
  }
  function toVelora(page) {
    ss.set(WENT, '1');   // Velora'dan anahtarla geri dönünce "Velora'dan geldi" sayılmasın (kayıt / giriş dönüşü)
    const back = location.pathname + location.search + location.hash;
    let out = false; try { out = localStorage.getItem(OUT) === '1'; } catch (e) { /* yok */ }
    T.log('velora', { go: page });
    applyConsent();
    location.assign(`${VELORA}/${page}?sailing=${encodeURIComponent(back)}${out ? '&cikis=1' : ''}`);
  }
  const can = f => { const x = FEATURES[f]; return !x || x.roles.includes(role()); };
  function syncWho() { T.setWho({ role: acc ? acc.role : null, uid: acc && acc.uid, name: (acc && acc.name) || '' }); document.documentElement.dataset.role = role(); }
  syncWho();

  function setAccount(a, how) {
    acc = a; put(a); syncWho(); chipUpdate();
    if (a && a.role !== 'misafir') try { localStorage.removeItem('ps.loggedOut'); } catch (e) { /* yok */ }
    setTimeout(askConsent, 400);
    document.dispatchEvent(new CustomEvent('sail-access', { detail: { role: role(), how } }));
  }

  // ---------- giriş ekranı ----------
  const NOTICE_SHORT = 'Siteyi geliştirmek için ziyaretin kaydedilir: hangi sayfaları ve animasyonları açtığın, ' +
    'hangi düğmelere bastığın, ne zaman ve ne kadar kaldığın, cihaz/tarayıcı türü, dil ve geldiğin site. ' +
    'Kayıtlar site sahibine iletilir; yalnızca site sahibi görebilir.';
  const NOTICE_LONG = `
    <p><b>Veri sorumlusu:</b> Arvoyo Sailing site sahibi.</p>
    <p><b>Toplanan veriler:</b> rastgele bir ziyaretçi kimliği (adın ya da IP adresin değil), açtığın sayfalar ve animasyonlar,
    simülatörde yaptığın işlemler (start, kayıt, elle sürme vb.), ziyaret zamanı ve süresi, cihaz türü, işletim sistemi, tarayıcı,
    dil, saat dilimi, ekran boyutu ve hangi siteden geldiğin. Kaydolursan verdiğin ad, e-posta, kulüp ve rol bilgisi.</p>
    <p><b>Amaç:</b> hangi konuların kullanıldığını görüp siteyi ve animasyonları geliştirmek. Reklam ya da satış için kullanılmaz,
    üçüncü kişilerle paylaşılmaz.</p>
    <p><b>Saklama yeri:</b> önce bu tarayıcı, sonra site sahibinin Firebase (Google Cloud) veritabanı. Kayıtları yalnızca site sahibi
    okuyabilir; diğer kullanıcılar ve ziyaretçiler göremez.</p>
    <p><b>Hakların (KVKK md. 11):</b> verilerini görmek, düzeltmek ve silmek. Sağ üstteki hesap menüsünden
    <b>Gizlilik ve verilerim → Kayıtlarımı sil</b> ile hepsini silebilir, izni kapatabilirsin.</p>`;

  let gate = null, gateMode = 'home', lockedFeature = null;
  function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  const LOGO = '<svg viewBox="0 0 100 100"><g fill="currentColor"><path fill-rule="evenodd" d="M6.69 82.28 L4.48 83.99 L4.28 84.23 L4.09 84.61 L4.00 85.02 L4.01 85.34 L4.05 85.55 L4.12 85.75 L4.27 86.03 L4.54 86.35 L4.71 86.47 L4.99 86.62 L5.29 86.72 L5.50 86.74 L36.61 86.75 L37.02 86.69 L37.31 86.59 L37.66 86.36 L37.93 86.06 L38.52 84.93 L39.45 83.02 L40.34 81.08 L41.22 79.07 L42.07 76.99 L42.89 74.85 L43.69 72.64 L44.45 70.38 L45.20 68.01 L45.90 65.60 L46.91 61.81 L47.54 59.19 L48.13 56.51 L48.95 52.30 L49.46 49.38 L49.92 46.40 L50.54 41.73 L50.90 38.50 L51.21 35.20 L51.60 30.04 L51.80 26.48 L51.96 22.82 L52.06 19.06 L52.11 14.87 L52.06 14.45 L51.90 14.05 L51.71 13.80 L51.39 13.52 L51.11 13.37 L50.70 13.26 L50.38 13.26 L50.06 13.31 L49.77 13.43 L49.50 13.60 L49.27 13.83 L49.04 14.19 L48.94 14.49 L48.11 17.87 L47.19 21.23 L46.71 22.90 L45.68 26.19 L44.57 29.44 L43.98 31.06 L42.75 34.24 L42.10 35.83 L40.75 38.95 L39.31 42.02 L38.55 43.55 L36.99 46.54 L35.33 49.50 L34.46 50.98 L32.68 53.85 L31.74 55.29 L29.82 58.09 L28.81 59.49 L26.75 62.22 L25.68 63.57 L24.58 64.92 L22.33 67.55 L19.97 70.15 L17.52 72.67 L16.25 73.93 L13.65 76.38 L12.31 77.58 L10.94 78.78 L8.14 81.12 Z M52.56 66.10 L52.48 66.41 L52.47 66.84 L52.53 67.16 L52.65 67.45 L54.36 70.17 L55.77 72.49 L57.13 74.81 L58.43 77.13 L59.68 79.45 L60.69 81.44 L61.66 83.43 L62.84 85.97 L63.10 86.29 L63.52 86.59 L63.91 86.72 L64.22 86.75 L94.39 86.75 L94.70 86.72 L94.90 86.66 L95.28 86.48 L95.59 86.21 L95.78 85.96 L95.87 85.77 L95.98 85.37 L95.99 84.95 L95.89 84.55 L95.69 84.18 L92.11 80.26 L89.61 77.36 L87.19 74.38 L84.85 71.33 L82.58 68.20 L80.40 65.00 L78.28 61.72 L76.25 58.37 L74.30 54.94 L73.05 52.61 L71.24 49.04 L70.08 46.62 L68.95 44.17 L67.87 41.68 L66.31 37.87 L64.84 33.99 L63.20 29.24 L63.05 28.96 L62.78 28.65 L62.53 28.46 L62.15 28.30 L61.84 28.24 L61.53 28.24 L61.22 28.31 L60.93 28.43 L60.67 28.61 L60.39 28.91 L60.23 29.19 L60.13 29.48 L60.09 29.79 L60.00 32.22 L59.82 34.92 L59.67 36.68 L59.40 39.27 L59.18 40.96 L58.82 43.44 L58.40 45.87 L57.93 48.24 L57.42 50.56 L56.87 52.82 L56.27 55.04 L55.64 57.21 L54.97 59.35 L54.27 61.44 L53.54 63.50 Z"/></g></svg>';   // kâğıt tasarım (2026-12-07)  // Arvoyo simgesi (img/arvoyo-icon.svg; 2026-12-24)
  const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const BACK = '<svg viewBox="0 0 24 24"><path d="m14 6-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Sade giriş kartı: tek ana düğme (misafir), ikincil "Kaydol", altta tek satır gizlilik.
  function buildGate() {
    gate = el(`<div class="gate hidden" role="dialog" aria-modal="true" aria-labelledby="gateTitle">
      <div class="gate-card">
        <button class="icon gate-x" id="gateClose" title="Kapat" aria-label="Kapat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
        <div class="gate-body" id="gateBody"></div>
        <div class="gate-foot">
          <label class="gate-consent"><input type="checkbox" id="gateConsent" checked>
            <span>Siteyi geliştirmek için kullanımın kaydedilir ve site sahibine iletilir. <button type="button" class="gate-link" id="gateMore">Ayrıntılar</button></span></label>
        </div>
        <div class="gate-notice hidden" id="gateNotice"><p>${esc(NOTICE_SHORT)}</p>${NOTICE_LONG}</div>
      </div></div>`);
    document.body.appendChild(gate);
    gate.querySelector('#gateMore').onclick = e => { e.preventDefault(); gate.querySelector('#gateNotice').classList.toggle('hidden'); };
    gate.querySelector('#gateClose').onclick = () => closeGate('kapat');
    gate.addEventListener('keydown', e => { if (e.key === 'Escape' && (signedIn() || gateMode === 'locked')) closeGate('esc'); });
  }

  function renderGate() {
    const body = gate.querySelector('#gateBody');
    gate.querySelector('#gateClose').style.display = signedIn() || gateMode === 'locked' ? '' : 'none';   // hesabı olmayan önce Velora'ya girer
    const f = lockedFeature && FEATURES[lockedFeature];
    const back = () => { gateMode = lockedFeature ? 'locked' : 'home'; renderGate(); };
    if (gateMode === 'home') {
      body.innerHTML = `
        <div class="gate-hero"><span class="gate-logo">${LOGO}</span>
          <h2 id="gateTitle">Arvoyo <em>Sailing</em></h2>
          <p>Yarış yelkencileri için taktik ve kural animasyonları</p></div>
        <div class="gate-btns">
          <button class="gate-btn primary" id="gateSignup">Arvoyo'ya kaydol <span>ücretsiz</span></button>
          <button class="gate-btn velora" id="gateVelora"><i class="gate-vmark">${LOGO}</i>Arvoyo hesabımla gir</button>
          ${GUEST ? '<button class="gate-btn ghost" id="gateGuest">Misafir olarak devam et</button>' : ''}
        </div>
        <p class="gate-hint">Arvoyo Sailing, Arvoyo hesabınla açılır. Kaydolunca bu sayfaya geri dönersin.</p>`;
      const gg = body.querySelector('#gateGuest');
      if (gg) gg.onclick = () => chooseGuest();
      body.querySelector('#gateSignup').onclick = () => toVelora('register');
      // Velora modülü yüklendiyse giriş burada (e-posta + şifre), yüklenmediyse Velora'nın giriş sayfasına gidilir
      body.querySelector('#gateVelora').onclick = () => { if (window.VeloraAuth) { gateMode = 'velora'; renderGate(); } else toVelora('login'); };
    } else if (gateMode === 'velora') {
      body.innerHTML = `
        <button class="gate-back" id="gvBack">${BACK}Geri</button>
        <h2 id="gateTitle" class="gate-h">Arvoyo hesabıyla gir</h2>
        <p class="gate-sub">Arvoyo'da kullandığın e-posta ve şifre.</p>
        <form class="gate-form" id="gateVForm" novalidate>
          <input id="gvMail" type="email" autocomplete="username" required maxlength="80" placeholder="E-posta" aria-label="E-posta">
          <input id="gvPass" type="password" autocomplete="current-password" required placeholder="Şifre" aria-label="Şifre">
          <div class="gate-err" id="gvErr">${esc(veloraMsg)}</div>
          <button class="gate-btn primary" id="gvGo">Giriş</button>
        </form>
        <p class="gate-alt"><button type="button" class="gate-link" id="gvForgot">Şifremi unuttum</button> · <button type="button" class="gate-link" id="gvNew">Hesabım yok, kaydol</button></p>`;
      veloraMsg = '';
      body.querySelector('#gvBack').onclick = back;
      body.querySelector('#gvForgot').onclick = () => toVelora('login');
      body.querySelector('#gvNew').onclick = () => toVelora('register');
      body.querySelector('#gateVForm').onsubmit = async e => {
        e.preventDefault();
        const err = body.querySelector('#gvErr'), go = body.querySelector('#gvGo');
        const mail = body.querySelector('#gvMail').value, pass = body.querySelector('#gvPass').value;
        if (!mail.trim() || !pass) { err.textContent = 'E-posta ve şifreyi yaz.'; return; }
        if (!window.VeloraAuth) { err.textContent = 'Arvoyo girişi şu an kullanılamıyor.'; return; }
        go.disabled = true; err.textContent = '';
        const msg = await window.VeloraAuth.signIn(mail, pass);
        go.disabled = false;
        if (msg) { err.textContent = msg; T.log('velora', { ok: false }); }
      };
      setTimeout(() => body.querySelector('#gvMail')?.focus(), 30);   // hızlı dokunuşta ekran değişmiş olabilir (rastgele tıklama testi buldu)
    } else if (gateMode === 'locked') {
      body.innerHTML = `
        <div class="gate-hero"><span class="gate-logo lock">${LOCK}</span>
          <h2 id="gateTitle">${esc(f ? f.name : 'Bu bölüm')}</h2>
          <p>Arvoyo hesabı olanlar için. Kaydolmak ücretsiz, bir dakika sürer.</p></div>
        <div class="gate-btns">
          <button class="gate-btn primary" id="gateSignup">Arvoyo'ya kaydol</button>
          <button class="gate-btn velora" id="gateVelora"><i class="gate-vmark">${LOGO}</i>Arvoyo hesabımla gir</button>
          <button class="gate-btn ghost" id="gateBack">Şimdi değil</button>
        </div>`;
      body.querySelector('#gateSignup').onclick = () => toVelora('register');
      body.querySelector('#gateVelora').onclick = () => { if (window.VeloraAuth) { gateMode = 'velora'; renderGate(); } else toVelora('login'); };
      body.querySelector('#gateBack').onclick = () => { T.log('locked', { feature: lockedFeature, answer: 'vazgeç' }); closeGate('vazgeç'); };
    }
  }

  function applyConsent() {
    const c = gate ? gate.querySelector('#gateConsent').checked : T.consent() !== false;
    if (T.consent() !== c) { T.setConsent(c); T.log('consent', { ok: c }); }
  }
  function openGate(mode, feature) {
    if (!gate) buildGate();
    gateMode = mode || 'home'; lockedFeature = feature || null;
    const c = T.consent(); gate.querySelector('#gateConsent').checked = c !== false;
    renderGate(); gate.classList.remove('hidden'); document.documentElement.classList.add('gate-open');
  }
  function closeGate(how) {
    if (!gate) return;
    applyConsent();
    gate.classList.add('hidden'); document.documentElement.classList.remove('gate-open');
    if (!acc && how) chooseGuest();
  }
  function chooseGuest() {
    applyConsent();
    setAccount({ role: 'misafir', uid: null, since: new Date().toISOString() }, 'misafir');
    T.log('gate', { choice: 'misafir' });
    gate.classList.add('hidden'); document.documentElement.classList.remove('gate-open');
  }
  // Velora hesabıyla giriş (js/velora-auth.js çağırır): rol Velora'dan gelir, hesap bu cihazda da saklanır
  let veloraMsg = '';
  let signDone = () => {};   // Velora anahtarıyla giriş bitti: açılış ekranı bunu bekler
  function veloraLogin(u, how) {
    if (window.VeloraBoot && VeloraBoot.signed) VeloraBoot.signed(u.name ? `Hoş geldin, ${u.name.split(' ')[0]}` : 'Giriş yapıldı');
    signDone();
    applyConsent();
    const prev = acc || {};
    const role = isOwnerAcc({ via: 'velora', uid: u.uid, email: u.email }) ? 'sahip' : 'kayitli';
    const same = prev.via === 'velora' && prev.uid === u.uid;
    setAccount({ role, uid: u.uid, name: u.name, email: u.email, via: 'velora', since: same && prev.since ? prev.since : new Date().toISOString() }, how);
    T.log('velora', { ok: true, how, role });
    if (gate) { gate.classList.add('hidden'); document.documentElement.classList.remove('gate-open'); }
    if (!same && !(window.VeloraBoot && VeloraBoot.login)) toast(`Arvoyo hesabınla girdin${u.name ? ': ' + u.name.split(' ')[0] : ''}.`);
  }
  function veloraFail(msg) {
    signDone();
    veloraWait = false;
    T.log('velora', { ok: false, how: 'anahtar' });
    if (acc) { toast(msg); return; }
    veloraMsg = window.VeloraAuth ? msg : '';
    openGate(window.VeloraAuth ? 'velora' : 'home');
    if (!window.VeloraAuth) toast(msg);
  }
  document.addEventListener('velora-ready', () => { if (gate && !gate.classList.contains('hidden') && gateMode === 'home') renderGate(); });

  // ---------- hesap düğmesi ve menü (üst çubuk) ----------
  let chip = null, menu = null, extra = null;
  function buildChip() {
    const bar = document.querySelector('.topbar .tool-group') || document.querySelector('.topbar');
    if (!bar) return;
    // en sağda yuvarlak hesap düğmesi: adın baş harfi (yoksa kişi simgesi), halka rengi rol; menüde hesap + sayfanın ayarları
    chip = el(`<button id="btnAccount" class="acc-chip" title="Hesap ve ayarlar" aria-haspopup="menu">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4.8 19.5c1.3-3.4 4-5 7.2-5s5.9 1.6 7.2 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
      <span class="acc-ini" id="accLbl"></span></button>`);
    bar.appendChild(chip);
    menu = el('<div class="acc-menu hidden" role="menu"></div>');
    document.body.appendChild(menu);
    chip.onclick = e => { e.stopPropagation(); toggleMenu(); };
    document.addEventListener('click', e => { if (!menu.contains(e.target)) toggleMenu(false); });
    chipUpdate();
  }
  function chipUpdate() {
    if (!chip) return;
    const r = role();
    chip.dataset.role = r;
    const nm = acc && acc.name ? acc.name.trim() : '';
    chip.querySelector('#accLbl').textContent = nm ? nm[0].toLocaleUpperCase('tr') : '';
    chip.classList.toggle('has-ini', !!nm);
    chip.title = (nm || ROLE_NAMES[r]) + ' · hesap ve ayarlar';
  }
  // sayfa "Ayarlar"ı hesap menüsünden açtırmak isterse (ana sayfa: ayrı ⚙ düğmesi yok, kullanıcı 2026-12-16) SailAccess.settings = () => fn | null
  const settingsFn = () => { try { return window.SailAccess && SailAccess.settings ? SailAccess.settings() : null; } catch (e) { return null; } };
  function toggleMenu(force) {
    const open = force != null ? force : menu.classList.contains('hidden');
    if (!open) { menu.classList.add('hidden'); chip.classList.remove('on'); return; }
    const r = role(), c = T.consent();
    // senaryo çubuğunda hesap düğmesi gizli (Ayarlar'dan açılır): menü Ayarlar düğmesinin altında
    const b = (chip.offsetParent ? chip : document.getElementById('btnSettings') || chip).getBoundingClientRect();
    menu.style.top = (b.bottom + 6) + 'px';
    menu.style.right = Math.max(8, innerWidth - b.right) + 'px';
    menu.style.maxHeight = `calc(100dvh - ${Math.round(b.bottom + 14)}px)`;
    const who = acc && acc.name ? acc.name : r === 'misafir' ? 'Misafir ziyaretçi' : r === 'sahip' ? 'Site sahibi' : 'Hesabım';
    menu.innerHTML = `
      <div class="acc-head"><span class="acc-av" data-role="${r}">${chip.innerHTML}</span>
        <div class="acc-id"><div class="acc-who">${esc(who)}</div>
        <div class="acc-sub"><span class="acc-role" data-role="${r}">${ROLE_NAMES[r]}</span>${acc && acc.email ? `<span class="acc-mail">${esc(acc.email)}</span>` : ''}</div></div></div>
      ${r === 'misafir' ? '<button class="acc-item" data-a="signup">Arvoyo\'ya kaydol / gir <small>tüm bölümler açılır</small></button>' : ''}
      ${settingsFn() ? '<button class="acc-item" data-a="settings">Ayarlar <small>tekne sınıfı, yardım, çıkış</small></button>' : ''}
      ${can('visits') ? '<a class="acc-item" href="ziyaret.html" data-a="visits">Ziyaret kayıtları</a>' : ''}
      ${r === 'sahip' && window.SailReport ? '<button class="acc-item" data-a="report">Bildirim gönder</button>' : ''}
      ${window.VeloraData ? `<button class="acc-item" data-a="data">Veri kullanımı <small>bugün ${VeloraData.fmt(VeloraData.stats().today)}</small></button>` : ''}
      <button class="acc-item" data-a="privacy">Gizlilik ve verilerim <small>${c === false ? 'kayıt kapalı' : 'kayıt açık'}</small></button>
      ${r !== 'misafir' ? `<button class="acc-item" data-a="logout">Çıkış yap <small>${fromVelora() ? "Arvoyo'ya dönersin" : 'giriş ekranına dönersin'}</small></button>` : ''}`;
    // sayfanın kendi ayarları (ör. ana sayfada görünüm anahtarları, #pageSettings) menünün altına
    extra = extra || document.getElementById('pageSettings');      // ilk açılışta bulunur; sonra menüye taşınmış olarak saklanır
    if (extra) { menu.appendChild(extra); extra.hidden = false; }
    // sürüm numarası menünün en altında (eskiden sayfanın sağ alt köşesindeydi, öğelerin üstüne biniyordu)
    const dv = document.body.dataset;
    menu.appendChild(el(`<div class="acc-ver" title="${esc(dv.version ? dv.version + ' · ' + dv.built : '')}">${dv.ver ? 'Sürüm ' + esc(dv.ver) : 'Geliştirme sürümü'}</div>`));
    menu.querySelectorAll('[data-a]').forEach(x => x.onclick = () => {
      const a = x.dataset.a; menu.classList.add('hidden');
      if (a === 'signup') openGate('home');
      else if (a === 'privacy') openPrivacy();
      else if (a === 'data') window.VeloraData.open();
      else if (a === 'logout') logout();
      else if (a === 'report') window.SailReport.open();
      else if (a === 'settings') { const f = settingsFn(); if (f) f(); }
    });
    menu.classList.remove('hidden'); chip.classList.add('on');
  }

  function openPrivacy() {
    const c = T.consent() !== false;
    const n = (window.SailTrack && SailTrack.all ? SailTrack.all().filter(e => e.vid === SailTrack.vid).length : 0);
    const d = el(`<div class="gate" role="dialog" aria-modal="true"><div class="gate-card">
      <div class="gate-brand"><div><div class="gate-name">Gizlilik ve verilerim</div><div class="gate-tag">Bu tarayıcıda senin hakkında ${n} kayıt var</div></div>
        <button class="icon gate-x" data-x title="Kapat" aria-label="Kapat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>
      <div class="gate-body">
        <label class="gate-toggle"><span>Kullanım kaydına izin veriyorum</span><span class="switch"><input type="checkbox" id="pvOn" ${c ? 'checked' : ''}><span class="track"><span class="knob"></span></span></span></label>
        <div class="gate-notice">${NOTICE_LONG}</div>
        <div class="gate-actions"><button class="tb" id="pvDel">Kayıtlarımı sil</button><button class="tb primary" data-x>Tamam</button></div>
      </div></div></div>`);
    document.body.appendChild(d);
    const close = () => d.remove();
    d.querySelectorAll('[data-x]').forEach(x => x.onclick = close);
    d.addEventListener('click', e => { if (e.target === d) close(); });
    d.querySelector('#pvOn').onchange = e => { T.setConsent(e.target.checked); if (consentBar) { consentBar.remove(); consentBar = null; } if (e.target.checked) T.log('consent', { ok: true }); };
    d.querySelector('#pvDel').onclick = () => {
      if (window.SailTrack) SailTrack.clear();
      d.querySelector('.gate-tag').textContent = 'Kayıtların silindi.';
    };
  }

  // Hesabı olan ama kayıt izni sorulmamış ziyaretçi (ör. Velora'dan doğrudan gelen, ya da metin değişti): alttan kısa soru
  let consentBar = null;
  function askConsent() {
    if (!acc || T.consent() != null || consentBar || (gate && !gate.classList.contains('hidden'))) return;
    consentBar = el(`<div class="consent-bar" role="dialog" aria-label="Kayıt izni">
      <span>Siteyi geliştirmek için kullanımın kaydedilir ve site sahibine iletilir. <button type="button" class="gate-link" data-c="more">Ayrıntılar</button></span>
      <div class="consent-btns"><button class="tb" data-c="no">Hayır</button><button class="tb primary" data-c="yes">İzin ver</button></div></div>`);
    document.body.appendChild(consentBar);
    consentBar.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const c = b.dataset.c;
      if (c === 'more') { openPrivacy(); return; }
      T.setConsent(c === 'yes'); if (c === 'yes') T.log('consent', { ok: true });
      consentBar.remove(); consentBar = null;
    });
  }

  function toast(msg) {
    const t = el(`<div class="acc-toast">${esc(msg)}</div>`);
    document.body.appendChild(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3100);
  }

  // ---------- Paket hakları (kullanıcı 2026-12-30; kurallar Arvoyo'da: sesliasistan src/lib/paket.js SAILING) ----------
  // Başlangıç paketinde yalnız birkaç senaryo açık ve 1 taktik oluşturma hakkı; herhangi bir ücretli paket bütün senaryoları açar.
  // Arvoyo /api/sailing-taktik GET → { paketli, senaryo (açık kimlikler, null = hepsi), taktik (hak durumu, null = sporcu), duzeltme }.
  // Son cevap bu cihazda saklanır (ps.hak.v1, hesaba göre); hiç cevap yoksa ACIK_YEDEK açık kalır. Asıl sınır Arvoyo sunucusunda.
  const HAK = 'ps.hak.v1', HAK_URL = 'https://sesliasistan.netlify.app/api/sailing-taktik';
  const ACIK_YEDEK = ['a1-line-bias', 'a1b-measure', 'ia2-line-sag', 'ia2b-no-sag', 'st5-transit'];   // ders yolunun ilk 5'i (Hattı oku)
  const PAKET_URL = VELORA + '/settings/paket';
  let hak = (() => { try { return JSON.parse(localStorage.getItem(HAK)) || null; } catch (e) { return null; } })();
  const hakNow = () => (hak && acc && hak.uid === acc.uid ? hak : null);
  function hakSet(h) {
    hak = h ? { ...h, uid: acc && acc.uid, at: Date.now() } : null;
    try { hak ? localStorage.setItem(HAK, JSON.stringify(hak)) : localStorage.removeItem(HAK); } catch (e) { /* yok */ }
    document.dispatchEvent(new CustomEvent('sail-hak', { detail: hakNow() }));
  }
  let hakBusy = null;
  function hakYenile() {
    if (!signedIn() || !acc || acc.via !== 'velora') return Promise.resolve(null);
    if (hakBusy) return hakBusy;
    hakBusy = (async () => {
      try {
        const VA = window.VeloraAuth;
        if (VA && VA.ready) await VA.ready();
        const tok = VA && VA.idToken ? await VA.idToken() : null;
        if (!tok) return null;
        const res = await fetch(HAK_URL, { headers: { authorization: 'Bearer ' + tok } });
        if (!res.ok) return null;
        const j = await res.json();
        hakSet({ paketli: !!j.paketli, senaryo: Array.isArray(j.senaryo) ? j.senaryo : null, taktik: j.taktik || null, duzeltme: +j.duzeltme || 0 });
        return hakNow();
      } catch (e) { return null; } finally { hakBusy = null; }
    })();
    return hakBusy;
  }
  // senaryo pakete mi kilitli (sahip ve kendi taktiklerinden derlenen sahneler hiç kilitlenmez)
  function scnPaket(id) {
    if (role() === 'sahip') return false;
    const h = hakNow();
    const acik = h ? h.senaryo : ACIK_YEDEK;
    return Array.isArray(acik) && !acik.includes(id);
  }
  // Paket kilidi ekranı: neyin açılacağı + Arvoyo'da Paketim
  function paketGate(name, text) {
    T.log('locked', { feature: 'paket', name });
    const d = el(`<div class="gate" role="dialog" aria-modal="true" aria-labelledby="pkTitle"><div class="gate-card">
      <div class="gate-hero"><span class="gate-logo lock">${LOCK}</span><h2 id="pkTitle">${esc(name)}</h2><p>${esc(text)}</p></div>
      <div class="gate-btns"><button class="gate-btn primary" id="pkGo">Paketime bak</button>
      <button class="gate-btn ghost" id="pkBack">Şimdi değil</button></div></div></div>`);
    const close = () => { d.remove(); document.documentElement.classList.remove('gate-open'); };
    d.querySelector('#pkBack').onclick = close;
    // Arvoyo › Paketim: Arvoyo uygulamasının içindeyse (çerçeve) o pencere oraya gider, değilse yeni sekme
    d.querySelector('#pkGo').onclick = () => {
      T.log('locked', { feature: 'paket', answer: 'paket' }); close();
      try { if (embedded()) { window.top.location.href = PAKET_URL; return; } } catch (e) { /* olmadı: yeni sekme */ }
      window.open(PAKET_URL, '_blank', 'noopener');
    };
    d.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    document.body.appendChild(d); document.documentElement.classList.add('gate-open');
    setTimeout(() => d.querySelector('#pkGo').focus(), 30);
  }
  const scnPaketGate = () => paketGate('Bütün senaryolar', 'Başlangıç paketinde birkaç senaryo açık. Arvoyo\'da bir paket alınca hepsi açılır.');
  document.addEventListener('sail-access', () => { if (hak && (!acc || hak.uid !== acc.uid)) hakSet(null); setTimeout(hakYenile, 600); });

  // Kilitli özelliği deneyince çağrılır: izin varsa true, yoksa giriş ekranını açar ve false döner.
  function guard(feature) {
    if (can(feature)) return true;
    T.log('locked', { feature });
    openGate('locked', feature);
    return false;
  }

  window.SailAccess = { FEATURES, role, can, guard, account: () => acc, open: openGate, isOwner: () => role() === 'sahip', OWNER_UID, veloraLogin, veloraFail, ROLE_NAMES, closeMenu: () => menu && toggleMenu(false), logout, fromVelora, settings: null,
    hak: hakNow, hakSet, hakYenile, scnPaket, scnPaketGate, paketGate, PAKET_URL };

  // ---------- açılış ----------
  if (T.newSession) T.log('visit', T.context());
  T.log('page', { title: document.title.slice(0, 80) });
  buildChip();
  // eski ?sahip=ANAHTAR bağlantısı artık bir şey açmaz (sahip = Seyhun'un Velora hesabı); adresten temizlenir
  const q = new URLSearchParams(location.search);
  if (q.has('sahip')) { q.delete('sahip'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
  if (window.__veloraToken) {
    // Velora'dan anahtarla gelindi: giriş ekranı gösterilmeden velora-auth.js oturumu açar; 12 sn'de olmazsa ekran açılır
    veloraWait = true;
    // ilk girişte açılış ekranı oturum açılana kadar kalır (en çok 7 sn); boş ana sayfa / kilitli kartlar görünmez
    // (kullanıcı 2026-12-16: Velora'dan gelince önce uzun beyaz ekran). Bu cihazda zaten girilmişse beklenmez.
    // (kullanıcı 2026-12-17: girişi yüklemede adım adım göster → bu cihazda girilmiş olsa da açılış ekranı girişi bekler)
    if (window.VeloraBoot) VeloraBoot.need(new Promise(ok => { signDone = ok; setTimeout(ok, 7000); }));
    // Velora'dan açıldı (kendi giriş ekranımızdan Velora'ya gidip dönmedikçe): çıkışta Velora'ya dönülür
    if (ss.get(WENT) !== '1') ss.set(FROM, '1');
    ss.set(WENT, null);
    setTimeout(() => { if (veloraWait && !signedIn()) openGate('home'); veloraWait = false; }, 12000);
  } else if (!signedIn() && !document.documentElement.classList.contains('tek')) openGate('home');   // paylaşılan senaryo: girişsiz izlenir
  askConsent();
  if (signedIn()) setTimeout(hakYenile, 800);
})();
