// Velora Sailing – Optimist yelken ayarı sayfası (ayar.html): gerçek ölçülü 3D Optimist + teknedeki gerçek ayarlar.
// Model: trim-model.js (ayar → yelken şekli + sonuç), çizim: opti-ioda.js (IODA ölçüleri), deniz: sea3d.js.
import * as THREE from 'three';
import { createSea } from 'sea3d';
import { createOptimist, IODA } from 'opti-ioda';
import { evaluate, recommended, WINDS, COURSES, LIMITS } from 'trim-model';

const $ = id => document.getElementById(id);
const KEY = 'ps.trim2.v1';
const fmt = (x, d = 0) => x.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

// ---------- durum ----------
let st = { wind: 'orta', course: 'orsa', c: recommended('orta', 'orsa') };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && WINDS[s.wind] && COURSES[s.course] && s.c && Array.isArray(s.c.ties)) st = s; } catch (e) { /* yok */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* yok */ } };
let ev = evaluate(st.c, st.wind, st.course);

// ---------- kontroller (gerçek teknedeki adlarıyla) ----------
const word = (v, a, b, c) => v < 0.34 ? a : v < 0.67 ? b : c;
const CTRLS = [
  { k: 'sheet', name: 'İskota', en: 'mainsheet', min: 0, max: 85, step: 1, ends: ['Çek', 'Kaçır'], cam: 'arka',
    val: v => `bumba ${fmt(v)}°`, note: 'Bumbanın açısını ayarlar. Yelkendeki iki yandaki kurdele de düz akmalı.' },
  { k: 'sprit', name: 'Gırcala', en: 'sprit', min: 0, max: 1, step: 0.01, ends: ['Gevşek', 'Sıkı'], cam: 'capraz',
    val: v => word(v, 'gevşek', 'orta', 'sıkı'), note: 'Gırcala ipi (snotter) tepe köşesini kaldırır. Doğru gerginlikte yelkende çapraz kırışık olmaz.' },
  { k: 'vang', name: 'Palanga', en: 'vang', min: 0, max: 1, step: 0.01, ends: ['Gevşek', 'Sıkı'], cam: 'palanga',
    val: v => word(v, 'gevşek', 'orta', 'sıkı'), note: 'Bumbayı direğe doğru aşağı çeker, orsa yakasını gerer, tepenin açılmasını (twist) azaltır. Sert havada sık.' },
  { k: 'out', name: 'Köşe', en: 'outhaul', min: 0, max: 1, step: 0.01, ends: ['Gevşek', 'Sıkı'], cam: 'kose',
    val: v => word(v, 'gevşek', 'orta', 'sıkı'), note: 'Alt yakanın derinliğini ayarlar. Hafif havada bırak (güç), sert havada sık (düz yelken).' },
  { k: 'ties', name: 'Direk bağları', en: 'mast ties', cam: 'bag',
    val: v => v.map(x => fmt(x, x % 1 ? 1 : 0)).join(' · ') + ' mm', note: 'Orsa yakası ile direk arasındaki boşluk (kural: en çok 10 mm). Açık bağ o bölgeyi dolgunlaştırır.' },
  { k: 'rake', name: 'Direk eğimi', en: 'rake', min: LIMITS.rake[0], max: LIMITS.rake[1], step: 0.005, ends: ['Kıça yatık', 'Dik'], cam: 'yan',
    val: v => `${fmt(v, 3)} m`, note: 'Direk tepesinden kıç aynasının üst kenarına ölçülür. Kısa ölçü = direk kıça yatık, dümen daha çok çeker.' },
  { k: 'board', name: 'Salma', en: 'centreboard', min: 0, max: 1, step: 0.05, ends: ['Yukarıda', 'Tam aşağı'], cam: 'salma',
    val: v => v > 0.95 ? 'tam aşağı' : v < 0.05 ? 'yukarıda' : `%${fmt(v * 100)} aşağı`, note: 'Orsada tam aşağı (yana kaymasın), apazda yarım, pupada çoğu yukarı.' }
];
const TIES = [['Üst', 0], ['Orta', 1], ['Alt', 2]];
let focus = null;

