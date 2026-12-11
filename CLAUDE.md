# CLAUDE.md — panduan kerja repositori KDMP

Urutan baca untuk chat baru: file ini → `docs/database.md` (data yang disimpan tiap aplikasi) → `docs/panduan-perubahan.md` (mau ubah apa, buka apa) → `docs/peta-kode.md` (daftar modul) → `CLAUDE.md` di folder aplikasi yang dikerjakan (`public/kdmp-usp/`, `public/kdmp-pos-sembako/`, `public/kdmp-akuntansi-unit-baru-modular/`) → README folder itu.

**Urutan kebenaran** saat dokumen dan kode berbeda: kode yang berjalan, lalu uji otomatis, lalu komentar kepala berkas, lalu dokumen. Perbaiki dokumen yang salah. Niat dan keputusan pengurus hanya ada di dokumen; tandai sebagai keputusan, usulan, atau ASUMSI, jangan dikodekan diam-diam.

**Arah pengembangan (keputusan pemilik, 9 Des 2026):** berbasis database, satu database yang dipakai semua aplikasi, dengan backup sebagai cara bertukar data. Tahap awal sudah ada: modul murni `db-skema.js` dan `db-gabung.js` (tiga salinan identik, diuji `alat/uji-db.js`) belum dipakai tampilan mana pun. Kondisi kode sekarang: tiga IndexedDB terpisah, dan KDMP Akuntansi memuat buku tiap unit (`d_USP`, `d_Sembako`) serta buku Admin (`d_KONSOL`). Hal yang belum diputuskan tercatat di `docs/database.md` bagian 4. Usulan skemanya ada di `docs/rancangan-database.md` (usulan). Keputusan 9 Des 2026: pertukaran lewat unggah dan unduh backup sebagai inti; Google Drive dengan GAS hanya fitur tambahan setelah diuji; POS hanya membaca `anggota.ringkas`; transaksi POS tidak dihapus tetapi `dibatalkan`; jurnal disusun unit lalu diposting Akuntansi.

Bahasa kerja: Indonesia (komentar, pesan galat, dokumentasi). Pemilik proyek: Koperasi Merah Putih Kalurahan Sinduadi.

## Peta repositori

Tiga aplikasi offline satu berkas HTML. Edit **folder sumber**; berkas HTML hasil build dibuat ulang otomatis.

| Sumber | Aplikasi | Hasil build |
| --- | --- | --- |
| `public/kdmp-akuntansi-unit-baru-modular/` | KDMP Akuntansi (jurnal, Buku Besar, laporan, konsolidasi) | `public/kdmp-akuntansi.html` |
| `public/kdmp-pos-sembako/` | POS Sembako (kasir, stok FIFO) | `public/kdmp-pos-sembako.html` |
| `public/kdmp-usp/` | Aplikasi USP (anggota, simpanan, pinjaman, kas harian) | `public/kdmp-usp.html` |

- Jangan mengedit berkas `dist/` atau `public/*.html` dengan tangan. Ubah sumbernya, lalu jalankan build.

## Perintah

```bash
./build-semua.sh                               # bangun ketiganya (Python 3)
cd public/kdmp-usp && python3 build.py         # satu aplikasi (node build.js hasilnya identik)

# Uji Node, tanpa browser (dijalankan juga oleh CI sebelum build):
cd public/kdmp-usp && node alat/uji-inti.js && node alat/uji-layanan.js && node alat/uji-impor.js && node alat/uji-pertukaran.js && node alat/uji-db.js
cd public/kdmp-akuntansi-unit-baru-modular && node alat/uji-pertukaran.js && node alat/uji-fifo.js && node alat/uji-pos-kontrak.js && node alat/uji-usp-kontrak.js && node alat/uji-db.js
cd public/kdmp-pos-sembako && node alat/uji-mesin.js && node alat/uji-pertukaran.js && node alat/uji-db.js

node alat/cek-kembar.cjs                       # dari akar: salinan pertukaran.js, db-skema.js, db-gabung.js, uji-db.js dan hasil FIFO harus sama

# Uji browser (butuh Google Chrome; argumen url dan port WAJIB, tanpa itu galat `find`):
cd public/kdmp-akuntansi-unit-baru-modular && python3 build.py
node alat/uji-asap.js file://$PWD/dist/kdmp-akuntansi.html 9331
node alat/uji-impor-pos.js file://$PWD/dist/kdmp-akuntansi.html 9351
node alat/uji-template-admin.js file://$PWD/dist/kdmp-akuntansi.html 9361   # hapus /tmp/smoke-9361 bila diulang
cd public/kdmp-usp && python3 alat/asap.py     # butuh playwright + /usr/bin/google-chrome; lalu node alat/uji-silang.js
```

