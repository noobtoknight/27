const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
process.env.LOCALAPPDATA=process.env.QA_27_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-history-'))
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
 const shot=async(p,id)=>{
  await sleep(220)
  if(process.env.SHOTS)await p.screenshot({path:path.join(os.tmpdir(),'27-'+id+'.png')})
 }
 async function page(name){
  const q=await b.newPage({viewport:{width:1366,height:840}})
  q.setDefaultTimeout(7500);q.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
  q.on('dialog',d=>d.accept())
  await q.goto(url);await q.fill('#name',name);await q.fill('#key',key);await q.click('#submit');await q.waitForSelector('#dash')
  return q
 }
 const modal=async(p,title,saved)=>{
  await p.fill('#groupTitle',title)
  if(saved!=null)await p.check('#roomLifetime input[value='+(saved?'saved':'temp')+']')
  await p.click('#submitGroup');await p.waitForSelector('#groupForm',{state:'hidden'})
 }
 try{
 await start()
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 const a=await page('alfa')
 const cdp=await a.context().newCDPSession(a)
 const side=async(button,selector)=>{
  for(const type of ['mousePressed','mouseReleased']){
   await cdp.send('Input.dispatchMouseEvent',{type,button,x:510,y:71,buttons:type==='mouseReleased'?0:button==='back'?8:16,clickCount:1})
  }
  await a.waitForSelector(selector)
  assert.equal(a.url(),url+'/')
  assert(await a.evaluate(()=>ws.readyState===1))
 }
 const back=selector=>side('back',selector),forward=selector=>side('forward',selector)
 assert(await a.isHidden('#profileSettings'))
 await shot(a,'noGear')
 await a.click('#settingsOpen');await back('body:not(:has(#settings[open])) #lobby')
 await a.waitForFunction(()=>history.state.step===0)
 await a.click('#friendsBtn');await a.click('#deskInbox')
 await a.click('#threadList button[data-friend=bravo]');await a.waitForFunction(()=>dmName==='bravo')
 await a.click('#dms button[data-friend=charlie]');await a.waitForFunction(()=>dmName==='charlie')
 await back('#dms .active[data-friend=bravo]')
 await back('#inbox');await back('#social');await back('#lobby')
 await forward('#social');await forward('#inbox')
 await forward('#dms .active[data-friend=bravo]');await forward('#dms .active[data-friend=charlie]')
 await a.evaluate(()=>{
  const original=ws.onmessage
  ws.onmessage=e=>setTimeout(()=>original(e),160)
 })
 await back('#dash');await a.waitForFunction(()=>history.state.step===3)
 await back('#inbox')
 await forward('#dash');await a.waitForFunction(()=>history.state.step===3)
 await forward('#dms .active[data-friend=charlie]')
 await a.click('#settingsOpen')
 await back('body:not(:has(#settings[open])) #dms .active[data-friend=charlie]')
 await a.waitForFunction(()=>history.state.step===4)
 await back('#dms .active[data-friend=bravo]')
 await a.click('#groupsBtn')
 await a.click('#createGroup');await modal(a,'Team')
 await a.waitForSelector('.topicLink.active')
 const initial=await a.textContent('.topicLink.active')
 await a.click('#addText');await modal(a,'Archive',true)
 await a.waitForSelector('.topicLink.active:has-text("Archive")')
 await back('.topicLink.active:has-text("'+initial+'")')
 await forward('.topicLink.active:has-text("Archive")')
 await a.click('#addVoice');await modal(a,'Studio',true);await a.waitForSelector('#call')
 await a.click('#mic');await a.waitForSelector('#mic.on')
 await a.evaluate(()=>window.activeTrack=local.audio)
 await a.click('#groupInbox');await a.click('#threadList button[data-friend=bravo]')
 // Traverse before the delayed DM arrives. The stale response must not reopen it.
 await back('#callIsland #mic.on')
 await forward('#inbox')
 await a.click('#threadList button[data-friend=bravo]');await a.waitForSelector('#dms .active[data-friend=bravo]');await a.waitForSelector('#callIsland #mic.on')
 await back('#inbox');await back('#callIsland #mic.on')
 assert.match(await a.textContent('.topicLink.active'),/Archive/)
 await forward('#inbox');await forward('#dms .active[data-friend=bravo]')
 await a.waitForSelector('#callIsland #mic.on')
 assert(await a.evaluate(()=>local.audio===window.activeTrack&&local.audio.readyState==='live'&&dmName==='bravo'))
 const entries=await a.evaluate(()=>history.state)
 assert.deepEqual(Object.keys(entries).sort(),['session27','step'])
 await a.click('#leave');await a.waitForSelector('#voiceDock',{state:'hidden'})
 await a.click('#home');await a.click('#new');await a.fill('#roomName','Solo');await a.click('#create button.primary');await a.waitForSelector('#call')
 await a.click('#friendsBtn');await a.waitForSelector('#voiceDock')
 await back('#call');await forward('#social')
 await a.click('#leave');await a.waitForSelector('#voiceDock',{state:'hidden'})
 await back('#lobby')
 assert.equal(await a.evaluate(()=>!!room),false)
 assert.deepEqual(errors,[])
 console.log('Mouse 4/5: desktop tabs, DMs, settings, topics, active microphone continuity and expired rooms OK')
 }finally{server?.kill();await b?.close();db.close()}
}
main().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-3));process.exitCode=1})
