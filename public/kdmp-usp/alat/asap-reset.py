# Uji reset di Chrome tanpa tampilan: python3 alat/asap-reset.py (jalankan build.py dulu)
import sys, os
from playwright.sync_api import sync_playwright
HTML = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'dist', 'kdmp-usp.html'))
galat, jawab = [], {'v': None}
def dialog(d):
    if d.type == 'prompt':
        jawab['pesan'] = d.message
        d.accept(jawab['v']) if jawab['v'] is not None else d.dismiss()
    else:
        d.accept()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 420, 'height': 900})
    pg.on('pageerror', lambda e: galat.append('pageerror: ' + str(e)))
    pg.on('dialog', dialog)
    pg.goto(HTML)
    pg.fill('input[name=sandi]', 'rahasia123'); pg.fill('input[name=ulang]', 'rahasia123'); pg.click('[data-a=buat]')
    pg.wait_for_selector('nav')
    pg.click('nav [data-id="Anggota"]')
    k = pg.locator('main .k[data-kj*="Anggota baru"]'); k.locator('.kbar b').click()
    pg.fill('input[name=no]', 'KMP-0001'); pg.fill('input[name=nama]', 'Siti Aminah'); pg.click('[data-a=anggotaBaru]')
    pg.wait_for_selector('text=KMP-0001')
    pg.click('nav [data-id="Pengaturan"]')
    r = pg.locator('main .k[data-kj*="Reset aplikasi"]')
    assert 'kecil' in r.get_attribute('class'), 'kartu reset harus mengecil bawaan'
    r.locator('.kbar b').click()
    tombol = r.locator('[data-a=reset]')
    def klik(v):
        jawab['v'] = v; jawab.pop('pesan', None); tombol.click(); pg.wait_for_timeout(400)
    def data_ada():
        return pg.evaluate("indexedDB.databases().then(async (l) => { const n = l.find((x) => x.name === 'kdmp-usp'); if (!n) return false; return await new Promise((ok) => { const q = indexedDB.open('kdmp-usp'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').count(); g.onsuccess = () => { q.result.close(); ok(g.result > 0); }; }; }); })")
    klik(None)                                  # batal di dialog
    assert 'HAPUS' in jawab['pesan'] and pg.locator('nav').is_visible() and data_ada(), 'batal harus menyimpan data'
    for salah in ['hapus', 'Hapus', 'HAPUS DATA', '']:
        klik(salah)
        assert pg.locator('nav').is_visible() and data_ada(), f'jawaban "{salah}" tidak boleh menghapus'
    klik('HAPUS')
    pg.wait_for_selector('text=Belum ada data di browser ini')
    assert not data_ada(), 'data harus terhapus dari penyimpanan'
    assert not pg.locator('nav').is_visible(), 'harus kembali ke layar awal'
    pg.reload(); pg.wait_for_selector('text=Belum ada data di browser ini')
    pg.fill('input[name=sandi]', 'sandi-baru-123'); pg.fill('input[name=ulang]', 'sandi-baru-123'); pg.click('[data-a=buat]')
    pg.wait_for_selector('nav'); pg.click('nav [data-id="Anggota"]')
    assert pg.locator('text=KMP-0001').count() == 0, 'data lama tidak boleh muncul lagi'
    # Reset dari layar masuk (lupa kata sandi): kunci dulu, muat ulang, lalu reset tanpa login
    pg.reload(); pg.wait_for_selector('input[name=sandi]')
    assert pg.locator('input[name=ulang]').count() == 0 and data_ada(), 'harus layar masuk, bukan buat baru'
    tombol = pg.locator('#kunci [data-a=reset]')
    jawab['v'] = 'salah'; tombol.click(); pg.wait_for_timeout(400)
    assert data_ada() and pg.locator('#kunci').is_visible(), 'kata salah tidak boleh menghapus'
    jawab['v'] = 'HAPUS'; tombol.click()
    pg.wait_for_selector('text=Belum ada data di browser ini')
    assert not data_ada(), 'reset dari layar masuk harus menghapus data'
    b.close()
print('GALAT:', galat if galat else 'tidak ada')
print('uji reset lolos' if not galat else 'ADA GALAT')
sys.exit(1 if galat else 0)
