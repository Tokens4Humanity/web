import test from 'node:test'
import assert from 'node:assert/strict'
import {collect, build, summarize} from '../worker/collect.mjs'
import worker from '../worker/index.mjs'

const user = id => ({id,login:'person'+id,type:'User'})
const change = (n,author,message='feat: add daily charts (#2)') => ({
  sha:String(n).padStart(40,'0'), author, parents:[{}],
  commit:{committer:{date:new Date(n*1000).toISOString()},message}
})
test('public main, multi-page history, co-authors and newest commit across projects',async()=>{
  const data = await collect(async path=>{
    if(path.startsWith('/orgs/')) return [{name:'web'},{name:'private',private:true},{name:'one'},{name:'two'}]
    if(path.includes('/pulls?')) return [{user:user(3),merged_at:'today',body:'- [X] Keep me off the Tokens4Humanity homepage.'}]
    if(path.startsWith('/users/')) return user(6)
    assert.match(path,/\/(one|two)\/commits\?sha=main/)
    if(path.includes('/two/')) return [change(300,user(2),'Update data\n\nCo-authored-by: Pat <6+person6@users.noreply.github.com>')]
    if(path.endsWith('page=2')) return [change(2,user(4)),change(1,null)]
    return [change(500,user(18040410)),change(400,{...user(1),type:'Bot'}),change(5,user(3)),
      {...change(700,user(5)),parents:[{},{}]},...Array.from({length:96},(_,n)=>change(n,user(2)))]
  })
  assert.deepEqual(data.people.map(p=>p.id),[2,6,4])
  assert.equal(data.people[0].repo,'two')
  assert.deepEqual(data.projects,['one','two'])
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
test('linked coauthors receive credit once and assistant identities stay out',async()=>{
  const read=async p=>p.startsWith('/orgs/')?[{name:'example'}]:p.includes('/pulls?')?[]:
    [change(10,user(1),'Fix the chart\n\nCo-authored-by: Contributor')]
  const data=await collect(read,async()=>[user(1),user(2),{...user(3),login:'claude'},null])
  assert.deepEqual(data.people.map(p=>p.id),[1,2])
})
