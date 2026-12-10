# KDMP POS Sembako

Aplikasi kasir untuk unit Sembako, satu berkas HTML offline (`dist/kdmp-pos-sembako.html`). Data disimpan di IndexedDB perangkat.
Terhubung ke KDMP Akuntansi lewat berkas pertukaran JSON (isi mengikuti kontrak v1.1): **template** (ikut di Backup KDMP Akuntansi, `milik.template.pos`) dan **data POS** (berkas `kdmp-db`, bagian `ringkasan.pos`). Peta data aplikasi ini: `docs/database.md`.

## Alur
1. KDMP Akuntansi (unit Sembako) › Data › *Backup (.json)* (pastikan metode biaya FIFO). Template POS ikut di backup itu.
2. POS › Sinkron & Backup › *Impor dari aplikasi lain* (atau *Impor template* untuk berkas template). Isi harga jual dan saldo awal piutang/utang per pihak di menu Data Master.
3. Catat transaksi: Kasir, Pembelian, Retur, Piutang & Utang, Opname, Kas.
4. POS › Sinkron & Backup › *Unduh data POS*, lalu KDMP Akuntansi (unit Sembako) › Data › *Restore - Impor* (pratinjau, titik pulih otomatis, idempoten).

## Tampilan dan barcode
- Halaman utama adalah **Kasir**. Ikon di samping judul langsung membuka halaman: **Penjualan** (Kasir; tombol Retur Penjualan di bawah), **Barang** (Pembelian; Retur Pembelian dan Stok & Opname di bawah), **Keuangan** dan **Pengaturan** (semua formulirnya dalam satu halaman).
- **Pembelian** berbentuk faktur dengan alur keyboard serupa (`src/js/ui-faktur.js`); tanggal bisa diubah, dan mengisi Jumlah menghitung harga satuan. Di luar nota dan faktur, tiap kartu formulir bisa dilipat menjadi baris judulnya. Barang atau pemasok yang belum terdaftar bisa ditambahkan langsung dari faktur.
- **Kasir** berbentuk nota dan dipakai dengan keyboard (`src/js/ui-kasir.js`): Enter lanjut, Esc mundur, PgUp/PgDn Qty, `25*` pengali. Tanggal nota mengikuti sistem. Transaksi tersimpan saat struk muncul.
- **Barcode** disimpan per barang (kolom Barcode di Data Master; hanya ada di POS, tidak dikirim ke KDMP Akuntansi). Di Kasir, scan memasukkan 1 barang per scan; di Pembelian, scan memilih barang.
- Pemindai fisik (USB/Bluetooth, mode keyboard) cukup diarahkan ke kolom Scan lalu Enter. Tombol **Kamera** muncul bila peramban mendukung `BarcodeDetector` (umumnya Chrome, dan butuh https atau localhost).

## Perilaku penting
- Stok dan HPP dihitung FIFO di POS (`src/js/mesin.js`), identik dengan hitungan KDMP Akuntansi. Transaksi yang membuat stok minus atau jurnal tak seimbang ditolak saat disimpan.
- Pelanggan menentukan komponen arus kas (anggota / non-anggota). Penjualan tanpa pelanggan = non-anggota. Kredit hanya untuk pelanggan terdaftar.
- No Bukti `POS-yyyymmdd-<JENIS>`; `BELI` dan `RBELI` per dokumen dengan akhiran `-nnn`. Retur pembelian mengurangi lapisan pembelian asal (`lot`).
- Template bulan berikutnya membuang transaksi sampai tanggal stok awal (sudah masuk KDMP Akuntansi) dan menggeser saldo awal piutang/utang tiap pihak ke tanggal itu. Retur sesudah tanggal itu atas transaksi yang dibuang menyimpan salinan ringkas transaksi asalnya, sehingga tetap terhitung.
- Transaksi baru bertanggal sampai posisi stok template ditolak; retur tidak boleh bertanggal sebelum transaksi asalnya.
- Sebelum template dipakai, POS memperingatkan bila posisi stoknya belum lewat atau total piutang/utang per pihak berbeda dari saldo referensi. Template yang lebih lama daripada saldo awal yang sudah digeser ditolak.
- Retur penjualan dipilih per barang dan harga jual, dinilai pada harga itu. Retur pembelian dipilih per barang.
- Saldo per pelanggan dan pemasok ikut berkurang oleh retur yang memotong piutang atau utang.
- Tab Sinkron & Backup memuat Backup, Restore, dan Impor berformat pertukaran (`src/js/pertukaran.js`, sama di tiga aplikasi; lihat `docs/rancangan-pertukaran-data.md`). Restore hanya dari backup POS sendiri; Impor mengambil template dari backup KDMP Akuntansi (ASUMSI: bagian `milik.template`). IndexedDB per perangkat: unduh backup secara rutin.

## Pengembangan
```
python3 build.py          # menyusun dist/kdmp-pos-sembako.html dan index.html (mode pengembangan)
node alat/uji-mesin.js    # mesin POS + lintas-validasi dengan modul KDMP Akuntansi (Node saja)
node alat/uji-ui.js file://$PWD/dist/kdmp-pos-sembako.html 9361   # alur UI di Chrome headless
```
Modul: `mesin.js` (FIFO, jurnal), `kontrak.js` (template, data, checksum), `simpan.js` (IndexedDB), `ui-*.js` (tab).
