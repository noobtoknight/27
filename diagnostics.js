// Use the existing WebRTC ping samples; never send raw stats, candidates or error messages.
const callLog=(()=>{
 const links=new WeakMap()
 function event(event,fields={},name){
  try{
   if(room?.trace&&ws?.readyState===1&&ws.bufferedAmount<65536)
    send('callLog',{...fields,trace:room.trace,event,name})
  }catch{} // Diagnostics cannot block media.
 }
 function error(phase,e,name,kind){
  event('error',{phase,error:e?.name||'UnknownError',kind},name)
 }
 function devices(){
  event('devices',{mic:!!local.audio?.enabled,camera:!!local.video,sharing:$('screenShare').classList.contains('on'),deaf:deafened,ptt:soundcheck.ptt()})
 }
 function start(){
  const ua=navigator.userAgent
  const browser=/Edg/.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other'
  event('client',{browser,mobile:/Mobile|Android/.test(ua),joinMuted:!!soundcheck.settings().joinMuted})
  devices()
 }
 function observe(p,name){
  const info={name,at:performance.now(),seen:new Set()}
  links.set(p,info)
  function log(type,data){
   if(peers.get(name)===p)event(type,data,name)
  }
  for(const [field,type] of [['iceConnectionState','ice'],['connectionState','connection'],['iceGatheringState','gather'],['signalingState','signaling']]){
   p.addEventListener(field.toLowerCase()+'change',()=>log(type,{state:p[field]}))
  }
  p.addEventListener('icecandidateerror',e=>log('iceError',{code:e.errorCode}))
  p.addEventListener('icecandidate',e=>{
   const local=e.candidate?.type
   if(local&&!info.seen.has(local)){info.seen.add(local);log('candidate',{local})}
  })
  p.addEventListener('track',e=>{
   const kind=e.track.kind
   log('track',{kind,muted:e.track.muted})
   for(const [type,action] of [['mute','muted'],['unmute','unmuted'],['ended','ended']])
    e.track.addEventListener(type,()=>log(action,{kind}))
  })
 }
 function sample(p,stats){
  const info=links.get(p)
  if(!info||peers.get(info.name)!==p)return
  const now=performance.now(),elapsed=now-info.at
  if(info.prev&&elapsed<(now-info.first<16000?3200:19000))return
  const totals={audioIn:0,videoIn:0,audioOut:0,videoOut:0}
  const d={state:p.connectionState,interval:Math.round(elapsed),hidden:document.hidden}
  let pair
  for(const x of stats.values()){
   if(x.type==='transport'&&x.selectedCandidatePairId)pair=stats.get(x.selectedCandidatePairId)
   if(!pair&&x.type==='candidate-pair'&&x.nominated&&x.state==='succeeded')pair=x
   const kind=x.kind||x.mediaType
   if(kind!=='video'&&kind!=='audio')continue
   const suffix=kind==='audio'?'Audio':'Video'
   if(x.type==='inbound-rtp'){
    totals[kind+'In']+=x.bytesReceived||0
    if(Number.isFinite(x.packetsLost))totals['lost'+suffix]=x.packetsLost
    if(Number.isFinite(x.jitter))d['jitter'+suffix]=Math.round(x.jitter*1000)
    if(kind==='video'){
     if(Number.isFinite(x.framesDecoded))totals.framesIn=x.framesDecoded
     if(Number.isFinite(x.framesDropped))totals.dropped=x.framesDropped
    }
   }else if(x.type==='outbound-rtp'){
    totals[kind+'Out']+=x.bytesSent||0
    if(kind==='video'&&Number.isFinite(x.framesEncoded))totals.framesOut=x.framesEncoded
   }
  }
  if(pair){
   const a=stats.get(pair.localCandidateId),b=stats.get(pair.remoteCandidateId)
   d.local=a?.candidateType;d.remote=b?.candidateType;d.protocol=a?.protocol
   if(Number.isFinite(pair.currentRoundTripTime))d.rtt=Math.round(pair.currentRoundTripTime*1000)
  }
  for(const [k,v] of Object.entries(totals))d[k]=Math.max(0,v-(info.prev?.[k]||0))
  info.first??=now;info.prev=totals;info.at=now
  const v=tiles.get(info.name)?.querySelector('video')
  const other=people.find(x=>x.name===info.name)
  Object.assign(d,{mic:!!local.audio?.enabled,camera:!!local.video?.enabled,deaf:deafened,
   sentMic:!!p.senders.audio?.track?.enabled,sentVideo:!!p.senders.video?.track?.enabled,
   remoteMic:other?.audio,remoteVideo:other?.video,paused:v?.paused,muted:v?.muted,
   hasAudio:p.stream.getAudioTracks().some(t=>!t.muted&&t.readyState==='live'),
   hasVideo:p.stream.getVideoTracks().some(t=>!t.muted&&t.readyState==='live')})
  event('sample',d,info.name)
 }
 return {observe,start,error,event,sample,devices}
})()
