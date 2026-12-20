/*
 * Tab transaksi: Kasir (penjualan), Pembelian, Retur, Piutang & Utang, Stok & Opname, Kas.
 */
(function (POS) {
  'use strict';
  const { A, F, R, u: U } = POS;
  const { esc, rp, qty } = U;

  const total = (items, harga) => items.reduce((s, x) => s + POS.mesin.bulat(x.q * harga(x)), 0);

  // ---------- Retur
  const labelTx = (t) =>
    U.tglId(t.tgl) +
    ' · ' +
    (t.jenis === 'JUAL'
      ? U.namaPelanggan(t.pelanggan) + ' · ' + rp(POS.mesin.totalJual(t))
      : U.namaPemasok(t.pemasok) + ' · faktur ' + (t.faktur || '-') + ' · ' + rp(total(t.item, (x) => x.h)));
  const blokRetur = (judul, jenis, tgl, ref, cara, q, caraOpsi, kunci) => {
    const S = U.s();
    const daftar = S.tx
      .filter((t) => t.jenis === jenis && !t.dibatalkan)
      .slice()
      .reverse();
    const asal = S.tx.find((t) => t.id === ref);
    const J = jenis === 'JUAL';
    const baris = POS.mesin
      .barisRetur(S, ref)
      .map(
        (x, i) =>
          `<tr><td>${esc(x.k)} <span class=c>${esc((U.barang(x.k) || {}).n)}</span></td>${J ? `<td class=n>${rp(x.harga)}</td>` : ''}<td class=n>${qty(x.q)}</td><td class=n>${qty(x.sisa)}</td><td><input class="n s" value="${q[i] || ''}" data-f="retur.${kunci}.${i}" data-t=num></td></tr>`,
      )
      .join('');
    return `<div class=card><h3>${judul}</h3><div class=bar><label>Tanggal retur<input type=date value="${tgl}" data-f="retur.${jenis === 'JUAL' ? 'tglJ' : 'tglB'}"></label>
<label>Transaksi asal<select data-f="retur.${jenis === 'JUAL' ? 'refJ' : 'refB'}" data-r="retur.segar" style="max-width:420px">${U.opt(
      daftar.map((t) => [t.id, labelTx(t)]),
      ref,
      '— pilih —',
    )}</select></label>
<label>Pengembalian dana<select data-f="retur.${jenis === 'JUAL' ? 'caraJ' : 'caraB'}">${U.opt(caraOpsi, cara)}</select></label></div>
${asal ? `<table><tr><th>Barang</th>${J ? '<th class=n>Harga jual</th>' : ''}<th class=n>Dibeli/dijual</th><th class=n>Masih bisa diretur</th><th>Jumlah retur</th></tr>${baris}</table>` : '<p class=c>Pilih transaksi asal.</p>'}
<div class=bar><button class=p data-a="retur.simpan${jenis}">Simpan retur</button></div></div>`;
  };
  R['Retur Penjualan'] = () => {
    if (!U.s().tpl) return U.perlu();
    const f = F.retur;
    return (
      '<h2>Retur penjualan</h2>' +
      blokRetur(
        'Retur penjualan (barang kembali ke stok)',
        'JUAL',
        f.tglJ,
        f.refJ,
        f.caraJ,
        f.qJ,
        [
          ['tunai', 'Tunai'],
          ['bank', 'Bank'],
          ['piutang', 'Kurangi piutang'],
        ],
        'qJ',
      )
    );
  };
  R['Retur Pembelian'] = () => {
    if (!U.s().tpl) return U.perlu();
    const f = F.retur;
    return (
      '<h2>Retur pembelian</h2>' +
      blokRetur(
        'Retur pembelian (barang kembali ke pemasok)',
        'BELI',
        f.tglB,
        f.refB,
        f.caraB,
        f.qB,
        [
          ['utang', 'Kurangi utang'],
          ['tunai', 'Tunai'],
          ['bank', 'Bank'],
        ],
        'qB',
      )
    );
  };
  A['retur.segar'] = () => {
    F.retur.qJ = {};
    F.retur.qB = {};
    U.render();
  };
  const simpanRetur = (jenis) => {
    const f = F.retur,
      J = jenis === 'JUAL';
    const ref = J ? f.refJ : f.refB,
      qs = J ? f.qJ : f.qB,
      S = U.s();
    const asal = S.tx.find((t) => t.id === ref);
    if (!asal) return U.toast('Pilih transaksi asal.', true);
    const r = POS.mesin.susunRetur(S, ref, qs);
    if (!r.ok) return U.toast(r.galat, true);
    const item = r.item;
    const cara = J ? f.caraJ : f.caraB;
    if (J && cara === 'piutang' && !asal.pelanggan)
      return U.toast('Penjualan umum tidak punya piutang; pilih tunai atau bank.', true);
    if (!J && cara === 'utang' && asal.cara !== 'kredit')
      return U.toast('Pembelian ini tidak kredit; pilih tunai atau bank.', true);
    if (
      U.simpanTx({
        tgl: J ? f.tglJ : f.tglB,
        jenis: J ? 'RJUAL' : 'RBELI',
        ref,
        pelanggan: asal.pelanggan || null,
        item,
        cara,
      })
    ) {
      if (J) f.qJ = {};
      else f.qB = {};
      U.toast('Retur tersimpan');
      U.render();
    }
  };
  A['retur.simpanJUAL'] = () => simpanRetur('JUAL');
  A['retur.simpanBELI'] = () => simpanRetur('BELI');

  // ---------- Piutang & Utang
  R['Piutang & Utang'] = () => {
    if (!U.s().tpl) return U.perlu();
    const S = U.s(),
      H = U.hasil(),
      f = F.bayar;
    const totP = Object.values(H.piutang).reduce((s, v) => s + v, 0),
      totU = Object.values(H.utang).reduce((s, v) => s + v, 0);
    return `<h2>Piutang pelanggan &amp; utang pemasok</h2><div class=grid2>
<div class=card><h3>Piutang pelanggan</h3><table><tr><th>Pelanggan</th><th class=n>Saldo</th></tr>${S.pelanggan.map((p) => `<tr><td>${esc(p.nama)}</td><td class=n>${rp(H.piutang[p.id] || 0)}</td></tr>`).join('') || '<tr><td colspan=2 class=c>Belum ada pelanggan</td></tr>'}<tr><th>Jumlah</th><th class=n>${rp(totP)}</th></tr></table>
<h3>Terima pelunasan</h3><div class=bar><label>Tanggal<input type=date value="${f.tgl}" data-f="bayar.tgl"></label>
<label>Pelanggan${U.inputOrang('pelanggan', f.pelanggan, 'bayar.pelanggan', { kosong: 'ketik huruf nama', label: (p) => 'piutang ' + rp(H.piutang[p.id] || 0) })}</label></div>
<div class=bar><label>Tunai<input class=n value="${f.tunai || ''}" data-f="bayar.tunai" data-t=num></label><label>Bank<input class=n value="${f.bank || ''}" data-f="bayar.bank" data-t=num></label><button class=p data-a="bayar.terima">Simpan</button></div></div>
<div class=card><h3>Utang pemasok</h3><table><tr><th>Pemasok</th><th class=n>Saldo</th></tr>${S.pemasok.map((p) => `<tr><td>${esc(p.nama)}</td><td class=n>${rp(H.utang[p.id] || 0)}</td></tr>`).join('') || '<tr><td colspan=2 class=c>Belum ada pemasok</td></tr>'}<tr><th>Jumlah</th><th class=n>${rp(totU)}</th></tr></table>
<h3>Bayar utang</h3><div class=bar><label>Tanggal<input type=date value="${f.tglB}" data-f="bayar.tglB"></label>
<label>Pemasok${U.inputOrang('pemasok', f.pemasokId, 'bayar.pemasokId', { kosong: 'ketik huruf nama', label: (p) => 'utang ' + rp(H.utang[p.id] || 0) })}</label></div>
<div class=bar><label>Jumlah<input class=n value="${f.jumlah || ''}" data-f="bayar.jumlah" data-t=num></label><label>Dari<select data-f="bayar.dari">${U.opt(
      [
        ['tunai', 'Kas tunai'],
        ['bank', 'Bank'],
      ],
      f.dari,
    )}</select></label><button class=p data-a="bayar.bayar">Simpan</button></div></div></div>
<p class=c>Saldo awal piutang/utang per pihak diisi di menu Data Master. Jumlahnya harus sama dengan saldo Piutang/Utang di KDMP Akuntansi (lihat saldo referensi di tab Sinkron & Backup).</p>`;
  };
  A['bayar.terima'] = () => {
    const f = F.bayar;
    if (!f.pelanggan) return U.toast('Pilih pelanggan.', true);
    if (!((f.tunai || 0) + (f.bank || 0) > 0)) return U.toast('Isi jumlah.', true);
    const piutang = U.hasil().piutang[f.pelanggan] || 0;
    if ((f.tunai || 0) + (f.bank || 0) > piutang)
      return U.toast('Pelunasan melebihi piutang pelanggan (' + rp(piutang) + ').', true);
    if (
      U.simpanTx({ tgl: f.tgl, jenis: 'PELUNASAN', pelanggan: f.pelanggan, tunai: f.tunai || 0, bank: f.bank || 0 })
    ) {
      f.tunai = 0;
      f.bank = 0;
      U.toast('Pelunasan tersimpan');
      U.render();
    }
  };
  A['bayar.bayar'] = () => {
    const f = F.bayar;
    if (!f.pemasokId) return U.toast('Pilih pemasok.', true);
    if (!(f.jumlah > 0)) return U.toast('Isi jumlah.', true);
    const utang = U.hasil().utang[f.pemasokId] || 0;
    if (f.jumlah > utang) return U.toast('Pembayaran melebihi utang ke pemasok (' + rp(utang) + ').', true);
    if (U.simpanTx({ tgl: f.tglB, jenis: 'BAYAR', pemasok: f.pemasokId, jumlah: f.jumlah, dari: f.dari })) {
      f.jumlah = 0;
      U.toast('Pembayaran tersimpan');
      U.render();
    }
  };

  // ---------- Stok & Opname
  R['Stok & Opname'] = () => {
    if (!U.s().tpl) return U.perlu();
    const S = U.s(),
      H = U.hasil(),
      f = F.opname;
    let tn = 0;
    const baris = S.barang
      .map((b) => {
        const r = b.titipan ? { q: H.stokTitipan[b.k] || 0, lapisan: [] } : H.stok[b.k] || { q: 0, lapisan: [] };
        const nilai = b.titipan ? r.q * (b.setor || 0) : r.lapisan.reduce((s, l) => s + l.q * l.h, 0);
        if (!b.titipan) tn += nilai;
        return `<tr><td>${esc(b.k)}</td><td>${esc(b.n)}</td><td class=n>${qty(r.q)}</td><td class=n>${rp(nilai)}</td><td class=c>${b.titipan ? "titipan (di luar persediaan)" : r.lapisan.length + " lapisan"}</td><td><input class="n s" value="${f.fisik[b.k.replace(/\./g, '_')] === undefined ? '' : f.fisik[b.k.replace(/\./g, '_')]}" data-f="opname.fisik.${b.k.replace(/\./g, '_')}" data-t=num></td></tr>`;
      })
      .join('');
    return `<h2>Stok (FIFO) &amp; opname</h2><div class=card><table><tr><th>Kode</th><th>Barang</th><th class=n>Stok sistem</th><th class=n>Nilai</th><th></th><th>Stok fisik</th></tr>${baris}<tr><th colspan=3>Nilai persediaan</th><th class=n>${rp(tn)}</th><th colspan=2></th></tr></table>
<div class=bar><label>Tanggal opname<input type=date value="${f.tgl}" data-f="opname.tgl"></label><button class=p data-a="opname.simpan">Simpan opname (hanya barang yang diisi)</button></div>
<p class=c>Selisih kurang dicatat sebagai beban selisih persediaan; selisih lebih dinilai pada harga lapisan terakhir.</p></div>`;
  };
  A['opname.simpan'] = () => {
    const f = F.opname,
      S = U.s(),
      item = [];
    S.barang.forEach((b) => {
      const v = f.fisik[b.k.replace(/\./g, '_')];
      if (v !== undefined && v !== '') item.push(b.titipan ? { k: b.k, fisik: v, setor: b.setor } : { k: b.k, fisik: v });
    });
    if (!item.length) return U.toast('Isi stok fisik minimal satu barang.', true);
    if (U.simpanTx({ tgl: f.tgl, jenis: 'OPNAME', item })) {
      f.fisik = {};
      U.toast('Opname tersimpan');
      U.render();
    }
  };

  // ---------- Kas
  R['Kas & Setoran'] = () => {
    if (!U.s().tpl) return U.perlu();
    const H = U.hasil(),
      s = H.saldoPada(),
      p = U.s().tpl.pemetaan,
      f = F.kas;
    return `<h2>Kas &amp; Setoran</h2><div class=card><table><tr><th>Akun</th><th class=n>Saldo menurut POS</th></tr><tr><td>${esc(p.kasTunai)} Kas tunai</td><td class=n>${rp(s[p.kasTunai] || 0)}</td></tr><tr><td>${esc(p.bank)} Bank</td><td class=n>${rp(s[p.bank] || 0)}</td></tr></table>
<h3>Setor kas tunai ke bank</h3><div class=bar><label>Tanggal<input type=date value="${f.tgl}" data-f="kas.tgl"></label><label>Jumlah<input class=n value="${f.jumlah || ''}" data-f="kas.jumlah" data-t=num></label><button class=p data-a="kas.setor">Simpan setoran</button></div>
<p class=c>Saldo dihitung dari saldo referensi template ditambah semua transaksi POS.</p></div>`;
  };
  A['kas.setor'] = () => {
    const f = F.kas;
    if (!(f.jumlah > 0)) return U.toast('Isi jumlah setoran.', true);
    if (U.simpanTx({ tgl: f.tgl, jenis: 'SETOR', jumlah: f.jumlah })) {
      f.jumlah = 0;
      U.toast('Setoran tersimpan');
      U.render();
    }
  };
})((globalThis.POS = globalThis.POS || {}));
