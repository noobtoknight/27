const crypto=require('node:crypto')
const {db}=require('./accounts.cjs')
const profiles=require('./profiles.cjs')
db.exec(`
 CREATE TABLE IF NOT EXISTS channels(id TEXT PRIMARY KEY,title TEXT NOT NULL,code TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS channel_members(
  gid TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  name TEXT NOT NULL REFERENCES users(name) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner','mod','member')), PRIMARY KEY(gid,name));
 CREATE INDEX IF NOT EXISTS membership ON channel_members(name);
 CREATE TABLE IF NOT EXISTS topics(
  id TEXT PRIMARY KEY,gid TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  title TEXT NOT NULL COLLATE NOCASE,UNIQUE(gid,title));
 CREATE TABLE IF NOT EXISTS channel_voice(
  id TEXT PRIMARY KEY,gid TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  title TEXT NOT NULL COLLATE NOCASE,owner TEXT,cap INTEGER NOT NULL,UNIQUE(gid,title));
 CREATE TABLE IF NOT EXISTS channel_settings(
  gid TEXT PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE,
  accent TEXT NOT NULL,mark TEXT NOT NULL,description TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS channel_roles(
  gid TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  id TEXT NOT NULL,title TEXT COLLATE NOCASE NOT NULL,color TEXT NOT NULL,flags INTEGER NOT NULL,
  PRIMARY KEY(gid,id),UNIQUE(gid,title));
 CREATE TABLE IF NOT EXISTS channel_grants(
  gid TEXT NOT NULL,name TEXT NOT NULL,badge TEXT NOT NULL,PRIMARY KEY(gid,name),
  FOREIGN KEY(gid,name) REFERENCES channel_members(gid,name) ON DELETE CASCADE,
  FOREIGN KEY(gid,badge) REFERENCES channel_roles(gid,id) ON DELETE CASCADE);
`)
const sql=q=>db.prepare(q)
const member=sql(`SELECT role,badge,coalesce(flags,0) flags FROM channel_members m
 LEFT JOIN channel_grants b USING(gid,name)
 LEFT JOIN channel_roles r ON r.gid=m.gid AND r.id=b.badge WHERE m.gid=? AND m.name=?`)
