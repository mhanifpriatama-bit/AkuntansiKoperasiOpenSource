# Alur penggunaan KDMP Akuntansi

1. Bendahara memasang aplikasi, lalu mengisi data yang diperlukan.
2. Bendahara memasang aplikasi di perangkat petugas pembuku USP dan di perangkat petugas pembuku Unit Sembako. Lewati bila perangkat dipakai bersama (misalnya komputer kantor yang dipakai bergantian).
3. Setiap kali Bendahara mengubah data acuan (identitas, logo, akun), Bendahara mengirim berkas `kdmp_akuntansi.ddmmyy.json` ke pembuku untuk diimpor lewat dialog setelah login. Lewati bila perangkat sama.
4. Bendahara dan pembuku wajib backup rutin, di perangkat dan di Google Drive kantor.
5. Kata sandi wajib dirahasiakan, ditulis di kertas, dan disimpan dengan aman.
6. Bendahara dapat meminta data kapan saja untuk melihat kondisi keuangan.

Cara pasang: salin berkas HTML ke penyimpanan perangkat. Cara menjalankan: buka dengan browser (Chrome, Firefox, Edge, dan sebagainya). Pakai satu browser terus, karena data tersimpan di browser. Bila ganti browser, restore dari backup terakhir.

Catatan teknis: unit hanya mengimpor data acuan dari berkas Admin (lihat `docs/rancangan-pertukaran-data.md`); data transaksi unit tidak ditimpa.
