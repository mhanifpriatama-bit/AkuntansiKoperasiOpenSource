/*
 * Backup & pemulihan (tampilan/interaksi). Admin: seluruh database; unit: hanya data unit yang sedang login.
 * Logika berkas ada di KDMP.storage.backup.
 */
(function (KDMP) {
  'use strict';
  const kv = KDMP.storage.kv;
  const backup = KDMP.storage.backup;

  /** Admin: template USP dan POS dari data unit yang terbaca di perangkat ini (lokal atau paket impor), periode mengikuti
   *  bulan/tahun Konsolidasi. Id template dicatat di data Admin dan di kv 'acuan' agar unit mengenalinya saat mengimpor
   *  berkas datanya. Unit tanpa data atau belum FIFO dilewati dengan pemberitahuan. */
  async function templatAdmin() {
    const app = KDMP.app.state,
      t = {},
      id = {},
      lewat = [];
    for (const u of KDMP.config.aplikasi.unit) {
      const d = app.data.units && app.data.units[u];
      if (!d || d.tgl === 'belum ada data') {
        if (u === 'USP' || KDMP.core.unit.punyaPersediaan(u)) lewat.push(u + ': belum ada data di perangkat ini');
        continue;
      }
      try {
        if (u === 'USP') {
          t.usp = KDMP.app.imporUsp.templatDari(u, d, app.data.tahun, app.data.bulan);
          id[u] = t.usp.idTemplat;
        } else if (KDMP.core.unit.punyaPersediaan(u)) {
          t.pos = KDMP.app.imporPos.templatDari(u, d, app.data.tahun, app.data.bulan);
          id[u] = t.pos.idTemplat;
        }
      } catch (e) {
        lewat.push(u + ': ' + e.message);
      }
    }
    if (lewat.length) alert('Template tidak ikut dalam backup untuk:\n' + lewat.join('\n'));
    if (Object.keys(id).length) {
      app.data.templatId = Object.assign({}, app.data.templatId);
      Object.keys(id).forEach((u) => (app.data.templatId[u] = (app.data.templatId[u] || []).concat(id[u])));
      await KDMP.app.simpan.saatIni();
      await KDMP.app.acuan.tulisDariData();
    }
    return t;
  }

  /** Template POS/USP untuk unit yang sedang terbuka (kosong bila tidak ada unit terbuka atau unitnya bukan POS/USP). */
  async function templatAktif() {
    const app = KDMP.app.state,
      t = {};
    if (app.konsol && app.data) return templatAdmin();
    if (!app.unit || !app.data) return t;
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

  /** Bagian database bersama (koperasi, akun, posting) sebagai berkas kdmp-db; dibawa di milik.db pada backup. Bagian buku tidak
   *  ikut karena isinya sudah ada (terenkripsi) di milik.kv. Null bila gagal: backup tetap dibuat tanpa bagian ini. */
  async function bagianDb() {
    try {
      const app = KDMP.app.state,
        D = globalThis.DBS,
        A = KDMP.core.dbAkuntansi;
      const unitData = app.konsol ? (app.data && app.data.units) || {} : app.unit && app.data ? { [app.unit]: app.data } : {};
      const rev = Math.floor(Date.now() / 1000);
      const daftar = A.bagianBerkas({
        rev,
        koperasi: {
          identitas: (await kv.get('acuan')) || {},
          unit: KDMP.config.aplikasi.unit.map((k) => {
            const c = KDMP.config.unit[k] || {};
            return { kode: k, nama: c.name, warna: c.color, templat: c.def && c.def.templat, persediaan: c.persediaan, metodeHpp: c.persediaan ? 'FIFO' : '' };
          }),
          tahun: app.data && app.data.tahun,
          bulan: app.data && app.data.bulan,
        },
        akun: { coa: KDMP.core.coa.daftar.map((a) => ({ kode: a[0], nama: a[1], saldoNormal: a[2] })), komponenArusKas: KDMP.config.komponenArusKas },
        unitData,
      });
      const bagian = [];
      for (const b of daftar) bagian.push(await D.bangunBagian(b));
      return await D.bangunBerkas({ app: D.APP.akuntansi, perangkat: D.idPerangkat(), bagian });
    } catch (e) {
      console.warn('Bagian database tidak ikut backup:', e && e.message);
      return null;
    }
  }

  async function unduh() {
    const app = KDMP.app.state;
    if (app.data) await KDMP.app.simpan.saatIni(); // isi layar ikut masuk backup
    const b = await backup.buatBerkas(await templatAktif(), app.unit, await bagianDb());
    await KDMP.ui.berkas.simpanSebagai(b.nama, new Blob([b.isi], { type: 'application/json' }));
    backup.tandaiSudahBackup();
  }

  /** Mode PWA: aplikasi terpasang dan dibuka lewat alamat web. `?pwa=1` untuk uji. */
  const modePwa = () =>
    /^https?:$/.test(location.protocol) &&
    ((globalThis.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true || /[?&]pwa=1/.test(location.search));

  /** Template untuk POS di perangkat yang sama tanpa berkas: backup unit ditaruh di database bersama kdmp-serah (kunci 'backup'),
   *  lalu POS dibuka dan mengambilnya lewat tombol "Ambil template dari Akuntansi". */
  async function serahTemplatPos() {
    const app = KDMP.app.state;
    if (app.data) await KDMP.app.simpan.saatIni();
    const t = await templatAktif();
    if (!t.pos) return alert('Unit ini belum bisa mengirim template POS.');
    const b = await backup.buatBerkas(t, app.unit, await bagianDb());
    try {
      await new Promise((ok, no) => {
        const r = indexedDB.open('kdmp-serah', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('s');
        r.onerror = () => no(r.error);
        r.onsuccess = () => {
          const x = r.result.transaction('s', 'readwrite');
          x.objectStore('s').put({ isi: b.isi, unit: app.unit, waktu: new Date().toISOString() }, 'backup');
          x.oncomplete = () => (r.result.close(), ok());
          x.onerror = () => no(x.error);
        };
      });
    } catch (e) {
      return alert('Gagal menyerahkan ke POS: ' + e.message);
    }
    backup.tandaiSudahBackup();
    location.href = 'kdmp-pos-sembako.html';
  }

  /** Restore unit (USP/Sembako): hanya mengganti data unit yang sedang login, dari backup unit itu sendiri.
   *  Dibuka dengan sandi unit (sama dengan saat backup dibuat), lalu disimpan ulang dengan kunci perangkat ini.
   *  Unit lain dan titik pulih tidak disentuh; titik pulih baru dibuat dari data sebelum restore. */
  async function pulihUnit(r) {
    const app = KDMP.app.state,
      u = app.unit,
      kripto = KDMP.security.kripto;
    const harus = backup.sumberUnit(u);
    if (r.sumber !== harus)
      return alert(
        r.sumber === backup.SUMBER_ADMIN
          ? 'Ini backup Bendahara (' + r.sumber + '). Di unit ' + u + ', Restore hanya menerima backup ' + harus + '. Backup Bendahara dipakai lewat dialog impor data acuan.'
          : 'Berkas ini bersumber dari "' + r.sumber + '". Di unit ' + u + ', Restore hanya menerima backup "' + harus + '".',
      );
    const m = r.kv.meta && r.kv.meta.units && r.kv.meta.units[u];
    const blob = r.kv['d_' + u];
    if (!m || !blob) return alert('Backup tidak memuat data unit ' + u + '.');
    let data;
    try {
      const mentah = await kripto.dekripsi(await kripto.turunkanKunci(app.kunci.PIN, kripto.dariBase64(m.s)), m.wU);
      data = await kripto.dekripsiJson(await kripto.kunciDariMentah(mentah), blob);
    } catch (e) {
      return alert('Backup tidak bisa dibuka: sandi unit ' + u + ' saat backup dibuat berbeda dengan sandi Anda sekarang. Data tidak diubah.');
    }
    if (r.peringatan.length && !confirm(r.peringatan.join('\n\n') + '\n\nTetap restore?')) return;
    if (!confirm('Data unit ' + u + ' di perangkat ini akan DIGANTI dengan isi backup (titik pulih dibuat otomatis dari data sekarang). Lanjut?'))
      return;
    await KDMP.app.simpan.saatIni();
    const sekarang = await kv.get(app.kunci.KEY);
    if (sekarang) await KDMP.storage.titikPulih.buat(u, 'Sebelum restore ' + new Date().toLocaleString('id-ID'), sekarang);
    app.data = data;
    await KDMP.app.simpan.saatIni();
    alert('Data unit ' + u + ' dipulihkan. Aplikasi dimuat ulang; masuk kembali.');
    location.reload();
  }

  async function pulihDariBerkas(berkas) {
    if (!berkas) return;
    const app = KDMP.app.state;
    let r;
    try {
      r = await backup.bacaBerkas(await berkas.text());
    } catch (e) {
      return alert(e.message || 'File bukan backup KDMP Akuntansi.');
    }
    if (app.unit && !app.konsol) return pulihUnit(r);
    if (r.sumber !== backup.SUMBER_ADMIN)
      return alert(
        'Berkas ini bersumber dari "' + r.sumber + '", bukan backup Admin (' + backup.SUMBER_ADMIN + '). ' +
          'Restore penuh hanya menerima backup Admin. Backup unit diimpor lewat Impor database unit (login Konsolidasi) atau Restore di dalam unitnya.',
      );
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
    'backup.serahPos': () => serahTemplatPos(),
    'backup.pulihkan': (el) => {
      const f = el.files[0];
      el.value = '';
      pulihDariBerkas(f);
    },
  });
  KDMP.app.cadangan = { modePwa, unduh, pulihDariBerkas, pulihUnit, templatAdmin, bagianDb };
})(globalThis.KDMP);
