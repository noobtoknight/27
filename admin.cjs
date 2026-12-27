const fs=require('node:fs')
const {randomBytes,timingSafeEqual}=require('node:crypto')
const {db,invite,hash}=require('./accounts.cjs')
const {file}=require('./tls.cjs')
const path=file('admin-key.txt')
if(!fs.existsSync(path))fs.writeFileSync(path,randomBytes(24).toString('base64url'),{flag:'wx'})
const key=fs.readFileSync(path,'utf8').trim()
if(key.length<24)throw Error('Invalid admin key')
if(fs.existsSync(file('invites.txt'))){
 for(const c of fs.readFileSync(file('invites.txt'),'utf8').split(/\s+/)){
  if(/^\d{12}$/.test(c))db.prepare('UPDATE invites SET suffix=? WHERE code=? AND suffix IS NULL').run(c.slice(-4),hash(c))
 }
}
const attempts=new Map()
setInterval(()=>attempts.clear(),60000)
function state(room){
 const users=db.prepare('SELECT name,disabled,created,seen FROM users ORDER BY created DESC,name').all()
 for(const u of users)u.online=[...room].some(s=>s.name===u.name)
 return {users,invites:db.prepare('SELECT rowid AS id,used,created,expires,label,suffix,claimed FROM invites ORDER BY rowid DESC').all(),
 events:db.prepare('SELECT * FROM events ORDER BY rowid DESC LIMIT 25').all()}
}
module.exports=function admin(s,addr,room,timer){
 let ok=false,idle,windowStart=Date.now(),count=0
 s.on('close',()=>{clearTimeout(timer);clearTimeout(idle)})
 s.on('message',(buf,binary)=>{
  if(s.readyState!==1)return
  if(Date.now()-windowStart>60000){windowStart=Date.now();count=0}
  if(binary||buf.length>1024||++count>90)return s.close(4003)
  try{
   const {action,token,name,id,hours,label}=JSON.parse(buf)
   let code,target
   if(!ok){
    const n=attempts.get(addr)||0
    if(n>=6)return s.close(4003)
    if(action!=='login'||typeof token!=='string'||!timingSafeEqual(Buffer.from(hash(token)),Buffer.from(hash(key)))){
     attempts.set(addr,n+1);return s.close(4001)
    }
    clearTimeout(timer);ok=true
   }else if(action==='create'&&[1,24,168,720].includes(hours)&&typeof label==='string'){
    code=invite(hours,label.trim().slice(0,40));target='•••• '+code.slice(-4)
   }else if(action==='revoke'&&Number.isSafeInteger(id)){
    if(db.prepare('UPDATE invites SET used=2 WHERE rowid=? AND used=0').run(id).changes)target='#'+id
   }else if(['suspend','restore','kick'].includes(action)&&typeof name==='string'){
    if(!db.prepare('SELECT 1 FROM users WHERE name=?').get(name))return s.close(4005)
    if(action!=='kick')db.prepare('UPDATE users SET disabled=? WHERE name=?').run(Number(action==='suspend'),name)
    if(action!=='restore')for(const p of room)if(p.name===name)p.close(action==='kick'?4011:4009)
    target=name
   }else if(action!=='list')return s.close(4005)
   if(target)db.prepare('INSERT INTO events VALUES(?,?,?)').run(Date.now(),action,target)
   clearTimeout(idle);idle=setTimeout(()=>s.close(4012),900000)
   s.send(JSON.stringify({...state(room),code}))
  }catch{s.close(4010)}
 })
}
