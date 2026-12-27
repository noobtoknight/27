const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
process.env.LOCALAPPDATA=process.env.QA_27_DIR=fs.mkdtempSync(path.join(os.tmpdir(),'QA-27-roles-'))
const {db}=require('./accounts.cjs')
const test={name:'tester',gid:'group'},all=[test]
let denied=false,state
const groups=require('./channels.cjs')({
 live:new Map(),identities:()=>[],deny(){denied=true},
 send(s,type,data){if(type==='groupState')state=data}
})
db.exec(`
 INSERT INTO users(name) VALUES('tester'),('owner'),('mod'),('regular'),('peer');
 INSERT INTO channels VALUES('group','Test','123456789ABC');
 INSERT INTO topics VALUES('chat','group','general');
 INSERT INTO channel_members VALUES('group','tester','member'),('group','owner','owner'),
  ('group','mod','mod'),('group','regular','member'),('group','peer','member');
 INSERT INTO channel_roles VALUES('group','role','Host','#aabbcc',0);
 INSERT INTO channel_grants VALUES('group','tester','role'),('group','peer','role');
`)
function allowed(type,data={}){
 denied=false
 groups.handle(test,{gid:'group',type,...data},all)
 return !denied
}
for(let flags=0;flags<32;flags++){
 db.prepare('UPDATE channel_roles SET flags=?').run(flags)
 groups.update(test.gid,all)
 assert.equal(!!state.code,!!(flags&1))
 assert.equal(allowed('groupRenameText',{id:'chat',title:'chat'+flags}),!!(flags&2))
 test.space={owner:'owner',gid:'group'}
 assert.equal(groups.moderate(test,{name:'regular'}),!!(flags&4))
 for(const name of ['owner','mod','peer']){
  assert.equal(groups.moderate(test,{name}),false)
  assert.equal(allowed('groupKick',{name}),false)
 }
 test.space=null
 assert.equal(allowed('groupKick',{name:'regular'}),!!(flags&8))
 if(flags&8)db.exec("INSERT INTO channel_members VALUES('group','regular','member')")
 assert.equal(allowed('groupSettings',{title:'Team',description:'About',accent:'#5865db',mark:'27'}),!!(flags&16))
 assert.equal(allowed('groupRole',{name:'tester',role:'mod'}),false)
 assert.equal(allowed('groupDeleteRole',{id:'role'}),false)
 assert.equal(allowed('groupRotate'),false)
 assert.equal(allowed('groupDelete',{confirm:'group'}),false)
}
test.name='mod'
assert.equal(allowed('groupRole',{name:'regular',role:'mod'}),false)
assert.equal(allowed('groupRole',{name:'regular',role:'role'}),true)
assert.equal(allowed('groupRole',{name:'owner',role:'member'}),false)
assert.equal(allowed('groupDeleteRole',{id:'role'}),true)
assert.equal(db.prepare('SELECT count(*) n FROM channel_grants').get().n,0)
db.close()
console.log('All 32 role combinations, protected members, moderator boundaries and role deletion OK')
