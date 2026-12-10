// Uji anggota ringkas POS: node alat/uji-anggota.js
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
for (const f of ['js/anggota-ringkas.js', 'js/mesin.js']) new Function(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).call(globalThis);
const AR = globalThis.POS.anggotaRingkas;
const DBS = require(path.join(__dirname, '..', 'src', 'js', 'db-skema.js'));
const R = [{ id: 'a1', no: 'A-001', nama: 'Budi', status: 'aktif' }, { id: 'a2', no: 'A-002', nama: 'Sari', status: 'keluar' }, { id: 'a3', no: 'A-003', nama: 'Dewi', status: 'aktif' }];
const S = () => ({ anggotaRingkas: [], pelanggan: [{ id: 'p1', nama: 'Budi S', noAnggota: 'a-001', anggota: false }, { id: 'p2', nama: 'Sari', noAnggota: 'A-002', anggota: true }, { id: 'p3', nama: 'X', noAnggota: 'Z-9' }, { id: 'p4', nama: 'Umum', anggota: false }] });
// saring: hanya empat kolom, id unik, buang data lain (alamat/telepon tidak ikut)
const sr = AR.saring([{ id: 'a1', no: 1, nama: 'B', status: 'aktif', alamat: 'rahasia', telepon: '1' }, { id: 'a1' }, { no: 'x' }]);
as.deepStrictEqual(sr.daftar, [{ id: 'a1', no: '1', nama: 'B', status: 'aktif' }]);
as.strictEqual(sr.galat.length, 2);
as.ok(AR.saring('x').galat.length);
// terapkan: tautan otomatis per nomor, tak peka huruf, status dari rujukan
const s = S(); const h = AR.terapkan(s, R);
as.deepStrictEqual(h, { tertaut: 2, otomatis: 2, belumCocok: 1 });
as.strictEqual(s.pelanggan[0].anggotaId, 'a1'); as.strictEqual(s.pelanggan[0].noAnggota, 'A-001'); as.strictEqual(s.pelanggan[0].anggota, true);
as.strictEqual(AR.status(s, s.pelanggan[1]), false, 'anggota keluar bukan anggota');
as.strictEqual(AR.status(s, s.pelanggan[2]), false); as.strictEqual(AR.status(s, s.pelanggan[3]), false); as.strictEqual(AR.status(s, null), false);
// ulang = idempoten; status berubah di USP ikut berubah
as.deepStrictEqual(AR.terapkan(s, R), { tertaut: 2, otomatis: 0, belumCocok: 1 });
AR.terapkan(s, R.map((r) => (r.id === 'a2' ? { ...r, status: 'aktif' } : r)));
as.strictEqual(AR.status(s, s.pelanggan[1]), true);
// rujukan hilang dari daftar baru: kembali ke tanda lama
AR.terapkan(s, [R[0]]);
as.strictEqual(AR.status(s, s.pelanggan[1]), true, 'tanda anggota terakhir dipakai');
// tautkan manual
const t = S(); AR.terapkan(t, R);
as.strictEqual(AR.tautkan(t, 'p3', 'a3').ok, true); as.strictEqual(AR.status(t, t.pelanggan[2]), true);
as.ok(/sudah ditautkan/.test(AR.tautkan(t, 'p4', 'a3').galat));
as.ok(AR.tautkan(t, 'p4', 'tidak-ada').galat); as.ok(AR.tautkan(t, 'px', 'a1').galat);
as.strictEqual(AR.tautkan(t, 'p3', '').ok, true); as.strictEqual(t.pelanggan[2].anggotaId, undefined);
// mesin memakai status turunan untuk komponen arus kas
const M = globalThis.POS.mesin;
as.ok(M && typeof M.hitung === 'function');
// berkas kdmp-db dari USP lolos DBS.periksa dan bagiannya tersaring
(async () => {
  const b = await DBS.bangunBagian({ nama: 'anggota.ringkas', rev: 3, isi: R });
  const f = await DBS.bangunBerkas({ app: DBS.APP.usp, perangkat: 'dev-1', bagian: [b] });
  const r = await DBS.periksa(JSON.stringify(f), { aksi: 'impor', app: DBS.APP.pos });
  as.ok(r.ok, r.galat.join()); as.deepStrictEqual(AR.saring(r.berkas.bagian[0].isi).daftar, R);
  // dari ujung ke ujung: daftar yang dibuat USP diterima POS dan menaut pelanggan
  const L = require(path.join(__dirname, '..', '..', 'kdmp-usp', 'src', 'layanan.js'));
  const d = L.dataBaru();
  d.anggota.push({ id: 'u1', no: 'A-001', nama: 'Budi', status: 'aktif', alamat: 'x', telepon: 'y' }, { id: 'u2', no: 'A-002', nama: 'Sari', status: 'keluar', alamat: 'x', telepon: 'y' });
  const bag = await DBS.bangunBagian({ nama: 'anggota.ringkas', rev: 1, isi: L.anggotaRingkas(d) });
  const f2 = await DBS.bangunBerkas({ app: DBS.APP.usp, perangkat: 'dev-usp', bagian: [bag] });
  const r2 = await DBS.periksa(JSON.stringify(f2), { aksi: 'impor', app: DBS.APP.pos });
  as.ok(r2.ok);
  const s2 = S(); const sr2 = AR.saring(r2.berkas.bagian[0].isi); as.deepStrictEqual(sr2.galat, []);
  as.deepStrictEqual(AR.terapkan(s2, sr2.daftar), { tertaut: 2, otomatis: 2, belumCocok: 1 });
  as.ok(!JSON.stringify(s2.anggotaRingkas).match(/alamat|telepon/));
  console.log('uji anggota ringkas POS lolos');
})();
