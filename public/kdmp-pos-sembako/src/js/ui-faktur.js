/*
 * Pembelian berbentuk faktur, dipakai penuh dengan keyboard (padanan nota penjualan).
 * Langkah: pemasok -> faktur -> barang <-> harga -> cara -> ringkas (sudah tersimpan) -> faktur baru.
 */
(function (POS) {
  'use strict';
  const { A, F, R, u: U } = POS;
  const { esc, rp, qty } = U;
  const CARA = [
    ['kredit', 'Kredit'],
    ['tunai', 'Tunai'],
    ['bank', 'Bank'],
  ];
  const baru = () => ({
    tgl: U.hariIni(),
    pemasok: '',
    teksPemasok: '',
    faktur: '',
    item: [],
    sel: -1,
    langkah: 'pemasok',
    cara: 'kredit',
    saran: [],
    pilih: 0,
    ringkas: null,
    baru: null,
  });
  const f = () => F.beli;
  const el = (id) => document.getElementById(id);
  const jumlah = (x) => POS.mesin.bulat(x.q * x.h);
  const total = () => f().item.reduce((s, x) => s + jumlah(x), 0);
  const nama = (k) => (U.barang(k) || {}).n || k;
  const desimal = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

  const fokus = () => {
    const k = f();
    const e = el(
      {
        pemasok: 'fpemasok',
        faktur: 'ffaktur',
        barang: 'bscan',
        harga: 'fh-' + k.sel,
        cara: 'fcara',
        baru: f().baru && (f().baru.jenis === 'barang' ? 'fb-n' : 'fb-nama'),
        ringkas: 'fselesai',
      }[k.langkah],
    );
    if (e) {
      e.focus();
      if (e.select) e.select();
    }
  };
  const gambar = () => {
    U.render();
    fokus();
  };
  const ke = (langkah) => {
    f().langkah = langkah;
    f().saran = [];
    gambar();
  };

  R['Pembelian'] = () => {
    if (!U.s().tpl) return U.perlu();
    const k = f();
    setTimeout(() => {
      if (U.pos() === 'Pembelian' && !(document.activeElement && document.activeElement.closest('#isi'))) fokus();
    });
    if (k.langkah === 'ringkas') {
      const r = k.ringkas;
      return `<h2>PEMBELIAN</h2><div class="card struk" id=fringkas><div><span>Faktur ${esc(r.faktur || '-')}</span><span>${U.tglId(r.tgl)}</span></div><div><span>Pemasok: ${esc(r.pemasok)}</span></div><hr>
${r.item.map((x) => `<div><span>${esc(nama(x.k))}</span></div><div><span>  ${qty(x.q)} x ${rp(x.h)}</span><span>${rp(jumlah(x))}</span></div>`).join('')}<hr><div><span>TOTAL</span><span>${rp(r.total)}</span></div><div><span>Pembayaran</span><span>${esc(r.cara)}</span></div></div>
<div class=bar><button class=p id=fselesai data-a="faktur.selesai">Selesai (Enter)</button></div>`;
    }
    if (k.langkah === 'baru') return formBaru(k.baru);
    const isi = k.langkah === 'barang' || k.langkah === 'harga';
    const mati = isi ? '' : ' disabled';
    const baris = k.item
      .map(
        (x, i) =>
          `<tr class="${isi && i === k.sel ? 'pilih' : ''}"><td><input class="n s" value="${desimal(x.q)}" data-fq="${i}" aria-label="Qty"${mati}></td><td>${esc(nama(x.k))}</td><td class=n><input class=n id=fh-${i} data-fh="${i}" value="${x.h ? desimal(x.h) : ''}" aria-label="Harga beli"${mati}></td><td class=n><input class=n data-fj="${i}" value="${x.h ? jumlah(x) : ''}" aria-label="Jumlah"${mati}></td></tr>`,
      )
      .join('');
    const akhir =
      k.langkah === 'cara'
        ? `<tr class=jml><th colspan=3>TOTAL</th><th class=n id=ftot>${rp(total())}</th></tr>`
        : `<tr><td></td><td class=saranwadah><input id=bscan autocomplete=off placeholder="Ketik nama / scan barcode"${k.langkah === 'barang' || k.langkah === 'harga' ? '' : ' disabled'}><div id=fsaran class=saran hidden></div></td><td></td><td></td></tr>`;
    return `<h2>PEMBELIAN</h2><div class="card nota">
<div class=bar><label class=saranwadah>Pemasok<input id=fpemasok autocomplete=off value="${esc(k.teksPemasok)}"><div id=fsaranp class=saran hidden></div></label>
<label>No. Faktur<input id=ffaktur autocomplete=off value="${esc(k.faktur)}"></label>
<label>Tanggal<input type=date id=ftgl value="${k.tgl}"></label></div>
<table><tr><th>Qty</th><th>Barang</th><th class=n>Harga beli satuan</th><th class=n>Jumlah</th></tr>${baris}${akhir}</table>
${k.langkah === 'cara' ? `<div id=fcara class=pilihcara tabindex=0 role=radiogroup aria-label="Pembayaran">${CARA.map(([v, l]) => `<button class="x${v === k.cara ? ' on' : ''}" role=radio aria-checked="${v === k.cara}" tabindex=-1 data-a="faktur.cara" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
<p class=c>Enter: lanjut / selesai (kolom barang kosong) · PgUp/PgDn: Qty · ↑↓: pilih · 25*: jumlah · Esc: mundur</p>
${k.langkah === 'barang' && POS.kamera.tersedia() ? '<button class=x data-a="faktur.kamera">Kamera</button> ' : ''}<button class=x data-a="faktur.lanjut">Lanjut (Enter)</button></div>`;
  };

  // ---------- Tambah cepat (barang atau pemasok yang belum terdaftar)
  const akunBarang = () => U.akunCoa('1.1.4.');
  const formBaru = (d) => {
    const barang = d.jenis === 'barang';
    const kolom = barang
      ? `<label>Nama barang<input id=fb-n value="${esc(d.n)}"></label><label>Barcode (boleh kosong)<input id=fb-barcode value="${esc(d.barcode)}"></label>
<label>Akun persediaan<select id=fb-akun>${U.opt(akunBarang(), d.akun, '— pilih —')}</select></label><label>Harga jual (boleh diisi nanti)<input class=n id=fb-harga></label>`
      : `<label>Nama pemasok<input id=fb-nama value="${esc(d.n)}"></label>`;
    return `<h2>PEMBELIAN</h2><div class="card" id=fbaru><h3>${barang ? 'Barang baru' : 'Pemasok baru'}</h3><div class=bar>${kolom}</div>
<div class=bar><button class=p data-a="faktur.simpanBaru">Simpan ke Data Master (Enter)</button><button class=x data-a="faktur.batalBaru">Batal (Esc)</button></div></div>`;
  };
  const bukaBaru = (jenis, teks, q) => {
    const kode = jenis === 'barang' && /^\d{6,}$/.test(teks);
    const akun = akunBarang();
    f().baru = {
      jenis,
      q,
      n: kode ? '' : teks,
      barcode: kode ? teks : '',
      akun: akun.length === 1 ? akun[0][0] : '',
      asal: jenis === 'barang' ? 'barang' : 'pemasok',
    };
    ke('baru');
  };
  A['faktur.batalBaru'] = () => {
    const asal = f().baru.asal;
    f().baru = null;
    ke(asal);
  };
  A['faktur.simpanBaru'] = () => {
    const k = f(),
      d = k.baru,
      S = U.s(),
      sama = (a, b) => String(a || '').toLowerCase() === b.toLowerCase();
    const n = el(d.jenis === 'barang' ? 'fb-n' : 'fb-nama').value.trim();
    if (!n) return U.toast('Isi nama.', true);
    if (d.jenis === 'pemasok') {
      if (S.pemasok.some((p) => sama(p.nama.trim(), n))) return U.toast('Nama pemasok sudah ada.', true);
      const p = { id: POS.mesin.idUnik(), nama: n, akun: S.tpl.pemetaan.utangUsaha, saldoAwal: 0 };
      S.pemasok.push(p);
      POS.simpan.jadwalkan(S);
      k.pemasok = p.id;
      k.teksPemasok = n;
      k.baru = null;
      return ke('faktur');
    }
    const barcode = el('fb-barcode').value.trim(),
      akun = el('fb-akun').value;
    if (S.barang.some((b) => sama(b.n, n))) return U.toast('Nama barang sudah ada.', true);
    if (barcode && S.barang.some((b) => sama(b.barcode, barcode)))
      return U.toast('Barcode itu sudah dipakai barang lain.', true);
    if (!akun) return U.toast('Pilih akun persediaan.', true);
    let i = S.barang.length + 1;
    while (S.barang.some((b) => sama(b.k, 'BRG-' + i))) i++;
    const b = { k: 'BRG-' + i, n, barcode, akun, harga: U.ubahBilangan(el('fb-harga').value), hargaBeli: 0 };
    S.barang.push(b);
    POS.simpan.jadwalkan(S);
    k.baru = null;
    tambah(b, d.q);
  };

  // ---------- Barang
  const cariBarcode = (t) => U.s().barang.find((b) => b.barcode && String(b.barcode).toLowerCase() === t.toLowerCase());
  const cariPersis = (t) => {
    const l = t.toLowerCase(),
      B = U.s().barang;
    return cariBarcode(t) || B.find((b) => b.k.toLowerCase() === l) || B.find((b) => b.n.toLowerCase() === l);
  };
  const pecah = (teks) => {
    const m = teks.trim().match(/^([\d.,]+)\s*\*\s*(.*)$/);
    return m ? { q: U.ubahBilangan(m[1]), t: m[2].trim() } : { q: 1, t: teks.trim() };
  };
  /** Barang baru di faktur: kursor ke harga beli. Barang yang sudah ada: Qty bertambah, tetap di kolom barang. */
  const tambah = (b, q) => {
    const k = f(),
      i = k.item.findIndex((x) => x.k === b.k);
    if (i >= 0) {
      k.item[i].q += q;
      k.sel = i;
      return ke('barang');
    }
    k.item.push({ k: b.k, q, h: b.hargaBeli || 0 });
    k.sel = k.item.length - 1;
    ke('harga');
  };
  const enterBarang = () => {
    const k = f(),
      e = el('bscan'),
      { q, t } = pecah(e.value);
    if (!e.value.trim()) {
      if (!k.item.length) return;
      const kurang = k.item.findIndex((x) => !(x.h > 0));
      if (kurang >= 0) {
        k.sel = kurang;
        U.toast('Isi harga beli ' + nama(k.item[kurang].k) + '.', true);
        return ke('harga');
      }
      return ke('cara');
    }
    if (!t || !(q > 0)) return;
    const b = cariPersis(t) || (k.saran[k.pilih] && U.barang(k.saran[k.pilih].v));
    if (!b) return bukaBaru('barang', t, q);
    tambah(b, q);
  };
  const enterHarga = (input) => {
    const k = f(),
      x = k.item[+input.dataset.fh];
    // Pemindai bisa mengisi kolom harga: barcode dianggap scan barang berikutnya, harga tidak berubah
    const b = cariBarcode(input.value.trim());
    if (b) {
      input.value = x.h ? desimal(x.h) : '';
      return tambah(b, 1);
    }
    x.h = U.ubahBilangan(input.value);
    if (!(x.h > 0)) return U.toast('Isi harga beli.', true);
    ke('barang');
  };

  // ---------- Pemasok
  const enterPemasok = () => {
    const k = f(),
      t = el('fpemasok').value.trim().toLowerCase();
    const p =
      (t && U.s().pemasok.find((x) => x.nama.toLowerCase() === t)) ||
      (k.saran[k.pilih] && U.s().pemasok.find((x) => x.id === k.saran[k.pilih].v));
    if (!p) return t ? bukaBaru('pemasok', el('fpemasok').value.trim(), 1) : U.toast('Pemasok wajib diisi.', true);
    k.pemasok = p.id;
    k.teksPemasok = p.nama;
    ke('faktur');
  };

  const kotakSaran = () => el(f().langkah === 'pemasok' ? 'fsaranp' : 'fsaran');
  const tampilSaran = () => {
    const k = f(),
      e = kotakSaran();
    if (!e) return;
    e.hidden = !k.saran.length;
    e.innerHTML = k.saran
      .map(
        (s, i) =>
          `<button type=button tabindex=-1 class="${i === k.pilih ? 'on' : ''}" data-a="faktur.saran" data-i="${i}">${esc(s.l)}</button>`,
      )
      .join('');
  };
  A['faktur.saran'] = (btn) => {
    const k = f(),
      s = k.saran[(k.pilih = +btn.dataset.i)];
    if (s.v === '+') {
      if (k.langkah === 'pemasok') return bukaBaru('pemasok', el('fpemasok').value.trim(), 1);
      const { q, t } = pecah(el('bscan').value);
      return bukaBaru('barang', t, q);
    }
    if (k.langkah === 'pemasok') {
      el('fpemasok').value = s.l;
      enterPemasok();
    } else tambah(U.barang(s.v), pecah(el('bscan').value).q);
  };

  // ---------- Simpan
  const simpan = () => {
    const k = f(),
      item = k.item.map((x) => ({ k: x.k, q: x.q, h: x.h })),
      tot = total();
    if (!k.pemasok) return ke('pemasok');
    if (!item.length || item.some((x) => !(x.h > 0))) return ke('barang');
    if (!k.tgl) return U.toast('Isi tanggal.', true);
    if (!U.simpanTx({ tgl: k.tgl, jenis: 'BELI', pemasok: k.pemasok, faktur: k.faktur, item, cara: k.cara })) return;
    item.forEach((x) => {
      const b = U.barang(x.k);
      if (b) b.hargaBeli = x.h;
    });
    k.ringkas = {
      tgl: k.tgl,
      faktur: k.faktur,
      pemasok: k.teksPemasok,
      item,
      total: tot,
      cara: CARA.find((c) => c[0] === k.cara)[1],
    };
    ke('ringkas');
  };
  A['faktur.cara'] = (btn) => {
    f().cara = btn.dataset.v;
    simpan();
  };
  A['faktur.selesai'] = () => {
    F.beli = baru();
    U.toast('Pembelian tersimpan');
    gambar();
  };
  A['faktur.kamera'] = () =>
    POS.kamera.pindai((kode) => {
      if (U.pos() !== 'Pembelian' || f().langkah !== 'barang') return;
      const b = cariPersis(kode);
      if (b) tambah(b, 1);
      else U.toast('Barcode ' + kode + ' tidak dikenal.', true);
    });

  const lanjut = () => {
    const l = f().langkah;
    if (l === 'pemasok') enterPemasok();
    else if (l === 'faktur') ke('barang');
    else if (l === 'barang') enterBarang();
    else if (l === 'harga') enterHarga(el('fh-' + f().sel));
    else if (l === 'cara') simpan();
  };
  A['faktur.lanjut'] = lanjut;

  document.addEventListener('keydown', (e) => {
    if (U.pos() !== 'Pembelian' || !U.s().tpl || el('kam')) return;
    const t = e.target,
      k = f(),
      l = k.langkah;
    if (!(t.closest && t.closest('#isi')) && t !== document.body) return;
    if (e.key === 'Enter') {
      if (t.tagName === 'BUTTON') return;
      e.preventDefault();
      if (e.repeat) return;
      if (l === 'baru') return A['faktur.simpanBaru']();
      if (t.dataset.fh !== undefined) return enterHarga(t);
      if (t.dataset.fq !== undefined || t.dataset.fj !== undefined) {
        t.blur();
        return fokus();
      }
      return lanjut();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (l === 'baru') return A['faktur.batalBaru']();
      if (k.saran.length) {
        k.saran = [];
        return tampilSaran();
      }
      if (l === 'pemasok') {
        if (k.item.length && confirm('Batalkan faktur ini?')) {
          F.beli = baru();
          gambar();
        }
        return;
      }
      if (l !== 'ringkas') ke({ faktur: 'pemasok', barang: 'faktur', harga: 'barang', cara: 'barang' }[l]);
      return;
    }
    const arah = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (arah && k.saran.length) {
      e.preventDefault();
      k.pilih = (k.pilih + arah + k.saran.length) % k.saran.length;
      return tampilSaran();
    }
    if (l === 'cara' && /^Arrow/.test(e.key)) {
      e.preventDefault();
      const i = CARA.findIndex((c) => c[0] === k.cara),
        maju = e.key === 'ArrowRight' || e.key === 'ArrowDown';
      k.cara = CARA[(i + (maju ? 1 : CARA.length - 1)) % CARA.length][0];
      return gambar();
    }
    if (l === 'barang' && k.item.length) {
      const i = k.sel >= 0 && k.sel < k.item.length ? k.sel : k.item.length - 1;
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        k.item[i].q += e.key === 'PageUp' ? 1 : -1;
        if (!(k.item[i].q > 0)) {
          k.item.splice(i, 1);
          k.sel = k.item.length - 1;
        } else k.sel = i;
        gambar();
      } else if (arah) {
        e.preventDefault();
        k.sel = Math.max(0, Math.min(k.item.length - 1, i + arah));
        gambar();
      }
    }
  });
  document.addEventListener('input', (e) => {
    if (U.pos() !== 'Pembelian') return;
    const k = f(),
      t = e.target;
    if (t.id === 'ffaktur') k.faktur = t.value;
    if (t.id !== 'bscan' && t.id !== 'fpemasok') return;
    const barang = t.id === 'bscan';
    if (barang && k.langkah === 'harga') k.langkah = 'barang';
    const q = (barang ? pecah(t.value).t : t.value.trim()).toLowerCase();
    let hasil = [];
    if (barang && q && !/^\d{6,}$/.test(q))
      hasil = U.s()
        .barang.filter((b) => b.n && (b.n.toLowerCase().includes(q) || b.k.toLowerCase().startsWith(q)))
        .map((b) => ({ v: b.k, l: b.n }));
    if (!barang) {
      k.teksPemasok = t.value;
      k.pemasok = '';
      k.langkah = 'pemasok';
      hasil = U.s()
        .pemasok.filter((p) => p.nama.toLowerCase().includes(q))
        .map((p) => ({ v: p.id, l: p.nama }));
    }
    k.saran = hasil.slice(0, 8);
    k.pilih = 0;
    if (q) k.saran.push({ v: '+', l: '+ Tambah ' + (barang ? 'barang' : 'pemasok') + ' baru' });
    tampilSaran();
  });
  // Qty, harga, dan jumlah di baris bisa diubah langsung; mengisi jumlah menghitung harga satuan
  document.addEventListener('change', (e) => {
    if (U.pos() !== 'Pembelian') return;
    const k = f(),
      t = e.target;
    if (t.id === 'ftgl') {
      k.tgl = t.value;
      return;
    }
    const { fq, fh, fj } = t.dataset;
    const i = fq !== undefined ? +fq : fh !== undefined ? +fh : fj !== undefined ? +fj : -1;
    const x = k.item[i];
    if (!x || !/^[\d.,]+$/.test(t.value.trim())) return;
    const v = U.ubahBilangan(t.value);
    if (fq !== undefined) {
      if (v > 0) x.q = v;
      else k.item.splice(i, 1);
    } else if (fh !== undefined) x.h = v;
    else x.h = v / x.q;
    // Gambar ulang sesudah fokus berpindah, lalu kembalikan fokus ke kolom tujuan
    setTimeout(() => {
      if (U.pos() !== 'Pembelian' || f() !== k || !(k.langkah === 'barang' || k.langkah === 'harga')) return;
      const a = document.activeElement,
        kunci = a && ['fq', 'fh', 'fj'].find((n) => a.dataset[n] !== undefined);
      const tujuan = kunci ? `[data-${kunci}="${a.dataset[kunci]}"]` : a && a.id === 'bscan' ? '#bscan' : '';
      U.render();
      const e2 = tujuan && document.querySelector(tujuan);
      if (e2) e2.focus();
      else fokus();
    });
  });

  POS.fakturBaru = baru;
})((globalThis.POS = globalThis.POS || {}));
