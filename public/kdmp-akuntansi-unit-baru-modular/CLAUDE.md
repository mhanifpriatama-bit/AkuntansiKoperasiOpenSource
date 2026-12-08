# KDMP Akuntansi (sumber modular)

Baca `/CLAUDE.md` (akar) dan `README.md` folder ini (dokumentasi lengkap, 330+ baris) lebih dulu.

- Sumber di `src/js/` (urutan muat didaftarkan di `src/kerangka.html`): `config/` data tetap, `core/` logika murni tanpa DOM (uji di Node), `app/` alur aplikasi, `fitur/` tab, `storage/`, `security/`, `ui/`. Namespace global `KDMP`.
- Backup/Restore/Impor: `core/pertukaran.js` (salinan identik), `app/pertukaran.js` (Impor + panel), `app/cadangan.js`, `storage/backup.js`.
- Kontrak unit: `core/pos-kontrak.js`, `core/usp-kontrak.js`; alur impor `app/impor-pos.js`, `app/impor-usp.js`.
- Menambah modul: tambahkan berkasnya **dan** daftarkan di `src/kerangka.html`, kalau tidak tidak ikut build.
- Perintah: `python3 build.py` (atau `node build.js`) → `dist/kdmp-akuntansi.html`; uji Node: `node alat/uji-fifo.js`, `uji-pos-kontrak.js`, `uji-usp-kontrak.js`; uji browser: `node alat/uji-asap.js file://$PWD/dist/kdmp-akuntansi.html 9331` dan `node alat/uji-impor-pos.js ... 9351` (argumen URL dan port wajib).
- Baris laporan Arus Kas memakai nomor baris dan rumus tetap (mis. `E26+E18`); menambah baris berarti menggeser semuanya.
