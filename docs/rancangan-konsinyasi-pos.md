# Rancangan konsinyasi (titip jual) di POS Sembako (usulan)

Status: **sudah diimplementasikan** (mesin, layar Konsinyasi di POS, kontrak versi 2, uji). Belum ada: ubah/hapus penitip di UI dan uji di perangkat nyata. Keputusan pemilik (20 Des 2026) ditandai **Keputusan**; hal lain yang belum dipastikan ditandai **ASUMSI** atau tercatat di bagian "Masih terbuka".

## Keputusan

1. **Barang titipan tidak masuk jurnal saat diterima.** Jurnal baru muncul ketika barang terjual. Retur barang tidak laku ke penitip juga tanpa jurnal.
2. **Pendapatan = komisi saja** (bukan penjualan penuh).
3. **Komisi per barang**: tiap barang titipan punya *harga setor* tetap; komisi = (harga jual − harga setor) × jumlah.
4. **Penitip dibayar pada waktu yang tidak tentu**: pembayaran adalah transaksi sendiri, kapan saja, boleh sebagian, per penitip.
5. Kode akun mengikuti usulan di bawah.

## Akun

| Kode | Nama | Saldo normal | Status |
| --- | --- | --- | --- |
| 4.1.1.02 | Pendapatan Komisi Konsinyasi | Kredit | sudah ada di COA |
| 2.1.3.06 | Utang kepada Penitip (Konsinyasi) | Kredit | **baru, usulan**. Kode 2.1.3.06 ada di daftar kode COA lama (`coa-legacy.js`, `kodeLama`) tetapi tidak di COA sekarang dan tidak punya nama; periksa `migrasiKode` agar tidak bentrok sebelum dipakai (ASUMSI: aman) |

Kas dan bank memakai akun yang sudah ada. Persediaan (1.1.4.x) **tidak disentuh** oleh barang titipan.

## Jurnal (dibuat POS, awalan No Bukti `POS-` seperti sekarang)

Contoh: harga jual 100, harga setor 80, jumlah 1.

| Peristiwa | Debit | Kredit |
| --- | --- | --- |
| Terima titipan | (tidak ada jurnal) | |
| Jual barang titipan, tunai | Kas 100 | Utang kepada Penitip 80; Pendapatan Komisi 20 |
| Jual barang titipan, bank | Bank 100 | sama |
| Retur penjualan titipan (pembeli mengembalikan) | Utang kepada Penitip 80; Pendapatan Komisi 20 | Kas atau Bank 100 |
| Retur barang tak laku ke penitip | (tidak ada jurnal) | |
| Bayar penitip | Utang kepada Penitip | Kas atau Bank |
| Opname titipan: selisih kurang (hilang atau rusak), ditanggung koperasi | Selisih Opname Kurang (6.1.9.12), nilai = harga setor × jumlah | Utang kepada Penitip |
| Opname titipan: selisih lebih | (tidak ada jurnal; stok titipan disesuaikan dan ditandai) | |

Penjualan kredit (piutang pelanggan) mengikuti aturan penjualan biasa: Piutang di debit, sisi kredit seperti di atas.

## Perubahan di POS

- **Master penitip**: nama, kontak (opsional).
- **Barang titipan**: tanda *titipan*, penitip, harga setor. Barang titipan **tidak ikut** hitungan FIFO, HPP, saldo persediaan, dan selisih opname di jurnal.
- **Transaksi baru** (buku pembantu, tanpa jurnal kecuali yang tertulis di atas):
  - `TITIP`: terima barang dari penitip (jumlah per barang). Hanya menambah stok titipan.
  - `RTITIP`: kembalikan barang tak laku ke penitip. Mengurangi stok titipan.
  - `BAYAR_TITIP`: bayar penitip (jumlah rupiah, tanggal bebas, kas atau bank). Jurnal: lihat tabel.
  - `JUAL` yang memuat barang titipan: jurnal komisi dan utang otomatis; harga setor diambil dari master pada saat transaksi dan **disimpan di baris transaksi** (agar perubahan harga setor kemudian tidak mengubah riwayat).
- **Laporan titipan**: per penitip, stok titipan di rak, penjualan titipan, komisi, saldo utang (jumlah terjual × setor, dikurangi pembayaran).
- **Opname titipan**: hitung fisik mencocokkan stok titipan per penitip. **Keputusan (20 Des 2026): selisih kurang ditanggung koperasi.** Selisih kurang menjadi beban (6.1.9.12, akun selisih opname yang sudah ada) dan menambah utang ke penitip sebesar harga setor × jumlah; selisih lebih hanya menyesuaikan stok titipan (tanpa jurnal) dan ditandai untuk diperiksa.
- Validasi: harga jual di bawah harga setor ditolak (komisi negatif), kecuali ada izin yang diputuskan pengurus (ASUMSI: ditolak).

## Perubahan kontrak POS ke KDMP Akuntansi (v1.1 menjadi v1.2, usulan)

- Template: `pemetaan` bertambah `utangPenitip: '2.1.3.06'` dan `komisi: '4.1.1.02'`; `coa` template memuat keduanya (2.1.3.x sudah ikut `dipakai`, 4.1.1.02 masuk lewat `wajib`). `saldoReferensi` memuat saldo 2.1.3.06 bila ada.
- Data POS: baris jurnal komisi dan utang masuk `jurnal` seperti biasa (checksum dan keseimbangan tidak berubah). Mutasi stok **tidak memuat** barang titipan.
- Validasi di Akuntansi: akun 2.1.3.06 dan 4.1.1.02 harus ada di COA unit; bila tidak, galat jelas.
- Saldo 2.1.3.06 di Buku Besar wajib sama dengan saldo utang penitip menurut POS (pemeriksaan kecocokan seperti saldo kas dan persediaan).
- **Keputusan (20 Des 2026): naik versi.** Aplikasi belum dipakai, jadi tidak ada berkas atau perangkat lama yang perlu dijaga. `VERSI` kontrak POS dinaikkan (template dan data); Akuntansi menerima versi baru saja dan menolak versi lama dengan pesan jelas. Tidak ada bidang opsional atau penanda fitur.

## Uji

- `uji-mesin.js` (POS): jual titipan, retur pembeli, bayar sebagian, bayar lunas, harga setor berubah kemudian, harga jual di bawah setor, saldo utang per penitip, FIFO barang biasa tidak terpengaruh.
- `uji-pos-kontrak.js` (Akuntansi): impor jurnal komisi, kecocokan saldo 2.1.3.06, idempoten.
- Uji end-to-end serah POS ke Akuntansi diperluas dengan satu penjualan titipan.

## Masih terbuka

- Saldo awal utang tiap penitip saat mulai memakai fitur (dari Buku Besar hanya total): diisi manual di POS per penitip dan harus cocok dengan total di template.
- Komponen arus kas untuk bayar penitip (ASUMSI: sama dengan pembayaran utang usaha; cek daftar komponen).
- Penitip yang juga anggota atau pemasok yang sama dengan Utang Usaha biasa: dipisah (ASUMSI).
