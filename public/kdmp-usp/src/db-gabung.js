/*
 * Aturan penggabungan database bersama KDMP: rencana impor per bagian, penyatuan daftar transaksi per id (penanda
 * dibatalkan menang), dan penanda konflik nomor anggota. Logika murni tanpa DOM dan tanpa penyimpanan, bisa diuji di Node.
 * Butuh db-skema.js (dimuat lebih dulu). Modul ini sama di tiga aplikasi; bila diubah, ubah ketiganya bersama-sama.
 * Rancangan (USUL): docs/rancangan-database.md bagian 7.
 *
 *   rencanaImpor(lokal, berkas, o) -> {rencana: [{nama, aksi, alasan}], ringkasan}; lokal = {nama: {rev, checksum}}, o = {app}
 *   gabungDaftar(lokal, masuk, o)  -> {baru, sama, beda, diubah, ditolak}; penyatuan per id, o = {tutup?, kunciTgl?}
 *   konflikAnggota(lokal, masuk)   -> nomor anggota sama (tanpa beda huruf) untuk id berbeda
 *   ringkas(rencana)               -> kalimat ringkasan rencana impor untuk ditampilkan sebelum menerima
 */
(function (root, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat(require('./db-skema.js'));
  else root.DBG = buat(root.DBS);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (S) {
  'use strict';

  /**
   * Menentukan nasib tiap bagian dalam berkas yang sudah lolos S.periksa. Aksi:
   *   baru, ganti   bagian milik pengirim diterima sebagai salinan baca-saja (belum ada / rev lebih baru)
   *   sama, lama    checksum sama / rev lebih lama: tidak ada perubahan
   *   konflik       rev sama tetapi isi berbeda: tidak diterima, perlu keputusan pengguna
   *   posting       ringkasan.* diterima KDMP Akuntansi lewat alur posting (pratinjau, titik pulih), bukan disalin
   *   abaikan       bukan milik pengirim (hanya salinan), atau sensitif milik pengirim (tidak bisa dibuka penerima)
   *   tolak         bagian milik aplikasi penerima sendiri (gunakan Restore) atau tidak dikenal
   */
  function rencanaImpor(lokal, berkas, o) {
    const rencana = [];
    for (const x of berkas.bagian) {
      const info = S.infoBagian(x.nama);
      const r = (aksi, alasan) => rencana.push({ nama: x.nama, aksi, alasan: alasan || '' });
      if (!info) {
        r('tolak', 'bagian tidak dikenal');
        continue;
      }
      if (x.pemilik !== berkas.app) {
        r('abaikan', 'hanya pemilik (' + S.NAMA[x.pemilik] + ') yang boleh mengirim bagian ini');
        continue;
      }
      if (x.pemilik === o.app) {
        r('tolak', 'bagian milik aplikasi ini; gunakan Restore');
        continue;
      }
      if (info.kelas === S.KELAS.sensitif) {
        r('abaikan', 'terenkripsi dengan sandi pemilik; tidak dipakai aplikasi ini');
        continue;
      }
      if (x.nama.indexOf('ringkasan.') === 0) {
        if (o.app === S.APP.akuntansi) r('posting');
        else r('abaikan', 'ringkasan hanya diposting oleh KDMP Akuntansi');
        continue;
      }
      const l = lokal && lokal[x.nama];
      if (!l) r('baru');
      else if (l.checksum === x.checksum) r('sama');
      else if (x.rev > l.rev) r('ganti');
      else if (x.rev < l.rev) r('lama', 'rev berkas ' + x.rev + ' lebih lama dari ' + l.rev);
      else r('konflik', 'rev sama (' + x.rev + ') tetapi isi berbeda');
    }
    return { rencana, ringkasan: ringkas(rencana) };
  }

  const NAMA_AKSI = {
    baru: 'baru',
    ganti: 'diperbarui',
    sama: 'sudah sama',
    lama: 'lebih lama',
    konflik: 'konflik',
    posting: 'untuk diposting',
    abaikan: 'diabaikan',
    tolak: 'ditolak',
  };
  /** Kalimat ringkasan, mis. "2 bagian baru, 1 bagian untuk diposting, 3 bagian diabaikan". */
  function ringkas(rencana) {
    const n = {};
    rencana.forEach((x) => (n[x.aksi] = (n[x.aksi] || 0) + 1));
    const p = Object.keys(NAMA_AKSI)
      .filter((a) => n[a])
      .map((a) => n[a] + ' bagian ' + NAMA_AKSI[a]);
    return p.length ? p.join(', ') : 'tidak ada bagian';
  }

  const dibatalkan = (t) => !!(t && t.dibatalkan);
  const tanpaBatal = (t) => {
    const c = Object.assign({}, t);
    delete c.dibatalkan;
    return S.stabil(c);
  };

  /**
   * Penyatuan daftar rekaman bertanda `id` (transaksi tambah-saja). Hasil:
   *   baru     rekaman yang belum ada di lokal
   *   sama     jumlah rekaman yang sudah sama
   *   diubah   [{id, ke}] lokal belum dibatalkan, masuk memuat penanda dibatalkan dan selebihnya sama: pakai masuk
   *   beda     [{id, lokal, masuk}] id sama isi berbeda: tidak digabung otomatis
   *   ditolak  [{id, alasan}] tanpa id, atau tanggalnya (kunciTgl, bawaan 'tgl') sudah ditutup (o.tutup = {tgl: ...})
   * Penanda dibatalkan menang: lokal yang sudah dibatalkan tidak dibuka lagi oleh masuk yang belum.
   */
  function gabungDaftar(lokal, masuk, o) {
    const tutup = (o && o.tutup) || {},
      kunciTgl = (o && o.kunciTgl) || 'tgl',
      ada = new Map(lokal.map((t) => [t.id, t]));
    const baru = [],
      beda = [],
      diubah = [],
      ditolak = [];
    let sama = 0;
    for (const t of masuk) {
      if (!t || !t.id) {
        ditolak.push({ id: null, alasan: 'tanpa id' });
        continue;
      }
      const l = ada.get(t.id);
      if (l) {
        if (S.stabil(l) === S.stabil(t)) sama++;
        else if (tanpaBatal(l) === tanpaBatal(t)) {
          if (dibatalkan(t) && !dibatalkan(l)) diubah.push({ id: t.id, ke: t });
          else sama++;
        } else beda.push({ id: t.id, lokal: l, masuk: t });
        continue;
      }
      if (t[kunciTgl] && tutup[t[kunciTgl]]) {
        ditolak.push({ id: t.id, alasan: 'hari ' + t[kunciTgl] + ' sudah ditutup' });
        continue;
      }
      baru.push(t);
      ada.set(t.id, t);
    }
    return { baru, sama, beda, diubah, ditolak };
  }

  /** Nomor anggota sama (tanpa beda huruf) untuk id berbeda antara data lokal dan masuk. */
  function konflikAnggota(lokal, masuk) {
    const per = new Map(lokal.map((a) => [String(a.no).toLowerCase(), a]));
    const k = [];
    for (const a of masuk) {
      const l = per.get(String(a.no).toLowerCase());
      if (l && l.id !== a.id) k.push({ no: a.no, lokalId: l.id, masukId: a.id });
    }
    return k;
  }

  return { rencanaImpor, gabungDaftar, konflikAnggota, ringkas };
});
