/*
 * Tab Master (barang, pelanggan, pemasok), Riwayat, dan Sinkron & Backup (template, data POS, backup).
 */
(function (POS) {
  'use strict';
  const { A, F, R, u: U } = POS;
  const { esc, rp, qty } = U;
  const simpan = () => POS.simpan.jadwalkan(U.s());
  /** Mode PWA (aplikasi terpasang, dibuka lewat alamat web): jalur satu perangkat jadi utama, tombol berkas dilipat di "Lanjutan". `?pwa=1` untuk uji. */
  const PWA = () =>
    /^https?:$/.test(location.protocol) &&
    ((globalThis.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || /[?&]pwa=1/.test(location.search));
  const lanjutan = (judul, isi) => (PWA() ? `<details><summary>${judul}</summary>${isi}</details>` : isi);
  const bukaSerah = () =>
    new Promise((ok, no) => {
      const r = indexedDB.open('kdmp-serah', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
  const bacaSerah = async (kunci) => {
    const db = await bukaSerah();
    try {
      return await new Promise((ok, no) => {
        const q = db.transaction('s', 'readonly').objectStore('s').get(kunci);
        q.onsuccess = () => ok(q.result);
        q.onerror = () => no(q.error);
      });
    } finally {
      db.close();
    }
  };
  const unduh = (nama, isi, tipe) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([isi], { type: tipe || 'application/json' }));
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const tautanPilih = (S, p) => {
    const D = S.anggotaRingkas || [];
    if (!D.length) return '<span class=c>belum ada daftar anggota</span>';
    const dipakai = new Set(S.pelanggan.filter((x) => x.id !== p.id && x.anggotaId).map((x) => x.anggotaId));
    return `<select data-b="m.tautan" data-id="${esc(p.id)}"><option value="">(tidak ditautkan)</option>${D.filter((r) => !dipakai.has(r.id))
      .map((r) => `<option value="${esc(r.id)}" ${r.id === p.anggotaId ? 'selected' : ''}>${esc(r.no)} - ${esc(r.nama)}${r.status === 'keluar' ? ' (keluar)' : ''}</option>`)
      .join('')}</select>`;
  };
  const idPerangkat = () => {
    try {
      let x = localStorage.getItem('kdmp-pos-perangkat');
      if (!x) localStorage.setItem('kdmp-pos-perangkat', (x = DBS.idPerangkat()));
      return x;
    } catch (e) {
      return DBS.idPerangkat();
    }
  };
  const pakai = (S, jenis, f) => S.tx.some((t) => f(t));

  // ---------- Master
  R['Data Master'] = () => {
    const S = U.s();
    const akunP = U.akunCoa('1.1.4.'),
      akunU = U.akunCoa('2.1.3.');
    const dariTpl = (k) => ((S.tpl && S.tpl.barang) || []).some((b) => b.k === k);
    return `<h2>Data Master</h2>
<div class=card><h3>Barang</h3><table><tr><th>Kode</th><th>Nama</th><th>Barcode</th><th>Akun persediaan</th><th class=n>Harga jual</th><th class=n>Harga beli terakhir</th><th></th></tr>
${S.barang
  .map(
    (
      b,
      i,
    ) => `<tr><td>${dariTpl(b.k) ? esc(b.k) : `<input class=s style="width:110px" value="${esc(b.k)}" data-f="m.b.${i}.k" data-r="m.ubah">`}</td>
<td><input value="${esc(b.n)}" data-f="m.b.${i}.n" data-r="m.ubah"></td>
<td style="white-space:nowrap"><input style="width:130px" value="${esc(b.barcode || '')}" data-f="m.b.${i}.barcode" data-r="m.ubah" placeholder="scan / ketik">${POS.kamera.tersedia() ? ` <button class=x data-a="m.pindai" data-i="${i}">Pindai</button>` : ''}</td>
<td><select data-f="m.b.${i}.akun" data-r="m.ubah">${U.opt(akunP, b.akun, '— pilih —')}</select></td>
<td class=n><input class=n value="${b.harga || ''}" data-t=num data-f="m.b.${i}.harga" data-r="m.ubah"></td>
<td class=n><input class=n value="${b.hargaBeli || ''}" data-t=num data-f="m.b.${i}.hargaBeli" data-r="m.ubah"></td>
<td>${dariTpl(b.k) ? '' : `<button class=k data-a="m.hapusB" data-i="${i}">hapus</button>`}</td></tr>`,
  )
  .join('')}</table>
<div class=bar><button class=x data-a="m.tambahB">+ Barang baru</button></div>
<p class=c>Barcode hanya ada di POS (tidak dikirim ke KDMP Akuntansi). Pemindai fisik cukup diarahkan ke kolom Barcode lalu scan. Barang dari template tidak bisa dihapus atau diganti kodenya. Barang baru dikirim ke KDMP Akuntansi sebagai barangBaru — pastikan akun persediaannya terisi.</p></div>
<div class=card><h3>Pelanggan</h3><table><tr><th>No. anggota</th><th>Nama</th><th>Anggota</th><th>Tautan anggota USP</th><th class=n>Saldo awal piutang</th><th></th></tr>
${S.pelanggan
  .map(
    (
      p,
      i,
    ) => `<tr><td><input class=s value="${esc(p.noAnggota || '')}" data-f="m.p.${i}.noAnggota" data-r="m.ubah"></td><td><input value="${esc(p.nama)}" data-f="m.p.${i}.nama" data-r="m.ubah"></td><td>${p.anggotaId ? (POS.anggotaRingkas.status(S, p) ? 'Anggota' : 'Keluar') : `<input type=checkbox ${p.anggota ? 'checked' : ''} data-f="m.p.${i}.anggota" data-r="m.ubah">`}</td><td>${tautanPilih(S, p)}</td>
<td class=n><input class=n value="${p.saldoAwal || ''}" data-t=num data-f="m.p.${i}.saldoAwal" data-r="m.ubah"></td><td><button class=k data-a="m.hapusP" data-i="${i}">hapus</button></td></tr>`,
  )
  .join('')}</table>
<div class=bar><button class=x data-a="m.tambahP">+ Pelanggan</button></div>
<p class=c>Daftar anggota ringkas (${(S.anggotaRingkas || []).length} anggota${S.acuan && S.acuan.usp ? ', dari USP ' + esc(String(S.acuan.usp.asal || '').slice(0, 10)) : ''}) diimpor dari backup USP lewat Sinkron &amp; Backup. Pelanggan yang ditautkan memakai status anggota dari USP.</p>
<p class=c>Status anggota menentukan komponen arus kas penerimaan (anggota atau non-anggota). Penjualan tanpa pelanggan dianggap non-anggota.</p></div>
<div class=card><h3>Pemasok</h3><table><tr><th>Nama</th><th>Akun utang usaha</th><th class=n>Saldo awal utang</th><th></th></tr>
${S.pemasok
  .map(
    (
      p,
      i,
    ) => `<tr><td><input value="${esc(p.nama)}" data-f="m.s.${i}.nama" data-r="m.ubah"></td><td><select data-f="m.s.${i}.akun" data-r="m.ubah">${U.opt(akunU, p.akun, '— pilih —')}</select></td>
<td class=n><input class=n value="${p.saldoAwal || ''}" data-t=num data-f="m.s.${i}.saldoAwal" data-r="m.ubah"></td><td><button class=k data-a="m.hapusS" data-i="${i}">hapus</button></td></tr>`,
  )
  .join('')}</table>
<div class=bar><button class=x data-a="m.tambahS">+ Pemasok</button></div></div>`;
  };
  // Nilai tabel Master disimpan langsung ke state (F.m.<b|p|s>.<i>.<kolom> disalin ke S)
  A['m.ubah'] = (el) => {
    const [, j, i, kolom] = el.dataset.f.split('.');
    const S = U.s(),
      daftar = j === 'b' ? S.barang : j === 'p' ? S.pelanggan : S.pemasok;
    const baris = daftar[+i];
    if (!baris) return;
    const v = el.type === 'checkbox' ? el.checked : el.dataset.t === 'num' ? U.ubahBilangan(el.value) : el.value.trim();
    if (kolom === 'k' && S.barang.some((b, x) => x !== +i && b.k === v)) {
      U.toast('Kode barang sudah dipakai.', true);
      return U.render();
    }
    if (kolom === 'k' && baris.k && pakai(S, 'x', (t) => (t.item || []).some((x) => x.k === baris.k))) {
      U.toast('Kode tidak bisa diganti: barang sudah dipakai di transaksi.', true);
      return U.render();
    }
    if (
      kolom === 'nama' &&
      j !== 'b' &&
      daftar.some((x, n) => n !== +i && x.nama.trim().toLowerCase() === v.toLowerCase())
    ) {
      U.toast('Nama sudah dipakai; beri nama yang berbeda agar mudah dicari.', true);
      return U.render();
    }
    if (kolom === 'barcode' && v && S.barang.some((b, x) => x !== +i && b.barcode === v)) {
      U.toast('Barcode itu sudah dipakai barang lain.', true);
      return U.render();
    }
    if (
      kolom === 'noAnggota' &&
      v &&
      daftar.some((x, n) => n !== +i && String(x.noAnggota || '').toLowerCase() === v.toLowerCase())
    ) {
      U.toast('Nomor anggota sudah dipakai.', true);
      return U.render();
    }
    baris[kolom] = v;
    simpan();
  };
  A['m.pindai'] = (el) =>
    POS.kamera.pindai((kode) => {
      const S = U.s(),
        i = +el.dataset.i;
      if (S.barang.some((b, x) => x !== i && b.barcode === kode))
        return U.toast('Barcode ' + kode + ' sudah dipakai barang lain.', true);
      S.barang[i].barcode = kode;
      simpan();
      if (U.pos() === 'Pengaturan') U.render();
    });
  const idBaru = () => POS.mesin.idUnik();
  A['m.tambahB'] = () => {
    U.s().barang.push({ k: 'BRG-' + (U.s().barang.length + 1), n: '', akun: '', harga: 0, hargaBeli: 0 });
    simpan();
    U.render();
  };
  A['m.tambahP'] = () => {
    U.s().pelanggan.push({ id: idBaru('p'), nama: 'Pelanggan baru', anggota: false, saldoAwal: 0 });
    simpan();
    U.render();
  };
  A['m.tambahS'] = () => {
    const S = U.s();
    S.pemasok.push({
      id: idBaru('s'),
      nama: 'Pemasok baru',
      akun: S.tpl ? S.tpl.pemetaan.utangUsaha : '',
      saldoAwal: 0,
    });
    simpan();
    U.render();
  };
  A['m.hapusB'] = (el) => {
    const S = U.s(),
      b = S.barang[+el.dataset.i];
    if (pakai(S, 'x', (t) => (t.item || []).some((x) => x.k === b.k)))
      return U.toast('Barang sudah dipakai di transaksi.', true);
    S.barang.splice(+el.dataset.i, 1);
    simpan();
    U.render();
  };
  A['m.hapusP'] = (el) => {
    const S = U.s(),
      p = S.pelanggan[+el.dataset.i];
    if (pakai(S, 'x', (t) => t.pelanggan === p.id)) return U.toast('Pelanggan sudah dipakai di transaksi.', true);
    S.pelanggan.splice(+el.dataset.i, 1);
    simpan();
    U.render();
  };
  A['m.hapusS'] = (el) => {
    const S = U.s(),
      p = S.pemasok[+el.dataset.i];
    if (pakai(S, 'x', (t) => t.pemasok === p.id)) return U.toast('Pemasok sudah dipakai di transaksi.', true);
    S.pemasok.splice(+el.dataset.i, 1);
    simpan();
    U.render();
  };

  // ---------- Riwayat
  const ringkas = (t) => {
    const m = POS.mesin;
    switch (t.jenis) {
      case 'JUAL':
        return (
          (t.nota ? t.nota + ' · ' : '') +
          U.namaPelanggan(t.pelanggan) +
          ' · ' +
          t.item.length +
          ' barang · ' +
          rp(m.totalJual(t)) +
          (t.kredit ? ' (kredit ' + rp(t.kredit) + ')' : '')
        );
      case 'PELUNASAN':
        return U.namaPelanggan(t.pelanggan) + ' · ' + rp((t.tunai || 0) + (t.bank || 0));
      case 'BELI':
        return (
          U.namaPemasok(t.pemasok) +
          ' · faktur ' +
          (t.faktur || '-') +
          ' · ' +
          rp(t.item.reduce((s, x) => s + m.bulat(x.q * x.h), 0)) +
          ' · ' +
          t.cara
        );
      case 'BAYAR':
        return U.namaPemasok(t.pemasok) + ' · ' + rp(t.jumlah) + ' dari ' + t.dari;
      case 'RJUAL':
      case 'RBELI':
        return t.item.map((x) => x.k + ' ×' + qty(x.q)).join(', ') + ' · ' + t.cara;
      case 'OPNAME':
        return t.item.map((x) => x.k + ' fisik ' + qty(x.fisik)).join(', ');
      case 'SETOR':
        return rp(t.jumlah);
      case 'TITIP':
      case 'RTITIP':
        return t.item.map((x) => x.k + ' ×' + qty(x.q)).join(', ');
      case 'BAYAR_TITIP':
        return rp(t.jumlah) + ' dari ' + t.dari;
      default:
        return '';
    }
  };
  R['Riwayat Transaksi'] = () => {
    const S = U.s();
    const daftar = S.tx.slice().sort((a, b) => (a.tgl < b.tgl ? 1 : a.tgl > b.tgl ? -1 : b.urut - a.urut || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)));
    return `<h2>Riwayat transaksi</h2><div class=card><table><tr><th>Tanggal</th><th>Jenis</th><th>Ringkasan</th><th></th></tr>${daftar.map((t) => `<tr${t.dibatalkan ? ' class=batal' : ''}><td>${U.tglId(t.tgl)}</td><td>${esc(t.jenis)}</td><td>${t.dibatalkan ? '<s>' + esc(ringkas(t)) + '</s> <span class=c>dibatalkan: ' + esc(t.dibatalkan.alasan) + '</span>' : esc(ringkas(t))}</td><td>${t.dibatalkan ? '' : `<button class=k data-a="r.batal" data-id="${esc(t.id)}">batalkan</button>`}</td></tr>`).join('') || '<tr><td colspan=4 class=c>Belum ada transaksi.</td></tr>'}</table></div>`;
  };
  A['r.batal'] = (el) => {
    const alasan = prompt('Batalkan transaksi ini? Transaksi tetap tersimpan sebagai dibatalkan. Tulis alasannya:');
    if (alasan === null) return;
    if (U.batalkanTx(el.dataset.id, alasan)) {
      U.toast('Dibatalkan');
      U.render();
    }
  };

  // ---------- Ekspor / Impor
  const bulanTpl = () => {
    const p = U.s().tpl.periode;
    const d = String(p.bulan).padStart(2, '0');
    return [p.tahun + '-' + d + '-01', new Date(Date.UTC(p.tahun, p.bulan, 0)).toISOString().slice(0, 10)];
  };
  /** Pratinjau isi berkas: persis baris yang akan diekspor, cukup lengkap untuk dicek atau diketik manual di KDMP Akuntansi. */
  const pratinjauPos = (S, J, M) => {
    const t = PRA.total(J),
      baru = POS.kontrak.barangBaru(S);
    return `<details open><summary><b>Pratinjau jurnal</b>${t.seimbang ? '' : ' <span class=galat>tidak seimbang</span>'}</summary>
<h4>Ringkasan per hari</h4>${PRA.html(PRA.perHari(J).map((x) => ({ d: x.d, baris: x.baris, db: x.debit, kr: x.kredit })), [['d', 'Tanggal'], ['baris', 'Baris', 'n'], ['db', 'Debit', 'n'], ['kr', 'Kredit', 'n']])}
<h4>Jurnal (${J.length} baris)</h4>${PRA.html(J, PRA.JURNAL, { kelompok: 'no' })}
${M.length ? `<h4>Mutasi stok (${M.length})</h4>${PRA.html(M, PRA.MUTASI, { kelompok: 'no' })}` : ''}
${baru.length ? `<h4>Barang baru (belum ada di template Akuntansi)</h4>${PRA.html(baru, PRA.BARANG)}` : ''}
<p class=c>Untuk memasukkan manual di KDMP Akuntansi: tab Jurnal (satu No Bukti per kelompok, isi komponen arus kas pada baris kas atau bank) dan BP Persediaan &rsaquo; Mutasi Stok.</p>
<div class=bar><button data-a="x.salin">Salin jurnal untuk Excel</button><button data-a="x.salinMutasi" ${M.length ? '' : 'disabled'}>Salin mutasi stok</button><button data-a="x.csv">Unduh CSV (hanya untuk dilihat)</button></div></details>`;
  };
  const dalamRentang = () => {
    const f = F.ekspor,
      H = U.hasil(),
      dalam = (r) => r.d >= f.dari && r.d <= f.sampai;
    return { J: H.jurnal.filter(dalam), M: H.mutasi.filter(dalam) };
  };
  const salinTeks = async (teks, ket) => {
    try {
      await navigator.clipboard.writeText(teks);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = teks;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    U.toast(ket + ' disalin. Tempel di Excel.');
  };
  A['x.salin'] = () => {
    const { J } = dalamRentang();
    salinTeks(PRA.tsv(J, PRA.JURNAL), J.length + ' baris jurnal');
  };
  A['x.salinMutasi'] = () => {
    const { M } = dalamRentang();
    salinTeks(PRA.tsv(M, PRA.MUTASI), M.length + ' mutasi stok');
  };
  /** Nama bagian rentang untuk berkas: 'YYYY-MM' bila satu bulan penuh, selain itu 'dari_sampai'. */
  const namaRentang = (dari, sampai) => {
    const a = String(dari).slice(0, 7), akhir = new Date(+a.slice(0, 4), +a.slice(5, 7), 0).getDate();
    return dari === a + '-01' && sampai === a + '-' + String(akhir).padStart(2, '0') ? a : dari + '_' + sampai;
  };
  A['x.csv'] = () => {
    const { J, M } = dalamRentang(),
      f = F.ekspor,
      dasar = namaRentang(f.dari, f.sampai);
    unduh('jurnal-pos-' + dasar + '.csv', '\ufeff' + PRA.csv(J, PRA.JURNAL), 'text/csv;charset=utf-8');
    if (M.length) unduh('mutasi-pos-' + dasar + '.csv', '\ufeff' + PRA.csv(M, PRA.MUTASI), 'text/csv;charset=utf-8');
  };
  R['Sinkron & Backup'] = () => {
    const S = U.s(),
      t = S.tpl;
    let h = '<h2>Sinkron &amp; Backup</h2>';
    h += `<div class=card><h3>1. Template dari KDMP Akuntansi</h3><p class=c>Pilih berkas template atau <b>backup-akuntansi-pos-tttt-bb-hh.json</b>, yaitu backup Akuntansi unit Sembako (buat di Akuntansi › unit Sembako › Backup).</p>${t ? `<p>Template aktif: unit <b>${esc(t.unit)}</b>, periode <b>${t.periode.tahun}-${String(t.periode.bulan).padStart(2, '0')}</b>, stok awal per ${U.tglId(t.posisiStok)} (${(t.stokAwal || []).length} lapisan), metode ${esc(t.metodeHpp)}. <span class=c>ID ${esc(t.idTemplat)}</span></p>` : '<p class=no>Belum ada template.</p>'}
${PWA() ? '<button class=p data-a="x.ambilTpl">Ambil template dari Akuntansi (perangkat ini)</button> <p class=c>Di Akuntansi (unit Sembako), buka tab Data lalu tekan <b>Kirim template ke POS</b> lebih dulu.</p>' : ''}${lanjutan('Lanjutan: dari berkas', '<label>Impor template: backup-akuntansi-pos (.json)<input type=file accept=.json data-b="x.templat"></label>')}
<p class=c>Template baru untuk bulan berikutnya: transaksi sampai tanggal stok awal dianggap sudah masuk KDMP Akuntansi dan dibuang dari POS.</p></div>`;
    if (t) {
      const f = F.ekspor,
        [d0, d1] = bulanTpl();
      if (!f.dari) f.dari = d0;
      if (!f.sampai) f.sampai = d1;
      const H = U.hasil();
      const dalam = (r) => r.d >= f.dari && r.d <= f.sampai;
      const J = H.jurnal.filter(dalam),
        M = H.mutasi.filter(dalam);
      h += `<div class=card><h3>2. Data POS untuk KDMP Akuntansi</h3><div class=bar><label>Dari<input type=date value="${f.dari}" data-f="ekspor.dari" data-r="x.segar"></label><label>Sampai<input type=date value="${f.sampai}" data-f="ekspor.sampai" data-r="x.segar"></label></div>
<p>${J.length} baris jurnal, ${M.length} mutasi stok. Total debit ${rp(J.reduce((s, r) => s + r.db, 0))}, kredit ${rp(J.reduce((s, r) => s + r.kr, 0))}.</p>
${J.length || M.length ? pratinjauPos(S, J, M) : ''}
${H.galat.length ? `<div class=galat><b>Tidak bisa diekspor:</b><ul>${H.galat.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
${/^https?:$/.test(location.protocol) ? `<button class=p data-a="x.serah" ${H.galat.length || (!J.length && !M.length) ? 'disabled' : ''}>Jurnalkan ke Akuntansi (perangkat ini)</button> ` : ''}${lanjutan('Lanjutan: kirim lewat berkas (untuk Bendahara)', `<button ${/^https?:$/.test(location.protocol) ? '' : 'class=p '}data-a="x.ekspor" ${H.galat.length || (!J.length && !M.length) ? 'disabled' : ''}>Unduh jurnal-pos (kirim ke Akuntansi)</button>`)}
${/^https?:$/.test(location.protocol) ? '<p class=c>Tombol <b>Jurnalkan ke Akuntansi</b> membuka KDMP Akuntansi di perangkat ini dengan data siap ditinjau dan diimpor (unit Sembako, login dulu). Tombol Unduh dipakai bila Akuntansi ada di perangkat lain.</p>' : ''}
<p class=c>Berkas <b>jurnal-pos-….json</b> diimpor di KDMP Akuntansi unit Sembako: tab Data › Impor data POS. Aman diulang: baris POS- pada rentang yang sama diganti.</p></div>`;
    }
    const ac = S.acuan && S.acuan.akuntansi;
    h += `<div class=card><h3>3. Backup, Restore, dan Impor (format pertukaran)</h3><p class=c>Berkas backup bernama <b>backup-pos-tttt-bb-hh.json</b>. Hanya untuk cadangan POS sendiri; bukan untuk dikirim ke Akuntansi.</p>
<p class=c>Backup = seluruh data POS dalam satu berkas (revisi ${S.rev | 0}). Restore hanya dari backup POS sendiri dan mengganti semua data di perangkat ini. Impor mengambil bagian tertentu dari backup aplikasi lain (template dari KDMP Akuntansi; daftar anggota ringkas dari USP).${ac ? ' Terakhir diimpor: revisi ' + ac.rev + ', ' + ac.waktu.slice(0, 10) + '.' : ''}</p>
<div class=bar><button class=x data-a="x.backup">Unduh backup</button><label>Restore dari backup POS<input type=file accept=.json data-b="x.pulih"></label><label>Impor dari aplikasi lain<input type=file accept=.json data-b="x.imporApp"></label><button class=k data-a="x.reset">Hapus semua data POS</button></div></div>`;
    return h;
  };
  A['x.segar'] = () => U.render();
  /** Memeriksa lalu memasang template; false bila ditolak atau dibatalkan. */
  function pasangTemplat(t) {
    const err = POS.kontrak.periksaTemplat(t);
    if (err) {
      U.toast(err, true);
      return false;
    }
    const S = U.s();
    if (S.tpl && S.tpl.unit !== t.unit) {
      U.toast('Template untuk unit ' + t.unit + ', POS ini untuk ' + S.tpl.unit + '.', true);
      return false;
    }
    const r = POS.mesin.rencanaGantiTemplat(S, t);
    if (!r.ok) {
      alert(r.galat);
      return false;
    }
    const awas = r.peringatan.slice();
    if (t.posisiStok >= U.hariIni())
      awas.push(
        'Posisi stok template ' +
          t.posisiStok +
          ' belum lewat. Setelah dimuat, transaksi sampai tanggal itu tidak bisa dicatat lagi.',
      );
    if (
      (S.tpl || awas.length) &&
      !confirm(
        'Pakai template baru periode ' +
          t.periode.tahun +
          '-' +
          String(t.periode.bulan).padStart(2, '0') +
          '?\n' +
          r.dibuang +
          ' transaksi bertanggal sampai ' +
          t.posisiStok +
          ' akan dibuang dari POS (sudah tercermin di stok awal template). Pastikan data transaksi itu sudah diimpor ke KDMP Akuntansi.' +
          (r.dibuang ? '\nSaldo awal piutang dan utang tiap pihak diperbarui ke posisi tanggal itu.' : '') +
          (awas.length ? '\n\nPERHATIAN:\n' + awas.join('\n') : ''),
      )
    )
      return;
    POS.mesin.gantiTemplat(S, t);
    // transaksi sampai posisi stok template sudah dibuang; catatan pengiriman untuk rentang itu ikut dibuang
    S.kirim = (S.kirim || []).filter((k) => k.sampai > t.posisiStok);
    (t.barang || []).forEach((b) => {
      const a = S.barang.find((x) => x.k === b.k);
      if (a) {
        a.n = b.n;
        a.akun = b.akun;
      } else S.barang.push({ k: b.k, n: b.n, akun: b.akun, harga: 0, hargaBeli: 0 });
    });
    if (!S.pemasok.length)
      S.pemasok.push({ id: POS.mesin.idUnik(), nama: 'Pemasok umum', akun: t.pemetaan.utangUsaha, saldoAwal: 0 });
    F.ekspor = { dari: '', sampai: '' };
    return true;
  }
  A['x.templat'] = async (el) => {
    const berkas = el.files && el.files[0];
    el.value = '';
    if (!berkas) return;
    let t;
    try {
      t = JSON.parse(await berkas.text());
    } catch (e) {
      return U.toast('Berkas bukan JSON yang valid.', true);
    }
    // backup Akuntansi (berkas pertukaran) dikenali dan diarahkan ke jalur "Impor dari aplikasi lain"
    if (t && typeof t === 'object' && t.penanda) return A['x.imporApp']({ files: [berkas], value: '' });
    if (!pasangTemplat(t)) return;
    simpan();
    U.toast('Template diimpor');
    U.render();
  };
  /** Menyusun data kontrak POS untuk rentang di form ekspor dan mencatatnya sebagai terkirim (S.kirim). Null bila gagal (toast sudah tampil). */
  const susunPos = async () => {
    const S = U.s(),
      f = F.ekspor,
      H = U.hasil();
    if (H.galat.length) return U.toast('Perbaiki galat dulu.', true), null;
    if (f.dari > f.sampai) return U.toast('Rentang tanggal terbalik.', true), null;
    const id = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now());
    const pos = await POS.kontrak.bangunData(S, H, {
      dari: f.dari,
      sampai: f.sampai,
      idBatch: id,
      now: new Date().toISOString(),
    });
    return { pos, id, f };
  };
  const catatKirim = (id, f) => {
    const S = U.s();
    S.kirim = (S.kirim || []).filter((k) => !(k.dari === f.dari && k.sampai === f.sampai));
    S.kirim.push({ id, dari: f.dari, sampai: f.sampai, waktu: new Date().toISOString() });
    simpan();
  };
  A['x.ekspor'] = async () => {
    const S = U.s(),
      h = await susunPos();
    if (!h) return;
    const { pos, id, f } = h;
    // Bagian ringkasan.pos (turunan, internal): berkas kdmp-db berisi data kontrak POS apa adanya.
    const bagian = await DBS.bangunBagian({ nama: 'ringkasan.pos', rev: S.rev | 0, rentang: pos.periode, isi: pos });
    const b = await DBS.bangunBerkas({ app: DBS.APP.pos, perangkat: idPerangkat(), bagian: [bagian] });
    unduh('jurnal-pos-' + namaRentang(f.dari, f.sampai) + '.json', JSON.stringify(b));
    catatKirim(id, f);
    U.toast('jurnal-pos diunduh, kirim ke Akuntansi (' + pos.jurnal.length + ' jurnal, ' + pos.mutasiStok.length + ' mutasi)');
  };
  /**
   * Menyerahkan data kontrak POS ke KDMP Akuntansi di perangkat yang sama tanpa berkas: ditaruh di database bersama
   * (kdmp-serah, satu origin; hanya berlaku bila dibuka lewat alamat web/PWA), lalu Akuntansi dibuka untuk pratinjau dan impor.
   */
  A['x.serah'] = async () => {
    const h = await susunPos();
    if (!h) return;
    try {
      await new Promise((ok, no) => {
        const r = indexedDB.open('kdmp-serah', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('s');
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
          const t = r.result.transaction('s', 'readwrite');
          t.objectStore('s').put({ pos: h.pos, waktu: new Date().toISOString() }, 'pos');
          t.oncomplete = () => (r.result.close(), ok());
          t.onerror = () => no(t.error);
        };
      });
    } catch (e) {
      return U.toast('Gagal menyerahkan ke Akuntansi: ' + e.message, true);
    }
    catatKirim(h.id, h.f);
    await POS.simpan.simpanSekarang(U.s()); // tulis dulu: pindah halaman tidak boleh memutus penyimpanan
    location.href = 'kdmp-akuntansi.html';
  };
  A['x.backup'] = async () => {
    const S = U.s();
    // Bagian dagang (internal, tanpa sandi): seluruh state POS, termasuk daftar anggota ringkas dan acuan.
    const bagian = await DBS.bangunBagian({ nama: 'dagang', rev: S.rev | 0, isi: JSON.parse(JSON.stringify(S)) });
    const b = await DBS.bangunBerkas({ app: DBS.APP.pos, perangkat: idPerangkat(), bagian: [bagian] });
    unduh('backup-pos-' + U.hariIni() + '.json', JSON.stringify(b));
    U.toast('Backup diunduh');
  };
  A['x.pulih'] = async (el) => {
    const berkas = el.files && el.files[0];
    el.value = '';
    if (!berkas) return;
    const teks = await berkas.text();
    let db2 = false;
    try {
      db2 = JSON.parse(teks).penanda === DBS.PENANDA;
    } catch (e) {}
    let r, m;
    if (db2) {
      r = await DBS.periksa(teks, { aksi: 'restore', app: DBS.APP.pos, revLokal: { dagang: U.s().rev | 0 } });
      if (!r.ok) return U.toast(r.galat[0], true);
      const bg = r.berkas.bagian.find((x) => x.nama === 'dagang');
      if (!bg) return U.toast('Backup POS ini tidak memuat bagian dagang.', true);
      m = bg.isi;
    } else {
      r = await PERT.periksa(teks, { aksi: 'restore', app: PERT.APP.pos, revLokal: U.s().rev | 0 });
      if (!r.ok) return U.toast(r.galat[0], true);
      m = r.berkas.milik;
    }
    if (!m || !Array.isArray(m.tx) || !Array.isArray(m.barang)) return U.toast('Isi backup POS tidak lengkap.', true);
    if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap restore?')) return;
    if (!confirm('Restore akan MENGGANTI seluruh data POS di perangkat ini. Lanjutkan?')) return;
    POS.ganti(Object.assign(POS.simpan.kosong(), m));
    F.ekspor = { dari: '', sampai: '' };
    simpan();
    U.toast('Backup dipulihkan');
    U.render();
  };
  A['m.tautan'] = (el) => {
    const h = POS.anggotaRingkas.tautkan(U.s(), el.dataset.id, el.value);
    if (!h.ok) U.toast(h.galat, true);
    else simpan();
    U.render();
  };
  /** Berkas kdmp-db (format 2) dari USP: hanya bagian anggota.ringkas yang diambil; bagian lain diabaikan. */
  async function imporRingkas(teks) {
    const r = await DBS.periksa(teks, { aksi: 'impor', app: DBS.APP.pos });
    if (!r.ok) return U.toast(r.galat[0], true);
    const b = r.berkas.bagian.find((x) => x.nama === 'anggota.ringkas');
    if (r.berkas.app !== DBS.APP.usp || !b) return U.toast('Berkas ini tidak memuat daftar anggota ringkas dari USP.', true);
    const s = POS.anggotaRingkas.saring(b.isi);
    if (s.galat.length) return U.toast(s.galat[0], true);
    const lama = U.s().acuan && U.s().acuan.usp;
    if (lama && Number.isInteger(lama.rev) && b.rev < lama.rev && !confirm('Daftar anggota di berkas (rev ' + b.rev + ') lebih lama dari yang sudah ada (rev ' + lama.rev + '). Tetap impor?')) return;
    if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap impor?')) return;
    const S = U.s();
    const h = POS.anggotaRingkas.terapkan(S, s.daftar);
    S.acuan = Object.assign({}, S.acuan, { usp: { rev: b.rev, asal: r.berkas.dibuat, waktu: new Date().toISOString() } });
    simpan();
    U.toast(s.daftar.length + ' anggota diterima; ' + h.tertaut + ' pelanggan bertaut' + (h.belumCocok ? ', ' + h.belumCocok + ' belum cocok nomor' : ''));
    U.render();
  }
  /** Bagian posting dari backup Akuntansi (milik.db): menandai rentang jurnal-pos yang sudah diposting di Akuntansi (S.kirim[].diposting). */
  async function tandaiPosting(db) {
    if (!db) return;
    const r = await DBS.periksa(JSON.stringify(db), { aksi: 'impor', app: DBS.APP.pos, bagian: ['posting'] });
    if (!r.ok) return;
    const bg = r.berkas.bagian.find((x) => x.nama === 'posting');
    POS.mesin.tandaiPosting(U.s(), bg && bg.isi);
  }
  /** Template dari Akuntansi di perangkat yang sama: backup unit Sembako yang ditaruh Akuntansi di kdmp-serah (kunci 'backup'). */
  A['x.ambilTpl'] = async () => {
    let h;
    try {
      h = await bacaSerah('backup');
    } catch (e) {}
    if (!h || !h.isi) return U.toast('Belum ada template dari Akuntansi. Di Akuntansi unit Sembako, tab Data, tekan "Kirim template ke POS".', true);
    const ok = await A['x.imporApp']({ files: [{ text: async () => h.isi }], value: '' });
    if (ok) {
      try {
        const db = await bukaSerah();
        db.transaction('s', 'readwrite').objectStore('s').delete('backup');
        db.close();
      } catch (e) {}
    }
  };
  A['x.imporApp'] = async (el) => {
    const berkas = el.files && el.files[0];
    el.value = '';
    if (!berkas) return;
    const teks = await berkas.text();
    let db2 = false;
    try {
      db2 = JSON.parse(teks).penanda === DBS.PENANDA;
    } catch (e) {}
    if (db2) return imporRingkas(teks);
    const r = await PERT.periksa(teks, { aksi: 'impor', app: PERT.APP.pos, bagian: ['template'] });
    if (!r.ok) return U.toast(r.galat[0], true);
    if (r.berkas.app !== PERT.APP.akuntansi)
      return U.toast('Backup ' + PERT.NAMA[r.berkas.app] + ' belum memuat data yang dipakai POS.', true);
    if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap impor?')) return;
    const tp = r.berkas.milik.template && r.berkas.milik.template.pos;
    if (!tp)
      return U.toast('Backup KDMP Akuntansi ini tidak memuat template POS (pilih backup-akuntansi-pos: buka unit Sembako di Akuntansi lalu Backup).', true);
    await tandaiPosting(r.berkas.milik.db);
    if (!pasangTemplat(tp)) return;
    const S = U.s();
    S.acuan = Object.assign({}, S.acuan, {
      akuntansi: { rev: r.berkas.rev, asal: r.berkas.dibuat, waktu: new Date().toISOString() },
    });
    simpan();
    U.toast('Template dari KDMP Akuntansi diimpor');
    U.render();
    return true;
  };
  A['x.reset'] = async () => {
    if (!confirm('Hapus SEMUA data POS (transaksi, master, template) di perangkat ini?\nUnduh backup dulu bila perlu.'))
      return;
    if (!confirm('Yakin? Tindakan ini tidak bisa dibatalkan.')) return;
    POS.ganti(POS.simpan.kosong());
    await POS.simpan.simpanSekarang(U.s());
    F.ekspor = { dari: '', sampai: '' };
    U.pergi('Sinkron & Backup');
  };
})((globalThis.POS = globalThis.POS || {}));
