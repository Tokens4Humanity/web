import {join,visible,json} from './join.mjs'
import {datasets} from './datasets.mjs'
import {incoming,applyCredit} from './github.mjs'
import {build} from './collect.mjs'

const state = db => db.prepare('SELECT checked_at, snapshot FROM homepage WHERE id=1').first()

function valid(data) {
  return Number.isFinite(Date.parse(data?.startedAt)) &&
    Array.isArray(data.hidden) && data.hidden.every(Number.isSafeInteger) &&
    Array.isArray(data.projects) && data.projects.length > 0 &&
    data.projects.every(n => typeof n === 'string' && /^[a-z0-9._-]+$/i.test(n)) &&
    Array.isArray(data.people) && data.people.every(p =>
      Number.isSafeInteger(p?.id) && p.id > 0 && /^[a-z0-9-]{1,39}$/i.test(p.login) &&
      Number.isSafeInteger(p.prId) && Number.isSafeInteger(p.pr) && p.pr > 0 &&
      /^[a-f0-9]{40}$/.test(p.sha) && data.projects.includes(p.repo) &&
      typeof p.subject === 'string' && p.subject.length <= 240 &&
      typeof p.name === 'string' && Number.isFinite(Date.parse(p.date)))
}

async function authorized(request, env) {
  const header = request.headers.get('authorization')
  if (!env.CONTRIBUTOR_SYNC_KEY || !header) return false
  const encode = s => new TextEncoder().encode(s)
  const expected = encode('Bearer ' + env.CONTRIBUTOR_SYNC_KEY)
  const received = encode(header)
  return expected.length === received.length && crypto.subtle.timingSafeEqual(expected,received)
}

// Only write over the exact snapshot read before processing. A burst of
// simultaneous merges must not lose credits or undo an opt-out.
async function save(db,current,next,updated) {
  const result = await db.prepare(
    'UPDATE homepage SET checked_at=?, snapshot=?, last_error=NULL WHERE id=1 AND checked_at IS ? AND snapshot IS ?'
  ).bind(updated,JSON.stringify(next),current.checked_at,current.snapshot).run()
  return result.meta.changes === 1
}

async function receive(request,env,repoId) {
  const secret = repoId ? env['CONTRIBUTOR_WEBHOOK_SECRET_'+repoId] : env.CONTRIBUTOR_WEBHOOK_SECRET
  const item = await incoming(request,secret,repoId)
  if (item instanceof Response) return item
  if (!item) return new Response(null,{status:204})
  for (let attempt=0;attempt<8;attempt++) {
    const current = await state(env.DB)
    const snapshot = JSON.parse(current.snapshot || '{}')
    if (!snapshot.hidden) return new Response(null,{status:503})
    if (!await applyCredit(snapshot,item,env.DB)) return Response.json({changed:false})
    if (await save(env.DB,current,snapshot,new Date().toISOString())) return Response.json({changed:true})
  }
  return new Response(null,{status:503})
}

export async function publish(data, env) {
  const db = env.DB
  const current = await state(db)
  if (Date.parse(current.checked_at) > Date.parse(data.startedAt)) return {skipped:'Newer delivery'}
  const previous = JSON.parse(current.snapshot || '{}').contributors
  const preferences = (await db.prepare('SELECT * FROM credit_preferences').all()).results
  const summaries = (await db.prepare('SELECT * FROM summaries').all()).results
  const next = await build({data,previous,preferences,summaries,ai:env.AI})
  const updated = new Date().toISOString()
  next.hidden = data.hidden
  if (!await save(db,current,next,updated)) return {skipped:'Concurrent delivery'}
  return {updated,count:next.contributors.length, generated:next.contributors.filter(p=>p.kind==='generated').length}
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path === '/api/datasets' || path.startsWith('/api/datasets/')) {
      try { return await datasets(request,env) }
      catch { return json({error:'Dataset access is temporarily unavailable.'},503) }
    }
    if (path === '/api/join' || path.startsWith('/api/join/')) {
      try { return await join(request,env) }
      catch { return Response.json({error:'Please try again.'},{status:503,headers:{'Cache-Control':'no-store'}}) }
    }
    const hook = path.match(/^\/api\/contributors\/github(?:\/([1-9]\d{0,15}))?$/)
    if (hook) return receive(request,env,hook[1])
    if (path === '/api/contributors/sync') {
      if (request.method !== 'POST' || !(await authorized(request,env)))
        return new Response(null,{status:403})
      const data = await request.json().catch(()=>null)
      if (!valid(data)) return new Response(null,{status:400})
      return Response.json(await publish(data,env))
    }
    if (path !== '/api/contributors') return env.ASSETS.fetch(request)
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405})
    const row = await state(env.DB)
    const data = JSON.parse(row.snapshot || '{}')
    const credits = await visible(env.DB,data.contributors || [])
    return Response.json({updated:row.checked_at, ...credits},{
      status:row.snapshot?200:503,
      headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}
    })
  }
}