Setelah mengubah komentar kepala atau menambah/menghapus modul: `node alat/peta-kode.cjs` (periksa dengan `--cek`). Setiap berkas `.js` wajib punya komentar kepala yang benar.

Jalankan uji sebelum membuka PR. Semua uji di atas harus lolos.

## Alur kontrak antar-aplikasi

KDMP Akuntansi mengekspor **template** (akun, komponen arus kas, saldo awal, pemetaan) → aplikasi unit mencatat transaksi → mengekspor **berkas data** (jurnal harian ringkas, total kontrol, saldo akhir, checksum SHA-256) → KDMP Akuntansi mengimpor.

### Pertukaran berformat tunggal (tahap 5, menggantikan menu template dan berkas data lama)

Rancangan: `docs/rancangan-pertukaran-data.md`. Di KDMP Akuntansi hanya ada tiga aksi: **Backup**, **Restore**, **Impor** (tab Data dan Konsolidasi).

- Nama berkas backup KDMP Akuntansi: `backup-akuntansi[-usp|-pos]-tttt-bb-hh.json` (tanggal sistem otomatis). Field `milik.sumber` membedakan asal: `akuntansi_admin` (seluruh database; juga untuk berkas tanpa sumber), `akuntansi_usp`, `akuntansi_sembako` (irisan unit), kelak `usp` dan `pos`. Restore di unit hanya menerima sumber unit itu dan hanya mengganti data unit itu; Admin merestore seluruh database. Data acuan (identitas, logo, COA tambahan) disimpan terbuka di kv `acuan`; unit mengimpornya dari berkas Admin lewat dialog setelah login, kecuali perangkat dipakai bersama Bendahara (acuan sudah ada). Menu "Ekspor" di KDMP Akuntansi hanya Excel dan cetak.
- Template dari mode Admin (template ikut di Backup; tidak ada menu ekspor template terpisah): Backup di mode Admin memuat `template.usp` dan `template.pos` yang dihitung dari data unit di perangkat Bendahara (periode = bulan/tahun Konsolidasi), satu berkas untuk semua. Id template dicatat di data Admin dan kv `acuan.templatId`; unit mengenalinya saat memasang acuan. Sandi hanya pemisah tugas pengisian, bukan rahasia antarunit.
- Backup KDMP Akuntansi = berkas pertukaran `app: kdmp-akuntansi`, `milik = {kv, template?}`. `template = {pos?, usp?}` dibuat dari unit yang sedang terbuka (menggantikan menu "Ekspor template POS/USP"). Berkas lama `kdmp-full` masih bisa direstore dan dibaca Konsolidasi.
- Restore hanya dari backup KDMP Akuntansi. Impor hanya dari berkas POS/USP dan hanya membaca bagian `ringkasan.usp` / `ringkasan.pos` dari berkas `kdmp-db` (atau `milik.dataKontrak` dari berkas pertukaran lama) (isi sama dengan berkas data kontrak v1, jadi checksum, No Bukti, dan idempotensi tidak berubah).
- Berkas data POS/USP untuk KDMP Akuntansi dikirim sebagai berkas `kdmp-db` dengan bagian `ringkasan.usp` / `ringkasan.pos`. USP: tab Pertukaran punya **Backup lengkap** (terenkripsi, hanya untuk Restore) dan **Backup untuk dibagikan** (jurnal ringkas dan total kontrol, tanpa data per anggota, tidak terenkripsi, satu bulan penuh sesuai template, semua hari bertransaksi wajib sudah tutup kas; keputusan pengurus Des 2026). Backup USP lengkap tidak bisa diimpor KDMP Akuntansi. Varian POS belum diputuskan. Revisi backup KDMP Akuntansi = detik pembuatan.

