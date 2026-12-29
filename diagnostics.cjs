// Local, short-lived diagnostics. Never persist an incoming WebSocket object.
const {DatabaseSync}=require('node:sqlite')
const {randomBytes}=require('node:crypto')
const {existsSync}=require('node:fs')
const target=require('./tls.cjs').file('call-diagnostics.sqlite')
const retention=72*3600000, limit=12000
const calls=new WeakMap()
let db,insert,pending=[],warned=false
function warn(){
 if(!warned)console.error('27: unable to save call diagnostics. Check local disk access.')
 warned=true
}
function prune(){
 if(!db)return
 try{
  db.prepare('DELETE FROM log WHERE at<?').run(Date.now()-retention)
  db.exec('DELETE FROM log WHERE id <= (SELECT id FROM log ORDER BY id DESC LIMIT 1 OFFSET '+limit+')')
 }catch{warn()}
}
function flush(){
 if(!pending.length)return
 const batch=pending;pending=[]
 try{
  db.exec('BEGIN IMMEDIATE')
  for(const row of batch)insert.run(...row)
  db.exec('COMMIT')
  if(Date.now()>nextPrune){prune();nextPrune=Date.now()+60000}
 }catch{try{db.exec('ROLLBACK')}catch{};warn()}
}
let nextPrune=0
function init(){
 try{
  db=new DatabaseSync(target)
  db.exec('PRAGMA busy_timeout=100; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY,at INTEGER,callId TEXT,side INTEGER,peer INTEGER,event TEXT,data TEXT)')
  insert=db.prepare('INSERT INTO log(at,callId,side,peer,event,data) VALUES(?,?,?,?,?,?)')
  prune()
  setInterval(flush,400).unref()
  setInterval(prune,3600000).unref()
  process.on('exit',flush)
 }catch{warn()}
}
function record(s,event,data={},peer){
 const c=calls.get(s.space)
 if(!insert||!c||pending.length>=512)return
 pending.push([Date.now(),c.id,s.logSide,peer?.logSide??null,event,JSON.stringify(data)])
}
function join(s){
 let c=calls.get(s.space)
 if(!c){c={id:randomBytes(6).toString('hex'),seq:0};calls.set(s.space,c)}
 s.logSide=++c.seq
 record(s,'join',{kind:s.space.private?'direct':s.space.gid?'channel':'room',members:s.space.members.size})
 return c.id
}
function leave(s,reason){
 record(s,'leave',{reason})
}
const allowed={
 state:['new','checking','connecting','connected','completed','disconnected','failed','closed','gathering','complete','stable','have-local-offer','have-remote-offer'],
 kind:['audio','video','screen'],phase:['setup','offer','answer','ice','capture','replace','output','play','stats','track','share','members'],
 error:['NotAllowedError','NotFoundError','NotReadableError','OverconstrainedError','AbortError','SecurityError','TypeError','InvalidStateError','NotSupportedError','OperationError','InvalidAccessError','NetworkError','RTCError','UnknownError'],
 local:['host','srflx','prflx','relay'],remote:['host','srflx','prflx','relay'],protocol:['udp','tcp'],
 browser:['Firefox','Edge','Chrome','Safari','Other']
}
const events=new Set(['client','devices','capture','stopped','ended','error','signaling','ice','gather','connection','iceError','candidate','track','muted','unmuted','playing','sample'])
const flags=['mic','camera','sharing','deaf','ptt','joinMuted','enabled','paused','muted','remoteMic','remoteVideo','mobile','hidden','sentMic','sentVideo','hasAudio','hasVideo']
const numbers=['rtt','audioIn','videoIn','audioOut','videoOut','lostAudio','lostVideo','jitterAudio','jitterVideo','framesIn','framesOut','dropped','code','interval']
function receive(s,m,peer){
 const c=calls.get(s.space)
 if(!c||m.trace!==c.id||!events.has(m.event)||!s.space.members.has(s))return
 if(m.name!==undefined&&(!peer||peer===s||peer.space!==s.space))return
 const now=Date.now()
 if(!s.logUntil||s.logUntil<=now){s.logUntil=now+10000;s.logCount=0}
 if(++s.logCount>240)return
 const d={}
 for(const [key,values] of Object.entries(allowed))if(values.includes(m[key]))d[key]=m[key]
 for(const key of flags)if(typeof m[key]==='boolean')d[key]=m[key]
 for(const key of numbers)if(Number.isSafeInteger(m[key])&&m[key]>=0&&m[key]<=1e10)d[key]=m[key]
 if(!Object.keys(d).length)return
 if(m.event==='sample'&&(!peer||!d.state||!Number.isSafeInteger(d.interval)))return
 record(s,m.event,d,peer)
}
function read(){
 if(!existsSync(target))return []
 const reader=new DatabaseSync(target,{readOnly:true})
 try{
  return reader.prepare('SELECT at,callId,side,peer,event,data FROM log WHERE at>=? ORDER BY id DESC LIMIT 12000').all(Date.now()-retention)
   .map(row=>({...row,data:JSON.parse(row.data)}))
 }finally{reader.close()}
}
if(require.main===module){
 const rows=read()
 if(process.argv.includes('--json'))console.log(rows.map(r=>JSON.stringify(r)).join('\n'))
 else console.log(require('./call-report.cjs')(rows))
}else init()
module.exports={join,leave,record,receive,flush,prune,read}
