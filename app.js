const $=id=>document.getElementById(id)
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const btn=(text,fn,bit)=>{const b=node('button',text);b.type='button';b.onclick=fn;if(bit)b.dataset.bit=bit;return b}
const digits=t=>t.trim().replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
let ws,me,room,dmName,channel,reg=false,toastTimer,first
let signupOpen=false
const mod=location.pathname==='/moderator'
const can=bit=>(me.rights&bit)===bit
const callEvents=new Set(['media','ice','offer','answer','eject','leave','record','stopRecord','yes'])
let viewSeq=0
const send=(type,data={},replay=false)=>{
 if(ws?.readyState!==1)return
 if(room&&['groupVoice','enter','create'].includes(type))data={...data,muteOnSwitch:!!soundcheck.settings().switchMuted}
 const changing=['dm','groupOpen','home','resumeRoom'].includes(type)
 if(changing&&!replay)mobileBack.cancelReplay()
 ws.send(JSON.stringify({type,viewSeq:changing?++viewSeq:undefined,room:callEvents.has(type)?room?.id:undefined,...data}))
}
function toast(text){
 const t=$('toast');(document.querySelector('dialog[open]')||document.body).append(t)
 t.textContent=text;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4200)
}
function access(){
 document.querySelectorAll('[data-bit]').forEach(e=>{
  const off=!can(Number(e.dataset.bit))
  e.classList.toggle('locked',off);e.setAttribute('aria-disabled',String(off))
  if(e.tagName==='LABEL'){e.tabIndex=0;e.querySelector('input').disabled=off}
 })
 $('text').disabled=!can(4);$('text').parentElement.dataset.bit=4
}
function tooltip(e){
 const b=e.target.closest('.locked'),t=$('tip')
 t.hidden=!b
 if(!b)return
 ;(b.closest('dialog')||document.body).append(t)
 const r=b.getBoundingClientRect()
 t.style.left=Math.max(100,Math.min(innerWidth-100,r.left+r.width/2))+'px'
 t.style.top=Math.max(5,r.top-52)+'px'
}
for(const ev of ['mouseover','focusin'])document.addEventListener(ev,tooltip)
for(const ev of ['mouseout','focusout'])document.addEventListener(ev,()=>$('tip').hidden=true)
document.addEventListener('click',e=>{if(e.target.closest('.locked')){e.preventDefault();e.stopImmediatePropagation();tooltip(e);setTimeout(()=>$('tip').hidden=true,1800)}},true)
// The selected conversation and the active WebRTC session are independent.
function inCallView(){
 return !!room&&!$('channel').hidden&&(room.gid?community.viewing(room.gid):channel===room.id)
}
function resumeVoice(){
 if(!room)return
 if(room.gid)send('groupOpen',{gid:room.gid,id:room.topic,resume:true})
 else if(room.private)send('dm',{name:room.title})
 else send('resumeRoom')
}
$('resumeVoice').onclick=resumeVoice
function syncCallView(){
 const active=inCallView(),dock=$('voiceDock'),away=!!room&&!active
 if(!active&&focusCall)setFull(false)
 if(!active&&$('chat').hidden)foldChat(false)
 $('call').hidden=!active
 $('foldChat').hidden=$('fullCall').hidden=!active
 $('share').hidden=!active||!!room.private||!!room.gid
 $('back').hidden=active
 $('rec').hidden=!active||!me?.admin||room.private
 $('voiceFriend').hidden=$('callFriend').hidden=!!room||!dmName
 $('callBusy').hidden=!room||!dmName||active
 $('screenShare').hidden=!navigator.mediaDevices?.getDisplayMedia||!active&&!$('screenShare').classList.contains('on')
 dock.hidden=!away
 const target=away?dock:$('call')
 if($('controls').parentElement!==target)target.append($('controls'),$('consent'))
 if(away){
  dock.querySelector('bdi').textContent=room.private?displayName(room.title):room.title
  $('resumeVoice').title=tr('بازگشت به تماس')+' · '+dock.querySelector('bdi').textContent
 }else dock.querySelector('bdi').textContent=''
 if(active&&room.gid)room.topic=channel
 studio.voice()
 if(active)requestAnimationFrame(arrangeCall)
}
function page(id){
 for(const p of ['lobby','channel','social','inbox','groups'])$(p).hidden=p!==id
 syncCallView()
 $('breadcrumb').textContent=({groups:tr('کانال‌ها'),lobby:tr('خانه'),social:tr('دوستان'),inbox:tr('پیام‌ها'),channel:tr('گفت‌وگو')})[id]
 $('mobileNav').hidden=id==='channel'
 for(const [section,key] of [['groups','navGroups'],['lobby','navRooms'],['inbox','navInbox'],['social','navFriends']]){
  if(id===section)$(key).setAttribute('aria-current','page')
  else $(key).removeAttribute('aria-current')
 }
 if(compact.matches)membersOpen(false)
 $('home').className=id==='lobby'?'active':''
 $('groupsBtn').classList.toggle('active',id==='groups')
 $('friendsBtn').classList.toggle('active',id==='social')
 drawer(false)
 alignChannelTools()
 studio.layout()
 mobileBack.remember(id)
}
function navigate(id){
 if(id!=='channel'){community.clear();peerCard=null;$('dmDetails').hidden=true;$('dmDetails').replaceChildren();channel=dmName=null;$('messages').replaceChildren();send('home')}
 page(id);highlight();directory()
}
$('home').onclick=()=>navigate('lobby')
$('friendsBtn').onclick=()=>navigate('social')
function drawer(on){
 document.querySelector('aside').classList.toggle('show',on)
 $('menu').setAttribute('aria-expanded',String(on))
}
$('menu').onclick=()=>drawer(true)
$('closeNav').onclick=$('scrim').onclick=()=>drawer(false)
$('logoHome').onclick=()=>navigate('lobby')
$('quickMake').onclick=()=>{drawer(false);$('new').click()}
$('quickJoin').onclick=()=>{drawer(false);$('join').click()}
// On narrow screens the roster must leave the live call controls reachable.
function fitRoster(){
 const panel=$('people')
 panel.style.removeProperty('bottom')
 panel.style.removeProperty('top')
 if(panel.hidden||!inCallView()||!(compact.matches||$('dash').classList.contains('fullCall')))return
 const controls=$('controls').getBoundingClientRect()
 const bounds=panel.offsetParent?.getBoundingClientRect()
 if(!bounds||!controls.height)return
 const above=controls.top-panel.getBoundingClientRect().top
 if(above<135&&bounds.bottom-controls.bottom>above){
  panel.style.top=Math.ceil(controls.bottom-bounds.top+4)+'px'
 }else panel.style.bottom=Math.max(0,Math.ceil(bounds.bottom-controls.top)+4)+'px'
}
const rosterObserver=new ResizeObserver(fitRoster)
for(const id of ['workspace','call','tiles','controls'])rosterObserver.observe($(id))
function membersOpen(on){
 $('people').hidden=!on
 fitRoster()
 $('togglePeople').setAttribute('aria-expanded',String(on))
}
const handset=matchMedia('(max-width:800px)')
function alignChannelTools(){
 if($('dash').classList.contains('fullCall'))return
 const head=document.querySelector('#content>header'),bar=document.querySelector('#channel>.line')
 const inChat=!$('channel').hidden
 const target=inChat?bar:head
 if($('menu').parentNode!==target)target.prepend($('menu'))
 const searchTarget=!handset.matches?$('topSpaces'):inChat&&!room?bar:head
 if($('findUser').parentNode!==searchTarget)searchTarget.append($('findUser'))
 target.append($('togglePeople'))
}
handset.onchange=()=>{alignChannelTools();fitComposer()}
const compact=matchMedia('(max-width:1060px)')
membersOpen(!compact.matches)
compact.onchange=()=>membersOpen(!compact.matches)
$('togglePeople').onclick=()=>membersOpen($('people').hidden)
document.addEventListener('keydown',e=>{if(e.key==='Escape'){drawer(false);if(compact.matches)membersOpen(false)}})
$('primary').addEventListener('pointerdown',e=>{if(!e.target.closest('#togglePeople')&&(compact.matches||$('dash').classList.contains('fullCall')))membersOpen(false)})
$('sessionExit').onclick=signOut
$('back').onclick=()=>community.active()?navigate('groups'):mobileBack.enabled()?mobileBack.back():navigate('lobby')
$('new').onclick=()=>$('make').showModal()
function inviteCode(value){
 const normalized=digits(value)
 const link=normalized.match(/^(?:https?:\/\/[^/]+\/)?#join\/([a-f0-9]{12})$/i)
 if(link&&URL.canParse(normalized,location.origin)&&new URL(normalized,location.origin).origin===location.origin)return link[1]
 return normalized
}
function previewInvite(){
 const field=$('roomId'),code=inviteCode(field.value)
 const group=/^[a-f0-9]{12}$/i.test(code),six=/^\d{6}$/.test(code)
 const fa=uiLanguage==='fa'
 $('roomSecret').hidden=group;$('roomKey').disabled=group
 $('enter').querySelector('.primary').textContent=group?tr('پیوستن به کانال'):tr('ورود به اتاق')
 $('inviteKind').textContent=group?(fa?'دعوت کانال · کد ثبت‌نام جداست.':'Channel invite · Sign-up codes are separate.'):six?(fa?'اتاق صوتی · کد شش‌رقمی':'Voice room · 6 digits'):(fa?'کد ۶ رقمی اتاق یا دعوت ۱۲ کاراکتری کانال':'6-digit room code or 12-character channel invite')
 field.setCustomValidity(!group&&!six&&code?$('inviteKind').textContent:'')
}
function openInvite(code=''){
 $('roomId').value=code;$('roomKey').value='';previewInvite();$('find').showModal()
 $(code?'roomKey':'roomId').focus()
}
$('roomId').oninput=previewInvite
$('join').onclick=()=>openInvite()
$('callBusy').onclick=()=>toast(tr('امکان تماس هم‌زمان وجود ندارد.'))
function explainInvite(){
 if(!location.hash.startsWith('#join/'))return
 if(signupOpen){$('hint').textContent=tr('پس از ورود به دعوت کانال برمی‌گردی.');return}
 $('hint').textContent=uiLanguage==='fa'?'پس از ورود به دعوت کانال برمی‌گردی. کد ۱۲ رقمی ثبت‌نام را جداگانه از مدیر بگیر.':'Your channel invite opens after sign-in. Ask the site admin for a separate 12-digit sign-up code.'
}
explainInvite()
document.querySelectorAll('.cancel').forEach(b=>b.onclick=()=>b.closest('dialog').close())
$('create').onsubmit=e=>{
 e.preventDefault();send('create',{switchFrom:room?.id,title:$('roomName').value,cap:Number($('cap').value),password:$('pass').value})
}
$('enter').onsubmit=e=>{
 e.preventDefault()
 const id=inviteCode($('roomId').value)
 if(/^[a-f0-9]{12}$/i.test(id))return send('groupJoin',{code:id})
 if(!/^\d{6}$/.test(id))return
 if(room?.id===id){$('find').close();return resumeVoice()}
 send('enter',{switchFrom:room?.id,id,password:$('roomKey').value})
}
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(room.id);toast(tr('کد اتاق کپی شد'))}catch{toast(room.id)}}
let scope='all',peerCard=null
const number=n=>n.toLocaleString(uiLocale)
const avatar=(name,scoped=false)=>profileAvatar(identity(name,scoped))
function empty(where,title,help){
 const el=node('div',null,'empty'),img=node('img')
 img.src='/quiet.svg';img.width=218;img.height=131;img.alt=''
 el.append(img,node('h2',title),node('p',help));where.append(el)
}
function joinRoom(x){
 if(x.id===room?.id)return resumeVoice()
 if(x.locked&&x.owner!==me.name&&!me.admin){
  openInvite(x.id)
  return
 }
 send('enter',{switchFrom:room?.id,id:x.id,password:''})
}
function list(){
 const rooms=$('rooms'),mine=$('mine'),rail=$('shortcuts')
 rooms.replaceChildren();mine.replaceChildren();rail.replaceChildren()
 const q=digits($('filter').value).toLowerCase()
 for(const x of me.rooms){
  const join=()=>joinRoom(x)
  const quick=btn(Array.from(x.title)[0],join)
  quick.title=x.title;quick.setAttribute('aria-label',x.title);quick.classList.toggle('selected',x.id===room?.id)
  rail.append(quick)
  if(x.owner===me.name){
   const b=btn(x.title,join);decorate(b,x.locked?'lock-keyhole':'volume-2');mine.append(b)
  }
  if(scope==='live'&&!x.count||scope==='mine'&&x.owner!==me.name||!digits([x.title,displayName(x.owner),identity(x.owner).handle,x.id].join(' ')).toLowerCase().includes(q))continue
  const row=node('div',null,'roomRow')
  const go=btn(x.count>=x.cap?tr('تکمیل'):uiLanguage==='en'?'Join':'ورود',join);go.disabled=x.count>=x.cap&&room?.id!==x.id
  studio.roomCard(row,x,go)
  rooms.append(row)
 }
 if(!rooms.children.length)empty(rooms,q?tr('نتیجه‌ای پیدا نشد'):scope==='live'?tr('فعلاً کسی در اتاق‌ها نیست'):tr('هنوز اتاقی اینجا نیست'),q?tr('نام یا کد دیگری را جست‌وجو کن.'):can(8)?tr('یک اتاق بساز یا با کد شش‌رقمی وارد شو.'):tr('با کد شش‌رقمی وارد اتاق شو.'))
 if(!rooms.children.length&&/^\d{6}$/.test(q))rooms.firstElementChild.append(btn(tr('ورود با همین کد'),()=>openInvite(q)))
 studio.rooms()
 if(!mine.children.length)mine.append(node('small',tr('اتاقی نساخته‌ای')))
}
for(const button of document.querySelectorAll('#tabs button'))button.onclick=()=>{
 scope=button.dataset.scope
 for(const el of button.parentNode.children)el.setAttribute('aria-pressed',String(el===button))
 list()
}
function renderPeer(){
 const host=$('dmDetails'),friend=me.friends.find(f=>f.name===dmName&&f.accepted)
 host.hidden=inCallView()||!friend||!peerCard
 host.replaceChildren()
 if(host.hidden)return
 const p={...identity(dmName),...peerCard}
 if(!friend.online)p.presence='offline'
 drawCard(host,p)
 profileLink(host.querySelector('.pfLarge'),dmName)
 profileLink(host.querySelector('.pfName'),dmName)
 const more=pfAction(tr('نمایش پروفایل'),'user-round',()=>openProfile(p.name))
 host.append(more)
}
function directory(){
 renderPeer()
 const box=$('personList'),active=inCallView()
 box.replaceChildren()
 if(active){
  const voice=node('section',null,'voiceRoster')
  voice.append(node('h4',tr('اعضای تماس')+' — '+number(people.length)))
  for(const f of people){
   const item=node('div',null,'person'),info=node('div')
   const state=f.speaking?tr('در حال صحبت'):f.audio?tr('میکروفون روشن'):tr('میکروفون خاموش')
   info.append(styledName('b',identity(f.name,true)),node('small',state))
   item.append(profileLink(avatar(f.name,true),f.name,true),profileLink(info,f.name,true),pinButton(f),symbol(f.audio?'mic':'mic-off'))
   if(room.gid&&canEject(f)){
    const eject=btn('',()=>ejectFromCall(f))
    eject.className='disconnectMember'
    toolIcon(eject,(uiLanguage==='fa'?'خارج کردن از تماس':'Disconnect from call')+' · '+displayName(f.name,true),'remove-user')
    item.lastElementChild.replaceWith(eject)
   }
   item.dataset.voice=f.name
   item.classList.toggle('speaking',!!f.speaking)
   voice.append(item)
  }
  box.append(voice)
 }
 if(room)studio.voice()
 if(community.active()){
  const roster=node('section',null,'channelRoster')
  community.members(roster);box.append(roster)
 }else if(!active){
  const group=me.friends.filter(f=>f.accepted&&f.online)
  box.append(node('h4',tr('دوستان آنلاین')+' — '+number(group.length)))
  for(const f of group){
   const item=node('div',null,'person'),info=node('div'),p=identity(f.name)
   info.append(styledName('b',p),node('small',statusLine(p,true)))
   const go=btn('',()=>send('dm',{name:f.name}),36)
   go.setAttribute('aria-label',tr('پیام به ')+displayName(f.name));decorate(go,'messages-square')
   item.append(profileLink(avatar(f.name),f.name),profileLink(info,f.name),go)
   box.append(item)
  }
  if(!group.length)box.append(node('p',can(32)?tr('وقتی دوستانت آنلاین شوند، اینجا می‌بینی‌شان.'):tr('دسترسی دوستان برای این حساب فعال نیست.')))
 }
 access()
}
$('filter').oninput=list
$('request').onsubmit=e=>{e.preventDefault();send('friend',{action:'add',handle:$('friend').value.trim().normalize('NFKC').toLowerCase()})}
function friends(){
 const contacts=$('contacts'),dms=$('dms')
 $('pendingList').replaceChildren();contacts.replaceChildren();dms.replaceChildren();$('threadList').replaceChildren()
 for(const f of me.friends){
  const name=f.name,open=()=>send('dm',{name})
  const row=node('div',null,'user')
  const manage=action=>send('friend',{name,action})
  const p=identity(name),label=node('b',p.display)
  label.replaceChildren(styledName('span',p),node('small','@'+p.handle))
  row.append(profileLink(avatar(name),name),profileLink(label,name))
  if(f.accepted){
   const contact=btn('',open,36),face=avatar(name)
   contact.append(styledName('bdi',p))
   face.classList.add(f.online?'online':'offline')
   contact.title='@'+p.handle+' · '+statusLine(p,f.online)
   contact.prepend(face);contact.dataset.friend=name;dms.append(contact)
   const thread=btn('',open,36),desc=node('div')
   desc.append(styledName('b',p),node('small',statusLine(p,f.online)))
   thread.append(face.cloneNode(true),desc,symbol('messages-square'));$('threadList').append(thread)
   studio.thread(f,thread,desc,contact)
   row.append(btn(tr('پیام خصوصی'),open,36),btn(tr('حذف دوستی'),()=>{if(confirm(tr('دوستی با ')+p.display+tr(' حذف شود؟')))manage('remove')}))
  }else if(f.initiator===me.name)row.append(btn(tr('لغو درخواست'),()=>manage('remove')))
  else row.append(btn(tr('پذیرش'),()=>manage('accept')),btn(tr('رد'),()=>manage('remove')))
  row.dataset.kind=f.accepted?f.online?'online':'offline':'pending'
  if(f.accepted)contacts.append(row)
  else $('pendingList').append(row)
 }
 if(!me.friends.length)empty(contacts,tr('فهرست دوستانت خالی است'),tr('برای شروع، آیدی دوستت را وارد کن.'))
 if(!dms.children.length){
  dms.append(node('small',tr('هنوز گفت‌وگویی نداری')))
  empty($('threadList'),tr('هنوز گفت‌وگویی نداری'),tr('برای شروع، از بخش دوستان یک نفر را اضافه کن.'))
  const add=btn(uiLanguage==='fa'?'افزودن دوست':'Add friend',()=>{navigate('social');$('friend').focus()})
  add.className='primary';decorate(add,'user-plus');$('threadList').firstElementChild.append(add)
 }
 studio.friends()
 highlight()
}
function highlight(){
 for(const b of $('dms').children)b.classList.toggle('active',!!dmName&&b.dataset.friend===dmName)
}
function openChannel(m){
 community.clear()
 channel=m.id;first=null;chatPosition.reset()
 $('toast').hidden=true;$('messages').replaceChildren();$('older').hidden=true
 closeEmoji();loadDraft(m.id);$('title').textContent=!dmName?m.title+' · '+m.id:tr('گفت‌وگو با ')+displayName(dmName)
 setChannelProfile();setupCallView()
 page('channel');highlight();directory();access();fitComposer()
}
const messageDay=new Intl.DateTimeFormat(uiLocale,{dateStyle:'long'})
const messageTime=new Intl.DateTimeFormat(uiLocale,{hour:'2-digit',minute:'2-digit',hour12:false})
function messageRow(m){
 const el=node('div',null,'bubble'),body=node('div')
 el.classList.toggle('outgoing',m.sender===me.name)
 el.dataset.mid=m.id||''
 el.dataset.sender=m.sender;el.dataset.at=m.at;el.dataset.day=messageDay.format(m.at)
 const stamp=node('time',messageTime.format(m.at))
 stamp.dateTime=new Date(m.at).toISOString()
 stamp.title=el.dataset.day+' · '+stamp.textContent
 body.append(profileLabel(m.sender),stamp,richMessage(m.body))
 el.append(profileLink(avatar(m.sender,true),m.sender,true),body)
 return el
}
function groupRow(row){
 if(!row)return
 const prev=row.previousElementSibling
 const sameDay=prev?.dataset.day===row.dataset.day
 row.classList.toggle('dayStart',!sameDay)
 row.classList.toggle('continuation',sameDay&&row.dataset.sender===prev.dataset.sender&&row.dataset.at-prev.dataset.at<5*60000)
}
// Remember the reader's intent before a call, keyboard or composer changes the viewport.
const chatPosition=(()=>{
 const box=$('messages'),jump=$('jumpLatest')
 let follow=true,top=0,height=0
 function remember(){
  if(!box.clientHeight||height!==box.clientHeight)return
  top=box.scrollTop
  follow=box.scrollHeight-top-height<=20
  jump.hidden=follow
 }
 function restore(){
  height=box.clientHeight
  if(!height)return
  box.scrollTop=follow?box.scrollHeight:top
  remember()
 }
 function reset(){follow=true;top=0;jump.hidden=true}
 function latest(){reset();restore()}
 box.addEventListener('scroll',remember)
 new ResizeObserver(()=>{
  restore()
  if(height)jump.style.bottom=($('chat').getBoundingClientRect().bottom-box.getBoundingClientRect().bottom+6)+'px'
 }).observe(box)
 jump.onclick=latest
 return {restore,latest,reset,remember,following:()=>follow}
})()
function showMessages(items,older=false){
 const box=$('messages'),stick=chatPosition.following()
 const height=box.scrollHeight,top=box.scrollTop,firstRow=box.firstElementChild
 const rows=items.map(messageRow)
 if(older)box.prepend(...rows)
 else box.append(...rows)
 for(const row of rows)groupRow(row)
 if(older){groupRow(firstRow);box.scrollTop=top+box.scrollHeight-height;chatPosition.remember()}
 else if(stick)chatPosition.latest()
}
function fitComposer(){
 const field=$('text'),stick=chatPosition.following()
 field.style.height='auto'
 if(field.value)field.style.height=field.scrollHeight+'px'
 if(stick)chatPosition.latest()
}
// Only this signed-in tab owns these drafts. Each destination has its own text.
const drafts=new Map()
function loadDraft(id){
 $('text').value=drafts.get(id)||''
}
$('text').oninput=()=>{
 if(channel){
  if($('text').value)drafts.set(channel,$('text').value)
  else drafts.delete(channel)
 }
 fitComposer()
}
$('text').onkeydown=e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
  e.preventDefault()
  if(!e.repeat)$('chatForm').requestSubmit()
 }
}
$('chatForm').onsubmit=e=>{
 e.preventDefault();closeEmoji()
 if(ws?.readyState!==1||!can(4)||!$('text').value.trim())return
 send('message',{text:$('text').value,channel})
 drafts.delete(channel);$('text').value='';fitComposer()
 chatPosition.latest()
 $('text').focus({preventScroll:true})
}
$('older').onclick=()=>send('history',{channel,before:first})
$('leave').onclick=()=>send('leave')
function receive(m){
 // A slow reply must not reopen a view after the user has already moved on.
 if(m.viewSeq!==undefined&&m.viewSeq!==viewSeq)return
 if(m.type==='entered'||m.type==='left')localPeople.clear()
 if(m.profiles)remember(m.profiles,m.type!=='home'&&!!profileScope())
 switch(m.type){
 case 'matches':return studio.results(m)
 case 'speaking':speech.activity(m);community.speaker(m);return
 case 'groups':case 'groupState':case 'topic':case 'groupClosed':case 'groupSaved':return community.receive(m)
 case 'latency':return voicePing.reply(m.seq)
 case 'profileData':case 'profileChanged':case 'profileError':case 'noteSaved':return profileEvent(m)
 case 'panelTicket':
  if(me?.admin&&$('panelBox').open)$('panelFrame').contentWindow.postMessage({ticket:m.id},location.origin)
  break
 case 'notice':mobileBack.denied();soundcheck.dial(false);return toast(tr(m.text))
 case 'home':
  if(!me)mobileBack.start()
  me=m;$('panelOpen').hidden=$('prefsAdmin').hidden=!me.admin;$('gate').hidden=true;$('dash').hidden=false;$('key').value=''
  paintSelf();$('greet').textContent=tr('اتاق‌ها')
  list();friends();directory();access();studio.layout();break
 case 'friendSent':
  if($('friend').value.trim().normalize('NFKC').toLowerCase()===m.handle)$('friend').value=''
  if(m.added)toast(uiLanguage==='fa'?'درخواست دوستی ارسال شد.':'Friend request sent.')
  else toast(uiLanguage==='fa'?'این حساب در دوستان یا درخواست‌هایت هست.':'Already in your friends or requests.')
  break
 case 'dmClosed':drafts.delete(m.id);if(channel===m.id)navigate('inbox');break
 case 'roomView':if(room?.id===m.id){dmName=peerCard=null;openChannel(m)}break
 case 'dm':dmName=m.name;peerCard=m.card;openChannel(m);renderPeer();break
 case 'entered':
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  $('create').reset();$('enter').reset();previewInvite();incomingCall.stop()
  if(room)mediaReset(!!m.keepMic,true)
  peerCard=null;room=m;dmName=m.private?m.title:null
  if(m.switched)paint()
  if(m.gid)community.voice(true)
  else openChannel(m)
  callLog.start();soundcheck.entered(m);voicePing.start();renderPeer();break
 case 'left':{
  if(!room.private&&!room.gid)drafts.delete(room.id)
  const keep=!inCallView()||community.active()
  mediaReset();room=null;syncCallView()
  if(keep){
   $('leavePrompt').close();mobileBack.returned()
   if(community.active())community.voice(false)
   else directory()
  }else{dmName=peerCard=null;renderPeer();community.clear();channel=null;$('messages').replaceChildren();mobileBack.left()}
  }
  if(languagePending)location.reload();break
 case 'sounds':incomingCall.configure(m);break
 case 'ring':incomingCall.start(m);break
 case 'ringEnded':incomingCall.stop(m.id);break
 case 'message':
  studio.latest(m)
  if(channel===m.channel){showMessages([m]);incomingOverlay(m)}
  if(m.channel.startsWith('dm:')&&m.sender!==me.name&&(m.channel!==channel||document.hidden)&&identity(me.name).presence!=='dnd'&&!incomingCall.muted(m.sender)){
   incomingCall.message()
   if(m.channel!==channel)toast(tr('پیام جدید از ')+displayName(m.sender))
  }
  break
 case 'history':
  if(m.channel!==channel)return
  if(!m.older)chatPosition.reset()
  first=m.items[0]?.id;$('older').hidden=!first||m.items.length<60
  showMessages(m.items,m.older);studio.scrollHit(m)
  break
 default:if(room)return mediaReceive(m)
 }
}
if(mod){
 $('welcome').textContent=tr('ورود مدیر');$('hint').textContent=tr('با حساب مدیریت وارد اتاق‌ها شو.')
 $('mode').hidden=true;$('passwordLabel').textContent=tr('رمز مدیر');$('name').autocomplete='username'
}
function renderSignup(open){
 if(mod)return
 signupOpen=open===true
 const needsCode=reg&&!signupOpen
 $('codeLabel').hidden=!needsCode
 $('code').required=needsCode
 $('code').disabled=!needsCode
 if(!needsCode)$('code').value=''
 $('mode').textContent=reg?tr('قبلاً ثبت‌نام کرده‌ام'):signupOpen?tr('ثبت‌نام آزاد'):tr('ثبت‌نام با کد دعوت')
 if(reg)$('hint').textContent=tr('نام بدون فاصله و رمز حداقل ۱۰ کاراکتری انتخاب کن.')
 explainInvite()
}
async function refreshSignup(){
 if(mod||ws||$('login').hidden||$('submit').disabled)return
 try{
  const state=await sessionRequest()
  if(!ws&&!$('submit').disabled&&state.openSignup!==signupOpen)renderSignup(state.openSignup)
 }catch{} // Submission still enforces the current server setting.
}
window.addEventListener('focus',refreshSignup)
$('mode').onclick=()=>{
 reg=!reg
 $('key').autocomplete=reg?'new-password':'current-password'
 $('welcome').textContent=reg?tr('ساخت حساب'):tr('خوش برگشتی')
 $('hint').textContent=tr('با حساب شخصی وارد شو.')
 $('submit').textContent=reg?tr('ساخت حساب'):tr('ورود')
 renderSignup(signupOpen)
 if(reg)refreshSignup()
}
let queue=Promise.resolve()
function loginError(code){
 $('login').hidden=false
 toast(({4001:tr('اطلاعات ورود صحیح نیست.'),4003:tr('یک دقیقه دیگر تلاش کن.'),4004:tr('کد دعوت معتبر نیست یا اعتبار آن تمام شده.'),4005:tr('نام کاربری ۳ تا ۲۴ حرف یا عدد و رمز حداقل ۱۰ کاراکتر باشد.'),4006:tr('نام کاربری قبلاً ثبت شده.'),4008:tr('این حساب روی دستگاه دیگری فعال است.'),4009:tr('حساب تعلیق شده است.'),4011:tr('نشست پایان یافت.'),4013:tr('نشان حساب تغییر کرد. دوباره وارد شو.'),4014:tr('حساب در برگهٔ دیگری باز شد.')})[code]||tr('ارتباط قطع شد. صفحه را دوباره بارگذاری کن.'))
}
$('login').onsubmit=async e=>{
 e.preventDefault();if(ws||$('submit').disabled)return
 $('submit').disabled=$('mode').disabled=true
 try{
  const result=await sessionRequest({type:mod?'moderator':reg?'register':'join',name:$('name').value,key:mod?$('key').value.trim():$('key').value,code:reg&&!signupOpen?digits($('code').value):undefined})
  $('mode').disabled=false
  if(result.error===4004&&result.openSignup!==signupOpen){renderSignup(result.openSignup);$('hint').textContent=tr('روش ثبت‌نام تغییر کرد. فرم را بررسی و دوباره ارسال کن.');return}
  if(result.registered&&!result.signedIn){$('mode').click();$('code').value='';$('hint').textContent=tr('حساب ساخته شد. ورود را بزن.');return}
  if(!result.signedIn)return loginError(result.error)
  if(reg)$('mode').click()
  $('key').value=''
  connectAccount()
 }catch{loginError()}finally{$('submit').disabled=$('mode').disabled=false}
}
document.addEventListener('DOMContentLoaded',()=>sessionRequest().then(state=>{
 renderSignup(state.openSignup)
 if(mod?state.admin:state.signedIn)connectAccount()
 else $('login').hidden=false
}).catch(()=>loginError()),{once:true})
function connectAccount(){
 const s=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/call')
 s.onopen=()=>send('resume')
 s.onmessage=e=>{queue=queue.then(()=>{if(s===ws)return receive(JSON.parse(e.data))}).catch(()=>toast(tr('ارتباط رسانه برقرار نشد. دوباره وارد اتاق شو.')))}
 s.onclose=e=>{
  ws=null;$('login').hidden=false;$('submit').disabled=false
  if(me){
   $('panelBox').close();mediaReset();document.querySelectorAll('dialog[open]').forEach(d=>d.close())
   $('dash').hidden=true;$('gate').hidden=false;$('accountLine').replaceChildren();$('threadList').replaceChildren();incomingCall.reset()
   $('dms').replaceChildren();$('messages').replaceChildren();$('contacts').replaceChildren();$('pendingList').replaceChildren()
   drafts.clear();$('friend').value='';studio.reset();mobileBack.reset();community.reset();clearProfiles();peerCard=null;$('dmDetails').replaceChildren();$('dmDetails').hidden=true;me=room=channel=dmName=null;$('highlights').replaceChildren();$('voiceOptions').replaceChildren();page('lobby');closeEmoji();$('chatForm').reset();$('create').reset();$('enter').reset()
  }
  $('sessionExit').hidden=[4009,4011,4013].includes(e.code)
  loginError(e.code)
 }
}
window.addEventListener('pagehide',()=>{incomingCall.reset();ws?.close();mediaReset()})
$('panelOpen').onclick=()=>{
 if(!me?.admin)return
 drawer(false)
 $('panelBox').showModal()
 $('panelFrame').src='/27-admin'
}
$('panelClose').onclick=()=>$('panelBox').close()
$('panelBox').onclose=()=>$('panelFrame').removeAttribute('src')
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==$('panelFrame').contentWindow||!me?.admin||!$('panelBox').open)return
 if(e.data?.readyPanel)send('openPanel')
 if(e.data?.closePanel)$('panelBox').close()
})

