import {collect, github} from '../worker/collect.mjs'

const read = github(process.env.GITHUB_TOKEN)
const startedAt = new Date().toISOString()
const data = await collect(read)
data.startedAt = startedAt
for (const person of data.people) {
  const profile = await read('/users/' + person.login).catch(()=>{
    console.warn('Using GitHub login for',person.login)
    return null
  })
  person.name = profile?.name || '@' + person.login
}
console.log('Scanned',data.projects.join(', '), 'and found',data.people.length,'contributors.')
if (process.argv.includes('--dry-run')) {
  for (const p of data.people) console.log(p.login, p.repo, p.pr, p.date, p.sha)
} else {
  const key = process.env.CONTRIBUTOR_SYNC_KEY
  if (!key) throw Error('Missing contributor sync key')
  const result = await fetch('https://tokens4humanity.com/api/contributors/sync', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(120000),
    headers:{'Content-Type':'application/json', Authorization:'Bearer '+key},
    body:JSON.stringify(data)
  })
  if (!result.ok) throw Error('Contributor refresh failed with HTTP '+result.status)
  console.log('Published',await result.json())
}
