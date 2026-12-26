const http = require('node:http')
const fs = require('node:fs')
const port = process.argv.includes('--8080') ? 8080 : 80
const pages = new Map([['/', 'text/html'], ['/style.css','text/css'], ['/app.js','text/javascript']].map(([url,type])=>[url,[type,fs.readFileSync(url==='/'?'index.html':url.slice(1))]]))
function serve(req,res){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  if(!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end()
  const route=req.url.split('?')[0]
  const file=route==='/status' ? ['application/json',JSON.stringify({
    ip:'151.234.223.193', uptime:Math.floor(process.uptime()), time:Date.now(),
    offset:-new Date().getTimezoneOffset()
  })] : pages.get(route)
  if(!file) return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':file[0]+'; charset=utf-8'}).end(file[1])
}
for(const host of ['127.0.0.1',...(process.argv.includes('--local')?[]:['192.168.100.2'])]){
  const server=http.createServer({requestTimeout:15000,headersTimeout:10000},serve)
  server.maxConnections=128
  server.listen(port,host)
}
