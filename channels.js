const community=(()=>{
 let groups=[],current=null,mode
 const active=()=>!!current
 const viewing=gid=>current?.id===gid
 const manager=()=>current?.role==='owner'||current?.role==='mod'
 const roleLabel=r=>({owner:tr('مالک'),mod:tr('مدیر کانال'),member:tr('عضو')})[r]
 const act=(label,icon,fn,id)=>{
  const button=btn(label,fn)
  if(icon)decorate(button,icon)
  if(id)button.id=id
  return button
 }
 const request=(type,data={})=>send(type,{gid:current?.id,switchFrom:type==='groupVoice'?room?.id:undefined,...data})
 const forms={
  groupCreate:['ساخت کانال','با کد دعوت، دوستانت را به این کانال اضافه کن.','ساخت کانال'],
  groupJoin:['پیوستن به کانال','کد را از مالک یا مدیر کانال بگیر.','پیوستن'],
  groupText:['ساخت چت‌روم','اعضای این کانال می‌توانند در این گفت‌وگو پیام بنویسند.','ساخت چت‌روم'],
  groupVoice:['ساخت اتاق صوتی','با خروج آخرین نفر، تماس بسته می‌شود.','ساخت و ورود']
 }
 function form(type){
  drawer(false);mode=type
  const [title,help,button]=forms[type].map(tr)
  $('groupSubmit').reset()
  $('groupFormTitle').textContent=title;$('groupHelp').textContent=help;$('submitGroup').textContent=button
  const joining=type==='groupJoin'
  const lifetime=$('roomLifetime')
  lifetime.hidden=lifetime.disabled=!['groupText','groupVoice'].includes(type)
  if(!lifetime.hidden){
   $('groupSubmit').elements.lifetime.value=type==='groupText'?'saved':'temp'
   lifetime.onchange=lifetimeHelp
   lifetimeHelp()
  }
  $('groupTitleField').hidden=$('groupTitle').disabled=joining
  $('groupCodeField').hidden=$('groupCode').disabled=!joining
  $('groupCapField').hidden=$('groupCap').disabled=type!=='groupVoice'
  $('groupTitle').required=!joining;$('groupCode').required=joining;$('groupCap').required=type==='groupVoice'
  $('groupForm').showModal()
  $(joining?'groupCode':'groupTitle').focus()
 }
 function lifetimeHelp(){
  const saved=$('groupSubmit').elements.lifetime.value==='saved'
  $('groupHelp').textContent=tr(mode==='groupText'?
   (saved?'چت و پیام‌های آن تا زمان حذف باقی می‌مانند.':'با خروج آخرین نفر از این چت، چت و پیام‌هایش پاک می‌شوند.'):
   (saved?'ویس پس از خالی شدن هم برای تماس بعدی می‌ماند.':'با خروج آخرین نفر، تماس بسته می‌شود.'))
 }
 $('groupCode').oninput=()=>{
  const field=$('groupCode'),parsed=inviteCode(field.value)
  if(/^[a-f0-9]{12}$/i.test(parsed))field.value=parsed.toUpperCase()
 }
 $('groupSubmit').onsubmit=e=>{
  e.preventDefault()
  request(mode,{permanent:$('groupSubmit').elements.lifetime.value==='saved',title:$('groupTitle').value.trim(),code:digits($('groupCode').value),cap:Number($('groupCap').value)})
 }
 $('quickGroup').onclick=$('createGroup').onclick=()=>form('groupCreate')
 $('joinGroup').onclick=()=>form('groupJoin')
 $('groupsBtn').onclick=$('navGroups').onclick=()=>navigate('groups')
 $('groupDrawer').onclick=()=>drawer(true)
 function voiceOptions(){
  const list=$('voiceOptions'),focus=document.activeElement?.dataset.call
  list.replaceChildren()
  for(const v of current.calls){
   const b=act(v.title,'volume-2',()=>{
    $('voicePicker').close()
    request('groupVoice',{id:v.id})
   })
   b.disabled=v.id===room?.id||v.names.length>=v.cap
   b.dataset.call=v.id
   lifetimeTag(b,v)
   b.append(node('small',number(v.names.length)+' / '+number(v.cap)))
   list.append(b)
   if(focus===v.id)b.focus({preventScroll:true})
  }
  if(!current.calls.length)list.append(node('p',uiLanguage==='fa'?'هنوز اتاق صوتی وجود ندارد.':'No voice rooms yet.'))
 }
 $('quickVoice').onclick=()=>{voiceOptions();$('switchChoice').hidden=!local.audio?.enabled||!!room?.private;$('pickerMuted').checked=!!soundcheck.settings().switchMuted;$('voicePicker').showModal()}
 $('newVoiceRoom').onclick=()=>{$('voicePicker').close();form('groupVoice')}
 function list(){
  const rail=$('groupRail'),box=$('groupList')
  rail.replaceChildren();box.replaceChildren()
  for(const g of groups){
   const open=()=>room?.gid===g.id?resumeVoice():send('groupOpen',{gid:g.id})
   const initial=markOf(g)
   const quick=mark(btn(initial,open),g)
   quick.title=g.title;quick.setAttribute('aria-label',g.title);quick.classList.toggle('selected',current?.id===g.id)
   quick.append(node('bdi',g.title));rail.append(quick)
   const row=btn('',open),info=node('div')
   info.append(node('b',g.title),node('small',g.customRole||roleLabel(g.role)))
   row.append(mark(node('span',initial,'roomIcon'),g),info,symbol('chevron-left'));box.append(row)
  }
  studio.spaces(groups,current?.id)
  if(!groups.length)empty(box,tr('هنوز کانالی نداری'),tr('یک کانال بساز یا با کد دعوت به کانال دوستانت بپیوند.'))
 }
 function clear(){
  $('voicePicker').close();current=null;signature='';editing=null;query=''
  $('groupManage').hidden=true;$('spaceLabel').hidden=false
  $('groupManage').replaceChildren();$('groupManage').title=''
  for(const id of ['panelTabs','groupPanelTitle','channelMark'])$(id).replaceChildren()
  $('groupBar').hidden=$('groupNav').hidden=true
  $('normalNav').hidden=false
  $('groupPanel').close();$('groupPanelBody').replaceChildren()
  $('groupNav').replaceChildren()
  $('groupRail').querySelector('.selected')?.classList.remove('selected')
  $('channel').classList.remove('inGroup')
  studio.spaces(groups,null)
 }
 function reset(){groups=[];collapsed.clear();clear();list()}
 const collapsed=new Set()
 function members(box){
  const g=current
  const heading=node('h4'),toggle=btn(tr('اعضای کانال')+' — '+number(g.members.length),()=>{
   if(collapsed.has(g.id))collapsed.delete(g.id)
   else collapsed.add(g.id)
   render()
  })
  function render(){
   const fold=collapsed.has(g.id)
   toggle.setAttribute('aria-expanded',String(!fold));box.classList.toggle('foldMembers',fold)
  }
  decorate(toggle,'chevron-left');heading.append(toggle);box.append(heading);render()
  for(const p of g.members){
   const row=node('div',null,'person'),info=node('div'),face=avatar(p.name)
   face.classList.add(p.online?'online':'offline')
   row.dataset.voice=p.name;row.classList.toggle('speaking',g.calls.some(call=>call.speaking.includes(p.name)))
   info.append(styledName('b',identity(p.name)),roleTag(p))
   row.append(profileLink(face,p.name),profileLink(info,p.name))
   if(p.role!=='member')row.append(symbol(p.role==='owner'?'crown':'shield-check'))
   box.append(row)
  }
 }
 let section='overview',editing=null,signature='',query='',savedTimer
 const rights=[
  [1,'دیدن کد دعوت','کد کانال را ببیند و با دیگران به اشتراک بگذارد.'],
  [2,'مدیریت چت‌ها','گفت‌وگوها را تغییر نام دهد یا حذف کند.'],
  [4,'مدیریت ویس','اعضای عادی را از تماس خارج کند.'],
  [8,'حذف عضو','عضو عادی را حذف کند. کد دعوت هم تغییر می‌کند.'],
  [16,'ویرایش کانال','نام، نشان، رنگ و توضیح کانال را تغییر دهد.']
 ]
 const permits=flag=>manager()||!!(current.flags&flag)
 const badge=p=>current.roles.find(r=>r.id===p.badge)
 const colorOf=g=>g.accent||'#5865db'
 const markOf=g=>g.mark||Array.from(g.title)[0].toUpperCase()
 function mark(el,g){
  el.textContent=markOf(g)
  el.style.setProperty('--accent',colorOf(g))
  el.classList.toggle('longMark',Array.from(el.textContent).length>1)
  return el
 }
 function roleTag(p){
  const role=badge(p)
  const tag=node('small',role?.title||roleLabel(p.role),'roleTag')
  tag.style.setProperty('--role',role?.color||(p.role==='owner'?'#ffcd73':p.role==='mod'?'#8fafff':'#a0a5b6'))
  return tag
 }
 function field(title,input){
  const label=node('label',tr(title));label.append(input);return label
 }
 function input(id,value,max){
  const el=node('input');el.id=id;el.value=value||'';el.dir='auto';el.maxLength=max;el.autocomplete='off'
  return el
 }
 function colorPicker(id,value,change){
  const line=node('div',null,'accentPicker'),custom=input(id,value,7)
  custom.type='color';custom.setAttribute('aria-label',tr('رنگ دلخواه'))
  const buttons=[]
  function sync(){
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.color===custom.value))
   change(custom.value)
  }
  for(const hex of ['#5865db','#9757d0','#cf508e','#cf6552','#c68b38','#168963','#197fac']){
   const b=act('','check',()=>{custom.value=hex;sync()})
   b.style.backgroundColor=b.dataset.color=hex;b.setAttribute('aria-label',hex)
   buttons.push(b);line.append(b)
  }
  custom.oninput=sync;line.append(custom);sync()
  return line
 }
 function overview(box,g){
  const form=node('form'),preview=node('div',null,'channelPreview')
  const icon=mark(node('span',null,'channelIcon'),g),info=node('div'),heading=node('b',g.title)
  const own=g.members.find(p=>p.name===me.name)
  const rank=own&&badge(own)?.title||roleLabel(g.role)
  info.append(heading,node('small',rank+' · '+tr('اعضا')+' '+number(g.members.length)))
  preview.append(icon,info)
  if(permits(16)){
   const title=input('channelTitle',g.title,42),short=input('channelShort',g.mark,16),bio=node('textarea')
   title.required=true;short.placeholder=markOf(g)
   bio.dir='auto';bio.value=g.description||'';bio.rows=2;bio.maxLength=160;bio.id='channelDescription'
   const pair=node('div',null,'settingsPair')
   const read=()=>({title:title.value.trim()||g.title,mark:short.value.trim(),accent:$('channelColor')?.value||colorOf(g)})
   title.oninput=short.oninput=()=>{const draft=read();heading.textContent=draft.title;mark(icon,draft)}
   pair.append(field('نام کانال',title),field('نشان کوتاه',short))
   const colors=colorPicker('channelColor',colorOf(g),v=>icon.style.setProperty('--accent',v))
   const save=node('button',tr('ذخیرهٔ تغییرات'),'primary');save.id='saveChannel'
   form.append(preview,pair,field('توضیح کانال',bio),node('h4',tr('رنگ کانال')),colors,save)
   form.onsubmit=e=>{
    e.preventDefault()
    const draft=read()
    if(!title.value.trim()||(segmenter?[...segmenter.segment(draft.mark)]:Array.from(draft.mark)).length>3)return toast(tr('نام یا نشان کانال را بررسی کن.'))
    request('groupSettings',{...draft,description:bio.value.trim()})
   }
   box.append(form)
  }else{
   box.append(preview)
   if(g.description)box.append(node('p',g.description,'groupDescription'))
  }
  if(!manager())box.append(node('h4',tr('اختیارات من')),node('p',rights.filter(([bit])=>permits(bit)).map(([,label])=>tr(label)).join(' · ')||tr('بدون اختیار مدیریتی'),'groupDescription'))
  const owner=g.role==='owner'
  const exit=act(owner?tr('حذف کانال'):tr('ترک کانال'),'door-open',()=>{
   if(confirm(g.title+' · '+(owner?tr('کانال، گفت‌وگوها و همهٔ پیام‌ها حذف شوند؟'):tr('از کانال خارج می‌شوی؟'))))
    request(owner?'groupDelete':'groupLeave',{confirm:g.id})
  },'exitGroup')
  box.append(exit)
 }
 function roster(box,g){
  if(g.code){
   const code=node('code',g.code),line=node('div',null,'codeRow')
   code.dir='ltr';code.id='inviteToken'
   const copy=act(tr('کپی کد'),'copy',async()=>{
    try{await navigator.clipboard.writeText(g.code);toast(tr('کپی شد.'))}catch{toast(g.code)}
   })
   line.append(code,copy)
   const link=act('','messages-square',async()=>{
    try{await navigator.clipboard.writeText(location.origin+'/#join/'+g.code);toast(tr('کپی شد.'))}catch{toast(g.code)}
   })
   link.title=tr('کپی لینک دعوت');link.setAttribute('aria-label',link.title);line.append(link)
   if(g.role==='owner'){
    const rotate=act('','refresh-cw',()=>{
     if(confirm(tr('کد قبلی کانال باطل شود؟')))request('groupRotate')
    },'rotateInvite')
    rotate.title=tr('تغییر کد دعوت');rotate.setAttribute('aria-label',rotate.title);line.append(rotate)
   }
   box.append(node('h4',tr('کد دعوت کانال')),line)
  }
  const search=input('memberFilter',query,64)
  search.placeholder=tr('جست‌وجوی نام یا آیدی');search.setAttribute('aria-label',search.placeholder)
  const results=node('div')
  box.append(node('h4',tr('اعضا')+' · '+number(g.members.length)),search,results)
  function filter(){
   query=search.value
   results.replaceChildren()
   const q=query.toLowerCase().trim().replace(/^@/,'')
   for(const p of g.members){
    const who=identity(p.name)
    if(![who.display,who.handle].join(' ').toLowerCase().includes(q))continue
    const row=node('div',null,'memberRow'),info=node('div')
    info.append(styledName('b',who),node('small','@'+who.handle))
    row.append(profileLink(avatar(p.name),p.name),info)
    if(manager()&&p.role!=='owner'&&(g.role==='owner'||p.role==='member')){
     const select=node('select')
     for(const key of g.role==='owner'?['member','mod']:['member'])select.add(new Option(roleLabel(key),key))
     for(const role of g.roles)select.add(new Option(role.title,role.id))
     select.value=p.badge||p.role;select.setAttribute('aria-label',tr('نقش')+' · '+who.display)
     select.onchange=()=>{request('groupRole',{name:p.name,role:select.value});select.value=p.badge||p.role}
     row.append(select)
    }else row.append(roleTag(p))
    if(p.name!==me.name&&p.role!=='owner'&&(g.role==='owner'||p.role==='member'&&(manager()||!p.badge&&permits(8)))){
     const kick=act('','x',()=>{
      if(confirm(who.display+' · '+tr('حذف عضو و تغییر کد دعوت؟')))request('groupKick',{name:p.name})
     })
     kick.title=tr('حذف عضو');kick.setAttribute('aria-label',kick.title);row.append(kick)
    }
    results.append(row)
   }
   if(!results.children.length)results.append(node('p',tr('نتیجه‌ای پیدا نشد')))
  }
  search.oninput=filter;filter()
 }
 function roleEditor(box,g){
  const role=g.roles.find(r=>r.id===editing)
  if(editing===null||editing&&!role){
   const head=node('div',null,'sectionHead')
   head.append(node('h4',tr('نقش‌های کانال')),act(tr('نقش جدید'),'circle-plus',()=>{editing='';panel(true)},'addRole'))
   box.append(head)
   for(const item of [{title:tr('مالک'),color:'#ffcd73',key:'owner',help:'کنترل کامل کانال و تعیین مدیران'},{title:tr('مدیر کانال'),color:'#8fafff',key:'mod',help:'مدیریت کانال، نقش‌های سفارشی و اعضای عادی'},...g.roles,{title:tr('عضو'),color:'#a0a5b6',key:'member',help:'گفت‌وگو، تماس و ساخت چت و ویس'}]){
    const row=node('div',null,'memberRow roleLine'),title=node('div'),dot=node('i')
    dot.style.backgroundColor=item.color
    const count=g.members.filter(p=>item.id?p.badge===item.id:p.role===item.key&&!p.badge).length
    title.append(node('b',item.title),node('small',item.help?tr(item.help):rights.filter(([bit])=>bit&item.flags).map(([,label])=>tr(label)).join(' · ')||tr('بدون اختیار مدیریتی')))
    row.append(dot,title,node('small',number(count)))
    if(item.id)row.append(act(tr('ویرایش'),null,()=>{editing=item.id;panel(true)}))
    box.append(row)
   }
   return
  }
  const form=node('form'),name=input('roleTitle',role?.title,24)
  name.required=true;name.placeholder=tr('نام نقش')
  const sample=node('div',null,'sectionHead'),chip=node('b',name.value||tr('نقش جدید'),'roleTag')
  const back=act(tr('بازگشت'),'arrow-right',()=>{editing=null;panel(true)},'rolesBack')
  sample.append(chip,back)
  name.oninput=()=>chip.textContent=name.value.trim()||tr('نقش جدید')
  form.append(sample,field('نام نقش',name),colorPicker('roleColor',role?.color||'#168963',v=>chip.style.setProperty('--role',v)),node('h4',tr('دسترسی‌های مدیریتی')))
  const permissions=node('div',null,'permissionList')
  for(const [bit,label,help] of rights){
   const row=node('label'),title=node('div',tr(label)),check=node('input')
   title.append(node('small',tr(help)));check.type='checkbox';check.checked=!!(role?.flags&bit);check.value=bit
   row.append(title,check);permissions.append(row)
  }
  const actions=node('div',null,'groupButtons')
  if(role)actions.append(act(tr('حذف نقش'),null,()=>{
   if(confirm(tr('نقش حذف شود و دارندگان آن به عضو عادی برگردند؟')))request('groupDeleteRole',{id:role.id})
  },'deleteRole'))
  const save=node('button',tr('ذخیرهٔ تغییرات'),'primary');save.id='saveRole'
  const effect=node('small',null,'roleEffect')
  const previewRights=()=>{
   const selected=rights.filter(([bit])=>permissions.querySelector('input[value="'+bit+'"]').checked)
   effect.textContent=(selected.map(([,label])=>tr(label)).join(' · ')||tr('بدون اختیار مدیریتی'))+' — '+tr('فقط مالک یا مدیر کانال می‌تواند دارندهٔ نقش را از کانال یا تماس خارج کند.')
  }
  permissions.onchange=previewRights;previewRights()
  actions.append(save);form.append(permissions,effect,actions)
  form.onsubmit=e=>{
   e.preventDefault()
   let flags=0
   for(const el of permissions.querySelectorAll('input:checked'))flags|=Number(el.value)
   request('groupSaveRole',{id:editing,title:name.value.trim(),color:$('roleColor').value,flags})
  }
  box.append(form)
 }
 function chats(box,g){
  if(permits(2))box.append(node('h4',tr('گفت‌وگوها')))
  for(const t of permits(2)?g.topics:[]){
   const row=node('form',null,'topicForm'),title=input('',t.title,42)
   row.dataset.topic=t.id
   title.required=true;title.setAttribute('aria-label',tr('نام گفت‌وگو'))
   const save=node('button',tr('ذخیره'),'primary')
   save.disabled=true
   title.oninput=()=>{
    const draft=title.value.trim()
    save.disabled=!draft||draft===t.title
    title.setCustomValidity(g.topics.some(other=>other.id!==t.id&&other.title.toLowerCase()===draft.toLowerCase())?tr('نام دیگری انتخاب کن.'):'')
   }
   row.append(title,save)
   if(!t.permanent||g.topics.filter(x=>x.permanent).length>1){
    const remove=act('','x',()=>{
     if(confirm(t.title+' · '+tr('گفت‌وگو و همهٔ پیام‌هایش حذف شوند؟')))request('groupDeleteText',{id:t.id})
    })
    remove.title=tr('حذف');remove.setAttribute('aria-label',remove.title);row.append(remove)
   }
   row.onsubmit=e=>{e.preventDefault();if(!save.disabled)request('groupRenameText',{id:t.id,title:title.value.trim()})}
   box.append(row)
  }
  const saved=g.calls.filter(v=>v.permanent&&(manager()||v.owner===me.name))
  if(saved.length)box.append(node('h4',tr('ویس‌های دائمی')))
  for(const v of saved){
   const row=node('div',null,'memberRow')
   const remove=act(tr('حذف'),null,()=>{
    if(confirm(v.title+' · '+tr('ویس دائمی حذف شود؟')))request('groupDeleteVoice',{id:v.id})
   })
   remove.disabled=!!v.names.length
   if(remove.disabled)remove.title=tr('فقط ویس خالی را می‌توان حذف کرد.')
   row.dataset.voiceId=v.id
   row.append(node('b',v.title),node('small',v.names.length+'/'+v.cap),remove)
   box.append(row)
  }
 }
 function showSettingsTab(id){
  $('panelSaved').hidden=true
  section=id;editing=null;query='';drawer(false);panel(true)
 }
 function panel(force=false){
  const g=current,box=$('groupPanelBody'),dialog=$('groupPanel')
  const tabs=[['overview','نمای کلی',overview],['members','اعضا',roster]]
  if(manager())tabs.push(['roles','نقش‌ها',roleEditor])
  if(permits(2)||g.calls.some(v=>v.permanent&&v.owner===me.name))tabs.push(['chats','اتاق‌ها',chats])
  if(!tabs.some(t=>t[0]===section))section='overview'
  // Don't discard an in-progress edit when someone joins or starts a call.
  const scoped=section==='overview'?[g.description,g.mark,g.accent]:
   section==='chats'?[g.topics,g.calls.filter(v=>v.permanent).map(v=>[v.id,v.owner,v.title,v.cap])]:section==='roles'&&editing!==null?g.roles.find(r=>r.id===editing):
   [g.code,g.roles,g.members.map(p=>[p.name,p.role,p.badge])]
  const snapshot=JSON.stringify([g.id,g.role,g.flags,g.title,section,editing,scoped])
  if(!force&&snapshot===signature){
   if(section==='chats')for(const row of box.querySelectorAll('[data-voice-id]')){
    const v=g.calls.find(x=>x.id===row.dataset.voiceId)
    if(v){
     row.querySelector('small').textContent=v.names.length+'/'+v.cap
     const del=row.querySelector('button')
     del.disabled=!!v.names.length;del.title=del.disabled?tr('فقط ویس خالی را می‌توان حذف کرد.'):''
    }
   }
   return
  }
  const dirty=new Map()
  if(!force&&section==='chats')for(const row of box.querySelectorAll('.topicForm')){
   const field=row.querySelector('input')
   if(!row.querySelector('button.primary').disabled||document.activeElement===field)
    dirty.set(row.dataset.topic,{text:field.value,start:field.selectionStart,end:field.selectionEnd,focus:document.activeElement===field})
  }
  signature=snapshot
  const top=box.scrollTop
  $('groupPanelTitle').textContent=g.title
  mark($('channelMark'),g)
  $('panelTabs').replaceChildren();box.replaceChildren()
  for(const [id,title,render] of tabs){
   const tab=btn(tr(title),()=>showSettingsTab(id))
   tab.dataset.section=id;tab.setAttribute('aria-pressed',String(id===section))
   $('panelTabs').append(tab)
   if(id===section)render(box,g)
  }
  if(!dialog.open)dialog.showModal()
  for(const row of box.querySelectorAll('.topicForm')){
   const draft=dirty.get(row.dataset.topic)
   if(!draft)continue
   const field=row.querySelector('input')
   field.value=draft.text;field.oninput()
   if(draft.focus){field.focus({preventScroll:true});field.setSelectionRange(draft.start,draft.end)}
  }
  box.scrollTop=force?0:top
 }
 $('groupManage').onclick=()=>showSettingsTab('overview')

 function lifetimeTag(el,item){
  const label=tr(item.permanent?'دائمی':'موقت')
  el.title=item.title+' · '+label
  el.dataset.lifetime=item.permanent?'saved':'temp'
  if(!item.permanent){
   const clock=symbol('clock-3');clock.classList.add('tempClock')
   el.append(clock)
  }
 }
 function paint(){
  const g=current
  if(!g)return
  $('normalNav').hidden=true;$('groupNav').hidden=false
  const side=$('groupNav')
  side.replaceChildren()
  const back=act(tr('کانال‌ها'),'arrow-right',()=>navigate('groups'),'groupBack')
  $('spaceLabel').hidden=true
  const manage=$('groupManage')
  manage.hidden=false;manage.title=g.title+' · '+tr('اعضا و تنظیمات')
  manage.replaceChildren(node('bdi',g.title),symbol('settings'))
  side.append(back,act(tr('پیام‌های خصوصی'),'messages-square',()=>navigate('inbox'),'groupInbox'))
  if(g.code)side.append(act(tr(manager()?'دعوت و نقش‌ها':'دعوت اعضا'),'user-plus',()=>showSettingsTab('members'),'inviteMembers'))
  side.append(node('h4',tr('گفت‌وگوها')))
  for(const t of g.topics){
   const button=btn('',()=>request('groupOpen',{id:t.id}))
   button.className='topicLink';button.classList.toggle('active',t.id===channel)
   button.append(node('span','#'),node('bdi',t.title));lifetimeTag(button,t);side.append(button)
  }
  side.append(act(tr('ساخت چت‌روم'),'circle-plus',()=>form('groupText'),'addText'))
  side.append(node('h4',tr('صوتی و تصویری')))
  const hint=node('small',tr('میکروفونت در اتاق بعدی هم روشن می‌ماند.'))
  hint.id='switchHint';hint.hidden=!local.audio?.enabled||!!room?.private||soundcheck.settings().switchMuted;side.append(hint)
  for(const v of g.calls){
   const entry=act(v.title,'volume-2',()=>request('groupVoice',{id:v.id}))
   entry.className='voiceLink';entry.classList.toggle('active',v.id===room?.id)
   entry.disabled=v.id===room?.id||v.names.length>=v.cap
   lifetimeTag(entry,v)
   entry.append(node('small',v.names.length+'/'+v.cap))
   side.append(entry)
   for(const name of v.names){
    const row=node('div',null,'voiceMember')
    row.dataset.voice=name;row.dataset.call=v.id;row.classList.toggle('speaking',v.speaking.includes(name))
    row.append(avatar(name),styledName('bdi',identity(name)))
    side.append(profileLink(row,name))
   }
  }
  side.append(act(tr('ساخت اتاق صوتی'),'circle-plus',()=>form('groupVoice'),'addVoice'))
  const t=g.topics.find(x=>x.id===channel)
  if(t){
   $('title').textContent='# '+t.title
   $('text').placeholder=tr('پیام در ')+'#'+t.title+'…'
  }
  $('groupDrawer').textContent=g.title;decorate($('groupDrawer'),'spaces')
  if($('voicePicker').open)voiceOptions()
  $('quickVoice').hidden=false
  if($('groupPanel').open)panel()
  if(viewing(room?.gid))for(const [name,tile] of tiles)updateEject(tile,people.find(p=>p.name===name))
 }
 function voice(on){
  syncCallView()
  drawer(false);setupCallView();paint();directory();fitComposer();studio.layout()
 }
 function speaker(m){
  const v=current?.calls.find(call=>call.id===m.room)
  if(!v||!v.names.includes(m.name))return
  v.speaking=v.speaking.filter(name=>name!==m.name)
  if(m.on)v.speaking.push(m.name)
  for(const row of $('groupNav').querySelectorAll('.voiceMember')){
   if(row.dataset.call===v.id&&row.dataset.voice===m.name)row.classList.toggle('speaking',m.on)
  }
  for(const row of $('personList').querySelectorAll('.channelRoster .person')){
   if(row.dataset.voice===m.name)row.classList.toggle('speaking',m.on)
  }
 }
 function receive(m){
  if(m.type==='groupSaved'){
   if(current?.id===m.gid){
    editing=null;signature=''
    const notice=$('panelSaved')
    notice.textContent=tr('تغییرات ذخیره شد.');notice.hidden=false
    clearTimeout(savedTimer);savedTimer=setTimeout(()=>notice.hidden=true,2200)
   }
   return
  }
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
  $('groupForm').close();$('find').close()
  first=null;chatPosition.reset();$('messages').replaceChildren();$('older').hidden=true
  if(channel!==m.id){
   loadDraft(m.id);$('floatFeed').replaceChildren()
  }
  channel=m.id;dmName=peerCard=null
  $('channel').classList.add('inGroup');$('groupBar').hidden=false
  $('title').classList.remove('profileLink');$('title').onclick=$('title').onkeydown=null
  for(const attr of ['title','tabindex','aria-label','role'])$('title').removeAttribute(attr)
  closeEmoji();setupCallView();page('channel')
  paint();list();directory();highlight();fitComposer()
 }
 function canRemove(name){
  if(!current||!room?.gid||!viewing(room.gid))return false
  const other=current.members.find(m=>m.name===name)
  return current.role==='owner'||other?.role==='member'&&(manager()||!other.badge&&(permits(4)||room.owner===me.name))
 }
 return {speaker,receive,active,viewing,members,clear,reset,voice,canRemove,
  currentId:()=>current?.id,hasGroup:gid=>groups.some(g=>g.id===gid)}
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
    try{callLog.sample(p,stats)}catch{}
    for(const entry of stats.values())if(entry.type==='transport'&&entry.selectedCandidatePairId){
     const rtt=stats.get(entry.selectedCandidatePairId)?.currentRoundTripTime
     if(Number.isFinite(rtt))return 1000*rtt
    }
    for(const entry of stats.values())if(entry.type==='candidate-pair'&&entry.nominated&&entry.state==='succeeded'&&Number.isFinite(entry.currentRoundTripTime))return 1000*entry.currentRoundTripTime
   }catch(e){if(room&&id===seq)callLog.error('stats',e)}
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
