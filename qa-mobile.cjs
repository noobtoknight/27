const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-mobile-'))
const proc=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit',env:{...process.env,QA_27_DIR:dir}})
const url='http://127.0.0.1:8976'
;(async()=>{
 let b
 try{
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 const errors=[]
 const pg=async(route='')=>{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1})
 p.setDefaultTimeout(5000);p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('27-language','fa'))
  await p.goto(url+route);return p}
 async function shot(p,label,targets=[]){
 await p.evaluate(()=>document.fonts.ready)
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const bad=await p.evaluate(targets=>{
 const clipped=[...document.querySelectorAll('body,#dash,#lobby,#channel,#inbox,#primary,#chat,#chatForm,#controls,#adminBody,#settings,#privacy,#panel,#tabs,#mobileNav')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||'body')
 for(const t of targets){
 const e=document.querySelector(t),r=e.getBoundingClientRect()
 if(!r.width||r.left< -2||r.right>innerWidth+2||r.bottom>innerHeight+2||r.top< -2||!e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))clipped.push(t)
 }
 return clipped
 },targets)
 if(process.env.SHOTS)await p.screenshot({path:path.join(os.tmpdir(),'m27-'+label+'.png')})
 if(bad.length)errors.push([label,bad])
 }
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 const a=await pg(),adm=await pg('/27-admin')
 const k=fs.readFileSync(path.join(dir,'RelayPrivate','27-admin.txt'),'utf8').trim().split('Password: ')[1]
 await shot(a,'login');await a.tap('#loginPrivacy');await a.waitForSelector('#privacy');await a.tap('#prefsClose')
 await adm.fill('#loginName','admin27');await adm.fill('#token',k);await adm.tap('#auth button');await adm.waitForSelector('#panel')
 await adm.tap('#showIssue');await adm.selectOption('#defaults select','Darling');await adm.tap('#issue button');await adm.waitForSelector('#result')
 const code=await adm.innerText('#code')
 await adm.tap('[data-tab=users]');await shot(adm,'admin')
 await a.tap('#mode');await shot(a,'register');await a.fill('#name','parisa');await a.fill('#key','test-pass-12345');await a.fill('#code',code);await a.tap('#submit');await a.waitForSelector('#codeLabel',{state:'hidden'})
 await a.tap('#submit');await a.waitForSelector('#dash')
 await shot(a,'home',['#navRooms','#navSettings','#join','#new'])
 await a.tap('#navSettings');await a.tap('#lite');await shot(a,'settings')
 await a.tap('#privacyOpen');await shot(a,'privacy',['#prefsBack','#prefsClose'])
 await a.tap('#clearRecent');await a.tap('#prefsBack');await a.tap('#prefsClose')
 await a.tap('#navFriends');await a.fill('#friend','admin27');await a.tap('#request button')
 const c=await pg();await c.fill('#name','admin27');await c.fill('#key',k);await c.tap('#submit');await c.waitForSelector('#dash')
 await c.reload();await c.waitForSelector('#dash')
 await c.tap('#navFriends');await c.getByText('پذیرش',{exact:true}).tap()
 await a.tap('#navInbox');await a.waitForSelector('#threadList button');await a.tap('#threadList button')
 await c.tap('#navInbox');await c.tap('#threadList button')
 assert.equal(await a.locator('#policy').count(),0)
 await a.fill('#text','سلام!');await a.tap('#emojiBtn');await a.tap('#choices button:first-child');await a.tap('#sendMsg')
 await c.waitForSelector('#messages .emoji',{state:'visible'})
 await shot(c,'dm')
 assert(await c.isVisible('#channel'))
 await a.tap('#voiceFriend');await c.tap('#accept');await a.waitForSelector('#tiles .tile:nth-child(2)')
 await a.tap('#cam');await a.waitForSelector('#cam.on')
 const video=await a.evaluate(()=>local.video.getSettings())
 console.log('low data camera',video.width,video.height,video.frameRate)
 assert(video.frameRate<=12)
 for(const [width,height] of [[320,568],[568,320],[667,375],[360,740],[390,844],[430,932],[768,1024],[844,390],[390,360],[320,320]]){
  await a.setViewportSize({width,height})
  await shot(a,'call'+width+'x'+height,['#leave','#mic','#cam','#text','#sendMsg'])
  if(height>500||width>=520)assert(await a.isVisible('#tiles'))
  const ping=await a.locator('#latency').boundingBox()
  if(ping)assert(ping.y+ping.height<=(await a.locator('#controls').boundingBox()).y,'Ping overlaps controls at '+width+'x'+height)
 }
 await a.setViewportSize({width:390,height:844})
 await a.tap('#leave');await a.waitForSelector('#lobby')
 await a.tap('#new');await a.fill('#roomName','یک اتاق با نام خیلی طولانی برای تست گفتگو در ۲۷');await a.tap('#create button.primary');await a.waitForSelector('#call')
 await c.waitForSelector('#lobby');await c.tap('#rooms button');await c.tap('#rec');await a.waitForSelector('#yes')
 await a.setViewportSize({width:320,height:568});await shot(a,'consent',['#yes','#no','#leave','#text'])
 await a.tap('#no');await c.waitForSelector('#consent',{state:'hidden'})
 await c.tap('#rec');await a.tap('#yes');await a.waitForSelector('#consent.recording');await shot(a,'active',['#no','#leave','#text']);await a.tap('#no');await c.waitForSelector('#consent',{state:'hidden'})
 await a.tap('#leave');await c.tap('#leave')
 await c.tap('#navSettings');await c.tap('#prefsAdmin');await c.frameLocator('#panelFrame').locator('#panel').waitFor()
 await shot(c,'sso');await c.tap('#panelClose')
 await shot(a,'small',['#navSettings','#navRooms','#new'])
 await a.tap('#navSettings');await a.tap('#prefsLogout');await a.waitForSelector('#login');await a.reload();await a.waitForSelector('#login')
 assert.deepEqual(errors,[])
 console.log('mobile UI OK')
 }finally{proc.kill();await b?.close()}
})().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(-2));process.exitCode=1})
