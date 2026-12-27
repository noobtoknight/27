const $=id=>document.getElementById(id)
const titles={create:'ساخت دعوت',revoke:'لغو دعوت',kick:'پایان نشست',suspend:'تعلیق حساب',restore:'فعال‌سازی'}
let socket,data,tab='invites'
const date=t=>t?new Date(t).toLocaleString('fa-IR',{dateStyle:'short',timeStyle:'short'}):'—'
const state=i=>i.used===1?'مصرف شده':i.used===2?'لغو شده':i.expires&&i.expires<=Date.now()?'منقضی':'فعال'
function send(action,fields={}){
 if(socket?.readyState===1)socket.send(JSON.stringify({action,...fields}))
}
function hide(){
 $('result').hidden=true;$('code').textContent='';$('copy').textContent='کپی کد'
}
function render(){
 if(!data)return
 $('total').textContent=data.users.length
 $('online').textContent=data.users.filter(u=>u.online).length+' / ۲'
 $('active').textContent=data.invites.filter(i=>state(i)==='فعال').length
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)))
 const list=$('list')
 list.replaceChildren()
 const q=$('search').value.toLowerCase().trim().replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
 for(const x of data[tab]){
  const row=document.createElement('div'),info=document.createElement('div'),sub=document.createElement('small'),buttons=document.createElement('div')
  row.className='row'
  function action(type,target,fields){
   const b=document.createElement('button')
   b.textContent=titles[type]
   if(type!=='restore')b.className='danger'
   b.onclick=()=>{if(confirm(titles[type]+' برای «'+target+'» انجام شود؟')){hide();send(type,fields)}}
   buttons.append(b)
  }
  if(tab==='users'){
   info.textContent=x.name+' · '+(x.disabled?'تعلیق شده':x.online?'در تماس':'آفلاین')
   if(x.online)info.className='live'
   sub.textContent='آخرین احراز هویت '+date(x.seen)+' | عضویت '+date(x.created)
   if(x.online)action('kick',x.name,{name:x.name})
   action(x.disabled?'restore':'suspend',x.name,{name:x.name})
  }else if(tab==='invites'){
   info.textContent='#'+x.id+' · '+(x.label||'دعوت')+' · '+(x.suffix?'•••• '+x.suffix:'')+' · '+state(x)
   sub.textContent=x.claimed?'عضو '+x.claimed:x.expires?'انقضا '+date(x.expires):'دعوت قدیمی بدون تاریخ انقضا'
   if(state(x)==='فعال')action('revoke','#'+x.id,{id:x.id})
  }else{
   info.textContent=titles[x.action]+' · '+x.target;sub.textContent=date(x.at)
  }
  info.append(sub)
  if(!info.textContent.toLowerCase().includes(q))continue
  row.append(info,buttons);list.append(row)
 }
 if(!list.children.length)list.textContent='موردی پیدا نشد.'
}
$('auth').onsubmit=e=>{
 e.preventDefault();if(socket)return
 $('error').textContent=''
 const s=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/manage')
 s.onopen=()=>{send('login',{token:$('token').value.trim()});$('token').value=''}
 s.onmessage=e=>{
  data=JSON.parse(e.data)
  $('auth').hidden=true;$('panel').hidden=false
  if(data.code){
   hide();$('code').textContent=data.code;delete data.code;$('result').hidden=false
   $('label').value='';tab='invites';$('search').value=''
  }
  $('updated').textContent='آخرین دریافت '+date(Date.now())
  render()
 }
 s.onclose=e=>{
  socket=null;data=null;hide();$('list').replaceChildren();$('panel').hidden=true;$('auth').hidden=false
  $('error').textContent=({4001:'کلید مدیریت اشتباه است.',4003:'یک دقیقه دیگر تلاش کنید.',4012:'نشست پس از ۱۵ دقیقه عدم فعالیت بسته شد.',1000:''})[e.code]??'اتصال قطع شد. دوباره وارد شوید.'
 }
}
$('issue').onsubmit=e=>{e.preventDefault();if(!$('result').hidden&&!confirm('کد قبلی را ذخیره کردید؟'))return;send('create',{label:$('label').value,hours:Number($('hours').value)})}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('code').textContent);$('copy').textContent='کپی شد'}catch{$('copy').textContent='کد را دستی کپی کنید'}}
$('hide').onclick=hide
$('refresh').onclick=()=>send('list')
$('exit').onclick=()=>{socket.close(1000);location.replace('/admin')}
$('search').oninput=render
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;$('search').value='';render();send('list')})
window.addEventListener('pagehide',()=>socket?.close())
