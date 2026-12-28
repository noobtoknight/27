// Modal backdrops report the dialog itself as the target. Dismiss on click
// rather than pointerdown so the underlying page never receives the tap.
;(()=>{
 let press=null
 function outside(e,box){
  if(e.target!==box||!box.open)return false
  const r=box.getBoundingClientRect()
  return e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom
 }
 document.addEventListener('pointerdown',e=>{
  press=null
  if(e.isPrimary&&e.button===0&&e.target instanceof HTMLDialogElement&&outside(e,e.target)){
   press={box:e.target,id:e.pointerId,x:e.clientX,y:e.clientY}
  }
 },true)
 function moved(e){
  return Math.hypot(e.clientX-press.x,e.clientY-press.y)>10
 }
 document.addEventListener('pointermove',e=>{
  if(press&&press.id===e.pointerId&&moved(e))press=null
 },true)
 document.addEventListener('pointerup',e=>{
  if(press&&press.id===e.pointerId)press.released=outside(e,press.box)&&!moved(e)
 },true)
 document.addEventListener('pointercancel',()=>{press=null},true)
 document.addEventListener('click',e=>{
  const tap=press
  press=null
  if(!tap?.released||!outside(e,tap.box))return
  e.preventDefault();e.stopPropagation()
  tap.box.close()
 },true)
})()

