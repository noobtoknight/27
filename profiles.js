const globalPeople=new Map(),localPeople=new Map()
const profileScope=()=>room?.permanent&&!room.private?room.id:''
const identity=(name,scoped=false)=>(scoped&&localPeople.get(name))||globalPeople.get(name)||{name,display:name,handle:name}
const displayName=(name,scoped=false)=>identity(name,scoped).display
const remember=(items,scoped)=>{for(const p of items)(scoped?localPeople:globalPeople).set(p.name,p)}
const pfStatusNames={online:tr('آنلاین'),idle:tr('دور از دسترس'),dnd:tr('مزاحم نشو'),invisible:tr('نامرئی'),offline:tr('آفلاین')}
const currentStatus=p=>p.until&&Date.now()>=p.until?'':p.status
const statusLine=(p,online)=>currentStatus(p)||(online?pfStatusNames[p.presence]:tr('آفلاین'))
const photoURL=id=>'/profile-image/'+id
const pfAction=(label,icon,fn,bit)=>{
 const b=btn(label,fn,bit)
 if(icon)decorate(b,icon)
 return b
}
for(const el of document.querySelectorAll('[data-icon]'))decorate(el,el.dataset.icon)
for(const el of document.querySelectorAll('.pfClose'))el.onclick=()=>el.closest('dialog').close()
function pfColors(el,p){
 el.style.setProperty('--tone',p.theme||'#8571eb')
 el.style.setProperty('--tint',p.accent||'#e5a5d6')
 return el
}
// Brighten very dark choices against the profile and message backgrounds.
function readableInk(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16))
 const light=.2126*r+.7152*g+.0722*b
 if(light>=158)return hex
 const mix=(158-light)/(255-light)
 return 'rgb('+[r,g,b].map(n=>Math.round(n+(255-n)*mix)).join(',')+')'
}
function styleName(el,p,style=p.font||'normal'){
 el.classList.add('pfName')
 el.dataset.font=style
 el.dataset.size=p.size||'medium'
 el.style.setProperty('--first',readableInk(p.ink||'#edeaff'))
 el.style.setProperty('--second',readableInk(p.ink2||'#8fdcff'))
 el.style.setProperty('--weight',p.weight||'700')
 el.style.setProperty('--angle',(p.angle||'110')+'deg')
 return el
}
function styledName(tag,p){
 const el=node(tag,p.display)
 el.dir='auto'
 return styleName(el,p)
}
function profileAvatar(p){
 const a=pfColors(node('div',null,'avatar'),p)
 if(p.avatar){
  const img=node('img');img.src=photoURL(p.avatar);img.alt='';img.loading='lazy'
  a.append(img)
 }else{
  const name=p.display.trim()
  const letter=(segmenter?segmenter.segment(name).containing(0)?.segment:Array.from(name)[0])||'?'
  const upper=letter.toUpperCase()
  const initial=node('strong',upper.length>letter.length?letter:upper,'monogram')
  initial.dir='auto'
  if(/\p{Extended_Pictographic}/u.test(letter))initial.classList.add('pictograph')
  a.append(initial)
 }
 a.dataset.frame=p.frame||'none'
 if(p.frame&&p.frame!=='none'){
  const deco=node('i')
  if(p.frame!=='cat')deco.append(symbol(({orbit:'star',heart:'heart',crown:'crown',bloom:'sparkles'})[p.frame]))
  a.append(deco)
 }
 a.dataset.presence=p.presence||'online'
 return a
}
function profileLink(el,name,scoped=false){
 const p=identity(name,scoped)
 el.classList.add('profileLink');el.title='@'+p.handle
 el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',tr('پروفایل ')+p.display+' @'+p.handle)
 el.onclick=()=>openProfile(name,scoped?profileScope():'')
 el.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();el.click()}}
 return el
}
function profileLabel(name){
 const p=identity(name,true),b=styledName('b',p)
 b.dir='auto'
 if(p.rank==='Admin'){const badge=symbol('shield-check');badge.classList.add('adminMark');b.append(badge)}
 return profileLink(b,name,true)
}
function accountProfile(){
 const info=node('div'),p=identity(me.name)
 info.append(styledName('b',p),node('small','@'+p.handle))
 $('accountLine').replaceChildren(avatar(me.name),info,symbol('chevron-left'))
 profileLink($('accountLine'),me.name)
}
function paintSelf(){
 const p=identity(me.name)
 styleName($('username'),p).textContent=p.display
 $('rank').textContent='@'+p.handle
 const av=avatar(me.name);av.id='initial';$('initial').replaceWith(av)
 $('myProfile').title=tr('پروفایل ')+p.display+' @'+p.handle
 $('myProfile').setAttribute('aria-label',$('myProfile').title)
 if($('settings').open)accountProfile()
 if(location.hash.startsWith('#u/')){
  const handle=location.hash.slice(3)
  history.replaceState(history.state,'',location.pathname)
  try{send('getProfile',{handle:decodeURIComponent(handle)})}catch{}
 }
}
function setChannelProfile(){
 const title=$('title')
 if(dmName){
  const info=styledName('span',identity(dmName))
  info.dir='auto'
  const face=avatar(dmName)
  face.classList.add(me.friends.some(f=>f.name===dmName&&f.online)?'online':'offline')
  title.replaceChildren(face,info)
  profileLink(title,dmName)
 }else{
  title.classList.remove('profileLink');title.onclick=title.onkeydown=null
  title.prepend(symbol('volume-2'))
  for(const key of ['tabindex','role','aria-label','title'])title.removeAttribute(key)
 }
 $('text').placeholder=can(4)?(dmName?tr('پیام به ')+displayName(dmName)+'…':room?tr('پیام در ')+room.title+'…':tr('پیام بنویس…')):tr('سطح دسترسی کافی نیست')
}
function paintTile(x,tile){
 const label=tile.querySelector(':scope>span')
 label.textContent=(x.rank==='Admin'?tr('مدیر · '):x.rank==='Darling'?'♥ ':'')+displayName(x.name,true)+(x.name===me.name?tr(' (شما)'):'')+(x.audio?'':tr(' · بی‌صدا'))
 profileLink(label,x.name,true)
}
function clearProfiles(){
 globalPeople.clear();localPeople.clear();pfDraft=null;lastStyleSample=''
 for(const el of $('nameGallery').querySelectorAll('bdi'))el.textContent=''
 for(const id of ['viewCard','viewExtra','previewCard','recentAvatar','recentBanner'])$(id).replaceChildren()
 $('profileForm').reset()
}
function repaintPerson(name){
 if(name===dmName)setChannelProfile()
 const x=people.find(u=>u.name===name)
 if(x&&tiles.has(name)){
  const tile=tiles.get(name);paintTile(x,tile)
  tile.querySelector('.avatar').replaceWith(profileLink(avatar(name,true),name,true))
 }
 for(const row of $('messages').children)if(row.dataset.sender===name){
  row.querySelector('.avatar').replaceWith(profileLink(avatar(name,true),name,true))
  row.querySelector('b').replaceWith(profileLabel(name))
 }
}
function openProfile(name,scope='',edit=false){
 if(!me)return
 drawer(false);closeEmoji()
 send('getProfile',{name,scope,edit})
}
$('myProfileMenu').onclick=$('myProfile').onclick=()=>openProfile(me.name)
$('profileSettings').onclick=$('editMe').onclick=()=>openProfile(me.name,'',true)
$('findUser').onclick=()=>studio.search()
window.addEventListener('hashchange',()=>{if(me)paintSelf()})
function profileEvent(m){
 if(m.type==='profileError'){
  $('pfSave').disabled=false
  if($('profileEdit').open)$('pfError').textContent=tr(m.text)
  else toast(tr(m.text))
  return
 }
 if(m.type==='noteSaved')return toast(tr('یادداشت ذخیره شد.'))
 if(m.type==='profileChanged'){
  if(m.card&&m.person.name===dmName)peerCard=m.card
  remember([m.person],false)
  if(m.local)remember([m.local],true)
  repaintPerson(m.person.name)
  return
 }
 $('profileFind').close()
 if(m.edit)return editProfile(m.p,m.scope)
 $('settings').close()
 if(m.saved){$('profileEdit').close();$('pfSave').disabled=false}
 showProfile(m.p,m.scope)
 if(m.saved)toast(tr('پروفایل به‌روز شد.'))
}
async function copyProfile(value){
 try{await navigator.clipboard.writeText(value);toast(tr('کپی شد.'))}catch{toast(value)}
}
function drawCard(host,p,preview=false){
 const card=pfColors(node('div',null,'pfCard'),p)
 const banner=node('div',null,'pfBanner')
 banner.style.backgroundColor=p.solid||p.theme
 if(p.banner)banner.style.backgroundImage='url('+photoURL(p.banner)+')'
 const body=node('div',null,'pfContent'),line=node('div',null,'pfIntro'),av=profileAvatar(p)
 av.classList.add('pfLarge');av.title=pfStatusNames[p.presence]
 const rank=node('div',p.rank==='Admin'?tr('مدیر'):p.rank==='Member'?tr('عضو'):p.rank==='Custom'?tr('سفارشی'):p.rank,'pfBadge')
 rank.prepend(symbol(p.rank==='Admin'?'shield-check':p.rank==='Darling'?'heart':'user-round'))
 line.append(av,rank)
 if(preview){
  for(const [el,kind,title] of [[banner,'banner',tr('تغییر بنر')],[av,'avatar',tr('تغییر عکس')]]){
   const b=pfAction('',kind==='banner'?'image':'user-round-cog',()=>chooseFile(kind))
   b.className='pfIcon pfChange';b.title=title;b.setAttribute('aria-label',title);el.append(b)
  }
 }
 const title=styledName('h2',p)
 const sub=node('div',null,'pfByline')
 const tag=pfAction('@'+p.handle,'copy',()=>copyProfile('@'+p.handle))
 tag.dir='ltr';tag.title=tr('کپی آیدی');sub.append(tag)
 if(p.pronouns)sub.append(node('span',p.pronouns))
 body.append(line,title,sub)
 if(currentStatus(p)){
  const status=node('div',null,'pfStatus')
  status.append(richMessage(currentStatus(p)));body.append(status)
 }
 const info=node('div',null,'pfDescription')
 if(p.bio){
  const bio=richMessage(p.bio);bio.dir='auto';bio.className='pfBio'
  info.append(node('h4',tr('دربارهٔ من')),bio)
 }
 if(p.tags.length){
  const tags=node('div',null,'pfTags')
  for(const t of p.tags)tags.append(node('span',t))
  info.append(tags)
 }
 for(const url of p.links){
  if(!URL.canParse(url)||new URL(url).protocol!=='https:')continue
  const link=node('a',new URL(url).host)
  link.href=url;link.rel='noopener noreferrer nofollow';link.target='_blank';link.dir='ltr';link.title=url
  link.prepend(symbol('globe'));info.append(link)
 }
 if(p.created){
  const since=node('small',tr('عضو از ')+new Date(p.created).toLocaleDateString(uiLocale,{dateStyle:'long'}),'pfSince')
  since.prepend(symbol('clock-3'));info.append(since)
 }
 body.append(info);card.append(banner,body);host.replaceChildren(card)
}
function showProfile(p,scope){
 const view=$('profileView'),extra=$('viewExtra'),mine=p.name===me.name
 drawCard($('viewCard'),p)
 const actions=node('div',null,'pfActions');extra.replaceChildren(actions)
 const close=()=>view.close()
 const act=(title,icon,fn,bit)=>{
  const b=pfAction(title,icon,fn,bit);actions.append(b);return b
 }
 if(mine){
  act(scope?tr('ویرایش در این اتاق'):tr('ویرایش پروفایل'),'edit',()=>openProfile(me.name,scope,true)).className='primary'
 }else{
  const f=me.friends.find(x=>x.name===p.name)
  const friend=action=>{send('friend',{action,name:p.name});close()}
  if(f?.accepted){
   act(tr('پیام'),'messages-square',()=>{close();send('dm',{name:p.name})},36).className='primary'
   act(tr('تماس'),'phone',()=>{if(room)return toast(tr('ابتدا تماس را ترک کن.'));close();send('callFriend',{name:p.name})},68)
  }else if(!f){
   const b=act(tr('درخواست دوستی'),'user-plus',()=>friend('add'),32);b.disabled=!p.canFriend
  }else if(f.initiator===me.name)act(tr('لغو درخواست'),'x',()=>friend('remove'))
  else{act(tr('پذیرش'),'check',()=>friend('accept'));act(tr('رد'),'x',()=>friend('remove'))}
 }
 if(!mine){
  const mute=act('','volume-2',()=>send('mute',{name:p.name,muted:!incomingCall.muted(p.name)}))
  mute.id='muteUser';mute.dataset.user=p.name
  incomingCall.updateMute()
 }
 if(profileScope()&&(mine||people.some(x=>x.name===p.name))){
  const swap=pfAction(scope?tr('دیدن پروفایل اصلی'):tr('پروفایل این اتاق'),'user-switch',()=>openProfile(p.name,scope?'':profileScope()))
  swap.className='pfSwap';extra.append(swap)
 }
 if(!mine){
  if(p.mutual.length){
   const mutual=node('div',null,'pfMutual')
   mutual.append(node('h4',tr('دوستان مشترک · ')+number(p.mutual.length)))
   for(const u of p.mutual){
    const b=pfAction(u.display,null,()=>openProfile(u.name));b.prepend(profileAvatar(u));mutual.append(b)
   }
   extra.append(mutual)
  }
  const note=node('details'),input=node('textarea')
  input.rows=2;input.value=p.note;input.maxLength=256;input.placeholder=tr('فقط خودت می‌بینی');input.dir='auto'
  note.append(node('summary',tr('یادداشت شخصی')),input,pfAction(tr('ذخیرهٔ یادداشت'),'check',()=>send('profileNote',{name:p.name,note:input.value})))
  extra.append(note)
 }
 access()
 if(!view.open)view.showModal()
 view.scrollTop=0
}
let pfDraft,pfRoom='',uploadKind,crop
const fields=['Display','Handle','Pronouns','Status','Presence','Bio','Theme','Accent','Solid','Font','Ink','Ink2','Weight','Size','Angle']
const palettes=[['#8571eb','#e5a5d6'],['#3059c9','#62d5ff'],['#136c65','#86ead2'],['#b13964','#ffb391'],['#9049df','#56b7fe'],['#494c59','#c5ceda']]
const pfLinks=Array.from({length:3},(_,i)=>{
 const link=node('input');link.type='url';link.dir='ltr';link.placeholder='https://';link.maxLength=240
 link.setAttribute('aria-label',tr('لینک ')+number(i+1));$('pfLinks').append(link);return link
})
const nameStyles={normal:'ساده',gradient:'دورنگ',glow:'هاله',marker:'هایلایت'}
const inkPairs=[
 ['Lilac','یاسی','#f3eaff','#ae92ff'],['Lagoon','فیروزه‌ای','#86ffe2','#73b4ff'],
 ['Peach','هلویی','#ffe2a6','#ff89b4'],['Lime','لیمویی','#e8ff95','#66efbf'],
 ['Orchid','ارکیده','#ffa6ef','#a392ff'],['Ice','یخی','#f1f7ff','#8fdcff']
]
for(const [en,fa,a,b] of inkPairs){
 const chip=btn('',()=>{$('pfInk').value=a;$('pfInk2').value=b;updatePreview()})
 chip.title=uiLanguage==='fa'?fa:en;chip.setAttribute('aria-label',chip.title)
 chip.dataset.pair=a+b;chip.style.setProperty('--a',a);chip.style.setProperty('--b',b)
 $('inkPairs').append(chip)
}
let bannerMode='solid'
function setBannerMode(mode){
 bannerMode=mode
 updatePreview()
}
$('solidMode').onclick=()=>setBannerMode('solid')
$('imageMode').onclick=()=>setBannerMode('image')
$('solidHex').oninput=e=>{
 const value=e.target.value.trim().replace(/^#/,'')
 const valid=/^[a-f0-9]{6}$/i.test(value)
 e.target.setAttribute('aria-invalid',String(!valid))
 if(valid)$('pfSolid').value='#'+value
}
$('pfSolid').oninput=()=>$('solidHex').removeAttribute('aria-invalid')
$('resetName').onclick=()=>{
 for(const [key,value] of Object.entries({Font:'normal',Ink:'#edeaff',Ink2:'#8fdcff',Weight:'700',Size:'medium',Angle:'110'}))$('pf'+key).value=value
 updatePreview()
}
function buildNameGallery(current){
 $('nameGallery').replaceChildren()
 lastStyleSample=''
 const styles={...nameStyles}
 if(current&&!Object.hasOwn(styles,current))styles[current]='سبک قبلی من'
 for(const [id,label] of Object.entries(styles)){
  const button=btn('',()=>{$('pfFont').value=id;updatePreview()})
  button.dataset.value=id
  button.setAttribute('aria-label',tr(label))
  const example=node('bdi',null,'pfName')
  button.append(example,node('small',tr(label)),symbol('check'))
  $('nameGallery').append(button)
 }
}
let lastStyleSample=''
function updateStyleTools(){
 const solid=bannerMode==='solid'
 $('solidMode').setAttribute('aria-pressed',String(solid))
 $('imageMode').setAttribute('aria-pressed',String(!solid))
 $('solidTools').hidden=!solid;$('bannerTools').hidden=solid
 $('solidDot').style.backgroundColor=pfDraft.solid
 if(!solid)$('solidHex').removeAttribute('aria-invalid')
 if(document.activeElement!==$('solidHex')&&!$('solidHex').matches('[aria-invalid=true]'))$('solidHex').value=pfDraft.solid.toUpperCase()
 $('angleRow').hidden=!['gradient','prism','chrome'].includes(pfDraft.font)
 $('pfInk2').closest('label').hidden=['normal','classic','mono'].includes(pfDraft.font)
 const signature=JSON.stringify([pfDraft.display,pfDraft.ink,pfDraft.ink2,pfDraft.weight,pfDraft.font,pfDraft.angle])
 if(lastStyleSample===signature)return
 lastStyleSample=signature
 $('inkPairs').classList.toggle('single',$('pfInk2').closest('label').hidden)
 for(const chip of $('inkPairs').children){
  const active=$('inkPairs').classList.contains('single')?chip.dataset.pair.startsWith(pfDraft.ink):chip.dataset.pair===pfDraft.ink+pfDraft.ink2
  chip.setAttribute('aria-pressed',String(active))
 }
 for(const button of $('nameGallery').children){
  const style=button.dataset.value
  button.setAttribute('aria-pressed',String(style===pfDraft.font))
  const example=button.firstElementChild
  example.textContent=pfDraft.display.trim()||tr('نام نمایشی')
  styleName(example,pfDraft,style)
 }
}
function updatePreview(){
 if(!pfDraft)return
 $('pfError').textContent=''
 for(const key of fields)pfDraft[key.toLowerCase()]=$('pf'+key).value
 pfDraft.minutes=Number($('pfMinutes').value)
 pfDraft.until=pfDraft.minutes===-1?pfDraft.originalUntil:0
 pfDraft.links=pfLinks.map(l=>l.value.trim()).filter(Boolean)
 pfDraft.tags=$('pfTags').value.split(/[,،]/).map(t=>t.trim()).filter(Boolean)
 $('bioCount').textContent=number(pfDraft.bio.length)+' / '+number(300)
 $('pfPresenceHelp').textContent=({dnd:tr('تماس ورودی و اعلان پیام خصوصی بی‌صدا می‌شوند.'),invisible:tr('در فهرست دوستان آفلاین دیده می‌شوی. حضورت در اتاق مشخص است.')})[pfDraft.presence]||''
 updateStyleTools()
 drawCard($('previewCard'),{...pfDraft,banner:bannerMode==='image'?pfDraft.banner:'',display:pfDraft.display.trim()||tr('نام نمایشی'),handle:pfDraft.handle.replace(/^@/,'')},true)
 for(const el of document.querySelectorAll('#pfLook [data-value]')){
  el.setAttribute('aria-pressed',String(el.dataset.value===({swatches:pfDraft.theme+pfDraft.accent,frames:pfDraft.frame})[el.parentElement.id]))
 }
}
function selectTab(id){
 for(const b of $('pfTabs').children){
  const active=b.dataset.tab===id
  $(b.dataset.tab).hidden=!active
  b.setAttribute('aria-pressed',String(active))
 }
 $('pfFields').scrollTop=0;$('pfBody').scrollTop=0
}
for(const b of $('pfTabs').children)b.onclick=()=>selectTab(b.dataset.tab)
function pfChoice(where,label,value,fn,icon){
 const b=pfAction('',icon,()=>{fn();updatePreview()})
 b.title=label;b.setAttribute('aria-label',label);b.dataset.value=value;$(where).append(b)
 return b
}
for(const [theme,accent] of palettes){
 const b=pfChoice('swatches',tr('انتخاب رنگ ')+theme,theme+accent,()=>{$('pfTheme').value=theme;$('pfAccent').value=accent})
 b.style.background='linear-gradient(135deg,'+theme+','+accent+')'
}
for(const [v,t,icon] of [['none',tr('بدون قاب'),'x'],['orbit',tr('مدار'),'star'],['cat',tr('گربه'),'paw-print'],['heart',tr('قلب'),'heart'],['crown',tr('تاج'),'crown'],['bloom',tr('درخشش'),'sparkles']]){
 pfChoice('frames',t,v,()=>{pfDraft.frame=v},icon)
}
for(const c of ['🎧','🌙','💜','🎮','💻','☕','🎵','🐾']){
 const b=btn(c,()=>{const el=$('pfStatus');el.value=c+' '+el.value.replace(/^\S+\s/u,t=>/\p{Extended_Pictographic}/u.test(t)?'':t).slice(0,89-c.length);updatePreview()})
 $('pfEmojis').append(b)
}
function recentPhotos(){
 for(const kind of ['avatar','banner']){
  const row=$(kind==='avatar'?'recentAvatar':'recentBanner')
  row.replaceChildren()
  const list=pfDraft.recent.filter(x=>x.kind===kind).slice(0,3)
  if(!list.length&&!pfDraft[kind])continue
  row.append(node('small',kind==='avatar'?tr('عکس‌های اخیر'):tr('بنرهای اخیر')))
  for(const item of list){
   const b=btn('',()=>{
    pfDraft[kind]=item.id
    if(kind==='banner')bannerMode='image'
    updatePreview()
   })
   b.style.backgroundImage='url('+photoURL(item.id)+')';b.setAttribute('aria-label',tr('انتخاب تصویر قبلی'))
   row.append(b)
  }
  row.append(pfAction(tr('حذف'),'x',()=>{
   pfDraft[kind]=''
   if(kind==='banner')bannerMode='solid'
   updatePreview()
  }))
 }
}
function showProfilePreview(open){
 $('previewToggle').setAttribute('aria-expanded',String(open))
 $('pfBody').classList.toggle('previewCollapsed',!open)
 $('pfBody').scrollTop=0
}
$('previewToggle').onclick=()=>showProfilePreview($('previewToggle').getAttribute('aria-expanded')!=='true')
function editProfile(p,scope){
 showProfilePreview(false)
 $('profileView').close()
 pfDraft={...p,originalUntil:p.until};pfRoom=scope;bannerMode=p.banner?'image':'solid'
 $('solidHex').removeAttribute('aria-invalid')
 $('profileForm').classList.toggle('scoped',!!scope)
 $('editTitle').textContent=scope?tr('پروفایل اتاق ')+room.title:tr('ویرایش پروفایل')
 $('pfLogin').textContent=tr('نام ورودت ')+me.name+tr(' می‌ماند. آیدی ۳ تا ۲۴ حرف، عدد، خط تیره یا زیرخط است.')
 for(const key of fields)$('pf'+key).value=p[key.toLowerCase()]
 $('pfTags').value=p.tags.join('، ')
 pfLinks.forEach((el,i)=>{el.value=p.links[i]||'';el.hidden=i>0&&!el.value})
 $('moreLink').hidden=pfLinks.every(el=>!el.hidden)
 $('pfMinutes').value=p.until?'-1':'0'
 $('pfMinutes').firstElementChild.hidden=!p.until
 $('resetRoomProfile').hidden=!scope||!p.custom
 $('pfSave').disabled=false
 buildNameGallery(p.font);selectTab('pfBasic');recentPhotos();updatePreview()
 $('profileEdit').showModal();$('pfBody').scrollTop=0
}
$('profileForm').oninput=updatePreview
$('profileForm').onchange=updatePreview
$('profileForm').noValidate=true
$('profileForm').onsubmit=e=>{
 e.preventDefault()
 if($('pfSave').disabled)return
 updatePreview()
 if(!pfRoom&&pfLinks.some(l=>l.value&&(!l.validity.valid||!/^https:\/\//i.test(l.value)))){
  selectTab('pfInfo');$('pfError').textContent=tr('لینک باید با https:// شروع شود.');return
 }
 if(bannerMode==='solid'&&$('solidHex').matches('[aria-invalid=true]')){
  selectTab('pfLook');$('pfError').textContent=tr('کد رنگ شش‌رقمی وارد کن.');$('solidHex').focus();return
 }
 if(bannerMode==='image'&&!pfDraft.banner){
  selectTab('pfLook');$('pfError').textContent=tr('یک تصویر انتخاب کن یا رنگ یکدست را بزن.');return
 }
 const data={...pfDraft,banner:bannerMode==='image'?pfDraft.banner:''};delete data.recent
 $('pfSave').disabled=true;send('saveProfile',{scope:pfRoom,data})
}
$('resetRoomProfile').onclick=()=>{if(confirm(tr('ظاهر اختصاصی این اتاق حذف شود؟')))send('resetRoomProfile',{scope:pfRoom})}
function chooseFile(kind){
 uploadKind=kind;$('pfFile').value='';$('pfFile').click()
}
$('changeAvatar').onclick=()=>chooseFile('avatar')
$('changeBanner').onclick=()=>chooseFile('banner')
$('pfFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 if(!['image/jpeg','image/webp','image/png','image/gif'].includes(file.type)||file.size>6*1024*1024)return toast(tr('یک تصویر معتبر تا ۶ مگابایت انتخاب کن.'))
 const img=$('cropImage')
 img.src=URL.createObjectURL(file)
 try{await img.decode()}catch{URL.revokeObjectURL(img.src);return toast(tr('تصویر خوانده نشد.'))}
 crop={x:.5,y:.5,file}
 $('zoom').value=1
 $('cropTitle').textContent=uploadKind==='avatar'?tr('تنظیم عکس پروفایل'):tr('تنظیم بنر')
 $('cropWindow').classList.toggle('round',uploadKind==='avatar')
 $('pfCrop').showModal();renderCrop()
}
function renderCrop(){
 if(!crop)return
 const box=$('cropWindow'),img=$('cropImage')
 const w=box.clientWidth,h=box.clientHeight,scale=Math.max(w/img.naturalWidth,h/img.naturalHeight)*Number($('zoom').value)
 crop.dx=img.naturalWidth*scale-w;crop.dy=img.naturalHeight*scale-h
 img.style.width=w+crop.dx+'px';img.style.height=h+crop.dy+'px'
 img.style.transform='translate('+(-crop.dx*crop.x)+'px,'+(-crop.dy*crop.y)+'px)'
}
$('zoom').oninput=renderCrop
new ResizeObserver(renderCrop).observe($('cropWindow'))
$('cropWindow').onpointerdown=e=>{
 e.currentTarget.setPointerCapture(e.pointerId)
 crop.drag={left:e.clientX,top:e.clientY,x:crop.x,y:crop.y}
}
$('cropWindow').onpointermove=e=>{
 if(!crop?.drag||!e.currentTarget.hasPointerCapture(e.pointerId))return
 const d=crop.drag,unit=v=>Math.min(1,Math.max(0,v))
 if(crop.dx>0)crop.x=unit(d.x+(d.left-e.clientX)/crop.dx)
 if(crop.dy>0)crop.y=unit(d.y+(d.top-e.clientY)/crop.dy)
 renderCrop()
}
$('pfCrop').onclose=()=>{
 URL.revokeObjectURL($('cropImage').src);$('cropImage').removeAttribute('src');crop=null
}
$('applyCrop').onclick=async()=>{
 const b=$('applyCrop'),current=crop
 b.disabled=true;b.textContent=tr('در حال آماده‌سازی…')
 try{
  const result=await fetch('/profile-image/'+uploadKind,{method:'POST',headers:{'X-Crop':[$('zoom').value,crop.x,crop.y].join(',')},body:crop.file,signal:AbortSignal.timeout(30000)})
  if(current!==crop)return
  if(!result.ok)return toast(result.status===429?tr('یک دقیقه دیگر تلاش کن.'):result.status===413?tr('حجم یا تعداد فریم زیاد است. تصویر سبک‌تری انتخاب کن.'):tr('تصویر پردازش نشد. تصویر دیگری انتخاب کن.'))
  const {id}=await result.json()
  if(current!==crop)return
  if(uploadKind==='banner')bannerMode='image'
  pfDraft[uploadKind]=id;pfDraft.recent.unshift({id,kind:uploadKind})
  $('pfCrop').close();recentPhotos();updatePreview()
 }catch{toast(tr('ارسال تصویر انجام نشد. دوباره امتحان کن.'))}
 finally{b.disabled=false;b.textContent=tr('تأیید برش')}
}
setInterval(()=>{
 if(!me)return
 let expired=false
 for(const map of [globalPeople,localPeople])for(const p of map.values()){
  if(p.until&&p.until<=Date.now()){p.status='';p.until=0;expired=true}
 }
 if(expired){friends();directory()}
},15000)
