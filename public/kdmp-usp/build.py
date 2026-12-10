#!/usr/bin/env python3
"""Menyusun aplikasi USP dari modul di src/ menjadi satu berkas HTML offline.

Hasil:
  dist/kdmp-usp.html   satu berkas HTML mandiri (yang dibagikan ke pengguna)

Urutan modul (harus begini: inti dulu, tampilan terakhir):
  inti.js -> pertukaran.js -> db-skema.js -> db-gabung.js -> pratinjau.js -> layanan.js -> impor.js -> simpan.js -> app.js
Kerangka halaman ada di src/app.html; penanda <!--SKRIP--> diganti isi semua modul.
Hasilnya identik dengan `node build.js`.

Pemakaian:  python3 build.py
"""
import pathlib
import re
import sys

AKAR = pathlib.Path(__file__).resolve().parent
SRC = AKAR / 'src'
MODUL = ['inti.js', 'pertukaran.js', 'db-skema.js', 'db-gabung.js', 'pratinjau.js', 'layanan.js', 'impor.js', 'simpan.js', 'app.js']
PENANDA = '<!--SKRIP-->'


def baca(p):
    with open(p, encoding='utf-8', newline='') as f:
        return f.read()


def tulis(p, teks):
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(teks)


def main():
    hilang = [m for m in MODUL if not (SRC / m).is_file()]
    if hilang:
        sys.exit('Berkas modul tidak ditemukan: ' + ', '.join(hilang))
    kerangka = baca(SRC / 'app.html')
    if kerangka.count(PENANDA) != 1:
        sys.exit('src/app.html harus memuat tepat satu penanda ' + PENANDA)
    skrip = '\n;\n'.join(baca(SRC / m) for m in MODUL)
    # jangan sampai isi skrip menutup tag <script> lebih awal
    skrip = re.sub(r'</script', r'<\\/script', skrip, flags=re.IGNORECASE)
    hasil = kerangka.replace(PENANDA, skrip)
    tulis(AKAR / 'dist' / 'kdmp-usp.html', hasil)
    print('Selesai: dist/kdmp-usp.html (%d modul, %d KB)' % (len(MODUL), len(hasil.encode('utf-8')) // 1024))


if __name__ == '__main__':
    main()
