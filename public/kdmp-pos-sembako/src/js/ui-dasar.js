/*
 * Antarmuka POS: dasar (state, penanganan peristiwa, router tab) dan helper bersama.
 * Peristiwa: klik pada [data-a="nama"] memanggil POS.A[nama](el); perubahan pada [data-f="jalur"] menyimpan nilai ke POS.F.
 */
(function (POS) {
  'use strict';
  const A = (POS.A = {}); // aksi klik
  const F = (POS.F = {}); // keadaan formulir per tab
  const R = (POS.R = {}); // render per tab
  const U = (POS.u = {});
  let S = null;

  U.esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  U.rp = (x) => (x < 0 ? '-' : '') + 'Rp ' + Math.abs(Math.round(x || 0)).toLocaleString('id-ID');
  U.qty = (x) => (Math.round((x || 0) * 1000) / 1000).toLocaleString('id-ID');
  U.hariIni = () => new Date().toLocaleDateString('sv-SE');
  U.tglId = (d) => {
    const [y, m, t] = d.split('-');
    return t + '/' + m + '/' + y;
  };
  U.s = () => S;
  U.hasil = () => POS.mesin.hitung(S);
  U.opt = (daftar, pilih, kosong) =>
    (kosong != null ? `<option value="">${U.esc(kosong)}</option>` : '') +
    daftar
      .map(
        ([v, l]) => `<option value="${U.esc(v)}"${String(v) === String(pilih) ? ' selected' : ''}>${U.esc(l)}</option>`,
      )
      .join('');
  U.namaPelanggan = (id) => (S.pelanggan.find((p) => p.id === id) || { nama: 'Umum' }).nama;
  U.namaPemasok = (id) => (S.pemasok.find((p) => p.id === id) || { nama: '-' }).nama;
  U.barang = (k) => S.barang.find((b) => b.k === k);
  U.datalistBarang = () =>
    '<datalist id=dlb>' +
    S.barang
      .filter((b) => b.n)
      .map((b) => `<option value="${U.esc(b.n)}"></option>`)
      .join('') +
    '</datalist>';
  U.akunCoa = (awalan) =>
    ((S.tpl && S.tpl.coa) || []).filter((a) => a[0].startsWith(awalan)).map((a) => [a[0], a[0] + ' ' + a[1]]);

  const toast = (t, galat) => {
    let e = document.getElementById('toast');
    if (!e) {
      e = document.createElement('div');
      e.id = 'toast';
      e.style.cssText =
        'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);padding:9px 16px;border-radius:8px;color:#fff;z-index:9;max-width:90vw';
      document.body.appendChild(e);
    }
    e.style.background = galat ? '#b42318' : '#1a7f37';
    e.textContent = t;
    e.style.display = 'block';
    clearTimeout(toast.t);
    toast.t = setTimeout(
      () => {
        e.style.display = 'none';
      },
      galat ? 6000 : 2200,
    );
  };
  U.toast = toast;
  POS.status = (t) => {
    const e = document.getElementById('st');
    if (e) e.textContent = t;
  };

  /** Menambahkan transaksi; ditolak (dikembalikan) bila menimbulkan galat pada mesin (stok minus, jurnal tak seimbang, dst). */
  U.simpanTx = (t) => {
    const ditolak = POS.mesin.cekTanggal(S, t);
    if (ditolak) {
      toast(ditolak, true);
      return false;
    }
    t.id = POS.mesin.idUnik();
    t.urut = ++S.seq;
    S.tx.push(t);
    const h = U.hasil();
    if (h.galat.length) {
      S.tx.pop();
      S.seq--;
      toast(h.galat.slice(0, 3).join(' '), true);
      return false;
    }
    POS.simpan.jadwalkan(S);
    return true;
  };
  /** Membatalkan transaksi (tidak dihapus): memberi penanda `dibatalkan` {alasan, waktu}. Ditolak bila dirujuk retur yang masih berlaku atau membuat hitungan galat. */
  U.batalkanTx = (id, alasan) => {
    const t = S.tx.find((x) => x.id === id);
    if (!t || t.dibatalkan) return false;
    alasan = String(alasan || '').trim();
    if (!alasan) {
      toast('Isi alasan pembatalan.', true);
      return false;
    }
    const k = POS.mesin.sudahDikirim(S, t.tgl);
    if (k) {
      toast(
        'Tidak bisa dibatalkan: transaksi tanggal ' +
          t.tgl +
          ' sudah dikirim ke Akuntansi (jurnal-pos ' +
          k.dari +
          ' s.d. ' +
          k.sampai +
          (k.diposting ? ', sudah diposting di Akuntansi' : '') +
          '). Penjualan/pembelian dikoreksi dengan retur bertanggal hari ini; selain itu koreksi di Akuntansi.',
        true,
      );
      return false;
    }
    if (S.tx.some((x) => x.ref === id && !x.dibatalkan)) {
      toast('Transaksi ini dirujuk transaksi lain (retur); batalkan returnya dulu.', true);
      return false;
    }
    t.dibatalkan = { alasan, waktu: new Date().toISOString() };
    const h = U.hasil();
    if (h.galat.length) {
      delete t.dibatalkan;
      toast('Tidak bisa dibatalkan: ' + h.galat[0], true);
      return false;
    }
    POS.simpan.jadwalkan(S);
    return true;
  };
  U.perlu = () => {
    if (S.tpl) return '';
    return '<div class=info>Belum ada template. Buka <b>Pengaturan › Sinkron & Backup</b> dan impor template dari KDMP Akuntansi dulu. <button class=x data-a="tab" data-t="Sinkron & Backup">Buka Sinkron & Backup</button></div>';
  };
  // Angka gaya Indonesia: "1.500" = 1500 (titik ribuan), "2,5" = 2,5, "2.5" = 2,5 (titik diikuti bukan tiga angka)
  U.ubahBilangan = (v) => {
    let t = String(v).trim();
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = Number(t);
    return isNaN(n) ? 0 : n;
  };

  // Kolom formulir yang dikosongkan atau bukan angka tetap kosong, bukan 0 (penting untuk stok fisik opname)
  const angkaForm = (v) => (/^\s*-?[\d.,]*\d[\d.,]*\s*$/.test(v) ? U.ubahBilangan(v) : '');

  // Satu ikon per kelompok, langsung membuka halamannya (utama). bawah = tombol di kaki halaman utama.
  // gabung = semua formulir kelompok ditampilkan berurutan dalam satu halaman.
  const GRUP = [
    { nama: 'Penjualan', utama: 'Kasir', bawah: ['Retur Penjualan'] },
    { nama: 'Barang', utama: 'Pembelian', bawah: ['Retur Pembelian', 'Stok & Opname'] },
    { nama: 'Konsinyasi', utama: 'Konsinyasi', bawah: [] },
    { nama: 'Keuangan', utama: 'Keuangan', gabung: ['Piutang & Utang', 'Kas & Setoran', 'Riwayat Transaksi'] },
    { nama: 'Pengaturan', utama: 'Pengaturan', gabung: ['Data Master', 'Sinkron & Backup'] },
  ];
  const grupDari = (t) => GRUP.find((g) => g.utama === t || (g.bawah || g.gabung).includes(t));
  const idBagian = (t) => 'bag-' + t.replace(/\W+/g, '-');
  const isiHalaman = () => {
    const g = grupDari(tab);
    if (g.gabung) {
      // Peringatan "belum ada template" cukup sekali per halaman
      const bagian = g.gabung.map((t) => [t, R[t]()]);
      return bagian
        .filter(([, h], i) => h !== U.perlu() || !h || bagian.findIndex((x) => x[1] === h) === i)
        .map(([t, h]) => `<section id="${idBagian(t)}">${h}</section>`)
        .join('');
    }
    const bawah =
      tab === g.utama && g.bawah.length
        ? `<div class="bar kaki">${g.bawah.map((t) => `<button class=x data-a="tab" data-t="${U.esc(t)}">${U.esc(t)}</button>`).join('')}</div>`
        : '';
    return (R[tab] ? R[tab]() : '') + bawah;
  };
  let tab = null;
  // Ikon garis sederhana: keranjang, kardus, label harga (titipan), dompet, roda gigi
  const IKON = {
    Penjualan: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11L21 7H6"/>',
    Barang: '<path d="M12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9"/>',
    Konsinyasi: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    Keuangan: '<path d="M3 7h18v13H3zM3 7l13-4v4M16 13.5h2"/>',
    Pengaturan:
      '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  };
  const ikon = (g) =>
    `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[g]}</svg>`;

  // ---------- Panel lipat: tiap kartu formulir bisa dikecilkan menjadi baris judulnya (nota dan faktur dikecualikan)
  const KUNCI_LIPAT = 'kdmp_pos_lipat';
  let lipat = {};
  try {
    lipat = JSON.parse(localStorage.getItem(KUNCI_LIPAT)) || {};
  } catch (e) {
    /* pilihan hanya diingat selama halaman terbuka */
  }
  const ingat = () => {
    try {
      localStorage.setItem(KUNCI_LIPAT, JSON.stringify(lipat));
    } catch (e) {
      /* opsional */
    }
  };
  const ringkasan = (judul) => {
    if (!S.tpl && judul !== 'Riwayat transaksi' && !/^(Barang|Pelanggan|Pemasok)$/.test(judul)) return '';
    const jml = (o) => U.rp(Object.values(o).reduce((s, v) => s + v, 0));
    if (judul === 'Piutang pelanggan') return jml(U.hasil().piutang);
    if (judul === 'Utang pemasok') return jml(U.hasil().utang);
    if (judul === 'Kas & Setoran') {
      const s = U.hasil().saldoPada(),
        p = S.tpl.pemetaan;
      return 'Tunai ' + U.rp(s[p.kasTunai] || 0) + ' · Bank ' + U.rp(s[p.bank] || 0);
    }
    if (judul === 'Riwayat transaksi') return S.tx.filter((t) => !t.dibatalkan).length + ' transaksi';
    const daftar = { Barang: S.barang, Pelanggan: S.pelanggan, Pemasok: S.pemasok }[judul];
    return daftar ? daftar.length + ' data' : '';
  };
  const buka = (kartu, terbuka) => {
    kartu.classList.toggle('tutup', !terbuka);
    const t = kartu.querySelector('.judulpanel');
    t.setAttribute('aria-expanded', String(terbuka));
    t.querySelector('.tanda').textContent = terbuka ? '–' : '+';
  };
  const pasangLipat = () => {
    if (tab === 'Kasir' || tab === 'Pembelian') return;
    const isi = document.getElementById('isi');
    const kartu = [...isi.querySelectorAll('.card')];
    kartu.forEach((c, i) => {
      const bagian = c.closest('section') || isi;
      const h3 = c.querySelector('h3'),
        h2 = bagian.querySelector('h2');
      const sendiri = bagian.querySelectorAll('.card').length === 1;
      const asal = (sendiri && h2) || h3 || h2;
      const judul = asal ? asal.textContent.replace(/^\d+\.\s*/, '') : 'Formulir';
      if (asal && (asal === h3 || sendiri)) asal.hidden = true;
      const kunci = tab + '|' + judul;
      const badan = document.createElement('div');
      badan.className = 'badan';
      badan.append(...c.childNodes);
      const kepala = document.createElement('button');
      kepala.type = 'button';
      kepala.className = 'judulpanel';
      kepala.dataset.a = 'panel';
      kepala.dataset.kunci = kunci;
      kepala.innerHTML = `<b>${U.esc(judul)}</b><span class=c>${U.esc(ringkasan(judul))}</span><span class=tanda aria-hidden=true></span>`;
      c.classList.add('lipat');
      c.append(kepala, badan);
      buka(c, kunci in lipat ? lipat[kunci] : i === 0);
    });
    if (kartu.length > 1)
      isi.insertAdjacentHTML(
        'afterbegin',
        '<div class=bar><button class=x data-a="panel.semua" data-v="1">Buka semua</button><button class=x data-a="panel.semua" data-v="">Tutup semua</button></div>',
      );
  };
  A.panel = (el) => {
    const c = el.parentElement,
      t = c.classList.contains('tutup');
    buka(c, t);
    lipat[el.dataset.kunci] = t;
    ingat();
  };
  A['panel.semua'] = (el) =>
    document.querySelectorAll('#isi .card.lipat').forEach((c) => {
      const t = !!el.dataset.v;
      buka(c, t);
      lipat[c.querySelector('.judulpanel').dataset.kunci] = t;
      ingat();
    });

  function render() {
    document.getElementById('menubar').innerHTML = GRUP.map(
      (g) =>
        `<button class="grup${grupDari(tab) === g ? ' on' : ''}" data-a="tab" data-t="${U.esc(g.utama)}" data-nama="${U.esc(g.nama)}" aria-label="${U.esc(g.nama)}">${ikon(g.nama)}</button>`,
    ).join('');
    const info = S.tpl
      ? `${U.esc(S.tpl.unit)} · periode ${S.tpl.periode.tahun}-${String(S.tpl.periode.bulan).padStart(2, '0')}`
      : 'Belum ada template';
    document.getElementById('info').textContent = info;
    document.getElementById('isi').innerHTML = isiHalaman();
    pasangLipat();
    if (U.fokus) {
      const e = document.getElementById(U.fokus);
      U.fokus = null;
      if (e) e.focus();
    }
  }
  U.render = render;
  U.pergi = (t) => {
    const g = grupDari(t);
    tab = g.gabung ? g.utama : t;
    render();
    window.scrollTo(0, 0);
    const bagian = g.gabung && t !== g.utama && document.getElementById(idBagian(t));
    if (bagian) {
      const c = bagian.querySelector('.card.lipat.tutup');
      if (c) buka(c, true);
      bagian.scrollIntoView();
    }
  };
  U.pos = () => tab;

  function setJalur(jalur, nilai) {
    const p = jalur.split('.');
    let o = F;
    for (let i = 0; i < p.length - 1; i++) {
      if (o[p[i]] == null) o[p[i]] = {};
      o = o[p[i]];
    }
    o[p[p.length - 1]] = nilai;
  }

  U.setJalur = setJalur;
  const infoAnggota = (p) => (p ? (p.anggota ? 'Anggota' : 'Non-anggota') : 'Umum (non-anggota)');
  U.infoPelanggan = (id) => infoAnggota(U.s().pelanggan.find((x) => x.id === id));
  /** Kolom ketik dengan saran (datalist) untuk memilih pelanggan/anggota atau pemasok. Nilai tersimpan = id.
   *  Saran sengaja hanya berisi nama (tanpa atribut label): sebagian peramban menampilkan label sebagai ganti nama. */
  U.inputOrang = (jenis, id, jalur, o) => {
    o = o || {};
    const daftar = jenis === 'pelanggan' ? S.pelanggan : S.pemasok;
    const nama = id ? (daftar.find((x) => x.id === id) || {}).nama || '' : '';
    return `<input list="dl${jenis}" value="${U.esc(nama)}" data-f="${jalur}" data-r="orang.pilih" data-j="${jenis}"${o.info ? ' data-info="' + o.info + '"' : ''} autocomplete="off" placeholder="${U.esc(o.kosong || 'ketik nama…')}" style="min-width:200px"><datalist id="dl${jenis}">${daftar.map((x) => `<option value="${U.esc(x.nama)}"></option>`).join('')}</datalist>`;
  };
  /** Mengubah teks ketikan menjadi id: nama persis, atau satu-satunya nama yang memuat teks itu. Kosong = tidak dipilih. */
  A['orang.pilih'] = (el) => {
    const daftar = el.dataset.j === 'pelanggan' ? S.pelanggan : S.pemasok;
    const t = el.value.trim().toLowerCase();
    let hasil = null;
    if (t) {
      hasil = daftar.find((x) => x.nama.toLowerCase() === t);
      if (!hasil) {
        const m = daftar.filter((x) => x.nama.toLowerCase().includes(t));
        if (m.length === 1) hasil = m[0];
      }
      if (!hasil)
        toast(
          '"' +
            el.value.trim() +
            '" tidak ada di daftar ' +
            (el.dataset.j === 'pelanggan' ? 'pelanggan' : 'pemasok') +
            '. Tambahkan di Pengaturan › Data Master.',
          true,
        );
    }
    setJalur(el.dataset.f, hasil ? hasil.id : '');
    el.value = hasil ? hasil.nama : '';
    const info = el.dataset.info && document.getElementById(el.dataset.info);
    if (info) info.textContent = el.dataset.j === 'pelanggan' ? infoAnggota(hasil) : '';
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a]');
    if (!el) return;
    const f = A[el.dataset.a];
    if (!f) return;
    const r = f(el, e);
    if (r && r.catch) r.catch((x) => toast(String((x && x.message) || x), true));
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-f]');
    if (el) {
      const v = el.type === 'checkbox' ? el.checked : el.dataset.t === 'num' ? angkaForm(el.value) : el.value;
      setJalur(el.dataset.f, v);
      if (el.dataset.r) {
        const g = A[el.dataset.r];
        if (g) g(el, e);
      }
      return;
    }
    const b = e.target.closest('[data-b]'); // berkas
    if (b && A[b.dataset.b]) {
      const r = A[b.dataset.b](b, e);
      if (r && r.catch) r.catch((x) => toast(String((x && x.message) || x), true));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const el = e.target.closest && e.target.closest('[data-enter]');
    if (!el) return;
    e.preventDefault();
    const r = A[el.dataset.enter](el, e);
    if (r && r.catch) r.catch((x) => toast(String((x && x.message) || x), true));
  });
  A.tab = (el) => U.pergi(el.dataset.t);
  POS.mulai = async function () {
    S = await POS.simpan.muat();
    POS.S = S;
    resetForm();
    tab = 'Kasir';
    render();
    if (!POS.simpan.tersedia())
      toast('IndexedDB tidak tersedia: data hanya di memori. Unduh backup secara rutin.', true);
  };
  const resetForm = () => {
    F.kasir = POS.kasirBaru();
    F.beli = POS.fakturBaru();
    F.retur = {
      tglJ: U.hariIni(),
      refJ: '',
      caraJ: 'tunai',
      qJ: {},
      tglB: U.hariIni(),
      refB: '',
      caraB: 'utang',
      qB: {},
    };
    F.bayar = {
      tgl: U.hariIni(),
      pelanggan: '',
      tunai: 0,
      bank: 0,
      pemasokId: '',
      jumlah: 0,
      dari: 'tunai',
      tglB: U.hariIni(),
    };
    F.opname = { tgl: U.hariIni(), fisik: {} };
    F.kas = { tgl: U.hariIni(), jumlah: 0 };
    F.ekspor = { dari: '', sampai: '' };
  };
  POS.ganti = (baru) => {
    S = baru;
    POS.S = S;
    resetForm();
  };
})((globalThis.POS = globalThis.POS || {}));
