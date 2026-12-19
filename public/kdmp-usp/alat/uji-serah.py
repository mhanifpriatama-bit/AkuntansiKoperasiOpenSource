# Uji serah USP -> KDMP Akuntansi di satu perangkat (server web lokal, Chrome tanpa tampilan):
#   cd public/kdmp-usp && python3 build.py && (cd ../kdmp-akuntansi-unit-baru-modular && python3 build.py) && python3 -I alat/uji-serah.py
import sys, os, json, shutil, tempfile, threading, http.server, socketserver, functools, datetime
from playwright.sync_api import sync_playwright
D = os.path.dirname(os.path.abspath(__file__))
AK = os.path.join(D, '..', '..', 'kdmp-akuntansi-unit-baru-modular', 'dist', 'kdmp-akuntansi.html')
USP = os.path.join(D, '..', 'dist', 'kdmp-usp.html')
akar = tempfile.mkdtemp()
shutil.copy(AK, os.path.join(akar, 'kdmp-akuntansi.html')); shutil.copy(USP, os.path.join(akar, 'kdmp-usp.html'))
socketserver.TCPServer.allow_reuse_address = True
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=akar); H.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
U = 'http://127.0.0.1:%d/' % srv.server_address[1]
galat = []
def login(pg, setup):
    pg.wait_for_selector('#ov')
    if setup:
        pg.evaluate("['Admin','USP','Sembako'].forEach(function(u){document.getElementById('p_'+u).value='rahasia123'}); document.querySelector('[data-aksi=\"sesi.setup\"]') && document.querySelector('[data-aksi=\"sesi.setup\"]').click()")
        pg.wait_for_timeout(2500)
    pg.evaluate("document.getElementById('lu').value='USP'; document.getElementById('lp').value='rahasia123'; document.querySelector('#ov form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))")
    pg.wait_for_selector('#nav button', timeout=15000)
    pg.wait_for_timeout(800)
    if pg.locator('#dlg-acuan').count(): pg.click('[data-aksi="acuan.tutup"]')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context().new_page()
    pg.on('pageerror', lambda e: galat.append('pageerror: ' + str(e)))
    pg.on('dialog', lambda d: d.accept('rahasia123' if 'Kata sandi backup' in d.message else 'Rina' if 'menyerahkan' in d.message else ('Hartono' if 'penyetuju' in d.message else 'alasan uji')) if d.type == 'prompt' else d.accept())
    # 1) Akuntansi unit USP: data awal sama dengan template uji
    pg.goto(U + 'kdmp-akuntansi.html'); login(pg, True)
    pg.evaluate("""() => { const a = KDMP.app.state; const R = (ak, db, kr) => ({ d: '2000-01-01', no: 'SA-1', ak, db, kr, ket: '', kom: '' });
      a.data.rows = [R('1.1.1.01 Kas Tunai', 20000000, 0), R('3.1.5.01 Modal Awal', 0, 20000000)]; a.data.templatUsp = ['T-UJI']; KDMP.app.simpan.jadwalkan(); }""")
    pg.wait_for_timeout(1500)
    # 2) USP: isi data seperti uji asap sampai kas tutup, lalu serah
    pg.goto(U + 'kdmp-usp.html')
    pg.fill('input[name=sandi]', 'rahasia123'); pg.fill('input[name=ulang]', 'rahasia123'); pg.click('[data-a=buat]')
    pg.wait_for_selector('nav')
    def tab(n, buka=True):
        pg.click(f'nav [data-id="{n}"]')
        if buka: pg.evaluate("document.querySelectorAll('main .k.kecil [data-a=kecil]').forEach((b) => b.click())")
    # template (periode = bulan ini)
    import datetime
    hi = datetime.date.today()
    T = {'app':'kdmp-usp-template','versi':1,'idTemplat':'T-UJI','unit':'USP','koperasi':'Uji','periode':{'tahun':hi.year,'bulan':hi.month},'dasarJasa':'KAS','posisiSaldo':'x',
      'coa':[['1.1.1.01','Kas Tunai','Debit'],['1.1.1.02','Kas di Bank BRI','Debit'],['1.1.2.06','Kredit Anggota','Debit'],['1.1.3.05','Dana CRK','Kredit'],['2.1.1.03','Utang Simpanan Sukarela','Kredit'],['3.1.1.01','Simpanan Pokok','Kredit'],['3.1.2.01','Simpanan Wajib','Kredit'],['2.1.1.05','Simapan','Kredit'],['4.1.3.02','Pendapatan Jasa Pinjaman','Kredit'],['4.1.3.05','Pendapatan Administrasi','Kredit'],['9.1.3.01','Pendapatan Denda','Kredit']],
      'komponenArusKas':[],'saldoReferensi':{'1.1.1.01':20000000,'1.1.1.02':0,'1.1.2.06':0,'1.1.3.05':0,'2.1.1.03':0,'3.1.1.01':0,'3.1.2.01':0,'2.1.1.05':0},
      'pemetaan':{'kasTunai':'1.1.1.01','bank':'1.1.1.02','kredit':'1.1.2.06','crk':'1.1.3.05','simpananPokok':'3.1.1.01','simpananWajib':'3.1.2.01','simpananSukarela':'2.1.1.03','jasaPinjaman':'4.1.3.02','provisi':'4.1.3.05','denda':'9.1.3.01','simapan':'2.1.1.05'}}
    open('/tmp/tpl-uji.json','w').write(json.dumps(T))
    # acuan masuk lewat Pertukaran > Impor dari aplikasi lain (backup KDMP Akuntansi berisi template USP)
    bk = pg.evaluate("(T) => PERT.bangun({app: PERT.APP.akuntansi, rev: 1, milik: {kv: {meta: {}}, template: {usp: T}}}).then(JSON.stringify)", T)
    tab('Pertukaran'); pg.set_input_files('[data-a=imporApp]', files=[{'name': 'backup-akuntansi.json', 'mimeType': 'application/json', 'buffer': bk.encode()}])
    pg.wait_for_selector('text=diimpor')
    pg.wait_for_selector('text=T-UJI')
    # anggota
    tab('Anggota'); pg.fill('input[name=no]', 'KMP-0123'); pg.fill('input[name=nama]', 'Siti Aminah'); pg.click('[data-a=anggotaBaru]')
    pg.wait_for_selector('text=KMP-0123')
    # slip: dua formulir dalam satu menu, bawaannya mengecil
    tab('Slip', False); pg.wait_for_selector('.sl-setoran'); pg.wait_for_selector('.sl-penarikan')
    assert 'kecil' in pg.get_attribute('.sl-setoran', 'class') and 'kecil' in pg.get_attribute('.sl-penarikan', 'class'), 'slip tidak mengecil bawaan'
    assert not pg.locator('#nama-setoran').is_visible(), 'isi slip tampak padahal mengecil'
    tab('Slip'); pg.fill('#nama-setoran', 'siti'); pg.keyboard.press('Enter'); pg.wait_for_selector('[data-slip=setoran]')
    assert 'kecil' not in pg.get_attribute('.sl-setoran', 'class'), 'slip yang dibuka kembali mengecil setelah gambar ulang'
    f = pg.locator('[data-slip=setoran]')
    f.locator('input[name=kasir]').fill('Rina'); f.locator('input[name=sukarela]').fill('500000'); f.locator('input[name=simapan]').fill('200000'); f.locator('[data-a=slipSetoran]').click()
    pg.wait_for_selector('#lembar .slip'); pg.click('[data-a=tutupSlip]')
    pg.screenshot(path='/tmp/usp-slip.png')
    bg1 = pg.evaluate("getComputedStyle(document.querySelector('.sl-setoran')).backgroundColor")
    bg2 = pg.evaluate("getComputedStyle(document.querySelector('.sl-penarikan')).backgroundColor")
    assert bg1 != bg2, 'latar dua slip sama'
    assert 'Siti' in pg.input_value('#nama-penarikan'), 'nama anggota tidak terbawa ke slip penarikan'
    pg.click('#nama-penarikan ~ [data-a=gantiAng], .sl-penarikan [data-a=gantiAng]'); pg.fill('#nama-penarikan', 'tidak-ada-xyz'); pg.keyboard.press('Enter'); pg.wait_for_selector('#pesan:has-text("tidak ditemukan")')
    pg.fill('#nama-penarikan', 'siti'); pg.keyboard.press('Enter'); pg.wait_for_selector('[data-slip=penarikan]')
    t = pg.locator('[data-slip=penarikan]')
    t.locator('input[name=kasir]').fill('Rina'); t.locator('input[name=sukarela]').fill('900000'); t.locator('[data-a=slipPenarikan]').click()
    pg.wait_for_selector('#pesan:has-text("melebihi saldo")')
    # pinjaman: ajukan, setujui, cairkan
    tab('Pinjaman'); a = pg.locator('[data-f]').first
    a.locator('input[name=pokok]').fill('5000000'); pg.wait_for_selector('#sim table'); a.locator('input[name=pengaju]').fill('Budi'); a.locator('[data-a=ajukan]').click()
    pg.wait_for_selector('text=Diajukan'); pg.click('[data-a=setuju]'); pg.wait_for_selector('text=Disetujui'); pg.click('[data-a=cairkan]'); pg.wait_for_selector('#lembar .slip'); pg.click('[data-a=tutupSlip]'); pg.wait_for_selector('td:has-text("Aktif")')
    # belum ada kas yang ditutup: tombol backup untuk dibagikan harus mati
    tab('Pertukaran'); pg.wait_for_selector('text=Kas belum ditutup pada')
    assert pg.is_disabled('[data-a=pratinjau]'), 'tombol pratinjau harus mati sebelum kas ditutup'
    # kas harian: tutup
    tab('Kas Harian')
    sist = pg.locator('p b').first.inner_text()
    print('saldo kas sistem:', sist)
    nilai = int(''.join(c for c in sist if c.isdigit())) * (-1 if sist.startswith('-') else 1)
    k = pg.locator('[data-f]', has_text='Tutup kas').first
    k.locator('input[name=saldoFisik]').fill(str(nilai)); k.locator('input[name=kasir]').fill('Rina'); k.locator('[data-a=tutup]').click()
    pg.wait_for_timeout(500); print('pesan:', pg.inner_text('#pesan'), '| sistem:', sist, '| fisik:', nilai)
    pg.wait_for_selector('text=Ditutup oleh Rina')
    tab('Pertukaran')
    pg.click('[data-a=pratinjau]'); pg.wait_for_selector('text=Pratinjau jurnal')
    assert pg.locator('[data-a=serah]').is_enabled(), 'tombol serah harus aktif'
    n_pra = pg.locator('table.pra').nth(1).locator('tr').count() - 1
    pg.click('[data-a=serah]')
    pg.wait_for_url('**/kdmp-akuntansi.html', timeout=10000)
    # 3) Akuntansi: spanduk, pratinjau, terapkan
    login(pg, False)
    pg.evaluate("KDMP.app.navigasi.pergi('Data')")
    pg.wait_for_selector('text=Data dari USP di perangkat ini', timeout=8000)
    pg.click('[data-aksi="usp.serah"]'); pg.wait_for_selector('text=Pratinjau impor', timeout=8000)
    kotak = pg.locator('#uspbox').inner_text()
    assert 'galat — impor ditolak' not in kotak and 'Terapkan impor' in kotak, kotak[:500]
    n0 = pg.evaluate('KDMP.app.state.data.rows.length')
    pg.click('[data-aksi="usp.terapkan"]'); pg.wait_for_selector('text=Impor selesai', timeout=8000)
    assert pg.evaluate('KDMP.app.state.data.rows.length') == n0 + n_pra, 'baris jurnal USP harus masuk'
    assert pg.evaluate('Object.keys(KDMP.app.state.data.imporUsp).length') == 1
    pg.evaluate("KDMP.app.navigasi.pergi('Data')"); pg.wait_for_timeout(1000)
    assert 'Data dari USP di perangkat ini' not in pg.locator('#m').inner_text(), 'serah harus hilang setelah impor'
    b.close()
shutil.rmtree(akar, ignore_errors=True)
print('GALAT:', galat or 'tidak ada'); print('uji serah lolos' if not galat else 'ADA GALAT'); sys.exit(1 if galat else 0)