function buildCtrls() {
  const host = $('ctrls'); host.innerHTML = '';
  const leg = document.createElement('div'); leg.className = 'tr-legend'; leg.innerHTML = '<i></i>Mavi çizgi: bu hava ve seyir için kılavuzdaki ayar'; host.appendChild(leg);
  for (const C of CTRLS) {
    const el = document.createElement('div'); el.className = 'ctl'; el.dataset.k = C.k;
    const top = `<div class="ctl-top"><span class="ctl-name">${C.name}<em>(${C.en})</em></span><span class="ctl-val"></span></div>`;
    let body;
    if (C.k === 'ties') body = TIES.map(([n, i]) => `<div class="ctl-sub"><span>${n}</span><div class="ctl-sl"><input type="range" min="0" max="10" step="0.5" data-i="${i}" aria-label="${n} direk bağları (mm)"><span class="ctl-rec"></span></div><b></b></div>`).join('');
    else body = `<div class="ctl-sl"><input type="range" min="${C.min}" max="${C.max}" step="${C.step}" aria-label="${C.name}"><span class="ctl-rec"></span></div><div class="ctl-ends"><span>${C.ends[0]}</span><span>${C.ends[1]}</span></div>`;
    el.innerHTML = top + body + `<p class="ctl-note">${C.note}</p>`;
    el.querySelector('.ctl-top').addEventListener('click', () => setFocus(C.k, true));
    for (const inp of el.querySelectorAll('input')) {
      inp.addEventListener('input', () => {
        if (C.k === 'ties') st.c.ties[+inp.dataset.i] = +inp.value; else st.c[C.k] = +inp.value;
        setFocus(C.k, false); changed();
      });
      inp.addEventListener('pointerdown', () => setFocus(C.k, true));
    }
    host.appendChild(el);
  }
}
function syncCtrls() {
  const R = ev.rec;
  for (const C of CTRLS) {
    const el = document.querySelector(`.ctl[data-k="${C.k}"]`); if (!el) continue;
    const v = st.c[C.k], vEl = el.querySelector('.ctl-val');
    vEl.textContent = C.val(v);
    const ins = el.querySelectorAll('input');
    if (C.k === 'ties') {
      ins.forEach((inp, i) => { inp.value = v[i]; inp.closest('.ctl-sub').querySelector('b').textContent = `${fmt(v[i], v[i] % 1 ? 1 : 0)} mm`; recMark(inp, R.ties[i], 0, 10); });
      vEl.classList.toggle('off', v.some((x, i) => Math.abs(x - R.ties[i]) > 1.01));
    } else {
      ins[0].value = v; recMark(ins[0], R[C.k], C.min, C.max);
      const tol = { sheet: 3, rake: 0.0101, board: 0.15 }[C.k] ?? 0.15;
      vEl.classList.toggle('off', Math.abs(v - R[C.k]) > tol);
    }
  }
}
function recMark(inp, r, min, max) {
  const m = inp.parentElement.querySelector('.ctl-rec'), f = (r - min) / (max - min), th = 22;
  m.style.left = `calc(${th / 2}px + (100% - ${th}px) * ${f.toFixed(4)})`;
}
function setFocus(k, moveCam) {
  focus = k;
  for (const el of document.querySelectorAll('.ctl')) el.classList.toggle('on', el.dataset.k === k);
  if (model) model.highlight(k);
  hiT = performance.now();
  const C = CTRLS.find(c => c.k === k);
  if (moveCam && C) goCam(C.cam);
}

