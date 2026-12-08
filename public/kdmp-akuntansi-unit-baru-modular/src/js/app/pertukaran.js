/*
 * Impor dari aplikasi lain (USP, POS) berformat pertukaran, dan panel "Backup, Restore, Impor" di tab Data.
 * Backup dan Restore ada di app/cadangan.js. Rancangan: docs/rancangan-pertukaran-data.md.
 * Impor hanya menerima backup aplikasi lain. Bagian yang dipakai: milik.dataKontrak (berkas data kontrak POS/USP).
 * ASUMSI: backup USP yang terenkripsi penuh belum bisa dibaca di sini; USP/POS menyediakan berkas data
 * berformat pertukaran (milik.dataKontrak) sampai keputusan varian "untuk dibagikan" ditetapkan pengurus.
 */
(function (KDMP) {
  'use strict';
  const { klik, ubah } = KDMP.ui.aksi;
  const app = KDMP.app.state;
  const P = () => globalThis.PERT;
  const kotak = () => document.getElementById('imporbox');
  const tampil = (h) => {
    const e = kotak();
    if (e) e.innerHTML = h;
  };
  const esc = KDMP.core.format.esc;

  function html() {
    const kotakUnit = app.konsol ? '' : KDMP.app.imporPos.html() + KDMP.app.imporUsp.html();
    return `<h4>Backup, Restore, dan Impor</h4><div class=bar><button class=p ${klik('backup.unduh')}>Backup (.json)</button><label>Restore ${app.konsol ? 'dari backup Admin' : 'dari backup unit ' + esc(app.unit)} <input type=file accept=.json ${ubah('backup.pulihkan')}></label><label>Impor dari POS / USP <input type=file accept=.json ${ubah('pertukaran.impor')}></label></div>
<p class=c>Nama berkas <b>kdmp_akuntansi.ddmmyy.json</b> (tanggal sistem). ${app.konsol ? 'Backup Admin memuat seluruh database; Restore hanya menerima backup Admin.' : 'Backup unit hanya memuat data unit ini (dan template POS/USP bila ada); Restore hanya menerima backup unit ini dan memakai sandi unit yang sama saat backup dibuat. Titik pulih dibuat otomatis sebelum restore.'} Impor hanya menerima backup/berkas POS atau USP, dan hanya mengambil data transaksinya; aman diulang (baris <b>POS-</b>/<b>USP-</b> pada rentang yang sama diganti).</p><div id=imporbox></div>${kotakUnit}`;
  }

  async function impor(el) {
    const berkas = el.files && el.files[0];
    el.value = '';
    if (!berkas) return;
    tampil('');
    if (app.konsol || !app.unit) return tampil('<p class=no>Buka unit USP atau Sembako dulu, lalu impor.</p>');
    const teks = await berkas.text();
    const r = await P().periksa(teks, { aksi: 'impor', app: P().APP.akuntansi, bagian: ['dataKontrak'] });
    if (!r.ok) return tampil(`<p class=no>${esc(r.galat[0])}</p>`);
    const b = r.berkas,
      nama = P().NAMA[b.app];
    if (b.app === P().APP.usp && app.unit !== 'USP')
      return tampil('<p class=no>Berkas dari USP hanya bisa diimpor di unit USP.</p>');
    if (b.app === P().APP.pos && !KDMP.core.unit.punyaPersediaan(app.unit))
      return tampil('<p class=no>Berkas dari POS hanya bisa diimpor di unit yang memakai persediaan (Sembako).</p>');
    if (!b.milik || !b.milik.dataKontrak)
      return tampil(
        `<p class=no>Backup ${esc(nama)} ini tidak memuat data transaksi yang bisa diimpor${b.milik && b.milik.enkripsi ? ' (terenkripsi)' : ''}. Minta berkas data untuk KDMP Akuntansi dari ${esc(nama)}.</p>`,
      );
    if (r.peringatan.length) tampil(`<p class=c>${r.peringatan.map(esc).join('<br>')}</p>`);
    await (b.app === P().APP.pos ? KDMP.app.imporPos : KDMP.app.imporUsp).proses(b.milik.dataKontrak, berkas.name);
  }

  KDMP.ui.aksi.daftar({ 'pertukaran.impor': (el) => impor(el) });
  KDMP.app.pertukaran = { html };
})(globalThis.KDMP);
