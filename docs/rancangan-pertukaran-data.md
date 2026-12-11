# Rancangan pertukaran data: satu format berkas, tiga aksi (USUL)

Status (dicek terhadap kode, 9 Des 2026): **sebagian sudah terkode**. Peta data yang sebenarnya ada di [database.md](database.md); bila berbeda dari rancangan di bawah, database.md yang benar. Butir bertanda **ASUMSI** belum diputuskan pengurus.

Sudah terkode:

- Format berkas, `rev`, checksum, dan pemeriksaan (butir 1 sampai 5 di bagian pemeriksaan): `core/pertukaran.js`, salinan identik di tiga aplikasi. Peringatan impor lama memakai ambang 7 hari.
- Aksi Backup, Restore, dan Impor di ketiga aplikasi. Template tidak lagi menu sendiri: Akuntansi memasukkannya ke Backup dan unit mengimpornya.
- `milik.sumber` (`akuntansi_admin`, `akuntansi_<unit>`) hanya di Akuntansi. Menu template dan impor lama di Akuntansi sudah dihapus.

Belum terkode (hanya ada fungsinya di `core/pertukaran.js`, tidak dipanggil dari tampilan):

- Penyatuan transaksi dua salinan berdasar id (`gabungTransaksi`), penanda konflik nomor anggota (`konflikAnggota`), dan ringkasan sebelum terima (`ringkas`). ID transaksi unik antar perangkat juga belum ada di POS.
- `acuan` sebagai salinan bagian aplikasi lain: kode hanya mencatat cap `{akuntansi: {rev, asal, waktu}}` di POS dan USP. POS tidak membaca daftar anggota dari USP.
- `milik.sumber` untuk backup POS dan USP (nilai `pos` dan `usp`).
- Pemeriksaan butir 7 (impor tidak boleh mengubah hari yang kasnya ditutup) dan butir 8 (konflik data master) sebagai alur impor antar aplikasi.

## Tujuan

Alur sekarang rumit: KDMP Akuntansi mengekspor template, aplikasi unit mencatat lalu mengekspor berkas data berformat berbeda, KDMP Akuntansi mengimpor. Rancangan ini menyatukannya: satu format berkas yang berfungsi sebagai backup sekaligus bahan tukar data, tanpa server dan tanpa izin folder.

## Aksi di setiap aplikasi

Hanya tiga aksi. Setiap aksi memeriksa berkas yang dipilih dan menolak berkas yang keliru dengan pesan yang jelas.

| Aksi | Fungsi | Berkas yang diterima |
| --- | --- | --- |
| **Backup** | Menyimpan data aplikasi ke satu berkas. Berkas ini juga yang dibagikan ke aplikasi lain. | tidak ada (menulis) |
| **Restore** | Mengembalikan seluruh data aplikasi. | hanya backup aplikasi itu sendiri |
| **Impor** | Mengambil bagian tertentu dari backup aplikasi lain, baca-saja. | hanya backup aplikasi lain, bagian yang dikenali |

Impor dari Excel (saldo awal USP) tetap ada sebagai jenis impor sumber lain.

## Isi berkas

Satu berkas JSON per aplikasi. Penanda dan bagian:

- `app`: `kdmp-usp`, `kdmp-pos`, atau `kdmp-akuntansi`.
- `format`: versi format; `dibuat`: waktu; `rev`: nomor revisi data pemilik; `checksum`: SHA-256 atas isi, dipakai untuk menolak berkas rusak.
- `milik`: data lengkap aplikasi pemilik berkas. Untuk USP dienkripsi dengan sandi USP (ASUMSI: sandi terpisah dari aplikasi lain).
- `acuan`: salinan bagian aplikasi lain yang pernah diimpor, masing-masing dengan `asal`, `rev`, dan waktu impor. Bukan data lengkap aplikasi lain.

Pemakaian bagian oleh aplikasi lain:

| Pengimpor | Dari | Bagian yang dibaca |
| --- | --- | --- |
| KDMP Akuntansi | USP, POS | transaksi, atau jurnal ringkas turunannya (`USP-`, `POS-`) |
| USP, POS | KDMP Akuntansi | COA, komponen arus kas, pemetaan akun (isi template sekarang) |
| POS | USP | daftar anggota |

