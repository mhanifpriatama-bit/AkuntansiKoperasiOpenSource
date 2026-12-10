// Uji backup lengkap USP (kdmp-db, bagian sensitif terenkripsi): node alat/uji-backup.js
const as = require('assert'), fs = require('fs'), path = require('path');
globalThis.window = globalThis;
new Function(fs.readFileSync(path.join(__dirname, '..', 'src', 'simpan.js'), 'utf8')).call(globalThis);
const SIMPAN = globalThis.SIMPAN;
const L = require('../src/layanan.js');
const S = require('../src/db-skema.js');
(async () => {
  const d = L.dataBaru();
  d.anggota.push({ id: 'a1', no: 'A-001', nama: 'Budi Rahasia', alamat: 'Jl. Pribadi 9', telepon: '08123', status: 'aktif' });
  d.trx.push({ id: 't1', tgl: '2026-12-01', jenis: 'x', jumlah: 1000 });
  d.rev = 7; d.acuan = { akuntansi: { rev: 3 } }; d.seq.anggota = 1;
  // pemecahan tanpa kehilangan
  const p = L.bagianSensitif(d);
  as.deepStrictEqual(Object.keys(p.anggota), ['anggota']);
  as.ok(!('anggota' in p.simpanpinjam));
  const h = L.susunData(p.anggota, p.simpanpinjam);
  as.ok(h.ok); as.deepStrictEqual(h.data, d);
  as.ok(!L.susunData({}, p.simpanpinjam).ok); as.ok(!L.susunData(p.anggota, { trx: [] }).ok);
  // berkas terenkripsi: tidak ada teks terang, restore ok dengan sandi benar
  const k = await SIMPAN.kunciBaru('sandi-uji');
  const bA = await S.bangunBagian({ nama: 'anggota', rev: 7, terenkripsi: await SIMPAN.enkripsi(k, p.anggota) });
  const bS = await S.bangunBagian({ nama: 'simpanpinjam', rev: 7, terenkripsi: await SIMPAN.enkripsi(k, p.simpanpinjam) });
  const f = await S.bangunBerkas({ app: S.APP.usp, perangkat: 'dev', bagian: [bA, bS] });
  const teks = JSON.stringify(f);
  as.ok(!/Budi|Rahasia|Pribadi|08123|A-001|1000/.test(teks), 'tidak ada data terang di berkas');
  const r = await S.periksa(teks, { aksi: 'restore', app: S.APP.usp, revLokal: { anggota: 2, simpanpinjam: 2 } });
  as.ok(r.ok, r.galat.join()); as.deepStrictEqual(r.peringatan, []);
  const x = await SIMPAN.bukaRekaman(r.berkas.bagian[0].terenkripsi, 'sandi-uji');
  const y = await SIMPAN.dekripsiDengan(x.k, r.berkas.bagian[1].terenkripsi);
  as.deepStrictEqual(L.susunData(x.data, y).data, d, 'restore penuh sama dengan aslinya');
  await as.rejects(SIMPAN.bukaRekaman(r.berkas.bagian[0].terenkripsi, 'salah'), 'sandi salah ditolak');
  // revisi lebih lama dari lokal memberi peringatan
  const lama = await S.periksa(teks, { aksi: 'restore', app: S.APP.usp, revLokal: { anggota: 9, simpanpinjam: 9 } });
  as.strictEqual(lama.peringatan.length, 2);
  // backup aplikasi lain ditolak untuk restore USP
  const asing = await S.bangunBerkas({ app: S.APP.pos, perangkat: 'dev', bagian: [await S.bangunBagian({ nama: 'ringkasan.pos', rev: 1, isi: {} })] });
  as.ok(!(await S.periksa(JSON.stringify(asing), { aksi: 'restore', app: S.APP.usp })).ok);
  // berkas diubah satu huruf: checksum menolak
  const rusak = JSON.parse(teks); rusak.bagian[0].terenkripsi.c = rusak.bagian[0].terenkripsi.c.replace(/^./, (c) => (c === 'A' ? 'B' : 'A'));
  as.ok(!(await S.periksa(JSON.stringify(rusak), { aksi: 'restore', app: S.APP.usp })).ok);
  console.log('uji backup USP lolos');
})().catch((e) => { console.error('GAGAL', e); process.exit(1); });
