// Uji mesin POS tanpa browser, termasuk lintas-uji dengan validasi KDMP Akuntansi:
//   node alat/uji-mesin.js
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
const muat = (akar, daftar) => daftar.forEach((f) => new Function(fs.readFileSync(path.join(akar, f), 'utf8')).call(globalThis));
const AK = path.join(__dirname, '..', '..', 'kdmp-akuntansi-unit-baru-modular', 'src');
const urut = [...fs.readFileSync(path.join(AK, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(config|core)\//.test(f) || f === 'js/namespace.js');
muat(AK, urut);
muat(path.join(__dirname, '..', 'src'), ['js/anggota-ringkas.js', 'js/mesin.js', 'js/kontrak.js']);
const K = globalThis.KDMP, P = globalThis.POS;

(async () => {
  // --- KDMP Akuntansi: data awal 31 Des 2026 dan template
  const R = (d, no, ak, db, kr, ket) => ({ d, no, ak, db, kr, ket: ket || '', kom: '' });
  const rows = [R('2026-12-31', 'SA-1', '1.1.1.01 Kas Tunai', 15000000, 0), R('2026-12-31', 'SA-1', '1.1.1.02 Kas di Bank BRI', 5000000, 0),
    R('2026-12-31', 'SA-1', '1.1.2.01 Piutang Usaha', 400000, 0), R('2026-12-31', 'SA-1', '1.1.4.02 Persediaan Barang dari Bulog', 3760000, 0),
    R('2026-12-31', 'SA-1', '2.1.3.01 Utang Usaha', 0, 800000), R('2026-12-31', 'SA-1', '3.1.1.01 Simpanan Pokok', 0, 23360000)];
  const barangA = [{ k: 'BRS-5KG', n: 'Beras Premium 5 kg', akun: '1.1.4.02' }, { k: 'GULA-1KG', n: 'Gula 1 kg', akun: '1.1.4.02' }];
  const mutasiA = [{ d: '2026-12-31', no: 'SA', k: 'BRS-5KG', j: 'Saldo Awal', q: 40, h: 62000, ket: '' }, { d: '2026-12-31', no: 'SA2', k: 'BRS-5KG', j: 'Saldo Awal', q: 20, h: 64000, ket: '' }];
  const komponen = K.config.komponenArusKas;
  const tpl = K.core.posKontrak.bangunTemplat({ unit: 'Sembako', tahun: 2027, bulan: 1, rows, barang: barangA, mutasi: mutasiA, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-01-02T08:30:00+07:00', idTemplat: 'T1' });
  const tplJson = JSON.parse(JSON.stringify(tpl));
  as.strictEqual(P.kontrak.periksaTemplat(tplJson), null);

  // --- POS: master dan transaksi
  const S = { tpl: tplJson, barang: tplJson.barang.map((b) => ({ ...b, harga: 70000 })), pelanggan: [{ id: 'p1', nama: 'Bu Sri', anggota: true, saldoAwal: 400000 }, { id: 'p2', nama: 'Umum', anggota: false, saldoAwal: 0 }],
    pemasok: [{ id: 's1', nama: 'Bulog', akun: '2.1.3.01', saldoAwal: 800000 }], tx: [] };
  let n = 0; const T = (o) => S.tx.push({ id: 't' + ++n, urut: n, ...o });
  T({ tgl: '2027-01-05', jenis: 'BELI', pemasok: 's1', faktur: '0123', item: [{ k: 'BRS-5KG', q: 30, h: 66000 }], cara: 'kredit' });
  T({ tgl: '2027-01-05', jenis: 'JUAL', pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 10, harga: 70000 }], tunai: 400000, bank: 100000, kredit: 200000 });
  T({ tgl: '2027-01-05', jenis: 'JUAL', pelanggan: null, item: [{ k: 'BRS-5KG', q: 20, harga: 70000 }], tunai: 1400000, bank: 0, kredit: 0 });
  T({ tgl: '2027-01-06', jenis: 'RJUAL', ref: 't2', pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 1 }], cara: 'tunai' });
  T({ tgl: '2027-01-07', jenis: 'PELUNASAN', pelanggan: 'p1', tunai: 300000, bank: 0 });
  T({ tgl: '2027-01-08', jenis: 'RBELI', ref: 't1', item: [{ k: 'BRS-5KG', q: 2 }], cara: 'utang' });
  T({ tgl: '2027-01-09', jenis: 'BAYAR', pemasok: 's1', jumlah: 500000, dari: 'bank' });
  T({ tgl: '2027-01-10', jenis: 'SETOR', jumlah: 1000000 });
  T({ tgl: '2027-01-11', jenis: 'OPNAME', item: [{ k: 'BRS-5KG', fisik: 27 }] });
  let H = P.mesin.hitung(S);
  as.deepStrictEqual(H.galat, [], JSON.stringify(H.galat));
  // FIFO: sisa 60 (40@62000,20@64000)+30@66000; jual 10 -> 620000; jual 20 -> 20@62000 = 1240000 (hari yang sama: 30 keluar = 30@62000 = 1860000 total)
  const jual = H.mutasi.find((m) => m.no === 'POS-20270105-JUAL');
  as.strictEqual(jual.q, 30); as.strictEqual(jual.nilai, 40 * 0 + 30 * 62000);
  const rj = H.mutasi.find((m) => m.no === 'POS-20270106-RJUAL'); as.strictEqual(rj.h, 62000);
  const rb = H.mutasi.find((m) => m.no === 'POS-20270108-RBELI-001'); as.strictEqual(rb.lot, 'POS-20270105-BELI-001'); as.strictEqual(rb.nilai, 2 * 66000);
  // Opname: stok sistem sebelum opname = 60+30-30+1-2 = 59, fisik 27 -> keluar 32
  const op = H.mutasi.find((m) => m.no === 'POS-20270111-OPNAME'); as.strictEqual(op.j, 'Keluar'); as.strictEqual(op.q, 32);
  as.strictEqual(H.piutang.p1, 400000 + 200000 - 300000); as.strictEqual(H.utang.s1, 800000 + 1980000 - 2 * 66000 - 500000); // retur pembelian mengurangi utang pemasok

  // Lintas-uji: berkas data POS harus lolos validasi KDMP Akuntansi tanpa galat, dan impor idempoten
  const pos = await P.kontrak.bangunData(S, H, { dari: '2027-01-05', sampai: '2027-01-11', idBatch: 'B1', now: '2027-01-12T07:00:00+07:00' });
  const berkas = JSON.parse(JSON.stringify(pos));
  const ctx = { unit: 'Sembako', rows, barang: barangA, mutasi: mutasiA, impor: {}, templatDikenal: ['T1'], coaAda: (k) => !!K.core.coa.saldoNormal[k], komponen };
  const v = await K.core.posKontrak.validasiData(berkas, ctx);
  as.deepStrictEqual(v.galat, [], JSON.stringify(v.galat));
  as.deepStrictEqual(v.peringatan.filter((w) => w.kode !== 'SALDO'), [], JSON.stringify(v.peringatan));
  // Saldo kontrol harus sama dengan Buku Besar KDMP Akuntansi (selisih pembulatan <= Rp1 sudah ditoleransi; di sini diharapkan nol peringatan)
  as.deepStrictEqual(v.peringatan, [], JSON.stringify(v.peringatan));
  const r1 = K.core.posKontrak.rencanaImpor(berkas, ctx);
  const r2 = K.core.posKontrak.rencanaImpor(berkas, { ...ctx, rows: r1.jurnal, mutasi: r1.mutasi, barang: r1.barang });
  as.strictEqual(r2.jurnal.length, r1.jurnal.length);
  // Arus kas: seluruh kas masuk punya komponen
  const masukTanpaKom = berkas.jurnal.filter((r) => r.ak.startsWith('1.1.1.') && r.db > 0 && !r.kom);
  as.deepStrictEqual(masukTanpaKom.filter((r) => !/Setoran/.test(r.ket)), []);

  // Ganti template bulan baru: saldo per pihak tidak boleh berubah dan harus sama dengan saldo referensi template
  const S2 = JSON.parse(JSON.stringify(S));
  const T2 = (o) => S2.tx.push({ id: 't' + ++n, urut: n, ...o });
  // retur yang mengurangi piutang (penjualan kredit t2); asal dan retur sama-sama di Januari
  T2({ tgl: '2027-01-12', jenis: 'RJUAL', ref: 't2', pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 1 }], cara: 'piutang' });
  const H2 = P.mesin.hitung(S2);
  as.deepStrictEqual(H2.galat, [], JSON.stringify(H2.galat));
  as.strictEqual(H2.piutang.p1, 400000 + 200000 - 300000 - 70000);
  as.strictEqual(H2.piutang.p1, H2.saldoPada()['1.1.2.01'], 'saldo per pelanggan = saldo akun piutang');
  as.strictEqual(H2.utang.s1, H2.saldoPada()['2.1.3.01'], 'saldo per pemasok = saldo akun utang');
  const data2 = JSON.parse(JSON.stringify(await P.kontrak.bangunData(S2, H2, { dari: '2027-01-05', sampai: '2027-01-31', idBatch: 'B2', now: '2027-02-01T07:00:00+07:00' })));
  const r3 = K.core.posKontrak.rencanaImpor(data2, ctx);
  const tplFeb = JSON.parse(JSON.stringify(K.core.posKontrak.bangunTemplat({ unit: 'Sembako', tahun: 2027, bulan: 2, rows: r3.jurnal, barang: r3.barang, mutasi: r3.mutasi, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-02-01T08:00:00+07:00', idTemplat: 'T2' })));
  // transaksi Februari yang sudah dicatat sebelum template dimuat harus tetap ada dan terhitung sekali
  T2({ tgl: '2027-02-01', jenis: 'PELUNASAN', pelanggan: 'p1', tunai: 50000, bank: 0 });
  const sebelum = P.mesin.hitung(S2);
  const rencana = P.mesin.rencanaGantiTemplat(S2, tplFeb);
  as.strictEqual(rencana.ok, true, rencana.galat);
  as.strictEqual(rencana.dibuang, S2.tx.length - 1);
  as.strictEqual(S2.tpl.idTemplat, 'T1', 'rencana tidak boleh mengubah data');
  as.strictEqual(S2.pelanggan[0].saldoAwal, 400000, 'rencana tidak boleh mengubah data');
  as.strictEqual(P.mesin.gantiTemplat(S2, tplFeb).ok, true);
  const sesudah = P.mesin.hitung(S2);
  as.deepStrictEqual(sesudah.galat, [], JSON.stringify(sesudah.galat));
  as.strictEqual(S2.tx.length, 1);
  as.deepStrictEqual(sesudah.piutang, sebelum.piutang);
  as.deepStrictEqual(sesudah.utang, sebelum.utang);
  as.strictEqual(S2.pelanggan[0].saldoAwal, tplFeb.saldoReferensi['1.1.2.01']);
  as.strictEqual(S2.pemasok[0].saldoAwal, tplFeb.saldoReferensi['2.1.3.01']);
  // Memuat template yang sama lagi tidak menggeser saldo
  const salinan = JSON.stringify(S2);
  as.strictEqual(P.mesin.gantiTemplat(S2, tplFeb).dibuang, 0);
  as.strictEqual(JSON.stringify(S2), salinan);
  as.deepStrictEqual(rencana.peringatan, [], JSON.stringify(rencana.peringatan));

  // Catatan pengiriman ke Akuntansi: tanggal di dalam rentang yang pernah diunduh dianggap sudah dikirim
  as.strictEqual(P.mesin.sudahDikirim({}, '2027-01-05'), null);
  as.strictEqual(P.mesin.sudahDikirim({ kirim: [{ dari: '2027-01-01', sampai: '2027-01-31' }] }, '2027-01-31').dari, '2027-01-01');
  as.strictEqual(P.mesin.sudahDikirim({ kirim: [{ dari: '2027-01-01', sampai: '2027-01-31' }] }, '2027-02-01'), null);

  // Bagian posting dari backup Akuntansi menandai rentang yang sudah diposting
  const Sk = { kirim: [{ id: 'B1', dari: '2027-01-01', sampai: '2027-01-31' }, { id: 'B9', dari: '2027-02-01', sampai: '2027-02-28' }] };
  as.strictEqual(P.mesin.tandaiPosting(Sk, { catatan: [{ idBatch: 'B1', waktu: 1800000000000 }, { idBatch: 'X' }] }), 1);
  as.ok(Sk.kirim[0].diposting && !Sk.kirim[1].diposting);
  as.strictEqual(P.mesin.tandaiPosting(Sk, { catatan: [{ idBatch: 'B1' }] }), 0, 'tidak dihitung dua kali');
  as.strictEqual(P.mesin.tandaiPosting({}, null), 0);

  // Retur sesudah posisi stok atas transaksi sebelum posisi stok: tetap dihitung lewat salinan transaksi asal
  const S3 = JSON.parse(JSON.stringify(S));
  const T3 = (o) => S3.tx.push({ id: 'x' + ++n, urut: n, ...o });
  T3({ tgl: '2027-01-12', jenis: 'RJUAL', ref: 't2', pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 1 }], cara: 'piutang' });
  T3({ tgl: '2027-02-02', jenis: 'RJUAL', ref: 't2', pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 2 }], cara: 'piutang' });
  T3({ tgl: '2027-02-02', jenis: 'RBELI', ref: 't1', item: [{ k: 'BRS-5KG', q: 3 }], cara: 'utang' });
  const lama3 = P.mesin.hitung(S3);
  as.deepStrictEqual(lama3.galat, [], JSON.stringify(lama3.galat));
  as.strictEqual(P.mesin.gantiTemplat(S3, tplFeb).ok, true);
  as.strictEqual(S3.tx.length, 2);
  const baru3 = P.mesin.hitung(S3);
  as.deepStrictEqual(baru3.galat, [], JSON.stringify(baru3.galat));
  as.deepStrictEqual(baru3.piutang, lama3.piutang);
  as.deepStrictEqual(baru3.utang, lama3.utang);
  as.strictEqual(baru3.stok['BRS-5KG'].q, lama3.stok['BRS-5KG'].q);
  const feb = (h) => ({ jurnal: h.jurnal.filter((r) => r.d >= '2027-02-01'), mutasi: h.mutasi.filter((r) => r.d >= '2027-02-01') });
  as.deepStrictEqual(feb(baru3), feb(lama3), 'jurnal dan mutasi retur tidak boleh berubah karena ganti template');
  as.strictEqual(baru3.mutasi.find((m) => m.no === 'POS-20270202-RBELI-001').lot, 'POS-20270105-BELI-001');
  // Berkas data Februari berisi retur itu diterima KDMP Akuntansi
  const data3 = JSON.parse(JSON.stringify(await P.kontrak.bangunData(S3, baru3, { dari: '2027-02-02', sampai: '2027-02-02', idBatch: 'B3', now: '2027-02-03T07:00:00+07:00' })));
  const v3 = await K.core.posKontrak.validasiData(data3, { ...ctx, rows: r3.jurnal, barang: r3.barang, mutasi: r3.mutasi, templatDikenal: ['T2'] });
  as.deepStrictEqual(v3.galat, [], JSON.stringify(v3.galat));
  as.deepStrictEqual(v3.peringatan, [], JSON.stringify(v3.peringatan));

  // Retur lintas bulan yang bertanggal sebelum transaksi asalnya (data lama): ditolak tanpa mengubah data
  const S4 = JSON.parse(JSON.stringify(S));
  S4.tx.push({ id: 'y1', urut: 998, tgl: '2027-02-03', jenis: 'BELI', pemasok: 's1', faktur: '9', item: [{ k: 'BRS-5KG', q: 1, h: 66000 }], cara: 'tunai' });
  S4.tx.push({ id: 'y2', urut: 999, tgl: '2027-01-30', jenis: 'RBELI', ref: 'y1', item: [{ k: 'BRS-5KG', q: 1 }], cara: 'tunai' });
  const asli = JSON.stringify(S4);
  const tolakan = P.mesin.gantiTemplat(S4, tplFeb);
  as.strictEqual(tolakan.ok, false);
  as.ok(tolakan.galat.includes('30/01/2027'), tolakan.galat);
  as.strictEqual(JSON.stringify(S4), asli);

  // Template lebih lama daripada saldo awal yang sudah digeser: ditolak
  const mundur = P.mesin.gantiTemplat(S3, tplJson);
  as.strictEqual(mundur.ok, false);
  as.ok(mundur.galat.includes('lebih lama'), mundur.galat);
  as.strictEqual(S3.tpl.idTemplat, 'T2');

  // Total per pihak berbeda dari KDMP Akuntansi (mis. saldo awal basi dari versi lama): diperingatkan
  const S5 = JSON.parse(JSON.stringify(S2));
  S5.pelanggan[0].saldoAwal += 1000;
  S5.pemasok[0].saldoAwal -= 1000;
  const awas = P.mesin.rencanaGantiTemplat(S5, tplFeb).peringatan;
  as.strictEqual(awas.length, 2, JSON.stringify(awas));
  as.ok(/piutang/.test(awas[0]) && /utang/.test(awas[1]), JSON.stringify(awas));

  // Tanggal transaksi baru: tidak boleh di dalam saldo template, retur tidak boleh sebelum asalnya
  as.ok(P.mesin.cekTanggal(S3, { tgl: '2027-01-31', jenis: 'SETOR' }).includes('31/01/2027'));
  as.strictEqual(P.mesin.cekTanggal(S3, { tgl: '2027-02-01', jenis: 'SETOR' }), '');
  as.ok(P.mesin.cekTanggal(S4, { tgl: '2027-02-02', jenis: 'RBELI', ref: 'y1' }).includes('sebelum tanggal transaksi asal'));
  as.strictEqual(P.mesin.cekTanggal(S4, { tgl: '2027-02-03', jenis: 'RBELI', ref: 'y1' }), '');
  as.strictEqual(P.mesin.cekTanggal({ tpl: null, tx: [] }, { tgl: '2027-01-01' }), '');

  // Retur: barang yang sama dengan dua harga dipisah per harga; mengisi satu baris tidak mencatat dua kali
  const S6 = JSON.parse(JSON.stringify(S));
  const T6 = (o) => S6.tx.push({ id: 'r' + ++n, urut: n, ...o });
  T6({ tgl: '2027-01-12', jenis: 'JUAL', pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 2, harga: 70000 }, { k: 'BRS-5KG', q: 3, harga: 65000 }], tunai: 0, bank: 0, kredit: 335000 });
  const idJual = S6.tx[S6.tx.length - 1].id;
  as.deepStrictEqual(P.mesin.barisRetur(S6, idJual), [{ k: 'BRS-5KG', harga: 70000, q: 2, sisa: 2 }, { k: 'BRS-5KG', harga: 65000, q: 3, sisa: 3 }]);
  as.deepStrictEqual(P.mesin.susunRetur(S6, idJual, { 1: 1 }), { ok: true, item: [{ k: 'BRS-5KG', q: 1, harga: 65000 }] });
  as.ok(P.mesin.susunRetur(S6, idJual, { 0: 3 }).galat.includes('melebihi'));
  as.ok(P.mesin.susunRetur(S6, idJual, {}).galat.includes('Isi jumlah'));
  const piutangAwal = P.mesin.hitung(S6).piutang.p1;
  T6({ tgl: '2027-01-12', jenis: 'RJUAL', ref: idJual, pelanggan: 'p1', item: P.mesin.susunRetur(S6, idJual, { 1: 1 }).item, cara: 'piutang' });
  const H6 = P.mesin.hitung(S6);
  as.deepStrictEqual(H6.galat, [], JSON.stringify(H6.galat));
  as.strictEqual(H6.piutang.p1, piutangAwal - 65000, 'retur dinilai pada harga baris yang dipilih');
  as.strictEqual(H6.piutang.p1, H6.saldoPada()['1.1.2.01']);
  as.strictEqual(H6.mutasi.find((m) => m.no === 'POS-20270112-RJUAL').q, 1);
  as.deepStrictEqual(P.mesin.barisRetur(S6, idJual).map((b) => b.sisa), [2, 2]);
  // Retur lama tanpa harga dihitung pada baris pertama; sisa tidak pernah melebihi sisa barang itu
  T6({ tgl: '2027-01-12', jenis: 'RJUAL', ref: idJual, pelanggan: 'p1', item: [{ k: 'BRS-5KG', q: 3 }], cara: 'piutang' });
  as.deepStrictEqual(P.mesin.barisRetur(S6, idJual).map((b) => b.sisa), [0, 1]);
  // Pembelian: satu baris per barang walaupun tercatat dua baris
  T6({ tgl: '2027-01-13', jenis: 'BELI', pemasok: 's1', faktur: '77', item: [{ k: 'BRS-5KG', q: 2, h: 66000 }, { k: 'BRS-5KG', q: 3, h: 67000 }], cara: 'kredit' });
  const idBeli = S6.tx[S6.tx.length - 1].id;
  as.deepStrictEqual(P.mesin.barisRetur(S6, idBeli), [{ k: 'BRS-5KG', q: 5, sisa: 5 }]);
  as.deepStrictEqual(P.mesin.susunRetur(S6, idBeli, { 0: 4 }), { ok: true, item: [{ k: 'BRS-5KG', q: 4 }] });

  // Penolakan: stok minus dan penjualan yang tidak seimbang pembayarannya
  T({ tgl: '2027-01-12', jenis: 'JUAL', pelanggan: null, item: [{ k: 'BRS-5KG', q: 999, harga: 70000 }], tunai: 69930000, bank: 0, kredit: 0 });
  as.ok(P.mesin.hitung(S).galat.some((g) => /Stok minus/.test(g)));
  S.tx.pop(); T({ tgl: '2027-01-12', jenis: 'JUAL', pelanggan: null, item: [{ k: 'BRS-5KG', q: 1, harga: 70000 }], tunai: 1, bank: 0, kredit: 0 });
  as.ok(P.mesin.hitung(S).galat.some((g) => /tidak sama dengan total/.test(g)));
  // --- id unik antar perangkat
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const ids = new Set(Array.from({ length: 2000 }, () => P.mesin.idUnik()));
  as.strictEqual(ids.size, 2000, 'id harus unik');
  [...ids].slice(0, 20).forEach((i) => as.ok(UUID.test(i), 'format UUID v4: ' + i));
  const tanpaUuid = { getRandomValues: (b) => globalThis.crypto.getRandomValues(b) };
  as.ok(UUID.test(P.mesin.idUnik(tanpaUuid)), 'cadangan tanpa randomUUID tetap UUID v4');
  // transaksi ber-id UUID: rujukan retur, FIFO, dan urutan tidak bergantung pada bentuk id lama
  const U2 = (() => { const s = JSON.parse(JSON.stringify({ tpl: S.tpl, barang: S.barang, pelanggan: S.pelanggan, pemasok: S.pemasok, tx: [] })); return s; })();
  const idB = P.mesin.idUnik(), idJ = P.mesin.idUnik(), idR = P.mesin.idUnik();
  U2.tx.push({ id: idB, urut: 1, tgl: '2027-01-05', jenis: 'BELI', pemasok: 's1', faktur: 'X1', item: [{ k: 'BRS-5KG', q: 30, h: 66000 }], cara: 'kredit' });
  U2.tx.push({ id: idJ, urut: 2, tgl: '2027-01-05', jenis: 'JUAL', pelanggan: null, item: [{ k: 'BRS-5KG', q: 10, harga: 70000 }], tunai: 700000, bank: 0, kredit: 0 });
  U2.tx.push({ id: idR, urut: 3, tgl: '2027-01-06', jenis: 'RJUAL', ref: idJ, pelanggan: null, item: [{ k: 'BRS-5KG', q: 1 }], cara: 'tunai' });
  const HU = P.mesin.hitung(U2);
  as.deepStrictEqual(HU.galat, [], JSON.stringify(HU.galat));
  // dua perangkat dengan `urut` sama pada tanggal sama: hasil tidak bergantung urutan larik
  const A1 = { id: 'aaa', urut: 1, tgl: '2027-01-12', jenis: 'SETOR', jumlah: 100 }, B1 = { id: 'bbb', urut: 1, tgl: '2027-01-12', jenis: 'SETOR', jumlah: 200 };
  const J = (tx) => JSON.stringify(P.mesin.hitung({ ...U2, tx: [...U2.tx, ...tx] }).jurnal);
  as.strictEqual(J([A1, B1]), J([B1, A1]), 'urutan harus pasti walau urut sama');
  // --- penanda dibatalkan: transaksi tersimpan tetapi diabaikan semua hitungan
  const V = (tx) => ({ ...U2, tx });
  const batal = { alasan: 'salah catat', waktu: '2027-01-07T00:00:00.000Z' };
  const tanpaRetur = U2.tx.filter((t) => t.id !== idR), returBatal = U2.tx.map((t) => (t.id === idR ? { ...t, dibatalkan: batal } : t));
  as.strictEqual(JSON.stringify(P.mesin.hitung(V(returBatal)).jurnal), JSON.stringify(P.mesin.hitung(V(tanpaRetur)).jurnal), 'retur dibatalkan = tidak ada');
  as.strictEqual(P.mesin.barisRetur(V(returBatal), idJ)[0].sisa, 10, 'retur dibatalkan tidak mengurangi sisa retur');
  const jualBatal = tanpaRetur.map((t) => (t.id === idJ ? { ...t, dibatalkan: batal } : t));
  as.deepStrictEqual(P.mesin.barisRetur(V(jualBatal), idJ), [], 'transaksi dibatalkan tidak bisa diretur');
  as.deepStrictEqual(P.mesin.hitung(V(jualBatal)).galat, []);
  as.strictEqual(JSON.stringify(P.mesin.hitung(V(jualBatal)).stok['BRS-5KG']), JSON.stringify(P.mesin.hitung(V(tanpaRetur.filter((t) => t.id !== idJ))).stok['BRS-5KG']), 'stok kembali');
  as.ok(P.mesin.aktif({}) && !P.mesin.aktif({ dibatalkan: batal }));
  console.log('uji mesin POS lolos');
})().catch((e) => { console.error('GAGAL', e); process.exit(1); });
