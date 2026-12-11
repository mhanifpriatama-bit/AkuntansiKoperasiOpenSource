// Uji penyusun bagian database KDMP Akuntansi: node alat/uji-db-akuntansi.js
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
const dasar = path.join(__dirname, '..', 'src');
const urut = [...fs.readFileSync(path.join(dasar, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(namespace|conf|core\/(format|db-akuntansi))/.test(f) || f === 'js/namespace.js');
for (const f of urut) new Function(fs.readFileSync(path.join(dasar, f), 'utf8')).call(globalThis);
const DBS = require(path.join(dasar, 'js', 'core', 'db-skema.js'));
const A = globalThis.KDMP.core.dbAkuntansi;

(async () => {
  const baris = { d: '2027-01-05', no: 'POS-20270105-JUAL', ak: '1.1.1.01 Kas Tunai', db: 100, kr: 0, ket: '', kom: '' };
  const dataPos = { tahun: 2027, bulan: 1, rows: [baris], sub: { pb: [{ k: 'B1' }], pm: [{ k: 'B1', q: 1 }], aset: [], hpp: 'FIFO' },
    imporPos: { B2: { ts: 200, dari: '2027-01-01', sampai: '2027-01-31', dibuat: 'x', namaBerkas: 'jurnal-pos-2027-01.json' }, B1: { ts: 100, dari: '2026-12-01', sampai: '2026-12-31' } } };
  const dataUsp = { tahun: 2027, bulan: 1, rows: [], sub: {}, imporUsp: { U1: { ts: 150, dari: '2027-01-01', sampai: '2027-01-31' } } };
  const p = A.posting({ Sembako: dataPos, USP: dataUsp, Kosong: {} });
  as.deepStrictEqual(p.catatan.map((c) => c.idBatch), ['B1', 'U1', 'B2'], 'urut menurut waktu impor');
  as.deepStrictEqual([p.catatan[1].sumber, p.catatan[1].unit], ['usp', 'USP']);
  as.deepStrictEqual(Object.keys(A.postingDiketahui(p)), ['B1', 'U1', 'B2']);
  as.deepStrictEqual(A.postingDiketahui(null), {});
  const b = A.buku('Sembako', dataPos);
  as.deepStrictEqual([b.unit, b.jurnal.length, b.persediaan.barang.length, b.persediaan.mutasi.length, b.hpp], ['Sembako', 1, 1, 1, 'FIFO']);
  b.jurnal[0].db = 999; as.strictEqual(dataPos.rows[0].db, 100, 'bagian adalah salinan, bukan rujukan');
  as.deepStrictEqual(A.buku('USP', {}).jurnal, []);
  const k = A.koperasi({ identitas: { kop: 'KDMP Uji' }, unit: [{ kode: 'USP', nama: 'Simpan Pinjam' }, { kode: 'Sembako', persediaan: true, metodeHpp: 'FIFO' }], tahun: 2027, bulan: 1 });
  as.deepStrictEqual([k.identitas.kop, k.unit.length, k.unit[1].persediaan, k.periode], ['KDMP Uji', 2, true, { tahun: 2027, bulan: 1 }]);
  const a = A.akun({ coa: [{ kode: '1.1.1.01', nama: 'Kas Tunai', saldoNormal: 'Debit' }], komponenArusKas: ['X'] });
  as.deepStrictEqual([a.coa.length, a.komponenArusKas, a.pemetaan], [1, ['X'], {}]);

  // Seluruh bagian lolos pembungkusan dan pemeriksaan berkas kdmp-db (pemilik Akuntansi, kelas sesuai skema)
  const daftar = A.bagianBerkas({ rev: 5, koperasi: { identitas: {}, unit: [], tahun: 2027, bulan: 1 }, akun: { coa: [] }, unitData: { Sembako: dataPos, USP: dataUsp },
    bukuUnit: { Sembako: dataPos }, bukuAdmin: { rows: [] } });
  as.deepStrictEqual(daftar.map((x) => x.nama), ['koperasi', 'akun', 'posting', 'buku.Sembako', 'buku.admin']);
  const bagian = []; for (const x of daftar) bagian.push(await DBS.bangunBagian(x));
  const berkas = await DBS.bangunBerkas({ app: DBS.APP.akuntansi, perangkat: 'uji', bagian });
  const r = await DBS.periksa(JSON.stringify(berkas), { aksi: 'impor', app: DBS.APP.pos, bagian: ['posting', 'koperasi', 'akun'] });
  as.strictEqual(r.ok, true, JSON.stringify(r.galat));
  const posting = r.berkas.bagian.find((x) => x.nama === 'posting');
  as.deepStrictEqual(Object.keys(A.postingDiketahui(posting.isi)), ['B1', 'U1', 'B2']);
  console.log('uji db Akuntansi lolos');
})().catch((e) => { console.error('GAGAL', e.stack.split('\n').slice(0, 4).join('\n')); process.exit(1); });
