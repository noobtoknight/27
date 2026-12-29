const crypto=require('node:crypto')
const diagnostics=require('./diagnostics.cjs')
const {db}=require('./accounts.cjs')
const profiles=require('./profiles.cjs')
function identities(s,names,scope=''){
 s.known??=new Set()
 const missing=[...new Set(names)].filter(n=>n&&(scope||!s.known.has(n)))
 if(!scope)for(const n of missing)s.known.add(n)
 else for(const n of missing)(s.localKnown??=new Set()).add(n)
 return profiles.include(missing,scope)
}
const sql=q=>db.prepare(q)
sql('DELETE FROM rooms WHERE permanent=0').run()
const live=new Map(), failures=new Map()
setInterval(()=>failures.clear(),60000)
// Tie view responses to the recipient's last navigation, never to the sender's.
const viewEvents=new Set(['dm','topic','roomView','groupState','history'])
const send=(s,type,fields={})=>{
 if(s.readyState===1)s.send(JSON.stringify({type,viewSeq:viewEvents.has(type)?s.viewSeq:undefined,...fields}))
}
const deny=(s,text='سطح دسترسی کافی نیست')=>send(s,'notice',{text})
const allowed=(s,bit)=>(s.rights&bit)===bit
const pair=(a,b)=>[a,b].sort()
const dm=(a,b)=>'dm:'+pair(a,b).join(':')
const byName=(all,name)=>[...all].find(x=>x.name===name)
const profile=name=>sql('SELECT name,rank,rights,disabled FROM users WHERE name=?').get(name)
function contacts(s){
 return sql('SELECT CASE WHEN a=? THEN b ELSE a END AS name,initiator,accepted FROM friends WHERE a=? OR b=?').all(s.name,s.name,s.name)
}
function connected(s,name){
 const u=profile(name)
 return !!(allowed(s,32)&&u&&!u.disabled&&(u.rights&32)&&sql('SELECT accepted FROM friends WHERE a=? AND b=?').get(...pair(name,s.name))?.accepted)
}
db.exec(`
 CREATE TABLE IF NOT EXISTS sound_preferences(
  name TEXT PRIMARY KEY REFERENCES users(name) ON DELETE CASCADE,
  calls INTEGER NOT NULL, messages INTEGER NOT NULL
 );
 CREATE TABLE IF NOT EXISTS notification_mutes(
  owner TEXT REFERENCES users(name) ON DELETE CASCADE,
  target TEXT REFERENCES users(name) ON DELETE CASCADE,
  PRIMARY KEY(owner,target)
 );`)
