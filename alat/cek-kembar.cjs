#!/usr/bin/env node
/*
 * Memeriksa kode kembar antar-aplikasi: node alat/cek-kembar.cjs
 * 1. pertukaran.js, db-skema.js, db-gabung.js, dan uji-db.js di tiga aplikasi harus identik byte demi byte;
 *    pratinjau.js dan uji-pratinjau.js identik di POS dan USP.
 * 2. FIFO KDMP Akuntansi (core/persediaan.js) dan POS (mesin.js) harus memberi hasil sama.
 *    Data uji memakai bilangan bulat, karena POS membulatkan biaya ke rupiah.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const akar = path.join(__dirname, '..', 'public');
const AK = 'kdmp-akuntansi-unit-baru-modular/src/js/';
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

const salinan = [AK + 'core/pertukaran.js', 'kdmp-pos-sembako/src/js/pertukaran.js', 'kdmp-usp/src/pertukaran.js'];
salinan.slice(1).forEach((f) => assert.ok(baca(f) === baca(salinan[0]), f + ' berbeda dari ' + salinan[0]));
// Modul database bersama (docs/rancangan-database.md) dan ujinya: tiga salinan identik.
['db-skema.js', 'db-gabung.js'].forEach((n) => {
  const s3 = [AK + 'core/' + n, 'kdmp-pos-sembako/src/js/' + n, 'kdmp-usp/src/' + n];
  s3.slice(1).forEach((f) => assert.ok(baca(f) === baca(s3[0]), f + ' berbeda dari ' + s3[0]));
});
// Modul pratinjau jurnal dan ujinya: dua salinan identik (POS dan USP).
[['kdmp-pos-sembako/src/js/pratinjau.js', 'kdmp-usp/src/pratinjau.js'], ['kdmp-pos-sembako/alat/uji-pratinjau.js', 'kdmp-usp/alat/uji-pratinjau.js']].forEach(([a, b]) => assert.ok(baca(a) === baca(b), a + ' berbeda dari ' + b));
const u3 = ['kdmp-akuntansi-unit-baru-modular/alat/uji-db.js', 'kdmp-pos-sembako/alat/uji-db.js', 'kdmp-usp/alat/uji-db.js'];
u3.slice(1).forEach((f) => assert.ok(baca(f) === baca(u3[0]), f + ' berbeda dari ' + u3[0]));

const muat = (f) => new Function(baca(f)).call(globalThis);
globalThis.window = globalThis;
['namespace', 'config/aplikasi', 'core/format', 'core/persediaan'].forEach((f) => muat(AK + f + '.js'));
muat('kdmp-pos-sembako/src/js/mesin.js');

let benih = 1;
const acak = (n) => (benih = (benih * 48271) % 2147483647) % n;
for (let kasus = 0; kasus < 500; kasus++) {
  const M = [];
  for (let i = 0; i < 12; i++) {
    const j = ['Saldo Awal', 'Masuk', 'Keluar', 'Keluar'][acak(4)];
    const t = { d: '2026-01-0' + (1 + acak(9)), no: 'N' + i, k: 'B1', j, q: 1 + acak(20) };
    if (j === 'Keluar') { if (i && !acak(4)) t.lot = 'N' + acak(i); } else t.h = 100 + acak(900);
    M.push(t);
  }
  const a = globalThis.KDMP.core.persediaan.hitungStok([{ k: 'B1' }], M, '2026-01-31', 'FIFO').m.B1;
  const p = globalThis.POS.mesin.fifo(M, '2026-01-31');
  const pesan = 'FIFO berbeda: ' + JSON.stringify(M);
  a.h.filter((x) => x.t.j === 'Keluar').forEach((x) => assert.strictEqual(p.biaya.get(x.t), x.cost, pesan));
  assert.strictEqual(p.per.B1.q, a.q, pesan);
  assert.deepStrictEqual(p.per.B1.lapisan, a.lapisan, pesan);
  assert.strictEqual(p.minus.has('B1'), a.minus, pesan);
}
console.log('kode kembar sama');
