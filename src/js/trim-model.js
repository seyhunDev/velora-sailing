// Velora Sailing – Optimist yelken ayarı modeli (öğretim amaçlı, yaklaşık). Tarayıcıda ve node'da çalışır.
// Girdi: teknedeki gerçek ayarlar (iskota, gırcala, palanga, köşe, direk bağları, direk eğimi, salma) + rüzgar + seyir.
// Çıktı: yelken şekli (derinlik, kambur yeri, tepe açıklığı, kırışıklar, pırpır) + sonuç (hız, orsa, yatma, dümen) + uyarılar.
// Sayılar kılavuzlardan (OneSails, North, Quantum) ve sınıf kuralından (IODA) yaklaşık; kesin ölçüm değildir.

export const WINDS = {
  hafif: { name: 'Hafif', kn: '0-6 knot', lvl: 0 },
  orta: { name: 'Orta', kn: '7-12 knot', lvl: 1 },
  sert: { name: 'Sert', kn: '13+ knot', lvl: 2 }
};
export const COURSES = {
  orsa: { name: 'Orsa', awa: 45 },
  apaz: { name: 'Apaz', awa: 95 },
  pupa: { name: 'Pupa', awa: 170 }
};

// Kontroller: gerçek teknedeki yerleri ve birimleri
// sheet: bumba açısı (derece, tekne ortasından) · sprit/vang/out: 0 gevşek → 1 sıkı · ties: [üst, orta, alt] mm (kural: en çok 10)
// rake: direk tepesinden kıç aynası üst kenarına (m) · board: salma 0 yukarı → 1 tam aşağı
export const LIMITS = {
  sheet: [0, 85], sprit: [0, 1], vang: [0, 1], out: [0, 1], tie: [0, 10], rake: [2.74, 2.88], board: [0, 1]
};