// Account controls and a single, public copy of the privacy information.
function showSettings(privacy=false){
 const dialog=$('settings')
 drawer(false);closeEmoji()
 if(compact.matches)membersOpen(false)
 $('prefsMain').hidden=privacy
 $('privacy').hidden=!privacy
 $('prefsBack').hidden=!privacy||!me
 $('clearRecent').hidden=!me
 $('clearStatus').textContent=''
 $('prefsTitle').textContent=privacy?tr('حریم شخصی'):tr('تنظیمات')
 if(me){
  accountProfile()
  $('lite').checked=liteMode()
 }
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 $('prefsClose').focus({preventScroll:true})
}
$('loginPrivacy').onclick=$('privacyOpen').onclick=()=>showSettings(true)
$('prefsBack').onclick=$('navSettings').onclick=$('settingsOpen').onclick=()=>showSettings()
$('prefsClose').onclick=()=>$('settings').close()
$('prefsLogout').onclick=signOut
$('prefsAdmin').onclick=()=>{$('settings').close();$('panelOpen').click()}
$('navRooms').onclick=()=>$('home').click()
$('navFriends').onclick=()=>$('friendsBtn').click()
$('navInbox').onclick=()=>navigate('inbox')
$('clearRecent').onclick=()=>{
 if(!me)return
 try{
  localStorage.removeItem('27-emotes-'+me.name)
  $('clearStatus').textContent=tr('فهرست اخیر این مرورگر پاک شد.')
 }catch{$('clearStatus').textContent=tr('مرورگر اجازهٔ پاک کردن را نداد.')}
}
function liteMode(){
 try{return localStorage.getItem('27-lite-'+me.name)==='1'}catch{return false}
}
$('lite').onchange=()=>{
 try{localStorage.setItem('27-lite-'+me.name,$('lite').checked?'1':'0')}
 catch{$('lite').checked=false;toast(tr('مرورگر اجازهٔ تغییر تنظیمات را نداد.'))}
}
function videoSettings(){
 return liteMode()?{width:{ideal:320},height:{ideal:180},frameRate:{ideal:10,max:12}}:
 {width:{ideal:640},height:{ideal:360},frameRate:{ideal:18,max:24}}
}
function showConsent(active){
 for(const d of document.querySelectorAll('dialog[open]'))d.close()
 drawer(false);closeEmoji()
 if(compact.matches)membersOpen(false)
 $('text').blur()
 $('consent').classList.toggle('recording',active)
 $('no').textContent=active?tr('توقف ضبط'):me.admin?tr('لغو درخواست'):tr('رد')
}
// Some mobile keyboards shrink only the visual viewport, leaving the layout viewport unchanged.
const vv=window.visualViewport
let viewportFrame
function fitScreen(){
 cancelAnimationFrame(viewportFrame)
 viewportFrame=requestAnimationFrame(()=>{
  if(!vv||vv.scale!==1)return
  const root=document.documentElement
  const nearEnd=chatPosition.following()
  root.style.setProperty('--visibleHeight',Math.round(vv.height)+'px')
  root.style.setProperty('--screenTop',Math.round(vv.offsetTop)+'px')
  $('dash').classList.toggle('shortView',vv.height<=500)
  if(nearEnd)chatPosition.latest()
 })
}
vv?.addEventListener('resize',fitScreen)
vv?.addEventListener('scroll',fitScreen)
window.addEventListener('resize',fitScreen)
fitScreen()
