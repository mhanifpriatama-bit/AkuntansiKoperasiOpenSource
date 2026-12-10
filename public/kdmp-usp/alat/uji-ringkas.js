// Uji daftar anggota ringkas untuk POS: node alat/uji-ringkas.js
const as = require('assert');
const path = require('path');
const L = require('../src/layanan.js');
const S = require('../src/db-skema.js');
(async () => {
  const d = L.dataBaru();
  d.anggota.push({ id: 'b', no: 'A-002', nama: 'Sari', status: 'keluar', alamat: 'Jl. Rahasia 1', telepon: '0812' });
  d.anggota.push({ id: 'a', no: 'A-001', nama: 'Budi', status: 'aktif', alamat: 'Jl. X', telepon: '0813', tglMasuk: '2026-01-01' });
  const r = L.anggotaRingkas(d);
  as.deepStrictEqual(r, [{ id: 'a', no: 'A-001', nama: 'Budi', status: 'aktif' }, { id: 'b', no: 'A-002', nama: 'Sari', status: 'keluar' }]);
  as.ok(!JSON.stringify(r).match(/Rahasia|0812|0813|alamat|telepon/), 'data pribadi tidak ikut');
  const b = await S.bangunBagian({ nama: 'anggota.ringkas', rev: 5, isi: r });
  const f = await S.bangunBerkas({ app: S.APP.usp, perangkat: 'dev-usp', bagian: [b] });
  const p = await S.periksa(JSON.stringify(f), { aksi: 'impor', app: S.APP.pos });
  as.ok(p.ok, p.galat.join());
  const sendiri = await S.periksa(JSON.stringify(f), { aksi: 'impor', app: S.APP.usp });
  as.ok(!sendiri.ok, 'USP tidak mengimpor berkasnya sendiri');
  console.log('uji anggota ringkas USP lolos');
})().catch((e) => { console.error('GAGAL', e); process.exit(1); });
