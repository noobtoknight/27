// Spaces across the top, task navigation in the dock, local navigation in chat.
const studio=(()=>{
 const labels=(en,fa)=>uiLanguage==='fa'?fa:en
 const aside=document.querySelector('aside'),profile=aside.querySelector('.profile'),nav=$('normalNav')
 const top=$('topSpaces'),dock=$('deskDock'),rail=$('rail'),side=aside.querySelector('.directory')
 const links=['home','groupsBtn','deskInbox','friendsBtn','myProfile','settingsOpen','panelOpen']
 const move=(host,el)=>{if(el.parentElement!==host)host.append(el)}
 const contacts=node('section',null,'friendRail')
 const friendHead=node('h3',tr('دوستان'))
 const add=btn(labels('Add friend','افزودن دوست'),()=>{navigate('social');$('friend').focus()})
 decorate(add,'user-plus');contacts.append(friendHead,add)
 $('people').append(contacts)
 const searchHint=node('span',labels('Search people, rooms, messages','جست‌وجوی افراد، اتاق‌ها و پیام‌ها'))
 $('findUser').append(searchHint)
 $('findUser').title=searchHint.textContent;$('findUser').setAttribute('aria-label',searchHint.textContent)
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
   move(top,$('connection'));move(top,$('findUser'));move(top,profile)
   if($('home').parentElement!==dock)dock.replaceChildren(...links.map($))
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
  $('spaceStrip').hidden=chat||!mobile
  if(me&&location.hash.startsWith('#join/')&&!room){
   const token=location.hash.slice(6)
   history.replaceState(history.state,'',location.pathname)
   if(/^[a-f0-9]{12}$/i.test(token)){
    $('joinGroup').click();$('groupCode').value=token.toUpperCase()
   }
  }
 }
 for(const m of [handset,compact])m.addEventListener('change',()=>{drawer(false);layout()})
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
 function rooms(){
  const has=me.rooms.length>0
  $('lobby').querySelector('.toolbar').hidden=!has
  if(!has){$('filter').value='';$('lobby').querySelector('.roomLead').hidden=true}
  else $('lobby').querySelector('.roomLead').hidden=false
 }
 function voice(){
  if(!room)return
  $('voiceTitle').textContent=room.private?displayName(room.title):room.title
  $('liveCount').textContent=number(people.length)+' / '+number(room.cap)
  $('call').classList.toggle('solo',people.length<=1&&!people.some(p=>p.video))
  for(const [id,title] of [['talk',tr('صحبت')],['mic',local.audio?labels('Mic on','صدا روشن'):labels('Mic off','بی‌صدا')],['cam',$('screenShare').classList.contains('on')?labels('Cam off','تصویر خاموش'):local.video?labels('Cam on','تصویر روشن'):labels('Cam off','تصویر خاموش')],['leave',labels('Leave','خروج')],['screenShare',labels('Screen','صفحه')],['rec',labels('Record','ضبط')],['play',labels('Listen','شنیدن')]]){
   $(id).dataset.caption=title
   $(id).setAttribute('aria-label',$(id).title)
  }
 }
 let filter='all'
 function apply(){
  for(const row of $('contacts').querySelectorAll('.user'))row.hidden=filter!=='all'&&row.dataset.kind!==filter
  const q=$('filterThread').value.trim().toLowerCase().replace(/^@/,'')
  for(const row of $('threadList').querySelectorAll('button'))row.hidden=!row.dataset.key.includes(q)
  $('noMatch')?.remove()
  if($('contacts').querySelector('.user')&&!$('contacts').querySelector('.user:not([hidden])')){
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
  for(const b of [...list.querySelectorAll('button')].sort((a,b)=>b.dataset.at-a.dataset.at))list.append(b)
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
   b.lastChild.replaceWith(node('time',new Date(f.last.at).toDateString()===new Date().toDateString()?messageTime.format(f.last.at):new Date(f.last.at).toLocaleDateString(uiLocale,{month:'short',day:'numeric'})))
  }
 }
 function latest(m){
  if(!m.channel.startsWith('dm:'))return
  const f=me.friends.find(f=>f.accepted&&m.channel==='dm:'+[me.name,f.name].sort().join(':'))
  if(!f)return
  f.last=m
  const b=[...$('threadList').children].find(b=>b.dataset.friend===f.name)
  if(b){
   const s=b.querySelector('small');s.textContent='';s.dataset.preview=m.body.slice(0,100)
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
  const hits=$('searchHits'),q=$('searchHandle').value.trim().toLowerCase()
  hits.replaceChildren()
  const row=(type,icon,title,sub,go)=>{
   const b=btn('',()=>{$('profileFind').close();go()}),body=node('span')
   b.dataset.kind=type;b.hidden=kind!=='all'&&kind!==type
   body.append(node('bdi',title),node('small',sub));b.append(icon,body);hits.append(b)
  }
  for(const n of m.names)row('people',avatar(n),displayName(n),'@'+identity(n).handle,()=>openProfile(n))
  for(const r of me.rooms.filter(r=>(r.title+' '+r.id).toLowerCase().includes(q)))row('rooms',symbol('volume-2'),r.title,number(r.count)+' / '+number(r.cap),()=>joinRoom(r))
  for(const g of groups.filter(g=>g.title.toLowerCase().includes(q)))row('rooms',symbol('hash'),g.title,tr('کانال‌ها'),()=>send('groupOpen',{gid:g.id}))
  for(const t of m.topics)row('rooms',symbol('hash'),t.title,t.groupName,()=>send('groupOpen',{gid:t.gid,id:t.id}))
  for(const hit of m.hits){
   const t=hit.entry
   row('messages',symbol('messages-square'),t.friend?displayName(t.friend):t.groupName+' · #'+t.title,hit.body,()=>{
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
 return {layout,rooms,roomCard,spaces,voice,friends,thread,latest,results,search,scrollHit,reset}
})()
