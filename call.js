let pinnedName=null,focusCall=false,unreadChat=0,chosenRoom,coverVideo=true
function toolIcon(el,name,path){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 for(const [k,v] of Object.entries({class:'ico',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.9,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true}))svg.setAttribute(k,v)
 const d=document.createElementNS(svg.namespaceURI,'path')
 d.setAttribute('d',path);svg.append(d);el.replaceChildren(svg)
 el.title=name;el.setAttribute('aria-label',name)
}
function deleteRoomButton(x){
 const b=btn('',()=>{
  chosenRoom=x.id
  $('removeWarning').textContent='اتاق «'+x.title+'» با کد '+x.id+'، تمام پیام‌ها و پروفایل‌های مخصوص این اتاق حذف می‌شوند. تماس فعال هم پایان می‌یابد. این کار قابل بازگشت نیست.'
  $('removeCode').value='';$('removeRoom').showModal()
 })
 b.className='deleteRoom'
 toolIcon(b,'حذف اتاق '+x.title,'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7')
 return b
}
$('destroyRoom').onsubmit=e=>{
 e.preventDefault()
 const confirm=digits($('removeCode').value)
 if(confirm!==chosenRoom)return toast('کد اتاق درست نیست.')
 send('deleteRoom',{id:chosenRoom,confirm})
}
function pinButton(person){
 const active=pinnedName===person.name
 const b=btn('',()=>{
  pinnedName=active?null:person.name
  if(pinnedName)foldChat(true)
  if(compact.matches||focusCall)membersOpen(false)
  arrangeCall();directory()
 })
 b.className='pinCamera'
 b.setAttribute('aria-pressed',String(active))
 const title=(active?'برداشتن پین ':'پین دوربین ')+displayName(person.name,true)
 toolIcon(b,title,active?'M4 4l16 16M14 4l6 6M10 14l-7 7M7 10l-2 2 7 7 2-2M12 6l2-2 6 6-2 2':'M14 3l7 7-2 2-2-1-4 5-1 4-8-8 4-1 5-4-1-2zM8 16l-5 5')
 return b
}
function foldChat(hide){
 const box=$('messages'),end=box.scrollTop+box.clientHeight>=box.scrollHeight-60
 $('chat').hidden=hide;$('channel').classList.toggle('folded',hide)
 $('foldChat').setAttribute('aria-expanded',String(!hide))
 toolIcon($('foldChat'),hide?'باز کردن چت':'جمع کردن چت',hide?'M3 4h18v13H9l-6 4z M8 12l4-4 4 4':'M3 4h18v13H9l-6 4z M8 9l4 4 4-4')
 if(hide){closeEmoji();$('text').blur()}
 else{
  if(unreadChat||end)requestAnimationFrame(()=>box.scrollTop=box.scrollHeight)
  unreadChat=0;delete $('foldChat').dataset.unread;$('floatFeed').replaceChildren()
 }
 arrangeCall()
}
function fullLabel(){
 $('fullCall').setAttribute('aria-pressed',String(focusCall))
 toolIcon($('fullCall'),focusCall?'خروج از تمام‌صفحه':'تماس تمام‌صفحه',focusCall?'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6':'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6')
}
let previousView
function setFull(on){
 if(on===focusCall)return
 if(on)previousView={chat:$('chat').hidden,people:!$('people').hidden}
 focusCall=on
 $('dash').classList.toggle('fullCall',on)
 membersOpen(!on&&previousView.people)
 if(on){
  $('channel').querySelector('.line').append($('togglePeople'))
  if(document.fullscreenEnabled&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{})
 }else{
  document.querySelector('#content>header').append($('togglePeople'))
  alignChannelTools()
  if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{})
  $('floatFeed').replaceChildren()
 }
 if(!on)coverVideo=true
 fullLabel();foldChat(on||previousView.chat)
}
$('fitVideo').onclick=()=>{coverVideo=!coverVideo;arrangeCall()}
$('foldChat').onclick=()=>foldChat(!$('chat').hidden)
$('fullCall').onclick=()=>setFull(!focusCall)
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&focusCall)setFull(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusCall&&!document.querySelector('dialog[open]'))setFull(false)})
function setupCallView(){
 $('foldChat').hidden=$('fullCall').hidden=!room
 fullLabel();foldChat(false)
}
function resetCallView(){
 pinnedName=null;coverVideo=true;setFull(false);foldChat(false);$('fitVideo').hidden=true
 $('floatFeed').replaceChildren()
}
function setPreview(tile,name,small){
 let swap=tile.querySelector('.swapView')
 if(!small){
  swap?.remove()
  tile.querySelector('.avatar').removeAttribute('inert')
  return
 }
 tile.querySelector('.avatar').setAttribute('inert','')
 if(!swap){
  swap=btn('',()=>{
   if(tiles.size!==2||!tiles.has(name))return
   const keyboard=swap.matches(':focus-visible')
   pinnedName=name
   arrangeCall();directory()
   if(keyboard)$('tiles').querySelector('.swapView')?.focus({preventScroll:true})
  })
  swap.className='swapView'
  tile.append(swap)
 }
 toolIcon(swap,'نمایش '+displayName(name,true)+' در تصویر اصلی','M5 8h14l-4-4M19 16H5l4 4')
}
function arrangeCall(){
 const grid=$('tiles'),n=tiles.size
 if(!n||!room)return
 if(!tiles.has(pinnedName))pinnedName=null
 const dual=n===2
 const primary=pinnedName||(dual?people.find(x=>x.name!==me.name)?.name:null)
 const expanded=$('chat').hidden||!dual&&!!pinnedName&&n>1
 const pinned=!!primary&&n>1&&(dual||expanded)
 $('fitVideo').hidden=!(dual&&focusCall&&$('chat').hidden)
 $('fitVideo').setAttribute('aria-pressed',String(coverVideo))
 toolIcon($('fitVideo'),coverVideo?'نمایش کل تصویر':'پُر کردن قاب تصویر','M3 5h18v14H3z M9 9H7v2m8 4h2v-2')
 grid.classList.toggle('balanced',expanded);grid.classList.toggle('pairFocus',dual)
 const w=grid.clientWidth,h=grid.clientHeight,wide=w>=h
 let cols=1,rows=1
 if(expanded&&!dual){
  if(pinned){
   const others=n-1,strip=others<=4?1:others<=8?2:3
   const count=Math.ceil(others/strip)
   const big=others===1?'70%':others<=4?'65%':'54%'
   cols=wide?big+' repeat('+strip+',minmax(0,1fr))':'repeat('+count+',minmax(0,1fr))'
   rows=wide?'repeat('+count+',minmax(0,1fr))':big+' repeat('+strip+',minmax(0,1fr))'
  }else{
   const across=Math.min(n,Math.max(1,Math.round(Math.sqrt(n*w/Math.max(h,1)))))
   cols='repeat('+across+',minmax(0,1fr))';rows='repeat('+Math.ceil(n/across)+',minmax(0,1fr))'
  }
 }
 grid.style.gridTemplateColumns=expanded&&!dual?cols:''
 grid.style.gridTemplateRows=expanded&&!dual?rows:''
 for(const [name,tile] of tiles){
  const big=pinned&&name===primary
  tile.classList.toggle('leading',big)
  setPreview(tile,name,dual&&!big)
  tile.querySelector('video').classList.toggle('cover',dual&&big&&coverVideo)
  tile.style.gridColumn=big&&!dual?(wide?'1':'1/-1'):''
  tile.style.gridRow=big&&!dual?(wide?'1/-1':'1'):''
 }
 if(n!==2)$('floatFeed').replaceChildren()
}
new ResizeObserver(arrangeCall).observe($('tiles'))
function incomingOverlay(m){
 if(!room||!$('chat').hidden||m.sender===me.name)return
 $('foldChat').dataset.unread=number(++unreadChat)
 if(!focusCall||people.length!==2||!people.some(p=>p.name===m.sender))return
 const feed=$('floatFeed'),card=node('div',null,'glassMessage')
 card.append(avatar(m.sender,true))
 const body=node('div'),text=richMessage(m.body);text.dir='auto'
 body.append(node('b',displayName(m.sender,true)),text);card.append(body)
 feed.append(card)
 setTimeout(()=>card.classList.add('vanish'),12000)
 setTimeout(()=>card.remove(),15000)
}
