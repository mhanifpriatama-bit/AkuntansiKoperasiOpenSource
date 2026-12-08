#!/usr/bin/env node
/*
 * Membuat docs/peta-kode.md: daftar semua modul tiga aplikasi (tujuan, API yang diekspor, aksi tampilan, ukuran).
 * Bahan: komentar kepala setiap berkas .js, jadi cukup menjaga komentar kepala tetap benar lalu menjalankan ulang.
 *
 *   node alat/peta-kode.cjs          tulis docs/peta-kode.md
 *   node alat/peta-kode.cjs --cek    gagal (kode keluar 1) bila docs/peta-kode.md sudah usang; dipakai sebelum PR
 *
 * Urutan modul mengikuti urutan muat di build (kerangka.html / MODUL), jadi sama dengan urutan eksekusi.
 */
const fs = require('fs'), path = require('path');
const akar = path.join(__dirname, '..');
const APPS = [
  { nama: 'KDMP Akuntansi', dir: 'public/kdmp-akuntansi-unit-baru-modular', src: 'src', urut: (d) => [...fs.readFileSync(path.join(d, 'src/kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]) },
  { nama: 'POS Sembako', dir: 'public/kdmp-pos-sembako', src: 'src/js', urut: (d) => daftarBuild(d, 'build.py') },
  { nama: 'USP', dir: 'public/kdmp-usp', src: 'src', urut: (d) => daftarBuild(d, 'build.js') }
];
/** Daftar berkas .js dari MODUL di skrip build; jatuh ke urutan abjad bila tidak terbaca. */
function daftarBuild(d, skrip) {
  const t = fs.readFileSync(path.join(d, skrip), 'utf8');
  const m = t.match(/MODUL\s*=\s*\[([^\]]*)\]/);
  const nama = m ? [...m[1].matchAll(/['"]([^'"]+\.js)['"]/g)].map((x) => x[1]) : [];
  return nama;
}
const jalan = (d, rel) => path.join(d, rel);
function semuaJs(dir) {
  const h = [];
  (function t(p) { for (const e of fs.readdirSync(p, { withFileTypes: true })) { const f = path.join(p, e.name); if (e.isDirectory()) t(f); else if (e.name.endsWith('.js')) h.push(f); } })(dir);
  return h.sort();
}
function kepala(teks) {
  const m = teks.match(/^\s*\/\*([\s\S]*?)\*\//);
  if (!m) return '';
  const baris = m[1].split('\n').map((l) => l.replace(/^\s*\*? ?/, '').trimEnd());
  const out = [];
  for (const l of baris) { if (!l.trim()) { if (out.length) break; else continue; } out.push(l.trim()); }
  return out.join(' ').replace(/\|/g, '\\|');
}
function ekspor(teks) {
  const pola = [/return \{\s*([^}]+?)\s*\};?\s*\}\);?\s*$/, /^\s*(?:KDMP|POS|USP|PERT)(?:\.[\w$]+)+\s*=\s*\{\s*([^}]+?)\s*\};/m, /module\.exports\s*=\s*\{\s*([^}]+?)\s*\}/];
  for (const p of pola) { const m = teks.match(p); if (m) return m[1].split(',').map((s) => s.trim().split(':')[0].trim()).filter((s) => /^[\w$]+$/.test(s)); }
  return [];
}
function aksi(teks) {
  const a = new Set();
  for (const m of teks.matchAll(/\bA\['([\w.\-]+)'\]\s*=/g)) a.add(m[1]);
  for (const m of teks.matchAll(/^\s*'([\w]+\.[\w.]+)':\s*[(a-z]/gm)) a.add(m[1]);
  if (/const H = \{/.test(teks)) for (const m of teks.matchAll(/^ {4}(?:async )?([A-Za-z]\w*)\((?:el|e)?\)\s*\{/gm)) a.add(m[1]);
  return [...a];
}
function buat() {
  let md = `# Peta kode\n\n> Dibuat otomatis oleh \`node alat/peta-kode.cjs\` dari komentar kepala tiap berkas. **Jangan disunting; perbaiki komentar kepala berkasnya lalu jalankan ulang.**\n> Cara memakai: cari modul yang relevan di sini, baca komentar kepalanya, baru buka berkasnya. Panduan "mau ubah apa, buka apa" ada di [panduan-perubahan.md](panduan-perubahan.md).\n`;
  for (const a of APPS) {
    const d = path.join(akar, a.dir), s = path.join(d, a.src);
    const ada = semuaJs(s).map((f) => path.relative(s, f).split(path.sep).join('/'));
    const urut = a.urut(d).filter((f) => ada.includes(f));
    const berkas = urut.concat(ada.filter((f) => !urut.includes(f)));
    md += `\n## ${a.nama} — \`${a.dir}/${a.src}/\`\n\n| Berkas | Baris | Isi (komentar kepala) | API / aksi |\n| --- | ---: | --- | --- |\n`;
    for (const f of berkas) {
      const teks = fs.readFileSync(path.join(s, f), 'utf8');
      const e = ekspor(teks), ak = aksi(teks);
      const api = [e.length ? 'ekspor: `' + e.join('`, `') + '`' : '', ak.length ? 'aksi: `' + ak.join('`, `') + '`' : ''].filter(Boolean).join('<br>');
      md += `| \`${f}\` | ${teks.split('\n').length} | ${kepala(teks) || '**(belum ada komentar kepala)**'} | ${api} |\n`;
    }
  }
  return md;
}
const keluar = path.join(akar, 'docs', 'peta-kode.md');
const baru = buat();
if (process.argv.includes('--cek')) {
  const lama = fs.existsSync(keluar) ? fs.readFileSync(keluar, 'utf8') : '';
  if (lama !== baru) { console.error('docs/peta-kode.md usang. Jalankan: node alat/peta-kode.cjs'); process.exit(1); }
  console.log('peta kode mutakhir');
} else { fs.writeFileSync(keluar, baru); console.log('ditulis: docs/peta-kode.md (' + baru.split('\n').length + ' baris)'); }
