// Mencetak JSON {rows, barang, mutasi, tpl, state} untuk uji serah POS -> Akuntansi (dipakai alat/uji-serah.py). Tanpa browser.
const fs = require('fs'), path = require('path');
globalThis.window = globalThis;
const muat = (akar, daftar) => daftar.forEach((f) => new Function(fs.readFileSync(path.join(akar, f), 'utf8')).call(globalThis));
const AK = path.join(__dirname, '..', '..', 'kdmp-akuntansi-unit-baru-modular', 'src');
muat(AK, [...fs.readFileSync(path.join(AK, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(config|core)\//.test(f) || f === 'js/namespace.js'));
muat(path.join(__dirname, '..', 'src'), ['js/anggota-ringkas.js', 'js/mesin.js', 'js/kontrak.js']);
const K = globalThis.KDMP;
const R = (d, no, ak, db, kr) => ({ d, no, ak, db, kr, ket: 'Saldo awal', kom: '' });
const rows = [R('2026-12-31', 'SA-1', '1.1.1.01 Kas Tunai', 15000000, 0), R('2026-12-31', 'SA-1', '1.1.1.02 Kas di Bank BRI', 5000000, 0),
  R('2026-12-31', 'SA-1', '1.1.4.02 Persediaan Barang dari Bulog', 3720000, 0), R('2026-12-31', 'SA-1', '3.1.1.01 Simpanan Pokok', 0, 23720000)];
const barang = [{ k: 'BRS-5KG', n: 'Beras Premium 5 kg', akun: '1.1.4.02' }];
const mutasi = [{ d: '2026-12-31', no: 'SA', k: 'BRS-5KG', j: 'Saldo Awal', q: 60, h: 62000, ket: '' }];
const tpl = JSON.parse(JSON.stringify(K.core.posKontrak.bangunTemplat({ unit: 'Sembako', tahun: 2027, bulan: 1, rows, barang, mutasi, coaDaftar: K.core.coa.daftar, komponen: K.config.komponenArusKas, koperasi: 'KDMP', now: '2027-01-02T08:30:00+07:00', idTemplat: 'T-SERAH' })));
const state = { tpl, barang: tpl.barang.map((b) => ({ ...b, harga: 70000 })), pelanggan: [], pemasok: [], anggotaRingkas: [], kirim: [], seq: 0, versi: 1, rev: 1,
  tx: [{ id: 't1', urut: 1, tgl: '2027-01-05', jenis: 'JUAL', pelanggan: null, item: [{ k: 'BRS-5KG', q: 10, harga: 70000 }], tunai: 700000, bank: 0, kredit: 0 }] };
process.stdout.write(JSON.stringify({ rows, barang, mutasi, tpl, state }));
