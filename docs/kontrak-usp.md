# Kontrak USP ↔ KDMP Akuntansi (v1), ringkasan

> **Status cara pengiriman (dicek terhadap kode):** isi kontrak di bawah (bidang, jurnal, kontrol, checksum) masih berlaku. Cara membawanya sudah berubah: template tidak diekspor dari tombol sendiri melainkan ikut di Backup KDMP Akuntansi (`milik.template.usp`), dan berkas data USP dikirim sebagai berkas pertukaran (`milik.dataKontrak`) lewat tombol "Backup untuk dibagikan" di tab Pertukaran USP. Di KDMP Akuntansi, impor dilakukan di unit USP lewat tab Data › Restore - Impor. Nama berkas dan tombol bertuliskan "Ekspor template USP" atau "Impor data USP" di bawah adalah istilah lama. Lihat catatan tahap 5 di akhir dan [database.md](database.md).

Dua berkas JSON, tanpa server. Pola mengikuti kontrak POS v1.1; bedanya jenis transaksi, akun, dan tidak ada stok. Rincian per anggota (saldo simpanan, kartu pinjaman, jadwal) dipegang aplikasi USP; KDMP Akuntansi hanya menerima jurnal harian ringkas per jenis transaksi dengan saldo per akun sebagai pemeriksa.

Kode: `public/kdmp-akuntansi-unit-baru-modular/src/js/core/usp-kontrak.js` (murni, diuji di Node), `src/js/app/impor-usp.js` (alur tampilan), sisi USP `public/kdmp-usp/src/inti.js` (`bangunDataUsp`). Uji: `alat/uji-usp-kontrak.js` dan `public/kdmp-usp/alat/uji-inti.js`, keduanya memakai contoh `alat/contoh/usp-data-contoh.json`.

## Keputusan dasar

- Jasa pinjaman diakui saat kas diterima (dasar kas); belum ada akun piutang jasa.
- Jasa pinjaman (flat/menurun) dihitung di USP; kontrak hanya membawa hasil.
- KDMP Akuntansi dipakai sebagai aplikasi baru setelah tutup buku: saldo awal diisi lebih dulu, tanpa migrasi riwayat.
- Cakupan v1: setoran dan penarikan simpanan, pencairan per orang dengan potongan provisi dan Dana CRK 1%, angsuran pokok+jasa (termasuk denda dan pelunasan dipercepat), administrasi, setoran kas ke bank. Satu slip boleh dibayar satu orang untuk beberapa anggota; di kontrak tetap baris harian ringkas.
- Di luar v1: biaya operasional dan pembayaran ke Dinas (jurnal manual), pembagian SHU, rekening koran dengan gerai Sembako, hapus buku pinjaman, PPN, banyak cabang, sinkronisasi online, tanda tangan HMAC.

## Berkas template (KDMP Akuntansi → USP)

Nama: `KDMP_USP_TEMPLATE_<unit>_<yyyy-mm-dd>.json`. Kini dibuat di dalam Backup KDMP Akuntansi (`app/cadangan.js`), bukan berkas terpisah; USP memuatnya lewat tab Pertukaran › Impor dari aplikasi lain.

Bidang: `app` (`kdmp-usp-template`), `versi` (1), `idTemplat` (UUID, dikirim balik di tiap data USP), `dibuat`, `unit` (`USP`), `koperasi`, `periode {tahun,bulan}`, `dasarJasa` (`KAS`), `posisiSaldo`, `coa` (`[[kode,nama,saldoNormal]]`), `komponenArusKas`, `saldoReferensi {kode: nilai}`, `pemetaan {peran: kode}`.

- USP menolak berkas dengan `app`/`versi` tak dikenal. Template lebih baru menggantikan yang lama; bila COA berubah di KDMP Akuntansi, ekspor template baru.
- Saldo awal simpanan dan pinjaman per anggota diisi di USP; total tiap akun harus sama dengan `saldoReferensi` (simpanan pokok, wajib, sukarela, dan Kredit Anggota).
- Saldo kas tunai di USP = `saldoReferensi` kas pada `posisiSaldo` ditambah transaksi tunai sesudah tanggal itu (tanggal sebelumnya dihitung mundur). Transaksi sampai `posisiSaldo` sudah dianggap masuk Buku Besar, jadi impor data bulan lalu dulu, baru ekspor template baru.
- USP menolak transaksi baru (termasuk pembalik) bertanggal sampai `posisiSaldo`; tutup kas tetap boleh. Sebelum memuat template, USP memperingatkan bila `posisiSaldo` belum lewat atau ada transaksi sampai tanggal itu yang belum ada di berkas data mana pun.

## Berkas data (USP → KDMP Akuntansi)

Nama: `KDMP_USP_DATA_<unit>_<dari>_<sampai>.json`. Rupiah bilangan bulat. Tidak ada `mutasiStok`/`barangBaru`.

Bidang: `app` (`kdmp-usp-data`), `versi` (1), `idBatch` (UUID), `idTemplat`, `unit`, `dibuat`, `periode {dari,sampai}`, `jurnal [{d,no,ak,db,kr,ket,kom}]`, `kontrol`.

