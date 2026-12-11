/*
 * Data acuan dari Bendahara (Admin): identitas koperasi dan logo, disimpan terbuka di kv 'acuan'. Admin menuliskannya
 * setiap identitas berubah; USP dan Sembako memakainya (tanpa form identitas sendiri). Bila perangkat belum punya
 * acuan (Bendahara tidak berbagi perangkat), unit diminta mengimpor database dari Bendahara setelah login: yang
 * diambil hanya 'acuan' dan akun COA tambahan, tidak ada data atau sandi lain.
 */
(function (KDMP) {
  'use strict';
  const kv = KDMP.storage.kv;
  const app = KDMP.app.state;
  const { klik, ubah } = KDMP.ui.aksi;
  const KUNCI = 'acuan';
  const KOLOM = ['kop', 'alamat', 'kota', 'pet', 'ben', 'ket', 'logo'];

  /** Identitas dari data yang sedang terbuka (hanya kolom yang terisi). */
  function identitasDariData(d) {
    const i = {};
    KOLOM.forEach((k) => {
      if (d && d[k]) i[k] = d[k];
    });
    return i;
  }

  /** Admin: menulis ulang 'acuan' bila identitas berbeda dari yang tersimpan. */
  async function tulisDariData() {
    if (!app.konsol || !app.data) return;
    const identitas = identitasDariData(app.data);
    const templatId = app.data.templatId || {};
    const lama = await kv.get(KUNCI);
    if (lama && JSON.stringify([lama.identitas, lama.templatId || {}]) === JSON.stringify([identitas, templatId])) return;
    await kv.set(KUNCI, { identitas, templatId, rev: Math.floor(Date.now() / 1000), waktu: new Date().toISOString() });
  }

  /** Memasang identitas acuan ke data yang sedang terbuka (hanya di memori; tersimpan saat data disimpan). */
  function terapkan(a) {
    if (!a || !a.identitas || !app.data) return false;
    KOLOM.forEach((k) => {
      if (a.identitas[k]) app.data[k] = a.identitas[k];
    });
    // Id template yang dibuat Admin untuk unit ini: berkas data unit dari template itu boleh diimpor.
    const mine = (a.templatId || {})[app.unit];
    if (Array.isArray(mine) && mine.length) {
      const kunciData = app.unit === 'USP' ? 'templatUsp' : 'templatPos';
      app.data[kunciData] = Array.from(new Set((app.data[kunciData] || []).concat(mine)));
    }
    return true;
  }

  /** Unit: memasang acuan yang sudah ada di perangkat ini. @returns {Promise<boolean>} true bila acuan ada */
  async function pasangDariPerangkat() {
    if (app.konsol) return true;
    return terapkan(await kv.get(KUNCI));
  }

  const kotakDialog = () => document.getElementById('dlg-acuan');
  const tutup = () => {
    const e = kotakDialog();
    if (e) e.remove();
  };

  /** Unit: dialog impor database dari Bendahara, ditampilkan bila perangkat belum punya acuan. */
  async function dialogBilaPerlu() {
    if (app.konsol || (await kv.get(KUNCI)) || kotakDialog()) return;
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id=dlg-acuan style="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:50;display:flex;align-items:center;justify-content:center">' +
        '<div style="background:#fff;max-width:460px;padding:20px 24px;border-radius:8px;border-top:5px solid #1F3864">' +
        '<h3 style="margin-top:0">Impor database dari Bendahara</h3>' +
        '<p>Data acuan (identitas koperasi dan akun) belum ada di perangkat ini. <b>Minta database ke Bendahara</b> (berkas <code>backup-akuntansi-tttt-bb-hh.json</code>), lalu pilih berkasnya di sini.</p>' +
        '<p class=c>Hanya data acuan yang diambil; data dan sandi unit lain tidak disentuh. Bila Bendahara memakai perangkat dan aplikasi yang sama, dialog ini tidak muncul.</p>' +
        '<p><input type=file accept=.json ' + ubah('acuan.impor') + '></p><p id=acuan-pesan class=no></p>' +
        '<p><button ' + klik('acuan.tutup') + '>Nanti</button></p></div></div>',
    );
  }

  /** Memasukkan akun COA tambahan dari backup Bendahara yang belum ada di perangkat ini. @returns {number} jumlah akun baru */
  function gabungCoa(daftar) {
    if (!Array.isArray(daftar)) return 0;
    const coa = KDMP.core.coa;
    const baru = daftar.filter(
      (a) =>
        Array.isArray(a) &&
        coa.POLA_KODE.test(a[0]) &&
        a[1] &&
        (a[2] == 'Debit' || a[2] == 'Kredit') &&
        !coa.saldoNormal[a[0]],
    );
    baru.forEach((a) => coa.tambah(a[0], a[1], a[2]));
    if (baru.length) KDMP.storage.coaDb.simpan();
    return baru.length;
  }

  async function impor(berkas) {
    const pesan = (t) => {
      const e = document.getElementById('acuan-pesan');
      if (e) e.textContent = t;
    };
    if (!berkas) return;
    let r;
    try {
      r = await KDMP.storage.backup.bacaBerkas(await berkas.text());
    } catch (e) {
      return pesan(e.message || 'Berkas tidak bisa dibaca.');
    }
    if (r.sumber !== KDMP.storage.backup.SUMBER_ADMIN)
      return pesan('Berkas ini bersumber dari "' + r.sumber + '". Yang diperlukan adalah database dari Bendahara (akuntansi_admin).');
    const a = r.kv[KUNCI];
    if (!a || !a.identitas)
      return pesan('Berkas ini belum memuat data acuan. Minta Bendahara masuk sebagai Admin, lalu unduh backup ulang.');
    await kv.set(KUNCI, a);
    terapkan(a);
    const n = gabungCoa(r.kv.coa);
    KDMP.app.simpan.jadwalkan();
    tutup();
    document.getElementById('lg').src = KDMP.ui.kop.logo();
    KDMP.app.navigasi.pergi();
    KDMP.ui.pesan.toast('Data acuan diimpor' + (n ? ' (' + n + ' akun COA baru)' : ''));
  }

  KDMP.ui.aksi.daftar({
    'acuan.impor': (el) => {
      const f = el.files[0];
      el.value = '';
      impor(f);
    },
    'acuan.tutup': () => tutup(),
  });
  KDMP.app.acuan = { tulisDariData, pasangDariPerangkat, dialogBilaPerlu, terapkan, gabungCoa };
})(globalThis.KDMP);
