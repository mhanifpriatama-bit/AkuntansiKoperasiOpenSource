# Rancangan database bersama (USUL)

Status: **usulan**; langkah 1 migrasi (modul murni `db-skema.js` dan `db-gabung.js` beserta ujinya) sudah dikodekan dan belum dipakai tampilan, selebihnya belum. Keputusan pemilik 9 Des 2026 sudah dimasukkan (bagian 1 dan 10). Dasar fakta ada di [database.md](database.md) (kode per 9 Des 2026). Butir bertanda **ASUMSI** atau di bagian "Keputusan terbuka" belum diputuskan pemilik dan tidak boleh dikodekan diam-diam.

Arah dari pemilik: satu database yang dipakai semua aplikasi, dan backup sebagai cara bertukar data. Aplikasi belum dipakai, jadi bentuk data boleh berubah.

## 1. Keputusan arah

Keputusan pemilik (9 Des 2026):

1. **Inti: satu skema dan satu format berkas (`kdmp-db`), bertukar lewat unggah dan unduh backup.** Itulah cara pertukaran data yang dibangun lebih dulu.
2. **Google Drive dengan Google Apps Script (GAS) menjadi fitur tambahan**, ditambahkan hanya setelah diuji (bagian 8). Rancangan inti tidak boleh bergantung padanya.
3. **POS hanya membaca bagian ringkas** dari data anggota.
4. **Transaksi POS tidak dihapus**, diganti penanda `dibatalkan`.
5. **Jurnal USP dan POS (opsi A):** unit menyusun jurnal ringkas dari transaksinya sendiri, Akuntansi menerima dan memposting. "Posting" = memasukkan jurnal ringkas itu ke buku unit di Akuntansi dengan pratinjau, titik pulih, dan penggantian baris `POS-`/`USP-` pada rentang tanggal yang sama (perilaku impor sekarang).

Akibatnya: aplikasi tetap offline-first dengan IndexedDB sebagai salinan kerja. Bila GAS nanti ditambahkan, ia hanya rak penyimpanan bagian yang sama dengan isi berkas backup. Server tidak memahami isi bagian dan tidak mengerjakan akuntansi.

## 2. Prinsip

1. **Satu penulis per bagian.** Data dibagi menjadi *bagian* (partisi). Tiap bagian punya tepat satu aplikasi pemilik yang boleh menulis. Aplikasi lain hanya menyimpan salinan baca-saja. Dengan begitu bertukar backup hampir tidak menghasilkan konflik: salinan yang lebih baru dari pemilik menggantikan yang lama.
2. **Dua pengecualian atas satu penulis**: transaksi tambah-saja dari beberapa perangkat milik aplikasi yang sama (mis. dua kasir POS) disatukan per id, dan jurnal turunan (posting) ditulis Akuntansi dari bagian milik aplikasi lain.
3. **Tidak ada penghapusan keras.** Koreksi lewat transaksi pembalik atau penanda `dibatalkan` dengan alasan. Aturan ini disamakan untuk USP dan POS (sekarang POS punya hapus, USP tidak).
4. **Data per anggota tidak ikut berkas yang dibagikan.** Bagian dibedakan menurut kerahasiaan (bagian 5), jadi keputusan pengurus Des 2026 tetap berlaku.
5. **Satu modul murni untuk skema dan penggabungan**, salinan identik di tiga aplikasi, diuji di Node, mengikuti pola `pertukaran.js` yang sudah ada.

## 3. Bagian dan skema

Setiap rekaman punya `id` unik antar perangkat (UUID, atau `<idPerangkat>-<urut>`). Uang bilangan bulat, tanggal `YYYY-MM-DD`. Nama kolom mengikuti kode sekarang bila sudah ada.

