/*
 * Backup & pemulihan database lengkap (tampilan/ interaksi). Logika berkas ada di KDMP.storage.backup.
 */
(function (KDMP) {
  'use strict';
  const kv = KDMP.storage.kv;
  const backup = KDMP.storage.backup;

  /** Template POS/USP untuk unit yang sedang terbuka (kosong bila tidak ada unit terbuka atau unitnya bukan POS/USP). */
  async function templatAktif() {
    const app = KDMP.app.state,
      t = {};
    if (app.konsol || !app.unit || !app.data) return t;
    const pos = await KDMP.app.imporPos.buatTemplat().catch((e) => {
      alert('Template POS tidak ikut dalam backup: ' + e.message);
      return null;
    });
    if (pos) t.pos = pos;
    const usp = await KDMP.app.imporUsp.buatTemplat();
    if (usp) t.usp = usp;
    if (t.pos || t.usp) await KDMP.app.simpan.saatIni(); // id template tercatat sebelum database dibaca
    return t;
  }

  async function unduh() {
    const b = await backup.buatBerkas(await templatAktif());
    await KDMP.ui.berkas.simpanSebagai(b.nama, new Blob([b.isi], { type: 'application/json' }));
    backup.tandaiSudahBackup();
  }

  async function pulihDariBerkas(berkas) {
    if (!berkas) return;
    let r;
    try {
      r = await backup.bacaBerkas(await berkas.text());
    } catch (e) {
      return alert(e.message || 'File bukan backup KDMP Akuntansi.');
    }
    if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap restore?')) return;
    if ((await kv.get('meta')) && !confirm('Data di database browser ini akan DITIMPA oleh file backup. Lanjut?'))
      return;
    await backup.pulihkan(r);
    alert('Berhasil dipulihkan. Masuk dengan sandi LAMA Anda.');
    location.reload();
  }

  KDMP.ui.aksi.daftar({
    'backup.unduh': (el) => {
      unduh();
      KDMP.ui.dom.tutupMenu(el);
    },
    'backup.pulihkan': (el) => {
      const f = el.files[0];
      el.value = '';
      pulihDariBerkas(f);
    },
    'backup.pilihBerkas': (el) => {
      document.getElementById('rf').click();
      KDMP.ui.dom.tutupMenu(el);
    },
  });
  KDMP.app.cadangan = { unduh, pulihDariBerkas };
})(globalThis.KDMP);
