const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
process.env.LOCALAPPDATA=process.env.QA_27_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-switch-'))
const {invite,auth,db}=require('./accounts.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const url='http://127.0.0.1:8976'
async function main(){
 const code=invite(1,'qa',3,'Member'),key='fake-profile-123'
 for(const name of ['alfa','bravo','charlie'])assert.equal(await auth({name,key,code,type:'register'}),name)
 db.exec("INSERT INTO friends VALUES('alfa','bravo','alfa',1),('alfa','charlie','alfa',1)")
 let server,b
 async function start(){
  server=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit'})
  for(let i=0;i<60;i++){try{if((await fetch(url)).ok)return}catch{}await sleep(100)}
  throw Error('server startup')
 }
 const errors=[]
 async function page(name,mobile=false){
  const q=await b.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1366,height:840}})
  q.setDefaultTimeout(7500);q.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
  q.on('dialog',d=>d.accept())
  await q.goto(url);await q.fill('#name',name);await q.fill('#key',key);await q.click('#submit');await q.waitForSelector('#dash')
  return q
 }
 const say=async(p,text)=>{await sleep(400);await p.fill('#text',text);await p.click('#sendMsg');await p.getByText(text,{exact:true}).waitFor()}
 const modal=async(p,title,saved)=>{
  await p.fill('#groupTitle',title)
  if(saved!=null)await p.check('#roomLifetime input[value='+(saved?'saved':'temp')+']')
  await p.click('#submitGroup');await p.waitForSelector('#groupForm',{state:'hidden'})
 }
 try{
 await start()
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 const a=await page('alfa'),c=await page('bravo',true),d=await page('charlie')
 const dismiss=async(p,id,touch=false)=>{
  await p.waitForSelector(id)
  await sleep(220)
  const rect=await p.locator(id).boundingBox()
  assert(rect.y>4,id+' needs a visible backdrop')
  if(touch)await p.touchscreen.tap(22,4)
  else await p.mouse.click(22,4)
  await p.waitForSelector(id,{state:'hidden'})
 }
 // Dismiss only the top dialog and never activate the page underneath.
 await a.click('#settingsOpen');await a.click('#editMe');await a.waitForSelector('#profileEdit')
 await a.fill('#pfDisplay','Draft');await a.click('#editTitle')
 assert(await a.isVisible('#profileEdit'))
 const origin=await a.locator('#editTitle').boundingBox()
 await a.mouse.move(origin.x+10,origin.y+8);await a.mouse.down();await a.mouse.move(22,4);await a.mouse.up()
 assert(await a.isVisible('#profileEdit'))
 await dismiss(a,'#profileEdit');assert(await a.isVisible('#settings'));await dismiss(a,'#settings')
 await a.click('#myProfile');await a.click('#viewExtra .pfActions .primary');await a.waitForSelector('#profileEdit');assert.notEqual(await a.inputValue('#pfDisplay'),'Draft');await dismiss(a,'#profileEdit')
 for(const [button,id] of [['#new','#make'],['#join','#find'],['#findUser','#profileFind']]){
  await a.click(button);await dismiss(a,id)
 }
 await c.tap('#navSettings');await c.tap('#editMe');await dismiss(c,'#profileEdit',true);assert(await c.isVisible('#settings'))
 await dismiss(c,'#settings',true)
 await a.click('#groupsBtn');await a.click('#createGroup');await dismiss(a,'#groupForm')
 await a.click('#createGroup');await modal(a,'Team');await a.click('#inviteMembers')
 const token=await a.innerText('#inviteToken');await dismiss(a,'#groupPanel')
 for(const [p,nav] of [[c,'#navGroups'],[d,'#groupsBtn']]){
  await p.click(nav);await p.click('#joinGroup');await p.fill('#groupCode',token);await p.click('#submitGroup');await p.waitForSelector('#channel.inGroup')
 }
 console.log('Edit, nested settings, draft, drag, tap, search, room and channel backdrop dismissal OK')
 await a.click('#addVoice');await modal(a,'Garden',true);await a.waitForSelector('#call')
 await c.tap('#menu');await c.tap('.voiceLink');await c.waitForSelector('#tiles .tile:nth-child(2)')
 await d.click('#addVoice');await d.fill('#groupCap','2');await modal(d,'Loft',false)
 await a.click('#mic');await a.waitForSelector('#mic.on');await a.click('#cam');await a.waitForSelector('#cam.on')
 await a.evaluate(()=>window.beforeSwitch={mic:local.audio,cam:local.video,oldPeer:peers.get('bravo')})
 await say(a,'Stay here');await a.fill('#text','Unsent')
 await a.locator('.voiceLink').filter({hasText:'Loft'}).click()
 await a.waitForFunction(()=>room?.title==='Loft'&&peers.has('charlie'))
 await c.waitForFunction(()=>people.length===1)
 assert(await a.evaluate(()=>beforeSwitch.mic===local.audio&&local.audio.readyState==='live'&&beforeSwitch.cam.readyState==='ended'&&!local.video&&beforeSwitch.oldPeer.connectionState==='closed'))
 assert.equal(await a.inputValue('#text'),'Unsent')
 await d.waitForFunction(()=>people.some(p=>p.name==='alfa'&&p.audio&&!p.video))
 await d.waitForFunction(async()=>[...await peers.get('alfa').getStats()].some(([,x])=>x.type==='inbound-rtp'&&x.kind==='audio'&&x.bytesReceived>0))
 await c.tap('#menu');await c.waitForSelector('.voiceLink:disabled[data-lifetime=temp]')
 await c.evaluate(()=>send('groupVoice',{gid:room.gid,switchFrom:room.id,id:document.querySelector('.voiceMember[data-voice=charlie]').dataset.call}))
 await c.waitForFunction(()=>$('toast').textContent===tr('ظرفیت اتاق تکمیل است.'))
 assert.equal(await c.evaluate(()=>room.title),'Garden')
 await d.click('#leave')
 await c.locator('.voiceLink').filter({hasText:'Loft'}).tap()
 await c.waitForFunction(()=>room?.title==='Loft'&&peers.has('alfa'))
 assert(await c.evaluate(()=>!local.audio&&!local.video))
 await a.click('#mic');await a.waitForSelector('#mic:not(.on)')
 await a.locator('.voiceLink').filter({hasText:'Garden'}).click()
 await a.waitForFunction(()=>room.title==='Garden')
 assert(await a.evaluate(()=>!local.audio))
 await c.tap('#menu');await c.locator('.voiceLink').filter({hasText:'Garden'}).tap()
 await c.waitForFunction(()=>room.title==='Garden'&&people.length===2)
 await a.waitForSelector('.voiceLink[data-lifetime=temp]',{state:'detached'})
 console.log('One-click switching, old peer shutdown, live audio transfer, camera off, mute, full destination and empty temporary cleanup OK')
 await d.click('#logoHome');await d.click('#new');await d.fill('#roomName','Locked');await d.fill('#pass','testsecret');await d.click('#create button.primary')
 await d.waitForSelector('#call');const id=await d.evaluate(()=>room.id)
 await a.click('#logoHome');await a.click('#join');await a.fill('#roomId',id);await a.fill('#roomKey','bad');await a.click('#enter button.primary')
 await a.waitForFunction(()=>$('toast').textContent===tr('رمز اتاق درست نیست.'))
 assert(await a.evaluate(()=>room.title==='Garden'&&peers.has('bravo')))
 await a.fill('#roomKey','testsecret');await a.click('#enter button.primary')
 await a.waitForFunction(()=>room?.title==='Locked'&&peers.has('charlie'))
 await a.click('#groupRail button');await a.click('.voiceLink');await a.waitForFunction(()=>room?.title==='Garden'&&peers.has('bravo'))
 await d.waitForFunction(()=>people.length===1)
 await a.click('#addVoice');await modal(a,'New room',false);await a.waitForFunction(()=>room?.title==='New room')
 await a.click('#leave');await a.waitForSelector('#call',{state:'hidden'})
 assert.deepEqual(errors,[])
 console.log('Wrong password keeps call, channel to standalone, reverse transfer and create-while-connected OK')
 }finally{await b?.close();server?.kill();db.close()}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1})
