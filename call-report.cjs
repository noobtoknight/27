// Input is newest first. Show observed symptoms, not a guessed root cause.
const clock=t=>new Date(t).toLocaleTimeString('en-GB',{hour12:false})
const yes=v=>v===true?'on':v===false?'off':'?'
function describe(r){
 const d=r.data
 if(r.event==='sample'){
  const path=d.local?[d.local,d.remote,d.protocol].join('/'):'no selected path reported'
  return [
   d.state,path,(d.rtt??'?')+'ms RTT', (d.interval/1000).toFixed(1)+'s',
   'audio in/out '+d.audioIn+'/'+d.audioOut+' B','video in/out '+d.videoIn+'/'+d.videoOut+' B',
   'frames decoded/encoded '+(d.framesIn??'?')+'/'+(d.framesOut??'?'),
   'loss A/V '+(d.lostAudio??'?')+'/'+(d.lostVideo??'?'),
   'jitter A/V '+(d.jitterAudio??'?')+'/'+(d.jitterVideo??'?')+'ms',
   'local mic/video '+yes(d.mic)+'/'+yes(d.camera),'sending '+yes(d.sentMic)+'/'+yes(d.sentVideo),
   'live tracks '+yes(d.hasAudio)+'/'+yes(d.hasVideo),'hidden '+yes(d.hidden),'dropped '+(d.dropped??'?'),
   'remote mic/video '+yes(d.remoteMic)+'/'+yes(d.remoteVideo),
   'paused '+yes(d.paused),'muted '+yes(d.muted)
  ].join(' | ')
 }
 return Object.entries(d).map(([k,v])=>k+'='+v).join(' ')
}
function hints(rows){
 const notes=new Set()
 const streams=new Set()
 for(const {event,data:d,side,peer} of rows){
  const who='P'+side+(peer?' with P'+peer:'')+' - '
  if(event==='rejected')notes.add(who+'Server rejected the '+d.phase+'.')
  if(event==='error'){
   const symptom=d.phase==='play'?'Playback blocked or interrupted. Try Play audio.':
    d.phase==='capture'?'Check device permissions, saved input and device availability.':
    d.phase==='output'?'Check speaker selection.':'Check the event timeline.'
   notes.add(who+([d.phase,d.kind,d.error].filter(Boolean).join(' ')||'Unknown error')+'. '+symptom)
  }
  if((event==='ice'||event==='connection')&&d.state==='failed')
   notes.add(who+event+' failed during the call. Check direct connectivity and TURN availability.')
  if(event!=='sample'||streams.has(who))continue
  streams.add(who)
  if(d.state!=='connected'){
   notes.add(who+'Last sample was '+d.state+'. Check later connection and ICE events.')
   continue
  }
  if(!d.remoteMic&&!d.remoteVideo)notes.add(who+'Peer mic and video were both reported off in last sample.')
  if(d.deaf||d.muted)notes.add(who+'Incoming sound was muted locally.')
  if(d.paused&&(d.audioIn||d.videoIn))notes.add(who+'Media arrived but playback was paused.')
  if(d.remoteMic&&d.audioIn===0)notes.add(who+'Peer mic reported on, no incoming audio bytes in last sample.')
  if(d.remoteVideo&&d.videoIn===0)notes.add(who+'Peer video reported on, no incoming video bytes in last sample.')
  if(d.videoIn>0&&d.framesIn===0)notes.add(who+'Video arrived without decoded frames in last sample.')
  if(d.mic&&(!d.sentMic||!d.audioOut))notes.add(who+'Check outgoing audio track and sender.')
  if(d.camera&&(!d.sentVideo||!d.videoOut))notes.add(who+'Check outgoing video track and sender.')
 }
 if(!streams.size)notes.add('No peer traffic samples. The call may be too short or negotiation incomplete.')
 return [...notes]
}
module.exports=rows=>{
 const lines=['27  /  Call diagnostics    -    local time    -    latest 10 calls, up to 72 hours',
  'P1, P2 ... are temporary participant numbers. In/out refer to the first participant on each line.',
  'Stats are changes per sample. ? = unavailable. Client reports are not proof of what someone heard.','']
 if(!rows.length)lines.push('No call data yet. Start a call and refresh this report after 10 seconds.')
 const calls=new Map()
 for(const row of rows){
  if(!calls.has(row.callId)&&calls.size<10)calls.set(row.callId,[])
  calls.get(row.callId)?.push(row)
 }
 for(const [id,list] of calls){
  const first=list.at(-1),start=new Date(first.at).toLocaleDateString('en-GB')+' '+clock(first.at)
  const kind=list.find(r=>r.event==='join')?.data.kind||'call'
  lines.push('='.repeat(78),start+' - '+clock(list[0].at)+'    '+kind+'    #'+id)
  const notes=hints(list)
  for(const note of notes.slice(0,20))lines.push(' ! '+note)
  if(!notes.length)lines.push(' No specific fault detected by these checks.')
  if(list.length>180)lines.push(' Showing the latest 180 events. Use --json for all retained events.')
  for(const r of list.slice(0,180).reverse()){
   const who='P'+r.side+(r.peer?'/P'+r.peer:'')
   lines.push(clock(r.at)+'  '+who.padEnd(8)+' '+r.event.padEnd(12)+' '+describe(r))
  }
  lines.push('')
 }
 return lines.join('\r\n')
}
