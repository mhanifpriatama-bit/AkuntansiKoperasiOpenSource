/*
 * Panel Database dinonaktifkan: penyimpanan otomatis dan tombol Simpan ada di header.
 * Titik pulih tetap dikelola otomatis oleh app/simpan.js, tetapi tidak ditampilkan di antarmuka.
 */
(function (KDMP) {
  'use strict';
  KDMP.app.panelDb = { html: () => '' };
})(globalThis.KDMP);
