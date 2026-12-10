// Uji pratinjau jurnal (POS dan USP): node alat/uji-pratinjau.js
const as = require('assert'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'src');
const P = require(fs.existsSync(path.join(dir, 'pratinjau.js')) ? '../src/pratinjau.js' : '../src/js/pratinjau.js');
const J = [
  { d: '2026-12-02', no: 'POS-20261202-J-1', ak: '1101', db: 150000, kr: 0, ket: 'Penjualan <tunai>', kom: 'Penerimaan dari pelanggan' },
  { d: '2026-12-02', no: 'POS-20261202-J-1', ak: '4101', db: 0, kr: 150000, ket: 'Penjualan "beras"; 5kg' },
  { d: '2026-12-01', no: 'POS-20261201-J-1', ak: '1101', db: 1000.5, kr: 0, ket: '=1+1' },
  { d: '2026-12-01', no: 'POS-20261201-J-1', ak: '4101', db: 0, kr: 1000.5, ket: '-cmd' },
];
as.deepStrictEqual(P.total(J), { baris: 4, debit: 151000.5, kredit: 151000.5, seimbang: true });
as.strictEqual(P.total([{ db: 5, kr: 0 }]).seimbang, false);
as.deepStrictEqual(P.perHari(J).map((x) => [x.d, x.baris, x.debit]), [['2026-12-01', 2, 1000.5], ['2026-12-02', 2, 150000]]);
const h = P.html(J, P.JURNAL, { kelompok: 'no' });
as.ok(h.includes('&lt;tunai&gt;') && !h.includes('<tunai>'), 'escape HTML');
as.strictEqual((h.match(/class=kel/g) || []).length, 1, 'satu garis pemisah antar bukti');
as.ok(h.includes('150.000'), 'angka id-ID');
as.ok(P.html([], P.JURNAL).includes('Tidak ada baris'));
const t = P.tsv(J, P.JURNAL).split('\n');
as.strictEqual(t[0], 'Tanggal\tNo bukti\tAkun\tDebit\tKredit\tKomponen kas\tKeterangan');
as.strictEqual(t.length, 6); as.ok(t[1].split('\t').length === 7);
as.ok(!P.tsv([{ ket: 'a\tb\nc' }], [['ket', 'K']]).split('\n')[1].includes('\t'), 'tab dan baris baru dibersihkan');
const c = P.csv(J, P.JURNAL);
as.ok(c.includes('"Penjualan ""beras""; 5kg"'), 'kutip CSV');
as.ok(c.includes("'=1+1") && c.includes("'-cmd"), 'sel yang tampak seperti rumus dinetralkan');
as.ok(!c.includes('\n') || c.includes('\r\n'));
as.strictEqual(P.csv([{ a: -5 }], [['a', 'A']]).split('\r\n')[1], '-5', 'angka negatif tetap angka');
console.log('uji pratinjau lolos');
