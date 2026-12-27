const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process'),{once}=require('node:events')
const assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-sessions-'))
process.env.LOCALAPPDATA=dir
const {db,invite,hash}=require('./accounts.cjs')
const origin='http://127.0.0.1:8976'
let child
async function start(){
 child=spawn(process.execPath,['server.cjs','--test'],{stdio:'inherit',env:{...process.env,QA_27_DIR:dir}})
 for(let i=0;i<60;i++){
  if(child.exitCode!==null)throw Error('test server unavailable')
  if(fs.existsSync(path.join(dir,'RelayPrivate','27-admin.txt'))){
   try{if((await fetch(origin+'/session')).ok)return}catch{}
  }
  await wait(100)
 }
 throw Error('server timeout')
}
async function stop(){
 if(child?.exitCode===null){const done=once(child,'exit');child.kill();await done}
}
const request=(data,cookie='',source=origin)=>fetch(origin+'/session',{
 method:data?'POST':'GET',headers:{origin:source,'content-type':'application/json',cookie,connection:'close'},
 body:data?JSON.stringify(data):undefined
})
async function run(){
 await start()
 const user={name:'sessiontest',key:'test-only-password'}
 const reg=await request({...user,type:'register',code:invite()})
 assert((await reg.json()).registered)
 const join=async()=>{
  const response=await request({...user,type:'join'})
  assert((await response.json()).signedIn)
  return response.headers.get('set-cookie').split(';')[0]
 }
 const active=async cookie=>(await (await request(null,cookie)).json()).signedIn
 const session=await join()
 assert(db.prepare('SELECT 1 FROM sessions WHERE digest=?').get(hash(session.split('=')[1])))
 assert(!await active(''))
 await stop();await start()
 assert(await active(session))
 assert.equal((await request({type:'logout'},session,'https://example.org')).status,403)
 assert(await active(session))
 await request({type:'logout'},session)
 assert(!await active(session))
 const fresh=await join()
 db.prepare('UPDATE sessions SET expires=?').run(Date.now()-1)
 assert(!await active(fresh))
 console.log('Session storage, server restart, origin, logout and expiry OK')
}
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{await stop();db.close()})
