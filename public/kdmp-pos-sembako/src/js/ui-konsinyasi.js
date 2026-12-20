/*
 * Halaman Konsinyasi (barang titipan): penitip, barang titipan, terima dan kembalikan titipan, bayar penitip.
 * Logika jurnal ada di mesin.js (TITIP, RTITIP, BAYAR_TITIP; JUAL/RJUAL/OPNAME barang titipan). Rancangan: docs/rancangan-konsinyasi-pos.md.
 */
(function (POS) {
  'use strict';
  const { A, F, R, u: U } = POS;
  const { esc, rp, qty } = U;
  const simpan = () => POS.simpan.jadwalkan(U.s());
  const f = () =>
    (F.titip = F.titip || { nama: '', tgl: U.hariIni(), jenis: 'TITIP', penitip: '', barang: '', q: 0, tglB: U.hariIni(), penitipB: '', jumlah: 0, dari: 'tunai',
      bk: '', bn: '', bpenitip: '', bsetor: 0, bharga: 0 });
  const penitipList = () => (U.s().penitip = U.s().penitip || []);

  R['Konsinyasi'] = () => {
    if (!U.s().tpl) return U.perlu();
    const S = U.s(),
      H = U.hasil(),
      x = f(),
      P = penitipList(),
      titipan = S.barang.map((b, i) => [b, i]).filter(([b]) => b.titipan);
    const pilihP = (nilai, jalur) =>
      `<select data-f="${jalur}" data-r="titip.segar">${U.opt(P.map((p) => [p.id, p.nama]), nilai, '— pilih penitip —')}</select>`;
    const barangDariPenitip = titipan.filter(([b]) => b.penitip === x.penitip);
    const totU = Object.values(H.utangPenitip).reduce((s, v) => s + v, 0);
    return `<h2>Konsinyasi (barang titipan)</h2>
<p class=c>Barang titipan milik penitip: tidak masuk persediaan dan tidak berjurnal saat diterima. Jurnal baru muncul saat terjual (utang kepada penitip sebesar harga setor, selebihnya komisi koperasi).</p>
<div class=card><h3>Penitip</h3><table><tr><th>Penitip</th><th class=n>Utang saat ini</th><th class=n>Komisi (terjual)</th><th></th></tr>
${P.map((p) => `<tr><td>${esc(p.nama)}</td><td class=n>${rp(H.utangPenitip[p.id] || 0)}</td><td class=n>${rp(H.komisiPenitip[p.id] || 0)}</td><td><button class=x data-a="titip.ganti" data-id="${esc(p.id)}">Ganti nama</button> <button class=x data-a="titip.hapusP" data-id="${esc(p.id)}">Hapus</button></td></tr>`).join('') || '<tr><td colspan=4 class=c>Belum ada penitip.</td></tr>'}
<tr><th>Total utang kepada penitip</th><th class=n>${rp(totU)}</th><th></th><th></th></tr></table>
<div class=bar><label>Nama penitip baru<input value="${esc(x.nama)}" data-f="titip.nama"></label><button class=x data-a="titip.tambahP">+ Penitip</button></div></div>
<div class=card><h3>Barang titipan</h3><table><tr><th>Kode</th><th>Nama</th><th>Penitip</th><th class=n>Harga setor</th><th class=n>Harga jual</th><th class=n>Stok</th></tr>
${titipan
  .map(
    ([b, i]) => `<tr><td>${esc(b.k)}</td><td>${esc(b.n)}</td><td>${esc((P.find((p) => p.id === b.penitip) || {}).nama || '-')}</td>
<td class=n><input class=n value="${b.setor || ''}" data-t=num data-f="m.b.${i}.setor" data-r="m.ubah"></td><td class=n><input class=n value="${b.harga || ''}" data-t=num data-f="m.b.${i}.harga" data-r="m.ubah"></td><td class=n>${qty(H.stokTitipan[b.k] || 0)}</td></tr>`,
  )
  .join('') || '<tr><td colspan=6 class=c>Belum ada barang titipan.</td></tr>'}</table>
<div class=bar><label>Kode<input class=s value="${esc(x.bk)}" data-f="titip.bk"></label><label>Nama<input value="${esc(x.bn)}" data-f="titip.bn"></label>
<label>Penitip${pilihP(x.bpenitip, 'titip.bpenitip')}</label><label>Harga setor<input class=n value="${x.bsetor || ''}" data-f="titip.bsetor" data-t=num></label>
<label>Harga jual<input class=n value="${x.bharga || ''}" data-f="titip.bharga" data-t=num></label><button class=p data-a="titip.tambahB">Tambah barang titipan</button></div>
<p class=c>Harga setor dikunci pada tiap penjualan (perubahan harga setor tidak mengubah penjualan yang sudah tercatat). Harga jual tidak boleh di bawah harga setor.</p></div>
<div class=card><h3>Terima atau kembalikan titipan</h3><div class=bar><label>Tanggal<input type=date value="${x.tgl}" data-f="titip.tgl"></label>
<label>Jenis<select data-f="titip.jenis">${U.opt([['TITIP', 'Terima titipan'], ['RTITIP', 'Kembalikan ke penitip (tak laku)']], x.jenis)}</select></label>
<label>Penitip${pilihP(x.penitip, 'titip.penitip')}</label>
<label>Barang<select data-f="titip.barang">${U.opt(barangDariPenitip.map(([b]) => [b.k, b.k + ' ' + b.n + ' (stok ' + qty(H.stokTitipan[b.k] || 0) + ')']), x.barang, '— pilih barang —')}</select></label>
<label>Jumlah<input class=n value="${x.q || ''}" data-f="titip.q" data-t=num></label><button class=p data-a="titip.simpanT">Simpan</button></div>
<p class=c>Tanpa jurnal. Stok fisik titipan dicocokkan lewat opname di Stok &amp; Opname; selisih kurang ditanggung koperasi (beban dan menambah utang ke penitip).</p></div>
<div class=card><h3>Bayar penitip</h3><div class=bar><label>Tanggal<input type=date value="${x.tglB}" data-f="titip.tglB"></label>
<label>Penitip${pilihP(x.penitipB, 'titip.penitipB')}</label><label>Jumlah<input class=n value="${x.jumlah || ''}" data-f="titip.jumlah" data-t=num></label>
<label>Dari<select data-f="titip.dari">${U.opt([['tunai', 'Kas tunai'], ['bank', 'Bank']], x.dari)}</select></label><button class=p data-a="titip.bayar">Simpan pembayaran</button></div>
<p class=c>Pembayaran boleh kapan saja dan sebagian; tidak boleh melebihi utang kepada penitip.</p></div>`;
  };

  A['titip.segar'] = () => U.render();
  A['titip.tambahP'] = () => {
    const x = f(),
      nama = (x.nama || '').trim(),
      P = penitipList();
    if (!nama) return U.toast('Isi nama penitip.', true);
    if (P.some((p) => p.nama.trim().toLowerCase() === nama.toLowerCase())) return U.toast('Nama penitip sudah ada.', true);
    P.push({ id: POS.mesin.idUnik(), nama, saldoAwal: 0 });
    x.nama = '';
    simpan();
    U.render();
  };
  A['titip.ganti'] = (el) => {
    const P = penitipList(),
      p = P.find((q) => q.id === el.dataset.id);
    if (!p) return;
    const nama = (prompt('Nama baru untuk penitip ini:', p.nama) || '').trim();
    if (!nama || nama === p.nama) return;
    if (P.some((q) => q !== p && q.nama.trim().toLowerCase() === nama.toLowerCase())) return U.toast('Nama penitip sudah ada.', true);
    p.nama = nama;
    simpan();
    U.render();
  };
  A['titip.hapusP'] = (el) => {
    const S = U.s(),
      P = penitipList(),
      p = P.find((q) => q.id === el.dataset.id);
    if (!p) return;
    const dipakai = S.barang.some((b) => b.penitip === p.id) || S.tx.some((t) => t.penitip === p.id);
    if (dipakai) return U.toast('Penitip sudah dipakai barang atau transaksi, tidak bisa dihapus. Ganti nama saja bila perlu.', true);
    if (!confirm('Hapus penitip ' + p.nama + '?')) return;
    S.penitip = P.filter((q) => q !== p);
    simpan();
    U.render();
  };
  A['titip.tambahB'] = () => {
    const x = f(),
      S = U.s(),
      k = (x.bk || '').trim();
    if (!k || !(x.bn || '').trim()) return U.toast('Isi kode dan nama barang.', true);
    if (S.barang.some((b) => b.k === k)) return U.toast('Kode barang sudah dipakai.', true);
    if (!x.bpenitip) return U.toast('Pilih penitip.', true);
    if (!(x.bsetor > 0)) return U.toast('Isi harga setor.', true);
    if (!(x.bharga >= x.bsetor)) return U.toast('Harga jual tidak boleh di bawah harga setor.', true);
    S.barang.push({ k, n: x.bn.trim(), akun: '', harga: x.bharga, hargaBeli: 0, titipan: true, penitip: x.bpenitip, setor: x.bsetor });
    Object.assign(x, { bk: '', bn: '', bsetor: 0, bharga: 0 });
    simpan();
    U.render();
  };
  A['titip.simpanT'] = () => {
    const x = f();
    if (!x.penitip) return U.toast('Pilih penitip.', true);
    if (!x.barang) return U.toast('Pilih barang.', true);
    if (!(x.q > 0)) return U.toast('Isi jumlah.', true);
    if (U.simpanTx({ tgl: x.tgl, jenis: x.jenis, penitip: x.penitip, item: [{ k: x.barang, q: x.q }] })) {
      x.q = 0;
      U.toast(x.jenis === 'TITIP' ? 'Titipan diterima' : 'Titipan dikembalikan');
      U.render();
    }
  };
  A['titip.bayar'] = () => {
    const x = f();
    if (!x.penitipB) return U.toast('Pilih penitip.', true);
    if (!(x.jumlah > 0)) return U.toast('Isi jumlah.', true);
    const utang = U.hasil().utangPenitip[x.penitipB] || 0;
    if (x.jumlah > utang) return U.toast('Pembayaran melebihi utang kepada penitip (' + rp(utang) + ').', true);
    if (U.simpanTx({ tgl: x.tglB, jenis: 'BAYAR_TITIP', penitip: x.penitipB, jumlah: x.jumlah, dari: x.dari })) {
      x.jumlah = 0;
      U.toast('Pembayaran penitip tersimpan');
      U.render();
    }
  };
})((globalThis.POS = globalThis.POS || {}));
