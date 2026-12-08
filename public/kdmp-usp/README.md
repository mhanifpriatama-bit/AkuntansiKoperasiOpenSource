# Aplikasi USP (Koperasi Merah Putih)

Satu berkas HTML offline: anggota, simpanan, pinjaman, angsuran, kas harian, ekspor jurnal ke KDMP Akuntansi.
Data di IndexedDB terenkripsi (AES-GCM, kunci dari kata sandi). Kontrak: Spesifikasi Kontrak USP v1.

- `src/inti.js` perhitungan (jadwal, alokasi, tunggakan, ekspor jurnal); `src/layanan.js` aturan transaksi; `src/simpan.js`, `src/app.js` penyimpanan dan tampilan
- `python3 build.py` (atau `node build.js`, hasilnya identik) -> `dist/kdmp-usp.html`
- `src/impor.js` impor saldo awal dari Excel (kartu anggota) dan register simpanan berjangka, lewat tab Impor
- Uji: `node alat/uji-inti.js`, `node alat/uji-layanan.js`, `node alat/uji-impor.js`; `python3 alat/asap.py` (Chrome) lalu `node alat/uji-silang.js`

Belum ada di v1: peran dengan kata sandi terpisah, banyak kasir (paket kerja/kasir), bagi hasil SIMAPAN, transaksi simpanan berjangka, penyisihan piutang (CKP), SHU.
