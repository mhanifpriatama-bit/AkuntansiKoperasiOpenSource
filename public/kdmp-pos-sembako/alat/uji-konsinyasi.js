// Uji konsinyasi (barang titipan) di mesin POS, termasuk lintas-uji dengan validasi dan impor KDMP Akuntansi:
//   node alat/uji-konsinyasi.js          Rancangan: docs/rancangan-konsinyasi-pos.md
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
const muat = (akar, daftar) => daftar.forEach((f) => new Function(fs.readFileSync(path.join(akar, f), 'utf8')).call(globalThis));
const AK = path.join(__dirname, '..', '..', 'kdmp-akuntansi-unit-baru-modular', 'src');
const urut = [...fs.readFileSync(path.join(AK, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(config|core)\//.test(f) || f === 'js/namespace.js');
muat(AK, urut);
muat(path.join(__dirname, '..', 'src'), ['js/anggota-ringkas.js', 'js/mesin.js', 'js/kontrak.js']);
const K = globalThis.KDMP, P = globalThis.POS;

(async () => {
  const R = (d, no, ak, db, kr) => ({ d, no, ak, db, kr, ket: '', kom: '' });
  const rows = [R('2026-12-31', 'SA-1', '1.1.1.01 Kas Tunai', 15000000, 0), R('2026-12-31', 'SA-1', '1.1.1.02 Kas di Bank BRI', 5000000, 0),
    R('2026-12-31', 'SA-1', '1.1.4.02 Persediaan Barang dari Bulog', 3720000, 0), R('2026-12-31', 'SA-1', '3.1.1.01 Simpanan Pokok', 0, 23720000)];
  const barangA = [{ k: 'BRS-5KG', n: 'Beras Premium 5 kg', akun: '1.1.4.02' }];
  const mutasiA = [{ d: '2026-12-31', no: 'SA', k: 'BRS-5KG', j: 'Saldo Awal', q: 60, h: 62000, ket: '' }];
  const komponen = K.config.komponenArusKas;
  const tpl = JSON.parse(JSON.stringify(K.core.posKontrak.bangunTemplat({ unit: 'Sembako', tahun: 2027, bulan: 1, rows, barang: barangA, mutasi: mutasiA, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-01-02T08:30:00+07:00', idTemplat: 'T1' })));
  as.strictEqual(tpl.pemetaan.utangPenitip, '2.1.3.06');
  as.strictEqual(tpl.pemetaan.komisi, '4.1.1.02');
  as.ok(tpl.coa.some((a) => a[0] === '2.1.3.06') && tpl.coa.some((a) => a[0] === '4.1.1.02'), 'template memuat akun penitip dan komisi');
  as.strictEqual(P.kontrak.periksaTemplat(tpl), null);

  const baru = () => ({ tpl, barang: [...tpl.barang.map((b) => ({ ...b, harga: 70000 })), { k: 'KRP-001', n: 'Keripik titipan', titipan: true, penitip: 'pt1', setor: 8000, harga: 10000 }],
    pelanggan: [{ id: 'p2', nama: 'Umum', anggota: false, saldoAwal: 0 }], pemasok: [], penitip: [{ id: 'pt1', nama: 'Bu Ani', saldoAwal: 0 }], tx: [] });
  const S = baru();
  let n = 0; const T = (o, X = S) => X.tx.push({ id: 't' + ++n, urut: n, ...o });
  T({ tgl: '2027-01-05', jenis: 'TITIP', penitip: 'pt1', item: [{ k: 'KRP-001', q: 20 }] });
  T({ tgl: '2027-01-06', jenis: 'JUAL', pelanggan: null, item: [{ k: 'KRP-001', q: 5, harga: 10000 }, { k: 'BRS-5KG', q: 1, harga: 70000 }], tunai: 120000, bank: 0, kredit: 0 });
  const idJ = 't2';
  T({ tgl: '2027-01-07', jenis: 'RJUAL', ref: idJ, pelanggan: null, item: [{ k: 'KRP-001', q: 1 }], cara: 'tunai' });
  T({ tgl: '2027-01-08', jenis: 'RTITIP', penitip: 'pt1', item: [{ k: 'KRP-001', q: 4 }] });
  T({ tgl: '2027-01-09', jenis: 'OPNAME', item: [{ k: 'KRP-001', fisik: 10 }] });
  T({ tgl: '2027-01-10', jenis: 'BAYAR_TITIP', penitip: 'pt1', jumlah: 30000, dari: 'bank' });
  const H = P.mesin.hitung(S);
  as.deepStrictEqual(H.galat, [], JSON.stringify(H.galat));
  const bukti = (no) => H.jurnal.filter((r) => r.no === no).map((r) => [r.ak.split(' ')[0], r.db, r.kr]);
  // Terima titipan dan retur ke penitip: tanpa jurnal
  as.ok(!H.jurnal.some((r) => r.d === '2027-01-05' || r.d === '2027-01-08'), 'terima dan kembalikan titipan tidak berjurnal');
  // Jual: Kas 120.000 = penjualan beras 70.000 + utang penitip 40.000 + komisi 10.000; HPP hanya beras (62.000)
  as.deepStrictEqual(bukti('POS-20270106-JUAL'), [['1.1.1.01', 120000, 0], ['4.1.1.01', 0, 70000], ['2.1.3.06', 0, 40000], ['4.1.1.02', 0, 10000], ['5.1.1.01', 62000, 0], ['1.1.4.02', 0, 62000]]);
  // Retur pembeli: utang 8.000 dan komisi 2.000 dibalik
  as.deepStrictEqual(bukti('POS-20270107-RJUAL'), [['2.1.3.06', 8000, 0], ['4.1.1.02', 2000, 0], ['1.1.1.01', 0, 10000]]);
  // Opname: sistem 5 + ... stok sebelum opname = 20-5+1-4 = 12; fisik 10; kurang 2 x setor 8.000 = 16.000 ditanggung koperasi
  const op = S.tx.find((t) => t.jenis === 'OPNAME').item[0];
  as.strictEqual(op._sistem, 12); as.strictEqual(op._selisih, -2);
  as.deepStrictEqual(bukti('POS-20270109-OPTITIP'), [['6.1.9.12', 16000, 0], ['2.1.3.06', 0, 16000]]);
  as.deepStrictEqual(bukti('POS-20270110-BAYARTITIP'), [['2.1.3.06', 30000, 0], ['1.1.1.02', 0, 30000]]);
  // Saldo: utang = 40.000 - 8.000 + 16.000 - 30.000 = 18.000; stok titipan 10; komisi 10.000 - 2.000
  as.strictEqual(H.utangPenitip.pt1, 18000);
  as.strictEqual(H.stokTitipan['KRP-001'], 10);
  as.strictEqual(H.komisiPenitip.pt1, 8000);
  as.strictEqual(H.saldoPada('2027-01-31')['2.1.3.06'], 18000, 'Buku Besar utang penitip = saldo penitip POS');
  // Barang titipan di luar FIFO dan persediaan: tidak ada mutasi stok KRP-001, dan bukan barang baru
  as.ok(!H.mutasi.some((m) => m.k === 'KRP-001'));
  as.ok(!H.stok['KRP-001']);
  as.deepStrictEqual(P.kontrak.barangBaru(S), []);
  // Seimbang per No Bukti sudah diperiksa mesin (galat kosong)

  // Harga setor di baris transaksi menang atas master yang berubah kemudian
  const S2 = baru(); n = 0;
  T({ tgl: '2027-01-05', jenis: 'TITIP', penitip: 'pt1', item: [{ k: 'KRP-001', q: 10 }] }, S2);
  T({ tgl: '2027-01-06', jenis: 'JUAL', pelanggan: null, item: [{ k: 'KRP-001', q: 2, harga: 10000, setor: 8000 }], tunai: 20000, bank: 0, kredit: 0 }, S2);
  S2.barang.find((b) => b.k === 'KRP-001').setor = 9000;
  as.strictEqual(P.mesin.hitung(S2).utangPenitip.pt1, 16000, 'harga setor transaksi dipakai, bukan master yang baru');

  // Penolakan
  const galatDari = (X) => P.mesin.hitung(X).galat.join(' | ');
  const S3 = baru(); n = 0;
  T({ tgl: '2027-01-05', jenis: 'TITIP', penitip: 'pt1', item: [{ k: 'KRP-001', q: 10 }] }, S3);
  T({ tgl: '2027-01-06', jenis: 'JUAL', pelanggan: null, item: [{ k: 'KRP-001', q: 1, harga: 7000 }], tunai: 7000, bank: 0, kredit: 0 }, S3);
  as.match(galatDari(S3), /di bawah harga setor/);
  const S4 = baru(); n = 0;
  T({ tgl: '2027-01-05', jenis: 'TITIP', penitip: 'pt1', item: [{ k: 'KRP-001', q: 2 }] }, S4);
  T({ tgl: '2027-01-06', jenis: 'JUAL', pelanggan: null, item: [{ k: 'KRP-001', q: 3, harga: 10000 }], tunai: 30000, bank: 0, kredit: 0 }, S4);
  as.match(galatDari(S4), /Stok titipan minus/);
  const S5 = baru(); n = 0;
  T({ tgl: '2027-01-05', jenis: 'BAYAR_TITIP', penitip: 'pt1', jumlah: 1, dari: 'tunai' }, S5);
  as.match(galatDari(S5), /melebihi utang/);
  const S6 = baru(); S6.barang.find((b) => b.k === 'KRP-001').setor = 0; S6.barang.find((b) => b.k === 'KRP-001').penitip = '';
  as.match(galatDari(S6), /harga setor belum diisi/); as.match(galatDari(S6), /penitip belum dipilih/);
  const S7 = baru(); n = 0; S7.tpl = { ...tpl, pemetaan: { ...tpl.pemetaan, utangPenitip: undefined, komisi: undefined } };
  T({ tgl: '2027-01-05', jenis: 'TITIP', penitip: 'pt1', item: [{ k: 'KRP-001', q: 2 }] }, S7);
  as.match(galatDari(S7), /Template belum memuat akun/);
  const S8 = baru(); n = 0;
  T({ tgl: '2027-01-05', jenis: 'BELI', pemasok: 's1', faktur: 'x', item: [{ k: 'KRP-001', q: 1, h: 5000 }], cara: 'tunai' }, S8);
  as.match(galatDari(S8), /barang titipan/);
  // Tanpa barang titipan, hasil sama seperti sebelum fitur ini: tidak ada akun penitip
  const S9 = baru(); n = 0;
  T({ tgl: '2027-01-06', jenis: 'JUAL', pelanggan: null, item: [{ k: 'BRS-5KG', q: 1, harga: 70000 }], tunai: 70000, bank: 0, kredit: 0 }, S9);
  const h9 = P.mesin.hitung(S9);
  as.deepStrictEqual(h9.galat, []);
  as.ok(!h9.jurnal.some((r) => /^2\.1\.3\.06|^4\.1\.1\.02/.test(r.ak)));

  // Lintas-uji: berkas POS memuat konsinyasi harus lolos validasi KDMP Akuntansi dan impornya idempoten
  const pos = JSON.parse(JSON.stringify(await P.kontrak.bangunData(S, H, { dari: '2027-01-05', sampai: '2027-01-31', idBatch: 'K1', now: '2027-02-01T07:00:00+07:00' })));
  const ctx = { unit: 'Sembako', rows, barang: barangA, mutasi: mutasiA, impor: {}, templatDikenal: ['T1'], coaAda: (k) => !!K.core.coa.saldoNormal[k], komponen };
  const v = await K.core.posKontrak.validasiData(pos, ctx);
  as.deepStrictEqual(v.galat, [], JSON.stringify(v.galat));
  as.deepStrictEqual(v.peringatan, [], JSON.stringify(v.peringatan));
  const r1 = K.core.posKontrak.rencanaImpor(pos, ctx);
  const r2 = K.core.posKontrak.rencanaImpor(pos, { ...ctx, rows: r1.jurnal, mutasi: r1.mutasi, barang: r1.barang, impor: r1.impor || {} });
  as.strictEqual(JSON.stringify(r2.jurnal), JSON.stringify(r1.jurnal), 'impor idempoten');
  console.log('uji konsinyasi POS lolos');
})().catch((e) => { console.error('GAGAL', e); process.exit(1); });
