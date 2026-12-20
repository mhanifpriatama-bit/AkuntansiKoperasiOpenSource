# Fungsi aplikasi: KDMP Akuntansi, POS Sembako, USP

Tiga aplikasi berbagi satu tujuan: pembukuan koperasi yang rapi. KDMP Akuntansi memegang pembukuan resmi; POS Sembako dan USP mencatat transaksi harian unit lalu mengirim ringkasannya ke KDMP Akuntansi. Semuanya offline, satu berkas HTML, data di IndexedDB peramban (USP: terenkripsi AES-GCM).

| | KDMP Akuntansi | POS Sembako | Aplikasi USP |
| --- | --- | --- | --- |
| Tugas utama | Pembukuan: jurnal, Buku Besar, laporan keuangan per unit, konsolidasi | Kasir toko: penjualan, pembelian, stok barang | Simpan pinjam: anggota, simpanan, pinjaman, angsuran, kas harian |
| Dipakai oleh | Bendahara, pengurus | Kasir, petugas gudang Sembako | Kasir loket, petugas pinjaman, komite, bendahara USP |
| Data dipegang | Jurnal semua unit, COA, saldo, laporan | Master barang, stok per lapisan FIFO, transaksi toko | Anggota, saldo per anggota, jadwal angsuran, tunggakan, tutup kas |
| Hasil | Neraca, laba rugi, arus kas, konsolidasi | Jurnal harian ringkas + mutasi stok | Jurnal harian ringkas |

## Alur data

POS dan USP tidak menulis langsung ke KDMP Akuntansi. Data berpindah lewat berkas pertukaran (Backup, Restore, Impor), dengan awalan No Bukti `POS-` dan `USP-`. Peta datanya ada di [database.md](database.md).

1. Bendahara membuka KDMP Akuntansi (mode Admin atau unit) dan mengunduh **Backup**. Backup membawa **template**: daftar akun, komponen arus kas, saldo awal periode, pemetaan akun.
2. Unit memuat template lewat **Impor dari aplikasi lain** (USP: tab Pertukaran; POS: tab Sinkron & Backup) dan memakainya sepanjang hari. POS juga bisa memuat berkas template langsung.
3. Tiap hari kerja ditutup (USP: tutup kas), lalu unit mengunduh berkas data untuk KDMP Akuntansi: jurnal harian ringkas, total kontrol, saldo akhir, checksum SHA-256. USP menyebutnya "Backup untuk dibagikan" dan wajib tutup kas untuk semua hari bertransaksi dalam bulan template. POS menyebutnya "Unduh data POS".
4. Di KDMP Akuntansi, buka unit yang bersangkutan, tab Data, **Restore - Impor**, lalu pilih berkas POS atau USP. Aplikasi memeriksa keseimbangan, checksum, dan kecocokan saldo dengan Buku Besar, menampilkan pratinjau, membuat titik pulih, baru menerapkan.
5. Impor idempoten: baris berawalan `POS-`/`USP-` dalam rentang tanggal berkas diganti; jurnal manual tidak disentuh; berkas sama boleh diimpor dua kali.

Backup lengkap POS dan USP hanya untuk Restore di aplikasi masing-masing. USP mengenkripsinya dan Akuntansi tidak bisa mengimpornya.

POS juga menangani **konsinyasi**: barang titipan tidak dijurnal saat diterima, hanya saat terjual (utang kepada penitip + pendapatan komisi), dan pembayaran ke penitip adalah transaksi tersendiri. Kontrak POS ↔ Akuntansi kini versi 2.

Yang masuk KDMP Akuntansi adalah **jurnal** (ringkasan per jenis transaksi per hari, mis. `USP-20270105-SIMPAN`), bukan transaksi satu per satu. Rincian per anggota tetap di aplikasi unit.

## Akuntansi punya buku untuk tiap unit

Unit USP dan Sembako membuka aplikasi KDMP Akuntansi dengan sandi unit, dan jurnal tiap unit tersimpan di rekamannya sendiri (`d_USP`, `d_Sembako`). Admin (`d_KONSOL`) menggabungkan unit untuk Konsolidasi. Jadi "KDMP Akuntansi" di tabel atas sekaligus buku unit dan buku bendahara.

## Yang tidak dikerjakan tiap aplikasi

- KDMP Akuntansi tidak menyimpan data per anggota, jadwal angsuran, atau stok per lapisan.
- POS tidak membuat laporan keuangan dan tidak membukukan sendiri.
- USP tidak membuat Neraca/Laba Rugi/Arus Kas. Biaya operasional (gaji pengelola, honor, ongkos kantor) dan pembayaran ke Dinas Koperasi dijurnal manual oleh bendahara di KDMP Akuntansi.

## Anggota

Buku anggota ada di USP. Nomor anggota diisi manual, unik (huruf besar/kecil dianggap sama), dan tidak boleh berubah atau dipakai ulang.

Menurut kode, POS menyimpan pelanggannya sendiri (`nama`, centang `anggota`, `noAnggota`, `anggotaId` opsional, `saldoAwal`). POS dapat menerima daftar anggota ringkas dari USP (berkas `kdmp-db`, bagian `anggota.ringkas`) dan menautkan pelanggan ke anggota; status anggota pelanggan bertaut mengikuti USP dan menentukan komponen arus kas penerimaan. USP membuat berkas itu lewat tombol di tab Pertukaran. SHU per anggota belum dikonsolidasikan; lihat keputusan terbuka di `CLAUDE.md`.

## Status USP

Berjalan dan lolos uji otomatis (Node, Chrome headless, validasi silang oleh KDMP Akuntansi), belum dicoba dengan data nyata. Setoran dan penarikan Simapan sudah ada lewat slip; potongan otomatis saat pencairan belum ada. Impor saldo awal dari Excel (kartu anggota dan register berjangka) sudah ada. Belum ada: peran dengan kata sandi terpisah, banyak kasir, bagi hasil Simapan, transaksi simpanan berjangka, penyisihan piutang (CKP), SHU.
