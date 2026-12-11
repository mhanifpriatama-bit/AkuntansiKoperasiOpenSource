# Uji asap di Chrome tanpa tampilan: python3 alat/asap.py
import sys, json, os, tempfile
from playwright.sync_api import sync_playwright
HTML = 'file://' + os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'dist', 'kdmp-usp.html'))
galat = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page()
    pg.on('pageerror', lambda e: galat.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: galat.append('console: ' + m.text) if m.type == 'error' else None)
    pg.on('dialog', lambda d: d.accept('rahasia123' if 'Kata sandi backup' in d.message else 'Rina' if 'menyerahkan' in d.message else ('Hartono' if 'penyetuju' in d.message else 'alasan uji')) if d.type == 'prompt' else d.accept())
    pg.goto(HTML)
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
    # ekspor: unduh berkas dan periksa isinya
    tab('Pertukaran')
    # pratinjau lebih dulu: tidak mencatat batch, memuat tabel jurnal, bisa disalin
    assert pg.locator('[data-a=ekspor]').count() == 0, 'tombol buat berkas baru muncul setelah pratinjau'
    pg.click('[data-a=pratinjau]'); pg.wait_for_selector('text=Pratinjau jurnal')
    baris_pra = pg.locator('table.pra').nth(1).locator('tr').count() - 1
    assert 'seimbang' in pg.locator('.ok:has-text("baris jurnal")').inner_text()
    assert pg.evaluate("document.querySelectorAll('table:has(th)').length") > 0
    with pg.expect_download() as dc:
        pg.click('[data-a=pratinjauCsv]')
    csv = open(dc.value.path(), encoding='utf-8-sig', newline='').read().split('\r\n')
    assert csv[0] == 'Tanggal;No bukti;Akun;Debit;Kredit;Komponen kas;Keterangan', csv[0]
    assert len([x for x in csv[1:] if x]) == baris_pra, (len(csv), baris_pra)
    with pg.expect_download() as dl:
        pg.click('[data-a=ekspor]')
    assert dl.value.suggested_filename.startswith('jurnal-usp-') and dl.value.suggested_filename.endswith('.json'), dl.value.suggested_filename
    bungkus = json.load(open(dl.value.path()))
    assert bungkus['penanda'] == 'kdmp-db' and bungkus['app'] == 'kdmp-usp', bungkus.keys()
    assert [x['nama'] for x in bungkus['bagian']] == ['ringkasan.usp']
    arsip = bungkus['bagian'][0]['isi']
    assert len(arsip['jurnal']) == baris_pra, 'isi berkas sama dengan pratinjau'
    assert arsip['app'] == 'kdmp-usp-data' and arsip['kontrol']['totalDebit'] == arsip['kontrol']['totalKredit'] > 0, arsip['kontrol']
    json.dump(arsip, open('/tmp/usp-ekspor.json','w'))
    print('ekspor:', len(arsip['jurnal']), 'baris, checksum', arsip['kontrol']['checksum'][:12])
    # laporan
    tab('Laporan'); pg.wait_for_selector('text=Rekap simpanan')
    # pertukaran: backup, restore dari backup sendiri, tolak backup aplikasi lain, impor COA dari KDMP Akuntansi
    import subprocess
    tab('Pertukaran'); pg.wait_for_selector('[data-a=backup]')
    with pg.expect_download() as dl2: pg.click('[data-a=backup]')
    dl2.value.save_as('/tmp/usp-backup.json'); bk = json.load(open('/tmp/usp-backup.json'))
    assert bk['penanda'] == 'kdmp-db' and bk['app'] == 'kdmp-usp' and [x['nama'] for x in bk['bagian']] == ['anggota', 'simpanpinjam'] and all('terenkripsi' in x and 'isi' not in x and x['rev'] > 0 for x in bk['bagian']), bk.keys()
    assert 'Siti' not in json.dumps(bk), 'backup tidak terenkripsi'
    def node(js): return subprocess.run(['node', '-e', js], capture_output=True, text=True, cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))).stdout
    node("const P=require('./src/pertukaran.js');(async()=>require('fs').writeFileSync('/tmp/pos-backup.json',JSON.stringify(await P.bangun({app:P.APP.pos,rev:3,milik:{x:1}}))))()")
    pg.set_input_files('[data-a=pulihkan]', '/tmp/pos-backup.json'); pg.wait_for_selector('#pesan:has-text("bukan backup USP")')
    pg.set_input_files('[data-a=imporApp]', '/tmp/usp-backup.json'); pg.wait_for_selector('#pesan:has-text("backup USP sendiri")')
    tpl = json.load(open('/tmp/tpl-uji.json'))
    node("const P=require('./src/pertukaran.js'),T=JSON.parse(require('fs').readFileSync('/tmp/tpl-uji.json'));(async()=>require('fs').writeFileSync('/tmp/akt-backup.json',JSON.stringify(await P.bangun({app:P.APP.akuntansi,rev:4,milik:{template:{usp:T}}}))))()")
    pg.set_input_files('[data-a=imporApp]', '/tmp/akt-backup.json'); pg.wait_for_selector('#pesan:has-text("diimpor")')
    pg.wait_for_selector('text=Terakhir diimpor: revisi 4')
    pg.set_input_files('[data-a=pulihkan]', '/tmp/usp-backup.json'); pg.wait_for_selector('#pesan:has-text("dipulihkan")')
    tab('Anggota', False); pg.wait_for_selector('text=Siti Aminah')
    # reload: data harus terenkripsi dan bisa dibuka lagi
    pg.reload(); pg.fill('input[name=sandi]', 'salah'); pg.click('[data-a=masuk]'); pg.wait_for_selector('#pesan:has-text("salah")')
    pg.fill('input[name=sandi]', 'rahasia123'); pg.click('[data-a=masuk]'); pg.wait_for_selector('nav')
    tab('Anggota', False); pg.wait_for_selector('text=Siti Aminah')
    mentah = pg.evaluate("SIMPAN.mentah()")
    assert 'Siti' not in json.dumps(mentah), 'data tidak terenkripsi'
    pg.screenshot(path='/tmp/usp-anggota.png')
    # kartu formulir: bawaan mengecil, buka/kecilkan, maksimalkan, Esc memulihkan
    tab('Anggota', False); pg.wait_for_selector('main .k .kbar')
    kartu = pg.locator('main .k:has(.kbar)').first
    assert 'kecil' in kartu.get_attribute('class'), 'kartu Anggota tidak mengecil bawaan'
    assert not kartu.locator('input').first.is_visible(), 'isi kartu masih tampak'
    kartu.locator('[data-a=kecil]').click()
    assert 'kecil' not in kartu.get_attribute('class') and kartu.locator('input').first.is_visible(), 'kartu tidak terbuka'
    tab('Pinjaman', False); tab('Anggota', False)
    assert 'kecil' not in pg.locator('main .k:has(.kbar)').first.get_attribute('class'), 'status buka hilang setelah gambar ulang'
    pg.locator('main .k:has(.kbar)').first.locator('[data-a=maks]').click()
    assert 'maks' in pg.locator('main .k:has(.kbar)').first.get_attribute('class'), 'kartu tidak memaksimal'
    pg.keyboard.press('Escape')
    assert 'maks' not in pg.locator('main .k:has(.kbar)').first.get_attribute('class'), 'Esc tidak memulihkan'
    tab('Slip'); pg.screenshot(path='/tmp/usp-loket.png')
    b.close()
print('GALAT:', galat if galat else 'tidak ada')
print('uji asap lolos' if not galat else 'ADA GALAT')
sys.exit(1 if galat else 0)
