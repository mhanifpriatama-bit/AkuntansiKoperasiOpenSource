# Uji PWA di Chrome tanpa tampilan (server lokal): python3 -I alat/uji-pwa.py
import sys, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
import os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public')
H=functools.partial(http.server.SimpleHTTPRequestHandler, directory=R)
H.log_message=lambda *a: None
srv=socketserver.TCPServer(('127.0.0.1',8765),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8765/'
err=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(); pg=c.new_page()
    pg.on('pageerror',lambda e: err.append(str(e)))
    pg.goto(U+'aplikasi.html')
    pg.wait_for_selector('[data-profil=usp]')
    assert pg.locator('#menu').is_hidden()
    assert pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json()).then(m=>m.icons.length)")==2
    pg.click('[data-profil=usp]')
    t=[x.strip() for x in pg.locator('#daftar a b').all_inner_texts()]
    assert t==['USP','Jurnal (KDMP Akuntansi)'],t
    pg.wait_for_selector('text=Siap dipakai offline',timeout=15000)
    # profil bertahan setelah muat ulang
    pg.reload(); pg.wait_for_selector('#daftar a')
    assert pg.locator('#daftar a').count()==2
    # offline
    pg.evaluate("navigator.serviceWorker.ready")
    pg.reload(); pg.wait_for_selector('#daftar a')
    c.set_offline(True)
    pg.goto(U+'aplikasi.html'); pg.wait_for_selector('#daftar a')
    pg.goto(U+'kdmp-usp.html'); pg.wait_for_selector('#kunci, #akar', timeout=10000)
    assert 'USP' in pg.title() or pg.locator('#akar').count()==1
    pg.goto(U+'kdmp-akuntansi.html'); pg.wait_for_timeout(800)
    assert pg.content().count('Akuntansi')>0
    c.set_offline(False)
    # ganti peran: bendahara -> satu menu, sembako -> POS
    pg.goto(U+'aplikasi.html'); pg.once('dialog',lambda d:d.accept()); pg.click('#ganti')
    pg.click('[data-profil=bendahara]')
    assert pg.locator('#daftar a').count()==1 and 'Admin Konsolidasi' in pg.locator('#daftar').inner_text()
    pg.once('dialog',lambda d:d.accept()); pg.click('#ganti'); pg.click('[data-profil=sembako]')
    assert pg.locator('#daftar a').first.get_attribute('href')=='kdmp-pos-sembako.html'
    b.close()
print('GALAT:',err or 'tidak ada'); print('uji pwa lolos' if not err else 'ADA GALAT'); sys.exit(1 if err else 0)
