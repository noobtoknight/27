const incomingCall=(()=>{
 const box=$('ring'),enable=$('enableSound')
 let active,ctx,defaultTone
 let prefs={calls:true,messages:true,muted:[]},pop
 const muted=name=>prefs.muted.includes(name)
 const audible=()=>active&&prefs.calls&&!muted(active.name)
 const tracks=new Map()
 function load(url){
  if(!tracks.has(url))tracks.set(url,(async()=>{
   try{
    const res=await fetch(url,{signal:AbortSignal.timeout(4500)})
    if(res.status===200)return await res.arrayBuffer()
   }catch{}
   tracks.delete(url)
  })())
  return tracks.get(url)
 }
 async function decode(url){
  const bytes=await load(url)
  if(bytes)try{return await ctx.decodeAudioData(bytes.slice(0))}catch{}
 }
 function soundState(){
  enable.hidden=!audible()||ctx?.state==='running'
 }
 function updateMute(){
  const button=$('muteUser')
  if(!button)return
  const off=muted(button.dataset.user)
  button.textContent=off?tr('لغو بی‌صدا'):tr('بی‌صدا')
  button.title=off?tr('فعال کردن اعلان‌های این کاربر'):tr('قطع اعلان پیام و صدای تماس این کاربر')
  button.setAttribute('aria-pressed',String(off))
  decorate(button,off?'volume-2':'volume-x')
 }
 function configure(settings){
  prefs=settings
  $('callSounds').checked=prefs.calls
  $('messageSounds').checked=prefs.messages
  if(prefs.calls)load('/ringtone')
  if(prefs.messages)load('/message-tone')
  updateMute()
  if(active&&!audible())silence(active)
  if(!prefs.messages)stopPop()
  soundState()
 }
 $('callSounds').onchange=$('messageSounds').onchange=()=>{
  send('sounds',{calls:$('callSounds').checked,messages:$('messageSounds').checked})
 }
 function idle(){
  if(!audible()&&!pop&&ctx?.state==='running')ctx.suspend().catch(()=>{})
 }
 function stopPop(){
  pop?.stop();pop?.disconnect();pop=null;idle()
 }
 async function message(){
  if(!prefs.messages||active)return
  const original=prefs
  const ready=unlock()
  if(!ctx)return
  const buffer=await decode('/message-tone')
  if(ctx.state!=='running')await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,700))])
  if(!buffer||prefs!==original||active||ctx.state!=='running')return idle()
  pop?.stop()
  const source=pop=ctx.createBufferSource()
  source.buffer=buffer
  source.connect(ctx.destination)
  source.onended=()=>{if(pop===source){pop=null;idle()}}
  source.start()
 }
 // Unlock audio on the first interaction, including after a session restore.
 function unlock(){
  try{
   if(!ctx||ctx.state==='closed'){
    ctx=new (window.AudioContext||window.webkitAudioContext)()
    ctx.onstatechange=soundState
   }
   if(ctx.state!=='running')return ctx.resume().catch(soundState)
  }catch{soundState()}
 }
 function prime(){
  Promise.resolve(unlock()).then(idle)
  window.removeEventListener('pointerup',prime)
  window.removeEventListener('keydown',prime)
 }
 window.addEventListener('pointerup',prime)
 window.addEventListener('keydown',prime)
 function phoneRing(){
  if(defaultTone)return defaultTone
  const rate=ctx.sampleRate
  defaultTone=ctx.createBuffer(1,Math.round(rate*2.8),rate)
  const samples=defaultTone.getChannelData(0)
  for(const start of [0,.58]){
   for(let i=0;i<.42*rate;i++){
    const t=i/rate,fade=Math.min(1,t*80,(.42-t)*40)
    samples[Math.round(rate*start)+i]=.09*fade*(Math.sin(2*Math.PI*440*t)+Math.sin(2*Math.PI*480*t))
   }
  }
  return defaultTone
 }
 async function play(call){
  if(!ctx||call.loading||call.source)return
  call.loading=true
  const buffer=await decode('/ringtone')
  if(active!==call||!audible())return
  const source=call.source=ctx.createBufferSource()
  source.buffer=buffer||phoneRing()
  source.loop=true
  source.connect(ctx.destination)
  source.start()
 }
 function silence(call){
  call.source?.stop()
  call.source?.disconnect()
  call.source=null
  idle()
 }
 function stop(id){
  const call=active
  if(!call||id!==undefined&&call.id!==id)return
  active=null
  clearTimeout(call.timer)
  silence(call)
  box.close()
  $('ringCaller').querySelector('.avatar')?.remove()
  $('incomingName').replaceChildren()
  soundState()
 }
 function start({name,id}){
  stop()
  const call=active={id,name,timer:setTimeout(()=>stop(id),30000)}
  stopPop()
  $('ringCaller').prepend(avatar(name))
  $('incomingName').replaceChildren(node('small',tr('تماس ورودی')),node('bdi',displayName(name)))
  box.showModal()
  if(audible()){unlock();play(call)}
  soundState()
 }
 function reset(){
  stop();stopPop();tracks.clear()
  prefs={calls:true,messages:true,muted:[]}
 }
 function respond(type){
  if(!active)return
  const {name,id}=active
  stop()
  send(type,{name,ringId:id})
 }
 enable.textContent=tr('صدای زنگ')
 decorate(enable,'volume-2')
 enable.onclick=()=>{if(active){unlock();play(active)}}
 $('accept').onclick=()=>respond('callFriend')
 $('reject').onclick=()=>respond('decline')
 box.addEventListener('close',()=>{if(!box.open)respond('decline')})
 return {start,stop,reset,message,configure,muted,updateMute}
})()
