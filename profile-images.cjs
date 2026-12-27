const sharp=require('sharp')
const {randomBytes}=require('node:crypto')
const {db}=require('./accounts.cjs')
const {prune}=require('./profiles.cjs')
const sessions=require('./sessions.cjs')
sharp.cache(false)
const uploading=new Set(),recent=new Map()
setInterval(()=>recent.clear(),60000).unref()
async function images(req,res,origins){
 const session=sessions.current(req)
 const fail=(status)=>res.writeHead(status).end()
 if(!session)return fail(401)
 const id=req.url.slice('/profile-image/'.length)
 if(req.method==='GET'){
  if(!/^[a-f0-9]{32}$/.test(id))return fail(404)
  const data=db.prepare('SELECT body FROM profile_images WHERE id=?').get(id)
  if(!data)return fail(404)
  return res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'private, max-age=600','Cross-Origin-Resource-Policy':'same-origin'}).end(data.body)
 }
 if(req.method!=='POST'||!sessions.sameOrigin(req,origins)||!['avatar','banner'].includes(id))return fail(403)
 const {name}=session
 const tries=recent.get(name)||0
 if(uploading.size>=2||uploading.has(name)||tries>=15)return fail(429)
 uploading.add(name);recent.set(name,tries+1)
 try{
  const [zoom,x,y]=String(req.headers['x-crop']).split(',').map(Number)
  if(!(zoom>=1&&zoom<=4&&x>=0&&x<=1&&y>=0&&y<=1))return fail(400)
  const max=6*1024*1024
  if(Number(req.headers['content-length'])>max)return fail(413)
  let size=0,chunks=[]
  req.setTimeout(15000,()=>req.destroy())
  for await(const chunk of req){
   size+=chunk.length
   if(size>max)return fail(413)
   chunks.push(chunk)
  }
  const input=Buffer.concat(chunks)
  if(size<12)return fail(415)
  const format=input[0]===255&&input[1]===216?'jpeg':input.readUInt32BE(0)===0x89504e47?'png':input.toString('ascii',0,3)==='GIF'?'gif':input.toString('ascii',8,12)==='WEBP'?'webp':''
  if(!format)return fail(415)
  const source=sharp(input,{animated:true,limitInputPixels:24000000,failOn:'warning'})
  const meta=await source.metadata(),pages=meta.pages||1
  if(meta.format!==format||pages>100||meta.width*meta.height>24000000)return fail(413)
  const rotated=meta.orientation>=5
  const w=rotated?meta.height:meta.width,h=rotated?meta.width:meta.pageHeight||meta.height
  const width=id==='avatar'?256:800,height=id==='avatar'?256:320
  const scale=Math.max(width/w,height/h)*zoom
  const cw=Math.max(1,Math.round(width/scale)),ch=Math.max(1,Math.round(height/scale))
  if(pages===1)source.autoOrient()
  const out=await source.extract({width:cw,height:ch,left:Math.round((w-cw)*x),top:Math.round((h-ch)*y)})
   .resize(width,height,{fit:'fill'}).webp({quality:82,effort:3}).timeout({seconds:8}).toBuffer()
  if(out.length>(id==='avatar'?640:1280)*1024)return fail(413)
  if(sessions.current(req)?.digest!==session.digest)return fail(401)
  const token=randomBytes(16).toString('hex')
  db.prepare('INSERT INTO profile_images VALUES(?,?,?,?,?)').run(token,name,id,Date.now(),out)
  prune(name)
  res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({id:token}))
 }catch{fail(422)}finally{uploading.delete(name)}
}
module.exports=images
