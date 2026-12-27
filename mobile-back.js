// Mouse buttons 4/5, keyboard shortcuts and browser arrows all trigger popstate.
// Keep private destinations in this tab only. The history entries contain opaque
// indices scoped to one login, never account names, room IDs or message text.
function desktopNavigation(){
 let pages=[],at=0,session=null,loading=null
 const state=()=>({session27:session,step:at})
 function start(){
  session=Array.from(crypto.getRandomValues(new Uint32Array(2))).join('-')
  pages=[{id:'lobby'}];at=0;loading=null
  // Give Back a same-document target for dialogs opened on the landing page.
  if(history.state?.session27&&history.state.step>=0)history.replaceState(state(),'')
  else{
   history.replaceState({...state(),step:-1},'')
   history.pushState(state(),'')
  }
 }
 function reset(){pages=[];session=null;loading=null}
 function remember(id){
  if(!session)return
  const next=id!=='channel'?{id}:dmName?{id,friend:dmName}:{id,gid:community.currentId(),topic:channel}
  if(loading&&id==='channel'){
   const requested=loading
   loading=null
   // Several Back/Forward presses may precede the WebSocket reply.
   if(requested!==pages[at])return
   pages[at]=next
   return
  }
  const prev=pages[at]
  if(prev.id===id&&prev.friend===next.friend&&prev.gid===next.gid&&prev.topic===next.topic)return
  at++
  pages.length=at
  pages.push(next)
  history.pushState(state(),'')
 }
 function fallback(id){
  loading=null
  pages[at]={id}
  navigate(id)
 }
 function restore(){
  const target=pages[at]
  if(target.id!=='channel')return navigate(target.id)
  loading=target
  if(target.friend){
   if(!me.friends.some(f=>f.accepted&&f.name===target.friend))return fallback('inbox')
   send('dm',{name:target.friend},true)
  }else if(target.gid){
   if(!community.hasGroup(target.gid))return fallback('groups')
   send('groupOpen',{gid:target.gid,id:target.topic,resume:true},true)
  }else if(room?.id===target.topic)send('resumeRoom',{},true)
  else fallback('lobby') // Never join an old call just by traversing history.
 }
 function denied(){
  if(!loading)return
  const failed=loading
  loading=null
  if(failed!==pages[at])return restore()
  fallback(failed.friend?'inbox':failed.gid?'groups':'lobby')
 }
 function pop(entry){
  if(!session||!me||!entry?.session27)return
  // After a reload/login an older entry must never restore another session.
  const step=entry.session27===session?entry.step:-1
  if(step===at)return
  const dialog=Array.from(document.querySelectorAll('dialog[open]')).at(-1)
  if(dialog||focusCall||document.querySelector('aside.show')||!$('picker').hidden){
   if(dialog)dialog.close()
   else if(focusCall)setFull(false)
   else if(!$('picker').hidden)closeEmoji()
   else drawer(false)
   history.go(at-step)
   return
  }
  if(step===-1){
   if(at===0)toast(tr('برای خروج از سایت دوباره برگشت را بزن.'))
   else {at=0;restore()}
   return
  }
  if(!pages[step])return
  at=step
  restore()
 }
 return {start,remember,pop,denied,reset,cancelReplay(){loading=null}}
}

// Touch devices retain their layer-by-layer Back and leave confirmation.
const mobileBack=(()=>{
 const touch=matchMedia('(pointer:coarse)')
 const desktop=desktopNavigation()
 // Resizing a desktop window must not switch history formats.
 const enabled=()=>touch.matches
 const key='view27'
 let trail=['lobby'],pending=null,exitTimer=0,returnChat=null,leaving=false
 let current=Number(history.state?.[key]??0)
 const openDialogs=()=>Array.from(document.querySelectorAll('dialog[open]'))
 const drawerOpen=()=>document.querySelector('aside').classList.contains('show')
 const listOpen=()=>!$('people').hidden&&(focusCall||compact.matches)
 const privacyOpen=()=>me&&$('settings').open&&!$('privacy').hidden
 function remember(id){
  if(!enabled())return desktop.remember(id)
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
  if(!enabled())return desktop.pop(e.state)
  if(e.state?.[key]===undefined)return
  const prev=current
  current=e.state[key]
  const skip=pending===current
  pending=null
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
 return {remember,back,enabled,left,denied:desktop.denied,cancelReplay:desktop.cancelReplay,
  start(){if(!enabled())desktop.start()},
  returned(){leaving=false;returnChat=null;sync()},
  reset(){desktop.reset();leaving=false;returnChat=null;trail=['lobby']}}
})()
