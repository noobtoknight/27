const $=id=>document.getElementById(id)
let socket,pc,senders={},tracks={},remote,queue=Promise.resolve()
const send=(type,value)=>{if(socket?.readyState===1)socket.send(JSON.stringify({type,value}))}
const status=t=>$('state').textContent=t
const error=t=>$('error').textContent=t
function media(){send('media',{video:!!tracks.video,audio:!!tracks.audio})}
function reset(){
 pc?.close();pc=null;senders={}
 remote=new MediaStream();$('remote').srcObject=null;$('remote').className=''
 $('peer').textContent='منتظر مهمان';$('avatar').textContent='؟';$('play').hidden=true
 status('منتظر ورود نفر دوم…')
}
function stop(){
 reset()
 for(const t of Object.values(tracks))t.stop()
 tracks={};$('local').srcObject=null;paint()
 $('room').hidden=true;$('gate').hidden=false
}
function paint(){
 for(const [kind,id,label] of [['audio','mic','میکروفون'],['video','cam','دوربین']]){
  const on=!!tracks[kind]
  $(id).setAttribute('aria-pressed',String(on))
  $(id).textContent=label+(on?' روشن':' خاموش')
 }
 $('local').classList.toggle('on',!!tracks.video)
}
async function toggle(kind,id){
 const session=socket
 $(id).disabled=true;error('')
 try{
  if(tracks[kind]){
   tracks[kind].stop();delete tracks[kind]
   await senders[kind]?.replaceTrack(null)
  }else{
   const stream=await navigator.mediaDevices.getUserMedia({[kind]:kind==='video'?{width:{ideal:640},height:{ideal:360},frameRate:{ideal:18,max:24}}:{echoCancellation:true,noiseSuppression:true}})
   const track=stream.getTracks()[0]
   if(session!==socket||session.readyState!==1){track.stop();return}
   tracks[kind]=track
   track.onended=()=>{if(tracks[kind]===track){delete tracks[kind];paint();media()}}
   if(kind==='video')$('local').srcObject=stream
   await senders[kind]?.replaceTrack(track)
  }
 }catch{tracks[kind]?.stop();delete tracks[kind];error('مجوز مرورگر و اتصال دستگاه را بررسی کنید.')}
 finally{$(id).disabled=false;paint();media()}
}
$('mic').onclick=()=>toggle('audio','mic')
$('cam').onclick=()=>toggle('video','cam')
$('leave').onclick=()=>{socket.close();socket=null;stop();error('')}
$('play').onclick=async()=>{await $('remote').play();$('play').hidden=true}
async function receive(m){
 if(m.type==='ready'){
  $('gate').hidden=true;$('room').hidden=false;$('key').value='';reset();return
 }
 if(m.type==='left'){
  for(const t of Object.values(tracks))t.stop()
  tracks={};$('local').srcObject=null;paint();reset();return
 }
 if(m.type==='peer'){
  reset()
  $('peer').textContent=m.name;$('avatar').textContent=Array.from(m.name)[0]
  status('در حال اتصال…')
  const p=pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})
  p.onicecandidate=e=>{if(p===pc&&e.candidate)send('ice',e.candidate)}
  p.ontrack=e=>{
   if(pc!==p)return
   remote.addTrack(e.track);$('remote').srcObject=remote
   $('remote').play().then(()=>$('play').hidden=true).catch(()=>{$('play').hidden=false})
  }
  p.onconnectionstatechange=()=>{
   if(pc!==p)return
   status(({connected:'متصل · ارتباط رمزگذاری‌شده',failed:'اتصال مستقیم برقرار نشد. شبکه را تغییر دهید و دوباره وارد شوید.',disconnected:'ارتباط قطع شد…'})[p.connectionState]||'در حال اتصال…')
  }
  if(m.offer){
   for(const kind of ['audio','video']){
    senders[kind]=p.addTransceiver(kind,{direction:'sendrecv'}).sender
    if(tracks[kind])await senders[kind].replaceTrack(tracks[kind])
   }
   await p.setLocalDescription(await p.createOffer());if(pc===p)send('offer',p.localDescription)
  }
  media();return
 }
 const p=pc
 if(!p)return
 if(m.type==='media'){
  $('remote').classList.toggle('on',!!m.value.video)
  $('peer').textContent=$('peer').textContent.split(' · ')[0]+(m.value.audio?'':' · بی‌صدا')
 }else if(m.type==='ice')await p.addIceCandidate(m.value)
 else if(['answer','offer'].includes(m.type)){
  await p.setRemoteDescription({type:m.type,sdp:m.value.sdp})
  if(m.type==='offer'){
   for(const t of p.getTransceivers()){
    const kind=t.receiver.track.kind
    t.direction='sendrecv';senders[kind]=t.sender
    await t.sender.replaceTrack(tracks[kind]||null)
   }
   await p.setLocalDescription(await p.createAnswer());if(pc===p)send('answer',p.localDescription)
  }
 }
}
let register=false
$('mode').onclick=()=>{
 if(socket)return
 register=!register
 error('')
 $('codeLabel').hidden=!register;$('code').required=register
 $('key').autocomplete=register?'new-password':'current-password'
 $('hint').textContent=register?'یک رمز شخصی حداقل ۱۰ کاراکتری انتخاب کنید.':'با حساب شخصی خود وارد شوید.'
 $('mode').textContent=register?'قبلاً ثبت‌نام کرده‌ام':'ثبت‌نام با کد دعوت'
 $('submit').textContent=register?'ساخت حساب':'ورود به اتاق'
}
$('login').onsubmit=e=>{
 e.preventDefault();if(socket)return
 error('');const name=$('name').value.trim()||'مهمان'
 $('me').textContent=Array.from(name)[0]
 const s=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/call')
 const code=$('code').value.replace(/[۰-۹٠-٩]/g,d=>d.charCodeAt(0)%16)
 s.onopen=()=>s.send(JSON.stringify({type:register?'register':'join',key:$('key').value,name,code:register?code:undefined}))
 s.onmessage=e=>{queue=queue.then(()=>{if(s===socket)return receive(JSON.parse(e.data))}).catch(()=>error('خطای اتصال. دوباره وارد شوید.'))}
 s.onclose=e=>{
  if(socket!==s)return
  socket=null;stop()
  if(e.code===4007){
   $('mode').click();$('code').value=''
   $('hint').textContent='حساب ساخته شد. برای شروع، ورود به اتاق را بزنید.'
   return
  }
  error(({4001:'نام کاربری یا رمز اشتباه است.',4004:'کد دعوت نامعتبر یا مصرف‌شده است.',4005:'نام کاربری ۳ تا ۲۴ حرف یا عدد بدون فاصله و رمز حداقل ۱۰ کاراکتر باشد.',4006:'نام کاربری قبلاً ثبت شده است.',4008:'این حساب هم‌اکنون در اتاق است.',4009:'دسترسی حساب توسط مدیر متوقف شده است.',4011:'مدیر نشست شما را پایان داد.',4002:'هر دو جای اتاق پر است.',4003:'یک دقیقه دیگر تلاش کنید.'})[e.code]||'ارتباط با سرور قطع شد. دوباره وارد شوید.')
 }
}
window.addEventListener('pagehide',()=>{socket?.close();stop()})
