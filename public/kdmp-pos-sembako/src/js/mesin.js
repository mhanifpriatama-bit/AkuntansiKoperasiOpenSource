/*
 * Mesin POS: mengubah daftar transaksi menjadi mutasi stok (FIFO) dan jurnal harian sesuai kontrak v1.1.
 * Murni logika, tanpa DOM. Masukan: state {tpl, barang, pelanggan, pemasok, tx}. Keluaran: hitung(state).
 * Id transaksi, pelanggan, dan pemasok baru = idUnik() (UUID v4, unik antar perangkat); id lama ('t5', 'p1') tetap sah. `urut` hanya penghitung lokal.
 *
 * Transaksi (semua punya id, tgl ISO, jenis):
 *   JUAL      {pelanggan?, item:[{k,q,harga}], tunai, bank, kredit}
 *   PELUNASAN {pelanggan, tunai, bank}
 *   BELI      {pemasok, faktur, item:[{k,q,h}], cara:'tunai'|'bank'|'kredit'}
 *   BAYAR     {pemasok, jumlah, dari:'tunai'|'bank'}
 *   RJUAL     {ref (id JUAL), pelanggan?, item:[{k,q,harga}], cara:'tunai'|'bank'|'piutang'} (data lama tanpa harga)
 *   RBELI     {ref (id BELI), item:[{k,q}], cara:'tunai'|'bank'|'utang'}
 *             (RJUAL/RBELI yang transaksi asalnya sudah dibuang saat ganti template membawa salinannya di `asal`)
 *   OPNAME    {item:[{k,fisik}]}
 *   SETOR     {jumlah}
 *   TITIP     {penitip, item:[{k,q}]}   terima barang titipan (konsinyasi); tanpa jurnal
 *   RTITIP    {penitip, item:[{k,q}]}   kembalikan barang titipan tak laku ke penitip; tanpa jurnal
 *   BAYAR_TITIP {penitip, jumlah, dari:'tunai'|'bank'}   bayar utang kepada penitip
 * Barang titipan: S.barang[i] = {k, n, titipan:true, penitip:<id S.penitip>, setor:<harga setor per satuan>}. Barang titipan di luar FIFO dan
 * persediaan; saat terjual: Kas = utang penitip (harga setor) + komisi (selisih). Item JUAL/RJUAL/OPNAME barang titipan boleh membawa `setor`
 * (harga setor saat transaksi) agar riwayat tidak berubah bila harga setor di master diubah. Rancangan: docs/rancangan-konsinyasi-pos.md.
 */
