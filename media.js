const peers=new Map(),local={},tiles=new Map()
let people=[],recording,requesting=false
// Deafen only changes this listener's playback and outgoing microphone.
let deafened=false,resumeTrack=null
function setDeafened(on){
 if(!room||on===deafened)return
 deafened=on
 decorate($('deafen'),on?'headphones-off':'headphones')
 if(on){
  resumeTrack=local.audio?.enabled&&!soundcheck.ptt()?local.audio:null
  if(local.audio)soundcheck.input(local.audio)
 }else{
  if(resumeTrack&&resumeTrack===local.audio&&!soundcheck.ptt())resumeTrack.enabled=true
  resumeTrack=null
 }
 for(const [name,tile] of tiles)tile.querySelector('video').muted=on||name===me.name
 paint()
}
function paint(){
 $('mic').disabled=deafened||micPending
 $('deafen').disabled=micPending
 $('deafen').classList.toggle('silenced',deafened)
 for(const [kind,id,label] of [['audio','mic',tr('میکروفون')],['video','cam',tr('وب‌کم')]]){
  const sharing=id==='cam'&&$('screenShare').classList.contains('on')
  const on=!!local[kind]&&!sharing&&!(kind==='audio'&&deafened)
  const cameraHint=uiLanguage==='fa'?'برای روشن کردن دوربین اشتراک را متوقف کن':'Stop sharing before turning on your camera'
  $(id).textContent=label+(on?tr(' روشن'):tr(' خاموش'))
  $(id).title=kind==='audio'&&deafened?(uiLanguage==='fa'?'اول صدای تماس را وصل کن':'Undeafen first'):sharing?cameraHint:on?(kind==='audio'?tr('بی‌صدا کردن'):tr('خاموش کردن دوربین')):(kind==='audio'?tr('روشن کردن میکروفون'):tr('روشن کردن دوربین'))
  $(id).setAttribute('aria-pressed',String(on));$(id).classList.toggle('on',on)
  decorate($(id),id==='mic'?(on?'mic':'mic-off'):(on?'video':'video-off'))
 }
 if(me&&tiles.has(me.name)){
  const v=tiles.get(me.name).querySelector('video')
  v.srcObject=new MediaStream(local.video?[local.video]:[]);v.className=local.video?'on':''
 }
 $('talk').hidden=deafened||!soundcheck.ptt()
 if(room)send('media',{audio:!!local.audio?.enabled,video:!!local.video})
 if(room)callLog.devices()
 speech.listen(local.audio)
 studio.voice()
}
let micPending=false
async function toggle(kind,id,bit){
 if(!room||!can(bit)||kind==='audio'&&(micPending||deafened&&!local.audio))return
 if(kind==='audio'){micPending=true;$('deafen').disabled=true}
 const session=room
 let phase='capture'
 if(kind==='audio'&&!local.audio)speech.prepare()
 $(id).disabled=true
 try{
  if(local[kind]){local[kind].stop();delete local[kind];callLog.event('stopped',{kind})}
  else{
   const stream=await soundcheck.capture(kind)
   const t=stream.getTracks()[0]
   if(room!==session){t.stop();return}
   local[kind]=t;if(kind==='audio')soundcheck.input(t)
   callLog.event('capture',{kind,enabled:t.enabled,muted:t.muted})
   t.onended=()=>{if(local[kind]===t){callLog.event('ended',{kind});delete local[kind];paint()}}
  }
  phase='replace'
  await Promise.all([...peers.values()].map(p=>p.senders[kind]?.replaceTrack(local[kind]||null)))
 }catch(e){if(room!==session)return;callLog.error(phase,e,undefined,kind);local[kind]?.stop();delete local[kind];toast(tr('اتصال دستگاه و مجوز مرورگر را بررسی کن.'))}
 finally{if(kind==='audio')micPending=false;$(id).disabled=false;paint()}
}
function canEject(x){
 return !room.private&&x.name!==me.name&&x.rank!=='Admin'&&
  (me.admin||(room.gid?community.canRemove(x.name):me.name===room.owner))
}
function ejectFromCall(x){
 const name=displayName(x.name,true)
 if(canEject(x)&&confirm(uiLanguage==='fa'?'«'+name+'» از تماس خارج شود؟':'Disconnect '+name+' from the call?'))send('eject',{name:x.name})
}
function updateEject(tile,x){
 if(!x)return
 const existing=tile.querySelector('.eject')
 if(!canEject(x)){existing?.remove();return}
 if(!existing){
  const remove=btn(tr('خارج کردن'),()=>ejectFromCall(x))
  remove.className='eject';tile.append(remove)
 }
}
function createTile(x){
 const t=node('div',null,'tile'),v=node('video')
 v.autoplay=true;v.playsInline=true;v.muted=deafened||x.name===me.name
 v.onresize=()=>{
  if(v.videoWidth&&v.videoHeight)t.style.setProperty('--feed',v.videoWidth/v.videoHeight)
 }
 t.append(profileLink(avatar(x.name,true),x.name,true),v,profileLink(node('span'),x.name,true))
 updateEject(t,x)
 tiles.set(x.name,t);$('tiles').append(t)
}
function direction(bit,other){
 return can(bit)?(other&bit?'sendrecv':'sendonly'):(other&bit?'recvonly':'inactive')
}
async function connect(x){
 const name=x.name
 const p=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
 peers.set(name,p);p.senders={};p.stream=new MediaStream();p.rights=x.rights
 callLog.observe(p,name)
 p.onicecandidate=e=>{if(e.candidate&&peers.get(name)===p)send('ice',{name,value:e.candidate})}
 p.ontrack=e=>{
  if(peers.get(name)!==p||!(x.rights&(e.track.kind==='audio'?1:2))){e.track.stop();return}
  p.stream.addTrack(e.track)
  const v=tiles.get(name).querySelector('video')
  if(v.srcObject!==p.stream){v.srcObject=p.stream;soundcheck.route(v)}
  v.onplaying=()=>{if(peers.get(name)===p)callLog.event('playing',{muted:v.muted},name)}
  v.play().catch(err=>{
   if(peers.get(name)===p&&v.paused){callLog.error('play',err,name);$('play').hidden=false}
  })
 }
 p.onconnectionstatechange=()=>{if(p.connectionState==='failed')toast(tr('ارتباط مستقیم با ')+displayName(name,true)+tr(' برقرار نشد.'))}
 if(me.name<name){
  for(const kind of ['audio','video']){
   const t=p.addTransceiver(kind,{direction:direction(kind==='audio'?1:2,x.rights)})
   p.senders[kind]=t.sender
   if(local[kind])await t.sender.replaceTrack(local[kind])
  }
  await p.setLocalDescription(await p.createOffer())
  if(peers.get(name)===p)send('offer',{name,value:p.localDescription})
 }
}
function stopRecording(){
 if(recording?.state==='recording')recording.stop()
 recording=null;requesting=false;$('consent').hidden=true;$('yes').hidden=false
}
function mediaReset(keepMic=false,switching=false){
 resumeTrack=null
 if(!switching){deafened=false;decorate($('deafen'),'headphones')}
 $('deafen').classList.toggle('silenced',deafened)
 $('mic').disabled=deafened||micPending
 soundcheck.resetCall()
 speech.stop()
 voicePing.stop()
 resetCallView()
 stopRecording()
 for(const p of peers.values())p.close()
 peers.clear();people=[];tiles.clear();$('tiles').replaceChildren()
 for(const k of Object.keys(local)){
  if(k==='audio'&&keepMic&&local.audio.readyState==='live')continue
  local[k].stop();delete local[k]
 }
 $('play').hidden=true
 for(const [id,t] of [['mic',tr('میکروفون')],['cam',tr('وب‌کم')]]){$(id).textContent=t+tr(' خاموش');$(id).classList.remove('on');decorate($(id),id==='mic'?'mic-off':'video-off')}
}
async function mediaReceive(m){
 const session=room
 try{return await processMedia(m)}catch(e){
  if(room===session)callLog.error(m.type==='members'?'setup':m.type,e,m.name)
  throw e
 }
}
async function processMedia(m){
 if(m.type==='members'){
  people=m.people;directory()
  for(const [n,t] of tiles)if(!people.some(x=>x.name===n)){
   peers.get(n)?.close();peers.delete(n);t.remove();tiles.delete(n)
  }
  for(const x of people){
   if(!tiles.has(x.name))createTile(x)
   const tile=tiles.get(x.name)
   paintTile(x,tile)
   tile.classList.toggle('speaking',!!x.speaking)
   tile.querySelector('video').classList.toggle('on',!!x.video)
   if(x.name!==me.name&&!peers.has(x.name))await connect(x)
  }
  arrangeCall()
  return
 }
 if(m.type==='ask'){
  showConsent(false)
  requesting=true;$('consent').hidden=false;$('yes').hidden=me.admin
  $('question').textContent=me.admin?tr('در انتظار رضایت همهٔ اعضا'):tr('مدیر درخواست ضبط صدا و تصویر دارد. موافقی؟')
  return
 }
 if(m.type==='recordEnd'){stopRecording();return}
 if(m.type==='recording'){
  showConsent(true)
  requesting=true;$('consent').hidden=false
  $('question').textContent=tr('ضبط صدا و تصویر فعال است.');$('yes').hidden=true
  if(me.admin)try{await capture()}catch{send('stopRecord');toast(tr('ضبط در این مرورگر ممکن نشد.'))}
  return
 }
 const p=peers.get(m.name)
 if(!p){
  if(['offer','answer','ice'].includes(m.type))callLog.event('error',{phase:m.type,error:'InvalidStateError'})
  return
 }
 if(m.type==='ice')return p.addIceCandidate(m.value)
 if(m.type==='offer'||m.type==='answer'){
  await p.setRemoteDescription(m.value)
  if(m.type==='offer'){
   for(const t of p.getTransceivers()){
    const k=t.receiver.track.kind
    t.direction=direction(k==='audio'?1:2,p.rights)
    p.senders[k]=t.sender
    if(local[k])await t.sender.replaceTrack(local[k])
   }
   await p.setLocalDescription(await p.createAnswer())
   if(peers.get(m.name)===p)send('answer',{name:m.name,value:p.localDescription})
  }
 }
}
async function capture(){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=960;canvas.height=540
 const audio=new AudioContext(),mix=audio.createMediaStreamDestination(),sources=new Map()
 await audio.resume()
 if(!requesting){audio.close();return}
 const out=canvas.captureStream(15);out.addTrack(mix.stream.getAudioTracks()[0])
 const rec=recording=new MediaRecorder(out,{videoBitsPerSecond:1400000})
 const chunks=[]
 const draw=()=>{
  if(recording!==rec||rec.state==='inactive')return
  const cols=Math.ceil(Math.sqrt(people.length)),w=960/cols,h=540/Math.ceil(people.length/cols)
  ctx.fillStyle='#000';ctx.fillRect(0,0,960,540)
  people.forEach((x,i)=>{
   const v=tiles.get(x.name)?.querySelector('video'),left=i%cols*w,top=Math.floor(i/cols)*h
   if(v?.readyState>=2&&v.videoWidth&&v.videoHeight&&x.video){
    const scale=Math.min(w/v.videoWidth,h/v.videoHeight)
    const width=v.videoWidth*scale,height=v.videoHeight*scale
    ctx.drawImage(v,left+(w-width)/2,top+(h-height)/2,width,height)
   }
   ctx.fillStyle='white';ctx.font='16px sans-serif';ctx.fillText(displayName(x.name,true),left+12,top+h-16)
   const track=x.name===me.name?local.audio:peers.get(x.name)?.stream.getAudioTracks()[0]
   if(track&&!sources.has(track)){
    const input=audio.createMediaStreamSource(new MediaStream([track]))
    input.connect(mix);sources.set(track,input)
   }
  })
 }
 rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
 rec.onerror=()=>send('stopRecord')
 rec.onstop=()=>{
  clearInterval(loop);clearTimeout(limit);audio.close();out.getTracks().forEach(t=>t.stop())
  if(!chunks.length){toast(tr('ضبط خیلی کوتاه بود و فایلی ذخیره نشد.'));return}
  const a=node('a');a.href=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}))
  a.download='27-'+Date.now()+(rec.mimeType.includes('mp4')?'.mp4':'.webm');a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 const loop=setInterval(draw,67),limit=setTimeout(()=>send('stopRecord'),1800000)
 draw();rec.start(1000);draw()
}
document.addEventListener('DOMContentLoaded',()=>{
 $('play').onclick=()=>{
  $('play').hidden=true
  for(const [name,tile] of tiles){
   const v=tile.querySelector('video')
   if(name!==me.name&&v.srcObject)v.play().catch(err=>{
    if(tiles.get(name)===tile&&v.paused){callLog.error('play',err,name);$('play').hidden=false}
   })
  }
 }
 $('deafen').onclick=()=>setDeafened(!deafened)
 $('mic').onclick=()=>toggle('audio','mic',1);$('cam').onclick=()=>toggle('video','cam',2)
 $('rec').onclick=()=>send('record');$('yes').onclick=()=>{send('yes');$('yes').hidden=true;$('question').textContent=tr('در انتظار رضایت دیگران')}
 $('no').onclick=()=>{stopRecording();send('stopRecord')}
})

