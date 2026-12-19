/*
 * Impor data POS dan pembuatan template POS (unit yang memakai persediaan). Dipanggil oleh app/pertukaran.js (Impor) dan app/cadangan.js (template dalam Backup);
 * tidak punya tombol sendiri. Kontraknya ada di core/pos-kontrak.
 * Alur impor: pilih berkas -> validasi -> pratinjau -> konfirmasi -> titik pulih otomatis -> terapkan (idempoten) -> catat batch.
 */
(function (KDMP) {
  'use strict';
  const { esc, rupiah, tanggalId } = KDMP.core.format;
  const { klik, ubah } = KDMP.ui.aksi;
  const app = KDMP.app.state;
  const K = () => KDMP.core.posKontrak;
  let tertunda = null; // {pos, rencana, namaBerkas} hasil validasi yang menunggu konfirmasi

  const aktif = () => !app.konsol && KDMP.core.unit.punyaPersediaan(app.unit);
  const kotak = () => document.getElementById('posbox');
  const tampil = (h) => {
    const e = kotak();
    if (e) e.innerHTML = h;
  };
  const ctxData = (extra) =>
    Object.assign(
      {
        unit: app.unit,
        rows: app.data.rows,
        barang: KDMP.app.sub('pb'),
        mutasi: KDMP.app.sub('pm'),
        impor: app.data.imporPos || {},
        templatDikenal: app.data.templatPos || [],
        coaAda: (k) => !!KDMP.core.coa.saldoNormal[k],
        komponen: KDMP.config.komponenArusKas,
      },
      extra || {},
    );
  const fifo = () => KDMP.core.persediaan.metodeUnit(app.data) === 'FIFO';
  const wajibFifo = () =>
    alert(
      'Pertukaran data POS memakai metode FIFO. Ubah dulu di BP Persediaan > Master Barang > "Metode biaya persediaan".',
    );

  function html() {
    if (!aktif()) return '';
    setTimeout(spanduk, 0); // kotak sudah ada di halaman setelah tab dirender
    return '<div id=posbox></div>';
  }

  // ---- Serah dari POS di perangkat yang sama (database bersama kdmp-serah, ditulis POS lewat tombol "Jurnalkan ke Akuntansi")
  const bukaSerah = () =>
    new Promise((ok, no) => {
      if (!globalThis.indexedDB) return no(new Error('tanpa IndexedDB'));
      const r = indexedDB.open('kdmp-serah', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  const operasiSerah = async (mode, fn) => {
    const db = await bukaSerah();
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('s', mode);
        const q = fn(t.objectStore('s'));
        t.oncomplete = () => ok(q && q.result);
        t.onerror = () => no(t.error);
      });
    } finally {
      db.close();
    }
  };
  const bacaSerah = () => operasiSerah('readonly', (o) => o.get('pos')).catch(() => null);
  const hapusSerah = () => operasiSerah('readwrite', (o) => o.delete('pos')).catch(() => {});

  async function spanduk() {
    const e = kotak();
    if (!e || e.innerHTML) return;
    const h = await bacaSerah();
    if (!h || !h.pos || !kotak() || kotak().innerHTML) return;
    const p = h.pos;
    tampil(
      `<div class=card><h4>Data dari POS di perangkat ini</h4><p>Unit ${esc(p.unit)} · ${tanggalId(p.periode.dari)} s.d. ${tanggalId(p.periode.sampai)} · ${p.jurnal.length} baris jurnal, ${p.mutasiStok.length} mutasi stok.</p><div class=bar><button class=p ${klik('pos.serah')}>Tinjau dan impor</button><button ${klik('pos.serahBuang')}>Abaikan</button></div></div>`,
    );
  }

  async function tinjauSerah() {
    const h = await bacaSerah();
    if (!h || !h.pos) return tampil('<p class=c>Tidak ada data dari POS.</p>');
    await proses(h.pos, 'dari POS di perangkat ini');
    if (tertunda) tertunda.serah = true;
  }

  const idBaru = () => (globalThis.crypto.randomUUID && globalThis.crypto.randomUUID()) || String(Date.now());
  const FIFO_PESAN =
    'POS memakai metode FIFO. Ubah dulu di BP Persediaan > Master Barang > "Metode biaya persediaan".';

  /** Template POS dari data satu unit (dibuka unit itu sendiri atau oleh Admin). Melempar bila unit belum FIFO. */
  function templatDari(unit, d, tahun, bulan) {
    if (KDMP.core.persediaan.metodeUnit(d) !== 'FIFO') throw new Error(FIFO_PESAN);
    const sub = d.sub || {};
    return K().bangunTemplat({
      unit,
      tahun: +tahun,
      bulan: +bulan,
      rows: d.rows || [],
      barang: sub.pb || [],
      mutasi: sub.pm || [],
      coaDaftar: KDMP.core.coa.daftar,
      komponen: KDMP.config.komponenArusKas,
      koperasi: KDMP.config.aplikasi.namaLengkap,
      now: new Date().toISOString(),
      idTemplat: idBaru(),
    });
  }

  /** Template untuk POS (dikirim lewat backup KDMP Akuntansi). null bila unit tidak memakai POS; melempar bila belum FIFO. */
  async function buatTemplat() {
    if (!aktif()) return null;
    const t = templatDari(app.unit, app.data, app.data.tahun, KDMP.app.bulan());
    app.data.templatPos = (app.data.templatPos || []).concat(t.idTemplat);
    KDMP.app.simpan.jadwalkan();
    return t;
  }

  const daftar = (a, kelas) =>
    a.length
      ? `<ul class=${kelas}>${a
          .slice(0, 50)
          .map((x) => `<li>${esc(x.pesan)}${x.baris ? ' <span class=c>(baris ' + x.baris + ')</span>' : ''}</li>`)
          .join('')}${a.length > 50 ? `<li>… dan ${a.length - 50} lainnya</li>` : ''}</ul>`
      : '';

  function pratinjau(pos, v, r, nama) {
    const s = r.ringkasan;
    let h = `<h4>Pratinjau impor: ${esc(nama)}</h4><p class=c>Batch ${esc(pos.idBatch)} · rentang ${tanggalId(pos.periode.dari)} s.d. ${tanggalId(pos.periode.sampai)}</p>`;
    if (v.galat.length) h += `<p class=no><b>${v.galat.length} galat — impor ditolak:</b></p>` + daftar(v.galat, 'no');
    if (v.peringatan.length)
      h += `<p><b>${v.peringatan.length} peringatan</b> (tidak menghalangi impor):</p>` + daftar(v.peringatan, 'c');
    if (!v.galat.length) {
      h += `<table><tr><th>Baris jurnal baru</th><th>Diganti</th><th>Dihapus</th><th>Mutasi stok baru</th><th>Mutasi POS lama dihapus</th><th>Total debit</th><th>Total kredit</th></tr><tr><td class=n>${s.jurnalBaru}</td><td class=n>${s.jurnalDiganti}</td><td class=n>${s.jurnalDihapus}</td><td class=n>${s.mutasiBaru}</td><td class=n>${s.mutasiDihapus}</td><td class=n>${rupiah(s.totalDebit)}</td><td class=n>${rupiah(s.totalKredit)}</td></tr></table>`;
      h +=
        '<table><tr><th>Jenis transaksi</th><th>Baris</th><th>Debit</th><th>Kredit</th></tr>' +
        Object.keys(s.perJenis)
          .map(
            (j) =>
              `<tr><td>${esc(j)}</td><td class=n>${s.perJenis[j].baris}</td><td class=n>${rupiah(s.perJenis[j].debit)}</td><td class=n>${rupiah(s.perJenis[j].kredit)}</td></tr>`,
          )
          .join('') +
        '</table>';
      if (s.barangBaru.length)
        h += `<p>Barang baru ditambahkan ke Master Barang: <b>${s.barangBaru.map(esc).join(', ')}</b>. Periksa akun persediaannya.</p>`;
      h += `<div class=bar><button class=p ${klik('pos.terapkan')}>Terapkan impor</button><button ${klik('pos.batal')}>Batal</button></div><p class=c>Sebelum diterapkan, titik pulih otomatis dibuat ("Sebelum impor POS ${esc(pos.idBatch)}").</p>`;
    }
    tampil(h);
  }

  async function impor(el) {
    const berkas = el.files && el.files[0];
    el.value = '';
    tertunda = null;
    if (!berkas) return;
    if (!fifo()) return wajibFifo();
    let pos;
    try {
      pos = JSON.parse(await berkas.text());
    } catch (e) {
      return tampil('<p class=no>Berkas bukan JSON yang valid.</p>');
    }
    return proses(pos, berkas.name);
  }

  /** Memvalidasi data POS (berkas kontrak) lalu menampilkan pratinjau; dipakai Impor pertukaran. */
  async function proses(pos, nama) {
    if (!fifo()) return wajibFifo();
    tertunda = null;
    const ctx = ctxData();
    const v = await K().validasiData(pos, ctx);
    if (v.galat.some((g) => ['FORMAT', 'VERSI', 'PERIODE'].includes(g.kode))) return tampil(daftar(v.galat, 'no'));
    const r = K().rencanaImpor(pos, ctx);
    if (!v.galat.length) tertunda = { pos, namaBerkas: nama };
    pratinjau(pos, v, r, nama);
  }

  async function terapkan() {
    if (!tertunda) return;
    const { pos, namaBerkas, serah } = tertunda;
    tertunda = null;
    const r = K().rencanaImpor(pos, ctxData());
    await KDMP.app.simpan.saatIni();
    const lama = await KDMP.storage.kv.get(app.kunci.KEY);
    if (lama) await KDMP.storage.titikPulih.buat(app.unit, 'Sebelum impor POS ' + pos.idBatch, lama);
    app.data.rows = r.jurnal;
    app.data.sub.pm = r.mutasi;
    app.data.sub.pb = r.barang;
    app.data.imporPos = app.data.imporPos || {};
    app.data.imporPos[pos.idBatch] = {
      ts: Date.now(),
      dari: pos.periode.dari,
      sampai: pos.periode.sampai,
      dibuat: pos.dibuat,
      namaBerkas,
    };
    KDMP.app.simpan.jadwalkan();
    if (serah) await hapusSerah();
    const s = r.ringkasan;
    tampil(
      `<p class=ok><b>Impor selesai.</b> ${s.jurnalBaru + s.jurnalDiganti} baris jurnal dan ${s.mutasiBaru} mutasi stok dari batch ${esc(pos.idBatch)} diterapkan. Buka tab Jurnal, BP Persediaan, dan Neraca untuk memeriksa.</p>`,
    );
  }

  KDMP.ui.aksi.daftar({
    'pos.impor': (el) => impor(el),
    'pos.terapkan': () => terapkan(),
    'pos.serah': () => tinjauSerah(),
    'pos.serahBuang': async () => {
      await hapusSerah();
      tampil('<p class=c>Data dari POS diabaikan.</p>');
    },
    'pos.batal': () => {
      tertunda = null;
      tampil('<p class=c>Impor dibatalkan. Tidak ada data yang berubah.</p>');
    },
  });

  KDMP.app.imporPos = { html, buatTemplat, templatDari, proses };
})(globalThis.KDMP);
