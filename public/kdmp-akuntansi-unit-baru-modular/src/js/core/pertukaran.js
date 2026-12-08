/*
 * Pertukaran data antar-aplikasi KDMP: satu format berkas untuk backup, restore, dan impor.
 * Logika murni tanpa DOM dan tanpa penyimpanan, bisa diuji di Node. Rancangan: docs/rancangan-pertukaran-data.md.
 * Modul ini sama di tiga aplikasi; bila diubah, ubah ketiganya bersama-sama.
 *
 *   bangun(o)                 -> berkas {penanda, app, format, dibuat, rev, milik, acuan, checksum} (async)
 *   periksa(teks, o)          -> {ok, galat[], peringatan[], berkas}; aksi 'restore' | 'impor' (async)
 *   gabungTransaksi(lokal, masuk, o) -> {baru, sama, beda, ditolak}; penyatuan berdasar id, tanpa mengubah data
 *   konflikAnggota(lokal, masuk)     -> nomor anggota sama (tanpa beda huruf) untuk id berbeda
 *   ringkas(g)                -> kalimat ringkasan untuk ditampilkan sebelum menerima
 */
(function (root, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else root.PERT = buat();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PENANDA = 'kdmp-pertukaran',
    FORMAT = 1,
    BATAS_HARI = 7;
  const APP = { usp: 'kdmp-usp', pos: 'kdmp-pos', akuntansi: 'kdmp-akuntansi' };
  const NAMA = { 'kdmp-usp': 'USP', 'kdmp-pos': 'POS Sembako', 'kdmp-akuntansi': 'KDMP Akuntansi' };

  /** SHA-256 heksadesimal dari teks (Web Crypto). */
  async function sha256(teks) {
    const h = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
    return Array.from(new Uint8Array(h))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const isi = (b) => JSON.stringify([b.penanda, b.app, b.format, b.dibuat, b.rev, b.milik, b.acuan]);
  /** Urutan kunci tetap, supaya dua objek berisi sama dianggap sama. */
  function stabil(x) {
    if (Array.isArray(x)) return '[' + x.map(stabil).join(',') + ']';
    if (x && typeof x === 'object')
      return (
        '{' +
        Object.keys(x)
          .sort()
          .filter((k) => x[k] !== undefined)
          .map((k) => JSON.stringify(k) + ':' + stabil(x[k]))
          .join(',') +
        '}'
      );
    return JSON.stringify(x);
  }

  /** Membuat berkas pertukaran {penanda, app, format, dibuat, rev, milik, acuan, checksum}. o = {app, rev, milik, acuan?, dibuat?}. */
  async function bangun(o) {
    if (!Object.values(APP).includes(o.app)) throw new Error('Aplikasi tidak dikenal: ' + o.app);
    const b = {
      penanda: PENANDA,
      app: o.app,
      format: FORMAT,
      dibuat: o.dibuat || new Date().toISOString(),
      rev: o.rev | 0,
      milik: o.milik,
      acuan: o.acuan || {},
    };
    b.checksum = await sha256(isi(b));
    return b;
  }

  const hari = (a, b) => Math.floor((Date.parse(b) - Date.parse(a)) / 86400000);

  /** Memeriksa teks berkas: JSON, penanda, versi, checksum, kecocokan aplikasi (restore = sendiri, impor = lain), bagian yang dibutuhkan, usia/revisi. Mengembalikan {ok, galat[], peringatan[], berkas}. */
  async function periksa(teks, o) {
    const galat = [],
      peringatan = [],
      hasil = (berkas) => ({ ok: galat.length === 0, galat, peringatan, berkas: galat.length ? null : berkas });
    let b;
    try {
      b = JSON.parse(teks);
    } catch (e) {
      galat.push('Berkas bukan JSON yang valid.');
      return hasil();
    }
    if (!b || b.penanda !== PENANDA) {
      galat.push('Ini bukan berkas pertukaran data KDMP.');
      return hasil();
    }
    if (typeof b.format !== 'number' || b.format < 1) {
      galat.push('Versi format berkas tidak valid.');
      return hasil();
    }
    if (b.format > FORMAT) {
      galat.push(
        'Berkas dibuat oleh versi aplikasi yang lebih baru (format ' +
          b.format +
          '). Perbarui aplikasi ini lebih dulu.',
      );
      return hasil();
    }
    if (!Object.values(APP).includes(b.app)) {
      galat.push('Aplikasi asal berkas tidak dikenal.');
      return hasil();
    }
    let cs;
    try {
      cs = await sha256(isi(b));
    } catch (e) {
      cs = null;
    }
    if (cs !== b.checksum) {
      galat.push('Checksum tidak cocok: berkas rusak atau sudah diubah.');
      return hasil();
    }
    const sendiri = b.app === o.app;
    if (o.aksi === 'restore' && !sendiri)
      galat.push(
        'Ini backup ' +
          NAMA[b.app] +
          ', bukan backup ' +
          NAMA[o.app] +
          '. Restore hanya dari backup aplikasi sendiri; untuk mengambil data dari aplikasi lain gunakan Impor.',
      );
    if (o.aksi === 'impor' && sendiri)
      galat.push(
        'Ini backup ' +
          NAMA[o.app] +
          ' sendiri. Gunakan Restore untuk mengembalikannya; Impor hanya untuk backup aplikasi lain.',
      );
    if (galat.length) return hasil();
    if (o.aksi === 'impor' && o.bagian && b.milik && typeof b.milik === 'object' && !b.milik.enkripsi) {
      const kurang = o.bagian.filter((k) => !(k in b.milik));
      if (kurang.length)
        galat.push('Backup ' + NAMA[b.app] + ' tidak memuat bagian yang dibutuhkan: ' + kurang.join(', ') + '.');
    }
    if (galat.length) return hasil();
    if (o.aksi === 'restore' && Number.isFinite(o.revLokal) && b.rev < o.revLokal)
      peringatan.push(
        'Backup ini lebih lama dari data sekarang (revisi ' +
          b.rev +
          ' < ' +
          o.revLokal +
          '). Restore dapat menghilangkan transaksi yang lebih baru.',
      );
    if (o.aksi === 'impor') {
      const sk = o.sekarang || new Date().toISOString(),
        u = hari(b.dibuat, sk),
        batas = o.batasHari || BATAS_HARI;
      if (u > batas)
        peringatan.push(
          'Backup ini dibuat ' + u + ' hari lalu. Minta berkas terbaru dari ' + NAMA[b.app] + ' bila perlu.',
        );
    }
    return hasil(b);
  }

  /** Penyatuan transaksi berdasar id. 'tutup' = {tgl: ...} hari yang kasnya sudah ditutup; transaksi baru di hari itu ditolak. */
  function gabungTransaksi(lokal, masuk, o) {
    const tutup = (o && o.tutup) || {},
      ada = new Map(lokal.map((t) => [t.id, t]));
    const baru = [],
      beda = [],
      ditolak = [];
    let sama = 0;
    for (const t of masuk) {
      if (!t || !t.id) {
        ditolak.push({ id: null, alasan: 'tanpa id' });
        continue;
      }
      const l = ada.get(t.id);
      if (l) {
        if (stabil(l) === stabil(t)) sama++;
        else beda.push({ id: t.id, lokal: l, masuk: t });
        continue;
      }
      if (t.tgl && tutup[t.tgl]) {
        ditolak.push({ id: t.id, alasan: 'hari ' + t.tgl + ' sudah ditutup' });
        continue;
      }
      baru.push(t);
      ada.set(t.id, t);
    }
    return { baru, sama, beda, ditolak };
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

  /** Kalimat ringkasan hasil gabungTransaksi untuk ditampilkan sebelum menerima. */
  function ringkas(g, namaBaru) {
    const p = [g.baru.length + ' ' + (namaBaru || 'transaksi') + ' baru'];
    if (g.beda.length) p.push(g.beda.length + ' data berbeda');
    if (g.ditolak.length) p.push(g.ditolak.length + ' ditolak');
    if (g.sama) p.push(g.sama + ' sudah ada');
    return p.join(', ');
  }

  return {
    PENANDA,
    FORMAT,
    BATAS_HARI,
    APP,
    NAMA,
    bangun,
    periksa,
    gabungTransaksi,
    konflikAnggota,
    ringkas,
    stabil,
    sha256,
  };
});
