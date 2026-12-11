/*
 * Backup database dan pemulihannya (tetap terenkripsi). Nama berkas: backup-akuntansi[-usp|-pos]-tttt-bb-hh.json (tanggal sistem).
 * Format: berkas pertukaran KDMP (core/pertukaran.js), app 'kdmp-akuntansi', milik = {sumber, kv, template?}.
 * milik.sumber: akuntansi_admin (seluruh database), akuntansi_<unit> (hanya data unit itu); nanti juga pos dan usp.
 * Berkas tanpa sumber dianggap akuntansi_admin.
 * Berkas lama {app:'kdmp-full', kv} masih dibaca (bukaKv) agar backup sebelum perubahan ini tidak hilang.
 */
(function (KDMP) {
  'use strict';
  const kv = KDMP.storage.kv;
  const ID = KDMP.config.aplikasi.idTeknis.backup;
  const rev = () => Math.floor(Date.now() / 1000); // ASUMSI: revisi KDMP Akuntansi = detik pembuatan; tidak ada penghitung revisi terpisah

  const SUMBER_ADMIN = 'akuntansi_admin';
  const sumberUnit = (u) => (!u || u === 'KONSOL' ? SUMBER_ADMIN : 'akuntansi_' + String(u).toLowerCase());
  const dua = (n) => String(n).padStart(2, '0');
  /**
   * Akhiran nama menurut unit yang dibuka: Admin/Konsolidasi tanpa akhiran, USP '-usp', Sembako '-pos' (dipakai sebagai template POS),
   * unit tambahan '-<kode unit huruf kecil>'.
   */
  const akhiranUnit = (u) => (!u || u === 'KONSOL' ? '' : u === 'USP' ? '-usp' : u === 'Sembako' ? '-pos' : '-' + String(u).toLowerCase());
  /** backup-akuntansi[-usp|-pos]-tttt-bb-hh.json dari tanggal sistem (zona waktu perangkat). */
  const namaBerkas = (unit, d = new Date()) =>
    'backup-akuntansi' + akhiranUnit(unit) + '-' + d.getFullYear() + '-' + dua(d.getMonth() + 1) + '-' + dua(d.getDate()) + '.json';

  /** Bagian database yang dibawa backup unit: data unit itu, kunci pembungkusnya (agar bisa dibuka dengan sandi unit
   *  atau sandi Admin), dan definisi unit bila unit tambahan. Data unit lain tidak ikut. */
  function irisUnit(semua, unit) {
    const o = {};
    const m = semua.meta;
    if (m && m.units && m.units[unit]) o.meta = Object.assign({}, m, { units: { [unit]: m.units[unit] } });
    if (semua['d_' + unit] !== undefined) o['d_' + unit] = semua['d_' + unit];
    if (Array.isArray(semua.units_custom)) {
      const df = semua.units_custom.filter((x) => x && x.kode === unit);
      if (df.length) o.units_custom = df;
    }
    return o;
  }

  /** @param {object} [db] berkas kdmp-db (bagian koperasi, akun, posting) yang ikut dibawa di milik.db
   *  @param {{pos?:object, usp?:object}} [template] template aktif (bila ada unit terbuka) untuk diimpor POS/USP
   *  @param {string} [unit] unit yang sedang login; tanpa unit atau 'KONSOL' = backup Admin (seluruh database)
   *  @returns {Promise<{nama:string, isi:string, sumber:string}>} */
  async function buatBerkas(template, unit, db) {
    const semua = await kv.all();
    delete semua.lastbak;
    const sumber = sumberUnit(unit);
    const milik = { sumber, kv: sumber === SUMBER_ADMIN ? semua : irisUnit(semua, unit) };
    if (template && (template.pos || template.usp)) milik.template = template;
    if (db) milik.db = db; // berkas kdmp-db: bagian koperasi, akun, posting (terbuka/internal)
    const b = await globalThis.PERT.bangun({ app: globalThis.PERT.APP.akuntansi, rev: rev(), milik });
    return { nama: namaBerkas(unit), isi: JSON.stringify(b), sumber };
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
      return { app: ID, kv: o.milik.kv, sumber: o.milik.sumber || SUMBER_ADMIN };
    return null;
  }

  /** Memeriksa teks berkas untuk Restore. Berkas format baru diperiksa penuh; format lama diterima apa adanya.
   *  @returns {Promise<{kv:object, sumber:string, peringatan:string[]}>} melempar Error berisi pesan untuk pengguna bila ditolak */
  async function bacaBerkas(teks) {
    let o;
    try {
      o = JSON.parse(teks);
    } catch (e) {
      throw new Error('Berkas bukan JSON yang valid.');
    }
    if (o && o.app == ID) {
      if (!bukaKv(o)) throw new Error('Berkas backup lama tidak lengkap.');
      return { kv: o.kv, sumber: SUMBER_ADMIN, peringatan: ['Ini backup format lama (sebelum format pertukaran).'] };
    }
    const r = await globalThis.PERT.periksa(teks, { aksi: 'restore', app: globalThis.PERT.APP.akuntansi });
    if (!r.ok) throw new Error(r.galat[0]);
    const b = bukaKv(r.berkas);
    if (!b) throw new Error('Isi backup KDMP Akuntansi tidak lengkap.');
    return { kv: b.kv, sumber: b.sumber, peringatan: r.peringatan };
  }

  /** Mengganti seluruh data dengan isi backup; data yang tidak ada di backup ikut terhapus. */
  const pulihkan = (o) => kv.gantiSemua(o.kv);

  KDMP.storage.backup = { buatBerkas, tandaiSudahBackup, bacaBerkas, bukaKv, pulihkan, sumberUnit, namaBerkas, akhiranUnit, SUMBER_ADMIN };
})(globalThis.KDMP);