const INVITE=1,CHATS=2,VOICE=4,KICK=8,EDIT=16
const color=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)
const validText=(v,max,multiline=false)=>typeof v==='string'&&v.length<=max&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(multiline?v.replaceAll('\n',''):v)
function permits(user,bit){return !!user&&(user.role!=='member'||!!(user.flags&bit))}
const insert=sql('INSERT INTO channel_members VALUES(?,?,?)')
const topic=sql('INSERT INTO topics VALUES(?,?,?)')
const code=()=>crypto.randomBytes(6).toString('hex').toUpperCase()
const uid=prefix=>prefix+':'+crypto.randomUUID()
const clean=v=>typeof v==='string'&&v.trim().length<=42&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(v)&&v.trim()
function atomic(fn){
 db.exec('BEGIN IMMEDIATE')
 try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
}
module.exports=function({live,send,deny,identities,enter,leave,history}){
 function list(s){
  const groups=sql('SELECT c.id,c.title,m.role,cs.accent,cs.mark,r.title AS customRole FROM channels c JOIN channel_members m ON m.gid=c.id LEFT JOIN channel_settings cs ON cs.gid=c.id LEFT JOIN channel_grants b ON b.gid=c.id AND b.name=m.name LEFT JOIN channel_roles r ON r.gid=c.id AND r.id=b.badge WHERE m.name=? ORDER BY c.rowid').all(s.name)
  send(s,'groups',{groups});s.listed=true
 }
 function role(s,gid=s.gid){return gid&&member.get(gid,s.name)?.role}
 // Temporary chats, including their messages, never enter SQLite.
 const ephemeral=new Map()
 function texts(gid){
  return sql('SELECT id,title,1 AS permanent FROM topics WHERE gid=? ORDER BY rowid').all(gid)
   .concat([...ephemeral.values()].filter(t=>t.gid===gid).map(({id,title})=>({id,title,permanent:0})))
 }
 function duplicate(gid,title,id){
  return texts(gid).some(t=>t.id!==id&&t.title.toLowerCase()===title.toLowerCase())
 }
 function voices(gid){
  const saved=sql('SELECT *,1 AS saved FROM channel_voice WHERE gid=? ORDER BY rowid').all(gid)
  return saved.map(row=>live.get(row.id)||{...row,members:new Set()})
   .concat([...live.values()].filter(r=>r.gid===gid&&!r.saved))
 }
 function update(gid,all,only){
  if(!gid)return
  const viewers=[...all].filter(s=>s.gid===gid&&(!only||s===only))
  if(!viewers.length)return
  const group=sql('SELECT id,title,code,accent,mark,description FROM channels LEFT JOIN channel_settings ON gid=id WHERE id=?').get(gid)
  if(!group)return
  const topics=texts(gid)
  const online=new Set([...all].map(s=>s.name))
  const members=sql('SELECT name,role,badge FROM channel_members m LEFT JOIN channel_grants USING(gid,name) WHERE gid=? ORDER BY m.rowid').all(gid)
  const roles=sql('SELECT id,title,color,flags FROM channel_roles WHERE gid=? ORDER BY rowid').all(gid)
  for(const p of members)p.online=online.has(p.name)&&profiles.read(p.name)?.presence!=='invisible'
  const calls=voices(gid).map(r=>({id:r.id,title:r.title,cap:r.cap,permanent:!!r.saved,owner:r.owner,names:[...r.members].map(u=>u.name),speaking:[...r.members].filter(u=>u.speaking).map(u=>u.name)}))
  for(const s of viewers){
   const user=member.get(gid,s.name)
   if(user)send(s,'groupState',{...group,code:permits(user,INVITE)?group.code:null,role:user.role,flags:user.flags,roles,topics,calls,members,profiles:identities(s,members.map(x=>x.name))})
  }
 }
 function clear(s,all){
  const last=ephemeral.get(s.topic)
  s.gid=s.topic=null
  if(last&&![...all].some(p=>p.topic===last.id)){
   ephemeral.delete(last.id);update(last.gid,all)
  }
 }
 function open(s,gid,id,all,broadcast=false){
  if(!role(s,gid))return deny(s)
  const topics=texts(gid)
  const current=id?topics.find(t=>t.id===id):topics[0]
  if(!current)return deny(s)
  if(s.topic!==current.id)clear(s,all)
  s.gid=gid;s.topic=current.id;s.dm=null
  update(gid,all,broadcast?null:s)
  send(s,'topic',{id:s.topic,gid})
  if(current.permanent)history(s,s.topic)
  else{
   const items=ephemeral.get(current.id).items
   send(s,'history',{channel:s.topic,items,profiles:identities(s,items.map(x=>x.sender))})
  }
 }
 function chat(s,m,all){
  if(!s.topic||s.topic!==m.channel||!role(s))return deny(s)
  const temp=ephemeral.get(s.topic)
  if(m.type==='history')return temp?undefined:history(s,s.topic,m.before)
  if(typeof m.text!=='string'||!m.text.trim()||m.text.length>2000||Date.now()-s.lastText<350)return
  const msg={channel:s.topic,sender:s.name,body:m.text.trim(),at:Date.now()}
  s.lastText=msg.at
  if(temp){temp.items.push(msg);if(temp.items.length>60)temp.items.shift()}
  else msg.id=sql('INSERT INTO messages(channel,sender,body,at) VALUES(?,?,?,?)').run(msg.channel,msg.sender,msg.body,msg.at).lastInsertRowid
  for(const p of all)if(p.gid===s.gid&&p.topic===s.topic)send(p,'message',msg)
 }
 function detach(p,gid,all){
  if(p.space?.gid===gid)leave(p,all)
  if(p.gid===gid){
   clear(p,all)
   send(p,'groupClosed',{gid})
  }
  list(p)
 }
 function handle(s,m,all){
  const name=s.name,title=clean(m.title)
  if(typeof m.gid!=='string'&&m.type!=='groupCreate'&&m.type!=='groupJoin')return deny(s)
  if(m.permanent!==undefined&&typeof m.permanent!=='boolean')return deny(s)
  if(m.type==='groupCreate'){
   if(!title)return deny(s,'نام معتبر انتخاب کن.')
   const id=uid('g')
   atomic(()=>{
    sql('INSERT INTO channels VALUES(?,?,?)').run(id,title,code())
    insert.run(id,name,'owner');topic.run(uid('t'),id,'general')
   })
   list(s);return open(s,id,null,all)
  }
  if(m.type==='groupJoin'){
   if(typeof m.code!=='string'||!/^[a-f0-9]{12}$/i.test(m.code))return deny(s,'کد کانال معتبر نیست.')
   const g=sql('SELECT id FROM channels WHERE code=?').get(m.code.toUpperCase())
   if(!g)return deny(s,'کد کانال معتبر نیست.')
   if(!role(s,g.id))insert.run(g.id,name,'member')
   list(s);return open(s,g.id,null,all,true)
  }
  const gid=m.gid,user=member.get(gid,name),rank=user?.role,manager=rank==='owner'||rank==='mod'
  if(!rank)return deny(s)
  if(m.type==='groupOpen')return open(s,gid,typeof m.id==='string'&&(!m.resume||texts(gid).some(t=>t.id===m.id))?m.id:null,all)
  if(s.gid!==gid)return deny(s)
  if(m.type==='groupText'){
   if(!title||duplicate(gid,title))return deny(s,'نام دیگری انتخاب کن.')
   const id=uid('t')
   if(m.permanent===false)ephemeral.set(id,{id,gid,title,items:[]})
   else topic.run(id,gid,title)
   return open(s,gid,id,all,true)
  }
  if(m.type==='groupVoice'){
   if(s.working)return
   if(typeof m.id==='string'){
    const existing=live.get(m.id)||sql('SELECT *,1 AS saved FROM channel_voice WHERE gid=? AND id=?').get(gid,m.id)
    if(!existing||existing.gid!==gid)return deny(s,'اتاق پیدا نشد.')
    return enter(s,existing,all,m.muteOnSwitch)
   }
   if(!title||!Number.isInteger(m.cap)||m.cap<2||m.cap>12)return deny(s,'عنوان یا ظرفیت درست نیست.')
   if(voices(gid).some(r=>r.title.toLowerCase()===title.toLowerCase()))return deny(s,'نام دیگری انتخاب کن.')
   const id=uid('v')
   if(m.permanent)sql('INSERT INTO channel_voice VALUES(?,?,?,?,?)').run(id,gid,title,name,m.cap)
   return enter(s,{id,title,gid,owner:name,cap:m.cap,saved:!!m.permanent},all,m.muteOnSwitch)
  }
  if(m.type==='groupDeleteVoice'&&typeof m.id==='string'){
   const v=sql('SELECT owner FROM channel_voice WHERE gid=? AND id=?').get(gid,m.id)
   if(!v||!(manager||v.owner===name))return deny(s)
   if(live.has(m.id))return deny(s,'فقط ویس خالی را می‌توان حذف کرد.')
   sql('DELETE FROM channel_voice WHERE gid=? AND id=?').run(gid,m.id)
  }else if(m.type==='groupSettings'&&permits(user,EDIT)){
   if(!title||!color(m.accent)||!validText(m.description,160,true)||!validText(m.mark,16)||[...new Intl.Segmenter().segment(m.mark.trim())].length>3)return deny(s,'نام یا نشان کانال را بررسی کن.')
   atomic(()=>{
    sql('UPDATE channels SET title=? WHERE id=?').run(title,gid)
    sql('INSERT OR REPLACE INTO channel_settings VALUES(?,?,?,?)').run(gid,m.accent,m.mark.trim(),m.description.trim())
   })
   for(const p of all)if(role(p,gid))list(p)
  }else if(m.type==='groupRenameText'&&permits(user,CHATS)){
   if(!title||typeof m.id!=='string'||duplicate(gid,title,m.id))return deny(s,'نام دیگری انتخاب کن.')
   if(ephemeral.get(m.id)?.gid===gid)ephemeral.get(m.id).title=title
   else if(!sql('UPDATE topics SET title=? WHERE gid=? AND id=?').run(title,gid,m.id).changes)return deny(s)
  }else if(m.type==='groupSaveRole'&&manager){
   if(!title||title.length>24||!color(m.color)||!Number.isInteger(m.flags)||m.flags<0||m.flags>31||typeof m.id!=='string')return deny(s)
   if(/^(owner|moderator|member|مالک|مدیر کانال|عضو)$/i.test(title)||sql('SELECT 1 FROM channel_roles WHERE gid=? AND title=? AND id<>?').get(gid,title,m.id))return deny(s,'نام دیگری انتخاب کن.')
   if(m.id){
    if(!sql('UPDATE channel_roles SET title=?,color=?,flags=? WHERE gid=? AND id=?').run(title,m.color,m.flags,gid,m.id).changes)return deny(s)
   }else sql('INSERT INTO channel_roles VALUES(?,?,?,?,?)').run(gid,uid('role'),title,m.color,m.flags)
  }else if(m.type==='groupDeleteRole'&&manager&&typeof m.id==='string'){
   if(!sql('DELETE FROM channel_roles WHERE gid=? AND id=?').run(gid,m.id).changes)return deny(s)
  }else if(m.type==='groupRotate'&&rank==='owner'){
   sql('UPDATE channels SET code=? WHERE id=?').run(code(),gid)
  }else if(m.type==='groupDelete'&&rank==='owner'&&m.confirm===gid){
   const affected=[...all].filter(p=>role(p,gid))
   atomic(()=>{
    sql('DELETE FROM messages WHERE channel IN (SELECT id FROM topics WHERE gid=?)').run(gid)
    sql('DELETE FROM channels WHERE id=?').run(gid)
   })
   for(const p of affected)detach(p,gid,all)
   return
  }else if(m.type==='groupDeleteText'&&permits(user,CHATS)&&typeof m.id==='string'){
   const topics=texts(gid)
   if(ephemeral.get(m.id)?.gid===gid)ephemeral.delete(m.id)
   else if(topics.filter(t=>t.permanent).length<2||!topics.some(t=>t.id===m.id))return deny(s,'یک گفت‌وگو باید باقی بماند.')
   atomic(()=>{
    sql('DELETE FROM messages WHERE channel=?').run(m.id)
    sql('DELETE FROM topics WHERE gid=? AND id=?').run(gid,m.id)
   })
   const next=topics.find(t=>t.id!==m.id).id
   for(const p of all)if(p.gid===gid&&p.topic===m.id){
    p.topic=next;send(p,'topic',{id:next,gid});history(p,next)
   }
  }else if(m.type==='groupRole'||m.type==='groupKick'||m.type==='groupLeave'){
   const target=m.type==='groupLeave'?name:m.name
   if(typeof target!=='string')return deny(s)
   const previous=member.get(gid,target),prev=previous?.role
   if(!prev||prev==='owner')return deny(s)
   const p=[...all].find(u=>u.name===target)
   if(m.type==='groupRole'){
    if(!manager||target===name||typeof m.role!=='string'||rank!=='owner'&&(prev==='mod'||m.role==='mod'))return deny(s)
    const custom=!['member','mod'].includes(m.role)
    if(custom&&!sql('SELECT 1 FROM channel_roles WHERE gid=? AND id=?').get(gid,m.role))return deny(s)
    atomic(()=>{
     sql('DELETE FROM channel_grants WHERE gid=? AND name=?').run(gid,target)
     sql('UPDATE channel_members SET role=? WHERE gid=? AND name=?').run(custom?'member':m.role,gid,target)
     if(custom)sql('INSERT INTO channel_grants VALUES(?,?,?)').run(gid,target,m.role)
    })
    if(p)list(p)
   }else{
    if(target!==name&&!(rank==='owner'||prev==='member'&&(rank==='mod'||!previous.badge&&permits(user,KICK))))return deny(s)
    atomic(()=>{
     sql('UPDATE channel_voice SET owner=NULL WHERE gid=? AND owner=?').run(gid,target)
     sql('DELETE FROM channel_members WHERE gid=? AND name=?').run(gid,target)
     if(target!==name)sql('UPDATE channels SET code=? WHERE id=?').run(code(),gid)
    })
    for(const v of live.values())if(v.gid===gid&&v.owner===target)v.owner=null
    if(p)detach(p,gid,all)
   }
  }else return deny(s)
  if(m.type==='groupDeleteRole'||m.type==='groupSaveRole'&&m.id)for(const p of all)if(role(p,gid))list(p)
  send(s,'groupSaved',{action:m.type,gid})
  update(gid,all)
 }
 function presence(all,name){
  const watching=new Set([...all].map(s=>s.gid).filter(Boolean))
  for(const id of watching)if(member.get(id,name))update(id,all)
 }
 function moderate(s,target){
  const user=member.get(s.space.gid,s.name),other=member.get(s.space.gid,target.name)
  if(!user||!other)return false
  return user.role==='owner'||other.role==='member'&&(user.role==='mod'||!other.badge&&(permits(user,VOICE)||s.space.owner===s.name))
 }
 return {handle,list,update,clear,chat,presence,moderate,belongs:role}
}
