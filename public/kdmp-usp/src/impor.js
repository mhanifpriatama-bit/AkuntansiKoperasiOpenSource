/*
 * Impor saldo awal dari buku kerja Excel koperasi: kartu anggota (simpanan dan sisa pinjaman) dan register
 * simpanan berjangka. Logika murni tanpa DOM dan tanpa pustaka, bisa diuji di Node.
 *
 *   bacaXlsx(arrayBuffer)            -> {lembar:[nama], baca(nama) -> baris[][]}  (nilai tersimpan, bukan rumus)
 *   uraiKartu(baris) / uraiBerjangka(baris)
 *   rencanaKartu(data, hasil, opsi)  pratinjau, tidak mengubah data
 *   terapkanKartu, batalkanKartu, terapkanBerjangka, tautkanBerjangka
 */
(function (root, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat(require('./inti.js'));
  else root.USPI = buat(root.USP);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (U) {
  'use strict';
  const uuid = () => globalThis.crypto.randomUUID();
  const gagal = (galat) => ({ ok: false, galat });
  const TGL = /^\d{4}-\d{2}-\d{2}$/;
  const BULAN = [
    'JANUARI',
    'FEBRUARI',
    'MARET',
    'APRIL',
    'MEI',
    'JUNI',
    'JULI',
    'AGUSTUS',
    'SEPTEMBER',
    'OKTOBER',
    'NOVEMBER',
    'DESEMBER',
  ];
  const rapi = (x) =>
    String(x == null ? '' : x)
      .replace(/\s+/g, ' ')
      .trim();
  const besar = (x) => rapi(x).toUpperCase();

  // ---------- Pembaca .xlsx (ZIP + XML) ----------
  async function bukaZip(buf) {
    const b = new Uint8Array(buf),
      v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Bukan berkas .xlsx.');
    const isi = {};
    let p = v.getUint32(e + 16, true);
    for (let i = 0, n = v.getUint16(e + 10, true); i < n; i++) {
      const cara = v.getUint16(p + 10, true),
        ukuran = v.getUint32(p + 20, true),
        pn = v.getUint16(p + 28, true),
        lokal = v.getUint32(p + 42, true);
      const nama = new TextDecoder().decode(b.subarray(p + 46, p + 46 + pn));
      isi[nama] = { cara, ukuran, lokal };
      p += 46 + pn + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async (nama) => {
      const f = isi[nama];
      if (!f) return null;
      const awal = f.lokal + 30 + v.getUint16(f.lokal + 26, true) + v.getUint16(f.lokal + 28, true);
      const data = b.subarray(awal, awal + f.ukuran);
      if (f.cara === 0) return new TextDecoder().decode(data);
      if (f.cara !== 8) throw new Error('Kompresi berkas tidak didukung.');
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
  }
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const teks = (s) =>
    s.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (m, k) =>
      k[0] === '#' ? String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1)) : ENT[k] || m,
    );
  const atribut = (s, n) => {
    const m = new RegExp('(?:^|\\s)' + n + '="([^"]*)"').exec(s);
    return m ? teks(m[1]) : '';
  };
  const gabungT = (x) =>
    [...x.replace(/<rPh[\s>][\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
      .map((m) => teks(m[1]))
      .join('');
  const kolomKe = (ref) => {
    let n = 0;
    for (const c of ref) {
      if (c < 'A' || c > 'Z') break;
      n = n * 26 + c.charCodeAt(0) - 64;
    }
    return n - 1;
  };

  /** Membaca .xlsx (ArrayBuffer) tanpa pustaka luar: {lembar:[nama], baca(nama) -> baris[][]}; nilai tersimpan, bukan rumus. */
  async function bacaXlsx(buf) {
    const ambil = await bukaZip(buf);
    const wb = await ambil('xl/workbook.xml'),
      rel = await ambil('xl/_rels/workbook.xml.rels');
    if (!wb || !rel) throw new Error('Bukan berkas .xlsx.');
    const target = {};
    for (const m of rel.matchAll(/<Relationship\s([^>]*?)\/?>/g)) target[atribut(m[1], 'Id')] = atribut(m[1], 'Target');
    const daftar = [...wb.matchAll(/<sheet\s([^>]*?)\/?>/g)].map((m) => ({
      nama: atribut(m[1], 'name'),
      jalur: target[atribut(m[1], 'r:id')] || '',
    }));
    const ss = (await ambil('xl/sharedStrings.xml')) || '';
    const bersama = [...ss.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => gabungT(m[1] || ''));
    return {
      lembar: daftar.map((d) => d.nama),
      async baca(nama) {
        const d = daftar.find((x) => x.nama === nama);
        if (!d) throw new Error('Lembar tidak ada: ' + nama);
        const x = await ambil(d.jalur[0] === '/' ? d.jalur.slice(1) : 'xl/' + d.jalur);
        if (!x) throw new Error('Isi lembar tidak ditemukan.');
        const baris = [];
        for (const m of x.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          if (!m[2]) continue;
          const ref = atribut(m[1], 'r'),
            t = atribut(m[1], 't'),
            v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(m[2]);
          let nilai;
          if (t === 'inlineStr') nilai = gabungT(m[2]);
          else if (!v) continue;
          else if (t === 's') nilai = bersama[+v[1]];
          else if (t === 'str' || t === 'e' || t === 'd') nilai = teks(v[1]);
          else nilai = Number(v[1]);
          const r = +ref.replace(/^[A-Z]+/, '') - 1;
          (baris[r] || (baris[r] = []))[kolomKe(ref)] = nilai;
        }
        for (let i = 0; i < baris.length; i++) if (!baris[i]) baris[i] = [];
        return baris;
      },
    };
  }

  // ---------- Pengurai lembar ----------
  const isoSah = (y, m, d) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
      ? t.toISOString().slice(0, 10)
      : '';
  };
  /** "dd/mm/yy", "31 Mei 2016", atau nomor seri Excel -> 'YYYY-MM-DD'; tidak dikenal -> ''. */
  function bacaTanggal(v) {
    if (typeof v === 'number')
      return v > 20000 && v < 80000
        ? new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10)
        : '';
    let m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(rapi(v));
    if (m) return isoSah(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    m = /^(\d{1,2}) (\p{L}+) (\d{4})$/u.exec(rapi(v));
    return m && BULAN.includes(m[2].toUpperCase()) ? isoSah(+m[3], BULAN.indexOf(m[2].toUpperCase()) + 1, +m[1]) : '';
  }
  /** Akhir bulan menurut judul lembar ("BULAN SEPTEMBER 2026", atau "BULAN ..." dan "TAHUN ..."). */
  function akhirBulanJudul(baris, sampai) {
    const j = besar(
      baris
        .slice(0, sampai)
        .map((r) => r.filter((x) => typeof x === 'string').join(' '))
        .join(' '),
    );
    const b = BULAN.findIndex((n) => j.includes('BULAN ' + n)),
      t = /(?:BULAN \w+|TAHUN) (20\d\d)/.exec(j);
    return b >= 0 && t ? new Date(Date.UTC(+t[1], b + 1, 0)).toISOString().slice(0, 10) : '';
  }
  /** Angka sel: kosong atau "-" = 0; selain angka = NaN. */
  const angkaSel = (v) =>
    v == null || rapi(v) === '' || rapi(v) === '-'
      ? 0
      : typeof v === 'number'
        ? v
        : /^-?\d+(\.\d+)?$/.test(rapi(v))
          ? Number(v)
          : NaN;
  const lebar = (a, b) => Math.max((a || []).length, (b || []).length);

  /** Mengurai lembar bulanan kartu anggota (kolom No. KTA, simpanan, saldo pinjaman) dari baris[][]; gagal bila kolom tidak ditemukan. */
  function uraiKartu(baris) {
    const h = baris.findIndex((r) => /NO\.? ?KTA/.test(besar(r[1])) && besar(r[2]).includes('NAMA'));
    const salah =
      'Lembar ini bukan kartu simpanan dan pinjaman (kolom No. KTA, TOTAL simpanan, dan SALDO pinjaman tidak ditemukan). Pilih lembar bulanan.';
    if (h < 0) return gagal(salah);
    const atas = baris[h],
      bawah = baris[h + 1] || [],
      K = {};
    for (let c = 0; c < lebar(atas, bawah); c++) {
      const a = besar(atas[c]),
        s = besar(bawah[c]);
      if (a === 'TOTAL' && /POKOK/.test(s)) K.pokok = c;
      else if (a === 'TOTAL' && /WAJIB/.test(s)) K.wajib = c;
      else if (a === 'TOTAL' && /SUKARELA/.test(s)) K.sukarela = c;
      else if (a === 'TOTAL' && s === 'SIMAPAN') K.simapan = c;
      else if (a === 'JASA' && s === 'SIMAPAN') K.bagiHasil = c;
      else if (a === 'SALDO')
        K.kredit = c; // kolom SALDO paling kanan = saldo akhir bulan
      else if (a === 'PENCAIRAN') {
        K.tglCair = c;
        K.tenor = c + 1;
      }
    }
    if (['pokok', 'wajib', 'sukarela', 'simapan', 'kredit'].some((k) => K[k] == null)) return gagal(salah);
    const anggota = [],
      masalah = [],
      jumlahBerkas = {};
    let bagiHasil = 0;
    for (let i = h + 2; i < baris.length; i++) {
      const r = baris[i];
      if (besar(r[0]) === 'JUMLAH') {
        for (const k of ['pokok', 'wajib', 'sukarela', 'simapan', 'kredit']) jumlahBerkas[k] = angkaSel(r[K[k]]);
        break;
      }
      const nama = typeof r[2] === 'string' ? rapi(r[2]) : '';
      if (!nama) continue;
      let no = rapi(r[1]);
      if (!no) {
        masalah.push({ baris: i + 1, nama, pesan: 'No. KTA kosong; baris dilewati.' });
        continue;
      }
      if (typeof r[1] === 'number' && no.length === 9) {
        no = '0' + no;
        masalah.push({
          baris: i + 1,
          nama,
          pesan: 'No. KTA tersimpan sebagai angka; diberi nol di depan menjadi ' + no + '.',
        });
      }
      const a = {
        baris: i + 1,
        no,
        nama,
        alamat: [rapi(r[3]), rapi(r[4])].filter(Boolean).join(' '),
        nilai: {},
        tglCair: bacaTanggal(r[K.tglCair]),
        tenor: angkaSel(r[K.tenor]),
      };
      for (const k of ['pokok', 'wajib', 'sukarela', 'simapan', 'kredit']) {
        const n = angkaSel(r[K[k]]);
        if (Number.isNaN(n))
          masalah.push({
            baris: i + 1,
            nama,
            pesan: 'Isi kolom ' + k + ' bukan angka ("' + rapi(r[K[k]]) + '"); tidak diimpor.',
          });
        a.nilai[k] = Number.isNaN(n) ? 0 : n;
      }
      const bh = angkaSel(r[K.bagiHasil]);
      if (bh > 0) bagiHasil += bh;
      anggota.push(a);
    }
    if (!anggota.length) return gagal('Tidak ada baris anggota pada lembar ini.');
    return {
      ok: true,
      anggota,
      masalah,
      jumlahBerkas,
      bagiHasil: Math.round(bagiHasil),
      tglSaran: akhirBulanJudul(baris, h),
    };
  }

  /** Mengurai lembar register simpanan berjangka (kolom Nama Anggota, Jangka Waktu) dari baris[][]; gagal bila kolom tidak ditemukan. */
  function uraiBerjangka(baris) {
    const h = baris.findIndex(
      (r) => r.some((x) => besar(x) === 'NAMA ANGGOTA') && r.some((x) => besar(x) === 'JANGKA WAKTU'),
    );
    const salah = 'Lembar ini bukan register tabungan berjangka.';
    if (h < 0) return gagal(salah);
    const atas = baris[h],
      bawah = baris[h + 1] || [],
      K = {};
    for (let c = 0; c < lebar(atas, bawah); c++) {
      const a = besar(atas[c]),
        s = besar(bawah[c]);
      if (a === 'NAMA ANGGOTA') K.nama = c;
      else if (a === 'ALAMAT') K.alamat = c;
      else if (a === 'TANGGAL') K.tgl = c;
      else if (a === 'SALDO') K.saldo = c;
      else if (a === 'JUMLAH') K.bagiHasil = c;
      else if (a === 'JANGKA WAKTU') K.tenor = c;
      if (s === 'BUNGA') K.bunga = c;
    }
    if (['nama', 'saldo', 'tgl'].some((k) => K[k] == null)) return gagal(salah);
    const daftar = [],
      masalah = [];
    let jumlahBerkas = null;
    for (let i = h + 2; i < baris.length; i++) {
      const r = baris[i];
      if (besar(r[0]) === 'JUMLAH') {
        jumlahBerkas = angkaSel(r[K.saldo]);
        break;
      }
      const nama = typeof r[K.nama] === 'string' ? rapi(r[K.nama]) : '';
      if (!nama) continue;
      const saldo = angkaSel(r[K.saldo]);
      if (!Number.isInteger(saldo) || saldo < 0) {
        masalah.push({ baris: i + 1, nama, pesan: 'Saldo bukan bilangan bulat 0 atau lebih; dilewati.' });
        continue;
      }
      if (!saldo) continue;
      daftar.push({
        nama,
        alamat: [rapi(r[K.alamat]), rapi(r[K.alamat + 1])].filter(Boolean).join(' '),
        tglMasuk: bacaTanggal(r[K.tgl]) || rapi(r[K.tgl]),
        saldo,
        tenor: angkaSel(r[K.tenor]) || 0,
        bunga: angkaSel(r[K.bunga]) || 0,
        bagiHasil: Math.round(angkaSel(r[K.bagiHasil]) || 0),
      });
    }
    if (!daftar.length) return gagal('Tidak ada bilyet bersaldo pada lembar ini.');
    return { ok: true, daftar, masalah, jumlahBerkas, tglSaran: akhirBulanJudul(baris, h) };
  }

  // ---------- Rencana dan penerapan saldo awal ----------
  const SUB = ['pokok', 'wajib', 'sukarela', 'simapan'];
  const LABEL = {
    pokok: 'Simpanan pokok',
    wajib: 'Simpanan wajib',
    sukarela: 'Simpanan sukarela',
    simapan: 'SIMAPAN',
    kredit: 'Kredit anggota',
  };
  const PERAN = {
    pokok: 'simpananPokok',
    wajib: 'simpananWajib',
    sukarela: 'simpananSukarela',
    simapan: 'simapan',
    kredit: 'kredit',
  };

  /**
   * Jadwal pokok untuk sisa pinjaman. Jasa tidak dijadwalkan (kartu tidak memuat pokok awal), diketik saat membayar.
   * PERKIRAAN: sisa dibagi rata ke jatuh tempo yang belum lewat menurut tanggal cair dan tenor di kartu.
   */
  function jadwalSisa(sisa, tglCair, tenor, posisi) {
    if (!tglCair || !(Number.isInteger(tenor) && tenor > 0 && tenor <= 360) || tglCair > posisi)
      return { dasar: 'tidak diketahui', jadwal: [{ ke: 1, jatuhTempo: '9999-12-31', pokok: sisa, jasa: 0 }] };
    const semua = Array.from({ length: tenor }, (_, i) => U.tambahBulan(tglCair, i + 1));
    const nanti = semua.filter((d) => d > posisi);
    if (!nanti.length)
      return { dasar: 'lewat tempo', jadwal: [{ ke: 1, jatuhTempo: semua[tenor - 1], pokok: sisa, jasa: 0 }] };
    const per = Math.floor(sisa / nanti.length);
    return {
      dasar: 'perkiraan',
      jadwal: nanti
        .map((d, i) => ({ ke: i + 1, jatuhTempo: d, pokok: i === nanti.length - 1 ? sisa - per * i : per, jasa: 0 }))
        .filter((a) => a.pokok > 0),
    };
  }

  /** opsi: {tgl (posisi saldo), pembulatan: 'dekat'|'bawah', hariIni} */
  function rencanaKartu(data, hasil, opsi) {
    const galat = [],
      masalah = hasil.masalah.slice(),
      tgl = opsi.tgl;
    if (data.saldoAwal)
      galat.push(
        'Saldo awal sudah pernah diimpor (posisi ' + data.saldoAwal.tgl + '). Batalkan dulu bila ingin mengulang.',
      );
    if (!TGL.test(tgl || '')) galat.push('Tanggal posisi saldo wajib diisi.');
    else {
      if (opsi.hariIni && tgl > opsi.hariIni) galat.push('Tanggal posisi saldo tidak boleh di depan.');
      const dobel = data.trx.filter((t) => t.tgl <= tgl).length;
      if (dobel)
        galat.push(dobel + ' transaksi sudah tercatat sampai ' + tgl + '. Saldo awal akan menghitungnya dua kali.');
    }
    const bulatkan = (x) =>
      Math.abs(x) < 0.5 ? 0 : opsi.pembulatan === 'bawah' ? Math.floor(x + 1e-6) : Math.round(x);
    const hitungNo = {};
    hasil.anggota.forEach((a) => {
      const k = a.no.toLowerCase();
      hitungNo[k] = (hitungNo[k] || 0) + 1;
    });
    const ada = new Map(data.anggota.map((a) => [a.no.toLowerCase(), a]));
    const total = { pokok: 0, wajib: 0, sukarela: 0, simapan: 0, kredit: 0 },
      jumlah = { baru: 0, cocok: 0, pinjaman: 0, perkiraan: 0, 'lewat tempo': 0, 'tidak diketahui': 0 };
    let selisihBulat = 0;
    const daftar = [];
    for (const a of hasil.anggota) {
      const catatan = (pesan) => masalah.push({ baris: a.baris, nama: a.nama, pesan });
      if (hitungNo[a.no.toLowerCase()] > 1) {
        catatan('No. KTA ' + a.no + ' dipakai lebih dari satu baris; dilewati.');
        continue;
      }
      const lama = ada.get(a.no.toLowerCase());
      if (lama && besar(lama.nama) !== besar(a.nama)) {
        catatan('No. KTA ' + a.no + ' sudah dipakai "' + lama.nama + '" di aplikasi; dilewati.');
        continue;
      }
      const x = {
        no: a.no,
        nama: a.nama,
        alamat: a.alamat,
        idAda: lama ? lama.id : null,
        simpanan: {},
        pinjaman: null,
      };
      jumlah[lama ? 'cocok' : 'baru']++;
      for (const k of SUB.concat('kredit')) {
        const asli = a.nilai[k],
          n = bulatkan(asli);
        if (n < 0) {
          catatan(LABEL[k] + ' negatif (' + Math.round(asli) + '); tidak diimpor.');
          continue;
        }
        selisihBulat += n - asli;
        if (!n) continue;
        if (k !== 'kredit') {
          x.simpanan[k] = n;
          total[k] += n;
          continue;
        }
        if (lama && data.pinjaman.some((p) => p.anggotaId === lama.id && p.status !== 'ditolak')) {
          catatan('Sudah punya pinjaman di aplikasi; sisa pinjaman dari kartu tidak diimpor.');
          continue;
        }
        const j = TGL.test(tgl || '')
          ? jadwalSisa(n, a.tglCair, a.tenor, tgl)
          : { dasar: 'tidak diketahui', jadwal: [] };
        x.pinjaman = { pokok: n, tglCair: a.tglCair, tenor: a.tenor || 0, dasar: j.dasar, jadwal: j.jadwal };
        total.kredit += n;
        jumlah.pinjaman++;
        jumlah[j.dasar]++;
        if (a.tglCair && TGL.test(tgl || '') && a.tglCair > tgl)
          catatan('Tanggal pencairan ' + a.tglCair + ' sesudah posisi saldo; periksa tanggalnya.');
      }
      daftar.push(x);
    }
    const T = data.template;
    const banding = SUB.concat('kredit').map((k) => {
      const kode = T && T.pemetaan && T.pemetaan[PERAN[k]];
      const acuan = kode && T.saldoReferensi ? Math.round(T.saldoReferensi[kode] || 0) : null;
      const berkas = Number.isFinite(hasil.jumlahBerkas[k]) ? Math.round(hasil.jumlahBerkas[k]) : null;
      return { kunci: k, label: LABEL[k], impor: total[k], berkas, acuan };
    });
    return {
      galat,
      masalah,
      daftar,
      total,
      jumlah,
      banding,
      selisihBulat: Math.round(selisihBulat * 100) / 100,
      bagiHasil: hasil.bagiHasil,
    };
  }

  const catat = (data, oleh, aksi, detail) => data.audit.push({ ts: new Date().toISOString(), oleh, aksi, detail });

  /** opsi rencana ditambah {oleh, berkas, lembar, setuju}. Semua diterapkan sekaligus, atau tidak sama sekali. */
  function terapkanKartu(data, hasil, opsi) {
    const r = rencanaKartu(data, hasil, opsi);
    if (r.galat.length) return gagal(r.galat[0]);
    const oleh = rapi(opsi.oleh);
    if (!oleh) return gagal('Nama petugas impor wajib diisi.');
    const beda = r.banding.some((b) => b.acuan != null && b.acuan !== b.impor);
    if ((r.masalah.length || beda) && !opsi.setuju)
      return gagal('Centang pernyataan bahwa masalah dan selisih sudah diperiksa.');
    const imporId = uuid(),
      ts = new Date().toISOString(),
      anggota = [],
      pinjaman = [],
      trx = [];
    let nomor = data.seq.pinjaman;
    for (const x of r.daftar) {
      let id = x.idAda;
      if (!id) {
        id = uuid();
        anggota.push({
          id,
          no: x.no,
          nama: x.nama,
          alamat: x.alamat,
          telepon: '',
          tglMasuk: '',
          status: 'aktif',
          imporId,
        });
      }
      for (const [sub, jml] of Object.entries(x.simpanan))
        trx.push({
          id: uuid(),
          jenis: 'awal',
          sub,
          jumlah: jml,
          tgl: opsi.tgl,
          anggotaId: id,
          imporId,
          kasir: oleh,
          ts,
        });
      const p = x.pinjaman;
      if (p)
        pinjaman.push({
          id: uuid(),
          no: 'P' + String(++nomor).padStart(4, '0'),
          anggotaId: id,
          pokok: p.pokok,
          tenor: p.jadwal.length,
          metode: 'saldo awal',
          suku: 0,
          status: 'aktif',
          pengaju: 'Impor saldo awal',
          penyetuju: '',
          tglAjuan: opsi.tgl,
          tglCair: opsi.tgl,
          jadwal: p.jadwal,
          saldoAwal: { tglCair: p.tglCair, tenor: p.tenor, dasar: p.dasar },
          imporId,
        });
    }
    data.anggota = data.anggota.concat(anggota);
    data.pinjaman = data.pinjaman.concat(pinjaman);
    data.trx = data.trx.concat(trx);
    data.seq.pinjaman = nomor;
    data.saldoAwal = {
      id: imporId,
      tgl: opsi.tgl,
      berkas: opsi.berkas || '',
      lembar: opsi.lembar || '',
      pembulatan: opsi.pembulatan || 'dekat',
      oleh,
      ts,
      total: r.total,
      anggota: r.daftar.length,
      pinjaman: pinjaman.length,
      masalah: r.masalah,
    };
    catat(
      data,
      oleh,
      'impor.saldoAwal',
      (opsi.berkas || '') +
        ' / ' +
        (opsi.lembar || '') +
        ' posisi ' +
        opsi.tgl +
        ': ' +
        r.daftar.length +
        ' anggota, ' +
        pinjaman.length +
        ' pinjaman',
    );
    return { ok: true, rencana: r };
  }

  /** Membatalkan impor saldo awal, hanya selama belum ada transaksi atau pengajuan atas data hasil impor. */
  function batalkanKartu(data, f) {
    const s = data.saldoAwal;
    if (!s) return gagal('Belum ada saldo awal yang diimpor.');
    if (!rapi(f.oleh) || !rapi(f.alasan)) return gagal('Nama petugas dan alasan wajib diisi.');
    const aid = new Set(data.trx.filter((t) => t.imporId === s.id).map((t) => t.anggotaId));
    data.anggota.forEach((a) => {
      if (a.imporId === s.id) aid.add(a.id);
    });
    data.pinjaman.forEach((p) => {
      if (p.imporId === s.id) aid.add(p.anggotaId);
    });
    if (
      data.trx.some((t) => t.jenis !== 'awal' && aid.has(t.anggotaId)) ||
      data.pinjaman.some((p) => p.imporId !== s.id && aid.has(p.anggotaId))
    )
      return gagal('Impor tidak bisa dibatalkan: sudah ada transaksi atau pengajuan atas anggota hasil impor.');
    const baru = new Set(data.anggota.filter((a) => a.imporId === s.id).map((a) => a.id));
    data.trx = data.trx.filter((t) => t.imporId !== s.id);
    data.pinjaman = data.pinjaman.filter((p) => p.imporId !== s.id);
    data.anggota = data.anggota.filter((a) => a.imporId !== s.id);
    if (data.berjangka)
      data.berjangka.daftar.forEach((b) => {
        if (baru.has(b.anggotaId)) b.anggotaId = null;
      });
    delete data.saldoAwal;
    catat(data, rapi(f.oleh), 'impor.batal', s.berkas + ' posisi ' + s.tgl + ': ' + rapi(f.alasan));
    return { ok: true };
  }

  // ---------- Simpanan berjangka (register saja: belum ada transaksi) ----------
  const polos = (x) => besar(x).replace(/[^\p{L}\p{N}]/gu, '');
  /** Anggota yang namanya sama persis; bila lebih dari satu, dipersempit dengan dusun. Ragu = tidak ditautkan. */
  function cariAnggota(data, nama, alamat) {
    let c = data.anggota.filter((a) => polos(a.nama) === polos(nama));
    if (c.length > 1) {
      const dusun = polos(String(alamat).replace(/[\d/]+/g, ''));
      c = c.filter((a) => polos(String(a.alamat).replace(/[\d/]+/g, '')) === dusun);
    }
    return c.length === 1 ? c[0].id : null;
  }
  const kunciBilyet = (b) => [polos(b.nama), b.tglMasuk, b.saldo].join('|');
  /** Mengganti seluruh register; tautan yang sudah dibuat dipertahankan. opsi: {tgl, oleh, berkas, lembar, hariIni} */
  function terapkanBerjangka(data, hasil, opsi) {
    if (!TGL.test(opsi.tgl || '') || (opsi.hariIni && opsi.tgl > opsi.hariIni))
      return gagal('Tanggal posisi register tidak valid.');
    const oleh = rapi(opsi.oleh);
    if (!oleh) return gagal('Nama petugas impor wajib diisi.');
    const lama = new Map(((data.berjangka && data.berjangka.daftar) || []).map((b) => [kunciBilyet(b), b.anggotaId]));
    const daftar = hasil.daftar.map((b) =>
      Object.assign({ id: uuid() }, b, { anggotaId: lama.get(kunciBilyet(b)) || cariAnggota(data, b.nama, b.alamat) }),
    );
    data.berjangka = {
      tgl: opsi.tgl,
      berkas: opsi.berkas || '',
      lembar: opsi.lembar || '',
      oleh,
      ts: new Date().toISOString(),
      daftar,
    };
    catat(data, oleh, 'impor.berjangka', daftar.length + ' bilyet posisi ' + opsi.tgl);
    return { ok: true, daftar };
  }
  /** Menautkan bilyet berjangka ke anggota (atau melepas tautan bila anggotaId kosong). Mengembalikan {ok} atau {ok:false, galat}. */
  function tautkanBerjangka(data, id, anggotaId, oleh) {
    const b = data.berjangka && data.berjangka.daftar.find((x) => x.id === id);
    if (!b || (anggotaId && !data.anggota.some((a) => a.id === anggotaId)))
      return gagal('Bilyet atau anggota tidak ditemukan.');
    b.anggotaId = anggotaId || null;
    catat(data, oleh || '', 'berjangka.taut', b.nama);
    return { ok: true };
  }

  return {
    bacaXlsx,
    bacaTanggal,
    uraiKartu,
    uraiBerjangka,
    jadwalSisa,
    rencanaKartu,
    terapkanKartu,
    batalkanKartu,
    terapkanBerjangka,
    tautkanBerjangka,
  };
});
