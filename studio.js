// Spaces across the top, task navigation in the dock, local navigation in chat.
const studio=(()=>{
 const labels=(en,fa)=>uiLanguage==='fa'?fa:en
 const aside=document.querySelector('aside'),profile=aside.querySelector('.profile'),nav=$('normalNav')
 const top=$('topSpaces'),dock=$('deskDock'),rail=$('rail'),side=aside.querySelector('.directory')
 const links=['home','groupsBtn','deskInbox','friendsBtn','myProfileMenu','settingsOpen','panelOpen']
 const shortLandscape=matchMedia('(orientation:landscape) and (min-width:801px) and (max-height:510px)')
 function placeAudio(){
  const island=$('callIsland'),controls=$('controls')
  const split=!!room&&!handset.matches&&!focusCall&&!(shortLandscape.matches&&!$('channel').hidden)
  island.hidden=!split
  if(split&&$('mic').parentElement!==island)island.append($('mic'),$('deafen'),$('leave'))
  if(!split&&$('mic').parentElement!==controls){
   controls.prepend($('mic'),$('deafen'));controls.append($('leave'))
  }
 }
 const move=(host,el)=>{if(el.parentElement!==host)host.append(el)}
 const contacts=node('section',null,'friendRail')
 const friendHead=node('h3',tr('دوستان'))
 const add=btn(labels('Add friend','افزودن دوست'),()=>{navigate('social');$('friend').focus()})
 decorate(add,'user-plus');contacts.append(friendHead,add)
 $('people').append(contacts)
 const searchHint=node('span',labels('Search people, channels, rooms, messages','جست‌وجوی افراد، کانال‌ها، اتاق‌ها و پیام‌ها'))
 $('findUser').append(searchHint)
 $('findUser').title=searchHint.textContent;$('findUser').setAttribute('aria-label',searchHint.textContent)
 searchHint.textContent=labels('Search 27','جست‌وجو در ۲۷')
 $('deskInbox').onclick=()=>navigate('inbox')
 $('personal').onclick=()=>navigate('lobby')
 $('voiceFriend').onclick=()=>{soundcheck.dial(false);send('callFriend',{name:dmName})}
 $('callFriend').onclick=()=>{soundcheck.dial(true);send('callFriend',{name:dmName})}
 $('callFriend').title=labels('Video call','تماس تصویری')
 $('callFriend').setAttribute('aria-label',$('callFriend').title)
 $('moreLink').onclick=()=>{
  const next=pfLinks.find(el=>el.hidden)
  if(next){next.hidden=false;next.focus()}
  $('moreLink').hidden=pfLinks.every(el=>!el.hidden)
 }
 function layout(){
  const mobile=handset.matches,chat=!$('channel').hidden
  const screen=['lobby','social','groups','inbox','channel'].find(id=>!$(id).hidden)
  for(const item of dock.children)if(!item.title)item.title=item.textContent.trim()
  placeAudio()
  $('dash').dataset.screen=screen
  $('dash').classList.toggle('hasVoice',inCallView())
  const showSide=!mobile&&chat
  if(mobile){
   if(rail.parentElement!==aside)aside.prepend(rail)
   move(side,profile)
   if($('home').parentElement!==nav)nav.prepend(...links.filter(i=>i!=='deskInbox').map($))
   move(document.querySelector('#content>header'),$('connection'))
  }else{
   if(rail.parentElement!==top)top.prepend(rail)
   move(top,$('connection'));move(top,$('findUser'));if(profile.parentElement!==$('islands'))$('islands').prepend(profile)
   if($('home').parentElement!==dock)dock.replaceChildren(...links.filter(i=>i!=='myProfileMenu').map($))
   $('deskInbox').classList.toggle('active',screen==='inbox'||!!dmName)
   $('groupsBtn').classList.toggle('active',screen==='groups'||community.active())
   $('personal').classList.toggle('selected',!community.active())
  }
  const inDirectory=mobile||showSide||compact.matches&&chat
  if(inDirectory){
   const h=nav.querySelector('h4')
   if($('dms').parentElement!==nav)h.after($('dms'))
  }else if($('dms').parentElement!==contacts)friendHead.after($('dms'))
  contacts.hidden=inDirectory
  $('spaceStrip').hidden=screen!=='lobby'||!mobile
  if(me&&location.hash.startsWith('#join/')&&!room){
   const token=location.hash.slice(6)
   history.replaceState(history.state,'',location.pathname)
   if(/^[a-f0-9]{12}$/i.test(token)){
    $('joinGroup').click();$('groupCode').value=token.toUpperCase()
   }
  }
 }
 for(const m of [handset,compact,shortLandscape])m.addEventListener('change',()=>{drawer(false);layout()})
 window.addEventListener('hashchange',layout)
 let groups=[]
 function spaces(next,current){
  groups=next
  const strip=$('spaceStrip'),personal=btn(tr('فضای من'),()=>navigate('lobby'))
  personal.className='personal'
  strip.replaceChildren(personal)
  for(const [i,g] of groups.entries()){
   const b=btn(g.title,()=>$('groupRail').children[i]?.click())
   b.title=g.title;b.classList.toggle('selected',current===g.id)
   strip.append(b)
  }
  const create=btn('',()=>$('createGroup').click())
  decorate(create,'circle-plus');create.setAttribute('aria-label',tr('ساخت کانال'));strip.append(create)
  highlights()
  if(room)voice()
 }
 function roomCard(row,x,go){
  const body=node('div',null,'roomBody'),label=node('small',x.locked?labels('Locked','رمزدار'):labels('Live now','در حال تماس'),'roomState')
  if(x.locked)label.prepend(symbol('lock-keyhole'))
  const name=node('bdi',x.title,'roomTitle'),meta=node('div',null,'roomMeta')
  meta.append(profileLink(node('bdi',displayName(x.owner)),x.owner),node('span',' · '+number(x.count)+' / '+number(x.cap)))
  const faces=node('div',null,'facePile')
  for(const n of x.faces||[])faces.append(profileLink(avatar(n),n))
  const remaining=x.count-faces.childElementCount
  if(remaining>0)faces.append(node('b','+'+number(remaining)))
  body.append(label,name,meta,faces)
  go.className='jump'
  if(!go.disabled)go.textContent=x.id===room?.id?labels('Return','بازگشت'):labels('Jump in','ورود')
  const cut=node('div',null,'cut');cut.append(go)
  row.replaceChildren(body,cut)
  row.classList.toggle('current',x.id===room?.id)
 }
 function highlights(){
  const host=$('highlights')
  host.replaceChildren()
  host.hidden=true
  if(!me||scope!=='all'||$('filter').value.trim())return
  const section=(title,rows)=>{
   if(!rows.length)return
   const box=node('section')
   box.append(node('h3',tr(title)))
   for(const [icon,label,detail,go] of rows.slice(0,4)){
    const b=btn('',go),info=node('span')
    info.append(node('bdi',label),node('small',detail))
    b.append(icon,info)
    box.append(b)
   }
   host.append(box)
   host.hidden=false
  }
  const active=[]
  for(const v of me.activeChannels||[]){
   const g=groups.find(g=>g.id===v.gid)
   if(g)active.push([symbol('volume-2'),g.title,isolate(v.title)+' · '+number(v.count)+labels(' in voice',' در تماس'),()=>send('groupOpen',{gid:g.id})])
  }
  section('کانال‌های فعال',active)
  const friends=me.friends.filter(f=>f.accepted)
  const recent=friends.filter(f=>f.last).sort((a,b)=>b.last.at-a.last.at)
  section('گفتگوهای اخیر',recent.slice(0,4).map(f=>[avatar(f.name),displayName(f.name),new Date(f.last.at).toLocaleString(uiLocale,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}),()=>send('dm',{name:f.name})]))
  section('فعالیت دوستان',friends.filter(f=>f.online).slice(0,4).map(f=>{
   const live=me.rooms.find(r=>r.faces?.includes(f.name))
   return [avatar(f.name),displayName(f.name),live?labels('In voice · ','در تماس · ')+isolate(live.title):statusLine(identity(f.name),true),()=>openProfile(f.name)]
  }))
 }
 function rooms(){
  highlights()
  const has=me.rooms.length>0
  $('join').classList.toggle('primary',!has)
  $('new').classList.toggle('primary',has)
  $('lobby').querySelector('.toolbar').hidden=!has
  if(!has){$('filter').value='';$('lobby').querySelector('.roomLead').hidden=true}
  else $('lobby').querySelector('.roomLead').hidden=false
 }
 function isolate(value){return '\u2068'+value+'\u2069'}
 let permittedChat=null
 $('showDuringShare').onclick=()=>{permittedChat=channel;voice();$('text').focus()}
 $('stopAndRead').onclick=()=>{$('screenShare').click();if($('shareGuard').hidden)$('text').focus()}
 function voice(){
  placeAudio()
  const sharing=!!room&&$('screenShare').classList.contains('on')
  if(!sharing||channel!==permittedChat)permittedChat=null
  const guard=sharing&&!!dmName&&permittedChat!==channel
  document.body.classList.toggle('screenLive',sharing)
  $('shareGuard').hidden=!guard
  $('chat').classList.toggle('privateMasked',guard)
  if(guard)closeEmoji()
  $('screenShare').setAttribute('aria-pressed',String(sharing))
  const canTransfer=!!room&&!room.private&&!!local.audio?.enabled
  $('switchChoice').hidden=!canTransfer
  for(const hint of [$('switchHint'),$('pickerWarning')])if(hint)hint.hidden=!canTransfer||soundcheck.settings().switchMuted
  const target=$('writeTo'),announcement=$('callAnnouncement')
  target.hidden=!room||$('channel').hidden
  if(!room){
   announcement.textContent=target.textContent=''
   return
  }
  const group=groups.find(g=>g.id===room.gid)
  const title=room.private?displayName(room.title):room.title
  const path=group?isolate(group.title)+' · '+isolate(title):isolate(title)
  const enabled=!!local.audio?.enabled
  const mic=deafened?labels('Deafened','صدا قطع است'):enabled?labels('Mic on','میکروفون روشن'):labels('Mic off','میکروفون خاموش')
  const count=number(people.length)+labels(people.length===1?' person':' people',' نفر')
  const state=path+' · '+count+' · '+mic
  $('voiceTitle').textContent=handset.matches?isolate(title):path
  $('voiceTitle').title=state
  $('liveCount').textContent=number(people.length)+' / '+number(room.cap)
  $('micState').textContent=mic
  $('mic').setAttribute('aria-pressed',String(enabled))
  $('resumeVoice').querySelector('bdi').textContent=path
  $('resumeVoice').title=tr('بازگشت به تماس')+' · '+state
  $('dockStatus').textContent=count+' · '+mic
  for(const id of ['micState','dockStatus'])$(id).classList.toggle('transmitting',enabled)
  $('controls').setAttribute('aria-label',state)
  $('callIsland').setAttribute('aria-label',state)
  $('deafen').title=deafened?labels('Undeafen','وصل صدای تماس'):labels('Deafen · mute mic and call audio','قطع میکروفون و صدای تماس')
  $('deafen').setAttribute('aria-pressed',String(deafened))
  if(announcement.textContent!==state)announcement.textContent=state
  const dest=dmName?labels('Direct message to ','پیام خصوصی به ')+isolate(displayName(dmName)):
   labels('Message in ','پیام در ')+(community.active()?isolate($('groupDrawer').textContent)+' · ':'')+isolate($('title').textContent)
  target.textContent=target.hidden?'':dest
  target.title=target.textContent
  $('call').classList.toggle('solo',people.length<=1&&!people.some(p=>p.video))
  const cam=local.video&&!$('screenShare').classList.contains('on')?labels('Cam on','با تصویر'):labels('Cam off','بی‌تصویر')
  for(const [id,title] of [['deafen',deafened?labels('Listen','وصل صدا'):labels('Deafen','قطع صدا')],['talk',tr('صحبت')],['mic',enabled?labels('Mic on','صدا روشن'):labels('Mic off','بی‌صدا')],['cam',cam],['leave',labels('Leave','خروج')],['screenShare',sharing?labels('Stop','توقف'):labels('Screen','صفحه')],['rec',labels('Record','ضبط')],['play',labels('Listen','شنیدن')]]){
   const el=$(id)
   el.dataset.caption=title
   el.setAttribute('aria-label',(id==='mic'?mic+' · '+path+' · ':id==='cam'?cam+' · ':'')+(el.title||title))
  }
 }
 let filter='all'
 function apply(){
  for(const row of $('contacts').querySelectorAll('.user'))row.hidden=filter!=='all'&&row.dataset.kind!==filter
  $('pendingBox').hidden=filter==='online'||!$('pendingList').childElementCount
  $('acceptedTitle').hidden=$('pendingBox').hidden||filter!=='all'||!$('contacts').querySelector('.user')
  const q=$('filterThread').value.trim().toLowerCase().replace(/^@/,'')
  for(const row of $('threadList').querySelectorAll('button[data-key]'))row.hidden=!row.dataset.key.includes(q)
  $('noMatch')?.remove()
  if(me?.friends?.length&&$('pendingBox').hidden&&!$('contacts').querySelector('.user:not([hidden])')){
   const p=node('p',tr('نتیجه‌ای پیدا نشد'));p.id='noMatch';$('contacts').append(p)
  }
 }
 $('filterThread').oninput=apply
 for(const b of $('friendTabs').children)b.onclick=()=>{
  filter=b.dataset.friends
  for(const el of b.parentElement.children)el.setAttribute('aria-pressed',String(b===el))
  apply()
 }
 function friends(){
  const n=me.friends.filter(f=>f.accepted&&f.online).length
  friendHead.textContent=tr('دوستان')+' · '+number(n)+' '+tr('آنلاین')
  const pending=me.friends.filter(f=>!f.accepted).length
  $('friendTabs').lastElementChild.textContent=tr('درخواست‌ها')+(pending?' · '+number(pending):'')
  add.hidden=!$('social').hidden
  const list=$('threadList')
  for(const b of [...list.querySelectorAll('button[data-friend]')].sort((a,b)=>b.dataset.at-a.dataset.at))list.append(b)
  apply()
 }
 function thread(f,b,desc,contact){
  const p=identity(f.name)
  b.dataset.friend=f.name;b.dataset.key=(p.display+' '+p.handle).toLowerCase()
  b.dataset.at=f.last?.at||0
  contact.classList.toggle('onlineContact',!!f.online)
  const detail=node('small',f.online?tr('آنلاین'):tr('آفلاین'))
  const label=contact.querySelector('bdi')
  const col=node('span',null,'nameStack');col.append(label,detail);contact.append(col)
  if(f.last){
   desc.lastElementChild.textContent=''
   desc.lastElementChild.dataset.preview=f.last.body
   desc.lastElementChild.setAttribute('aria-label',f.last.body)
   b.lastChild.replaceWith(node('time',new Date(f.last.at).toDateString()===new Date().toDateString()?messageTime.format(f.last.at):new Date(f.last.at).toLocaleDateString(uiLocale,{month:'short',day:'numeric'})))
  }
 }
 function latest(m){
  if(!m.channel.startsWith('dm:'))return
  const f=me.friends.find(f=>f.accepted&&m.channel==='dm:'+[me.name,f.name].sort().join(':'))
  if(!f)return
  f.last=m
  highlights()
  const b=[...$('threadList').children].find(b=>b.dataset.friend===f.name)
  if(b){
   const s=b.querySelector('small');s.textContent='';s.dataset.preview=m.body.slice(0,100);s.setAttribute('aria-label',s.dataset.preview)
   b.dataset.at=m.at;b.lastChild.replaceWith(node('time',messageTime.format(m.at)));$('threadList').prepend(b)
  }
 }
 let seq=0,timer,kind='all',target=null,submitSeq=null
 $('lookup').onsubmit=e=>{
  e.preventDefault()
  const q=$('searchHandle').value.trim()
  if(q.startsWith('@')){send('getProfile',{handle:q});return}
  const first=$('searchHits').querySelector('button:not([hidden])')
  if(first)first.focus()
  else if(q)submitSeq=seq
 }
 function search(){
  clearTimeout(timer);seq++;submitSeq=null;drawer(false);$('searchHandle').value='';$('searchHits').replaceChildren()
  $('searchTabs').firstElementChild.click()
  $('profileFind').showModal();$('searchHandle').focus()
 }
 document.addEventListener('keydown',e=>{
  if(me&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
   e.preventDefault();search()
  }
 })
 $('searchHandle').oninput=()=>{
  const q=$('searchHandle').value.trim()
  clearTimeout(timer);seq++;submitSeq=null;$('searchHits').replaceChildren()
  if(q)timer=setTimeout(()=>send('search',{q,seq}),210)
 }
 for(const tab of $('searchTabs').children)tab.onclick=()=>{
  kind=tab.dataset.kind
  for(const el of tab.parentElement.children)el.setAttribute('aria-pressed',String(tab===el))
  for(const el of $('searchHits').children)el.hidden=kind!=='all'&&el.dataset.kind!==kind
  noResults()
 }
 function noResults(){
  $('searchEmpty')?.remove()
  if(!$('searchHits').querySelector('button:not([hidden])')&&$('searchHandle').value.trim()){
   const p=node('p',tr('نتیجه‌ای پیدا نشد'));p.id='searchEmpty';$('searchHits').append(p)
  }
 }
 function results(m){
  if(m.seq!==seq||!$('profileFind').open)return
  const hits=$('searchHits'),q=digits($('searchHandle').value).toLowerCase()
  hits.replaceChildren()
  const row=(type,icon,title,sub,go)=>{
   const b=btn('',()=>{$('profileFind').close();go()}),body=node('span')
   b.dataset.kind=type;b.hidden=kind!=='all'&&kind!==type
   const detail=node('small',sub);detail.dir='auto'
   body.append(node('bdi',title),detail);b.append(icon,body);hits.append(b)
  }
  for(const n of m.names)row('people',avatar(n),displayName(n),'@'+identity(n).handle,()=>openProfile(n))
  for(const r of me.rooms.filter(r=>digits(r.title+' '+r.id).toLowerCase().includes(q)))row('rooms',symbol('volume-2'),r.title,labels('Voice room','اتاق صوتی')+' · '+number(r.count)+' / '+number(r.cap),()=>joinRoom(r))
  for(const g of groups.filter(g=>g.title.toLowerCase().includes(q)))row('channels',symbol('spaces'),g.title,labels('Channel','کانال'),()=>send('groupOpen',{gid:g.id}))
  for(const t of m.topics)row('rooms',symbol('hash'),t.title,labels('Text chat','چت متنی')+' · '+isolate(t.groupName),()=>send('groupOpen',{gid:t.gid,id:t.id}))
  if(/^\d{6}$/.test(q)&&!me.rooms.some(r=>r.id===q))row('rooms',symbol('key-round'),tr('ورود با همین کد'),q,()=>openInvite(q))
  for(const hit of m.hits){
   const t=hit.entry
   row('messages',symbol('messages-square'),t.friend?labels('Direct message','پیام خصوصی')+' · '+isolate(displayName(t.friend)):labels('Channel message','پیام کانال')+' · '+isolate(t.groupName)+' · '+isolate('#'+t.title),hit.body,()=>{
    target={id:hit.id,channel:t.id,left:10}
    if(t.friend)send('dm',{name:t.friend})
    else send('groupOpen',{gid:t.gid,id:t.id})
   })
  }
  noResults()
  if(submitSeq===seq){submitSeq=null;hits.querySelector('button:not([hidden])')?.focus()}
 }
 function scrollHit(m){
  if(!target||target.channel!==channel)return
  const el=$('messages').querySelector('[data-mid="'+target.id+'"]')
  if(!el&&m.items.length===60&&target.left-->0){$('older').click();return}
  target=null
  if(el)requestAnimationFrame(()=>{
   el.scrollIntoView({block:'center'});el.classList.add('found')
   setTimeout(()=>el.classList.remove('found'),3000)
  })
 }
 function reset(){
  clearTimeout(timer);seq++;target=null;groups=[];$('searchHits').replaceChildren()
  $('filterThread').value='';$('friendTabs').firstElementChild.click();soundcheck.reset()
 }
 return {layout,placeAudio,rooms,roomCard,spaces,voice,friends,thread,latest,results,search,scrollHit,reset}
})()
