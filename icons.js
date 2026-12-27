function symbol(id,emoji=false){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
 svg.setAttribute('class',emoji?'emoji':'ico')
 svg.setAttribute('aria-hidden','true')
 use.setAttribute('href',(emoji?'/twemoji.svg#':'/lucide.svg#')+id)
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
function richMessage(body){
 const p=document.createElement('p')
 for(const {segment} of new Intl.Segmenter('fa',{granularity:'grapheme'}).segment(body)){
  const id=emojiSet.get(segment)
  if(!id){p.append(segment);continue}
  const em=document.createElement('span');em.className='emote'
  em.append(symbol(id,true),segment);p.append(em)
 }
 p.normalize();return p
}
document.addEventListener('DOMContentLoaded',()=>{
 const get=id=>document.getElementById(id)
 const icons={quickMake:'circle-plus',quickJoin:'key-round',closeNav:'x',togglePeople:'users',home:'audio-lines',friendsBtn:'users',panelOpen:'shield-check',logout:'log-out',new:'circle-plus',join:'key-round',menu:'menu',leave:'phone-off',cam:'video-off',mic:'mic-off',share:'copy',back:'arrow-right',sendMsg:'send-horizontal',emojiBtn:'smile',rec:'circle-dot',callFriend:'video',panelClose:'arrow-right',play:'volume-2',refresh:'refresh-cw',exit:'log-out',copy:'copy',accept:'phone',reject:'phone-off',yes:'check',no:'x'}
 for(const [id,n] of Object.entries(icons))decorate(get(id),n)
 for(const [selector,n] of Object.entries({'#issue button':'ticket','#request button':'user-plus','#auth button':'shield-check','[data-tab=users]':'users','[data-tab=invites]':'ticket','[data-tab=events]':'clock-3'}))decorate(document.querySelector(selector),n)
 if(!get('picker'))return
 const picker=get('picker'),button=get('emojiBtn'),field=get('text')
 const recent=()=>{try{return JSON.parse(localStorage.getItem('27-emotes-'+me.name)||'[]').filter(x=>emojiSet.has(x)).slice(0,24)}catch{return []}}
 function add(c){
  if(field.disabled||field.value.length+c.length-(field.selectionEnd-field.selectionStart)>field.maxLength)return
  field.setRangeText(c,field.selectionStart,field.selectionEnd,'end')
  try{localStorage.setItem('27-emotes-'+me.name,JSON.stringify([c,...recent().filter(v=>v!==c)].slice(0,24)))}catch{}
  field.focus({preventScroll:true})
 }
 const groups=Object.entries(emojiGroups)
 for(const [,items] of groups)for(const [c] of items)emojiSet.set(c,'e'+c.codePointAt(0).toString(16))
 function choose(i){
  const [title,items]=i===-1?['اخیراً استفاده‌شده',recent().map(c=>[c,c])]:groups[i]
  get('categoryName').textContent=title
  const grid=get('choices');grid.replaceChildren()
  for(const [c,label] of items){
   const b=document.createElement('button');b.type='button';b.title=label.replaceAll('-',' ');b.setAttribute('aria-label',c)
   b.append(symbol(emojiSet.get(c),true));b.onclick=()=>add(c);grid.append(b)
  }
  if(!items.length)grid.textContent='هنوز ایموجی انتخاب نکردی.'
  grid.scrollTop=0
  Array.from(get('categories').children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i+1)))
 }
 ;['clock-3','smile','heart','sparkles','paw-print','coffee','party-popper'].forEach((icon,j)=>{
  const b=document.createElement('button');b.type='button';b.title=j?groups[j-1][0]:'اخیر';b.setAttribute('aria-label',b.title)
  b.append(symbol(icon));b.onclick=()=>choose(j-1);get('categories').append(b)
 })
 button.onclick=()=>{
  if(!picker.hidden)return closeEmoji()
  if(field.disabled)return
  picker.hidden=false;button.setAttribute('aria-expanded','true');choose(0)
 }
 document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target)&&!button.contains(e.target))closeEmoji()})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeEmoji()})
})
