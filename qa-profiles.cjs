const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
const sharp=require('sharp'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-profiles-'))
process.env.LOCALAPPDATA=process.env.QA_27_DIR=dir
const {invite,auth,db}=require('./accounts.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const url='http://127.0.0.1:8976'
const errors=[]
async function shot(p,id){
 await sleep(220)
 if(process.env.SHOTS)await p.screenshot({path:path.join(os.tmpdir(),'27-'+id+'.png')})
}
async function run(){
 const code=invite(1,'qa',3,'Darling',127),key='fake-profile-123'
 for(const name of ['alfa','bravo','charlie'])assert.equal(await auth({name,key,code,type:'register'}),name)
 const server=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit'})
 let b
 try{
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 const page=async(name,mobile=false)=>{
  const p=await b.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1366,height:840}})
  p.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
  p.setDefaultTimeout(5000)
  await p.addInitScript(()=>localStorage.setItem('27-language','fa'))
  await p.goto(url);await p.fill('#name',name);await p.fill('#key',key);await p.click('#submit');await p.waitForSelector('#dash')
  return p
 }
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break}catch{}await sleep(100)}
 const a=await page('alfa'),c=await page('bravo',true),d=await page('charlie')
 await a.click('#myProfile');await a.waitForSelector('#profileView')
 await a.click('#viewCard h2');assert(await a.isVisible('#profileView'))
 const button=await a.locator('#new').boundingBox()
 const outside=[button.x+button.width/2,button.y+button.height/2]
 const inside=await a.locator('#viewCard h2').boundingBox()
 await a.mouse.move(inside.x+8,inside.y+8);await a.mouse.down();await a.mouse.move(...outside);await a.mouse.up()
 assert(await a.isVisible('#profileView'))
 await a.mouse.click(...outside);await a.waitForSelector('#profileView',{state:'hidden'})
 assert(await a.isHidden('#make'));await a.click('#new');await a.waitForSelector('#make')
 await a.click('#make .cancel')
 await c.tap('#menu');await c.tap('#myProfile');await c.waitForSelector('#profileView')
 await c.tap('#viewCard h2');assert(await c.isVisible('#profileView'))
 await c.touchscreen.tap(14,32);await c.waitForSelector('#profileView',{state:'hidden'})
 await c.waitForFunction(()=>history.state.view27===1)
 assert(await c.isVisible('#lobby'));assert(await c.isHidden('aside'))
 console.log('Profile backdrop: click, touch, drag, no click-through and mobile history OK')
 await a.click('#settingsOpen');await a.click('#editMe');await a.fill('#pfDisplay','سارا');await a.fill('#pfHandle','@Bravo');await a.click('#pfSave')
 await a.waitForFunction(()=>document.querySelector('#pfError').textContent.includes('گرفته'))
 await a.fill('#pfHandle','@SaRa27');await a.fill('#pfStatus','🎧 توی دنیای موسیقی');await a.selectOption('#pfMinutes','60')
 await a.click('[data-tab=pfInfo]');await a.fill('#pfBio','به شهر من خوش اومدی! 🌙');await a.fill('#pfTags','فیلم، عکاسی، پادکست');await a.fill('#pfLinks input:first-child','https://example.org/')
 await a.click('[data-tab=pfLook]');await a.click('#frames [data-value=cat]');await a.selectOption('#pfEffect','stars');await a.selectOption('#pfFont','gradient')
 const png=await sharp('27.svg').resize(130).png().toBuffer()
 const gif=await sharp([png,png],{join:{animated:true}}).gif({delay:[120,120],keepDuplicateFrames:true}).toBuffer()
 const upload=async(kind,file)=>{
  await a.click('#change'+kind)
  await a.setInputFiles('#pfFile',file);await a.waitForSelector('#pfCrop')
  await a.fill('#zoom','1.25')
  const uploaded=a.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('profile-image'))
  await a.click('#applyCrop');const response=await uploaded;assert.equal(response.status(),200)
  await a.waitForSelector('#pfCrop',{state:'hidden'})
 }
 await upload('Avatar',{name:'cat.gif',mimeType:'image/gif',buffer:gif})
 await upload('Banner','night.webp')
 await shot(a,'editor')
 await a.click('#pfSave');await a.waitForSelector('#profileView');await shot(a,'card')
 const image=db.prepare("SELECT id,body FROM profile_images WHERE kind='avatar'").get()
 const meta=await sharp(image.body,{animated:true}).metadata()
 assert.equal(meta.pages,2);assert.equal(meta.width,256)
 assert.equal((await fetch(url+'/profile-image/'+image.id)).status,401)
 await a.reload();await a.waitForSelector('#dash')
 assert.equal(await a.innerText('#username'),'سارا')
 await c.tap('#findUser');await c.fill('#searchHandle','@SARA27');await c.tap('#lookup button')
 await c.waitForSelector('#profileView');assert.equal(await c.innerText('#viewCard h2'),'سارا')
 await shot(c,'mobileCard')
 await c.click('summary');await c.fill('#viewExtra textarea','private note');await c.click('#viewExtra details button')
 await c.click('#viewExtra .pfActions button:first-child')
 await a.click('#friendsBtn');await a.getByText('پذیرش',{exact:true}).click()
 await c.tap('#navSettings');await c.tap('#editMe');await shot(c,'mobileEdit')
 await c.fill('#pfDisplay','سارا');await c.tap('#pfSave');await c.waitForSelector('#profileView');await c.tap('#profileView>.pfClose')
 await c.tap('#navInbox');await c.tap('#threadList button');await c.fill('#text','سلام');await c.tap('#sendMsg')
 await a.click('#dms button');await a.waitForSelector('#messages .bubble');assert.equal(await a.innerText('#messages b'),'سارا')
 await a.click('#messages b');await a.waitForSelector('#profileView');assert.equal(await a.inputValue('#viewExtra textarea'),'')
 await a.mouse.click(15,100);await a.waitForSelector('#profileView',{state:'hidden'});assert(await a.isVisible('#channel'))
 await a.fill('#text','سلام! امشب وقت داری؟');await a.press('#text','Enter')
 await sleep(410)
 await a.fill('#text','می‌خوام دربارهٔ برنامهٔ فردا حرف بزنیم.');await a.press('#text','Shift+Enter')
 await a.keyboard.insertText('☕');await a.press('#text','Enter')
 await a.waitForSelector('#messages .continuation')
 assert((await a.innerText('#messages .continuation p')).includes('\n'))
 await a.waitForSelector('#dmDetails .pfCard');await shot(a,'desktopDM')
 console.log('IDs, duplicate names, search, GIF, banner, notes and DMs OK')
 await c.evaluate(()=>{
  window.rings=[]
  const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop
  proto.stop=function(...args){const result=stop.apply(this,args);this.stopped=true;return result}
  proto.start=function(...args){
   if(this.loop)rings.push(this)
   return start.apply(this,args)
  }
 })
 async function incoming(i){
  if(i)await a.click('#dms button')
  await a.click('#callFriend')
  await c.waitForSelector('#ring[open]')
  await c.waitForFunction(i=>{
   const sound=rings[i]
   return sound?.context.state==='running'&&sound.buffer.getChannelData(0).some(x=>Math.abs(x)>.01)
  },i)
 }
 async function silent(i){
  await c.waitForSelector('#ring',{state:'hidden'})
  await c.waitForFunction(i=>rings[i]?.stopped&&rings[i].context.state==='suspended',i)
 }
 await incoming(0)
 assert.equal(await c.locator('#accept').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(19, 128, 71)')
 await shot(c,'ring')
 await a.click('#leave');await silent(0);await a.waitForSelector('#lobby')
 await incoming(1);await c.tap('#reject');await silent(1);await a.waitForSelector('#lobby')
 await incoming(2);await c.tap('#accept');await silent(2);await c.waitForSelector('#tiles .tile:nth-child(2)')
 console.log('Green answer and looping incoming audio stopped on cancel, reject and accept OK')
 for(const p of [a,c]){await p.click('#cam');await p.waitForSelector('#cam.on')}
 const swap='.pairFocus .swapView'
 await c.tap(swap)
 assert(await c.evaluate(()=>tiles.get(me.name).classList.contains('leading')))
 await c.tap(swap)
 await c.tap('#fullCall');await c.waitForSelector('.pairFocus .leading')
 await c.waitForFunction(()=>[...tiles.values()].every(t=>t.querySelector('video').videoWidth>0))
 await c.evaluate(()=>{window.beforeSwap=[...tiles.values()].map(t=>t.querySelector('video').srcObject)})
 const verifyView=async localMain=>{
  const geometry=await c.evaluate(()=>{
   const video=document.querySelector('.leading video'),small=document.querySelector('.swapView')
   const r=video.getBoundingClientRect(),s=small.getBoundingClientRect()
   return {full:r.width>=innerWidth-2&&r.height>=innerHeight-2,fit:[...tiles.values()].every(t=>{const style=getComputedStyle(t.querySelector('video'));return style.objectFit==='contain'&&style.backgroundColor==='rgb(0, 0, 0)'}),
    small:s.width*s.height<innerWidth*innerHeight*.09&&s.width>=44&&s.height>=44,
    hit:small.contains(document.elementFromPoint(s.x+s.width/2,s.y+s.height/2)),localMain:video.muted,
    intact:[...tiles.values()].every((t,i)=>t.querySelector('video').srcObject===beforeSwap[i])}
  })
  assert.deepEqual(geometry,{full:true,fit:true,small:true,hit:true,localMain,intact:true})
 }
 await shot(c,'defaultPair');await verifyView(false)
 await c.tap(swap);await verifyView(true);await shot(c,'switched')
 await c.setViewportSize({width:844,height:390});await shot(c,'landscapePair');await verifyView(true)
 await c.tap(swap);await verifyView(false)
 await c.setViewportSize({width:390,height:844});await sleep(250)
 assert(await a.isHidden('#dmDetails'));await shot(a,'desktopPair')
 assert(await a.evaluate(()=>{
  const [x,y]=[...tiles.values()].map(t=>t.getBoundingClientRect())
  return Math.abs(x.top-y.top)<2&&y.right<=x.left&&!$('chat').hidden
 }))
 await a.click('#foldChat');await a.click(swap);assert(await a.evaluate(()=>tiles.get(me.name).classList.contains('leading')))
 await a.click('#foldChat')
 await verifyView(false)
 console.log('Mobile and desktop swap, fullscreen geometry and media continuity OK')
 await a.fill('#text','پیام روی تصویر 👋');await a.click('#sendMsg')
 await c.waitForSelector('.glassMessage')
 await shot(c,'full')
 assert(await c.evaluate(()=>document.querySelector('.pairFocus .tile:not(.leading)').clientWidth<innerWidth*.45))
 assert.equal(await c.locator('.glassMessage').count(),1)
 await sleep(11200)
 assert.equal(await c.locator('.glassMessage').evaluate(el=>getComputedStyle(el).opacity),'1')
 await sleep(2000)
 const opacity=await c.locator('.glassMessage').evaluate(el=>Number(getComputedStyle(el).opacity))
 assert(opacity>0&&opacity<1)
 await c.waitForSelector('.glassMessage',{state:'detached'})
 await verifyView(false)
 await c.tap('#foldChat');await c.getByText('پیام روی تصویر',{exact:false}).first().waitFor()
 await c.tap('#fullCall')
 await c.waitForSelector('#togglePeople')
 await c.tap('#togglePeople');await c.waitForSelector('#personList')
 await c.tap('#togglePeople');await c.waitForSelector('#people',{state:'hidden'})
 await c.tap('#leave');await a.waitForSelector('#lobby')
 console.log('Full screen, 12s hold, 3s fade, chat history OK')
 await a.click('#new');await a.fill('#roomName','دورهمی');await a.check('#perm');await a.click('#create button.primary')
 await a.waitForSelector('#call');const id=await a.evaluate(()=>room.id)
 for(const p of [c,d]){await p.click('#rooms button');await p.waitForSelector('#call')}
 await a.click('#initial');await a.click('.pfSwap');await a.getByText('ویرایش در این اتاق',{exact:true}).click()
 await a.fill('#pfDisplay','فقط در اتاق');await a.click('#pfSave');await a.waitForSelector('#profileView');await a.click('#profileView>.pfClose')
 await c.getByText(/فقط در اتاق/).first().waitFor()
 await a.fill('#text','room message');await a.click('#sendMsg');await c.waitForSelector('#messages .bubble')
 await c.tap('#togglePeople');await c.locator('.pinCamera').first().tap()
 await c.waitForSelector('#tiles .leading');await shot(c,'pin')
 const areas=await c.locator('#tiles .tile').evaluateAll(els=>els.map(el=>el.clientWidth*el.clientHeight))
 assert(areas[0]>areas[1]&&areas[1]>0&&areas[2]>0)
 const layout=await c.evaluate(()=>{
  const grid=$('tiles'),extra=[]
  const rects=[]
  for(let i=4;i<=12;i++){
   const t=grid.lastElementChild.cloneNode(true),n='layout'+i
   t.querySelector('video').removeAttribute('src')
   tiles.set(n,t);grid.append(t);extra.push(n);arrangeCall()
   const r=grid.getBoundingClientRect()
   for(const tile of tiles.values()){
    const b=tile.getBoundingClientRect()
    if(b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1||b.width<1||b.height<1)rects.push(i)
   }
  }
  for(const n of extra){tiles.get(n).remove();tiles.delete(n)}
  arrangeCall()
  return rects
 })
 assert.deepEqual(layout,[])
 await c.tap('#foldChat');await c.waitForSelector('#chat')
 assert.deepEqual(await c.evaluate(()=>['#messages .bubble p','#text','#togglePeople'].map(id=>getComputedStyle(document.querySelector(id)).userSelect)),['text','text','none'])
 await c.evaluate(id=>send('deleteRoom',{id,confirm:id}),id)
 await c.waitForFunction(()=>document.querySelector('#toast').textContent.includes('کافی'))
 assert(db.prepare('SELECT 1 FROM rooms WHERE id=?').get(id))
 await a.click('#leave');await a.click('.deleteRoom');await a.fill('#removeCode',id);await a.click('#destroyRoom button.danger')
 await c.waitForSelector('#lobby');await d.waitForSelector('#lobby')
 assert.equal(await a.innerText('#username'),'سارا')
 for(const [table,column] of [['rooms','id'],['room_profiles','room'],['messages','channel']])assert(!db.prepare('SELECT 1 FROM '+table+' WHERE '+column+'=?').get(id))
 assert(db.prepare('SELECT 1 FROM messages WHERE channel LIKE ?').get('dm:%'))
 assert.deepEqual(errors,[])
 console.log('Per-room profiles, pin, folding, owner deletion and history isolation OK')
 }finally{server.kill();await b?.close();db.close()}
}
run().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-2));process.exitCode=1})
