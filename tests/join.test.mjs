import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker from '../worker/index.mjs'

const origin='https://tokens4humanity.com'
const endpoint=origin+'/api/join'
const env={JOIN_CLIENT_SECRET:'fixture',JOIN_CLIENT_ID:'test',JOIN_KEY:Buffer.alloc(32,1).toString('base64url')}
const db=new DatabaseSync(':memory:')
db.exec(readFileSync(new URL('../migrations/0003_members.sql',import.meta.url),'utf8'))
db.exec('CREATE TABLE homepage(id INTEGER PRIMARY KEY,checked_at TEXT,snapshot TEXT)')
db.exec(readFileSync(new URL('../migrations/0004_directory.sql',import.meta.url),'utf8'))
db.exec(readFileSync(new URL('../migrations/0005_pr_projects.sql',import.meta.url),'utf8'))
const snapshot={hidden:[9],contributors:[{id:7,login:'alice',pr:4,prId:55,summary:'Helped',repo:'babel',email:'private',sha:'test',history:{count:3,projects:['babel']}},{id:8,login:'bob'}]}
db.prepare('INSERT INTO homepage VALUES(1,?,?)').run('now',JSON.stringify(snapshot))
env.DB={prepare(sql){
  const stmt=db.prepare(sql)
  let params=[]
  return {bind(...values){params=values;return this},first:()=>stmt.get(...params),run:()=>stmt.run(...params),all:()=>({results:stmt.all(...params)})}
}}
const fields={selected:0,subscribe:true,spotlight:true}
const api=(path='',cookie='',data,site=origin)=>worker.fetch(new Request(endpoint+path,{
  method:data?'POST':'GET',headers:{cookie,origin:site,'content-type':'application/json'},body:JSON.stringify(data)
}),env)
const credits=async()=> (await worker.fetch(new Request(origin+'/api/contributors'),env)).json()
const feed=async()=> (await credits()).contributors
const getCookie=r=>r.headers.get('set-cookie').split(';')[0]
test('GitHub sign-in, explicit membership, feed, preferences and unsubscribe',async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  globalThis.fetch=async (url,options)=>{
    assert.equal(options.redirect,'manual')
    if(url.endsWith('/access_token')){
      assert.ok(options.body.get('code_verifier'))
      return Response.json({access_token:'temporary'})
    }
    assert.equal(options.headers.Authorization,'Bearer temporary')
    assert.equal(options.redirect,'manual')
    if(url.endsWith('/user'))return Response.json({id:7,login:'alice',type:'User'})
    return Response.json([{email:'ignore@example.org',verified:false},{email:'alice@example.org',verified:true,primary:true}])
  }
  const start=await api('/start')
  const target=new URL(start.headers.get('location'))
  assert.equal(target.hostname,'github.com')
  assert.equal(target.searchParams.get('code_challenge_method'),'S256')
  assert.match(start.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/)
  const bad=await api('/callback?code=x&state=no',getCookie(start))
  assert.equal(bad.headers.get('location'),'/join?error=signin')
  const login=await api('/callback?code=x&state='+target.searchParams.get('state'),getCookie(start))
  const cookie=getCookie(login)
  assert.equal(login.headers.get('location'),'/join')
  const user=await (await api('',cookie)).json()
  assert.deepEqual(user.emails,['alice@example.org'])
  assert.equal(user.member,false)
  assert.deepEqual((await credits()).avatars,[{id:7,login:'alice'},{id:8,login:'bob'}])
  assert.ok(!('interests' in user))
  assert.deepEqual(await feed(),[])
  assert.equal((await api('',cookie+'x',fields)).status,401)
  assert.equal((await api('',cookie,fields,'https://other.invalid')).status,403)
  for(const data of [{subscribe:false},{selected:1},{spotlight:null}]){
    assert.equal((await api('',cookie,{...fields,...data})).status,400)
  }
  assert.equal((await api('',cookie,{...fields,spotlight:false})).status,200)
  assert.deepEqual(await feed(),[])
  assert.deepEqual((await credits()).avatars,[{id:8,login:'bob'}])
  assert.equal((await api('',cookie,{...fields,interests:['geowatch'],id:8,email:'forged@example.org'})).status,200)
  assert.deepEqual(await feed(),[])
  assert.deepEqual((await credits()).avatars,[{id:8,login:'bob'}])
  const row=db.prepare('SELECT * FROM community_members').get()
  assert.equal(row.email,'alice@example.org')
  assert.equal(row.github_id,7)
  assert.ok(!('interests' in row))
  assert.equal(row.consent_version,'research-v2')
  const directory=db.prepare('SELECT * FROM community_directory').get()
  assert.equal(directory.merged_prs,3)
  assert.deepEqual(JSON.parse(directory.projects),['babel'])
  assert.ok(!('interests' in directory))
  const remove='/unsubscribe?key='+row.unsubscribe_key
  await api(remove)
  assert.equal((await (await api('',cookie)).json()).member,true)
  assert.equal((await api(remove,'',{},'https://other.invalid')).status,403)
  const r=await worker.fetch(new Request(endpoint+remove,{method:'POST',body:new URLSearchParams({'List-Unsubscribe':'One-Click'})}),env)
  assert.equal(r.status,200)
  assert.deepEqual(await feed(),[])
  await api('',cookie,fields)
  const key=db.prepare('SELECT unsubscribe_key FROM community_members').get().unsubscribe_key
  assert.equal((await api('/leave',cookie,{})).status,400)
  assert.equal((await api('/unsubscribe',cookie,{})).status,400)
  assert.equal((await api('/unsubscribe','',{key},'https://other.invalid')).status,403)
  await api('/unsubscribe','',{key:row.unsubscribe_key})
  assert.equal((await (await api('',cookie)).json()).member,true)
  assert.equal((await api('/unsubscribe','',{key})).status,200)
  assert.deepEqual(await feed(),[])
  assert.equal(db.prepare('SELECT count(*) n FROM community_members').get().n,0)
})

