// Uji satu bulan data tiruan, tanpa browser: node alat/uji-sebulan.cjs
// Januari 2027: transaksi harian POS (unit Sembako) dan USP dibuat dengan mesin aplikasi masing-masing, diekspor sebagai
// jurnal-pos / jurnal-usp, divalidasi dan diimpor oleh inti KDMP Akuntansi, lalu saldo dicocokkan dengan Buku Besar.
// Februari: template baru dari hasil impor, transaksi lanjut, impor lagi. Data acak memakai benih tetap (hasil selalu sama).
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
const PUB = path.join(__dirname, '..', 'public');
const muat = (akar, daftar) => daftar.forEach((f) => new Function(fs.readFileSync(path.join(akar, f), 'utf8')).call(globalThis));
const AK = path.join(PUB, 'kdmp-akuntansi-unit-baru-modular', 'src');
muat(AK, [...fs.readFileSync(path.join(AK, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(config|core)\//.test(f) || f === 'js/namespace.js'));
muat(path.join(PUB, 'kdmp-pos-sembako', 'src'), ['js/anggota-ringkas.js', 'js/mesin.js', 'js/kontrak.js']);
const K = globalThis.KDMP, P = globalThis.POS, L = require(path.join(PUB, 'kdmp-usp', 'src', 'layanan.js'));
const klon = (x) => JSON.parse(JSON.stringify(x));
const rng = (() => { let a = 20270101; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const acak = (n) => Math.floor(rng() * n), pilih = (a) => a[acak(a.length)], antara = (a, b) => a + acak(b - a + 1);
const tgl = (bln, h) => '2027-' + String(bln).padStart(2, '0') + '-' + String(h).padStart(2, '0');
const hariDi = (bln) => (bln === 1 ? 31 : 28);
const komponen = K.config.komponenArusKas, coaAda = (k) => !!K.core.coa.saldoNormal[k];
const R = (d, no, ak, db, kr) => ({ d, no, ak, db, kr, ket: '', kom: '' });
// Saldo akun menurut jurnal (kode akun -> saldo menurut sisi normalnya)
const buku = (rows) => {
  const s = {};
  rows.forEach((r) => { const k = r.ak.split(' ')[0]; s[k] = (s[k] || 0) + (K.core.coa.saldoNormal[r.ak] === 'Kredit' || K.core.coa.saldoNormal[k] === 'Kredit' ? r.kr - r.db : r.db - r.kr); });
  return s;
};
const seimbang = (rows, nama) => {
  const db = rows.reduce((a, r) => a + r.db, 0), kr = rows.reduce((a, r) => a + r.kr, 0);
  as.strictEqual(Math.round(db), Math.round(kr), nama + ': total debit harus sama dengan kredit');
  return db;
};
const laporan = [];

// ================= USP =================
async function usp() {
  const pem = { kasTunai: '1.1.1.01', bank: '1.1.1.02', kredit: '1.1.2.06', crk: '1.1.3.05', simpananPokok: '3.1.1.01', simpananWajib: '3.1.2.01', simpananSukarela: '2.1.1.03', jasaPinjaman: '4.1.3.02', provisi: '4.1.3.05', denda: '9.1.3.01' };
  const coa = [['1.1.1.01', 'Kas Tunai', 'Debit'], ['1.1.1.02', 'Kas di Bank BRI', 'Debit'], ['1.1.2.06', 'Kredit Anggota', 'Debit'], ['1.1.3.05', 'Dana CRK', 'Kredit'], ['2.1.1.03', 'Utang Simpanan Sukarela', 'Kredit'], ['3.1.1.01', 'Simpanan Pokok', 'Kredit'], ['3.1.2.01', 'Simpanan Wajib', 'Kredit'], ['4.1.3.02', 'Pendapatan Jasa Pinjaman', 'Kredit'], ['4.1.3.05', 'Pendapatan Administrasi', 'Kredit'], ['9.1.3.01', 'Pendapatan Denda', 'Kredit']];
  let rows = [R('2026-12-31', 'SA-1', '1.1.1.01 Kas Tunai', 20000000, 0), R('2026-12-31', 'SA-1', '1.1.1.02 Kas di Bank BRI', 10000000, 0), R('2026-12-31', 'SA-1', '3.1.1.01 Simpanan Pokok', 0, 30000000)];
  const T1 = { idTemplat: 'U1', periode: { tahun: 2027, bulan: 1 }, posisiSaldo: '2026-12-31', coa, pemetaan: pem, saldoReferensi: { '1.1.1.01': 20000000, '1.1.1.02': 10000000, '1.1.2.06': 0, '1.1.3.05': 0, '2.1.1.03': 0, '3.1.1.01': 30000000, '3.1.2.01': 0 } };
  const d = L.dataBaru(); d.template = T1;
  const ok = (r, ket) => { as.ok(r.ok, (ket || '') + ' ' + r.galat); return r; };
  const ang = [];
  for (let i = 1; i <= 12; i++) ang.push(ok(L.tambahAnggota(d, { no: 'KMP-' + String(i).padStart(4, '0'), nama: 'Anggota Uji ' + i, tglMasuk: '2027-01-01' }), 'anggota').anggota);
  const hit = { setor: 0, tarik: 0, ditolak: 0, pinjaman: 0, angsuran: 0, balik: 0 };
  const kasir = 'Rina', akhir = tgl(1, 31);
  const pinj = [];
  for (let h = 1; h <= 31; h++) {
    const t = tgl(1, h);
    for (let n = antara(2, 6); n > 0; n--) {
      const a = pilih(ang), sub = pilih(['pokok', 'wajib', 'wajib', 'sukarela']);
      const r = L.setor(d, { tgl: t, anggotaId: a.id, sub, jumlah: antara(1, 20) * 10000, kasir }, akhir); r.ok ? hit.setor++ : hit.ditolak++;
    }
    if (h % 4 === 0) { const a = pilih(ang); const r = L.tarik(d, { tgl: t, anggotaId: a.id, sub: 'sukarela', jumlah: antara(1, 5) * 10000, kasir }, akhir); r.ok ? hit.tarik++ : hit.ditolak++; }
    if ([2, 5, 8].includes(h)) { // pinjaman 1 juta, 2 bulan, angsuran pertama 25-27 Jan seperti jadwal
      const a = ang[pinj.length], p = ok(L.ajukan(d, { anggotaId: a.id, pokok: 1000000, tenor: 2, metode: 'flat', suku: 0.015, tgl: t, pengaju: 'Budi' }), 'ajukan').pinjaman;
      ok(L.putuskan(d, p.id, 'Hartono', true)); ok(L.cairkan(d, { pinjamanId: p.id, tgl: t, kasir }, akhir)); pinj.push(p); hit.pinjaman++;
    }
    if ([25, 26, 27].includes(h)) { const p = pinj[h - 25]; ok(L.angsur(d, { pinjamanId: p.id, tgl: t, jumlah: 515000, kasir }, akhir), 'angsur'); hit.angsuran++; }
    if (h % 7 === 0) ok(L.setorBank(d, { tgl: t, jumlah: 2000000, kasir }, akhir), 'setorBank');
    if (h % 9 === 0) ok(L.adm(d, { tgl: t, anggotaId: pilih(ang).id, jumlah: 25000, kasir }, akhir), 'adm');
    if (h === 12) { const x = d.trx.filter((q) => q.jenis === 'simpan' && !q.dibatalkan).pop(); ok(L.balik(d, { trxId: x.id, tgl: t, kasir, alasan: 'salah anggota' }, akhir), 'balik'); hit.balik++; }
    ok(L.tutupKas(d, { tgl: t, kasir, saldoFisik: L.kasTunaiSampai(d, t) }, akhir), 'tutup kas ' + t);
  }
  const e = ok(await L.ekspor(d, { dari: tgl(1, 1), sampai: akhir, idBatch: 'UB1', dibuat: '2027-02-01T08:00:00+07:00', oleh: 'Bendahara' }), 'ekspor');
  const data = klon(e.data);
  as.strictEqual(data.kontrol.totalDebit, data.kontrol.totalKredit);
  const ctx = { unit: 'USP', rows, impor: {}, templatDikenal: ['U1'], coaAda, komponen };
  const v = await K.core.uspKontrak.validasiData(data, ctx);
  as.deepStrictEqual(v.galat, [], JSON.stringify(v.galat));
  as.deepStrictEqual(v.peringatan, [], JSON.stringify(v.peringatan)); // termasuk saldo akhir USP = Buku Besar
  const r1 = K.core.uspKontrak.rencanaImpor(data, ctx);
  const r2 = K.core.uspKontrak.rencanaImpor(data, { ...ctx, rows: r1.jurnal });
  as.strictEqual(r2.jurnal.length, r1.jurnal.length, 'impor ulang USP tidak boleh menggandakan baris');
  seimbang(r1.jurnal, 'USP Jan');
  const bb = buku(r1.jurnal);
  as.strictEqual(bb['1.1.1.01'], L.kasTunaiSampai(d, akhir), 'saldo kas tunai Akuntansi = kas tunai USP');
  as.ok(data.jurnal.every((r) => /^USP-\d{8}-/.test(r.no)));
  laporan.push(['USP Januari', 'jurnal ' + data.jurnal.length + ' baris, debit ' + data.kontrol.totalDebit.toLocaleString('id-ID') + ', kas tunai ' + bb['1.1.1.01'].toLocaleString('id-ID') + ', transaksi ' + JSON.stringify(hit)]);
  rows = r1.jurnal;
  // --- Februari: template dari Buku Besar akhir Januari
  const ref = {}; Object.keys(T1.saldoReferensi).forEach((k) => (ref[k] = bb[k] || 0));
  const T2 = { ...T1, idTemplat: 'U2', periode: { tahun: 2027, bulan: 2 }, posisiSaldo: tgl(1, 31), saldoReferensi: ref };
  as.deepStrictEqual(L.periksaTemplat(d, T2, '2027-02-01'), [], 'tidak ada transaksi Januari yang tertinggal');
  d.template = T2;
  as.strictEqual(L.kasTunaiSampai(d, tgl(1, 31)), ref['1.1.1.01']);
  const akhir2 = tgl(2, 28);
  for (let h = 1; h <= 28; h++) {
    const t = tgl(2, h);
    for (let n = antara(1, 4); n > 0; n--) L.setor(d, { tgl: t, anggotaId: pilih(ang).id, sub: pilih(['wajib', 'sukarela']), jumlah: antara(1, 10) * 10000, kasir }, akhir2);
    if (h === 2) ang.forEach((a, i) => { const p = pinj[i]; if (p) ok(L.angsur(d, { pinjamanId: p.id, tgl: t, jumlah: 515000, kasir }, akhir2), 'angsur Feb'); });
    ok(L.tutupKas(d, { tgl: t, kasir, saldoFisik: L.kasTunaiSampai(d, t) }, akhir2));
  }
  const e2 = ok(await L.ekspor(d, { dari: tgl(2, 1), sampai: akhir2, idBatch: 'UB2', dibuat: '2027-03-01T08:00:00+07:00', oleh: 'Bendahara' }), 'ekspor Feb');
  const d2 = klon(e2.data), ctx2 = { ...ctx, rows, templatDikenal: ['U2'] };
  const v2 = await K.core.uspKontrak.validasiData(d2, ctx2);
  as.deepStrictEqual(v2.galat, [], JSON.stringify(v2.galat)); as.deepStrictEqual(v2.peringatan, [], JSON.stringify(v2.peringatan));
  const r3 = K.core.uspKontrak.rencanaImpor(d2, ctx2);
  seimbang(r3.jurnal, 'USP Feb');
  as.strictEqual(r3.jurnal.filter((r) => r.d < '2027-02-01').length, rows.length, 'baris Januari tidak berubah oleh impor Februari');
  as.strictEqual(buku(r3.jurnal)['1.1.1.01'], L.kasTunaiSampai(d, akhir2));
  laporan.push(['USP Februari', 'jurnal ' + d2.jurnal.length + ' baris, kas tunai ' + buku(r3.jurnal)['1.1.1.01'].toLocaleString('id-ID')]);
}

// ================= POS =================
async function pos() {
  const barangA = [{ k: 'BRS-5KG', n: 'Beras 5 kg', akun: '1.1.4.02' }, { k: 'GULA-1KG', n: 'Gula 1 kg', akun: '1.1.4.02' }, { k: 'MINYAK-1L', n: 'Minyak 1 L', akun: '1.1.4.02' }, { k: 'TELUR-1KG', n: 'Telur 1 kg', akun: '1.1.4.02' }];
  const mutasiA = [['BRS-5KG', 40, 62000], ['BRS-5KG', 20, 64000], ['GULA-1KG', 50, 14000], ['MINYAK-1L', 30, 16000], ['TELUR-1KG', 40, 27000]].map(([k, q, h], i) => ({ d: '2026-12-31', no: 'SA' + i, k, j: 'Saldo Awal', q, h, ket: '' }));
  const persediaan = mutasiA.reduce((a, m) => a + m.q * m.h, 0);
  let rows = [R('2026-12-31', 'SA-1', '1.1.1.01 Kas Tunai', 15000000, 0), R('2026-12-31', 'SA-1', '1.1.1.02 Kas di Bank BRI', 5000000, 0), R('2026-12-31', 'SA-1', '1.1.2.01 Piutang Usaha', 400000, 0),
    R('2026-12-31', 'SA-1', '1.1.4.02 Persediaan Barang dari Bulog', persediaan, 0), R('2026-12-31', 'SA-1', '2.1.3.01 Utang Usaha', 0, 800000),
    R('2026-12-31', 'SA-1', '3.1.1.01 Simpanan Pokok', 0, 15000000 + 5000000 + 400000 + persediaan - 800000)];
  let barang = barangA, mutasi = mutasiA;
  const tpl = klon(K.core.posKontrak.bangunTemplat({ idTemplat: 'P1', unit: 'Sembako', tahun: 2027, bulan: 1, rows, barang, mutasi, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-01-01T07:00:00+07:00' }));
  as.strictEqual(P.kontrak.periksaTemplat(tpl), null, JSON.stringify(Object.keys(tpl)));
  const hargaJual = { 'BRS-5KG': 70000, 'GULA-1KG': 16000, 'MINYAK-1L': 19000, 'TELUR-1KG': 30000 }, hargaBeli = { 'BRS-5KG': 66000, 'GULA-1KG': 14500, 'MINYAK-1L': 16500, 'TELUR-1KG': 27500 };
  const S = { tpl, barang: tpl.barang.map((b) => ({ ...b, harga: hargaJual[b.k] })),
    pelanggan: [{ id: 'p1', nama: 'Bu Sri', anggota: true, saldoAwal: 400000 }, ...[2, 3, 4, 5].map((i) => ({ id: 'p' + i, nama: 'Anggota ' + i, anggota: true, saldoAwal: 0 })), { id: 'u', nama: 'Umum', anggota: false, saldoAwal: 0 }],
    pemasok: [{ id: 's1', nama: 'Bulog', akun: '2.1.3.01', saldoAwal: 800000 }, { id: 's2', nama: 'Toko Grosir', akun: '2.1.3.01', saldoAwal: 0 }], tx: [] };
  let n = 0; const T = (o) => { S.tx.push({ id: 't' + ++n, urut: n, ...o }); return 't' + n; };
  const hit = { JUAL: 0, BELI: 0, lain: 0, kredit: 0 }, beli = [];
  const bulan = (bln, dari, sampai) => {
    let H = P.mesin.hitung(S); as.deepStrictEqual(H.galat, [], JSON.stringify(H.galat));
    for (let h = dari; h <= sampai; h++) {
      const t = tgl(bln, h);
      if (h % 3 === 1) { const k = pilih(Object.keys(hargaBeli)), cara = pilih(['kredit', 'tunai']); beli.push(T({ tgl: t, jenis: 'BELI', pemasok: pilih(['s1', 's2']), faktur: 'F' + bln + h, item: [{ k, q: antara(20, 40), h: hargaBeli[k] }], cara })); hit.BELI++; }
      H = P.mesin.hitung(S);
      const sisa = {}; Object.keys(hargaJual).forEach((k) => (sisa[k] = H.stok[k] ? H.stok[k].q : 0));
      for (let i = antara(3, 6); i > 0; i--) {
        const k = pilih(Object.keys(hargaJual)), q = antara(1, 5); if (sisa[k] < q) continue; sisa[k] -= q;
        const total = q * hargaJual[k], p = pilih(['p1', 'p2', 'p3', 'u', 'u', 'u']), mode = p === 'u' ? pilih(['tunai', 'bank']) : pilih(['tunai', 'bank', 'kredit', 'campur']);
        const o = { tgl: t, jenis: 'JUAL', pelanggan: p === 'u' ? null : p, item: [{ k, q, harga: hargaJual[k] }], tunai: 0, bank: 0, kredit: 0 };
        if (mode === 'tunai') o.tunai = total; else if (mode === 'bank') o.bank = total; else if (mode === 'kredit') o.kredit = total; else { o.tunai = Math.floor(total / 2); o.kredit = total - o.tunai; }
        if (o.kredit) hit.kredit++; T(o); hit.JUAL++;
      }
      if (h % 7 === 0) {
        H = P.mesin.hitung(S);
        Object.entries(H.piutang).forEach(([id, v]) => { if (v > 0) { T({ tgl: t, jenis: 'PELUNASAN', pelanggan: id, tunai: Math.min(v, 150000), bank: 0 }); hit.lain++; } });
        Object.entries(H.utang).forEach(([id, v]) => { if (v > 0) { T({ tgl: t, jenis: 'BAYAR', pemasok: id, jumlah: Math.min(v, 300000), dari: pilih(['tunai', 'bank']) }); hit.lain++; } });
        T({ tgl: t, jenis: 'SETOR', jumlah: 1000000 }); hit.lain++;
      }
    }
  };
  bulan(1, 1, 31);
  const awalan = S.tx.length;
  // retur dan opname di ujung bulan
  const jualPertama = S.tx.find((x) => x.jenis === 'JUAL' && x.pelanggan && x.item.length === 1 && x.tunai === x.item[0].q * x.item[0].harga);
  if (jualPertama) { T({ tgl: tgl(1, 31), jenis: 'RJUAL', ref: jualPertama.id, pelanggan: jualPertama.pelanggan, item: [{ k: jualPertama.item[0].k, q: 1 }], cara: 'tunai' }); hit.lain++; }
  let H = P.mesin.hitung(S); as.deepStrictEqual(H.galat, [], JSON.stringify(H.galat));
  T({ tgl: tgl(1, 31), jenis: 'OPNAME', item: [{ k: 'BRS-5KG', fisik: Math.max(0, H.stok['BRS-5KG'].q - 1) }] });
  H = P.mesin.hitung(S); as.deepStrictEqual(H.galat, [], JSON.stringify(H.galat));
  const ctxB = (r, b, m, tp) => ({ unit: 'Sembako', rows: r, barang: b, mutasi: m, impor: {}, templatDikenal: [tp], coaAda, komponen });
  const data = klon(await P.kontrak.bangunData(S, H, { dari: tgl(1, 1), sampai: tgl(1, 31), idBatch: 'PB1', now: '2027-02-01T07:00:00+07:00' }));
  const v = await K.core.posKontrak.validasiData(data, ctxB(rows, barang, mutasi, tpl.idTemplat));
  as.deepStrictEqual(v.galat, [], JSON.stringify(v.galat));
  as.deepStrictEqual(v.peringatan, [], JSON.stringify(v.peringatan)); // saldo kontrol POS = Buku Besar
  const r1 = K.core.posKontrak.rencanaImpor(data, ctxB(rows, barang, mutasi, tpl.idTemplat));
  const r2 = K.core.posKontrak.rencanaImpor(data, { ...ctxB(r1.jurnal, r1.barang, r1.mutasi, tpl.idTemplat) });
  as.strictEqual(r2.jurnal.length, r1.jurnal.length, 'impor ulang POS tidak boleh menggandakan baris');
  as.strictEqual(r2.mutasi.length, r1.mutasi.length);
  seimbang(r1.jurnal, 'POS Jan');
  const bb = buku(r1.jurnal), nilaiStok = Object.values(H.stok).reduce((a, s) => a + s.lapisan.reduce((x, l) => x + l.q * l.h, 0), 0);
  as.strictEqual(Math.round(bb['1.1.4.02']), Math.round(nilaiStok), 'saldo persediaan Akuntansi = nilai stok FIFO POS');
  as.strictEqual(Math.round(bb['1.1.2.01']), Math.round(Object.values(H.piutang).reduce((a, b) => a + b, 0)), 'piutang Akuntansi = jumlah piutang per pelanggan');
  as.strictEqual(Math.round(bb['2.1.3.01']), Math.round(Object.values(H.utang).reduce((a, b) => a + b, 0)), 'utang Akuntansi = jumlah utang per pemasok');
  const masukTanpaKom = data.jurnal.filter((r) => r.ak.startsWith('1.1.1.') && r.db > 0 && !r.kom && !/Setoran/.test(r.ket));
  as.deepStrictEqual(masukTanpaKom, [], 'kas masuk tanpa komponen arus kas');
  // Koreksi di akhir bulan lalu ekspor ulang: baris diganti, tidak ganda
  T({ tgl: tgl(1, 31), jenis: 'JUAL', pelanggan: null, item: [{ k: 'GULA-1KG', q: 1, harga: 16000 }], tunai: 16000, bank: 0, kredit: 0 });
  const H1b = P.mesin.hitung(S); as.deepStrictEqual(H1b.galat, [], JSON.stringify(H1b.galat));
  const dataB = klon(await P.kontrak.bangunData(S, H1b, { dari: tgl(1, 1), sampai: tgl(1, 31), idBatch: 'PB1b', now: '2027-02-02T07:00:00+07:00' }));
  const rB = K.core.posKontrak.rencanaImpor(dataB, ctxB(r1.jurnal, r1.barang, r1.mutasi, tpl.idTemplat));
  seimbang(rB.jurnal, 'POS Jan setelah koreksi');
  const bbB = buku(rB.jurnal);
  as.strictEqual(bbB['1.1.1.01'] - bb['1.1.1.01'], 16000, 'koreksi: kas tunai bertambah tepat Rp16.000');
  as.strictEqual(bbB['4.1.1.01'] - bb['4.1.1.01'], 16000, 'koreksi: pendapatan penjualan bertambah tepat Rp16.000');
  as.strictEqual(rB.jurnal.filter((r) => r.d < '2027-01-31').length, r1.jurnal.filter((r) => r.d < '2027-01-31').length, 'koreksi tidak menyentuh hari lain');
  laporan.push(['POS Januari', 'jurnal ' + data.jurnal.length + ' baris, mutasi ' + data.mutasiStok.length + ', transaksi ' + S.tx.length + ' ' + JSON.stringify(hit) + ', persediaan ' + Math.round(nilaiStok).toLocaleString('id-ID')]);
  // --- Februari: template dari hasil impor Januari (tanpa penjualan koreksi)
  S.tx.pop();
  const tplF = klon(K.core.posKontrak.bangunTemplat({ idTemplat: 'P2', unit: 'Sembako', tahun: 2027, bulan: 2, rows: r1.jurnal, barang: r1.barang, mutasi: r1.mutasi, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-02-01T07:00:00+07:00' }));
  const sebelum = P.mesin.hitung(S);
  const rn = P.mesin.rencanaGantiTemplat(S, tplF); as.strictEqual(rn.ok, true, rn.galat);
  as.strictEqual(P.mesin.gantiTemplat(S, tplF).ok, true);
  const sesudah = P.mesin.hitung(S); as.deepStrictEqual(sesudah.galat, [], JSON.stringify(sesudah.galat));
  as.deepStrictEqual(sesudah.piutang, sebelum.piutang); as.deepStrictEqual(sesudah.utang, sebelum.utang);
  as.strictEqual(S.tx.length, 0, 'semua transaksi Januari dibuang dari POS setelah template Februari');
  bulan(2, 1, 28);
  const H2 = P.mesin.hitung(S); as.deepStrictEqual(H2.galat, [], JSON.stringify(H2.galat));
  const d2 = klon(await P.kontrak.bangunData(S, H2, { dari: tgl(2, 1), sampai: tgl(2, 28), idBatch: 'PB2', now: '2027-03-01T07:00:00+07:00' }));
  const v2 = await K.core.posKontrak.validasiData(d2, ctxB(r1.jurnal, r1.barang, r1.mutasi, tplF.idTemplat));
  as.deepStrictEqual(v2.galat, [], JSON.stringify(v2.galat)); as.deepStrictEqual(v2.peringatan, [], JSON.stringify(v2.peringatan));
  const r3 = K.core.posKontrak.rencanaImpor(d2, ctxB(r1.jurnal, r1.barang, r1.mutasi, tplF.idTemplat));
  seimbang(r3.jurnal, 'POS Feb');
  as.strictEqual(r3.jurnal.filter((r) => r.d < '2027-02-01').length, r1.jurnal.length, 'baris Januari tidak berubah oleh impor Februari');
  const bb2 = buku(r3.jurnal), nilai2 = Object.values(H2.stok).reduce((a, s) => a + s.lapisan.reduce((x, l) => x + l.q * l.h, 0), 0);
  as.strictEqual(Math.round(bb2['1.1.4.02']), Math.round(nilai2), 'persediaan Februari = nilai stok FIFO');
  laporan.push(['POS Februari', 'jurnal ' + d2.jurnal.length + ' baris, persediaan ' + Math.round(nilai2).toLocaleString('id-ID')]);
}

(async () => { await usp(); await pos(); laporan.forEach(([a, b]) => console.log(a + ':', b)); console.log('uji sebulan lolos'); })().catch((e) => { console.error('GAGAL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
