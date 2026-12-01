// Uji impor saldo awal: node alat/uji-impor.js  (opsional: node alat/uji-impor.js KTAnggota.xlsx TABUNGAN.xlsx)
const as = require('assert'), fs = require('fs');
const U = require('../src/inti.js'), L = require('../src/layanan.js'), I = require('../src/impor.js');
const H = '2026-12-01';

// Lembar buatan dengan susunan kolom seperti kartu anggota
const kepala = [
  ['DAFTAR SIMPANAN'], [], ['BULAN SEPTEMBER 2026'],
  ['No.', 'No. KTA', 'NAMA ANGGOTA', 'ALAMAT', '', 'TOTAL', 'TOTAL', 'TOTAL', 'TOTAL', 'Jasa', 'Pencairan', '', 'SALDO', 'ANGSURAN', 'SALDO', 'JASA'],
  ['', '', '', '', '', 'Simp. Pokok', 'Simp. Wajib', 'Simp. Sukarela', 'SIMAPAN', 'SIMAPAN', 'Tgl', 'JW', 'AGUSTUS', 'SEPTEMBER', 'SEPTEMBER', 'PINJAMAN']
];
const b = (no, nama, p, w, s, m, tgl, jw, sisa) => [1, no, nama, 'Trini', '06/03', p, w, s, m, 0, tgl, jw, 0, 0, sisa, 0];
const lembar = kepala.concat([
  b('9900000001', 'Satu', 40000, 100000, 1000.6, 0, '15/06/26', 10, 700000),
  b('9900000002', 'Dua', 40000, 0, -0.4, 200000, '01/01/20', 10, 500000),
  b('9900000003', 'Tiga', 0, 0, -45000, 0, 0, 0, 300000),
  b('9900000004', 'Empat', 0, 'x', 0, 0, '', '', 0),
  b('9900000005', 'Kembar A', 1, 0, 0, 0, '', '', 0), b('9900000005', 'Kembar B', 1, 0, 0, 0, '', '', 0),
  ['JUMLAH', '', '', '', '', 80000, 100000, 0, 200000, '', '', '', '', '', 1500000]
]);

as.strictEqual(I.bacaTanggal('22/05/24'), '2024-05-22');
as.strictEqual(I.bacaTanggal('31 Mei 2016'), '2016-05-31');
as.strictEqual(I.bacaTanggal('31/02/24'), '');
as.strictEqual(I.bacaTanggal(46027), '2026-01-05');
as.strictEqual(I.uraiKartu([['x']]).ok, false);
const h = I.uraiKartu(lembar);
as.ok(h.ok, h.galat); as.strictEqual(h.anggota.length, 6); as.strictEqual(h.tglSaran, '2026-09-30');

const d = L.dataBaru();
const o = { tgl: '2026-09-30', pembulatan: 'dekat', hariIni: H, oleh: 'Rina' };
const r = I.rencanaKartu(d, h, o);
as.deepStrictEqual(r.galat, []);
as.deepStrictEqual(r.total, { pokok: 80000, wajib: 100000, sukarela: 1001, simapan: 200000, kredit: 1500000 });
as.strictEqual(r.daftar.length, 4);
for (const potongan of ['negatif', 'bukan angka', 'lebih dari satu']) as.ok(r.masalah.some((m) => m.pesan.includes(potongan)), potongan);
as.strictEqual(d.anggota.length, 0, 'rencana tidak boleh mengubah data');
const jd = r.daftar[0].pinjaman;
as.strictEqual(jd.dasar, 'perkiraan'); as.strictEqual(jd.jadwal.length, 7); as.strictEqual(jd.jadwal[0].jatuhTempo, '2026-10-15');
as.strictEqual(jd.jadwal.reduce((s, a) => s + a.pokok, 0), 700000);
as.strictEqual(r.daftar[1].pinjaman.dasar, 'lewat tempo'); as.strictEqual(r.daftar[2].pinjaman.dasar, 'tidak diketahui');

