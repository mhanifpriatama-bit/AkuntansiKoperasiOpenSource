# Uji tampilan Konsinyasi di POS (server web lokal, Chrome tanpa tampilan):
#   cd public/kdmp-pos-sembako && python3 build.py && python3 -I alat/uji-konsinyasi.py
import sys, os, json, subprocess, shutil, tempfile, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
D = os.path.dirname(os.path.abspath(__file__))
data = json.loads(subprocess.check_output(['node', os.path.join(D, 'serah-data.cjs')]))
st = data['state']
st['penitip'] = [{'id': 'pt1', 'nama': 'Bu Ani', 'saldoAwal': 0}]
st['barang'].append({'k': 'KRP-001', 'n': 'Keripik titipan', 'akun': '', 'harga': 10000, 'hargaBeli': 0, 'titipan': True, 'penitip': 'pt1', 'setor': 8000})
st['tx'] += [
  {'id': 'a1', 'urut': 2, 'tgl': '2027-01-05', 'jenis': 'TITIP', 'penitip': 'pt1', 'item': [{'k': 'KRP-001', 'q': 10}]},
  {'id': 'a2', 'urut': 3, 'tgl': '2027-01-06', 'jenis': 'JUAL', 'pelanggan': None, 'item': [{'k': 'KRP-001', 'q': 4, 'harga': 10000, 'setor': 8000}], 'tunai': 40000, 'bank': 0, 'kredit': 0}]
akar = tempfile.mkdtemp()
shutil.copy(os.path.join(D, '..', 'dist', 'kdmp-pos-sembako.html'), os.path.join(akar, 'kdmp-pos-sembako.html'))
socketserver.TCPServer.allow_reuse_address = True
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=akar); H.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:%d/kdmp-pos-sembako.html' % srv.server_address[1]
galat = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context().new_page()
    pg.on('pageerror', lambda e: galat.append(str(e)))
    pg.goto(U); pg.wait_for_timeout(600)
    pg.evaluate("""(s) => new Promise((ok, no) => { const r = indexedDB.open('kdmp_pos_sembako', 1); r.onupgradeneeded = () => r.result.createObjectStore('s');
      r.onsuccess = () => { const t = r.result.transaction('s', 'readwrite'); t.objectStore('s').put(s, 'state'); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = () => no(t.error); }; })""", st)
    pg.reload(); pg.wait_for_timeout(800)
    def buka(): pg.evaluate("(document.querySelector('[data-a=\"panel.semua\"][data-v=\"1\"]')||{click(){}}).click()")
    def halaman():
        buka(); pg.wait_for_timeout(200); buka(); pg.wait_for_timeout(200)
        return pg.locator('#isi').inner_text()
    pg.evaluate("POS.u.pergi('Konsinyasi')")
    pg.wait_for_selector('text=Konsinyasi (barang titipan)')
    t = halaman(); t = halaman()
    open('/tmp/k.txt','w').write(t)
    assert 'Bu Ani' in t and '32.000' in t and 'Keripik titipan' in t, t[:1500]   # 4 x 8.000
    # bayar sebagian
    pg.select_option('[data-f="titip.penitipB"]', 'pt1')
    pg.fill('[data-f="titip.tglB"]', '2027-01-10'); pg.dispatch_event('[data-f="titip.tglB"]', 'change')
    pg.fill('[data-f="titip.jumlah"]', '12000'); pg.dispatch_event('[data-f="titip.jumlah"]', 'change')
    pg.click('[data-a="titip.bayar"]'); pg.wait_for_timeout(500)
    h = halaman(); assert '20.000' in h, (h[:700], pg.evaluate("document.getElementById('toast') && document.getElementById('toast').textContent"), pg.evaluate("JSON.stringify(POS.S.tx.slice(-2))"))
    # melebihi utang ditolak
    pg.select_option('[data-f="titip.penitipB"]', 'pt1')
    pg.fill('[data-f="titip.jumlah"]', '999999'); pg.dispatch_event('[data-f="titip.jumlah"]', 'change')
    pg.click('[data-a="titip.bayar"]'); pg.wait_for_timeout(400)
    assert pg.evaluate("POS.S.tx.filter(t => t.jenis === 'BAYAR_TITIP').length") == 1, 'pembayaran melebihi utang harus ditolak'
    # terima titipan 5 lagi
    pg.select_option('[data-f="titip.penitip"]', 'pt1')
    pg.select_option('[data-f="titip.barang"]', 'KRP-001')
    pg.fill('[data-f="titip.tgl"]', '2027-01-11'); pg.dispatch_event('[data-f="titip.tgl"]', 'change')
    pg.fill('[data-f="titip.q"]', '5'); pg.dispatch_event('[data-f="titip.q"]', 'change')
    pg.click('[data-a="titip.simpanT"]'); pg.wait_for_timeout(500)
    assert pg.evaluate("POS.u.hasil().stokTitipan['KRP-001']") == 11
    # penitip dan barang titipan baru lewat form
    pg.fill('[data-f="titip.nama"]', 'Pak Budi'); pg.dispatch_event('[data-f="titip.nama"]', 'change'); pg.click('[data-a="titip.tambahP"]'); pg.wait_for_timeout(400)
    assert pg.evaluate("POS.S.penitip.length") == 2
    # stok dan opname: barang titipan tampil, tidak masuk nilai persediaan
    pg.evaluate("POS.u.pergi('Stok & Opname')"); pg.wait_for_timeout(600)
    assert 'titipan (di luar persediaan)' in halaman()
    # jurnal memuat akun penitip dan komisi
    ak = pg.evaluate("POS.u.hasil().jurnal.map(r => r.ak.split(' ')[0]).filter((v, i, a) => a.indexOf(v) === i)")
    assert '2.1.3.06' in ak and '4.1.1.02' in ak, ak
    assert pg.evaluate("POS.u.hasil().galat.length") == 0
    # ganti nama dan hapus penitip
    pg.evaluate("POS.u.pergi('Konsinyasi')"); pg.wait_for_selector('text=Konsinyasi (barang titipan)'); halaman()
    pg.on('dialog', lambda d: d.accept('Pak Budi Baru') if d.type == 'prompt' else d.accept())
    pg.click('[data-a="titip.ganti"] >> nth=0'); pg.wait_for_timeout(300)
    assert 'Pak Budi Baru' in pg.evaluate("POS.S.penitip.map(p => p.nama).join('|')")
    pg.click('[data-a="titip.hapusP"] >> nth=0'); pg.wait_for_timeout(300)
    assert pg.evaluate("POS.S.penitip.length") == 2, 'penitip terpakai tidak boleh terhapus'
    pg.fill('[data-f="titip.nama"]', 'Kosong'); pg.dispatch_event('[data-f="titip.nama"]', 'change'); pg.click('[data-a="titip.tambahP"]'); pg.wait_for_timeout(300)
    n = pg.evaluate("POS.S.penitip.length")
    pg.click('[data-a="titip.hapusP"] >> nth=%d' % (n - 1)); pg.wait_for_timeout(300)
    assert pg.evaluate("POS.S.penitip.length") == n - 1
    # backup memuat penitip
    assert pg.evaluate("JSON.parse(JSON.stringify(POS.S)).penitip.length") == 2
    b.close()
shutil.rmtree(akar, ignore_errors=True)
print('GALAT:', galat or 'tidak ada'); print('uji konsinyasi UI lolos' if not galat else 'ADA GALAT'); sys.exit(1 if galat else 0)
