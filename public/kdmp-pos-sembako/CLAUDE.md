# POS Sembako

Baca `/CLAUDE.md` (akar) dan `README.md` folder ini lebih dulu. Kontrak: `../kdmp-akuntansi-unit-baru-modular/Spesifikasi Kontrak POS Sembako – KDMP Akuntansi (v1.1).md`.

- Mesin: `src/js/mesin.js` (FIFO, HPP per satuan per hari per barang, jurnal), `kontrak.js` (template, data, checksum), `simpan.js` (IndexedDB), `pertukaran.js` (format Backup/Restore/Impor, salinan identik), `ui-*.js` (tab; `ui-pertukaran.js` = Data Master, Riwayat, Sinkron & Backup). Hitungan FIFO harus identik dengan KDMP Akuntansi (`core/persediaan.js`); jangan mengubah satu sisi saja.
- Perintah: `python3 build.py`; `node alat/uji-mesin.js` (Node); `node alat/uji-ui.js file://$PWD/dist/kdmp-pos-sembako.html 9361` (Chrome).
- `public/kdmp-pos-sembako.html` (akar public) adalah hasil build yang disinkronkan workflow; jangan disunting.
- `noAnggota` pelanggan opsional. Bila daftar anggota ringkas dari USP sudah diimpor, pelanggan ditautkan lewat `anggotaId` dan status `anggota` diturunkan darinya (`anggota-ringkas.js`, uji `alat/uji-anggota.js`). POS tidak boleh menerima bagian `anggota` (sensitif).
