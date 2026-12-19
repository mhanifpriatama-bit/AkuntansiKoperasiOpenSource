/*
 * Impor data USP dan pembuatan template USP (unit USP). Dipanggil oleh app/pertukaran.js (Impor) dan app/cadangan.js (template dalam Backup); tanpa tombol sendiri. Kontraknya ada di core/usp-kontrak.
 * Alur impor: pilih berkas -> validasi -> pratinjau -> konfirmasi -> titik pulih otomatis -> terapkan (idempoten) -> catat batch.
 */
(function (KDMP) {
  'use strict';
  const { esc, rupiah, tanggalId } = KDMP.core.format;
  const { klik, ubah } = KDMP.ui.aksi;
  const app = KDMP.app.state;
  const K = () => KDMP.core.uspKontrak;
  let tertunda = null; // {usp, namaBerkas} hasil validasi yang menunggu konfirmasi

  const aktif = () => !app.konsol && app.unit === 'USP';
  const kotak = () => document.getElementById('uspbox');
  const tampil = (h) => {
    const e = kotak();
    if (e) e.innerHTML = h;
  };
  const ctxData = () => ({
    unit: app.unit,
    rows: app.data.rows,
    impor: app.data.imporUsp || {},
    templatDikenal: app.data.templatUsp || [],
    coaAda: (k) => !!KDMP.core.coa.saldoNormal[k],
    komponen: KDMP.config.komponenArusKas,
  });

  function html() {
    if (!aktif()) return '';
    setTimeout(spanduk, 0); // kotak sudah ada di halaman setelah tab dirender
    return '<div id=uspbox></div>';
  }

  // ---- Serah dari USP di perangkat yang sama (database bersama kdmp-serah, ditulis USP lewat tombol "Jurnalkan ke Akuntansi")
  const operasiSerah = (mode, fn) =>
    new Promise((ok, no) => {
      if (!globalThis.indexedDB) return no(new Error('tanpa IndexedDB'));
      const r = indexedDB.open('kdmp-serah', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onerror = () => no(r.error);
      r.onsuccess = () => {
        const db = r.result;
        const t = db.transaction('s', mode);
        const q = fn(t.objectStore('s'));
        t.oncomplete = () => (db.close(), ok(q && q.result));
        t.onerror = () => (db.close(), no(t.error));
      };
    });
  const bacaSerah = () => operasiSerah('readonly', (o) => o.get('usp')).catch(() => null);
  const hapusSerah = () => operasiSerah('readwrite', (o) => o.delete('usp')).catch(() => {});

  async function spanduk() {
    const e = kotak();
    if (!e || e.innerHTML) return;
    const h = await bacaSerah();
    if (!h || !h.usp || !kotak() || kotak().innerHTML) return;
    const u = h.usp;
    tampil(
      `<div class=card><h4>Data dari USP di perangkat ini</h4><p>${tanggalId(u.periode.dari)} s.d. ${tanggalId(u.periode.sampai)} · ${(u.jurnal || []).length} baris jurnal.</p><div class=bar><button class=p ${klik('usp.serah')}>Tinjau dan impor</button><button ${klik('usp.serahBuang')}>Abaikan</button></div></div>`,
    );
  }

  async function tinjauSerah() {
    const h = await bacaSerah();
    if (!h || !h.usp) return tampil('<p class=c>Tidak ada data dari USP.</p>');
    await proses(h.usp, 'dari USP di perangkat ini');
    if (tertunda) tertunda.serah = true;
  }

  const idBaru = () => (globalThis.crypto.randomUUID && globalThis.crypto.randomUUID()) || String(Date.now());

  /** Template USP dari data satu unit (dibuka unit itu sendiri atau oleh Admin). Tidak mengubah data apa pun. */
  function templatDari(unit, d, tahun, bulan) {
    const id = idBaru();
    return K().bangunTemplat({
      unit,
      tahun: +tahun,
      bulan: +bulan,
      rows: d.rows || [],
      coaDaftar: KDMP.core.coa.daftar,
      komponen: KDMP.config.komponenArusKas,
      koperasi: KDMP.config.aplikasi.namaLengkap,
      now: new Date().toISOString(),
      idTemplat: id,
    });
  }

  /** Template untuk USP (dikirim lewat backup KDMP Akuntansi). null bila unit bukan USP. */
  async function buatTemplat() {
    if (!aktif()) return null;
    const t = templatDari(app.unit, app.data, app.data.tahun, KDMP.app.bulan());
    app.data.templatUsp = (app.data.templatUsp || []).concat(t.idTemplat);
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

  function pratinjau(usp, v, r, nama) {
    const s = r.ringkasan;
    let h = `<h4>Pratinjau impor: ${esc(nama)}</h4><p class=c>Batch ${esc(usp.idBatch)} · rentang ${tanggalId(usp.periode.dari)} s.d. ${tanggalId(usp.periode.sampai)}</p>`;
    if (v.galat.length) h += `<p class=no><b>${v.galat.length} galat — impor ditolak:</b></p>` + daftar(v.galat, 'no');
    if (v.peringatan.length)
      h += `<p><b>${v.peringatan.length} peringatan</b> (tidak menghalangi impor):</p>` + daftar(v.peringatan, 'c');
    if (!v.galat.length) {
      h += `<table><tr><th>Baris jurnal baru</th><th>Diganti</th><th>Dihapus</th><th>Total debit</th><th>Total kredit</th></tr><tr><td class=n>${s.jurnalBaru}</td><td class=n>${s.jurnalDiganti}</td><td class=n>${s.jurnalDihapus}</td><td class=n>${rupiah(s.totalDebit)}</td><td class=n>${rupiah(s.totalKredit)}</td></tr></table>`;
      h +=
        '<table><tr><th>Jenis transaksi</th><th>Baris</th><th>Debit</th><th>Kredit</th></tr>' +
        Object.keys(s.perJenis)
          .map(
            (j) =>
              `<tr><td>${esc(j)}</td><td class=n>${s.perJenis[j].baris}</td><td class=n>${rupiah(s.perJenis[j].debit)}</td><td class=n>${rupiah(s.perJenis[j].kredit)}</td></tr>`,
          )
          .join('') +
        '</table>';
      h += `<div class=bar><button class=p ${klik('usp.terapkan')}>Terapkan impor</button><button ${klik('usp.batal')}>Batal</button></div><p class=c>Sebelum diterapkan, titik pulih otomatis dibuat ("Sebelum impor USP ${esc(usp.idBatch)}").</p>`;
    }
    tampil(h);
  }

  async function impor(el) {
    const berkas = el.files && el.files[0];
    el.value = '';
    tertunda = null;
    if (!berkas) return;
    let usp;
    try {
      usp = JSON.parse(await berkas.text());
    } catch (e) {
      return tampil('<p class=no>Berkas bukan JSON yang valid.</p>');
    }
    return proses(usp, berkas.name);
  }

  /** Memvalidasi data USP (berkas kontrak) lalu menampilkan pratinjau; dipakai Impor pertukaran. */
  async function proses(usp, nama) {
    tertunda = null;
    const ctx = ctxData();
    const v = await K().validasiData(usp, ctx);
    if (v.galat.some((g) => ['APP', 'VERSI', 'PERIODE'].includes(g.kode))) return tampil(daftar(v.galat, 'no'));
    const r = K().rencanaImpor(usp, ctx);
    if (!v.galat.length) tertunda = { usp, namaBerkas: nama };
    pratinjau(usp, v, r, nama);
  }

  async function terapkan() {
    if (!tertunda) return;
    const { usp, namaBerkas, serah } = tertunda;
    tertunda = null;
    const r = K().rencanaImpor(usp, ctxData());
    await KDMP.app.simpan.saatIni();
    const lama = await KDMP.storage.kv.get(app.kunci.KEY);
    if (lama) await KDMP.storage.titikPulih.buat(app.unit, 'Sebelum impor USP ' + usp.idBatch, lama);
    app.data.rows = r.jurnal;
    app.data.imporUsp = app.data.imporUsp || {};
    app.data.imporUsp[usp.idBatch] = {
      ts: Date.now(),
      dari: usp.periode.dari,
      sampai: usp.periode.sampai,
      dibuat: usp.dibuat,
      namaBerkas,
    };
    KDMP.app.simpan.jadwalkan();
    if (serah) await hapusSerah();
    const s = r.ringkasan;
    tampil(
      `<p class=ok><b>Impor selesai.</b> ${s.jurnalBaru + s.jurnalDiganti} baris jurnal dari batch ${esc(usp.idBatch)} diterapkan. Buka tab Jurnal, Neraca, dan Arus Kas untuk memeriksa.</p>`,
    );
  }

  KDMP.ui.aksi.daftar({
    'usp.impor': (el) => impor(el),
    'usp.terapkan': () => terapkan(),
    'usp.serah': () => tinjauSerah(),
    'usp.serahBuang': async () => {
      await hapusSerah();
      tampil('<p class=c>Data dari USP diabaikan.</p>');
    },
    'usp.batal': () => {
      tertunda = null;
      tampil('<p class=c>Impor dibatalkan. Tidak ada data yang berubah.</p>');
    },
  });

  KDMP.app.imporUsp = { html, buatTemplat, templatDari, proses };
})(globalThis.KDMP);