Baris jurnal: `d` tanggal ISO; `no` No Bukti berawalan `USP-`; `ak` kode akun diikuti nama (impor memakai kodenya saja); `db`/`kr` bilangan bulat ≥ 0, hanya satu yang terisi; `kom` komponen arus kas hanya pada baris kas/bank (1.1.1.*), dihilangkan bila kosong, **wajib pada setiap baris kas/bank kecuali pemindahan antar-kas (`SETOR`)**.

Pemetaan otomatis di KDMP Akuntansi hanya mengenal akun lawan persediaan, utang usaha, beban, dsb.; akun lawan Kredit Anggota (1.1.2.06) dan simpanan (2.1.1.*) tidak dipetakan, sehingga kas keluar tanpa `kom` akan muncul sebagai selisih di Laporan Arus Kas. Karena itu USP mengisi `kom` sendiri.

## Peran akun

| Peran | Akun bawaan |
| --- | --- |
| kasTunai | 1.1.1.01 Kas Tunai |
| bank | 1.1.1.02 Kas di Bank BRI |
| kredit | 1.1.2.06 Kredit Anggota |
| simpananPokok | 3.1.1.01 |
| simpananWajib | 3.1.2.01 |
| simpananSukarela | 2.1.1.03 Utang Simpanan Sukarela |
| jasaPinjaman | 4.1.3.02 Pendapatan Jasa Pinjaman |
| provisi | 4.1.3.05 Pendapatan Administrasi |
| denda | 9.1.3.01 Pendapatan Denda |
| crk | 1.1.3.05 Dana CRK (**ASUMSI**: pengurang piutang; sifat akuntansi belum dijawab bendahara) |
| simapan | 2.1.1.05 (**ASUMSI**: 2% tidak wajib, parameter default mati) |

## Jenis transaksi dan jurnal

Satu No Bukti = satu jurnal seimbang: `USP-yyyymmdd-<JENIS>` (akhiran `-nnn` bila ada lebih dari satu dokumen sehari).

| Kode | Arti | Debit | Kredit | `kom` pada baris kas |
| --- | --- | --- | --- | --- |
| `SIMPAN` | Setoran simpanan | Kas/bank | Simpanan pokok/wajib/sukarela/Simapan per jenis | Masuk: Simpanan Anggota |
| `TARIK` | Penarikan simpanan | Simpanan sukarela, Simapan | Kas/bank | Keluar: Simpanan Anggota |
| `CAIR` | Pencairan pinjaman | Kredit Anggota (jumlah bruto) | Kas/bank (neto setelah provisi dan CRK); Pendapatan Administrasi; Dana CRK (1% pokok) | Keluar: Penerimaan Kas dari Pelayanan kepada Anggota (mengurangi) |
| `ANGSUR` | Angsuran pokok, jasa, denda | Kas/bank | Kredit Anggota (pokok); Pendapatan Jasa Pinjaman; Pendapatan Denda | Masuk: Penerimaan Kas dari Pelayanan kepada Anggota (pokok+jasa); Penerimaan Pendapatan Lain-lain (denda) |
| `ADMIN` | Biaya administrasi dari anggota | Kas/bank | Pendapatan Administrasi | Masuk: Penerimaan Pendapatan Lain-lain |
| `SETOR` | Setoran kas ke bank | Bank | Kas Tunai | Tidak ada |

Catatan arus kas: karena penarikan dan pencairan memakai komponen penerimaan yang sama dengan lawannya, baris "Penerimaan Kas dari Pelayanan kepada Anggota" bisa bernilai negatif pada bulan dengan banyak pencairan. Bila perlu baris tersendiri, komponen baru di `config/arus-kas.js` (nomor baris laporan dan rumus seperti `E26+E18` tetap, jadi menambah baris harus menggeser semuanya).

Aturan bisnis yang tercermin di jurnal: provisi dipotong dari pencairan; Dana CRK 1% dipotong saat pencairan (Rp 50.000 per Rp 5.000.000 pada berkas manual); pembayaran angsuran dialokasikan denda → jasa → pokok, dari angsuran tertua yang belum lunas; jasa diakui saat dibayar.

## Validasi dan impor

Impor berjalan berurutan dan tidak mengubah data sebelum dikonfirmasi: baca berkas (`app`, `versi`) → cocokkan `unit` dan `idTemplat` → validasi → pratinjau (baris baru, diganti, dihapus; total debit/kredit per jenis; perbandingan saldo) → konfirmasi → titik pulih otomatis `Sebelum impor USP <idBatch>` → terapkan (hapus baris `USP-` dalam `periode`, tambahkan isi berkas) → catat batch di `data.imporUsp[idBatch]`.

**Galat (impor diblokir):** kode akun tak ada di COA; debit ≠ kredit pada satu No Bukti; tanggal di luar `periode` atau `no` tak berawalan `USP-`; `db`/`kr` negatif atau keduanya terisi; `kom` bukan komponen arus kas valid atau ada di baris non-kas; baris kas/bank tanpa `kom` (kecuali `SETOR`); jumlah baris, total, atau checksum tidak cocok.

