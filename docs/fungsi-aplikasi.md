# Fungsi aplikasi: KDMP Akuntansi, POS Sembako, USP

Tiga aplikasi berbagi satu tujuan: pembukuan koperasi yang rapi. KDMP Akuntansi memegang pembukuan resmi; POS Sembako dan USP mencatat transaksi harian unit lalu mengirim ringkasannya ke KDMP Akuntansi. Semuanya offline, satu berkas HTML, data di IndexedDB peramban (USP: terenkripsi AES-GCM).

| | KDMP Akuntansi | POS Sembako | Aplikasi USP |
| --- | --- | --- | --- |
| Tugas utama | Pembukuan: jurnal, Buku Besar, laporan keuangan per unit, konsolidasi | Kasir toko: penjualan, pembelian, stok barang | Simpan pinjam: anggota, simpanan, pinjaman, angsuran, kas harian |
| Dipakai oleh | Bendahara, pengurus | Kasir, petugas gudang Sembako | Kasir loket, petugas pinjaman, komite, bendahara USP |
| Data dipegang | Jurnal semua unit, COA, saldo, laporan | Master barang, stok per lapisan FIFO, transaksi toko | Anggota, saldo per anggota, jadwal angsuran, tunggakan, tutup kas |
| Hasil | Neraca, laba rugi, arus kas, konsolidasi | Jurnal harian ringkas + mutasi stok | Jurnal harian ringkas |

## Alur data

POS dan USP tidak menulis langsung ke KDMP Akuntansi. Keduanya bertukar dua berkas JSON, awalan No Bukti `POS-` dan `USP-`.

1. Bendahara mengekspor **template** dari KDMP Akuntansi: daftar akun, komponen arus kas, saldo awal periode, pemetaan akun.
2. Aplikasi unit memuat template dan memakainya sepanjang hari.
3. Tiap hari kerja ditutup (USP: tutup kas), lalu unit mengekspor **berkas data**: jurnal harian ringkas, total kontrol, saldo akhir, checksum SHA-256.
4. Bendahara mengimpor berkas di KDMP Akuntansi. Aplikasi memeriksa keseimbangan, checksum, dan kecocokan saldo dengan Buku Besar, menampilkan pratinjau, membuat titik pulih, baru menerapkan.
5. Impor idempoten: baris berawalan `POS-`/`USP-` dalam rentang tanggal berkas diganti; jurnal manual tidak disentuh; berkas sama boleh diimpor dua kali.

Yang masuk KDMP Akuntansi adalah **jurnal** (ringkasan per jenis transaksi per hari, mis. `USP-20270105-SIMPAN`), bukan transaksi satu per satu. Rincian per anggota tetap di aplikasi unit.

## Yang tidak dikerjakan tiap aplikasi

- KDMP Akuntansi tidak menyimpan data per anggota, jadwal angsuran, atau stok per lapisan.
- POS tidak membuat laporan keuangan dan tidak membukukan sendiri.
- USP tidak membuat Neraca/Laba Rugi/Arus Kas. Biaya operasional (gaji pengelola, honor, ongkos kantor) dan pembayaran ke Dinas Koperasi dijurnal manual oleh bendahara di KDMP Akuntansi.

## Anggota

Buku anggota ada di USP. Nomor anggota diisi manual, unik (huruf besar/kecil dianggap sama), dan menjadi rujukan bersama dengan POS (kolom nomor anggota POS saat ini opsional, teks bebas: risiko mutu data). SHU per anggota belum dikonsolidasikan; lihat keputusan terbuka di `CLAUDE.md`.

## Status USP

Berjalan dan lolos uji otomatis (Node, Chrome headless, validasi silang oleh KDMP Akuntansi), belum dicoba dengan data nyata. Belum ada: peran dengan kata sandi terpisah, banyak kasir, Simapan, penyisihan piutang (CKP), SHU, impor anggota dan saldo awal dari data lama.
