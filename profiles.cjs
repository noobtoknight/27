const {db}=require('./accounts.cjs')
const sql=q=>db.prepare(q)
db.exec(`
CREATE TABLE IF NOT EXISTS room_profiles(name TEXT REFERENCES profiles(name) ON DELETE CASCADE,
 room TEXT REFERENCES rooms(id) ON DELETE CASCADE,data TEXT NOT NULL,PRIMARY KEY(name,room));
CREATE TABLE IF NOT EXISTS profile_notes(owner TEXT REFERENCES profiles(name) ON DELETE CASCADE,
 target TEXT REFERENCES profiles(name) ON DELETE CASCADE,body TEXT NOT NULL,PRIMARY KEY(owner,target));
CREATE TABLE IF NOT EXISTS profile_images(id TEXT PRIMARY KEY,owner TEXT REFERENCES profiles(name) ON DELETE CASCADE,
 kind TEXT NOT NULL,created INTEGER NOT NULL,body BLOB NOT NULL);
CREATE INDEX IF NOT EXISTS images_by_owner ON profile_images(owner,kind,created);`)
const lookup=sql('SELECT p.*,u.rank,u.created,u.disabled,u.rights FROM profiles p JOIN users u USING(name) WHERE p.name=?')
const local=sql('SELECT data FROM room_profiles WHERE name=? AND room=?')
const normalize=v=>typeof v==='string'?v.normalize('NFKC').trim().replace(/^@/,'').toLowerCase():''
const resolve=id=>sql('SELECT name FROM profiles WHERE handle=?').get(normalize(id))?.name
const styles=['normal','gradient','glow','classic','mono','prism','outline','offset','marker','chrome','line','shadow']
const defaults={ink:'#edeaff',ink2:'#8fdcff',weight:'700',size:'medium',angle:'110',bio:'',pronouns:'',status:'',until:0,presence:'online',avatar:'',banner:'',theme:'#8571eb',accent:'#e5a5d6',frame:'none',font:'normal',links:[],tags:[]}
function read(name,room=''){
 const u=lookup.get(name)
 if(!u||u.disabled)return
 const scoped=room&&local.get(name,room)
 const p={...defaults,display:name,...JSON.parse(u.data),...scoped&&JSON.parse(scoped.data),name,handle:u.handle,rank:u.rank,created:u.created,canFriend:!!(u.rights&32),custom:!!scoped}
 p.solid??=p.theme
 delete p.cover;delete p.effect
 if(p.until&&p.until<=Date.now()){p.status='';p.until=0}
 return p
}
function summary(name,room=''){
 const p=read(name,room)
 if(!p)return {name,display:name,handle:name}
 const {display,handle,avatar,frame,theme,accent,font,ink,ink2,angle,size,weight,status,until,presence,rank}=p
 return {name,display,handle,avatar,frame,theme,accent,font,ink,ink2,angle,size,weight,status,until,rank,presence:presence==='invisible'?'offline':presence}
}
function cardDetails(name){
 const {banner,solid,bio,pronouns,tags,links,created}=read(name)
 return {banner,solid,bio,pronouns,tags,links,created}
}
function include(names,room=''){
 return [...new Set(names)].filter(Boolean).map(n=>summary(n,room))
}
function check(v,error='مقدار واردشده معتبر نیست.'){
 if(!v)throw Error(error)
}
function clean(v,max){
 check(typeof v==='string'&&v.length<=max)
 return v.replace(/[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,'').trim()
}
const oneLine=(v,max)=>clean(v,max).replace(/\s+/gu,' ')
const choice=(v,values)=>{check(values.includes(v));return v}
function photo(id,owner,kind){
 check(id===''||typeof id==='string'&&sql('SELECT 1 FROM profile_images WHERE id=? AND owner=? AND kind=?').get(id,owner,kind),'عکس در دسترس نیست. دوباره انتخاب کن.')
 return id
}
function save(name,d,room){
 check(d&&typeof d==='object')
 const display=oneLine(d.display,40)
 check(display&&/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(display),'نام نمایشی را بنویس.')
 const solid=d.solid??d.theme,ink=d.ink??defaults.ink,ink2=d.ink2??defaults.ink2
 check([d.theme,d.accent,solid,ink,ink2].every(x=>typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x)))
 const data={display,bio:clean(d.bio,300),pronouns:oneLine(d.pronouns,32),theme:d.theme,accent:d.accent,
  frame:choice(d.frame,['none','orbit','cat','heart','crown','bloom']),
  solid,ink,ink2,font:choice(d.font,styles),
  weight:choice(d.weight??defaults.weight,['500','600','700','800']),
  size:choice(d.size??defaults.size,['small','medium','large']),
  angle:choice(d.angle??defaults.angle,['90','110','180','270']),
  avatar:photo(d.avatar,name,'avatar'),banner:photo(d.banner,name,'banner')}
 if(room){
  check(local.get(name,room)||sql('SELECT count(*) n FROM room_profiles WHERE name=?').get(name).n<12,'حداکثر ۱۲ پروفایل اتاق می‌توانی بسازی.')
  sql('INSERT OR REPLACE INTO room_profiles VALUES(?,?,?)').run(name,room,JSON.stringify(data))
  return
 }
 const handle=normalize(d.handle)
 check(/^[\p{L}\p{N}_-]{3,24}$/u.test(handle),'آیدی باید ۳ تا ۲۴ حرف، عدد، خط تیره یا زیرخط باشد.')
 check(!sql('SELECT 1 FROM profiles WHERE (handle=? OR name=?) AND name<>?').get(handle,handle,name),'این آیدی قبلاً گرفته شده است.')
 data.presence=choice(d.presence,['online','idle','dnd','invisible'])
 data.status=oneLine(d.status,90)
 const previous=read(name)
 const minutes=choice(d.minutes,[-1,0,30,60,240,1440,10080])
 data.until=!data.status?0:minutes===-1?previous.until:minutes?Date.now()+minutes*60000:0
 check(Array.isArray(d.tags)&&d.tags.length<=6&&Array.isArray(d.links)&&d.links.length<=3)
 data.tags=[...new Set(d.tags.map(t=>oneLine(t,24)).filter(Boolean))]
 data.links=d.links.map(link=>{
  const url=URL.parse(clean(link,240))
  check(url?.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=240,'لینک باید با https:// شروع شود.')
  return url.href
 })
 sql('UPDATE profiles SET handle=?,data=? WHERE name=?').run(handle,JSON.stringify(data),name)
}
function mutual(a,b){
 return sql(`WITH friendsOf(name,who) AS (SELECT a,b FROM friends WHERE accepted=1 UNION ALL SELECT b,a FROM friends WHERE accepted=1)
 SELECT name FROM friendsOf JOIN users USING(name) WHERE who IN (?,?) AND disabled=0 AND (rights & 32)!=0 GROUP BY name HAVING count(*)=2 LIMIT 30`).all(a,b).map(u=>summary(u.name))
}
function prune(owner){
 const keep=new Set()
 for(const row of sql('SELECT data FROM profiles WHERE name=? UNION ALL SELECT data FROM room_profiles WHERE name=?').all(owner,owner)){
  const p=JSON.parse(row.data);keep.add(p.avatar);keep.add(p.banner)
 }
 for(const kind of ['avatar','banner']){
  const rows=sql('SELECT id FROM profile_images WHERE owner=? AND kind=? ORDER BY created DESC').all(owner,kind)
  for(const row of rows.slice(3))if(!keep.has(row.id))sql('DELETE FROM profile_images WHERE id=?').run(row.id)
 }
}
const emit=(s,m)=>{if(s.readyState===1)s.send(JSON.stringify(m))}
function handle(s,m,all,refresh){
 try{
  const scope=m.scope||''
  check(!scope||s.space?.permanent&&!s.space.private&&s.space.id===scope,'برای این تغییر باید در اتاق دائمی باشی.')
  const write=['saveProfile','resetRoomProfile'].includes(m.type)
  const name=write?s.name:typeof m.handle==='string'?resolve(m.handle):m.name
  check(typeof name==='string'&&name.length<=64&&read(name),'کاربری با این آیدی پیدا نشد.')
  const mine=name===s.name
  if(m.type==='profileNote'){
   check(!mine)
   const body=clean(m.note,256)
   if(body)sql('INSERT OR REPLACE INTO profile_notes VALUES(?,?,?)').run(s.name,name,body)
   else sql('DELETE FROM profile_notes WHERE owner=? AND target=?').run(s.name,name)
   return emit(s,{type:'noteSaved'})
  }
  if(write){
   if(m.type==='resetRoomProfile'){
    check(scope);sql('DELETE FROM room_profiles WHERE name=? AND room=?').run(name,scope)
   }else save(name,m.data,scope)
   prune(name)
  }
  const p=read(name,scope)
  if(mine)p.recent=sql('SELECT id,kind FROM profile_images WHERE owner=? ORDER BY created DESC').all(name)
  else{
   const online=[...all].some(x=>x.name===name)
   if(!online||p.presence==='invisible')p.presence='offline'
   p.mutual=s.rights&32&&p.canFriend?mutual(name,s.name):[]
   p.note=sql('SELECT body FROM profile_notes WHERE owner=? AND target=?').get(s.name,name)?.body||''
  }
  emit(s,{type:'profileData',p,scope,saved:write,edit:m.type==='getProfile'&&mine&&!!m.edit})
  if(write){
   for(const user of all){
    if(scope&&user.space?.id!==scope)continue
    if(user.known?.has(name)||user.localKnown?.has(name)){
     const active=user.space?.permanent&&!user.space.private?user.space.id:''
     emit(user,{type:'profileChanged',person:summary(name),card:user.dm===name&&!user.space?cardDetails(name):undefined,local:active?summary(name,active):null})
    }
   }
   refresh(all,s.name)
  }
 }catch(e){emit(s,{type:'profileError',text:/[آ-ی]/.test(e.message)?e.message:'ذخیره انجام نشد. ورودی‌ها را بررسی کن.'})}
}
module.exports={cardDetails,include,read,resolve,handle,prune,summary}
