/*
 * Aturan transaksi aplikasi USP: logika murni di atas objek data (tanpa tampilan, tanpa penyimpanan).
 * Setiap fungsi mengubah `data` hanya bila sah, dan mengembalikan {ok:true, ...} atau {ok:false, galat:'...'}.
 * Tidak ada penghapusan: kesalahan dikoreksi dengan transaksi pembalik.
 */
(function (root, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat(require('./inti.js'));
  else root.USPL = buat(root.USP);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (U) {
  'use strict';
  const uuid = () => globalThis.crypto.randomUUID();
  const gagal = (galat) => ({ ok: false, galat });
  const bulat = Math.round;
  const TGL = /^\d{4}-\d{2}-\d{2}$/;

  /** Objek data USP kosong (anggota, simpanan, pinjaman, kas, parameter bawaan, batch ekspor). */
  function dataBaru() {
    return {
      versi: 1,
      anggota: [],
      pinjaman: [],
      trx: [],
      tutup: {},
      batch: [],
      audit: [],
      seq: { anggota: 0, pinjaman: 0 },
      template: null,
      param: {
        provisiPersen: 1,
        crkPersen: 1,
        sukuBawaan: 0.015,
        denda: null,
        izinkanTidakAktif: false,
        bagiAngsuran: 'otomatis',
      },
    };
  }
  const catat = (data, oleh, aksi, detail) =>
    data.audit.push({ ts: new Date().toISOString(), oleh: oleh || '', aksi, detail: detail || '' });
  const efektif = (data) => data.trx.filter((t) => !t.dibatalkan);

  /** Pemeriksaan semua transaksi: tanggal sah, bukan masa depan, hari belum ditutup kas. Mengembalikan teks galat atau null. */
  function cekUmum(data, t, hariIni) {
    if (!TGL.test(t.tgl || '')) return 'Tanggal tidak valid.';
    if (hariIni && t.tgl > hariIni) return 'Tanggal depan tidak diizinkan.';
    const posisi = posisiSaldo(data.template);
    if (posisi && t.tgl <= posisi)
      return (
        'Tanggal ' +
        t.tgl +
        ' sudah termasuk saldo template (posisi ' +
        posisi +
        '), jadi transaksi baru tidak bisa dicatat. Bila transaksinya belum masuk KDMP Akuntansi, muat dulu template bulan itu atau hubungi bendahara.'
      );
    if (data.saldoAwal && t.tgl <= data.saldoAwal.tgl)
      return 'Tanggal ' + t.tgl + ' sudah termasuk saldo awal hasil impor (posisi ' + data.saldoAwal.tgl + ').';
    if (data.tutup[t.tgl])
      return (
        'Kas tanggal ' + t.tgl + ' sudah ditutup. Koreksi lewat transaksi pembalik pada tanggal yang masih terbuka.'
      );
    if (!t.kasir || !String(t.kasir).trim()) return 'Nama kasir wajib diisi.';
    return '';
  }
  /** Anggota harus ada dan berstatus aktif. Mengembalikan {galat} atau {anggota}. */
  function cekAnggota(data, id) {
    const a = data.anggota.find((x) => x.id === id);
    if (!a) return { galat: 'Anggota tidak ditemukan.' };
    if (a.status === 'keluar') return { galat: 'Anggota sudah keluar.' };
    if (a.status === 'tidak aktif' && !data.param.izinkanTidakAktif) return { galat: 'Anggota tidak aktif.' };
    return { a };
  }
  const bilangan = (x) => Number.isInteger(x) && x > 0;
  const NAMA_SUB = { sukarela: 'sukarela', simapan: 'SIMAPAN' };
  /** Nomor bukti berurutan per jenis slip per bulan: SS-202612-0001 (setoran), SP-... (penarikan). */
  function noBukti(data, jenis, tgl) {
    const awalan = (jenis === 'setoran' ? 'SS' : 'SP') + '-' + tgl.slice(0, 4) + tgl.slice(5, 7);
    data.seq[awalan] = (data.seq[awalan] || 0) + 1;
    return awalan + '-' + String(data.seq[awalan]).padStart(4, '0');
  }
  /** Menjalankan beberapa perubahan sekaligus pada salinan; data asli hanya berubah bila semuanya sah. */
  function sekaligus(data, kerja) {
    const salin = structuredClone(data);
    const r = kerja(salin);
    if (r.ok) Object.assign(data, salin);
    return r;
  }

  /** Mendaftarkan anggota; nomor anggota manual, unik tanpa beda huruf besar kecil, tidak boleh diubah. Mengembalikan {ok, anggota} atau {ok:false, galat}. */
  function tambahAnggota(data, f, oleh) {
    const nama = String(f.nama || '').trim();
    if (nama.length < 2) return gagal('Nama anggota minimal 2 karakter.');
    const no = String(f.no || '').trim();
    if (!no) return gagal('Nomor anggota wajib diisi (samakan dengan nomor anggota di aplikasi POS).');
    if (data.anggota.some((x) => x.no.toLowerCase() === no.toLowerCase()))
      return gagal('Nomor anggota sudah dipakai: ' + no);
    const a = {
      id: uuid(),
      no,
      nama,
      alamat: f.alamat || '',
      telepon: f.telepon || '',
      tglMasuk: f.tglMasuk || '',
      status: 'aktif',
    };
    data.anggota.push(a);
    catat(data, oleh, 'anggota.tambah', a.no + ' ' + a.nama);
    return { ok: true, anggota: a };
  }
  /** Mengubah status anggota (aktif | tidak aktif | keluar); dicatat dengan nama pelaku. Tidak menghapus anggota. */
  function ubahStatus(data, id, status, oleh) {
    const a = data.anggota.find((x) => x.id === id);
    if (!a || !['aktif', 'tidak aktif', 'keluar'].includes(status)) return gagal('Anggota atau status tidak valid.');
    const lama = a.status;
    a.status = status;
    catat(data, oleh, 'anggota.status', a.no + ' ' + lama + ' -> ' + status);
    return { ok: true };
  }

  /** Pemeriksaan dasar sebuah transaksi (tanggal dan kasir). Mengembalikan teks galat atau null. */
  function dasarTrx(data, t, hariIni) {
    const g = cekUmum(data, t, hariIni);
    if (g) return g;
    if (!['tunai', 'bank'].includes(t.cara || 'tunai')) return 'Cara bayar harus tunai atau bank.';
    return '';
  }
  const dorong = (data, t) => {
    const x = Object.assign({ id: uuid(), cara: 'tunai', ts: new Date().toISOString() }, t);
    data.trx.push(x);
    catat(data, t.kasir, 'trx.' + t.jenis, JSON.stringify({ id: x.id, tgl: x.tgl }));
    return x;
  };

  /** Setoran simpanan (sub: pokok | wajib | sukarela | simapan). Jumlah bilangan bulat > 0. Mengembalikan {ok, trx} atau {ok:false, galat}. */
  function setor(data, f, hariIni) {
    let g = dasarTrx(data, f, hariIni) || cekAnggota(data, f.anggotaId).galat;
    if (g) return gagal(g);
    if (!['pokok', 'wajib', 'sukarela', 'simapan'].includes(f.sub)) return gagal('Jenis simpanan tidak dikenal.');
    if (!bilangan(f.jumlah)) return gagal('Jumlah harus bilangan bulat lebih dari 0.');
    return {
      ok: true,
      trx: dorong(data, {
        jenis: 'simpan',
        tgl: f.tgl,
        anggotaId: f.anggotaId,
        sub: f.sub,
        jumlah: f.jumlah,
        cara: f.cara,
        kasir: f.kasir,
      }),
    };
  }
  /** Penarikan simpanan; hanya sukarela dan simapan, tidak boleh melebihi saldo. Mengembalikan {ok, trx} atau {ok:false, galat}. */
  function tarik(data, f, hariIni) {
    let g = dasarTrx(data, f, hariIni) || cekAnggota(data, f.anggotaId).galat;
    if (g) return gagal(g);
    if (!['sukarela', 'simapan'].includes(f.sub))
      return gagal(
        'Hanya simpanan sukarela dan SIMAPAN yang bisa ditarik. Simpanan pokok dan wajib dikembalikan saat anggota keluar, di luar v1.',
      );
    if (!bilangan(f.jumlah)) return gagal('Jumlah harus bilangan bulat lebih dari 0.');
    const saldo = U.saldoSimpanan(efektif(data), f.anggotaId, f.sub);
    if (f.jumlah > saldo) return gagal('Penarikan melebihi saldo simpanan ' + NAMA_SUB[f.sub] + ' (' + saldo + ').');
    return {
      ok: true,
      trx: dorong(data, {
        jenis: 'tarik',
        tgl: f.tgl,
        anggotaId: f.anggotaId,
        sub: f.sub,
        jumlah: f.jumlah,
        cara: f.cara,
        kasir: f.kasir,
      }),
    };
  }

  // ---- Pinjaman: pengajuan -> persetujuan (orang lain) -> pencairan (kasir lain) ----
  function ajukan(data, f) {
    const c = cekAnggota(data, f.anggotaId);
    if (c.galat) return gagal(c.galat);
    if (!bilangan(f.pokok) || !bilangan(f.tenor)) return gagal('Pokok dan tenor harus bilangan bulat lebih dari 0.');
    if (!(f.suku >= 0)) return gagal('Suku jasa tidak valid.');
    if (!f.pengaju || !String(f.pengaju).trim()) return gagal('Nama pengaju wajib diisi.');
    try {
      U.jadwal({ pokok: f.pokok, tenor: f.tenor, metode: f.metode, suku: f.suku, tglCair: f.tgl });
    } catch (e) {
      return gagal(e.message);
    }
    data.seq.pinjaman += 1;
    const p = {
      id: uuid(),
      no: 'P' + String(data.seq.pinjaman).padStart(4, '0'),
      anggotaId: f.anggotaId,
      pokok: f.pokok,
      tenor: f.tenor,
      metode: f.metode,
      suku: f.suku,
      status: 'diajukan',
      pengaju: String(f.pengaju).trim(),
      tglAjuan: f.tgl,
      penyetuju: '',
      tglCair: '',
      jadwal: null,
    };
    data.pinjaman.push(p);
    catat(data, p.pengaju, 'pinjaman.ajukan', p.no);
    return { ok: true, pinjaman: p };
  }
  function putuskan(data, id, penyetuju, setuju) {
    const p = data.pinjaman.find((x) => x.id === id);
    if (!p || p.status !== 'diajukan') return gagal('Pengajuan tidak ditemukan atau sudah diputuskan.');
    const nama = String(penyetuju || '').trim();
    if (!nama) return gagal('Nama penyetuju wajib diisi.');
    if (nama.toLowerCase() === p.pengaju.toLowerCase())
      return gagal('Pengajuan tidak boleh disetujui oleh pengaju sendiri.');
    p.status = setuju ? 'disetujui' : 'ditolak';
    p.penyetuju = nama;
    catat(data, nama, setuju ? 'pinjaman.setuju' : 'pinjaman.tolak', p.no);
    return { ok: true };
  }
  function cairkan(data, f, hariIni) {
    const p = data.pinjaman.find((x) => x.id === f.pinjamanId);
    if (!p || p.status !== 'disetujui') return gagal('Pinjaman belum disetujui.');
    const g = dasarTrx(data, f, hariIni) || cekAnggota(data, p.anggotaId).galat;
    if (g) return gagal(g);
    const k = String(f.kasir).trim().toLowerCase();
    if (k === p.pengaju.toLowerCase() || k === p.penyetuju.toLowerCase())
      return gagal('Kasir yang mencairkan harus berbeda dari pengaju dan penyetuju.');
    const provisi = bulat((p.pokok * data.param.provisiPersen) / 100),
      crk = bulat((p.pokok * data.param.crkPersen) / 100);
    p.jadwal = U.jadwal({ pokok: p.pokok, tenor: p.tenor, metode: p.metode, suku: p.suku, tglCair: f.tgl });
    p.status = 'aktif';
    p.tglCair = f.tgl;
    return {
      ok: true,
      trx: dorong(data, {
        jenis: 'cair',
        tgl: f.tgl,
        anggotaId: p.anggotaId,
        pinjamanId: p.id,
        pokok: p.pokok,
        provisi,
        crk,
        cara: f.cara,
        kasir: f.kasir,
        slipId: uuid(),
        noBukti: noBukti(data, 'penarikan', f.tgl),
      }),
    };
  }
  function tagihan(data, pinjamanId, tgl) {
    const p = data.pinjaman.find((x) => x.id === pinjamanId);
    if (!p || !p.jadwal) return null;
    return U.ringkasPinjaman(p, efektif(data), tgl, data.param.denda);
  }
  /**
   * f: {pinjamanId, tgl, jumlah, denda, kasir, cara, lunas?, jasaLunas?, pokok?, jasa?}; lunas = pelunasan dipercepat (jasa diisi petugas).
   * Bila param.bagiAngsuran = 'isian', pokok dan jasa diambil dari isian kasir; selain itu jumlah dibagi otomatis.
   * Pemeriksaan selalu memakai SEMUA pembayaran, sehingga input bertanggal mundur tidak bisa membayar dua kali.
   */
  function angsur(data, f, hariIni) {
    const p = data.pinjaman.find((x) => x.id === f.pinjamanId);
    if (!p || p.status !== 'aktif') return gagal('Pinjaman tidak aktif.');
    const g = dasarTrx(data, f, hariIni) || cekAnggota(data, p.anggotaId).galat;
    if (g) return gagal(g);
    const denda = f.denda || 0;
    if (!Number.isInteger(denda) || denda < 0) return gagal('Denda tidak valid.');
    if (f.tgl < p.tglCair) return gagal('Tanggal angsuran tidak boleh sebelum tanggal pencairan (' + p.tglCair + ').');
    const bayar = U.totalBayar(p.id, data.trx);
    const sisaPokok = p.pokok - bayar.pokok,
      sisaJasa = p.jadwal.reduce((s, x) => s + x.jasa, 0) - bayar.jasa;
    let pokok, jasa;
    if (f.lunas) {
      if (!Number.isInteger(f.jasaLunas) || f.jasaLunas < 0) return gagal('Jasa pelunasan harus diisi (0 atau lebih).');
      pokok = sisaPokok;
      jasa = f.jasaLunas;
      if (pokok <= 0) return gagal('Pinjaman sudah lunas.');
    } else if (data.param.bagiAngsuran === 'isian' || p.saldoAwal) {
      pokok = f.pokok || 0;
      jasa = f.jasa || 0;
      if (![pokok, jasa].every((x) => Number.isInteger(x) && x >= 0) || pokok + jasa + denda <= 0)
        return gagal('Isi angsuran pokok atau jasa dengan bilangan bulat.');
      if (pokok > sisaPokok) return gagal('Pokok melebihi sisa pokok (' + sisaPokok + ').');
      if (!p.saldoAwal && jasa > sisaJasa) return gagal('Jasa melebihi sisa jasa menurut jadwal (' + sisaJasa + ').');
    } else {
      if (!bilangan(f.jumlah)) return gagal('Jumlah harus bilangan bulat lebih dari 0.');
      const a = U.alokasi(p.jadwal, bayar, f.jumlah, denda);
      if (a.lebih > 0)
        return gagal(
          'Pembayaran melebihi total tagihan sebesar ' +
            a.lebih +
            '. Gunakan pelunasan dipercepat bila ingin melunasi.',
        );
      pokok = a.pokok;
      jasa = a.jasa;
      if (a.denda !== denda) return gagal('Jumlah kurang dari denda yang diisi.');
    }
    const t = dorong(data, {
      jenis: 'angsur',
      tgl: f.tgl,
      anggotaId: p.anggotaId,
      pinjamanId: p.id,
      pokok,
      jasa,
      denda,
      cara: f.cara,
      kasir: f.kasir,
      lunas: !!f.lunas,
    });
    if (p.pokok - U.totalBayar(p.id, data.trx).pokok <= 0) p.status = 'lunas';
    return { ok: true, trx: t };
  }
  function adm(data, f, hariIni) {
    const g = dasarTrx(data, f, hariIni) || cekAnggota(data, f.anggotaId).galat;
    if (g) return gagal(g);
    if (!bilangan(f.jumlah)) return gagal('Jumlah harus bilangan bulat lebih dari 0.');
    return {
      ok: true,
      trx: dorong(data, {
        jenis: 'adm',
        tgl: f.tgl,
        anggotaId: f.anggotaId,
        jumlah: f.jumlah,
        cara: f.cara,
        kasir: f.kasir,
      }),
    };
  }

  // ---- Kas ----
  /** Pengaruh satu transaksi pada kas tunai (positif = masuk). Setoran ke bank selalu mengurangi kas tunai. */
  function dampakKas(t) {
    const x = t.pembalik ? -1 : 1;
    if (t.jenis === 'setorBank') return -x * t.jumlah;
    if ((t.cara || 'tunai') !== 'tunai') return 0;
    if (t.jenis === 'simpan' || t.jenis === 'adm') return x * t.jumlah;
    if (t.jenis === 'tarik') return -x * t.jumlah;
    if (t.jenis === 'cair') return -x * (t.pokok - t.provisi - t.crk);
    if (t.jenis === 'angsur') return x * (t.pokok + t.jasa + (t.denda || 0));
    return 0;
  }
  /** Tanggal posisi saldo referensi template: posisiSaldo, atau akhir bulan sebelum periode. Tanpa template: ''. */
  function posisiSaldo(T) {
    if (!T) return '';
    if (TGL.test(T.posisiSaldo || '')) return T.posisiSaldo;
    return new Date(Date.UTC(T.periode.tahun, T.periode.bulan - 1, 0)).toISOString().slice(0, 10);
  }
  /**
   * Saldo kas tunai akhir hari `tgl`. Saldo referensi template sudah memuat semua transaksi sampai posisi saldo,
   * jadi hanya transaksi sesudahnya yang ditambahkan; tanggal sebelum posisi saldo dihitung mundur.
   */
  function kasTunaiSampai(data, tgl) {
    const T = data.template;
    const ref = (T && T.saldoReferensi && T.pemetaan && T.saldoReferensi[T.pemetaan.kasTunai]) || 0;
    const posisi = posisiSaldo(T);
    const jumlah = (dari, sampai) =>
      efektif(data)
        .filter((t) => t.tgl > dari && t.tgl <= sampai)
        .reduce((s, t) => s + dampakKas(t), 0);
    return tgl >= posisi ? ref + jumlah(posisi, tgl) : ref - jumlah(tgl, posisi);
  }
  function setorBank(data, f, hariIni) {
    const g = cekUmum(data, f, hariIni);
    if (g) return gagal(g);
    if (!bilangan(f.jumlah)) return gagal('Jumlah harus bilangan bulat lebih dari 0.');
    if (f.jumlah > kasTunaiSampai(data, f.tgl)) return gagal('Setoran melebihi saldo kas tunai sistem.');
    return { ok: true, trx: dorong(data, { jenis: 'setorBank', tgl: f.tgl, jumlah: f.jumlah, kasir: f.kasir }) };
  }
  /** Tutup kas satu hari: mengunci semua transaksi pada tanggal itu. */
  function tutupKas(data, f, hariIni) {
    if (!TGL.test(f.tgl || '')) return gagal('Tanggal tidak valid.');
    if (hariIni && f.tgl > hariIni) return gagal('Tanggal depan tidak bisa ditutup.');
    if (data.tutup[f.tgl]) return gagal('Kas tanggal ini sudah ditutup.');
    if (!f.kasir || !String(f.kasir).trim()) return gagal('Nama kasir wajib diisi.');
    if (!Number.isInteger(f.saldoFisik) || f.saldoFisik < 0)
      return gagal('Saldo fisik harus bilangan bulat 0 atau lebih.');
    const sistem = kasTunaiSampai(data, f.tgl),
      selisih = f.saldoFisik - sistem;
    if (selisih !== 0 && !String(f.alasan || '').trim())
      return gagal('Ada selisih ' + selisih + ' antara uang fisik dan sistem; alasan wajib diisi.');
    data.tutup[f.tgl] = {
      kasir: f.kasir,
      saldoSistem: sistem,
      saldoFisik: f.saldoFisik,
      selisih,
      alasan: f.alasan || '',
      ts: new Date().toISOString(),
    };
    catat(data, f.kasir, 'kas.tutup', f.tgl + ' selisih ' + selisih);
    return { ok: true, tutup: data.tutup[f.tgl] };
  }

  /** Pembalik: transaksi baru dengan angka asli dan tanda pembalik, pada tanggal yang masih terbuka. */
  function balik(data, f, hariIni) {
    const asal = data.trx.find((t) => t.id === f.trxId);
    if (!asal || asal.pembalik) return gagal('Transaksi asal tidak ditemukan atau sudah berupa pembalik.');
    if (data.trx.some((t) => t.pembalikDari === asal.id)) return gagal('Transaksi ini sudah dibalik.');
    if (asal.jenis === 'awal')
      return gagal('Saldo awal hasil impor tidak dibalik satu per satu. Gunakan pembatalan impor di menu Impor.');
    if (!String(f.alasan || '').trim()) return gagal('Alasan pembalikan wajib diisi.');
    const g = cekUmum(data, f, hariIni);
    if (g) return gagal(g);
    if (f.tgl < asal.tgl) return gagal('Tanggal pembalik tidak boleh sebelum transaksi asal.');
    if (
      asal.jenis === 'simpan' &&
      NAMA_SUB[asal.sub] &&
      U.saldoSimpanan(efektif(data), asal.anggotaId, asal.sub) < asal.jumlah
    )
      return gagal('Pembalikan membuat saldo ' + NAMA_SUB[asal.sub] + ' negatif.');
    if (asal.jenis === 'cair') {
      if (
        data.trx.some(
          (t) =>
            t.pinjamanId === asal.pinjamanId &&
            t.jenis === 'angsur' &&
            !t.pembalik &&
            !data.trx.some((b) => b.pembalikDari === t.id),
        )
      )
        return gagal('Pencairan tidak bisa dibalik selama masih ada angsuran yang belum dibalik.');
    }
    const t = Object.assign({}, asal, {
      id: uuid(),
      tgl: f.tgl,
      pembalik: true,
      pembalikDari: asal.id,
      alasan: f.alasan,
      kasir: f.kasir,
      ts: new Date().toISOString(),
    });
    data.trx.push(t);
    const p = asal.pinjamanId && data.pinjaman.find((x) => x.id === asal.pinjamanId);
    if (p) {
      if (asal.jenis === 'cair') {
        p.status = 'disetujui';
        p.jadwal = null;
        p.tglCair = '';
      } else if (asal.jenis === 'angsur' && p.status === 'lunas') p.status = 'aktif';
    }
    catat(data, f.kasir, 'trx.balik', asal.id + ': ' + f.alasan);
    return { ok: true, trx: t };
  }

  /**
   * Satu slip = satu nomor bukti untuk beberapa pos. Semua pos tersimpan, atau tidak satu pun.
   * f: {jenis:'setoran'|'penarikan', anggotaId, tgl, kasir, cara,
   *     pos:{pokok, wajib, sukarela, simapan, adm}, angsuran?:{pinjamanId, jumlah, pokok, jasa, denda, lunas, jasaLunas}}
   */
  function simpanSlip(data, f, hariIni) {
    if (!['setoran', 'penarikan'].includes(f.jenis)) return gagal('Jenis slip tidak dikenal.');
    const setoran = f.jenis === 'setoran',
      pos = f.pos || {};
    const boleh = setoran ? ['pokok', 'wajib', 'sukarela', 'simapan', 'adm'] : ['sukarela', 'simapan'];
    for (const [k, v] of Object.entries(pos)) {
      if (!v) {
        if (Number.isNaN(v)) return gagal('Jumlah tidak valid.');
        continue;
      }
      if (!boleh.includes(k)) return gagal('Pos ' + k + ' tidak berlaku pada slip ' + f.jenis + '.');
      if (!bilangan(v)) return gagal('Setiap jumlah harus bilangan bulat lebih dari 0.');
    }
    const g = setoran && f.angsuran;
    if (!g && !boleh.some((k) => pos[k])) return gagal('Isi minimal satu pos pada slip.');
    return sekaligus(data, (d) => {
      const umum = { anggotaId: f.anggotaId, tgl: f.tgl, kasir: f.kasir, cara: f.cara };
      const hasil = [];
      if (g) {
        const p = d.pinjaman.find((x) => x.id === g.pinjamanId);
        if (!p || p.anggotaId !== f.anggotaId) return gagal('Pinjaman itu bukan milik anggota ini.');
        const r = angsur(d, Object.assign({}, g, umum), hariIni);
        if (!r.ok) return r;
        hasil.push(r.trx);
      }
      for (const k of boleh) {
        if (!pos[k]) continue;
        const r =
          k === 'adm'
            ? adm(d, Object.assign({ jumlah: pos[k] }, umum), hariIni)
            : (setoran ? setor : tarik)(d, Object.assign({ sub: k, jumlah: pos[k] }, umum), hariIni);
        if (!r.ok) return r;
        hasil.push(r.trx);
      }
      const slipId = uuid(),
        no = noBukti(d, f.jenis, f.tgl);
      hasil.forEach((t) => {
        t.slipId = slipId;
        t.noBukti = no;
      });
      return { ok: true, slipId, noBukti: no, trx: hasil };
    });
  }
  /** Membalik semua pos satu slip yang belum dibalik. f: {slipId, tgl, kasir, alasan} */
  function balikSlip(data, f, hariIni) {
    const sisa = data.trx.filter(
      (t) => t.slipId === f.slipId && !t.pembalik && !data.trx.some((b) => b.pembalikDari === t.id),
    );
    if (!sisa.length) return gagal('Slip tidak ditemukan atau sudah dibalik.');
    return sekaligus(data, (d) => {
      for (const t of sisa) {
        const r = balik(d, { trxId: t.id, tgl: f.tgl, kasir: f.kasir, alasan: f.alasan }, hariIni);
        if (!r.ok) return r;
      }
      return { ok: true };
    });
  }

  /**
   * Peringatan sebelum template T dimuat. Tidak mengubah data dan tidak melarang: pemakai yang memutuskan.
   * @returns {string[]}
   */
  function periksaTemplat(data, T, hariIni) {
    const posisi = posisiSaldo(T),
      pesan = [];
    if (hariIni && posisi >= hariIni)
      pesan.push(
        'Posisi saldo template ' +
          posisi +
          ' belum lewat. Setelah dimuat, transaksi sampai tanggal itu tidak bisa dicatat lagi.',
      );
    // Terekspor = ada berkas data yang rentangnya memuat tanggal transaksi dan dibuat sesudah transaksi dicatat
    const terekspor = (t) =>
      data.batch.some((b) => b.dari <= t.tgl && t.tgl <= b.sampai && (!t.ts || t.ts <= b.dibuat));
    const belum = efektif(data).filter((t) => t.jenis !== 'awal' && t.tgl <= posisi && !terekspor(t));
    if (belum.length)
      pesan.push(
        belum.length +
          ' transaksi bertanggal sampai ' +
          posisi +
          ' belum ada di berkas data mana pun (tanggal ' +
          [...new Set(belum.map((t) => t.tgl))].sort().join(', ') +
          '). Template menganggapnya sudah masuk KDMP Akuntansi. Sebaiknya ekspor dan impor dulu, lalu minta template baru.',
      );
    return pesan;
  }

  /** Daftar hari yang punya transaksi tetapi belum ditutup, dalam rentang. */
  function hariBelumTutup(data, dari, sampai) {
    return [
      ...new Set(
        data.trx
          .filter((t) => !t.dibatalkan && t.jenis !== 'awal' && t.tgl >= dari && t.tgl <= sampai)
          .map((t) => t.tgl),
      ),
    ]
      .filter((d) => !data.tutup[d])
      .sort();
  }

  /** Periksa dan buat berkas data USP untuk KDMP Akuntansi. */
  /**
   * Menyusun data ekspor tanpa efek samping (tidak mencatat batch dan audit): dipakai untuk pratinjau dan oleh ekspor().
   * Syarat sama dengan ekspor. Mengembalikan {ok, data} atau {ok:false, galat}.
   */
  async function siapkanEkspor(data, f) {
    const T = data.template;
    if (!T) return gagal('Impor acuan dari KDMP Akuntansi dulu (tab Pertukaran).');
    if (!f.dari || !f.sampai || f.dari > f.sampai) return gagal('Rentang tanggal tidak valid.');
    const per = T.periode,
      awal = per.tahun + '-' + String(per.bulan).padStart(2, '0');
    if (f.dari.slice(0, 7) !== awal || f.sampai.slice(0, 7) !== awal)
      return gagal('Rentang harus berada dalam bulan template (' + awal + ').');
    const buka = hariBelumTutup(data, f.dari, f.sampai);
    if (buka.length) return gagal('Kas belum ditutup pada: ' + buka.join(', '));
    if (!T.pemetaan.simapan && efektif(data).some((t) => t.sub === 'simapan' && t.tgl >= f.dari && t.tgl <= f.sampai))
      return gagal(
        'Ada transaksi SIMAPAN, tetapi template belum memetakan rekeningnya (pemetaan.simapan). Minta template yang memuat akun SIMAPAN.',
      );
    let o;
    try {
      o = await U.bangunDataUsp({
        template: T,
        trx: data.trx,
        dari: f.dari,
        sampai: f.sampai,
        idBatch: f.idBatch || uuid(),
        dibuat: f.dibuat || new Date().toISOString(),
        crkPersen: data.param.crkPersen,
      });
    } catch (e) {
      return gagal(e.message);
    }
    if (o.kontrol.totalDebit !== o.kontrol.totalKredit) return gagal('Total debit dan kredit tidak sama.');
    if (!o.jurnal.length) return gagal('Tidak ada transaksi pada rentang itu.');
    return { ok: true, data: o };
  }

  /** Ekspor sungguhan: sama dengan siapkanEkspor, lalu mencatat batch dan audit. f.idBatch dan f.dibuat dari pratinjau menjaga isi berkas sama dengan yang dilihat. */
  async function ekspor(data, f) {
    const T = data.template;
    const h = await siapkanEkspor(data, f);
    if (!h.ok) return h;
    const o = h.data;
    data.batch.push({
      idBatch: o.idBatch,
      idTemplat: T.idTemplat,
      dari: f.dari,
      sampai: f.sampai,
      dibuat: o.dibuat,
      checksum: o.kontrol.checksum,
    });
    catat(data, f.oleh, 'ekspor', o.idBatch + ' ' + f.dari + '..' + f.sampai);
    return { ok: true, data: o };
  }

  /**
   * Isi bagian anggota.ringkas untuk POS: hanya {id, no, nama, status}. Alamat, telepon, simpanan, dan pinjaman tidak ikut.
   * Anggota berstatus keluar tetap disertakan (status membedakan) supaya pelanggan POS yang sudah bertaut ikut diperbarui.
   */
  function anggotaRingkas(data) {
    return (data.anggota || [])
      .map((a) => ({ id: a.id, no: String(a.no == null ? '' : a.no), nama: String(a.nama || ''), status: String(a.status || 'aktif') }))
      .sort((x, y) => (x.no < y.no ? -1 : x.no > y.no ? 1 : x.id < y.id ? -1 : 1));
  }

  /**
   * Memecah data USP menjadi dua isi bagian sensitif kdmp-db (keduanya dienkripsi pemanggil):
   * `anggota` = {anggota: [...]}, `simpanpinjam` = semua isi data selain daftar anggota (trx, pinjaman, tutup, param, saldoAwal, audit, seq, template, acuan, batch, rev, ...).
   * Pembagian ini tanpa kehilangan: susunData(...) mengembalikan data yang sama.
   */
  function bagianSensitif(data) {
    const salin = (x) => JSON.parse(JSON.stringify(x));
    const sisa = salin(data);
    delete sisa.anggota;
    return { anggota: { anggota: salin(data.anggota || []) }, simpanpinjam: sisa };
  }
  /** Kebalikan bagianSensitif. Mengembalikan {ok, data} atau {ok:false, galat}. */
  function susunData(anggota, simpanpinjam) {
    if (!anggota || !Array.isArray(anggota.anggota)) return { ok: false, galat: 'Bagian anggota tidak lengkap.' };
    const s = simpanpinjam;
    if (!s || typeof s !== 'object' || !Array.isArray(s.trx) || !Array.isArray(s.pinjaman) || !s.param || typeof s.tutup !== 'object')
      return { ok: false, galat: 'Bagian simpan pinjam tidak lengkap.' };
    return { ok: true, data: Object.assign({}, s, { anggota: anggota.anggota }) };
  }

  return {
    siapkanEkspor,
    bagianSensitif,
    susunData,
    anggotaRingkas,
    dataBaru,
    simpanSlip,
    balikSlip,
    tambahAnggota,
    ubahStatus,
    setor,
    tarik,
    ajukan,
    putuskan,
    cairkan,
    tagihan,
    angsur,
    adm,
    setorBank,
    tutupKas,
    balik,
    kasTunaiSampai,
    periksaTemplat,
    hariBelumTutup,
    ekspor,
  };
});
