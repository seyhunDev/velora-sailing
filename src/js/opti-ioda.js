// Velora Sailing – IODA sınıf kurallarına göre gerçekçi 3D Optimist (three.js). Yelken ayarı sayfası (ayar.html) kullanır.
// Ölçüler: International Optimist Class Rules 2020 (IODA). Kuralda geçenler kural numarasıyla; plandan gelenler (gövde eni,
// ayna genişlikleri, yelken kenarları) yaklaşık ve önceki Winner Optimist fotoğraflarına göre.
// Eksenler (metre): +x baş, +y yukarı, +z sancak. Su yüzeyi y = 0.
// Kullanım: const M = createOptimist(THREE); scene.add(M.boat); M.update(shape, time, tack)
//   shape: trim-model.js → evaluate().shape (bumba açısı, derinlik, twist, kırışıklar, bağ boşlukları, direk eğimi …)

export const IODA = {
  loa: 2.30,            // 3.2.2.5 gövde boyu 2300 ±7 mm
  beam: 1.13,           // plan (yaklaşık)
  mastLen: 2.35,        // 3.5.2.4 en çok 2350 mm
  mastD: 0.045,         // 3.5.2.1 çap 45 ±0,5 mm
  mastBand: [0.61, 0.635], // 3.5.2.7 ölçü bantları: tepeden 610 / 635 mm
  tieHoles: [0.02, 0.12],  // 3.5.2.6 tepe bağ delikleri: tepeden ≥20 ve ≥120 mm
  boomLen: 2.057,       // 3.5.3.2 çenesiz en çok 2057 mm
  boomBand: 2.0,        // 3.5.3.4 bant direğin arka kenarından en çok 2000 mm
  boomD: 0.035,         // 3.5.3.1 çap 29,5-55,5 mm
  spritLen: 2.286,      // 3.5.4.2 uç parçalarla en çok 2286 mm
  spritD: 0.0275,       // 3.5.4.1 çap 27,5 ±2 mm
  vangMax: 0.2,         // 3.5.5.2 bumba emniyeti (palanga) çenenin iç kenarından en çok 200 mm
  board: [1.067, 0.285, 0.015],   // 3.3.2 salma boy × en × kalınlık
  tiller: 0.75, ext: 0.75,        // 3.4.2.4 yeke ve uzatma en çok 750 mm, toplam 1200 mm
  sheetBlocks: [0.786, 0.894],    // 3.2.6.1 iskota taban makaraları, kıç aynasından 786 ve 894 mm
  bags: 3,              // 3.2.7 üç torba, 45 ±5 litre
  luffTieMax: 0.010,    // 6.6.3.3 orsa yakası direğe en çok 10 mm uzaklıkta bağlanır
  eyelets: 8,           // 6.3.3.12 orsa ve alt yakada 8'er kuşgözü
  sail: { luff: 1.73, head: 1.24, leech: 2.80, foot: 1.90, area: 3.3 }   // yelken planı (yaklaşık), 3,3 m²
};