// Hava × seyir için önerilen ayar (kılavuzların ortak yönü; direk eğimi ve bağlar OneSails kılavuzundan)
export function recommended(wind, course = 'orsa') {
  const base = {
    hafif: { sheet: 11, sprit: 0.42, vang: 0.12, out: 0.35, ties: [5, 3, 4], rake: 2.80, board: 1 },
    orta: { sheet: 9, sprit: 0.55, vang: 0.5, out: 0.6, ties: [2, 2, 2], rake: 2.795, board: 1 },
    sert: { sheet: 13, sprit: 0.62, vang: 0.9, out: 0.92, ties: [0, 3, 0], rake: 2.775, board: 1 }
  }[wind];
  const r = { ...base, ties: base.ties.slice() };
  if (course === 'apaz') { r.sheet = 45; r.board = 0.55; r.vang = Math.min(r.vang, 0.45); r.out = Math.min(r.out, 0.5); }
  if (course === 'pupa') { r.sheet = 80; r.board = 0.3; r.vang = Math.min(r.vang, 0.35); r.out = Math.min(r.out, 0.4); r.sprit = Math.min(r.sprit, 0.5); }
  return r;
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sq = x => x * x;

// İdeal bumba açısı (rüzgara göre yelkenin hücum açısı doğru olsun)
function idealSheet(wind, course) {
  if (course === 'apaz') return 45;
  if (course === 'pupa') return 80;
  return { hafif: 11, orta: 9, sert: 13 }[wind];
}

function shapeOf(c, W, beta) {
  const [gTop, gMid, gBot] = c.ties;
  // palanga (Optimist'te bumba emniyeti: çenenin dibinden direğe) orsa yakasını gerer; iskota kaçınca bumbanın kalkmasını sınırlar
  const rise = (1 - c.vang) * clamp((beta - 4) / 40, 0, 1) * 8;                      // bumba ucunun kalkması (derece)
  const depthFoot = 0.045 + 0.11 * (1 - c.out) + 0.002 * gBot;
  const depthMid = 0.07 + 0.03 * (1 - c.out) + 0.004 * gMid + 0.05 * Math.max(0, 0.5 - c.sprit) - 0.012 * c.vang + 0.003 * W;
  const depthTop = 0.06 + 0.006 * gTop + 0.09 * Math.max(0, 0.48 - c.sprit) - 0.01 * Math.max(0, c.sprit - 0.7);
  const draft = clamp(0.5 - 0.1 * c.vang + 0.035 * W - 0.004 * (gMid - 2), 0.36, 0.56);   // kamburun yeri (0 orsa yakası → 1 arka yaka)
  const twist = clamp(3 + 9 * (1 - c.vang) * (0.35 + clamp(beta / 30, 0, 1)) + 14 * Math.max(0, 0.45 - c.sprit) + 2.5 * W, 2, 30);  // tepe açıklığı (derece)
  return { rise, depthFoot, depthMid, depthTop, draft, twist };
}

export function evaluate(c, wind = 'orta', course = 'orsa') {
  const W = WINDS[wind].lvl, R = recommended(wind, course), up = course === 'orsa';
  const [gTop, gMid, gBot] = c.ties;
  const beta = clamp(c.sheet, 0, 85);
  const { rise, depthFoot, depthMid, depthTop, draft, twist } = shapeOf(c, W, beta);
  const RS = shapeOf(R, W, R.sheet);                                                // kılavuz ayarının şekli = hedef
  // kırışıklar 0..1
  const wrThroat = clamp((0.38 - c.sprit) / 0.3, 0, 1);                            // gevşek gırcala: direk tepesinden köşeye
  const wrPeak = clamp((c.sprit - 0.78) / 0.2, 0, 1);                              // sıkı gırcala: tepeden karulaya
  const wrLuffH = clamp((0.3 - c.vang) / 0.3, 0, 1) * (W >= 1 ? 1 : 0.35);          // gevşek orsa yakası: bağlarda yatay kırışık
  const wrLuffV = clamp((c.vang - 0.75) / 0.25, 0, 1) * (W === 0 ? 1 : 0.4);        // fazla gergin: direk boyunca dikey kırışık
  const wrFoot = clamp((0.25 - c.out) / 0.25, 0, 1) * 0.6 + clamp((c.out - 0.85) / 0.15, 0, 1) * (W === 0 ? 0.7 : 0.2);
  // hücum açısı: iskota (bumba açısı) idealden farklı
  const aoa = idealSheet(wind, course) - beta;                                      // + : fazla çekik, − : fazla kaçık
  const luffing = up || course === 'apaz' ? clamp((-aoa - 4) / 10, 0, 1) : clamp((-aoa - 6) / 12, 0, 1);
  const stall = course === 'pupa' ? 0 : clamp((aoa - 3) / 8, 0, 1);
  // ---- sonuç ----
  const dTarget = RS.depthMid, tTarget = RS.twist;
  const power = (depthMid / 0.1) * (1 - twist / 45) * (1 - luffing * 0.8);
  const heelOf = (pw, v) => clamp([1, 4, 12][W] * pw * (up ? 1 : 0.4) + (v < 0.4 && W === 2 && up ? 6 : 0), 0, 30);
  const heel = heelOf(power, c.vang), heelRec = heelOf((RS.depthMid / 0.1) * (1 - RS.twist / 45), R.vang);
  // direk eğimi: kısa mesafe = direk kıça yatık → dümen daha çok çeker (orsalatır)
  const rakeErr = (R.rake - c.rake) * 100;                                          // cm, + : fazla kıça yatık
  const helm = clamp(rakeErr * 0.9 + (heel - heelRec) * 0.35 + (c.board - R.board) * 2 + 1, -10, 10);   // kılavuz ayarında hafif çeker (+1)   // + yeke çeker (orsalar), − iter
  let speed = 100;
  speed -= sq(aoa > 0 ? aoa / 2.2 : aoa / 3.2) * 1.0;
  speed -= sq((depthMid - dTarget) / 0.012) * (up ? 3 : 1.2);
  speed -= sq((twist - tTarget) / 3.5) * (up ? 2.2 : 1);
  speed -= (wrThroat + wrPeak) * 7 + wrLuffH * 5 + wrLuffV * 4 + wrFoot * 3;
  speed -= Math.max(0, heel - Math.max(10, heelRec)) * 2.2;
  speed -= sq((helm - 1) / 3) * 2;
  if (up) speed -= sq((1 - c.board) * 4) * 1.4;
  else speed -= Math.max(0, c.board - R.board - 0.2) * 12;
  speed = clamp(Math.round(speed), 5, 100);
  let point = up ? 100 - sq((depthMid - dTarget) / 0.012) * 2 - sq(Math.max(0, twist - tTarget - 2) / 3) * 3 - Math.max(0, -aoa) * 3 - Math.max(0, aoa - 2) * 1.5
    - (1 - c.board) * 40 - Math.max(0, heel - 10) * 2 - (wrThroat + wrLuffH) * 6 : null;
  if (point !== null) point = clamp(Math.round(point), 5, 100);

  // ---- uyarılar (kısa, 10-14 yaş) ----
  const tips = [];
  const tip = (key, lvl, text) => tips.push({ key, lvl, text });
  if (stall > 0.15) tip('sheet', stall > 0.6 ? 2 : 1, 'İskota fazla çekik: yelken boğuluyor, rüzgaraltı kurdeleleri düşüyor. Biraz kaçır.');
  if (luffing > 0.15) tip('sheet', luffing > 0.6 ? 2 : 1, 'İskota fazla kaçık: yelken orsa yakasından pırpır ediyor. Biraz çek.');
  if (wrThroat > 0.2) tip('sprit', 2, 'Gırcala gevşek: direk tepesinden köşeye (clew) uzanan kırışık var. Gırcalayı sık.');
  if (wrPeak > 0.2) tip('sprit', 2, 'Gırcala fazla sıkı: tepeden karulaya (tack) kırışık var. Biraz gevşet.');
  if (wrLuffH > 0.3) tip('vang', 1, 'Palanga gevşek: direk bağlarının yanında yatay kırışıklar var. Palangayı al.');
  if (wrLuffV > 0.3) tip('vang', 1, 'Palanga fazla sıkı: direk boyunca dikey kırışık var. Hafif havada gevşet.');
  if (up && twist < tTarget - 3) tip('vang', 1, 'Tepe çok kapalı (twist az): arka yaka sıkı, tekne yavaşlar. Palangayı ya da iskotayı biraz bırak.');
  if (up && twist > tTarget + 5 && c.vang < R.vang - 0.15) tip('vang', 1, 'Tepe fazla açık (twist çok): güç kaçıyor. Palangayı al.');
  if (W === 2 && up && c.vang < 0.55) tip('vang', 1, 'Sert havada palangayı sık: bumba kalkmasın, tepe fazla açılmasın.');
  if (W === 0 && c.out > 0.75 && up) tip('out', 1, 'Hafif havada köşe fazla sıkı: yelken düz kaldı, güç az. Köşeyi biraz bırak.');
  if (W === 2 && c.out < 0.6 && up) tip('out', 1, 'Sert havada köşe gevşek: alt kısım torbalı, tekne yatıyor. Köşeyi sık.');
  if (W === 2 && gTop > 3 && up) tip('ties', 1, 'Sert havada üst bağlar açık: tepe torbalı kalıyor. Üst bağları direğe yaklaştır.');
  if (W === 0 && Math.max(gTop, gMid, gBot) < 2) tip('ties', 1, 'Hafif havada bağlar çok sıkı: yelken düz, güç az. Bağları biraz aç.');
  if (up && helm > 4) tip('rake', 1, 'Dümen çok çekiyor: direk fazla kıça yatık ya da tekne çok yatıyor.');
  if (up && helm < -1.5) tip('rake', 1, 'Dümen itiyor (başı rüzgaraltına kaçıyor): direği biraz kıça yatır.');
  if (up && c.board < 0.8) tip('board', 2, 'Orsada salma tam aşağıda olmalı: yoksa tekne yana kayar.');
  if (course === 'pupa' && c.board > 0.6) tip('board', 1, 'Pupada salmayı kaldır: daha az sürtünme, daha hızlı.');
  if (heel > 12) tip('heel', 1, 'Tekne fazla yatıyor: dışarı çık (küpeşteye otur), gerekirse iskotayı biraz kaçır.');
  tips.sort((a, b) => b.lvl - a.lvl);

  // kurdeleler (telltale): -1 rüzgaraltı düşük (boğulma), 0 iki yan düz, +1 rüzgarüstü kalkık (pırpır)
  const tell = stall > 0.2 ? -1 : luffing > 0.2 ? 1 : 0;
  return {
    shape: { beta, rise, depth: [depthFoot, depthMid, depthTop], draft, twist, ties: [gTop, gMid, gBot], sprit: c.sprit, vang: c.vang, out: c.out,
      rake: c.rake, board: c.board, wr: { throat: wrThroat, peak: wrPeak, luffH: wrLuffH, luffV: wrLuffV, foot: wrFoot }, luffing, stall, tell },
    res: { speed, point, heel, helm, aoa, power },
    tips, rec: R
  };
}
