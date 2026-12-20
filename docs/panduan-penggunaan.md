# Panduan penggunaan aplikasi

Panduan untuk petugas lapangan: bendahara, kasir toko, dan petugas simpan pinjam. Disusun dari kode per November 2026. Bila panduan berbeda dengan tampilan aplikasi, yang berlaku aplikasinya; catat bedanya.

| Aplikasi | Berkas | Dipakai oleh |
| --- | --- | --- |
| KDMP Akuntansi | `public/kdmp-akuntansi.html` | Bendahara, pengurus |
| POS Sembako | `public/kdmp-pos-sembako.html` | Kasir dan petugas gudang |
| Aplikasi USP | `public/kdmp-usp.html` | Petugas simpan pinjam |

## 1. Sebelum mulai

- Salin berkas HTML ke perangkat, lalu buka dengan Chrome, Edge, atau Firefox terbaru. Tidak perlu internet atau instalasi.
- **Data tersimpan di browser perangkat itu.** Buka selalu dengan browser yang sama, dari folder dan nama berkas yang sama. Jangan memakai mode penyamaran, dan jangan menghapus data situs.
- **Unduh cadangan setiap selesai bekerja** dan simpan di flashdisk atau tempat terpisah.
- **Kata sandi yang hilang tidak bisa dipulihkan.**
- Selama uji coba lapangan, pembukuan Excel tetap menjadi catatan resmi.
- Baca [Ganti template bulan baru](#7-ganti-template-bulan-baru) sebelum memakai aplikasi lebih dari satu bulan.

### Memasang sebagai aplikasi (PWA, satu ikon)

Selain berkas HTML, ketiga aplikasi bisa dipasang sebagai satu aplikasi dari alamat web: buka `aplikasi.html` (kartu **Pasang sebagai aplikasi** di halaman depan), lalu pasang lewat menu browser (Pasang aplikasi atau Tambahkan ke layar utama) atau tombol **Pasang di perangkat**.

1. Saat pertama dibuka, pilih **peran perangkat** (sekali): **Unit Sembako** (POS, Jurnal), **Unit USP** (USP, Jurnal), atau **Bendahara** (Admin Konsolidasi). Peran menentukan menu dan berkas yang disimpan untuk offline. Peran bisa diganti dengan **Ganti peran perangkat**; data aplikasi tidak terhapus. Peran bukan pengaman: kata sandi tetap di aplikasi.
2. Tunggu tulisan **Siap dipakai offline**, lalu pakai tanpa internet. Saat online, versi terbaru dipakai otomatis.
3. **Pasang dulu, baru isi data.** Data di tab browser biasa dan di aplikasi terpasang bisa terpisah, dan data dari berkas HTML lokal tidak terbaca di alamat web. Pindahkan lewat backup bila perlu.
4. Menu **Jurnal** dan **Admin Konsolidasi** sama-sama membuka KDMP Akuntansi. Pilihan **Masuk sebagai** terisi otomatis sesuai peran (Sembako, USP, atau Konsolidasi); tinggal memasukkan sandi.

**Satu perangkat (PWA):** POS dan USP bisa menyerahkan jurnal ke Akuntansi tanpa berkas.

- POS: Menu Sinkron & Backup, kartu data POS, **Jurnalkan ke Akuntansi (perangkat ini)**.
- USP: tab Pertukaran, **Pratinjau jurnal**, lalu **Jurnalkan ke Akuntansi (perangkat ini)** (tidak perlu sandi tambahan, sudah login).
- Akuntansi terbuka. Login ke unit yang sama (Sembako atau USP), buka tab **Data**, klik **Tinjau dan impor**, periksa pratinjau, lalu **Terapkan impor**. Aturannya sama dengan impor berkas (titik pulih otomatis, aman diulang).

**Tetap memakai berkas (flashdisk):** unit ke Bendahara (paket untuk Konsolidasi), dan daftar anggota dari USP ke POS. Perangkat yang membuka aplikasi dari berkas HTML lokal juga tetap memakai berkas.

### Gambaran alur

```
KDMP Akuntansi --(Backup berisi template)--> POS / USP --(berkas data)--> KDMP Akuntansi
```

1. Bendahara mengunduh **Backup** dari KDMP Akuntansi. Template (akun, saldo awal, pemetaan) ikut di dalamnya.
2. Petugas unit memuat template dari backup itu, lalu mencatat transaksi harian.
3. Petugas mengunduh **berkas data** dan mengirimkannya ke bendahara.
4. Bendahara mengimpor berkas lewat **Restore - Impor**, lalu memeriksa laporan.

Tiap aplikasi menyimpan datanya sendiri di browser perangkatnya. Berkas backup dan berkas data adalah satu-satunya cara data berpindah antar aplikasi (peta lengkap: [database.md](database.md)).

## 2. KDMP Akuntansi: persiapan awal

### Pengaturan pertama

1. Buka berkas. Isi **Sandi Admin**, **sandi USP**, dan **sandi Sembako** (minimal 6 karakter), lalu klik **Buat**.
2. Pakai **Sandi Admin yang sama** di semua perangkat.
3. Pernah dipakai sebelumnya? Jangan klik Buat. Pilih **Pulihkan dari file cadangan lengkap**.

Unit selain USP dan Sembako ditambahkan lewat **+ Tambah unit usaha baru** di layar login (butuh Sandi Admin).

### Masuk dan keluar

Pilih **Masuk sebagai** (unit atau **Konsolidasi (Admin)**), isi sandi, klik **Masuk**. Aplikasi keluar sendiri setelah 10 menit tanpa aktivitas.

Di kanan atas ada pilihan **Periode** (bulan dan tahun). Semua isian dan laporan mengikuti periode ini. Data tersimpan otomatis; tombol **Simpan** atau Ctrl+S menyimpan seketika.

### Daftar akun

Masuk sebagai Konsolidasi, buka tab **Master COA** untuk menambah atau mengubah akun. Kode berbentuk `x.x.x.xx`. Akun yang sudah dipakai di jurnal tidak bisa diubah kode dan saldo normalnya. Bila unit memakai perangkat lain, klik **Ekspor COA**, lalu di perangkat unit buka tab **Data** → **Impor COA dari Admin**.

### Saldo awal

Lakukan di tiap unit, urut dari atas:

1. **Jurnal:** ganti periode ke bulan saldo awal (mis. Desember tahun lalu). Masukkan saldo tiap akun dengan No Bukti yang sama (mis. `SA-2026`) dan keterangan **Saldo Awal**. Total debit harus sama dengan total kredit.
2. **BP Aset → Daftar Aset:** isi tiap aset tetap.
3. **BP Persediaan → Master Barang:** isi kode, nama, dan akun persediaan. Untuk unit yang memakai POS, pilih **Metode biaya persediaan: FIFO**.
4. **BP Persediaan → Mutasi Stok:** isi stok awal dengan jenis **Saldo Awal**, jumlah, dan harga satuan.
5. Cocokkan di **BP Aset → Rekonsiliasi & Jurnal** dan **BP Persediaan → Rekap & Rekonsiliasi** sampai berstatus **Sesuai**.

## 3. KDMP Akuntansi: pekerjaan rutin

### Mencatat jurnal

1. Buka tab **Jurnal**, klik **+ Baris**.
2. Isi tanggal (dd/mm/yyyy), No Bukti, akun (ketik lalu pilih dari saran), debit atau kredit, dan keterangan.
3. Beri No Bukti yang sama untuk baris dalam satu transaksi.
4. Untuk baris kas atau bank, pilih **Komponen Arus Kas**. Kas keluar bisa terisi otomatis (tertulis "otomatis"); **kas masuk harus dipilih sendiri**.
5. Pastikan penanda di atas bertuliskan **Jurnal balance**.

Jangan memakai No Bukti berawalan `POS-` atau `USP-` untuk jurnal manual, karena akan tertimpa saat impor. Koreksi transaksi dengan jurnal pembalik, bukan dengan menghapus.

Biaya operasional (gaji, honor, ongkos kantor) dan pembayaran ke Dinas Koperasi dicatat di sini.

### Penyusutan bulanan

**BP Aset → Rekonsiliasi & Jurnal → Buat jurnal penyusutan**. Membuat ulang pada bulan yang sama akan mengganti jurnal sebelumnya.

### Laporan

| Tab | Isi |
| --- | --- |
| Buku Besar | Mutasi dan saldo berjalan satu akun |
| Neraca Saldo | Saldo seluruh akun |
| Laba Rugi | Bulan berjalan dan sampai bulan berjalan |
| Neraca | Posisi keuangan |
| Arus Kas | Arus kas operasi, investasi, pendanaan |

Untuk mencetak atau menyimpan, klik **Cetak / PDF**, atau buka **Unduh** (Excel, CSV, atau semua laporan sekaligus). Nama koperasi pada kop diatur di tab **Data**.

### Konsolidasi

1. Di perangkat unit: tab **Data** → **Ekspor paket untuk bendahara (.kdmp.json)**.
2. Di perangkat bendahara: masuk sebagai Konsolidasi → **Data Unit** → pilih berkas dari semua unit.
3. Buka **Neraca Konsolidasi** dan **Laba Rugi Konsolidasi**.

Data unit yang dikerjakan di browser yang sama terbaca tanpa impor. Paket berumur lebih dari 7 hari diberi peringatan. Eliminasi otomatis hanya untuk rekening koran antara USP dan Sembako; selisih lain diisi manual di kolom eliminasi.

## 4. POS Sembako

POS tidak memakai kata sandi, jadi batasi siapa yang boleh memakai perangkatnya. Tab selain Kasir dibuka lewat tombol **Menu**.

### Persiapan

1. Di KDMP Akuntansi (unit Sembako): pilih **periode bulan yang akan dicatat**, pastikan metode FIFO, lalu tab **Data** → **Backup (.json)**. Template POS ikut di dalam backup itu. Bila Bendahara memakai mode Admin, backup Admin memuat template untuk semua unit (periode mengikuti bulan Konsolidasi).
2. Di POS: **Menu → Ekspor/Impor** → bagian 3, **Impor dari aplikasi lain**, pilih backup KDMP Akuntansi tadi. (Berkas template juga bisa dimuat langsung lewat **Impor template**.)
3. **Menu → Master:**
   - isi **harga jual** tiap barang (dan barcode bila ada);
   - tambahkan pelanggan, centang **Anggota** bila anggota, isi **saldo awal piutang**;
   - tambahkan pemasok dan **saldo awal utang**.
4. Total piutang dan utang di **Piutang & Utang** harus sama dengan saldo di Buku Besar KDMP Akuntansi.

### Transaksi harian

| Pekerjaan | Tab | Langkah |
| --- | --- | --- |
| Penjualan | Kasir | Scan barcode atau pilih barang → **Masuk keranjang** → isi Tunai, Non-tunai, atau Kredit (**Tunai pas** untuk bayar penuh tunai) → **Simpan penjualan** |
| Pembelian | Pembelian | Pilih pemasok, no. faktur, cara bayar → tambah barang dan harga beli → **Simpan pembelian** |
| Retur | Retur | Pilih transaksi asal → isi jumlah retur dan pengembalian dana → **Simpan retur** |
| Pelunasan piutang | Piutang & Utang | Pilih pelanggan → isi Tunai/Bank → **Simpan** |
| Bayar utang | Piutang & Utang | Pilih pemasok → isi jumlah dan sumber dana → **Simpan** |
| Hitung stok | Stok & Opname | Isi stok fisik → **Simpan opname** |
| Setor ke bank | Kas | Isi jumlah → **Simpan setoran** |
| Barang titipan (konsinyasi) | Konsinyasi (ikon label harga, di samping Barang) | Daftarkan penitip → **Terima titipan** (tanpa jurnal) → jual lewat Kasir seperti biasa → **Bayar penitip** kapan saja (boleh sebagian) |

Hal yang perlu diketahui:

- **Mode PWA (satu perangkat):** bila aplikasi dibuka dari ikon terpasang, template tidak perlu berkas. Di Akuntansi unit Sembako (tab Data) tekan **Kirim template ke POS**, lalu di POS (Sinkron & Backup) tekan **Ambil template dari Akuntansi**. Tombol berkas dilipat di **Lanjutan** dan tetap dipakai untuk kiriman ke Bendahara.
- **Konsinyasi:** barang titipan punya *harga setor* tetap. Saat terjual, kas masuk penuh, sebesar harga setor menjadi utang kepada penitip, selisihnya menjadi pendapatan komisi. Harga jual di bawah harga setor ditolak. Titipan tidak masuk persediaan; selisih opname titipan ditanggung koperasi. Retur ke penitip tidak dijurnal. Bendahara perlu template dari Akuntansi versi terbaru (kontrak versi 2); berkas lama ditolak.
- Total pembayaran harus sama dengan total belanja. Catat tunai sebesar total, bukan uang yang diterima sebelum kembalian.
- Penjualan kredit hanya untuk pelanggan terdaftar. Tanpa nama pelanggan dianggap non-anggota.
- Transaksi yang membuat stok minus ditolak. Catat pembelian lebih dulu.
- Salah catat: **Menu → Riwayat → batalkan**, lalu tulis alasannya. Transaksi tidak dihapus; ia tetap tampil dicoret bersama alasannya dan tidak dihitung. Transaksi yang sudah punya retur berlaku harus dibatalkan returnya dulu. Transaksi yang tanggalnya sudah masuk jurnal-pos yang diunduh (sudah dikirim ke Akuntansi) tidak bisa dibatalkan: koreksi penjualan atau pembelian dengan retur bertanggal hari ini; selain itu koreksi di Akuntansi.

### Mengirim data

1. **Menu → Ekspor/Impor**, atur **Dari** dan **Sampai**. Periksa **Pratinjau jurnal** di bawahnya (ringkasan per hari, jurnal, mutasi stok, barang baru), lalu klik **Unduh data POS (.json)**. Pratinjau bisa disalin ke Excel atau diunduh sebagai CSV untuk dicocokkan dengan buku kas.
   Bila tidak ingin mengimpor berkas, isi pratinjau cukup untuk diketik manual di KDMP Akuntansi: jurnal di tab Jurnal (satu No Bukti per kelompok baris, isi komponen arus kas pada baris kas atau bank) dan mutasi stok di BP Persediaan.
2. Klik **Unduh backup**.
3. (Perangkat yang sama, PWA: lewati langkah impor berkas; pakai **Jurnalkan ke Akuntansi (perangkat ini)**, lihat bagian Memasang sebagai aplikasi.) Di KDMP Akuntansi (unit Sembako): tab **Data** → **Restore - Impor**, pilih berkas data POS, periksa pratinjau, klik **Terapkan impor**. Backup lengkap POS tidak bisa diimpor; itu hanya untuk Restore di POS.

## 5. Aplikasi USP

> Versi ini **belum bisa memasukkan saldo simpanan dan pinjaman lama per anggota**. Untuk uji coba, pakai transaksi baru atau data latihan.

Peran dengan kata sandi terpisah belum ada: semua petugas memakai satu kata sandi, dan nama petugas diketik saat transaksi.

### Persiapan

1. Buka berkas, buat kata sandi (minimal 8 karakter), klik **Buat**.
2. Di KDMP Akuntansi (unit USP): pilih periode bulan yang akan dicatat, tab **Data** → **Backup (.json)**. Template USP ikut di dalam backup itu.
3. Di USP: tab **Pertukaran** → **Impor dari aplikasi lain**, pilih backup KDMP Akuntansi tadi.
4. Tab **Pengaturan**: periksa provisi, Dana CRK, jasa bawaan, dan denda, lalu **Simpan parameter**. Nilainya mengikuti keputusan pengurus.

**Reset USP.** Untuk memulai dari nol (mis. setelah uji coba), buka tab **Pengaturan**, buka kartu **Reset aplikasi**, klik **Reset dan hapus semua data**, lalu ketik **HAPUS** (huruf besar) di dialog. Semua data USP di browser itu terhapus dan tidak bisa dikembalikan, dan aplikasi kembali ke layar membuat kata sandi baru. Unduh backup di tab Pertukaran lebih dulu bila data masih dibutuhkan.
5. Tab **Anggota**: isi nomor, nama, dan data lain, klik **Daftarkan**. **Nomor anggota tidak bisa diubah.** Agar pelanggan POS tertaut ke anggota: di USP tab **Pertukaran** → **Unduh daftar anggota untuk POS** (hanya nomor, nama, status), lalu di POS **Impor dari aplikasi lain** dan pilih berkas itu. POS menautkan otomatis pelanggan yang nomor anggotanya sama; sisanya dipilih manual di tab Master.

### Simpanan dan angsuran (menu Slip, dua formulir yang bawaannya mengecil; isi kolom nama dengan scan barcode atau nomor anggota, bisa autocomplete)

Cari anggota, klik namanya, lalu isi tanggal, kasir, jumlah, dan cara bayar (tunai atau bank).

- **Setoran:** pilih Wajib, Pokok, atau Sukarela → **Simpan setoran**.
- **Penarikan:** hanya simpanan sukarela, tidak boleh melebihi saldo → **Simpan penarikan**.
- **Angsuran:** pilih pinjaman, isi jumlah dan denda → **Simpan angsuran**. Pembayaran dipakai untuk denda, lalu jasa, lalu pokok, dari angsuran tertua.
- **Pelunasan dipercepat:** centang, isi **Jasa pelunasan**.
- **Biaya administrasi:** isi jumlah → **Simpan**.

### Pinjaman (tab Pinjaman)

Memerlukan tiga orang berbeda.

1. **Pengaju** mengisi anggota, pokok, tenor, metode, dan jasa per bulan. Periksa simulasi, klik **Ajukan**.
2. **Penyetuju** klik **Setujui** atau **Tolak**, lalu mengetik namanya.
3. **Kasir** klik **Cairkan**, mengetik namanya, memilih tunai (OK) atau bank (Batal). Tanggal pencairan adalah hari ini, dan uang yang diterima anggota sudah dipotong provisi serta Dana CRK.

### Tutup kas (tab Kas Harian)

Dilakukan **setiap hari yang ada transaksi**.

1. Catat setoran kas ke bank bila ada.
2. Hitung uang fisik, isi **Uang tunai fisik** dan nama kasir. Bila ada selisih, isi alasannya.
3. Klik **Tutup kas**. Transaksi tanggal itu terkunci.

Salah catat: klik **Balik** pada transaksi, isi alasan. Pembalik dicatat tanggal hari ini; bila kas hari ini sudah ditutup, lakukan pada hari berikutnya. Setelah itu catat transaksi yang benar.

### Mengirim data

1. Tab **Pertukaran** → **Backup untuk dibagikan**: semua hari bertransaksi dalam bulan template harus sudah ditutup kasnya, lalu klik **Pratinjau jurnal**. Periksa tabelnya (bisa disalin ke Excel atau diunduh sebagai CSV), lalu klik **Buat berkas untuk Akuntansi** (jurnal saja, tanpa data per anggota). Berkas baru dicatat sebagai batch saat tombol itu ditekan, bukan saat pratinjau dibuka. Isi pratinjau juga cukup untuk diketik manual di tab Jurnal KDMP Akuntansi.
2. Tab **Pertukaran** → **Unduh backup lengkap** (terenkripsi) sebagai cadangan. Berkas ini tidak untuk diimpor KDMP Akuntansi.
3. (Perangkat yang sama, PWA: pakai **Jurnalkan ke Akuntansi (perangkat ini)** di pratinjau jurnal, lihat bagian Memasang sebagai aplikasi.) Di KDMP Akuntansi (unit USP): tab **Data** → **Restore - Impor**, pilih berkas dari langkah 1, periksa pratinjau, klik **Terapkan impor**.

Tab **Laporan** memuat rekap simpanan, pinjaman aktif, dan daftar tunggakan.

## 6. Cadangan, pemulihan, dan akhir bulan

| Aplikasi | Unduh cadangan | Pulihkan |
| --- | --- | --- |
| KDMP Akuntansi | tab **Data** → **Backup (.json)** (`backup-akuntansi[-usp|-pos]-tttt-bb-hh.json`) | tab **Data** → **Restore - Impor** (backup unit hanya diterima di unit yang sama; backup Admin di mode Admin) |
| POS | **Menu → Ekspor/Impor → Unduh backup** | **Pulihkan dari backup** |
| USP | **Pertukaran → Unduh backup lengkap** | **Pertukaran → Restore** (sandi saat backup dibuat) |

Pemulihan **mengganti** data yang ada di perangkat. KDMP Akuntansi juga membuat titik pulih sebelum setiap impor POS dan USP (bagian bawah tab **Data**).

### Akhir bulan

1. Kirim berkas data POS dan USP sampai akhir bulan, lalu impor di KDMP Akuntansi.
2. Catat jurnal manual dan penyusutan, periksa laporan dan rekonsiliasi.
3. Unduh cadangan ketiga aplikasi.
4. Pindahkan periode KDMP Akuntansi ke bulan baru, unduh Backup baru (memuat template baru untuk POS dan USP), lalu impor di POS dan USP.
5. Baca bagian 7 sebelum memuat template baru.

## 7. Ganti template bulan baru

Dua kesalahan saldo ditemukan saat panduan disusun. Perbaikannya ada di [pull request #10](https://github.com/mhanifpriatama-bit/AkuntansiKoperasiOpenSource/pull/10). Perbaikan berlaku hanya pada berkas aplikasi yang dibuat **sesudah** perbaikan itu digabung.

Sebelum memuat template baru, selesaikan langkah akhir bulan di bagian 6: kirim dan impor semua data bulan lalu, baru unduh Backup yang memuat template baru.

### Berkas aplikasi yang sudah diperbaiki

- POS menggeser saldo awal piutang dan utang tiap pihak secara otomatis. Konfirmasi saat memuat template menyebutkan hal ini.
- USP menghitung kas tunai dari saldo template ditambah transaksi sesudahnya.
- Transaksi baru bertanggal sampai posisi saldo template ditolak. Posisi itu adalah akhir bulan sebelum periode template, jadi muat template bulan baru sesudah bulan lama selesai dicatat.
- Bila muncul peringatan saat memuat template, batalkan dan tanyakan bendahara sebelum melanjutkan.
- Data yang sudah berganti template dengan berkas lama tidak diperbaiki otomatis. Cocokkan saldo awal tiap pihak di POS secara manual.

### Berkas aplikasi lama

**POS: saldo piutang dan utang mundur.** Saldo awal tiap pelanggan dan pemasok tidak diperbarui saat template dimuat. Sebelum ada transaksi bulan baru:

1. Foto atau catat saldo tiap pihak di tab **Piutang & Utang**. Retur yang memotong piutang atau utang belum ikut mengurangi angka ini, jadi kurangi sendiri.
2. Muat template baru.
3. Ketik angka tadi ke **saldo awal** di **Menu → Master**.

**USP: saldo kas tunai terhitung dua kali.** Saldo kas menjumlahkan saldo dari template baru ditambah transaksi tunai bulan sebelumnya. Belum ada cara aman mengatasinya dari tampilan. **Batasi uji coba USP pada satu bulan** sampai berkas diganti. Jika sudah terlanjur, tulis angka selisihnya pada alasan tutup kas dan jangan membuat transaksi tiruan.

**POS: retur ganda.** Bila satu penjualan memuat barang yang sama dengan dua harga, retur tercatat dua kali. Jangan mencampur dua harga untuk satu barang dalam satu transaksi; simpan sebagai dua penjualan. Retur ganda yang sudah tercatat: hapus di **Menu → Riwayat**, lalu catat ulang sesudah berkas diganti. Perbaikannya juga ada di pull request #10.

### Batasan lain

- Impor saldo awal dari Excel/CSV tersedia lewat **Alat import ke aplikasi baru** (`public/alat-import.html`, ada di halaman depan): menambah anggota, saldo awal simpanan, dan sisa pinjaman langsung ke berkas backup USP, lalu di-Restore. Saldo awal akuntansi (jurnal, aset, stok) tetap diketik manual.
- Saldo lama per anggota dimuat lewat tab Impor. USP belum memuat bagi hasil SIMAPAN, transaksi simpanan berjangka, penyisihan piutang, dan SHU.

## 8. Daftar periksa uji coba lapangan

- [ ] Ketiga berkas terbuka di perangkat yang akan dipakai.
- [ ] Template bisa diekspor dan dimuat di POS dan USP.
- [ ] Satu hari transaksi dicatat, diekspor, dan diimpor.
- [ ] Impor berkas yang sama dua kali tidak menggandakan jurnal.
- [ ] Kas, stok, piutang, dan utang cocok dengan hitungan fisik atau Excel.
- [ ] Neraca seimbang dan Arus Kas tidak berselisih.
- [ ] Cadangan berhasil dipulihkan di perangkat lain.

Untuk tiap kendala, catat: tanggal, aplikasi, tab, langkah yang dilakukan, pesan yang muncul, dan tangkapan layar (tutupi data pribadi anggota).
