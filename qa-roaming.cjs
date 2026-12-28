const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
process.env.LOCALAPPDATA=process.env.QA_27_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-roaming-'))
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
 await a.click('#initial');await a.click('#viewExtra .pfActions .primary');await a.waitForSelector('#pfDisplay');await a.click('#profileEdit .pfHead .pfClose')
 await a.click('#groupsBtn');await a.click('#createGroup');await modal(a,'Team')
 await a.click('#inviteMembers');const token=await a.innerText('#inviteToken');await a.click('#groupPanel .cancel')
 for(const [p,nav] of [[c,'#navGroups'],[d,'#groupsBtn']]){
  await p.click(nav);await p.click('#joinGroup');await p.fill('#groupCode',token);await p.click('#submitGroup');await p.waitForSelector('#channel.inGroup')
 }
 await a.click('#addText');await modal(a,'Archive',true);await say(a,'Saved message')
 await a.click('#addText');await modal(a,'Flash',false);await say(a,'Temporary note')
 await d.click('.topicLink[data-lifetime=temp]');await d.getByText('Temporary note').waitFor()
 await a.locator('.topicLink').first().click();await a.waitForSelector('.topicLink[data-lifetime=temp]')
 await d.click('#groupBack');await a.waitForSelector('.topicLink[data-lifetime=temp]',{state:'detached'})
 assert(!db.prepare("SELECT 1 FROM messages WHERE body='Temporary note'").get())
 await a.click('#addVoice');await a.fill('#groupTitle','Studio');await a.check('#roomLifetime input[value=saved]');await shot(a,'createVoice');await a.click('#submitGroup')
 await a.waitForSelector('#call');await c.tap('#menu');await c.tap('.voiceLink');await c.waitForSelector('#call')
 await a.waitForFunction(()=>document.querySelectorAll('.voiceRoster .person').length===2&&document.querySelectorAll('.channelRoster .person').length===3)
 await c.tap('#togglePeople');await shot(c,'rosterMobile');await c.tap('#togglePeople')
 for(const p of [a,c]){
  await p.click('#mic');await p.waitForSelector('#mic.on');await p.click('#cam');await p.waitForSelector('#cam.on')
  await p.evaluate(()=>{window.original=[room.id,local.audio,local.video,[...peers.values()][0]]})
 }
 const traffic=p=>p.evaluate(async()=>{
  const [id,mic,cam,pc]=window.original
  if(room.id!==id||mic!==local.audio||cam!==local.video||pc!==[...peers.values()][0]||pc.connectionState!=='connected')throw Error('Peer or track replaced')
  const remote=[...document.querySelectorAll('#tiles video')].find(v=>!v.muted)
  if(!remote||remote.paused||!remote.srcObject.getAudioTracks().some(t=>t.enabled&&!t.muted&&t.readyState==='live'))throw Error('Remote audio not playing')
  const rows=[...await pc.getStats()].map(e=>e[1]).filter(x=>x.type==='inbound-rtp')
  return ['audio','video'].map(k=>rows.find(x=>x.kind===k)?.bytesReceived||0)
 })
 await a.waitForFunction(()=>[...document.querySelectorAll('video')].some(v=>!v.muted&&v.videoWidth>0))
 await c.waitForFunction(()=>[...document.querySelectorAll('video')].some(v=>!v.muted&&v.videoWidth>0))
 await a.click('#groupInbox');await a.locator('#threadList button').filter({hasText:'charlie'}).click()
 await a.waitForSelector('#callIsland #mic.on');await a.waitForFunction(()=>dmName==='charlie')
 await c.tap('#menu');await c.tap('#groupInbox');await c.tap('#threadList button');await c.waitForSelector('#voiceDock #cam.on')
 await shot(c,'dockMobile');await shot(a,'dockDesktop')
 await d.click('#dms [data-friend=alfa]');await say(a,'For Charlie only');await d.getByText('For Charlie only').waitFor()
 assert.equal(await c.getByText('For Charlie only').count(),0)
 const before=await Promise.all([traffic(a),traffic(c)])
 await sleep(1350)
 const after=await Promise.all([traffic(a),traffic(c)])
 console.log('Background inbound audio/video bytes',before,after)
 for(let i=0;i<2;i++)for(let j=0;j<2;j++)assert(after[i][j]>before[i][j])
 await a.click('#groupsBtn');await a.click('#createGroup');await modal(a,'Second')
 await a.waitForSelector('#voiceDock');await say(a,'In second channel')
 await c.tap('#resumeVoice');await c.waitForSelector('#call #cam.on')
 await a.click('#resumeVoice');await a.waitForSelector('#callIsland #mic.on')
 await traffic(a);await traffic(c)
 assert.equal(await a.getByText('In second channel').count(),0)
 assert.equal(await a.getByText('For Charlie only').count(),0)
 await c.goBack();await c.waitForSelector('#voiceDock')
 assert(await c.isHidden('#leavePrompt'));await c.tap('#resumeVoice');await c.waitForSelector('#call #cam.on')
 await traffic(c)
 await a.click('#groupInbox');await a.click('#dms [data-friend=charlie]');await a.getByText('For Charlie only').waitFor()
 await a.click('#callIsland #leave');await a.waitForSelector('#voiceDock',{state:'hidden'})
 await say(a,'Still here');await d.getByText('Still here').waitFor()
 await c.tap('#leave');await c.waitForSelector('#call',{state:'hidden'})
 assert.equal(db.prepare('SELECT count(*) n FROM channel_voice').get().n,1)
 // Navigate away from an active private call, then a standalone room.
 await a.click('#dms [data-friend=bravo]');await a.waitForFunction(()=>dmName==='bravo')
 await a.click('#callFriend');await c.tap('#accept');await a.waitForSelector('#tiles .tile:nth-child(2)')
 await a.click('#dms [data-friend=charlie]');await a.waitForSelector('#voiceDock')
 await say(a,'Private routing');await d.getByText('Private routing').waitFor()
 assert.equal(await c.getByText('Private routing').count(),0)
 await a.click('#resumeVoice');await a.waitForSelector('#call');assert(await a.evaluate(()=>dmName==='bravo'))
 await a.click('#leave');await a.waitForSelector('#lobby')
 await a.click('#new');await a.fill('#roomName','Outside');await a.click('#create button.primary');await a.waitForSelector('#call')
 await say(a,'Standalone chat');await a.click('#friendsBtn');await a.click('#resumeVoice');await a.getByText('Standalone chat').waitFor()
 await a.click('#leave');await a.waitForSelector('#lobby')
 await b.close();b=null
 const stopped=new Promise(resolve=>server.once('exit',resolve));server.kill();await stopped
 await start();b=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
 const e=await page('alfa')
 await e.locator('#groupRail [title=Team]').click();await e.waitForSelector('.voiceLink[data-lifetime=saved]')
 await e.locator('.topicLink').last().click();await e.getByText('Saved message').waitFor()
 await e.click('.voiceLink');await e.waitForSelector('#call');await e.click('#leave')
 await e.waitForSelector('#call',{state:'hidden'});await e.click('#groupManage');await e.click('[data-section=chats]')
 await e.click('.memberRow button');await e.waitForSelector('.voiceLink',{state:'detached'})
 assert.equal(db.prepare('SELECT count(*) n FROM channel_voice').get().n,0)
 assert.deepEqual(errors,[])
 console.log('Profile settings, split participants, temporary cleanup, persistent chats and voice across restart, background DM isolation, return and leave OK')
 }finally{await b?.close();server?.kill();db.close()}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1})
