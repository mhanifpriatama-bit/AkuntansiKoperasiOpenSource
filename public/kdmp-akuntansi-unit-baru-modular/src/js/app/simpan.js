/*
 * Simpan otomatis data aktif ke IndexedDB (terenkripsi dengan kunci sesi), tertunda 300 ms setelah perubahan
 * terakhir. Sekali sehari, sebelum simpan pertama, salinan versi sebelumnya dijadikan titik pulih otomatis.
 */
(function (KDMP) {
  'use strict';
  const kripto = KDMP.security.kripto;
  const kv = KDMP.storage.kv;
  const app = KDMP.app.state;
  let timer;
  let kotor = false;
  let terakhir = '';
  let hariSnapshot = '';
  let dasar; // nilai terenkripsi yang terakhir dibaca/ditulis tab ini
  let antre = Promise.resolve();
  let bentrok = false;
  const PESAN_BENTROK =
    'Data unit ini sudah diubah di tab/jendela lain. Perubahan di tab ini TIDAK disimpan. Catat entri yang belum tersimpan, lalu muat ulang halaman.';

  function tolak() {
    kotor = true; // peringatan sebelum menutup halaman tetap muncul
    if (!bentrok) alert(PESAN_BENTROK);
    bentrok = true;
    throw new Error(PESAN_BENTROK);
  }

  /** Simpan berurutan, agar dua simpan dari tab yang sama tidak dianggap bentrok. */
  function saatIni() {
    const hasil = antre.then(tulis);
    antre = hasil.catch(() => {});
    return hasil;
  }

  async function tulis() {
    clearTimeout(timer);
    if (!app.data || !app.kunci.DK) return;
    const d = Object.assign({}, app.data);
    delete d.units; // data unit untuk konsolidasi tidak ikut disimpan di data Admin
    const blob = await kripto.enkripsiJson(app.kunci.DK, d);
    const hari = new Date().toISOString().slice(0, 10);
    if (hariSnapshot != hari) {
      hariSnapshot = hari;
      const lama = await kv.get(app.kunci.KEY);
      if (lama !== dasar) tolak();
      if (lama) await KDMP.storage.titikPulih.buat(app.unit, 'Otomatis (sebelum perubahan pertama hari ini)', lama);
      await KDMP.storage.titikPulih.pangkas(app.unit);
    }
    if (!(await kv.setJikaSama(app.kunci.KEY, dasar, blob))) tolak();
    dasar = blob;
    kotor = false;
    terakhir = new Date().toLocaleTimeString('id-ID');
    KDMP.ui.header.statusSimpan(kotor, terakhir);
  }

  /** Menandai ada perubahan; simpan sungguhan dijalankan 300 ms kemudian. */
  function jadwalkan() {
    kotor = true;
    KDMP.ui.header.statusSimpan(kotor, terakhir);
    clearTimeout(timer);
    timer = setTimeout(() => saatIni().catch((e) => console.warn(e.message)), 300);
  }

  /** Dipanggil saat sesi baru dimulai. */
  function reset() { hariSnapshot = ''; terakhir = ''; kotor = false; dasar = undefined; bentrok = false; }

  /** Mencatat nilai tersimpan yang menjadi dasar data di layar. */
  function catatDasar(v) { dasar = v; }

  async function manual() {
    if (!app.data) return;
    try {
      await saatIni();
    } catch (e) {
      return alert(e.message);
    }
    KDMP.ui.pesan.toast('Data tersimpan ke database aplikasi (' + terakhir + ')');
  }

  KDMP.app.simpan = { saatIni, jadwalkan, reset, catatDasar, manual, adaPerubahan: () => kotor, waktuTerakhir: () => terakhir };
  KDMP.ui.aksi.daftar({ 'simpan.manual': () => manual() });
})(globalThis.KDMP);
