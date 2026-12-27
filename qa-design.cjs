const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
process.env.LOCALAPPDATA=process.env.QA_27_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-design-'))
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
 async function page(name,mobile=false){
  const q=await b.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1366,height:840}})
  q.setDefaultTimeout(7500);q.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
  q.on('dialog',d=>d.accept())
  await q.goto(url);await q.fill('#name',name);await q.fill('#key',key);await q.click('#submit');await q.waitForSelector('#dash')
  return q
 }
 const say=async(p,text)=>{await sleep(400);await p.fill('#text',text);await p.click('#sendMsg');await p.locator('#messages').getByText(text,{exact:true}).waitFor()}
 const modal=async(p,title,saved)=>{
  await p.fill('#groupTitle',title)
  if(saved!=null)await p.check('#roomLifetime input[value='+(saved?'saved':'temp')+']')
  await p.click('#submitGroup');await p.waitForSelector('#groupForm',{state:'hidden'})
 }
 try{
 await start()
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 const a=await page('alfa'),c=await page('bravo',true),d=await page('charlie')
 await shot(a,'redesignDesktop')
 await a.click('#friendsBtn');await shot(a,'newFriends');await a.click('#home')
 await c.tap('#navSettings');await c.tap('#openDevices');await shot(c,'devicePhone');await c.tap('#devices .cancel');await c.tap('#prefsClose')
 await a.click('#settingsOpen');await a.click('#openDevices')
 await a.click('#testMic');await a.waitForFunction(()=>parseFloat($('level').style.width)>0)
 await a.click('#testVideo');await a.waitForFunction(()=>$('testPreview').videoWidth>0)
 await shot(a,'newDevices')
 await a.evaluate(()=>window.testTrack=$('testPreview').srcObject.getVideoTracks()[0])
 await a.click('#testSpeaker');await a.waitForFunction(()=>testTrack.readyState==='ended')
 await a.check('#ptt');await a.click('#devices .cancel');await a.waitForSelector('#devices',{state:'hidden'})
 await a.click('#prefsClose')
 assert(await a.isHidden('#profileSettings'))
 await a.click('#initial');await a.click('#viewExtra .pfActions .primary')
 const coords=[]
 for(const tab of await a.locator('#pfTabs button').all()){
  await tab.click();await sleep(180);coords.push((await a.locator('#pfTabs').boundingBox()).y)
 }
 assert(Math.max(...coords)-Math.min(...coords)<1)
 await a.click('#profileEdit .pfHead .pfClose')
 await a.click('#groupsBtn');await a.click('#createGroup');await modal(a,'Cat Club')
 await a.waitForSelector('#channel.inGroup')
 await say(a,'سلام دوستان');await say(a,'test alignment');await say(a,'امشب ۲۷ ساعت 8');await say(a,'🌙')
 await a.click('.channelRoster h4 button');assert(!await a.isVisible('.channelRoster .person'))
 await a.click('.channelRoster h4 button');await a.waitForSelector('.channelRoster .person')
 await shot(a,'newChannel')
 await a.click('#inviteMembers');const token=await a.innerText('#inviteToken');await a.click('#groupPanel .cancel')
 await d.evaluate(token=>location.hash='#join/'+token,token)
 await d.waitForSelector('#groupCode');assert.equal(await d.inputValue('#groupCode'),token);await d.click('#groupForm .cancel')
 async function align(q){
  const delta=await q.evaluate(()=>{
   const edge=document.dir==='rtl'?'right':'left'
   return [...document.querySelectorAll('#messages .bubble p,#messages .bubble:not(.continuation) b')].map(e=>e.getBoundingClientRect()[edge])
  })
  console.log('message positions',delta)
  assert(delta.length>=3&&Math.max(...delta)-Math.min(...delta)<1)
 }
 async function sizes(){
  for(const width of [320,390,768,1366,1920]){
   await a.setViewportSize({width,height:840});await sleep(180);await align(a)
  }
  await a.setViewportSize({width:1366,height:840})
 }
 await sizes()
 await a.click('#home');await a.waitForSelector('#lobby')
 async function search(p,value){
  await p.keyboard.press('Control+k');await p.fill('#searchHandle',value)
 }
 await search(a,'دوستان');await a.click('#searchHits button[data-kind=messages]');await a.waitForSelector('#messages .found')
 await a.click('#home')
 for(const [p,title] of [[c,'Game night'],[d,'Design studio']]){
  await p.click('#new');await p.fill('#roomName',title)

  await p.click('#create button.primary');await p.waitForSelector('#call')
 }
 await a.waitForFunction(()=>$('rooms').children.length===2);await shot(a,'newRooms')
 await a.setViewportSize({width:390,height:844});await shot(a,'newRoomsMobile')
 await a.setViewportSize({width:1366,height:840})
 await search(a,'Design');await a.press('#searchHandle','Enter')
 await a.waitForSelector('#searchHits button:focus')
 assert(await a.isHidden('#call'))
 db.prepare("UPDATE profiles SET data=json_set(data,'$.presence','invisible') WHERE name=?").run('alfa')
 await a.click('#searchHits [data-kind=rooms]')
 await a.waitForSelector('#call')
 await c.evaluate(()=>send('home'))
 await c.waitForFunction(()=>me.rooms.find(r=>r.title==='Design studio')?.count===2)
 assert.deepEqual(await c.evaluate(()=>me.rooms.find(r=>r.title==='Design studio').faces),['charlie'])
 await a.click('#leave');await a.waitForSelector('#lobby')
 for(const p of [c,d]){await p.click('#leave');await p.waitForSelector('#lobby')}
 await a.click('#dms [data-friend=bravo]');await say(a,'private test phrase')
 await a.click('#deskInbox');await a.waitForSelector('#inbox');await shot(a,'newInbox');const face=await a.locator('#threadList .avatar').first().boundingBox();assert.equal(face.width,face.height)
 await search(d,'private test phrase');await d.waitForSelector('#searchEmpty')
 await d.keyboard.press('Escape')
 await search(a,'private test phrase');await a.waitForSelector('#searchHits [data-kind=messages]');await shot(a,'newSearch')
 await a.click('#searchHits button');await a.waitForSelector('#messages .found')
 await a.click('#callFriend');await c.tap('#accept');await a.waitForSelector('#cam.on')
 await a.click('#mic');await a.waitForFunction(()=>local.audio&&!local.audio.enabled)
 await a.hover('#talk');await a.mouse.down();assert(await a.evaluate(()=>local.audio.enabled))
 await a.mouse.up();assert(!await a.evaluate(()=>local.audio.enabled))
 await a.click('#mic');await a.waitForFunction(()=>!local.audio&&$('talk').hidden)
 await a.evaluate(()=>navigator.mediaDevices.getDisplayMedia=()=>navigator.mediaDevices.getUserMedia({video:true}))
 await a.click('#screenShare');await a.waitForSelector('#screenShare.on')
 assert(await a.isDisabled('#cam'))
 await a.click('#screenShare');await a.waitForFunction(()=>!local.video&&!$('cam').disabled)
 await a.click('#leave');await a.waitForSelector('#lobby')
 await a.evaluate(()=>localStorage.setItem('27-language','fa'));await a.reload();await a.waitForSelector('#dash')
 await a.click('#groupRail button');await a.waitForSelector('#messages .continuation')
 await sizes();await a.setViewportSize({width:390,height:844});await sleep(300);await align(a)
 await shot(a,'newChannelFA')
 assert.deepEqual(errors,[])
 console.log('Desktop and phone redesign, bilingual alignment, profiles, search scope, room search, video dial, local device tests, simulated screen share and push-to-talk OK')
 }finally{await b?.close();server?.kill();db.close()}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1})
