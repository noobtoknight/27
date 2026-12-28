let pinnedName=null,focusCall=false,unreadChat=0
function toolIcon(el,name,id){
 el.replaceChildren(symbol(id))
 el.title=name;el.setAttribute('aria-label',name)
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
 const title=(active?tr('برداشتن پین '):tr('پین دوربین '))+displayName(person.name,true)
 toolIcon(b,title,active?'unpin':'pin')
 return b
}
function foldChat(hide){
 $('chat').hidden=hide;$('channel').classList.toggle('folded',hide)
 $('foldChat').setAttribute('aria-expanded',String(!hide))
 toolIcon($('foldChat'),hide?tr('باز کردن چت'):tr('جمع کردن چت'),hide?'chat-open':'chat-close')
 if(hide){closeEmoji();$('text').blur()}
 else{
  requestAnimationFrame(chatPosition.restore)
  unreadChat=0;delete $('foldChat').dataset.unread;$('floatFeed').replaceChildren()
 }
 arrangeCall()
}
function fullLabel(){
 $('fullCall').setAttribute('aria-pressed',String(focusCall))
 toolIcon($('fullCall'),focusCall?tr('خروج از تمام‌صفحه'):tr('تماس تمام‌صفحه'),focusCall?'exit-fullscreen':'fullscreen')
}
let previousView
function setFull(on){
 if(on===focusCall)return
 if(on)previousView={chat:$('chat').hidden,people:!$('people').hidden}
 focusCall=on
 $('dash').classList.toggle('fullCall',on)
 studio.placeAudio()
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
 fullLabel();foldChat(on||previousView.chat)
}
$('foldChat').onclick=()=>foldChat(!$('chat').hidden)
$('fullCall').onclick=()=>setFull(!focusCall)
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&focusCall)setFull(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusCall&&!document.querySelector('dialog[open]'))setFull(false)})
function setupCallView(){
 $('foldChat').hidden=$('fullCall').hidden=!room
 fullLabel();foldChat(false)
}
function resetCallView(){
 pinnedName=null;setFull(false);foldChat(false);previewDock.reset()
 $('floatFeed').replaceChildren()
}
// Position the small feed relative to the visible video stage, not the page.
const previewDock=(()=>{
 const grid=$('tiles'),stage=$('call'),bar=document.querySelector('#channel>.line')
 let corner='tl',small=null,drag=null
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
 const observer=new ResizeObserver(()=>place())
 for(const el of [grid,bar,$('controls'),$('consent')])observer.observe(el)
 function bounds(){
  const r=grid.getBoundingClientRect(),w=small.offsetWidth,h=small.offsetHeight
  const full=focusCall&&$('chat').hidden
  const margin=full?12:8
  const safe=getComputedStyle(grid)
  const left=margin+parseFloat(safe.paddingLeft),right=r.width-w-margin-parseFloat(safe.paddingRight)
  const top=full?bar.getBoundingClientRect().bottom-r.top+9:margin
  const bottom=(full?$('controls').getBoundingClientRect().top-r.top:r.height)-h-margin
  return {left,right:Math.max(left,right),top,bottom:Math.max(top,bottom)}
 }
 function move(x,y){
  small.style.setProperty('--miniX',x+'px')
  small.style.setProperty('--miniY',y+'px')
 }
 function place(){
  if(!small||!small.isConnected||!small.offsetWidth||drag?.moved)return
  const b=bounds()
  move(corner[1]==='l'?b.left:b.right,corner[0]==='t'?b.top:b.bottom)
  stage.dataset.corner=corner
  stage.style.setProperty('--miniHeight',small.offsetHeight+'px')
 }
 function release(){
  if(!small)return
  observer.unobserve(small)
  small.classList.remove('dragging')
  small.style.removeProperty('--miniX');small.style.removeProperty('--miniY')
  small=null;drag=null
  delete stage.dataset.corner
  stage.style.removeProperty('--miniHeight')
 }
 function attach(tile,button){
  if(small===tile)return
  release()
  small=tile
  observer.observe(tile)
  place()
  let blockTap=false
  button.oncontextmenu=e=>e.preventDefault()
  // A mobile browser may omit click on the first tap after dragging.
  // Handle touch via pointerup and suppress its compatibility mouse click.
  button.addEventListener('touchstart',e=>e.preventDefault(),{passive:false})
  button.addEventListener('click',e=>{
   if(blockTap&&e.detail!==0){e.stopImmediatePropagation();e.preventDefault()}
   blockTap=false
  },true)
  button.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0||small!==tile||drag)return
   blockTap=false
   tile.classList.remove('snapping')
   const r=tile.getBoundingClientRect(),g=grid.getBoundingClientRect()
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left-g.left,top:r.top-g.top,box:bounds(),moved:false}
   button.setPointerCapture(e.pointerId)
  }
  button.onpointermove=e=>{
   if(e.pointerId!==drag?.id||tile!==small)return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y,b=drag.box
   if(!drag.moved&&Math.hypot(dx,dy)<8)return
   drag.moved=blockTap=true
   tile.classList.add('dragging')
   drag.tx=clamp(drag.left+dx,b.left,b.right)
   drag.ty=clamp(drag.top+dy,b.top,b.bottom)
   move(drag.tx,drag.ty)
  }
  const end=e=>{
   if(e.pointerId!==drag?.id||tile!==small)return
   if(drag.moved&&e.type==='pointerup'){
    const b=drag.box
    corner=(drag.ty>(b.top+b.bottom)/2?'b':'t')+(drag.tx>(b.left+b.right)/2?'r':'l')
   }
   const tap=e.type==='pointerup'&&e.pointerType==='touch'&&!drag.moved
   tile.classList.remove('dragging')
   if(drag.moved){tile.classList.add('snapping');setTimeout(()=>tile.classList.remove('snapping'),190)}
   drag=null;place()
   if(tap){e.preventDefault();button.click()}
  }
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=end
 }
 return {attach,place,detach(tile){if(small===tile)release()},reset(){release();corner='tl'}}
})()
function setPreview(tile,name,small){
 let swap=tile.querySelector('.swapView')
 if(!small){
  previewDock.detach(tile)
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
  previewDock.attach(tile,swap)
 }
 toolIcon(swap,tr('نمایش ')+displayName(name,true)+tr(' در تصویر اصلی'),'swap')
}
function arrangeCall(){
 const grid=$('tiles'),n=tiles.size
 if(!n||!room)return
 if(!tiles.has(pinnedName))pinnedName=null
 const dual=n===2&&(handset.matches||focusCall||$('chat').hidden||!!pinnedName)
 const primary=pinnedName||(dual?people.find(x=>x.name!==me.name)?.name:null)
 const expanded=$('chat').hidden||!dual&&!!pinnedName&&n>1
 const pinned=!!primary&&n>1&&(dual||expanded)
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
  tile.style.gridColumn=big&&!dual?(wide?'1':'1/-1'):''
  tile.style.gridRow=big&&!dual?(wide?'1/-1':'1'):''
 }
 if(n!==2){previewDock.reset();$('floatFeed').replaceChildren()}
 else previewDock.place()
}
handset.addEventListener('change',arrangeCall)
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
