const community=(()=>{
 let groups=[],current=null,mode
 const active=()=>!!current
 const manager=()=>current?.role==='owner'||current?.role==='mod'
 const roleLabel=r=>({owner:tr('مالک'),mod:tr('مدیر کانال'),member:tr('عضو')})[r]
 const act=(label,icon,fn,id)=>{
  const button=btn(label,fn)
  if(icon)decorate(button,icon)
  if(id)button.id=id
  return button
 }
 const request=(type,data={})=>send(type,{gid:current?.id,...data})
 const forms={
  groupCreate:['ساخت کانال','با کد دعوت، دوستانت را به این کانال اضافه کن.','ساخت کانال'],
  groupJoin:['پیوستن به کانال','کد را از مالک یا مدیر کانال بگیر.','پیوستن'],
  groupText:['ساخت چت‌روم','اعضای این کانال می‌توانند در این گفت‌وگو پیام بنویسند.','ساخت چت‌روم'],
  groupVoice:['ساخت ویس','با خروج آخرین نفر، تماس بسته می‌شود.','ساخت و ورود']
 }
 function form(type){
  if(room&&type!=='groupText')return toast(tr('اول از تماس فعلی خارج شوید.'))
  drawer(false);mode=type
  const [title,help,button]=forms[type].map(tr)
  $('groupSubmit').reset()
  $('groupFormTitle').textContent=title;$('groupHelp').textContent=help;$('submitGroup').textContent=button
  const joining=type==='groupJoin'
  $('groupTitleField').hidden=$('groupTitle').disabled=joining
  $('groupCodeField').hidden=$('groupCode').disabled=!joining
  $('groupCapField').hidden=$('groupCap').disabled=type!=='groupVoice'
  $('groupTitle').required=!joining;$('groupCode').required=joining;$('groupCap').required=type==='groupVoice'
  $('groupForm').showModal()
  $(joining?'groupCode':'groupTitle').focus()
 }
 $('groupSubmit').onsubmit=e=>{
  e.preventDefault()
  request(mode,{title:$('groupTitle').value.trim(),code:digits($('groupCode').value),cap:Number($('groupCap').value)})
 }
 $('quickGroup').onclick=$('createGroup').onclick=()=>form('groupCreate')
 $('joinGroup').onclick=()=>form('groupJoin')
 $('groupsBtn').onclick=$('navGroups').onclick=()=>navigate('groups')
 $('groupDrawer').onclick=()=>drawer(true)
 $('quickVoice').onclick=()=>form('groupVoice')
 function list(){
  const rail=$('groupRail'),box=$('groupList')
  rail.replaceChildren();box.replaceChildren()
  for(const g of groups){
   const open=()=>room&&room.gid!==g.id?toast(tr('اول از تماس فعلی خارج شوید.')):send('groupOpen',{gid:g.id})
   const initial=Array.from(g.title)[0].toUpperCase()
   const quick=btn(initial,open)
   quick.title=g.title;quick.setAttribute('aria-label',g.title);quick.classList.toggle('selected',current?.id===g.id)
   rail.append(quick)
   const row=btn('',open),info=node('div')
   info.append(node('b',g.title),node('small',roleLabel(g.role)))
   row.append(node('span',initial,'roomIcon'),info,symbol('chevron-left'));box.append(row)
  }
  if(!groups.length)empty(box,tr('هنوز کانالی نداری'),tr('یک کانال بساز یا با کد دعوت به کانال دوستانت بپیوند.'))
 }
 function clear(){
  current=null
  $('groupBar').hidden=$('groupNav').hidden=true
  $('normalNav').hidden=false
  $('groupPanel').close();$('groupPanelBody').replaceChildren()
  $('groupNav').replaceChildren()
  $('groupRail').querySelector('.selected')?.classList.remove('selected')
  $('channel').classList.remove('inGroup')
 }
 function reset(){groups=[];clear();list()}
 function members(box){
  const g=current
  box.append(node('h4',tr('اعضا')+' · '+number(g.members.length)))
  for(const p of g.members){
   const row=node('div',null,'person'),info=node('div'),face=avatar(p.name)
   face.classList.add(p.online?'online':'offline')
   info.append(styledName('b',identity(p.name)),node('small',roleLabel(p.role)))
   row.append(profileLink(face,p.name),profileLink(info,p.name))
   if(p.role!=='member')row.append(symbol(p.role==='owner'?'crown':'shield-check'))
   box.append(row)
  }
 }
 function panel(){
  drawer(false)
  const g=current,box=$('groupPanelBody')
  $('groupPanelTitle').textContent=g.title;box.replaceChildren()
  if(g.code){
   const code=node('code',g.code),line=node('div',null,'codeRow')
   code.dir='ltr';code.id='inviteToken'
   const copy=act(tr('کپی کد'),'copy',async()=>{
    try{await navigator.clipboard.writeText(g.code);toast(tr('کپی شد.'))}catch{toast(g.code)}
   })
   line.append(code,copy)
   if(g.role==='owner'){
    const rotate=act('','refresh-cw',()=>{
     if(confirm(tr('کد قبلی کانال باطل شود؟')))request('groupRotate')
    },'rotateInvite')
    rotate.title=tr('تغییر کد دعوت');rotate.setAttribute('aria-label',rotate.title);line.append(rotate)
   }
   box.append(node('h4',tr('کد دعوت کانال')),line)
  }
  box.append(node('h4',tr('اعضا')+' · '+number(g.members.length)))
  for(const p of g.members){
   const row=node('div',null,'memberRow'),info=node('div')
   info.append(styledName('b',identity(p.name)),node('small','@'+identity(p.name).handle))
   row.append(profileLink(avatar(p.name),p.name),info)
   if(g.role==='owner'&&p.role!=='owner'){
    const select=node('select')
    for(const key of ['member','mod'])select.add(new Option(roleLabel(key),key))
    select.value=p.role;select.setAttribute('aria-label',tr('نقش')+' · '+displayName(p.name))
    select.onchange=()=>request('groupRole',{name:p.name,role:select.value})
    row.append(select)
   }else row.append(node('small',roleLabel(p.role)))
   if(g.role==='owner'&&p.role!=='owner'||g.role==='mod'&&p.role==='member'){
    const kick=act('','x',()=>{
     if(confirm(displayName(p.name)+' · '+tr('حذف عضو و تغییر کد دعوت؟')))request('groupKick',{name:p.name})
    })
    kick.title=tr('حذف عضو');kick.setAttribute('aria-label',kick.title);row.append(kick)
   }
   box.append(row)
  }
  if(manager()&&g.topics.length>1){
   box.append(node('h4',tr('گفت‌وگوها')))
   for(const t of g.topics){
    const row=node('div',null,'memberRow')
    row.append(node('b','# '+t.title),act(tr('حذف'),null,()=>{
     if(confirm(t.title+' · '+tr('گفت‌وگو و همهٔ پیام‌هایش حذف شوند؟')))request('groupDeleteText',{id:t.id})
    }));box.append(row)
   }
  }
  const owner=g.role==='owner'
  const exit=act(owner?tr('حذف کانال'):tr('ترک کانال'),'door-open',()=>{
   if(confirm(g.title+' · '+(owner?tr('کانال، گفت‌وگوها و همهٔ پیام‌ها حذف شوند؟'):tr('از کانال خارج می‌شوی؟'))))
    request(owner?'groupDelete':'groupLeave',{confirm:g.id})
  },'exitGroup')
  box.append(exit)
  if(!$('groupPanel').open)$('groupPanel').showModal()
 }
 function paint(){
  const g=current
  if(!g)return
  $('normalNav').hidden=true;$('groupNav').hidden=false
  const side=$('groupNav')
  side.replaceChildren()
  const back=act(tr('کانال‌ها'),'arrow-right',()=>navigate('groups'),'groupBack')
  const manage=act(g.title,'settings',panel,'groupManage')
  manage.title=tr('اعضا و تنظیمات')
  side.append(back,manage)
  if(g.code)side.append(act(tr('دعوت و نقش‌ها'),'user-plus',panel,'inviteMembers'))
  side.append(node('h4',tr('گفت‌وگوها')))
  for(const t of g.topics){
   const button=btn('',()=>request('groupOpen',{id:t.id}))
   button.className='topicLink';button.classList.toggle('active',t.id===channel)
   button.append(node('span','#'),node('bdi',t.title));side.append(button)
  }
  side.append(act(tr('ساخت چت‌روم'),'circle-plus',()=>form('groupText'),'addText'))
  side.append(node('h4',tr('صوتی و تصویری')))
  for(const v of g.calls){
   const entry=act(v.title,'volume-2',()=>request('groupVoice',{id:v.id}))
   entry.className='voiceLink';entry.classList.toggle('active',v.id===room?.id)
   entry.disabled=!!room||v.names.length>=v.cap
   entry.append(node('small',v.names.length+'/'+v.cap))
   side.append(entry)
   for(const name of v.names){
    const row=node('div',null,'voiceMember')
    row.append(avatar(name),styledName('bdi',identity(name)))
    side.append(profileLink(row,name))
   }
  }
  if(!room)side.append(act(tr('ساخت ویس'),'circle-plus',()=>form('groupVoice'),'addVoice'))
  const t=g.topics.find(x=>x.id===channel)
  if(t){
   $('title').textContent='# '+t.title
   $('text').placeholder=tr('پیام در ')+'#'+t.title+'…'
  }
  $('groupDrawer').textContent=room?.gid?room.title:g.title;decorate($('groupDrawer'),room?.gid?'volume-2':'hash')
  $('quickVoice').hidden=!!room
  if($('groupPanel').open)panel()
  if(room?.gid)for(const [name,tile] of tiles)updateEject(tile,people.find(p=>p.name===name))
 }
 function voice(on){
  $('call').hidden=!on;$('back').hidden=on
  $('share').hidden=$('callFriend').hidden=true
  $('rec').hidden=!on||!me.admin
  drawer(false);setupCallView();paint();directory();fitComposer()
 }
 function receive(m){
  if(m.type==='groups'){groups=m.groups;list();return}
  if(m.type==='groupClosed'){
   $('groupForm').close();navigate('groups');return
  }
  if(m.type==='groupState'){
   current=m
   if($('channel').classList.contains('inGroup')){paint();directory()}
   return
  }
  if(!current||current.id!==m.gid)return
  $('groupForm').close()
  first=null;$('messages').replaceChildren();$('older').hidden=true
  if(channel!==m.id){
   $('text').value='';$('floatFeed').replaceChildren()
  }
  channel=m.id;dmName=peerCard=null
  $('channel').classList.add('inGroup');$('groupBar').hidden=false
  $('callFriend').hidden=$('share').hidden=true;$('call').hidden=!room
  $('back').hidden=!!room
  $('title').classList.remove('profileLink');$('title').onclick=$('title').onkeydown=null
  for(const attr of ['title','tabindex','aria-label','role'])$('title').removeAttribute(attr)
  closeEmoji();setupCallView();page('channel')
  paint();list();directory();highlight();fitComposer()
 }
 function canRemove(name){
  if(!current||!room?.gid)return false
  const other=current.members.find(m=>m.name===name)
  return current.role==='owner'||other?.role==='member'&&(manager()||room.owner===me.name)
 }
 return {receive,active,members,clear,reset,voice,canRemove}
})()

