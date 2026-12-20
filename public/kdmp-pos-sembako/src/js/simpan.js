/*
 * Penyimpanan lokal: satu rekaman state di IndexedDB (database kdmp_pos_sembako), tertunda 300 ms setelah perubahan.
 * Tanpa enkripsi: POS dipakai di perangkat kasir; backup JSON bisa diunduh dari tab Sinkron & Backup.
 */
(function (POS) {
  'use strict';
  const NAMA = 'kdmp_pos_sembako';
  let db = null,
    timer = null;

  const buka = () =>
    new Promise((ok, gagal) => {
      const r = indexedDB.open(NAMA, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => gagal(r.error);
    });
  const tx = (mode) => db.transaction('s', mode).objectStore('s');
  const req = (r) =>
    new Promise((ok, gagal) => {
      r.onsuccess = () => ok(r.result);
      r.onerror = () => gagal(r.error);
    });

  const kosong = () => ({ tpl: null, barang: [], pelanggan: [], anggotaRingkas: [], pemasok: [], penitip: [], tx: [], kirim: [], seq: 0, versi: 1, rev: 0 });

  async function muat() {
    try {
      db = await buka();
    } catch (e) {
      db = null;
      return kosong();
    }
    return (await req(tx('readonly').get('state'))) || kosong();
  }
  async function simpanSekarang(S) {
    clearTimeout(timer);
    timer = null;
    try {
      if (db) await req(tx('readwrite').put(JSON.parse(JSON.stringify(S)), 'state'));
    } catch (e) {
      POS.status && POS.status('GAGAL menyimpan');
      POS.u && POS.u.toast('Data gagal disimpan. Unduh backup sekarang.', true);
      return;
    }
    POS.status && POS.status('Tersimpan ' + new Date().toLocaleTimeString('id-ID'));
  }
  function jadwalkan(S) {
    S.rev = (S.rev | 0) + 1;
    POS.status && POS.status('Menyimpan…');
    clearTimeout(timer);
    timer = setTimeout(() => simpanSekarang(S), 300);
  }
  // Tab ditutup atau aplikasi pindah ke latar sebelum jeda 300 ms: simpan segera
  const tuntaskan = () => {
    if (timer && POS.S) simpanSekarang(POS.S);
  };
  if (globalThis.addEventListener) {
    globalThis.addEventListener('pagehide', tuntaskan);
    globalThis.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') tuntaskan();
    });
  }
  async function hapusSemua() {
    if (db) await req(tx('readwrite').delete('state'));
  }

  POS.simpan = { muat, simpanSekarang, jadwalkan, kosong, hapusSemua, tersedia: () => !!db };
})((globalThis.POS = globalThis.POS || {}));