// ---------- sonuç paneli ----------
function renderRes() {
  const r = ev.res;
  const meter = (id, vid, v) => { const b = $(id); b.style.width = v + '%'; b.className = v >= 90 ? '' : v >= 75 ? 'mid' : 'low'; $(vid).textContent = '%' + v; };
  meter('mSpeed', 'vSpeed', r.speed);
  $('rowPoint').hidden = r.point === null;
  if (r.point !== null) meter('mPoint', 'vPoint', r.point);
  $('vHeel').textContent = `${fmt(r.heel)}°`;
  $('vHelm').textContent = r.helm > 4 ? 'çok çekiyor' : r.helm > 2.2 ? 'biraz fazla çekiyor' : r.helm >= -0.5 ? 'hafif çekiyor (iyi)' : 'itiyor';
  $('vTell').textContent = ev.shape.tell < 0 ? 'rüzgaraltı düşük' : ev.shape.tell > 0 ? 'rüzgarüstü kalkık' : 'ikisi de düz';
  const ul = $('tips'); ul.innerHTML = '';
  const tips = ev.tips.slice(0, 3);
  if (!tips.length) { const li = document.createElement('li'); li.className = 'ok'; li.textContent = 'Güzel! Bu hava için ayar kılavuza uygun, yelken pürüzsüz.'; ul.appendChild(li); }
  for (const t of tips) {
    const li = document.createElement('li'); li.className = 'l' + t.lvl; li.textContent = t.text;
    const k = CTRLS.some(c => c.k === t.key) ? t.key : null;
    if (k) li.addEventListener('click', () => { setFocus(k, true); document.querySelector(`.ctl[data-k="${k}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    ul.appendChild(li);
  }
  const R = ev.rec, c = st.c;
  const off = Math.abs(c.sheet - R.sheet) > 3 || ['sprit', 'vang', 'out'].some(k => Math.abs(c[k] - R[k]) > 0.15) || Math.abs(c.rake - R.rake) > 0.0101 || Math.abs(c.board - R.board) > 0.15 || c.ties.some((x, i) => Math.abs(x - R.ties[i]) > 1.01);
  $('btnRec').classList.toggle('need', off);
  const s = ev.shape;
  $('shapeTxt').innerHTML = `Derinlik <b>%${fmt(s.depth[1] * 100)}</b> · kambur <b>%${fmt(s.draft * 100)}</b>'de · tepe açıklığı (twist) <b>${fmt(s.twist)}°</b>`;
  // pusula: rüzgar oku, teknenin başına göre (yukarı = tekne başı)
  $('hudWind').setAttribute('transform', `rotate(${COURSES[st.course].awa} 40 40)`);
}
function seg(id, key, onSet) {
  const el = $(id);
  const mark = () => el.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === st[key]));
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || st[key] === b.dataset.v) return; st[key] = b.dataset.v; mark(); onSet && onSet(); changed(); });
  mark();
}
// yumuşak geçiş: kılavuz ayarına kayarak gel (3D'de değişim görünsün)
let tween = null;
function tweenTo(target) {
  const from = JSON.parse(JSON.stringify(st.c)), t0 = performance.now(), D = 700;
  tween = () => {
    const k = Math.min(1, (performance.now() - t0) / D), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    for (const key of Object.keys(target)) st.c[key] = Array.isArray(target[key]) ? target[key].map((v, i) => from[key][i] + (v - from[key][i]) * e) : from[key] + (target[key] - from[key]) * e;
    if (k >= 1) { st.c = JSON.parse(JSON.stringify(target)); tween = null; }
    changed(true);
  };
}
function changed(fromTween) {
  ev = evaluate(st.c, st.wind, st.course);
  syncCtrls(); renderRes();
  if (!fromTween) save(); else if (!tween) save();
}
seg('segWind', 'wind');
seg('segCourse', 'course', () => tweenTo(recommended(st.wind, st.course)));
$('btnRec').addEventListener('click', () => tweenTo(recommended(st.wind, st.course)));
{
  const rows = [
    ['Gövde boyu', '2,30 m', '3.2.2.5 · ±7 mm'], ['Gövde eni', '≈1,13 m', 'plan'], ['Gövde ağırlığı', 'en az 32 kg', '3.2.8 · torbalarla 35 kg'],
    ['Direk', '2,35 m · Ø45 mm', '3.5.2'], ['Bumba', '≤2,057 m', '3.5.3 · bant direkten ≤2,00 m'], ['Gırcala', '≤2,286 m · Ø27,5 mm', '3.5.4'],
    ['Yelken', '≈3,3 m²', 'gırcala yelkeni, 8+8 kuşgözü, 2 çıta'], ['Direk bağı boşluğu', '≤10 mm', '6.6.3.3'],
    ['Palanga (bumba emniyeti)', 'çeneden ≤200 mm', '3.5.5.2 · direkte kama'], ['Salma', '1067 × 285 × 15 mm', '3.3.2 · en az 2 kg'],
    ['Yeke + uzatma', 'her biri ≤750 mm', '3.4.2.4 · toplam ≤1200 mm'], ['İskota makaraları', 'kıçtan 786 / 894 mm', '3.2.6.1'],
    ['Yüzdürme torbası', '3 × 45 litre', '3.2.7']
  ];
  $('iodaTbl').innerHTML = rows.map(([a, b, c]) => `<tr><td>${a}<br><small>${c}</small></td><td>${b}</td></tr>`).join('');
}
buildCtrls(); changed();