as.ok(I.terapkanKartu(d, h, o).galat.includes('Centang'));
as.ok(I.terapkanKartu(d, h, Object.assign({}, o, { setuju: true, oleh: '' })).galat.includes('petugas'));
as.ok(I.terapkanKartu(d, h, Object.assign({}, o, { setuju: true, tgl: '2027-01-01' })).galat.includes('depan'));
as.ok(I.terapkanKartu(d, h, Object.assign({}, o, { setuju: true })).ok);
as.strictEqual(d.anggota.length, 4); as.strictEqual(d.pinjaman.length, 3);
const [A, B] = d.anggota;
as.strictEqual(U.saldoSimpanan(d.trx, A.id, 'sukarela'), 1001);
as.ok(I.terapkanKartu(d, h, Object.assign({}, o, { setuju: true })).galat.includes('sudah pernah'));
// kas tidak terpengaruh, tidak masuk jurnal, tidak dianggap hari yang perlu ditutup
as.strictEqual(L.kasTunaiSampai(d, H), 0);
as.deepStrictEqual(L.hariBelumTutup(d, '2026-09-01', H), []);
as.deepStrictEqual(L.periksaTemplat(d, { posisiSaldo: '2026-09-30', periode: { tahun: 2026, bulan: 10 } }, H), []);
as.ok(L.balik(d, { trxId: d.trx[0].id, tgl: H, kasir: 'Rina', alasan: 'x' }, H).galat.includes('Saldo awal'));
// pinjaman saldo awal: tunggakan dari jadwal perkiraan; tanpa tanggal tidak menunggak
const [P1, P2, P3] = d.pinjaman;
as.strictEqual(L.tagihan(d, P1.id, '2026-10-20').tunggakan, 100000);
as.strictEqual(L.tagihan(d, P2.id, H).tunggakan, 500000);
as.strictEqual(L.tagihan(d, P3.id, H).tunggakan, 0);
// tanggal yang sudah termasuk saldo awal ditolak
as.ok(L.setor(d, { tgl: '2026-09-30', anggotaId: A.id, sub: 'wajib', jumlah: 1000, kasir: 'Rina' }, H).galat.includes('saldo awal'));
// batalkan sebelum ada transaksi, lalu impor ulang
const salin = structuredClone(d);
as.ok(I.batalkanKartu(salin, { oleh: 'Rina', alasan: 'salah lembar' }).ok);
as.deepStrictEqual([salin.anggota.length, salin.pinjaman.length, salin.trx.length, !!salin.saldoAwal], [0, 0, 0, false]);
// angsuran: pokok dan jasa diketik walau pengaturan otomatis; jasa tidak dibatasi jadwal
const s = L.simpanSlip(d, { jenis: 'setoran', anggotaId: A.id, tgl: H, kasir: 'Rina', cara: 'tunai', pos: { wajib: 10000 }, angsuran: { pinjamanId: P1.id, pokok: 100000, jasa: 15000 } }, H);
as.ok(s.ok, s.galat); as.deepStrictEqual([s.trx[0].pokok, s.trx[0].jasa], [100000, 15000]);
as.strictEqual(L.tagihan(d, P1.id, H).sisaPokok, 600000); as.strictEqual(L.tagihan(d, P1.id, H).sisaJasa, 0);
as.ok(L.angsur(d, { pinjamanId: P1.id, tgl: H, pokok: 600001, jasa: 0, kasir: 'Rina' }, H).galat.includes('melebihi sisa pokok'));
as.ok(L.tarik(d, { tgl: H, anggotaId: B.id, sub: 'simapan', jumlah: 200000, kasir: 'Rina' }, H).ok);
as.ok(I.batalkanKartu(d, { oleh: 'Rina', alasan: 'x' }).galat.includes('tidak bisa dibatalkan'));
// anggota yang sudah ada dicocokkan lewat No. KTA; nama berbeda dilewati
const e = L.dataBaru();
L.tambahAnggota(e, { no: '9900000001', nama: 'SATU' }); L.tambahAnggota(e, { no: '9900000002', nama: 'Orang Lain' });
const re = I.rencanaKartu(e, h, o);
as.strictEqual(re.jumlah.cocok, 1); as.ok(re.masalah.some((m) => m.pesan.includes('Orang Lain')));

// Berjangka
const reg = [['TABUNGAN BERJANGKA BULAN NOVEMBER'], [], ['TAHUN 2026'], ['No.', 'NAMA ANGGOTA', 'ALAMAT', '', 'TANGGAL ', 'SALDO', 'JUMLAH', 'JANGKA WAKTU', '', 'SALDO'], ['', '', '', '', 'MASUK', 'OKTOBER', 'BHT', 'Bulan', 'Bunga', 'NOVEMBER'],
  [1, 'Satu', 'Trini', '06/03', '31 Mei 2016', 9, 50000, 12, 0.06, 10000000], ['JUMLAH', '', '', '', '', '', '', '', '', 10000000]];
const hb = I.uraiBerjangka(reg);
as.ok(hb.ok, hb.galat); as.strictEqual(hb.daftar[0].saldo, 10000000); as.strictEqual(hb.tglSaran, '2026-11-30');
as.ok(I.terapkanBerjangka(d, hb, { tgl: '2026-11-30', oleh: 'Rina', hariIni: H }).ok);
as.strictEqual(d.berjangka.daftar[0].anggotaId, A.id);

(async () => {
  const [kartu, jangka] = process.argv.slice(2);
  if (kartu) {
    const baca = async (f) => { const x = fs.readFileSync(f); return I.bacaXlsx(x.buffer.slice(x.byteOffset, x.byteOffset + x.length)); };
    const bk = await baca(kartu), nama = 'SEPTEMBER', hk = I.uraiKartu(await bk.baca(nama));
    as.ok(hk.ok, hk.galat);
    const x = L.dataBaru(), t0 = Date.now(), rk = I.rencanaKartu(x, hk, o);
    console.log('lembar', bk.lembar.join(','), '\nbaris', hk.anggota.length, 'jumlah', JSON.stringify(rk.jumlah), '\ntotal', JSON.stringify(rk.total), '\nberkas', JSON.stringify(hk.jumlahBerkas), '\nbulat', rk.selisihBulat, 'bagiHasil', rk.bagiHasil, 'masalah', rk.masalah.length);
    rk.masalah.forEach((m) => console.log('  ', m.baris, m.nama, m.pesan));
    as.ok(I.terapkanKartu(x, hk, Object.assign({}, o, { setuju: true })).ok);
    console.log('trx', x.trx.length, 'ukuran data', JSON.stringify(x).length, 'ms', Date.now() - t0);
    fs.writeFileSync('/tmp/mentah.json', JSON.stringify(hk.anggota));
    const bj = await baca(jangka), hj = I.uraiBerjangka(await bj.baca('NOVEMBER'));
    as.ok(I.terapkanBerjangka(x, hj, { tgl: '2026-11-30', oleh: 'Rina', hariIni: H }).ok);
    console.log('berjangka', hj.daftar.length, hj.jumlahBerkas, x.berjangka.daftar.reduce((s, b) => s + b.saldo, 0), x.berjangka.daftar.map((b) => b.nama + ':' + !!b.anggotaId).join(', '));
  }
  console.log('uji impor USP lolos');
})().catch((e) => { console.error(e); process.exit(1); });
