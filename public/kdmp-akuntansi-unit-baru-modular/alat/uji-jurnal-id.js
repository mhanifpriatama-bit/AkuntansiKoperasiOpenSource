// Uji identitas baris jurnal: node alat/uji-jurnal-id.js
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
const dasar = path.join(__dirname, '..', 'src');
const urut = [...fs.readFileSync(path.join(dasar, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(namespace|conf|core\/(format|jurnal-id))/.test(f));
for (const f of urut) new Function(fs.readFileSync(path.join(dasar, f), 'utf8')).call(globalThis);
const J = globalThis.KDMP.core.jurnalId;
as.ok(J, 'KDMP.core.jurnalId belum termuat');
as.strictEqual(J.sumberDari('POS-20261201-J-1'), 'pos');
as.strictEqual(J.sumberDari('USP-20261201-X-1'), 'usp');
as.strictEqual(J.sumberDari('DEP-202612'), 'penyusutan');
as.strictEqual(J.sumberDari('JU-5'), 'manual');
as.strictEqual(J.sumberDari(undefined), 'manual');
const ids = new Set(Array.from({ length: 2000 }, () => J.idUnik()));
as.strictEqual(ids.size, 2000);
as.ok([...ids].every((x) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x)));
const cad = { getRandomValues: (b) => (b.fill(7), b) };
as.ok(/^[0-9a-f-]{36}$/.test(J.idUnik(cad)), 'cadangan tanpa randomUUID');
// tandaiImpor: deterministik, idempoten antar impor ulang
const baris = () => [{ no: 'POS-1', ak: 'a' }, { no: 'POS-1', ak: 'b' }, { no: 'POS-2', ak: 'c' }];
const a = J.tandaiImpor(baris(), 'pos', 'cs1'), b = J.tandaiImpor(baris(), 'pos', 'cs2');
as.deepStrictEqual(a.map((r) => r.id), ['pos:POS-1#1', 'pos:POS-1#2', 'pos:POS-2#1']);
as.deepStrictEqual(a.map((r) => r.id), b.map((r) => r.id));
as.strictEqual(a[0].batch, 'cs1'); as.strictEqual(b[0].batch, 'cs2'); as.strictEqual(a[0].sumber, 'pos');
// lengkapi: data lama diberi id/sumber; yang sudah punya tidak diubah; kedua kali = 0
const rows = [{ no: 'JU-1' }, { no: 'USP-9', id: 'tetap' }, { no: 'POS-3' }, { no: 'DEP-202612', id: 'x', sumber: 'penyusutan' }];
as.strictEqual(J.lengkapi(rows), 3);
as.strictEqual(rows[1].id, 'tetap'); as.strictEqual(rows[1].sumber, 'usp');
as.strictEqual(rows[2].id, 'pos:POS-3#1'); as.strictEqual(rows[0].sumber, 'manual'); as.ok(rows[0].id.length === 36);
as.strictEqual(J.lengkapi(rows), 0);
as.strictEqual(J.lengkapi(null), 0);
console.log('uji-jurnal-id: OK');
