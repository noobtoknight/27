const fs=require('node:fs'),path=require('node:path'),acme=require('acme-client')
const ip='151.234.223.193', dir=path.join(process.env.LOCALAPPDATA,'RelayPrivate')
fs.mkdirSync(dir,{recursive:true})
const file=n=>path.join(dir,n)
const tokens=new Map()
function redirect(req,res){
 const proof=tokens.get(req.url)
 if(proof)return res.writeHead(200,{'Content-Type':'text/plain'}).end(proof)
 res.writeHead(303,{Location:'https://'+ip+'/','Cache-Control':'no-store'}).end()
}
function load(){
 if(fs.existsSync(file('pair.json')))return JSON.parse(fs.readFileSync(file('pair.json')))
}
async function issue(){
 if(!fs.existsSync(file('account.pem')))fs.writeFileSync(file('account.pem'),await acme.crypto.createPrivateKey(),{flag:'wx'})
 const c=new acme.Client({directoryUrl:acme.directory.letsencrypt.production,accountKey:fs.readFileSync(file('account.pem'))})
 await c.createAccount({termsOfServiceAgreed:true})
 const order=await c.createOrder({profile:'shortlived',identifiers:[{type:'ip',value:ip}]})
 for(const a of await c.getAuthorizations(order)){
  if(a.status==='valid')continue
  const ch=a.challenges.find(x=>x.type==='http-01')
  const url='/.well-known/acme-challenge/'+ch.token
  tokens.set(url,await c.getChallengeKeyAuthorization(ch))
  try{await c.completeChallenge(ch);await c.waitForValidStatus(ch)}finally{tokens.delete(url)}
 }
 const [key,csr]=await acme.crypto.createCsr({altNames:[ip]})
 const cert=await c.getCertificate(await c.finalizeOrder(order,csr))
 const pair={cert:cert.toString(),key:key.toString()}
 if(!new (require('node:crypto').X509Certificate)(cert).checkIP(ip))throw Error('IP mismatch')
 require('node:tls').createSecureContext(pair)
 fs.writeFileSync(file('new.json'),JSON.stringify(pair))
 fs.renameSync(file('new.json'),file('pair.json'))
 return pair
}
module.exports={file,redirect,load,issue,ip}
if(require.main===module){
 const s=require('node:http').createServer(redirect).listen(80,'192.168.100.2',()=>issue().then(()=>console.log('issued')).catch(e=>console.error(e.message)).finally(()=>s.close()))
}
