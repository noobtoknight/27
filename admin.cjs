const fs=require('node:fs')
const {randomBytes,timingSafeEqual}=require('node:crypto')
const {db,invite,hash}=require('./accounts.cjs')
const {file}=require('./tls.cjs')
const derive=require('node:util').promisify(require('node:crypto').scrypt)
const opts={N:65536,r:8,p:2,maxmem:96*1024*1024}
db.exec('CREATE TABLE IF NOT EXISTS administrators(login TEXT PRIMARY KEY,salt BLOB,digest BLOB)')
if(!db.prepare('SELECT 1 FROM administrators').get()){
 const password=randomBytes(24).toString('base64url'),salt=randomBytes(16)
 const digest=require('node:crypto').scryptSync(password,salt,32,opts)
 fs.writeFileSync(file('27-admin.txt'),'Username: admin27\nPassword: '+password+'\n',{flag:'wx'})
 db.prepare('INSERT INTO administrators VALUES(?,?,?)').run('admin27',salt,digest)
}
// The administrator credential stays authoritative. This row provides a social identity.
db.exec(`BEGIN IMMEDIATE;
INSERT OR IGNORE INTO users(name,salt,digest,rank,rights,created)
 SELECT login,randomblob(16),randomblob(32),'Admin',127,unixepoch()*1000 FROM administrators;
UPDATE users SET rank='Admin',rights=127,disabled=0 WHERE name IN (SELECT login FROM administrators);
UPDATE rooms SET owner='admin27' WHERE owner='◆ مدیر';
UPDATE messages SET sender='admin27' WHERE sender='◆ مدیر';
PRAGMA user_version=2;
COMMIT;`)
const sessions=require('./sessions.cjs')
const tickets=new Map()
function grant(owner){
 if(!owner.admin||owner.readyState!==1)return
 if(owner.ticket)tickets.delete(owner.ticket)
 const id=randomBytes(32).toString('base64url')
 owner.ticket=id
 tickets.set(id,owner)
 setTimeout(()=>tickets.delete(id),10000).unref()
 owner.send(JSON.stringify({type:'panelTicket',id}))
}
function consume(s,id){
 const owner=tickets.get(id)
 tickets.delete(id)
 if(!owner?.admin||owner.readyState!==1)return false
 s.session=owner.session
 const end=()=>s.close(4012)
 owner.once('close',end)
 s.once('close',()=>owner.off('close',end))
 return true
}
let verifying=0
async function verify(name,token){
 if(verifying>=2||typeof token!=='string'||typeof name!=='string'||token.length>128)return false
 const a=db.prepare('SELECT * FROM administrators WHERE login=?').get(name)
 if(!a)return false
 verifying++
 try{return timingSafeEqual(a.digest,await derive(token,a.salt,32,opts))}finally{verifying--}
}
if(fs.existsSync(file('invites.txt'))){
 for(const c of fs.readFileSync(file('invites.txt'),'utf8').split(/\s+/)){
  if(/^\d{12}$/.test(c))db.prepare('UPDATE invites SET suffix=? WHERE code=? AND suffix IS NULL').run(c.slice(-4),hash(c))
 }
}
const attempts=new Map()
setInterval(()=>attempts.clear(),60000)
function state(room,eventLimit){
 const users=db.prepare('SELECT name,disabled,created,seen,rank,rights,handle,coalesce(json_extract(data,\'$.display\'),name) display FROM users JOIN profiles USING(name) WHERE rank!=\'Admin\' ORDER BY created DESC,name').all()
 for(const u of users)u.online=[...room].some(s=>s.name===u.name)
 const invites=db.prepare('SELECT rowid AS id,used,created,expires,label,suffix,quota,uses,rank,rights,sealed,code FROM invites ORDER BY rowid DESC').all()
 for(const i of invites){
  i.claims=db.prepare('SELECT name,at FROM claims WHERE code=?').all(i.code)
  i.full=require('./accounts.cjs').reveal(i.sealed)
  delete i.code;delete i.sealed
 }
 const events=db.prepare('SELECT * FROM events ORDER BY rowid DESC LIMIT ?').all(eventLimit+1)
 return {users,invites,events:events.slice(0,eventLimit),moreEvents:events.length>eventLimit}
}
module.exports=function admin(s,addr,room,timer,req){
 let eventLimit=25,ok=false,pending=false,idle,windowStart=Date.now(),count=0
 s.on('close',()=>{clearTimeout(timer);clearTimeout(idle)})
 s.on('message',async(buf,binary)=>{
  if(s.readyState!==1)return
  if(Date.now()-windowStart>60000){windowStart=Date.now();count=0}
  if(binary||buf.length>1024||++count>90)return s.close(4003)
  try{
   const {action,token,name,id,hours,label,rank,quota}=JSON.parse(buf)
   const valid=['Member','Darling','Custom'].includes(rank)
   const rights=127
   let code,target
   if(!ok){
    const n=attempts.get(addr)||0
    if(n>=6)return s.close(4003)
    if(pending)return s.close(4003)
    pending=true;attempts.set(addr,n+1)
    if(action==='resume'){
     s.session=sessions.current(req)
     if(s.session?.name!=='admin27')return s.close(4001)
    }else if(action!=='login'||typeof token!=='string'||!consume(s,token))return s.close(4001)
    if(s.readyState!==1)return
    attempts.delete(addr)
    clearTimeout(timer);ok=true
   }else if(s.session.expires<=Date.now())return s.close(4011)
   else if(['suspend','restore','kick','rights'].includes(action)&&name==='admin27')return s.close(4005)
   else if(action==='create'&&valid&&Number.isInteger(hours)&&hours>=1&&hours<=8760&&Number.isInteger(quota)&&quota>=1&&quota<=1000&&typeof label==='string'){
    code=invite(hours,label.trim().slice(0,40),quota,rank);target='•••• '+code.slice(-4)
   }else if(action==='rights'&&valid&&typeof name==='string'){
    const updated=db.prepare('UPDATE users SET rank=?,rights=? WHERE name=? AND rank<>?').run(rank,rights,name,rank)
    if(updated.changes){
     sessions.revoke(name)
     for(const p of room)if(p.name===name)p.close(4013)
     target=name+' / '+rank
    }
   }else if(action==='revoke'&&Number.isSafeInteger(id)){
    if(db.prepare('UPDATE invites SET used=2 WHERE rowid=? AND used=0').run(id).changes)target='#'+id
   }else if(s.session.expires<=Date.now())return s.close(4011)
   else if(['suspend','restore','kick'].includes(action)&&typeof name==='string'){
    if(!db.prepare('SELECT 1 FROM users WHERE name=?').get(name))return s.close(4005)
    if(action!=='kick')db.prepare('UPDATE users SET disabled=? WHERE name=?').run(Number(action==='suspend'),name)
    if(action!=='restore')sessions.revoke(name)
    if(action!=='restore')for(const p of room)if(p.name===name)p.close(action==='kick'?4011:4009)
    target=name
   }else if(action==='olderEvents')eventLimit=Math.min(1000,eventLimit+25)
   else if(action!=='list')return s.close(4005)
   if(target)db.prepare('INSERT INTO events VALUES(?,?,?)').run(Date.now(),action,target)
   clearTimeout(idle);idle=setTimeout(()=>s.close(4012),900000)
   s.send(JSON.stringify({...state(room,eventLimit),code}))
  }catch{s.close(4010)}
 })
}
module.exports.verify=verify
module.exports.grant=grant
