# Peta database (ditulis dari kode)

Dokumen ini menjelaskan data yang **benar-benar** disimpan, dibaca, dan dipertukarkan oleh ketiga aplikasi menurut kode per 9 Des 2026, lalu mencatat arah pengembangan berikutnya. Bagian 1 sampai 3 adalah fakta kode dan tiap baris menunjuk berkasnya. Bagian 4 adalah arah, belum ada di kode.

Urutan kebenaran saat membaca repo: **kode yang berjalan**, lalu uji otomatis, lalu komentar kepala berkas, lalu dokumen. Kode hanya menunjukkan apa yang sudah ada. Niat dan keputusan pengurus hanya ada di dokumen dan ditandai di bagian 4.

## 1. Tempat penyimpanan sekarang

Ada tiga IndexedDB yang terpisah. Tidak ada server dan tidak ada kode yang membaca database aplikasi lain.

| Aplikasi | Database | Isi simpanan | Enkripsi | Berkas kode |
| --- | --- | --- | --- | --- |
| KDMP Akuntansi | `kdmp_akuntansi`, store `s` berisi `{k, v, t}` | kunci `meta`, `coa`, `units_custom`, `acuan`, `d_<unit>`, `snap_<unit>_<waktu>`, `lastexp_<unit>`, `lastbak` | `d_*` dan `snap_*` terenkripsi (AES-GCM, kunci dari sandi unit atau sandi Admin). `acuan`, `coa`, dan `units_custom` terbuka | `storage/kv.js`, `app/simpan.js`, `app/sesi.js` |
| POS Sembako | `kdmp_pos_sembako`, store `s`, satu rekaman `state` | `tpl, barang, pelanggan, pemasok, penitip, tx, seq, versi, rev, acuan, posisiSaldoAwal` | tidak ada, POS tidak memakai sandi | `src/js/simpan.js` |
| USP | `kdmp-usp`, store `kv`, satu rekaman `data` | `anggota, pinjaman, trx, tutup, batch, audit, seq, template, param, saldoAwal, berjangka, rev, acuan` | seluruh rekaman terenkripsi (AES-GCM, PBKDF2 200.000 iterasi), satu sandi per basis data | `src/simpan.js`, `src/layanan.js` |

### KDMP Akuntansi memuat beberapa pemilik data

Satu aplikasi Akuntansi dipakai dalam beberapa peran, dan tiap peran punya rekaman `d_<kode>` sendiri (`app/sesi.js`, `mulai`):

- `d_USP`, `d_Sembako`, dan `d_<unit tambahan>`: buku tiap unit. Isi: `rows` (jurnal), `sub` (buku pembantu), identitas, `tahun`/`bulan`, `imporPos`/`imporUsp`, `templatPos`/`templatUsp`.
- `d_KONSOL`: data Admin atau bendahara. Isi: `rows`, identitas, `templatId`, `imp` (paket unit yang diimpor). `units` (data unit untuk Konsolidasi) dibuat di memori saat login dan tidak disimpan.

Jadi "jurnal" bukan satu tabel: ada satu per unit, dan Konsolidasi menggabungkannya saat dihitung.

### Bentuk data tiap pemilik

KDMP Akuntansi, per unit (`d_<unit>`):

- `rows`: `{d, no, ak, db, kr, ket, kom}`. Baris ber-No Bukti `POS-` atau `USP-` berasal dari impor. Baris lain adalah jurnal manual.
- `sub.pb`: master barang. `sub.pm`: mutasi stok (termasuk `lot` untuk retur pembelian FIFO). `sub.aset`: aset tetap. `sub.hpp`: metode biaya persediaan, `'RATA'` atau `'FIFO'` (`core/persediaan.js`).
- `imporPos[idBatch]` dan `imporUsp[idBatch]`: catatan batch yang sudah diimpor.

USP (`data`):

- `anggota`: `{id, no, nama, alamat, telepon, tglMasuk, status}`.
- `trx`: jenis `simpan`, `tarik`, `cair`, `angsur`, `adm`, `setorBank`, `awal`. Koreksi lewat transaksi pembalik.
- `pinjaman`: `{id, no, anggotaId, pokok, tenor, metode, suku, status, pengaju, penyetuju, tglAjuan, tglCair, jadwal}`.
- `tutup[tgl]`: kunci tutup kas harian. `param`: provisi, CRK, suku bawaan, denda.
- `saldoAwal` dan `berjangka`: hasil impor Excel (`src/impor.js`).
- `template`: salinan acuan dari Akuntansi. `audit`: log tindakan.

