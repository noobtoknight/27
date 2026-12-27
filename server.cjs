const fs=require('node:fs'),crypto=require('node:crypto'),http=require('node:http')
const {WebSocketServer}=require('ws')
const {ip,file,redirect,load,issue}=require('./tls.cjs')
const {auth}=require('./accounts.cjs')
const admin=require('./admin.cjs')
const assets=new Map([['/admin','admin.html','text/html'],['/admin.js','admin.js','application/javascript'],['/admin.css','admin.css','text/css'],['/','index.html','text/html'],['/style.css','style.css','text/css'],['/app.js','app.js','application/javascript']].map(([p,n,t])=>[p,[fs.readFileSync(n),t]]))
function serve(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' wss://"+ip+" ws://localhost ws://127.0.0.1; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
 res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=()')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 const entry=assets.get(req.url)
 if(!entry||!['GET','HEAD'].includes(req.method))return res.writeHead(404).end()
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
 const other=()=>[...room].find(p=>p!==s)
 s.on('close',()=>{clearTimeout(timer);if(room.delete(s)&&room.size)send([...room][0],{type:'left'})})
 s.on('message',async(buf,binary)=>{
  if(s.readyState!==1)return
  if(Date.now()-last>1000){count=0;last=Date.now()}
  if(binary||++count>80)return s.terminate()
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
   try{result=await auth(m)}catch{return s.close(4010)}
   if(s.readyState!==1)return
   if(typeof result==='number')return s.close(result)
   fail.set(addr,Math.max(0,(fail.get(addr)||1)-1))
   if(m.type==='register')return s.close(4007)
   if([...room].some(p=>p.name===result))return s.close(4008)
   if(room.size>=2)return s.close(4002)
   clearTimeout(timer)
   s.name=result
   room.add(s);send(s,{type:'ready'})
   const p=other()
   if(p){send(p,{type:'peer',name:s.name,offer:true});send(s,{type:'peer',name:p.name,offer:false})}
  }else if(other()&&['offer','answer','ice','media'].includes(m.type)){
   send(other(),{type:m.type,value:m.value})
  }
 })
})
wire(http.createServer(serve),['http://localhost','http://127.0.0.1']).listen(80,'127.0.0.1')
if(!process.argv.includes('--local')){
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