| Bagian | Pemilik | Isi | Rahasia | Sumber di kode sekarang |
| --- | --- | --- | --- | --- |
| `koperasi` | Akuntansi | identitas (`kop, alamat, kota, pet, ben, ket, logo`), daftar unit `{kode, nama, warna, templat, persediaan, metodeHpp}`, periode aktif | terbuka | kv `acuan`, `units_custom`, `data.sub.hpp` |
| `akun` | Akuntansi | `coa [{kode, nama, saldoNormal, kustom}]`, `komponenArusKas[]`, `pemetaan[unit][peran] = kode` | terbuka | kv `coa`, `config/arus-kas.js`, `template.pemetaan` |
| `anggota` | USP | `{id, no, nama, alamat, telepon, tglMasuk, status}`; `no` unik tanpa beda huruf besar kecil | sensitif | `USP.data.anggota` |
| `anggota.ringkas` | USP (turunan) | `{id, no, nama, status}` saja, tanpa alamat dan telepon; satu-satunya data anggota yang dibaca POS | internal | turunan dari `USP.data.anggota` |
| `simpanpinjam` | USP | `trx`, `pinjaman` (berisi jadwal), `tutup[tgl]`, `param`, `saldoAwal`, `berjangka`, `audit`, serta `seq`, `template`, `acuan`, `batch`, `rev` (praktisnya: semua isi data USP selain `anggota`, supaya restore tanpa kehilangan) | sensitif | `USP.data.*` |
| `ringkasan.usp` | USP (turunan) | jurnal ringkas `USP-` dan total kontrol per rentang tanggal, tanpa data per anggota | internal | `bangunDataUsp` |
| `dagang` | POS | `barang`, `pelanggan`, `pemasok`, `tx`, stok awal | internal | `POS.state` |
| `ringkasan.pos` | POS (turunan) | jurnal ringkas `POS-`, `mutasiStok`, total kontrol | internal | `POS.kontrak.bangunData` |
| `buku.<unit>` | Akuntansi | `jurnal`, `aset`, `persediaan` (`barang`, `mutasi`), `hpp` | internal | `d_<unit>.rows`, `sub.aset`, `sub.pb`, `sub.pm` |
| `buku.admin` | Akuntansi | jurnal manual Admin dan jurnal eliminasi konsolidasi | internal | `d_KONSOL.rows` |
| `posting` | Akuntansi | catatan tiap impor `{idBatch, sumber, unit, bagianAsal, revAsal, dari, sampai, checksum, waktu}` | internal | `imporPos`, `imporUsp`, `batch` |

**Tidak dibagikan (lokal per aplikasi):** sandi dan kunci (`meta`), titik pulih, penanda backup (`lastbak`, `lastexp`), cap `rev` dan `basis` lokal, `idPerangkat`.

Pengubahan terhadap bentuk sekarang:

- **Baris jurnal** mendapat `id`, `sumber` (`manual`, `usp`, `pos`), dan `batch`. Sekarang baris jurnal tanpa id dan hanya dibedakan lewat awalan `POS-`/`USP-`.
- **Pelanggan POS** mendapat `anggotaId` (rujukan ke `anggota.ringkas`, boleh kosong) menggantikan `noAnggota` teks bebas. Status `anggota` diturunkan dari rujukan itu. Pelanggan non-anggota tetap tanpa rujukan. POS tidak pernah menerima bagian `anggota`.
- **Transaksi POS** memakai id unik antar perangkat (sekarang `'t' + ++S.seq`) dan tidak dihapus: pembatalan memakai `dibatalkan: {alasan, oleh, waktu}`, dan hasil hitungan mengabaikannya. Transaksi yang sudah masuk periode yang diposting dikoreksi lewat transaksi pembalik, bukan dibatalkan. **ASUMSI** untuk batas itu.
- **Master barang** hanya ada di `dagang`. `buku.<unit>.persediaan` berisi salinan hasil posting untuk pemeriksaan silang FIFO, bukan master kedua.
- **Mutasi stok dan jurnal POS** tetap dihitung dari `tx`, bukan disimpan di `dagang`. Yang disimpan hanya di `ringkasan.pos` saat dibagikan.

## 4. Siapa membaca apa

B = salinan baca-saja, T = menulis, T* = menulis lewat posting.

| Bagian | USP | POS | Akuntansi |
| --- | --- | --- | --- |
| `koperasi`, `akun` | B | B | T |
| `anggota` | T | | B (hanya bila SHU dikerjakan) |
| `anggota.ringkas` | T | B | |
| `simpanpinjam` | T | | |
| `dagang` | | T | |
| `ringkasan.usp` | T | | B |
| `ringkasan.pos` | | T | B |
| `buku.<unit>`, `buku.admin` | | | T, T* dari ringkasan |
| `posting` | | | T |

Konsolidasi tetap dihitung, tidak disimpan.

## 5. Kerahasiaan dan akses

Tiga kelas, ditentukan per bagian dan dipakai saat membuat backup:

- **terbuka**: `koperasi`, `akun`. Boleh dibagikan ke semua.
- **internal**: bagian transaksi dan jurnal tanpa data pribadi anggota. Boleh dibagikan ke aplikasi yang membutuhkan.
- **sensitif**: `anggota`, `simpanpinjam`. Selalu dienkripsi dengan sandi pemilik (AES-GCM, PBKDF2 seperti `simpan.js` USP). **ASUMSI:** tidak pernah masuk berkas "dibagikan". Aplikasi lain tidak membacanya. POS memakai `anggota.ringkas` (internal).