POS (`state`):

- `barang`: `{k, n, barcode, akun, harga, hargaBeli}`.
- `pelanggan`: `{id, nama, anggota (benar/salah), noAnggota, anggotaId (opsional), saldoAwal}`. `anggotaId` merujuk `anggotaRingkas`; bila ada, `anggota` dan `noAnggota` disegarkan dari rujukan itu.
- `anggotaRingkas`: `[{id, no, nama, status}]`, salinan bagian `anggota.ringkas` dari USP (tanpa alamat dan telepon). Masuk lewat impor berkas `kdmp-db`; `acuan.usp` mencatat rev dan asalnya.
- `pemasok`: `{id, nama, akun, saldoAwal}`.
- `tx`: jenis JUAL, PELUNASAN, BELI, BAYAR, RJUAL, RBELI, OPNAME, SETOR, TITIP, RTITIP, BAYAR_TITIP (tiga terakhir untuk konsinyasi; barang titipan bertanda `titipan:true`, `penitip`, `setor`, dan tidak masuk FIFO/persediaan). Id transaksi, pelanggan, dan pemasok baru berupa UUID (`POS.mesin.idUnik`); data lama berid `t1`, `p1`, `s1` tetap sah dan `urut` hanya penghitung lokal.
- `tpl`: template aktif. Jurnal dan mutasi stok POS **tidak disimpan**; keduanya dihitung dari `tx` oleh `mesin.hitung`.

## 2. Siapa menulis dan siapa membaca (kode sekarang)

T = menulis, B = membaca, kosong = tidak dipakai.

| Bagian | USP | POS | Akuntansi |
| --- | --- | --- | --- |
| Identitas koperasi, logo | | | T (`acuan`; unit membacanya dari backup Admin) |
| COA, komponen arus kas, pemetaan akun | B (`template`) | B (`tpl`) | T |
| Saldo awal dan periode | B (`template`) | B (`tpl`) | T (dihitung dari `rows`) |
| Anggota | T | | |
| Simpanan, pinjaman, angsuran, tutup kas | T | | |
| Barang, pelanggan, pemasok, transaksi | | T | |
| Jurnal `rows` per unit | | | T (impor dan jurnal manual) |
| Master barang dan mutasi stok (`pb`, `pm`) | | (dihitung dari `tx`) | T (impor) |
| Aset tetap | | | T |
| Sandi, kunci, titik pulih | T (sendiri) | | T (sendiri) |
| Catatan batch impor | T (`batch`) | | T (`imporPos`, `imporUsp`) |

Hal yang sering salah dikira:

- **Hubungan anggota USP dan pelanggan POS sudah ada di sisi POS, tetapi belum dipakai dari sisi USP.** POS menerima daftar `anggota.ringkas` dari berkas `kdmp-db` dan menautkan pelanggan lewat `anggotaId` (otomatis per nomor, atau manual). Status `anggota` pelanggan bertaut diturunkan dari status di USP (`keluar` = bukan anggota) dan menentukan komponen arus kas (`mesin.js`, lewat `anggota-ringkas.js`). USP membuat berkas itu lewat tombol "Unduh daftar anggota untuk POS" di tab Pertukaran (`layanan.anggotaRingkas`); berkas `kdmp-db` untuk bagian lain belum ada (langkah migrasi 5). Tanpa daftar ringkas, POS memakai centang `anggota` lama. `pertukaran.js` punya `konflikAnggota`, tetapi tidak ada kode aplikasi yang memanggilnya.
- **Hitungan FIFO ada di dua tempat**: `mesin.js` (POS) dan `core/persediaan.js` (Akuntansi). Keduanya harus identik (`alat/cek-kembar.cjs`).
- **Bagian Akuntansi di berkas bersama:** backup Akuntansi membawa `milik.db` (berkas `kdmp-db`: `koperasi`, `akun`, `posting`). `posting` memuat catatan tiap impor jurnal-usp/jurnal-pos `{idBatch, sumber, unit, dari, sampai, dibuat, waktu, namaBerkas}` dari `data.imporPos`/`imporUsp`; POS memakainya untuk menandai `S.kirim[].diposting`. Pembangun bagian: `core/db-akuntansi.js`.
- **POS tidak menghapus transaksi lagi.** `U.batalkanTx` (`ui-dasar.js`) memberi penanda `dibatalkan: {alasan, waktu}`; transaksi tetap tersimpan, diabaikan semua hitungan (`mesin.aktif`), dan tidak bisa diretur. Pembatalan ditolak bila ada retur berlaku yang merujuknya, bila alasan kosong, bila hasilnya tak seimbang, atau bila tanggal transaksi sudah masuk rentang jurnal-pos yang pernah diunduh (`S.kirim: [{dari, sampai, waktu}]`, dicatat saat Unduh jurnal-pos, direset saat template baru dimuat; cek `mesin.sudahDikirim`). Transaksi yang sudah dikirim dikoreksi dengan retur bertanggal hari ini (JUAL/BELI) atau dikoreksi di Akuntansi (jenis lain). USP tidak menghapus, hanya membalik.

