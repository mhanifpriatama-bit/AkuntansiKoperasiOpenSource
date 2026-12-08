/*
 * Backup database lengkap (semua isi IndexedDB, tetap terenkripsi) dan pemulihannya.
 * Format: berkas pertukaran KDMP (core/pertukaran.js), app 'kdmp-akuntansi', milik = {kv, template?}.
 * Berkas lama {app:'kdmp-full', kv} masih dibaca (bukaKv) agar backup sebelum perubahan ini tidak hilang.
 */
(function (KDMP) {
  'use strict';
  const kv = KDMP.storage.kv;
  const ID = KDMP.config.aplikasi.idTeknis.backup;
  const rev = () => Math.floor(Date.now() / 1000); // ASUMSI: revisi KDMP Akuntansi = detik pembuatan; tidak ada penghitung revisi terpisah

  /** @param {{pos?:object, usp?:object}} [template] template aktif (bila ada unit terbuka) untuk diimpor POS/USP
   *  @returns {Promise<{nama:string, isi:string}>} */
  async function buatBerkas(template) {
    const o = await kv.all();
    delete o.lastbak;
    const milik = { kv: o };
    if (template && (template.pos || template.usp)) milik.template = template;
    const b = await globalThis.PERT.bangun({ app: globalThis.PERT.APP.akuntansi, rev: rev(), milik });
    return { nama: 'KDMP_akuntansi_backup_' + new Date().toISOString().slice(0, 10) + '.json', isi: JSON.stringify(b) };
  }

  const tandaiSudahBackup = () => kv.set('lastbak', Date.now());

  /** Mengambil {kv} dari objek backup format baru maupun lama; null bila bukan backup lengkap. */
  function bukaKv(o) {
    if (o && o.app == ID && o.kv && o.kv.meta) return o;
    if (
      o &&
      o.penanda === globalThis.PERT.PENANDA &&
      o.app === globalThis.PERT.APP.akuntansi &&
      o.milik &&
      o.milik.kv &&
      o.milik.kv.meta
    )
      return { app: ID, kv: o.milik.kv };
    return null;
  }

  /** Memeriksa teks berkas untuk Restore. Berkas format baru diperiksa penuh; format lama diterima apa adanya.
   *  @returns {Promise<{kv:object, peringatan:string[]}>} melempar Error berisi pesan untuk pengguna bila ditolak */
  async function bacaBerkas(teks) {
    let o;
    try {
      o = JSON.parse(teks);
    } catch (e) {
      throw new Error('Berkas bukan JSON yang valid.');
    }
    if (o && o.app == ID) {
      if (!bukaKv(o)) throw new Error('Berkas backup lama tidak lengkap.');
      return { kv: o.kv, peringatan: ['Ini backup format lama (sebelum format pertukaran).'] };
    }
    const r = await globalThis.PERT.periksa(teks, { aksi: 'restore', app: globalThis.PERT.APP.akuntansi });
    if (!r.ok) throw new Error(r.galat[0]);
    const b = bukaKv(r.berkas);
    if (!b) throw new Error('Isi backup KDMP Akuntansi tidak lengkap.');
    return { kv: b.kv, peringatan: r.peringatan };
  }

  /** Mengganti seluruh data dengan isi backup; data yang tidak ada di backup ikut terhapus. */
  const pulihkan = (o) => kv.gantiSemua(o.kv);

  KDMP.storage.backup = { buatBerkas, tandaiSudahBackup, bacaBerkas, bukaKv, pulihkan };
})(globalThis.KDMP);