// WebRTC measures a different path for each peer. Show the median, or
// label the WebSocket round trip explicitly while no peer has data.
const voicePing=(()=>{
 const badge=$('latency')
 let seq=0,stamp=0,timer,media=false
 function show(ms,direct){
  const n=Math.max(0,Math.round(ms))
  badge.querySelector('span').textContent=n+' ms'
  badge.dataset.quality=n<100?'good':n<220?'fair':'poor'
  badge.title=direct?tr('پینگ تماس · میانهٔ اتصال‌های مستقیم'):tr('پینگ سرور')
  badge.dataset.source=direct?'rtc':'server'
  badge.setAttribute('aria-label',badge.title+' · '+n+' ms')
 }
 async function sample(){
  const id=++seq
  stamp=performance.now();media=false
  send('latency',{seq:id})
  const results=await Promise.all([...peers.values()].map(async p=>{
   try{
    const stats=await p.getStats()
    for(const entry of stats.values())if(entry.type==='transport'&&entry.selectedCandidatePairId){
     const rtt=stats.get(entry.selectedCandidatePairId)?.currentRoundTripTime
     if(Number.isFinite(rtt))return 1000*rtt
    }
    for(const entry of stats.values())if(entry.type==='candidate-pair'&&entry.nominated&&entry.state==='succeeded'&&Number.isFinite(entry.currentRoundTripTime))return 1000*entry.currentRoundTripTime
   }catch{}
  }))
  if(!room||id!==seq)return
  const times=results.filter(Number.isFinite).sort((a,b)=>a-b),n=times.length
  if(n){
   media=true;show((times[(n-1)>>1]+times[n>>1])/2,true)
  }
 }
 function stop(){clearInterval(timer);seq++;badge.hidden=true}
 function start(){
  stop();badge.hidden=false;badge.querySelector('span').textContent='– ms'
  delete badge.dataset.quality;badge.removeAttribute('title')
  sample();timer=setInterval(sample,4000)
 }
 function reply(id){if(id===seq&&room&&!media)show(performance.now()-stamp,false)}
 return {start,stop,reply}
})()
