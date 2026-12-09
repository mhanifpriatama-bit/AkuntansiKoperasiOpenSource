# Dokumen proyek

Dokumen panduan dan rancangan untuk tiga aplikasi KDMP. Untuk perintah, peta folder, dan konvensi kerja baca `CLAUDE.md` di akar repo lebih dulu.

| Dokumen | Isi |
| --- | --- |
| [panduan-penggunaan.md](panduan-penggunaan.md) | Cara memakai ketiga aplikasi, untuk petugas lapangan; ganti template bulan baru |
| [fungsi-aplikasi.md](fungsi-aplikasi.md) | Fungsi KDMP Akuntansi, POS Sembako, dan USP; alur data antar-aplikasi |
| [kontrak-usp.md](kontrak-usp.md) | Kontrak berkas JSON USP ↔ KDMP Akuntansi (template, data, pemetaan jurnal, validasi, impor) |
| [rancangan-usp.md](rancangan-usp.md) | Rancangan aplikasi USP: peran, aturan, model data, hitungan pinjaman, keamanan |
| [panduan-perubahan.md](panduan-perubahan.md) | **Mulai di sini untuk perbaikan**: mau ubah apa, buka apa, pola kode, jebakan |
| [format-laporan.md](format-laporan.md) | Format baris spesifikasi laporan (`config/laporan-*.js`) |
| [peta-kode.md](peta-kode.md) | Daftar semua modul (tujuan, API, aksi); dibuat otomatis oleh `node alat/peta-kode.cjs` |
| [database.md](database.md) | **Peta database dari kode**: data yang disimpan tiap aplikasi, pemilik tulis dan baca, cara data berpindah, dan arah satu database |
| [rancangan-database.md](rancangan-database.md) | **Usulan** satu skema database bersama: bagian, pemilik tulis, kerahasiaan, format berkas `kdmp-db`, aturan penggabungan, migrasi, dan keputusan terbuka |
| [rancangan-pertukaran-data.md](rancangan-pertukaran-data.md) | Rancangan satu format berkas (backup, restore, impor); sebagian sudah terkode, lihat bagian status di dalamnya |
| [../public/kdmp-akuntansi-unit-baru-modular/Spesifikasi Kontrak POS Sembako – KDMP Akuntansi (v1.1).md](../public/kdmp-akuntansi-unit-baru-modular/) | Kontrak POS (v1.1) |

Dokumen USP di sini adalah ringkasan dari dokumen asli (Claude Docs, Nov 2026). Urutan kebenaran: **kode yang berjalan, lalu ujinya, lalu komentar kepala berkas, lalu dokumen**. Bila dokumen dan kode berbeda, kode yang berlaku dan dokumen perlu diperbaiki. Kode hanya menunjukkan apa yang sudah ada; niat dan keputusan pengurus hanya ada di dokumen dan harus ditandai sebagai keputusan, usulan, atau ASUMSI. Contoh JSON lengkap ada di `public/kdmp-akuntansi-unit-baru-modular/alat/contoh/usp-data-contoh.json`.

Hal yang ditandai **ASUMSI** belum dikonfirmasi bendahara/pengurus. Daftarnya ada di `CLAUDE.md`.