## 3. Cara data berpindah sekarang

Satu format berkas pertukaran (`core/pertukaran.js`, salinan identik di tiga aplikasi): `{penanda:'kdmp-pertukaran', app, format:1, dibuat, rev, milik, acuan, checksum}`. Pemeriksaan di `periksa`: JSON, penanda, format, checksum SHA-256, kecocokan aplikasi, usia lebih dari 7 hari, dan revisi lebih lama.

| Aksi | Akuntansi | POS | USP |
| --- | --- | --- | --- |
| Backup | `milik = {sumber, kv, template?}`; sumber `akuntansi_admin` atau `akuntansi_<unit>`; nama `backup-akuntansi[-usp|-pos]-tttt-bb-hh.json` | berkas `kdmp-db` satu bagian `dagang` (internal, tanpa sandi, isi = salinan seluruh `state`); nama `KDMP_POS_backup_<tgl>.json`; Restore juga menerima backup lama `milik` | berkas `kdmp-db` dengan dua bagian sensitif terenkripsi, `anggota` ({anggota}) dan `simpanpinjam` (semua isi data selain daftar anggota), memakai sandi USP; nama `KDMP_USP_backup_<tgl>.json`; hanya untuk Restore (backup lama `milik.rec` tetap bisa dipulihkan) |
| Berkas untuk Akuntansi | | berkas `kdmp-db` bagian `ringkasan.pos` (isi = data kontrak); nama `jurnal-pos-<tttt-bb>.json` (atau `<dari>_<sampai>` bila bukan sebulan penuh) | berkas `kdmp-db` bagian `ringkasan.usp` (isi = data kontrak, jurnal ringkas tanpa data per anggota); nama `KDMP_USP_data_<dari>_<sampai>.json`; tombol "Backup untuk dibagikan" |
| Restore | hanya backup Akuntansi dengan sumber yang cocok (unit hanya menerima sumber unitnya) | hanya backup POS | hanya backup USP, perlu sandi |
| Impor | bagian `ringkasan.*` dari berkas `kdmp-db` (atau `milik.dataKontrak` dari berkas lama), hanya di unit; idempoten per awalan `POS-`/`USP-` dan rentang tanggal | template dari backup Akuntansi (`milik.template.pos`) | template dari backup Akuntansi (`milik.template.usp`) |

Catatan:

