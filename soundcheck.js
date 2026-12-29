// Device preferences belong to the signed-in user and this browser only.
const soundcheck=(()=>{
 const defaults={noise:true,echo:true,joinMuted:true,switchMuted:false,ptt:false,inputAudio:'',outputAudio:'',inputCamera:''}
 let config={...defaults},owner,probe,animation,audio,version=0,videoIntent=null,sharing=null,holding=false
 const box=$('devices')
 const choose=(en,fa)=>uiLanguage==='fa'?fa:en
 function settings(){
  if(me?.name!==owner){
   owner=me?.name;config={...defaults}
   if(owner)try{Object.assign(config,JSON.parse(localStorage.getItem('27-devices-'+owner)||'{}'))}catch{}
  }
  return config
 }
 function input(track){
  holding=false
  track.enabled=!deafened&&!settings().ptt
  $('talk').classList.remove('holding')
 }
 async function route(el){
  const id=settings().outputAudio
  if(!el.setSinkId||el.sinkId===id)return
  try{await el.setSinkId(id)}catch(e){if(room)callLog.error('output',e);if(box.open)$('deviceMessage').textContent=tr('اتصال دستگاه و مجوز مرورگر را بررسی کن.')}
 }
 async function capture(kind){
  const c=settings(),constraints=kind==='video'?videoSettings():{echoCancellation:c.echo,noiseSuppression:c.noise}
  const id=kind==='video'?c.inputCamera:c.inputAudio
  if(id)constraints.deviceId={exact:id}
  return navigator.mediaDevices.getUserMedia({[kind]:constraints})
 }
 async function list(){
  if(!navigator.mediaDevices?.enumerateDevices)return
  const all=await navigator.mediaDevices.enumerateDevices().catch(()=>[])
  if(!box.open)return
  for(const [id,kind] of [['inputAudio','audioinput'],['inputCamera','videoinput'],['outputAudio','audiooutput']]){
   const select=$(id)
   select.replaceChildren(new Option(choose('System default','پیش‌فرض دستگاه'),''))
   for(const d of all.filter(d=>d.kind===kind&&d.deviceId&&d.deviceId!=='default')){
    select.add(new Option(d.label||choose('Device ','دستگاه ')+number(select.options.length),d.deviceId))
   }
   select.value=config[id]
   if(select.selectedIndex<0)select.add(new Option(choose('Saved device unavailable','دستگاه ذخیره‌شده در دسترس نیست'),config[id],true,true))
  }
  $('outputLabel').hidden=!HTMLMediaElement.prototype.setSinkId
 }
 function stop(){
  ++version;cancelAnimationFrame(animation)
  probe?.getTracks().forEach(t=>t.stop());probe=null
  $('testPreview').srcObject=null;$('testPreview').hidden=true
  audio?.close().catch(()=>{});audio=null
  $('level').style.width='0%'
  for(const id of ['testMic','testVideo','testSpeaker']){
   const b=$(id)
   b.classList.remove('testing')
   if(b.dataset.original){b.textContent=b.dataset.original;decorate(b,b.dataset.icon)}
  }
 }
 function update(){
  $('talkHelp').hidden=!config.ptt
  try{localStorage.setItem('27-devices-'+owner,JSON.stringify(config))}catch{}
 }
 for(const id of Object.keys(defaults))$(id).onchange=()=>{
  const el=$(id);config[id]=el.type==='checkbox'?el.checked:el.value
  if(id==='outputAudio')for(const v of document.querySelectorAll('#tiles video:not([muted])'))route(v)
  if(id==='ptt'&&local.audio){
   if(config.ptt){input(local.audio);paint()}
   else toggle('audio','mic',1)
  }
  stop();update();if(room)studio.voice()
 }
 $('pickerMuted').onchange=()=>{
  config.switchMuted=$('pickerMuted').checked
  update();studio.voice()
 }
 $('openDevices').onclick=()=>{
  settings();stop();$('deviceMessage').textContent=''
  for(const id of ['noise','echo','joinMuted','switchMuted','ptt'])$(id).checked=config[id]
  $('talkHelp').hidden=!config.ptt
  for(const id of ['inputAudio','outputAudio','inputCamera']){
   $(id).replaceChildren(new Option(choose('System default','پیش‌فرض دستگاه'),''))
   if(config[id])$(id).add(new Option(choose('Saved device','دستگاه ذخیره‌شده'),config[id],true,true))
  }
  $('outputLabel').hidden=!HTMLMediaElement.prototype.setSinkId
  box.showModal();list()
 }
 box.addEventListener('close',stop)
 async function test(kind){
  const b=$(kind==='audio'?'testMic':'testVideo'),already=b.classList.contains('testing')
  stop();if(already)return
  const run=version
  $('deviceMessage').textContent=''
  b.dataset.original||=b.textContent;b.textContent=choose('Stop test','پایان آزمایش');b.classList.add('testing')
  try{
   if(kind==='audio'){audio=new AudioContext();await audio.resume()}
   const stream=await capture(kind)
   if(run!==version||!box.open){stream.getTracks().forEach(t=>t.stop());return}
   probe=stream;list()
   if(kind==='video'){
    const v=$('testPreview');v.srcObject=stream;v.hidden=false;return
   }
   const meter=audio.createAnalyser();meter.fftSize=1024
   audio.createMediaStreamSource(stream).connect(meter)
   const buf=new Float32Array(1024)
   const draw=()=>{
    meter.getFloatTimeDomainData(buf)
    const power=Math.sqrt(buf.reduce((v,n)=>v+n*n,0)/buf.length)
    $('level').style.width=Math.min(100,power*450)+'%'
    animation=requestAnimationFrame(draw)
   }
   draw()
  }catch{if(run===version){stop();$('deviceMessage').textContent=tr('اتصال دستگاه و مجوز مرورگر را بررسی کن.')}}
 }
 $('testMic').onclick=()=>test('audio');$('testVideo').onclick=()=>test('video')
 $('testSpeaker').onclick=async()=>{
  stop();const run=version
  try{
   const ctx=audio=new AudioContext()
   if(config.outputAudio&&ctx.setSinkId)await ctx.setSinkId(config.outputAudio)
   await ctx.resume();if(!box.open||run!==version)return
   const oscillator=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime
   oscillator.frequency.value=520;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.07,now+.03)
   gain.gain.exponentialRampToValueAtTime(.0001,now+.55);oscillator.connect(gain);gain.connect(ctx.destination)
   oscillator.onended=()=>{if(run===version)stop()};oscillator.start();oscillator.stop(now+.58)
  }catch{if(run===version){stop();$('deviceMessage').textContent=tr('اتصال دستگاه و مجوز مرورگر را بررسی کن.')}}
 }
 function press(on){
  if(!config.ptt||!local.audio||deafened)return
  if(holding===on)return
  holding=on;local.audio.enabled=on;$('talk').classList.toggle('holding',on);studio.voice()
  if(room)send('media',{audio:on,video:!!local.video})
 }
 $('talk').addEventListener('pointerdown',e=>{
  if(config.ptt&&local.audio&&e.button===0){
   $('talk').setPointerCapture(e.pointerId);press(true)
  }
 })
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('talk').addEventListener(ev,()=>press(false))
 document.addEventListener('keydown',e=>{
  if(e.code!=='Space'||!config.ptt||!local.audio||e.target.closest('input,textarea,select,dialog,button:not(#talk,#mic),[contenteditable=true]'))return
  e.preventDefault();if(!e.repeat)press(true)
 })
 document.addEventListener('keyup',e=>{if(e.code==='Space')press(false)})
 window.addEventListener('blur',()=>press(false))
 document.addEventListener('visibilitychange',()=>{if(document.hidden)press(false)})
 function dial(video){videoIntent=video?{name:dmName,until:Date.now()+10000}:null}
 function entered(m){
  settings()
  const camera=m.private&&videoIntent?.name===m.title&&videoIntent.until>Date.now()
  videoIntent=null
  if(!m.switched&&!config.joinMuted&&!local.audio)toggle('audio','mic',1)
  if(camera)toggle('video','cam',2)
  if(local.audio&&config.ptt){input(local.audio);paint()}
 }
 function resetCall(){
  sharing=null;videoIntent=null;holding=false
  $('screenShare').classList.remove('on');$('talk').classList.remove('holding');$('talk').hidden=true;toolIcon(screen,tr('اشتراک صفحه'),'screen')
  $('cam').disabled=false
 }
 function reset(){stop();resetCall();owner=null;config={...defaults}}
 const screen=$('screenShare')
 toolIcon(screen,tr('اشتراک صفحه'),'screen')
 screen.onclick=async()=>{
  if(!room||screen.disabled||$('cam').disabled&&!sharing)return
  const session=room
  if(sharing){sharing.stop();sharing.onended();return}
  screen.disabled=true
  try{
   const stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:12,max:20}},audio:false})
   const track=stream.getVideoTracks()[0]
   if(room!==session||!inCallView()){track.stop();return}
   local.video?.stop()
   sharing=local.video=track
   track.onended=()=>{
    if(local.video!==track)return
    delete local.video;sharing=null;$('cam').disabled=false;screen.classList.remove('on')
    toolIcon(screen,tr('اشتراک صفحه'),'screen');screen.hidden=!inCallView()
    for(const p of peers.values())p.senders.video?.replaceTrack(null).catch(()=>{})
    paint()
   }
   $('cam').disabled=true;screen.classList.add('on');toolIcon(screen,tr('پایان اشتراک'),'stop-share')
   for(const p of peers.values())p.senders.video?.replaceTrack(track).catch(()=>{})
   paint()
  }catch(e){if(room===session)callLog.error('share',e,undefined,'screen');if(e.name!=='NotAllowedError')toast(tr('اتصال دستگاه و مجوز مرورگر را بررسی کن.'))}
  finally{screen.disabled=false}
 }
 return {settings,capture,route,input,entered,dial,resetCall,reset,ptt:()=>config.ptt&&!!local.audio}
})()
