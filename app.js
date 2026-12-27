const $=id=>document.getElementById(id)
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const btn=(text,fn,bit)=>{const b=node('button',text);b.type='button';b.onclick=fn;if(bit)b.dataset.bit=bit;return b}
const digits=t=>t.trim().replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
let ws,me,room,dmName,channel,reg=false,toastTimer,ringTimer,first
const mod=location.pathname==='/moderator'
const can=bit=>(me.rights&bit)===bit
const send=(type,data={})=>{if(ws?.readyState===1)ws.send(JSON.stringify({type,...data}))}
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
function page(id){
 for(const p of ['lobby','channel','social'])$(p).hidden=p!==id
 $('breadcrumb').textContent=({lobby:'خانه',social:'دوستان',channel:'گفت‌وگو'})[id]
 $('home').className=id==='lobby'?'active':''
 $('friendsBtn').classList.toggle('active',id==='social')
 document.querySelector('aside').classList.remove('show')
}
function navigate(id){
 if(room){toast('برای جابه‌جایی، ابتدا تماس را ترک کن.');return}
 if(id!=='channel'){channel=dmName=null;$('messages').replaceChildren();send('home')}
 page(id)
}
$('home').onclick=()=>navigate('lobby')
$('friendsBtn').onclick=()=>navigate('social')
$('menu').onclick=()=>document.querySelector('aside').classList.toggle('show')
$('logout').onclick=()=>location.reload()
$('back').onclick=()=>navigate('lobby')
$('new').onclick=()=>$('make').showModal()
$('join').onclick=()=>$('find').showModal()
document.querySelectorAll('.cancel').forEach(b=>b.onclick=()=>b.closest('dialog').close())
$('create').onsubmit=e=>{
 e.preventDefault();send('create',{title:$('roomName').value,cap:Number($('cap').value),password:$('pass').value,permanent:$('perm').checked})
}
$('enter').onsubmit=e=>{e.preventDefault();send('enter',{id:digits($('roomId').value),password:$('roomKey').value})}
$('share').onclick=async()=>{try{await navigator.clipboard.writeText(room.id);toast('کد اتاق کپی شد')}catch{toast(room.id)}}
function list(){
 const rooms=$('rooms'),mine=$('mine')
 rooms.replaceChildren();mine.replaceChildren()
 const q=$('filter').value.toLowerCase().trim()
 for(const x of me.rooms){
  const join=()=>room?toast('ابتدا تماس فعلی را ترک کن.'):send('enter',{id:x.id,password:''})
  if(x.owner===me.name)mine.append(btn('# '+x.title,join))
  if(![x.title,x.owner,x.id].join(' ').toLowerCase().includes(q))continue
  const card=node('div',null,'card')
  card.append(node('span',(x.locked?'رمزدار':'عمومی')+' · '+(x.permanent?'دائمی':'موقت')+' · '+x.count+' / '+x.cap,'badge'),node('h2',x.title),node('small',x.owner+' · #'+x.id),btn(x.count>=x.cap?'تکمیل ظرفیت':'ورود به اتاق',join))
  rooms.append(card)
 }
 if(!rooms.children.length)rooms.append(node('p',q?'اتاقی پیدا نشد.':'هنوز اتاقی اینجا نیست.'))
}
$('filter').oninput=list
$('request').onsubmit=e=>{e.preventDefault();send('friend',{action:'add',name:$('friend').value.trim().normalize('NFKC').toLowerCase()});$('friend').value=''}
function friends(){
 const contacts=$('contacts'),dms=$('dms')
 contacts.replaceChildren();dms.replaceChildren()
 for(const f of me.friends){
  const name=f.name,open=()=>room?toast('ابتدا تماس را ترک کن.'):send('dm',{name})
  const row=node('div',null,'user')
  const manage=action=>send('friend',{name,action})
  row.append(node('div',name[0],'avatar'),node('b',name))
  if(f.accepted){
   dms.append(btn((f.online?'🟢 ':'○ ')+name,open,36))
   row.append(btn('پیام خصوصی',open,36),btn('حذف دوستی',()=>{if(confirm('دوستی با '+name+' حذف شود؟'))manage('remove')}))
  }else if(f.initiator===me.name)row.append(btn('لغو درخواست',()=>manage('remove')))
  else row.append(btn('پذیرش',()=>manage('accept')),btn('رد',()=>manage('remove')))
  contacts.append(row)
 }
 if(!contacts.children.length)contacts.append(node('p','برای شروع، نام کاربری دوستت را وارد کن.'))
}
function openChannel(m){
 channel=m.id;first=null
 $('messages').replaceChildren();$('older').hidden=true
 $('call').hidden=!room;$('back').hidden=!!room;$('share').hidden=!room||!!room.private
 $('callFriend').hidden=!!room;$('rec').hidden=!me.admin||!!room.private
 closeEmoji();$('text').value='';$('title').textContent=room&&!room.private?m.title+' · '+m.id:'گفت‌وگو با '+dmName
 $('policy').textContent=!can(4)?'سطح دسترسی کافی نیست':!room||room.permanent?'پیام‌های این گفتگو ذخیره می‌شوند.':'تاریخچه با بسته شدن اتاق پاک می‌شود.'
 page('channel');access()
}
function message(m,prepend=false){
 const el=node('div',null,'bubble'),body=node('div')
 body.append(node('b',m.sender),node('time',new Date(m.at).toLocaleString('fa-IR',{dateStyle:'short',timeStyle:'short'})),richMessage(m.body))
 el.append(node('div',m.sender[0],'avatar'),body)
 const box=$('messages')
 if(prepend)box.prepend(el);else{box.append(el);box.scrollTop=box.scrollHeight}
}
$('chatForm').onsubmit=e=>{e.preventDefault();closeEmoji();if(!can(4))return;send('message',{text:$('text').value,channel});$('text').value=''}
$('older').onclick=()=>send('history',{channel,before:first})
$('callFriend').onclick=()=>send('callFriend',{name:dmName})
$('leave').onclick=()=>send('leave')
$('reject').onclick=()=>$('ring').hidden=true
function receive(m){
 switch(m.type){
 case 'panelTicket':
  if(me?.admin&&$('panelBox').open)$('panelFrame').contentWindow.postMessage({ticket:m.id},location.origin)
  break
 case 'notice':return toast(m.text)
 case 'home':
  me=m;$('panelOpen').hidden=!me.admin;$('gate').hidden=true;$('dash').hidden=false;$('key').value=''
  $('username').textContent=m.name;$('rank').textContent=m.admin?'Admin · Darling':m.rank;$('initial').textContent=m.name[0]
  $('greet').textContent='سلام، '+m.name
  list();friends();access();break
 case 'dm':dmName=m.name;openChannel(m);break
 case 'entered':
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  $('create').reset();$('enter').reset();$('ring').hidden=true
  room=m;dmName=m.private?m.title:null;openChannel(m);break
 case 'left':
  mediaReset();room=dmName=channel=null;$('messages').replaceChildren();page('lobby');break
 case 'ring':
  $('reject').onclick=()=>{send('decline',{name:m.name});$('ring').hidden=true}
  $('ring').hidden=false;$('ring').querySelector('span').textContent='تماس از '+m.name
  $('accept').onclick=()=>{send('callFriend',{name:m.name});$('ring').hidden=true}
  clearTimeout(ringTimer);ringTimer=setTimeout(()=>$('ring').hidden=true,30000);break
 case 'message':
  if(channel===m.channel)message(m)
  else toast('پیام جدید از '+m.sender)
  break
 case 'history':
  if(m.channel!==channel)return
  first=m.items[0]?.id;$('older').hidden=!first||m.items.length<60
  if(m.older){
   const h=$('messages').scrollHeight
   m.items.reverse().forEach(x=>message(x,true));$('messages').scrollTop=$('messages').scrollHeight-h
  }else m.items.forEach(x=>message(x))
  break
 default:if(room)return mediaReceive(m)
 }
}
if(mod){
 $('welcome').textContent='ورود مدیر';$('hint').textContent='مرور فهرست خصوصی است. در تماس، نشان مدیر برای همه دیده می‌شود.'
 $('mode').hidden=true;$('passwordLabel').textContent='رمز مدیر';$('name').autocomplete='username'
}
$('mode').onclick=()=>{
 reg=!reg;$('codeLabel').hidden=!reg;$('code').required=reg
 $('key').autocomplete=reg?'new-password':'current-password'
 $('welcome').textContent=reg?'ساخت حساب':'خوش برگشتی'
 $('hint').textContent=reg?'نام بدون فاصله و رمز حداقل ۱۰ کاراکتری انتخاب کن.':'با حساب شخصی وارد شو.'
 $('submit').textContent=reg?'ساخت حساب':'ورود'
 $('mode').textContent=reg?'قبلاً ثبت‌نام کرده‌ام':'ثبت‌نام با کد دعوت'
}
let queue=Promise.resolve()
$('login').onsubmit=e=>{
 e.preventDefault();if(ws)return
 const s=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/call')
 s.onopen=()=>send(mod?'moderator':reg?'register':'join',{name:$('name').value,key:mod?$('key').value.trim():$('key').value,code:digits($('code').value)})
 s.onmessage=e=>{queue=queue.then(()=>{if(s===ws)return receive(JSON.parse(e.data))}).catch(()=>toast('ارتباط رسانه برقرار نشد. دوباره وارد اتاق شو.'))}
 s.onclose=e=>{
  ws=null
  if(e.code===4007){$('mode').click();$('code').value='';$('hint').textContent='حساب ساخته شد. ورود را بزن.';return}
  if(me){
   $('panelBox').close();mediaReset();document.querySelectorAll('dialog[open]').forEach(d=>d.close())
   $('dash').hidden=true;$('gate').hidden=false;$('ring').hidden=true
   $('dms').replaceChildren();$('messages').replaceChildren();$('contacts').replaceChildren()
   me=room=channel=dmName=null;page('lobby');closeEmoji();$('chatForm').reset();$('create').reset();$('enter').reset()
  }
  toast(({4001:'اطلاعات ورود صحیح نیست.',4003:'یک دقیقه دیگر تلاش کن.',4004:'کد دعوت معتبر نیست یا اعتبار آن تمام شده.',4005:'نام کاربری ۳ تا ۲۴ حرف یا عدد و رمز حداقل ۱۰ کاراکتر باشد.',4006:'نام کاربری قبلاً ثبت شده.',4008:'این حساب قبلاً وارد شده است.',4009:'حساب تعلیق شده است.',4011:'نشست پایان یافت.',4013:'دسترسی تغییر کرد. دوباره وارد شو.'})[e.code]||'ارتباط قطع شد. دوباره وارد شو.')
 }
}
window.addEventListener('pagehide',()=>{ws?.close();mediaReset()})
$('panelOpen').onclick=()=>{
 if(!me?.admin)return
 document.querySelector('aside').classList.remove('show')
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
