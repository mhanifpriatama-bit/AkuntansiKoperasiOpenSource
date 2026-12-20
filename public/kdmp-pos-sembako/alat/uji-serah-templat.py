# Uji serah template KDMP Akuntansi -> POS di satu perangkat (server web lokal, Chrome tanpa tampilan):
#   cd public/kdmp-pos-sembako && python3 build.py && (cd ../kdmp-akuntansi-unit-baru-modular && python3 build.py) && python3 -I alat/uji-serah-templat.py
import sys, os, json, subprocess, shutil, tempfile, threading, http.server, socketserver, functools; socketserver.TCPServer.allow_reuse_address = True
from playwright.sync_api import sync_playwright
D = os.path.dirname(os.path.abspath(__file__))
AK = os.path.join(D, '..', '..', 'kdmp-akuntansi-unit-baru-modular', 'dist', 'kdmp-akuntansi.html')
POS = os.path.join(D, '..', 'dist', 'kdmp-pos-sembako.html')
data = json.loads(subprocess.check_output(['node', os.path.join(D, 'serah-data.cjs')]))
akar = tempfile.mkdtemp()
shutil.copy(AK, os.path.join(akar, 'kdmp-akuntansi.html')); shutil.copy(POS, os.path.join(akar, 'kdmp-pos-sembako.html'))
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=akar); H.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:%d/' % srv.server_address[1]
err = []
def login(pg, setup):
    pg.wait_for_selector('#ov')
    if setup:
        pg.evaluate("['Admin','USP','Sembako'].forEach(function(u){document.getElementById('p_'+u).value='rahasia123'}); document.querySelector('[data-aksi=\"sesi.setup\"]') && document.querySelector('[data-aksi=\"sesi.setup\"]').click()")
        pg.wait_for_timeout(2500)
    pg.evaluate("document.getElementById('lu').value='Sembako'; document.getElementById('lp').value='rahasia123'; document.querySelector('#ov form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))")
    pg.wait_for_selector('#nav button', timeout=15000)
    pg.wait_for_timeout(800)
    if pg.locator('#dlg-acuan').count(): pg.click('[data-aksi="acuan.tutup"]')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context().new_page()
    pg.on('pageerror', lambda e: err.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    # 1) Akuntansi: siapkan unit Sembako (data awal sama dengan template)
    pg.goto(U + 'kdmp-akuntansi.html?pwa=1'); login(pg, True)
    pg.evaluate("""(d) => { const a = KDMP.app.state; a.data.tahun = 2027; a.data.bulan = 1; a.data.sub.hpp = 'FIFO';
      a.data.sub.pb = d.barang; a.data.sub.pm = d.mutasi; a.data.rows = d.rows; a.data.templatPos = ['T-SERAH']; KDMP.app.simpan.jadwalkan(); }""", data)
    pg.wait_for_timeout(1500)
    pg.evaluate("KDMP.app.navigasi.pergi('Data')"); pg.wait_for_timeout(800)
    # file input Restore - Impor dilipat di Lanjutan; tombol serah tampil
    assert pg.locator('[data-aksi="backup.serahPos"]').count() == 1, 'tombol kirim template harus tampil di mode PWA'
    assert pg.locator('details input[type=file]').count() >= 1
    pg.click('[data-aksi="backup.serahPos"]')
    pg.wait_for_url('**/kdmp-pos-sembako.html', timeout=10000)
    # POS (mode PWA): ambil template
    pg.goto(U + 'kdmp-pos-sembako.html?pwa=1'); pg.wait_for_timeout(800)
    pg.evaluate("POS.u.pergi('Sinkron & Backup')"); pg.wait_for_timeout(300)
    pg.click('[data-a="x.ambilTpl"]'); pg.wait_for_timeout(1200)
    assert pg.evaluate("!!POS.S.tpl && POS.S.tpl.unit") == 'Sembako', pg.evaluate("(document.getElementById('toast')||{}).textContent")
    # kunci serah terhapus
    pg.reload(); pg.wait_for_timeout(500)
    pg.evaluate("POS.u.pergi('Sinkron & Backup')"); pg.click('[data-a="x.ambilTpl"]'); pg.wait_for_timeout(400)
    assert 'Belum ada template' in pg.evaluate("(document.getElementById('toast')||{}).textContent")
    b.close()
shutil.rmtree(akar, ignore_errors=True)
print('GALAT:', err or 'tidak ada'); print('uji serah templat lolos' if not err else 'ADA GALAT'); sys.exit(1 if err else 0)