**Peringatan (butuh konfirmasi):** `idTemplat` tak dikenal atau COA berubah sejak template; saldo akhir menurut USP berbeda dari Buku Besar; saldo akun kas/bank atau simpanan negatif setelah impor; rentang tumpang tindih dengan batch yang lebih baru.

**Sifat impor:** idempoten; jurnal manual aman (No Bukti tak berawalan `USP-` tak pernah disentuh); baris `USP-` yang diubah manual akan tertimpa saat impor ulang.

## Kontrol dan checksum

Objek `kontrol`: `jumlahJurnal`, `totalDebit`, `totalKredit`, `saldoAkhir {kode: nilai}` (kas/bank, Kredit Anggota, akun simpanan yang dipakai USP, pada `periode.sampai`), `checksum`.

`checksum` = SHA-256 (heksadesimal) atas `JSON.stringify([jurnal])`, tiap baris dengan urutan kunci `d, no, ak, db, kr, ket, kom`, kunci `kom` dihilangkan bila kosong. Checksum hanya mendeteksi kerusakan atau perubahan tak sengaja; bukan bukti siapa pembuat berkas (belum ada kunci rahasia bersama). Versi 2 bisa memakai HMAC.

`saldoAkhir` dibandingkan dengan Buku Besar pada `periode.sampai` setelah impor disimulasikan (toleransi Rp 1); selisih hanya peringatan karena Buku Besar memuat jurnal manual. Saldo per anggota tidak ikut dikirim: jumlah saldo seluruh anggota di USP harus sama dengan `saldoAkhir` akun itu (diperiksa USP sebelum ekspor).

USP menolak ekspor bila: ada kasir pada rentang itu belum tutup kas; ada No Bukti tak seimbang; saldo anggota tak cocok dengan `saldoAkhir`; ada `kom` yang tak dikenal template.

## Perubahan di KDMP Akuntansi (sudah dikerjakan)

`core/usp-kontrak.js` (bangunTemplat, validasiData, rencanaImpor, hitungChecksum), `app/impor-usp.js`, pembuatan template di Backup dan impor lewat Restore - Impor di tab Data, hanya untuk unit USP (`config/laporan-usp.js`), penanda baris `USP-` di tab Jurnal, `data.imporUsp` dan `data.templatUsp` ikut tersimpan terenkripsi dan masuk backup, modul didaftarkan di `src/kerangka.html`.

## Saldo awal dari Excel (ASUMSI, perlu putusan pengurus)

Tab Impor di USP memuat kartu anggota. Saldo awal tidak masuk jurnal dan tidak memengaruhi kas. ASUMSI: jadwal pinjaman saldo awal hanya sisa pokok yang dibagi rata sampai jatuh tempo; jasanya diketik kasir; rupiah pecahan bawaannya dibulatkan ke terdekat; anggota baru berstatus aktif. Selama belum ada transaksi atas anggota hasil impor, impor boleh dibatalkan; pembatalan menghapus saldo awal (pengecualian dari aturan tanpa penghapusan) dan tercatat di log audit. Ekspor belum memeriksa kecocokan jumlah saldo anggota dengan saldo template.

## Keputusan terbuka (ASUMSI)

Simapan 2%; sifat akuntansi Dana CRK (saldo Rp 73,9 juta terhadap kredit Rp 2,35 miliar perlu dicek sebelum dipilih); akun Ongkos Kantor (5.1.3) dan Jasa Dinas (5.4): masing-masing akun sendiri, kode dipilih saat migrasi; arti "efektif" (pokok tetap, jasa dari sisa pokok) perlu dikonfirmasi; denda nol sampai pengurus menetapkan. Pemetaan kode akun berkas manual ke COA aplikasi (Neraca Alokasi September 2026 dan kolom Catatan Kas) belum final; beberapa kode (mis. bank BPD, Dana CRK di kelompok modal, Ongkos Kantor, Jasa Dinas, kolom "TBH BRI", "Hutang Dinkop") perlu dicek bendahara sebelum migrasi saldo awal. Tabel lengkap ada di dokumen asli.


## Catatan tahap 5: pembungkus pertukaran

Berkas data USP untuk KDMP Akuntansi kini dikirim sebagai bagian `ringkasan.usp` dalam berkas `kdmp-db`: `{penanda:'kdmp-db', format:2, app, bagian:[{nama:'ringkasan.usp', rev, rentang, isi: <berkas data v1>, checksum}], ...}` (format lama `kdmp-pertukaran` dengan `milik.dataKontrak` masih diterima Akuntansi). Isi data kontrak, checksum, dan aturan impor tidak berubah. Template tidak lagi diekspor sendiri: USP mengambilnya dari backup KDMP Akuntansi (`milik.template.usp`). Berkas ini adalah varian "Backup untuk dibagikan" di tab Pertukaran USP (menggantikan tab Ekspor): hanya jurnal ringkas dan total kontrol, tanpa data per anggota, tidak terenkripsi, satu bulan penuh sesuai template, dan hanya bisa dibuat bila semua hari bertransaksi sudah tutup kas.
