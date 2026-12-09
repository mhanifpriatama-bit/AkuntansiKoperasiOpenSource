/*
 * Skema database bersama KDMP dan format berkas kdmp-db: daftar bagian (pemilik, kelas rahasia, jenis), pembuatan berkas,
 * dan pemeriksaan berkas. Logika murni tanpa DOM dan tanpa penyimpanan, bisa diuji di Node.
 * Modul ini sama di tiga aplikasi; bila diubah, ubah ketiganya bersama-sama (dicek alat/cek-kembar.cjs).
 * Rancangan (USUL): docs/rancangan-database.md bagian 3, 5, 6.
 *
 *   infoBagian(nama)         -> {nama, dasar, unit, pemilik, kelas, jenis} atau null bila nama tidak dikenal
 *   idPerangkat()            -> UUID baru untuk perangkat ini (disimpan lokal, tidak ikut backup bersama)
 *   bangunBagian(o)          -> bagian berkas {nama, pemilik, rev, basis?, rentang?, isi | terenkripsi, checksum} (async)
 *   bangunBerkas(o)          -> berkas {penanda, format, dibuat, app, perangkat, bagian, checksum} (async)
 *   periksa(teks, o)         -> {ok, galat[], peringatan[], berkas}; aksi 'restore' | 'impor' (async)
 *   bagianDariPertukaran1(b) -> bagian ringkasan.usp / ringkasan.pos dari berkas kdmp-pertukaran format 1 (async)
 */
