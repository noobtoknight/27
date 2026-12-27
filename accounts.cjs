const {DatabaseSync}=require('node:sqlite')
const {randomInt,randomBytes,scrypt,timingSafeEqual,createHash}=require('node:crypto')
const {file}=require('./tls.cjs')
const db=new DatabaseSync(file('accounts.sqlite'))
db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt BLOB,digest BLOB); CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,used INTEGER DEFAULT 0)')
const hash=c=>createHash('sha256').update(c).digest('hex')
function invite(){
 const code=String(randomInt(100000000000,1000000000000))
 db.prepare('INSERT INTO invites(code) VALUES(?)').run(hash(code))
 return code
}
if(require.main===module){
 const code=invite()
 require('node:fs').appendFileSync(file('invites.txt'),code+'\r\n')
 console.log('Saved to '+file('invites.txt'))
}
const derive=require('node:util').promisify(scrypt)
let active=0
async function auth(m){
 if(typeof m.name!=='string'||typeof m.key!=='string'||!['join','register'].includes(m.type))return 4001
 const name=m.name.normalize('NFKC').trim().toLowerCase()
 if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(name)||m.key.length<10||m.key.length>128||!m.key.trim())return 4005
 if(active>=3)return 4003
 const register=m.type==='register'
 const code=hash(String(m.code))
 if(register&&!db.prepare('SELECT 1 FROM invites WHERE code=? AND used=0').get(code))return 4004
 const user=db.prepare('SELECT * FROM users WHERE name=?').get(name)
 if(register&&user)return 4006
 const salt=user?.salt||randomBytes(16)
 active++
 let digest
 try{digest=await derive(m.key,salt,32,{N:65536,r:8,p:2,maxmem:96*1024*1024})}finally{active--}
 if(!register)return user&&timingSafeEqual(user.digest,digest)?name:4001
 db.exec('BEGIN IMMEDIATE')
 try{
  if(!db.prepare('UPDATE invites SET used=1 WHERE code=? AND used=0').run(code).changes){db.exec('ROLLBACK');return 4004}
  if(!db.prepare('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(name,salt,digest).changes){db.exec('ROLLBACK');return 4006}
  db.exec('COMMIT');return name
 }catch(e){db.exec('ROLLBACK');throw e}
}
module.exports={auth,invite}
