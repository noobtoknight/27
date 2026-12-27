if(process.argv.includes('--test'))process.env.LOCALAPPDATA=process.env.QA_27_DIR||require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'27-test-'))
const fs=require('node:fs'),crypto=require('node:crypto'),http=require('node:http')
const {WebSocketServer}=require('ws')
const {ip,file,redirect,load,issue}=require('./tls.cjs')
const {auth}=require('./accounts.cjs')
const admin=require('./admin.cjs')
const hub=require('./hub.cjs')
const assets=new Map([['/vazir.woff2','vazir.woff2','font/woff2'],['/night.webp','night.webp','image/webp'],['/quiet.svg','quiet.svg','image/svg+xml'],['/vazir-license.txt','vazir-license.txt','text/plain'],['/icons.js','icons.js','application/javascript'],['/icons.css','icons.css','text/css'],['/emoji-data.js','emoji-data.js','application/javascript'],['/lucide.svg','lucide.svg','image/svg+xml'],['/twemoji.svg','twemoji.svg','image/svg+xml'],['/credits.txt','credits.txt','text/plain'],['/lucide-license.txt','lucide-license.txt','text/plain'],['/27.svg','27.svg','image/svg+xml'],['/media.js','media.js','application/javascript'],['/moderator','index.html','text/html'],['/27-admin','admin.html','text/html'],['/admin.js','admin.js','application/javascript'],['/admin.css','admin.css','text/css'],['/','index.html','text/html'],['/style.css','style.css','text/css'],['/app.js','app.js','application/javascript']].map(([p,n,t])=>[p,[fs.readFileSync(n),t]]))
const packed=new Map([...assets].filter(([p])=>/\.(svg|css|js)$/.test(p)||['/','/27-admin','/moderator'].includes(p)).map(([p,[body]])=>[p,require('node:zlib').gzipSync(body)]))
function serve(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self'; font-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' wss://"+ip+" ws://localhost ws://127.0.0.1 ws://127.0.0.1:8976; base-uri 'none'; frame-src 'self'; frame-ancestors "+(req.url==='/27-admin'?"'self'":"'none'")+"; form-action 'none'")
 res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=()')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(['/admin','/27-admin/','/wp-admin','/wp-admin/'].includes(req.url))return res.writeHead(302,{Location:'/27-admin'}).end()
 const entry=assets.get(req.url)
 if(!entry||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end()
 if(/\.(woff2|webp|svg)$/.test(req.url))res.setHeader('Cache-Control','public, max-age=86400')
 if(packed.has(req.url)){
  res.setHeader('Vary','Accept-Encoding')
  if(/\bgzip\b/.test(req.headers['accept-encoding']||''))return res.writeHead(200,{'Content-Type':entry[1]+'; charset=utf-8','Content-Encoding':'gzip'}).end(packed.get(req.url))
 }
 res.writeHead(200,{'Content-Type':entry[1]+'; charset=utf-8'}).end(entry[0])
}
const room=new Set(),fail=new Map(),ws=new WebSocketServer({noServer:true,maxPayload:32768})
const send=(s,m)=>{if(s.readyState===1)s.send(JSON.stringify(m))}
function wire(server,origins){
 server.maxConnections=100
 server.on('upgrade',(req,socket,head)=>{
  if(!['/call','/manage'].includes(req.url)||!origins.includes(req.headers.origin)||ws.clients.size>=48)return socket.destroy()
  ws.handleUpgrade(req,socket,head,s=>ws.emit('connection',s,req))
 })
 return server
}
setInterval(()=>{fail.clear()},60000)
setInterval(()=>{for(const s of ws.clients){if(!s.alive)s.terminate();else{s.alive=false;s.ping()}}},15000)
ws.on('connection',(s,req)=>{
 const addr=req.socket.remoteAddress
 s.alive=true
 s.on('pong',()=>s.alive=true)
 s.on('error',()=>s.terminate())
 const timer=setTimeout(()=>s.terminate(),12000)
 let count=0,last=Date.now()
 if(req.url==='/manage')return admin(s,addr,room,timer)
 s.on('close',()=>{clearTimeout(timer);if(room.delete(s)){hub.leave(s,room);hub.refresh(room)}})
 s.on('message',async(buf,binary)=>{
  if(s.readyState!==1)return
  if(Date.now()-last>1000){count=0;last=Date.now()}
  if(binary||++count>180)return s.terminate()
  let m
  try{m=JSON.parse(buf)}catch{return s.terminate()}
  if(!m||typeof m.type!=='string')return s.terminate()
  if(!room.has(s)){
   const n=fail.get(addr)||0
   if(n>=8)return s.close(4003)
   if(s.pending)return s.close(4003)
   s.pending=true
   fail.set(addr,n+1)
   let result
   try{
    if(['moderator','join'].includes(m.type)&&typeof m.name==='string'&&m.name.trim().toLowerCase()==='admin27'&&await admin.verify('admin27',m.key)){
     s.admin=true;result='admin27'
    }else result=await auth(m)
   }catch{return s.close(4010)}
   if(s.readyState!==1)return
   if(typeof result==='number')return s.close(result)
   fail.set(addr,Math.max(0,(fail.get(addr)||1)-1))
   if(m.type==='register')return s.close(4007)
   if([...room].some(p=>p.name===result))return s.close(4008)
   const u=hub.profile(result)
   if(!u||u.disabled)return s.close(4009)
   clearTimeout(timer)
   Object.assign(s,{name:result,rank:u.rank,rights:u.rights})
   room.add(s);hub.refresh(room)
  }else{
   if(m.type==='openPanel')return admin.grant(s)
   try{await hub.handle(s,m,room)}catch{send(s,{type:'notice',text:'درخواست انجام نشد. دوباره تلاش کنید.'})}
  }
 })
})
const test=process.argv.includes('--test')
wire(http.createServer(serve),test?['http://127.0.0.1:8976']:['http://localhost','http://127.0.0.1']).listen(test?8976:80,'127.0.0.1')
if(!test&&!process.argv.includes('--local')){
 const host='192.168.100.2'
 http.createServer(redirect).listen(80,host)
 let pair=load()
 const https=wire(require('node:https').createServer({...pair,minVersion:'TLSv1.2'},serve),['https://'+ip])
 https.listen(443,host)
 let renewing=false
 async function renew(){
  if(renewing||Date.parse(new crypto.X509Certificate(pair.cert).validTo)-Date.now()>72*3600000)return
  renewing=true
  try{pair=await issue();https.setSecureContext({...pair,minVersion:'TLSv1.2'})}
  catch(e){console.error(new Date(),e.message)}finally{renewing=false}
 }
 renew();setInterval(renew,6*3600000)
}
