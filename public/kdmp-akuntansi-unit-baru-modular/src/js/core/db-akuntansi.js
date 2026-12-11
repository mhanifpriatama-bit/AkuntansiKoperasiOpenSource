/*
 * Penyusun bagian database bersama milik KDMP Akuntansi (lihat docs/rancangan-database.md bagian 3). Logika murni: menerima data
 * biasa (tanpa DOM, tanpa penyimpanan) dan mengembalikan isi bagian; pembungkusan ke berkas kdmp-db dilakukan DBS.bangunBagian.
 *   koperasi(o)   identitas, daftar unit, periode aktif                      (terbuka)
 *   akun(o)       COA, komponen arus kas, pemetaan akun per unit              (terbuka)
 *   buku(u, d)    buku satu unit: jurnal, aset, persediaan, hpp               (internal)
 *   bukuAdmin(d)  jurnal manual Admin dan eliminasi konsolidasi               (internal)
 *   posting(d)    catatan tiap impor jurnal-usp / jurnal-pos                  (internal)
 *   bagianBerkas(o) daftar {nama, rev, rentang?, isi} siap dibungkus DBS.bangunBagian
 *   postingDiketahui(isi) -> {idBatch: catatan} dari bagian posting (dipakai aplikasi lain)
 */
(function (KDMP) {
  'use strict';
  const salin = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const arr = (x) => (Array.isArray(x) ? x : []);

  /** @param {{identitas?:object, unit:Array<{kode,nama?,warna?,templat?,persediaan?,metodeHpp?}>, tahun?:number, bulan?:number}} o */
  function koperasi(o) {
    return {
      identitas: salin(o.identitas || {}),
      unit: arr(o.unit).map((u) => ({
        kode: u.kode,
        nama: u.nama || u.kode,
        warna: u.warna || '',
        templat: u.templat || '',
        persediaan: !!u.persediaan,
        metodeHpp: u.metodeHpp || '',
      })),
      periode: { tahun: o.tahun | 0, bulan: o.bulan | 0 },
    };
  }

  /** @param {{coa:Array<{kode,nama,saldoNormal,kustom?}>, komponenArusKas?:string[], pemetaan?:object}} o */
  function akun(o) {
    return { coa: salin(arr(o.coa)), komponenArusKas: salin(arr(o.komponenArusKas)), pemetaan: salin(o.pemetaan || {}) };
  }

  /** Buku satu unit dari data unit (app.data atau data.units[unit]). */
  function buku(unit, d) {
    d = d || {};
    const sub = d.sub || {};
    return {
      unit,
      periode: { tahun: d.tahun | 0, bulan: d.bulan | 0 },
      jurnal: salin(arr(d.rows)),
      aset: salin(arr(sub.aset)),
      persediaan: { barang: salin(arr(sub.pb)), mutasi: salin(arr(sub.pm)) },
      hpp: sub.hpp || '',
    };
  }

  function bukuAdmin(d) {
    d = d || {};
    return { jurnal: salin(arr(d.rows)) };
  }

  /** Catatan impor dari data satu unit atau banyak unit: {unit: data}. Diurutkan menurut waktu lalu idBatch. */
  function posting(unitData) {
    const catatan = [];
    Object.keys(unitData || {}).forEach((unit) => {
      const d = unitData[unit] || {};
      [['pos', d.imporPos], ['usp', d.imporUsp]].forEach(([sumber, peta]) => {
        Object.keys(peta || {}).forEach((idBatch) => {
          const c = peta[idBatch] || {};
          catatan.push({ idBatch, sumber, unit, dari: c.dari || '', sampai: c.sampai || '', dibuat: c.dibuat || '', waktu: c.ts || 0, namaBerkas: c.namaBerkas || '' });
        });
      });
    });
    catatan.sort((a, b) => a.waktu - b.waktu || (a.idBatch < b.idBatch ? -1 : 1));
    return { catatan };
  }

  /** Daftar bagian yang dibawa satu backup. unitData = {unit: data} yang terbaca; bukuUnit/admin hanya bila diminta. */
  function bagianBerkas(o) {
    const out = [
      { nama: 'koperasi', rev: o.rev, isi: koperasi(o.koperasi) },
      { nama: 'akun', rev: o.rev, isi: akun(o.akun) },
      { nama: 'posting', rev: o.rev, isi: posting(o.unitData) },
    ];
    Object.keys(o.bukuUnit || {}).forEach((u) => out.push({ nama: 'buku.' + u, rev: o.rev, isi: buku(u, o.bukuUnit[u]) }));
    if (o.bukuAdmin) out.push({ nama: 'buku.admin', rev: o.rev, isi: bukuAdmin(o.bukuAdmin) });
    return out;
  }

  /** {idBatch: catatan} dari isi bagian posting; kosong bila isi tidak sah. */
  function postingDiketahui(isi) {
    const p = {};
    arr(isi && isi.catatan).forEach((c) => {
      if (c && c.idBatch) p[c.idBatch] = c;
    });
    return p;
  }

  KDMP.core.dbAkuntansi = { koperasi, akun, buku, bukuAdmin, posting, bagianBerkas, postingDiketahui };
})(globalThis.KDMP);