Jurnal berawalan `USP-` dan `POS-` tetap ada, kini disusun oleh KDMP Akuntansi dari transaksi yang diimpor. Impor tetap idempoten: baris berawalan itu dalam rentang tanggal berkas menimpa yang lama; jurnal manual tidak disentuh.

## Pemilik data

- **Daftar anggota dimiliki USP**; POS hanya membaca. Nomor anggota diisi manual di USP, unik tanpa membedakan huruf besar kecil, tidak berubah, dan tidak dipakai ulang (aturan CLAUDE.md tetap).
- COA dan pemetaan dimiliki KDMP Akuntansi.
- Transaksi dimiliki aplikasi yang mencatatnya.

## Field sumber dan nama berkas (Des 2026)

`milik.sumber` menandai asal database: `akuntansi_admin`, `akuntansi_usp`, `akuntansi_sembako`, tahap berikutnya `usp` dan `pos`. Nama berkas backup KDMP Akuntansi `backup-akuntansi[-usp|-pos]-tttt-bb-hh.json` (tanggal sistem). Unit hanya mengimpor data acuan (kv `acuan`) dari berkas Admin dan hanya merestore berkas bersumber unitnya.

## Pemeriksaan otomatis (filter berkas keliru)

Setiap aksi menjalankan pemeriksaan sebelum mengubah data. Bila gagal, tidak ada yang berubah.

1. Berkas JSON valid dan berpenanda `kdmp-*`.
2. `format` dikenali (berkas dari versi lebih baru ditolak dengan saran memperbarui aplikasi).
3. `checksum` cocok; berkas rusak atau diubah tangan ditolak.
4. Restore: `app` harus sama dengan aplikasi ini. Impor: `app` harus berbeda dan memuat bagian yang dibutuhkan.
5. `rev` lebih lama dari data yang ada: tampilkan peringatan dan minta konfirmasi (restore bisa menghilangkan transaksi yang lebih baru).
6. Impor: ringkasan perubahan lebih dulu, misal "12 transaksi baru, 2 anggota baru, 1 data berbeda", baru diterapkan setelah disetujui.
7. Impor tidak boleh mengubah hari yang kasnya sudah ditutup; baris itu ditolak dan dilaporkan.
8. Konflik data master (misal nomor anggota sama untuk orang berbeda) ditandai, tidak digabung otomatis.
9. Peringatan bila impor terakhir dari aplikasi lain sudah lama (ASUMSI: lebih dari 7 hari).

## Penggabungan

Transaksi bersifat tambah-saja (tanpa penghapusan; koreksi lewat transaksi pembalik), sehingga menggabungkan dua salinan cukup dengan menyatukan transaksi yang ID-nya belum ada. Syarat: ID transaksi unik antar perangkat (kode perangkat atau bilangan acak). Nomor slip untuk dibaca manusia boleh tetap urut per perangkat, tetapi bukan kunci.

## Kerahasiaan

Berkas yang dibagikan memuat seluruh data aplikasi pemiliknya. Bagian USP selalu dienkripsi. Bila hanya jurnal yang perlu dikirim, USP menyediakan varian Backup "untuk dibagikan" yang hanya memuat jurnal ringkas dan total kontrol tanpa data per anggota.

## Urutan pengerjaan

1. ID unik transaksi dan penanda `rev` di ketiga aplikasi.
2. Format berkas, checksum, dan pemeriksaan otomatis sebagai modul murni yang diuji di Node.
3. USP: Backup, Restore, Impor (acuan COA dari KDMP Akuntansi).
4. POS: Backup, Restore, Impor (acuan COA dan anggota).
5. KDMP Akuntansi: Impor transaksi USP dan POS; menu template dan impor lama dihapus.
6. Perbarui `kontrak-usp.md`, kontrak POS, contoh data, checksum, dan uji bersama-sama.

## Keputusan terbuka

- Sandi: satu sandi per aplikasi atau satu untuk semua (ASUMSI: per aplikasi).
- Ambang peringatan impor lama (ASUMSI: 7 hari).
- ~~Apakah varian "untuk dibagikan" USP berupa berkas terpisah atau pilihan di menu Backup.~~ Diputuskan: tombol terpisah di tab Pertukaran USP, tidak terenkripsi, satu bulan penuh, wajib tutup kas.
- Nasib berkas kontrak v1 yang sudah ada: dipertahankan sementara untuk masa transisi atau langsung diganti (aplikasi belum dipakai, jadi langsung diganti masuk akal).