// Only editable fields and the actual message body participate in selection.
const selectableContent='input:not([type=button],[type=submit],[type=checkbox],[type=radio],[type=file],[type=color],[type=range],[type=reset]),textarea,[contenteditable=true],#messages .bubble p,.glassMessage p'
function acceptsSelection(target){
 return (target?.nodeType===Node.ELEMENT_NODE?target:target?.parentElement)?.closest(selectableContent)
}
for(const type of ['selectstart','dragstart'])document.addEventListener(type,event=>{
 if(!acceptsSelection(event.target))event.preventDefault()
})
document.addEventListener('keydown',event=>{
 if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'&&!acceptsSelection(event.target)){
  event.preventDefault()
  const chat=document.querySelector('#channel:not([hidden]) #chat:not([hidden]) #messages')
  if(!chat||document.querySelector('dialog[open]')||!acceptsSelection(getSelection()?.anchorNode))return
  const lines=chat.querySelectorAll('.bubble p')
  if(lines.length){
   const range=document.createRange()
   range.setStartBefore(lines[0]);range.setEndAfter(lines[lines.length-1])
   const selection=getSelection()
   selection.removeAllRanges();selection.addRange(range)
  }
 }
})
// A range crossing two messages may also include headers and timestamps.
document.addEventListener('copy',event=>{
 if(acceptsSelection(event.target)?.matches('input,textarea,[contenteditable=true]'))return
 const selection=getSelection()
 if(!selection?.rangeCount||selection.isCollapsed||!event.clipboardData)return
 const range=selection.getRangeAt(0)
 const body=range.cloneContents()
 const lines=body.querySelectorAll('.bubble p')
 if(lines.length){
  event.preventDefault()
  event.clipboardData.setData('text/plain',Array.from(lines,line=>line.textContent).join('\n'))
 }
})
function symbol(id,emoji=false){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
 svg.setAttribute('class',emoji?'emoji':'ico')
 svg.setAttribute('aria-hidden','true')
 use.setAttribute('href',(emoji?'/twemoji.svg#':'/phosphor.svg#')+id)
 svg.append(use);return svg
}
function decorate(el,id){
 if(!el)return
 el.querySelector(':scope > .ico')?.remove()
 el.prepend(symbol(id))
}
const emojiSet=new Map()
function closeEmoji(){
 document.getElementById('picker').hidden=true
 document.getElementById('emojiBtn').setAttribute('aria-expanded','false')
}
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('fa',{granularity:'grapheme'}):null
function richMessage(body){
 const p=document.createElement('p')
 if(!segmenter||!/[\p{Extended_Pictographic}]/u.test(body)){p.textContent=body;return p}
 let plain=''
 for(const {segment} of segmenter.segment(body)){
  const id=emojiSet.get(segment)
  if(!id){plain+=segment;continue}
  if(plain){p.append(plain);plain=''}
  const em=document.createElement('span');em.className='emote'
  em.append(symbol(id,true),segment);p.append(em)
 }
 if(plain)p.append(plain);return p
}
document.addEventListener('DOMContentLoaded',()=>{
 const get=id=>document.getElementById(id)
 const icons={navRooms:'audio-lines',navFriends:'users',navInbox:'messages-square',navSettings:'settings',settingsOpen:'settings',prefsBack:'arrow-right',prefsClose:'x',privacyOpen:'shield-check',prefsLogout:'log-out',prefsAdmin:'user-round-cog',showIssue:'ticket',quickMake:'volume-2',quickJoin:'key-round',closeNav:'x',togglePeople:'users',home:'audio-lines',friendsBtn:'users',panelOpen:'shield-check',new:'circle-plus',join:'key-round',menu:'menu',leave:'phone-off',cam:'video-off',mic:'mic-off',share:'copy',back:'arrow-right',sendMsg:'send-horizontal',emojiBtn:'smile',rec:'circle-dot',callFriend:'video',panelClose:'arrow-right',play:'volume-2',refresh:'refresh-cw',exit:'log-out',copy:'copy',accept:'phone',reject:'phone-off',yes:'check',no:'x'}
 for(const [id,n] of Object.entries(icons))decorate(get(id),n)
 for(const [selector,n] of Object.entries({'#issue button':'ticket','#request button':'user-plus','#auth button':'shield-check','[data-tab=users]':'users','[data-tab=invites]':'ticket','[data-tab=events]':'clock-3'}))decorate(document.querySelector(selector),n)
 if(!get('picker'))return
 const picker=get('picker'),button=get('emojiBtn'),field=get('text')
 const recent=()=>{try{return JSON.parse(localStorage.getItem('27-emotes-'+me.name)||'[]').filter(x=>emojiSet.has(x)).slice(0,24)}catch{return []}}
 function add(c){
  if(field.disabled||field.value.length+c.length-(field.selectionEnd-field.selectionStart)>field.maxLength)return
  field.setRangeText(c,field.selectionStart,field.selectionEnd,'end');field.dispatchEvent(new Event('input'))
  try{localStorage.setItem('27-emotes-'+me.name,JSON.stringify([c,...recent().filter(v=>v!==c)].slice(0,24)))}catch{}
  if(!matchMedia('(pointer:coarse)').matches)field.focus({preventScroll:true})
 }
 const groups=Object.entries(emojiGroups).map(([name,items])=>[tr(name),items])
 for(const [,items] of groups)for(const [c] of items)emojiSet.set(c,'e'+c.codePointAt(0).toString(16))
 function choose(i){
  const [title,items]=i===-1?[tr('اخیراً استفاده‌شده'),recent().map(c=>[c,c])]:groups[i]
  get('categoryName').textContent=title
  const grid=get('choices');grid.replaceChildren()
  for(const [c,label] of items){
   const b=document.createElement('button');b.type='button';b.title=label.replaceAll('-',' ');b.setAttribute('aria-label',c)
   b.append(symbol(emojiSet.get(c),true));b.onclick=()=>add(c);grid.append(b)
  }
  if(!items.length)grid.textContent=tr('هنوز ایموجی انتخاب نکردی.')
  grid.scrollTop=0
  Array.from(get('categories').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i+1)))
 }
 ;['clock-3','smile','heart','sparkles','paw-print','coffee','party-popper'].forEach((icon,j)=>{
  const b=document.createElement('button');b.type='button';b.title=j?groups[j-1][0]:tr('اخیر');b.setAttribute('aria-label',b.title)
  b.append(symbol(icon));b.onclick=()=>choose(j-1);get('categories').append(b)
 })
 button.onclick=()=>{
  if(!picker.hidden)return closeEmoji()
  if(field.disabled)return
  field.blur();picker.hidden=false;button.setAttribute('aria-expanded','true');choose(0)
 }
 document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target)&&!button.contains(e.target))closeEmoji()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeEmoji()})
})
