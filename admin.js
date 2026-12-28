const $=id=>document.getElementById(id)
const titles={create:tr('ساخت دعوت'),rights:tr('نشان حساب'),revoke:tr('لغو دعوت'),kick:tr('پایان نشست'),suspend:tr('تعلیق حساب'),restore:tr('فعال‌سازی')}
let socket,data,tab='invites'
const labelFor=(en,fa)=>uiLanguage==='fa'?fa:en
function jumpTab(section,value){
 hide();tab=section;$('search').value=value;render()
 $('list').scrollIntoView({block:'nearest'})
}
$('olderEvents').onclick=()=>send('olderEvents')
const date=t=>t?new Date(t).toLocaleString(uiLocale,{dateStyle:'short',timeStyle:'short'}):'—'
const state=i=>i.used===1?tr('مصرف شده'):i.used===2?tr('لغو شده'):i.expires&&i.expires<=Date.now()?tr('منقضی'):tr('فعال')
function send(action,fields={}){
 if(socket?.readyState===1)socket.send(JSON.stringify({action,...fields}))
}
function hide(){
 $('result').hidden=true;$('code').textContent='';$('copy').textContent=tr('کپی کد')
}
function render(){
 if(!data)return
 $('total').textContent=data.users.length
 $('online').textContent=data.users.filter(u=>u.online).length
 $('active').textContent=data.invites.filter(i=>state(i)===tr('فعال')).length
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)))
 $('eventScope').hidden=tab!=='events'
 $('eventScope').textContent=labelFor('Searching the latest '+data.events.length+' events','جست‌وجو در '+data.events.length.toLocaleString(uiLocale)+' رویداد آخر')
 $('olderEvents').hidden=tab!=='events'||!data.moreEvents||data.events.length>=1000
 const list=$('list')
 list.replaceChildren()
 const q=$('search').value.toLowerCase().trim().replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
 for(const x of data[tab]){
  const row=document.createElement('div'),info=document.createElement('div'),sub=document.createElement('small'),buttons=document.createElement('div')
  row.className='row'
  function action(type,target,fields){
   const b=document.createElement('button')
   b.textContent=titles[type]
   if(type!=='restore'&&type!=='kick')b.className='danger'
   const hint=type==='kick'?labelFor('They can immediately sign back in.','کاربر می‌تواند بلافاصله دوباره وارد شود.'):type==='suspend'?labelFor('Sign-in is blocked until you restore the account.','تا فعال‌سازی مجدد، ورود مسدود خواهد بود.'):''
   if(hint)b.title=hint
   b.onclick=()=>{if(confirm(titles[type]+tr(' برای «')+target+tr('» انجام شود؟')+(hint?'\n'+hint:''))){hide();send(type,fields)}}
   buttons.append(b)
  }
  if(tab==='users'){
   info.textContent=x.display+' · @'+x.handle+' · '+x.name+' · '+(x.disabled?tr('تعلیق شده'):x.online?tr('آنلاین'):tr('آفلاین'))
   if(x.online)info.className='live'
   sub.textContent=tr('آخرین احراز هویت ')+date(x.seen)+tr(' | عضویت ')+date(x.created)
   sub.append(' | '+x.rank)
   const edit=document.createElement('button')
   edit.textContent=tr('نشان حساب')
   edit.onclick=()=>editRole(x)
   buttons.append(edit)
   const source=data.invites.find(i=>i.claims.some(c=>c.name===x.name))
   if(source){
    const from=document.createElement('button')
    from.textContent=labelFor('Invite #','دعوت شمارهٔ ')+source.id;from.className='sourceLink'
    from.onclick=()=>jumpTab('invites','#'+source.id+' ·')
    buttons.append(from)
   }
   if(x.online)action('kick',x.name,{name:x.name})
   action(x.disabled?'restore':'suspend',x.name,{name:x.name})
  }else if(tab==='invites'){
   info.textContent='#'+x.id+' · '+(x.label||tr('دعوت'))+' · '+('•••• '+(x.suffix||x.full?.slice(-4)||''))+' · '+state(x)
   sub.textContent=x.rank+' · '+tr('انقضا ')+date(x.expires)
   const claims=document.createElement('details'),summary=document.createElement('summary')
   summary.textContent=tr('اعضا ')+x.uses+tr(' از ')+x.quota
   claims.append(summary)
   for(const c of x.claims){
    const item=document.createElement('button')
    item.className='claim'
    const name=document.createElement('bdi'),at=document.createElement('time')
    name.textContent=c.name;at.textContent=date(c.at)
    item.append(name,at);item.onclick=()=>jumpTab('users',c.name)
    if(q&&c.name.toLowerCase().includes(q)){item.classList.add('match');claims.open=true}
    claims.append(item)
   }
   if(x.claims.length)info.append(claims)
   else sub.textContent+=' · '+summary.textContent
   if(x.full){
    const reveal=document.createElement('button')
    reveal.textContent=labelFor('Show code','نمایش کد')
    reveal.onclick=()=>{$('code').textContent=x.full;$('result').hidden=false;$('result').scrollIntoView({block:'nearest'})}
    const copy=document.createElement('button');copy.textContent=tr('کپی')
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(x.full);copy.textContent=tr('کپی شد')}catch{copy.textContent=tr('کپی دستی')}}
    buttons.append(reveal,copy)
   }
   if(state(x)===tr('فعال'))action('revoke','#'+x.id,{id:x.id})
  }else{
   info.textContent=titles[x.action]+' · '+x.target;sub.textContent=date(x.at)
  }
  info.append(sub)
  if(!info.textContent.toLowerCase().includes(q)&&!(tab==='invites'&&x.full?.includes(q)))continue
  row.append(info,buttons);list.append(row)
 }
 if(!list.children.length)list.textContent=q?tr('نتیجه‌ای برای این جست‌وجو پیدا نشد.'):tr('هنوز موردی ثبت نشده است.')
}
$('sessionExit').onclick=signOut
$('auth').onsubmit=async e=>{
 e.preventDefault()
 const button=$('auth').querySelector('button')
 if(button.disabled||socket)return
 button.disabled=true
 try{
  const result=await sessionRequest({type:'moderator',name:$('loginName').value.trim(),key:$('token').value.trim()})
  if(result.signedIn)signIn()
  else $('error').textContent=result.error===4003?tr('یک دقیقه دیگر تلاش کنید.'):tr('نام کاربری یا رمز اشتباه است.')
 }catch{$('error').textContent=tr('ارتباط با سرور برقرار نشد.')}
 finally{button.disabled=false;$('token').value=''}
}
if(parent===window)sessionRequest().then(state=>{
 if(state.admin)signIn()
 else $('auth').hidden=false
}).catch(()=>{$('auth').hidden=false})
function signIn(ticket){
 if(socket)return
 $('error').textContent=''
 const s=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/manage')
 s.onopen=()=>ticket?send('login',{token:ticket}):send('resume')
 s.onmessage=e=>{
  data=JSON.parse(e.data)
  $('auth').hidden=true;$('panel').hidden=false
  if(data.code){
   hide();$('code').textContent=data.code;delete data.code;$('result').hidden=false
   $('label').value='';tab='invites';$('search').value=''
   if(matchMedia('(max-width:870px)').matches){
    if($('showIssue').getAttribute('aria-expanded')==='true')$('showIssue').click()
    requestAnimationFrame(()=>$('result').scrollIntoView({block:'nearest'}))
   }
  }
  $('updated').textContent=tr('آخرین دریافت ')+date(Date.now())
  render()
 }
 s.onclose=e=>{
  socket=null;data=null;hide();$('list').replaceChildren();$('panel').hidden=true;$('auth').hidden=false
  if(parent!==window){parent.postMessage({closePanel:true},location.origin);return}
  $('sessionExit').hidden=[4001,4011].includes(e.code)
  $('error').textContent=({4011:tr('نشست پایان یافت.'),4001:tr('نام کاربری یا رمز اشتباه است.'),4003:tr('یک دقیقه دیگر تلاش کنید.'),4012:tr('پنل پس از ۱۵ دقیقه عدم فعالیت بسته شد. برای بازگشت صفحه را تازه کنید.'),1000:''})[e.code]??tr('اتصال قطع شد. دوباره وارد شوید.')
 }
}
$('issue').onsubmit=e=>{e.preventDefault();if(!$('result').hidden&&!confirm(tr('کد قبلی را ذخیره کردید؟')))return;send('create',{...defaults(),quota:Number($('quota').value),label:$('label').value,hours:Number($('hours').value)})}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('code').textContent);$('copy').textContent=tr('کپی شد')}catch{$('copy').textContent=tr('کد را دستی کپی کنید')}}
$('hide').onclick=hide
$('refresh').onclick=()=>send('list')
$('exit').onclick=()=>{if(parent===window)return signOut();parent.postMessage({closePanel:true},location.origin)}
$('search').oninput=render
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{hide();tab=b.dataset.tab;$('search').value='';render();send('list')})
window.addEventListener('pagehide',()=>socket?.close())
function rolePicker(parent,rank='Member'){
 const select=document.createElement('select');select.setAttribute('aria-label',tr('نشان حساب'))
 for(const [v,t] of [['Member',tr('عضو عادی')],['Darling','Darling'],['Custom',tr('سفارشی')]])select.add(new Option(t,v))
 select.value=rank;parent.append(select)
 return ()=>({rank:select.value})
}
const defaults=rolePicker($('defaults'))
function editRole(x){
 const box=document.createElement('dialog'),title=document.createElement('h2')
 title.textContent=tr('نشان حساب')+' · '+x.display+' (@'+x.handle+')';box.append(title)
 const read=rolePicker(box,x.rank)
 const p=document.createElement('p');p.textContent=tr('تغییر نشان باعث خروج کاربر از حساب می‌شود. امکانات همهٔ حساب‌ها یکسان است.')
 const save=document.createElement('button'),cancel=document.createElement('button')
 save.textContent=tr('ثبت تغییرات');cancel.textContent=tr('انصراف')
 save.disabled=true
 box.querySelector('select').onchange=()=>save.disabled=read().rank===x.rank
 save.onclick=()=>{if(read().rank===x.rank)return;send('rights',{name:x.name,...read()});box.close()}
 cancel.onclick=()=>box.close()
 box.append(p,save,cancel);document.body.append(box);box.onclose=()=>box.remove();box.showModal()
}
if(parent!==window){
 document.querySelector('header a').hidden=true
 document.querySelector('a[href="/moderator"]').hidden=true
 $('auth').hidden=true;$('exit').textContent=tr('بستن پنل')
 window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===parent&&typeof e.data?.ticket==='string')signIn(e.data.ticket)
 })
 parent.postMessage({readyPanel:true},location.origin)
}
$('showIssue').onclick=()=>{
 const open=$('showIssue').getAttribute('aria-expanded')!=='true'
 $('showIssue').setAttribute('aria-expanded',String(open))
 $('showIssue').textContent=open?tr('بستن فرم دعوت'):tr('دعوت جدید')
 decorate($('showIssue'),open?'x':'ticket')
}
if(window!==parent)document.body.classList.add('embedded')
