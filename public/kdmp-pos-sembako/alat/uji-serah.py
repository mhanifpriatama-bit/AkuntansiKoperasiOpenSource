# Uji serah POS -> KDMP Akuntansi di satu perangkat (server web lokal, Chrome tanpa tampilan):
#   cd public/kdmp-pos-sembako && python3 build.py && (cd ../kdmp-akuntansi-unit-baru-modular && python3 build.py) && python3 -I alat/uji-serah.py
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
    pg.goto(U + 'kdmp-akuntansi.html'); login(pg, True)
    pg.evaluate("""(d) => { const a = KDMP.app.state; a.data.tahun = 2027; a.data.bulan = 1; a.data.sub.hpp = 'FIFO';
      a.data.sub.pb = d.barang; a.data.sub.pm = d.mutasi; a.data.rows = d.rows; a.data.templatPos = ['T-SERAH']; KDMP.app.simpan.jadwalkan(); }""", data)
    pg.wait_for_timeout(1500)
    # 2) POS: tanam state lalu tekan tombol serah
    pg.goto(U + 'kdmp-pos-sembako.html'); pg.wait_for_timeout(800)
    pg.evaluate("""(s) => new Promise((ok, no) => { const r = indexedDB.open('kdmp_pos_sembako', 1); r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => { const t = r.result.transaction('s', 'readwrite'); t.objectStore('s').put(s, 'state'); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = () => no(t.error); }; })""", data['state'])
    pg.reload(); pg.wait_for_timeout(800)
    pg.evaluate("POS.u.pergi('Sinkron & Backup')")
    pg.evaluate("document.querySelector('[data-a=\"panel.semua\"][data-v=\"1\"]').click()")
    t = pg.locator('[data-a="x.serah"]'); t.wait_for(timeout=5000)
    assert t.is_enabled(), 'tombol serah harus aktif: ' + pg.locator('#isi').inner_text()[:300]
    t.click()
    pg.wait_for_url('**/kdmp-akuntansi.html', timeout=10000)
    # 3) Akuntansi: login lagi, tab Data menampilkan data dari POS
    login(pg, False)
    pg.evaluate("KDMP.app.navigasi.pergi('Data')")
    pg.wait_for_selector('text=Data dari POS di perangkat ini', timeout=8000)
    pg.click('[data-aksi="pos.serah"]'); pg.wait_for_selector('text=Pratinjau impor', timeout=8000)
    kotak = pg.locator('#posbox').inner_text()
    assert 'galat — impor ditolak' not in kotak and 'Terapkan impor' in kotak, kotak[:400]
    n0 = pg.evaluate('KDMP.app.state.data.rows.length')
    pg.click('[data-aksi="pos.terapkan"]'); pg.wait_for_selector('text=Impor selesai', timeout=8000)
    assert pg.evaluate('KDMP.app.state.data.rows.length') > n0, 'baris jurnal POS harus masuk'
    assert pg.evaluate("Object.keys(KDMP.app.state.data.imporPos).length") == 1
    # 4) Data serah terhapus setelah diterapkan: banner tidak muncul lagi
    pg.evaluate("KDMP.app.navigasi.pergi('Data')"); pg.wait_for_timeout(1000)
    assert 'Data dari POS di perangkat ini' not in pg.locator('#m').inner_text(), 'serah harus hilang setelah impor'
    # 5) Di POS, rentang tercatat terkirim
    pg.goto(U + 'kdmp-pos-sembako.html'); pg.wait_for_timeout(800)
    assert pg.evaluate('(POS.S.kirim || []).length') >= 1, 'rentang harus tercatat terkirim'
    b.close()
shutil.rmtree(akar, ignore_errors=True)
print('GALAT:', err or 'tidak ada'); print('uji serah lolos' if not err else 'ADA GALAT'); sys.exit(1 if err else 0)