- Template tidak lagi diekspor sebagai menu sendiri. Akuntansi memasukkannya ke Backup (`app/cadangan.js`: `templatAdmin`, `templatAktif`). Unit memuatnya lewat Impor dari aplikasi lain. POS juga masih bisa memuat berkas template langsung (`x.templat`).
- Impor di Akuntansi hanya membaca bagian `ringkasan.usp` / `ringkasan.pos` dari berkas `kdmp-db`, atau `milik.dataKontrak` dari berkas `kdmp-pertukaran` lama (masih diterima). Backup lengkap POS dan USP tidak bisa diimpor.
- Kolom `acuan` di berkas pertukaran POS dan USP hanya mencatat `{akuntansi: {rev, asal, waktu}}` (cap kapan acuan diambil), bukan salinan data.
- `rev` Akuntansi adalah detik pembuatan berkas (`storage/backup.js`). POS dan USP menambah `rev` setiap perubahan.
- **Serah di satu perangkat (PWA, satu origin):** tombol "Jurnalkan ke Akuntansi (perangkat ini)" di POS (`ui-pertukaran.js`, `x.serah`) dan USP (`app.js`, `serah`) menaruh data kontrak di IndexedDB bersama `kdmp-serah` (store `s`, kunci `pos` atau `usp`, nilai `{pos|usp, waktu}`, tanpa enkripsi karena data kontrak memang tanpa data per anggota), lalu membuka `kdmp-akuntansi.html`. Akuntansi (`app/impor-pos.js`, `app/impor-usp.js`) menampilkan spanduk di tab Data, memprosesnya lewat `proses()` yang sama dengan impor berkas, dan menghapus kunci itu setelah diterapkan. POS mencatat rentangnya di `S.kirim`. Hanya bekerja bila ketiga aplikasi dibuka dari origin http(s) yang sama; dari `file://` tombolnya tidak tampil. Uji: `kdmp-pos-sembako/alat/uji-serah.py`, `kdmp-usp/alat/uji-serah.py`. Peluncur PWA: `public/aplikasi.html`, `manifest.webmanifest`, `service-worker.js`; peran perangkat di localStorage `kdmp-profil`; uji `alat/uji-pwa.py`.
- **Template Akuntansi → POS di satu perangkat:** tombol "Kirim template ke POS (perangkat ini)" di Akuntansi (tab Data, unit Sembako) menaruh isi backup unit di `kdmp-serah`, kunci `backup` (`{isi, unit, waktu}`), lalu membuka POS. Tombol "Ambil template dari Akuntansi" di POS (Sinkron & Backup) memakai jalur impor yang sama dengan "Impor dari aplikasi lain" lalu menghapus kunci itu. Mode PWA dikenali lewat `display-mode: standalone` (atau `?pwa=1` untuk uji); di mode itu tombol berkas dilipat di bagian "Lanjutan".
- Paket unit `.kdmp.json` (`app/paket-unit.js`) hanya masih dibaca untuk Konsolidasi. Tidak ada tombol untuk mengekspornya.
- Dirancang tetapi **belum terkode**: penyatuan transaksi dua salinan berdasar id (`gabungTransaksi`), penanda konflik nomor anggota (`konflikAnggota`), dan ringkasan sebelum terima (`ringkas`). Ketiganya ada di `core/pertukaran.js` dan diuji, tetapi tidak dipanggil dari tampilan.

## 4. Arah pengembangan: satu database, pertukaran lewat backup

Keputusan pemilik (9 Des 2026): pengembangan berikutnya berdasarkan database, dengan satu database yang dipakai semua aplikasi dan backup sebagai cara bertukar data. Aplikasi belum dipakai dan seluruhnya dalam kendali pengembang, jadi bentuk data boleh berubah.

Yang belum diputuskan dan tidak boleh dikodekan diam-diam:

- **Wujud database: sudah diputuskan** (9 Des 2026): pertukaran lewat unggah dan unduh backup sebagai inti; Google Drive dengan GAS ditambahkan sebagai fitur setelah diuji. Rancangannya di [rancangan-database.md](rancangan-database.md) bagian 8.
- **Pembagian bagian.** Usulan di tabel berikut berasal dari tabel bagian 2 dan baru usulan.
- **Pemilik tunggal untuk data yang sekarang ganda**: master barang dan stok FIFO (POS dan Akuntansi), anggota (USP dan POS).
- **Akses data per anggota.** Keputusan pengurus Des 2026 tidak membagikan data per anggota USP dalam berkas yang dibagikan. Satu database yang memuat anggota memerlukan batas akses per bagian.
- **Jurnal.** Apakah tetap disusun unit lalu diimpor idempoten, atau disusun Akuntansi dari transaksi. Apakah pratinjau dan titik pulih tetap dipertahankan.
- **Sandi.** Satu sandi untuk semua atau per bagian. POS saat ini tanpa sandi, dan USP belum punya peran terpisah.

Usulan bagian (berlaku bila database digabung):

| Bagian | Pemilik tulis | Pembaca |
| --- | --- | --- |
| Acuan koperasi dan unit | Akuntansi | USP, POS |
| COA, pemetaan, komponen arus kas, periode | Akuntansi | USP, POS |
| Anggota | USP | POS, Akuntansi (bila SHU dikerjakan) |
| Simpan pinjam | USP | Akuntansi (jurnal ringkas saja) |
| Barang, pelanggan, pemasok, transaksi dagang, stok | POS | Akuntansi |
| Jurnal dan buku besar per unit | Akuntansi | USP, POS (baca saja) |
| Aset tetap | Akuntansi | |
| Pengguna dan sandi | tiap aplikasi | |
| Catatan posting dan impor | Akuntansi | |

SHU per anggota belum ada di kode (lihat keputusan terbuka di `CLAUDE.md`). Bila dikerjakan, ia memerlukan bagian baru yang dibaca dari data anggota, simpanan, dan transaksi POS.