// Only measure the already-enabled microphone. Never connect it to speakers.
const speech=(()=>{
 let ctx,source,timer,track
 function activity(m){
  if(room?.id!==m.room)return
  const p=people.find(x=>x.name===m.name)
  if(p)p.speaking=m.on
  tiles.get(m.name)?.classList.toggle('speaking',m.on)
  for(const el of $('personList').querySelectorAll('.voiceRoster .person'))if(el.dataset.voice===m.name){
   el.classList.toggle('speaking',m.on)
   el.querySelector('small').textContent=m.on?tr('در حال صحبت'):tr('میکروفون روشن')
  }
 }
 function prepare(){
  try{
   if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)()
   if(ctx.state!=='running')ctx.resume().catch(()=>{})
  }catch{}
 }
 function stop(){
  clearInterval(timer)
  source?.disconnect();source=track=null
  ctx?.close().catch(()=>{});ctx=null
 }
 function listen(next){
  if(!next){stop();return}
  if(next===track)return
  prepare()
  if(!ctx)return
  try{
   track=next
   const meter=ctx.createAnalyser()
   meter.fftSize=2048
   const sample=new Float32Array(meter.fftSize)
   source=ctx.createMediaStreamSource(new MediaStream([track]))
   source.connect(meter)
   let active=false,hold=0,lastSent=0,noise=.002,frames=0
   function measure(){
    if(!room||track!==next||next.readyState!=='live')return stop()
    meter.getFloatTimeDomainData(sample)
    let sum=0
    for(const x of sample)sum+=x*x
    const level=Math.sqrt(sum/sample.length)
    const now=performance.now()
    const above=level>Math.max(active ? .009 : .015,noise*3)
    if(!active&&!above)noise+=.04*(level-noise)
    frames=above?frames+1:0
    if(frames>=2||active&&above)hold=now+360
    const on=next.enabled&&!next.muted&&ctx.state==='running'&&now<hold
    if(on===active&&(!on||now-lastSent<1600))return
    active=on;lastSent=now
    send('speaking',{room:room.id,on})
   }
   timer=setInterval(measure,55)
  }catch{stop()}
 }
 return {activity,prepare,listen,stop}
})()