- Awalan No Bukti: `POS-` dan `USP-`. Impor menimpa baris berawalan itu dalam rentang tanggal berkas dan tidak menyentuh jurnal manual. Impor harus idempoten.
- Checksum: SHA-256 atas `JSON.stringify([jurnal])` dengan urutan kunci `d,no,ak,db,kr,ket,kom` (`kom` dihilangkan bila kosong).
- Baris kas/bank wajib punya `kom` (komponen arus kas), kecuali pemindahan kas ke kas.
- Spesifikasi: kontrak POS di `public/kdmp-akuntansi-unit-baru-modular/Spesifikasi Kontrak POS Sembako – KDMP Akuntansi (v1.1).md`; kontrak USP di `docs/kontrak-usp.md`; rancangan USP di `docs/rancangan-usp.md`; fungsi ketiga aplikasi di `docs/fungsi-aplikasi.md`.
- Contoh data kontrak USP: `public/kdmp-akuntansi-unit-baru-modular/alat/contoh/usp-data-contoh.json`. Diuji dari dua sisi (`uji-usp-kontrak.js` dan `uji-inti.js` USP). Mengubah kontrak berarti mengubah contoh, checksum, dan kedua uji bersama-sama.

## Konvensi

- Rupiah = bilangan bulat. Tanggal = `YYYY-MM-DD`. Jangan memakai angka desimal untuk uang.
- Logika murni (hitung, aturan) dipisah dari tampilan dan penyimpanan agar bisa diuji di Node. Tambahkan uji untuk setiap aturan baru.
- Tidak ada penghapusan transaksi keuangan; koreksi lewat transaksi pembalik. Catatan kode: USP menjalankannya (`balik`); POS memakai penanda `dibatalkan` dengan alasan (`U.batalkanTx`, ditolak bila ada retur berlaku yang merujuk); transaksi tidak dihapus.
- **Nomor anggota** diisi manual, unik tanpa membedakan huruf besar kecil, dan harus sama di POS dan USP. Nomor tidak boleh berubah atau dipakai ulang. Catatan kode: USP menjaga keunikan. POS dapat menautkan pelanggan ke daftar anggota ringkas dari USP lewat `anggotaId` (`anggota-ringkas.js`), satu anggota untuk satu pelanggan; tanpa daftar itu `noAnggota` tetap teks bebas. USP membuatnya lewat tab Pertukaran (`layanan.anggotaRingkas`).
- Jangan menebak aturan bisnis. Bila belum diputuskan pengurus atau bendahara, catat sebagai keputusan terbuka atau asumsi bertanda "ASUMSI", jangan diam-diam dikodekan.

## Keputusan yang masih terbuka (jangan dianggap final)

- Basis SHU: USP (nilai transaksi atau pendapatan jasa pinjaman) dan Sembako (laba kotor atau besaran transaksi). Rancangan: aplikasi unit mengirim angka mentah per anggota, rumus SHU di KDMP Akuntansi.
- Simapan 2% wajib atau tidak (asumsi sementara: tidak wajib, parameter default mati).
- Sifat akuntansi Dana CRK (asumsi sementara: pengurang piutang, akun 1.1.3.05).
- Akun Ongkos Kantor (5.1.3) dan Jasa Dinas (5.4): masing-masing akun sendiri, kodenya belum dipilih.
- Denda pinjaman: nol sampai pengurus menetapkan kebijakan.

## Alur git

- Jangan push langsung ke `main`; buat cabang dan pull request. Alur `build-semua.yaml` berjalan otomatis saat `main` berubah di folder sumber, lalu mengomit hasil build.
- Jangan menyunting berkas `.github/workflows/` tanpa diminta pemilik repo.
