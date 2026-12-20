/*
 * Impor dari aplikasi lain (USP, POS) berformat pertukaran, dan panel "Backup, Restore-Impor" di tab Data.
 * Backup dan Restore ada di app/cadangan.js. Rancangan: docs/rancangan-pertukaran-data.md.
 * Sumber berkas menentukan aksi: backup KDMP Akuntansi dipulihkan; berkas POS/USP diimpor.
 * Impor hanya membaca milik.dataKontrak (berkas data kontrak POS/USP).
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
    const pwa = KDMP.app.cadangan.modePwa();
    const serahPos = pwa && !app.konsol && kotakUnit.includes('posbox') ? `<button class=p ${klik('backup.serahPos')}>Kirim template ke POS (perangkat ini)</button> ` : '';
    // Mode PWA: jalur satu perangkat jadi utama; Restore - Impor lewat berkas dilipat di "Lanjutan".
    const restoreImpor = `<label>Restore - Impor <input type=file accept=.json ${ubah('pertukaran.restoreImpor')}></label>`;
    return `<h4>Backup dan Restore - Impor</h4><div class=bar>${serahPos}<button class=p ${klik('backup.unduh')}>Backup (.json)</button>${pwa ? '' : restoreImpor}</div>${pwa ? `<details><summary>Lanjutan: Restore - Impor lewat berkas</summary><div class=bar>${restoreImpor}</div></details>` : ''}
<p class=c>Nama berkas backup: <b>backup-akuntansi-usp-tttt-bb-hh.json</b> (unit USP) atau <b>backup-akuntansi-pos-…</b> (unit Sembako). Berkas ini juga menjadi <b>template</b> untuk aplikasi USP/POS. Pilih backup unit ini untuk Restore, atau <b>jurnal-usp-…json</b> / <b>jurnal-pos-…json</b> untuk impor transaksi. ${app.konsol ? 'Backup Admin memuat seluruh database; Restore mengganti database Admin.' : 'Restore hanya menerima backup unit ini; impor POS/USP memasukkan transaksi ke unit yang sedang dibuka.'} Impor aman diulang: baris <b>POS-</b>/<b>USP-</b> pada rentang yang sama diganti.</p><div id=imporbox></div>${kotakUnit}`;
  }

  async function impor(berkas) {
    if (!berkas) return;
    tampil('');
    if (app.konsol || !app.unit) return tampil('<p class=no>Buka unit USP atau Sembako dulu, lalu impor.</p>');
    const teks = await berkas.text();
    let db2 = false;
    try {
      db2 = JSON.parse(teks).penanda === globalThis.DBS.PENANDA;
    } catch (e) {}
    if (db2) return imporDb(teks, berkas.name);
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

  /** Berkas kdmp-db (format 2) dari USP atau POS: hanya bagian ringkasan.usp / ringkasan.pos yang diposting; isinya data kontrak yang sama dengan format lama. */
  async function imporDb(teks, namaBerkas) {
    const D = globalThis.DBS;
    const r = await D.periksa(teks, { aksi: 'impor', app: D.APP.akuntansi });
    if (!r.ok) return tampil(`<p class=no>${esc(r.galat[0])}</p>`);
    const b = r.berkas,
      nama = D.NAMA[b.app],
      bagian = b.bagian.find((x) => x.nama === 'ringkasan.usp' || x.nama === 'ringkasan.pos');
    if (b.app !== D.APP.usp && b.app !== D.APP.pos)
      return tampil(`<p class=no>Berkas dari ${esc(nama)} tidak berisi data yang bisa diimpor sebagai transaksi.</p>`);
    if (!bagian)
      return tampil(`<p class=no>Berkas ${esc(nama)} ini tidak memuat ringkasan transaksi (ringkasan.${b.app === D.APP.usp ? 'usp' : 'pos'}). Minta berkas data untuk KDMP Akuntansi.</p>`);
    if (b.app === D.APP.usp && app.unit !== 'USP')
      return tampil('<p class=no>Berkas dari USP hanya bisa diimpor di unit USP.</p>');
    if (b.app === D.APP.pos && !KDMP.core.unit.punyaPersediaan(app.unit))
      return tampil('<p class=no>Berkas dari POS hanya bisa diimpor di unit yang memakai persediaan (Sembako).</p>');
    if (r.peringatan.length) tampil(`<p class=c>${r.peringatan.map(esc).join('<br>')}</p>`);
    await (b.app === D.APP.pos ? KDMP.app.imporPos : KDMP.app.imporUsp).proses(bagian.isi, namaBerkas);
  }

  async function restoreImpor(el) {
    const berkas = el.files && el.files[0];
    el.value = '';
    if (!berkas) return;
    let o;
    try {
      o = JSON.parse(await berkas.text());
    } catch (e) {
      return tampil('<p class=no>Berkas bukan JSON yang valid.</p>');
    }
    // Backup database KDMP (format baru maupun lama) dipulihkan; file aplikasi lain diimpor.
    if (KDMP.storage.backup.bukaKv(o)) return KDMP.app.cadangan.pulihDariBerkas(berkas);
    return impor(berkas);
  }

  KDMP.ui.aksi.daftar({ 'pertukaran.restoreImpor': (el) => restoreImpor(el) });
  KDMP.app.pertukaran = { html };
})(globalThis.KDMP);
