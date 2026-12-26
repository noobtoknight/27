const el=id=>document.getElementById(id)
const pad=n=>String(n).padStart(2,'0')
let data, start
function tick(){
  if(!data)return
  const delta=performance.now()-start
  const seconds=data.uptime+Math.floor(delta/1000)
  el('uptime').textContent=Math.floor(seconds/86400)+'d '+[Math.floor(seconds/3600)%24,Math.floor(seconds/60)%60,seconds%60].map(pad).join(':')
  const zone=Math.abs(data.offset)
  el('time').textContent=new Date(data.time+delta+data.offset*60000).toISOString().slice(0,19).replace('T',' ')
  const label=document.createElement('small')
  label.textContent='UTC'+(data.offset<0?'-':'+')+pad(Math.floor(zone/60))+':'+pad(zone%60)
  el('time').append(label)
}
async function refresh(){
  try{
    const response=await fetch('/status',{signal:AbortSignal.timeout(4500)})
    if(!response.ok)throw Error()
    data=await response.json()
    start=performance.now()
    tick()
    el('ip').textContent=data.ip
  }catch{
    data=null
    for(const id of ['time','uptime','ip'])el(id).textContent='—'
  }
  document.body.classList.toggle('off',!data)
  el('title').textContent=data?'Server Online':'Connection Lost'
  el('state').textContent=data?'Online':'Unreachable'
  el('message').textContent=data?'Successfully connected to the server.':'Unable to reach the server. Retrying…'
}
refresh()
setInterval(refresh,10000)
setInterval(tick,1000)
