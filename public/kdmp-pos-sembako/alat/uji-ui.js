// Uji UI POS di Chrome headless + lintas-validasi KDMP Akuntansi (Node 22 dan Google Chrome):
//   node alat/uji-ui.js file://$PWD/dist/kdmp-pos-sembako.html 9361
const { spawn } = require('child_process');
const [, , url, port] = process.argv;
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const fs = require('fs'), path = require('path'), as = require('assert');
globalThis.window = globalThis;
const AK = path.join(__dirname, '..', '..', 'kdmp-akuntansi-unit-baru-modular', 'src');
[...fs.readFileSync(path.join(AK, 'kerangka.html'), 'utf8').matchAll(/<!--@js (\S+?)-->/g)].map((m) => m[1]).filter((f) => /^js\/(config|core)\//.test(f) || f === 'js/namespace.js')
  .forEach((f) => new Function(fs.readFileSync(path.join(AK, f), 'utf8')).call(globalThis));
const K = globalThis.KDMP;

function berkasJurnal(b) { return b.bagian[0].isi.jurnal.length; }
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + port,
    '--user-data-dir=/tmp/uipos-' + port + '-' + Date.now(), 'about:blank'], { stdio: 'ignore' });
  try {
    let daftar;
    for (let i = 0; i < 40; i++) { try { daftar = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); break; } catch (e) { await tidur(250); } }
    const hal = daftar.find((x) => x.type === 'page');
    const ws = new WebSocket(hal.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0; const tunggu = {}; const galat = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && tunggu[m.id]) tunggu[m.id](m);
      if (m.method === 'Runtime.exceptionThrown') galat.push(m.params.exceptionDetails.text + ' ' + ((m.params.exceptionDetails.exception || {}).description || ''));
    };
    const kirim = (method, params) => new Promise((r) => { const n = ++id; tunggu[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (ekspresi) => { const r = await kirim('Runtime.evaluate', { expression: ekspresi, awaitPromise: true, returnByValue: true }); return r.result.result ? r.result.result.value : r.result; };
    await kirim('Runtime.enable'); await kirim('Page.enable');
    await kirim('Page.navigate', { url });
    await tidur(1500);
    const teks = (s) => `(document.querySelector('${s}')||{}).innerText||''`;
    const set = (sel, v) => js(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return 'TIDAK ADA ${sel.replace(/'/g, '')}';if(e.type==='checkbox')e.checked=!!${JSON.stringify(v)};else e.value=${JSON.stringify(String(v))};e.dispatchEvent(new Event('change',{bubbles:true}));return 'ok'})()`);
    const klik = (a, extra) => js(`(function(){var e=document.querySelector('[data-a="${a}"]${extra || ''}');if(!e)return 'TIDAK ADA ${a}';e.click();return 'ok'})()`);
    const ok = async (p) => as.strictEqual(await p, 'ok');
    const toast = () => js(`(document.getElementById('toast')||{}).textContent||''`);
    const tab = (n) => js(`POS.u.pergi(${JSON.stringify(n)}); 'ok'`);

    // Data awal KDMP Akuntansi + template
    const R = (d, no, ak, db, kr) => ({ d, no, ak, db, kr, ket: 'Saldo awal', kom: '' });
    const rows = [R('2026-12-31', 'SA-1', '1.1.1.01 Kas Tunai', 15000000, 0), R('2026-12-31', 'SA-1', '1.1.1.02 Kas di Bank BRI', 5000000, 0), R('2026-12-31', 'SA-1', '1.1.2.01 Piutang Usaha', 400000, 0),
      R('2026-12-31', 'SA-1', '1.1.4.02 Persediaan Barang dari Bulog', 3760000, 0), R('2026-12-31', 'SA-1', '2.1.3.01 Utang Usaha', 0, 800000), R('2026-12-31', 'SA-1', '3.1.1.01 Simpanan Pokok', 0, 23360000)];
    const barangA = [{ k: 'BRS-5KG', n: 'Beras Premium 5 kg', akun: '1.1.4.02' }];
    const mutasiA = [{ d: '2026-12-31', no: 'SA', k: 'BRS-5KG', j: 'Saldo Awal', q: 40, h: 62000, ket: '' }, { d: '2026-12-31', no: 'SA2', k: 'BRS-5KG', j: 'Saldo Awal', q: 20, h: 64000, ket: '' }];
    const komponen = K.config.komponenArusKas;
    const tpl = K.core.posKontrak.bangunTemplat({ unit: 'Sembako', tahun: 2027, bulan: 1, rows, barang: barangA, mutasi: mutasiA, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-01-02T08:30:00+07:00', idTemplat: 'T-UI' });

    as.ok((await js(teks('#isi'))).includes('Belum ada template'), 'awal: harus minta template');
    // Kasir adalah halaman utama; navigasi lewat tombol Menu di samping judul
    as.strictEqual(await js(`POS.u.pos()`), 'Kasir');
    as.strictEqual(await js(`[].map.call(document.querySelectorAll('#menubar .grup'),function(b){return b.getAttribute('aria-label')}).join()`), 'Penjualan,Barang,Keuangan,Pengaturan');
    const kaki = () => js(`[].map.call(document.querySelectorAll('.kaki button'),function(b){return b.textContent}).join()`);
    const ikon = (t) => klik('tab', `[data-t="${t}"][data-nama]`);
    const judul = () => js(`[].map.call(document.querySelectorAll('#isi h2'),function(h){return h.textContent}).join()`);
    await ok(ikon('Pembelian')); as.strictEqual(await js(`POS.u.pos()`), 'Pembelian'); as.strictEqual(await kaki(), 'Retur Pembelian,Stok & Opname,Konsinyasi');
    await ok(ikon('Kasir')); as.strictEqual(await js(`POS.u.pos()`), 'Kasir'); as.strictEqual(await kaki(), 'Retur Penjualan');
    await ok(ikon('Keuangan')); as.strictEqual(await js(`document.querySelectorAll('#isi section').length`), 2, 'tanpa template: satu peringatan + riwayat');
    await ok(ikon('Pengaturan')); as.strictEqual(await judul(), 'Data Master,Sinkron & Backup');
    // Panel lipat: kartu pertama terbuka, sisanya tertutup; pilihan diingat
    const tertutup = () => js(`[].map.call(document.querySelectorAll('#isi .card.lipat'),function(c){return c.classList.contains('tutup')?1:0}).join('')`);
    await js(`localStorage.clear(); 1`);
    as.strictEqual(await tertutup(), '01111');
    await ok(klik('panel', '[data-kunci="Pengaturan|Pelanggan"]')); as.strictEqual(await tertutup(), '00111');
    await ok(ikon('Kasir')); await ok(ikon('Pengaturan')); as.strictEqual(await tertutup(), '00111', 'pilihan diingat');
    await ok(klik('panel.semua', '[data-v=""]')); as.strictEqual(await tertutup(), '11111');
    await ok(klik('panel.semua', '[data-v="1"]')); as.strictEqual(await tertutup(), '00000');

    // Dialog bawaan diganti agar Chrome headless tidak macet (mis. peringatan posisi stok yang belum lewat)
    await js(`window.__tpl=${JSON.stringify(tpl)}; window.confirm=function(){return true}; 1`);
    const pilihBerkas = (b, objek, nama) => js(`(function(){var i=document.querySelector('[data-b="${b}"]');var dt=new DataTransfer();dt.items.add(new File([JSON.stringify(${objek})],'${nama}',{type:'application/json'}));i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));return 'ok'})()`);
    await ok(pilihBerkas('x.templat', 'window.__tpl', 'template.json')); await tidur(400);
    as.ok((await js(teks('#isi'))).includes('Template aktif'), 'template tidak terimpor');
    // Template yang rusak ditolak
    await ok(pilihBerkas('x.templat', '{app:"lain"}', 'rusak.json')); await tidur(300);
    as.ok((await toast()).includes('template POS'), 'template rusak harus ditolak: ' + await toast());

    // Master
    await ok(tab('Data Master'));
    await ok(klik('m.tambahP'));
    await ok(set('[data-f="m.p.0.nama"]', 'Bu Sri')); await ok(set('[data-f="m.p.0.anggota"]', true)); await ok(set('[data-f="m.p.0.saldoAwal"]', '400.000'));
    await ok(klik('m.tambahP')); await ok(set('[data-f="m.p.1.nama"]', 'Pak Budi'));
    await ok(set('[data-f="m.b.0.harga"]', '70.000'));
    await ok(set('[data-f="m.b.0.barcode"]', '8999999000011'));
    as.strictEqual(await js(`POS.S.barang[0].barcode`), '8999999000011');
    await ok(klik('m.tambahB')); await ok(set('[data-f="m.b.1.barcode"]', '8999999000011'));
    as.ok((await toast()).includes('sudah dipakai'), 'barcode ganda harus ditolak: ' + await toast());
    await ok(klik('m.hapusB', '[data-i="1"]'));
    await ok(set('[data-f="m.s.0.saldoAwal"]', '800000'));
    as.strictEqual(await js(`POS.S.pelanggan[0].saldoAwal`), 400000);
    as.strictEqual(await js(`POS.u.ubahBilangan('2,5')+POS.u.ubahBilangan('2.5')+POS.u.ubahBilangan('1.500')`), 2.5 + 2.5 + 1500);

    const tekan = (key) => js(`(function(){var e=document.activeElement||document.body;var ev=new KeyboardEvent('keydown',{key:'${key}',bubbles:true,cancelable:true});e.dispatchEvent(ev);return 'ok'})()`);
    const ketik = (v) => js(`(function(){var e=document.activeElement;e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}));return 'ok'})()`);
    const aktif = () => js(`document.activeElement.id`);
    const isi = async (v) => { await ketik(v); await tekan('Enter'); };
    const kasir = (e) => js('POS.F.kasir.' + e);
    // Faktur pembelian kredit 30 @ 66.000
    await ok(tab('Pembelian')); await tidur(100);
    as.strictEqual(await aktif(), 'fpemasok');
    await tekan('Enter'); as.strictEqual(await aktif(), 'fpemasok', 'pemasok wajib');
    await isi('umum'); as.strictEqual(await aktif(), 'ffaktur'); await isi('0123'); as.strictEqual(await aktif(), 'bscan');
    await set('#ftgl', '2027-01-05');
    await isi('30*8999999000011'); as.strictEqual(await aktif(), 'fh-0');
    await tekan('Enter'); as.strictEqual(await aktif(), 'fh-0', 'harga wajib');
    await isi('66000'); as.strictEqual(await aktif(), 'bscan');
    await isi('8999999000011'); as.strictEqual(await js(`POS.F.beli.item[0].q`), 31); await tekan('PageDown');
    await js(`(function(){var e=document.querySelector('[data-fj="0"]');e.value='1980000';e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await tidur(100);
    as.strictEqual(await js(`POS.F.beli.item[0].h`), 66000, 'jumlah menghitung harga');
    await ketik(''); await tekan('Enter'); as.strictEqual(await aktif(), 'fcara'); await tekan('Enter');
    as.strictEqual(await js(`POS.S.tx.length+'|'+POS.S.tx[0].cara+'|'+POS.S.tx[0].faktur+'|'+POS.S.tx[0].tgl`), '1|kredit|0123|2027-01-05', await toast());
    as.strictEqual(await aktif(), 'fselesai'); await ok(klik('faktur.selesai')); as.strictEqual(await aktif(), 'fpemasok');
    // Tambah cepat: pemasok dan barang yang belum terdaftar
    await isi('CV Baru'); as.strictEqual(await aktif(), 'fb-nama'); await tekan('Enter');
    as.strictEqual(await js(`POS.S.pemasok.length+'|'+POS.F.beli.teksPemasok`), '2|CV Baru'); await isi('9');
    await isi('3*8997777000001'); as.strictEqual(await aktif(), 'fb-n');
    await tekan('Escape'); as.strictEqual(await aktif(), 'bscan');
    await isi('3*8997777000001'); await ketik('Minyak 1 L'); await set('#fb-akun', '1.1.4.02'); await tekan('Enter');
    as.strictEqual(await js(`POS.S.barang[1].barcode+'|'+POS.F.beli.item[0].q`), '8997777000001|3', await toast());
    as.strictEqual(await aktif(), 'fh-0');
    await js(`POS.S.barang.pop(); POS.S.pemasok.pop(); POS.F.beli=POS.fakturBaru(); POS.u.render(); 1`); await tidur(100);

    // Barcode yang masuk ke kolom harga diperlakukan sebagai scan, bukan harga
    await isi('umum'); await isi('x'); await isi('BRS-5KG'); await isi('8999999000011');
    as.strictEqual(await js(`POS.F.beli.item[0].h+'|'+POS.F.beli.item[0].q`), '66000|2');
    await js(`POS.F.beli=POS.fakturBaru(); 1`);

    // Nota memakai tanggal sistem: disetel agar berada di dalam periode template uji
    await js(`POS.u.hariIni=function(){return '2027-01-05'}; POS.S.pelanggan[0].noAnggota='A-001'; 1`);
    await ok(tab('Kasir')); await tidur(100);
    as.strictEqual(await aktif(), 'scan', 'buka kasir langsung ke kolom barang');
    as.ok((await js(teks('#isi'))).includes('PENJUALAN'));
    as.ok(/^\d{6}-001$/.test(await js(`document.getElementById('knota').textContent`)));
    await tekan('Enter'); as.strictEqual(await kasir('langkah'), 'barang', 'nota kosong tidak lanjut');
    await isi('8999999000011'); await isi('8999999000011');
    as.strictEqual(await kasir('item.length'), 1); as.strictEqual(await kasir('item[0].q'), 2);
    await tekan('PageUp'); as.strictEqual(await kasir('item[0].q'), 3);
    await tekan('PageDown'); await tekan('PageDown'); await tekan('PageDown'); as.strictEqual(await kasir('item.length'), 0, 'qty 0 menghapus baris');
    await isi('999*BRS-5KG'); as.strictEqual(await kasir('item.length'), 0); as.ok((await toast()).includes('tinggal'), await toast());
    await isi('0000000000000'); as.ok((await toast()).includes('tidak dikenal'));
    await ketik('10*beras'); await tekan('Enter'); as.strictEqual(await kasir('item[0].q'), 10, 'autocomplete + pengali');
    await ketik(''); await tekan('Enter'); as.strictEqual(await aktif(), 'kanggota');
    await isi('a-001'); as.strictEqual(await kasir('pelanggan'), await js(`POS.S.pelanggan[0].id`)); as.strictEqual(await aktif(), 'kcara');
    await tekan('ArrowLeft'); as.strictEqual(await kasir('cara'), 'campuran'); await tekan('Enter');
    await js(`(function(){[['tunai','400000'],['bank','100000'],['kredit','200000']].forEach(function(a){var e=document.getElementById('kc-'+a[0]);e.value=a[1];e.dispatchEvent(new Event('input',{bubbles:true}))})})()`);
    await tekan('Enter');
    as.strictEqual(await js(`POS.S.tx.length`), 2, await toast());
    as.strictEqual(await aktif(), 'kselesai');
    // Penjualan 2: umum, tunai dengan kembalian
    await ok(klik('kasir.selesai'));
    as.strictEqual(await toast(), 'TERSIMPAN, sisa kredit Rp 200.000'); as.strictEqual(await aktif(), 'scan');
    await isi('20*BRS-5KG'); await tekan('Enter'); await tekan('Enter');
    as.strictEqual(await kasir('cara'), 'tunai'); await tekan('Enter');
    as.strictEqual(await js(`document.getElementById('kterima').value`), '1400000');
    await isi('1000'); as.strictEqual(await js(`POS.S.tx.length`), 2, 'uang kurang ditolak');
    await ketik('1500000'); as.ok((await js(teks('#kkembali'))).includes('100.000'));
    await tekan('Enter');
    as.strictEqual(await js(`POS.S.tx.length+'|'+POS.S.tx[2].tunai+'|'+POS.S.tx[2].nota.slice(-3)`), '3|1400000|002', await toast());
    as.ok((await js(teks('#kstruk'))).includes('Kembali'));
    await js(`window.__unduh=[]; HTMLAnchorElement.prototype.__k=HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click=function(){window.__unduh.push(this.download+'|'+this.href.slice(0,15))}; 1`);
    await ok(klik('kasir.unduh', '[data-v="png"]')); await ok(klik('kasir.unduh', '[data-v="jpg"]'));
    as.ok(/png\|data:image\/png.*jpg\|data:image\/jpe/.test(await js(`window.__unduh.join()`)));
    await js(`HTMLAnchorElement.prototype.click=HTMLAnchorElement.prototype.__k; 1`);
    await ok(klik('kasir.selesai')); as.strictEqual(await toast(), 'LUNAS');
    // Kredit tanpa anggota dikembalikan ke kolom anggota; stok habis ditolak
    await js(`POS.S.barang.push({k:'NOL',n:'Barang Kosong',akun:'1.1.4.02',harga:1000}); 1`);
    await isi('NOL'); as.ok((await toast()).includes('habis'));
    await js(`POS.S.barang.pop(); 1`);
    await isi('BRS-5KG'); await ketik(''); await tekan('Enter'); await tekan('Enter'); await tekan('ArrowRight'); await tekan('ArrowRight'); await tekan('Enter');
    as.strictEqual(await aktif(), 'kanggota'); as.strictEqual(await js(`POS.S.tx.length`), 3);
    await tekan('Escape'); as.strictEqual(await aktif(), 'scan');
    await js(`POS.F.kasir=POS.kasirBaru(); POS.u.render(); 1`);

    // Retur penjualan 1 kg (tunai), pelunasan, setoran
    await ok(tab('Retur Penjualan'));
    await ok(set('[data-f="retur.tglJ"]', '2027-01-06')); await ok(set('[data-f="retur.refJ"]', await js(`POS.S.tx[1].id`)));
    await ok(set('[data-f="retur.qJ.0"]', '1')); await ok(klik('retur.simpanJUAL'));
    as.strictEqual(await js(`POS.S.tx.length`), 4, await toast());
    await ok(tab('Piutang & Utang'));
    await ok(set('[data-f="bayar.tgl"]', '2027-01-07')); await ok(set('[data-f="bayar.pelanggan"]', 'Bu Sri')); await ok(set('[data-f="bayar.tunai"]', '300000')); await ok(klik('bayar.terima'));
    await ok(tab('Kas & Setoran')); await ok(set('[data-f="kas.tgl"]', '2027-01-10')); await ok(set('[data-f="kas.jumlah"]', '1000000')); await ok(klik('kas.setor'));
    as.strictEqual(await js(`POS.S.tx.length`), 6, await toast());
    // Opname
    await ok(tab('Stok & Opname')); await ok(set('[data-f="opname.tgl"]', '2027-01-11')); await ok(set('[data-f="opname.fisik.BRS-5KG"]', '55')); await ok(klik('opname.simpan'));
    as.strictEqual(await js(`POS.S.tx.length`), 7, await toast());

    // Ekspor: tangkap berkas lewat createObjectURL
    await ok(tab('Sinkron & Backup'));
    as.ok(!(await js(teks('#isi'))).includes('Tidak bisa diekspor'), 'ada galat ekspor: ' + (await js(teks('#isi'))).slice(0, 400));
    await js(`window.__blob=null; var o=URL.createObjectURL; URL.createObjectURL=function(b){window.__blob=b;return o.call(URL,b)}; 1`);
    // Pratinjau tampil sebelum berkas dibuat: baris tabel jurnal = jumlah jurnal yang diekspor
    const nPra = await js(`document.querySelectorAll('table.pra')[1].querySelectorAll('tr').length - 1`);
    as.ok(nPra > 0, 'tabel pratinjau jurnal kosong');
    as.ok((await js(teks('#isi'))).includes('Pratinjau jurnal'));
    await ok(klik('x.csv')); await tidur(400);
    as.ok((await js(`window.__blob.type`)).startsWith('text/csv'), 'CSV pratinjau');
    const csvPra = await js(`window.__blob.text()`);
    as.deepStrictEqual(await js(`window.__blob.arrayBuffer().then(function(b){return Array.from(new Uint8Array(b).slice(0,3))})`), [239, 187, 191], 'CSV diawali BOM UTF-8');
    as.ok(csvPra.split('\r\n')[0].startsWith('Tanggal;No bukti;'), 'kepala CSV (berkas terakhir dibuat: mutasi bila ada)');
    await ok(klik('x.ekspor')); await tidur(600);
    const bungkus = JSON.parse(await js(`window.__blob.text()`));
    as.strictEqual(bungkus.penanda, 'kdmp-db'); as.strictEqual(bungkus.app, 'kdmp-pos');
    as.strictEqual(berkasJurnal(bungkus), nPra, 'isi berkas sama dengan pratinjau');
    as.strictEqual(bungkus.bagian.length, 1); as.strictEqual(bungkus.bagian[0].nama, 'ringkasan.pos');
    const berkas = bungkus.bagian[0].isi;
    // Lintas-validasi dengan KDMP Akuntansi
    const ctx = { unit: 'Sembako', rows, barang: barangA, mutasi: mutasiA, impor: {}, templatDikenal: ['T-UI'], coaAda: (k) => !!K.core.coa.saldoNormal[k], komponen };
    const v = await K.core.posKontrak.validasiData(berkas, ctx);
    as.deepStrictEqual(v.galat, [], JSON.stringify(v.galat));
    as.deepStrictEqual(v.peringatan, [], JSON.stringify(v.peringatan));
    as.ok(berkas.jurnal.length > 10 && berkas.mutasiStok.length >= 4);

    // Batalkan transaksi yang dirujuk retur ditolak; tanpa alasan ditolak
    await ok(tab('Riwayat Transaksi'));
    // Rentang yang sudah diunduh sebagai jurnal-pos tidak boleh dibatalkan; catatan pengiriman tersimpan
    as.ok((await js(`(POS.S.kirim || []).length`)) >= 1, 'ekspor harus mencatat rentang yang dikirim');
    as.strictEqual(await js(`POS.u.batalkanTx(POS.S.tx[1].id, 'salah catat')`), false);
    as.ok((await toast()).includes('sudah dikirim ke Akuntansi'), await toast());
    // Sebelum dikirim (catatan dikosongkan sementara), aturan lama berlaku
    const catatan = await js(`JSON.stringify(POS.S.kirim)`); await js(`POS.S.kirim = []; 1`);
    as.strictEqual(await js(`POS.u.batalkanTx(POS.S.tx[1].id, 'salah catat')`), false);
    as.ok((await toast()).includes('dirujuk'), await toast());
    as.strictEqual(await js(`POS.S.tx.length`), 7);
    // Batalkan tanpa alasan ditolak; dengan alasan berhasil, transaksi tetap tersimpan dan tampil sebagai dibatalkan
    const idSetor = await js(`(POS.S.tx.find((t) => t.jenis === 'SETOR') || {}).id || ''`);
    if (idSetor) {
      as.strictEqual(await js(`POS.u.batalkanTx(${JSON.stringify(idSetor)}, '  ')`), false);
      as.strictEqual(await js(`POS.u.batalkanTx(${JSON.stringify(idSetor)}, 'salah catat')`), true);
      as.strictEqual(await js(`POS.S.tx.length`), 7);
      as.strictEqual(await js(`POS.S.tx.find((t) => t.id === ${JSON.stringify(idSetor)}).dibatalkan.alasan`), 'salah catat');
      as.strictEqual(await js(`POS.u.batalkanTx(${JSON.stringify(idSetor)}, 'lagi')`), false, 'tidak dibatalkan dua kali');
    }
    await js(`POS.S.kirim = ${catatan}; 1`);

    // Persistensi: muat ulang halaman, data tetap ada
    await tidur(600);
    await kirim('Page.navigate', { url }); await tidur(1500);
    as.strictEqual(await js(`POS.S.tx.length`), 7);
    as.ok((await js(teks('#isi'))).length > 0);

    // Template bulan baru: transaksi lama dibuang, saldo awal tiap pihak digeser sehingga saldo tidak berubah
    const imp = K.core.posKontrak.rencanaImpor(berkas, ctx);
    const tplFeb = K.core.posKontrak.bangunTemplat({ unit: 'Sembako', tahun: 2027, bulan: 2, rows: imp.jurnal, barang: imp.barang, mutasi: imp.mutasi, coaDaftar: K.core.coa.daftar, komponen, koperasi: 'KDMP', now: '2027-02-01T08:00:00+07:00', idTemplat: 'T-FEB' });
    const saldo = () => js(`(function(){var h=POS.u.hasil();return JSON.stringify([h.piutang,h.utang])})()`);
    await js(`window.__tpl=${JSON.stringify(tplFeb)}; window.confirm=function(t){window.__tanya=t;return true}; window.alert=function(t){window.__peringatan=t}; 1`);
    await ok(tab('Sinkron & Backup'));
    // Retur lama yang mendahului transaksi asalnya: template ditolak dengan peringatan, data tetap
    await js(`POS.S.tx.push({id:'asalfeb',urut:998,tgl:'2027-02-02',jenis:'BELI',pemasok:POS.S.pemasok[0].id,faktur:'9',item:[{k:'BRS-5KG',q:1,h:66000}],cara:'tunai'},{id:'terbalik',urut:999,tgl:'2027-01-30',jenis:'RBELI',ref:'asalfeb',item:[{k:'BRS-5KG',q:1}],cara:'tunai'}); 1`);
    await ok(pilihBerkas('x.templat', 'window.__tpl', 'template-feb.json')); await tidur(400);
    as.ok((await js(`window.__peringatan||''`)).includes('Template tidak dimuat'), 'retur terbalik harus ditolak');
    as.strictEqual(await js(`POS.S.tpl.idTemplat+'|'+POS.S.tx.length`), 'T-UI|9');
    await js(`POS.S.tx.splice(-2); 1`);
    // Retur Februari atas penjualan Januari tetap terhitung sesudah ganti template
    await ok(tab('Retur Penjualan'));
    await ok(set('[data-f="retur.tglJ"]', '2027-02-01')); await ok(set('[data-f="retur.refJ"]', await js(`POS.S.tx[1].id`)));
    await ok(set('[data-f="retur.qJ.0"]', '1')); await ok(klik('retur.simpanJUAL'));
    as.strictEqual(await js(`POS.S.tx.length`), 8, await toast());
    const sebelumRetur = await saldo();
    await ok(tab('Sinkron & Backup'));
    await ok(pilihBerkas('x.templat', 'window.__tpl', 'template-feb.json')); await tidur(600);
    as.ok((await js(`window.__tanya||''`)).includes('Saldo awal piutang dan utang'), 'konfirmasi harus menyebut saldo awal');
    as.ok(!(await js(`window.__tanya||''`)).includes('di KDMP Akuntansi Rp'), 'total per pihak harus cocok: ' + await js(`window.__tanya`));
    as.strictEqual(await js(`POS.S.tpl.idTemplat+'|'+POS.S.tx.length`), 'T-FEB|1');
    as.strictEqual(await saldo(), sebelumRetur);
    as.deepStrictEqual(await js(`POS.u.hasil().galat`), []);
    // Dua harga untuk barang yang sama (data transaksi dibuat langsung): satu baris retur per harga
    as.strictEqual(await js(`POS.u.simpanTx({tgl:'2027-02-02',jenis:'JUAL',pelanggan:null,item:[{k:'BRS-5KG',q:2,harga:70000},{k:'BRS-5KG',q:2,harga:65000}],tunai:270000,bank:0,kredit:0})`), true);
    await ok(tab('Retur Penjualan')); await ok(set('[data-f="retur.tglJ"]', '2027-02-03')); await ok(set('[data-f="retur.refJ"]', await js(`POS.S.tx[1].id`)));
    as.strictEqual(await js(`document.querySelectorAll('[data-f^="retur.qJ."]').length`), 2);
    await ok(set('[data-f="retur.qJ.1"]', '3')); await ok(klik('retur.simpanJUAL'));
    as.ok((await toast()).includes('melebihi'), await toast());
    await ok(set('[data-f="retur.qJ.1"]', '1')); await ok(klik('retur.simpanJUAL'));
    as.strictEqual(await js(`JSON.stringify(POS.S.tx[2].item.map(function(x){return [x.k,x.q,x.harga]}))`), '[["BRS-5KG",1,65000]]', await toast());
    as.strictEqual(await js(`POS.u.hasil().jurnal.filter(function(r){return r.d==='2027-02-03'&&r.ak.indexOf('1.1.1.01')===0}).reduce(function(s,r){return s+r.kr},0)`), 65000);
    as.strictEqual(await js(`document.querySelectorAll('[data-f^="retur.qJ."]')[1].closest('tr').children[3].textContent`), '1');
    await js(`POS.S.tx.splice(1); POS.u.render(); POS.simpan.jadwalkan(POS.S); 1`);
    // Transaksi bertanggal di dalam saldo template ditolak
    await ok(tab('Kas & Setoran')); await ok(set('[data-f="kas.tgl"]', '2027-01-31')); await ok(set('[data-f="kas.jumlah"]', '1000')); await ok(klik('kas.setor'));
    as.ok((await toast()).includes('saldo template'), 'tanggal mundur harus ditolak: ' + await toast());
    as.strictEqual(await js(`POS.S.tx.length`), 1);
    await kirim('Page.navigate', { url }); await tidur(1500);
    as.strictEqual(await js(`POS.S.tpl.idTemplat+'|'+POS.S.tx.length`), 'T-FEB|1');
    as.strictEqual(await saldo(), sebelumRetur, 'saldo harus tersimpan');
    as.deepStrictEqual(await js(`POS.u.hasil().galat`), []);
    // Regresi: harga tidak terbawa ke barang lain, scan harus persis, opname kosong, kelebihan bayar, pelanggan direset
    await js(`POS.S.barang.push({k:'GULA',n:'Gula 1 kg',akun:'1.1.4.02',harga:18000,hargaBeli:15000}); POS.u.pergi('Kasir'); 1`);
    await ok(tab('Pembelian')); await js(`POS.F.beli.langkah='barang'; POS.u.render(); document.getElementById('bscan').focus(); 1`); await isi('GULA'); as.strictEqual(await js(`POS.F.beli.item[0].h`), 15000);
    await ok(tab('Stok & Opname')); await ok(set('[data-f="opname.fisik.GULA"]', '5')); await ok(set('[data-f="opname.fisik.GULA"]', ''));
    await ok(klik('opname.simpan')); as.ok((await toast()).includes('minimal satu'), 'kolom dikosongkan bukan stok 0: ' + await toast());
    await ok(tab('Piutang & Utang')); await ok(set('[data-f="bayar.pelanggan"]', 'Pak Budi')); await ok(set('[data-f="bayar.tunai"]', '999999999')); await ok(klik('bayar.terima'));
    as.ok((await toast()).includes('melebihi piutang'), await toast());
    // Pertukaran: backup berformat baru, restore hanya dari backup POS sendiri, impor template dari backup KDMP Akuntansi
    await ok(tab('Sinkron & Backup'));
    await js(`window.__tpl=${JSON.stringify(tplFeb)}; window.confirm=function(){return true}; DBS.bangunBagian({nama:'dagang',rev:POS.S.rev,isi:JSON.parse(JSON.stringify(POS.S))}).then(function(g){return DBS.bangunBerkas({app:DBS.APP.pos,perangkat:'dev',bagian:[g]})}).then(function(b){window.__bk=b}); PERT.bangun({app:PERT.APP.pos,rev:POS.S.rev,milik:JSON.parse(JSON.stringify(POS.S)),acuan:{}}).then(function(b){window.__bk1=b}); PERT.bangun({app:PERT.APP.akuntansi,rev:4,milik:{template:{pos:window.__tpl}}}).then(function(b){window.__akt=b}); PERT.bangun({app:PERT.APP.usp,rev:2,milik:{enkripsi:true}}).then(function(b){window.__usp=b}); 1`); await tidur(500);
    as.ok((await js(`POS.S.rev`)) > 0, 'rev harus naik setiap perubahan');
    await ok(pilihBerkas('x.pulih', 'window.__usp', 'usp.json')); await tidur(400);
    as.ok((await toast()).includes('bukan backup POS'), 'restore dari backup aplikasi lain harus ditolak: ' + await toast());
    await ok(pilihBerkas('x.imporApp', 'window.__bk', 'pos.json')); await tidur(400);
    as.ok((await toast()).includes('backup POS Sembako sendiri'), 'impor dari backup sendiri harus ditolak: ' + await toast());
    await ok(pilihBerkas('x.imporApp', 'window.__usp', 'usp.json')); await tidur(400);
    as.ok((await toast()).includes('terenkripsi') || (await toast()).includes('belum memuat') || (await toast()).includes('bagian yang dibutuhkan'), 'impor backup USP: ' + await toast());
    await ok(pilihBerkas('x.imporApp', 'window.__akt', 'akt.json')); await tidur(600);
    as.strictEqual(await js(`(POS.S.acuan&&POS.S.acuan.akuntansi||{}).rev`), 4, 'impor template dari KDMP Akuntansi: ' + await toast());
    const txSebelum = await js(`POS.S.tx.length`);
    await ok(pilihBerkas('x.pulih', 'window.__bk', 'pos.json')); await tidur(600);
    as.ok((await toast()).includes('dipulihkan'), await toast());
    as.strictEqual(await js(`POS.S.tx.length`), txSebelum);
    // Backup format lama (kdmp-pertukaran) tetap bisa dipulihkan
    await ok(pilihBerkas('x.pulih', 'window.__bk1', 'pos-lama.json')); await tidur(600);
    as.ok((await toast()).includes('dipulihkan'), 'format lama: ' + await toast());
    as.strictEqual(await js(`POS.S.tx.length`), txSebelum);
    // Backup baru berisi satu bagian dagang tanpa enkripsi dan memuat anggotaRingkas
    as.strictEqual(await js(`window.__bk.bagian.map(function(x){return x.nama+':'+('isi' in x)}).join()`), 'dagang:true');
    as.ok(await js(`Array.isArray(window.__bk.bagian[0].isi.anggotaRingkas)`));
    as.deepStrictEqual(galat, []);
    console.log('uji UI POS lolos');
    ws.close();
  } finally { chrome.kill('SIGKILL'); }
})().catch((e) => { console.error('GAGAL', e); process.exit(1); });
