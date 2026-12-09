// Uji skema dan penggabungan database bersama: node alat/uji-db.js
// Berkas ini sama di tiga aplikasi; ia mencari modul db-skema.js dan db-gabung.js di lokasi aplikasi yang memuatnya.
const as = require('assert');
const fs = require('fs');
const path = require('path');
const lokasi = ['../src', '../src/js', '../src/js/core'].map((d) => path.join(__dirname, d)).find((d) => fs.existsSync(path.join(d, 'db-skema.js')));
as.ok(lokasi, 'db-skema.js tidak ditemukan');
const S = require(path.join(lokasi, 'db-skema.js'));
const G = require(path.join(lokasi, 'db-gabung.js'));

(async () => {
  // ---- registri bagian
  const i = S.infoBagian('anggota');
  as.deepStrictEqual([i.pemilik, i.kelas, i.jenis], [S.APP.usp, 'sensitif', 'master']);
  as.strictEqual(S.infoBagian('anggota.ringkas').kelas, 'internal');
  as.strictEqual(S.infoBagian('anggota.ringkas').jenis, 'turunan');
  const bk = S.infoBagian('buku.USP');
  as.deepStrictEqual([bk.dasar, bk.unit, bk.pemilik], ['buku', 'USP', S.APP.akuntansi]);
  as.strictEqual(S.infoBagian('buku.admin').unit, 'admin');
  ['buku', 'buku.x', 'buku.', 'dagang.USP', 'ngawur', 'hasOwnProperty', 'constructor.USP', '', null, 7].forEach((n) =>
    as.strictEqual(S.infoBagian(n), null, 'harus tak dikenal: ' + n),
  );

  // ---- bangunBagian
  await as.rejects(S.bangunBagian({ nama: 'anggota', rev: 1, isi: [] }), /sensitif/);
  await as.rejects(S.bangunBagian({ nama: 'dagang', rev: 1, terenkripsi: { c: 'x' } }), /terbuka/);
  await as.rejects(S.bangunBagian({ nama: 'dagang', rev: -1, isi: {} }), /rev/);
  await as.rejects(S.bangunBagian({ nama: 'dagang', rev: 1.5, isi: {} }), /rev/);
  await as.rejects(S.bangunBagian({ nama: 'tidakada', rev: 1, isi: {} }), /tidak dikenal/);
  const dagang = await S.bangunBagian({ nama: 'dagang', rev: 3, isi: { barang: [{ k: 'B1' }], tx: [] } });
  as.strictEqual(dagang.pemilik, S.APP.pos);
  as.ok(/^[0-9a-f]{64}$/.test(dagang.checksum));
  // urutan kunci isi tidak memengaruhi checksum
  const dagang2 = await S.bangunBagian({ nama: 'dagang', rev: 3, isi: { tx: [], barang: [{ k: 'B1' }] } });
  as.strictEqual(dagang.checksum, dagang2.checksum);

  // ---- bangunBerkas + periksa
  const PERANGKAT = 'p-1';
  const enk = { v: 1, garam: 'g', iv: 'i', c: 'c' };
  const bagianUsp = [
    await S.bangunBagian({ nama: 'anggota', rev: 2, terenkripsi: enk }),
    await S.bangunBagian({ nama: 'anggota.ringkas', rev: 2, isi: [{ id: 'a1', no: 'KMP-1', nama: 'Siti', status: 'aktif' }] }),
    await S.bangunBagian({ nama: 'ringkasan.usp', rev: 4, rentang: { dari: '2026-12-01', sampai: '2026-12-31' }, isi: { jurnal: [] } }),
  ];
  const berkasUsp = await S.bangunBerkas({ app: S.APP.usp, perangkat: PERANGKAT, bagian: bagianUsp, dibuat: '2026-12-09T00:00:00Z' });
  const teks = JSON.stringify(berkasUsp);
  const sk = '2026-12-10T00:00:00Z';
  let r = await S.periksa(teks, { aksi: 'restore', app: S.APP.usp, sekarang: sk });
  as.ok(r.ok && !r.galat.length && !r.peringatan.length, 'restore sendiri harus lolos');
  r = await S.periksa(teks, { aksi: 'impor', app: S.APP.pos, sekarang: sk });
  as.ok(r.ok && !r.peringatan.length, 'impor dari aplikasi lain harus lolos');
  r = await S.periksa(teks, { aksi: 'impor', app: S.APP.usp });
  as.ok(!r.ok && /Gunakan Restore/.test(r.galat[0]), 'impor dari backup sendiri ditolak');
  r = await S.periksa(teks, { aksi: 'restore', app: S.APP.pos });
  as.ok(!r.ok && /gunakan Impor/.test(r.galat[0]), 'restore dari aplikasi lain ditolak');
  // usia dan rev lama jadi peringatan
  r = await S.periksa(teks, { aksi: 'impor', app: S.APP.pos, sekarang: '2026-12-20T00:00:00Z' });
  as.ok(r.ok && /11 hari/.test(r.peringatan[0]));
  r = await S.periksa(teks, { aksi: 'restore', app: S.APP.usp, revLokal: { anggota: 5, 'anggota.ringkas': 2 } });
  as.ok(r.ok && r.peringatan.length === 1 && /anggota/.test(r.peringatan[0]), 'rev lebih lama jadi peringatan');
  // berkas rusak
  as.ok(!(await S.periksa('bukan json', { aksi: 'restore', app: S.APP.usp })).ok);
  as.ok(/bukan berkas database/.test((await S.periksa('{"a":1}', { aksi: 'restore', app: S.APP.usp })).galat[0]));
  const ubah = (f) => {
    const x = JSON.parse(teks);
    f(x);
    return JSON.stringify(x);
  };
  as.ok(/lebih baru/.test((await S.periksa(ubah((x) => (x.format = 99)), { aksi: 'restore', app: S.APP.usp })).galat[0]));
  as.ok(/tidak dikenal/.test((await S.periksa(ubah((x) => (x.app = 'lain')), { aksi: 'restore', app: S.APP.usp })).galat[0]));
  as.ok(/Checksum bagian/.test((await S.periksa(ubah((x) => (x.bagian[1].isi[0].nama = 'Budi')), { aksi: 'impor', app: S.APP.pos })).galat[0]), 'isi bagian diubah');
  as.ok(/Checksum berkas/.test((await S.periksa(ubah((x) => (x.perangkat = 'p-2')), { aksi: 'impor', app: S.APP.pos })).galat[0]), 'metadata berkas diubah');
  as.ok(/Pemilik bagian/.test((await S.periksa(ubah((x) => (x.bagian[1].pemilik = S.APP.pos)), { aksi: 'impor', app: S.APP.akuntansi })).galat[0]), 'pemilik tidak sesuai skema');
  as.ok(/harus terenkripsi/.test((await S.periksa(ubah((x) => { x.bagian[0].isi = [{ id: 'a1' }]; delete x.bagian[0].terenkripsi; }), { aksi: 'impor', app: S.APP.pos })).galat[0]), 'bagian sensitif terbuka ditolak');
  as.ok(/Bagian ganda/.test((await S.periksa(ubah((x) => x.bagian.push(x.bagian[1])), { aksi: 'impor', app: S.APP.pos })).galat.join(' ')));
  as.ok(/Bagian tidak dikenal/.test((await S.periksa(ubah((x) => (x.bagian[1].nama = 'xx')), { aksi: 'impor', app: S.APP.pos })).galat[0]));
  as.ok(!(await S.periksa(ubah((x) => (x.bagian = [])), { aksi: 'impor', app: S.APP.pos })).ok);
  await as.rejects(S.bangunBerkas({ app: S.APP.usp, perangkat: PERANGKAT, bagian: [bagianUsp[1], bagianUsp[1]] }), /ganda/);
  await as.rejects(S.bangunBerkas({ app: 'lain', perangkat: PERANGKAT, bagian: bagianUsp }), /tidak dikenal/);

  // ---- format pertukaran lama -> bagian ringkasan
  const lama = { penanda: 'kdmp-pertukaran', app: 'kdmp-usp', rev: 7, milik: { dataKontrak: { app: 'kdmp-usp-data', periode: { dari: '2026-12-01', sampai: '2026-12-31' }, jurnal: [] } } };
  const dari = await S.bagianDariPertukaran1(lama);
  as.deepStrictEqual([dari.nama, dari.rev, dari.rentang.dari], ['ringkasan.usp', 7, '2026-12-01']);
  as.strictEqual((await S.bagianDariPertukaran1(Object.assign({}, lama, { app: 'kdmp-pos' }))).nama, 'ringkasan.pos');
  as.strictEqual(await S.bagianDariPertukaran1({ app: 'kdmp-akuntansi', milik: { kv: {} } }), null);

  // ---- rencana impor
  const aksi = (p, n) => p.rencana.find((x) => x.nama === n).aksi;
  let p = G.rencanaImpor({}, berkasUsp, { app: S.APP.pos });
  as.strictEqual(aksi(p, 'anggota'), 'abaikan', 'sensitif tidak dipakai penerima');
  as.strictEqual(aksi(p, 'anggota.ringkas'), 'baru', 'POS menerima anggota.ringkas');
  as.strictEqual(aksi(p, 'ringkasan.usp'), 'abaikan', 'hanya Akuntansi memposting');
  p = G.rencanaImpor({}, berkasUsp, { app: S.APP.akuntansi });
  as.strictEqual(aksi(p, 'ringkasan.usp'), 'posting');
  p = G.rencanaImpor({}, berkasUsp, { app: S.APP.usp });
  as.ok(p.rencana.every((x) => x.aksi === 'tolak'), 'bagian milik sendiri ditolak');
  // bagian salinan milik aplikasi lain di dalam berkas diabaikan
  const penuh = await S.bangunBerkas({ app: S.APP.akuntansi, perangkat: 'p-9', bagian: [await S.bangunBagian({ nama: 'koperasi', rev: 3, isi: { kop: 'KDMP' } }), dagang] });
  p = G.rencanaImpor({}, penuh, { app: S.APP.usp });
  as.strictEqual(aksi(p, 'koperasi'), 'baru');
  as.strictEqual(aksi(p, 'dagang'), 'abaikan', 'salinan bukan milik pengirim');
  // salinan master: sama, ganti, lama, konflik
  const kop3 = penuh.bagian[0];
  const lok = (rev, cs) => ({ koperasi: { rev, checksum: cs || kop3.checksum } });
  as.strictEqual(aksi(G.rencanaImpor(lok(3), penuh, { app: S.APP.usp }), 'koperasi'), 'sama');
  as.strictEqual(aksi(G.rencanaImpor(lok(2, 'x'), penuh, { app: S.APP.usp }), 'koperasi'), 'ganti');
  as.strictEqual(aksi(G.rencanaImpor(lok(5, 'x'), penuh, { app: S.APP.usp }), 'koperasi'), 'lama');
  as.strictEqual(aksi(G.rencanaImpor(lok(3, 'x'), penuh, { app: S.APP.usp }), 'koperasi'), 'konflik');
  as.strictEqual(G.ringkas([{ aksi: 'baru' }, { aksi: 'baru' }, { aksi: 'posting' }, { aksi: 'abaikan' }]), '2 bagian baru, 1 bagian untuk diposting, 1 bagian diabaikan');
  as.strictEqual(G.ringkas([]), 'tidak ada bagian');

  // ---- gabungDaftar
  const t = (id, x) => Object.assign({ id, tgl: '2026-12-01', jumlah: 5 }, x);
  let g = G.gabungDaftar([t('a')], [t('a'), t('b'), { jumlah: 1 }, t('c', { jumlah: 9 }), t('a', { jumlah: 7 })], {});
  as.deepStrictEqual([g.baru.map((x) => x.id), g.sama, g.beda.length, g.ditolak.length], [['b', 'c'], 1, 1, 1]);
  g = G.gabungDaftar([], [t('a'), t('b', { tgl: '2026-12-02' })], { tutup: { '2026-12-01': {} } });
  as.deepStrictEqual([g.baru.map((x) => x.id), g.ditolak[0].id], [['b'], 'a']);
  // penanda dibatalkan menang
  const batal = { alasan: 'salah catat', oleh: 'Rina', waktu: '2026-12-02T01:00:00Z' };
  g = G.gabungDaftar([t('a')], [t('a', { dibatalkan: batal })], {});
  as.deepStrictEqual([g.diubah.length, g.diubah[0].id, g.beda.length], [1, 'a', 0]);
  g = G.gabungDaftar([t('a', { dibatalkan: batal })], [t('a')], {});
  as.deepStrictEqual([g.diubah.length, g.sama, g.beda.length], [0, 1, 0], 'lokal yang dibatalkan tidak dibuka lagi');
  g = G.gabungDaftar([t('a')], [t('a', { dibatalkan: batal, jumlah: 99 })], {});
  as.strictEqual(g.beda.length, 1, 'beda isi selain pembatalan tetap konflik');
  g = G.gabungDaftar([], [{ id: 'x', d: '2026-12-01' }], { tutup: { '2026-12-01': 1 }, kunciTgl: 'd' });
  as.strictEqual(g.ditolak.length, 1, 'kunci tanggal bisa diganti');

  // ---- konflikAnggota
  const k = G.konflikAnggota([{ id: 'a1', no: 'KMP-1' }], [{ id: 'a2', no: 'kmp-1' }, { id: 'a1', no: 'KMP-1' }, { id: 'a3', no: 'KMP-3' }]);
  as.deepStrictEqual(k, [{ no: 'kmp-1', lokalId: 'a1', masukId: 'a2' }]);

  as.ok(/^[0-9a-f-]{36}$/.test(S.idPerangkat()));
  console.log('uji database bersama lolos');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