export function createOptimist(T, opts = {}) {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const L = IODA.loa;
  const boat = new T.Group();            // tekne (yatma/yunuslama bu gruba)
  const parts = {};                      // vurgulanabilir parçalar: anahtar → [mesh]
  const addPart = (k, m) => { (parts[k] = parts[k] || []).push(m); return m; };

  // ---------- gövde (u: 0 kıç → 1 baş) ----------
  const hs = u => u < 0.42 ? 0.565 - 0.135 * ((0.42 - u) / 0.42) ** 2 : 0.565 - 0.22 * ((u - 0.42) / 0.58) ** 2;   // küpeşte yarı eni
  const hcF = u => hs(u) * (u < 0.42 ? 0.8 : 0.8 - 0.06 * ((u - 0.42) / 0.58));                                    // kine yarı eni
  const yb = u => u < 0.42 ? -0.12 + 0.07 * ((0.42 - u) / 0.42) ** 2 : -0.12 + 0.33 * ((u - 0.42) / 0.58) ** 2;    // omurga (rocker)
  const ys = u => 0.27 + 0.03 * u + 0.06 * u ** 4;                                                                 // küpeşte
  const xs = u => -L / 2 + u * L;
  const rakeK = u => u > 0.8 ? 0.62 * ((u - 0.8) / 0.2) ** 2 : u < 0.1 ? -0.16 * ((0.1 - u) / 0.1) ** 2 : 0;       // eğik aynalar
  const X = (u, y) => xs(u) - rakeK(u) * (ys(u) - y);
  const uOf = x => (x + L / 2) / L;
  const floorY = x => yb(clamp(uOf(x), 0, 1));
  const section = u => {
    const h = hs(u), b = yb(u), c = hcF(u), top = ys(u), r = Math.min(0.05, (top - b) * 0.3);
    const sd = Math.hypot(h - c, top - b), P1 = [c + (h - c) * r / sd, b + (top - b) * r / sd], P2 = [c - r, b];
    const half = [];
    for (let i = 0; i < 4; i++) { const t = i / 4; half.push([h + (P1[0] - h) * t, top + (P1[1] - top) * t]); }
    for (let i = 0; i <= 6; i++) { const t = i / 6, a = (1 - t) ** 2, m = 2 * (1 - t) * t, q = t * t; half.push([a * P1[0] + m * c + q * P2[0], a * P1[1] + m * b + q * P2[1]]); }
    for (let i = 1; i < 4; i++) { const z = P2[0] * (1 - i / 4); half.push([z, b - 0.008 * (1 - (z / c) ** 2)]); }
    return [...half.map(([z, y]) => [-z, y]), [0, b - 0.008], ...half.reverse()];
  };
  function smoothNormals(g, creaseDeg) {
    const p = g.attributes.position.array, n = p.length / 9, fn = [], map = new Map(), cosT = Math.cos(creaseDeg * Math.PI / 180);
    const A = V(), B = V(), C = V();
    for (let t = 0; t < n; t++) {
      A.fromArray(p, t * 9); B.fromArray(p, t * 9 + 3); C.fromArray(p, t * 9 + 6);
      const f = V().subVectors(B, A).cross(C.clone().sub(A)); const ar = f.length(); fn.push(ar > 1e-12 ? f.divideScalar(ar) : f);
      for (let k = 0; k < 3; k++) { const i = t * 3 + k, key = `${p[i * 3].toFixed(4)},${p[i * 3 + 1].toFixed(4)},${p[i * 3 + 2].toFixed(4)}`; (map.get(key) || map.set(key, []).get(key)).push(i); }
    }
    const out = new Float32Array(p.length);
    for (const ids of map.values()) for (const i of ids) {
      const me = fn[Math.floor(i / 3)], acc = V();
      for (const j of ids) { const o = fn[Math.floor(j / 3)]; if (me.dot(o) >= cosT) acc.add(o); }
      acc.normalize(); out[i * 3] = acc.x; out[i * 3 + 1] = acc.y; out[i * 3 + 2] = acc.z;
    }
    g.setAttribute('normal', new T.BufferAttribute(out, 3));
  }
  const gel = c => new T.MeshPhysicalMaterial({ color: c, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06 });
  const std = (c, r = 0.6, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const hullWhite = gel(opts.hullColor || 0xf4f6f8);
  {
    const N = 64, pos = [], NS = section(0.5).length;
    const P = (u, k) => { const s = section(u)[k]; return [X(u, s[1]), s[1], s[0]]; };
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N;
      for (let k = 0; k < NS - 1; k++) { const a = P(u0, k), b = P(u1, k), c = P(u1, k + 1), d = P(u0, k + 1); pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
    }
    for (const u of [0, 1]) {
      const s = section(u), cy = (ys(u) + yb(u)) / 2, x = y => X(u, y);
      for (let k = 0; k < NS - 1; k++) pos.push(x(cy), cy, 0, x(s[k][1]), s[k][1], s[k][0], x(s[k + 1][1]), s[k + 1][1], s[k + 1][0]);
      pos.push(x(cy), cy, 0, x(s[NS - 1][1]), s[NS - 1][1], s[NS - 1][0], x(s[0][1]), s[0][1], s[0][0]);
    }
    for (let i = 0; i < pos.length; i += 9) {          // yüzler dışa baksın
      const a = V(pos[i], pos[i + 1], pos[i + 2]), b = V(pos[i + 3], pos[i + 4], pos[i + 5]), c = V(pos[i + 6], pos[i + 7], pos[i + 8]);
      const n = V().subVectors(b, a).cross(V().subVectors(c, a)), m = a.clone().add(b).add(c).multiplyScalar(1 / 3);
      if (n.dot(m.clone().sub(V(clamp(m.x, -0.9, 0.9), 0.1, 0))) < 0) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); smoothNormals(g, 40);
    const hull = new T.Mesh(g, hullWhite); boat.add(hull);
    boat.add(new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xeef1f4, roughness: 0.7, side: T.BackSide })));
    // su maskesi: tekne içinde su görünmesin
    const sh = new T.Shape(), ym = 0.09;
    const wAt = u => { const h = hs(u), c = hcF(u), t = clamp((ym - yb(u) - 0.04) / (ys(u) - yb(u) - 0.04), 0, 1); return c + (h - c) * t - 0.015; };
    for (let i = 0; i <= 30; i++) { const u = 0.01 + i / 30 * 0.98; const p = [X(u, ym), -wAt(u)]; i ? sh.lineTo(...p) : sh.moveTo(...p); }
    for (let i = 30; i >= 0; i--) { const u = 0.01 + i / 30 * 0.98; sh.lineTo(X(u, ym), wAt(u)); }
    const mg = new T.ShapeGeometry(sh); mg.rotateX(Math.PI / 2);
    const mask = new T.Mesh(mg, new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide })); mask.position.y = ym; mask.renderOrder = 10; boat.add(mask);
    // su hattı: ince gri çizgi (gelcoat'ta zehirli boya yok, ama kirlenme izi gerçekçi görünür)
    const wl = []; for (let i = 0; i <= 40; i++) { const u = 0.02 + i / 40 * 0.96; wl.push(u); }
  }
  // küpeşte: dışa kıvrık kalın kenar + içte pervaz
  {
    const RC = 0.07, per = [];
    const add = (x, y, z, a) => per.push([x, y, z, Math.cos(a), -Math.sin(a)]);
    const side = (sgn, u0, u1, n) => { for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n); add(xs(u), ys(u), sgn * (hs(u) - 0.004), sgn > 0 ? -Math.PI / 2 : Math.PI / 2); } };
    const corner = (cx, cy, cz, a0, a1) => { for (let i = 1; i < 8; i++) { const a = lerp(a0, a1, i / 8); add(cx + RC * Math.cos(a), cy, cz - RC * Math.sin(a), a); } };
    const du = RC / L;
    side(1, du, 1 - du, 30);
    corner(xs(1) - RC, ys(1), hs(1) - RC, -Math.PI / 2, 0);
    for (let i = 0; i <= 6; i++) add(xs(1), ys(1), lerp(hs(1) - RC, -hs(1) + RC, i / 6), 0);
    corner(xs(1) - RC, ys(1), -hs(1) + RC, 0, Math.PI / 2);
    side(-1, 1 - du, du, 30);
    corner(xs(0) + RC, ys(0), -hs(0) + RC, Math.PI / 2, Math.PI);
    for (let i = 0; i <= 6; i++) add(xs(0), ys(0), lerp(-hs(0) + RC, hs(0) - RC, i / 6), Math.PI);
    corner(xs(0) + RC, ys(0), hs(0) - RC, Math.PI, 1.5 * Math.PI);
    const PROF = [[0.012, -0.05], [0.03, -0.03], [0.036, -0.004], [0.028, 0.016], [0.006, 0.026], [-0.03, 0.024], [-0.07, 0.016], [-0.078, 0.0], [-0.074, -0.014]];
    const pos = [], n = per.length, m = PROF.length;
    const Pp = (i, k) => { const [x, y, z, nx, nz] = per[i % n], [o, h] = PROF[k]; return [x + nx * o, y + h, z + nz * o]; };
    for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const a = Pp(i, k), b = Pp(i + 1, k), c = Pp(i + 1, k + 1), d = Pp(i, k + 1); pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    boat.add(new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.3, clearcoat: 0.8, side: T.DoubleSide })));
  }
  const box = (w, h, d, mat, x, y, z, parent = boat) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const molded = (shape, depth, mat, bev = 0.01) => new T.Mesh(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 8 }), mat);
  const rrect = (w, h, r) => { const S = new T.Shape(), x0 = -w / 2, y0 = -h / 2; S.moveTo(x0 + r, y0); S.lineTo(x0 + w - r, y0); S.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); S.lineTo(x0 + w, y0 + h - r); S.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); S.lineTo(x0 + r, y0 + h); S.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); S.lineTo(x0, y0 + r); S.quadraticCurveTo(x0, y0, x0 + r, y0); return S; };
  const halfW = (u, y) => {
    const h = hs(u), b = yb(u), c = hcF(u), yc = b + 0.04, top = ys(u);
    const pts = [[h, top], [c + (h - c) * 0.45, yc + (top - yc) * 0.45], [c + (h - c) * 0.08, yc + 0.03], [c * 0.93, b + 0.016], [c * 0.6, b + 0.004], [0, b]];
    if (y >= top) return h;
    for (let i = 0; i < pts.length - 1; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[i + 1]; if (y <= y0 && y >= y1) return lerp(z0, z1, (y0 - y) / ((y0 - y1) || 1)); }
    return 0;
  };
  const whiteMold = new T.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.34 });
  const plank = (x, dx, yTop, thick, inset = 0.012) => {
    const zH = Math.min(halfW(uOf(x - dx / 2), yTop - thick), halfW(uOf(x + dx / 2), yTop - thick)) - inset;
    const m = molded(rrect(dx, zH * 2, 0.025), thick - 0.016, whiteMold, 0.008);
    m.rotation.x = -Math.PI / 2; m.position.set(x, yTop - thick + 0.008, 0); boat.add(m); return zH;
  };
  const block = (x0, x1, zH, yTop) => {
    const N = 10, pos = [], P = [];
    for (let i = 0; i <= N; i++) { const x = lerp(x0, x1, i / N), yB = floorY(x) - 0.01; P.push([[x, yB, -zH], [x, yTop, -zH], [x, yTop, zH], [x, yB, zH]]); }
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < N; i++) { const A = P[i], B = P[i + 1]; quad(A[0], B[0], B[1], A[1]); quad(A[1], B[1], B[2], A[2]); quad(A[2], B[2], B[3], A[3]); }
    quad(P[0][0], P[0][1], P[0][2], P[0][3]); quad(P[N][3], P[N][2], P[N][1], P[N][0]);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.34, side: T.DoubleSide })); boat.add(m); return m;
  };
  const floorPanel = (x0, x1, z0, z1, color, lift = 0.004) => {
    const N = 12, pos = [];
    for (let i = 0; i < N; i++) {
      const xa = lerp(x0, x1, i / N), xb = lerp(x0, x1, (i + 1) / N), ya = floorY(xa) + lift, yb2 = floorY(xb) + lift;
      pos.push(xa, ya, z0, xa, ya, z1, xb, yb2, z1, xa, ya, z0, xb, yb2, z1, xb, yb2, z0);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    boat.add(new T.Mesh(g, new T.MeshStandardMaterial({ color, roughness: 0.95, side: T.DoubleSide })));
  };
  function place(m, a, b) {
    const d = V().subVectors(b, a), l = d.length() || 1e-6;
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.multiplyScalar(1 / l));
  }
  const rod = (r, mat, parent = boat, seg = 10) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 1, seg), mat); parent.add(m); return m; };

  // ---------- iç düzen ----------
  const uM = 0.86, xMT = xs(uM), xCT = -0.07, xCaseF = 0.36;
  const MF = V(xMT, floorY(xMT) + 0.02, 0);                             // direk ayağı (taban ıskaçası)
  const yMT = ys(uM) - 0.035;
  const zMT = plank(xMT, 0.3, yMT, 0.04, 0.02);                         // direk oturağı (mast thwart)
  { const ring = new T.Mesh(new T.TorusGeometry(0.032, 0.008, 8, 24), std(0x334155, 0.4, 0.4)); ring.rotation.x = Math.PI / 2; ring.position.set(xMT, yMT + 0.002, 0); boat.add(ring); }
  box(0.012, 0.09, zMT * 2 - 0.04, std(0xeef2f6, 0.4), xMT - 0.15, yMT - 0.08, 0);
  box(0.07, 0.05, 0.07, std(0x334155, 0.5), xMT, floorY(xMT) + 0.03, 0);
  const yCT = ys(uOf(xCT)) - 0.13;
  const zCT = plank(xCT, 0.1, yCT, 0.035);                              // orta oturak (midship frame)
  box(0.016, yCT - 0.035 - floorY(xCT) - 0.1, zCT * 1.7, std(0xeef2f6, 0.4), xCT, floorY(xCT) + (yCT - 0.035 - floorY(xCT) + 0.1) / 2, 0);
  const yCase = yCT + 0.04;
  block(xCT + 0.04, xCaseF, 0.05, yCase);                               // salma kutusu (iç boy 330 mm, kural 3.2.2.10)
  { const cap = molded(rrect(xCaseF - xCT - 0.02, 0.12, 0.03), 0.012, whiteMold, 0.006); cap.rotation.x = -Math.PI / 2; cap.position.set((xCT + xCaseF) / 2 + 0.01, yCase, 0); boat.add(cap); }
  const xC = (xCT + xCaseF) / 2 + 0.03;
  box(0.33, 0.006, 0.017, std(0x0f172a, 0.5), xC, yCase + 0.02, 0);   // salma yuvası 330 × 17 mm
  block(xCaseF - 0.01, xMT - 0.15, 0.06, floorY(xCaseF) + 0.11);
  const grey = 0xa3aab5;
  floorPanel(-0.98, xCT - 0.07, -0.3, 0.3, grey);
  for (const sd of [-1, 1]) floorPanel(-0.98, xCT - 0.07, sd * 0.3, sd * 0.36, 0xf1f5f9, 0.006);
  for (const sd of [-1, 1]) floorPanel(xCT + 0.07, xMT - 0.17, sd * 0.08, sd * 0.3, grey);
  // 3 yüzdürme torbası (3.2.7): iki yanda orta oturak ile direk oturağı arasında, biri kıç aynası boyunca; 3'er kayış
  const bagMat = std(0x8f969f, 0.75), strapMat = std(0xd1d5db, 0.7), tabMat = std(0xdc2626, 0.5);
  const bag = (r, A, B, squash = 0.85) => {
    const g2 = new T.Group(), d = V().subVectors(B, A), len = d.length();
    g2.position.copy(A).addScaledVector(d, 0.5); g2.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); boat.add(g2);
    const body = new T.Mesh(new T.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 10, 22), bagMat); body.scale.set(1, 1, squash); g2.add(body);
    for (let i = 0; i < 3; i++) { const t = new T.Mesh(new T.TorusGeometry(r * 0.995, 0.009, 4, 28), strapMat); t.rotation.x = Math.PI / 2; t.scale.set(1, squash, 1); t.position.y = ((i + 0.5) / 3 - 0.5) * (len - 2 * r); g2.add(t); }
    const tab = new T.Mesh(new T.TorusGeometry(0.03, 0.006, 6, 14), tabMat); tab.position.y = -len / 2 + 0.01; g2.add(tab);
  };
  {
    const r = 0.115, xa = xCT + 0.09, xb = xMT - 0.19;
    const at = (x, sd) => { const y = floorY(x) + r * 0.85 + 0.02; return V(x, y, sd * (halfW(uOf(x), y) - r * 0.95)); };
    for (const sd of [-1, 1]) bag(r, at(xa, sd), at(xb, sd));
    const u = 0.075, y = yb(u) + r * 0.85 + 0.02, z = halfW(u, y + 0.05) - 0.03, x = X(u, y) + 0.02;
    bag(r, V(x, y, z), V(x, y, -z));
  }
  // ayak kayışları (3.2.6.3): orta oturaktan kıça V
  const strapFlat = new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85, side: T.DoubleSide });
  const ribbon = (pts, w, mat) => {
    const c = new T.CatmullRomCurve3(pts), N = 30, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const p = c.getPoint(i / N), t = c.getTangent(i / N), sx = -t.z, sz = t.x, k = Math.hypot(sx, sz) || 1;
      pos.push(p.x - sx / k * w / 2, p.y, p.z - sz / k * w / 2, p.x + sx / k * w / 2, p.y, p.z + sz / k * w / 2);
      if (i < N) { const j = i * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); boat.add(m); return m;
  };
  const xV = -0.78;
  for (const sd of [-1, 1]) {
    const A = V(xCT - 0.06, yCT - 0.07, sd * 0.2), B = V(xV, floorY(xV) + 0.035, sd * 0.03);
    ribbon([A, V(lerp(A.x, B.x, 0.3), floorY(lerp(A.x, B.x, 0.3)) + 0.14, sd * lerp(0.2, 0.03, 0.3)), V(lerp(A.x, B.x, 0.7), floorY(lerp(A.x, B.x, 0.7)) + 0.1, sd * lerp(0.2, 0.03, 0.7)), B], 0.06, strapFlat);
  }
  box(0.05, 0.03, 0.06, std(0x64748b, 0.3), xV - 0.01, floorY(xV) + 0.015, 0);
  // salma (3.3): 1067 × 285 × 15 mm, alt köşeler yuvarlak (≤32 mm), üstte durdurma çıtaları
  const foilMat = new T.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.3, clearcoat: 0.6 });
  const [BL, BW, BT] = IODA.board;
  const boardG = new T.Group(); boat.add(boardG);
  {
    const S = new T.Shape(), r = 0.03, w = BW / 2;
    S.moveTo(-w, 0); S.lineTo(w, 0); S.lineTo(w, -BL + r); S.quadraticCurveTo(w, -BL, w - r, -BL); S.lineTo(-w + r, -BL); S.quadraticCurveTo(-w, -BL, -w, -BL + r); S.lineTo(-w, 0);
    const g = new T.ExtrudeGeometry(S, { depth: BT - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -(BT - 0.006) / 2);
    const m = new T.Mesh(g, foilMat); boardG.add(m); addPart('board', m);
    const stop = new T.Mesh(new T.BoxGeometry(BW + 0.02, 0.035, 0.045), std(0x1e293b, 0.5)); stop.position.y = -0.11; boardG.add(stop); addPart('board', stop);
    const grip = new T.Mesh(new T.BoxGeometry(0.12, 0.03, 0.03), std(0xdc2626, 0.5)); grip.position.y = -0.01; boardG.add(grip);
  }
  const boardTopDown = yCase + 0.13;                                      // salma tam aşağıda: çıtalar kutunun üstünde
  // dümen (3.4): kafası aynada (≤45 mm), pala 14-15 mm, yeke + uzatma (≤750 mm)
  const xT = X(0, 0.2);
  const rudderG = new T.Group(); rudderG.position.set(xs(0) - 0.045, 0, 0); boat.add(rudderG);
  const aluMat = std(0xb7bec6, 0.28, 0.85);
  {
    const S = new T.Shape();
    S.moveTo(0, 0.36); S.lineTo(0, -0.46); S.bezierCurveTo(0, -0.6, -0.05, -0.66, -0.11, -0.66); S.bezierCurveTo(-0.17, -0.66, -0.2, -0.6, -0.205, -0.5);
    S.lineTo(-0.235, 0.06); S.quadraticCurveTo(-0.24, 0.14, -0.2, 0.2); S.lineTo(-0.14, 0.36); S.lineTo(0, 0.36);
    const bg = new T.ExtrudeGeometry(S, { depth: 0.009, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.005, bevelSegments: 3, curveSegments: 14 }); bg.translate(0, 0, -0.0045);
    const blade = new T.Mesh(bg, foilMat); blade.position.x = -0.035; rudderG.add(blade);
    for (const sd of [-1, 1]) { const ch = new T.Mesh(new T.BoxGeometry(0.16, 0.2, 0.006), aluMat); ch.position.set(-0.09, 0.3, sd * 0.016); rudderG.add(ch); }
    box(0.03, 0.2, 0.038, aluMat, -0.012, 0.3, 0, rudderG);
    for (const y of [0.08, 0.28]) { const pin = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.07, 8), aluMat); pin.position.set(0.012, y, 0); rudderG.add(pin); box(0.03, 0.025, 0.06, std(0x4b5563, 0.3), 0.03, y, 0, rudderG); }
  }
  const tillerG = new T.Group(); rudderG.add(tillerG);
  const tillerM = rod(0.014, std(0x1f2937, 0.5, 0.3), tillerG); place(tillerM, V(-0.1, 0.39, 0), V(IODA.tiller - 0.1, 0.42, 0)); addPart('tiller', tillerM);
  const ext = rod(0.0085, std(0x111827, 0.4, 0.2)); addPart('tiller', ext);
  const extGrip = new T.Mesh(new T.CylinderGeometry(0.013, 0.013, 0.12, 10), std(0x0f172a, 0.9)); boat.add(extGrip);

  // ---------- donanım (rig): direk ayağında; y direk boyunca, −x kıça; rotation.z = direk eğimi ----------
  const rig = new T.Group(); rig.position.copy(MF); boat.add(rig);
  const MAST = IODA.mastLen, MR = IODA.mastD / 2;
  const silver = std(0xc7cdd4, 0.3, 0.8), black = std(0x0f172a, 0.45, 0.3);
  const mast = new T.Mesh(new T.CylinderGeometry(MR, MR, MAST, 18), silver); mast.position.y = MAST / 2; rig.add(mast); addPart('rake', mast);
  const mastCap = new T.Mesh(new T.CylinderGeometry(MR * 1.05, MR * 1.05, 0.01, 14), black); mastCap.position.y = MAST + 0.005; rig.add(mastCap);
  for (const d of IODA.mastBand) { const b = new T.Mesh(new T.CylinderGeometry(MR * 1.02, MR * 1.02, 0.012, 14), black); b.position.y = MAST - d; rig.add(b); }   // ölçü bantları
  const jaws = new T.Mesh(new T.BoxGeometry(0.1, 0.05, 0.06), black); rig.add(jaws);
  // rüzgar gülü (3.5.2.12: tepeden 150 mm içinde) + Türk bayrağı
  const vane = new T.Group(); vane.position.y = MAST - 0.06; rig.add(vane);
  {
    const stick = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.32, 6), black); stick.rotation.z = Math.PI / 2; stick.position.x = 0.06; vane.add(stick);
    const up = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 0.16, 6), black); up.position.set(0, 0.08, 0); vane.add(up);
    const arrow = new T.Group(); arrow.position.y = 0.16; vane.add(arrow); vane.userData.arrow = arrow;
    const head = new T.Mesh(new T.ConeGeometry(0.016, 0.05, 10), std(0x111827, 0.5)); head.rotation.z = -Math.PI / 2; head.position.x = 0.13; arrow.add(head);
    const shaft = new T.Mesh(new T.CylinderGeometry(0.0025, 0.0025, 0.26, 6), black); shaft.rotation.z = Math.PI / 2; arrow.add(shaft);
    const fin = new T.Mesh(new T.BoxGeometry(0.07, 0.045, 0.003), std(0xf43f5e, 0.6)); fin.position.x = -0.1; arrow.add(fin);
    const fc = document.createElement('canvas'); fc.width = 96; fc.height = 64; const f = fc.getContext('2d');
    f.fillStyle = '#e30a17'; f.fillRect(0, 0, 96, 64);
    f.fillStyle = '#fff'; f.beginPath(); f.arc(36, 32, 16, 0, Math.PI * 2); f.fill();
    f.fillStyle = '#e30a17'; f.beginPath(); f.arc(40, 32, 12.8, 0, Math.PI * 2); f.fill();
    f.fillStyle = '#fff'; f.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.6 : 6.6; f.lineTo(56 + r * Math.cos(a), 32 + r * Math.sin(a)); } f.fill();
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace;
    const fg = new T.PlaneGeometry(0.09, 0.06, 6, 1); fg.translate(0.05, 0, 0);
    const flag = new T.Mesh(fg, new T.MeshBasicMaterial({ map: ft, side: T.DoubleSide })); flag.position.set(0, 0.11, 0); vane.add(flag); vane.userData.flag = flag;
  }
  // salınan grup: bumba, gırcala, yelken (direğin ekseni etrafında bumba açısıyla döner)
  const swing = new T.Group(); rig.add(swing);
  const boomG = new T.Group(); swing.add(boomG);                          // bumba: çeneden kalkabilir (rotation.z)
  const H_BOOM = 0.53;
  boomG.position.set(-MR, H_BOOM, 0);
  const boomMesh = new T.Mesh(new T.CylinderGeometry(IODA.boomD / 2, IODA.boomD / 2, IODA.boomLen, 14), silver);
  boomMesh.rotation.z = Math.PI / 2; boomMesh.position.x = -IODA.boomLen / 2 - 0.02; boomG.add(boomMesh);
  { // bumba bandı (3.5.3.4) ve uç tıpası
    const band = new T.Mesh(new T.CylinderGeometry(IODA.boomD / 2 + 0.001, IODA.boomD / 2 + 0.001, 0.012, 14), black); band.rotation.z = Math.PI / 2; band.position.x = -IODA.boomBand - 0.006; boomG.add(band);
    const endc = new T.Mesh(new T.CylinderGeometry(IODA.boomD / 2 + 0.002, IODA.boomD / 2 + 0.002, 0.03, 14), black); endc.rotation.z = Math.PI / 2; endc.position.x = -IODA.boomLen - 0.03; boomG.add(endc);
  }
  const sprit = new T.Mesh(new T.CylinderGeometry(IODA.spritD / 2, IODA.spritD / 2, 1, 12), silver); swing.add(sprit); addPart('sprit', sprit);
  const spritEnd = new T.Mesh(new T.CylinderGeometry(IODA.spritD / 2 + 0.002, IODA.spritD / 2 + 0.002, 0.05, 10), black); swing.add(spritEnd);
  const rope = (c, r = 0.0035) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 6), std(c, 0.85)); swing.add(m); return m; };
  const ropeB = (c, r = 0.0035) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 1, 6), std(c, 0.85)); boat.add(m); return m; };
  // gırcala ipi (snotter, 3.5.5.3 b): gırcala dibinden direkteki makaraya, oradan aşağı kamaya; en çok çift kat
  const snot = [rope(0x111827), rope(0x111827), rope(0x111827)]; snot.forEach(m => addPart('sprit', m));
  const snotBlock = new T.Mesh(new T.SphereGeometry(0.016, 10, 8), black); swing.add(snotBlock);
  const snotCleat = new T.Mesh(new T.BoxGeometry(0.025, 0.06, 0.02), black); rig.add(snotCleat);
  // palanga = bumba emniyeti (3.5.5.2): çenenin iç kenarından ≤200 mm, direkteki kamaya, tek kat
  const vangLine = [rope(0xfacc15, 0.0045), rope(0xfacc15, 0.0045)]; vangLine.forEach(m => addPart('vang', m));
  const vangCleat = new T.Mesh(new T.BoxGeometry(0.025, 0.05, 0.02), black); rig.add(vangCleat);
  // köşe (outhaul, 3.5.5.4): köşeden bumba ucundaki delikten geri, bumbadaki kamaya (≥400 mm uçtan)
  const outL = [rope(0xf97316), rope(0xf97316)]; outL.forEach(m => addPart('out', m));
  const outCleat = new T.Mesh(new T.BoxGeometry(0.05, 0.015, 0.02), black); swing.add(outCleat);
  // direk bağları (8) ve alt yaka bağları (8): sarı-yeşil ip halkaları
  const TIE = 0xa3c615;
  const luffTies = Array.from({ length: 8 }, () => { const g = new T.TorusGeometry(1, 0.1, 6, 20); g.rotateX(Math.PI / 2); const m = new T.Mesh(g, std(TIE, 0.6)); rig.add(m); addPart('ties', m); return m; });
  const footTies = Array.from({ length: 8 }, () => { const m = new T.Mesh(new T.TorusGeometry(0.024, 0.003, 5, 14), std(TIE, 0.6)); boomG.add(m); addPart('out', m); return m; });

  // ---------- yelken ----------
  function sailTexture(back) {
    const W = 1024, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d');
    // u (0 orsa yakası → 1 arka yaka) = x / W, t (0 alt yaka → 1 tepe) = 1 - y / W
    x.fillStyle = '#fbfbf8'; x.fillRect(0, 0, W, W);
    // paneller: arka yakaya dik dikişler (crosscut)
    x.strokeStyle = 'rgba(120,130,140,.28)'; x.lineWidth = 2;
    for (let i = 1; i < 9; i++) { const y = W - i * W / 9; x.beginPath(); x.moveTo(0, y + 40); x.lineTo(W, y - 30); x.stroke(); }
    // kenar şeritleri ve köşe takviyeleri
    x.fillStyle = '#eceff2'; x.fillRect(0, 0, 14, W); x.fillRect(0, W - 14, W, 14); x.fillRect(W - 10, 0, 10, W); x.fillRect(0, 0, W, 10);
    x.fillStyle = 'rgba(210,214,220,.9)';
    for (const [cx, cy] of [[0, W], [W, W], [W, 0], [0, 0]]) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + (cx ? -150 : 150), cy); x.lineTo(cx, cy + (cy ? -150 : 150)); x.fill(); }
    // pencere (6.3.3.6): yamuk, alt yakaya yakın
    x.fillStyle = 'rgba(150,170,190,.55)'; x.beginPath(); x.moveTo(330, 900); x.lineTo(700, 900); x.lineTo(680, 860); x.lineTo(350, 860); x.fill();
    // kambur şeritleri (draft stripes): %25, %50, %75 yükseklikte (gerçek yelkenlerdeki gibi)
    x.strokeStyle = '#1e3a8a'; x.lineWidth = 6;
    for (const t of [0.25, 0.5, 0.75]) { const y = W * (1 - t); x.beginPath(); x.moveTo(30, y); x.lineTo(W - 30, y); x.stroke(); }
    // gırcala bandı yerinde ince çizgi yok; arka yaka çıta cepleri (2) ve yuvarlak yamalar
    for (const t of [0.36, 0.7]) {
      const y = W * (1 - t);
      x.fillStyle = 'rgba(220,224,230,.95)'; x.beginPath(); x.arc(760, y, 26, 0, 7); x.fill();
      x.strokeStyle = 'rgba(140,150,160,.9)'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath(); x.moveTo(780, y); x.lineTo(W - 6, y - 10); x.stroke();
    }
    // kurdele yeri (iki kırmızı nokta)
    x.fillStyle = '#b91c1c'; for (const t of [0.4, 0.66]) { x.beginPath(); x.arc(220, W * (1 - t), 9, 0, 7); x.fill(); }
    // orsa yakası ölçü bandı (6.5.2) — direk bantlarının arasında kalır
    x.fillStyle = '#111827'; x.fillRect(0, W * (1 - 0.66), 22, 18);
    // kuşgözleri
    x.fillStyle = '#9ca3af';
    for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(10, W * (i / 7) * 0.98 + 8, 7, 0, 7); x.fill(); x.beginPath(); x.arc(14 + i / 7 * (W - 40), W - 9, 7, 0, 7); x.fill(); }
    // yazılar (sınıf logosu, ülke kodu, numara) her yüzde okunur: arka yüzde ayna çevrilerek çizilir
    x.save(); if (back) { x.translate(W, 0); x.scale(-1, 1); }
    const X0 = v => back ? W - v : v;                                     // fiziksel konum (u) → çizim koordinatı
    // sınıf logosu (6.3.1.1: tepeden 1000 mm içinde)
    x.save(); x.translate(X0(800), 120); x.strokeStyle = '#d61f2c'; x.lineWidth = 14; x.beginPath(); x.ellipse(0, 0, 44, 52, 0, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(-4, -34); x.lineTo(4, 96); x.stroke(); x.restore();
    // ülke kodu ve yelken numarası (iki yanda farklı yükseklik); kiriş çizgileri arka yakaya doğru yükseldiği için yazı ters eğilir
    x.fillStyle = '#d61f2c'; x.font = 'bold 120px Inter, Arial, sans-serif'; x.textAlign = 'center';
    const ty = back ? 480 : 360, rot = back ? -0.2 : 0.2;
    for (const [txt, dy] of [['TUR', 0], ['1923', 140]]) { x.save(); x.translate(X0(560), ty + dy); x.rotate(rot); x.fillText(txt, 0, 0); x.restore(); }
    x.restore();
    return mkTex(c);
  }
  function mkTex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  const texA = sailTexture(false), texB = sailTexture(true);
  const sailMatA = new T.MeshPhysicalMaterial({ map: texA, side: T.FrontSide, roughness: 0.78, sheen: 0.4, sheenColor: new T.Color(0xffffff), transmission: 0, transparent: false });
  const sailMatB = new T.MeshPhysicalMaterial({ map: texB, side: T.BackSide, roughness: 0.78, sheen: 0.4, sheenColor: new T.Color(0xffffff) });
  const NU = 64, NV = 64;
  const sailGeo = new T.BufferGeometry();
  {
    const n = (NU + 1) * (NV + 1), uv = new Float32Array(n * 2), idx = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i; uv[k * 2] = i / NU; uv[k * 2 + 1] = j / NV; }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    sailGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    sailGeo.setAttribute('uv', new T.BufferAttribute(uv, 2)); sailGeo.setIndex(idx);
  }
  const sailA = new T.Mesh(sailGeo, sailMatA), sailB = new T.Mesh(sailGeo, sailMatB);
  swing.add(sailA, sailB); addPart('sail', sailA); addPart('sail', sailB);
  // kurdeleler (telltale): iki yanda, %40 ve %66 yükseklikte; arka yakada üst çıta cebinde bir tane
  const tellGeo = new T.PlaneGeometry(0.14, 0.012, 6, 1); tellGeo.translate(-0.07, 0, 0);
  const tells = [];
  for (const t of [0.4, 0.66]) for (const side of [1, -1]) {
    const m = new T.Mesh(tellGeo.clone(), new T.MeshBasicMaterial({ color: side > 0 ? 0x16a34a : 0xdc2626, side: T.DoubleSide }));
    swing.add(m); tells.push({ m, s: 0.2, t, side, leech: false }); addPart('tell', m);
  }
  { const m = new T.Mesh(tellGeo.clone(), new T.MeshBasicMaterial({ color: 0xdc2626, side: T.DoubleSide })); swing.add(m); tells.push({ m, s: 1, t: 0.7, side: 0, leech: true }); addPart('tell', m); }

  // ---------- iskota (3.2.6.1): bumba ucu → taban makarası (786) → bumba ortası → cırcır (894) → el ----------
  const xTr = X(0, floorY(xs(0) + 0.8));
  const FB1 = V(xs(0) + IODA.sheetBlocks[0], floorY(xs(0) + IODA.sheetBlocks[0]) + 0.045, 0);
  const FB2 = V(xs(0) + IODA.sheetBlocks[1], floorY(xs(0) + IODA.sheetBlocks[1]) + 0.06, 0);
  void xTr;
  for (const [p, r] of [[FB1, 0.022], [FB2, 0.03]]) { const b = new T.Mesh(new T.SphereGeometry(r, 12, 10), black); b.position.copy(p); boat.add(b); }
  const sheet = [0, 1, 2, 3].map(() => ropeB(0xe5e7eb, 0.0045)); sheet.forEach(m => addPart('sheet', m));
  const boomBlocks = [0, 1].map(() => { const b = new T.Mesh(new T.SphereGeometry(0.02, 10, 8), black); boat.add(b); return b; });
  boomBlocks.forEach(m => addPart('sheet', m));

  // ---------- yelkenci: rüzgarüstü küpeştede, ayakları kayışta, dışarı yatar ----------
  const sailor = new T.Group(); boat.add(sailor);
  const skin = std(0xe0b08a, 0.8), vestM = std(0xf97316, 0.7), suit = std(0x1e293b, 0.85), capM = std(0xf8fafc, 0.7);
  const torsoG = new T.Group(); sailor.add(torsoG);
  {
    const torso = new T.Mesh(new T.CapsuleGeometry(0.11, 0.24, 6, 12), vestM); torso.position.y = 0.24; torso.scale.set(1, 1, 0.8); torsoG.add(torso);
    const neck = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.06, 8), skin); neck.position.y = 0.46; torsoG.add(neck);
    const head = new T.Mesh(new T.SphereGeometry(0.085, 16, 12), skin); head.position.y = 0.55; torsoG.add(head);
    const cap = new T.Mesh(new T.SphereGeometry(0.089, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), capM); cap.position.y = 0.56; torsoG.add(cap);
    const visor = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.008, 12, 1, false, -Math.PI / 2, Math.PI), capM); visor.position.set(0.06, 0.56, 0); torsoG.add(visor);
    const glasses = new T.Mesh(new T.BoxGeometry(0.02, 0.025, 0.12), std(0x111827, 0.2, 0.4)); glasses.position.set(0.078, 0.55, 0); torsoG.add(glasses);
  }
  const limbs = { thighL: rod(0.05, suit, sailor), thighR: rod(0.05, suit, sailor), shinL: rod(0.042, suit, sailor), shinR: rod(0.042, suit, sailor),
    armS: rod(0.033, vestM, sailor), foreS: rod(0.028, skin, sailor), armT: rod(0.033, vestM, sailor), foreT: rod(0.028, skin, sailor) };

  boat.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  tells.forEach(t => { t.m.castShadow = false; });

  // ---------- geometri yardımcıları ----------
  // yelken düzlemi: a = direk ekseninden kıça (m), h = direk ayağından yukarı (m)
  function circles(A, r1, B, r2) {
    const dx = B.a - A.a, dy = B.h - A.h, d = Math.hypot(dx, dy);
    const k = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - k * k));
    const xm = A.a + k * dx / d, ym = A.h + k * dy / d;
    const p1 = { a: xm + h * dy / d, h: ym - h * dx / d }, p2 = { a: xm - h * dy / d, h: ym + h * dx / d };
    return p1.h > p2.h ? p1 : p2;
  }
  function plan(sh) {
    const S = IODA.sail, g = sh.ties.map(mm => clamp(mm, 0, 10) / 1000);
    const hH = MAST - 0.07;                                                 // tepe bağı (iki delik arası)
    const hT = hH - S.luff - 0.012 * sh.vang;                               // palanga orsa yakasını gerer
    const gapAt = t => t > 0.5 ? lerp(g[1], g[0], (t - 0.5) / 0.5) : lerp(g[2], g[1], t / 0.5);
    const luff = t => ({ a: MR + 0.004 + gapAt(t), h: lerp(hT, hH, t) });
    const rise = sh.rise * Math.PI / 180;
    const footLen = S.foot + (sh.out - 0.6) * 0.035;
    const C = { a: MR + footLen * Math.cos(rise), h: H_BOOM + 0.025 + footLen * Math.sin(rise) };
    const Hh = luff(1), Tt = luff(0);
    // gırcala: tepe köşesini sprit iter; gevşekse tepe düşer, sıkıysa kalkar
    const Pk0 = circles(Hh, S.head, C, S.leech + (sh.sprit - 0.55) * 0.03);
    const Pk = { a: Pk0.a, h: Pk0.h };
    const sH = Pk.h - Math.sqrt(Math.max(0, IODA.spritLen ** 2 - (Pk.a - MR) ** 2));
    return { Hh, Tt, C, Pk, S: { a: MR + 0.012, h: sH }, luff, rise };
  }
  // Coons yüzeyi: s 0 orsa yakası → 1 arka yaka, t 0 alt yaka → 1 tepe yakası
  const tmpA = V();
  function sailPoint(g, sh, s, t, time, out) {
    const L0 = g.luff(t);
    const Lt = { a: L0.a, h: L0.h };
    const roach = 0.05 * Math.sin(Math.PI * t);                             // arka yakada hafif dışbükey (çıtalar taşır)
    const Rt = { a: lerp(g.C.a, g.Pk.a, t), h: lerp(g.C.h, g.Pk.h, t) };
    const d = { a: Rt.a - Lt.a, h: Rt.h - Lt.h }, len = Math.hypot(d.a, d.h);
    // alt (foot) ve üst (head) kenarlar düz; Coons düzeltmesi küçük (kenarlar zaten doğru) → bilineer yeter
    let pa = Lt.a + d.a * s, ph = Lt.h + d.h * s;
    // roach: arka yakaya yakın dışa
    const nrm = { a: g.C.h - g.Pk.h, h: g.Pk.a - g.C.a }, nl = Math.hypot(nrm.a, nrm.h);
    const rr = roach * s ** 4; pa += nrm.a / nl * rr * -1; ph += nrm.h / nl * rr * -1;
    // kambur (derinlik): alt kısım köşe, orta, tepe
    const dep = t < 0.5 ? lerp(sh.depth[0], sh.depth[1], Math.min(1, t / 0.35)) : lerp(sh.depth[1], sh.depth[2], (t - 0.5) / 0.5);
    const edgeK = Math.min(1, t / 0.06) * Math.min(1, (1 - t) / 0.08 + 0.15);   // alt yaka bumbaya bağlı, tepe yakası gergin
    const dp = sh.draft;
    const f = s < dp ? (2 * dp * s - s * s) / (dp * dp) : ((1 - 2 * dp) + 2 * dp * s - s * s) / ((1 - dp) ** 2);
    let lee = dep * len * f * Math.min(1, edgeK);
    // kırışıklar (yüzeyde dalga): düzlemdeki çizgiye uzaklığa göre
    const wav = (A, B, amp, lam, width) => {
      if (amp <= 0) return 0;
      const ux = B.a - A.a, uy = B.h - A.h, ul = Math.hypot(ux, uy);
      const along = ((pa - A.a) * ux + (ph - A.h) * uy) / (ul * ul);
      if (along < 0.04 || along > 0.96) return 0;
      const dist = ((pa - A.a) * uy - (ph - A.h) * ux) / ul;
      const fall = Math.exp(-(dist * dist) / (width * width)) * Math.sin(Math.PI * along);
      return amp * Math.cos(dist / lam * Math.PI * 2) * fall;
    };
    const W = sh.wr;
    lee += wav(g.Hh, g.C, W.throat * 0.045, 0.17, 0.3);
    lee += wav(g.Pk, g.Tt, W.peak * 0.04, 0.16, 0.28);
    if (W.luffH > 0 && s < 0.14) { const per = (ph - g.Tt.h) / ((g.Hh.h - g.Tt.h) / 7); lee += W.luffH * 0.025 * Math.max(0, Math.sin(per * Math.PI)) * (1 - s / 0.14) * (t > 0.03 && t < 0.97 ? 1 : 0); }
    if (W.luffV > 0) lee -= W.luffV * 0.02 * Math.exp(-(((s * len) - 0.07) ** 2) / 0.0012) * Math.sin(Math.PI * t);
    if (W.foot > 0 && t < 0.18) lee += W.foot * 0.01 * Math.sin(s * Math.PI * 9) * (1 - t / 0.18) * Math.sin(Math.PI * s);
    // pırpır (iskota kaçık): orsa yakasında ters basma ve dalgalanma
    if (sh.luffing > 0 && s < 0.45) {
      const k = (1 - s / 0.45);
      lee -= sh.luffing * len * 0.16 * k * k * (0.7 + 0.3 * Math.sin(time * 15 + t * 9 - s * 10));
    }
    if (sh.luffing > 0.5) lee += (sh.luffing - 0.5) * 0.02 * Math.sin(time * 19 + s * 14 + t * 6) * Math.sin(Math.PI * s);
    // twist: chord'u orsa yakası etrafında rüzgaraltına döndür (tepe daha açık)
    const tw = sh.twist * Math.pow(t, 1.4) * Math.PI / 180, along = pa - Lt.a;
    const a2 = Lt.a + along * Math.cos(tw) - lee * Math.sin(tw);
    const z2 = along * Math.sin(tw) + lee * Math.cos(tw);
    out.set(-a2, ph, z2 * sh.lee);
    return out;
  }
  // bumba açısı ve yatma için dünyaya dönüştür
  const rakeOf = dist => {                                               // direk tepesi → kıç aynası üst kenarı ortası
    const TT = V(xs(0) + 0.01, ys(0), 0);
    let lo = -0.1, hi = 0.3;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2, top = V(MF.x - MAST * Math.sin(m), MF.y + MAST * Math.cos(m), 0);
      if (top.distanceTo(TT) > dist) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };

  let lastKey = '';
  const P = V(), Q = V();
  const state = { plan: null, anchors: {} };
  function update(shIn, time, tack = 1) {
    // tack +1: rüzgar sancaktan (+z) → bumba ve yelken iskelede (−z), yelkenci sancakta
    const boomSide = -tack;
    const sh = { ...shIn, lee: boomSide };
    rig.rotation.z = rakeOf(sh.rake);
    swing.rotation.y = boomSide * sh.beta * Math.PI / 180;
    const g = plan(sh); state.plan = g;
    boomG.rotation.z = -g.rise;                                          // bumba ucu kalkar (−x yönü yukarı)
    // yelken yüzeyi (yalnız şekil değişince ya da canlı efekt varken)
    const live = sh.luffing > 0;
    const key = JSON.stringify([sh.beta, sh.depth, sh.draft, sh.twist, sh.ties, sh.sprit, sh.vang, sh.out, sh.wr, sh.rise, boomSide, sh.luffing]);
    if (key !== lastKey || live) {
      lastKey = key;
      const pos = sailGeo.attributes.position.array;
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        sailPoint(g, sh, i / NU, j / NV, time, P);
        const k = (j * (NU + 1) + i) * 3; pos[k] = P.x; pos[k + 1] = P.y; pos[k + 2] = P.z;
      }
      sailGeo.attributes.position.needsUpdate = true; sailGeo.computeVertexNormals(); sailGeo.computeBoundingSphere();
      // gırcala: S (direkte) → tepe köşesi; yelkenin rüzgarüstü yanında
      const S3 = V(-g.S.a, g.S.h, -boomSide * 0.02), Pk3 = sailPoint(g, sh, 1, 1, time, V()).add(V(0, 0, -boomSide * 0.012));
      place(sprit, S3, Pk3); spritEnd.position.copy(Pk3).lerp(S3, 0.01); spritEnd.quaternion.copy(sprit.quaternion);
      // gırcala ipi: dipten yukarıdaki makaraya (direkte), oradan aşağı kamaya (h 0,95)
      const sb = V(-MR - 0.005, g.S.h + 0.11, 0); snotBlock.position.copy(sb);
      place(snot[0], S3, sb); place(snot[1], sb, V(-MR - 0.01, 0.98, 0)); place(snot[2], S3, V(-MR - 0.003, g.S.h - 0.01, 0));
      snotCleat.position.set(-MR - 0.01, 0.98, 0);
      // palanga: bumbada çeneden 150 mm → direkte kamaya (h 0,30); gerginliğe göre gevşek sarkma
      boomG.updateMatrix();
      const vb = V(-0.15 - MR, -0.02, 0).applyMatrix4(boomG.matrix);
      const vbS = vb.clone().applyAxisAngle(V(0, 1, 0), swing.rotation.y);    // rig eksenine
      const vm = V(MR + 0.004, 0.3, 0); vangCleat.position.set(MR + 0.008, 0.33, 0);
      // swing içindeki ipler swing ekseninde: direk noktasını swing'e çevir
      const vmS = vm.clone().applyAxisAngle(V(0, 1, 0), -swing.rotation.y);
      const sag = (1 - sh.vang) * 0.07, mid = vb.clone().lerp(vmS, 0.5).add(V(-sag * 0.6, -sag * 0.3, 0));
      place(vangLine[0], vb, mid); place(vangLine[1], mid, vmS); void vbS;
      // köşe: köşe noktasından bumba ucuna, oradan kamaya
      const C3 = sailPoint(g, sh, 1, 0, time, V());
      const bEnd = V(-IODA.boomLen - 0.01 - MR, -0.005, 0).applyMatrix4(boomG.matrix);
      const bCl = V(-IODA.boomLen + 0.45, 0.012, 0).applyMatrix4(boomG.matrix);
      place(outL[0], C3, bEnd); place(outL[1], bEnd, bCl); outCleat.position.copy(bCl); outCleat.rotation.z = -g.rise;
      // alt yaka bağları (bumbada)
      footTies.forEach((m, i) => { m.position.set(-MR - 0.12 - i * (g.C.a - 0.16) / 7, 0.02, 0); m.rotation.set(0, Math.PI / 2, 0); });
      // direk bağları: direkle orsa yakası arasında halka (boşluk gerçek ölçekte)
      luffTies.forEach((m, i) => {
        const t = i / 7, lp = sailPoint(g, sh, 0, t, time, V()).applyAxisAngle(V(0, 1, 0), swing.rotation.y);
        const mp = V(0, lp.y, 0), d = lp.clone().sub(mp), dl = d.length();
        const r = dl / 2 + MR * 0.55;
        m.position.copy(mp).addScaledVector(d, 0.5 - MR * 0.2 / Math.max(dl, 1e-3));
        m.scale.set(r, 0.06, MR * 1.3); m.rotation.set(0, Math.atan2(-d.z, d.x), 0);
      });
      jaws.position.set(-MR - 0.03, H_BOOM, 0); jaws.rotation.y = swing.rotation.y;
      // kurdelelerin taban noktaları
      tells.forEach(tl => {
        const p = sailPoint(g, sh, tl.s, tl.t, time, V()), q = sailPoint(g, sh, Math.max(0, tl.s - 0.03), tl.t, time, V());
        const nrm = V(); { const a = sailPoint(g, sh, tl.s, Math.min(1, tl.t + 0.02), time, V()); nrm.subVectors(p, q).cross(a.sub(p)).normalize(); }
        tl.base = p; tl.dir = p.clone().sub(q).normalize(); tl.n = nrm;
      });
    }
    // kurdele hareketi: akış düzgünse kıça yatık titrer; boğulma: rüzgaraltı kurdele düşer/kıvrılır; pırpır: rüzgarüstü kalkar
    tells.forEach((tl, k) => {
      if (!tl.base) return;
      const m = tl.m, lee = tl.side * boomSide;                            // +1 rüzgaraltı yüzünde
      m.position.copy(tl.base); m.position.z += tl.side * 0.008;
      const dir = tl.dir.clone();
      let droop = 0, flap = Math.sin(time * 11 + k * 1.7) * 0.06;
      if (sh.tell < 0 && (lee > 0 || tl.leech)) { droop = tl.leech ? 0.9 : 1.15; flap = Math.sin(time * 3 + k) * 0.35; }
      if (sh.tell > 0 && lee < 0 && !tl.leech) { droop = -0.9; flap = Math.sin(time * 23 + k) * 0.5; }
      if (sh.tell > 0 && tl.leech) { flap = Math.sin(time * 15 + k) * 0.3; }
      const up = V(0, 1, 0);
      const ang = Math.atan2(-dir.z, -dir.x);
      m.rotation.set(0, 0, 0); m.rotateY(ang); m.rotateZ(droop + flap * 0.5); m.rotateX(flap);
      void up;
    });
    // salma
    boardG.position.set(xC, boardTopDown + (1 - sh.board) * 0.55, 0);
    // rüzgar gülü: rüzgarın geldiği yönü gösterir (görünür rüzgar, teknenin baş tarafına göre)
    const awa = (sh.awa || 45) * Math.PI / 180;
    vane.userData.arrow.rotation.y = -tack * awa + Math.sin(time * 3.1) * 0.04;
    vane.userData.flag.rotation.y = -tack * awa + Math.PI + Math.sin(time * 9) * 0.2;
    // iskota
    boomG.updateMatrixWorld(true); boat.updateMatrixWorld(true);
    const inv = boat.matrixWorld.clone().invert();
    const onBoom = (a, dy) => V(-MR - a, dy, 0).applyMatrix4(boomG.matrixWorld).applyMatrix4(inv);
    const bEndB = onBoom(1.95, -0.07), bMidB = onBoom(1.25, -0.07);
    boomBlocks[0].position.copy(bEndB); boomBlocks[1].position.copy(bMidB);
    const hand = state.hand || V(-0.35, 0.45, tack * 0.3);
    place(sheet[0], onBoom(1.95, -0.02), FB1); place(sheet[1], FB1, bMidB); place(sheet[2], bMidB, FB2); place(sheet[3], FB2, hand);
    // yelkenci + yeke
    poseSailor(sh, tack);
    // çapalar (kamera hedefleri, tekne ekseninde)
    const A = state.anchors;
    A.sail = sailPoint(g, sh, 0.45, 0.45, time, V()).applyMatrix4(swing.matrixWorld).applyMatrix4(inv);
    A.peak = sailPoint(g, sh, 0.95, 0.95, time, V()).applyMatrix4(swing.matrixWorld).applyMatrix4(inv);
    A.ties = V(0, (g.Hh.h + g.Tt.h) / 2 + 0.5, 0).applyMatrix4(rig.matrixWorld).applyMatrix4(inv);
    A.mastTop = V(0, MAST, 0).applyMatrix4(rig.matrixWorld).applyMatrix4(inv);
    A.boom = onBoom(0.3, 0);
    A.clew = onBoom(1.85, 0);
    void Q; void tmpA;
  }
  function poseSailor(sh, tack) {
    const hike = clamp(sh.hike ?? 0.5, 0, 1);
    torsoG.visible = !state.sailorHidden;
    const zEdge = tack * (hs(0.32) - 0.02), xs0 = xs(0.32);
    // oturma noktası küpeştede; gövde dışarı yatar
    const lean = 0.25 + hike * 0.95;                                       // dikeyden (radyan)
    sailor.position.set(xs0, ys(0.32) + 0.03, zEdge + tack * hike * 0.06);
    sailor.rotation.set(0, 0, 0);
    torsoG.rotation.set(tack * lean, 0, 0);                                // +x ekseni etrafında: üst gövde dışarı (+z tack)
    // bacaklar: kalçadan içeri, ayaklar ayak kayışında (orta oturak arkası)
    const hip = V(0, 0.02, 0), foot = V(xCT - 0.2 - xs0, floorY(xCT - 0.2) + 0.09 - (ys(0.32) + 0.03), -tack * 0.32);
    for (const [th, sn, dz] of [[limbs.thighL, limbs.shinL, 0.07], [limbs.thighR, limbs.shinR, -0.07]]) {
      const h = hip.clone().add(V(dz, 0, 0)), f = foot.clone().add(V(dz * 0.8, 0, 0));
      const knee = h.clone().lerp(f, 0.5).add(V(0, 0.16, 0));
      place(th, h, knee); place(sn, knee, f);
    }
    // kollar: biri iskotada (öne), biri yeke uzatmasında (arkaya)
    torsoG.updateMatrix(); sailor.updateMatrix();
    const sh0 = V(0.12, 0.4, 0).applyMatrix4(torsoG.matrix), sh1 = V(-0.12, 0.4, 0).applyMatrix4(torsoG.matrix);   // omuzlar baş-kıç yönünde (yelkenci içeri bakar)
    const handS = V(0.3, 0.16, -tack * 0.26), handT = V(-0.26, 0.2, -tack * 0.08);
    const elS = sh0.clone().lerp(handS, 0.5).add(V(0, -0.05, 0)), elT = sh1.clone().lerp(handT, 0.5).add(V(0, -0.06, 0));
    place(limbs.armS, sh0, elS); place(limbs.foreS, elS, handS); place(limbs.armT, sh1, elT); place(limbs.foreT, elT, handT);
    state.hand = handS.clone().applyMatrix4(sailor.matrix);
    // yeke: hafif rüzgaraltına (yeke çekiyorsa yelkenci yekeyi rüzgarüstüne tutar)
    rudderG.rotation.y = clamp((sh.helm || 0) * 0.02, -0.3, 0.3) * tack;
    rudderG.updateMatrix();
    const tip = V(IODA.tiller - 0.1, 0.42, 0).applyMatrix4(rudderG.matrix);
    const gh = handT.clone().applyMatrix4(sailor.matrix);
    const dir = gh.clone().sub(tip); const L2 = Math.min(IODA.ext, dir.length());
    const end = tip.clone().addScaledVector(dir.normalize(), L2);
    place(ext, tip, end); extGrip.position.copy(end); extGrip.quaternion.copy(ext.quaternion);
  }

  function highlight(key) {
    for (const [k, arr] of Object.entries(parts)) for (const m of arr) {
      const mat = m.material; if (!mat || !mat.emissive) continue;
      if (!m.userData.em0) m.userData.em0 = mat.emissive.getHex();
      if (mat.userData && mat.userData.shared) continue;
      mat.emissive.setHex(k === key ? 0xf59e0b : m.userData.em0); mat.emissiveIntensity = k === key ? 0.9 : 1;
    }
  }
  // her parçanın kendi malzemesi olsun (vurgulama diğerlerini etkilemesin)
  for (const [k, arr] of Object.entries(parts)) if (k !== 'sail' && k !== 'tell') for (const m of arr) m.material = m.material.clone();

  return { boat, rig, swing, update, highlight, state, IODA, dims: { L, beam: hs(0.42) * 2, MF, mastLen: MAST }, heightAt: null, sailMats: [sailMatA, sailMatB], texA, texB };
}
