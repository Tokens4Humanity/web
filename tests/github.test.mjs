import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import worker, {publish} from '../worker/index.mjs'

const url = 'https://example.org/api/contributors'
const secret = 'test-secret'
function fixture() {
  const row = {checked_at:null,snapshot:JSON.stringify({contributors:[],hidden:[99],projects:['one']})}
  const DB = {prepare(sql) {
    return {
      bind(...args) { this.args=args; return this },
      async all() { assert.match(sql,/FROM community_members/); return {results:[1,2,3,4,8,99].map(github_id=>({github_id,spotlight:1}))} },
      async first() {
        if (sql.includes('FROM homepage')) return {...row}
        if (sql.includes('credit_preferences') && this.args[0]===8) return {github_id:8,hidden:1}
        return null
      },
      async run() {
        const [updated,snapshot,stamp,old]=this.args
        if (stamp!==row.checked_at || old!==row.snapshot) return {meta:{changes:0}}
        Object.assign(row,{snapshot,checked_at:updated})
        return {meta:{changes:1}}
      }
    }
  }}
  const env={DB,CONTRIBUTOR_WEBHOOK_SECRET:secret}
  const get=async()=>(await worker.fetch(new Request(url),env)).json()
  async function send(id,number,opts={}) {
    const repository={name:'one',owner:{id:372746998},id:11,private:false,fork:false,...opts.repo}
    const pr={id:number,number,title:'feat: add daily charts',body:'',merged:true,
      merged_at:new Date((opts.time||number)*1000).toISOString(),
      merge_commit_sha:String(number).padStart(40,'0'),base:{ref:'main',repo:repository},
      user:{id,login:'person'+id,type:'User'},...opts.pr}
    const body=JSON.stringify({repository,pull_request:pr,action:opts.action||'closed'})
    const signature=createHmac('sha256',opts.key||secret).update(body).digest('hex')
    const headers={'X-Hub-Signature-256':'sha256='+signature,'X-GitHub-Event':opts.event||'pull_request'}
    return worker.fetch(new Request(url+'/github'+(opts.path||''),{method:'POST',body,headers}),env)
  }
  return {get,send,env}
}

test('signature required, ping accepted, only eligible public merges change the feed',async()=>{
  const {send,get}=fixture()
  assert.equal((await send(1,1,{key:'invalid'})).status,403)
  for(const opts of [{event:'ping'},{repo:{private:true}},{repo:{fork:true}},{repo:{name:'web'}},
    {repo:{owner:{id:1}}},{pr:{merged:false}},{pr:{base:{repo:{id:11},ref:'other'}}},
    {action:'opened'},{pr:{user:{type:'Bot'}}}]) assert.equal((await send(1,1,opts)).status,204)
  assert.deepEqual((await get()).contributors,[])
})
test('concurrent merges, retries, stable tie breaks and cross-project updates',async()=>{
  const {send,get,env}=fixture()
  await Promise.all([send(1,3),send(2,2),send(3,5),send(4,4),send(1,6,{time:3,repo:{name:'two'}})])
  const current=await get()
  assert.deepEqual(current.contributors.map(c=>c.pr),[5,4,6,2])
  assert.equal(current.contributors[2].repo,'two')
  assert.equal(current.contributors[0].summary,'Added daily charts.')
  assert.deepEqual(await (await send(1,3)).json(),{changed:false})
  assert.deepEqual(await (await send(2,2)).json(),{changed:false})
  assert.ok((await publish({startedAt:new Date(1).toISOString()},env)).skipped)
  assert.deepEqual(await get(),current)
})
test('an opt-out on an older PR hides later work across projects without leaking IDs',async()=>{
  const {send,get}=fixture()
  await send(2,4)
  await send(2,1,{action:'edited',pr:{body:'- [X] Keep me off the Tokens4Humanity homepage.'}})
  await send(2,5,{repo:{name:'two'}})
  await send(99,6)
  await send(8,7)
  const data=await get()
  assert.deepEqual(data.contributors,[])
  assert.deepEqual(data.avatars,[])
  assert.equal(data.hidden,undefined)
})

test('a project webhook can only submit merges for its own repository',async()=>{
  const {send,get,env}=fixture()
  const key='project-test-secret'
  env.CONTRIBUTOR_WEBHOOK_SECRET_1511611238=key
  const opts={key,path:'/1511611238',repo:{name:'babel',id:1511611238}}
  assert.equal((await send(3,1,{...opts,key:secret})).status,403)
  assert.equal((await send(3,1,{...opts,repo:{id:42}})).status,403)
  assert.equal((await send(3,1,{...opts,path:'/42'})).status,403)
  assert.deepEqual((await get()).contributors,[])
  assert.equal((await send(3,1,opts)).status,200)
  assert.deepEqual((await get()).contributors,[])
  for(const id of [1,2,4]) await send(id,id+4)
  assert.equal((await get()).contributors.find(c=>c.id===3).repo,'babel')
})

test('delayed and repeated deliveries count once across projects without replacing the newest PR',async()=>{
  const {send,get}=fixture()
  for (const id of [2,3,4]) await send(id,id)
  const now = Math.floor(Date.now()/1000)-10
  await send(1,10,{time:now})
  for (const number of [5,6,7,8,9,11,12,13,14]) {
    const opts={time:now-number,repo:{name:'two'}}
    assert.deepEqual(await (await send(1,number,opts)).json(),{changed:true})
    assert.deepEqual(await (await send(1,number,opts)).json(),{changed:false})
  }
  const {contributors}=await get()
  assert.equal(contributors.length,4)
  assert.equal(contributors[0].merged,10)
  assert.equal(contributors[0].pinned,true)
  assert.equal(contributors[0].pr,10)
  assert.equal(contributors[0].repo,'one')
  assert.equal(contributors[0].history,undefined)
  await send(1,13,{action:'edited',pr:{body:'- [X] Keep me off the Tokens4Humanity homepage.'}})
  assert.deepEqual((await get()).contributors,[])
})
