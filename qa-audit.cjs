const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict')
const root=process.cwd(),out=path.join(os.tmpdir(),'QA27-after','shots'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'qa27-walk-'))
fs.mkdirSync(out,{recursive:true})
process.env.LOCALAPPDATA=process.env.QA_27_DIR=dir
const {chromium}=require(process.env.TEMP+'/RelayQA/node_modules/playwright-core')
const {invite,auth,db}=require(root+'/accounts.cjs')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const url='http://127.0.0.1:8976'
const names=['nika','sara','arvin','raya','saman','tara','pouya']
const paint=['#7058c7','#168873','#126299','#a9446c','#895931','#237e96','#ae5a26']
const key=require('crypto').randomBytes(16).toString('hex')
const run=(q,...params)=>db.prepare(q).run(...params)
let server,b,metrics=[],errors=[]
async function login(name,isMobile=false,admin=false){
 const p=await b.newPage({viewport:isMobile?{width:390,height:844}:{width:1440,height:900},isMobile,hasTouch:isMobile,deviceScaleFactor:1})
 p.on('pageerror',e=>{errors.push(e.message);console.log('Page error',e.message)})
 p.setDefaultTimeout(6400)
 if(isMobile)await p.addInitScript(()=>{if(!localStorage.getItem('27-language'))localStorage.setItem('27-language','fa')})
 await p.goto(url+(admin?'/27-admin':''))
 await p.locator(admin?'#auth':'#login').waitFor()
 if(admin){
  const k=fs.readFileSync(path.join(dir,'RelayPrivate','27-admin.txt'),'utf8').trim().split('Password: ')[1].trim()
  await p.fill('#loginName','admin27');await p.fill('#token',k);await p.click('#auth button.accent');await p.waitForSelector('#panel');await p.click('[data-tab=users]');await p.waitForSelector('#list .row')
 }else{
  await p.fill('#name',name);await p.fill('#key',key);await p.click('#submit');await p.waitForSelector('#dash')
 }
 return p
}
async function shot(p,n,sel){
 await p.waitForSelector(sel);await p.evaluate(()=>document.fonts.ready);await wait(430)
 const size=p.viewportSize(),file=n+(size.width<600?'-mobile':'-desktop')+'.png'
 let m=await p.evaluate(()=>{
  const visible=e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0
  const root=document.querySelector('dialog[open]:last-of-type')||document.querySelector('dialog[open]')||document.body
  const targets=[...root.querySelectorAll('button,[role=button],input,select')].filter(visible).map(e=>{const r=e.getBoundingClientRect();return [e.id||e.innerText.slice(0,20)||e.className,Math.round(r.width),Math.round(r.height),e.getAttribute('aria-label')||e.title||e.innerText.slice(0,28)]})
  const icons=[]
  for(const svg of root.querySelectorAll('svg.ico, button > svg.emoji')){
   if(!visible(svg))continue
   const q=svg.getBoundingClientRect(),b=svg.parentNode,s=getComputedStyle(b)
   const glyph=svg.querySelector('use')?.getAttribute('href')?.split('#')[1]
   const box=svg.getBBox()
   const center=new DOMPoint(box.x+box.width/2,box.y+box.height/2).matrixTransform(svg.getScreenCTM())
   const inkX=center.x-q.x-q.width/2,inkY=center.y-q.y-q.height/2
   // Tile swap is a full-video hit target. Its glyph belongs in its corner disc.
   const standalone=!b.matches('button')||b.matches('.swapView')||getComputedStyle(svg).position==='absolute'
   const r=standalone?q:b.getBoundingClientRect()
   const label=!standalone&&Array.from(b.childNodes).some(el=>el!==svg&&(el.nodeType===3?parseFloat(s.fontSize)>0&&el.textContent.trim():el.nodeType===1&&visible(el)&&getComputedStyle(el).position!=='absolute'))
   const type=standalone?'glyph':!label?'solo':s.flexDirection.startsWith('column')?'column':'row'
   const dx=type==='row'?0:q.x+q.width/2-r.x-r.width/2,dy=type==='column'?0:q.y+q.height/2-r.y-r.height/2
   const inset=type==='solo'?+((Math.min(r.width-box.width,r.height-box.height))/2).toFixed(2):null
   icons.push({inset,id:b.id||glyph,glyph,type,dx:+dx.toFixed(2),dy:+dy.toFixed(2),inkX:+inkX.toFixed(2),inkY:+inkY.toFixed(2),emoji:svg.classList.contains('emoji')})
  }
  const initials=[...root.querySelectorAll('.avatar>.monogram')].filter(visible).map(el=>{
   const r=el.parentElement.getBoundingClientRect()
   return +(parseFloat(getComputedStyle(el).fontSize)/Math.min(r.width,r.height)).toFixed(2)
  })
  return {icons,initials,lang:document.documentElement.lang,overflow:[...document.querySelectorAll('body,#dash,#lobby,#channel,#chat,#controls,#chatForm,#mobileNav,#panel,#groupPanel,dialog[open]')].filter(e=>visible(e)&&e.scrollWidth-e.clientWidth>2).map(e=>e.id),targets}
 })
 const misaligned=m.icons.filter(i=>Math.max(Math.abs(i.dx),Math.abs(i.dy))>.1||!i.emoji&&Math.max(Math.abs(i.inkX),Math.abs(i.inkY))>.1)
 const crowded=m.icons.filter(i=>i.type==='solo'&&i.inset<8)
 if(crowded.length)errors.push([file,'button inset',crowded])
 if(m.initials.some(n=>n<.30||n>.46))errors.push([file,'initial scale',m.initials])
 if(misaligned.length)errors.push([file,misaligned])
 metrics.push({file,...m});fs.writeFileSync(path.dirname(out)+'/metrics.json',JSON.stringify(metrics,null,2))
 await p.screenshot({path:out+'/'+file});console.log(file,JSON.stringify(m.overflow))
}
async function checkCorners(page){
 await page.waitForSelector('#messages .bubble.outgoing')
 await page.waitForSelector('#messages .bubble:not(.outgoing)')
 const results=await page.locator('#messages .bubble').evaluateAll(rows=>rows.map(row=>{
  const [avatar,body]=row.children,css=getComputedStyle(body)
  const left=avatar.getBoundingClientRect().left<body.getBoundingClientRect().left
  const side=row.classList.contains('outgoing')?'out':'in'
  return {side,avatar:row.classList.contains('continuation')?null:left?'left':'right',
   tip:parseFloat(css.borderBottomLeftRadius)<parseFloat(css.borderBottomRightRadius)?'left':
    parseFloat(css.borderBottomRightRadius)<parseFloat(css.borderBottomLeftRadius)?'right':null}
 }))
 const bySide={}
 for(const r of results)if(r.avatar)bySide[r.side]=r.avatar
 assert(bySide.in&&bySide.out&&bySide.in!==bySide.out)
 for(const r of results)assert.equal(r.tip,bySide[r.side])
 console.log('Bubble corners face avatars',page.viewportSize().width,await page.getAttribute('html','dir'),bySide)
}
async function main(){
 const code=invite(1,'Studio',8,'Member')
 for(const [i,name] of names.entries()){
  assert.equal(await auth({name,key,code,type:'register'}),name)
  const data={display:['Nika','سارا','Arvin','رایا','Saman','Tara','پویا'][i],theme:paint[i],solid:paint[i],accent:'#e5a5d6',status:['🎧 Editing the next episode','☕ در حال تدوین','📷 Out shooting','🎬 فیلم کوتاه','','',''][i],bio:['I make short films and collect old cameras.','صدابردار و عاشق فیلم‌های کوتاه'][i]||'',tags:['Film','Photography','Tehran']}
  run('UPDATE profiles SET data=? WHERE name=?',JSON.stringify(data),name)
 }
 for(let i=0;i<2;i++)for(let j=i+1;j<names.length;j++){
  const [a,c]=[names[i],names[j]].sort()
  run('INSERT INTO friends VALUES(?,?,?,?)',a,c,names[j],j===6?0:1)
 }
 server=require('child_process').spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit'})
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break}catch{}await wait(100)}
 for(const [i,title] of ['Studio 27','فیلم کوتاه','Game Night'].entries()){
  const gid='g:'+i
  run('INSERT INTO channels VALUES(?,?,?)',gid,title,require('crypto').randomBytes(6).toString('hex').toUpperCase())
  run('INSERT INTO channel_settings VALUES(?,?,?,?)',gid,paint[i],['S','ف','G'][i],'Our weekly edit room')
  for(const [j,n] of names.entries())run('INSERT INTO channel_members VALUES(?,?,?)',gid,n,j===i?'owner':j===1?'mod':'member')
  for(const t of ['general','ideas','screenings'])run('INSERT INTO topics VALUES(?,?,?)','t:'+i+t,gid,t)
  run('INSERT INTO channel_voice VALUES(?,?,?,?,?)','v:'+i,gid,'Lounge','nika',6)
  run('INSERT INTO channel_roles VALUES(?,?,?,?,?)',gid,'role:cut','Editors','#cf508e',6)
 }
 const msg=(ch,n,t,mins)=>run('INSERT INTO messages(channel,sender,body,at) VALUES (?,?,?,?)',ch,n,t,Date.now()-mins*60000)
 for(const [i,[n,t]] of [['nika','Who’s joining the screening tonight?'],['arvin','I can make it after 8.'],['sara','من ساعت هشت و نیم می‌رسم.'],['sara','نسخهٔ جدید فیلم رو با زیرنویس آوردم 🎬'],['raya','عالیه! صدا رو هم چک کنیم؟'],['nika','Yes, let’s meet in Lounge first.'],['arvin','I’ll bring headphones 🎧']].entries())msg('t:0general',n,t,18-i*2)
 for(const [i,[n,t]] of [['sara','نیکا، تدوین نسخهٔ دوم فیلم تموم شد؟'],['nika','Yes! Just finished the last scene.'],['nika','I left the street sounds in this time.'],['sara','خوبه، این‌طوری حس شهر بیشتر می‌شه.'],['nika','Want to watch it together?'],['sara','آره، چند دقیقه دیگه بهت زنگ می‌زنم ☕']].entries())msg('dm:nika:sara',n,t,15-i*2)
 for(const n of names.slice(0,2))for(const [i,t] of ['I’ll bring headphones.','فیلم رو کجا ببینیم؟','That was fun!','See you tomorrow.'].entries())msg('dm:'+ [n,names[i+2]].sort().join(':'),names[i+2],t,38+25*i)
 b=await chromium.launch({channel:'msedge',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-proxy-server']})
 if(process.argv.includes('--islands'))return checkIslands()
 if(process.argv.includes('--ux'))return checkUX(code)
 const a=await login('nika'),c=await login('sara',true),d=await login('arvin'),e=await login('raya')
 for(const [p,title] of [[d,'Photo walk'],[e,'کافه شبانه']]){
  await p.click('#new');await p.fill('#roomName',title);await p.click('#create button.primary');await p.waitForSelector('#call')
 }
 const both=async(n,s)=>{await shot(a,n,s);await shot(c,n,s)}
 const hit=async(s,t=s)=>{await a.locator(s).first().click();await c.locator(t).first().tap()}
 const checkEnd=async(p,step)=>{
  await wait(230)
  const gap=await p.locator('#messages').evaluate(box=>box.scrollHeight-box.scrollTop-box.clientHeight)
  console.log(step,'gap',gap)
  assert(Math.abs(gap)<2,step)
 }
 await both('01-rooms','#rooms .roomRow:nth-child(2)')
 await hit('#new');await both('02-create','#make');await hit('#make .cancel')
 await hit('#groupsBtn','#navGroups');await both('03-spaces','#groupList button')
 await hit('#groupList button');await both('04-chat','#messages .bubble:nth-child(7)')
 await c.tap('#menu');await shot(c,'05-menu','#groupManage')
 await a.click('#groupManage');await a.click('[data-section=roles]');await shot(a,'05-roles','.roleLine')
 await a.click('#groupPanel .cancel')
 await c.tap('#closeNav')
 await checkEnd(a,'before')
 await a.click('.voiceLink')
 await c.tap('#quickVoice');await shot(c,'05-picker','#voiceOptions button')
 await c.tap('#voiceOptions button');await a.waitForSelector('#tiles .tile:nth-child(2)');await c.waitForSelector('#tiles .tile:nth-child(2)')
 await a.click('#mic');await a.waitForSelector('#mic.on')
 await both('06-voice','#call')
 for(const p of [a,c])await checkEnd(p,'join')
 await c.fill('#text','الان همه توی اتاقن؟');await c.tap('#sendMsg')
 await a.waitForSelector('#messages .bubble:nth-child(8)')
 await checkEnd(a,'incoming')
 await shot(a,'18-incoming','#call')
 await a.locator('#messages').evaluate(box=>box.scrollTop=45)
 await a.waitForSelector('#jumpLatest')
 await c.fill('#text','Anyone else?');await c.tap('#sendMsg')
 await a.waitForSelector('#messages .bubble:nth-child(9)')
 await hit('#foldChat');await both('19-folded','#tiles .tile:nth-child(2)');await hit('#foldChat')
 await a.waitForSelector('#jumpLatest')
 assert.equal(await a.locator('#messages').evaluate(box=>box.scrollTop),45)
 await shot(a,'18-reading','#jumpLatest');await a.click('#jumpLatest');await checkEnd(a,'reopen')
 await c.tap('#togglePeople');await shot(c,'07-roster','.voiceRoster');assert(await c.evaluate(()=>document.querySelector('#people').getBoundingClientRect().bottom<=document.querySelector('#controls').getBoundingClientRect().top))
 await c.tap('#togglePeople')
 await c.tap('#menu');await hit('#groupInbox');await both('08-inbox','#threadList button')
 const pos=await c.locator('#leave').boundingBox()
 await hit('#threadList button[data-friend=sara]','#threadList button[data-friend=nika]');await both('09-background','#voiceDock')
 await checkCorners(a);await checkCorners(c)
 assert.equal((await c.locator('#leave').boundingBox()).y,pos.y)
 for(const p of [a,c]){
  for(const id of ['mic','cam','leave']){
   const box=await p.locator('#'+id).boundingBox()
   if(p===c)assert(box.width>=48&&box.height>=48,id)
  }
  assert.match(await p.textContent('#resumeVoice'),/Studio 27.*Lounge/)
 }
 assert.match(await a.textContent('#dockStatus'),/2 people · Mic on/)
 assert.match(await a.textContent('#writeTo'),/سارا/)
 await d.click('#leave');await d.waitForSelector('#lobby')
 await d.waitForSelector('#highlights button:has-text("Studio 27")')
 await d.click('#groupsBtn');await d.locator('#groupList button').first().click();await d.click('.voiceLink')
 await a.waitForFunction(()=>document.querySelector('#dockStatus').textContent.includes('3 people'))
 await a.focus('#mic');await a.keyboard.press('Tab');assert(await a.isVisible('#deafen:focus'))
 await a.keyboard.press('Shift+Tab');assert(await a.isVisible('#mic:focus'))
 await a.keyboard.press('Space');await a.waitForSelector('#mic:not(.on)')
 assert.match(await a.getAttribute('#mic','aria-label'),/Mic off.*Lounge/)
 assert.match(await a.textContent('#callAnnouncement'),/3 people · Mic off/)
 await d.click('#leave')
 await hit('#leave');await both('10-direct','#voiceFriend')
 await hit('#back');await hit('#friendsBtn','#navFriends');await both('11-friends','#contacts .user')
 for(const p of [a,c]){
  assert.equal(await p.locator('#pendingList .user').count(),1)
  assert.equal(await p.locator('#contacts .user').count(),5)
 }
 await hit('[data-friends=pending]');await hit('#pendingList .user button:last-child')
 await a.waitForSelector('#pendingBox',{state:'hidden'})
 await hit('#findUser');for(const p of [a,c])await p.fill('#searchHandle','فیلم')
 await both('12-search','#searchHits button[data-kind=messages]');await hit('#searchTabs [data-kind=channels]')
 for(const p of [a,c])assert.equal(await p.locator('#searchHits button:visible').count(),1)
 await hit('#searchTabs [data-kind=messages]');await a.waitForSelector('#searchHits [data-kind=messages]')
 await hit('#profileFind .pfClose')
 await a.click('#myProfile');await c.tap('#menu');await c.tap('#myProfile')
 await both('24-card','#profileView');await hit('#profileView>.pfClose')
 if(await c.isVisible('#scrim'))await c.tap('#closeNav')
 await hit('#settingsOpen','#navSettings');await both('13-settings','#prefsMain')
 for(const page of [a,c])assert(await page.evaluate(()=>{
  const atStart=el=>getComputedStyle(el).textAlign===(document.dir==='rtl'?'right':'left')
  return [...document.querySelectorAll('#accountLine b,#accountLine small')].every(atStart)
 }))
 await hit('#openDevices');await both('14-devices','#devices');await hit('#devices .cancel')
 await hit('#editMe');await both('15-profile','#pfDisplay')
 assert(await c.isHidden('#pfPreview'));await c.tap('#previewToggle');await c.waitForSelector('#pfPreview')
 await hit('[data-tab=pfNames]');await hit('#nameGallery [data-value=gradient]')
 await hit('#inkPairs button:nth-child(5)','#inkPairs button:nth-child(2)')
 await both('16-name','#nameGallery')
 for(const w of [320,360,390]){
  await c.setViewportSize({width:w,height:844});await wait(150)
  assert(await c.evaluate(()=>{
   const rect=s=>document.querySelector('#previewCard '+s).getBoundingClientRect()
   const avatar=rect('.pfLarge'),edit=rect('.pfLarge .pfChange'),rank=rect('.pfBadge')
   return edit.width>=44&&edit.height>=44&&avatar.left-edit.right>=8&&edit.left-rank.right>=8
  }),'Photo control overlap at '+w)
 }
 const admin=await login('admin27',false,true);await shot(admin,'17-admin','#list .row')
 await admin.setViewportSize({width:390,height:844});await shot(admin,'17-admin','#list .row')
 assert.equal(await admin.textContent('#exit'),'Sign out')
 await admin.click('#refresh');await admin.waitForSelector('#list .row')
 await admin.click('header a[href="/"]');await admin.waitForSelector('#dash');await admin.waitForSelector('#prefsAdmin',{state:'attached'})
 for(const [p,l] of [[a,'fa'],[c,'en']]){
  await p.evaluate(l=>localStorage.setItem('27-language',l),l);await p.reload();await p.waitForSelector('#dash')
  assert.equal(await p.getAttribute('html','lang'),l)
 }
 await hit('#groupsBtn','#navGroups');await hit('#groupList button')
 await both('20-language','#messages .bubble:nth-child(9)')
 await c.tap('#menu');await hit('#groupInbox')
 await hit('#threadList button[data-friend=sara]','#threadList button[data-friend=nika]')
 await both('21-bubbles','#messages .bubble.outgoing')
 await checkCorners(a);await checkCorners(c)
 assert.deepEqual(errors,[])
 assert.deepEqual(metrics.filter(m=>m.overflow.length).map(m=>m.file),[])
}
async function checkIslands(){
 const widths=[801,881,960,1071,1190,1271,1366,1440,1920]
 const settle=p=>p.evaluate(async()=>{
  const footer=$('islands')
  await Promise.all(footer.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{})))
 })
 const checkPair=async p=>{
  await settle(p)
  const bounds=await p.evaluate(()=>{
   const left=$('myProfile').closest('.profile').getBoundingClientRect()
   const menu=$('deskDock').getBoundingClientRect()
   return [left.left,left.right,menu.left,menu.right,innerWidth]
  })
  const [l,x,m,y,width]=bounds
  assert(l>=0&&x+6<=m&&y<=width&&Math.abs(l+y-width)<2,JSON.stringify(bounds))
 }
 run("UPDATE profiles SET data=json_set(data,'$.font','prism') WHERE name='nika'")
 const a=await login('nika'),c=await login('sara',true)
 const enter=async p=>{
  await p.click('#groupRail button:first-child')
  await p.locator('.voiceLink').first().click();await p.waitForSelector('#call')
 }
 await a.click('#myProfile');await a.click('#viewExtra .pfActions .primary');await a.click('[data-tab=pfNames]')
 assert.equal(await a.locator('#nameGallery button').count(),5)
 assert.equal(await a.getAttribute('#nameGallery [aria-pressed=true]','data-value'),'prism')
 await a.click('#pfSave');await a.waitForSelector('#profileView')
 assert.equal(await a.getAttribute('#viewCard h2','data-font'),'prism')
 await a.keyboard.press('Escape')
 for(const p of [a,c]){
  await p.setViewportSize({width:1366,height:840})
  await p.waitForSelector('#islands #myProfile')
  assert(await p.isHidden('#callIsland'))
  for(const width of widths){
   await p.setViewportSize({width,height:820})
   await checkPair(p)
  }
  await p.setViewportSize({width:1440,height:900})
  await checkPair(p)
  if(p===a)await shot(p,'23-centered','#deskDock')
  await p.emulateMedia({reducedMotion:p===a?'no-preference':'reduce'})
  await p.evaluate(()=>{
   window.motionLog=[]
   const footer=$('islands')
   for(const event of ['transitionrun','animationstart'])footer.addEventListener(event,e=>{
    if(e.propertyName==='translate'||e.animationName==='dockIn')motionLog.push(e.target.id||e.target.className)
   })
  })
  await enter(p)
  await p.waitForSelector('#callIsland')
  await settle(p);await wait(60)
  const log=await p.evaluate(()=>motionLog)
  if(p===a)assert(['profile','deskDock','callIsland'].every(id=>log.includes(id)),JSON.stringify(log))
  else assert.deepEqual(log,[])
 }
 await a.waitForSelector('.tile:nth-child(2)')
 await c.click('#mic');await a.click('#mic')
 await a.waitForFunction(()=>local.audio?.enabled&&peers.get('sara')?.stream.getAudioTracks().length===1)
 await a.click('#deafen')
 await a.waitForFunction(()=>!local.audio.enabled&&tiles.get('sara').querySelector('video').muted)
 await c.waitForFunction(()=>people.find(x=>x.name==='nika')?.audio===false)
 await a.click('#deskInbox');await a.waitForSelector('#voiceDock')
 await shot(a,'22-deafen','#deafen.silenced')
 assert.equal(await a.getAttribute('#deafen use','href'),'/rounded.svg#headphones-off')
 assert(await a.isDisabled('#mic'))
 await a.click('#deafen')
 assert(await a.evaluate(()=>local.audio.enabled&&!tiles.get('sara').querySelector('video').muted&&tiles.get('nika').querySelector('video').muted))
 await a.click('#mic');await a.waitForFunction(()=>!local.audio)
 await a.click('#deafen');await a.click('#deafen');assert(await a.evaluate(()=>!local.audio))
 await a.click('#resumeVoice')
 for(const p of [a,c]){
  await p.evaluate(()=>{$('panelOpen').hidden=false})
  for(const w of widths){
   await p.setViewportSize({width:w,height:820});await wait(100)
   const pos=await p.evaluate(()=>{
    const rect=id=>$(id).getBoundingClientRect()
    const l=rect('myProfile'),m=rect('deskDock'),r=rect('callIsland')
    return [l.left,l.right,m.left,m.right,r.left,r.right,innerWidth]
   })
   const [l,x,m,y,r,z,width]=pos
   assert(l>=0&&x+6<=m&&y+6<=r&&z<=width&&Math.abs(m+y-width)<2,JSON.stringify(pos))
  }
  await p.evaluate(()=>{$('panelOpen').hidden=true})
 }
 await a.setViewportSize({width:1440,height:900})
 await c.setViewportSize({width:390,height:844});await c.waitForSelector('#controls #deafen')
 await c.tap('#deafen');assert(await c.isVisible('#deafen.silenced'))
 await shot(c,'22-deafen','#deafen.silenced')
 await c.tap('#fullCall');await c.waitForSelector('.fullCall #controls #deafen')
 await c.tap('#deafen');assert(await c.evaluate(()=>local.audio.enabled))
 await c.tap('#fullCall')
 await a.click('#deafen')
 await a.click('#addVoice');await a.fill('#groupTitle','Quiet');await a.click('#submitGroup')
 await a.waitForFunction(()=>room?.title==='Quiet')
 assert(await a.evaluate(()=>deafened&&!local.audio?.enabled))
 await a.click('#leave');await a.waitForSelector('#callIsland',{state:'hidden'})
 await checkPair(a)
 await a.locator('.voiceLink').first().click();await a.waitForSelector('#callIsland')
 assert(await a.evaluate(()=>!deafened))
 assert.equal(await a.getAttribute('#deafen use','href'),'/rounded.svg#headphones')
 assert.deepEqual(errors,[])
 console.log('Islands in both directions, profile compatibility, deafen/restore, muted mic, full screen and switching OK')
}
async function checkUX(code){
 run("INSERT INTO channel_grants VALUES(?,?,?)","g:0","arvin","role:cut")
 const a=await login('arvin'),c=await login('nika'),results={}
 for(const p of [a,c]){
  await p.click('#groupsBtn')
  await p.locator('#groupList button').first().click();await p.waitForSelector('.topicLink.active')
 }
 await a.click('#groupManage');await a.click('[data-section=chats]')
 const field=a.locator('.topicForm input').first()
 results.initial=await field.inputValue()
 await field.fill('Film club');await shot(a,'name-start','.topicForm')
 results.before=await field.inputValue()
 await c.click('.voiceLink');await c.waitForSelector('#call')
 await a.waitForSelector('.voiceMember');await shot(a,'name-after','.topicForm')
 results.after=await field.inputValue()
 results.focus=await field.evaluate(el=>document.activeElement===el)
 await a.click('#groupPanel .cancel')
 await a.fill('#text','My unfinished note')
 await shot(a,'draft-start','#chatForm')
 await a.click('#groupInbox');await a.click('#threadList button[data-friend=nika]');await a.waitForSelector('#title.profileLink')
 await a.locator('#groupRail button').first().click();await a.waitForSelector('.topicLink.active')
 await shot(a,'draft-return','#chatForm')
 results.draftAfter=await a.inputValue('#text')
 await c.click('#mic');await c.waitForSelector('#mic.on')
 await c.waitForSelector('#switchHint')
 await c.click('#settingsOpen');await c.click('#openDevices');await c.check('#switchMuted')
 await c.keyboard.press('Escape');await c.keyboard.press('Escape')
 await c.click('#addVoice');await c.fill('#groupTitle','Room 2');await c.click('#submitGroup')
 await c.waitForFunction(()=>room?.title==='Room 2')
 results.micEnabled=await c.evaluate(()=>!!local.audio?.enabled)
 assert.equal(results.after,'Film club')
 assert(results.focus)
 assert.equal(results.draftAfter,'My unfinished note')
 assert.equal(results.micEnabled,false)
 await c.evaluate(()=>navigator.mediaDevices.getDisplayMedia=()=>navigator.mediaDevices.getUserMedia({video:true}))
 await c.click('#screenShare');await c.waitForSelector('#screenShare.on')
 assert.equal(await c.getAttribute('#cam','aria-pressed'),'false')
 await c.click('#deskInbox')
 await c.waitForSelector('#threadList small[data-preview]')
 assert.equal(await c.locator('#threadList small[data-preview]').first().evaluate(s=>getComputedStyle(s,'::before').content),'"••••••"')
 await c.click('#threadList button[data-friend=sara]');await c.waitForSelector('#shareGuard')
 assert(await c.isHidden('#chat'))
 await c.click('#showDuringShare');await c.waitForSelector('#chat')
 await c.click('#deskInbox');await c.click('#threadList button[data-friend=sara]');await c.waitForSelector('#shareGuard')
 await c.click('#stopAndRead');await c.waitForFunction(()=>!local.video&&!$('chat').classList.contains('privateMasked'))
 await c.click('#resumeVoice')
 await a.locator('.voiceLink').filter({hasText:'Room 2'}).click()
 await c.waitForSelector('.voiceRoster .disconnectMember')
 assert.equal(await a.locator('.voiceRoster .disconnectMember').count(),0)
 c.once('dialog',d=>d.accept())
 await c.click('.voiceRoster .disconnectMember')
 await a.waitForFunction(()=>!room)
 assert(db.prepare("SELECT 1 FROM channel_members WHERE gid='g:0' AND name='arvin'").get())
 await a.click('#home');await a.click('#join')
 await a.fill('#roomId','۱۲۳۴۵۶')
 assert(await a.isVisible('#roomSecret'))
 await a.fill('#roomId',url+'/#join/AB1234567890')
 assert(await a.isHidden('#roomSecret'))
 await a.keyboard.press('Escape')
 const svg=await a.evaluate(async()=>{
  const url=symbol('house').firstChild.getAttribute('href').split('#')[0]
  const s=new DOMParser().parseFromString(await (await fetch(url)).text(),'image/svg+xml')
  const icons=[...s.querySelectorAll('symbol')].map(el=>symbol(el.id))
  const host=document.createElement('div')
  host.append(...icons);document.body.append(host)
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const offCenter=icons.filter(el=>{
   const r=el.getBoundingClientRect(),box=el.getBBox()
   const css=getComputedStyle(el)
   return css.color!=='rgb(255, 255, 255)'||css.opacity!=='0.9'||Math.max(box.width/r.width,box.height/r.height)>.83||
    !box.width||!box.height||Math.abs(box.x+box.width/2-r.width/2)>.1||Math.abs(box.y+box.height/2-r.height/2)>.1
  }).map(el=>el.firstChild.getAttribute('href'))
  host.remove()
  if(offCenter.length)throw Error('Check SVG alignment: '+offCenter.join(' '))
  return [s.querySelectorAll('symbol[fill=currentColor] path').length,[...document.querySelectorAll('.ico use')].filter(u=>!s.getElementById(u.getAttribute('href').split('#')[1])).length]
 })
 assert(svg[0]>=67);assert.equal(svg[1],0)
 for(let i=0;i<27;i++)run('INSERT INTO events VALUES(?,?,?)',Date.now(),'create','audit-'+i+'-item')
 const admin=await login(null,false,true)
 await admin.locator('#list .row button').first().click()
 assert(await admin.locator('dialog[open] button').first().isDisabled())
 await admin.keyboard.press('Escape')
 await admin.locator('.sourceLink').first().click();await admin.waitForSelector('summary')
 assert(!(await admin.innerText('#list')).includes(code))
 await admin.getByText('Show code',{exact:true}).click()
 assert.equal(await admin.innerText('#code'),code)
 await admin.click('#hide')
 assert(!(await admin.innerText('#panel')).includes(code))
 await admin.click('summary');await admin.locator('.claim').first().click()
 assert(await admin.isVisible('.sourceLink'))
 await admin.click('[data-tab=events]');await admin.fill('#search','audit-0-item')
 assert.equal(await admin.locator('#list .row').count(),0)
 await admin.click('#olderEvents');await admin.waitForSelector('#list .row')
 assert.equal(await admin.inputValue('#search'),'audit-0-item')
 assert.deepEqual(errors,[])
 console.log('Draft and focus, mute on switch, sharing privacy, invite parsing, SVG, admin links and history OK')
 }
main().catch(e=>{console.error(e.message,e.stack.split('\n').slice(-3));process.exitCode=1}).finally(async()=>{await b?.close();server?.kill();db.close()})
