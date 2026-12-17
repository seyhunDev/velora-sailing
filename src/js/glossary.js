// Sözlük (kullanıcı 2026-11-29): senaryo metinlerindeki yelken terimlerine dokununca kısa açıklama + küçük çizim.
// SailGloss.mark(el, text) metni yazar ve terimleri işaretler (her terim bir metinde bir kez).
// SailGloss.open() tüm sözlüğü açar (Ayarlar → Sözlük, ana sayfa #sozluk).
// Yeni terim: TERMS'e { k, ad, en, p: [desen…], m: 'metin', d: çizim } ekle. Desenler küçük harf (Türkçe), kökten sonra ek serbest.
(function (global) {
  'use strict';
  const GREEN = '#22c55e', RED = '#ef4444', ORANGE = '#f97316', WIND = '#7dd3fc', LIME = '#d4ff3a', MUTED = 'rgba(255,255,255,.45)';
  const rad = a => a * Math.PI / 180;

  // ---------- çizim yardımcıları (viewBox 0 0 120 84, rüzgar yukarıdan) ----------
  function wind(x = 14, y = 16, a = 0, c = WIND, op = 1) {
    return `<g transform="translate(${x} ${y}) rotate(${a})" opacity="${op}"><path d="M0 -11V7" stroke="${c}" stroke-width="2" stroke-linecap="round"/><path d="M-4 3 0 9 4 3" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  // tekne: h pusula yönü (0 = rüzgara), t 's' sancak / 'i' iskele kontra, boom = bumba açısı (kıçtan), s ölçek
  function boat(x, y, h, t, o = {}) {
    const s = (o.s || 1) * 1.25, c = o.c || (t === 's' ? GREEN : RED), side = t === 's' ? -1 : 1;
    const b = rad(o.boom != null ? o.boom : 18), L = 13;
    const bx = side * Math.sin(b) * L, by = -3 + Math.cos(b) * L;
    const sail = o.flap ? `<path d="M0 -3 q2 3 0 5 q-2 3 0 5 q2 3 0 4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`
      : `<path d="M0 -3 Q${(bx / 2 + side * 3).toFixed(1)} ${((by - 3) / 2).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`;
    return `<g transform="translate(${x} ${y}) rotate(${h}) scale(${s})" opacity="${o.op || 1}"><path d="M0 -10 C5 -6 5.6 3 4.4 10 L-4.4 10 C-5.6 3 -5 -6 0 -10Z" fill="${c}" stroke="rgba(0,0,0,.35)" stroke-width="1"/>${sail}</g>`;
  }
  const buoy = (x, y, c = ORANGE, r = 4.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="rgba(0,0,0,.4)"/>`;
  const cboat = (x, y, c = '#cbd5e1') => `<g transform="translate(${x} ${y})"><path d="M-12 -5h18l6 5-6 5h-18z" fill="${c}" stroke="rgba(0,0,0,.4)"/><path d="M-4 -5v-9l7 3-7 3" fill="${ORANGE}" stroke="none"/></g>`;
  const line = (x1, y1, x2, y2, c = MUTED, w = 1.6, dash = '4 3') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;
  const txt = (x, y, s, c = '#e4e4e7', a = 'middle', fs = 9) => `<text x="${x}" y="${y}" fill="${c}" font-size="${fs}" font-weight="700" text-anchor="${a}" font-family="Inter,system-ui,sans-serif">${s}</text>`;
  // eğri ok: başlangıç, kontrol, bitiş
  function curve(x1, y1, cx, cy, x2, y2, c = LIME, dash = '') {
    const a = Math.atan2(y2 - cy, x2 - cx), h = 5;
    const p1 = [x2 - h * Math.cos(a - .5), y2 - h * Math.sin(a - .5)], p2 = [x2 - h * Math.cos(a + .5), y2 - h * Math.sin(a + .5)];
    return `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/><path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L${x2} ${y2} L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  // start hattı: pin solda, hakem botu sağda
  const startLine = (hl = '') => line(22, 50, 98, 50, hl === 'line' ? LIME : MUTED, hl === 'line' ? 2.2 : 1.4, hl === 'line' ? '' : '4 3') +
    buoy(20, 50, ORANGE, hl === 'pin' ? 6 : 4.5) + (hl === 'pin' ? `<circle cx="20" cy="50" r="10" fill="none" stroke="${LIME}" stroke-width="1.6"/>` : '') +
    cboat(104, 50) + (hl === 'cb' ? `<rect x="88" y="34" width="30" height="24" rx="6" fill="none" stroke="${LIME}" stroke-width="1.6"/>` : '');
  // yandan görünüş (palanga, bumba, salma)
  function side(hl) {
    const on = k => hl === k ? LIME : '#cbd5e1', w = k => hl === k ? 3 : 1.8;
    return `<path d="M24 56 Q60 66 96 56 L92 50 L28 50Z" fill="#334155" stroke="#94a3b8" stroke-width="1"/>` +
      `<path d="M58 50V10" stroke="#cbd5e1" stroke-width="2"/><path d="M58 12 L84 6 L86 44 L58 44Z" fill="rgba(255,255,255,.18)" stroke="#e4e4e7" stroke-width="1"/>` +
      `<path d="M58 44 L90 44" stroke="${on('bumba')}" stroke-width="${w('bumba')}" stroke-linecap="round"/>` +
      `<path d="M58 50 L70 44" stroke="${on('palanga')}" stroke-width="${w('palanga')}" stroke-linecap="round"/>` +
      `<path d="M52 58 L50 ${hl === 'salma' ? 80 : 76} L56 ${hl === 'salma' ? 80 : 76} L57 58Z" fill="${on('salma')}"/>` +
      `<path d="M96 56 L100 74 L104 74 L99 54" fill="#94a3b8"/>` + `<path d="M8 58H112" stroke="${WIND}" stroke-width="1" opacity=".5"/>`;
  }
  const svg = body => `<svg viewBox="0 0 120 84" aria-hidden="true">${body}</svg>`;

  // ---------- terimler ----------
  const TERMS = [
    { k: 'orsa', ad: 'Orsa', en: 'close-hauled', p: ['orsa(?!la|lı|lay| şamandıra)'],
      m: 'Rüzgara olabildiğince yakın gitmek. Optimist rüzgara yaklaşık 45 derece açıyla gider. Daha fazla yaklaşırsan yelken boşalır.',
      d: wind(60, 14) + line(60, 28, 60, 78, MUTED, 1) + line(60, 78, 26, 44, LIME, 1.4) + boat(36, 54, -45, 's', { boom: 12 }) + txt(70, 62, '45°', LIME, 'start', 10) },
    { k: 'orsalamak', ad: 'Orsalamak', en: 'head up', p: ['orsala', 'orsalı'],
      m: 'Burnu rüzgara doğru çevirmek. Tekne yavaşlar, yelken boşalmaya başlar. Start öncesi fren yapmanın bir yolu.',
      d: wind() + boat(64, 54, -75, 's', { boom: 35 }) + curve(50, 50, 48, 32, 62, 22) + txt(116, 76, 'rüzgara dön', LIME, 'end') },
    { k: 'bordalamak', ad: 'Bordalamak', en: 'bear away', p: ['bordala'],
      m: 'Burnu rüzgardan uzağa çevirmek. Yelkeni açarsın, tekne hızlanır. Bir teknenin arkasından geçmek için de bordalarsın.',
      d: wind() + boat(58, 34, -40, 's', { boom: 15 }) + curve(48, 26, 30, 40, 34, 64) + txt(116, 76, 'rüzgardan kaç', LIME, 'end') },
    { k: 'kafa-ac', ad: 'Kafa açmak', en: 'bear away', p: ['kafa aç', 'kafayı aç'],
      m: 'Bordalamakla aynı: burnu rüzgardan uzağa çevirmek. Şamandırayı dönüp pupaya geçerken kafa açarsın.',
      d: wind() + boat(58, 34, -40, 's', { boom: 15 }) + curve(48, 26, 30, 40, 34, 64) },
    { k: 'pupa', ad: 'Pupa', en: 'run', p: ['pupa'],
      m: 'Rüzgar tam arkandan gelir. Yelkeni sonuna kadar açarsın, bumba yana uzanır.',
      d: wind(60, 14) + boat(60, 52, 180, 's', { boom: 80 }) + curve(60, 66, 60, 72, 60, 80, LIME) },
    { k: 'apaz', ad: 'Apaz', en: 'reach', p: ['apaz'],
      m: 'Rüzgar yandan gelir, tekne rüzgara dik gider. Optimistin en hızlı seyri. Yelken yarıya kadar açıktır.',
      d: wind(60, 14) + boat(62, 52, -90, 's', { boom: 50 }) + curve(46, 52, 36, 52, 22, 52, LIME) },
    { k: 'tramola', ad: 'Tramola', en: 'tack', p: ['tramola', 'tıramola'],
      m: 'Burnu rüzgarın içinden geçirip öbür kontraya dönmek. Yelken bir an boşalır, sonra öbür tarafta dolar.',
      d: wind(60, 12) + boat(30, 62, -45, 's') + curve(38, 52, 58, 20, 80, 46) + boat(90, 56, 45, 'i') },
    { k: 'kavanca', ad: 'Kavança', en: 'gybe', p: ['kavança'],
      m: 'Kıçı rüzgarın içinden geçirip öbür kontraya dönmek. Rüzgar arkadayken yapılır, bumba hızla öbür tarafa geçer. Başını eğ!',
      d: wind(60, 12) + boat(30, 30, -150, 's', { boom: 75 }) + curve(36, 44, 60, 76, 84, 44) + boat(90, 30, 150, 'i', { boom: 75 }) },
    { k: 'sancak', ad: 'Sancak kontra', en: 'starboard tack', p: ['sancak kontra', 'sancak tekne', 'sancakta', 'sancağa'],
      m: 'Rüzgar teknenin sağından gelir, bumba sol tarafta durur. Karşılaşmada sancak kontra tekne haklıdır.',
      d: wind(78, 14) + boat(56, 50, -45, 's', { s: 1.4 }) + txt(116, 76, 'rüzgar sağda', GREEN, 'end') },
    { k: 'iskele', ad: 'İskele kontra', en: 'port tack', p: ['iskele kontra', 'iskele tekne', 'iskelede', 'iskeleye'],
      m: 'Rüzgar teknenin solundan gelir, bumba sağ tarafta durur. Sancak kontra tekneye yol verirsin.',
      d: wind(42, 14) + boat(62, 50, 45, 'i', { s: 1.4 }) + txt(4, 76, 'rüzgar solda', RED, 'start') },
    { k: 'layline', ad: 'Layline', en: 'layline', p: ['layline'],
      m: 'Şamandırayı tramola atmadan geçebileceğin son çizgi. Erken gelirsen bir tramola daha atarsın, çok geç gelirsen yol kaybedersin.',
      d: wind(14, 14) + buoy(60, 14) + line(60, 14, 18, 56, LIME, 1.4) + line(60, 14, 102, 56, LIME, 1.4) + boat(88, 46, -45, 's') + txt(60, 76, 'son çizgi', LIME) },
    { k: 'orsa-sam', ad: 'Orsa şamandırası', en: 'windward mark', p: ['orsa şamandıra', 'rüzgarüstü şamandıra'],
      m: 'Parkurun rüzgara karşı en üstteki şamandırası. Oraya orsa gidip tramolalarla çıkarsın.',
      d: wind(14, 14) + buoy(60, 16, ORANGE, 6) + curve(36, 74, 30, 50, 52, 40, MUTED, '3 3') + curve(52, 40, 74, 30, 60, 24, MUTED, '3 3') + boat(40, 64, -45, 's') },
    { k: 'ruzgaralti', ad: 'Rüzgaraltı', en: 'leeward', p: ['rüzgaraltı', 'rüzgar altı'],
      m: 'Rüzgarın gittiği taraf. Yan yana iki teknede rüzgardan uzak olan rüzgaraltı teknedir ve haklıdır.',
      d: wind() + boat(70, 36, -45, 's', { op: .55 }) + boat(52, 56, -45, 's', { c: LIME }) + txt(36, 76, 'rüzgaraltı', LIME) + txt(94, 30, 'rüzgarüstü', MUTED) },
    { k: 'ruzgarustu', ad: 'Rüzgarüstü', en: 'windward', p: ['rüzgarüstü(?! şamandıra)', 'rüzgar üstü'],
      m: 'Rüzgarın geldiği taraf. Yan yana iki teknede rüzgara yakın olan rüzgarüstü teknedir ve yol verir.',
      d: wind() + boat(70, 36, -45, 's', { c: LIME }) + boat(52, 56, -45, 's', { op: .55 }) + txt(94, 30, 'rüzgarüstü', LIME) + txt(36, 76, 'rüzgaraltı', MUTED) },
    { k: 'yanyana', ad: 'Yan yana', en: 'overlap', p: ['yan yana'],
      m: 'Arkadaki teknenin burnu, öndekinin kıçından geçen çizgiyi geçtiyse iki tekne yan yanadır.',
      d: wind() + boat(46, 40, -90, 's') + boat(64, 60, -90, 's') + line(57, 22, 57, 78, LIME, 1.4) + txt(86, 30, 'kıç çizgisi', LIME) },
    { k: 'bolge', ad: 'Bölge', en: 'zone', p: ['bölge'],
      m: 'Şamandıranın çevresinde üç tekne boyu genişliğinde daire. Bölgeye girerken yan yana olan içerideki tekneye yer verilir.',
      d: `<circle cx="60" cy="42" r="34" fill="${LIME}" fill-opacity=".08" stroke="${LIME}" stroke-width="1.4" stroke-dasharray="4 3"/>` + buoy(60, 42) +
        boat(30, 30, 120, 's', { s: .7, boom: 50 }) + boat(40, 16, 120, 's', { s: .7, boom: 50 }) + line(60, 42, 94, 42, MUTED, 1, '') + txt(77, 38, '3 boy', '#e4e4e7') },
    { k: 'pin', ad: 'Pin', en: 'pin end', p: ['pin'],
      m: 'Start hattının şamandıra ucu. Öbür uçta hakem botu durur. Hangi uç rüzgara yakınsa o taraftan start almak avantajlıdır.',
      d: wind(60, 14) + startLine('pin') + txt(14, 72, 'pin', LIME, 'start') + txt(118, 72, 'hakem botu', MUTED, 'end') },
    { k: 'hakem', ad: 'Hakem botu', en: 'committee boat', p: ['hakem bot'],
      m: 'Start hattının sağ ucundaki tekne. Bayrakları ve sesli işaretleri buradan verirler. Hakem botuna değmek yasaktır.',
      d: wind(60, 14) + startLine('cb') + txt(14, 72, 'pin', MUTED, 'start') + txt(118, 72, 'hakem botu', LIME, 'end') },
    { k: 'start-hatti', ad: 'Start hattı', en: 'start line', p: ['start hat'],
      m: 'Pin ile hakem botu arasındaki görünmez çizgi. Start işaretinde burnun bu çizginin altında olmalı.',
      d: wind(60, 14) + startLine('line') + boat(44, 62, -45, 's', { s: .8 }) + boat(70, 63, -45, 's', { s: .8 }) },
    { k: 'erken', ad: 'Erken çıkmak', en: 'OCS', p: ['erken çık', 'erken kal', 'erken start', 'ocs'],
      m: 'Start işaretinde teknenin bir parçası start hattının üstündeyse erkensin. Hattın altına dönüp yeniden start alırsın.',
      d: wind(60, 14) + startLine() + boat(60, 46, -45, 's', { c: RED }) + boat(36, 62, -45, 's', { s: .8 }) + txt(60, 30, 'erken!', RED, 'middle', 10) },
    { k: 'bosluk', ad: 'Boşluk', en: 'hole', p: ['boşluk'],
      m: 'Start hattında tekneler arasında kalan boş yer. Rüzgaraltında boşluğun varsa start işaretinde hızlanıp çıkabilirsin.',
      d: wind(60, 14) + startLine() + boat(36, 60, -45, 's', { s: .8 }) + boat(52, 60, -45, 's', { s: .8 }) + `<rect x="62" y="54" width="18" height="14" rx="4" fill="${LIME}" fill-opacity=".18" stroke="${LIME}" stroke-dasharray="3 2"/>` + boat(90, 60, -45, 's', { s: .8 }) },
    { k: 'pis-hava', ad: 'Pis hava', en: 'dirty air', p: ['pis hava', 'pis rüzgar'],
      m: 'Önündeki teknenin yelkeninden çıkan bozuk rüzgar. Onun rüzgaraltında ve arkasında kalırsan yavaşlarsın.',
      d: wind() + `<path d="M58 40 L44 80 L94 80 L68 40Z" fill="#94a3b8" fill-opacity=".22"/>` + boat(62, 34, -45, 's') + boat(70, 66, -45, 's', { op: .6 }) + txt(98, 76, 'yavaş', '#94a3b8') },
    { k: 'temiz-hava', ad: 'Temiz hava', en: 'clean air', p: ['temiz hava', 'temiz rüzgar'],
      m: 'Önünde yelkenini bozan tekne yoksa temiz havadasın. En hızlı böyle gidersin.',
      d: wind() + `<path d="M48 36 L34 76 L74 76 L58 36Z" fill="#94a3b8" fill-opacity=".18"/>` + boat(52, 30, -45, 's', { op: .6 }) + boat(92, 56, -45, 's', { c: LIME }) + txt(92, 78, 'temiz', LIME) },
    { k: 'acan', ad: 'Açan rüzgar', en: 'header', p: ['açan rüzgar', 'açan'],
      m: 'Rüzgar burnuna doğru döner, gideceğin yerden uzaklaştırır. Çoğu zaman tramola atma zamanıdır.',
      d: wind(60, 14, 0, WIND, .35) + wind(60, 14, -30) + boat(56, 54, -45, 's') + curve(46, 46, 36, 56, 34, 70, LIME) + txt(92, 76, 'uzaklaştırır', LIME) },
    { k: 'ceken', ad: 'Çeken rüzgar', en: 'lift', p: ['çeken rüzgar', 'çeken'],
      m: 'Rüzgar arkana doğru döner, burnunu gideceğin yere çevirebilirsin. Bu kontrada devam et.',
      d: wind(60, 14, 0, WIND, .35) + wind(60, 14, 30) + boat(56, 54, -45, 's') + curve(46, 46, 44, 32, 54, 26, LIME) + txt(92, 76, 'yaklaştırır', LIME) },
    { k: 'baş-ver', ad: 'Rüzgara baş vermek', en: 'head to wind', p: ['rüzgara baş', 'burnu rüzgarda(?!n)', 'burun rüzgarda(?!n)'],
      m: 'Burnu tam rüzgara çevirip durmak. Yelken bayrak gibi dalgalanır, tekne yavaşlar. Start öncesi bekleme yolu.',
      d: wind(60, 12) + boat(60, 52, 0, 's', { flap: true, s: 1.5 }) },
    { k: 'doldur', ad: 'Yelkeni doldurmak', en: 'sheet in', p: ['doldur'],
      m: 'Boş duran yelkeni iskotayı çekerek rüzgarla doldurmak. Tekne hemen hızlanmaya başlar.',
      d: wind() + boat(54, 46, -45, 's', { s: 1.4, boom: 12 }) + line(28, 74, 40, 62, LIME, 1.6, '') + line(36, 78, 48, 66, LIME, 1.6, '') + txt(92, 76, 'hızlan', LIME) },
    { k: 'ters-bas', ad: 'Yelkeni ters basmak', en: 'backing', p: ['yelkeni ters', 'ters bas'],
      m: 'Bumbayı rüzgara doğru itersin, yelken öbür taraftan dolar ve tekneyi geri götürür. Geri giden tekne herkese yol verir.',
      d: wind(60, 12) + boat(60, 46, 0, 's', { s: 1.5, boom: -40 }) + curve(60, 64, 60, 72, 60, 80, RED) + txt(92, 76, 'geri', RED) },
    { k: 'iskota', ad: 'İskota', en: 'sheet', p: ['iskota'],
      m: 'Yelkeni ayarladığın ip. Çekersen yelken içeri gelir, kaçırırsan dışarı açılır.',
      d: wind() + `<g transform="translate(60 44) scale(2.2)"><path d="M0 -14 C7 -8 7.5 4 6 14 L-6 14 C-7.5 4 -7 -8 0 -14Z" fill="#334155" stroke="#94a3b8" stroke-width=".6"/><path d="M0 -6 L-10 9" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/><path d="M-10 9 Q-5 12 0 8" fill="none" stroke="${LIME}" stroke-width="1" stroke-dasharray="1.5 1"/></g>` + txt(92, 76, 'iskota', LIME) },
    { k: 'palanga', ad: 'Palanga', en: 'boom vang', p: ['palanga'],
      m: 'Bumbayı aşağı çeken ip. Rüzgar sertleşince ve pupada yelkenin şeklini tutar.',
      d: side('palanga') + txt(26, 20, 'palanga', LIME, 'start') },
    { k: 'bumba', ad: 'Bumba', en: 'boom', p: ['bumba'],
      m: 'Yelkenin alt kenarını tutan yatay sopa. Kavançada hızla öbür tarafa geçer, başını eğ.',
      d: side('bumba') + txt(26, 20, 'bumba', LIME, 'start') },
    { k: 'salma', ad: 'Salma', en: 'daggerboard', p: ['salma(?!k)'],
      m: 'Teknenin altındaki uzun tahta. Teknenin yana kaymasını önler. Pupada biraz kaldırırsın.',
      d: side('salma') + txt(26, 20, 'salma', LIME, 'start') },
    { k: 'kapi', ad: 'Kapı', en: 'gate', p: ['kapı'],
      m: 'Yan yana iki şamandıra. Aralarından geçip istediğin birini dönersin.',
      d: wind(60, 12) + buoy(36, 56) + buoy(84, 56) + line(36, 56, 84, 56, MUTED, 1.2) + boat(58, 30, 180, 's', { boom: 75 }) + curve(58, 42, 58, 56, 58, 72, LIME) },
    { k: 'hat-yayi', ad: 'Hat yayı', en: 'line sag', p: ['hat yay'],
      m: 'Ortadaki tekneler start hattının gerisinde kalır, sıra bir yay gibi bükülür. Ortada start hattına daha yakın durabilirsin.',
      d: wind(60, 12) + startLine() + `<path d="M28 56 Q60 76 92 56" fill="none" stroke="${LIME}" stroke-width="1.4" stroke-dasharray="3 3"/>` + boat(34, 60, -45, 's', { s: .7 }) + boat(60, 68, -45, 's', { s: .7 }) + boat(86, 60, -45, 's', { s: .7 }) },
    { k: 'transit', ad: 'Transit', en: 'transit', p: ['transit'],
      m: 'Pin ile hakem botunun hizasında karadaki bir nokta. Ona bakarak start hattına ne kadar yakın olduğunu anlarsın.',
      d: startLine() + line(20, 50, 4, 50, LIME, 1.4) + `<path d="M0 30 L8 40 L0 50Z" fill="#94a3b8"/>` + line(104, 50, 118, 50, LIME, 1.4) + txt(10, 66, 'kara', '#94a3b8') },
    { k: 'barging', ad: 'Barging', en: 'barging', p: ['barging', 'sokul'],
      m: 'Rüzgarüstünden gelip hakem botuyla tekneler arasına girmeye çalışmak. Yer hakkın yok, giremezsin.',
      d: wind(14, 14) + startLine() + boat(84, 60, -45, 's', { s: .8 }) + boat(104, 22, -135, 's', { c: RED, boom: 40 }) + curve(98, 30, 98, 42, 94, 50, RED) + txt(60, 28, 'yasak', RED) },
    { k: 'tur-ceza', ad: 'İki tur ceza', en: 'penalty turns', p: ['iki tur', 'tur ceza'],
      m: 'Bir kuralı çiğneyince hemen iki tam tur atarsın. Her turda bir tramola ve bir kavança vardır.',
      d: boat(60, 42, -45, 's') + `<circle cx="60" cy="42" r="20" fill="none" stroke="${LIME}" stroke-width="1.6" stroke-dasharray="5 3"/><circle cx="60" cy="42" r="28" fill="none" stroke="${LIME}" stroke-width="1.2" stroke-dasharray="5 3" opacity=".6"/>` + txt(60, 82, '2 tur', LIME) },
    { k: 'protesto', ad: 'Protesto', en: 'protest', p: ['protesto'],
      m: 'Başka bir tekne kuralı çiğnediyse "Protesto" diye bağırıp kırmızı bayrak gösterirsin.',
      d: boat(60, 50, -45, 's', { s: 1.4 }) + `<path d="M74 40V14" stroke="#e4e4e7" stroke-width="1.6"/><path d="M74 14h20l-5 6 5 6H74z" fill="${RED}"/>` },
    { k: 'hazirlik', ad: 'Hazırlık bayrağı', en: 'preparatory flag', p: ['hazırlık bayrağ'],
      m: 'Starttan dört dakika önce çekilir. P, I, Z, U ya da siyah bayrak olabilir. Bir dakika kala iner.',
      d: cboat(60, 60) + `<path d="M56 46V14" stroke="#e4e4e7" stroke-width="1.6"/><rect x="57" y="14" width="22" height="15" fill="#2563eb"/><rect x="63" y="18" width="10" height="7" fill="#fff"/>` + txt(92, 82, '4 dk', LIME) },
    { k: 'siyah', ad: 'Siyah bayrak', en: 'black flag', p: ['siyah bayrak'],
      m: 'Son bir dakikada start hattının üstündeysen diskalifiye olursun. Yeniden start alsan bile sayılmaz.',
      d: cboat(60, 60) + `<path d="M56 46V14" stroke="#e4e4e7" stroke-width="1.6"/><rect x="57" y="14" width="22" height="15" fill="#111" stroke="#666"/>` + txt(92, 82, 'dikkat', RED) },
    { k: 'u-bayrak', ad: 'U bayrağı', en: 'U flag', p: ['u bayrağ'],
      m: 'Son bir dakikada start hattı, pin ve hakem botunun oluşturduğu üçgenin içindeysen diskalifiye olursun.',
      d: cboat(60, 60) + `<path d="M56 46V14" stroke="#e4e4e7" stroke-width="1.6"/><rect x="57" y="14" width="22" height="15" fill="${RED}"/><rect x="57" y="14" width="11" height="7.5" fill="#fff"/><rect x="68" y="21.5" width="11" height="7.5" fill="#fff"/>` },
    // kurallar
    { k: 'k10', ad: 'Kural 10', en: 'opposite tacks', p: ['kural 10(?!\\d)'],
      m: 'Karşı kontralarda iskele kontra tekne, sancak kontra tekneye yol verir.',
      d: wind(60, 12) + boat(82, 44, -45, 's') + boat(34, 50, 45, 'i') + curve(42, 44, 62, 76, 94, 64, RED, '3 2') + txt(96, 30, 'haklı', GREEN) + txt(22, 76, 'yol ver', RED) },
    { k: 'k11', ad: 'Kural 11', en: 'windward keeps clear', p: ['kural 11(?!\\d)'],
      m: 'Aynı kontrada yan yanaysanız rüzgarüstü tekne, rüzgaraltı tekneye yol verir.',
      d: wind() + boat(70, 36, -45, 's', { c: RED }) + boat(52, 56, -45, 's') + txt(36, 78, 'haklı', GREEN) + txt(96, 28, 'yol ver', RED) },
    { k: 'k12', ad: 'Kural 12', en: 'clear astern keeps clear', p: ['kural 12(?!\\d)'],
      m: 'Aynı kontrada yan yana değilseniz arkadaki tekne, öndekine yol verir.',
      d: wind() + boat(46, 34, -45, 's') + boat(76, 64, -45, 's', { c: RED }) + txt(30, 58, 'haklı', GREEN) + txt(98, 82, 'yol ver', RED) },
    { k: 'k13', ad: 'Kural 13', en: 'while tacking', p: ['kural 13(?!\\d)'],
      m: 'Tramola atan tekne, tramolası bitene kadar herkese yol verir.',
      d: wind(60, 12) + boat(60, 48, 0, 's', { c: RED, flap: true, s: 1.3 }) + boat(28, 62, -45, 's') + txt(60, 82, 'tramolada yol ver', RED) },
    { k: 'k14', ad: 'Kural 14', en: 'avoiding contact', p: ['kural 14(?!\\d)'],
      m: 'Haklı olsan bile çarpışmamak için elinden geleni yaparsın.',
      d: wind(60, 12) + boat(80, 50, -45, 's') + boat(40, 50, 45, 'i') + `<path d="M56 30l8 8M64 30l-8 8" stroke="${RED}" stroke-width="2.4" stroke-linecap="round"/>` + txt(60, 80, 'çarpışma yok', LIME) },
    { k: 'k15', ad: 'Kural 15', en: 'acquiring right of way', p: ['kural 15(?!\\d)'],
      m: 'Hakkı yeni kazanan tekne, öbürüne kaçması için yer bırakır. Önüne tramola atıp sıkıştıramazsın.',
      d: wind(60, 12) + boat(70, 40, -45, 's', { c: RED }) + boat(52, 60, -45, 's') + txt(100, 70, 'yer bırak', LIME) },
    { k: 'k16', ad: 'Kural 16', en: 'changing course', p: ['kural 16(?!\\d)'],
      m: 'Haklı tekne rotasını değiştirirken öbürüne kaçacak yer bırakır. Aniden önüne dönemez.',
      d: wind(60, 12) + boat(84, 52, -45, 's') + curve(76, 42, 64, 30, 52, 32, LIME, '3 2') + boat(36, 52, 45, 'i') + txt(60, 80, 'aniden dönme', LIME) },
    { k: 'k18', ad: 'Kural 18', en: 'mark-room', p: ['kural 18(?!\\d)'],
      m: 'Bölgeye girerken yan yanaysanız içerideki tekneye şamandırayı dönmesi için yer verirsin.',
      d: `<circle cx="34" cy="42" r="30" fill="${LIME}" fill-opacity=".08" stroke="${LIME}" stroke-width="1.2" stroke-dasharray="4 3"/>` + buoy(34, 42) + boat(58, 38, -90, 's', { boom: 50 }) + boat(64, 56, -90, 's', { c: RED, boom: 50 }) + txt(94, 30, 'iç tekne', GREEN) + txt(96, 74, 'yer ver', RED) },
    { k: 'k21', ad: 'Kural 21', en: 'starting errors, penalties, backing a sail', p: ['kural 21(?!\\d)', 'kural 22(?!\\d)'],
      m: 'Erken çıkıp geri dönen, ceza turu atan ya da yelkeni ters basıp geri giden tekne herkese yol verir.',
      d: wind(60, 12) + startLine() + boat(60, 40, 0, 's', { c: RED, boom: -40 }) + curve(60, 52, 60, 58, 60, 70, RED) + boat(32, 62, -45, 's', { s: .8 }) },
  ];
  const BY = Object.fromEntries(TERMS.map(t => [t.k, t]));
  const LET = 'a-zçğıöşüâîû0-9';
  // tek geçişte en uzun eşleşme: önce uzun desenler
  const PATS = TERMS.flatMap(t => t.p.map(p => ({ k: t.k, p }))).sort((a, b) => b.p.length - a.p.length);
  const RE = new RegExp(`(?<![${LET}])(?:${PATS.map((x, i) => `(?<g${i}>${x.p})`).join('|')})[${LET}'’]*`, 'g');
  const lower = s => s.toLocaleLowerCase('tr');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function find(text) {
    const lo = lower(text), out = [], seen = new Set();
    if (lo.length !== text.length) return out;           // güvenlik: harf sayısı değişirse işaretleme yok
    for (const m of lo.matchAll(RE)) {
      const i = PATS.findIndex((_, j) => m.groups['g' + j] != null), k = PATS[i].k;
      if (seen.has(k)) continue; seen.add(k);
      out.push({ k, a: m.index, b: m.index + m[0].length });
    }
    return out;
  }
  function mark(el, text) {
    text = text == null ? '' : String(text);
    el.textContent = '';
    let at = 0;
    for (const f of find(text)) {
      if (f.a > at) el.append(text.slice(at, f.a));
      const s = document.createElement('span'); s.className = 'gl-term'; s.dataset.gl = f.k; s.tabIndex = 0; s.setAttribute('role', 'button');
      s.title = BY[f.k].ad + ': açıklama'; s.textContent = text.slice(f.a, f.b); el.append(s); at = f.b;
    }
    if (at < text.length) el.append(text.slice(at));
  }

  // ---------- açılır kart ----------
  let pop = null, popFor = null;
  const card = t => `<div class="gl-art">${svg(t.d)}</div><div class="gl-tx"><b>${esc(t.ad)}</b>${t.en && lower(t.en) !== lower(t.ad) ? `<i>${esc(t.en)}</i>` : ''}<p>${esc(t.m)}</p></div>`;
  function closePop() { if (pop) pop.remove(); pop = null; if (popFor) popFor.classList.remove('on'); popFor = null; }
  function openPop(span) {
    const t = BY[span.dataset.gl]; if (!t) return;
    if (popFor === span) { closePop(); return; }
    closePop();
    pop = document.createElement('div'); pop.className = 'gl-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', t.ad);
    pop.innerHTML = card(t) + `<button class="gl-all" type="button">Tüm sözlük</button><button class="gl-x" type="button" aria-label="Kapat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;
    document.body.appendChild(pop); popFor = span; span.classList.add('on');
    pop.querySelector('.gl-x').onclick = closePop;
    pop.querySelector('.gl-all').onclick = () => { closePop(); open(t.k); };
    place(span);
  }
  function place(span) {
    const r = span.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, g = 10;
    const w = Math.min(330, vw - 2 * g); pop.style.width = w + 'px';
    const h = pop.offsetHeight;
    let x = Math.max(g, Math.min(vw - w - g, r.left + r.width / 2 - w / 2));
    let y = r.bottom + 8;
    if (y + h > vh - g) y = r.top - h - 8;                 // altta yer yoksa üste
    if (y < g) y = Math.max(g, vh - h - g);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  }
  if (typeof document === 'undefined') { global.SailGloss = { TERMS, find }; return; }   // node (denetim betikleri)
  document.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('.gl-term');
    if (s) { e.preventDefault(); e.stopPropagation(); openPop(s); return; }
    if (pop && !pop.contains(e.target)) closePop();
  }, true);
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('gl-term')) { e.preventDefault(); openPop(e.target); }
    if (e.key === 'Escape') { if (pop) { closePop(); e.stopPropagation(); } else if (dlg && !dlg.classList.contains('hidden')) { close(); e.stopPropagation(); } }
  }, true);
  addEventListener('resize', closePop);
  document.addEventListener('scroll', closePop, true);

  // ---------- tüm sözlük ----------
  let dlg = null;
  function build() {
    dlg = document.createElement('div'); dlg.className = 'set-dlg gl-dlg hidden'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Sözlük');
    dlg.innerHTML = `<div class="set-panel"><div class="set-head"><h2>Sözlük</h2><button class="btn-round gl-close" title="Kapat (Esc)" aria-label="Kapat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>
      <div class="gl-search"><input type="search" placeholder="Terim ara" aria-label="Terim ara" autocomplete="off"></div>
      <div class="set-body gl-list"></div></div>`;
    document.body.appendChild(dlg);
    const list = dlg.querySelector('.gl-list');
    list.innerHTML = TERMS.map(t => `<div class="gl-row" data-k="${t.k}">${card(t)}</div>`).join('') + '<p class="gl-none" hidden>Bu terim sözlükte yok.</p>';
    dlg.querySelector('.gl-close').onclick = close;
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    const inp = dlg.querySelector('input');
    inp.addEventListener('input', () => {
      const q = lower(inp.value.trim()); let n = 0;
      list.querySelectorAll('.gl-row').forEach(r => { const t = BY[r.dataset.k]; const ok = !q || lower(t.ad + ' ' + t.en + ' ' + t.m).includes(q); r.hidden = !ok; n += ok; });
      list.querySelector('.gl-none').hidden = n > 0;
    });
  }
  function open(k) {
    if (!dlg) build();
    dlg.classList.remove('hidden');
    const inp = dlg.querySelector('input'); inp.value = ''; inp.dispatchEvent(new Event('input'));
    dlg.querySelectorAll('.gl-row.cur').forEach(r => r.classList.remove('cur'));
    const row = k && dlg.querySelector(`.gl-row[data-k="${k}"]`);
    if (row) { row.classList.add('cur'); row.scrollIntoView({ block: 'center' }); }
    else dlg.querySelector('.gl-list').scrollTop = 0;
  }
  function close() { if (dlg) dlg.classList.add('hidden'); if (location.hash === '#sozluk') history.replaceState(null, '', location.pathname + location.search); }
  function fromHash() { if (location.hash === '#sozluk') open(); }
  addEventListener('hashchange', fromHash);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fromHash); else setTimeout(fromHash, 0);

  global.SailGloss = { TERMS, find, mark, open, close };
})(typeof window !== 'undefined' ? window : globalThis);
