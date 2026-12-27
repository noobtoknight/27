const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
const clips=path.join(process.env.LOCALAPPDATA,'RelayPrivate')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-sounds-'))
process.env.LOCALAPPDATA=process.env.QA_27_DIR=dir
const {invite,auth,db}=require('./accounts.cjs')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const url='http://127.0.0.1:8976'
async function main(){
 const code=invite(1,'qa',2,'Darling',127),key='fake-profile-123'
 for(const name of ['alfa','bravo'])assert.equal(await auth({name,key,code,type:'register'}),name)
 for(const clip of ['ringtone.flac','message.mp3'])fs.copyFileSync(path.join(clips,clip),path.join(dir,'RelayPrivate',clip))
 db.prepare('INSERT INTO friends VALUES(?,?,?,1)').run('alfa','bravo','alfa')
 const server=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit'})
 let b
 const errors=[]
 try{
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break}catch{}await sleep(100)}
 for(const route of ['/ringtone','/message-tone'])assert.equal((await fetch(url+route)).status,401)
 b=await chromium.launch({channel:'msedge',args:['--no-proxy-server']})
 const shot=async(p,id)=>{
  await sleep(250)
  if(process.env.SHOTS)await p.screenshot({path:path.join(os.tmpdir(),'27-'+id+'.png')})
 }
 async function page(name,mobile){
  const q=await b.newPage(mobile?{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}:{viewport:{width:1300,height:840}})
  q.setDefaultTimeout(5000);q.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
  await q.addInitScript(()=>{
   window.sounds=[]
   const proto=AudioBufferSourceNode.prototype,start=proto.start
   proto.start=function(...args){
    sounds.push(this)
    return start.apply(this,args)
   }
  })
  await q.goto(url);await q.waitForSelector('#login')
  assert.equal(await q.innerText('#submit'),'Sign in')
  if(mobile)await shot(q,'enLogin')
  await q.fill('#name',name);await q.fill('#key',key);await q.click('#submit');await q.waitForSelector('#dash')
  assert.equal(await q.getAttribute('html','dir'),'ltr')
  return q
 }
 const a=await page('alfa'),c=await page('bravo',true)
 await c.tap('#navSettings');await shot(c,'enPrefs')
 await c.selectOption('#language','fa');await c.waitForSelector('html[lang=fa] #dash')
 await c.tap('#navSettings');assert.equal(await c.innerText('#prefsTitle'),'تنظیمات')
 await c.selectOption('#language','en');await c.waitForSelector('html[lang=en] #dash')
 await c.tap('#navRooms')
 await a.click('#dms button');await a.waitForSelector('#text');await shot(a,'enDM')
 let num=0
 const msg=async()=>{
  const text='Message '+(++num)
  await a.fill('#text',text);await a.press('#text','Enter')
  await a.getByText(text,{exact:true}).waitFor();await sleep(440)
 }
 const count=async()=>c.evaluate(()=>sounds.length)
 await msg()
 await c.waitForFunction(()=>sounds.length===1)
 assert.equal(await count(),1)
 assert(await c.evaluate(()=>!sounds[0].loop&&sounds[0].buffer.duration<.6))
 await c.tap('#navInbox');await c.tap('#threadList button');await c.waitForSelector('#text')
 await msg();assert.equal(await count(),1)
 await c.tap('#back');await c.tap('#navFriends');await c.tap('#contacts .avatar')
 await c.waitForSelector('#muteUser');assert.equal(await c.innerText('#muteUser'),'Mute')
 await shot(c,'mute')
 await c.tap('#muteUser');await c.waitForSelector('#muteUser[aria-pressed=true]')
 await c.reload();await c.waitForSelector('#dash');await c.tap('#navFriends')
 await msg();assert.equal(await count(),0)
 const quietCall=async()=>{
  await a.click('#callFriend');await c.waitForSelector('#ring');await sleep(450)
  assert.equal(await count(),0);assert(await c.isHidden('#enableSound'))
  await c.tap('#reject');await a.waitForSelector('#lobby');await a.click('#dms button')
 }
 await quietCall()
 await c.tap('#contacts .avatar');await c.waitForSelector('#muteUser[aria-pressed=true]')
 await c.tap('#muteUser');await c.waitForSelector('#muteUser[aria-pressed=false]')
 await c.tap('#profileView>.pfClose');await c.tap('#navSettings')
 await c.tap('#callSounds');await c.tap('#messageSounds');await sleep(180)
 await c.reload();await c.waitForSelector('#dash');await c.tap('#navSettings')
 for(const id of ['#callSounds','#messageSounds'])assert(!await c.isChecked(id))
 await c.tap('#prefsClose');await msg();assert.equal(await count(),0)
 await quietCall()
 await c.tap('#navSettings');await c.tap('#messageSounds');await c.tap('#callSounds');await c.tap('#prefsClose')
 await msg();assert.equal(await count(),1)
 console.log('English/Persian, MP3 message, active chat, mute/unmute, separate settings and persistence OK')
 await a.click('#callFriend');await c.waitForSelector('#ring');await shot(c,'enRing')
 await c.waitForFunction(()=>sounds[1]?.loop&&sounds[1].context.state==='running')
 const duration=await c.evaluate(()=>sounds[1].buffer.duration)
 assert(Math.abs(duration-3.69229)<.002)
 await sleep(3900)
 assert(await c.evaluate(()=>sounds[1].context.state==='running'))
 await c.waitForSelector('#ring',{state:'hidden',timeout:31000})
 await a.waitForSelector('#lobby')
 assert(await c.evaluate(()=>sounds[1].context.state==='suspended'))
 console.log('FLAC loop',duration,'s and no-answer timeout OK')
 assert.deepEqual(errors,[])
 }finally{server.kill();await b?.close();db.close()}
}
main().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-3));process.exitCode=1})