**Sandi (diputuskan 9 Des 2026):** satu sandi per aplikasi, kecuali KDMP Akuntansi yang tetap tiga sandi (Admin, USP, Sembako) seperti kode sekarang (`meta.units`). Akibatnya:

- USP: satu sandi, tetap seperti sekarang.
- POS: **perlu ditambahkan satu sandi** (sekarang tanpa sandi, `simpan.js` tidak mengenkripsi). Ini perubahan kode baru, bukan penyesuaian. Bagian `dagang` di POS dienkripsi dengan sandi itu di penyimpanan lokal.
- Akuntansi: sandi Admin membuka `buku.admin` dan Konsolidasi, sandi unit membuka `buku.<unit>` miliknya.
- Sandi tidak pernah masuk berkas dan tidak dibagi antar aplikasi. Bagian sensitif dalam berkas dienkripsi dengan sandi pemiliknya (USP), jadi aplikasi lain tidak bisa membukanya.

Peran di dalam satu aplikasi (USP belum punya peran terpisah) di luar cakupan rancangan ini.

## 6. Format berkas

Satu format `kdmp-db`, menggantikan `kdmp-pertukaran` format 1 (format 1 tetap dibaca sebagai bagian `ringkasan.*`).

```
{ penanda: 'kdmp-db', format: 2, dibuat, perangkat: <idPerangkat>, app: 'kdmp-usp'|'kdmp-pos'|'kdmp-akuntansi',
  bagian: [ { nama, pemilik, rev, basis, rentang?, isi | terenkripsi, checksum } ],
  checksum }
```

- `rev`: bilangan bulat naik satu pada tiap perubahan bagian itu (bukan jam dinding; jam perangkat bisa salah).
- `basis`: `rev` versi milik pemilik yang terakhir dilihat salinan ini. Dipakai mendeteksi salinan yang menyimpang.
- `rentang`: untuk bagian turunan (`ringkasan.*`), tanggal `{dari, sampai}`.
- `isi` untuk bagian terbuka dan internal, `terenkripsi` `{v, garam, iv, c}` untuk bagian sensitif.
- `checksum` per bagian dan keseluruhan: SHA-256 atas urutan kunci tetap, seperti `core/pertukaran.js`.

Jenis backup (pilihan saat unduh):

| Jenis | Isi | Dipakai untuk |
| --- | --- | --- |
| Penuh | semua bagian milik aplikasi ini dan semua salinannya, bagian sensitif terenkripsi | cadangan dan Restore sendiri |
| Dibagikan | hanya bagian terbuka dan internal yang dibutuhkan penerima (mis. dari USP: `ringkasan.usp`) | tukar data antar aplikasi |

## 7. Aksi dan aturan penggabungan

| Aksi | Aturan |
| --- | --- |
| **Backup** | menulis berkas sesuai jenis |
| **Restore** | hanya berkas dari aplikasi yang sama dengan `app`; mengganti seluruh salinan lokal. Peringatan bila `rev` berkas lebih lama dari lokal |
| **Impor** | per bagian: (a) bagian bukan milik pengirim ditolak; (b) bagian milik aplikasi penerima ditolak; (c) untuk bagian master milik pengirim, ambil bila `rev` lebih baru, tandai konflik bila `basis` tidak cocok; (d) untuk bagian transaksi tambah-saja, satukan per `id` lewat `gabungTransaksi`; (e) bagian turunan hanya lewat posting |

Posting (Akuntansi, dari `ringkasan.*`) mempertahankan perilaku sekarang: pemeriksaan keseimbangan, checksum, pratinjau, titik pulih otomatis, baris `sumber` yang sama dalam rentang tanggal diganti, idempoten, baris manual tidak disentuh, dicatat di `posting`.

Pemeriksaan umum yang sudah ada di `core/pertukaran.js` tetap dipakai: JSON, penanda, format, checksum, usia lebih dari 7 hari, `rev` lebih lama. Ditambah: Impor tidak boleh mengubah hari yang kasnya sudah ditutup (baris ditolak dan dilaporkan), dan konflik nomor anggota ditandai, tidak digabung otomatis (`konflikAnggota`, sekarang belum dipanggil).

## 8. Sinkron lewat Google Drive dan GAS (fitur tambahan, setelah diuji)

