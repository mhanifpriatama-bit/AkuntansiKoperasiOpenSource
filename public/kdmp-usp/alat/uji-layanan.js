// Uji aturan transaksi USP: node alat/uji-layanan.js
const as = require('assert');
const L = require('../src/layanan.js');
const ok = (r) => { as.ok(r.ok, r.galat); return r; };
const tolak = (r, bagian) => { as.strictEqual(r.ok, false); as.ok(r.galat.includes(bagian), 'galat "' + r.galat + '" harus memuat "' + bagian + '"'); };
const T0 = { idTemplat: 'T1', periode: { tahun: 2027, bulan: 1 }, posisiSaldo: '2026-12-31',
  coa: [['1.1.1.01', 'Kas Tunai', 'Debit'], ['1.1.1.02', 'Kas di Bank BRI', 'Debit'], ['1.1.2.06', 'Kredit Anggota', 'Debit'], ['1.1.3.05', 'Dana CRK', 'Kredit'], ['2.1.1.03', 'Utang Simpanan Sukarela', 'Kredit'], ['3.1.1.01', 'Simpanan Pokok', 'Kredit'], ['3.1.2.01', 'Simpanan Wajib', 'Kredit'], ['4.1.3.02', 'Pendapatan Jasa Pinjaman', 'Kredit'], ['4.1.3.05', 'Pendapatan Administrasi', 'Kredit'], ['9.1.3.01', 'Pendapatan Denda', 'Kredit']],
  saldoReferensi: { '1.1.1.01': 20000000, '1.1.1.02': 10000000, '1.1.2.06': 0, '1.1.3.05': 0, '2.1.1.03': 0, '3.1.1.01': 0, '3.1.2.01': 0 },
  pemetaan: { kasTunai: '1.1.1.01', bank: '1.1.1.02', kredit: '1.1.2.06', crk: '1.1.3.05', simpananPokok: '3.1.1.01', simpananWajib: '3.1.2.01', simpananSukarela: '2.1.1.03', jasaPinjaman: '4.1.3.02', provisi: '4.1.3.05', denda: '9.1.3.01' } };
const H = '2027-01-31';

