# Aplikasi USP (simpan pinjam)

Baca `/CLAUDE.md` (akar) dan `/docs/rancangan-usp.md`, `/docs/kontrak-usp.md` lebih dulu.

## Peta modul (`src/`)

| Berkas | Isi | Boleh menyentuh DOM/IndexedDB? |
| --- | --- | --- |
| `inti.js` | Hitungan murni: `jadwal`, `alokasi`, `ringkasPinjaman`, `hitungDenda`, `saldoSimpanan`, `bangunDataUsp` (jurnal, kontrol, checksum), `checksum`, konstanta `KOM` | Tidak |
| `layanan.js` | Aturan transaksi di atas data: `tambahAnggota`, `setor`, `tarik`, `ajukan`, `putuskan`, `cairkan`, `angsur`, `adm`, `setorBank`, `tutupKas`, `balik`, `ekspor`, dst. Parameter: provisiPersen, crkPersen, sukuBawaan, denda | Tidak |
| `impor.js` | Pembaca .xlsx dan impor saldo awal: `uraiKartu`, `rencanaKartu`, `terapkanKartu`, `batalkanKartu`, `terapkanBerjangka`. Jadwal pinjaman saldo awal hanya perkiraan sisa pokok | Tidak |
| `pertukaran.js` | Format berkas Backup/Restore/Impor; salinan identik dengan POS dan KDMP Akuntansi | Tidak |
| `simpan.js` | IndexedDB + enkripsi AES-GCM | Ya |
| `app.js`, `app.html` | Tampilan dan alur layar | Ya |

Urutan kerja: ubah `inti.js`/`layanan.js` + uji dulu, baru tampilan.

## Perintah

```bash
python3 build.py            # atau: node build.js (hasil identik) -> dist/kdmp-usp.html
node alat/uji-inti.js && node alat/uji-layanan.js && node alat/uji-impor.js && node alat/uji-pertukaran.js     # wajib lolos
python3 alat/asap.py && node alat/uji-silang.js       # uji browser + validasi silang (Chrome, playwright)
```

## Aturan khusus

- Kontrak ke KDMP Akuntansi: bila jurnal/kontrol berubah, ubah juga `usp-kontrak.js` di folder akuntansi modular, contoh `usp-data-contoh.json` (checksum dihitung ulang), dan `docs/kontrak-usp.md`.
- Tidak ada penghapusan transaksi: gunakan `balik`. Tutup kas mengunci hari itu.
- Pencairan: penyusun ≠ penyetuju ≠ kasir penyerah. Satu kata sandi per basis data (peran terpisah belum ada).
- Nomor anggota manual, unik tanpa membedakan huruf besar kecil.
- Jangan mengubah parameter bawaan (provisi 1%, CRK 1%, suku 1,5%, denda kosong) tanpa putusan pengurus.
