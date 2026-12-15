// Uji Alat import ke aplikasi baru (public/alat-import.html), tanpa browser: node alat/uji-alat-import.cjs
// Hasilnya dibandingkan dengan impor.js (terapkanKartu) aplikasi USP, lalu diperiksa lolos restore kdmp-db.
const as = require('assert'), fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'public', 'kdmp-usp', 'src') + path.sep;
globalThis.window = globalThis;
new Function(fs.readFileSync(R + 'simpan.js', 'utf8')).call(globalThis);
const SIMPAN = globalThis.SIMPAN, L = require(R + 'layanan.js'), S = require(R + 'db-skema.js'), I = require(R + 'impor.js');
const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'alat-import.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const m = { exports: {} }; new Function('module', js)(m); const T = m.exports;
const clone = (x) => JSON.parse(JSON.stringify(x));
const strip = (o) => { const c = clone(o); const w = (x) => { if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === 'object') { for (const k of ['id', 'ts', 'imporId', 'anggotaId', 'telepon', 'tglMasuk']) delete x[k]; Object.values(x).forEach(w); } }; w(c); return c; };

(async () => {
  // normAngka & tanggal
  as.strictEqual(T.normAngka('1.500.000'), 1500000); as.strictEqual(T.normAngka('Rp 1,500,000'), 1500000);
  as.strictEqual(T.normAngka('1.500.000,50'), 1500000.5); as.strictEqual(T.normAngka(''), 0);
  as.strictEqual(T.normAngka('25000'), 25000); as.ok(Number.isNaN(T.normAngka('abc'))); as.strictEqual(T.normAngka('100.000'), 100000);

  const d = L.dataBaru();
  d.anggota.push({ id: 'a1', no: 'A-001', nama: 'Budi', alamat: 'x', telepon: '1', status: 'aktif' });
  d.rev = 7;
  const p = L.bagianSensitif(d), k = await SIMPAN.kunciBaru('sandi-uji');
  const bA = await S.bangunBagian({ nama: 'anggota', rev: 7, terenkripsi: await SIMPAN.enkripsi(k, p.anggota) });
  const bS = await S.bangunBagian({ nama: 'simpanpinjam', rev: 7, terenkripsi: await SIMPAN.enkripsi(k, p.simpanpinjam) });
  const teks = JSON.stringify(await S.bangunBerkas({ app: S.APP.usp, perangkat: 'dev', bagian: [bA, bS] }));

  const csv = [
    'no;nama;alamat;telepon;tglMasuk;pokok;wajib;sukarela;simapan;sisaPinjaman;tglCair;tenor',
    'A-001;budi;;;;100.000;1.200.000;;;;;',                       // anggota ada (nama beda huruf), tambah saldo
    'A-101;Siti Aminah;Jl. Mawar 3;0812;05/01/2025;100000;600000;250000;50000;3.000.000;2026-06-15;12', // pinjaman perkiraan
    'A-102;Rina;;;;100000;0;0;0;1000000;;',                      // pinjaman tanpa tanggal/tenor
    'A-103;Joko;;;;0;0;0;0;500000;2025-01-10;6',                  // lewat tempo
    'A-104;Tanpa Saldo;;;;;;;;;;',
  ].join('\n');
  const tabel = T.uraiTabel(csv);
  const opsi = { tgl: '2026-12-31', hariIni: '2027-01-05', oleh: 'Bendahara', setuju: true };
  const r = await T.buatBackupBaru(teks, 'sandi-uji', tabel, opsi);
  as.strictEqual(r.rencana.jumlah.baru, 4); as.strictEqual(r.rencana.jumlah.cocok, 1); as.strictEqual(r.rencana.jumlah.pinjaman, 3);
  as.strictEqual(r.rencana.peringatan.length > 0, true);

  // lolos pemeriksaan restore aplikasi tanpa peringatan revisi
  const pr = await S.periksa(r.teks, { aksi: 'restore', app: S.APP.usp, revLokal: { anggota: 7, simpanpinjam: 7 } });
  as.ok(pr.ok, pr.galat.join()); as.deepStrictEqual(pr.peringatan, []);
  const x = await SIMPAN.bukaRekaman(pr.berkas.bagian[0].terenkripsi, 'sandi-uji');
  const y = await SIMPAN.dekripsiDengan(x.k, pr.berkas.bagian[1].terenkripsi);
  const h = L.susunData(x.data, y); as.ok(h.ok, h.galat); const mine = h.data;

  // pembanding: fungsi asli aplikasi (impor.js) pada data yang sama
  const asli = clone(d);
  const hasil = { ok: true, masalah: [], jumlahBerkas: {}, bagiHasil: 0, anggota: tabel.map((t) => ({
    baris: t.baris, no: t.no, nama: t.nama, alamat: t.alamat || '',
    nilai: { pokok: T.normAngka(t.pokok), wajib: T.normAngka(t.wajib), sukarela: T.normAngka(t.sukarela), simapan: T.normAngka(t.simapan), kredit: T.normAngka(t.sisaPinjaman === undefined ? t.kredit : t.sisaPinjaman) },
    tglCair: T.normTgl(t.tglCair) || '', tenor: t.tenor ? +t.tenor : 0 })) };
  const rr = I.terapkanKartu(asli, hasil, { tgl: '2026-12-31', hariIni: '2027-01-05', oleh: 'Bendahara', setuju: true });
  as.ok(rr.ok, rr.galat);
  as.deepStrictEqual(strip(mine.trx), strip(asli.trx));
  as.deepStrictEqual(strip(mine.pinjaman), strip(asli.pinjaman));
  as.deepStrictEqual(mine.anggota.map((a) => [a.no, a.nama, a.status]), asli.anggota.map((a) => [a.no, a.nama, a.status]));
  as.deepStrictEqual(mine.seq, asli.seq);
  as.deepStrictEqual(mine.saldoAwal.total, asli.saldoAwal.total); as.strictEqual(mine.saldoAwal.tgl, '2026-12-31');
  as.strictEqual(mine.rev, 8); as.strictEqual(mine.anggota[1].alamat, 'Jl. Mawar 3'); as.strictEqual(mine.anggota[1].telepon, '0812');
  as.strictEqual(mine.anggota[1].tglMasuk, '2025-01-05'); as.strictEqual(mine.anggota[0].nama, 'Budi'); // anggota lama tidak diubah
  // aplikasi memakai data hasil: saldo simpanan dan pinjaman terhitung
  const U = require(R + 'inti.js');
  const sid = mine.anggota.find((a) => a.no === 'A-101').id;
  as.strictEqual(U.saldoSimpanan(mine.trx, sid, 'wajib'), 600000);
  const pj = mine.pinjaman.find((q) => q.anggotaId === sid);
  as.strictEqual(U.ringkasPinjaman(pj, mine.trx, '2027-01-05', null).sisaPokok, 3000000);
  as.ok(!/Siti|Aminah|A-101/.test(r.teks));

  // penolakan
  const bad = (csvx, o2, re) => as.rejects(T.buatBackupBaru(teks, 'sandi-uji', T.uraiTabel(csvx), Object.assign({}, opsi, o2 || {})), re);
  await bad('no,nama\nA-001,Orang Lain', {}, /bermasalah/);
  await bad('no,nama,pokok\nB-1,Dua,-5', {}, /bermasalah/);
  await bad('no,nama\nB-1,Dua\nb-1,Tiga', {}, /bermasalah/);
  await bad('no,nama,pokok\nB-1,Dua,abc', {}, /bermasalah/);
  await bad('no,nama\nB-1,Dua', { tgl: '2027-02-01' }, /di depan/);
  await bad('no,nama\nB-1,Dua', { oleh: '' }, /petugas/);
  await bad('no,nama,sisaPinjaman\nB-1,Dua,100', { setuju: false }, /Centang/);
  await as.rejects(T.buatBackupBaru(teks, 'salah', tabel, opsi), /sandi salah/);
  // tidak boleh dua kali, dan tidak bila sudah ada transaksi
  const kedua = await T.bukaBackup(r.teks, 'sandi-uji');
  const dat = Object.assign({}, kedua.dS, { anggota: kedua.dA.anggota });
  as.ok(T.rencana(dat, T.uraiTabel('no,nama\nZ-1,Zed'), opsi).galat.some((g) => /sudah pernah diimpor/.test(g)));
  const d2 = clone(d); d2.trx.push({ id: 't', tgl: '2026-12-20', jenis: 'simpan', sub: 'wajib', jumlah: 1, anggotaId: 'a1' });
  as.ok(T.rencana(Object.assign({}, d2), T.uraiTabel('no,nama\nZ-1,Zed'), opsi).galat.some((g) => /dua kali/.test(g)));
  console.log('UJI 2 LOLOS: hasil identik dengan impor.js asli');
})().catch((e) => { console.error(e); process.exit(1); });
