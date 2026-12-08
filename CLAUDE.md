# CLAUDE.md — panduan kerja repositori KDMP

Urutan baca untuk chat baru: file ini → `docs/panduan-perubahan.md` (mau ubah apa, buka apa) → `docs/peta-kode.md` (daftar modul) → `CLAUDE.md` di folder aplikasi yang dikerjakan (`public/kdmp-usp/`, `public/kdmp-pos-sembako/`, `public/kdmp-akuntansi-unit-baru-modular/`) → README folder itu.

Bahasa kerja: Indonesia (komentar, pesan galat, dokumentasi). Pemilik proyek: Koperasi Merah Putih Kalurahan Sinduadi.

## Peta repositori

Tiga aplikasi offline satu berkas HTML. Edit **folder sumber**; berkas HTML hasil build dibuat ulang otomatis.

| Sumber | Aplikasi | Hasil build |
| --- | --- | --- |
| `public/kdmp-akuntansi-unit-baru-modular/` | akuntansiApp (jurnal, Buku Besar, laporan, konsolidasi) | `public/kdmp-akuntansi-unit-baru.html` |
| `public/kdmp-pos-sembako/` | POS Sembako (kasir, stok FIFO) | `public/kdmp-pos-sembako.html` |
| `public/kdmp-usp/` | Aplikasi USP (anggota, simpanan, pinjaman, kas harian) | `public/kdmp-usp.html` |

- `public/akuntansiApp.html` adalah akuntansiApp versi lama. **Jangan ditimpa oleh build** (pernah tertimpa aplikasi USP; sudah dipulihkan).
- Jangan mengedit berkas `dist/` atau `public/*.html` dengan tangan. Ubah sumbernya, lalu jalankan build.

## Perintah

```bash
./build-semua.sh                               # bangun ketiganya (Python 3)
cd public/kdmp-usp && python3 build.py         # satu aplikasi (node build.js hasilnya identik)

# Uji Node, tanpa browser (dijalankan juga oleh CI sebelum build):
cd public/kdmp-usp && node alat/uji-inti.js && node alat/uji-layanan.js && node alat/uji-impor.js && node alat/uji-pertukaran.js
cd public/kdmp-akuntansi-unit-baru-modular && node alat/uji-pertukaran.js && node alat/uji-fifo.js && node alat/uji-pos-kontrak.js && node alat/uji-usp-kontrak.js
cd public/kdmp-pos-sembako && node alat/uji-mesin.js && node alat/uji-pertukaran.js

node alat/cek-kembar.cjs                       # dari akar: salinan pertukaran.js dan hasil FIFO harus sama

# Uji browser (butuh Google Chrome; argumen url dan port WAJIB, tanpa itu galat `find`):
cd public/kdmp-akuntansi-unit-baru-modular && python3 build.py
node alat/uji-asap.js file://$PWD/dist/kdmp-akuntansi.html 9331
node alat/uji-impor-pos.js file://$PWD/dist/kdmp-akuntansi.html 9351
cd public/kdmp-usp && python3 alat/asap.py     # butuh playwright + /usr/bin/google-chrome; lalu node alat/uji-silang.js
```

Setelah mengubah komentar kepala atau menambah/menghapus modul: `node alat/peta-kode.cjs` (periksa dengan `--cek`). Setiap berkas `.js` wajib punya komentar kepala yang benar.

Jalankan uji sebelum membuka PR. Semua uji di atas harus lolos.

## Alur kontrak antar-aplikasi

akuntansiApp mengekspor **template** (akun, komponen arus kas, saldo awal, pemetaan) → aplikasi unit mencatat transaksi → mengekspor **berkas data** (jurnal harian ringkas, total kontrol, saldo akhir, checksum SHA-256) → akuntansiApp mengimpor.

### Pertukaran berformat tunggal (tahap 5, menggantikan menu template dan berkas data lama)

Rancangan: `docs/rancangan-pertukaran-data.md`. Di akuntansiApp hanya ada tiga aksi: **Backup**, **Restore**, **Impor** (tab Data dan Konsolidasi).