(async () => {
  const d = L.dataBaru(); d.template = T0;
  tolak(L.tambahAnggota(d, { nama: 'A', no: 'X1' }), 'minimal');
  tolak(L.tambahAnggota(d, { nama: 'Siti Aminah' }), 'Nomor anggota wajib');
  const ang = ok(L.tambahAnggota(d, { no: 'KMP-0123', nama: 'Siti Aminah', tglMasuk: '2027-01-02' })).anggota;
  as.strictEqual(ang.no, 'KMP-0123');
  tolak(L.tambahAnggota(d, { no: 'kmp-0123', nama: 'Orang Lain' }), 'sudah dipakai'); // pembanding tanpa membedakan huruf besar kecil, seperti POS

  // Simpanan
  tolak(L.setor(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'wajib', jumlah: 0, kasir: 'Rina' }, H), 'Jumlah');
  tolak(L.setor(d, { tgl: '2027-02-05', anggotaId: ang.id, sub: 'wajib', jumlah: 100, kasir: 'Rina' }, H), 'depan');
  tolak(L.setor(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'wajib', jumlah: 100, kasir: '' }, H), 'kasir');
  ok(L.setor(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'pokok', jumlah: 100000, kasir: 'Rina' }, H));
  ok(L.setor(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'sukarela', jumlah: 500000, kasir: 'Rina' }, H));
  tolak(L.tarik(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'sukarela', jumlah: 600000, kasir: 'Rina' }, H), 'melebihi saldo');
  tolak(L.tarik(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'pokok', jumlah: 1000, kasir: 'Rina' }, H), 'sukarela');
  ok(L.tarik(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'sukarela', jumlah: 200000, kasir: 'Rina' }, H));

  // Pinjaman: dua orang berbeda + kasir ketiga
  const pj = ok(L.ajukan(d, { anggotaId: ang.id, pokok: 5000000, tenor: 10, metode: 'flat', suku: 0.02, tgl: '2027-01-06', pengaju: 'Budi' })).pinjaman;
  tolak(L.putuskan(d, pj.id, 'budi', true), 'pengaju sendiri');
  tolak(L.cairkan(d, { pinjamanId: pj.id, tgl: '2027-01-06', kasir: 'Rina' }, H), 'belum disetujui');
  ok(L.putuskan(d, pj.id, 'Hartono', true));
  tolak(L.cairkan(d, { pinjamanId: pj.id, tgl: '2027-01-06', kasir: 'hartono' }, H), 'berbeda');
  const cair = ok(L.cairkan(d, { pinjamanId: pj.id, tgl: '2027-01-06', kasir: 'Rina' }, H)).trx;
  as.deepStrictEqual([cair.pokok, cair.provisi, cair.crk], [5000000, 50000, 50000]);
  as.strictEqual(d.pinjaman[0].status, 'aktif'); as.strictEqual(d.pinjaman[0].jadwal.length, 10);

  // Angsuran: urutan denda -> jasa -> pokok; melebihi tagihan ditolak
  tolak(L.angsur(d, { pinjamanId: pj.id, tgl: '2027-02-06', jumlah: 99999999, kasir: 'Rina' }, '2027-02-28'), 'melebihi');
  const a1 = ok(L.angsur(d, { pinjamanId: pj.id, tgl: '2027-02-06', jumlah: 600000, kasir: 'Rina' }, '2027-02-28')).trx;
  as.deepStrictEqual([a1.jasa, a1.pokok], [100000, 500000]);
  tolak(L.angsur(d, { pinjamanId: pj.id, tgl: '2027-02-06', jumlah: 100, denda: 500, kasir: 'Rina' }, '2027-02-28'), 'denda');
  as.strictEqual(L.tagihan(d, pj.id, '2027-02-06').sisaPokok, 4500000);
  tolak(L.angsur(d, { pinjamanId: pj.id, tgl: '2027-02-06', lunas: true, kasir: 'Rina' }, '2027-02-28'), 'Jasa');
  ok(L.adm(d, { tgl: '2027-01-06', anggotaId: ang.id, jumlah: 25000, kasir: 'Rina' }, H));

  // Kas: saldo sistem, selisih wajib beralasan, pengunci hari
  const sistem = L.kasTunaiSampai(d, '2027-01-05');
  as.strictEqual(sistem, 20000000 + 100000 + 500000 - 200000);
  tolak(L.setorBank(d, { tgl: '2027-01-05', jumlah: 999999999, kasir: 'Rina' }, H), 'melebihi');
  ok(L.setorBank(d, { tgl: '2027-01-05', jumlah: 5000000, kasir: 'Rina' }, H));
  tolak(L.tutupKas(d, { tgl: '2027-01-05', kasir: 'Rina', saldoFisik: 15000000 }, H), 'alasan');
  const tk = ok(L.tutupKas(d, { tgl: '2027-01-05', kasir: 'Rina', saldoFisik: 15399000, alasan: 'selisih uang receh' }, H)).tutup;
  as.strictEqual(tk.selisih, -1000);
  tolak(L.setor(d, { tgl: '2027-01-05', anggotaId: ang.id, sub: 'wajib', jumlah: 1000, kasir: 'Rina' }, H), 'ditutup');
  tolak(L.tutupKas(d, { tgl: '2027-01-05', kasir: 'Rina', saldoFisik: 1 }, H), 'sudah ditutup');

  // Pembalik: hanya sekali, wajib beralasan, pada hari terbuka
  const t1 = d.trx.find((t) => t.jenis === 'simpan' && t.sub === 'pokok');
  tolak(L.balik(d, { trxId: t1.id, tgl: '2027-01-06', kasir: 'Rina', alasan: '' }, H), 'Alasan');
  ok(L.balik(d, { trxId: t1.id, tgl: '2027-01-06', kasir: 'Rina', alasan: 'salah anggota' }, H));
  tolak(L.balik(d, { trxId: t1.id, tgl: '2027-01-06', kasir: 'Rina', alasan: 'lagi' }, H), 'sudah dibalik');
  tolak(L.balik(d, { trxId: cair.id, tgl: '2027-02-06', kasir: 'Rina', alasan: 'x' }, '2027-02-28'), 'angsuran');
  ok(L.balik(d, { trxId: a1.id, tgl: '2027-02-07', kasir: 'Rina', alasan: 'salah catat' }, '2027-02-28'));
  as.strictEqual(L.tagihan(d, pj.id, '2027-02-07').sisaPokok, 5000000);

  // Ekspor: semua hari harus tutup kas, rentang dalam bulan template
  tolak(await L.ekspor(d, { dari: '2027-01-01', sampai: '2027-01-31' }), 'belum ditutup');
  tolak(await L.ekspor(d, { dari: '2027-01-01', sampai: '2027-02-28' }), 'bulan template');
  ok(L.tutupKas(d, { tgl: '2027-01-06', kasir: 'Rina', saldoFisik: L.kasTunaiSampai(d, '2027-01-06') }, H));
  const e = ok(await L.ekspor(d, { dari: '2027-01-01', sampai: '2027-01-31', idBatch: 'B1', dibuat: '2027-02-01T08:00:00+07:00', oleh: 'Bendahara' }));
  const o = e.data;
  as.strictEqual(o.kontrol.totalDebit, o.kontrol.totalKredit); as.ok(o.kontrol.checksum.length === 64);
  as.ok(o.jurnal.every((r) => /^USP-2027010\d-/.test(r.no)));
  as.strictEqual(o.kontrol.saldoAkhir['1.1.2.06'], 5000000); // pencairan, angsuran pertama belum ada di 31 Jan (dibalik di Feb)
  as.strictEqual(d.batch.length, 1);
  as.ok(d.audit.length > 10 && d.audit.every((a) => a.ts && a.aksi), 'log audit tercatat');
  // Ganti template bulan baru: transaksi yang sudah masuk saldo referensi tidak boleh dihitung dua kali
  const g = L.dataBaru(); g.template = T0;
  const ag = ok(L.tambahAnggota(g, { no: 'G1', nama: 'Anggota Uji' })).anggota;
  ok(L.setor(g, { tgl: '2027-01-10', anggotaId: ag.id, sub: 'wajib', jumlah: 500000, kasir: 'Rina' }, H));
  ok(L.setor(g, { tgl: '2027-01-31', anggotaId: ag.id, sub: 'wajib', jumlah: 300000, kasir: 'Rina' }, H));
  ok(L.setorBank(g, { tgl: '2027-01-31', jumlah: 1000000, kasir: 'Rina' }, H));
  const akhirJan = L.kasTunaiSampai(g, '2027-01-31');
  as.strictEqual(akhirJan, 20000000 + 500000 + 300000 - 1000000);
  // Transaksi Februari yang sudah dicatat sebelum template Februari dimuat
  ok(L.setor(g, { tgl: '2027-02-01', anggotaId: ag.id, sub: 'wajib', jumlah: 100000, kasir: 'Rina' }, '2027-02-28'));
  // Saldo referensi = Buku Besar akhir Januari, termasuk jurnal manual bendahara (di sini kas keluar 50.000)
  const refFeb = akhirJan - 50000;
  g.template = Object.assign({}, T0, { idTemplat: 'T2', periode: { tahun: 2027, bulan: 2 }, posisiSaldo: '2027-01-31', saldoReferensi: Object.assign({}, T0.saldoReferensi, { '1.1.1.01': refFeb }) });
  as.strictEqual(L.kasTunaiSampai(g, '2027-01-31'), refFeb);
  as.strictEqual(L.kasTunaiSampai(g, '2027-02-01'), refFeb + 100000);
  // Tanggal sebelum posisi saldo dihitung mundur dari saldo referensi
  as.strictEqual(L.kasTunaiSampai(g, '2027-01-10'), refFeb - 300000 + 1000000);
  tolak(L.setorBank(g, { tgl: '2027-02-01', jumlah: refFeb + 100001, kasir: 'Rina' }, '2027-02-28'), 'melebihi');
  as.strictEqual(ok(L.tutupKas(g, { tgl: '2027-02-01', kasir: 'Rina', saldoFisik: refFeb + 100000 }, '2027-02-28')).tutup.selisih, 0);
  // Pembalik di bulan baru atas transaksi bulan lalu tetap mengurangi saldo
  ok(L.balik(g, { trxId: g.trx[0].id, tgl: '2027-02-02', kasir: 'Rina', alasan: 'salah catat' }, '2027-02-28'));
  as.strictEqual(L.kasTunaiSampai(g, '2027-02-02'), refFeb + 100000 - 500000);
  // posisiSaldo tidak valid: diturunkan dari periode template
  g.template = Object.assign({}, g.template, { posisiSaldo: '' });
  as.strictEqual(L.kasTunaiSampai(g, '2027-02-01'), refFeb + 100000);
  // Transaksi baru tidak boleh bertanggal di dalam saldo template (tidak akan ikut terhitung)
  const jml = g.trx.length;
  tolak(L.setor(g, { tgl: '2027-01-31', anggotaId: ag.id, sub: 'wajib', jumlah: 1000, kasir: 'Rina' }, '2027-02-28'), 'saldo template');
  tolak(L.setorBank(g, { tgl: '2027-01-30', jumlah: 1000, kasir: 'Rina' }, '2027-02-28'), 'saldo template');
  tolak(L.balik(g, { trxId: g.trx[1].id, tgl: '2027-01-31', kasir: 'Rina', alasan: 'salah catat' }, '2027-02-28'), 'saldo template');
  as.strictEqual(g.trx.length, jml);

  // Peringatan sebelum memuat template
  const h = L.dataBaru(); h.template = T0;
  const ah = ok(L.tambahAnggota(h, { no: 'H1', nama: 'Anggota Uji' })).anggota;
  const TFeb = Object.assign({}, T0, { idTemplat: 'T2', periode: { tahun: 2027, bulan: 2 }, posisiSaldo: '2027-01-31' });
  as.deepStrictEqual(L.periksaTemplat(h, TFeb, '2027-02-01'), []);
  const awal = L.periksaTemplat(h, TFeb, '2027-01-31'); // diminta sebelum hari terakhir bulan lewat
  as.strictEqual(awal.length, 1); as.ok(awal[0].includes('belum lewat'), awal[0]);
  ok(L.setor(h, { tgl: '2027-01-10', anggotaId: ah.id, sub: 'wajib', jumlah: 1000, kasir: 'Rina' }, H));
  const belum = L.periksaTemplat(h, TFeb, '2027-02-01');
  as.strictEqual(belum.length, 1); as.ok(belum[0].includes('1 transaksi') && belum[0].includes('2027-01-10'), belum[0]);
  ok(L.tutupKas(h, { tgl: '2027-01-10', kasir: 'Rina', saldoFisik: 20001000 }, H));
  ok(await L.ekspor(h, { dari: '2027-01-01', sampai: '2027-01-31', oleh: 'Rina' }));
  as.deepStrictEqual(L.periksaTemplat(h, TFeb, '2027-02-01'), []);
  // Dicatat sesudah ekspor, pada tanggal di dalam rentang yang belum ditutup: tetap diperingatkan
  ok(L.setor(h, { tgl: '2027-01-20', anggotaId: ah.id, sub: 'wajib', jumlah: 2000, kasir: 'Rina' }, H));
  h.trx[h.trx.length - 1].ts = '9999-01-01T00:00:00.000Z';
  as.ok(L.periksaTemplat(h, TFeb, '2027-02-01')[0].includes('2027-01-20'));

  // Slip multi pos, SIMAPAN, dan angsuran bertanggal mundur
  const s = L.dataBaru();
  const as1 = ok(L.tambahAnggota(s, { no: 'S1', nama: 'Anggota Slip' })).anggota;
  const dasar = { anggotaId: as1.id, tgl: '2027-01-10', kasir: 'Rina', cara: 'tunai' };
  const slip = ok(L.simpanSlip(s, Object.assign({ jenis: 'setoran', pos: { wajib: 10000, simapan: 200000 } }, dasar), H));
  as.strictEqual(slip.noBukti, 'SS-202701-0001'); as.strictEqual(s.trx.length, 2);
  tolak(L.simpanSlip(s, Object.assign({ jenis: 'penarikan', pos: { simapan: 200001 } }, dasar), H), 'melebihi saldo');
  tolak(L.simpanSlip(s, Object.assign({ jenis: 'penarikan', pos: { wajib: 1000 } }, dasar), H), 'tidak berlaku');
  as.strictEqual(s.trx.length, 2, 'slip yang ditolak tidak menyimpan apa pun');
  ok(L.balikSlip(s, { slipId: slip.slipId, tgl: '2027-01-10', kasir: 'Rina', alasan: 'salah' }, H));
  tolak(L.balikSlip(s, { slipId: slip.slipId, tgl: '2027-01-10', kasir: 'Rina', alasan: 'salah' }, H), 'sudah dibalik');
  const ps = ok(L.ajukan(s, { anggotaId: as1.id, pokok: 1000000, tenor: 2, metode: 'flat', suku: 0.015, tgl: '2027-01-02', pengaju: 'Budi' })).pinjaman;
  ok(L.putuskan(s, ps.id, 'Hartono', true));
  ok(L.cairkan(s, { pinjamanId: ps.id, tgl: '2027-01-02', kasir: 'Rina' }, H));
  ok(L.angsur(s, { pinjamanId: ps.id, tgl: '2027-01-25', jumlah: 515000, kasir: 'Rina' }, H));
  tolak(L.angsur(s, { pinjamanId: ps.id, tgl: '2027-01-05', jumlah: 1030000, kasir: 'Rina' }, H), 'melebihi');
  tolak(L.angsur(s, { pinjamanId: ps.id, tgl: '2027-01-01', jumlah: 1000, kasir: 'Rina' }, H), 'pencairan');
  console.log('uji layanan USP lolos');
})().catch((e) => { console.error('GAGAL', e.stack.split('\n').slice(0, 3).join('\n')); process.exit(1); });
