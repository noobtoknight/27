const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-gestures-'))
process.env.LOCALAPPDATA=process.env.QA_27_DIR=dir
const {invite,auth,db}=require('./accounts.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const url='http://127.0.0.1:8976'
async function main(){
 const code=invite(1,'qa',2,'Darling',127),key='fake-profile-123'
 for(const name of ['alfa','bravo'])assert.equal(await auth({name,key,code,type:'register'}),name)
 db.prepare('INSERT INTO friends VALUES(?,?,?,1)').run('alfa','bravo','alfa')
 const server=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit'})
 let b,p
 const errors=[]
 try{
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 const page=async name=>{
  const q=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:1})
  q.setDefaultTimeout(4500);q.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
  await q.addInitScript(()=>localStorage.setItem('27-language','fa'))
  await q.goto(url);await q.fill('#name',name);await q.fill('#key',key);await q.tap('#submit');await q.waitForSelector('#dash')
  return q
 }
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break}catch{}await sleep(100)}
 p=await page('alfa')
 const peer=await page('bravo')
 const back=async(selector,hidden=false)=>{
  await sleep(100);await p.goBack()
  await p.waitForSelector(selector,{state:hidden?'hidden':'visible'})
  assert.equal(p.url(),url+'/')
  assert(await p.isVisible('#dash'))
 }
 await p.tap('#menu');await p.waitForSelector('aside.show')
 await back('aside.show',true)
 await p.tap('#navSettings');await p.tap('#privacyOpen');await back('#prefsMain');await back('#settings',true)
 await p.tap('#navSettings');await p.tap('#editMe');await p.waitForSelector('#profileEdit')
 await back('#prefsMain');await back('#settings',true)
 await p.tap('#new');await back('#make',true)
 await p.tap('#navFriends');await p.tap('#navInbox');await p.tap('#threadList button');await p.waitForSelector('#channel')
 await p.tap('#emojiBtn');await back('#picker',true)
 await back('#inbox');await back('#social');await back('#lobby')
 await back('#toast')
 assert((await p.innerText('#toast')).includes('خروج'))
 console.log('Back: drawer, dialogs, settings, editor, emoji, DM, tabs, home OK')
 await p.tap('#navInbox');await p.tap('#threadList button')
 await p.tap('#voiceFriend');await peer.tap('#accept')
 const swap='.pairFocus .swapView'
 await p.waitForSelector(swap)
 for(const q of [p,peer]){await q.tap('#cam');await q.waitForSelector('#cam.on')}
 await p.waitForFunction(()=>[...tiles.values()].every(t=>t.querySelector('video').videoWidth>0))
 const touch=await p.context().newCDPSession(p)
 const event=(type,x,y)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:0}]})
 async function verifyCorner(corner){
  await sleep(230)
  const res=await p.evaluate(()=>{
   const el=document.querySelector('.swapView'),r=el.getBoundingClientRect(),g=$('tiles').getBoundingClientRect()
   return {
    side:(r.y+r.height/2<g.y+g.height/2?'t':'b')+(r.x+r.width/2<g.x+g.width/2?'l':'r'),
    inside:r.left>=g.left-1&&r.top>=g.top-1&&r.right<=g.right+1&&r.bottom<=g.bottom+1,
    hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
    safe:r.bottom<=$('controls').getBoundingClientRect().top+1&&r.top>=document.querySelector('#channel .line').getBoundingClientRect().bottom-1
   }
  })
  assert.deepEqual(res,{side:corner,inside:true,hit:true,safe:true})
 }
 async function drag(corner){
  const before=await p.evaluate(()=>document.querySelector('.leading video').muted)
  const g=await p.locator('#tiles').boundingBox(),r=await p.locator(swap).boundingBox()
  const x=r.x+r.width/2,y=r.y+r.height/2
  const toX=g.x+(corner[1]==='l'?10:g.width-10),toY=g.y+(corner[0]==='t'?10:g.height-10)
  await event('touchStart',x,y)
  for(let i=1;i<=8;i++){
   await event('touchMove',x+(toX-x)*i/8,y+(toY-y)*i/8);await sleep(30)
  }
  await sleep(90)
  await event('touchEnd')
  await verifyCorner(corner)
  assert.equal(await p.evaluate(()=>document.querySelector('.leading video').muted),before)
 }
 await drag('br');await p.tap(swap);await verifyCorner('br')
 assert(await p.evaluate(()=>document.querySelector('.leading video').muted))
 await p.tap('#fullCall');await verifyCorner('br')
 for(const corner of ['bl','tl','tr','br'])await drag(corner)
 await p.tap(swap);await verifyCorner('br')
 assert(!(await p.evaluate(()=>document.querySelector('.leading video').muted)))
 await p.setViewportSize({width:844,height:390});await verifyCorner('br');await drag('tl')
 await p.setViewportSize({width:390,height:844});await verifyCorner('tl');await drag('bl')
 await peer.fill('#text','سلام!');await peer.tap('#sendMsg')
 await p.waitForSelector('.glassMessage')
 await verifyCorner('bl')
 if(process.env.SHOTS)await p.screenshot({path:path.join(os.tmpdir(),'27-drag.png')})
 console.log('Four corners, tap vs drag, rotation and chat overlay OK')
 await p.tap('#togglePeople');await p.waitForSelector('#personList');await back('#people',true)
 await back('#chat')
 await p.tap('#foldChat');await back('#chat')
 await back('#leavePrompt')
 await back('#leavePrompt',true)
 assert(await p.isVisible('#cam.on'))
 await back('#leavePrompt');await p.tap('#confirmLeave');await p.waitForSelector('#call',{state:'hidden'});await p.waitForSelector('#callFriend')
 await back('#inbox');await back('#lobby')
 assert.equal(await p.evaluate(()=>ws.readyState),1)
 await p.tap('#navInbox');await p.tap('#threadList button');await p.waitForSelector('#channel')
 await p.reload();await p.waitForSelector('#lobby');await sleep(260)
 await p.tap('#navSettings');await back('#settings',true)
 await back('#toast')
 assert((await p.innerText('#toast')).includes('خروج'))
 console.log('Reload and back to home OK')
 console.log('Back: members, fullscreen, folded chat, leave confirmation, restore DM OK')
 assert.deepEqual(errors,[])
 }catch(e){
  if(p)console.log(await p.evaluate(()=>({state:history.state,open:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),url:location.pathname,full:document.fullscreenElement?.tagName,focus:typeof focusCall!=='undefined'&&focusCall,room:!!document.querySelector('#channel:not([hidden]) #call:not([hidden])')})).catch(()=>null))
  throw e
 }finally{server.kill();await b?.close();db.close()}
}
main().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-3));process.exitCode=1})