**Tidak termasuk tahap awal.** Tahap awal hanya Backup, Restore, dan Impor berkas. Bagian ini dikerjakan setelah uji kelayakan di bawah berhasil, dan tidak boleh mengubah format `kdmp-db` maupun aturan penggabungan.

Aplikasi tetap bisa dipakai penuh tanpa jaringan. Sinkron hanya aksi tambahan dengan tombol **Tarik** dan **Kirim**, di samping Backup dan Restore berkas.

**Server.** Satu proyek GAS (web app) milik akun Google koperasi. Drive menyimpan satu folder: satu berkas JSON per bagian (bagian yang besar dipecah per bulan, mis. `dagang.2027-01`) ditambah `manifest.json` berisi `{bagian, pemilik, rev, waktu, checksum}`. Isi bagian disimpan apa adanya, bagian sensitif tetap bentuk terenkripsi karena sandi tidak pernah dikirim ke server.

**Titik akhir (usulan):**

| Panggilan | Fungsi |
| --- | --- |
| `daftar` | mengembalikan manifest |
| `ambil(bagian)` | mengembalikan satu bagian, atau selisih sejak `rev` tertentu |
| `kirim(bagian, basis, isi)` | menulis bagian bila `basis` sama dengan `rev` di server (compare-and-set di bawah `LockService`); bila tidak, menolak dengan galat konflik |

**Aturan.**

1. Server hanya menerima bagian dari aplikasi pemiliknya (token per aplikasi: `usp`, `pos`, `akuntansi`). Pemilik tiap bagian sama dengan tabel bagian 3.
2. Klien tetap menjalankan semua pemeriksaan di bagian 7 (format, checksum, usia, `rev`). Server bukan sumber kebenaran logika, hanya penyimpan.
3. Backup dan Restore berkas tetap berlaku dan memakai format `kdmp-db` yang sama. Berkas yang diunggah manual dan bagian yang diambil dari server saling bisa dipakai.
4. Posting di Akuntansi tetap dikerjakan klien dari `ringkasan.*` yang ditarik atau diimpor dari berkas (opsi A).

**Yang belum terbukti dan harus diuji sebelum kode ditulis (ASUMSI, jangan dianggap benar):**

- Apakah `fetch` dari berkas HTML yang dibuka lokal (`file://`) ke web app GAS lolos CORS, dan metode yang dipakai (mis. POST sederhana tanpa preflight).
- Batas ukuran permintaan dan waktu eksekusi GAS untuk bagian yang besar, serta kuota harian.
- Cara menyimpan token di aplikasi tanpa server. Token di dalam berkas HTML bukan rahasia; ini cukup untuk pemisah tugas, bukan keamanan.
- Penanganan dua perangkat yang mengirim bersamaan ke satu bagian (kunci GAS dan galat konflik sudah menutup ini di sisi server; alur penyelesaian di sisi pengguna belum dirancang).

## 9. Perpindahan dari bentuk sekarang

1. **Selesai:** modul murni `db-skema.js` dan `db-gabung.js` (identik di tiga aplikasi), diuji di Node (`alat/uji-db.js`), dicek identik oleh `alat/cek-kembar.cjs`. Belum ada yang memanggilnya dari tampilan.
2. `idPerangkat` dan id unik: **POS sudah selesai** (id UUID untuk transaksi, pelanggan, pemasok baru; id lama tetap sah). **Jurnal Akuntansi sudah selesai** (`core/jurnal-id.js`): baris punya `id` (UUID untuk manual dan penyusutan; deterministik `pos:<no>#n` atau `usp:<no>#n` untuk impor), `sumber`, dan `batch` (checksum berkas impor); data lama diberi id saat dimuat; checksum kontrak tidak berubah.
3. Pelanggan POS dihubungkan ke anggota (`anggotaId`): **sisi POS selesai** (`anggota-ringkas.js`, impor bagian `anggota.ringkas` dari berkas `kdmp-db`, tautan otomatis per nomor dan manual, status turunan). Sisi USP (membuat bagian itu) menunggu langkah 5.
4. Penghapusan transaksi POS diganti penanda `dibatalkan`: **selesai** (`U.batalkanTx`, `mesin.aktif`; batas pembatalan: transaksi pada rentang yang sudah diunduh sebagai jurnal-pos tidak bisa dibatalkan, dijaga lewat `S.kirim` dan `mesin.sudahDikirim`; yang dipakai adalah status "sudah dikirim", belum status "diposting" di Akuntansi karena bagian `posting` belum ada).
5. Format `kdmp-db` dan konverter satu kali dari tiga bentuk backup lama: `backup-akuntansi[-usp|-pos]-tttt-bb-hh.json`, `backup-usp-*.json`, `backup-pos-*.json`. Aplikasi belum dipakai, jadi konverter boleh sederhana.
   **Sebagian selesai:** USP sudah membuat berkas `kdmp-db` berisi `anggota.ringkas` (`layanan.anggotaRingkas`, tombol di tab Pertukaran) dan POS menerimanya. Belum ada: bagian lain (`anggota`, `simpanpinjam`, `ringkasan.*`, `dagang`, Akuntansi) dan konverter dari backup lama.
