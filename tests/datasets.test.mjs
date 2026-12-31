import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import worker from '../worker/index.mjs'

const origin='https://tokens4humanity.com'
const endpoint='/api/datasets/3dair'
const repo='https://huggingface.co/api/datasets/tokens4humanity/3DAir'
const access=repo+'/user-access-request/'
const submission={selected:1,terms:true,username:'test-planes',purpose:'Check the A320 landing gear.'}
const cookie=r=>r.headers.get('set-cookie').split(';')[0]
const history={contributors:[{id:7,login:'renamed',history:{count:3,projects:['geowatch']},repo:'geowatch',pr:10}]}
function fixture(t){
  const db=new DatabaseSync(':memory:')
  const migrations=new URL('../migrations/',import.meta.url)
  for(const name of readdirSync(migrations).filter(s=>s.endsWith('.sql')).sort())db.exec(readFileSync(new URL(name,migrations),'utf8'))
  db.prepare('UPDATE homepage SET snapshot=? WHERE id=1').run(JSON.stringify(history))
  const env={JOIN_KEY:Buffer.alloc(32,1).toString('base64url'),JOIN_CLIENT_ID:'test',JOIN_CLIENT_SECRET:'fixture',
    HF_3DAIR_GATE_TOKEN:'gate-fixture',DATASET_REVIEWER_ID:'13',DB:{prepare(sql){
      const stmt=db.prepare(sql)
      let params=[]
      return {bind(...values){params=values;return this},first:()=>stmt.get(...params),run:()=>({meta:stmt.run(...params)}),
        all:()=>({results:stmt.all(...params)})}
    }}}
  const hub={calls:[],accepted:[],mode:'ok',private:true,gated:'manual'}
  let user={}
  const saved=globalThis.fetch
  t.after(()=>{globalThis.fetch=saved;db.close()})
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.redirect,'manual')
    if(url.startsWith(repo)){
      hub.calls.push([url,options.body])
      assert.equal(options.headers.Authorization,'Bearer gate-fixture')
      if(url===repo)return Response.json({id:'tokens4humanity/3DAir',private:hub.private,gated:hub.gated})
      if(url===access+'pending')return Response.json([{user:{email:'other-private@example.org'}}])
      if(url===access+'accepted')return Response.json(hub.accepted)
      assert.equal(url,access+'grant')
      assert.equal(options.method,'POST')
      if(hub.mode==='timeout')throw Error('timeout')
      if(hub.mode==='redirect')return Response.redirect('https://outside.invalid/',307)
      if(hub.mode==='rejected')return Response.json({message:'private detail'},{status:400})
      hub.accepted.push({status:'accepted',user:{user:JSON.parse(options.body).user}})
      return Response.json({ok:true})
    }
    if(url.endsWith('/access_token')){
      assert.ok(options.body.get('code_verifier'))
      assert.equal(options.body.get('redirect_uri'),origin+'/api/join/callback')
      return Response.json({access_token:'temporary'})
    }
    assert.equal(options.headers.Authorization,'Bearer temporary')
    if(url.endsWith('/user'))return Response.json({id:user.id,login:user.login,type:'User'})
    return Response.json(user.noemail?[]:[
      {email:'private-'+user.id+'@example.org',verified:true},
      {email:'primary@example.org',verified:true,primary:true},
      {email:'ignore@example.org',verified:false},
      {email:'hidden@users.noreply.github.com',verified:true}
    ])
  }
  function call({path=endpoint,auth='',method='GET',body,site=origin,type='application/json'}={}){
    return worker.fetch(new Request(origin+path,{method,headers:{cookie:auth,origin:site,'content-type':type},
      body:typeof body==='string'?body:JSON.stringify(body)}),env)
  }
  async function login(id,extra={}){
    user={id,login:'pilot'+id,...extra}
    const start=await call({path:'/api/join/start?return=datasets'})
    const target=new URL(start.headers.get('location'))
    assert.equal(target.hostname,'github.com')
    assert.equal(target.searchParams.get('code_challenge_method'),'S256')
    const cb=await call({path:'/api/join/callback?code=x&state='+target.searchParams.get('state'),auth:cookie(start)})
    assert.equal(cb.headers.get('location'),'/datasets')
    const auth=cookie(cb)
    const result=await call({auth})
    assert.equal(result.headers.get('cache-control'),'private, no-store')
    const details=await result.json()
    const formKey=details.formKey
    return {auth,details,send:(fields={},over={})=>call({auth,method:'POST',body:{formKey,...fields},...over}),
      review:(action='list',fields={})=>call({auth,path:endpoint+'/review',method:'POST',body:{formKey,action,...fields}})}
  }
  return {login,call,env,db,hub,rows:()=>db.prepare('SELECT * FROM dataset_requests').all()}
}