function soundSettings(s){
 const prefs=sql('SELECT calls,messages FROM sound_preferences WHERE name=?').get(s.name)
 const muted=sql('SELECT target FROM notification_mutes WHERE owner=?').all(s.name).map(x=>x.target)
 send(s,'sounds',{calls:prefs?.calls!==0,messages:prefs?.messages!==0,muted})
 s.sentSounds=true
}
const groups=require('./channels.cjs')({live,send,deny,identities,enter,leave,history})
function sync(s,all){
 if(!s.listed)groups.list(s)
 if(!s.sentSounds)soundSettings(s)
 const list=sql('SELECT id,owner,title,cap,permanent,secret IS NOT NULL AS locked FROM rooms WHERE permanent=0').all()
 const rooms=list.filter(r=>!r.locked||r.owner===s.name||s.admin||s.space?.id===r.id)
 for(const r of rooms){
  const users=live.get(r.id)?.members
  r.count=users?.size||0
  r.faces=[...users||[]].filter(u=>s.space?.id===r.id||profiles.read(u.name)?.presence!=='invisible').slice(0,4).map(u=>u.name)
 }
 const friends=allowed(s,32)?contacts(s).map(f=>({...f,online:!!byName(all,f.name)&&profiles.read(f.name)?.presence!=='invisible'})):[]
 const last=sql('SELECT id,substr(body,1,100) AS body,at,sender FROM messages WHERE channel=? ORDER BY id DESC LIMIT 1')
 if(allowed(s,4))for(const f of friends)if(f.accepted&&connected(s,f.name))f.last=last.get(dm(s.name,f.name))
 const activeChannels=[]
 for(const r of live.values())if(r.gid&&r.members.size&&groups.belongs(s,r.gid))activeChannels.push({gid:r.gid,title:r.title,count:r.members.size})
 send(s,'home',{rooms,friends,activeChannels,profiles:identities(s,[s.name,...friends.map(f=>f.name),...rooms.flatMap(r=>[r.owner,...r.faces])]),name:s.name,rank:s.rank,rights:s.rights,admin:!!s.admin})
}
function refresh(all,changed){
 for(const s of all)sync(s,all)
 if(changed)groups.presence(all,changed)
}
function broadcast(r,type,data){for(const x of r.members)send(x,type,data)}
function members(r){
 const people=[...r.members].map(x=>({name:x.name,rights:x.rights,rank:x.rank,audio:x.audio,video:x.video,speaking:!!x.speaking}))
 for(const s of r.members)send(s,'members',{people,profiles:identities(s,people.map(p=>p.name))})
}
function setSpeaking(s,all,on){
 const r=s.space
 if(!r)return
 clearTimeout(s.speechTimeout)
 if(on)s.speechTimeout=setTimeout(()=>setSpeaking(s,all,false),4200).unref()
 if(!!s.speaking===on)return
 s.speaking=on
 for(const p of all)if(p.space===r||r.gid&&p.gid===r.gid)
  send(p,'speaking',{room:r.id,name:s.name,on})
}
function cancel(r){
 if(!r.rec)return
 clearTimeout(r.rec.timer);r.rec=null;broadcast(r,'recordEnd')
}
function clearRing(r){
 const call=r?.ring
 if(!call)return
 clearTimeout(call.timer)
 r.ring=null
 if(call.target.incoming===call)call.target.incoming=null
 send(call.target,'ringEnded',{id:call.id})
}
function leave(s,all,switching=false){
 if(!all.has(s))groups.clear(s,all)
 if(s.incoming){
  const caller=s.incoming.caller
  if(caller.space?.ring===s.incoming)leave(caller,all)
 }
 const r=s.space
 if(!r)return
 setSpeaking(s,all,false)
 diagnostics.leave(s,switching?'switch':s.readyState===1?'exit':'socket-closed')
 clearRing(r);cancel(r);r.members.delete(s);s.space=null;s.audio=s.video=false
 if(r.private&&s.dm&&dm(s.name,s.dm)===r.id)s.dm=null
 if(!switching)send(s,'left',{gid:s.gid,topic:s.topic})
 if(r.private&&r.members.size===1){
  const remaining=[...r.members][0]
  setSpeaking(remaining,all,false)
  diagnostics.leave(remaining,'other-left')
  r.members.clear();remaining.space=null;remaining.audio=remaining.video=false
  if(remaining.dm&&dm(remaining.name,remaining.dm)===r.id)remaining.dm=null
  send(remaining,'left');deny(remaining,'تماس پایان یافت.')
 }
 if(!r.members.size){
  live.delete(r.id)
  if(!r.gid&&!r.private)sql('DELETE FROM rooms WHERE id=? AND permanent=0').run(r.id)
 }else members(r)
 groups.update(r.gid,all)
 if(!switching)refresh(all)
}
function history(s,channel,before=Number.MAX_SAFE_INTEGER){
 if(!Number.isSafeInteger(before))return
 const items=sql('SELECT * FROM messages WHERE channel=? AND id<? ORDER BY id DESC LIMIT 60').all(channel,before).reverse()
 send(s,'history',{channel,items,profiles:identities(s,items.map(x=>x.sender)),older:before!==Number.MAX_SAFE_INTEGER})
}
function enter(s,row,all,muteOnSwitch=false){
 const previous=s.space
 if(previous?.id===row.id)return
 if(previous&&row.private)return deny(s,'اول از تماس فعلی خارج شوید.')
 const r=live.get(row.id)||{...row,members:new Set(),recent:[]}
 if(r.members.size>=r.cap)return deny(s,'ظرفیت اتاق تکمیل است.')
 if(r.rec)return deny(s,'تا پایان ضبط، ورود بسته است.')
 // Switch only after validating the destination. No awaits between
 // removing this member and adding them to the new room.
 const keepMic=!!(previous&&muteOnSwitch!==true&&!previous.private&&s.audio&&allowed(s,1))
 if(previous)leave(s,all,true)
 if(!r.private)s.dm=null
 s.audio=keepMic;s.video=false
 if(s.incoming&&s.incoming!==r.ring)leave(s.incoming.caller,all)
 clearRing(r)
 if(!r.gid)groups.clear(s,all)
 live.set(r.id,r);s.space=r;r.members.add(s)
 const trace=diagnostics.join(s)
 send(s,'entered',{trace,switched:!!previous,keepMic,id:r.id,title:r.private?s.dm:r.title,owner:r.owner,gid:r.gid,topic:s.topic,private:!!r.private,cap:r.cap})
 members(r)
 if(allowed(s,4)){
  if(r.gid)groups.update(r.gid,all)
  else if(r.private)history(s,r.id)
  else send(s,'history',{channel:r.id,items:r.recent,profiles:identities(s,r.recent.map(x=>x.sender))})
 }
 refresh(all)
}
const derive=require('node:util').promisify(crypto.scrypt)
let busy=0
async function pass(key,salt=crypto.randomBytes(16).toString('hex')){
 if(busy>=3)throw Error('busy')
 busy++
 try{return salt+':'+(await derive(key,salt,32,{N:32768,maxmem:64*1024*1024})).toString('hex')}
 finally{busy--}
}
function validSdp(s,m){
 const raw=m.value?.sdp
 if(typeof raw!=='string'||m.value.type!==m.type)return false
 const sections=raw.split(/^m=/m).slice(1)
 return sections.length===2&&sections.every((section,i)=>{
  if(!section.startsWith(i?'video ':'audio '))return false
  const dirs=section.match(/^a=(sendrecv|sendonly|recvonly|inactive)\r?$/gm)||[]
  return dirs.length===1&&(allowed(s,i?2:1)||/^a=(recvonly|inactive)/.test(dirs[0]))
 })
}
// Scope search to the same friendships and memberships used to open a chat.
function matches(s,m){
 if(typeof m.q!=='string'||m.q.length>80||!Number.isSafeInteger(m.seq))return
 const q=m.q.trim().toLowerCase().replace(/^@/,'')
 if(!q||Date.now()-(s.lastLookup||0)<120)return
 s.lastLookup=Date.now()
 const contactsNow=contacts(s).filter(f=>f.accepted&&connected(s,f.name))
 const scoped=sql('SELECT t.id,t.title,t.gid,c.title AS groupName FROM topics t JOIN channels c ON t.gid=c.id JOIN channel_members m ON m.gid=t.gid WHERE m.name=?').all(s.name)
 const exact=profiles.resolve(q)
 const names=[...new Set([exact,...contactsNow.map(f=>f.name)])].filter(Boolean).filter(n=>{
  const p=profiles.read(n)
  return p&&[p.display,p.handle].some(v=>v.toLowerCase().includes(q))
 }).slice(0,10)
 const topics=scoped.filter(t=>[t.title,t.groupName].some(v=>v.toLowerCase().includes(q))).slice(0,10)
 const hits=[]
 if(q.length>=2&&allowed(s,4)){
  const find=sql('SELECT id,at,substr(body,1,140) AS body FROM (SELECT id,body,at FROM messages WHERE channel=? ORDER BY id DESC LIMIT 600) WHERE instr(lower(body),?)>0 ORDER BY id DESC LIMIT 3')
  for(const entry of [...scoped,...contactsNow.map(f=>({id:dm(s.name,f.name),friend:f.name}))]){
   for(const hit of find.all(entry.id,q))hits.push({...hit,entry})
  }
 }
 send(s,'matches',{seq:m.seq,names,profiles:identities(s,names),topics,hits:hits.sort((a,b)=>b.id-a.id).slice(0,16)})
}
async function handle(s,m,all){
 if(['dm','groupOpen','home','resumeRoom'].includes(m.type))s.viewSeq=Number.isSafeInteger(m.viewSeq)?m.viewSeq:undefined
 if(m.type==='search')return matches(s,m)
 if(['getProfile','saveProfile','profileNote','resetRoomProfile'].includes(m.type)){
  if(!s.profileWindow||Date.now()-s.profileWindow>60000){s.profileWindow=Date.now();s.profileOps=0}
  if(++s.profileOps>80)return send(s,'profileError',{text:'یک دقیقه دیگر تلاش کن.'})
  return profiles.handle(s,m,all,refresh)
 }
 const r=s.space,n=m.type==='friend'&&m.action==='add'&&m.handle!==undefined?profiles.resolve(m.handle):m.name,peer=typeof n==='string'?byName(all,n):null
 if(m.type==='callLog')return diagnostics.receive(s,m,peer)
 if(m.type==='latency'&&r&&Number.isSafeInteger(m.seq))return send(s,'latency',{seq:m.seq})
 // Ignore stale room clicks and media events from an earlier connection.
 if(['create','enter','groupVoice'].includes(m.type)&&m.switchFrom!==r?.id)return
 if(m.room!==undefined&&m.room!==r?.id)return
 if(m.type.startsWith('group'))return groups.handle(s,m,all)
 if(m.type==='sounds'){
  if(typeof m.calls!=='boolean'||typeof m.messages!=='boolean')return deny(s)
  sql('INSERT OR REPLACE INTO sound_preferences VALUES(?,?,?)').run(s.name,+m.calls,+m.messages)
  return soundSettings(s)
 }
 if(m.type==='mute'){
  if(typeof n!=='string'||s.name===n||typeof m.muted!=='boolean'||!profile(n))return deny(s)
  sql(m.muted?'INSERT OR IGNORE INTO notification_mutes VALUES(?,?)':'DELETE FROM notification_mutes WHERE owner=? AND target=?').run(s.name,n)
  return soundSettings(s)
 }
 if(m.type==='leave')return leave(s,all)
 if(m.type==='home'){s.dm=null;groups.clear(s,all);return sync(s,all)}
 if(m.type==='resumeRoom'&&r&&!r.private&&!r.gid){
  groups.clear(s,all);s.dm=null
  send(s,'roomView',{id:r.id,title:r.title})
  const items=r.recent
  return send(s,'history',{channel:r.id,items,profiles:identities(s,items.map(x=>x.sender))})
 }
 if(m.type==='deleteRoom')return deny(s)
 if(m.type==='create'||m.type==='enter'){
  if(s.working||typeof m.password!=='string'||m.password.length>128)return
  s.working=true
  try{
   if(m.type==='create'){
    if(m.permanent)return deny(s,'اتاق تماس فقط موقت است.')
    if(!Number.isInteger(m.cap)||m.cap<2||m.cap>12||typeof m.title!=='string'||!m.title.trim()||m.title.length>48)return deny(s,'عنوان یا ظرفیت درست نیست.')
    if(m.password&&m.password.length<6)return deny(s,'رمز حداقل ۶ کاراکتر باشد.')
    if(sql('SELECT count(*) AS n FROM rooms WHERE owner=? AND permanent=0').get(s.name).n>=20)return deny(s,'سقف ۲۰ اتاق برای هر حساب')
    const secret=m.password?await pass(m.password):null
    if(s.readyState!==1||s.space!==r)return
    let id
    do{id=String(crypto.randomInt(100000,1000000))}while(sql('SELECT 1 FROM rooms WHERE id=?').get(id))
    sql('INSERT INTO rooms VALUES(?,?,?,?,?,?)').run(id,m.title.trim(),s.name,m.cap,secret,0)
    m.id=id
   }
   if(!/^\d{6}$/.test(m.id))return deny(s,'کد اتاق ۶ رقمی است.')
   const row=sql('SELECT * FROM rooms WHERE id=? AND permanent=0').get(m.id)
   if(!row)return deny(s,'اتاق پیدا نشد.')
   if(row.secret&&s.name!==row.owner&&!s.admin){
    const k=s.name+':'+row.id,num=failures.get(k)||0
    if(num>=6)return deny(s,'یک دقیقه دیگر تلاش کنید.')
    failures.set(k,num+1)
    if(await pass(m.password,row.secret.split(':')[0])!==row.secret)return deny(s,'رمز اتاق درست نیست.')
   }
   if(s.readyState!==1||s.space!==r)return
   if(!sql('SELECT 1 FROM rooms WHERE id=?').get(row.id))return deny(s,'اتاق پیدا نشد.')
   enter(s,row,all,m.muteOnSwitch)
  }finally{s.working=false}
  return
 }
 if(m.type==='friend'){
  if(!allowed(s,32))return deny(s)
  if(typeof n!=='string'||!n)return deny(s,'کاربری با این آیدی پیدا نشد.')
  if(n===s.name)return deny(s,'این آیدی خودت است.')
  const u=profile(n)
  if(m.action!=='remove'&&(!u||u.disabled||!(u.rights&32)))return deny(s,'کاربر پیدا نشد یا دوستی فعال نیست.')
  const names=pair(n,s.name)
  if(m.action==='add'){
   const added=sql('INSERT OR IGNORE INTO friends VALUES(?,?,?,0)').run(...names,s.name).changes>0
   send(s,'friendSent',{handle:m.handle,added})
  }
  if(m.action==='accept')sql('UPDATE friends SET accepted=1 WHERE a=? AND b=? AND initiator=?').run(...names,n)
  if(m.action==='remove'){
   sql('DELETE FROM friends WHERE a=? AND b=?').run(...names)
   const id=dm(...names)
   for(const p of [s,peer])if(p){
    if(p.space?.private&&p.space.id===id)leave(p,all)
    if(p.dm&&dm(p.name,p.dm)===id){p.dm=null;send(p,'dmClosed',{id})}
   }
  }
  refresh(all);return
 }
 if(m.type==='decline'&&peer&&s.incoming?.caller===peer&&s.incoming.id===m.ringId){
  leave(peer,all);return deny(peer,'تماس رد شد.')
 }
 if(m.type==='dm'||m.type==='callFriend'){
  if(typeof n!=='string'||!connected(s,n))return deny(s)
  if(r&&m.type==='callFriend')return deny(s,'اول از تماس فعلی خارج شوید.')
  const id=dm(s.name,n)
  if(m.type==='dm'){
   if(!allowed(s,4))return deny(s)
   groups.clear(s,all);s.dm=n;send(s,'dm',{name:n,id,card:profiles.cardDetails(n)});history(s,id);return
  }
  if(!allowed(s,68)||(profile(n).rights&68)!==68)return deny(s)
  if(m.ringId!==undefined&&(!s.incoming||s.incoming.caller!==peer||s.incoming.id!==m.ringId))return deny(s,'تماس پایان یافت.')
  if(peer?.incoming)return deny(s,'دوستت در حال دریافت تماس است.')
  if(peer&&profiles.read(n)?.presence==='dnd'&&!peer.space)return deny(s,'دوستت در حالت مزاحم نشو است.')
  if(!peer||peer.space&&peer.space.id!==id)return deny(s,'دوستتان آفلاین یا در تماس است.')
  s.dm=n;enter(s,{id,cap:2,private:true},all)
  if(!peer.space){
   const space=s.space
   const call=space.ring=peer.incoming={caller:s,target:peer,id:crypto.randomUUID()}
   send(peer,'ring',{name:s.name,id:call.id})
   call.timer=setTimeout(()=>{
    if(space.ring===call){leave(s,all);deny(s,'پاسخی دریافت نشد.')}
   },30000).unref()
  }
  return
 }
 if(m.type==='message'||m.type==='history'){
  if(s.topic)return groups.chat(s,m,all)
  const privateChat=!!s.dm
  if(!allowed(s,4)||(privateChat?!connected(s,s.dm):!r||r.private||r.gid))return deny(s)
  const channel=privateChat?dm(s.name,s.dm):r.id
  if(m.channel!==channel)return
  if(m.type==='history')return privateChat?history(s,channel,m.before):undefined
  if(typeof m.text!=='string'||!m.text.trim()||m.text.length>2000||Date.now()-s.lastText<350)return
  s.lastText=Date.now()
  const msg={channel,body:m.text.trim(),sender:s.name,at:Date.now()}
  if(privateChat)msg.id=sql('INSERT INTO messages(channel,sender,body,at) VALUES(?,?,?,?)').run(channel,s.name,msg.body,msg.at).lastInsertRowid
  else {r.recent.push(msg);if(r.recent.length>60)r.recent.shift()}
  for(const p of privateChat?[s,byName(all,s.dm)]:r.members)if(p&&allowed(p,4))send(p,'message',msg)
  return
 }
 if(!r)return
 if(m.type==='eject'&&!r.private&&peer?.space===r&&peer!==s&&!peer.admin&&(s.admin||(r.gid?groups.moderate(s,peer):r.owner===s.name))){
  leave(peer,all);return deny(peer,'از اتاق خارج شدید.')
 }
 if(m.type==='speaking'){
  if(!s.audio||typeof m.on!=='boolean'||m.room!==r.id)return
  if(m.on&&Date.now()-s.lastSpeech<120)return
  if(m.on)s.lastSpeech=Date.now()
  return setSpeaking(s,all,m.on)
 }
 if(m.type==='media'){
  s.audio=!!m.audio&&allowed(s,1);s.video=!!m.video&&allowed(s,2)
  if(!s.audio)setSpeaking(s,all,false)
  members(r);return
 }
 if(['offer','answer','ice'].includes(m.type)&&peer&&peer!==s&&peer.space===r){
  if(m.type!=='ice'){
   if(!validSdp(s,m)){diagnostics.record(s,'rejected',{phase:m.type},peer);return deny(s)}
   diagnostics.record(s,'forward',{phase:m.type},peer)
  }
  return send(peer,m.type,{name:s.name,value:m.value})
 }
 if(m.type==='record'&&s.admin&&!r.private&&!r.rec&&r.members.size>=1){
  if(r.members.size===1){r.rec={started:true};return broadcast(r,'recording')}
  r.rec={yes:new Set([s]),timer:setTimeout(()=>cancel(r),30000)}
  return broadcast(r,'ask')
 }
 if(m.type==='stopRecord')return cancel(r)
 if(m.type==='yes'&&r.rec&&!r.rec.started){
  r.rec.yes.add(s)
  if(r.rec.yes.size===r.members.size){
   clearTimeout(r.rec.timer);r.rec.started=true;broadcast(r,'recording')
  }
 }
}
module.exports={handle,leave,refresh,profile}

