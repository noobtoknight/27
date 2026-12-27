async function sessionRequest(data){
 const options={cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(10000)}
 if(data)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const res=await fetch('/session',options)
 if(!res.ok)throw Error('session unavailable')
 return res.json()
}
async function signOut(){
 try{
  const result=await sessionRequest({type:'logout'})
  if(result.signedIn!==false)throw Error('logout failed')
  location.replace(location.pathname)
 }catch{alert(tr('خروج کامل نشد. اتصال اینترنت را بررسی کن و دوباره خروج را بزن.'))}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