// ---------- 3D ----------
let model = null, hiT = 0;
let goCam = () => {};
const host = $('view3d');
let renderer = null;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); if (!renderer.getContext()) throw new Error('webgl yok'); } catch (e) { renderer = null; $('no3d').hidden = false; }
if (renderer) start3d();

function start3d() {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  host.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'Optimist 3D: sürükleyerek döndür, iki parmakla yakınlaştır');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.03, 1500);
  const sea = createSea(THREE, renderer, scene, { sunDir: new THREE.Vector3(0.35, 0.75, 0.55) });
  model = createOptimist(THREE);
  const world = new THREE.Group(); world.add(model.boat); scene.add(world);
  sea.finishObject(model.boat);
  model.highlight(focus);
  const TACK = 1;                                                       // rüzgar sancaktan: yelken iskelede

  // kamera: hedef çevresinde küre koordinatı (th: yatay açı, +x baştan; ph: yükseklik; r: uzaklık)
  const PRE = {
    capraz: { th: -0.75, ph: 0.2, r: 5.5, tgt: 'sail' },
    ruzgaralti: { th: -1.45, ph: 0.1, r: 4.7, tgt: 'sail' },
    arka: { th: Math.PI - 0.1, ph: 0.12, r: 5.8, tgt: 'sail' },
    yan: { th: 1.57, ph: 0.08, r: 5.4, tgt: 'rig' },
    bag: { th: 2.2, ph: 0.12, r: 1.15, tgt: 'ties' },
    palanga: { th: 1.9, ph: 0.1, r: 1.5, tgt: 'boom' },
    kose: { th: -2.2, ph: 0.25, r: 1.8, tgt: 'clew' },
    salma: { th: 1.15, ph: 0.42, r: 2.4, tgt: 'board' },
    alt: { inside: true }
  };
  const cam = { th: PRE.capraz.th, ph: PRE.capraz.ph, r: PRE.capraz.r, tgt: new THREE.Vector3(0, 1.3, -0.5), key: 'capraz', goal: null, inside: 0 };
  const camBtns = $('cams');
  const mark = k => camBtns.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.c === k));
  goCam = k => { const p = PRE[k]; if (!p) return; cam.key = k; cam.goal = p; mark(k); };
  camBtns.addEventListener('click', e => { const b = e.target.closest('button'); if (b) goCam(b.dataset.c); });
  mark('capraz');
  const anchorW = name => {
    const A = model.state.anchors;
    const p = name === 'rig' ? A.mastTop.clone().lerp(A.boom, 0.55) : name === 'board' ? new THREE.Vector3(0.15, 0.25, 0) : (A[name] || A.sail).clone();
    return p.applyMatrix4(model.boat.matrixWorld);
  };
  // sürükle / iki parmak / tekerlek
  const cv = renderer.domElement, ptrs = new Map(); let pinch0 = 0, r0 = 1;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); cam.goal = null; if (cam.inside > 0.5) { cam.key = 'capraz'; cam.inside = 0; } mark(null);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); r0 = cam.r; } });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { cam.th += (e.clientX - p.x) * 0.008; cam.ph = Math.max(-0.15, Math.min(1.4, cam.ph + (e.clientY - p.y) * 0.006)); }
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0 > 0) cam.r = Math.max(0.8, Math.min(12, r0 * pinch0 / d)); }
  });
  const up = e => { ptrs.delete(e.pointerId); pinch0 = 0; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); cam.goal = null; cam.r = Math.max(0.8, Math.min(12, cam.r * Math.exp(e.deltaY * 0.0012))); }, { passive: false });

  function fit() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px';
    camera.aspect = w / h; camera.fov = w / h < 0.9 ? 50 : 38; camera.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(host); fit();
  if (/[?&]dbg\b/.test(location.search)) window.__t3 = { cam, model, camera, goCam, PRE, set: (o, w) => { Object.assign(st.c, o); if (w) st.wind = w; changed(); } };

  let heel = ev.res.heel, time = 0, last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    if (tween) tween();
    const W = WINDS[st.wind].lvl;
    heel += (ev.res.heel - heel) * Math.min(1, dt * 2.5);
    // tekne: yatma rüzgaraltına (−z), dalgada hafif yunuslama
    const bob = sea.heightAt(0, 0), pitch = (sea.heightAt(0.8, 0) - sea.heightAt(-0.8, 0)) / 1.6;
    model.boat.rotation.set(-(heel + Math.sin(time * 1.3) * 0.6 * (W + 1) * 0.5) * Math.PI / 180, 0, Math.atan(pitch) * 0.8, 'XYZ');
    model.boat.position.y = bob * 0.8;
    const shape = { ...ev.shape, awa: COURSES[st.course].awa, helm: ev.res.helm, hike: Math.min(1, [0.15, 0.6, 0.95][W] + heel / 40) };
    model.update(shape, time, TACK);
    // vurgulama nabzı
    if (focus && now - hiT < 2600) model.highlight(focus); else if (focus && now - hiT >= 2600) { model.highlight(null); }
    // kamera
    const p = cam.goal;
    if (p && !p.inside) {
      const k = Math.min(1, dt * 3.2);
      let d = p.th - cam.th; d = Math.atan2(Math.sin(d), Math.cos(d));
      cam.th += d * k; cam.ph += (p.ph - cam.ph) * k; cam.r += (p.r - cam.r) * k; cam.inside += (0 - cam.inside) * k;
      cam.tgt.lerp(anchorW(p.tgt), k);
      if (Math.abs(d) + Math.abs(p.ph - cam.ph) + Math.abs(p.r - cam.r) < 0.003) cam.goal = null;
    } else if (p && p.inside) {
      cam.inside += (1 - cam.inside) * Math.min(1, dt * 3);
    } else if (cam.inside < 0.5) cam.tgt.lerp(anchorW(PRE[cam.key]?.tgt || 'sail'), Math.min(1, dt * 2));
    const orbit = new THREE.Vector3(cam.tgt.x + cam.r * Math.cos(cam.ph) * Math.cos(cam.th), cam.tgt.y + cam.r * Math.sin(cam.ph), cam.tgt.z + cam.r * Math.cos(cam.ph) * Math.sin(cam.th));
    if (cam.inside > 0.001) {
      // içeriden: yelkencinin başından yelkene yukarı bak (yelkenciler kambur şeritlerini böyle okur)
      const eye = new THREE.Vector3(-0.75, 0.75, 0.2).applyMatrix4(model.boat.matrixWorld);
      const look = model.state.anchors.sail.clone().add(new THREE.Vector3(0.1, 0.45, 0)).applyMatrix4(model.boat.matrixWorld);
      camera.position.copy(orbit).lerp(eye, cam.inside);
      camera.lookAt(cam.tgt.clone().lerp(look, cam.inside));
      model.state.sailorHidden = cam.inside > 0.6;
    } else { camera.position.copy(orbit); camera.lookAt(cam.tgt); }
    sea.update(time, { amp: [0.012, 0.03, 0.06][W], chop: [0.25, 0.5, 0.9][W], focus: model.boat.position });
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
