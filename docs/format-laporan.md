# Format spesifikasi laporan

Dipakai `config/laporan-*.js` dan dihitung oleh `core/laporan.js` (KDMP Akuntansi). Tiap laporan adalah daftar baris; elemen pertama adalah tipe. LPK = Laporan Posisi Keuangan, LR = Laba Rugi.

| Baris | Arti |
| --- | --- |
| `["H", level, uraian]` | Judul bagian |
| `["B"]` | Awal blok; tidak menghasilkan baris |
| `["A", kode, uraian]` | Nilai satu akun |
| `["O", uraian, [awalan], [kecuali], kunci, flag]` | Jumlah akun lain berawalan tertentu. Bila `flag` tidak benar, akun `A` yang sudah tampil di blok ini dikurangkan. Akun di `kecuali` selalu dikurangkan |
| `["S", kunci, uraian]` | Subtotal baris sejak `B` terakhir |
| `["T", kunci, uraian, "[a]+[b]-[c]"]` | Rumus dari kunci lain (hanya `+` dan `-`) |
| `["L", kunci, uraian, kunciLaba]` | Nilai dari Laba Rugi, mis. laba berjalan |

Rumus hanya bisa memakai kunci dari baris yang sudah dihitung di atasnya.

Pada konsolidasi, `perluasSpesifikasi` menambahkan baris per akun untuk akun bersaldo yang tercakup baris `O` tetapi belum tercantum.
