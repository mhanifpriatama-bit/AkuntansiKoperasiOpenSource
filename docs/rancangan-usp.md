# Rancangan aplikasi USP (v1), ringkasan

Satu berkas HTML offline yang memegang buku pembantu per anggota (simpanan, pinjaman, angsuran) lalu mengirim jurnal harian ringkas ke akuntansiApp lewat berkas JSON. Kontrak berkas ada di [kontrak-usp.md](kontrak-usp.md). Kode: `public/kdmp-usp/` (`src/inti.js` hitungan murni, `src/layanan.js` aturan transaksi, `src/simpan.js` penyimpanan, `src/app.js` + `src/app.html` tampilan).

## Prinsip

- Offline-first; data di IndexedDB terenkripsi AES-GCM (kunci dari kata sandi, PBKDF2-SHA256 200k iterasi). Tanpa server di v1 (±1.400 anggota, ±470 aktif).
- Buku pembantu per anggota adalah sumber kebenaran; jurnal ke akuntansiApp selalu diturunkan darinya, tidak pernah diketik terpisah.
- Logika murni dipisah dari tampilan agar diuji di Node.
- Rupiah bilangan bulat; setiap catatan ber-ID UUID.

## Peran dan aturan

Peran dipisah agar orang yang memegang kas tidak bisa menyetujui pinjaman atau mengubah pembukuan. Pada kode sekarang baru ada **satu kata sandi per basis data**; peran dengan kata sandi terpisah belum ada (usulan).

| Peran | Boleh | Tidak boleh |
| --- | --- | --- |
| Kasir | Mencatat setoran, penarikan, angsuran; tutup kas harian | Menyetujui atau mencairkan pinjaman; mengubah data anggota; mengekspor jurnal |
| Petugas pinjaman | Mendaftar anggota; membuat pengajuan; menyusun jadwal angsuran | Mencatat penerimaan kas; menyetujui pengajuan sendiri |
| Komite pinjaman (pengurus) | Menyetujui atau menolak pengajuan; menyetujui pencairan | Mencatat transaksi kas |
| Bendahara | Memeriksa kas harian; mengekspor jurnal ke akuntansiApp; mengunci periode | Mengubah transaksi yang sudah dikunci |
| Pengawas | Melihat semua data dan laporan | Mengubah apa pun |

Aturan untuk semua peran:

- **Tidak ada penghapusan.** Transaksi salah dibatalkan dengan transaksi pembalik; riwayat tetap utuh untuk audit.
- **Pencairan butuh dua orang.** Penyusun pengajuan ≠ penyetuju, dan keduanya ≠ kasir yang menyerahkan uang.
- **Kas harian dikunci** setelah tutup kas; koreksi lewat transaksi pembalik pada tanggal berikutnya, dengan alasan wajib.
- Setiap perubahan tercatat di log audit (siapa, kapan, apa yang berubah).

## Fitur v1

Anggota (daftar, status aktif/tidak aktif/keluar, nomor anggota manual unik); simpanan (rekening per jenis pokok/wajib/sukarela, setoran, penarikan sukarela dengan penolakan bila melebihi saldo, riwayat); pinjaman (pengajuan, persetujuan, pencairan dengan provisi dan Dana CRK, jadwal flat/efektif/anuitas, angsuran dan pelunasan dipercepat, denda); tunggakan (umur per pinjaman, daftar tagih); kas harian (rekap per kasir, tutup kas, setoran kas ke bank); ekspor (muat template, pemeriksaan saldo kontrol, berkas data USP, riwayat batch); laporan (kartu anggota, rekap simpanan, rekap pinjaman, daftar tunggakan, rekap harian).

Ditunda: penyisihan piutang (CKP) dan SHU (menunggu kebijakan), restrukturisasi dan hapus buku, rekonsiliasi rekening bank otomatis, foto/dokumen anggota.

## Model data (ringkas)

