import {credit, latestFirst, build, addMerge} from './collect.mjs'

async function verify(body, signature, secret) {
  if (!secret || !/^sha256=[0-9a-f]{64}$/.test(signature)) return false
  const bytes = Uint8Array.from(signature.slice(7).match(/../g), pair=>parseInt(pair,16))
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['verify'])
  return crypto.subtle.verify('HMAC',key,bytes,body)
}

export async function incoming(request, secret, repoId) {
  if (request.method !== 'POST') return new Response(null,{status:405})
  const body = await request.arrayBuffer()
  if (!await verify(body,request.headers.get('x-hub-signature-256'),secret))
    return new Response(null,{status:403})
  if (request.headers.get('x-github-event') !== 'pull_request') return null
  const {action,repository:repo,pull_request:pr} = JSON.parse(new TextDecoder().decode(body))
  if (repoId && String(repo?.id) !== repoId) return new Response(null,{status:403})
  if (repo?.owner?.id !== 372746998 || repo.private !== false || repo.fork !== false ||
      repo.name.toLowerCase() === 'web' || pr?.base?.repo?.id !== repo.id ||
      pr.base.ref !== 'main' || !pr.merged || !['closed','edited'].includes(action)) return null
  const item = credit(repo,pr)
  return action === 'closed' || item?.hidden ? item : null
}

// Keep delivery handling independent of external profile and AI calls.
// The full scan enriches names and summaries, and reconciles edits and missed events.
export async function applyCredit(snapshot, item, db) {
  const {projects,contributors,hidden} = snapshot
  if (hidden.includes(item.id)) return false
  const last = contributors.find(person=>person.id===item.id)
  if (item.hidden) {
    hidden.push(item.id)
    snapshot.contributors = contributors.filter(p=>p.id!==item.id)
    return true
  }

  if (last?.prId === item.prId) return false
  // Older snapshots only knew the latest PR or a count. Keep their badge
  // until the next complete scan supplies the missing merge dates.
  const legacy = last && !last.history?.merges
  if (legacy && latestFirst(item,last) >= 0) return false
  const previous = last?.history ?? (last ? addMerge(null,last) : null)
  const history = addMerge(previous,item)
  if (!history) return false
  if (last && latestFirst(item,last) > 0) return true
  const pref = await db.prepare('SELECT * FROM credit_preferences WHERE github_id=?').bind(item.id).first()
  const edit = await db.prepare('SELECT * FROM summaries WHERE sha=?').bind(item.sha).first()
  const change = {...item,history,name:last?.login===item.login ? last.name : ''}
  const result = await build({data:{projects,people:[change]},
    preferences:pref?[pref]:[],summaries:edit?[edit]:[]})
  if (!projects.includes(item.repo)) projects.push(item.repo)
  if (!result.contributors.length && !last) return false
  if (last) contributors.splice(contributors.indexOf(last),1)
  contributors.push(...result.contributors)
  contributors.sort(latestFirst)
  return true
}
