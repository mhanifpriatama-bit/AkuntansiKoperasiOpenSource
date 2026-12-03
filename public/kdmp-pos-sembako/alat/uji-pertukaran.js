// Uji modul pertukaran data: node alat/uji-pertukaran.js
const as = require('assert');
const P = require('../src/js/pertukaran.js');
// Modul harus identik di semua aplikasi yang memilikinya (salinan, bukan rujukan)
const fs = require('fs'), path = require('path');
for (const lain of ['../../kdmp-usp/src/pertukaran.js', '../../kdmp-akuntansi-unit-baru-modular/src/js/core/pertukaran.js']) {
  const f = path.join(__dirname, lain);
  if (fs.existsSync(f)) as.strictEqual(fs.readFileSync(f, 'utf8'), fs.readFileSync(path.join(__dirname, '../src/js/pertukaran.js'), 'utf8'), 'pertukaran.js berbeda dari ' + lain);
}
(async () => {
  const milik = { anggota: [{ id: 'a1', no: 'KMP-1', nama: 'Siti' }], trx: [{ id: 't1', tgl: '2026-12-01', jumlah: 5 }] };
  const b = await P.bangun({ app: P.APP.usp, rev: 5, milik, dibuat: '2026-12-01T00:00:00Z' });
  const teks = JSON.stringify(b);
  // berkas utuh: restore dari backup sendiri lolos
  let r = await P.periksa(teks, { aksi: 'restore', app: P.APP.usp, revLokal: 5 });
  as.ok(r.ok && r.galat.length === 0 && r.peringatan.length === 0, 'restore sendiri harus lolos');
  // checksum: isi diubah tangan ditolak
  const rusak = JSON.parse(teks); rusak.milik.trx[0].jumlah = 999;
  r = await P.periksa(JSON.stringify(rusak), { aksi: 'restore', app: P.APP.usp, revLokal: 5 });
  as.ok(!r.ok && /Checksum/.test(r.galat[0]), 'berkas diubah harus ditolak');
  // bukan JSON, bukan berkas KDMP, format lebih baru
  as.ok(!(await P.periksa('bukan json', { aksi: 'restore', app: P.APP.usp })).ok);
  as.ok(/bukan berkas pertukaran/.test((await P.periksa('{"a":1}', { aksi: 'restore', app: P.APP.usp })).galat[0]));
  const baru = Object.assign({}, b, { format: 99 });
  as.ok(/lebih baru/.test((await P.periksa(JSON.stringify(baru), { aksi: 'restore', app: P.APP.usp })).galat[0]));
  // restore dari backup aplikasi lain ditolak; impor dari backup sendiri ditolak
  r = await P.periksa(teks, { aksi: 'restore', app: P.APP.pos });
  as.ok(!r.ok && /gunakan Impor/.test(r.galat[0]), 'restore dari aplikasi lain harus ditolak');
  r = await P.periksa(teks, { aksi: 'impor', app: P.APP.usp });
  as.ok(!r.ok && /Gunakan Restore/.test(r.galat[0]), 'impor dari backup sendiri harus ditolak');
  // impor dari aplikasi lain: bagian wajib, backup lama = peringatan
  r = await P.periksa(teks, { aksi: 'impor', app: P.APP.pos, bagian: ['anggota'], sekarang: '2026-12-03T00:00:00Z' });
  as.ok(r.ok && r.peringatan.length === 0, 'impor bagian ada harus lolos');
  r = await P.periksa(teks, { aksi: 'impor', app: P.APP.pos, bagian: ['coa'], sekarang: '2026-12-03T00:00:00Z' });
  as.ok(!r.ok && /coa/.test(r.galat[0]), 'bagian tak ada harus ditolak');
  r = await P.periksa(teks, { aksi: 'impor', app: P.APP.pos, bagian: ['anggota'], sekarang: '2026-12-20T00:00:00Z' });
  as.ok(r.ok && /19 hari lalu/.test(r.peringatan[0]), 'backup lama harus diperingatkan');
  // milik terenkripsi: bagian tidak diperiksa
  const enk = await P.bangun({ app: P.APP.usp, rev: 1, milik: { enkripsi: true, c: 'x' } });
  as.ok((await P.periksa(JSON.stringify(enk), { aksi: 'impor', app: P.APP.pos, bagian: ['anggota'] })).ok);
  // restore lebih lama dari data sekarang = peringatan
  r = await P.periksa(teks, { aksi: 'restore', app: P.APP.usp, revLokal: 9 });
  as.ok(r.ok && /lebih lama/.test(r.peringatan[0]));
  // gabung transaksi: baru, sama, beda, hari ditutup
  const lokal = [{ id: 't1', tgl: '2026-12-01', jumlah: 5 }, { id: 't2', tgl: '2026-12-01', jumlah: 7 }];
  const masuk = [{ jumlah: 5, tgl: '2026-12-01', id: 't1' }, { id: 't2', tgl: '2026-12-01', jumlah: 8 }, { id: 't3', tgl: '2026-12-02', jumlah: 1 }, { id: 't4', tgl: '2026-11-30', jumlah: 2 }, { jumlah: 1 }];
  const g = P.gabungTransaksi(lokal, masuk, { tutup: { '2026-11-30': true } });
  as.deepStrictEqual([g.baru.length, g.sama, g.beda.length, g.ditolak.length], [1, 1, 1, 2]);
  as.strictEqual(g.baru[0].id, 't3');
  as.ok(g.ditolak.some((d) => /ditutup/.test(d.alasan)));
  as.strictEqual(lokal.length, 2, 'data lokal tidak boleh berubah');
  as.strictEqual(P.ringkas(g), '1 transaksi baru, 1 data berbeda, 2 ditolak, 1 sudah ada');
  // idempoten: gabung dua kali tidak menambah
  const lokal2 = lokal.concat(g.baru), g2 = P.gabungTransaksi(lokal2, masuk, { tutup: { '2026-11-30': true } });
  as.strictEqual(g2.baru.length, 0);
  // konflik nomor anggota (tanpa beda huruf)
  const k = P.konflikAnggota([{ id: 'a1', no: 'KMP-1' }], [{ id: 'a9', no: 'kmp-1' }, { id: 'a1', no: 'KMP-1' }]);
  as.deepStrictEqual(k, [{ no: 'kmp-1', lokalId: 'a1', masukId: 'a9' }]);
  console.log('uji pertukaran lolos');
})().catch((e) => { console.error(e); process.exit(1); });
