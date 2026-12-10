/*
 * Pratinjau jurnal sebelum berkas dibuat (POS dan USP): tabel yang cukup lengkap untuk dicek, dicocokkan dengan buku kas,
 * dan diketik manual di KDMP Akuntansi bila perlu. Logika murni tanpa DOM, bisa diuji di Node.
 * Modul ini sama di POS dan USP; bila diubah, ubah keduanya (dicek alat/cek-kembar.cjs).
 *
 *   JURNAL, MUTASI, BARANG   definisi kolom [kunci, judul, rata]; rata 'n' = angka (rata kanan)
 *   total(jurnal)            -> {baris, debit, kredit, seimbang}
 *   perHari(jurnal)          -> [{d, baris, debit, kredit}] urut tanggal
 *   html(baris, kolom, opsi) -> tabel HTML (semua nilai di-escape); opsi.kelompok = kunci untuk garis pemisah antar kelompok (mis. 'no')
 *   tsv(baris, kolom)        -> teks tab-delimited untuk ditempel ke Excel (dengan judul kolom)
 *   csv(baris, kolom)        -> teks CSV pemisah titik koma, tanpa BOM (pemanggil menambah BOM bila mengunduh)
 *   rp(n)                    -> angka berformat id-ID
 */
(function (root, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else root.PRA = buat();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const JURNAL = [['d', 'Tanggal'], ['no', 'No bukti'], ['ak', 'Akun'], ['db', 'Debit', 'n'], ['kr', 'Kredit', 'n'], ['kom', 'Komponen kas'], ['ket', 'Keterangan']];
  const MUTASI = [['d', 'Tanggal'], ['no', 'No bukti'], ['k', 'Kode barang'], ['j', 'Jenis'], ['q', 'Jumlah', 'n'], ['h', 'Harga satuan', 'n'], ['nilai', 'Nilai', 'n'], ['lot', 'Lot'], ['ket', 'Keterangan']];
  const BARANG = [['k', 'Kode'], ['n', 'Nama'], ['akun', 'Akun persediaan']];

  const rp = (n) => (typeof n === 'number' && isFinite(n) ? n.toLocaleString('id-ID') : n == null ? '' : String(n));
  const teks = (x) => (x == null ? '' : String(x));
  const esc = (x) => teks(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function total(jurnal) {
    let debit = 0,
      kredit = 0;
    (jurnal || []).forEach((r) => {
      debit += +r.db || 0;
      kredit += +r.kr || 0;
    });
    return { baris: (jurnal || []).length, debit, kredit, seimbang: Math.round(debit * 100) === Math.round(kredit * 100) };
  }

  function perHari(jurnal) {
    const peta = {};
    (jurnal || []).forEach((r) => {
      const x = (peta[r.d] = peta[r.d] || { d: r.d, baris: 0, debit: 0, kredit: 0 });
      x.baris++;
      x.debit += +r.db || 0;
      x.kredit += +r.kr || 0;
    });
    return Object.keys(peta).sort().map((d) => peta[d]);
  }

  function html(baris, kolom, opsi) {
    opsi = opsi || {};
    if (!baris || !baris.length) return '<p class=c>Tidak ada baris.</p>';
    let akhir;
    const kepala = kolom.map((c) => '<th' + (c[2] === 'n' ? ' class=n' : '') + '>' + esc(c[1]) + '</th>').join('');
    const isi = baris
      .map((r) => {
        const kel = opsi.kelompok ? teks(r[opsi.kelompok]) : '';
        const ganti = opsi.kelompok && akhir !== undefined && kel !== akhir;
        akhir = kel;
        return (
          '<tr' + (ganti ? ' class=kel' : '') + '>' +
          kolom.map((c) => '<td' + (c[2] === 'n' ? ' class=n' : '') + '>' + esc(c[2] === 'n' ? rp(r[c[0]]) : r[c[0]]) + '</td>').join('') +
          '</tr>'
        );
      })
      .join('');
    return '<div style="overflow-x:auto"><table class=pra><tr>' + kepala + '</tr>' + isi + '</table></div>';
  }

  const bersih = (x) => teks(x).replace(/[\t\r\n]+/g, ' ');
  function tsv(baris, kolom) {
    const h = kolom.map((c) => c[1]).join('\t');
    return [h].concat((baris || []).map((r) => kolom.map((c) => bersih(r[c[0]])).join('\t'))).join('\n') + '\n';
  }
  function csv(baris, kolom) {
    const sel = (x) => {
      const s = teks(x).replace(/[\r\n]+/g, ' ');
      // sel yang diawali = + - @ dianggap rumus oleh Excel: awali apostrof agar dibaca sebagai teks
      const aman = /^[=+@]/.test(s) || /^-[^0-9]/.test(s) ? "'" + s : s;
      return /[;"]/.test(aman) ? '"' + aman.replace(/"/g, '""') + '"' : aman;
    };
    const h = kolom.map((c) => sel(c[1])).join(';');
    return [h].concat((baris || []).map((r) => kolom.map((c) => sel(r[c[0]])).join(';'))).join('\r\n') + '\r\n';
  }

  return { JURNAL, MUTASI, BARANG, rp, total, perHari, html, tsv, csv };
});
