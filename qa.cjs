const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'27QA-'))
process.env.QA_27_DIR=dir
const proc=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit'})
const url='http://127.0.0.1:8976'
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 try{
 const pg=async(route='')=>{
 const p=await b.newPage();p.setDefaultTimeout(4500);p.on('pageerror',e=>console.log('ERR',e.message))
 p.on('console',e=>{if(e.type()==='error')console.log(e.text().slice(0,120))})
 await p.addInitScript(()=>localStorage.setItem('27-language','fa'))
  await p.goto(url+route);return p}
 for(let n=0;n<100;n++){
  try{if((await fetch(url)).ok)break}catch{}
  await new Promise(r=>setTimeout(r,100))
 }
 const admin=await pg('/27-admin')
 const k=fs.readFileSync(path.join(dir,'RelayPrivate','27-admin.txt'),'utf8').trim().split('Password: ')[1]
 await admin.fill('#loginName','admin27');await admin.fill('#token',k);await admin.click('#auth button');await admin.waitForSelector('#panel')
 await admin.reload();await admin.waitForSelector('#panel')
 console.log('admin reload OK')
 await admin.fill('#quota','2');await admin.selectOption('#defaults select','Darling');await admin.click('#issue button');await admin.waitForSelector('#result')
 assert.equal(await admin.locator('#code').evaluate(el=>getComputedStyle(el).userSelect),'none')
 const code=await admin.innerText('#code')
 async function login(name,inv,route=''){
  const p=await pg(route)
  if(inv)await p.click('#mode')
  await p.fill('#name',name);await p.fill('#key',name==='admin27'?k:'fake-password-27')
  if(inv){await p.fill('#code',inv);await p.click('#submit');await p.waitForSelector('#codeLabel',{state:'hidden'})}
  await p.click('#submit');await p.waitForSelector('#dash');return p
 }
 const a=await login('alpha',code),c=await login('bravo',code)
 await a.reload();await a.waitForSelector('#dash');assert.strictEqual(await a.innerText('#username'),'alpha')
 const session=(await a.context().cookies()).find(c=>c.name==='local27session')
 assert(session.httpOnly&&session.sameSite==='Strict'&&session.expires>Date.now()/1000)
 assert(!(await a.evaluate(()=>document.cookie)).includes(session.name))
 console.log('member refresh and cookie OK')
 await admin.click('#refresh');await admin.locator('#list details summary').first().click();await admin.locator('#list .claim').filter({hasText:'alpha'}).waitFor();await admin.locator('#list .claim').filter({hasText:'bravo'}).waitFor()
 console.log('multi invite OK')
 await a.click('#friendsBtn');await a.fill('#friend','bravo');await a.click('#request button');await c.click('#friendsBtn')
 await c.getByText('پذیرش',{exact:true}).click()
 await a.click('#dms button');await a.fill('#text','hi friend');await a.click('#emojiBtn');await a.click('#choices button:first-child');await a.click('#sendMsg')
 await c.click('#dms button');await c.getByText('hi friend').waitFor();await c.waitForSelector('#messages .emoji');console.log('emoji OK');assert(await a.isHidden('#panelOpen'))
 await a.click('#voiceFriend');await c.click('#accept')
 await a.waitForSelector('#tiles .tile:nth-child(2)');await c.waitForSelector('#tiles .tile:nth-child(2)')
 for(const p of [a,c]){await p.click('#mic');await p.click('#cam')}
 const checkMedia=async p=>{await p.waitForFunction(()=>[...document.querySelectorAll('video')].some(v=>!v.muted&&v.videoWidth>0));console.log('media',await p.evaluate(async()=>Array.from((await [...peers.values()][0].getStats()).values()).filter(s=>s.type==='inbound-rtp').map(s=>[s.kind,s.bytesReceived])))}
 await checkMedia(a);await checkMedia(c)
 // Wait for a bidirectional sample and verify the host-only log, including a failed camera.
 const audit=new (require('node:sqlite').DatabaseSync)(path.join(dir,'RelayPrivate','call-diagnostics.sqlite'),{readOnly:true})
 const rows=()=>audit.prepare('SELECT * FROM log ORDER BY id').all().map(row=>({...row,data:JSON.parse(row.data)}))
 const healthy=r=>r.event==='sample'&&r.data.videoIn>0&&r.data.audioIn>0&&r.data.videoOut>0&&r.data.audioOut>0&&r.data.framesIn>0
 for(let n=0;n<75&&new Set(rows().filter(healthy).map(r=>r.side)).size<2;n++)await new Promise(r=>setTimeout(r,200))
 const samples=rows().filter(healthy)
 assert.equal(new Set(samples.map(r=>r.side)).size,2)
 assert.equal(new Set(samples.map(r=>r.callId)).size,1)
 assert(samples.every(r=>r.peer&&r.side!==r.peer))
 assert(rows().some(r=>r.event==='connection'&&r.data.state==='connected'))
 assert(rows().some(r=>r.event==='forward'&&r.data.phase==='answer'))
 await a.click('#cam');await a.waitForSelector('#cam:not(.on)')
 await a.evaluate(async()=>{
  const real=navigator.mediaDevices.getUserMedia
  try{
   navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('secret-fixture','NotAllowedError')}
   await toggle('video','cam',2)
   send('callLog',{trace:room.trace,event:'error',error:'secret-fixture',message:'secret-fixture',ip:'127.0.0.1'})
   send('callLog',{trace:'expired',event:'iceError',code:9999})
  }finally{navigator.mediaDevices.getUserMedia=real}
 })
 await new Promise(r=>setTimeout(r,900))
 const events=rows()
 assert(events.some(r=>r.event==='error'&&r.data.phase==='capture'&&r.data.error==='NotAllowedError'&&r.data.kind==='video'))
 assert(!events.some(r=>r.data.code===9999))
 assert(!/secret-fixture|127\\.0\\.0\\.1|alpha|bravo|candidate:|fake-password|hi friend/.test(JSON.stringify(events)))
 assert.equal((await fetch(url+'/call-diagnostics.sqlite')).status,404)
 audit.close()
 console.log('Both sides, audio/video bytes, frames, capture failure, filtering and local-only logs OK')
 await a.click('#leave');await c.waitForSelector('#lobby')
 await a.click('#new');await a.fill('#roomName','temporary call');await a.fill('#pass','testsecret');assert.equal(await a.locator('#perm').count(),0);await a.click('#create button.primary')
 await a.waitForSelector('#call');const id=(await a.innerText('#title')).match(/\d{6}/)[0]
 await c.click('#join');await c.fill('#roomId',id);await c.fill('#roomKey','bad');await c.click('#enter button.primary');await c.waitForFunction(()=>document.querySelector('#toast').textContent.includes('رمز اتاق'));console.log('bad pass',await c.innerText('#toast'))
 await c.fill('#roomKey','testsecret');await c.click('#enter button.primary');await c.waitForSelector('#call')
 await a.fill('#text','live message');await a.click('#sendMsg');await c.getByText('live message').waitFor()
 const mod=await login('admin27',null)
 assert(await mod.evaluate(()=>me.admin&&me.rights===127))
 await mod.click('#panelOpen');await mod.frameLocator('#panelFrame').locator('#panel').waitFor()
 await mod.click('#panelClose');console.log('SSO OK')
 await mod.click('#rooms button');await mod.waitForSelector('#tiles .tile:nth-child(3)')
 await mod.click('#cam');await mod.click('#mic');await mod.waitForSelector('#mic.on');await mod.click('#rec');await c.click('#no');await mod.waitForSelector('#consent',{state:'hidden'});assert(await mod.evaluate(()=>!recording));console.log('decline OK');await mod.click('#rec');await a.click('#yes');await c.click('#yes');await mod.waitForFunction(()=>recording?.state==='recording')
 await new Promise(r=>setTimeout(r,1600));const done=mod.waitForEvent('download');await mod.click('#no');const d=await done;console.log('record',fs.statSync(await d.path()).size);assert(fs.statSync(await d.path()).size>500)
 for(const p of [mod,c,a])await p.click('#leave')
 await a.waitForSelector('#mine button',{state:'hidden'});console.log('Temporary call removed OK')
 await admin.click('#hide');await admin.selectOption('#defaults select','Member')
 await admin.click('#issue button');await admin.waitForSelector('#result')
 const low=await login('limited',await admin.innerText('#code'))
 await low.click('#new');await low.fill('#roomName','limited room');await low.click('#create button.primary')
 assert(await low.isEnabled('#text'))
 await low.click('#cam');await low.waitForSelector('#cam.on')
 await low.click('#mic');await low.waitForSelector('#mic.on')
 await low.fill('#text','everyone can chat');await low.click('#sendMsg')
 await low.getByText('everyone can chat').waitFor()
 await low.click('#leave');await low.waitForSelector('#lobby')
 await low.click('#friendsBtn');await low.waitForSelector('#social')
 console.log('Member access to camera, microphone, chat and friends OK')
 await admin.click('[data-tab=users]');await admin.locator('.row').filter({hasText:'limited'}).getByText('نشان حساب').click()
 await admin.selectOption('dialog select','Darling');await admin.getByText('ثبت تغییرات').click()
 await low.waitForSelector('#login');await low.reload();await low.waitForSelector('#login');console.log('role revocation OK')
 await c.click('#settingsOpen');await c.click('#prefsLogout');await c.waitForSelector('#login');await c.reload();await c.waitForSelector('#login')
 assert(!(await c.context().cookies()).some(c=>c.name===session.name))
 await admin.click('#exit');await admin.waitForSelector('#auth');await admin.reload();await admin.waitForSelector('#auth')
 console.log('logout OK')
 }finally{proc.kill();await b.close()}
})().catch(e=>{console.log(e.message,e.stack?.split('\n').slice(-2));proc.kill();process.exitCode=1})