test('return path is fixed in OAuth state, including denied sign-in',async t=>{
  const {call}=fixture(t)
  for(const [where,expected] of [['datasets','/datasets'],['https://example.net','/join']]){
    const start=await call({path:'/api/join/start?return='+where})
    const cb=await call({path:'/api/join/callback?error=denied&return=other',auth:cookie(start)})
    assert.equal(cb.headers.get('location'),expected+'?error=signin')
    assert.equal(cookie(cb),'__Host-community=')
  }
  assert.deepEqual(await (await call()).json(),{signedIn:false})
  assert.equal((await call({path:endpoint+'/review'})).status,405)
  assert.equal((await call({path:endpoint+'?user=7'})).status,404)
  assert.equal((await call({path:'/api/datasets/anything'})).status,404)
  assert.equal((await call({method:'POST',body:submission})).status,401)
})

test('verified contact and numeric GitHub history are private, separate from community membership',async t=>{
  const {call,login,db,rows,hub}=fixture(t)
  const applicant=await login(7)
  assert.equal(applicant.details.contributed,true)
  assert.deepEqual(applicant.details.emails,['primary@example.org','private-7@example.org'])
  const result=await applicant.send({...submission,email:'fake',github_id:13,status:'approved',contributed:false})
  assert.equal(result.status,201)
  const reply=await result.json()
  assert.equal(reply.status,'pending')
  assert.deepEqual(reply.emails,[])
  assert.equal(rows()[0].email,'private-7@example.org')
  assert.equal(rows()[0].github_id,7)
  assert.equal(rows()[0].contributed,1)
  assert.equal(rows()[0].terms_version,'3dair-blender-1.0')
  assert.equal(db.prepare('SELECT count(*) n FROM community_members').get().n,0)
  assert.equal(db.prepare('SELECT merged_prs FROM dataset_review').get().merged_prs,3)
  assert.doesNotMatch(await (await call({path:'/api/contributors'})).text(),/private-7|test-planes|A320|example.org/)
  const other=await login(8,{login:'renamed'})
  assert.equal(other.details.contributed,false)
  assert.equal(other.details.status,null)
  assert.equal((await other.send({...submission,contributed:true})).status,201)
  assert.equal(rows()[1].contributed,0)
  await other.send({},{method:'DELETE'})
  assert.equal(rows().length,1)
  assert.equal((await login(7)).details.status,'pending')
  await applicant.send({...submission,username:'substituted'})
  assert.equal(rows()[0].hf_username,'test-planes')
  await applicant.send({},{method:'DELETE'})
  assert.deepEqual(rows(),[])
  assert.deepEqual(hub.calls,[])
})

test('rejects forgery, old sessions, invalid emails, oversized or malformed applications',async t=>{
  const {login,rows}=fixture(t)
  const a=await login(7),b=await login(8),none=await login(9,{noemail:true})
  assert.equal((await none.send(submission)).status,400)
  for(const fields of [{terms:false},{username:'test/example'},{username:'a@b.c'},{username:'--invalid'},
    {purpose:' '},{purpose:'x'.repeat(401)},{selected:-1},{selected:'0'},{selected:2}]){
    assert.equal((await a.send({...submission,...fields})).status,400)
  }
  for(const overrides of [{site:'https://example.net'},{type:'text/plain'},{auth:b.auth}]){
    assert.equal((await a.send(submission,overrides)).status,403)
  }
  assert.equal((await a.send(submission,{auth:a.auth+'x'})).status,401)
  assert.equal((await a.send({...submission,bloat:'x'.repeat(4096)})).status,400)
  assert.equal((await a.send({},{body:'{'})).status,400)
  assert.deepEqual(rows(),[])
})

