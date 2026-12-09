/*
 * Identitas baris jurnal: id, sumber, batch. Logika murni tanpa DOM.
 *
 *   idUnik(c)                 UUID v4 (crypto.randomUUID; cadangan getRandomValues)
 *   sumberDari(no)            'pos' (awalan POS-), 'usp' (awalan USP-), 'penyusutan' (awalan DEP-), selain itu 'manual'
 *   idImpor(sumber, no, n)    id deterministik baris impor: '<sumber>:<no>#<n>' (n = urutan baris dalam no bukti, mulai 1)
 *   tandaiImpor(rows, sumber, batch)   memberi id/sumber/batch pada baris hasil impor (urut per no); mengubah rows di tempat
 *   lengkapi(rows)            memberi id/sumber pada baris lama yang belum punya (lazy saat dimuat); mengembalikan jumlah yang diubah
 *
 * Checksum kontrak POS/USP hanya mencakup d,no,ak,db,kr,ket,kom, sehingga id/sumber/batch tidak mengubahnya.
 */
(function (KDMP) {
  'use strict';
  function idUnik(c) {
    c = c || globalThis.crypto;
    if (c && c.randomUUID) return c.randomUUID();
    const b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
  }
  function sumberDari(no) {
    const s = String(no || '');
    if (s.startsWith('POS-')) return 'pos';
    if (s.startsWith('USP-')) return 'usp';
    if (s.startsWith('DEP-')) return 'penyusutan';
    return 'manual';
  }
  const idImpor = (sumber, no, n) => sumber + ':' + no + '#' + n;
  function tandaiImpor(rows, sumber, batch) {
    const hitung = {};
    rows.forEach((r) => {
      const n = (hitung[r.no] = (hitung[r.no] || 0) + 1);
      r.id = idImpor(sumber, r.no, n);
      r.sumber = sumber;
      if (batch) r.batch = batch;
    });
    return rows;
  }
  function lengkapi(rows) {
    let u = 0;
    const hitung = {};
    (rows || []).forEach((r) => {
      const s = sumberDari(r.no);
      const n = (hitung[r.no] = (hitung[r.no] || 0) + 1);
      let ubah = false;
      if (!r.sumber) (r.sumber = s), (ubah = true);
      if (!r.id) (r.id = s === 'pos' || s === 'usp' ? idImpor(s, r.no, n) : idUnik()), (ubah = true);
      if (ubah) u++;
    });
    return u;
  }
  KDMP.core.jurnalId = { idUnik, sumberDari, idImpor, tandaiImpor, lengkapi };
})(window.KDMP);
