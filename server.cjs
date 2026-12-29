if(process.argv.includes('--test'))process.env.LOCALAPPDATA=process.env.QA_27_DIR||require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'27-test-'))
const fs=require('node:fs'),crypto=require('node:crypto'),http=require('node:http')
const {WebSocketServer}=require('ws')
const {ip,file,redirect,load,issue}=require('./tls.cjs')
const sessions=require('./sessions.cjs')
const admin=require('./admin.cjs')
const hub=require('./hub.cjs')
const profileImage=require('./profile-images.cjs')
const assets=new Map([['/diagnostics.js','diagnostics.js','application/javascript'],['/studio.css','studio.css','text/css'],['/studio.js','studio.js','application/javascript'],['/soundcheck.js','soundcheck.js','application/javascript'],['/club.svg','club.svg','image/svg+xml'],['/outfit.woff2','outfit.woff2','font/woff2'],['/outfit-license.txt','outfit-license.txt','text/plain'],['/vazir.woff2','vazir.woff2','font/woff2'],['/night.webp','night.webp','image/webp'],['/quiet.svg','quiet.svg','image/svg+xml'],['/vazir-license.txt','vazir-license.txt','text/plain'],['/icons.js','icons.js','application/javascript'],['/icons.css','icons.css','text/css'],['/emoji-data.js','emoji-data.js','application/javascript'],['/rounded.svg','rounded.svg','image/svg+xml'],['/material-license.txt','material-license.txt','text/plain'],['/phosphor.svg','phosphor.svg','image/svg+xml'],['/phosphor-2.svg','phosphor.svg','image/svg+xml'],['/phosphor-3.svg','phosphor.svg','image/svg+xml'],['/twemoji.svg','twemoji.svg','image/svg+xml'],['/credits.txt','credits.txt','text/plain'],['/phosphor-license.txt','phosphor-license.txt','text/plain'],['/cat27.svg','27.svg','image/svg+xml'],['/27.svg','27.svg','image/svg+xml'],['/media.js','media.js','application/javascript'],['/moderator','index.html','text/html'],['/27-admin','admin.html','text/html'],['/session.js','session.js','application/javascript'],['/admin.js','admin.js','application/javascript'],['/admin.css','admin.css','text/css'],['/','index.html','text/html'],['/style.css','style.css','text/css'],['/channels.css','channels.css','text/css'],['/channels.js','channels.js','application/javascript'],['/lang.js','lang.js','application/javascript'],['/ring.js','ring.js','application/javascript'],['/mobile-back.js','mobile-back.js','application/javascript'],['/call.css','call.css','text/css'],['/call.js','call.js','application/javascript'],['/profiles.js','profiles.js','application/javascript'],['/profiles.css','profiles.css','text/css'],['/app.js','app.js','application/javascript']].map(([p,n,t])=>[p,[fs.readFileSync(n),t]]))
const packed=new Map([...assets].filter(([p])=>/\.(svg|css|js)$/.test(p)||['/','/27-admin','/moderator'].includes(p)).map(([p,[body]])=>[p,require('node:zlib').gzipSync(body)]))
function serve(req,res,origins){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' blob:; font-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' wss://"+ip+" ws://localhost ws://127.0.0.1 ws://127.0.0.1:8976; base-uri 'none'; frame-src 'self'; frame-ancestors "+(req.url==='/27-admin'?"'self'":"'none'")+"; form-action 'none'")
 res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=()')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(['/admin','/27-admin/','/wp-admin','/wp-admin/'].includes(req.url))return res.writeHead(302,{Location:'/27-admin'}).end()
 if(req.url.startsWith('/profile-image/'))return profileImage(req,res,origins).catch(()=>res.writeHead(500).end())
 if((req.url==='/ringtone'||req.url==='/message-tone')&&req.method==='GET'){
  if(!sessions.current(req))return res.writeHead(401).end()
  const ring=req.url==='/ringtone',track=file(ring?'ringtone.flac':'message.mp3')
  fs.stat(track,(error,stat)=>{
   if(error||!stat.isFile()||stat.size>5*1024*1024)return res.writeHead(204).end()
   fs.readFile(track,(err,audio)=>{
    if(err)return res.writeHead(204).end()
    res.writeHead(200,{'Content-Type':ring?'audio/flac':'audio/mpeg'}).end(audio)
   })
  })
  return
 }
 if(req.url==='/session')return sessions.handle(req,res,ws.clients,admin.verify,origins).catch(()=>res.writeHead(500).end())
 const entry=assets.get(req.url)
 if(!entry||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end()
 if(/\.(woff2|webp|svg)$/.test(req.url))res.setHeader('Cache-Control','public, max-age=86400')
 if(packed.has(req.url)){
  res.setHeader('Vary','Accept-Encoding')
  if(/\bgzip\b/.test(req.headers['accept-encoding']||''))return res.writeHead(200,{'Content-Type':entry[1]+'; charset=utf-8','Content-Encoding':'gzip'}).end(packed.get(req.url))
 }
 res.writeHead(200,{'Content-Type':entry[1]+'; charset=utf-8'}).end(entry[0])
}
const room=new Set(),ws=new WebSocketServer({noServer:true,maxPayload:32768})
const send=(s,m)=>{if(s.readyState===1)s.send(JSON.stringify(m))}
function wire(server,origins){
 server.maxConnections=100
 server.on('request',(req,res)=>serve(req,res,origins))
 server.on('upgrade',(req,socket,head)=>{
  if(!['/call','/manage'].includes(req.url)||!sessions.sameOrigin(req,origins)||ws.clients.size>=48)return socket.destroy()
  ws.handleUpgrade(req,socket,head,s=>ws.emit('connection',s,req))
 })
 return server
}
setInterval(()=>{for(const s of ws.clients){if(s.session?.expires<=Date.now())s.close(4011);else if(!s.alive)s.terminate();else{s.alive=false;s.ping()}}},15000)
ws.on('connection',(s,req)=>{
 const addr=req.socket.remoteAddress
 s.alive=true
 s.on('pong',()=>s.alive=true)
 s.on('error',()=>s.terminate())
 const timer=setTimeout(()=>s.terminate(),12000)
 let count=0,last=Date.now()
 if(req.url==='/manage')return admin(s,addr,room,timer,req)
 s.on('close',()=>{clearTimeout(timer);if(room.delete(s)){hub.leave(s,room);hub.refresh(room,s.name)}})
 s.on('message',async(buf,binary)=>{
  if(s.readyState!==1)return
  if(Date.now()-last>1000){count=0;last=Date.now()}
  if(binary||++count>180)return s.terminate()
  let m
  try{m=JSON.parse(buf)}catch{return s.terminate()}
  if(!m||typeof m.type!=='string')return s.terminate()
  if(!room.has(s)){
   if(m.type!=='resume')return s.close(4001)
   s.session=sessions.current(req)
   if(!s.session)return s.close(4011)
   const result=s.session.name
   s.admin=result==='admin27'
   const previous=[...room].find(p=>p.name===result)
   if(previous){
    if(previous.session.digest!==s.session.digest&&previous.readyState===1)return s.close(4008)
    room.delete(previous);previous.close(4014);hub.leave(previous,room)
   }
   const u=hub.profile(result)
   if(!u||u.disabled)return s.close(4009)
   clearTimeout(timer)
   Object.assign(s,{name:result,rank:u.rank,rights:u.rights})
   room.add(s);hub.refresh(room,s.name)
  }else{
   if(s.session.expires<=Date.now())return s.close(4011)
   if(m.type==='openPanel')return admin.grant(s)
   try{await hub.handle(s,m,room)}catch{send(s,{type:'notice',text:'درخواست انجام نشد. دوباره تلاش کنید.'})}
  }
 })
})
const test=process.argv.includes('--test')
wire(http.createServer(),test?['http://127.0.0.1:8976']:['http://localhost','http://127.0.0.1']).listen(test?8976:80,'127.0.0.1')
if(!test&&!process.argv.includes('--local')){
 const host='192.168.100.2'
 http.createServer(redirect).listen(80,host)
 let pair=load()
 const https=wire(require('node:https').createServer({...pair,minVersion:'TLSv1.2'}),['https://'+ip])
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