`Anggota` (id, noAnggota, nama, alamat, telepon, tglMasuk, status, tglKeluar); `RekeningSimpanan` (id, anggotaId, jenis); `TransaksiSimpanan` (jenis setor/tarik/pembalik, jumlah, caraBayar tunai/bank, kasirId, noBukti, pembalikDari); `Pinjaman` (anggotaId, noPinjaman, pokok, tenor, metode flat/efektif/anuitas, sukuJasa, provisi, tglCair, status diajukan/disetujui/aktif/lunas/ditolak); `JadwalAngsuran` (pinjamanId, ke, jatuhTempo, pokok, jasa; dibuat saat pencairan, tidak diubah); `TransaksiPinjaman` (cair/angsur/pembalik: pokok, jasa, denda); `Persetujuan`; `TutupKas` (tgl, kasirId, saldoSistem, saldoFisik, selisih, dikunci); `BatchEkspor`; `LogAudit`. Saldo selalu dihitung dari transaksi, tidak diketik; saldo simpanan dan sisa pokok serta umur tunggakan selalu dihitung ulang.

## Aturan perhitungan

Notasi: P pokok, n tenor bulan, r suku jasa per bulan. Semua di modul murni `src/inti.js`.

| Metode | Pokok per bulan | Jasa per bulan |
| --- | --- | --- |
| Flat | P / n | P × r (tetap) |
| Efektif (pokok tetap) | P / n | sisa pokok awal bulan × r (menurun) |
| Anuitas | A − jasa bulan itu | sisa pokok awal bulan × r |

Anuitas A tetap: `A = P·r / (1 − (1+r)^(−n))`. Pembulatan ke rupiah; selisih pembulatan dibebankan ke angsuran terakhir sehingga total pokok = P.

- **Alokasi pembayaran:** denda → jasa → pokok, mulai angsuran tertua yang belum lunas (**ASUMSI**, perlu putusan pengurus).
- **Denda:** nominal tetap per keterlambatan atau persen per hari; sampai kebijakan ditetapkan, denda = 0 (parameter `denda` null).
- **Pelunasan dipercepat:** pokok sebesar sisa pokok; jasa sebesar yang disepakati dan diisi petugas, tidak dihitung otomatis.
- **Parameter bawaan:** provisi 1%, Dana CRK 1% dari pokok, suku jasa bawaan 1,5% per bulan (`provisiPersen`, `crkPersen`, `sukuBawaan` di `layanan.js`).
- Transaksi ditolak bila: angsuran melebihi total tagihan; penarikan melebihi saldo sukarela atau menyentuh pokok/wajib; pencairan tanpa persetujuan dua orang berbeda; tanggal pada hari yang sudah ditutup kasnya; anggota keluar atau tidak aktif bila kebijakan melarang; jumlah nol, negatif, atau tanggal tak valid.

## Layar

Tab per pekerjaan (Slip Setoran, Slip Penarikan, Anggota, Pinjaman, Tunggakan, Kas harian, Ekspor, Laporan, Pengaturan); loket kasir mencari anggota (nomor atau nama) lalu satu layar berisi ringkasan simpanan dan tagihan serta tombol setor, tarik, bayar angsuran. Simulasi jadwal sebelum diajukan memakai modul hitungan yang sama dengan pencairan.

## Keamanan dan pencadangan

Kata sandi per basis data, titik pulih otomatis sebelum menutup kas dan sebelum ekspor, cadangan terenkripsi harian oleh bendahara (menghapus data peramban tanpa cadangan = buku pembantu hilang). Data pribadi dibatasi pada yang dibutuhkan. **Banyak kasir tanpa server (usulan, belum dibangun):** satu perangkat induk memegang data utama; kasir lain bekerja di perangkat sendiri dengan paket kerja dan mengekspor paket kasir (transaksi + hasil tutup kas); induk menggabungnya idempoten per UUID; konflik aturan (mis. dua angsuran yang sama) ditandai untuk ditinjau, tidak ditolak diam-diam.

## Tahap pembangunan (rencana)

0 inti hitungan, 1 anggota dan simpanan, 2 pinjaman, 3 tunggakan dan kas harian, 4 ekspor dan impor kontrak, 5 laporan dan peran. Fase 0 sampai 4 sudah ada di kode; peran dengan sandi terpisah, banyak kasir, Simapan, CKP, SHU belum.

## Keputusan terbuka

Lihat `CLAUDE.md` dan bagian terakhir [kontrak-usp.md](kontrak-usp.md). Tambahan dari rancangan: status anggota tidak aktif (±930 orang: hak SHU, kewajiban simpanan wajib, batas waktu), aturan penarikan dan pengembalian modal, urutan alokasi pembayaran, kebijakan denda, batas pinjaman terhadap simpanan, ambang koleksibilitas dan persentase CKP, rumus SHU jasa usaha, satu atau beberapa perangkat kasir, siapa yang membangun dan merawat.