- Backup akuntansiApp = berkas pertukaran `app: kdmp-akuntansi`, `milik = {kv, template?}`. `template = {pos?, usp?}` dibuat dari unit yang sedang terbuka (menggantikan menu "Ekspor template POS/USP"). Berkas lama `kdmp-full` masih bisa direstore dan dibaca Konsolidasi.
- Restore hanya dari backup akuntansiApp. Impor hanya dari berkas POS/USP dan hanya membaca `milik.dataKontrak` (isi sama dengan berkas data kontrak v1, jadi checksum, No Bukti, dan idempotensi tidak berubah).
- Berkas data POS/USP untuk akuntansiApp dibungkus pertukaran (`milik: {dataKontrak}`). USP: tab Pertukaran punya **Backup lengkap** (terenkripsi, hanya untuk Restore) dan **Backup untuk dibagikan** (jurnal ringkas dan total kontrol, tanpa data per anggota, tidak terenkripsi, satu bulan penuh sesuai template, semua hari bertransaksi wajib sudah tutup kas; keputusan pengurus Des 2026). Backup USP lengkap tidak bisa diimpor akuntansiApp. Varian POS belum diputuskan. Revisi backup akuntansiApp = detik pembuatan.

- Awalan No Bukti: `POS-` dan `USP-`. Impor menimpa baris berawalan itu dalam rentang tanggal berkas dan tidak menyentuh jurnal manual. Impor harus idempoten.
- Checksum: SHA-256 atas `JSON.stringify([jurnal])` dengan urutan kunci `d,no,ak,db,kr,ket,kom` (`kom` dihilangkan bila kosong).
- Baris kas/bank wajib punya `kom` (komponen arus kas), kecuali pemindahan kas ke kas.
- Spesifikasi: kontrak POS di `public/kdmp-akuntansi-unit-baru-modular/Spesifikasi Kontrak POS Sembako – akuntansiApp (v1.1).md`; kontrak USP di `docs/kontrak-usp.md`; rancangan USP di `docs/rancangan-usp.md`; fungsi ketiga aplikasi di `docs/fungsi-aplikasi.md`.
- Contoh data kontrak USP: `public/kdmp-akuntansi-unit-baru-modular/alat/contoh/usp-data-contoh.json`. Diuji dari dua sisi (`uji-usp-kontrak.js` dan `uji-inti.js` USP). Mengubah kontrak berarti mengubah contoh, checksum, dan kedua uji bersama-sama.

## Konvensi

- Rupiah = bilangan bulat. Tanggal = `YYYY-MM-DD`. Jangan memakai angka desimal untuk uang.
- Logika murni (hitung, aturan) dipisah dari tampilan dan penyimpanan agar bisa diuji di Node. Tambahkan uji untuk setiap aturan baru.
- Tidak ada penghapusan transaksi keuangan; koreksi lewat transaksi pembalik.
- **Nomor anggota** diisi manual, unik tanpa membedakan huruf besar kecil, dan harus sama di POS dan USP. Nomor tidak boleh berubah atau dipakai ulang.
- Jangan menebak aturan bisnis. Bila belum diputuskan pengurus atau bendahara, catat sebagai keputusan terbuka atau asumsi bertanda "ASUMSI", jangan diam-diam dikodekan.

## Keputusan yang masih terbuka (jangan dianggap final)

- Basis SHU: USP (nilai transaksi atau pendapatan jasa pinjaman) dan Sembako (laba kotor atau besaran transaksi). Rancangan: aplikasi unit mengirim angka mentah per anggota, rumus SHU di akuntansiApp.
- Simapan 2% wajib atau tidak (asumsi sementara: tidak wajib, parameter default mati).
- Sifat akuntansi Dana CRK (asumsi sementara: pengurang piutang, akun 1.1.3.05).
- Akun Ongkos Kantor (5.1.3) dan Jasa Dinas (5.4): masing-masing akun sendiri, kodenya belum dipilih.
- Denda pinjaman: nol sampai pengurus menetapkan kebijakan.

## Alur git

- Jangan push langsung ke `main`; buat cabang dan pull request. Alur `build-semua.yaml` berjalan otomatis saat `main` berubah di folder sumber, lalu mengomit hasil build.
- Jangan menyunting berkas `.github/workflows/` tanpa diminta pemilik repo.