6. Akuntansi: Impor `ringkasan.*` memakai alur posting yang ada. **Selesai:** POS dan USP mengekspor `ringkasan.pos` / `ringkasan.usp` sebagai berkas `kdmp-db`; Akuntansi menerimanya (juga format lama) lewat alur posting yang sama.
   **Backup USP:** bagian `anggota` dan `simpanpinjam` sudah dipakai untuk Backup lengkap dan Restore USP (satu perangkat, restore mengganti seluruh data; tanpa penyatuan per id karena USP satu perangkat, keputusan 10 Des 2026). Bagian sensitif tidak pernah ikut berkas yang dibagikan.
   **Bagian Akuntansi (tahap 1, 11 Des 2026):** `core/db-akuntansi.js` menyusun isi bagian `koperasi`, `akun`, `buku.<unit>`, `buku.admin`, dan `posting` dari data Akuntansi (uji `alat/uji-db-akuntansi.js`; semua lolos `DBS.periksa`). Backup Akuntansi tetap berformat `kdmp-pertukaran` (Restore, Konsolidasi, dan template tidak berubah) dan kini membawa berkas `kdmp-db` di `milik.db` berisi `koperasi`, `akun`, `posting` (`app/cadangan.js: bagianDb`). Bagian `buku.*` sudah ada pembangunnya tetapi belum dibawa backup karena isinya sudah ada (terenkripsi) di `milik.kv`. `pemetaan` pada `akun` masih kosong (pemetaan hanya ada di template). POS membaca `posting` dari backup Akuntansi yang diimpor untuk menandai rentang jurnal-pos yang sudah diposting (`mesin.tandaiPosting`). Belum: mengganti format backup Akuntansi seluruhnya ke `kdmp-db`.
   **Backup POS:** bagian `dagang` dipakai untuk Backup dan Restore POS (internal, tanpa sandi, keputusan 10 Des 2026: POS tetap tanpa sandi untuk sekarang; restore mengganti seluruh data).
7. Setelah langkah 1 sampai 6 berjalan dan diuji: lapisan sinkron GAS (bagian 8). Mulai dari uji kelayakan hal yang belum terbukti (CORS dari berkas HTML lokal, batas ukuran), baru tulis klien dan skrip.
8. Perbarui `kontrak-usp.md`, spesifikasi POS, contoh data, checksum, dan uji di dua sisi sekaligus (aturan kontrak di `CLAUDE.md`).

Tiap langkah punya uji Node sendiri sebelum menyentuh tampilan.

## 10. Keputusan terbuka

Sudah diputuskan (9 Des 2026): pertukaran lewat backup berkas sebagai inti, GAS sebagai fitur tambahan setelah diuji; satu sandi per aplikasi kecuali KDMP Akuntansi tetap tiga sandi (POS perlu ditambah sandi); POS hanya membaca `anggota.ringkas`; transaksi POS memakai `dibatalkan`; jurnal disusun unit lalu diposting Akuntansi (opsi A).

Masih terbuka:

1. **Bagian sensitif di Drive** (hanya relevan bila GAS ditambahkan): disimpan terenkripsi di server (usul, memudahkan Restore), atau tidak pernah dikirim ke server.
2. **Batas pembatalan transaksi POS**: sudah dijaga terhadap rentang yang sudah dikirim (jurnal-pos diunduh). Penjagaan terhadap status diposting di Akuntansi menunggu bagian `posting` di `kdmp-db`.
3. **Ambang usia impor** (sekarang 7 hari, ASUMSI).
4. **Beberapa perangkat untuk aplikasi yang sama** (mis. dua kasir POS): dibutuhkan sekarang atau ditunda. Bila ditunda, penyatuan per `id` bisa menyusul dan `rev` per bagian cukup.
5. **SHU per anggota**: membutuhkan bagian baru yang menggabungkan anggota, simpanan, dan transaksi POS. Belum dirancang karena basis SHU masih terbuka di `CLAUDE.md`.
