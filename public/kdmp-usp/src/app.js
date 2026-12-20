/* Antarmuka aplikasi USP. Aturan ada di layanan.js dan inti.js (diuji di Node); berkas ini hanya tampilan. */
(function () {
  'use strict';
  const U = globalThis.USP,
    L = globalThis.USPL,
    I = globalThis.USPI;
  const S = { data: null, k: null, tab: 'Slip', aid: null, cari: '', kasir: '', tglKas: null, impor: {} };
  const D = () => S.data;
  const esc = (x) =>
    String(x == null ? '' : x).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const rp = (n) => (n < 0 ? '-' : '') + 'Rp ' + Math.abs(n || 0).toLocaleString('id-ID');
  const hariIni = () => {
    const d = new Date();
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  };
  const $ = (s, r) => (r || document).querySelector(s);
  const angka = (v) => (v === '' || v == null ? 0 : Number(v));
  const TABS = ['Slip', 'Anggota', 'Pinjaman', 'Kas Harian', 'Laporan', 'Impor', 'Pertukaran', 'Pengaturan'];

  function pesan(t, galat) {
    const e = $('#pesan');
    e.textContent = t;
    e.style.background = galat ? '#b3261e' : '#15803d';
    e.style.display = 'block';
    clearTimeout(pesan.t);
    pesan.t = setTimeout(() => (e.style.display = 'none'), galat ? 6000 : 2500);
  }
  async function simpan() {
    S.data.rev = (S.data.rev | 0) + 1;
    await SIMPAN.tulis(S.k, S.data);
  }
  async function jalan(r, sukses) {
    if (!r.ok) {
      pesan(r.galat, true);
      return false;
    }
    await simpan();
    pesan(sukses || 'Tersimpan');
    render();
    return true;
  }
  const ambil = (el) => {
    const k = el.closest('[data-f]');
    const o = {};
    k.querySelectorAll('[name]').forEach((i) => {
      o[i.name] = i.type === 'checkbox' ? i.checked : i.value;
    });
    return o;
  };
  const anggotaNama = (id) => {
    const a = D().anggota.find((x) => x.id === id);
    return a ? a.no + ' ' + a.nama : '?';
  };
  const opsiAnggota = () =>
    D()
      .anggota.filter((a) => a.status !== 'keluar')
      .map((a) => `<option value="${a.id}">${esc(a.no + ' ' + a.nama)}</option>`)
      .join('');
  const inp = (label, nama, v, tipe, extra) =>
    `<label>${label}<input name="${nama}" type="${tipe || 'text'}" value="${esc(v == null ? '' : v)}" ${extra || ''}></label>`;
  const cara = () =>
    '<label>Cara<select name="cara"><option value="tunai">Tunai</option><option value="bank">Bank</option></select></label>';
  const kolom = (a) => a.map((s) => `<th>${s}</th>`).join('');

  // ---------- Layar masuk ----------
  async function layarMasuk() {
    const ada = await SIMPAN.ada();
    $('#akar').innerHTML = `<div id="kunci" class="k" data-f><h3>USP Koperasi Merah Putih</h3>${
      ada
        ? '<p class=c>Masukkan kata sandi untuk membuka data.</p><div class=baris>' +
          inp('Kata sandi', 'sandi', '', 'password') +
          '<button class=p data-a=masuk>Masuk</button></div>' +
          '<p class=c style="margin-top:14px">Lupa kata sandi? Data tidak bisa dibuka, tetapi bisa dihapus untuk memulai dari awal (atau pulihkan dari cadangan setelahnya).</p>' +
          '<button type=button data-a=reset style="color:var(--m);border-color:var(--m)">Reset dan hapus semua data</button>'
        : '<p>Belum ada data di browser ini. Buat kata sandi baru.</p><p class="no"><b>Kata sandi tidak bisa dipulihkan.</b> Bila hilang, data tidak bisa dibuka. Simpan cadangan secara rutin (menu Pengaturan).</p><div class=baris>' +
          inp('Kata sandi baru (min. 8 karakter)', 'sandi', '', 'password') +
          inp('Ulangi', 'ulang', '', 'password') +
          '<button class=p data-a=buat>Buat</button></div>'
    }</div>`;
  }

  // ---------- Tab ----------
  const labelAng = (a) => a.no + ' \u00b7 ' + a.nama;
  /** Nomor/barcode persis, atau "nomor \u00b7 nama" persis, atau satu-satunya kecocokan sebagian. */
  function cariNama(teks) {
    const q = teks.trim().toLowerCase();
    if (!q) return null;
    const akt = D().anggota.filter((a) => a.status !== 'keluar');
    const persis = akt.find((a) => a.no.toLowerCase() === q || labelAng(a).toLowerCase() === q);
    if (persis) return persis;
    const mirip = akt.filter((a) => a.no.toLowerCase().startsWith(q) || a.nama.toLowerCase().includes(q));
    return mirip.length === 1 ? mirip[0] : null;
  }
  /** Kartu slip (setoran atau penarikan): isian nama/barcode, ringkasan anggota, formulir. */
  function kartuSlip(jenis, a) {
    let h = `<div class="k sl sl-${jenis}"><h3>Slip ${jenis}</h3><div class=baris><label>Nama anggota (scan barcode, atau ketik nomor / nama)<input id="nama-${jenis}" class=namaAng list=daftarAng value="${a ? esc(labelAng(a)) : ''}" placeholder="Scan barcode atau ketik nomor / nama" autocomplete=off style="width:340px"></label>${a ? '<button data-a=gantiAng>Ganti anggota</button>' : ''}</div>`;
    if (!a) return h + '<p class=c>Scan barcode kartu anggota, atau ketik nomor / nama lalu tekan Enter.</p></div>';
    const t = D().trx,
      hi = hariIni();
    const pin = D().pinjaman.filter((p) => p.anggotaId === a.id && p.status === 'aktif');
    h += `<p class=c>Status: ${a.status}</p><table><tr>${kolom(['Simpanan pokok', 'Simpanan wajib', 'Simpanan sukarela', 'SIMAPAN'])}</tr><tr>${['pokok', 'wajib', 'sukarela', 'simapan'].map((s) => `<td>${rp(U.saldoSimpanan(t, a.id, s))}</td>`).join('')}</tr></table>`;
    h += pin.length
      ? `<table><tr>${kolom(['Pinjaman', 'Sisa pokok', 'Tunggakan', 'Umur (hari)', 'Denda disarankan'])}</tr>${pin
          .map((p) => {
            const r = L.tagihan(D(), p.id, hi);
            return `<tr><td>${p.no}</td><td>${rp(r.sisaPokok)}</td><td class="${r.tunggakan ? 'no' : ''}">${rp(r.tunggakan)}</td><td>${r.umur}</td><td>${rp(r.dendaDisarankan)}</td></tr>`;
          })
          .join('')}</table>`
      : '<p class=c>Tidak ada pinjaman aktif.</p>';
    const awal = pin.filter((p) => p.saldoAwal);
    if (awal.length)
      h += `<p class=c>${awal.map((p) => `${p.no}: saldo awal ${rp(p.pokok)}, cair ${p.saldoAwal.tglCair || 'tidak diketahui'}, tenor ${p.saldoAwal.tenor || '?'} bulan; jadwal ${p.saldoAwal.dasar}.`).join('<br>')}</p>`;
    const bj = ((D().berjangka && D().berjangka.daftar) || []).filter((b) => b.anggotaId === a.id);
    if (bj.length)
      h += `<p class=c>Simpanan berjangka (register ${D().berjangka.tgl}): ${bj.length} bilyet, ${rp(bj.reduce((s, b) => s + b.saldo, 0))}</p>`;
    return h + (jenis === 'setoran' ? formSetoran(a, pin, hi) : formPenarikan(a, hi)) + '</div>';
  }
  /** Tab Slip: dua formulir (setoran, penarikan) yang bawaannya dikecilkan, lalu riwayat anggota terpilih. */
  function tabSlip() {
    const a = D().anggota.find((x) => x.id === S.aid);
    const opsi = D()
      .anggota.filter((x) => x.status !== 'keluar')
      .map((x) => `<option value="${esc(labelAng(x))}"></option>`)
      .join('');
    return (
      `<datalist id=daftarAng>${opsi}</datalist>` +
      kartuSlip('setoran', a) +
      kartuSlip('penarikan', a) +
      (a
        ? riwayat(
            D().trx.filter((x) => x.anggotaId === a.id),
            15,
          )
        : '')
    );
  }

  // ---------- Formulir slip ----------
  const KOP = {
    nama: 'KOPERASI DESA MERAH PUTIH "KALURAHAN SINDUADI"',
    no: 'NOMOR AHU-0001630.AH.01.38 TAHUN 2025',
    alamat: 'Jl. Magelang Km. 4,5 Kalurahan Sinduadi, Mlati, Sleman 55284',
    kota: 'Sinduadi',
  };
  /** Urutan pos mengikuti slip cetak. [label, kunci]; kunci kosong = belum tersedia di aplikasi. */
  const POS = {
    setoran: [
      ['Angsuran', 'angsPokok'],
      ['Jasa', 'angsJasa'],
      ['Simpanan Anggota', ''],
      ['Simpanan Pokok', 'pokok'],
      ['Simpanan Wajib', 'wajib'],
      ['Simpanan Sukarela', 'sukarela'],
      ['SIMAPAN', 'simapan'],
      ['Administrasi', 'adm'],
      ['Denda', 'denda'],
    ],
    penarikan: [
      ['Kredit', 'kredit'],
      ['Simpanan Anggota', ''],
      ['Simpanan Pokok', ''],
      ['Simpanan Wajib', ''],
      ['Simpanan Sukarela', 'sukarela'],
      ['SIMAPAN', 'simapan'],
      ['Bagi Hasil', ''],
    ],
  };
  const isian = (nama, extra) =>
    `<input name="${nama}" type="number" min="0" step="1" inputmode="numeric" data-a=hitung ${extra || ''}>`;
  const barisPos = (label, isi) => `<tr><td>${label}</td><td>${isi}</td></tr>`;
  const belum = '<span class=c>belum tersedia di aplikasi</span>';
  const kepalaSlip = (a, hi) =>
    `<p class=c>No. KTA <b>${esc(a.no)}</b> · ${esc(a.nama)} · ${esc(a.alamat || 'alamat belum diisi')} · No. Bukti dibuat otomatis</p><div class=baris>${inp('Tanggal', 'tgl', hi, 'date')}${inp('Kasir', 'kasir', S.kasir)}${cara()}</div>`;
  const kakiSlip = (aksi, label) =>
    `<p class=total>Jumlah: <span data-total>Rp 0</span></p><p class=c>Terbilang: <i data-bilang>-</i></p><button class=p data-a=${aksi}>${label}</button>`;

  function formSetoran(a, pin, hi) {
    let angs = '';
    if (!pin.length)
      angs =
        barisPos('Angsuran', '<span class=c>tidak ada pinjaman aktif</span>') +
        barisPos('Jasa', '<span class=c>-</span>');
    else {
      angs = barisPos(
        'Pinjaman',
        `<select name=pinjamanId>${pin.map((p) => `<option value="${p.id}">${p.no}</option>`).join('')}</select>`,
      );
      const m = ketik(pin[0]),
        mode = (apa, label, isi) =>
          `<tr data-mode=${apa} ${(apa === 'isian') === m ? '' : 'hidden'}><td>${label}</td><td>${isi}</td></tr>`;
      angs +=
        mode('isian', 'Angsuran (pokok)', isian('angsPokok')) +
        mode('isian', 'Jasa', isian('angsJasa')) +
        mode(
          'otomatis',
          'Angsuran + Jasa',
          isian('angsTotal') + ' <span class=c data-pratinjau>dibagi otomatis: jasa dulu, lalu pokok</span>',
        );
    }
    const lain = [
      ['Simpanan Pokok', 'pokok'],
      ['Simpanan Wajib', 'wajib'],
      ['Simpanan Sukarela', 'sukarela'],
      ['SIMAPAN', 'simapan'],
      ['Administrasi', 'adm'],
    ]
      .map(([l, k]) => barisPos(l, isian(k)))
      .join('');
    const denda = pin.length
      ? barisPos('Denda', isian('denda')) +
        barisPos(
          'Pelunasan dipercepat',
          `<input type=checkbox name=lunas data-a=hitung> <span class=c>melunasi sisa pokok; isi jasa yang disepakati:</span> ${isian('jasaLunas')}`,
        )
      : '';
    return `<div class=sf data-f data-slip=setoran>${kepalaSlip(a, hi)}<table class=slipf>${angs}${barisPos('Simpanan Anggota', belum)}${lain}${denda}</table>${kakiSlip('slipSetoran', 'Simpan slip setoran')}</div>`;
  }
  /** Apakah pokok dan jasa pinjaman ini diketik kasir. */
  const ketik = (p) => !!(p && (p.saldoAwal || D().param.bagiAngsuran === 'isian'));
  const cariPinjaman = (id) => D().pinjaman.find((x) => x.id === id);
  function aturMode(el) {
    const kartu = el.closest('[data-slip]');
    if (!kartu) return;
    const m = ketik(cariPinjaman(el.value));
    kartu.querySelectorAll('[data-mode]').forEach((r) => {
      r.hidden = (r.dataset.mode === 'isian') !== m;
      r.querySelectorAll('input').forEach((i) => {
        i.value = '';
      });
    });
  }
  function formPenarikan(a, hi) {
    const t = D().trx;
    const isi = POS.penarikan
      .map(([l, k]) =>
        barisPos(
          l,
          k === 'kredit'
            ? '<span class=c>lewat tab Pinjaman (Cairkan); slipnya terbit otomatis</span>'
            : k
              ? isian(k) + ` <span class=c>saldo ${rp(U.saldoSimpanan(t, a.id, k))}</span>`
              : belum,
        ),
      )
      .join('');
    return `<div class=sf data-f data-slip=penarikan>${kepalaSlip(a, hi)}<table class=slipf>${isi}</table>${kakiSlip('slipPenarikan', 'Simpan slip penarikan')}</div>`;
  }
  /** Isi formulir slip -> masukan untuk L.simpanSlip. */
  function bacaSlip(el) {
    const kartu = el.closest('[data-slip]'),
      f = ambil(el),
      jenis = kartu.dataset.slip;
    const n = (k) => angka(f[k]);
    const m = { jenis, anggotaId: S.aid, tgl: f.tgl, kasir: f.kasir, cara: f.cara, pos: {} };
    (jenis === 'setoran' ? ['pokok', 'wajib', 'sukarela', 'simapan', 'adm'] : ['sukarela', 'simapan']).forEach((k) => {
      m.pos[k] = n(k);
    });
    if (f.pinjamanId) {
      const manual = ketik(cariPinjaman(f.pinjamanId)),
        denda = n('denda');
      const ada = f.lunas || denda || (manual ? n('angsPokok') || n('angsJasa') : n('angsTotal'));
      if (ada)
        m.angsuran = {
          pinjamanId: f.pinjamanId,
          lunas: f.lunas,
          jasaLunas: n('jasaLunas'),
          denda,
          pokok: n('angsPokok'),
          jasa: n('angsJasa'),
          jumlah: n('angsTotal') + denda,
        };
    }
    return m;
  }
  /** Jumlah, terbilang, dan pratinjau pembagian angsuran. Menghitung dengan aturan yang sama pada salinan data. */
  function hitungSlip(el) {
    const kartu = el.closest('[data-slip]');
    if (!kartu) return;
    const m = bacaSlip(el);
    let total = Object.values(m.pos).reduce((s, v) => s + (v || 0), 0),
      info = '';
    const g = m.angsuran;
    if (g) {
      const p = D().pinjaman.find((x) => x.id === g.pinjamanId),
        bayar = U.totalBayar(p.id, D().trx);
      if (g.lunas) {
        total += p.pokok - bayar.pokok + g.jasaLunas + g.denda;
        info = 'pelunasan: pokok ' + rp(p.pokok - bayar.pokok) + ' + jasa ' + rp(g.jasaLunas);
      } else if (ketik(p)) total += g.pokok + g.jasa + g.denda;
      else {
        const r = U.alokasi(p.jadwal, bayar, g.jumlah, g.denda);
        total += g.jumlah;
        info =
          'pokok ' + rp(r.pokok) + ', jasa ' + rp(r.jasa) + (r.lebih > 0 ? ', MELEBIHI tagihan ' + rp(r.lebih) : '');
      }
    }
    $('[data-total]', kartu).textContent = rp(total);
    $('[data-bilang]', kartu).textContent = total > 0 ? kalimatRupiah(total) : '-';
    const pv = $('[data-pratinjau]', kartu);
    if (pv) pv.textContent = info || 'dibagi otomatis: jasa dulu, lalu pokok';
  }

  function terbilang(n) {
    const s = [
      '',
      'satu',
      'dua',
      'tiga',
      'empat',
      'lima',
      'enam',
      'tujuh',
      'delapan',
      'sembilan',
      'sepuluh',
      'sebelas',
    ];
    const t = (x) => {
      if (x < 12) return s[x];
      if (x < 20) return s[x - 10] + ' belas';
      if (x < 100) return s[Math.floor(x / 10)] + ' puluh ' + t(x % 10);
      if (x < 200) return 'seratus ' + t(x - 100);
      if (x < 1000) return s[Math.floor(x / 100)] + ' ratus ' + t(x % 100);
      if (x < 2000) return 'seribu ' + t(x - 1000);
      for (const [b, nm] of [
        [1e12, 'triliun'],
        [1e9, 'miliar'],
        [1e6, 'juta'],
        [1e3, 'ribu'],
      ])
        if (x >= b) return t(Math.floor(x / b)) + ' ' + nm + ' ' + t(x % b);
      return '';
    };
    return n === 0 ? 'nol' : t(n).replace(/\s+/g, ' ').trim();
  }
  const kalimatRupiah = (n) => {
    const x = terbilang(n) + ' rupiah';
    return x[0].toUpperCase() + x.slice(1);
  };
  const tglPanjang = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return (
      d +
      ' ' +
      [
        'Januari',
        'Februari',
        'Maret',
        'April',
        'Mei',
        'Juni',
        'Juli',
        'Agustus',
        'September',
        'Oktober',
        'November',
        'Desember',
      ][m - 1] +
      ' ' +
      y
    );
  };

  /** Lembar slip siap cetak dari transaksi tersimpan. */
  function htmlSlip(slipId) {
    const list = D().trx.filter((t) => t.slipId === slipId && !t.pembalik);
    const t0 = list[0],
      a = D().anggota.find((x) => x.id === t0.anggotaId);
    const jenis = t0.noBukti.startsWith('SS') ? 'setoran' : 'penarikan';
    const v = {};
    const tambah = (k, n) => {
      if (n) v[k] = (v[k] || 0) + n;
    };
    let catatan = '';
    list.forEach((t) => {
      if (t.jenis === 'angsur') {
        tambah('angsPokok', t.pokok);
        tambah('angsJasa', t.jasa);
        tambah('denda', t.denda);
      } else if (t.jenis === 'cair') {
        tambah('kredit', t.pokok);
        if (t.provisi || t.crk)
          catatan =
            'Potongan: provisi ' +
            rp(t.provisi) +
            ', Dana CRK ' +
            rp(t.crk) +
            '. Diterima ' +
            rp(t.pokok - t.provisi - t.crk) +
            '.';
      } else tambah(t.jenis === 'adm' ? 'adm' : t.sub, t.jumlah);
    });
    const total = Object.values(v).reduce((s, n) => s + n, 0);
    const dibalik = list.filter((t) => D().trx.some((b) => b.pembalikDari === t.id));
    const baris = POS[jenis]
      .filter(([, k]) => k !== 'denda' || v.denda)
      .map(
        ([l, k]) =>
          `<tr><td style="width:24px">${v[k] ? '&#9745;' : '&#9744;'}</td><td>${l}</td><td class=n>${v[k] ? rp(v[k]) : 'Rp'}</td></tr>`,
      )
      .join('');
    const ttd = (nama) =>
      `<div>${nama === 'Kasir' ? KOP.kota + ', ' + tglPanjang(t0.tgl) : '&nbsp;'}<i></i>${nama}${nama === 'Kasir' ? '<br>' + esc(t0.kasir) : ''}</div>`;
    return `<div class="slip ${jenis}"><div class=kop><div class=logo><div>KOPDES</div>MERAH PUTIH</div><div><h3>${KOP.nama}</h3><p>${KOP.no}</p><p>${KOP.alamat}</p></div></div>
      <div style="text-align:right;font-size:12px;margin-top:6px">No. Bukti: <b>${t0.noBukti}</b></div><h4>SLIP ${jenis.toUpperCase()}</h4>
      <table><tr><td style="width:150px">No. KTA</td><td>${esc(a.no)}</td></tr><tr><td>${jenis === 'setoran' ? 'Telah diterima dari' : 'Diterimakan Kepada'}</td><td>${esc(a.nama)}</td></tr><tr><td>Alamat</td><td>${esc(a.alamat)}</td></tr><tr><td>Cara</td><td>${t0.cara === 'bank' ? 'Bank' : 'Tunai'}</td></tr></table>
      <div style="font-size:13px;margin-top:6px">Untuk pembayaran</div><table>${baris}</table>
      <div class=jml>Jumlah <span>${rp(total)}</span></div><div class=bilang>Terbilang: ${kalimatRupiah(total)}</div>${catatan ? `<p style="font-size:12px;margin:6px 0 0">${catatan}</p>` : ''}
      ${dibalik.length ? `<div class=batal>${dibalik.length === list.length ? 'DIBATALKAN' : 'SEBAGIAN DIBATALKAN'} (transaksi pembalik)</div>` : ''}
      <div class=ttd>${ttd(jenis === 'setoran' ? 'Penyetor' : 'Penerima')}${ttd('Kasir')}</div></div>`;
  }
  function tampilSlip(slipId) {
    const e = $('#lembar');
    e.innerHTML = `<div class=tdk><button class=p data-a=cetak>Cetak / simpan PDF</button><button data-a=tutupSlip>Tutup</button></div>${htmlSlip(slipId)}`;
    e.hidden = false;
    document.body.classList.add('cetak-slip');
  }
  function tutupSlip() {
    const e = $('#lembar');
    e.hidden = true;
    e.innerHTML = '';
    document.body.classList.remove('cetak-slip');
  }
  async function jalanSlip(el) {
    const m = bacaSlip(el);
    S.kasir = m.kasir;
    const r = L.simpanSlip(D(), m, hariIni());
    if (await jalan(r, 'Slip ' + (r.noBukti || '') + ' tersimpan')) tampilSlip(r.slipId);
  }
  const URAI = {
    awal: 'Saldo awal',
    simpan: 'Setoran',
    tarik: 'Penarikan',
    cair: 'Pencairan',
    angsur: 'Angsuran',
    adm: 'Administrasi',
    setorBank: 'Setor ke bank',
  };
  function nilaiTrx(t) {
    return t.jenis === 'cair' ? t.pokok : t.jenis === 'angsur' ? t.pokok + t.jasa + (t.denda || 0) : t.jumlah;
  }
  /** Transaksi terbaru dulu; pos yang satu slip digabung menjadi satu baris. */
  function riwayat(list, maks) {
    if (!list.length) return '';
    const sudah = new Set(
      D()
        .trx.filter((x) => x.pembalikDari)
        .map((x) => x.pembalikDari),
    );
    const grup = new Map();
    list.forEach((t) => {
      const k = t.slipId ? t.slipId + (t.pembalik ? '-balik-' + t.tgl : '') : t.id;
      if (!grup.has(k)) grup.set(k, []);
      grup.get(k).push(t);
    });
    const baris = [...grup.values()]
      .reverse()
      .slice(0, maks || Infinity)
      .map((g) => {
        const t = g[0];
        const uraian = g
          .map(
            (x) =>
              `${URAI[x.jenis]}${x.sub ? ' ' + (x.sub === 'simapan' ? 'SIMAPAN' : x.sub) : ''}${g.length > 1 ? ': ' + rp(nilaiTrx(x)) : ''}`,
          )
          .join('<br>');
        let aksi = '';
        if (!t.pembalik && t.jenis !== 'awal' && g.some((x) => !sudah.has(x.id)))
          aksi = t.slipId
            ? `<button data-a=balikSlip data-id="${t.slipId}">Balik</button>`
            : `<button data-a=balik data-id="${t.id}">Balik</button>`;
        if (!t.pembalik && t.slipId) aksi += ` <button data-a=lihatSlip data-id="${t.slipId}">Slip</button>`;
        return `<tr><td>${t.tgl}</td><td class=c>${esc(t.noBukti || '-')}</td><td>${uraian}${t.pembalik ? ' <b class=no>(pembalik)</b>' : ''}</td><td class=c>${t.jenis === 'awal' ? '-' : t.cara === 'bank' ? 'bank' : 'tunai'}</td><td class=n>${rp(g.reduce((s, x) => s + nilaiTrx(x), 0))}</td><td>${esc(t.kasir)}</td><td>${aksi}</td></tr>`;
      });
    return `<div class=k><h4>Transaksi terakhir</h4><div style="overflow-x:auto"><table><tr>${kolom(['Tanggal', 'No. Bukti', 'Rincian', 'Cara', 'Jumlah', 'Kasir', ''])}</tr>${baris.join('')}</table></div></div>`;
  }

  function tabAnggota() {
    return `<div class=k data-f><h4>Anggota baru</h4><p class=c>Nomor anggota diisi manual dan harus sama dengan nomor di aplikasi POS. Nomor tidak bisa diubah setelah disimpan.</p><div class=baris>${inp('Nomor anggota (sama dengan POS)', 'no', '')}${inp('Nama', 'nama', '')}${inp('Alamat', 'alamat', '')}${inp('Telepon', 'telepon', '')}${inp('Tanggal masuk', 'tglMasuk', hariIni(), 'date')}<button class=p data-a=anggotaBaru>Daftarkan</button></div></div>
    <div class=k><table><tr>${kolom(['No', 'Nama', 'Alamat', 'Telepon', 'Status'])}</tr>${
      D()
        .anggota.map(
          (a) =>
            `<tr><td>${esc(a.no)}</td><td>${esc(a.nama)}</td><td>${esc(a.alamat)}</td><td>${esc(a.telepon)}</td><td><select data-a=status data-id="${a.id}">${['aktif', 'tidak aktif', 'keluar'].map((s) => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`,
        )
        .join('') || '<tr><td colspan=5 class=c>Belum ada anggota.</td></tr>'
    }</table></div>`;
  }

  function simulasi(f) {
    try {
      const j = U.jadwal({
        pokok: angka(f.pokok),
        tenor: angka(f.tenor),
        metode: f.metode,
        suku: angka(f.suku) / 100,
        tglCair: f.tgl || hariIni(),
      });
      return `<table><tr>${kolom(['Ke', 'Jatuh tempo', 'Pokok', 'Jasa', 'Angsuran'])}</tr>${j.map((a) => `<tr><td>${a.ke}</td><td>${a.jatuhTempo}</td><td class=n>${rp(a.pokok)}</td><td class=n>${rp(a.jasa)}</td><td class=n>${rp(a.pokok + a.jasa)}</td></tr>`).join('')}<tr><th colspan=2>Jumlah</th><th class=n>${rp(j.reduce((s, a) => s + a.pokok, 0))}</th><th class=n>${rp(j.reduce((s, a) => s + a.jasa, 0))}</th><th class=n>${rp(j.reduce((s, a) => s + a.pokok + a.jasa, 0))}</th></tr></table>`;
    } catch (e) {
      return '<p class=c>Isi pokok, tenor, dan suku untuk melihat simulasi.</p>';
    }
  }
  function tabPinjaman() {
    const P = D().param,
      STAT = { diajukan: 'Diajukan', disetujui: 'Disetujui', aktif: 'Aktif', lunas: 'Lunas', ditolak: 'Ditolak' };
    const aksi = (p) =>
      p.status === 'diajukan'
        ? `<button data-a=setuju data-id="${p.id}">Setujui</button> <button data-a=tolakP data-id="${p.id}">Tolak</button>`
        : p.status === 'disetujui'
          ? `<button class=p data-a=cairkan data-id="${p.id}">Cairkan</button>`
          : '';
    return `<div class=k data-f><h4>Pengajuan pinjaman (perorangan)</h4><div class=baris><label>Anggota<select name=anggotaId>${opsiAnggota()}</select></label>${inp('Pokok (Rp)', 'pokok', '', 'number', 'min=1 data-a=sim')}${inp('Tenor (bulan)', 'tenor', 10, 'number', 'min=1 data-a=sim')}<label>Metode<select name=metode data-a=sim><option value=flat>Flat</option><option value=efektif>Efektif</option><option value=anuitas>Anuitas</option></select></label>${inp('Jasa per bulan (%)', 'suku', P.sukuBawaan * 100, 'number', 'step=0.01 min=0 data-a=sim')}${inp('Tanggal', 'tgl', hariIni(), 'date')}${inp('Pengaju', 'pengaju', S.kasir)}<button class=p data-a=ajukan>Ajukan</button></div><div id=sim>${simulasi({ pokok: 0, tenor: 0, metode: 'flat', suku: 0 })}</div></div>
    <div class=k><h4>Daftar pinjaman</h4><table><tr>${kolom(['No', 'Anggota', 'Pokok', 'Tenor', 'Metode', 'Status', 'Pengaju / penyetuju', ''])}</tr>${
      D()
        .pinjaman.map(
          (p) =>
            `<tr><td>${p.no}</td><td>${esc(anggotaNama(p.anggotaId))}</td><td class=n>${rp(p.pokok)}</td><td>${p.tenor}</td><td>${p.metode}</td><td>${STAT[p.status]}</td><td class=c>${esc(p.pengaju)} / ${esc(p.penyetuju || '-')}</td><td>${aksi(p)}</td></tr>`,
        )
        .join('') || '<tr><td colspan=8 class=c>Belum ada pinjaman.</td></tr>'
    }</table><p class=c>Pencairan: potong provisi ${P.provisiPersen}% dan Dana CRK ${P.crkPersen}% dari pokok. Persetujuan harus oleh orang lain dari pengaju, dan kasir pencairan berbeda dari keduanya.</p></div>`;
  }

  function tabKas() {
    const tgl = S.tglKas || hariIni(),
      t = D().trx.filter((x) => x.tgl === tgl && x.jenis !== 'awal'),
      tutup = D().tutup[tgl];
    return `<div class=k data-f><div class=baris>${inp('Tanggal', 'tgl', tgl, 'date', 'data-a=tglKas')}</div>
    <p>Saldo kas tunai menurut sistem sampai tanggal ini: <b>${rp(L.kasTunaiSampai(D(), tgl))}</b>${D().template ? '' : ' <span class=no>(saldo awal kas belum diketahui: impor template di tab Pertukaran)</span>'} ${tutup ? `· <b class=ok>Ditutup oleh ${esc(tutup.kasir)}</b> (fisik ${rp(tutup.saldoFisik)}, selisih ${rp(tutup.selisih)})` : '· <span class=no>belum ditutup</span>'}</p></div>
    ${
      tutup
        ? ''
        : `<div class=k data-f><h4>Setor kas ke bank</h4><div class=baris><input type=hidden name=tgl value="${tgl}">${inp('Jumlah (Rp)', 'jumlah', '', 'number', 'min=1')}${inp('Kasir', 'kasir', S.kasir)}<button data-a=setorBank>Catat setoran</button></div></div>
    <div class=k data-f><h4>Tutup kas</h4><div class=baris><input type=hidden name=tgl value="${tgl}">${inp('Uang tunai fisik (Rp)', 'saldoFisik', '', 'number', 'min=0')}${inp('Kasir', 'kasir', S.kasir)}${inp('Alasan selisih', 'alasan', '')}<button class=p data-a=tutup>Tutup kas</button></div><p class=c>Setelah ditutup, transaksi tanggal ini terkunci. Koreksi lewat transaksi pembalik pada tanggal yang masih terbuka.</p></div>`
    }
    ${riwayat(t)}<div class=k><h4>Hari yang sudah ditutup</h4>${
      Object.keys(D().tutup)
        .sort()
        .reverse()
        .map((d) => `<span class=c>${d}</span> `)
        .join('') || '<span class=c>Belum ada.</span>'
    }</div>`;
  }

  const unduh = (nama, obj, tipe) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2)], { type: tipe || 'application/json' }),
    );
    a.download = nama;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  function tabLaporan() {
    const t = D().trx,
      hi = hariIni();
    const baris = D().anggota.map((a) => ({
      a,
      p: U.saldoSimpanan(t, a.id, 'pokok'),
      w: U.saldoSimpanan(t, a.id, 'wajib'),
      s: U.saldoSimpanan(t, a.id, 'sukarela'),
      m: U.saldoSimpanan(t, a.id, 'simapan'),
    }));
    const tot = baris.reduce((s, r) => ({ p: s.p + r.p, w: s.w + r.w, s: s.s + r.s, m: s.m + r.m }), {
      p: 0,
      w: 0,
      s: 0,
      m: 0,
    });
    const akt = D()
      .pinjaman.filter((p) => p.status === 'aktif')
      .map((p) => ({ p, r: L.tagihan(D(), p.id, hi) }));
    return `<div class="baris tdk"><button class=p data-a=cetak>Cetak / simpan PDF</button></div>
    <div class=k><h4>Rekap simpanan (${hi})</h4><table><tr>${kolom(['Anggota', 'Pokok', 'Wajib', 'Sukarela', 'SIMAPAN'])}</tr>${baris.map((r) => `<tr><td>${esc(r.a.no + ' ' + r.a.nama)}</td><td class=n>${rp(r.p)}</td><td class=n>${rp(r.w)}</td><td class=n>${rp(r.s)}</td><td class=n>${rp(r.m)}</td></tr>`).join('')}<tr><th>Jumlah</th><th class=n>${rp(tot.p)}</th><th class=n>${rp(tot.w)}</th><th class=n>${rp(tot.s)}</th><th class=n>${rp(tot.m)}</th></tr></table></div>
    <div class=k><h4>Rekap pinjaman aktif</h4><table><tr>${kolom(['Pinjaman', 'Anggota', 'Sisa pokok', 'Tunggakan', 'Umur (hari)'])}</tr>${akt.map(({ p, r }) => `<tr><td>${p.no}</td><td>${esc(anggotaNama(p.anggotaId))}</td><td class=n>${rp(r.sisaPokok)}</td><td class="n ${r.tunggakan ? 'no' : ''}">${rp(r.tunggakan)}</td><td>${r.umur}</td></tr>`).join('') || '<tr><td colspan=5 class=c>Tidak ada.</td></tr>'}</table></div>
    <div class=k><h4>Daftar tunggakan untuk penagihan</h4><table><tr>${kolom(['Pinjaman', 'Anggota', 'Telepon', 'Tunggakan', 'Umur (hari)'])}</tr>${
      akt
        .filter((x) => x.r.tunggakan > 0)
        .sort((x, y) => y.r.umur - x.r.umur)
        .map(({ p, r }) => {
          const a = D().anggota.find((z) => z.id === p.anggotaId);
          return `<tr><td>${p.no}</td><td>${esc(a.nama)}</td><td>${esc(a.telepon)}</td><td class=n>${rp(r.tunggakan)}</td><td>${r.umur}</td></tr>`;
        })
        .join('') || '<tr><td colspan=5 class=c>Tidak ada tunggakan.</td></tr>'
    }</table></div>`;
  }

  /** Nama bagian rentang untuk berkas: 'YYYY-MM' bila satu bulan penuh, selain itu 'dari_sampai'. */
  const namaRentang = (dari, sampai) => {
    const a = String(dari).slice(0, 7), akhir = new Date(+a.slice(0, 4), +a.slice(5, 7), 0).getDate();
    return dari === a + '-01' && sampai === a + '-' + String(akhir).padStart(2, '0') ? a : dari + '_' + sampai;
  };
  /** Memeriksa lalu memasang template (COA, pemetaan, saldo referensi); false bila ditolak. */
  async function muatTemplate(T) {
    if (!T || T.app !== 'kdmp-usp-template' || T.versi !== 1 || !T.pemetaan || !T.coa || !T.periode) {
      pesan('Bukan template USP v1.', true);
      return false;
    }
    const awas = L.periksaTemplat(D(), T, hariIni());
    if (
      awas.length &&
      !confirm('Perhatian sebelum memuat template:\n\n' + awas.join('\n\n') + '\n\nTetap muat template?')
    )
      return false;
    D().template = T;
    return true;
  }
  /** Rentang berkas "untuk dibagikan": satu bulan penuh sesuai template (acuan dari KDMP Akuntansi). */
  function rentangBulan() {
    const T = D().template;
    if (!T) return null;
    const bln = T.periode.tahun + '-' + String(T.periode.bulan).padStart(2, '0');
    return { dari: bln + '-01', sampai: bln + '-' + String(new Date(Date.UTC(T.periode.tahun, T.periode.bulan, 0)).getUTCDate()).padStart(2, '0') };
  }
  function kotakRingkas() {
    return `<div class=k><h4>Daftar anggota untuk POS</h4><p class=c>Berkas berisi nomor, nama, dan status anggota (${D().anggota.length} anggota), <b>tanpa alamat, telepon, simpanan, atau pinjaman dan tidak terenkripsi</b>. Impor di POS: Sinkron &amp; Backup › Impor dari aplikasi lain. POS memakai daftar ini untuk menautkan pelanggan ke anggota.</p><button class=p data-a=ringkasPos>Unduh daftar anggota untuk POS</button></div>`;
  }
  /** Restore dari backup kdmp-db USP: harus memuat bagian anggota dan simpanpinjam; mengganti semua data di perangkat ini (USP satu perangkat). */
  async function pulihkanDb(teks) {
    const rev = D().rev | 0;
    const r = await DBS.periksa(teks, { aksi: 'restore', app: DBS.APP.usp, revLokal: { anggota: rev, simpanpinjam: rev } });
    if (!r.ok) return pesan(r.galat[0], true);
    const bA = r.berkas.bagian.find((x) => x.nama === 'anggota'),
      bS = r.berkas.bagian.find((x) => x.nama === 'simpanpinjam');
    if (!bA || !bS) return pesan('Backup USP ini tidak lengkap: bagian anggota atau simpan pinjam tidak ada.', true);
    if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap restore?')) return;
    const sandi = prompt('Kata sandi backup itu:');
    if (!sandi) return;
    if (!confirm('Restore akan MENGGANTI semua data di browser ini. Lanjutkan?')) return;
    try {
      const x = await SIMPAN.bukaRekaman(bA.terenkripsi, sandi);
      const y = await SIMPAN.dekripsiDengan(x.k, bS.terenkripsi);
      const h = L.susunData(x.data, y);
      if (!h.ok) return pesan(h.galat, true);
      await SIMPAN.tulis(x.k, h.data);
      S.k = x.k;
      S.data = h.data;
      pesan('Data dipulihkan');
      render();
    } catch (e) {
      pesan('Gagal: kata sandi salah atau berkas rusak.', true);
    }
  }
  function idPerangkat() {
    try {
      let x = localStorage.getItem('kdmp-usp-perangkat');
      if (!x) localStorage.setItem('kdmp-usp-perangkat', (x = DBS.idPerangkat()));
      return x;
    } catch (e) {
      return DBS.idPerangkat();
    }
  }
  /** Panel pratinjau: isi berkas dilihat dulu, bisa disalin ke Excel atau diketik manual di KDMP Akuntansi, baru dibuat. */
  function panelPratinjau() {
    const p = S.pra;
    if (!p) return '';
    const o = p.o,
      t = PRA.total(o.jurnal),
      basi = p.rev !== (D().rev | 0);
    return `<div class=praPanel><strong>Pratinjau jurnal ${esc(p.f.dari)} s.d. ${esc(p.f.sampai)}</strong>
<p class=${t.seimbang ? 'ok' : 'no'}>${t.baris} baris jurnal · debit ${PRA.rp(t.debit)} · kredit ${PRA.rp(t.kredit)} · ${t.seimbang ? 'seimbang' : 'TIDAK SEIMBANG'}</p>
${basi ? '<p class=no>Data berubah sejak pratinjau dibuat. Buka pratinjau lagi sebelum membuat berkas.</p>' : ''}
<h5>Ringkasan per hari</h5>${PRA.html(PRA.perHari(o.jurnal).map((x) => ({ d: x.d, baris: x.baris, db: x.debit, kr: x.kredit })), [['d', 'Tanggal'], ['baris', 'Baris', 'n'], ['db', 'Debit', 'n'], ['kr', 'Kredit', 'n']])}
<h5>Jurnal</h5>${PRA.html(o.jurnal, PRA.JURNAL, { kelompok: 'no' })}
<p class=c>Untuk memasukkan manual di KDMP Akuntansi: tab Jurnal, satu No Bukti per kelompok, isi komponen arus kas pada baris kas atau bank. Berkas ini tidak berisi data per anggota.</p>
<button data-a=pratinjauSalin>Salin untuk Excel</button> <button data-a=pratinjauCsv>Unduh CSV (hanya untuk dilihat)</button> ${/^https?:$/.test(location.protocol) ? `<button class=p data-a=serah ${basi || !t.seimbang ? 'disabled' : ''}>Jurnalkan ke Akuntansi (perangkat ini)</button> ` : ''}${(() => { const b = `<button ${/^https?:$/.test(location.protocol) ? '' : 'class=p '}data-a=ekspor ${basi || !t.seimbang ? 'disabled' : ''}>Buat jurnal-usp (kirim ke Akuntansi)</button>`; return /^https?:$/.test(location.protocol) && ((globalThis.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || /[?&]pwa=1/.test(location.search)) ? `<details><summary>Lanjutan: kirim lewat berkas (untuk Bendahara)</summary>${b}</details>` : b; })()} <button data-a=pratinjauTutup>Tutup</button></div>`;
  }
  function kotakBagikan() {
    const T = D().template,
      r = rentangBulan();
    let h = '<div class=k><h4>Kirim jurnal ke KDMP Akuntansi (jurnal-usp)</h4>';
    if (!T)
      return (
        h +
        '<p class=no>Belum ada acuan dari KDMP Akuntansi. Impor backup-akuntansi-usp di bagian "Impor dari aplikasi lain" di bawah.</p></div>'
      );
    const buka = L.hariBelumTutup(D(), r.dari, r.sampai);
    h += `<p class=ok>Template ${esc(T.idTemplat)} · ${esc(T.koperasi || '')} · periode ${r.dari.slice(0, 7)} · posisi saldo ${T.posisiSaldo}</p>
<p class=c>Berisi jurnal ringkas dan total kontrol bulan ${r.dari.slice(0, 7)}, <b>tanpa data per anggota dan tidak terenkripsi</b>. Dibuat dari transaksi, tidak diketik. Impor di KDMP Akuntansi idempoten dan tidak menyentuh jurnal manual.</p>
${buka.length ? `<p class=no>Kas belum ditutup pada: ${buka.join(', ')}. Tutup kas hari itu dulu di tab Kas Harian.</p>` : '<p class=ok>Semua hari bertransaksi sudah ditutup.</p>'}
<button class=p data-a=pratinjau ${buka.length ? 'disabled' : ''}>Pratinjau jurnal</button>${panelPratinjau()}`;
    h += `<h5>Riwayat berkas yang dibuat</h5><table><tr>${kolom(['Batch', 'Rentang', 'Dibuat', 'Checksum'])}</tr>${
      D()
        .batch.slice()
        .reverse()
        .map(
          (b) =>
            `<tr><td class=c>${esc(b.idBatch.slice(0, 8))}</td><td>${b.dari} s.d. ${b.sampai}</td><td>${esc(b.dibuat.slice(0, 16))}</td><td class=c>${esc(b.checksum.slice(0, 12))}…</td></tr>`,
        )
        .join('') || '<tr><td colspan=4 class=c>Belum ada.</td></tr>'
    }</table></div>`;
    return h;
  }
  function tabPertukaran() {
    const T = D().acuan && D().acuan.akuntansi;
    return `<div class=k><h4>Backup lengkap (backup-usp)</h4><p class=c>Berkas bernama <b>backup-usp-tttt-bb-hh.json</b>. Menyimpan seluruh data USP ke satu berkas terenkripsi (revisi ${D().rev | 0}) untuk cadangan. Untuk mengembalikan data USP, gunakan Restore dari berkas ini. Berkas ini tidak untuk diimpor KDMP Akuntansi; untuk itu pakai "Backup untuk dibagikan".</p><button class=p data-a=backup>Unduh backup lengkap</button></div>
    ${kotakBagikan()}
    ${kotakRingkas()}
    <div class=k><h4>Restore</h4><p class=c>Mengembalikan seluruh data USP dari backup USP sendiri. <b>Mengganti semua data di browser ini.</b> Backup aplikasi lain ditolak.</p><label>Berkas backup USP <input type=file accept=.json data-a=pulihkan></label></div>
    <div class=k><h4>Impor dari aplikasi lain</h4><p class=c>Pilih berkas <b>backup-akuntansi-usp-tttt-bb-hh.json</b>, yaitu backup Akuntansi unit USP (Akuntansi › unit USP › Backup). Dipakai sebagai template: COA dan pemetaan akun. Data USP tidak diubah selain bagian itu.${T ? ' Terakhir diimpor: revisi ' + T.rev + ', ' + T.waktu.slice(0, 10) + '.' : ' Belum pernah diimpor.'}</p><label>Berkas backup aplikasi lain <input type=file accept=.json data-a=imporApp></label></div>`;
  }
  function tabPengaturan() {
    const P = D().param;
    return `<div class=k data-f><h4>Parameter</h4><div class=baris>${inp('Provisi (% dari pokok)', 'provisiPersen', P.provisiPersen, 'number', 'step=0.01 min=0')}${inp('Dana CRK (% dari pokok)', 'crkPersen', P.crkPersen, 'number', 'step=0.01 min=0')}${inp('Jasa bawaan per bulan (%)', 'suku', P.sukuBawaan * 100, 'number', 'step=0.01 min=0')}<label>Denda<select name=dendaMode><option value="" ${!P.denda ? 'selected' : ''}>Tidak ada (nol)</option><option value=tetap ${P.denda && P.denda.mode === 'tetap' ? 'selected' : ''}>Nominal tetap</option><option value=persen ${P.denda && P.denda.mode === 'persen' ? 'selected' : ''}>Persen per hari dari tunggakan</option></select></label>${inp('Nilai denda (Rp atau %)', 'dendaNilai', P.denda ? (P.denda.mode === 'persen' ? P.denda.nilai * 100 : P.denda.nilai) : 0, 'number', 'step=0.01 min=0')}<label>Pembagian angsuran<select name=bagiAngsuran><option value=otomatis ${P.bagiAngsuran !== 'isian' ? 'selected' : ''}>Otomatis: jasa dulu, lalu pokok</option><option value=isian ${P.bagiAngsuran === 'isian' ? 'selected' : ''}>Mengikuti isian slip (pokok dan jasa diketik)</option></select></label><label>Anggota tidak aktif boleh bertransaksi <input type=checkbox name=izin ${P.izinkanTidakAktif ? 'checked' : ''}></label><button class=p data-a=param>Simpan parameter</button></div><p class=c>Denda bernilai nol sampai pengurus menetapkan kebijakannya. SIMAPAN bisa disetor dan ditarik lewat slip; potongan otomatis saat pencairan belum ada karena aturannya belum dipastikan.</p></div>
    <div class=k><h4>Cadangan</h4><p class=c>Backup, restore, dan impor dari aplikasi lain ada di tab Pertukaran.</p></div>
    <div class=k><h4>Reset aplikasi</h4><p class=c>Menghapus <b>semua data USP</b> di browser ini dan kembali ke layar awal. Tidak bisa dibatalkan. Unduh backup di tab Pertukaran lebih dulu bila data masih dibutuhkan. Anda akan diminta mengetik HAPUS.</p><button type=button data-a=reset style="color:var(--m);border-color:var(--m)">Reset dan hapus semua data</button></div>
    <div class=k><h4>Log audit (50 terakhir)</h4><table><tr>${kolom(['Waktu', 'Oleh', 'Aksi', 'Rincian'])}</tr>${D()
      .audit.slice(-50)
      .reverse()
      .map(
        (a) =>
          `<tr><td class=c>${esc(a.ts.slice(0, 19).replace('T', ' '))}</td><td>${esc(a.oleh)}</td><td>${esc(a.aksi)}</td><td class=c>${esc(a.detail)}</td></tr>`,
      )
      .join('')}</table></div>`;
  }

  // ---------- Formulir/kartu: bawaan mengecil; buka, kecilkan, maksimalkan ----------
  /** Kunci kartu = tab + judul (+ urutan bila judul kembar), supaya status bertahan saat layar digambar ulang. */
  function hiasKartu() {
    const st = S.kartu || (S.kartu = { buka: {}, maks: null }),
      n = {};
    document.querySelectorAll('main .k').forEach((k) => {
      const h = k.querySelector('h3,h4');
      if (!h) return;
      const j = h.textContent.trim();
      n[j] = (n[j] || 0) + 1;
      k.dataset.kj = S.tab + '|' + j + '|' + n[j];
      const bar = document.createElement('div');
      bar.className = 'kbar tdk';
      bar.dataset.a = 'kartu'; // ketuk judul = buka/kecilkan, sama seperti POS; tombol di dalamnya tetap lebih dulu
      bar.innerHTML =
        '<b>' +
        esc(j) +
        '</b><span><button type=button data-a=kecil></button><button type=button data-a=maks></button></span>';
      h.hidden = true;
      k.insertBefore(bar, k.firstChild);
      segarKartu(k);
    });
  }
  function segarKartu(k) {
    const st = S.kartu,
      key = k.dataset.kj,
      kecil = !st.buka[key] && st.maks !== key,
      maks = st.maks === key,
      b = k.querySelectorAll('.kbar button');
    k.classList.toggle('kecil', kecil);
    k.classList.toggle('maks', maks);
    b[0].textContent = kecil ? '+' : '\u2013';
    b[0].title = kecil ? 'Buka formulir' : 'Kecilkan formulir';
    b[1].textContent = maks ? '\u2750' : '\u25a1';
    b[1].title = maks ? 'Pulihkan ukuran' : 'Maksimalkan formulir';
  }
  function ubahKartu(el, jenis) {
    const k = el.closest('.k'),
      st = S.kartu,
      key = k.dataset.kj;
    if (jenis === 'kecil') {
      if (st.buka[key]) {
        delete st.buka[key];
        if (st.maks === key) st.maks = null;
      } else st.buka[key] = 1;
    } else {
      const lama = st.maks && document.querySelector('main .k[data-kj="' + st.maks.replace(/"/g, '\\"') + '"]');
      st.maks = st.maks === key ? null : key;
      if (st.maks) st.buka[key] = 1;
      if (lama) segarKartu(lama);
    }
    segarKartu(k);
  }

  function render() {
    const isi = {
      Slip: tabSlip,
      Anggota: tabAnggota,
      Pinjaman: tabPinjaman,
      'Kas Harian': tabKas,
      Laporan: tabLaporan,
      Impor: tabImpor,
      Pertukaran: tabPertukaran,
      Pengaturan: tabPengaturan,
    }[S.tab]();
    $('#akar').innerHTML =
      `<header><b>USP · Koperasi Merah Putih</b><button data-a=keluar>Kunci</button></header><nav class=tdk>${TABS.map((t) => `<button data-a=tab data-id="${t}" class="${t === S.tab ? 'on' : ''}">${t}</button>`).join('')}</nav><main>${isi}</main>`;
    hiasKartu();
    const n = !S.aid && [...document.querySelectorAll('.namaAng')].find((x) => x.offsetParent);
    if (n) n.focus();
  }

  // ---------- Impor saldo awal ----------
  /** Lembar bawaan: nama bulan paling akhir yang ada di berkas; salinan seperti "(2)" tidak dipilih otomatis. */
  function lembarBawaan(daftar) {
    const bulan = [
      'JANUARI',
      'FEBRUARI',
      'MARET',
      'APRIL',
      'MEI',
      'JUNI',
      'JULI',
      'AGUSTUS',
      'SEPTEMBER',
      'OKTOBER',
      'NOVEMBER',
      'DESEMBER',
    ];
    const urut = (n) => bulan.indexOf(n.trim().toUpperCase());
    return daftar.slice().sort((a, b) => urut(b) - urut(a))[0];
  }
  async function muatBerkas(el, jenis) {
    const b = el.files[0];
    el.value = '';
    if (!b) return;
    pesan('Membaca ' + b.name + ' ...');
    try {
      const buku = await I.bacaXlsx(await b.arrayBuffer());
      S.impor[jenis] = { berkas: b.name, buku, pembulatan: 'dekat' };
      await pilihLembar(jenis, lembarBawaan(buku.lembar));
    } catch (e) {
      delete S.impor[jenis];
      render();
      pesan('Berkas tidak bisa dibaca: ' + e.message, true);
    }
  }
  async function pilihLembar(jenis, nama) {
    const x = S.impor[jenis];
    try {
      const hasil = (jenis === 'kartu' ? I.uraiKartu : I.uraiBerjangka)(await x.buku.baca(nama));
      Object.assign(x, { lembar: nama, hasil, tgl: hasil.ok ? hasil.tglSaran : '' });
      render();
      $('#pesan').style.display = 'none';
    } catch (e) {
      pesan('Lembar tidak bisa dibaca: ' + e.message, true);
    }
  }
  const pilihanLembar = (x, aksi) =>
    `<label>Lembar<select data-a=${aksi}>${x.buku.lembar.map((n) => `<option ${n === x.lembar ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  const daftarMasalah = (m) =>
    m.length
      ? `<details open><summary class=no><b>${m.length} hal perlu diperiksa</b></summary><div style="max-height:260px;overflow:auto"><table><tr>${kolom(['Baris Excel', 'Nama', 'Keterangan'])}</tr>${m.map((x) => `<tr><td>${x.baris}</td><td>${esc(x.nama)}</td><td>${esc(x.pesan)}</td></tr>`).join('')}</table></div></details>`
      : '';
  const nol = (n) => (n == null ? '<span class=c>-</span>' : rp(n));

  function pratinjauKartu(x) {
    if (!x.hasil.ok) return `<p class=no>${esc(x.hasil.galat)}</p>`;
    const r = I.rencanaKartu(D(), x.hasil, { tgl: x.tgl, pembulatan: x.pembulatan, hariIni: hariIni() });
    const J = r.jumlah,
      adaAcuan = r.banding.some((b) => b.acuan != null);
    const beda = (a, b) =>
      b == null ? '' : a === b ? ' <b class=ok>cocok</b>' : `<br><span class=no>selisih ${rp(a - b)}</span>`;
    const posisi = D().template && D().template.posisiSaldo;
    const peringatan = [];
    if (x.tgl && x.tgl < hariIni().slice(0, 8) + '01')
      peringatan.push(
        'Posisi saldo ' +
          x.tgl +
          ' lebih lama dari akhir bulan lalu. Semua transaksi sesudah tanggal itu harus dicatat di aplikasi, atau pakai kartu bulan yang lebih baru.',
      );
    if (!D().template)
      peringatan.push('Template KDMP Akuntansi belum dimuat, jadi saldo belum bisa dicocokkan dengan Buku Besar.');
    else if (posisi && x.tgl && posisi !== x.tgl)
      peringatan.push(
        'Posisi saldo template ' + posisi + ' berbeda dari posisi impor ' + x.tgl + '. Keduanya sebaiknya sama.',
      );
    return `<div class=baris>${inp('Posisi saldo per tanggal', 'tgl', x.tgl, 'date', 'data-a=opsiKartu')}<label>Rupiah pecahan<select name=pembulatan data-a=opsiKartu><option value=dekat ${x.pembulatan === 'dekat' ? 'selected' : ''}>Bulatkan ke terdekat</option><option value=bawah ${x.pembulatan === 'bawah' ? 'selected' : ''}>Bulatkan ke bawah</option></select></label></div>
      ${r.galat.map((g) => `<p class=no><b>${esc(g)}</b></p>`).join('')}${peringatan.map((g) => `<p class=no>${esc(g)}</p>`).join('')}
      <p><b>${r.daftar.length}</b> anggota (${J.baru} baru, ${J.cocok} sudah ada) · <b>${J.pinjaman}</b> pinjaman berjalan · selisih pembulatan ${r.selisihBulat.toLocaleString('id-ID')} rupiah</p>
      <div style="overflow-x:auto"><table><tr><th>Akun</th><th class=n>Akan diimpor</th><th class=n>Baris JUMLAH di Excel</th><th class=n>Template KDMP Akuntansi</th></tr>${r.banding.map((b) => `<tr><td>${b.label}</td><td class=n>${rp(b.impor)}</td><td class=n>${nol(b.berkas)}${beda(b.impor, b.berkas)}</td><td class=n>${nol(b.acuan)}${beda(b.impor, b.acuan)}</td></tr>`).join('')}</table></div>
      <p class=c>Jadwal pinjaman: ${J.perkiraan} diperkirakan dari tanggal cair dan tenor, ${J['lewat tempo']} sudah lewat tempo, ${J['tidak diketahui']} tanpa tanggal atau tenor (tidak dihitung menunggak). Jadwal hanya memuat sisa pokok; jasa diketik kasir saat angsuran.</p>
      ${r.bagiHasil ? `<p class=c>Kolom jasa SIMAPAN di kartu (${rp(r.bagiHasil)}) tidak diimpor: aplikasi belum punya rekening bagi hasil.</p>` : ''}
      <p class=c>Semua anggota baru berstatus "aktif". Ubah status di tab Anggota bila perlu.</p>
      ${daftarMasalah(r.masalah)}
      <div class=baris>${inp('Petugas impor', 'oleh', S.kasir)}${r.masalah.length || (adaAcuan && r.banding.some((b) => b.acuan != null && b.acuan !== b.impor)) ? '<label>Masalah dan selisih sudah diperiksa<input type=checkbox name=setuju></label>' : ''}<button class=p data-a=terapkanKartu ${r.galat.length ? 'disabled' : ''}>Impor saldo awal</button></div>`;
  }
  function tabImpor() {
    const s = D().saldoAwal,
      x = S.impor.kartu,
      j = S.impor.jangka,
      reg = D().berjangka;
    let h = '<div class=k data-f><h4>1. Saldo awal simpanan dan pinjaman (kartu anggota)</h4>';
    if (s)
      h += `<p class=ok><b>Sudah diimpor</b>: ${esc(s.berkas)}, lembar ${esc(s.lembar)}, posisi ${s.tgl}, oleh ${esc(s.oleh)}.</p><p>${s.anggota} anggota · ${s.pinjaman} pinjaman</p><table><tr>${kolom(['Akun', 'Saldo awal'])}</tr>${[
        ['Simpanan pokok', 'pokok'],
        ['Simpanan wajib', 'wajib'],
        ['Simpanan sukarela', 'sukarela'],
        ['SIMAPAN', 'simapan'],
        ['Kredit anggota', 'kredit'],
      ]
        .map(([l, k]) => `<tr><td>${l}</td><td class=n>${rp(s.total[k])}</td></tr>`)
        .join(
          '',
        )}</table>${daftarMasalah(s.masalah)}<p><button data-a=batalImpor>Batalkan impor ini</button> <span class=c>hanya bisa selama belum ada transaksi atas anggota hasil impor</span></p>`;
    else {
      h += `<p class=c>Berkas kartu anggota (.xlsx), misalnya KTAnggota.xlsx. Berkas dibaca di perangkat ini saja. Unduh backup lengkap di tab Pertukaran sebelum mengimpor.</p><div class=baris><label>Berkas Excel<input type=file accept=.xlsx data-a=berkasKartu></label>${x ? pilihanLembar(x, 'lembarKartu') : ''}</div>`;
      if (x) h += pratinjauKartu(x);
    }
    h +=
      '</div><div class=k data-f><h4>2. Register simpanan berjangka (Simpanan Anggota)</h4><p class=c>Hanya daftar untuk dilihat. Setoran, pencairan, dan bagi hasil berjangka belum bisa dicatat.</p>';
    h += `<div class=baris><label>Berkas Excel<input type=file accept=.xlsx data-a=berkasJangka></label>${j ? pilihanLembar(j, 'lembarJangka') : ''}</div>`;
    if (j && !j.hasil.ok) h += `<p class=no>${esc(j.hasil.galat)}</p>`;
    else if (j) {
      const tot = j.hasil.daftar.reduce((a, b) => a + b.saldo, 0);
      h += `<p><b>${j.hasil.daftar.length}</b> bilyet, jumlah <b>${rp(tot)}</b>${j.hasil.jumlahBerkas == null ? '' : tot === j.hasil.jumlahBerkas ? ' <b class=ok>cocok dengan baris JUMLAH</b>' : ` <span class=no>baris JUMLAH di Excel ${rp(j.hasil.jumlahBerkas)}</span>`}</p>${daftarMasalah(j.hasil.masalah)}<div class=baris>${inp('Posisi per tanggal', 'tgl', j.tgl, 'date')}${inp('Petugas impor', 'oleh', S.kasir)}<button class=p data-a=terapkanJangka>Simpan register</button></div>`;
    }
    if (reg) {
      const opsi = D()
        .anggota.map((a) => `<option value="${a.id}">${esc(a.no + ' ' + a.nama + ' · ' + a.alamat)}</option>`)
        .join('');
      h += `<h4>Register posisi ${reg.tgl}: ${rp(reg.daftar.reduce((a, b) => a + b.saldo, 0))}</h4><div style="overflow-x:auto"><table><tr>${kolom(['Nama di Excel', 'Alamat', 'Tanggal masuk', 'Saldo', 'Tenor', 'Bunga/tahun', 'Anggota'])}</tr>${reg.daftar.map((b) => `<tr><td>${esc(b.nama)}</td><td>${esc(b.alamat)}</td><td>${esc(b.tglMasuk)}</td><td class=n>${rp(b.saldo)}</td><td>${b.tenor} bln</td><td>${(b.bunga * 100).toLocaleString('id-ID')}%</td><td><select data-a=taut data-id="${b.id}" style="max-width:220px"><option value="">- belum ditautkan -</option>${opsi.replace(`value="${b.anggotaId}"`, `value="${b.anggotaId}" selected`)}</select></td></tr>`).join('')}</table></div>`;
    }
    return h + '</div>';
  }

  // ---------- Aksi ----------
  const H = {
    kecil(el) {
      ubahKartu(el, 'kecil');
    },
    maks(el) {
      ubahKartu(el, 'maks');
    },
    kartu(el) {
      ubahKartu(el, 'kecil');
    },
    /** Reset: hapus semua data di browser ini setelah pengguna mengetik HAPUS. */
    async reset() {
      const k = prompt(
        'RESET: semua data USP di browser ini (anggota, simpanan, pinjaman, transaksi, pengaturan) akan DIHAPUS dan tidak bisa dikembalikan.\n\nUnduh backup dulu di tab Pertukaran bila data masih dibutuhkan.\n\nKetik HAPUS (huruf besar) untuk melanjutkan:',
      );
      if (k === null) return;
      if (k.trim() !== 'HAPUS') return pesan('Reset dibatalkan: kata yang diketik bukan HAPUS.', true);
      try {
        await SIMPAN.hapus();
      } catch (e) {
        return pesan('Gagal menghapus data: ' + e.message, true);
      }
      tutupSlip();
      Object.assign(S, { data: null, k: null, tab: 'Slip', aid: null, cari: '', kasir: '', tglKas: null, impor: {}, kartu: null });
      await layarMasuk();
      pesan('Semua data sudah dihapus. Buat kata sandi baru untuk mulai lagi.');
    },
    async buat(el) {
      const f = ambil(el);
      if (f.sandi.length < 8) return pesan('Kata sandi minimal 8 karakter.', true);
      if (f.sandi !== f.ulang) return pesan('Kata sandi tidak sama.', true);
      S.data = L.dataBaru();
      S.k = await SIMPAN.baru(f.sandi, S.data);
      render();
    },
    async masuk(el) {
      try {
        const r = await SIMPAN.masuk(ambil(el).sandi);
        S.k = r.k;
        S.data = r.data;
        render();
      } catch (e) {
        pesan('Kata sandi salah atau data rusak.', true);
      }
    },
    keluar() {
      tutupSlip();
      S.data = null;
      S.k = null;
      S.impor = {};
      layarMasuk();
    },
    berkasKartu(el) {
      return muatBerkas(el, 'kartu');
    },
    berkasJangka(el) {
      return muatBerkas(el, 'jangka');
    },
    lembarKartu(el) {
      return pilihLembar('kartu', el.value);
    },
    lembarJangka(el) {
      return pilihLembar('jangka', el.value);
    },
    opsiKartu(el) {
      const f = ambil(el);
      if (f.tgl && f.tgl < '2000') return;
      /* tahun masih diketik */ if (f.oleh) S.kasir = f.oleh;
      Object.assign(S.impor.kartu, { tgl: f.tgl, pembulatan: f.pembulatan });
      render();
    },
    async terapkanKartu(el) {
      const f = ambil(el),
        k = S.impor.kartu;
      if (!confirm('Impor saldo awal posisi ' + f.tgl + ' ke aplikasi?')) return;
      const r = I.terapkanKartu(D(), k.hasil, {
        tgl: f.tgl,
        pembulatan: f.pembulatan,
        hariIni: hariIni(),
        oleh: f.oleh,
        setuju: f.setuju,
        berkas: k.berkas,
        lembar: k.lembar,
      });
      if (r.ok) delete S.impor.kartu;
      return jalan(r, 'Saldo awal diimpor');
    },
    batalImpor() {
      const alasan = prompt('Alasan membatalkan impor saldo awal (wajib):');
      if (!alasan) return;
      const oleh = prompt('Nama petugas:');
      if (!oleh) return;
      return jalan(I.batalkanKartu(D(), { alasan, oleh }), 'Impor saldo awal dibatalkan');
    },
    terapkanJangka(el) {
      const f = ambil(el),
        j = S.impor.jangka;
      if (D().berjangka && !confirm('Register simpanan berjangka yang ada akan diganti. Lanjutkan?')) return;
      const r = I.terapkanBerjangka(D(), j.hasil, {
        tgl: f.tgl,
        oleh: f.oleh,
        hariIni: hariIni(),
        berkas: j.berkas,
        lembar: j.lembar,
      });
      if (r.ok) delete S.impor.jangka;
      return jalan(r, 'Register simpanan berjangka disimpan');
    },
    taut(el) {
      return jalan(I.tautkanBerjangka(D(), el.dataset.id, el.value, S.kasir), 'Tautan disimpan');
    },
    tab(el) {
      S.tab = el.dataset.id;
      render();
    },
    nama(el) {
      const a = cariNama(el.value);
      if (a) {
        S.aid = a.id;
        render();
      } else if (el.value.trim()) pesan('Anggota tidak ditemukan.', true);
    },
    gantiAng() {
      S.aid = null;
      render();
    },
    tglKas(el) {
      S.tglKas = el.value;
      render();
    },
    sim(el) {
      $('#sim').innerHTML = simulasi(ambil(el));
    },
    cetak() {
      window.print();
    },
    anggotaBaru(el) {
      const f = ambil(el);
      return jalan(L.tambahAnggota(D(), f, S.kasir), 'Anggota didaftarkan');
    },
    async status(el) {
      return jalan(L.ubahStatus(D(), el.dataset.id, el.value, S.kasir), 'Status diubah');
    },
    slipSetoran(el) {
      return jalanSlip(el);
    },
    slipPenarikan(el) {
      return jalanSlip(el);
    },
    hitung(el) {
      hitungSlip(el);
    },
    lihatSlip(el) {
      tampilSlip(el.dataset.id);
    },
    tutupSlip() {
      tutupSlip();
    },
    balikSlip(el) {
      const alasan = prompt('Alasan pembalikan seluruh pos slip (wajib):');
      if (!alasan) return;
      const kasir = S.kasir || prompt('Nama kasir:');
      if (!kasir) return;
      S.kasir = kasir;
      return jalan(
        L.balikSlip(D(), { slipId: el.dataset.id, tgl: hariIni(), kasir, alasan }, hariIni()),
        'Slip dibalik pada ' + hariIni(),
      );
    },
    balik(el) {
      const alasan = prompt('Alasan pembalikan (wajib):');
      if (!alasan) return;
      const kasir = S.kasir || prompt('Nama kasir:');
      if (!kasir) return;
      S.kasir = kasir;
      return jalan(
        L.balik(D(), { trxId: el.dataset.id, tgl: hariIni(), kasir, alasan }, hariIni()),
        'Pembalik dicatat pada ' + hariIni(),
      );
    },
    ajukan(el) {
      const f = ambil(el);
      S.kasir = f.pengaju;
      return jalan(
        L.ajukan(D(), { ...f, pokok: angka(f.pokok), tenor: angka(f.tenor), suku: angka(f.suku) / 100 }),
        'Pengajuan dicatat',
      );
    },
    setuju(el) {
      const n = prompt('Nama penyetuju (harus berbeda dari pengaju):');
      if (n) return jalan(L.putuskan(D(), el.dataset.id, n, true), 'Disetujui');
    },
    tolakP(el) {
      const n = prompt('Nama pemutus:');
      if (n) return jalan(L.putuskan(D(), el.dataset.id, n, false), 'Ditolak');
    },
    cairkan(el) {
      const kasir = prompt('Nama kasir yang menyerahkan uang (berbeda dari pengaju dan penyetuju):');
      if (!kasir) return;
      const c = confirm('Uang diserahkan TUNAI? OK = tunai, Batal = lewat bank.') ? 'tunai' : 'bank';
      const r = L.cairkan(D(), { pinjamanId: el.dataset.id, tgl: hariIni(), kasir, cara: c }, hariIni());
      return jalan(r, 'Pinjaman dicairkan').then((ok) => {
        if (ok) tampilSlip(r.trx.slipId);
      });
    },
    setorBank(el) {
      const f = ambil(el);
      S.kasir = f.kasir;
      return jalan(L.setorBank(D(), { ...f, jumlah: angka(f.jumlah) }, hariIni()), 'Setoran ke bank dicatat');
    },
    tutup(el) {
      const f = ambil(el);
      S.kasir = f.kasir;
      if (!confirm('Tutup kas ' + f.tgl + '? Transaksi tanggal ini akan terkunci.')) return;
      return jalan(
        L.tutupKas(D(), { ...f, saldoFisik: f.saldoFisik === '' ? NaN : angka(f.saldoFisik) }, hariIni()),
        'Kas ditutup',
      );
    },
    async pratinjau() {
      const f = rentangBulan();
      if (!f) return pesan('Impor acuan dari KDMP Akuntansi dulu.', true);
      const r = await L.siapkanEkspor(D(), { dari: f.dari, sampai: f.sampai });
      if (!r.ok) return pesan(r.galat, true);
      S.pra = { f, o: r.data, rev: D().rev | 0 };
      render();
    },
    pratinjauTutup() {
      S.pra = null;
      render();
    },
    async pratinjauSalin() {
      const tsv = PRA.tsv(S.pra.o.jurnal, PRA.JURNAL);
      try {
        await navigator.clipboard.writeText(tsv);
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = tsv;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      pesan('Jurnal disalin (' + S.pra.o.jurnal.length + ' baris). Tempel di Excel.');
    },
    pratinjauCsv() {
      const p = S.pra;
      unduh('jurnal-usp-' + namaRentang(p.f.dari, p.f.sampai) + '.csv', '\ufeff' + PRA.csv(p.o.jurnal, PRA.JURNAL), 'text/csv;charset=utf-8');
    },
    async ekspor(el) {
      const p = S.pra;
      if (!p) return pesan('Buka pratinjau jurnal dulu.', true);
      if (p.rev !== (D().rev | 0)) return pesan('Data berubah sejak pratinjau. Buka pratinjau lagi.', true);
      const f = p.f;
      if (!confirm('Buat berkas data USP untuk ' + f.dari + ' s.d. ' + f.sampai + '?')) return;
      const r = await L.ekspor(D(), { dari: f.dari, sampai: f.sampai, oleh: S.kasir, idBatch: p.o.idBatch, dibuat: p.o.dibuat });
      if (!r.ok) return pesan(r.galat, true);
      const raw = await SIMPAN.mentah();
      void raw;
      await simpan();
      // Bagian ringkasan.usp (turunan, internal): berkas kdmp-db berisi data kontrak USP apa adanya.
      const bagian = await DBS.bangunBagian({ nama: 'ringkasan.usp', rev: D().rev | 0, rentang: r.data.periode, isi: r.data });
      const bk = await DBS.bangunBerkas({ app: DBS.APP.usp, perangkat: idPerangkat(), bagian: [bagian] });
      unduh('jurnal-usp-' + namaRentang(f.dari, f.sampai) + '.json', bk);
      S.pra = null;
      pesan('jurnal-usp dibuat, kirim ke Akuntansi: ' + r.data.jurnal.length + ' baris jurnal');
      render();
    },
    /**
     * Menyerahkan data kontrak USP ke KDMP Akuntansi di perangkat yang sama tanpa berkas: ditaruh di database bersama
     * kdmp-serah (satu origin, hanya lewat alamat web/PWA), lalu Akuntansi dibuka. Sudah login USP, jadi tanpa sandi tambahan.
     */
    async serah() {
      const p = S.pra;
      if (!p) return pesan('Buka pratinjau jurnal dulu.', true);
      if (p.rev !== (D().rev | 0)) return pesan('Data berubah sejak pratinjau. Buka pratinjau lagi.', true);
      const f = p.f;
      if (!confirm('Serahkan jurnal USP ' + f.dari + ' s.d. ' + f.sampai + ' ke KDMP Akuntansi di perangkat ini?')) return;
      const r = await L.ekspor(D(), { dari: f.dari, sampai: f.sampai, oleh: S.kasir, idBatch: p.o.idBatch, dibuat: p.o.dibuat });
      if (!r.ok) return pesan(r.galat, true);
      await simpan();
      try {
        await new Promise((ok, no) => {
          const q = indexedDB.open('kdmp-serah', 1);
          q.onupgradeneeded = () => q.result.createObjectStore('s');
          q.onerror = () => no(q.error);
          q.onsuccess = () => {
            const t = q.result.transaction('s', 'readwrite');
            t.objectStore('s').put({ usp: r.data, waktu: new Date().toISOString() }, 'usp');
            t.oncomplete = () => (q.result.close(), ok());
            t.onerror = () => no(t.error);
          };
        });
      } catch (e) {
        return pesan('Gagal menyerahkan ke Akuntansi: ' + e.message, true);
      }
      S.pra = null;
      location.href = 'kdmp-akuntansi.html';
    },
    param(el) {
      const f = ambil(el),
        P = D().param;
      P.provisiPersen = angka(f.provisiPersen);
      P.crkPersen = angka(f.crkPersen);
      P.sukuBawaan = angka(f.suku) / 100;
      P.izinkanTidakAktif = !!f.izin;
      P.bagiAngsuran = f.bagiAngsuran;
      P.denda = f.dendaMode
        ? { mode: f.dendaMode, nilai: f.dendaMode === 'persen' ? angka(f.dendaNilai) / 100 : angka(f.dendaNilai) }
        : null;
      return jalan({ ok: true }, 'Parameter disimpan');
    },
    async ringkasPos() {
      const b = await DBS.bangunBagian({ nama: 'anggota.ringkas', rev: D().rev | 0, isi: L.anggotaRingkas(D()) });
      const f = await DBS.bangunBerkas({ app: DBS.APP.usp, perangkat: idPerangkat(), bagian: [b] });
      unduh('anggota-usp-' + hariIni() + '.json', f);
      pesan('Daftar anggota untuk POS diunduh (' + b.isi.length + ' anggota)');
    },
    async backup() {
      // Berkas kdmp-db: bagian sensitif `anggota` dan `simpanpinjam`, keduanya terenkripsi dengan sandi USP (garam sama, iv berbeda).
      const p = L.bagianSensitif(D()),
        rev = D().rev | 0;
      const bA = await DBS.bangunBagian({ nama: 'anggota', rev, terenkripsi: await SIMPAN.enkripsi(S.k, p.anggota) });
      const bS = await DBS.bangunBagian({ nama: 'simpanpinjam', rev, terenkripsi: await SIMPAN.enkripsi(S.k, p.simpanpinjam) });
      const b = await DBS.bangunBerkas({ app: DBS.APP.usp, perangkat: idPerangkat(), bagian: [bA, bS] });
      unduh('backup-usp-' + hariIni() + '.json', b);
      pesan('Backup diunduh');
    },
    async pulihkan(el) {
      const b = el.files[0];
      el.value = '';
      if (!b) return;
      const teks = await b.text();
      let db2 = false;
      try {
        db2 = JSON.parse(teks).penanda === DBS.PENANDA;
      } catch (e) {}
      if (db2) return pulihkanDb(teks);
      const r = await PERT.periksa(teks, { aksi: 'restore', app: PERT.APP.usp, revLokal: D().rev | 0 });
      if (!r.ok) return pesan(r.galat[0], true);
      if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap restore?')) return;
      const sandi = prompt('Kata sandi backup itu:');
      if (!sandi) return;
      if (!confirm('Restore akan MENGGANTI semua data di browser ini. Lanjutkan?')) return;
      try {
        const x = await SIMPAN.pulihkan(r.berkas.milik.rec, sandi);
        S.k = x.k;
        S.data = x.data;
        pesan('Data dipulihkan');
        render();
      } catch (e) {
        pesan('Gagal: kata sandi salah atau berkas rusak.', true);
      }
    },
    async imporApp(el) {
      const b = el.files[0];
      el.value = '';
      if (!b) return;
      const teks = await b.text();
      let db2 = false;
      try {
        db2 = JSON.parse(teks).penanda === DBS.PENANDA;
      } catch (e) {}
      if (db2) {
        // Berkas kdmp-db: USP hanya mengimpor template dari backup Akuntansi lama; berkas format baru dari aplikasi lain belum membawa template.
        const x = await DBS.periksa(teks, { aksi: 'impor', app: DBS.APP.usp });
        return pesan(x.ok ? 'Berkas ' + DBS.NAMA[x.berkas.app] + ' ini belum memuat data yang dipakai USP.' : x.galat[0], true);
      }
      const r = await PERT.periksa(teks, { aksi: 'impor', app: PERT.APP.usp, bagian: ['template'] });
      if (!r.ok) return pesan(r.galat[0], true);
      if (r.berkas.app !== PERT.APP.akuntansi)
        return pesan('Backup ' + PERT.NAMA[r.berkas.app] + ' belum memuat data yang dipakai USP.', true);
      if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap impor?')) return;
      const tp = r.berkas.milik.template && r.berkas.milik.template.usp;
      if (!tp)
        return pesan('Backup KDMP Akuntansi ini tidak memuat template USP (pilih backup-akuntansi-usp: buka unit USP di Akuntansi lalu Backup).', true);
      if (!(await muatTemplate(tp))) return;
      D().acuan = Object.assign({}, D().acuan, {
        akuntansi: { rev: r.berkas.rev, asal: r.berkas.dibuat, waktu: new Date().toISOString() },
      });
      await simpan();
      pesan('COA dan pemetaan dari KDMP Akuntansi diimpor');
      render();
    },
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (el && el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && H[el.dataset.a]) H[el.dataset.a](el);
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-a]');
    if (el && (el.tagName === 'SELECT' || el.type === 'file' || el.type === 'date') && H[el.dataset.a])
      H[el.dataset.a](el);
  });
  document.addEventListener('input', (e) => {
    const el = e.target.closest('[data-a]');
    if (el && ['cari', 'sim', 'hitung'].includes(el.dataset.a)) H[el.dataset.a](el);
  });
  document.addEventListener('change', (e) => {
    if (e.target.name === 'pinjamanId') {
      aturMode(e.target);
      hitungSlip(e.target);
    }
  });
  document.addEventListener('input', (e) => {
    if (!e.target.classList.contains('namaAng')) return;
    const a = D().anggota.find(
      (x) => x.status !== 'keluar' && labelAng(x).toLowerCase() === e.target.value.trim().toLowerCase(),
    );
    if (a && a.id !== S.aid) {
      S.aid = a.id;
      render();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList.contains('namaAng')) {
      e.preventDefault();
      H.nama(e.target);
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.classList.contains('namaAng') && cariNama(e.target.value)) H.nama(e.target);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.kartu && S.kartu.maks) {
      const k = document.querySelector('main .k.maks');
      S.kartu.maks = null;
      if (k) segarKartu(k);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.closest('#kunci')) {
      const b = $('#kunci [data-a]');
      if (b) b.click();
    }
  });
  layarMasuk();
})();
