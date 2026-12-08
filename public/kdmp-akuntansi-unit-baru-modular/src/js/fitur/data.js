/*
 * Tab Data (unit USP/Sembako): hanya Backup/Restore/Impor (app/pertukaran.js) dan panel database (app/panel-db.js),
 * ditambah ganti sandi dan keluar. Identitas koperasi tidak diisi di sini: diambil dari data acuan Bendahara (app/acuan.js).
 */
(function (KDMP) {
  'use strict';
  const { klik } = KDMP.ui.aksi;

  function render() {
    KDMP.ui.dom.isi(
      `<div class=bar><button ${klik('sandi.gantiUnit')}>Ganti sandi</button><button ${klik('sesi.keluar')}>Keluar</button></div><p class=c>Data tersimpan otomatis di database browser ini (offline, tanpa server) dan akan hilang bila data situs browser dihapus. Unduh <b>Backup</b> secara rutin dan simpan di tempat lain (flashdisk, folder Documents).</p>`,
    );
    KDMP.ui.dom.tambahDiAkhir(KDMP.app.pertukaran.html());
    KDMP.ui.dom.tambahDiAkhir(KDMP.app.panelDb.html());
  }

  KDMP.app.tab['Data'] = { render };
})(globalThis.KDMP);
