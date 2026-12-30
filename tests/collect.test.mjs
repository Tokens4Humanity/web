import test from 'node:test'
import assert from 'node:assert/strict'
import {collect, build, summarize} from '../worker/collect.mjs'
import worker from '../worker/index.mjs'

const user = id => ({id,login:'person'+id,type:'User'})
const pr = (n,author,time=n) => ({
  id:n, number:n, user:author, title:'Add daily charts '+n,
  merge_commit_sha:String(n).padStart(40,'0'), merged_at:new Date(time*1000).toISOString()
})
test('latest accepted PR per author across pages and projects, ordered by merge time',async()=>{
  const data = await collect(async path=>{
    if(path.startsWith('/orgs/')) return [{name:'web'},{name:'private',private:true},{name:'fork',fork:true},{name:'one'},{name:'two'}]
    assert.match(path,/\/(one|two)\/pulls\?state=closed&base=main&/)
    if(path.includes('/two/')) return [pr(201,user(2),150),pr(202,user(3)),pr(203,user(4),1)]
    if(path.endsWith('page=2')) return [pr(1,user(4),151),{...pr(2,user(3)),body:'- [X] Keep me off the Tokens4Humanity homepage.'}]
    return [pr(500,user(18040410)),pr(400,{...user(1),type:'Bot'}),pr(300,null),
      {...pr(700,user(5)),merged_at:null},...Array.from({length:96},(_,n)=>pr(n+3,user(2)))]
  })
  assert.deepEqual(data.people.map(p=>[p.id,p.repo,p.pr,p.subject]),[[4,'one',1,'Add daily charts 1'],[2,'two',201,'Add daily charts 201']])
  assert.deepEqual(data.projects,['one','two'])
  const {merges,...stats} = data.people[1].history
  assert.equal(Object.keys(merges).length,97)
  assert.equal(merges[201],150000)
  assert.deepEqual(stats,{first:new Date(3000).toISOString(),count:97,projects:['one','two']})
})
test('failed or incomplete scans never produce an empty replacement',async()=>{
  await assert.rejects(collect(async()=>[]))
  await assert.rejects(collect(async p=>{ if(p.startsWith('/orgs/'))return [{name:'one'}];throw Error('offline') }))
})
test('editorial overrides, contributor preferences, reuse by SHA and no raw subjects',async()=>{
  const people=[1,2,3,4].map(id=>({id,sha:'a'+id,login:'user'+id,subject:'feat: add charts (#2)'}))
  const result=await build({data:{people,projects:['one']},preferences:[{github_id:1,hidden:1}],
    previous:[{id:2,sha:'a2',kind:'generated',summary:'Saved.'}],summaries:[{sha:'a3',sentence:'Edited.'}]})
  assert.deepEqual(result.contributors.map(c=>c.summary),['Saved.','Edited.','Added charts.'])
  assert.ok(!JSON.stringify(result).includes('subject'))
})
test('reject markup in model output, simplify if offline, and use valid new summaries',async()=>{
  const item={subject:'fix: update docs (#3)'}
  for(const ai of [{run:async()=>({response:'<script>'})},{run:async()=>{throw Error()}}])
    assert.equal((await summarize(ai,item)).summary,'Updated documentation.')
  const ok=await summarize({run:async()=>({response:'Clarified how the map works.'})},item)
  assert.equal(ok.kind,'generated')
})
test('sync rejects unauthenticated writes',async()=>{
  const response=await worker.fetch(new Request('https://example.org/api/contributors/sync',{method:'POST'}),{})
  assert.equal(response.status,403)
})
test('equal merge times use a stable PR id, independent of discovery order', async()=>{
  for (const names of [['a','b'],['b','a']]) {
    const data=await collect(async path=>path.startsWith('/orgs/') ? names.map(name=>({name})) :
      path.includes('/a/') ? [pr(1,user(1),9)] : [pr(2,user(1),9),pr(3,user(2),9)])
    assert.deepEqual(data.people.map(p=>p.pr),[3,2])
  }
})

test('the fifth distinct merge starts one week of priority, independent of scan order and subsequent merges',async()=>{
  const {visible}=await import('../worker/join.mjs')
  const fifth = 5000, week = 7*86400000
  const domain=[1,2,3,4,5,6,7]
  const db={prepare:()=>({bind:()=>({all:async()=>({results:domain.map(github_id=>({github_id,spotlight:github_id===7?0:1}))})})})}
  const scan=await collect(async path=>{
    if(path.startsWith('/orgs/')) return [{name:'two'},{name:'one'}]
    if(path.includes('/one/')) return [1,2,3,4].map(n=>pr(n,user(1)))
    return [pr(6,user(1),86401),pr(5,user(1)),pr(5,user(1)),
      ...[2,3,4,5,6,7,8].map(n=>pr(n+10,user(n),90000+n))]
  })
  const at=t=>visible(db,scan.people,t)
  const active=await at(fifth+week-1)
  assert.deepEqual(active.contributors.map(p=>p.id),[1,6,5,4,3,2])
  assert.deepEqual(active.avatars,[{id:8,login:'person8'}])
  assert.equal(active.contributors[0].merged,6)
  assert.equal(active.contributors[0].pr,6)
  assert.equal(active.contributors[0].pinned,true)
  assert.equal((await at(fifth)).contributors[0].pinned,true)
  const expired=await at(fifth+week)
  assert.deepEqual(expired.contributors.map(p=>p.id),[6,5,4,3,2,1])
  assert.ok(expired.contributors.every(p=>!p.pinned))
})
