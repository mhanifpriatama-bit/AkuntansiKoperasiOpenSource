// Uji template dari mode Admin (butuh Node 22 dan Google Chrome): node alat/uji-template-admin.js file:///jalur/ke/kdmp-akuntansi.html 9361
const { spawn } = require('child_process');
const [, , url, port] = process.argv;
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=' + port,
    '--user-data-dir=/tmp/smoke-' + port, 'about:blank'], { stdio: 'ignore' });
  try {
    let daftar;
    for (let i = 0; i < 40; i++) { try { daftar = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json(); break; } catch (e) { await tidur(250); } }
    const hal = daftar.find((x) => x.type === 'page');
    const ws = new WebSocket(hal.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0; const tunggu = {}; const galat = []; const dialog = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && tunggu[m.id]) tunggu[m.id](m);
      if (m.method === 'Page.javascriptDialogOpening') { dialog.push(m.params.message); ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } })); }
      if (m.method === 'Runtime.exceptionThrown') galat.push(m.params.exceptionDetails.text + ' ' + ((m.params.exceptionDetails.exception || {}).description || ''));
    };
    const kirim = (method, params) => new Promise((r) => { const n = ++id; tunggu[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async (ekspresi) => { const r = await kirim('Runtime.evaluate', { expression: ekspresi, awaitPromise: true, returnByValue: true }); return r.result.result ? r.result.result.value : r.result; };
    await kirim('Runtime.enable'); await kirim('Page.enable');
    await kirim('Page.navigate', { url });
    await tidur(2500);
    const teks = (s) => `(document.querySelector('${s}')||{}).innerText||''`;
    const hasil = {};
    hasil.tahap1 = (await js(teks('#ov'))).replace(/\s+/g, ' ').slice(0, 60);
    await js(`['Admin','USP','Sembako'].forEach(function(u){document.getElementById('p_'+u).value='rahasia123'}); document.querySelector('[data-aksi="sesi.setup"]').click(); 1`);
    await tidur(2500);
    await js(`document.getElementById('lu').value='KONSOL'; document.getElementById('lp').value='rahasia123'; document.querySelector('#ov form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})); 1`);
    await tidur(3000);
    for (let i = 0; i < 30 && !(await js('!!(KDMP.app.state.data)')); i++) await tidur(500);
    // Data unit tiruan di Konsolidasi, lalu bangun template dari mode Admin
    const r = await js(`(async function(){try{var a=KDMP.app.state;if(!a.konsol||!a.data)return 'sesi: konsol='+a.konsol+' data='+!!a.data+' '+document.querySelector('#ov').innerText.slice(0,80);a.data.tahun=2026;a.data.bulan=12;
      a.data.units.USP={rows:[],tgl:'uji'};
      a.data.units.Sembako={rows:[],sub:{hpp:'FIFO',pb:[],pm:[]},tgl:'uji'};
      var t=await KDMP.app.cadangan.templatAdmin();
      var ac=await KDMP.storage.kv.get('acuan');
      return JSON.stringify({usp:t.usp&&t.usp.unit,pos:t.pos&&t.pos.unit,per:t.usp&&t.usp.periode,
        idUsp:(ac.templatId.USP||[])[0]===t.usp.idTemplat,idPos:(ac.templatId.Sembako||[])[0]===t.pos.idTemplat})}catch(e){return 'ERR '+e.message}})()`);
    if (typeof r !== 'string') throw new Error('galat evaluasi: ' + JSON.stringify(r).slice(0, 600));
    if (r.startsWith('ERR') || r.includes('sesi:')) throw new Error(r.slice(0, 400) + ' GALAT: ' + galat.join('; ') + ' DIALOG: ' + dialog.join(' | '));
    const o = JSON.parse(r);
    if (o.usp !== 'USP' || o.pos !== 'Sembako' || !o.idUsp || !o.idPos || o.per.bulan !== 12) throw new Error('template Admin salah: ' + r);
    // Unit Sembako di perangkat yang sama mengenali id template POS buatan Admin
    const idPos = await js(`KDMP.app.state.data.templatId.Sembako[0]`);
    await kirim('Page.navigate', { url }); await tidur(2500);
    await js(`document.getElementById('lu').value='Sembako'; document.getElementById('lp').value='rahasia123'; document.querySelector('#ov form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})); 1`);
    for (let i = 0; i < 30 && !(await js('!!(KDMP.app.state.data)')); i++) await tidur(500);
    const kenal = await js(`(KDMP.app.state.data.templatPos||[]).includes('${idPos}')`);
    if (kenal !== true) throw new Error('unit Sembako belum mengenali id template Admin');
    if (galat.length) throw new Error('galat JS: ' + galat.join('; '));
    console.log('uji template Admin (browser) lolos');
    ws.close();
  } finally { chrome.kill('SIGKILL'); }
})().catch((e) => { console.error('GAGAL', e); process.exit(1); });
