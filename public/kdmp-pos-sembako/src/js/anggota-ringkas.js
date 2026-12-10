/*
 * Anggota ringkas di POS: rujukan pelanggan ke bagian `anggota.ringkas` milik USP ({id, no, nama, status}, tanpa alamat/telepon).
 * Logika murni tanpa DOM. POS tidak pernah menerima bagian `anggota` (sensitif), hanya bagian ini.
 *
 *   saring(isi)                    -> {daftar, galat[]}  merapikan isi bagian: hanya id/no/nama/status, id unik
 *   status(S, pel)                 -> boolean anggota? Pelanggan bertaut: status rujukan bukan 'keluar'. Rujukan belum dimuat: tanda lama `anggota`.
 *   terapkan(S, daftar)            -> {tertaut, otomatis, belumCocok}  mengganti S.anggotaRingkas, menyegarkan pelanggan bertaut,
 *                                     dan menautkan otomatis pelanggan ber-noAnggota yang cocok nomor (tanpa beda huruf besar/kecil)
 *   tautkan(S, pelId, anggotaId)   -> {ok, galat?}  anggotaId kosong = lepas tautan; satu anggota hanya untuk satu pelanggan
 */
(function (POS) {
  'use strict';
  const kunci = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const tidakAktif = (r) => r.status === 'keluar';

  function saring(isi) {
    const galat = [],
      daftar = [],
      ada = new Set();
    if (!Array.isArray(isi)) return { daftar, galat: ['Isi anggota.ringkas harus berupa daftar.'] };
    isi.forEach((r, i) => {
      if (!r || typeof r.id !== 'string' || !r.id) return galat.push('Baris ' + (i + 1) + ': id anggota kosong.');
      if (ada.has(r.id)) return galat.push('Baris ' + (i + 1) + ': id anggota ganda.');
      ada.add(r.id);
      daftar.push({ id: r.id, no: String(r.no == null ? '' : r.no), nama: String(r.nama || ''), status: String(r.status || 'aktif') });
    });
    return { daftar, galat };
  }

  const rujuk = (S, id) => (S.anggotaRingkas || []).find((x) => x.id === id);

  function status(S, pel) {
    if (!pel) return false;
    if (pel.anggotaId) {
      const r = rujuk(S, pel.anggotaId);
      if (r) return !tidakAktif(r);
    }
    return !!pel.anggota;
  }

  function sinkron(p, r) {
    p.noAnggota = r.no;
    p.anggota = !tidakAktif(r);
  }

  function terapkan(S, daftar) {
    S.anggotaRingkas = daftar;
    const peta = new Map(daftar.map((r) => [r.id, r]));
    const dipakai = new Set(S.pelanggan.filter((p) => p.anggotaId && peta.has(p.anggotaId)).map((p) => p.anggotaId));
    const perNo = new Map();
    daftar.forEach((r) => r.no && !perNo.has(kunci(r.no)) && perNo.set(kunci(r.no), r));
    let tertaut = 0,
      otomatis = 0,
      belumCocok = 0;
    S.pelanggan.forEach((p) => {
      if (p.anggotaId && peta.has(p.anggotaId)) {
        sinkron(p, peta.get(p.anggotaId));
        return void tertaut++;
      }
      if (!p.anggotaId && p.noAnggota) {
        const r = perNo.get(kunci(p.noAnggota));
        if (r && !dipakai.has(r.id)) {
          p.anggotaId = r.id;
          dipakai.add(r.id);
          sinkron(p, r);
          return void (tertaut++, otomatis++);
        }
        belumCocok++;
      }
    });
    return { tertaut, otomatis, belumCocok };
  }

  function tautkan(S, pelId, anggotaId) {
    const p = S.pelanggan.find((x) => x.id === pelId);
    if (!p) return { ok: false, galat: 'Pelanggan tidak ada.' };
    if (!anggotaId) {
      delete p.anggotaId;
      return { ok: true };
    }
    const r = rujuk(S, anggotaId);
    if (!r) return { ok: false, galat: 'Anggota tidak ada di daftar ringkas.' };
    const lain = S.pelanggan.find((x) => x.id !== pelId && x.anggotaId === anggotaId);
    if (lain) return { ok: false, galat: 'Anggota itu sudah ditautkan ke pelanggan "' + lain.nama + '".' };
    p.anggotaId = anggotaId;
    sinkron(p, r);
    return { ok: true };
  }

  POS.anggotaRingkas = { saring, status, terapkan, tautkan };
})((globalThis.POS = globalThis.POS || {}));
