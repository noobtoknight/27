const {DatabaseSync}=require('node:sqlite')
const {randomInt,randomBytes,scrypt,timingSafeEqual,createHash}=require('node:crypto')
const {file}=require('./tls.cjs')
const db=new DatabaseSync(file('accounts.sqlite'))
db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;  CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt BLOB,digest BLOB); CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,used INTEGER DEFAULT 0)')
const hash=c=>createHash('sha256').update(c).digest('hex')
const fs=require('node:fs'),crypto=require('node:crypto')
const columns={users:{disabled:'INTEGER DEFAULT 0',created:'INTEGER',seen:'INTEGER',rank:"TEXT DEFAULT 'Member'",rights:'INTEGER DEFAULT 127'},invites:{created:'INTEGER',expires:'INTEGER',label:'TEXT',suffix:'TEXT',claimed:'TEXT',uses:'INTEGER DEFAULT 0',quota:'INTEGER DEFAULT 1',rank:"TEXT DEFAULT 'Member'",rights:'INTEGER DEFAULT 127',sealed:'TEXT'}}
for(const [table,defs] of Object.entries(columns)){
 const known=db.prepare('PRAGMA table_info('+table+')').all()
 for(const [col,def] of Object.entries(defs))if(!known.some(c=>c.name===col))db.exec('ALTER TABLE '+table+' ADD COLUMN '+col+' '+def)
}
db.exec(`
UPDATE users SET rights=127 WHERE rights IS NOT 127;
UPDATE invites SET rights=127 WHERE rights IS NOT 127;
CREATE TABLE IF NOT EXISTS events(at INTEGER, action TEXT, target TEXT);
CREATE TABLE IF NOT EXISTS claims(code TEXT,name TEXT PRIMARY KEY,at INTEGER);
INSERT OR IGNORE INTO claims SELECT code,claimed,NULL FROM invites WHERE claimed IS NOT NULL;
UPDATE invites SET uses=1 WHERE used=1 AND uses=0;
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,title TEXT,owner TEXT,cap INTEGER,secret TEXT,permanent INTEGER);
CREATE TABLE IF NOT EXISTS friends(a TEXT,b TEXT,initiator TEXT,accepted INTEGER,PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,channel TEXT,sender TEXT,body TEXT,at INTEGER);
CREATE INDEX IF NOT EXISTS claim_lookup ON claims(code);
CREATE INDEX IF NOT EXISTS room_owner ON rooms(owner);
CREATE INDEX IF NOT EXISTS friend_lookup ON friends(b);
CREATE INDEX IF NOT EXISTS timeline ON messages(channel,id);
CREATE TABLE IF NOT EXISTS profiles(name TEXT PRIMARY KEY REFERENCES users(name) ON DELETE CASCADE,handle TEXT NOT NULL UNIQUE,data TEXT NOT NULL DEFAULT '{}');
INSERT INTO profiles(name,handle) SELECT name,name FROM users WHERE name NOT IN (SELECT name FROM profiles);
CREATE TRIGGER IF NOT EXISTS init_profile AFTER INSERT ON users BEGIN
 INSERT INTO profiles(name,handle) VALUES(new.name,new.name);
END;`)
const keyPath=file('invite-vault.key')
if(!fs.existsSync(keyPath))fs.writeFileSync(keyPath,randomBytes(32),{flag:'wx'})
const vault=fs.readFileSync(keyPath)
function seal(code){
 const iv=randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',vault,iv)
 return Buffer.concat([iv,c.update(code),c.final(),c.getAuthTag()]).toString('base64')
}
function reveal(text){
 if(!text)return null
 try{
  const b=Buffer.from(text,'base64'),c=crypto.createDecipheriv('aes-256-gcm',vault,b.subarray(0,12))
  c.setAuthTag(b.subarray(-16))
  return Buffer.concat([c.update(b.subarray(12,-16)),c.final()]).toString()
 }catch{return null}
}
if(fs.existsSync(file('invites.txt')))for(const code of fs.readFileSync(file('invites.txt'),'utf8').split(/\s+/)){
 if(/^\d{12}$/.test(code))db.prepare('UPDATE invites SET sealed=? WHERE code=? AND sealed IS NULL').run(seal(code),hash(code))
}
function invite(hours=168,label='',quota=1,rank='Member'){
 const code=String(randomInt(100000000000,1000000000000))
 db.prepare('INSERT INTO invites(code,created,expires,label,suffix,quota,rank,rights,sealed) VALUES(?,?,?,?,?,?,?,?,?)').run(hash(code),Date.now(),Date.now()+hours*3600000,label,code.slice(-4),quota,rank,127,seal(code))
 return code
}
if(require.main===module){
 const code=invite()
 require('node:fs').appendFileSync(file('invites.txt'),code+'\r\n')
 console.log('Saved to '+file('invites.txt'))
}
const derive=require('node:util').promisify(scrypt)
// Only the local Run 27 panel writes this setting. Missing or unreadable = invite only.
function openSignup(){
 try{return fs.readFileSync(file('registration-mode'),'utf8')==='open'}catch{return false}
}
let active=0
async function auth(m){
 if(typeof m.name!=='string'||typeof m.key!=='string'||!['join','register'].includes(m.type))return 4001
 const name=m.name.normalize('NFKC').trim().toLowerCase()
 if(!/^[\p{L}\p{N}_-]{3,24}$/u.test(name)||m.key.length<10||m.key.length>128||!m.key.trim())return 4005
 if(active>=3)return 4003
 const register=m.type==='register'
 if(name==='admin27')return register?4006:4001
 const code=register&&m.code?hash(String(m.code)):null
 if(register&&!(code?db.prepare('SELECT 1 FROM invites WHERE code=? AND used=0').get(code):openSignup()))return 4004
 const user=db.prepare('SELECT * FROM users WHERE name=?').get(name)
 if(register&&(user||db.prepare('SELECT 1 FROM profiles WHERE handle=?').get(name)))return 4006
 const salt=user?.salt||randomBytes(16)
 active++
 let digest
 try{digest=await derive(m.key,salt,32,{N:65536,r:8,p:2,maxmem:96*1024*1024})}finally{active--}
 if(!register){
  if(!user||!timingSafeEqual(user.digest,digest))return 4001
  return db.prepare('UPDATE users SET seen=? WHERE name=? AND disabled=0').run(Date.now(),name).changes?name:4009
 }
 db.exec('BEGIN IMMEDIATE')
 try{
  if(db.prepare('SELECT 1 FROM profiles WHERE handle=?').get(name)){db.exec('ROLLBACK');return 4006}
  // Recheck after the asynchronous password derivation, immediately before inserting.
  const inv=code?db.prepare('UPDATE invites SET uses=uses+1,used=(uses+1>=quota) WHERE code=? AND used=0 AND uses<quota AND (expires IS NULL OR expires>?) RETURNING rank').get(code,Date.now()):null
  if(code?!inv:!openSignup()){db.exec('ROLLBACK');return 4004}
  if(!db.prepare('INSERT OR IGNORE INTO users(name,salt,digest,created,rank,rights) VALUES(?,?,?,?,?,?)').run(name,salt,digest,Date.now(),inv?.rank??'Member',127).changes){db.exec('ROLLBACK');return 4006}
  if(code)db.prepare('INSERT INTO claims VALUES(?,?,?)').run(code,name,Date.now())
  db.exec('COMMIT');return name
 }catch(e){db.exec('ROLLBACK');throw e}
}
module.exports={auth,invite,db,hash,reveal,openSignup}
