// Memastikan salinan modul pertukaran di akuntansiApp sama dengan salinan di POS (dan USP, bila ada di cabang ini).
const fs = require('fs'), path = require('path'), as = require('assert');
const akar = path.join(__dirname, '..', '..');
const ini = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'core', 'pertukaran.js'), 'utf8');
for (const p of ['kdmp-pos-sembako/src/js/pertukaran.js', 'kdmp-usp/src/pertukaran.js']) {
  const f = path.join(akar, p);
  if (fs.existsSync(f)) as.strictEqual(fs.readFileSync(f, 'utf8'), ini, 'salinan modul pertukaran berbeda: ' + p);
}
const PERT = require('../src/js/core/pertukaran.js');
(async () => {
  const b = await PERT.bangun({ app: PERT.APP.akuntansi, rev: 1, milik: { kv: { meta: {} }, template: { pos: { unit: 'Sembako' } } } });
  const teks = JSON.stringify(b);
  as.ok((await PERT.periksa(teks, { aksi: 'restore', app: PERT.APP.akuntansi })).ok, 'restore backup sendiri');
  as.ok(!(await PERT.periksa(teks, { aksi: 'impor', app: PERT.APP.akuntansi })).ok, 'impor backup sendiri harus ditolak');
  as.ok(!(await PERT.periksa(teks, { aksi: 'restore', app: PERT.APP.pos })).ok, 'restore backup aplikasi lain harus ditolak');
  as.ok((await PERT.periksa(teks, { aksi: 'impor', app: PERT.APP.pos, bagian: ['template'] })).ok, 'POS mengambil bagian template');
  as.ok(!(await PERT.periksa(teks.replace('Sembako', 'Lain'), { aksi: 'impor', app: PERT.APP.pos })).ok, 'checksum harus menolak berkas yang diubah');
  await ujiBacaData();
  console.log('uji pertukaran akuntansiApp lolos');
})();

// Data yang belum ada boleh kosong; data yang ada tetapi rusak tidak boleh dianggap kosong.
async function ujiBacaData() {
  require('../src/js/namespace.js');
  const KDMP = globalThis.KDMP;
  KDMP.config.aplikasi = { idTeknis: { database: 'uji' } };
  require('../src/js/storage/kv.js');
  const { kv } = KDMP.storage;
  const rusak = () => {
    throw new Error('dekripsi gagal');
  };
  kv.get = async () => undefined;
  as.strictEqual(await kv.bacaTerbuka('d_USP', rusak), null);
  kv.get = async () => 'isi';
  as.strictEqual(await kv.bacaTerbuka('d_USP', (v) => v), 'isi');
  await as.rejects(kv.bacaTerbuka('d_USP', rusak), /tidak bisa dibaca/);
  kv.get = async () => '';
  await as.rejects(kv.bacaTerbuka('d_USP', rusak), /tidak bisa dibaca/);
}
