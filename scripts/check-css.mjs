// CSS bozukluk kontrolü: seçicisi silinmiş, ortada kalmış bildirim satırı (ör. "  font: …; }") sonraki kuralı yutar.
// 2026-12-17: sürüm etiketi kaldırılırken kalan bir satır .gate kuralını yuttu, giriş ekranı görünmez oldu (çıkışta sayfada kalınıyordu).
// Her kapanan bloktan sonra gelen seçici metninde ';' varsa hata.
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/css/', import.meta.url);
let bad = 0;
for (const f of readdirSync(dir).filter(x => x.endsWith('.css'))) {
  const src = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  let depth = 0, start = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '{') {
      const sel = src.slice(start, i);
      if (/;/.test(sel.replace(/@(import|charset)[^;]*;/g, ''))) {
        bad++;
        console.log(`✗ ${f}:${src.slice(0, start).split('\n').length + 1} seçici yerinde bildirim var: ${sel.trim().slice(0, 90)}`);
      }
      depth++; start = i + 1;
    } else if (c === '}') { depth--; start = i + 1; }
    else if (c === ';' && depth > 0) start = i + 1;
  }
  if (depth !== 0) { bad++; console.log(`✗ ${f}: süslü parantezler dengesiz (${depth})`); }
}
if (bad) process.exit(1);
console.log('✓ CSS yapısı temiz');
