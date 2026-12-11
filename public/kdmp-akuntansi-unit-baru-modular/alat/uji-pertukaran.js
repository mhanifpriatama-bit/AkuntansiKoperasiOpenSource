// Memastikan salinan modul pertukaran di KDMP Akuntansi sama dengan salinan di POS (dan USP, bila ada di cabang ini).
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
  await ujiRestore();
  await ujiSumber();
  await ujiBacaData();
  await ujiSimpanBersyarat();
  console.log('uji pertukaran KDMP Akuntansi lolos');
})();

// Restore harus mengganti seluruh isi database, dan tidak mengubah apa pun bila gagal di tengah jalan.
async function ujiRestore() {
  require('../src/js/namespace.js');
  const KDMP = globalThis.KDMP;
  KDMP.config.aplikasi = { idTeknis: { database: 'uji', backup: 'kdmp-full' } };
  require('../src/js/storage/kv.js');
  require('../src/js/storage/backup.js');
  const { kv, backup } = KDMP.storage;
  let isi = new Map();
  // Tiruan IndexedDB seperlunya: perubahan baru berlaku bila transaksi tidak dibatalkan.
  kv.db = {
    transaction() {
      const draf = new Map(isi);
      let batal = false;
      const t = { abort: () => (batal = true) };
      t.objectStore = () => ({
        transaction: t,
        clear: () => draf.clear(),
        put: (r) => {
          if (r.v === undefined) throw new Error('nilai tidak bisa disimpan');
          draf.set(r.k, r);
        },
      });
      setTimeout(() => {
        if (batal) return t.onabort && t.onabort();
        isi = draf;
        t.oncomplete();
      });
      return t;
    },
  };
  const lama = () => new Map(['meta', 'd_USP', 'snap_USP_1', 'coa'].map((k) => [k, { k, v: 'lama' }]));
  isi = lama();
  await backup.pulihkan({ kv: { meta: 'baru', d_Sembako: 'baru' } });
  as.deepStrictEqual([...isi.keys()].sort(), ['d_Sembako', 'meta'], 'sisa data lama harus terhapus');
  isi = lama();
  await as.rejects(backup.pulihkan({ kv: { meta: 'baru', rusak: undefined } }));
  as.deepStrictEqual(isi, lama(), 'restore gagal tidak boleh mengubah data');
}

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

// Tab yang datanya sudah usang tidak boleh menimpa simpanan tab lain.
async function ujiSimpanBersyarat() {
  const { kv } = globalThis.KDMP.storage;
  const isi = new Map();
  kv.db = {
    transaction() {
      const t = {};
      t.objectStore = () => ({
        get: (k) => {
          const r = {};
          queueMicrotask(() => {
            r.result = isi.get(k);
            r.onsuccess();
          });
          return r;
        },
        put: (x) => isi.set(x.k, x),
      });
      setTimeout(() => t.oncomplete());
      return t;
    },
  };
  as.strictEqual(await kv.setJikaSama('d_USP', undefined, 'tabA'), true);
  as.strictEqual(await kv.setJikaSama('d_USP', undefined, 'tabB'), false);
  as.strictEqual(isi.get('d_USP').v, 'tabA');
  as.strictEqual(await kv.setJikaSama('d_USP', 'tabA', 'tabA2'), true);
  isi.clear();
  as.strictEqual(await kv.setJikaSama('d_USP', 'tabA2', 'x'), false, 'data terhapus tidak boleh ditulis ulang');
}

// Nama berkas, field sumber, dan irisan data per unit.
async function ujiSumber() {
  require('../src/js/namespace.js');
  const KDMP = globalThis.KDMP;
  KDMP.config.aplikasi = { idTeknis: { database: 'uji', backup: 'kdmp-full' } };
  require('../src/js/storage/kv.js');
  require('../src/js/storage/backup.js');
  const { backup } = KDMP.storage;
  as.strictEqual(backup.namaBerkas('', new Date(2026, 11, 8)), 'backup-akuntansi-2026-12-08.json');
  as.strictEqual(backup.namaBerkas('KONSOL', new Date(2027, 0, 2)), 'backup-akuntansi-2027-01-02.json');
  as.strictEqual(backup.namaBerkas('USP', new Date(2026, 11, 8)), 'backup-akuntansi-usp-2026-12-08.json');
  as.strictEqual(backup.namaBerkas('Sembako', new Date(2026, 11, 8)), 'backup-akuntansi-pos-2026-12-08.json');
  as.strictEqual(backup.namaBerkas('Toko2', new Date(2026, 11, 8)), 'backup-akuntansi-toko2-2026-12-08.json');
  as.strictEqual(backup.sumberUnit('USP'), 'akuntansi_usp');
  as.strictEqual(backup.sumberUnit('Sembako'), 'akuntansi_sembako');
  as.strictEqual(backup.sumberUnit('KONSOL'), 'akuntansi_admin');
  as.strictEqual(backup.sumberUnit(null), 'akuntansi_admin');
}
