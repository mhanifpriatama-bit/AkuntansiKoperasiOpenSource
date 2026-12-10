# Panduan perubahan kode (untuk sesi chat baru)

Tujuan: memulai perbaikan tanpa membaca seluruh kode. Urutan: `CLAUDE.md` akar → berkas ini → [peta-kode.md](peta-kode.md) (daftar modul, dibuat otomatis) → **hanya** berkas yang relevan. Berkas kode memakai baris panjang; baca dengan rentang baris atau cari nama fungsinya, jangan membuka utuh.

## Mau mengubah apa, buka apa

| Perubahan | Buka | Uji |
| --- | --- | --- |
| Rumus pinjaman, jadwal, denda, simpanan (USP) | `kdmp-usp/src/inti.js` | `uji-inti.js` |
| Aturan transaksi USP (setor, tarik, ajukan, cairkan, angsur, tutup kas, balik) | `kdmp-usp/src/layanan.js` | `uji-layanan.js` |
| Impor Excel / saldo awal USP | `kdmp-usp/src/impor.js` | `uji-impor.js` |
| Tampilan USP: menu, form, kartu minimize | `kdmp-usp/src/app.js` (tab `tabXxx()`, handler di objek `H`, aksi lewat `data-a`), CSS di `app.html` | `alat/asap.py` |
| Jurnal / FIFO / stok POS | `kdmp-pos-sembako/src/js/mesin.js` (**harus identik** dengan `akuntansi…/core/persediaan.js`) | `uji-mesin.js`, `uji-fifo.js` |
| Layar POS (kasir, pembelian, retur, master, backup) | `kdmp-pos-sembako/src/js/ui-*.js`; layar terdaftar di peta `R['Nama Tab']`, aksi di `A['kode']`. `ui-pertukaran.js` memuat Data Master, Riwayat, Sinkron & Backup | `uji-ui.js` |
| Daftar akun (COA) bawaan | `akuntansi…/src/js/config/coa.js` | `uji-asap.js` |
| Baris laporan unit / konsolidasi | `config/laporan-usp.js`, `laporan-sembako.js`, `laporan-konsolidasi.js` | `uji-asap.js` |
| Hitungan laporan, saldo, arus kas | `akuntansi…/core/{laporan,saldo,arus-kas,rumus}.js` | `uji-asap.js` |
| Kontrak data POS / USP → jurnal | `core/pos-kontrak.js`, `core/usp-kontrak.js`, sisi unit (`kontrak.js` POS, `inti.js` USP), contoh `alat/contoh/usp-data-contoh.json`, dokumen kontrak | `uji-pos-kontrak.js`, `uji-usp-kontrak.js`, `uji-inti.js`, `uji-ui.js` POS |
| Format berkas Backup / Restore / Impor | `pertukaran.js` (**tiga salinan identik**: akuntansi `core/`, POS `src/js/`, USP `src/`), lalu UI: akuntansi `app/pertukaran.js` + `app/cadangan.js` + `storage/backup.js`; POS `ui-pertukaran.js`; USP `tabPertukaran` di `app.js` | `uji-pertukaran.js` di ketiganya |
| Skema dan penggabungan database bersama (bagian, berkas `kdmp-db`, aturan impor) | `db-skema.js` dan `db-gabung.js` (**tiga salinan identik**: akuntansi `core/`, POS `src/js/`, USP `src/`); rancangan `docs/rancangan-database.md` | `uji-db.js` di ketiganya, `cek-kembar.cjs` |
| Tab / layar baru KDMP Akuntansi | `fitur/*.js` + daftarkan di `src/kerangka.html` | `uji-asap.js` |
| Sandi, enkripsi, penyimpanan | `security/`, `storage/`, USP `simpan.js`, POS `simpan.js` | uji aplikasi terkait |

## Pola yang dipakai

- **Logika murni dipisah dari tampilan.** UMD (`inti`, `layanan`, `mesin`, `pertukaran`, `*-kontrak`) bisa di-`require` di Node tanpa browser. Aturan baru: tulis di modul murni, uji di Node, baru sambungkan ke tampilan.
- **KDMP Akuntansi:** namespace `KDMP`; modul didaftarkan di `src/kerangka.html` (urutan = urutan muat). Aksi tombol: `KDMP.ui.aksi.daftar({ 'nama.aksi': fn })` dan di HTML `klik('nama.aksi')` / `ubah('nama.aksi')`. Tab: `KDMP.app.tab['Nama'] = { render }`.
- **POS:** namespace `POS`, state satu objek di IndexedDB, `U.s()` mengambil state, `simpan.jadwalkan` menyimpan, `U.render()` menggambar ulang.
- **USP:** `S` (state tampilan), `D()` (data), `H` (handler), `render` per tab, `pesan()` untuk toast, `simpan()` menambah `rev`.
- Setiap berkas `.js` diawali komentar kepala (tujuan, API, aturan penting). **Saat mengubah perilaku modul, perbarui komentar kepalanya**, lalu `node alat/peta-kode.cjs`.

## Jebakan yang pernah terjadi

- Argumen `url` dan `port` uji browser wajib; tanpa itu galat `find`/`undefined`.
- Hasil build (`index.html` di folder aplikasi, `dist/`) berubah saat build lokal; jangan ikut dikomit, CI membangunnya.
- Bentuk berkas yang diimpor: berkas `kdmp-db` dengan bagian `ringkasan.pos` / `ringkasan.usp` (atau berkas pertukaran lama dengan `milik.dataKontrak`), bukan berkas data mentah. Template berada di `milik.template.pos` / `.usp` pada backup KDMP Akuntansi.
- Backup POS harus memakai salinan state (`JSON.parse(JSON.stringify(S))`), bukan referensi hidup, kalau tidak checksum tidak cocok.
- Form di kartu USP yang diminimalkan tidak bisa diisi uji; buka kartunya dulu.
- Mengubah kontrak = ubah contoh, checksum, dokumen, dan uji di dua sisi sekaligus.
- Cabang bertumpuk: arahkan PR berikutnya ke `main` setelah PR di bawahnya digabung.

## Sebelum PR

```bash
node alat/peta-kode.cjs --cek    # peta kode mutakhir; bila usang jalankan tanpa --cek
```
lalu semua uji di `CLAUDE.md`.