(function (root, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else root.DBS = buat();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PENANDA = 'kdmp-db',
    FORMAT = 2,
    BATAS_HARI = 7;
  const APP = { usp: 'kdmp-usp', pos: 'kdmp-pos', akuntansi: 'kdmp-akuntansi' };
  const NAMA = { 'kdmp-usp': 'USP', 'kdmp-pos': 'POS Sembako', 'kdmp-akuntansi': 'KDMP Akuntansi' };
  const KELAS = { terbuka: 'terbuka', internal: 'internal', sensitif: 'sensitif' };

  /**
   * Bagian dasar. jenis: 'master' (data acuan, satu penulis), 'transaksi' (tambah-saja, bisa disatukan per id),
   * 'turunan' (dihitung pemilik dari bagian lain, dipakai pihak lain). berunit = nama bagian berakhiran .<unit>.
   */
  const DASAR = {
    koperasi: { pemilik: APP.akuntansi, kelas: KELAS.terbuka, jenis: 'master' },
    akun: { pemilik: APP.akuntansi, kelas: KELAS.terbuka, jenis: 'master' },
    anggota: { pemilik: APP.usp, kelas: KELAS.sensitif, jenis: 'master' },
    'anggota.ringkas': { pemilik: APP.usp, kelas: KELAS.internal, jenis: 'turunan' },
    simpanpinjam: { pemilik: APP.usp, kelas: KELAS.sensitif, jenis: 'transaksi' },
    'ringkasan.usp': { pemilik: APP.usp, kelas: KELAS.internal, jenis: 'turunan' },
    dagang: { pemilik: APP.pos, kelas: KELAS.internal, jenis: 'transaksi' },
    'ringkasan.pos': { pemilik: APP.pos, kelas: KELAS.internal, jenis: 'turunan' },
    buku: { pemilik: APP.akuntansi, kelas: KELAS.internal, jenis: 'transaksi', berunit: true },
    posting: { pemilik: APP.akuntansi, kelas: KELAS.internal, jenis: 'transaksi' },
  };
  const POLA_UNIT = /^(admin|[A-Za-z][A-Za-z0-9]{1,15})$/;

  /** Keterangan satu nama bagian, mis. 'buku.USP' -> dasar 'buku', unit 'USP'. null bila tidak dikenal. */
  function infoBagian(nama) {
    if (typeof nama !== 'string') return null;
    let dasar = nama,
      unit = null;
    if (Object.prototype.hasOwnProperty.call(DASAR, dasar)) {
      if (DASAR[dasar].berunit) return null; // bagian berunit wajib memakai akhiran .<unit>
    } else {
      const i = nama.indexOf('.');
      dasar = i > 0 ? nama.slice(0, i) : nama;
      unit = i > 0 ? nama.slice(i + 1) : null;
      const d = Object.prototype.hasOwnProperty.call(DASAR, dasar) ? DASAR[dasar] : null;
      if (!d || !d.berunit || !unit || !POLA_UNIT.test(unit)) return null;
    }
    const d = DASAR[dasar];
    return { nama, dasar, unit, pemilik: d.pemilik, kelas: d.kelas, jenis: d.jenis };
  }

  /** SHA-256 heksadesimal dari teks (Web Crypto). */
  async function sha256(teks) {
    const h = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
    return Array.from(new Uint8Array(h))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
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

  const idPerangkat = () => globalThis.crypto.randomUUID();
  const checksumBagian = (b) =>
    sha256(stabil([b.nama, b.pemilik, b.rev, b.basis, b.rentang, b.isi === undefined ? null : b.isi, b.terenkripsi === undefined ? null : b.terenkripsi]));

  /**
   * Membuat satu bagian. o = {nama, rev, basis?, rentang?, isi | terenkripsi}. Bagian sensitif wajib terenkripsi,
   * bagian lain wajib terbuka. rev = bilangan bulat tidak negatif (penghitung, bukan jam).
   */
  async function bangunBagian(o) {
    const info = infoBagian(o && o.nama);
    if (!info) throw new Error('Bagian tidak dikenal: ' + (o && o.nama));
    if (!Number.isInteger(o.rev) || o.rev < 0) throw new Error('rev harus bilangan bulat tidak negatif: ' + o.nama);
    if (info.kelas === KELAS.sensitif) {
      if (o.terenkripsi === undefined || o.isi !== undefined)
        throw new Error('Bagian sensitif harus terenkripsi dan tanpa isi terbuka: ' + o.nama);
    } else if (o.isi === undefined || o.terenkripsi !== undefined)
      throw new Error('Bagian ' + info.kelas + ' harus berisi terbuka: ' + o.nama);
    const b = { nama: o.nama, pemilik: info.pemilik, rev: o.rev };
    if (o.basis !== undefined) b.basis = o.basis;
    if (o.rentang !== undefined) b.rentang = o.rentang;
    if (o.isi !== undefined) b.isi = o.isi;
    else b.terenkripsi = o.terenkripsi;
    b.checksum = await checksumBagian(b);
    return b;
  }

  const checksumBerkas = (b) =>
    sha256(stabil([b.penanda, b.format, b.dibuat, b.app, b.perangkat, b.bagian.map((x) => x.checksum)]));

  /** Membuat berkas. o = {app, perangkat, bagian: [hasil bangunBagian], dibuat?}. */
  async function bangunBerkas(o) {
    if (!Object.values(APP).includes(o.app)) throw new Error('Aplikasi tidak dikenal: ' + o.app);
    if (!o.perangkat) throw new Error('perangkat wajib diisi');
    if (!Array.isArray(o.bagian) || !o.bagian.length) throw new Error('Berkas tanpa bagian');
    const nama = new Set();
    o.bagian.forEach((x) => {
      if (nama.has(x.nama)) throw new Error('Bagian ganda: ' + x.nama);
      nama.add(x.nama);
    });
    const b = {
      penanda: PENANDA,
      format: FORMAT,
      dibuat: o.dibuat || new Date().toISOString(),
      app: o.app,
      perangkat: o.perangkat,
      bagian: o.bagian,
    };
    b.checksum = await checksumBerkas(b);
    return b;
  }

  const hari = (a, b) => Math.floor((Date.parse(b) - Date.parse(a)) / 86400000);

  /**
   * Memeriksa teks berkas: JSON, penanda, format, aplikasi asal, setiap bagian (nama, pemilik, kelas rahasia, isi,
   * checksum), checksum berkas, lalu kecocokan aksi. o = {aksi: 'restore'|'impor', app, revLokal?: {nama: rev},
   * sekarang?, batasHari?}. Restore hanya dari berkas aplikasi sendiri, impor hanya dari aplikasi lain.
   */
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
      galat.push('Ini bukan berkas database KDMP (kdmp-db).');
      return hasil();
    }
    if (typeof b.format !== 'number' || b.format < 1) {
      galat.push('Versi format berkas tidak valid.');
      return hasil();
    }
    if (b.format > FORMAT) {
      galat.push('Berkas dibuat oleh versi aplikasi yang lebih baru (format ' + b.format + '). Perbarui aplikasi ini lebih dulu.');
      return hasil();
    }
    if (!Object.values(APP).includes(b.app)) {
      galat.push('Aplikasi asal berkas tidak dikenal.');
      return hasil();
    }
    if (typeof b.perangkat !== 'string' || !b.perangkat || !Array.isArray(b.bagian) || !b.bagian.length) {
      galat.push('Berkas tidak lengkap (perangkat atau bagian kosong).');
      return hasil();
    }
    const ada = new Set();
    for (const x of b.bagian) {
      const info = infoBagian(x && x.nama);
      if (!info) {
        galat.push('Bagian tidak dikenal: ' + (x && x.nama) + '.');
        continue;
      }
      if (ada.has(x.nama)) galat.push('Bagian ganda: ' + x.nama + '.');
      ada.add(x.nama);
      if (x.pemilik !== info.pemilik) galat.push('Pemilik bagian ' + x.nama + ' tidak sesuai skema.');
      if (!Number.isInteger(x.rev) || x.rev < 0) galat.push('rev bagian ' + x.nama + ' tidak valid.');
      if (info.kelas === KELAS.sensitif) {
        if (x.terenkripsi === undefined || x.isi !== undefined)
          galat.push('Bagian sensitif ' + x.nama + ' harus terenkripsi dan tidak boleh terbuka.');
      } else if (x.isi === undefined || x.terenkripsi !== undefined) galat.push('Bagian ' + x.nama + ' harus berisi terbuka.');
      if (!galat.length && (await checksumBagian(x)) !== x.checksum) galat.push('Checksum bagian ' + x.nama + ' tidak cocok: berkas rusak atau diubah.');
    }
    if (galat.length) return hasil();
    if ((await checksumBerkas(b)) !== b.checksum) {
      galat.push('Checksum berkas tidak cocok: berkas rusak atau diubah.');
      return hasil();
    }
    if (o.aksi === 'restore' && b.app !== o.app)
      galat.push('Ini backup ' + NAMA[b.app] + ', bukan backup ' + NAMA[o.app] + '. Restore hanya dari backup aplikasi sendiri; gunakan Impor untuk berkas aplikasi lain.');
    if (o.aksi === 'impor' && b.app === o.app)
      galat.push('Ini backup ' + NAMA[b.app] + ' sendiri. Gunakan Restore untuk mengembalikannya; Impor hanya untuk berkas aplikasi lain.');
    if (galat.length) return hasil();
    if (o.aksi === 'restore' && o.revLokal)
      b.bagian.forEach((x) => {
        if (Number.isInteger(o.revLokal[x.nama]) && x.rev < o.revLokal[x.nama])
          peringatan.push('Bagian ' + x.nama + ' di berkas lebih lama dari data sekarang (rev ' + x.rev + ' < ' + o.revLokal[x.nama] + '). Restore dapat menghilangkan data yang lebih baru.');
      });
    if (o.aksi === 'impor') {
      const sk = o.sekarang || new Date().toISOString(),
        u = hari(b.dibuat, sk);
      if (u > (o.batasHari || BATAS_HARI))
        peringatan.push('Berkas ini dibuat ' + u + ' hari lalu. Minta berkas terbaru dari ' + NAMA[b.app] + ' bila perlu.');
    }
    return hasil(b);
  }

  /**
   * Bagian ringkasan.usp / ringkasan.pos dari berkas kdmp-pertukaran format 1 yang memuat milik.dataKontrak.
   * Berkas yang sudah diperiksa pemanggil (PERT.periksa). null bila bukan berkas data USP/POS.
   */
  async function bagianDariPertukaran1(b) {
    const nama = b && { 'kdmp-usp': 'ringkasan.usp', 'kdmp-pos': 'ringkasan.pos' }[b.app];
    const dk = b && b.milik && b.milik.dataKontrak;
    if (!nama || !dk || typeof dk !== 'object') return null;
    return bangunBagian({ nama, rev: b.rev | 0, rentang: dk.periode, isi: dk });
  }

  return {
    PENANDA,
    FORMAT,
    BATAS_HARI,
    APP,
    NAMA,
    KELAS,
    infoBagian,
    idPerangkat,
    bangunBagian,
    bangunBerkas,
    periksa,
    bagianDariPertukaran1,
    stabil,
    sha256,
  };
});
