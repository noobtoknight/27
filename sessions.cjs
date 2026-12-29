const {randomBytes}=require('node:crypto')
const {db,hash,auth,openSignup}=require('./accounts.cjs')

db.exec(`CREATE TABLE IF NOT EXISTS sessions (
 digest TEXT PRIMARY KEY, name TEXT NOT NULL REFERENCES users(name) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(name);`)
const prune=db.prepare('DELETE FROM sessions WHERE expires<=?')
prune.run(Date.now())
setInterval(()=>prune.run(Date.now()),3600000).unref()
const find=db.prepare('SELECT sessions.digest,name,expires FROM sessions JOIN users USING(name) WHERE sessions.digest=? AND expires>? AND disabled=0')
const attempts=new Map()
setInterval(()=>attempts.clear(),60000).unref()
const cookieName=req=>req.socket.encrypted?'__Host-27session':'local27session'
function current(req){
 const prefix=cookieName(req)+'='
 const value=req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(prefix))?.slice(prefix.length)
 if(value&&/^[\w-]{43}$/.test(value))return find.get(hash(value),Date.now())
}
function setCookie(req,res,value,seconds){
 res.setHeader('Set-Cookie',cookieName(req)+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds+(req.socket.encrypted?'; Secure':''))
}
function revoke(name){
 db.prepare('DELETE FROM sessions WHERE name=?').run(name)
}
function destroy(session,clients){
 if(!session)return
 db.prepare('DELETE FROM sessions WHERE digest=?').run(session.digest)
 for(const s of clients)if(s.session?.digest===session.digest)s.close(4011)
}
function sameOrigin(req,origins){
 const origin=(req.socket.encrypted?'https://':'http://')+req.headers.host
 return origins.includes(origin)&&req.headers.origin===origin
}
async function handle(req,res,clients,verify,origins){
 res.setHeader('Content-Type','application/json; charset=utf-8')
 const reply=payload=>res.end(JSON.stringify(payload))
 const error=code=>reply({error:code})
 if(req.method==='GET'){
  const session=current(req)
  return reply({openSignup:openSignup(),signedIn:!!session,admin:session?.name==='admin27'})
 }
 if(req.method!=='POST'||!sameOrigin(req,origins)||req.headers['content-type']!=='application/json')return res.writeHead(403).end()
 const addr=req.socket.remoteAddress
 let size=0,chunks=[]
 req.setTimeout(10000,()=>req.destroy())
 for await(const chunk of req){
  size+=chunk.length
  if(size>4096)return res.writeHead(413).end()
  chunks.push(chunk)
 }
 let m
 try{m=JSON.parse(Buffer.concat(chunks).toString())}catch{return error(4005)}
 if(m?.type==='logout'){
  destroy(current(req),clients)
  setCookie(req,res,'',0)
  return reply({signedIn:false})
 }
 const n=attempts.get(addr)||0
 if(n>=8)return error(4003)
 attempts.set(addr,n+1)
 let name
 if(['join','moderator'].includes(m?.type)&&typeof m.name==='string'&&m.name.trim().toLowerCase()==='admin27'){
  name=await verify('admin27',m.key)?'admin27':4001
 }else if(['register','join'].includes(m?.type))name=await auth(m)
 else return error(4001)
 if(typeof name==='number')return name===4004?reply({error:name,openSignup:openSignup()}):error(name)
 // Code-free registrations count toward the existing per-IP minute budget.
 const newMember=m.type==='register'&&!m.code
 if(!newMember)attempts.set(addr,Math.max(0,(attempts.get(addr)||1)-1))
 if(m.type==='register'&&!newMember)return reply({registered:true})
 const seconds=(name==='admin27'?1:30)*86400
 const token=randomBytes(32).toString('base64url')
 destroy(current(req),clients)
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),name,Date.now()+seconds*1000)
 setCookie(req,res,token,seconds)
 reply(newMember?{signedIn:true,registered:true}:{signedIn:true})
}
module.exports={handle,current,revoke,sameOrigin}
