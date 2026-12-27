// Mirror the active mobile layers in same-document history. No account data or
// conversation identifiers go into URLs or browser history.
const mobileBack=(()=>{
 const touch=matchMedia('(pointer:coarse)')
 const enabled=()=>handset.matches||touch.matches
 const key='view27'
 let trail=['lobby'],pending=null,exitTimer=0,returnChat=null,leaving=false
 let current=Number(history.state?.[key]??0)
 const openDialogs=()=>Array.from(document.querySelectorAll('dialog[open]'))
 const drawerOpen=()=>document.querySelector('aside').classList.contains('show')
 const listOpen=()=>!$('people').hidden&&(focusCall||compact.matches)
 const privacyOpen=()=>me&&$('settings').open&&!$('privacy').hidden
 function remember(id){
  if(id==='lobby')trail=['lobby']
  else if(id!=='channel'){
   const i=trail.indexOf(id)
   if(i>=0)trail.length=i+1
   else trail.push(id)
  }
  sync()
 }
 function layers(){
  let count=me?trail.length-1:Number(reg)
  if(me&&!$('channel').hidden)count++
  if(room&&focusCall)count++
  else if(room&&$('chat').hidden)count++
  if(listOpen())count++
  if(drawerOpen())count++
  if(!$('picker').hidden)count++
  if(privacyOpen())count++
  return count+openDialogs().length
 }
 function back(){
  const dialog=openDialogs().at(-1)
  if(dialog){
   if(dialog===$('settings')&&privacyOpen())showSettings()
   else dialog.close()
  }else if(!$('picker').hidden)closeEmoji()
  else if(drawerOpen())drawer(false)
  else if(listOpen())membersOpen(false)
  else if(focusCall)setFull(false)
  else if(room&&$('chat').hidden)foldChat(false)
  else if(inCallView()&&!room.gid)$('leavePrompt').showModal()
  else if(me&&!$('channel').hidden)navigate(trail.at(-1))
  else if(me&&trail.length>1)navigate(trail.at(-2))
  else if(!me&&reg)$('mode').click()
  else return false
  return true
 }
 function sync(){
  if(!enabled()||pending!==null)return
  const depth=layers()
  if(exitTimer){
   if(!depth)return
   clearTimeout(exitTimer);exitTimer=0
  }
  if(history.state?.[key]===undefined){
   current=0
   history.replaceState({[key]:0},'')
  }
  const target=1+depth
  // A close button should consume the same entry as the phone's Back action.
  if(current>target){
   pending=target
   history.go(target-current)
   return
  }
  while(current<target)history.pushState({[key]:++current},'')
 }
 window.addEventListener('popstate',e=>{
  if(e.state?.[key]===undefined)return
  const prev=current
  current=e.state[key]
  const skip=pending===current
  pending=null
  if(!enabled())return
  if(!skip&&current<prev&&!back()&&current===0){
   toast(tr('برای خروج از سایت دوباره برگشت را بزن.'))
   exitTimer=setTimeout(()=>{exitTimer=0;$('toast').hidden=true;sync()},2600)
   return
  }
  sync()
 })
 const watch=new MutationObserver(sync)
 for(const el of [...document.querySelectorAll('dialog'),$('privacy'),$('picker'),$('people'),$('chat'),$('codeLabel'),$('dash'),document.querySelector('aside')]){
  watch.observe(el,{attributes:true,attributeFilter:['open','hidden','class']})
 }
 $('settings').addEventListener('cancel',e=>{
  if(privacyOpen()){e.preventDefault();showSettings()}
 })
 $('confirmLeave').onclick=()=>{
  if(!room)return
  leaving=true;returnChat=room.private?dmName:null
  $('leavePrompt').close()
  send('leave')
 }
 function left(){
  $('leavePrompt').close()
  const friend=returnChat;returnChat=null
  const goBack=enabled()&&leaving;leaving=false
  if(!goBack)return page('lobby')
  page(trail.at(-1))
  if(friend&&me?.friends.some(f=>f.accepted&&f.name===friend))send('dm',{name:friend})
 }
 // Re-arm at home after an intentional interaction. A second Back before
 // timeout is left to the browser, so the user can always leave the site.
 document.addEventListener('pointerdown',()=>{
  if(!exitTimer)return
  clearTimeout(exitTimer);exitTimer=0;$('toast').hidden=true;sync()
 },true)
 handset.addEventListener('change',sync)
 touch.addEventListener('change',sync)
 sync()
 return {remember,back,enabled,left,returned(){leaving=false;returnChat=null;sync()},reset(){leaving=false;returnChat=null;trail=['lobby']}}
})()