(function (POS) {
  'use strict';
  const EPS = 1e-9;
  const bulat = (x) => Math.round(x + (x < 0 ? -1e-9 : 1e-9));
  const KOM = {
    anggota: 'Penerimaan Kas dari Pelayanan kepada Anggota',
    non: 'Penerimaan Kas dari Non Anggota',
    beli: 'Pembelian Harga Pokok Barang',
  };
  const PERINGKAT = { 'Saldo Awal': 0, Masuk: 1, Keluar: 2 };
  const tglNo = (d) => d.replace(/-/g, '');

  /** FIFO murni (sama dengan KDMP Akuntansi). m: [{d,no,k,j,q,h,lot}], batas: ISO inklusif (opsional). */
  function fifo(m, batas) {
    const urut = m
      .map((t, i) => ({ t, i }))
      .filter((x) => !batas || x.t.d <= batas)
      .sort((a, b) => (a.t.d < b.t.d ? -1 : a.t.d > b.t.d ? 1 : PERINGKAT[a.t.j] - PERINGKAT[b.t.j] || a.i - b.i));
    const per = {}; // k -> {q, lapisan:[{id,q,h}]}
    const biaya = new Map();
    const minus = new Set();
    urut.forEach(({ t }) => {
      const r = per[t.k] || (per[t.k] = { q: 0, lapisan: [] });
      if (t.j === 'Keluar') {
        let sisa = t.q,
          nilai = 0;
        const ambil = (l) => {
          const x = Math.min(sisa, l.q);
          if (x > 0) {
            nilai += x * l.h;
            l.q -= x;
            sisa -= x;
          }
        };
        if (t.lot) r.lapisan.filter((l) => l.id === t.lot).forEach(ambil);
        r.lapisan.forEach(ambil);
        r.lapisan = r.lapisan.filter((l) => l.q > EPS);
        if (sisa > EPS) minus.add(t.k);
        r.q -= t.q;
        biaya.set(t, bulat(nilai));
      } else {
        r.q += t.q;
        if (t.q > 0) r.lapisan.push({ id: t.no || '', q: t.q, h: t.h });
      }
    });
    return { per, biaya, minus };
  }

  /** Urutan pemrosesan: tanggal, lalu `urut` (penghitung lokal), lalu id (agar tetap pasti bila dua perangkat memakai `urut` sama). */
  /**
   * Rentang jurnal-pos yang pernah diunduh untuk dikirim ke Akuntansi (S.kirim: [{dari, sampai, waktu}]) yang memuat tanggal ini;
   * null bila tanggal itu belum pernah dikirim. Dipakai untuk menolak pembatalan transaksi yang sudah dibukukan di Akuntansi.
   */
  const sudahDikirim = (S, tgl) => (S.kirim || []).find((k) => k.dari <= tgl && tgl <= k.sampai) || null;
  /** {idBatch: catatan} dari isi bagian posting milik Akuntansi; kosong bila isi tidak sah. */
  const postingDiketahui = (isi) => {
    const p = {};
    ((isi && Array.isArray(isi.catatan) && isi.catatan) || []).forEach((c) => {
      if (c && c.idBatch) p[c.idBatch] = c;
    });
    return p;
  };
  /** Menandai S.kirim[].diposting untuk batch yang tercatat di bagian posting Akuntansi; mengembalikan jumlah yang ditandai. */
  const tandaiPosting = (S, isi) => {
    const dikenal = postingDiketahui(isi);
    let n = 0;
    (S.kirim || []).forEach((k) => {
      const c = k.id && dikenal[k.id];
      if (c && !k.diposting) {
        k.diposting = c.waktu ? new Date(c.waktu).toISOString() : 'sudah';
        n++;
      }
    });
    return n;
  };
  /** Transaksi yang berlaku: belum diberi penanda `dibatalkan` {alasan, waktu}. Yang dibatalkan tetap tersimpan tetapi diabaikan semua hitungan. */
  const aktif = (t) => !t.dibatalkan;
  const urutTx = (tx) =>
    tx.slice().sort((a, b) => (a.tgl < b.tgl ? -1 : a.tgl > b.tgl ? 1 : a.urut - b.urut || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));

  /** Id unik antar perangkat (UUID v4) untuk transaksi, pelanggan, dan pemasok baru. `c` = objek crypto (bawaan globalThis.crypto). */
  function idUnik(c) {
    c = c || globalThis.crypto;
    if (c.randomUUID) return c.randomUUID();
    const b = new Uint8Array(16);
    c.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  const jumlahItem = (items, f) => items.reduce((s, x) => s + f(x), 0);
  const totalJual = (t) => jumlahItem(t.item, (x) => bulat(x.q * x.harga));
  /** Harga jual satu baris retur. Retur lama tidak menyimpan harga: dipakai harga baris pertama barang itu pada penjualan asal. */
  const hargaRetur = (x, asal) => {
    const j = asal && asal.item.find((y) => y.k === x.k);
    return !j ? 0 : x.harga !== undefined ? x.harga : j.harga;
  };
  /** Nilai retur penjualan pada harga jual transaksi asal. */
  const nilaiRjual = (t, asal) => jumlahItem(t.item, (x) => bulat(x.q * hargaRetur(x, asal)));

  const bulatQty = (x) => Math.round(x * 1e6) / 1e6;
  /**
   * Baris yang bisa diretur dari penjualan atau pembelian `id`: [{k, harga? (JUAL), q, sisa}].
   * Penjualan dipisah per barang dan harga jual; pembelian per barang (nilainya mengikuti FIFO lot).
   */
  function barisRetur(S, id) {
    const asal = S.tx.find((t) => t.id === id);
    if (!asal || !aktif(asal) || (asal.jenis !== 'JUAL' && asal.jenis !== 'BELI')) return [];
    const J = asal.jenis === 'JUAL';
    const baris = [];
    asal.item.forEach((x) => {
      const b = baris.find((y) => y.k === x.k && (!J || y.harga === x.harga));
      if (b) b.q = bulatQty(b.q + x.q);
      else baris.push(J ? { k: x.k, harga: x.harga, q: x.q } : { k: x.k, q: x.q });
    });
    const sudah = [].concat(...S.tx.filter((t) => aktif(t) && t.ref === id && t.jenis === 'R' + asal.jenis).map((t) => t.item));
    const jumlah = (daftar, cocok) => daftar.filter(cocok).reduce((s, x) => s + x.q, 0);
    baris.forEach((b) => {
      const sebaris = jumlah(sudah, (x) => x.k === b.k && (!J || hargaRetur(x, asal) === b.harga));
      const sebarang = jumlah(asal.item, (x) => x.k === b.k) - jumlah(sudah, (x) => x.k === b.k);
      b.sisa = Math.max(0, bulatQty(Math.min(b.q - sebaris, sebarang)));
    });
    return baris;
  }

  /** Item retur dari jumlah yang diisi, urut sesuai barisRetur. */
  function susunRetur(S, id, jumlah) {
    const item = [];
    const baris = barisRetur(S, id);
    for (let i = 0; i < baris.length; i++) {
      const b = baris[i],
        q = jumlah[i] || 0;
      if (!(q > 0)) continue;
      if (q > b.sisa + EPS)
        return {
          ok: false,
          galat: 'Retur ' + b.k + ' melebihi sisa yang bisa diretur (' + String(b.sisa).replace('.', ',') + ').',
        };
      item.push('harga' in b ? { k: b.k, q, harga: b.harga } : { k: b.k, q });
    }
    return item.length ? { ok: true, item } : { ok: false, galat: 'Isi jumlah retur.' };
  }

  /**
   * Transaksi asal sebuah retur. Bila sudah dibuang saat ganti template, dipakai salinan ringkas di t.asal:
   * JUAL {tgl, pelanggan, item:[{k,harga}], hpp:{k: HPP per satuan}} atau BELI {tgl, pemasok, no (lot)}.
   */
  const asalRetur = (tx, t) => tx.find((x) => x.id === t.ref) || t.asal || null;

  /** Status anggota pelanggan (turunan dari rujukan anggotaId bila ada); transaksi tanpa pelanggan = non-anggota. */
  const anggota = (S, id) => {
    return POS.anggotaRingkas.status(S, S.pelanggan.find((x) => x.id === id));
  };
  const akunBarang = (S, k) => {
    const b = S.barang.find((x) => x.k === k);
    return (b && b.akun) || '';
  };

  /**
   * @returns {{mutasi:Array, jurnal:Array, galat:Array, stok:Object, nomorBeli:Object, hppJual:Object, saldo:Object, piutang:Object, utang:Object}}
   */
  function hitung(S) {
    const pem = S.tpl.pemetaan;
    const galat = [];
    const tx = urutTx(S.tx.filter(aktif));
    const kasAkun = (cara) => (cara === 'bank' ? pem.bank : pem.kasTunai);
    // Barang titipan (konsinyasi)
    const barangDi = (k) => S.barang.find((b) => b.k === k);
    const titip = (k) => !!(barangDi(k) || {}).titipan;
    const penitipDi = (k) => (barangDi(k) || {}).penitip || '';
    /** Harga setor satuan: dari baris transaksi bila ada, lalu baris transaksi asal, lalu master barang. */
    const setorItem = (x, asalItem) =>
      x.setor !== undefined ? x.setor : asalItem && asalItem.setor !== undefined ? asalItem.setor : (barangDi(x.k) || {}).setor || 0;
    const adaTitipan = S.tx.some((t) => aktif(t) && ['TITIP', 'RTITIP', 'BAYAR_TITIP'].includes(t.jenis)) || S.tx.some((t) => aktif(t) && (t.item || []).some((x) => titip(x.k)));
    if (adaTitipan && (!pem.utangPenitip || !pem.komisi))
      galat.push('Template belum memuat akun Utang kepada Penitip dan Komisi Konsinyasi (pemetaan utangPenitip dan komisi). Minta template baru dari Bendahara.');
    const utangAkun = (id) => {
      const p = S.pemasok.find((x) => x.id === id);
      return (p && p.akun) || pem.utangUsaha;
    };

    // Nomor dokumen BELI/RBELI: -nnn per hari per jenis menurut urutan input
    const nomorBeli = {},
      nomorRbeli = {};
    const cacah = {};
    tx.forEach((t) => {
      if (t.jenis !== 'BELI' && t.jenis !== 'RBELI') return;
      const kunci = t.jenis + t.tgl;
      cacah[kunci] = (cacah[kunci] || 0) + 1;
      const no = 'POS-' + tglNo(t.tgl) + '-' + t.jenis + '-' + String(cacah[kunci]).padStart(3, '0');
      (t.jenis === 'BELI' ? nomorBeli : nomorRbeli)[t.id] = no;
    });

    // Mutasi dasar: stok awal, pembelian, penjualan, retur pembelian
    const M = [];
    (S.tpl.stokAwal || []).forEach((s, i) =>
      M.push({ d: s.tgl, no: s.lot || 'SA-' + (i + 1), k: s.k, j: 'Saldo Awal', q: +s.q, h: +s.h, ket: '' }),
    );
    const baris = (d, no, k, j, q, h, ket, lot, ref) => {
      const r = { d, no, k, j, q, h, ket: ket || '' };
      if (lot) r.lot = lot;
      r._ref = ref;
      return r;
    };
    tx.forEach((t) => {
      if (t.jenis === 'BELI')
        t.item.forEach((x) => {
          if (titip(x.k)) return galat.push('Pembelian ' + t.tgl + ': barang ' + x.k + ' adalah barang titipan, catat lewat Terima titipan.');
          M.push(baris(t.tgl, nomorBeli[t.id], x.k, 'Masuk', x.q, x.h, 'Faktur ' + (t.faktur || ''), null, t));
        });
    });
    const perHari = (jenis, f) => {
      const grup = {};
      tx.filter((t) => t.jenis === jenis).forEach((t) =>
        t.item.filter((x) => !titip(x.k)).forEach((x) => {
          const g = (grup[t.tgl + '|' + x.k] = grup[t.tgl + '|' + x.k] || { d: t.tgl, k: x.k, q: 0, h: 0, n: 0 });
          f(g, x, t);
        }),
      );
      return Object.values(grup);
    };
    perHari('JUAL', (g, x) => {
      g.q += x.q;
    }).forEach((g) => M.push(baris(g.d, 'POS-' + tglNo(g.d) + '-JUAL', g.k, 'Keluar', g.q, 0, 'Penjualan harian')));
    tx.forEach((t) => {
      if (t.jenis !== 'RBELI') return;
      const asal = asalRetur(tx, t);
      const lot = asal ? asal.no || nomorBeli[asal.id] : '';
      t.item.forEach((x) => M.push(baris(t.tgl, nomorRbeli[t.id], x.k, 'Keluar', x.q, 0, 'Retur pembelian', lot, t)));
    });
    const F1 = fifo(M);
    const hppJual = {}; // 'tgl|k' -> HPP per satuan penjualan hari itu
    M.forEach((r) => {
      if (r.j === 'Keluar' && r.no.endsWith('-JUAL')) hppJual[r.d + '|' + r.k] = F1.biaya.get(r) / r.q;
    });

    // Retur penjualan: Masuk pada HPP per satuan penjualan asal
    const rj = {};
    tx.filter((t) => t.jenis === 'RJUAL').forEach((t) => {
      const asal = asalRetur(tx, t);
      t.item.forEach((x) => {
        if (titip(x.k)) return;
        const h = !asal ? undefined : asal.hpp ? asal.hpp[x.k] : hppJual[asal.tgl + '|' + x.k];
        if (h === undefined) {
          galat.push('Retur penjualan ' + t.tgl + ': barang ' + x.k + ' tidak ada pada penjualan asal.');
          return;
        }
        const g = (rj[t.tgl + '|' + x.k] = rj[t.tgl + '|' + x.k] || { d: t.tgl, k: x.k, q: 0, nilai: 0 });
        g.q += x.q;
        g.nilai += x.q * h;
        x._hpp = h;
      });
    });
    Object.values(rj).forEach((g) =>
      M.push(baris(g.d, 'POS-' + tglNo(g.d) + '-RJUAL', g.k, 'Masuk', g.q, g.nilai / g.q, 'Retur penjualan')),
    );
    const F2 = fifo(M);

    // Opname: selisih terhadap stok sistem akhir hari itu
    const opname = [];
    tx.filter((t) => t.jenis === 'OPNAME').forEach((t) =>
      t.item.forEach((x) => {
        if (titip(x.k)) return;
        const f = fifo(M.concat(opname), t.tgl).per[x.k] || { q: 0, lapisan: [] };
        const sel = Math.round((x.fisik - f.q) * 1e6) / 1e6;
        x._sistem = f.q;
        x._selisih = sel;
        if (Math.abs(sel) < EPS) return;
        if (sel < 0)
          opname.push(baris(t.tgl, 'POS-' + tglNo(t.tgl) + '-OPNAME', x.k, 'Keluar', -sel, 0, 'Selisih opname'));
        else {
          const akhir = f.lapisan.length
            ? f.lapisan[f.lapisan.length - 1].h
            : (S.barang.find((b) => b.k === x.k) || {}).hargaBeli;
          if (!(akhir > 0)) {
            galat.push(
              'Opname ' + t.tgl + ': harga beli barang ' + x.k + ' belum ada, tidak bisa menilai selisih lebih.',
            );
            return;
          }
          opname.push(baris(t.tgl, 'POS-' + tglNo(t.tgl) + '-OPNAME', x.k, 'Masuk', sel, akhir, 'Selisih opname'));
        }
      }),
    );
    // Gabungkan baris opname per hari per barang
    const gabung = {};
    opname.forEach((r) => {
      const kk = r.d + '|' + r.k + '|' + r.j;
      if (gabung[kk]) {
        gabung[kk].h = (gabung[kk].h * gabung[kk].q + r.h * r.q) / (gabung[kk].q + r.q);
        gabung[kk].q += r.q;
      } else gabung[kk] = r;
    });
    Object.values(gabung).forEach((r) => M.push(r));
    const F = fifo(M);
    F.minus.forEach((k) => galat.push('Stok minus pada barang ' + k + ': penjualan/retur/opname melebihi stok.'));

    // Barang titipan: stok (jumlah) dan utang per penitip, di luar FIFO dan persediaan
    const utangPenitip = {},
      komisiPenitip = {},
      peristiwa = [], // {k, tgl, q}: perubahan stok titipan selain opname
      opTitip = []; // {tgl, k, nilai}: selisih kurang opname titipan (ditanggung koperasi)
    (S.penitip || []).forEach((p) => {
      utangPenitip[p.id] = p.saldoAwal || 0;
    });
    const ubahUtang = (id, n) => {
      if (id) utangPenitip[id] = (utangPenitip[id] || 0) + n;
    };
    S.barang
      .filter((b) => b.titipan)
      .forEach((b) => {
        if (!b.penitip || !(S.penitip || []).some((p) => p.id === b.penitip))
          galat.push('Barang titipan ' + b.k + ': penitip belum dipilih.');
        if (!(b.setor > 0)) galat.push('Barang titipan ' + b.k + ': harga setor belum diisi.');
      });
    tx.forEach((t) => {
      if (t.jenis === 'TITIP' || t.jenis === 'RTITIP')
        t.item.forEach((x) => {
          if (!titip(x.k)) return galat.push((t.jenis === 'TITIP' ? 'Terima' : 'Kembalikan') + ' titipan ' + t.tgl + ': barang ' + x.k + ' bukan barang titipan.');
          if (penitipDi(x.k) !== t.penitip) galat.push('Titipan ' + t.tgl + ': barang ' + x.k + ' bukan milik penitip yang dipilih.');
          peristiwa.push({ k: x.k, tgl: t.tgl, q: t.jenis === 'TITIP' ? x.q : -x.q });
        });
      if (t.jenis === 'JUAL')
        t.item.forEach((x) => {
          if (!titip(x.k)) return;
          const s = setorItem(x);
          if (x.harga < s) galat.push('Penjualan ' + t.tgl + ': harga jual ' + x.k + ' (' + x.harga + ') di bawah harga setor (' + s + ').');
          peristiwa.push({ k: x.k, tgl: t.tgl, q: -x.q });
        });
      if (t.jenis === 'RJUAL')
        t.item.forEach((x) => {
          if (titip(x.k)) peristiwa.push({ k: x.k, tgl: t.tgl, q: x.q });
        });
    });
    const stokTitipPada = (k, tgl) =>
      peristiwa.filter((e) => e.k === k && e.tgl <= tgl).reduce((a, e) => a + e.q, 0) +
      opTitip.filter((e) => e.k === k && e.tgl <= tgl).reduce((a, e) => a + e.q, 0);
    // utang dan opname menurut urutan transaksi
    tx.forEach((t) => {
      if (t.jenis === 'JUAL')
        t.item.forEach((x) => {
          if (!titip(x.k)) return;
          ubahUtang(penitipDi(x.k), bulat(x.q * setorItem(x)));
          komisiPenitip[penitipDi(x.k)] = (komisiPenitip[penitipDi(x.k)] || 0) + bulat(x.q * x.harga) - bulat(x.q * setorItem(x));
        });
      if (t.jenis === 'RJUAL') {
        const asal = asalRetur(tx, t);
        t.item.forEach((x) => {
          if (!titip(x.k)) return;
          const ai = asal && asal.item.find((y) => y.k === x.k);
          ubahUtang(penitipDi(x.k), -bulat(x.q * setorItem(x, ai)));
          komisiPenitip[penitipDi(x.k)] = (komisiPenitip[penitipDi(x.k)] || 0) - (bulat(x.q * hargaRetur(x, asal)) - bulat(x.q * setorItem(x, ai)));
        });
      }
      if (t.jenis === 'BAYAR_TITIP') {
        ubahUtang(t.penitip, -t.jumlah);
        if (utangPenitip[t.penitip] < 0)
          galat.push('Pembayaran penitip ' + t.tgl + ': jumlah ' + t.jumlah + ' melebihi utang kepada penitip.');
      }
      if (t.jenis === 'OPNAME')
        t.item.forEach((x) => {
          if (!titip(x.k)) return;
          const sistem = stokTitipPada(x.k, t.tgl),
            sel = Math.round((x.fisik - sistem) * 1e6) / 1e6;
          x._sistem = sistem;
          x._selisih = sel;
          if (Math.abs(sel) < EPS) return;
          opTitip.push({ k: x.k, tgl: t.tgl, q: sel, nilai: sel < 0 ? bulat(-sel * setorItem(x)) : 0, penitip: penitipDi(x.k) });
          if (sel < 0) ubahUtang(penitipDi(x.k), bulat(-sel * setorItem(x)));
        });
    });
    const stokTitipan = {};
    [...new Set(S.barang.filter((b) => b.titipan).map((b) => b.k))].forEach((k) => {
      const tanggal = [...new Set(peristiwa.filter((e) => e.k === k).map((e) => e.tgl).concat(opTitip.filter((e) => e.k === k).map((e) => e.tgl)))].sort();
      stokTitipan[k] = stokTitipPada(k, '9999-12-31');
      if (tanggal.some((d) => stokTitipPada(k, d) < -EPS)) galat.push('Stok titipan minus pada barang ' + k + ': penjualan/retur melebihi barang yang dititipkan.');
    });

    // Nilai akhir tiap mutasi dan keluaran mutasiStok
    const mutasi = M.filter((r) => r.j !== 'Saldo Awal').map((r) => {
      const nilai = r.j === 'Keluar' ? F.biaya.get(r) : bulat(r.q * r.h);
      const o = {
        d: r.d,
        no: r.no,
        k: r.k,
        j: r.j,
        q: r.q,
        h: r.j === 'Keluar' ? Math.round((nilai / r.q) * 100) / 100 : Math.round(r.h * 100) / 100,
        nilai,
        ket: r.ket,
      };
      if (r.lot) o.lot = r.lot;
      return o;
    });
    // Peta nilai Keluar/Masuk per (hari, jenis, barang) untuk jurnal
    const nilaiPer = {};
    mutasi.forEach((r) => {
      const jenis = r.no.replace(/^POS-\d{8}-/, '').replace(/-\d+$/, '');
      const kk = r.d + '|' + jenis + '|' + r.k + '|' + r.j;
      nilaiPer[kk] = (nilaiPer[kk] || 0) + r.nilai;
    });
    const nilaiHari = (d, jenis, j) =>
      Object.keys(nilaiPer)
        .filter((kk) => kk.startsWith(d + '|' + jenis + '|') && kk.endsWith('|' + j))
        .map((kk) => ({ k: kk.split('|')[2], nilai: nilaiPer[kk] }));

    // Jurnal
    const jurnal = [];
    const J = (d, no, akun, db, kr, ket, kom) => {
      if (!db && !kr) return;
      const r = { d, no, ak: akun + ' ' + namaAkun(S, akun), db: db || 0, kr: kr || 0, ket };
      if (kom) r.kom = kom;
      jurnal.push(r);
    };
    const perAkunPersediaan = (daftar) => {
      const a = {};
      daftar.forEach((x) => {
        const ak = akunBarang(S, x.k) || '(akun belum diisi)';
        a[ak] = (a[ak] || 0) + x.nilai;
      });
      return Object.keys(a)
        .sort()
        .map((ak) => [ak, a[ak]]);
    };
    const hari = (jenis) => [...new Set(tx.filter((t) => t.jenis === jenis).map((t) => t.tgl))];

    hari('JUAL').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-JUAL';
      const ts = tx.filter((t) => t.jenis === 'JUAL' && t.tgl === d);
      const kas = {};
      let piutang = 0,
        total = 0,
        totTit = 0, // nilai penjualan barang titipan
        setorTit = 0; // bagian penitip
      ts.forEach((t) => {
        const tot = totalJual(t);
        total += tot;
        t.item.forEach((x) => {
          if (!titip(x.k)) return;
          totTit += bulat(x.q * x.harga);
          setorTit += bulat(x.q * setorItem(x));
        });
        const ang = anggota(S, t.pelanggan);
        const dibayar = (t.tunai || 0) + (t.bank || 0) + (t.kredit || 0);
        if (dibayar !== tot)
          galat.push('Penjualan ' + d + ': pembayaran ' + dibayar + ' tidak sama dengan total ' + tot + '.');
        [
          ['tunai', t.tunai],
          ['bank', t.bank],
        ].forEach(([c, v]) => {
          if (v) {
            const kk = c + '|' + (ang ? 'a' : 'n');
            kas[kk] = (kas[kk] || 0) + v;
          }
        });
        piutang += t.kredit || 0;
      });
      ['tunai|a', 'tunai|n', 'bank|a', 'bank|n'].forEach((kk) => {
        if (kas[kk]) {
          const [c, a] = kk.split('|');
          J(
            d,
            no,
            kasAkun(c),
            kas[kk],
            0,
            'Penjualan ' + (c === 'bank' ? 'non-tunai' : 'tunai') + (a === 'a' ? ' anggota' : ' non-anggota'),
            a === 'a' ? KOM.anggota : KOM.non,
          );
        }
      });
      J(d, no, pem.piutang, piutang, 0, 'Penjualan kredit');
      J(d, no, pem.penjualan, 0, total - totTit, 'Penjualan harian');
      J(d, no, pem.utangPenitip, 0, setorTit, 'Utang kepada penitip (barang titipan terjual)');
      J(d, no, pem.komisi, 0, totTit - setorTit, 'Komisi konsinyasi');
      const per = perAkunPersediaan(nilaiHari(d, 'JUAL', 'Keluar'));
      J(
        d,
        no,
        pem.hpp,
        per.reduce((s, x) => s + x[1], 0),
        0,
        'HPP penjualan harian',
      );
      per.forEach(([ak, v]) => J(d, no, ak, 0, v, 'HPP penjualan harian'));
    });

    hari('PELUNASAN').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-PELUNASAN';
      const kas = {};
      let total = 0;
      tx.filter((t) => t.jenis === 'PELUNASAN' && t.tgl === d).forEach((t) => {
        const ang = anggota(S, t.pelanggan);
        [
          ['tunai', t.tunai],
          ['bank', t.bank],
        ].forEach(([c, v]) => {
          if (v) {
            const kk = c + '|' + (ang ? 'a' : 'n');
            kas[kk] = (kas[kk] || 0) + v;
            total += v;
          }
        });
      });
      ['tunai|a', 'tunai|n', 'bank|a', 'bank|n'].forEach((kk) => {
        if (kas[kk]) {
          const [c, a] = kk.split('|');
          J(
            d,
            no,
            kasAkun(c),
            kas[kk],
            0,
            'Pelunasan piutang' + (a === 'a' ? ' anggota' : ' non-anggota'),
            a === 'a' ? KOM.anggota : KOM.non,
          );
        }
      });
      J(d, no, pem.piutang, 0, total, 'Pelunasan piutang');
    });

    tx.filter((t) => t.jenis === 'BELI').forEach((t) => {
      const no = nomorBeli[t.id];
      const tot = jumlahItem(t.item, (x) => bulat(x.q * x.h));
      const per = perAkunPersediaan(t.item.map((x) => ({ k: x.k, nilai: bulat(x.q * x.h) })));
      per.forEach(([ak, v]) => J(t.tgl, no, ak, v, 0, 'Pembelian faktur ' + (t.faktur || '')));
      if (t.cara === 'kredit') J(t.tgl, no, utangAkun(t.pemasok), 0, tot, 'Pembelian faktur ' + (t.faktur || ''));
      else J(t.tgl, no, kasAkun(t.cara), 0, tot, 'Pembelian faktur ' + (t.faktur || ''));
    });

    hari('BAYAR').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-BAYAR';
      const utang = {},
        kas = {};
      tx.filter((t) => t.jenis === 'BAYAR' && t.tgl === d).forEach((t) => {
        const a = utangAkun(t.pemasok);
        utang[a] = (utang[a] || 0) + t.jumlah;
        kas[t.dari] = (kas[t.dari] || 0) + t.jumlah;
      });
      Object.keys(utang)
        .sort()
        .forEach((a) => J(d, no, a, utang[a], 0, 'Pembayaran utang pemasok'));
      Object.keys(kas)
        .sort()
        .forEach((c) => J(d, no, kasAkun(c), 0, kas[c], 'Pembayaran utang pemasok'));
    });

    hari('RJUAL').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-RJUAL';
      const kas = {};
      let piutang = 0,
        total = 0,
        totTit = 0,
        setorTit = 0;
      tx.filter((t) => t.jenis === 'RJUAL' && t.tgl === d).forEach((t) => {
        const asal = asalRetur(tx, t);
        const nilai = nilaiRjual(t, asal);
        total += nilai;
        t.item.forEach((x) => {
          if (!titip(x.k)) return;
          totTit += bulat(x.q * hargaRetur(x, asal));
          setorTit += bulat(x.q * setorItem(x, asal && asal.item.find((y) => y.k === x.k)));
        });
        if (t.cara === 'piutang') piutang += nilai;
        else {
          const kk = t.cara + '|' + (anggota(S, asal && asal.pelanggan) ? 'a' : 'n');
          kas[kk] = (kas[kk] || 0) + nilai;
        }
      });
      J(d, no, pem.penjualan, total - totTit, 0, 'Retur penjualan');
      J(d, no, pem.utangPenitip, setorTit, 0, 'Retur penjualan barang titipan');
      J(d, no, pem.komisi, totTit - setorTit, 0, 'Retur komisi konsinyasi');
      const per = perAkunPersediaan(nilaiHari(d, 'RJUAL', 'Masuk'));
      per.forEach(([ak, v]) => J(d, no, ak, v, 0, 'Barang retur kembali ke stok'));
      ['tunai|a', 'tunai|n', 'bank|a', 'bank|n'].forEach((kk) => {
        if (kas[kk]) {
          const [c, a] = kk.split('|');
          J(d, no, kasAkun(c), 0, kas[kk], 'Pengembalian dana retur', a === 'a' ? KOM.anggota : KOM.non);
        }
      });
      J(d, no, pem.piutang, 0, piutang, 'Retur penjualan kredit');
      J(
        d,
        no,
        pem.hpp,
        0,
        per.reduce((s, x) => s + x[1], 0),
        'HPP retur penjualan',
      );
    });

    tx.filter((t) => t.jenis === 'RBELI').forEach((t) => {
      const no = nomorRbeli[t.id];
      const per = perAkunPersediaan(
        nilaiHari(t.tgl, 'RBELI', 'Keluar')
          .filter((x) => t.item.some((y) => y.k === x.k))
          .map((x) => ({
            k: x.k,
            nilai: mutasi.filter((m) => m.no === no && m.k === x.k).reduce((s, m) => s + m.nilai, 0),
          })),
      );
      const tot = per.reduce((s, x) => s + x[1], 0);
      if (t.cara === 'utang') {
        const asal = asalRetur(tx, t);
        J(t.tgl, no, utangAkun(asal && asal.pemasok), tot, 0, 'Retur pembelian');
      } else J(t.tgl, no, kasAkun(t.cara), tot, 0, 'Retur pembelian', KOM.beli);
      per.forEach(([ak, v]) => J(t.tgl, no, ak, 0, v, 'Retur pembelian'));
    });

    hari('OPNAME').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-OPNAME';
      const kurang = perAkunPersediaan(nilaiHari(d, 'OPNAME', 'Keluar')),
        lebih = perAkunPersediaan(nilaiHari(d, 'OPNAME', 'Masuk'));
      const tk = kurang.reduce((s, x) => s + x[1], 0),
        tl = lebih.reduce((s, x) => s + x[1], 0);
      J(d, no, pem.selisihOpnameKurang, tk, 0, 'Selisih stok kurang');
      lebih.forEach(([ak, v]) => J(d, no, ak, v, 0, 'Selisih stok lebih'));
      kurang.forEach(([ak, v]) => J(d, no, ak, 0, v, 'Selisih stok kurang'));
      J(d, no, pem.selisihOpnameLebih, 0, tl, 'Selisih stok lebih');
    });

    hari('SETOR').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-SETOR';
      const tot = tx.filter((t) => t.jenis === 'SETOR' && t.tgl === d).reduce((s, t) => s + t.jumlah, 0);
      J(d, no, pem.bank, tot, 0, 'Setoran kas ke bank');
      J(d, no, pem.kasTunai, 0, tot, 'Setoran kas ke bank');
    });

    hari('BAYAR_TITIP').forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-BAYARTITIP';
      const kas = {};
      let tot = 0;
      tx.filter((t) => t.jenis === 'BAYAR_TITIP' && t.tgl === d).forEach((t) => {
        kas[t.dari] = (kas[t.dari] || 0) + t.jumlah;
        tot += t.jumlah;
      });
      J(d, no, pem.utangPenitip, tot, 0, 'Pembayaran kepada penitip');
      Object.keys(kas)
        .sort()
        .forEach((c) => J(d, no, kasAkun(c), 0, kas[c], 'Pembayaran kepada penitip'));
    });

    [...new Set(opTitip.filter((e) => e.nilai > 0).map((e) => e.tgl))].forEach((d) => {
      const no = 'POS-' + tglNo(d) + '-OPTITIP';
      const tot = opTitip.filter((e) => e.tgl === d).reduce((a, e) => a + e.nilai, 0);
      J(d, no, pem.selisihOpnameKurang, tot, 0, 'Selisih stok titipan kurang (ditanggung koperasi)');
      J(d, no, pem.utangPenitip, 0, tot, 'Selisih stok titipan kurang (ditanggung koperasi)');
    });

    // Pemeriksaan keseimbangan tiap No Bukti
    const per = {};
    jurnal.forEach((r) => {
      const s = (per[r.no] = per[r.no] || { db: 0, kr: 0 });
      s.db += r.db;
      s.kr += r.kr;
    });
    Object.keys(per).forEach((no) => {
      if (per[no].db !== per[no].kr)
        galat.push('Jurnal ' + no + ' tidak seimbang (' + per[no].db + ' vs ' + per[no].kr + ').');
    });

    // Saldo akun (menurut sifat normal) dari saldo referensi template + jurnal; piutang/utang per pihak
    const coaNormal = {};
    (S.tpl.coa || []).forEach((a) => {
      coaNormal[a[0]] = a[2];
    });
    const saldoPada = (sampai) => {
      const s = Object.assign({}, S.tpl.saldoReferensi || {});
      jurnal.forEach((r) => {
        if (sampai && r.d > sampai) return;
        const kode = r.ak.split(' ')[0];
        if (!/^(1\.1\.1\.|1\.1\.2\.|1\.1\.4\.|2\.1\.3\.)/.test(kode)) return;
        s[kode] = (s[kode] || 0) + (coaNormal[kode] === 'Kredit' ? r.kr - r.db : r.db - r.kr);
      });
      return s;
    };
    // Saldo piutang/utang per pihak: saldo awal + transaksi sampai tanggal `sampai` (kosong = semua)
    const pihakPada = (sampai) => {
      const piutang = {},
        utang = {};
      S.pelanggan.forEach((p) => {
        piutang[p.id] = p.saldoAwal || 0;
      });
      S.pemasok.forEach((p) => {
        utang[p.id] = p.saldoAwal || 0;
      });
      const ubah = (peta, id, n) => {
        if (id) peta[id] = (peta[id] || 0) + n;
      };
      tx.forEach((t) => {
        if (sampai && t.tgl > sampai) return;
        const asal = t.ref ? asalRetur(tx, t) : null;
        if (t.jenis === 'JUAL') ubah(piutang, t.pelanggan, t.kredit || 0);
        if (t.jenis === 'PELUNASAN') ubah(piutang, t.pelanggan, -((t.tunai || 0) + (t.bank || 0)));
        if (t.jenis === 'RJUAL' && t.cara === 'piutang') ubah(piutang, asal && asal.pelanggan, -nilaiRjual(t, asal));
        if (t.jenis === 'BELI' && t.cara === 'kredit')
          ubah(
            utang,
            t.pemasok,
            jumlahItem(t.item, (x) => bulat(x.q * x.h)),
          );
        if (t.jenis === 'BAYAR') ubah(utang, t.pemasok, -t.jumlah);
        if (t.jenis === 'RBELI' && t.cara === 'utang')
          ubah(
            utang,
            asal && asal.pemasok,
            -jumlahItem(
              mutasi.filter((r) => r.no === nomorRbeli[t.id]),
              (r) => r.nilai,
            ),
          );
      });
      return { piutang, utang };
    };
    const { piutang, utang } = pihakPada();
    // Stok yang masih bisa dijual pada tanggal tgl: terendah dari stok pada tgl dan pada tiap tanggal transaksi sesudahnya
    const tanggalMutasi = [...new Set(M.map((r) => r.d))];
    const stokTersedia = (k, tgl) =>
      Math.min.apply(
        null,
        [tgl].concat(tanggalMutasi.filter((d) => d > tgl)).map((d) => (fifo(M, d).per[k] || { q: 0 }).q),
      );
    return {
      mutasi,
      jurnal,
      galat,
      stok: F.per,
      stokTersedia,
      nomorBeli,
      nomorRbeli,
      hppJual,
      saldoPada,
      pihakPada,
      piutang,
      utang,
      stokTitipan,
      utangPenitip,
      komisiPenitip,
      tx,
    };
  }

  function namaAkun(S, kode) {
    const a = (S.tpl.coa || []).find((x) => x[0] === kode);
    return a ? a[1] : '';
  }

  const tglId = (d) => d.split('-').reverse().join('/');
  const rp = (n) => (n < 0 ? '-' : '') + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  /** Alasan transaksi baru t tidak boleh dicatat karena tanggalnya; '' bila boleh. */
  function cekTanggal(S, t) {
    const posisi = S.tpl && S.tpl.posisiStok;
    if (posisi && t.tgl <= posisi)
      return (
        'Tanggal ' +
        tglId(t.tgl) +
        ' sudah termasuk saldo template (posisi ' +
        tglId(posisi) +
        '), jadi transaksi baru tidak bisa dicatat. Hubungi bendahara.'
      );
    const asal = t.ref && S.tx.find((x) => x.id === t.ref);
    if (asal && t.tgl < asal.tgl)
      return 'Tanggal retur tidak boleh sebelum tanggal transaksi asal (' + tglId(asal.tgl) + ').';
    return '';
  }

  /** Selisih total piutang dan utang per pihak (hasil geser) terhadap saldo referensi template. */
  function selisihPihak(S, t, saldo) {
    const ref = t.saldoReferensi || {},
      pem = t.pemetaan;
    const total = (o) => Object.keys(o).reduce((s, k) => s + o[k], 0);
    // Hanya akun utang yang dipakai pemasok POS; akun 2.1.3 lain (mis. dana bergulir) bukan urusan POS
    const akunUtang = new Set([pem.utangUsaha].concat(S.pemasok.map((p) => p.akun).filter(Boolean)));
    const pesan = [];
    const banding = (nama, pos, akt) => {
      if (bulat(pos) !== bulat(akt))
        pesan.push(
          'Total ' +
            nama +
            ' di POS Rp' +
            rp(pos) +
            ', di KDMP Akuntansi Rp' +
            rp(akt) +
            ' (posisi ' +
            tglId(t.posisiStok) +
            ').',
        );
    };
    banding('piutang', total(saldo.piutang), ref[pem.piutang] || 0);
    banding(
      'utang pemasok',
      total(saldo.utang),
      [...akunUtang].reduce((s, k) => s + (ref[k] || 0), 0),
    );
    return pesan;
  }

  /**
   * Rencana memuat template baru: transaksi sampai t.posisiStok dibuang (sudah masuk KDMP Akuntansi), sehingga
   * saldo awal tiap pelanggan dan pemasok harus digeser ke tanggal itu. Retur sesudah tanggal itu atas transaksi
   * yang dibuang diberi salinan transaksi asalnya. Tidak mengubah S.
   * @returns {{ok:true, dibuang:number, saldo:?{piutang:Object, utang:Object}, asal:Object, peringatan:string[]} | {ok:false, galat:string}}
   */
  function rencanaGantiTemplat(S, t) {
    const tolak = (galat) => ({ ok: false, galat: 'Template tidak dimuat. ' + galat });
    if (S.posisiSaldoAwal && t.posisiStok < S.posisiSaldoAwal)
      return tolak(
        'Posisi stoknya (' +
          tglId(t.posisiStok) +
          ') lebih lama daripada saldo awal piutang dan utang di POS (' +
          tglId(S.posisiSaldoAwal) +
          '), dan transaksi sebelum itu sudah dibuang. Pakai template yang lebih baru, atau pulihkan backup lama dulu.',
      );
    const lewat = (x) => x.tgl <= t.posisiStok;
    const cari = (id) => S.tx.find((a) => a.id === id);
    // Hanya mungkin pada data lama: retur bertanggal sebelum transaksi asalnya
    const terbalik = S.tx.filter(aktif).filter((x) => {
      const a = x.ref && cari(x.ref);
      return a && lewat(x) && !lewat(a);
    });
    if (terbalik.length)
      return tolak(
        'Retur bertanggal ' +
          [...new Set(terbalik.map((x) => tglId(x.tgl)))].join(', ') +
          ' mendahului transaksi asalnya. Di Keuangan › Riwayat Transaksi, batalkan retur itu, catat ulang dengan tanggal yang tidak sebelum transaksi asal, lalu muat template lagi.',
      );
    const dibuang = S.tx.filter(lewat).length;
    const H = S.tpl ? hitung(S) : null;
    const saldo = H && H.pihakPada(t.posisiStok);
    const asal = {}; // id retur -> salinan transaksi asal
    S.tx.forEach((x) => {
      const a = aktif(x) && x.ref && cari(x.ref);
      if (!H || !a || lewat(x) || !lewat(a)) return;
      if (a.jenis === 'BELI') {
        asal[x.id] = { tgl: a.tgl, pemasok: a.pemasok, no: H.nomorBeli[a.id] };
        return;
      }
      const hpp = {};
      a.item.forEach((y) => {
        hpp[y.k] = H.hppJual[a.tgl + '|' + y.k];
      });
      asal[x.id] = {
        tgl: a.tgl,
        pelanggan: a.pelanggan || null,
        item: a.item.map((y) => ({ k: y.k, harga: y.harga })),
        hpp,
      };
    });
    return {
      ok: true,
      dibuang,
      saldo: dibuang ? saldo : null,
      asal,
      peringatan: saldo ? selisihPihak(S, t, saldo) : [],
    };
  }

  /** Memuat template baru ke S sesuai rencana. S tidak berubah bila ditolak. */
  function gantiTemplat(S, t) {
    const r = rencanaGantiTemplat(S, t);
    if (!r.ok) return r;
    if (r.saldo) {
      S.pelanggan.forEach((p) => {
        p.saldoAwal = r.saldo.piutang[p.id] || 0;
      });
      S.pemasok.forEach((p) => {
        p.saldoAwal = r.saldo.utang[p.id] || 0;
      });
      S.posisiSaldoAwal = t.posisiStok;
    }
    S.tx.forEach((x) => {
      if (r.asal[x.id]) x.asal = r.asal[x.id];
    });
    S.tx = S.tx.filter((x) => x.tgl > t.posisiStok);
    S.tpl = t;
    return r;
  }

  POS.mesin = {
    idUnik,
    aktif,
    hitung,
    fifo,
    KOM,
    bulat,
    totalJual,
    barisRetur,
    susunRetur,
    cekTanggal,
    sudahDikirim,
    postingDiketahui,
    tandaiPosting,
    rencanaGantiTemplat,
    gantiTemplat,
  };
})((globalThis.POS = globalThis.POS || {}));