test('only the configured owner can see requests or authorize the fixed gated dataset account',async t=>{
  const {login,rows,hub,env}=fixture(t)
  const a=await login(7,{login:'pilot13'}),reviewer=await login(13)
  assert.equal(a.details.reviewer,false)
  assert.equal(reviewer.details.reviewer,true)
  await a.send(submission)
  const id=rows()[0].request_id
  assert.equal((await a.review()).status,403)
  assert.equal((await a.review('grant',{id})).status,403)
  assert.equal((await reviewer.send({action:'grant',id},{path:endpoint+'/review',site:'https://outside.invalid'})).status,403)
  assert.equal(hub.calls.length,0)
  const list=await (await reviewer.review()).json()
  assert.equal(list.connected,true)
  assert.equal(list.requests[0].merged_prs,3)
  assert.doesNotMatch(JSON.stringify(list),/other-private|gate-fixture/)
  const responses=await Promise.all([reviewer.review('grant',{id,username:'forged',repo:'other'}),reviewer.review('grant',{id})])
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
  assert.deepEqual(hub.calls.filter(([url])=>url.endsWith('grant')),[[access+'grant','{"user":"test-planes"}']])
  assert.equal(rows()[0].status,'approved')
  await a.send({},{method:'DELETE'})
  assert.equal(rows()[0].status,'approved')
  assert.equal((await (await reviewer.review()).json()).requests.length,0)
  assert.equal((await login(7)).details.status,'approved')
  delete env.DATASET_REVIEWER_ID
  assert.equal((await reviewer.review()).status,403)
})

test('withdrawal, decline and changed gate settings never cause a grant',async t=>{
  const {login,rows,env,hub}=fixture(t)
  const a=await login(7),reviewer=await login(13)
  await a.send(submission)
  const id=rows()[0].request_id
  await a.send({},{method:'DELETE'})
  await a.send(submission)
  assert.equal((await reviewer.review('grant',{id})).status,409)
  const current=rows()[0].request_id
  for(const [privateRepo,gated] of [[false,'manual'],[true,'auto']]){
    hub.private=privateRepo;hub.gated=gated
    assert.equal((await reviewer.review('grant',{id:current})).status,503)
  }
  delete env.HF_3DAIR_GATE_TOKEN
  assert.equal((await reviewer.review('grant',{id:current})).status,503)
  assert.deepEqual(await (await reviewer.review('decline',{id:current})).json(),{status:'declined'})
  assert.equal(rows()[0].status,'declined')
  assert.equal(hub.calls.some(([url])=>url.endsWith('grant')),false)
})

test('a failed Hub request cannot report success and a timeout can be reconciled without a duplicate grant',async t=>{
  const {login,rows,db,hub}=fixture(t)
  const a=await login(7),reviewer=await login(13)
  await a.send(submission)
  const id=rows()[0].request_id
  for(const mode of ['redirect','rejected']){
    hub.mode=mode
    const response=await reviewer.review('grant',{id})
    assert.equal(response.status,422)
    assert.doesNotMatch(await response.text(),/private detail|gate-fixture/)
    assert.equal(rows()[0].status,'pending')
  }
  hub.mode='timeout'
  assert.equal((await reviewer.review('grant',{id})).status,502)
  assert.equal(rows()[0].status,'granting')
  assert.equal((await reviewer.review('check',{id})).status,409)
  db.exec("UPDATE dataset_requests SET reviewed_at=datetime('now','-1 minute')")
  hub.accepted=[{user:{user:submission.username},status:'accepted'}]
  assert.equal((await reviewer.review('check',{id})).status,200)
  assert.equal(rows()[0].status,'approved')
  assert.equal(hub.calls.filter(([url])=>url.endsWith('grant')).length,3)
})