test('GitHub redirect responses cannot create a session or forward credentials',async t=>{
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  const requests=[]
  globalThis.fetch=async (url,options)=>{
    requests.push(new Request(url,options))
    return Response.redirect('https://other.invalid/',307)
  }
  const start=await api('/start')
  const state=new URL(start.headers.get('location')).searchParams.get('state')
  const result=await api('/callback?code=x&state='+state,getCookie(start))
  assert.equal(requests.length,1)
  assert.equal(requests[0].url,'https://github.com/login/oauth/access_token')
  assert.equal(requests[0].redirect,'manual')
  assert.equal(result.headers.get('location'),'/join?error=signin')
  assert.equal(getCookie(result),'__Host-community=')
})

test('membership has no unsubscribe controls and newsletter confirmation stays out of search',()=>{
  const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
  assert.doesNotMatch(read('join.html')+read('join.js'),/unsubscribe|leave the community/i)
  assert.match(read('join.html'),/<span>Subscribe to email updates/)
  assert.match(read('unsubscribe.html'),/name="robots" content="noindex/)
})

test('spotlight follows the number of distinct eligible subscribers on every feed read',async t=>{
  db.exec('SAVEPOINT spotlight_test')
  t.after(()=>db.exec('ROLLBACK TO spotlight_test; RELEASE spotlight_test'))
  const people=[7,6,5,4,3,2,1].map(id=>({id,login:'person'+id,repo:'babel',pr:id,summary:'Work',history:{count:5},email:'private'}))
  db.prepare('UPDATE homepage SET snapshot=?').run(JSON.stringify({contributors:people}))
  const subscribe=db.prepare("INSERT INTO community_members (github_id,login,email,spotlight,consent_version,unsubscribe_key) VALUES (?,?,?,?,'research-v2',?)")
  // A subscriber without a merged PR and one who declined the spotlight do not count.
  for(const id of [9,2,3,4,5]) subscribe.run(id,'person'+id,id+'@example.org',id===2?0:1,'key'+id)
  assert.deepEqual(await feed(),[])
  assert.deepEqual((await credits()).avatars.map(p=>p.id),[7,6,1])
  subscribe.run(6,'person6','6@example.org',1,'key6')
  const four=await credits()
  assert.deepEqual(four.contributors.map(p=>p.id),[6,5,4,3])
  assert.deepEqual(four.contributors[0],{id:6,login:'person6',repo:'babel',pr:6,summary:'Work',merged:5,pinned:false})
  assert.deepEqual(four.avatars.map(p=>p.id),[7,1])
  subscribe.run(7,'person7','7@example.org',1,'key7')
  assert.deepEqual((await feed()).map(p=>p.id),[7,6,5,4,3])
  db.exec('UPDATE community_members SET spotlight=0 WHERE github_id=7')
  assert.equal((await feed()).length,4)
  db.exec('DELETE FROM community_members WHERE github_id=6')
  assert.deepEqual(await feed(),[])
  assert.deepEqual((await credits()).avatars.map(p=>p.id),[6,1])
})
