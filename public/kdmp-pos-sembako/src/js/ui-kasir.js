/*
 * Kasir berbentuk nota, dipakai penuh dengan keyboard.
 * Langkah: barang -> anggota -> cara -> bayar (tunai/campuran) -> struk (sudah tersimpan) -> nota baru.
 */
(function (POS) {
  'use strict';
  const { A, F, R, u: U } = POS;
  const { esc, rp, qty } = U;
  const CARA = [
    ['tunai', 'Tunai'],
    ['bank', 'Bank'],
    ['kredit', 'Kredit'],
    ['campuran', 'Campuran'],
  ];
  const baru = () => ({
    item: [],
    sel: -1,
    langkah: 'barang',
    pelanggan: '',
    teksAnggota: '',
    cara: 'tunai',
    diterima: '',
    campur: { tunai: '', bank: '', kredit: '' },
    struk: null,
    saran: [],
    pilih: 0,
    peringatan: '',
  });
  const f = () => F.kasir;
  const jumlah = (x) => POS.mesin.bulat(x.q * x.harga);
  const total = () => f().item.reduce((s, x) => s + jumlah(x), 0);
  const el = (id) => document.getElementById(id);

  /** Nomor nota ddmmyy-nnn, urut per hari. */
  const nomorNota = (tgl) => {
    const [y, m, d] = tgl.split('-');
    const akhir = U.s()
      .tx.filter((t) => t.jenis === 'JUAL' && t.tgl === tgl && t.nota)
      .reduce((n, t) => Math.max(n, +t.nota.split('-')[1] || 0), 0);
    return d + m + y.slice(2) + '-' + String(akhir + 1).padStart(3, '0');
  };

  const fokus = () => {
    const id = {
      barang: 'scan',
      anggota: 'kanggota',
      cara: 'kcara',
      bayar: f().cara === 'campuran' ? 'kc-tunai' : 'kterima',
      struk: 'kselesai',
    }[f().langkah];
    const e = el(id);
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
    f().peringatan = '';
    gambar();
  };
  const tolak = (pesan) => {
    f().peringatan = pesan;
    U.toast(pesan, true);
    gambar();
  };

  R['Kasir'] = () => {
    if (!U.s().tpl) return U.perlu();
    const k = f(),
      hari = U.hariIni(),
      tot = total();
    if (k.langkah === 'struk') return strukHtml(k.struk);
    setTimeout(() => {
      if (U.pos() === 'Kasir' && !(document.activeElement && document.activeElement.closest('#isi'))) fokus();
    });
    const isiBarang = k.langkah === 'barang';
    // Tanggal sistem yang sudah tercakup template tidak bisa dipakai: beri tahu sebelum kasir mengisi nota
    const terkunci = POS.mesin.cekTanggal(U.s(), { tgl: hari });
    const baris = k.item
      .map(
        (x, i) =>
          `<tr class="${isiBarang && i === (k.sel < 0 ? k.item.length - 1 : k.sel) ? 'pilih' : ''}"><td><input class="n s" value="${String(x.q).replace('.', ',')}" data-qty="${i}" aria-label="Qty"${isiBarang ? '' : ' disabled'}></td><td>${esc((U.barang(x.k) || {}).n || x.k)}</td><td class=n>${rp(x.harga)}</td><td class=n>${rp(jumlah(x))}</td></tr>`,
      )
      .join('');
    const akhir = isiBarang
      ? `<tr><td class=c></td><td class=saranwadah><input id=scan autocomplete=off placeholder="Ketik nama / scan barcode"><div id=ksaran class=saran hidden></div></td><td></td><td></td></tr>`
      : `<tr class=jml><th colspan=3>TOTAL</th><th class=n id=ktot>${rp(tot)}</th></tr>`;
    let bayar = '';
    if (!isiBarang) {
      bayar = `<div class=bar><label class=saranwadah>Anggota (nomor / nama, boleh kosong)<input id=kanggota autocomplete=off value="${esc(k.teksAnggota)}"${k.langkah === 'anggota' ? '' : ' disabled'}><div id=ksaran class=saran hidden></div></label></div>`;
      if (k.langkah !== 'anggota')
        bayar += `<div id=kcara tabindex=0 role=radiogroup aria-label="Cara bayar">${CARA.map(([v, l]) => `<button class="x${v === k.cara ? ' on' : ''}" role=radio aria-checked="${v === k.cara}" tabindex=-1 data-a="kasir.cara" data-v="${v}">${l}</button>`).join('')}</div>`;
      if (k.langkah === 'bayar') {
        bayar +=
          k.cara === 'campuran'
            ? `<div class=bar>${CARA.slice(0, 3)
                .map(
                  ([v, l]) =>
                    `<label>${l}<input class=n id=kc-${v} data-campur="${v}" value="${esc(k.campur[v])}"></label>`,
                )
                .join('')}</div>`
            : `<div class=bar><label>Uang diterima<input class=n id=kterima value="${esc(k.diterima)}"></label></div>`;
        bayar += '<p id=kkembali class=tot></p>';
      }
    }
    return `<h2>PENJUALAN</h2><div class="card nota">
${terkunci ? `<div class=galat>${esc(terkunci)}</div>` : ''}
<div class=kepala><span>No. Nota: <b id=knota>${nomorNota(hari)}</b></span><span>Tanggal: <b id=ktgl>${U.tglId(hari)}</b></span></div>
<table><tr><th>Qty</th><th>Barang</th><th class=n>Harga satuan</th><th class=n>Jumlah</th></tr>${baris}${akhir}</table>
${k.peringatan ? `<div class=galat id=kpw>${esc(k.peringatan)}</div>` : ''}${bayar}
<p class=c>${isiBarang ? 'Enter: tambah / selesai (kolom kosong) · PgUp/PgDn: Qty · ↑↓: pilih baris · 25*: jumlah · Esc: batalkan nota' : 'Enter: lanjut · ←→: pilih cara bayar · Esc: mundur'}</p>
${isiBarang && POS.kamera.tersedia() ? '<button class=x data-a="kasir.kamera">Kamera</button> ' : ''}<button class=x data-a="kasir.lanjut">Lanjut (Enter)</button></div>`;
  };

  // ---------- Barang
  const cariPersis = (teks) => {
    const t = teks.toLowerCase(),
      B = U.s().barang;
    return (
      B.find((b) => b.barcode && String(b.barcode).toLowerCase() === t) ||
      B.find((b) => b.k.toLowerCase() === t) ||
      B.find((b) => b.n.toLowerCase() === t)
    );
  };
  /** Mengubah Qty baris i menjadi q (0 = baris dihapus). Ditolak bila melebihi stok. */
  const aturQty = (i, q) => {
    const k = f(),
      x = k.item[i];
    if (!x) return false;
    if (!(q > 0)) {
      k.item.splice(i, 1);
      k.sel = -1;
      return true;
    }
    if (q > x.q && !stokCukup(x.k, q)) return false;
    x.q = Math.round(q * 1e6) / 1e6;
    return true;
  };
  const stokCukup = (kode, q) => {
    const H = U.hasil(),
      brg = U.barang(kode) || {},
      ada = brg.titipan ? H.stokTitipan[kode] || 0 : H.stokTersedia(kode, U.hariIni()),
      nama = brg.n;
    if (q <= ada + 1e-9) return true;
    f().peringatan = ada <= 1e-9 ? 'Stok ' + nama + ' habis (0).' : 'Stok ' + nama + ' tinggal ' + qty(ada) + '.';
    U.toast(f().peringatan, true);
    return false;
  };
  const tambah = (b, q) => {
    const k = f();
    if (!(b.harga > 0)) return tolak(b.n + ': harga jual belum diisi di Data Master.');
    const i = k.item.findIndex((x) => x.k === b.k);
    const jadi = (i < 0 ? 0 : k.item[i].q) + q;
    k.peringatan = '';
    if (stokCukup(b.k, jadi)) {
      if (i < 0) k.item.push(b.titipan ? { k: b.k, q, harga: b.harga, setor: b.setor } : { k: b.k, q, harga: b.harga });
      else k.item[i].q = jadi;
      k.sel = i;
    }
    k.saran = [];
    gambar();
  };
  const pecah = (teks) => {
    const m = teks.trim().match(/^([\d.,]+)\s*\*\s*(.*)$/);
    return m ? { q: U.ubahBilangan(m[1]), t: m[2].trim() } : { q: 1, t: teks.trim() };
  };
  const enterBarang = () => {
    const k = f(),
      e = el('scan'),
      { q, t } = pecah(e.value);
    if (!e.value.trim()) {
      if (k.item.length) ke('anggota');
      return;
    }
    const b = cariPersis(t) || (k.saran[k.pilih] && U.barang(k.saran[k.pilih].v));
    if (!t || !(q > 0)) return;
    if (!b) {
      U.toast('"' + t + '" tidak dikenal. Daftarkan di Pengaturan › Data Master.', true);
      e.select();
      return;
    }
    tambah(b, q);
  };

  // ---------- Anggota (autocomplete nomor atau nama)
  const labelOrang = (p) => (p.noAnggota ? p.noAnggota + ' - ' : '') + p.nama;
  const cariOrang = (t) =>
    U.s().pelanggan.filter(
      (p) =>
        p.nama.toLowerCase().includes(t) ||
        String(p.noAnggota || '')
          .toLowerCase()
          .includes(t),
    );
  const enterAnggota = () => {
    const k = f(),
      t = el('kanggota').value.trim();
    let p = null;
    if (t) {
      const l = t.toLowerCase();
      p =
        U.s().pelanggan.find(
          (x) => String(x.noAnggota || '').toLowerCase() === l || labelOrang(x).toLowerCase() === l,
        ) ||
        (k.saran[k.pilih] && U.s().pelanggan.find((x) => x.id === k.saran[k.pilih].v));
      if (!p) return U.toast('"' + t + '" tidak ada di daftar anggota/pelanggan.', true);
    }
    k.pelanggan = p ? p.id : '';
    k.teksAnggota = p ? labelOrang(p) : '';
    ke('cara');
  };

  const tampilSaran = () => {
    const k = f(),
      e = el('ksaran');
    if (!e) return;
    e.hidden = !k.saran.length;
    e.innerHTML = k.saran
      .map(
        (s, i) =>
          `<button type=button tabindex=-1 class="${i === k.pilih ? 'on' : ''}" data-a="kasir.saran" data-i="${i}">${esc(s.l)}</button>`,
      )
      .join('');
  };
  const perbaruiSaran = (input) => {
    const k = f();
    const barang = input.id === 'scan';
    const t = (barang ? pecah(input.value).t : input.value.trim()).toLowerCase();
    let hasil = [];
    if (t && barang)
      hasil = U.s()
        .barang.filter((b) => b.n && (b.n.toLowerCase().includes(t) || b.k.toLowerCase().startsWith(t)))
        .map((b) => ({ v: b.k, l: b.n }));
    // Deretan angka panjang = barcode: jangan menebak barang lain
    if (barang && /^\d{6,}$/.test(t)) hasil = [];
    if (t && !barang) hasil = cariOrang(t).map((p) => ({ v: p.id, l: labelOrang(p) }));
    k.saran = hasil.slice(0, 8);
    k.pilih = 0;
    tampilSaran();
  };
  A['kasir.saran'] = (btn) => {
    f().pilih = +btn.dataset.i;
    const s = f().saran[f().pilih];
    if (f().langkah === 'barang') tambah(U.barang(s.v), pecah(el('scan').value).q);
    else {
      el('kanggota').value = s.l;
      enterAnggota();
    }
  };

  // ---------- Pembayaran
  const angka = (v) => U.ubahBilangan(v || 0);
  /** Pembagian pembayaran yang dicatat (uang kembalian tidak ikut dicatat). */
  const rincian = () => {
    const k = f(),
      tot = total();
    let tunai = 0,
      bank = 0,
      kredit = 0,
      diterima = 0;
    if (k.cara === 'bank') bank = tot;
    else if (k.cara === 'kredit') kredit = tot;
    else if (k.cara === 'tunai') {
      diterima = angka(k.diterima);
      tunai = tot;
    } else {
      diterima = angka(k.campur.tunai);
      bank = angka(k.campur.bank);
      kredit = angka(k.campur.kredit);
      tunai = tot - bank - kredit;
    }
    const kembali = k.cara === 'tunai' || k.cara === 'campuran' ? diterima - tunai : 0;
    return { tunai, bank, kredit, diterima, kembali, sah: tunai >= 0 && bank >= 0 && kredit >= 0 && kembali >= 0 };
  };
  const hitungKembali = () => {
    const e = el('kkembali');
    if (!e) return;
    const r = rincian();
    e.textContent = r.sah
      ? 'Kembali ' + rp(r.kembali)
      : r.tunai < 0
        ? 'Bank + kredit melebihi total'
        : 'Kurang ' + rp(-r.kembali);
    e.className = 'tot ' + (r.sah ? 'ok' : 'no');
  };
  const simpan = () => {
    const k = f(),
      r = rincian(),
      tgl = U.hariIni(),
      tot = total();
    if (!r.sah) return U.toast('Pembayaran belum sesuai dengan total ' + rp(tot) + '.', true);
    if (r.kredit > 0 && !k.pelanggan) {
      ke('anggota');
      return U.toast('Penjualan kredit butuh anggota/pelanggan terdaftar.', true);
    }
    const nota = nomorNota(tgl),
      item = k.item.map((x) => ({ ...x }));
    if (
      !U.simpanTx({
        tgl,
        jenis: 'JUAL',
        nota,
        pelanggan: k.pelanggan || null,
        item,
        tunai: r.tunai,
        bank: r.bank,
        kredit: r.kredit,
      })
    )
      return;
    k.struk = {
      nota,
      tgl,
      anggota: k.teksAnggota || 'Umum',
      baris: item.map((x) => ({ n: (U.barang(x.k) || {}).n || x.k, q: x.q, harga: x.harga, jumlah: jumlah(x) })),
      total: tot,
      ...r,
    };
    ke('struk');
  };
  A['kasir.cara'] = (btn) => {
    f().cara = btn.dataset.v;
    pilihCara();
  };
  const pilihCara = () => {
    const k = f();
    if (k.cara === 'kredit' && !k.pelanggan) {
      ke('anggota');
      return U.toast('Penjualan kredit butuh anggota/pelanggan terdaftar.', true);
    }
    if (k.cara === 'bank' || k.cara === 'kredit') return simpan();
    k.diterima = String(total());
    k.campur = { tunai: String(total()), bank: '', kredit: '' };
    ke('bayar');
    hitungKembali();
  };

  // ---------- Struk
  /** Isi struk sebagai [kiri, kanan] per baris; dipakai untuk tampilan dan gambar unduhan. */
  const barisStruk = (s) =>
    [['KDMP POS Sembako', ''], ['Nota ' + s.nota, U.tglId(s.tgl)], ['Anggota: ' + s.anggota, ''], null]
      .concat(
        ...s.baris.map((b) => [
          [b.n, ''],
          ['  ' + qty(b.q) + ' x ' + rp(b.harga), rp(b.jumlah)],
        ]),
      )
      .concat(
        [null, ['TOTAL', rp(s.total)]],
        s.diterima
          ? [
              ['Uang diterima', rp(s.diterima)],
              ['Kembali', rp(s.kembali)],
            ]
          : [],
        s.bank ? [['Bank', rp(s.bank)]] : [],
        s.kredit ? [['Kredit', rp(s.kredit)]] : [],
      );
  const strukHtml = (s) => {
    setTimeout(() => {
      const e = el('kselesai');
      if (e) e.focus();
    });
    return `<h2>PENJUALAN</h2><div class="card struk" id=kstruk>${barisStruk(s)
      .map((b) => (b ? `<div><span>${esc(b[0])}</span><span>${esc(b[1])}</span></div>` : '<hr>'))
      .join('')}</div>
<div class="bar strukaksi"><button class=p id=kselesai data-a="kasir.selesai">Selesai (Enter)</button><button class=x data-a="kasir.unduh" data-v="png">Unduh PNG</button><button class=x data-a="kasir.unduh" data-v="jpg">Unduh JPG</button></div>`;
  };
  A['kasir.unduh'] = (btn) => {
    const s = f().struk,
      jenis = btn.dataset.v,
      L = 420,
      T = 22;
    const c = document.createElement('canvas'),
      g = c.getContext('2d');
    const huruf = '14px monospace';
    g.font = huruf;
    // Baris yang terlalu lebar dipecah agar nama dan angka tidak bertumpuk
    const baris = [];
    barisStruk(s).forEach((b) => {
      if (!b) return baris.push(null);
      let kiri = b[0];
      const muat = L - 32 - (b[1] ? g.measureText(b[1]).width + 12 : 0);
      while (g.measureText(kiri).width > muat) {
        let n = kiri.length;
        while (g.measureText(kiri.slice(0, n)).width > muat) n--;
        baris.push([kiri.slice(0, n), '']);
        kiri = kiri.slice(n);
      }
      baris.push([kiri, b[1]]);
    });
    c.width = L;
    c.height = baris.length * T + 32;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, L, c.height);
    g.fillStyle = '#000';
    g.font = huruf;
    baris.forEach((b, i) => {
      const y = 30 + i * T;
      if (!b) return g.fillRect(16, y - 6, L - 32, 1);
      g.textAlign = 'left';
      g.fillText(b[0], 16, y);
      g.textAlign = 'right';
      g.fillText(b[1], L - 16, y);
    });
    const a = document.createElement('a');
    a.href = c.toDataURL(jenis === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
    a.download = 'nota-' + s.nota + '.' + jenis;
    document.body.appendChild(a);
    a.click();
    a.remove();
    el('kselesai').focus();
  };
  A['kasir.selesai'] = () => {
    const s = f().struk;
    U.toast(
      s.kredit === s.total
        ? 'TERCATAT KREDIT ' + rp(s.total)
        : s.kredit
          ? 'TERSIMPAN, sisa kredit ' + rp(s.kredit)
          : 'LUNAS',
      false,
    );
    F.kasir = baru();
    gambar();
  };

  // ---------- Keyboard
  const lanjut = () => {
    const l = f().langkah;
    if (l === 'barang') enterBarang();
    else if (l === 'anggota') enterAnggota();
    else if (l === 'cara') pilihCara();
    else if (l === 'bayar') simpan();
  };
  A['kasir.lanjut'] = lanjut;
  A['kasir.kamera'] = () =>
    POS.kamera.pindai(
      (kode) => {
        if (U.pos() !== 'Kasir' || f().langkah !== 'barang') return;
        const b = cariPersis(kode);
        if (b) tambah(b, 1);
        else U.toast('Barcode ' + kode + ' tidak dikenal.', true);
      },
      { terus: true },
    );

  document.addEventListener('keydown', (e) => {
    if (U.pos() !== 'Kasir' || !U.s().tpl || el('kam')) return;
    const dalam = e.target.closest && e.target.closest('#isi');
    if (!dalam && e.target !== document.body) return; // tombol di header berjalan seperti biasa
    const k = f(),
      l = k.langkah,
      t = e.target;
    const cegah = () => e.preventDefault();
    if (e.key === 'Enter') {
      if (t.tagName === 'BUTTON') return; // tombol memakai klik bawaan
      cegah();
      if (e.repeat) return;
      if (t.dataset.qty !== undefined) {
        t.blur();
        return fokus();
      }
      return lanjut();
    }
    if (e.key === 'Escape') {
      cegah();
      if (k.saran.length) {
        k.saran = [];
        return tampilSaran();
      }
      if (l === 'barang') {
        if (k.item.length && confirm('Batalkan nota ini?')) {
          F.kasir = baru();
          gambar();
        }
        return;
      }
      if (l !== 'struk') ke({ anggota: 'barang', cara: 'anggota', bayar: 'cara' }[l]);
      return;
    }
    if ((l === 'barang' || l === 'anggota') && k.saran.length && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      cegah();
      k.pilih = (k.pilih + (e.key === 'ArrowDown' ? 1 : k.saran.length - 1)) % k.saran.length;
      return tampilSaran();
    }
    if (l === 'barang') {
      const n = k.item.length;
      if (!n) return;
      let i = k.sel < 0 || k.sel >= n ? n - 1 : k.sel;
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        cegah();
        k.peringatan = '';
        aturQty(i, k.item[i].q + (e.key === 'PageUp' ? 1 : -1));
        gambar();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        cegah();
        k.sel = Math.max(0, Math.min(n - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        const isi = el('scan').value;
        gambar();
        el('scan').value = isi;
      }
    } else if (l === 'cara' && /^Arrow/.test(e.key)) {
      cegah();
      const i = CARA.findIndex((c) => c[0] === k.cara),
        maju = e.key === 'ArrowRight' || e.key === 'ArrowDown';
      k.cara = CARA[(i + (maju ? 1 : CARA.length - 1)) % CARA.length][0];
      gambar();
    }
  });
  document.addEventListener('input', (e) => {
    if (U.pos() !== 'Kasir') return;
    const t = e.target;
    if (t.id === 'scan' || t.id === 'kanggota') perbaruiSaran(t);
    else if (t.id === 'kterima') {
      f().diterima = t.value;
      hitungKembali();
    } else if (t.dataset.campur) {
      f().campur[t.dataset.campur] = t.value;
      hitungKembali();
    }
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (U.pos() !== 'Kasir' || t.dataset.qty === undefined) return;
    const teks = t.value.trim();
    f().peringatan = '';
    if (/^[\d.,]+$/.test(teks)) aturQty(+t.dataset.qty, U.ubahBilangan(teks));
    gambar();
  });

  POS.kasirBaru = baru;
})((globalThis.POS = globalThis.POS || {}));
